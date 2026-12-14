// Test-only helpers: run library code against node:sqlite, and build fixture databases with the real importer.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

import type { IfscDatabase } from './ifsc';
import type { UserDatabase } from './user-store';

type Params = (string | number | null)[];

export function adapt(sqlite: DatabaseSync): IfscDatabase {
  return {
    getFirstAsync: async <T,>(source: string, params: Params) =>
      (sqlite.prepare(source).get(...(params as SQLInputValue[])) as T | undefined) ?? null,
    getAllAsync: async <T,>(source: string, params: Params) =>
      sqlite.prepare(source).all(...(params as SQLInputValue[])) as T[],
  };
}

export function adaptUser(sqlite: DatabaseSync): UserDatabase {
  return {
    execAsync: async (source: string) => {
      sqlite.exec(source);
    },
    runAsync: async (source: string, params: Params) => {
      sqlite.prepare(source).run(...(params as SQLInputValue[]));
    },
    getAllAsync: async <T,>(source: string, params: Params) =>
      sqlite.prepare(source).all(...(params as SQLInputValue[])) as T[],
  };
}

export const BUNDLED_DB = path.join(__dirname, '../../assets/data/ifsc.db');
const SCRIPT = path.join(__dirname, '../../scripts/build-ifsc-db.mjs');
export const CSV_HEADER = 'BANK,IFSC,BRANCH,CENTRE,DISTRICT,STATE,ADDRESS,CONTACT,IMPS,RTGS,CITY,ISO3166,NEFT,MICR,UPI,SWIFT';

export type FixtureFiles = {
  csvRows: string[];
  banknames?: Record<string, string>;
  sublet?: Record<string, string>;
  banks?: Record<string, object>;
  release?: string;
};

export type Fixture = { dir: string; dbPath: string; result: ReturnType<typeof spawnSync>; cleanup: () => void };

/** Writes release files, pins their checksums in a manifest and runs scripts/build-ifsc-db.mjs. */
export function buildFixture(files: FixtureFiles, tamper?: (manifest: { files: Record<string, { sha256: string }> }) => void): Fixture {
  const dir = mkdtempSync(path.join(tmpdir(), 'ifsc-build-'));
  const write = (name: string, body: string) => writeFileSync(path.join(dir, name), body);
  write('IFSC.csv', [CSV_HEADER, ...files.csvRows].join('\n'));
  write('banknames.json', JSON.stringify(files.banknames ?? {}));
  write('sublet.json', JSON.stringify(files.sublet ?? {}));
  write('banks.json', JSON.stringify(files.banks ?? {}));
  const sha = (name: string) => createHash('sha256').update(readFileSync(path.join(dir, name))).digest('hex');
  const release = files.release ?? 'v0.0.1';
  const manifest = {
    release,
    sourceUrl: `https://example.test/${release}`,
    licence: 'MIT',
    rbiDataDate: '2026-01-01',
    rbiDataDateSource: 'test fixture',
    files: Object.fromEntries(
      ['IFSC.csv', 'banknames.json', 'sublet.json', 'banks.json'].map((n) => [n, { url: 'unused', sha256: sha(n) }])
    ),
  };
  tamper?.(manifest);
  write('source.json', JSON.stringify(manifest));
  const dbPath = path.join(dir, 'out.db');
  const result = spawnSync(
    process.execPath,
    [SCRIPT, '--source', path.join(dir, 'source.json'), '--from', dir, '--out', dbPath, '--meta-out', path.join(dir, 'meta.ts')],
    { encoding: 'utf8' }
  );
  return { dir, dbPath, result, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}
