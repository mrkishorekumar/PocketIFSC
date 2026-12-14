import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { type DatasetMeta, readDatasetMeta } from '@/lib/ifsc';

export function useDatasetMeta(): DatasetMeta | null {
  const db = useSQLiteContext();
  const [meta, setMeta] = useState<DatasetMeta | null>(null);
  useEffect(() => {
    let cancelled = false;
    readDatasetMeta(db)
      .catch(() => null)
      .then((m) => {
        if (!cancelled) setMeta(m);
      });
    return () => {
      cancelled = true;
    };
  }, [db]);
  return meta;
}

export function describeDataDate(meta: DatasetMeta | null): string | null {
  if (!meta?.rbiDataDate) return null;
  return `RBI list of ${meta.rbiDataDate}${meta.release ? ` (Razorpay IFSC ${meta.release})` : ''}`;
}
