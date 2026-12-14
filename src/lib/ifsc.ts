export const IFSC_LENGTH = 11;
/** RBI IFSC format: 4-letter bank code, a reserved 0, then a 6-character branch code. */
export const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;

/** Trims surrounding whitespace and upper-cases. Nothing else is changed or guessed. */
export function normalizeIfscInput(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidIfscFormat(code: string): boolean {
  return IFSC_PATTERN.test(code);
}

/** True while `code` could still become a valid IFSC by typing more characters. */
function isValidIfscPrefix(code: string): boolean {
  return code.length < IFSC_LENGTH && IFSC_PATTERN.test(code + 'AAAA0AAAAAA'.slice(code.length));
}

export type IfscValidation =
  | { status: 'empty' }
  | { status: 'incomplete'; bankCode: string | null }
  | { status: 'invalid'; reason: string }
  | { status: 'valid'; ifsc: string; bankCode: string };

/** Validates normalised input; partial input that can still become valid is "incomplete", not invalid. */
export function validateIfsc(code: string): IfscValidation {
  if (code.length === 0) return { status: 'empty' };
  if (isValidIfscFormat(code)) return { status: 'valid', ifsc: code, bankCode: code.slice(0, 4) };
  if (isValidIfscPrefix(code)) {
    return { status: 'incomplete', bankCode: code.length >= 4 ? code.slice(0, 4) : null };
  }
  return { status: 'invalid', reason: describeFormatError(code) };
}

function describeFormatError(code: string): string {
  if (/\s/.test(code)) return 'Remove the spaces inside the code.';
  if (!/^[A-Z]*$/.test(code.slice(0, 4))) return 'The first 4 characters must be letters.';
  if (code.length >= 5 && code[4] !== '0') return 'The 5th character must be the digit 0 (zero).';
  if (code.length > IFSC_LENGTH) return `An IFSC has exactly ${IFSC_LENGTH} characters.`;
  return 'Use only letters and digits.';
}

/** Bit flags stored in the `branches.flags` column by scripts/build-ifsc-db.mjs. */
export const PaymentFlag = { NEFT: 1, RTGS: 2, IMPS: 4, UPI: 8 } as const;
export type PaymentSystem = keyof typeof PaymentFlag;

export function decodePaymentFlags(flags: number): PaymentSystem[] {
  return (Object.keys(PaymentFlag) as PaymentSystem[]).filter((k) => (flags & PaymentFlag[k]) !== 0);
}

export type BranchRow = {
  ifsc: string;
  bankCode: string;
  label: string | null;
  bankProfileName: string | null;
  bankType: string | null;
  sponsorCode: string | null;
  sponsorName: string | null;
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

export type Branch = {
  ifsc: string;
  /** Bank code the record belongs to: the sub-member's code for sublet IFSCs, otherwise the IFSC prefix. */
  bankCode: string;
  /** BANK as written in this record, falling back to the registered name for bankCode. */
  bankName: string | null;
  /** Registered name for bankCode (banknames.json), used for the bank profile. */
  bankProfileName: string | null;
  bankType: string | null;
  /** Set only when the release's sublet.json maps this IFSC to a bank other than its prefix. */
  sponsorCode: string | null;
  sponsorName: string | null;
  branch: string | null;
  address: string | null;
  city: string | null;
  district: string | null;
  state: string | null;
  location: string | null;
  contact: string | null;
  micr: string | null;
  swift: string | null;
  flags: number;
  paymentSystems: PaymentSystem[];
};

/** Shown wherever the source dataset has no value. Values are never guessed. */
export const NOT_LISTED = 'Not listed';

export function displayValue(value: string | null | undefined): string {
  return value && value.trim() ? value : NOT_LISTED;
}

export function joinLocation(...parts: (string | null | undefined)[]): string | null {
  const present = parts.filter((p): p is string => !!p);
  return present.filter((p, i) => present.indexOf(p) === i).join(', ') || null;
}

export function toBranch(row: BranchRow): Branch {
  return {
    ifsc: row.ifsc,
    bankCode: row.bankCode,
    bankName: row.label ?? row.bankProfileName,
    bankProfileName: row.bankProfileName,
    bankType: row.bankType,
    sponsorCode: row.sponsorCode,
    sponsorName: row.sponsorName,
    branch: row.branch,
    address: row.address,
    city: row.city,
    district: row.district,
    state: row.state,
    location: joinLocation(row.city, row.district, row.state),
    contact: row.contact,
    micr: row.micr,
    swift: row.swift,
    flags: row.flags,
    paymentSystems: decodePaymentFlags(row.flags),
  };
}

/** The subset of expo-sqlite's SQLiteDatabase used here (keeps this module testable). */
export type IfscDatabase = {
  getFirstAsync<T>(source: string, params: (string | number | null)[]): Promise<T | null>;
  getAllAsync<T>(source: string, params: (string | number | null)[]): Promise<T[]>;
};

export const BRANCH_SELECT = `
  SELECT b.ifsc, b.bank_code AS bankCode, l.name AS label, k.name AS bankProfileName, k.type AS bankType,
         b.sponsor_code AS sponsorCode, s.name AS sponsorName, b.branch, b.address,
         p.city, p.district, p.state, b.contact, b.micr, b.swift, b.flags
  FROM branches b
  JOIN banks k ON k.code = b.bank_code
  JOIN places p ON p.id = b.place_id
  LEFT JOIN labels l ON l.id = b.label_id
  LEFT JOIN banks s ON s.code = b.sponsor_code`;

/** Exact match on the unique ifsc column; callers normalise to upper case first. */
export async function findBranch(db: IfscDatabase, ifsc: string): Promise<Branch | null> {
  const row = await db.getFirstAsync<BranchRow>(`${BRANCH_SELECT} WHERE b.ifsc = ?`, [ifsc]);
  return row ? toBranch(row) : null;
}

export async function findBankName(db: IfscDatabase, bankCode: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ name: string | null }>('SELECT name FROM banks WHERE code = ?', [bankCode]);
  return row?.name ?? null;
}

export type DatasetMeta = {
  release: string | null;
  sourceUrl: string | null;
  licence: string | null;
  rbiDataDate: string | null;
  rbiDataDateSource: string | null;
  branchCount: number | null;
};

/** Reads provenance from the bundled database's `meta` table (written by scripts/build-ifsc-db.mjs). */
export async function readDatasetMeta(db: IfscDatabase): Promise<DatasetMeta> {
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM meta', []);
  const m = new Map(rows.map((r) => [r.key, r.value]));
  const count = Number(m.get('branchCount'));
  return {
    release: m.get('release') ?? null,
    sourceUrl: m.get('sourceUrl') ?? null,
    licence: m.get('licence') ?? null,
    rbiDataDate: m.get('rbiDataDate') ?? null,
    rbiDataDateSource: m.get('rbiDataDateSource') ?? null,
    branchCount: Number.isFinite(count) ? count : null,
  };
}

export type IfscSearchResult =
  | { kind: 'empty' }
  | { kind: 'incomplete'; code: string }
  | { kind: 'invalid-format'; code: string; reason: string }
  | { kind: 'not-found'; ifsc: string; bankName: string | null }
  | { kind: 'found'; branch: Branch }
  | { kind: 'error'; message: string };

/**
 * Normalises input, checks the RBI format, then does an exact lookup. Only well-formed codes are
 * looked up, so "invalid-format" and "not-found" never overlap; a failed query is "error", not "not-found".
 */
export async function searchIfsc(db: IfscDatabase, raw: string): Promise<IfscSearchResult> {
  const code = normalizeIfscInput(raw);
  const validation = validateIfsc(code);
  switch (validation.status) {
    case 'empty':
      return { kind: 'empty' };
    case 'incomplete':
      return { kind: 'incomplete', code };
    case 'invalid':
      return { kind: 'invalid-format', code, reason: validation.reason };
  }
  try {
    const branch = await findBranch(db, validation.ifsc);
    if (branch) return { kind: 'found', branch };
    return { kind: 'not-found', ifsc: validation.ifsc, bankName: await findBankName(db, validation.bankCode) };
  } catch (err) {
    // A failed read must never be reported as "not found".
    return { kind: 'error', message: err instanceof Error ? err.message : String(err) };
  }
}
