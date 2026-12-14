#!/usr/bin/env node
// Builds the bundled offline IFSC database (assets/data/ifsc.db) from the
// IFSC.csv of the Razorpay IFSC release pinned in scripts/ifsc-source.json.
// That manifest is the single place the release tag is pinned; every input
// file is checked against its SHA-256 before import, and the output contains
// no timestamps, so re-running produces the same database.
//
// Usage:
//   npm run data:build                  # download the pinned files, verify, build
//   npm run data:build -- --from ./raw  # use already-downloaded IFSC.csv, banknames.json, sublet.json, banks.json
//
// To move to a new release, edit scripts/ifsc-source.json (tag, URLs, RBI date
// from the release notes, checksums) and re-run.
//
// Options for tests/tooling: --source <manifest.json> --out <db path> --meta-out <ts path>
// Requires Node.js >= 22.13 (built-in node:sqlite).

import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FLAG_NEFT = 1;
const FLAG_RTGS = 2;
const FLAG_IMPS = 4;
const FLAG_UPI = 8;
const SCHEMA_VERSION = 2;
const INPUT_FILES = ['IFSC.csv', 'banknames.json', 'sublet.json', 'banks.json'];

function parseArgs(argv) {
  const args = {
    source: path.join(ROOT, 'scripts/ifsc-source.json'),
    from: null,
    out: path.join(ROOT, 'assets/data/ifsc.db'),
    metaOut: path.join(ROOT, 'src/data/dataset-meta.ts'),
  };
  const flags = { '--source': 'source', '--from': 'from', '--out': 'out', '--meta-out': 'metaOut' };
  for (let i = 0; i < argv.length; i++) {
    const key = flags[argv[i]];
    if (!key || argv[i + 1] === undefined) throw new Error(`Unknown or incomplete argument: ${argv[i]}`);
    args[key] = path.resolve(argv[++i]);
  }
  return args;
}

async function loadVerified(name, spec, from) {
  let bytes;
  if (from) {
    bytes = await readFile(path.join(from, name));
  } else {
    console.log(`Downloading ${spec.url}`);
    const res = await fetch(spec.url);
    if (!res.ok) throw new Error(`GET ${spec.url} failed: ${res.status} ${res.statusText}`);
    bytes = Buffer.from(await res.arrayBuffer());
  }
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== spec.sha256) {
    throw new Error(`Checksum mismatch for ${name}: expected ${spec.sha256}, got ${actual}`);
  }
  return { text: bytes.toString('utf8').replace(/^\uFEFF/, ''), sha256: actual };
}

// Minimal RFC 4180 parser (quoted fields, escaped quotes, embedded newlines).
// Every field stays a string, so codes such as MICR keep leading zeroes.
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.length > 1 || r[0] !== '');
}

// Empty cells and the source's "NA" marker mean "not listed"; they are stored as NULL.
const clean = (v) => {
  const s = (v ?? '').replace(/\s+/g, ' ').trim();
  return s === '' || s.toUpperCase() === 'NA' ? null : s;
};

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const manifest = JSON.parse(await readFile(args.source, 'utf8'));
  for (const key of ['release', 'sourceUrl', 'licence', 'rbiDataDate', 'rbiDataDateSource']) {
    if (typeof manifest[key] !== 'string' || !manifest[key]) throw new Error(`Manifest is missing "${key}"`);
  }
  const files = {};
  for (const name of INPUT_FILES) {
    if (!manifest.files?.[name]?.sha256) throw new Error(`Manifest is missing files["${name}"].sha256`);
    files[name] = await loadVerified(name, manifest.files[name], args.from);
  }
  const bankNames = JSON.parse(files['banknames.json'].text);
  const sublet = JSON.parse(files['sublet.json'].text);
  const bankInfo = JSON.parse(files['banks.json'].text);

  const [header, ...records] = parseCsv(files['IFSC.csv'].text);
  const col = Object.fromEntries(header.map((h, i) => [h.trim(), i]));
  for (const required of ['BANK', 'IFSC', 'BRANCH', 'ADDRESS', 'CITY', 'DISTRICT', 'STATE', 'MICR']) {
    if (!(required in col)) throw new Error(`IFSC.csv is missing column ${required}`);
  }
  const get = (r, name) => (name in col ? clean(r[col[name]]) : null);
  const yes = (r, name) => get(r, name)?.toLowerCase() === 'true';

  await mkdir(path.dirname(args.out), { recursive: true });
  await rm(args.out, { force: true });
  const db = new DatabaseSync(args.out);
  db.exec(`
    PRAGMA journal_mode = DELETE;
    PRAGMA page_size = 4096;
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
    -- One row per bank code (the sub-member's code for sublet IFSCs). name comes from
    -- banknames.json, falling back to the most common BANK label in IFSC.csv; type from banks.json.
    CREATE TABLE banks (
      code TEXT NOT NULL PRIMARY KEY,
      name TEXT,
      type TEXT,
      branch_count INTEGER NOT NULL,
      -- Branches of this bank that sublet.json maps onto another bank's IFSC prefix.
      sublet_count INTEGER NOT NULL
    ) WITHOUT ROWID;
    -- Distinct BANK labels exactly as written in IFSC.csv.
    CREATE TABLE labels (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
    -- Distinct (state, district, city) combinations, stored once.
    CREATE TABLE places (id INTEGER PRIMARY KEY, state TEXT, district TEXT, city TEXT);
    -- sponsor_code is set only when sublet.json maps the IFSC to a bank other than its prefix.
    CREATE TABLE branches (
      id INTEGER PRIMARY KEY,
      ifsc TEXT NOT NULL UNIQUE,
      bank_code TEXT NOT NULL REFERENCES banks(code),
      label_id INTEGER REFERENCES labels(id),
      sponsor_code TEXT,
      branch TEXT,
      address TEXT,
      place_id INTEGER NOT NULL REFERENCES places(id),
      contact TEXT,
      micr TEXT,
      swift TEXT,
      flags INTEGER NOT NULL
    );
    CREATE INDEX branches_browse ON branches (bank_code, place_id);
    CREATE INDEX branches_micr ON branches (micr) WHERE micr IS NOT NULL;
    CREATE INDEX branches_swift ON branches (swift) WHERE swift IS NOT NULL;
    CREATE INDEX branches_sponsor ON branches (sponsor_code) WHERE sponsor_code IS NOT NULL;
    -- Contentless full-text index over bank, branch, place and address; rowid = branches.id.
    CREATE VIRTUAL TABLE branch_search USING fts5(
      bank, branch, place, address,
      content = '', columnsize = 0, detail = column, tokenize = 'unicode61 remove_diacritics 2'
    );
  `);

  const rows = [];
  const labelIds = new Map();
  const labelCounts = new Map();
  let skipped = 0;
  for (const r of records) {
    const ifsc = get(r, 'IFSC')?.toUpperCase();
    if (!ifsc || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
      skipped++;
      continue;
    }
    const prefix = ifsc.slice(0, 4);
    const mapped = typeof sublet[ifsc] === 'string' ? sublet[ifsc].toUpperCase() : null;
    const code = mapped ?? prefix;
    const label = get(r, 'BANK');
    if (label && !labelIds.has(label)) labelIds.set(label, labelIds.size + 1);
    if (label) {
      const counts = labelCounts.get(code) ?? new Map();
      counts.set(label, (counts.get(label) ?? 0) + 1);
      labelCounts.set(code, counts);
    }
    rows.push({
      ifsc,
      code,
      label,
      sponsor: mapped && mapped !== prefix ? prefix : null,
      branch: get(r, 'BRANCH'),
      address: get(r, 'ADDRESS'),
      city: get(r, 'CITY'),
      district: get(r, 'DISTRICT'),
      state: get(r, 'STATE'),
      contact: get(r, 'CONTACT'),
      micr: get(r, 'MICR'),
      swift: get(r, 'SWIFT')?.toUpperCase() ?? null,
      flags:
        (yes(r, 'NEFT') ? FLAG_NEFT : 0) |
        (yes(r, 'RTGS') ? FLAG_RTGS : 0) |
        (yes(r, 'IMPS') ? FLAG_IMPS : 0) |
        (yes(r, 'UPI') ? FLAG_UPI : 0),
    });
  }
  rows.sort((a, b) => (a.ifsc < b.ifsc ? -1 : 1));

  // Sponsor codes are bank codes too, so they get a profile row even without their own branches.
  const codes = new Set([...rows.map((r) => r.code), ...rows.map((r) => r.sponsor).filter(Boolean)]);
  const branchCounts = new Map();
  const subletCounts = new Map();
  for (const r of rows) {
    branchCounts.set(r.code, (branchCounts.get(r.code) ?? 0) + 1);
    if (r.sponsor) subletCounts.set(r.code, (subletCounts.get(r.code) ?? 0) + 1);
  }
  const bankName = (code) => {
    if (typeof bankNames[code] === 'string') return bankNames[code];
    const counts = [...(labelCounts.get(code) ?? new Map())].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    return counts[0]?.[0] ?? null;
  };

  db.exec('BEGIN');
  const insertLabel = db.prepare('INSERT INTO labels (id, name) VALUES (?, ?)');
  for (const [name, id] of labelIds) insertLabel.run(id, name);
  const insertBank = db.prepare('INSERT INTO banks (code, name, type, branch_count, sublet_count) VALUES (?, ?, ?, ?, ?)');
  for (const code of [...codes].sort()) {
    const type = bankInfo[code]?.type;
    insertBank.run(
      code,
      bankName(code),
      typeof type === 'string' && type ? type : null,
      branchCounts.get(code) ?? 0,
      subletCounts.get(code) ?? 0
    );
  }
  const insertPlace = db.prepare('INSERT INTO places (id, state, district, city) VALUES (?, ?, ?, ?)');
  const placeIds = new Map();
  const placeId = (r) => {
    const key = JSON.stringify([r.state, r.district, r.city]);
    let id = placeIds.get(key);
    if (id === undefined) {
      id = placeIds.size + 1;
      placeIds.set(key, id);
      insertPlace.run(id, r.state, r.district, r.city);
    }
    return id;
  };
  const insertBranch = db.prepare(
    `INSERT INTO branches (id, ifsc, bank_code, label_id, sponsor_code, branch, address, place_id, contact, micr, swift, flags)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertSearch = db.prepare('INSERT INTO branch_search (rowid, bank, branch, place, address) VALUES (?, ?, ?, ?, ?)');
  rows.forEach((r, i) => {
    const id = i + 1;
    insertBranch.run(
      id, r.ifsc, r.code, r.label ? labelIds.get(r.label) : null, r.sponsor, r.branch, r.address,
      placeId(r), r.contact, r.micr, r.swift, r.flags
    );
    const bankText = [...new Set([r.label, bankName(r.code)].filter(Boolean))].join(' ');
    const place = [...new Set([r.city, r.district, r.state].filter(Boolean))].join(' ');
    insertSearch.run(id, bankText, r.branch ?? '', place, r.address ?? '');
  });
  const count = rows.length;
  const setMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
  const meta = {
    release: manifest.release,
    sourceUrl: manifest.sourceUrl,
    licence: manifest.licence,
    rbiDataDate: manifest.rbiDataDate,
    rbiDataDateSource: manifest.rbiDataDateSource,
    csvSha256: files['IFSC.csv'].sha256,
    branchCount: String(count),
    bankCount: String(codes.size),
    subletCount: String(rows.filter((r) => r.sponsor).length),
    schema: String(SCHEMA_VERSION),
  };
  for (const [k, v] of Object.entries(meta)) setMeta.run(k, v);
  db.exec('COMMIT');
  db.exec("INSERT INTO branch_search (branch_search) VALUES ('optimize')");
  db.exec('VACUUM');
  db.close();

  await mkdir(path.dirname(args.metaOut), { recursive: true });
  await writeFile(
    args.metaOut,
    `// Generated by scripts/build-ifsc-db.mjs from scripts/ifsc-source.json. Do not edit by hand.
// The full dataset metadata lives in the database's \`meta\` table.
export const DATASET_RELEASE = '${manifest.release}';
/** Bumped whenever the table layout changes, so installed copies of an older layout are not reused. */
export const DATASET_SCHEMA = ${SCHEMA_VERSION};
`
  );
  console.log(
    `Wrote ${count} branches across ${codes.size} bank codes from ${manifest.release} to ${path.relative(ROOT, args.out)}` +
      (skipped ? ` (skipped ${skipped} rows without a valid IFSC)` : '')
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
