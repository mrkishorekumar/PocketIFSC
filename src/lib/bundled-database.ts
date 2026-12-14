import { Asset } from 'expo-asset';
import { importDatabaseFromAssetAsync, type SQLiteDatabase } from 'expo-sqlite';

import { DATASET_RELEASE, DATASET_SCHEMA } from '@/data/dataset-meta';

// The file name includes the dataset release and table layout, so an app update with new data or a
// new layout gets a fresh copy instead of reusing an older one.
export const DATABASE_NAME = `ifsc-${DATASET_RELEASE}-s${DATASET_SCHEMA}.db`;
const REQUIRED_TABLES = ['meta', 'banks', 'labels', 'places', 'branches', 'branch_search'];

const DATABASE_ASSET: number = require('@/assets/data/ifsc.db');

let ready: Promise<void> | null = null;

/**
 * Copies the database embedded in the app binary into app storage (first launch only).
 * Branch data never comes from the network: release builds refuse a non-embedded asset.
 * In development, Metro serves the same bundled file from your computer.
 */
export function prepareBundledDatabase(): Promise<void> {
  ready ??= (async () => {
    const asset = Asset.fromModule(DATABASE_ASSET);
    if (!__DEV__ && /^https?:/i.test(asset.uri)) {
      throw new Error('The IFSC database is not embedded in this build.');
    }
    await importDatabaseFromAssetAsync(DATABASE_NAME, { assetId: DATABASE_ASSET });
  })().catch((error: unknown) => {
    ready = null;
    throw error;
  });
  return ready;
}

/** Fails fast if the opened file is not the bundled directory (e.g. an empty, newly created DB). */
export async function assertBundledDatabase(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN (${REQUIRED_TABLES.map(() => '?').join(', ')})`,
    REQUIRED_TABLES
  );
  if (row?.n !== REQUIRED_TABLES.length) throw new Error('The offline IFSC database is missing or incomplete.');
}
