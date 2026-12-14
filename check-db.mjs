// Checks that the bundled IFSC database exists and matches the release pinned in scripts/ifsc-source.json.
// Read-only and offline. Rebuild a stale or missing database with `npm run data:build`.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const DB_PATH = 'assets/data/ifsc.db';
const REQUIRED_TABLES = ['meta', 'banks', 'labels', 'places', 'branches', 'branch_search'];

function fail(message) {
  console.error(`check-db: ${message}\nRebuild it with: npm run data:build`);
  process.exit(1);
}

if (!existsSync(DB_PATH) || statSync(DB_PATH).size === 0) fail(`${DB_PATH} is missing or empty.`);

const source = JSON.parse(readFileSync('scripts/ifsc-source.json', 'utf8'));
const db = new DatabaseSync(DB_PATH, { readOnly: true });
try {
  const tables = new Set(
    db.prepare(`SELECT name FROM sqlite_master WHERE type IN ('table', 'view')`).all().map((r) => r.name)
  );
  const missing = REQUIRED_TABLES.filter((t) => !tables.has(t));
  if (missing.length) fail(`${DB_PATH} is missing tables: ${missing.join(', ')}.`);

  const meta = Object.fromEntries(db.prepare('SELECT key, value FROM meta').all().map((r) => [r.key, r.value]));
  if (meta.release !== source.release) {
    fail(`${DB_PATH} was built from ${meta.release ?? 'an unknown release'}, but ${source.release} is pinned.`);
  }
  if (meta.csvSha256 !== source.files['IFSC.csv'].sha256) {
    fail(`${DB_PATH} IFSC.csv checksum does not match the pinned checksum.`);
  }
  console.log(
    `check-db: ${DB_PATH} OK (${meta.release}, RBI date ${meta.rbiDataDate}, ${meta.branchCount} branches).`
  );
} finally {
  db.close();
}
