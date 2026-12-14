import { openDatabaseAsync, type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { createContext, use, useCallback, useContext, useMemo, useState } from 'react';

import { DATASET_RELEASE } from '@/data/dataset-meta';
import { useAsync } from '@/hooks/use-async';
import { findBranch } from '@/lib/ifsc';
import {
  initUserDatabase,
  listRecents,
  listSaved,
  type RecentSearch,
  type ReviewedSaved,
  reviewSaved,
  USER_DATABASE_NAME,
} from '@/lib/user-store';

// Saved branches and recent searches live in their own on-device database, separate from the
// bundled directory, so they survive data updates. Nothing leaves the device.
let userDb: Promise<SQLiteDatabase> | null = null;
function openUserDatabase(): Promise<SQLiteDatabase> {
  userDb ??= (async () => {
    const db = await openDatabaseAsync(USER_DATABASE_NAME);
    await initUserDatabase(db);
    return db;
  })().catch((error: unknown) => {
    userDb = null;
    throw error;
  });
  return userDb;
}

type UserData = {
  db: SQLiteDatabase;
  /** Incremented after every write so readers re-query. */
  version: number;
  /** Runs a write against the user database, then refreshes readers. */
  write: (fn: (db: SQLiteDatabase) => Promise<unknown>) => Promise<void>;
};

const UserDataContext = createContext<UserData | null>(null);

export function UserDataProvider({ children }: { children: React.ReactNode }) {
  const db = use(openUserDatabase());
  const [version, setVersion] = useState(0);
  const write = useCallback(
    async (fn: (db: SQLiteDatabase) => Promise<unknown>) => {
      try {
        await fn(db);
      } finally {
        setVersion((v) => v + 1);
      }
    },
    [db]
  );
  const value = useMemo(() => ({ db, version, write }), [db, version, write]);
  return <UserDataContext value={value}>{children}</UserDataContext>;
}

export function useUserData(): UserData {
  const ctx = useContext(UserDataContext);
  if (!ctx) throw new Error('useUserData must be used inside UserDataProvider');
  return ctx;
}

/** Saved branches, each compared with the bundled data of this build. */
export function useReviewedSaved() {
  const { db, version } = useUserData();
  const directory = useSQLiteContext();
  return useAsync<ReviewedSaved[]>(`saved:${version}:${DATASET_RELEASE}`, async () =>
    reviewSaved(await listSaved(db), (ifsc) => findBranch(directory, ifsc)), { keepPrevious: true }
  );
}

export function useRecents() {
  const { db, version } = useUserData();
  return useAsync<RecentSearch[]>(`recents:${version}`, () => listRecents(db), { keepPrevious: true });
}
