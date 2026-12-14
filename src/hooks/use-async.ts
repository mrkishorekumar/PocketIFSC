import { useEffect, useState } from 'react';

export type AsyncState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; data: T }
  | { status: 'error'; message: string };

/**
 * Runs `load` whenever `key` changes (pass `null` to skip). `key` must encode every input `load`
 * reads. Results are stored with their key, so stale results aren't shown for new input unless
 * `keepPrevious` is set (for refreshes of the same data).
 */
export function useAsync<T>(
  key: string | null,
  load: () => Promise<T>,
  options?: { keepPrevious?: boolean }
): AsyncState<T> {
  const [result, setResult] = useState<{ key: string; value: AsyncState<T> } | null>(null);

  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    load().then(
      (data) => !cancelled && setResult({ key, value: { status: 'done', data } }),
      (err: unknown) =>
        !cancelled &&
        setResult({ key, value: { status: 'error', message: err instanceof Error ? err.message : String(err) } })
    );
    return () => {
      cancelled = true;
    };
    // `key` stands in for everything `load` depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (key === null) return { status: 'idle' };
  if (result?.key === key) return result.value;
  // While refreshing, optionally keep showing the last result instead of flashing a loading state.
  if (options?.keepPrevious && result?.value.status === 'done') return result.value;
  return { status: 'loading' };
}
