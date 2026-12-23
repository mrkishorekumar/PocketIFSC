import { Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { View } from 'react-native';

import { AdAnchor } from '@/ads/ad-banner';
import { BranchSummaryRow, fromParam } from '@/components/branch-list';
import { Callout, EmptyState, Heading, ListScreen, Loading, Note, PaymentFilter } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAsync } from '@/hooks/use-async';
import { describeReported } from '@/lib/branch-format';
import { listBranchesInDistrict } from '@/lib/directory';
import { joinLocation, NOT_LISTED } from '@/lib/ifsc';

export default function DistrictBranchesScreen() {
  const params = useLocalSearchParams<{ code: string; state: string; district: string }>();
  const { code } = params;
  const state = fromParam(params.state);
  const district = fromParam(params.district);
  const db = useSQLiteContext();
  const [flags, setFlags] = useState(0);
  const branches = useAsync(`branches:${code}:${params.state}:${params.district}:${flags}`, () =>
    listBranchesInDistrict(db, code, state, district, flags)
  );
  const place =
    joinLocation(district ?? `District ${NOT_LISTED}`, state ?? `State ${NOT_LISTED}`) ?? NOT_LISTED;
  const count = branches.status === 'done' ? branches.data.length : null;
  return (
    <AdAnchor placement="branch-list" contentRows={count ?? 0}>
      <Stack.Screen options={{ title: district ?? `District ${NOT_LISTED}` }} />
      <ListScreen
        data={branches.status === 'done' ? branches.data : []}
        keyExtractor={(b) => b.ifsc}
        ListHeaderComponent={
          <View style={{ gap: Spacing.two, marginBottom: Spacing.three }}>
            <Heading icon="branch">{`${code} · ${place}`}</Heading>
            <PaymentFilter value={flags} onChange={setFlags} />
            {flags !== 0 && <Note>Filters use support reported in the dataset, not live availability.</Note>}
            {branches.status === 'loading' && <Loading />}
            {branches.status === 'error' && (
              <Callout tone="danger" title="Couldn’t read the offline directory">
                This is a problem reading app storage, not a search result. Close and reopen the app, then try again.
              </Callout>
            )}
            {count !== null && count > 0 && (
              <Note>{`${count.toLocaleString('en-IN')} ${count === 1 ? 'branch' : 'branches'}`}</Note>
            )}
          </View>
        }
        ListEmptyComponent={
          branches.status === 'done' ? (
            <EmptyState
              title="No branches match"
              hint={flags === 0 ? 'This dataset lists no branches here.' : 'Turn off a payment filter to see more.'}
            />
          ) : undefined
        }
        renderItem={({ item }) => <BranchSummaryRow branch={item} extra={describeReported(item.flags)} />}
      />
    </AdAnchor>
  );
}
