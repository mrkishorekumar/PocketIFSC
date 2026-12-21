import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { View } from 'react-native';

import { fromParam, toParam } from '@/components/branch-list';
import { Callout, EmptyState, Heading, ListRow, ListScreen, Loading } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAsync } from '@/hooks/use-async';
import { listDistricts } from '@/lib/directory';
import { NOT_LISTED } from '@/lib/ifsc';

export default function DistrictsScreen() {
  const params = useLocalSearchParams<{ code: string; state: string }>();
  const code = params.code;
  const state = fromParam(params.state);
  const db = useSQLiteContext();
  const districts = useAsync(`districts:${code}:${params.state}`, () => listDistricts(db, code, state));
  const stateName = state ?? `State ${NOT_LISTED}`;
  return (
    <>
      <Stack.Screen options={{ title: stateName }} />
      <ListScreen
        data={districts.status === 'done' ? districts.data : []}
        keyExtractor={(d) => d.name ?? '~'}
        ListHeaderComponent={
          <View style={{ gap: Spacing.two, marginBottom: Spacing.three }}>
            <Heading icon="branch">{`${code} · ${stateName}: choose a district`}</Heading>
            {districts.status === 'loading' && <Loading />}
            {districts.status === 'error' && (
              <Callout tone="danger" title="Couldn’t read the offline directory">
                This is a problem reading app storage, not a search result. Close and reopen the app, then try again.
              </Callout>
            )}
          </View>
        }
        ListEmptyComponent={
          districts.status === 'done' ? (
            <EmptyState title="No districts listed" hint="This dataset lists no districts for this bank in this state." />
          ) : undefined
        }
        renderItem={({ item }) => (
          <ListRow
            icon="branch"
            title={item.name ?? `District ${NOT_LISTED}`}
            subtitle={`${item.count.toLocaleString('en-IN')} ${item.count === 1 ? 'branch' : 'branches'}`}
            hint="Shows branches in this district"
            onPress={() =>
              router.push({
                pathname: '/bank/[code]/[state]/[district]',
                params: { code, state: params.state, district: toParam(item.name) },
              })
            }
          />
        )}
      />
    </>
  );
}
