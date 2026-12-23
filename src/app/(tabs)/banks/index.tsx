import { router, Stack } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useDeferredValue, useMemo, useState } from 'react';
import { View } from 'react-native';

import { AdAnchor } from '@/ads/ad-banner';
import { Callout, EmptyState, Field, ListRow, ListScreen, Loading, Note, Segmented } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAsync } from '@/hooks/use-async';
import { type BankSummary, CO_OPERATIVE_TYPES, describeBankType, filterBanks, listBanks } from '@/lib/directory';
import { NOT_LISTED } from '@/lib/ifsc';

type Kind = 'all' | 'coop' | 'sublet';
const KINDS: { value: Kind; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'coop', label: 'Co-operative' },
  { value: 'sublet', label: 'Sub-members' },
];

function bankSubtitle(b: BankSummary): string {
  const branches = `${b.branchCount.toLocaleString('en-IN')} ${b.branchCount === 1 ? 'branch' : 'branches'}`;
  return [describeBankType(b.type) ?? `Type: ${NOT_LISTED}`, branches].join(' · ');
}

export default function BanksScreen() {
  const db = useSQLiteContext();
  const banks = useAsync('banks', () => listBanks(db));
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const query = useDeferredValue(text);

  const shown = useMemo(() => {
    if (banks.status !== 'done') return [];
    const byKind = banks.data.filter((b) =>
      kind === 'coop' ? b.type !== null && CO_OPERATIVE_TYPES.includes(b.type) : kind === 'sublet' ? b.subletCount > 0 : true
    );
    return filterBanks(byKind, query);
  }, [banks, kind, query]);

  return (
    // Anchored under the list, so it never displaces a bank row and never scrolls with them.
    <AdAnchor placement="bank-directory" contentRows={shown.length}>
      <Stack.Screen options={{ title: 'Banks' }} />
      <ListScreen
        data={shown}
        keyExtractor={(b) => b.code}
        ListHeaderComponent={
          <View style={{ gap: Spacing.three, marginBottom: Spacing.three }}>
            <Field
              icon="search"
              onClear={() => setText('')}
              accessibilityLabel="Filter banks by name or code"
              placeholder="Bank name or 4-letter code"
              value={text}
              onChangeText={setText}
              autoCorrect={false}
            />
            <Segmented label="Bank kind" options={KINDS} value={kind} onChange={setKind} />
            {kind === 'sublet' && (
              <Note>
                Banks with IFSCs issued under another (sponsor) bank’s code, per the release’s sub-member (sublet)
                list. That list doesn’t cover every sub-member, so a bank missing here may still be one.
              </Note>
            )}
            {banks.status === 'loading' && <Loading label="Loading banks…" />}
            {banks.status === 'error' && (
              <Callout tone="danger" title="Couldn’t read the offline directory">
                This is a problem reading app storage, not a search result. Close and reopen the app, then try again.
              </Callout>
            )}
            {banks.status === 'done' && (
              <Note>
                {shown.length.toLocaleString('en-IN')} {shown.length === 1 ? 'bank' : 'banks'}
              </Note>
            )}
          </View>
        }
        ListEmptyComponent={
          banks.status === 'done' ? (
            <EmptyState
              icon="bank"
              title="No banks match"
              hint="Try a shorter name, the 4-letter code, or the All filter."
            />
          ) : undefined
        }
        renderItem={({ item }) => (
          <ListRow
            icon="bank"
            title={item.name ?? `Name ${NOT_LISTED}`}
            subtitle={bankSubtitle(item)}
            detail={item.subletCount > 0 ? `${item.code} · ${item.subletCount.toLocaleString('en-IN')} IFSCs under a sponsor’s code` : item.code}
            hint="Opens the bank profile"
            onPress={() => router.push({ pathname: '/bank/[code]', params: { code: item.code } })}
          />
        )}
      />
    </AdAnchor>
  );
}
