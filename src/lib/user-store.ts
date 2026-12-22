import type { Branch } from './ifsc';

/** The subset of expo-sqlite's SQLiteDatabase used for on-device user data (keeps this testable). */
export type UserDatabase = {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params: (string | number | null)[]): Promise<unknown>;
  getAllAsync<T>(source: string, params: (string | number | null)[]): Promise<T[]>;
};

export const USER_DATABASE_NAME = 'pocket-ifsc-user.db';
export const RECENT_LIMIT = 20;

/** The branch fields kept with a saved entry, so later data versions can be compared against it. */
export type BranchSnapshot = {
  bankName: string | null;
  branch: string | null;
  address: string | null;
  city: string | null;
  district: string | null;
  state: string | null;
  contact: string | null;
  micr: string | null;
  swift: string | null;
  flags: number;
};

export const SNAPSHOT_FIELDS: { key: keyof BranchSnapshot; label: string }[] = [
  { key: 'bankName', label: 'Bank' },
  { key: 'branch', label: 'Branch' },
  { key: 'address', label: 'Address' },
  { key: 'city', label: 'City' },
  { key: 'district', label: 'District' },
  { key: 'state', label: 'State' },
  { key: 'contact', label: 'Phone' },
  { key: 'micr', label: 'MICR' },
  { key: 'swift', label: 'SWIFT/BIC' },
  { key: 'flags', label: 'Reported payment systems' },
];

export function snapshotOf(branch: Branch): BranchSnapshot {
  return {
    bankName: branch.bankName,
    branch: branch.branch,
    address: branch.address,
    city: branch.city,
    district: branch.district,
    state: branch.state,
    contact: branch.contact,
    micr: branch.micr,
    swift: branch.swift,
    flags: branch.flags,
  };
}

export type SavedBranch = {
  ifsc: string;
  label: string | null;
  savedAt: number;
  snapshot: BranchSnapshot;
  /** Data release the snapshot was taken from. */
  snapshotRelease: string;
};

export type RecentKind = 'ifsc' | 'micr' | 'swift' | 'text';
export type RecentSearch = { kind: RecentKind; query: string; at: number };

export async function initUserDatabase(db: UserDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS saved (
      ifsc TEXT NOT NULL PRIMARY KEY,
      label TEXT,
      saved_at INTEGER NOT NULL,
      snapshot TEXT NOT NULL,
      snapshot_release TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS recents (
      kind TEXT NOT NULL,
      query TEXT NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (kind, query)
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT NOT NULL PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}

export type MetricsConsent = 'granted' | 'not-granted';

/**
 * The user's choice about sending anonymous performance metrics. Off until they turn it on.
 * Observe keeps its own copy natively and that copy is what gates collection; this one only lets
 * the About screen show the current choice, because Observe has no way to read it back.
 */
export async function getMetricsConsent(db: UserDatabase): Promise<MetricsConsent> {
  const rows = await db.getAllAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', ['metrics_consent']);
  return rows[0]?.value === 'granted' ? 'granted' : 'not-granted';
}

export async function setMetricsConsent(db: UserDatabase, consent: MetricsConsent): Promise<void> {
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['metrics_consent', consent]);
}

const cleanLabel = (label: string | null | undefined) => label?.trim() || null;

/** Saves (or re-saves) a branch with a snapshot of its current details. An existing label is kept unless one is given. */
export async function saveBranch(
  db: UserDatabase,
  branch: Branch,
  release: string,
  label?: string | null,
  now = Date.now()
): Promise<void> {
  await db.runAsync(
    `INSERT INTO saved (ifsc, label, saved_at, snapshot, snapshot_release) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (ifsc) DO UPDATE SET label = COALESCE(excluded.label, saved.label),
       snapshot = excluded.snapshot, snapshot_release = excluded.snapshot_release`,
    [branch.ifsc, cleanLabel(label), now, JSON.stringify(snapshotOf(branch)), release]
  );
}

export async function setSavedLabel(db: UserDatabase, ifsc: string, label: string | null): Promise<void> {
  await db.runAsync('UPDATE saved SET label = ? WHERE ifsc = ?', [cleanLabel(label), ifsc]);
}

export async function removeSaved(db: UserDatabase, ifsc: string): Promise<void> {
  await db.runAsync('DELETE FROM saved WHERE ifsc = ?', [ifsc]);
}

export async function clearSaved(db: UserDatabase): Promise<void> {
  await db.runAsync('DELETE FROM saved', []);
}

export async function listSaved(db: UserDatabase): Promise<SavedBranch[]> {
  const rows = await db.getAllAsync<{
    ifsc: string;
    label: string | null;
    saved_at: number;
    snapshot: string;
    snapshot_release: string;
  }>('SELECT ifsc, label, saved_at, snapshot, snapshot_release FROM saved ORDER BY saved_at DESC, ifsc', []);
  return rows.map((r) => ({
    ifsc: r.ifsc,
    label: r.label,
    savedAt: r.saved_at,
    snapshot: JSON.parse(r.snapshot) as BranchSnapshot,
    snapshotRelease: r.snapshot_release,
  }));
}

export async function addRecent(db: UserDatabase, kind: RecentKind, query: string, now = Date.now()): Promise<void> {
  const q = query.trim();
  if (!q) return;
  await db.runAsync(
    'INSERT INTO recents (kind, query, at) VALUES (?, ?, ?) ON CONFLICT (kind, query) DO UPDATE SET at = excluded.at',
    [kind, q, now]
  );
  await db.runAsync(
    'DELETE FROM recents WHERE rowid NOT IN (SELECT rowid FROM recents ORDER BY at DESC LIMIT ?)',
    [RECENT_LIMIT]
  );
}

export async function listRecents(db: UserDatabase): Promise<RecentSearch[]> {
  return db.getAllAsync<RecentSearch>('SELECT kind, query, at FROM recents ORDER BY at DESC', []);
}

export async function removeRecent(db: UserDatabase, kind: RecentKind, query: string): Promise<void> {
  await db.runAsync('DELETE FROM recents WHERE kind = ? AND query = ?', [kind, query]);
}

export async function clearRecents(db: UserDatabase): Promise<void> {
  await db.runAsync('DELETE FROM recents', []);
}

// ---- Comparing saved snapshots with the bundled data -----------------------------------------------

export type FieldChange = { key: keyof BranchSnapshot; label: string; before: string | number | null; after: string | number | null };

export type SavedStatus =
  | { kind: 'unchanged' }
  | { kind: 'changed'; changes: FieldChange[] }
  /** The IFSC isn't in the bundled dataset. This does not mean the branch closed, and no successor is implied. */
  | { kind: 'not-listed' };

export function compareSnapshot(saved: BranchSnapshot, current: Branch | null): SavedStatus {
  if (!current) return { kind: 'not-listed' };
  const now = snapshotOf(current);
  const changes = SNAPSHOT_FIELDS.filter(({ key }) => (saved[key] ?? null) !== (now[key] ?? null)).map(
    ({ key, label }) => ({ key, label, before: saved[key] ?? null, after: now[key] ?? null })
  );
  return changes.length ? { kind: 'changed', changes } : { kind: 'unchanged' };
}

export type ReviewedSaved = SavedBranch & { status: SavedStatus; current: Branch | null };

/** Read-only: compares every saved entry with the bundled data. Saved entries are never removed or rewritten here. */
export async function reviewSaved(
  saved: SavedBranch[],
  findBranch: (ifsc: string) => Promise<Branch | null>
): Promise<ReviewedSaved[]> {
  return Promise.all(
    saved.map(async (s) => {
      const current = await findBranch(s.ifsc);
      return { ...s, current, status: compareSnapshot(s.snapshot, current) };
    })
  );
}
