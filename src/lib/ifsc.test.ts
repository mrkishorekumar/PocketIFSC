import { DatabaseSync } from 'node:sqlite';

import {
  decodePaymentFlags,
  displayValue,
  findBankName,
  findBranch,
  type IfscDatabase,
  normalizeIfscInput,
  NOT_LISTED,
  readDatasetMeta,
  searchIfsc,
  toBranch,
  validateIfsc,
} from '@/lib/ifsc';
import { adapt, BUNDLED_DB, buildFixture, type Fixture } from '@/lib/test-support';

describe('normalizeIfscInput', () => {
  it('trims surrounding whitespace and upper-cases', () => {
    expect(normalizeIfscInput('  sbin0000001 \n')).toBe('SBIN0000001');
    expect(normalizeIfscInput('\tHdfc0000001')).toBe('HDFC0000001');
  });

  it('does not rewrite the code itself', () => {
    expect(normalizeIfscInput('SBINO000001')).toBe('SBINO000001');
    expect(normalizeIfscInput('SBIN 0000001')).toBe('SBIN 0000001');
  });
});

describe('validateIfsc (RBI format: 4 letters, 0, 6 alphanumerics)', () => {
  it.each(['SBIN0000001', 'HDFC0CAACOB', 'UTIB0SBPS01'])('accepts %s', (code) => {
    expect(validateIfsc(code)).toEqual({ status: 'valid', ifsc: code, bankCode: code.slice(0, 4) });
  });

  it('treats a still-possible prefix as incomplete', () => {
    expect(validateIfsc('SB')).toEqual({ status: 'incomplete', bankCode: null });
    expect(validateIfsc('SBIN00')).toEqual({ status: 'incomplete', bankCode: 'SBIN' });
  });

  it.each([
    ['SB1N0000001', 'first 4'],
    ['SBINO000001', '5th character'],
    ['SBIN1000001', '5th character'],
    ['SBIN00000012', 'exactly 11'],
    ['SBIN0-00001', 'letters and digits'],
    ['SBIN 000001', 'spaces'],
  ])('rejects %s', (code, reason) => {
    const result = validateIfsc(code);
    expect(result.status).toBe('invalid');
    expect(result.status === 'invalid' && result.reason).toContain(reason);
  });
});

describe('toBranch', () => {
  it('keeps missing values missing and de-duplicates the location', () => {
    const branch = toBranch({
      ifsc: 'TNGB0000001',
      bankCode: 'TNGB',
      label: null,
      bankProfileName: null,
      bankType: null,
      sponsorCode: null,
      sponsorName: null,
      branch: 'RTGS-HO',
      address: null,
      city: 'SALEM',
      district: 'SALEM',
      state: 'TAMIL NADU',
      contact: null,
      micr: null,
      swift: null,
      flags: 6,
    });
    expect(branch.bankName).toBeNull();
    expect(displayValue(branch.bankName)).toBe(NOT_LISTED);
    expect(displayValue(branch.micr)).toBe('Not listed');
    expect(branch.location).toBe('SALEM, TAMIL NADU');
    expect(branch.paymentSystems).toEqual(['RTGS', 'IMPS']);
  });

  it('decodes every payment flag', () => {
    expect(decodePaymentFlags(15)).toEqual(['NEFT', 'RTGS', 'IMPS', 'UPI']);
    expect(decodePaymentFlags(0)).toEqual([]);
  });
});

describe('lookups against the bundled database', () => {
  const sqlite = new DatabaseSync(BUNDLED_DB, { readOnly: true });
  const db = adapt(sqlite);

  afterAll(() => sqlite.close());

  it('finds a known branch', async () => {
    const branch = await findBranch(db, 'SBIN0000001');
    expect(branch).toMatchObject({ ifsc: 'SBIN0000001', bankCode: 'SBIN', bankName: 'State Bank of India' });
    expect(branch?.branch).toBeTruthy();
  });

  it('returns null for an unknown IFSC but still names the bank', async () => {
    expect(await findBranch(db, 'SBIN0ZZZZZZ')).toBeNull();
    expect(await findBankName(db, 'HDFC')).toBe('HDFC Bank');
  });

  it('matches IFSC exactly, not by prefix or case', async () => {
    expect(await findBranch(db, 'sbin0000001')).toBeNull();
    expect(await findBranch(db, 'SBIN000000')).toBeNull();
  });

  it('searchIfsc normalises input before an exact lookup', async () => {
    const result = await searchIfsc(db, '  sbin0000001 ');
    expect(result.kind).toBe('found');
    expect(result.kind === 'found' && result.branch.ifsc).toBe('SBIN0000001');
  });

  it('searchIfsc distinguishes invalid format from not found', async () => {
    expect(await searchIfsc(db, 'SBIN1000001')).toMatchObject({ kind: 'invalid-format' });
    expect(await searchIfsc(db, 'sbin0zzzzzz')).toEqual({
      kind: 'not-found',
      ifsc: 'SBIN0ZZZZZZ',
      bankName: 'State Bank of India',
    });
    expect(await searchIfsc(db, 'QQQQ0000001')).toEqual({ kind: 'not-found', ifsc: 'QQQQ0000001', bankName: null });
    expect(await searchIfsc(db, ' sbin00 ')).toEqual({ kind: 'incomplete', code: 'SBIN00' });
    expect(await searchIfsc(db, '   ')).toEqual({ kind: 'empty' });
  });

  it('records provenance in the meta table', async () => {
    const meta = await readDatasetMeta(db);
    const source = require('../../scripts/ifsc-source.json');
    expect(meta).toMatchObject({
      release: source.release,
      sourceUrl: source.sourceUrl,
      rbiDataDate: source.rbiDataDate,
    });
    expect(meta.branchCount).toBeGreaterThan(100000);
  });
});

describe('searchIfsc read failures', () => {
  it('reports a failed query as an error, never as not found', async () => {
    const broken: IfscDatabase = {
      getFirstAsync: () => Promise.reject(new Error('database disk image is malformed')),
      getAllAsync: () => Promise.reject(new Error('database disk image is malformed')),
    };
    expect(await searchIfsc(broken, 'SBIN0000001')).toEqual({ kind: 'error', message: 'database disk image is malformed' });
  });
});

describe('scripts/build-ifsc-db.mjs', () => {
  const rows = [
    'Test Bank,TEST0000001,"MAIN, HQ",DELHI,DELHI,DELHI,"1 ROAD, DELHI",,true,true,NEW DELHI,IN-DL,true,011002001,false,',
    ',ZZZZ0001234,NA,NA,NA,KERALA,NA,,false,false,NA,IN-KL,false,,false,',
  ];
  let fixture: Fixture | undefined;
  afterEach(() => fixture?.cleanup());

  it('keeps MICR as text with its leading zero and stores missing values as NULL', async () => {
    fixture = buildFixture({ csvRows: rows, banknames: { TEST: 'Test Bank' } });
    expect(fixture.result.status).toBe(0);
    const sqlite = new DatabaseSync(fixture.dbPath, { readOnly: true });
    try {
      const db = adapt(sqlite);
      const branch = await findBranch(db, 'TEST0000001');
      expect(branch).toMatchObject({ micr: '011002001', branch: 'MAIN, HQ', paymentSystems: ['NEFT', 'RTGS', 'IMPS'] });
      expect(sqlite.prepare("SELECT typeof(micr) AS t FROM branches WHERE ifsc = 'TEST0000001'").get()).toEqual(
        expect.objectContaining({ t: 'text' })
      );
      const missing = await findBranch(db, 'ZZZZ0001234');
      expect(missing).toMatchObject({ bankName: null, branch: null, address: null, micr: null, location: 'KERALA' });
      expect(await readDatasetMeta(db)).toMatchObject({ release: 'v0.0.1', rbiDataDate: '2026-01-01', branchCount: 2 });
    } finally {
      sqlite.close();
    }
  });

  it('refuses input that does not match the pinned checksum', () => {
    fixture = buildFixture({ csvRows: rows }, (m) => {
      m.files['IFSC.csv'].sha256 = '0'.repeat(64);
    });
    expect(fixture.result.status).not.toBe(0);
    expect(String(fixture.result.stderr)).toContain('Checksum mismatch for IFSC.csv');
  });
});
