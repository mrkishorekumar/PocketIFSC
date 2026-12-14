import { router } from 'expo-router';

import { ListRow } from '@/components/ui';
import type { BranchSummary } from '@/lib/directory';
import { displayValue, joinLocation, NOT_LISTED } from '@/lib/ifsc';

/** "City · District, State" – enough to tell same-named branches apart. */
export function placeLine(b: { city: string | null; district: string | null; state: string | null }): string {
  const area = joinLocation(b.district, b.state);
  const city = b.city && b.city !== b.district ? b.city : null;
  return [city, area].filter(Boolean).join(' · ') || `Location: ${NOT_LISTED}`;
}

export function openBranch(ifsc: string) {
  router.push({ pathname: '/branch/[ifsc]', params: { ifsc } });
}

export function BranchSummaryRow({
  branch,
  extra,
  onOpen,
}: {
  branch: BranchSummary;
  extra?: string;
  onOpen?: () => void;
}) {
  return (
    <ListRow
      title={`${displayValue(branch.bankName)} – ${displayValue(branch.branch)}`}
      subtitle={placeLine(branch)}
      detail={extra ? `${branch.ifsc} · ${extra}` : branch.ifsc}
      hint="Opens branch details"
      onPress={() => {
        onOpen?.();
        openBranch(branch.ifsc);
      }}
    />
  );
}

// Route params can't carry null, so "Not listed" state/district buckets use a marker value.
const NONE = '~';
export const toParam = (value: string | null) => value ?? NONE;
export const fromParam = (value: string | string[] | undefined) => {
  const v = Array.isArray(value) ? value[0] : value;
  return v === undefined || v === NONE ? null : v;
};
