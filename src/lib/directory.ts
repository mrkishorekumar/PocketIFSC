import { BRANCH_SELECT, type Branch, type BranchRow, type IfscDatabase, toBranch } from './ifsc';

/** A compact row for result lists: enough to tell similar branches apart. */
export type BranchSummary = {
  ifsc: string;
  bankName: string | null;
  branch: string | null;
  city: string | null;
  district: string | null;
  state: string | null;
  flags: number;
};

const SUMMARY_SELECT = `
  SELECT b.ifsc, COALESCE(l.name, k.name) AS bankName, b.branch, p.city, p.district, p.state, b.flags
  FROM branches b
  JOIN banks k ON k.code = b.bank_code
  JOIN places p ON p.id = b.place_id
  LEFT JOIN labels l ON l.id = b.label_id`;

export const SEARCH_LIMIT = 50;

/** Splits free text into lower-case word tokens (letters and digits in any script). */
export function searchTokens(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Builds an FTS5 query where every token must prefix-match some word, in any column. */
export function toFtsQuery(text: string): string | null {
  const tokens = searchTokens(text);
  return tokens.length ? tokens.map((t) => `"${t}"*`).join(' ') : null;
}

/**
 * Full-text search over bank name, branch, city/district/state and address.
 * `requiredFlags` keeps only branches reported to support every selected payment system.
 */
export async function searchBranches(
  db: IfscDatabase,
  text: string,
  requiredFlags = 0,
  limit = SEARCH_LIMIT
): Promise<BranchSummary[]> {
  const match = toFtsQuery(text);
  if (!match) return [];
  return db.getAllAsync<BranchSummary>(
    `${SUMMARY_SELECT}
     JOIN branch_search s ON s.rowid = b.id
     WHERE branch_search MATCH ? AND (b.flags & ?) = ?
     ORDER BY bm25(branch_search, 4.0, 3.0, 2.0, 1.0), b.ifsc
     LIMIT ?`,
    [match, requiredFlags, requiredFlags, limit]
  );
}

export type BankSummary = {
  code: string;
  name: string | null;
  type: string | null;
  branchCount: number;
  subletCount: number;
};

export async function listBanks(db: IfscDatabase): Promise<BankSummary[]> {
  return db.getAllAsync<BankSummary>(
    `SELECT code, name, type, branch_count AS branchCount, sublet_count AS subletCount
     FROM banks WHERE branch_count > 0 ORDER BY name IS NULL, name COLLATE NOCASE, code`,
    []
  );
}

/** Filters bank summaries by name or code, case-insensitively. */
export function filterBanks(banks: BankSummary[], query: string): BankSummary[] {
  const tokens = searchTokens(query);
  if (!tokens.length) return banks;
  return banks.filter((b) => {
    const hay = `${b.name ?? ''} ${b.code}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}

/** Reported RBI/NPCI category codes used in Razorpay's banks.json. */
const BANK_TYPE_NAMES: Record<string, string> = {
  PSB: 'Public sector bank',
  Private: 'Private sector bank',
  Foreign: 'Foreign bank',
  SFB: 'Small finance bank',
  PB: 'Payments bank',
  RRB: 'Regional rural bank',
  LAB: 'Local area bank',
  SCB: 'State co-operative bank',
  DCCB: 'District central co-operative bank',
  'S-UCB': 'Scheduled urban co-operative bank',
  'O-UCB': 'Urban co-operative bank (non-scheduled)',
};

export const CO_OPERATIVE_TYPES = ['SCB', 'DCCB', 'S-UCB', 'O-UCB'];

/** Human-readable type with the source code kept visible; null when the dataset lists no type. */
export function describeBankType(type: string | null): string | null {
  if (!type) return null;
  const name = BANK_TYPE_NAMES[type];
  return name ? `${name} (${type})` : type;
}

export type CountRow = { name: string | null; count: number };

export type RelatedBank = { code: string; name: string | null; count: number };

export type BankProfile = BankSummary & {
  states: CountRow[];
  swiftCodes: { swift: string; count: number }[];
  /** Banks whose IFSCs are issued under this bank's prefix, per the release's sublet mapping. */
  subMembers: RelatedBank[];
  /** Banks whose prefix this bank's IFSCs use, per the release's sublet mapping. */
  sponsors: RelatedBank[];
};

export async function getBankProfile(db: IfscDatabase, code: string): Promise<BankProfile | null> {
  const bank = await db.getFirstAsync<BankSummary>(
    `SELECT code, name, type, branch_count AS branchCount, sublet_count AS subletCount FROM banks WHERE code = ?`,
    [code]
  );
  if (!bank) return null;
  const [states, swiftCodes, subMembers, sponsors] = await Promise.all([
    db.getAllAsync<CountRow>(
      `SELECT p.state AS name, COUNT(*) AS count FROM branches b JOIN places p ON p.id = b.place_id
       WHERE b.bank_code = ? GROUP BY p.state ORDER BY p.state IS NULL, p.state`,
      [code]
    ),
    db.getAllAsync<{ swift: string; count: number }>(
      `SELECT swift, COUNT(*) AS count FROM branches
       WHERE bank_code = ? AND swift IS NOT NULL GROUP BY swift ORDER BY count DESC, swift`,
      [code]
    ),
    db.getAllAsync<RelatedBank>(
      `SELECT k.code, k.name, COUNT(*) AS count FROM branches b JOIN banks k ON k.code = b.bank_code
       WHERE b.sponsor_code = ? GROUP BY k.code ORDER BY k.name COLLATE NOCASE, k.code`,
      [code]
    ),
    db.getAllAsync<RelatedBank>(
      `SELECT k.code, k.name, COUNT(*) AS count FROM branches b JOIN banks k ON k.code = b.sponsor_code
       WHERE b.bank_code = ? AND b.sponsor_code IS NOT NULL GROUP BY k.code ORDER BY k.code`,
      [code]
    ),
  ]);
  return { ...bank, states, swiftCodes, subMembers, sponsors };
}

/** `null` state/district values are matched with SQL `IS`, so "Not listed" buckets can be browsed too. */
export async function listDistricts(db: IfscDatabase, code: string, state: string | null): Promise<CountRow[]> {
  return db.getAllAsync<CountRow>(
    `SELECT p.district AS name, COUNT(*) AS count FROM branches b JOIN places p ON p.id = b.place_id
     WHERE b.bank_code = ? AND p.state IS ? GROUP BY p.district ORDER BY p.district IS NULL, p.district`,
    [code, state]
  );
}

export async function listBranchesInDistrict(
  db: IfscDatabase,
  code: string,
  state: string | null,
  district: string | null,
  requiredFlags = 0
): Promise<BranchSummary[]> {
  return db.getAllAsync<BranchSummary>(
    `${SUMMARY_SELECT}
     WHERE b.bank_code = ? AND p.state IS ? AND p.district IS ? AND (b.flags & ?) = ?
     ORDER BY p.city IS NULL, p.city, b.branch IS NULL, b.branch, b.ifsc`,
    [code, state, district, requiredFlags, requiredFlags]
  );
}

// ---- Code lookups -------------------------------------------------------------------------------

export type CodeLookup<T> =
  | { kind: 'empty' }
  | { kind: 'invalid-format'; code: string; reason: string }
  | { kind: 'not-found'; code: string }
  | { kind: 'found'; code: string; results: T[]; truncated: boolean }
  | { kind: 'error'; message: string };

/** MICR codes are 9 digits and are always handled as text, so leading zeroes survive. */
export const MICR_PATTERN = /^\d{9}$/;

export function normalizeMicrInput(raw: string): string {
  return raw.trim();
}

export async function lookupMicr(db: IfscDatabase, raw: string): Promise<CodeLookup<Branch>> {
  const code = normalizeMicrInput(raw);
  if (!code) return { kind: 'empty' };
  if (!MICR_PATTERN.test(code)) {
    return { kind: 'invalid-format', code, reason: 'A MICR code is exactly 9 digits.' };
  }
  try {
    const rows = await db.getAllAsync<BranchRow>(`${BRANCH_SELECT} WHERE b.micr = ? ORDER BY b.ifsc`, [code]);
    return rows.length
      ? { kind: 'found', code, results: rows.map(toBranch), truncated: false }
      : { kind: 'not-found', code };
  } catch (err) {
    return { kind: 'error', message: err instanceof Error ? err.message : String(err) };
  }
}

/** SWIFT/BIC: 4-letter bank, 2-letter country, 2-character location, optional 3-character branch. */
export const SWIFT_PATTERN = /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/;
export const SWIFT_LIMIT = 200;

export function normalizeSwiftInput(raw: string): string {
  return raw.trim().toUpperCase();
}

/**
 * Finds branches whose published SWIFT value equals the code. An 8-character code also matches
 * published 11-character values that start with it; nothing is derived or guessed.
 */
export async function lookupSwift(db: IfscDatabase, raw: string): Promise<CodeLookup<BranchSummary & { swift: string }>> {
  const code = normalizeSwiftInput(raw);
  if (!code) return { kind: 'empty' };
  if (!SWIFT_PATTERN.test(code)) {
    return {
      kind: 'invalid-format',
      code,
      reason: 'A SWIFT/BIC code is 8 or 11 characters: 6 letters, then 2 letters or digits, optionally 3 more.',
    };
  }
  try {
    const rows = await db.getAllAsync<BranchSummary & { swift: string }>(
      `${SUMMARY_SELECT.replace('SELECT b.ifsc,', 'SELECT b.ifsc, b.swift,')}
       WHERE b.swift IS NOT NULL AND (b.swift = ?1 OR (length(?1) = 8 AND b.swift BETWEEN ?1 AND ?1 || 'ZZZ'))
       ORDER BY b.swift, b.ifsc LIMIT ?2`,
      [code, SWIFT_LIMIT + 1]
    );
    if (!rows.length) return { kind: 'not-found', code };
    return { kind: 'found', code, results: rows.slice(0, SWIFT_LIMIT), truncated: rows.length > SWIFT_LIMIT };
  } catch (err) {
    return { kind: 'error', message: err instanceof Error ? err.message : String(err) };
  }
}
