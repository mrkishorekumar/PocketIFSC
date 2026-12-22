import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { findBranch } from '@/lib/ifsc';
import { adapt, adaptUser, buildFixture, type Fixture } from '@/lib/test-support';
import {
  addRecent,
  clearRecents,
  clearSaved,
  getMetricsConsent,
  initUserDatabase,
  listRecents,
  listSaved,
  RECENT_LIMIT,
  removeRecent,
  removeSaved,
  reviewSaved,
  saveBranch,
  setMetricsConsent,
  setSavedLabel,
} from '@/lib/user-store';

const row = (ifsc: string, branch: string, address: string, micr = '', contact = '') =>
  `Test Bank,${ifsc},${branch},PUNE,PUNE,MAHARASHTRA,"${address}",${contact},true,true,PUNE,IN-MH,true,${micr},true,`;

// Two bundled-data versions of the same bank:
//  TEST0000001 unchanged, TEST0000002 gets a new address and MICR, TEST0000003 is dropped, TEST0000004 is new.
const V1 = [
  row('TEST0000001', 'MAIN', '1 MG ROAD', '411000001', '+912026001234'),
  row('TEST0000002', 'CAMP', '5 EAST STREET', '411000002'),
  row('TEST0000003', 'KOTHRUD', '9 KARVE ROAD', '411000003'),
];
const V2 = [
  row('TEST0000001', 'MAIN', '1 MG ROAD', '411000001', '+912026001234'),
  row('TEST0000002', 'CAMP', '12 MOLEDINA ROAD', '041100020'),
  row('TEST0000004', 'BANER', '4 BANER ROAD', '411000004'),
];

describe('user store', () => {
  let dir: string;
  let userSqlite: DatabaseSync;
  const fixtures: Fixture[] = [];
  const openUser = () => {
    userSqlite = new DatabaseSync(path.join(dir, 'user.db'));
    return adaptUser(userSqlite);
  };
  const openData = (fixture: Fixture) => {
    const sqlite = new DatabaseSync(fixture.dbPath, { readOnly: true });
    return { sqlite, db: adapt(sqlite) };
  };

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'ifsc-user-'));
  });
  afterEach(() => {
    userSqlite?.close();
    rmSync(dir, { recursive: true, force: true });
    fixtures.splice(0).forEach((f) => f.cleanup());
  });

  const build = (csvRows: string[], release: string) => {
    const f = buildFixture({ csvRows, banknames: { TEST: 'Test Bank' }, release });
    fixtures.push(f);
    expect(f.result.status).toBe(0);
    return f;
  };

  it('keeps performance metrics off until the user grants consent, and remembers the choice', async () => {
    let user = openUser();
    await initUserDatabase(user);
    expect(await getMetricsConsent(user)).toBe('not-granted');

    await setMetricsConsent(user, 'granted');
    expect(await getMetricsConsent(user)).toBe('granted');

    // Reopening the file (an app restart) and re-running init must keep the choice.
    userSqlite.close();
    user = openUser();
    await initUserDatabase(user);
    expect(await getMetricsConsent(user)).toBe('granted');

    await setMetricsConsent(user, 'not-granted');
    expect(await getMetricsConsent(user)).toBe('not-granted');
  });

  it('keeps the metrics choice when saved branches and recents are cleared', async () => {
    const user = openUser();
    await initUserDatabase(user);
    await setMetricsConsent(user, 'granted');
    await addRecent(user, 'text', 'pune', 1000);
    await clearRecents(user);
    await clearSaved(user);
    expect(await getMetricsConsent(user)).toBe('granted');
  });

  it('saves branches with optional labels, persists them, and clears them', async () => {
    const data = openData(build(V1, 'v1'));
    try {
      let user = openUser();
      await initUserDatabase(user);
      const main = (await findBranch(data.db, 'TEST0000001'))!;
      const camp = (await findBranch(data.db, 'TEST0000002'))!;
      await saveBranch(user, main, 'v1', '  Rent  ', 1000);
      await saveBranch(user, camp, 'v1', undefined, 2000);
      await saveBranch(user, main, 'v1', null, 3000); // re-saving keeps the label and the original save time

      userSqlite.close();
      user = openUser(); // reopen: entries persist on disk
      await initUserDatabase(user);
      expect(await listSaved(user)).toEqual([
        expect.objectContaining({ ifsc: 'TEST0000002', label: null, savedAt: 2000 }),
        expect.objectContaining({ ifsc: 'TEST0000001', label: 'Rent', savedAt: 1000, snapshotRelease: 'v1' }),
      ]);

      await setSavedLabel(user, 'TEST0000002', 'Mum');
      await setSavedLabel(user, 'TEST0000001', '   ');
      expect((await listSaved(user)).map((s) => [s.ifsc, s.label])).toEqual([
        ['TEST0000002', 'Mum'],
        ['TEST0000001', null],
      ]);
      await removeSaved(user, 'TEST0000002');
      expect((await listSaved(user)).map((s) => s.ifsc)).toEqual(['TEST0000001']);
      await clearSaved(user);
      expect(await listSaved(user)).toEqual([]);
    } finally {
      data.sqlite.close();
    }
  });

  it('keeps the most recent searches, de-duplicated, and clears them', async () => {
    const user = openUser();
    await initUserDatabase(user);
    for (let i = 0; i < RECENT_LIMIT + 5; i++) await addRecent(user, 'text', `query ${i}`, i);
    await addRecent(user, 'ifsc', 'SBIN0000001', 100);
    await addRecent(user, 'ifsc', 'SBIN0000001', 200);
    await addRecent(user, 'text', '   ', 300);
    const recents = await listRecents(user);
    expect(recents).toHaveLength(RECENT_LIMIT);
    expect(recents[0]).toEqual({ kind: 'ifsc', query: 'SBIN0000001', at: 200 });
    expect(recents.filter((r) => r.query === 'SBIN0000001')).toHaveLength(1);
    await removeRecent(user, 'ifsc', 'SBIN0000001');
    expect((await listRecents(user)).some((r) => r.kind === 'ifsc')).toBe(false);
    await clearRecents(user);
    expect(await listRecents(user)).toEqual([]);
  });

  it('flags changed details and IFSCs no longer listed after a data update, keeping saved entries', async () => {
    const v1 = openData(build(V1, 'v1'));
    const v2 = openData(build(V2, 'v2'));
    try {
      const user = openUser();
      await initUserDatabase(user);
      for (const ifsc of ['TEST0000001', 'TEST0000002', 'TEST0000003']) {
        await saveBranch(user, (await findBranch(v1.db, ifsc))!, 'v1', ifsc === 'TEST0000003' ? 'Old office' : null);
      }

      // Same data version: nothing flagged.
      const before = await reviewSaved(await listSaved(user), (i) => findBranch(v1.db, i));
      expect(before.map((s) => s.status.kind)).toEqual(['unchanged', 'unchanged', 'unchanged']);

      // New bundled version.
      const after = await reviewSaved(await listSaved(user), (i) => findBranch(v2.db, i));
      const byIfsc = Object.fromEntries(after.map((s) => [s.ifsc, s]));
      expect(byIfsc.TEST0000001.status).toEqual({ kind: 'unchanged' });
      expect(byIfsc.TEST0000002.status).toEqual({
        kind: 'changed',
        changes: [
          { key: 'address', label: 'Address', before: '5 EAST STREET', after: '12 MOLEDINA ROAD' },
          { key: 'micr', label: 'MICR', before: '411000002', after: '041100020' },
        ],
      });
      // Absent from v2: reported only as "not listed" – no closure, no successor (TEST0000004 is not suggested).
      expect(byIfsc.TEST0000003.status).toEqual({ kind: 'not-listed' });
      expect(byIfsc.TEST0000003.current).toBeNull();
      expect(JSON.stringify(byIfsc.TEST0000003)).not.toContain('TEST0000004');

      // Reviewing never removes or rewrites saved entries.
      const saved = await listSaved(user);
      expect(saved.map((s) => s.ifsc).sort()).toEqual(['TEST0000001', 'TEST0000002', 'TEST0000003']);
      expect(saved.find((s) => s.ifsc === 'TEST0000003')).toMatchObject({
        label: 'Old office',
        snapshotRelease: 'v1',
        snapshot: expect.objectContaining({ branch: 'KOTHRUD', address: '9 KARVE ROAD' }),
      });

      // Accepting the update ("Update saved copy") re-snapshots from v2, keeping the label.
      await saveBranch(user, byIfsc.TEST0000002.current!, 'v2');
      const updated = await reviewSaved(await listSaved(user), (i) => findBranch(v2.db, i));
      expect(updated.find((s) => s.ifsc === 'TEST0000002')).toMatchObject({
        status: { kind: 'unchanged' },
        snapshotRelease: 'v2',
        snapshot: expect.objectContaining({ micr: '041100020' }),
      });
    } finally {
      v1.sqlite.close();
      v2.sqlite.close();
    }
  });
});
