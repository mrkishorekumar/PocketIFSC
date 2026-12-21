#!/usr/bin/env node
// Checks the bundled branch directory (assets/data/ifsc.db) without touching the network:
// that it is there and intact, that it still matches the release pinned in
// scripts/ifsc-source.json and the constants in src/data/dataset-meta.ts, and that the data
// obeys the rules the app relies on (codes kept as text, missing values NULL, FTS usable).
//
// Run it with `npm run data:check`. Rebuild with `npm run data:build` when it fails on a
// mismatch after changing the pin.
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DB_PATH = path.join(ROOT, 'assets/data/ifsc.db');
const SOURCE_PATH = path.join(ROOT, 'scripts/ifsc-source.json');
const META_TS_PATH = path.join(ROOT, 'src/data/dataset-meta.ts');

// The adapter in src/lib/bundled-database.ts refuses to open a database missing any of these.
const REQUIRED_TABLES = ['meta', 'banks', 'labels', 'places', 'branches', 'branch_search'];
const REQUIRED_INDEXES = ['branches_browse', 'branches_micr', 'branches_swift', 'branches_sponsor'];
const REQUIRED_META = [
  'release',
  'sourceUrl',
  'licence',
  'rbiDataDate',
  'rbiDataDateSource',
  'csvSha256',
  'branchCount',
  'bankCount',
  'subletCount',
  'schema',
];
// Columns that must never hold '' or a placeholder string: missing data is NULL everywhere.
const NULLABLE_TEXT = ['branch', 'address', 'contact', 'micr', 'swift', 'sponsor_code'];

const failures = [];
const check = (ok, message) => {
  if (!ok) failures.push(message);
};

function readConstant(source, name) {
  const match = new RegExp(`export const ${name} = '?([^';\\n]+)'?;`).exec(source);
  if (!match) throw new Error(`${name} not found in ${path.relative(ROOT, META_TS_PATH)}`);
  return match[1];
}

async function main() {
  const info = await stat(DB_PATH).catch(() => null);
  if (!info?.isFile()) {
    throw new Error(
      `Missing ${path.relative(ROOT, DB_PATH)}. It is committed to the repo; restore it with git, ` +
        'or rebuild it with `npm run data:build` (that one needs network access).'
    );
  }
  // A real directory of every Indian bank branch is tens of megabytes; anything tiny is a stub.
  check(info.size > 8 * 1024 * 1024, `${path.relative(ROOT, DB_PATH)} is only ${info.size} bytes; it looks truncated`);

  const manifest = JSON.parse(await readFile(SOURCE_PATH, 'utf8'));
  const metaTs = await readFile(META_TS_PATH, 'utf8');
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  try {
    const integrity = db.prepare('PRAGMA integrity_check').get();
    check(
      Object.values(integrity ?? {})[0] === 'ok',
      `SQLite integrity_check failed: ${JSON.stringify(integrity)}`
    );

    const objects = db.prepare("SELECT name, type FROM sqlite_master WHERE type IN ('table', 'index')").all();
    const names = new Set(objects.map((o) => o.name));
    for (const table of REQUIRED_TABLES) check(names.has(table), `Missing table: ${table}`);
    for (const index of REQUIRED_INDEXES) check(names.has(index), `Missing index: ${index}`);
    if (failures.length) return; // Later queries assume the schema is there.

    const meta = Object.fromEntries(db.prepare('SELECT key, value FROM meta').all().map((r) => [r.key, r.value]));
    for (const key of REQUIRED_META) check(key in meta, `Missing meta row: ${key}`);

    // The database, the pin and the generated constants all have to name one release. A stale
    // pair here is how a build ships data that the About screen misdescribes.
    const pinned = {
      release: manifest.release,
      sourceUrl: manifest.sourceUrl,
      licence: manifest.licence,
      rbiDataDate: manifest.rbiDataDate,
      rbiDataDateSource: manifest.rbiDataDateSource,
      csvSha256: manifest.files['IFSC.csv'].sha256,
    };
    for (const [key, want] of Object.entries(pinned)) {
      check(
        meta[key] === want,
        `meta.${key} is ${JSON.stringify(meta[key])} but scripts/ifsc-source.json pins ${JSON.stringify(want)}. ` +
          'Rebuild with `npm run data:build`.'
      );
    }
    check(
      readConstant(metaTs, 'DATASET_RELEASE') === meta.release,
      `DATASET_RELEASE is ${readConstant(metaTs, 'DATASET_RELEASE')} but the database holds ${meta.release}`
    );
    check(
      readConstant(metaTs, 'DATASET_SCHEMA') === meta.schema,
      `DATASET_SCHEMA is ${readConstant(metaTs, 'DATASET_SCHEMA')} but the database holds schema ${meta.schema}`
    );

    const counted = {
      branchCount: db.prepare('SELECT count(*) AS n FROM branches').get().n,
      bankCount: db.prepare('SELECT count(*) AS n FROM banks').get().n,
      subletCount: db.prepare('SELECT count(*) AS n FROM branches WHERE sponsor_code IS NOT NULL').get().n,
    };
    for (const [key, n] of Object.entries(counted)) {
      check(String(n) === meta[key], `meta.${key} says ${meta[key]} but the tables hold ${n}`);
    }
    check(counted.branchCount > 100_000, `Only ${counted.branchCount} branches; the import looks incomplete`);


    // IFSC, MICR and SWIFT are TEXT so leading zeroes survive. A numeric column would silently
    // turn MICR 011002001 into 11002001, which is the bug this check exists for.
    for (const column of ['ifsc', 'micr', 'swift']) {
      const wrong = db
        .prepare(`SELECT count(*) AS n FROM branches WHERE ${column} IS NOT NULL AND typeof(${column}) <> 'text'`)
        .get().n;
      check(wrong === 0, `${wrong} branches store ${column} as something other than text`);
    }
    // Every MICR in the source is 9 characters. Parsing one as a number would drop a leading
    // zero and leave 8, so a wrong length here is the signature of exactly that bug. The source
    // is not all digits (at least one record reads 'X'), so this does not assert digits.
    const shortMicr = db.prepare('SELECT count(*) AS n FROM branches WHERE micr IS NOT NULL AND length(micr) <> 9').get().n;
    check(shortMicr === 0, `${shortMicr} branches have a MICR that is not 9 characters long`);
    const badIfsc = db
      .prepare("SELECT count(*) AS n FROM branches WHERE ifsc NOT GLOB '[A-Z][A-Z][A-Z][A-Z]0*' OR length(ifsc) <> 11")
      .get().n;
    check(badIfsc === 0, `${badIfsc} branches have an IFSC that is not 4 letters, then 0, then 6 characters`);

    // Missing data is NULL, never '' or a made-up string; "Not listed" is added at display time.
    for (const column of NULLABLE_TEXT) {
      const blank = db.prepare(`SELECT count(*) AS n FROM branches WHERE ${column} = ''`).get().n;
      check(blank === 0, `${blank} branches store '' in ${column}; missing values must be NULL`);
    }

    // The queries the app actually runs, against the data it will actually ship.
    const sample = db.prepare("SELECT id, ifsc, branch FROM branches WHERE branch GLOB '[A-Za-z]*' ORDER BY id LIMIT 1").get();
    const found = db.prepare('SELECT ifsc FROM branches WHERE ifsc = ?').get(sample.ifsc);
    check(found?.ifsc === sample.ifsc, `Exact IFSC lookup failed for ${sample.ifsc}`);

    // The index is contentless (content = ''), so it cannot be scanned or counted: the only way
    // to prove it works is to search it and look for a row we know is in there.
    const hits = db.prepare("SELECT count(*) AS n FROM branch_search WHERE branch_search MATCH 'bank'").get().n;
    check(hits > 0, 'Full-text search for "bank" returned nothing; the FTS index is not usable');
    const token = sample.branch.split(/[^A-Za-z0-9]+/).find((w) => w.length > 3);
    if (token) {
      const ids = db
        .prepare('SELECT rowid AS id FROM branch_search WHERE branch_search MATCH ?')
        .all(`branch: "${token}"`)
        .map((r) => r.id);
      check(
        ids.includes(sample.id),
        `Searching for “${token}” did not return branch ${sample.ifsc}, which is named “${sample.branch}”`
      );
    }

    if (!failures.length) {
      console.log(
        `OK: ${path.relative(ROOT, DB_PATH)} – ${counted.branchCount.toLocaleString('en-IN')} branches, ` +
          `${counted.bankCount.toLocaleString('en-IN')} bank codes, release ${meta.release} ` +
          `(RBI data ${meta.rbiDataDate}), schema ${meta.schema}.`
      );
    }
  } finally {
    db.close();
  }
}

main()
  .then(() => {
    if (failures.length) {
      console.error(`Bundled database check failed (${failures.length}):`);
      for (const f of failures) console.error(`  - ${f}`);
      process.exit(1);
    }
  })
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
