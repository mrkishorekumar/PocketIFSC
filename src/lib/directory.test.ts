import { DatabaseSync } from 'node:sqlite';

import { dialableNumber, describeReported, formatShareCard } from '@/lib/branch-format';
import {
  describeBankType,
  filterBanks,
  getBankProfile,
  listBanks,
  listBranchesInDistrict,
  listDistricts,
  lookupMicr,
  lookupSwift,
  searchBranches,
  toFtsQuery,
} from '@/lib/directory';
import { findBranch, PaymentFlag } from '@/lib/ifsc';
import { adapt, BUNDLED_DB, buildFixture, type Fixture } from '@/lib/test-support';

describe('against the bundled database', () => {
  const sqlite = new DatabaseSync(BUNDLED_DB, { readOnly: true });
  const db = adapt(sqlite);
  afterAll(() => sqlite.close());

  describe('text search', () => {
    it('finds Canara Bank Jayanagar branches with district and state', async () => {
      const results = await searchBranches(db, 'Canara Bank Jayanagar');
      expect(results.length).toBeGreaterThan(0);
      for (const r of results) expect(r.ifsc.startsWith('CNRB')).toBe(true);
      expect(results).toContainEqual(
        expect.objectContaining({ ifsc: 'CNRB0002613', district: 'BANGALORE', state: 'KARNATAKA' })
      );
    });

    it('requires every word and ignores punctuation', async () => {
      expect(toFtsQuery('  "canara"  bank*  ')).toBe('"canara"* "bank"*');
      expect(toFtsQuery(' -- ')).toBeNull();
      expect(await searchBranches(db, 'canara bank zzzzqqq')).toEqual([]);
    });

    it('filters by reported payment systems', async () => {
      const upi = await searchBranches(db, 'bank', PaymentFlag.UPI | PaymentFlag.NEFT, 200);
      expect(upi.length).toBeGreaterThan(0);
      for (const r of upi) expect(r.flags & (PaymentFlag.UPI | PaymentFlag.NEFT)).toBe(PaymentFlag.UPI | PaymentFlag.NEFT);
      const noUpi = (await findBranch(db, 'AANB0000001'))!;
      expect(describeReported(noUpi.flags)).toBe('Reports NEFT, RTGS, IMPS');
      expect(describeReported(0)).toBe('No payment systems reported');
    });
  });

  describe('bank → state → district → branch', () => {
    it('cascades down to a branch IFSC', async () => {
      const profile = await getBankProfile(db, 'CNRB');
      expect(profile).toMatchObject({ code: 'CNRB', name: 'Canara Bank', type: 'PSB' });
      expect(profile!.states.map((s) => s.name)).toContain('KARNATAKA');
      expect(profile!.states.reduce((n, s) => n + s.count, 0)).toBe(profile!.branchCount);

      const districts = await listDistricts(db, 'CNRB', 'KARNATAKA');
      expect(districts.map((d) => d.name)).toContain('BANGALORE');

      const branches = await listBranchesInDistrict(db, 'CNRB', 'KARNATAKA', 'BANGALORE');
      expect(branches.map((b) => b.ifsc)).toContain('CNRB0002613');
      expect(branches.every((b) => b.state === 'KARNATAKA' && b.district === 'BANGALORE')).toBe(true);
    });

    it('lists banks with reported type and counts, and filters by name or code', async () => {
      const banks = await listBanks(db);
      expect(banks.length).toBeGreaterThan(1000);
      expect(filterBanks(banks, 'canara').map((b) => b.code)).toContain('CNRB');
      expect(filterBanks(banks, 'sbin')).toEqual([expect.objectContaining({ code: 'SBIN', type: 'PSB' })]);
      expect(describeBankType('DCCB')).toBe('District central co-operative bank (DCCB)');
      expect(describeBankType(null)).toBeNull();
    });
  });

  describe('sub-member (sublet) banks', () => {
    it('labels a mapped sub-member with its own bank and the sponsor, even when names differ', async () => {
      const b = await findBranch(db, 'YESB0ACB002');
      expect(b).toMatchObject({
        bankCode: 'TACX',
        bankName: 'Shri Adinath Co-operative Bank', // as written in the record
        bankProfileName: 'Adinath Co-operative Bank', // registered name for TACX
        sponsorCode: 'YESB',
        sponsorName: 'Yes Bank',
        bankType: 'O-UCB',
      });
    });

    it('does not invent an affiliation for an IFSC the sublet list does not cover', async () => {
      const b = await findBranch(db, 'YESB0ACB003');
      expect(b).toMatchObject({
        bankCode: 'YESB',
        bankName: 'Shri Adinath Co-operative Bank',
        bankProfileName: 'Yes Bank',
        sponsorCode: null,
      });
    });

    it('shows sponsors and sub-members on bank profiles', async () => {
      const yes = await getBankProfile(db, 'YESB');
      expect(yes!.subMembers).toContainEqual(expect.objectContaining({ code: 'TACX', count: 1 }));
      const tacx = await getBankProfile(db, 'TACX');
      expect(tacx!.sponsors).toEqual([expect.objectContaining({ code: 'YESB', name: 'Yes Bank', count: 1 })]);
    });
  });

  describe('MICR and SWIFT lookups', () => {
    it('returns every branch that shares a MICR', async () => {
      const r = await lookupMicr(db, ' 144037002 ');
      expect(r.kind).toBe('found');
      expect(r.kind === 'found' && r.results.length).toBe(6);
      expect(r.kind === 'found' && r.results.every((b) => b.micr === '144037002')).toBe(true);
    });

    it('separates invalid MICR format from not found', async () => {
      expect(await lookupMicr(db, '14403700')).toMatchObject({ kind: 'invalid-format' });
      expect(await lookupMicr(db, '14403700A')).toMatchObject({ kind: 'invalid-format' });
      expect(await lookupMicr(db, '000000001')).toEqual({ kind: 'not-found', code: '000000001' });
    });

    it('finds published SWIFT codes exactly, and 8-character codes also match their 11-character branches', async () => {
      const exact = await lookupSwift(db, 'sbininbb101');
      expect(exact.kind === 'found' && exact.results.map((r) => r.swift)).toEqual(['SBININBB101']);
      const bic8 = await lookupSwift(db, 'SBININBB');
      expect(bic8.kind === 'found' && bic8.results.length).toBeGreaterThan(5);
      expect(bic8.kind === 'found' && bic8.results.every((r) => r.swift.startsWith('SBININBB'))).toBe(true);
      expect(await lookupSwift(db, 'SBININ')).toMatchObject({ kind: 'invalid-format' });
      expect(await lookupSwift(db, 'ZZZZINBB')).toEqual({ kind: 'not-found', code: 'ZZZZINBB' });
    });
  });
});

describe('sublet import from release files', () => {
  let fixture: Fixture | undefined;
  afterEach(() => fixture?.cleanup());

  it('uses sublet.json, not the IFSC prefix, and leaves uncovered IFSCs unaffiliated', async () => {
    fixture = buildFixture({
      csvRows: [
        'Sponsor Bank,SPON0000001,HEAD OFFICE,PUNE,PUNE,MAHARASHTRA,1 MG ROAD,,true,true,PUNE,IN-MH,true,411000001,true,',
        'Town Co-op Bank,SPON0TCB001,TOWN,PUNE,PUNE,MAHARASHTRA,2 MAIN ROAD,,true,false,PUNE,IN-MH,true,,true,',
        'Town Co-op Bank,SPON0TCB002,TOWN EAST,PUNE,PUNE,MAHARASHTRA,3 MAIN ROAD,,true,false,PUNE,IN-MH,true,,true,',
      ],
      banknames: { SPON: 'Sponsor Bank', TCBX: 'Town Co-operative Bank Ltd' },
      sublet: { SPON0TCB001: 'TCBX' },
      banks: { SPON: { type: 'Private' }, TCBX: { type: 'O-UCB' } },
    });
    expect(fixture.result.status).toBe(0);
    const sqlite = new DatabaseSync(fixture.dbPath, { readOnly: true });
    try {
      const db = adapt(sqlite);
      expect(await findBranch(db, 'SPON0TCB001')).toMatchObject({
        bankCode: 'TCBX',
        bankName: 'Town Co-op Bank',
        bankProfileName: 'Town Co-operative Bank Ltd',
        sponsorCode: 'SPON',
        bankType: 'O-UCB',
      });
      expect(await findBranch(db, 'SPON0TCB002')).toMatchObject({ bankCode: 'SPON', sponsorCode: null, bankType: 'Private' });
      expect((await getBankProfile(db, 'SPON'))!.subMembers).toEqual([
        { code: 'TCBX', name: 'Town Co-operative Bank Ltd', count: 1 },
      ]);
    } finally {
      sqlite.close();
    }
  });
});

describe('dialableNumber', () => {
  it.each([
    ['+91 80 2663 1234', 'tel:+918026631234'],
    ['08026631234', 'tel:+918026631234'],
    ['9876543210', 'tel:+919876543210'],
    ['+919876543210', 'tel:+919876543210'],
    ['1800 425 3800', 'tel:18004253800'],
  ])('dials %s', (contact, tel) => expect(dialableNumber(contact)).toBe(tel));

  it.each([null, '', '12345', '+910000000000', '2663 1234', '080-26631234 / 26631235', '+911111111111', 'NA'])(
    'gives no dial action for %p',
    (contact) => expect(dialableNumber(contact)).toBeNull()
  );
});

describe('formatShareCard', () => {
  it('writes bank, branch and codes, with missing values as Not listed', async () => {
    const sqlite = new DatabaseSync(BUNDLED_DB, { readOnly: true });
    try {
      const branch = (await findBranch(adapt(sqlite), 'SBIN0000001'))!;
      const card = formatShareCard({ ...branch, micr: null }, 'RBI list of 2026-01-01');
      expect(card.split('\n')[0]).toBe(`State Bank of India – ${branch.branch}`);
      expect(card).toContain('IFSC: SBIN0000001');
      expect(card).toContain('MICR: Not listed');
      expect(card).toContain('RBI list of 2026-01-01');
    } finally {
      sqlite.close();
    }
  });
});
