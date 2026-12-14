import { Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { View } from 'react-native';

import { BranchSummaryRow, fromParam } from '@/components/branch-list';
import { Heading, ListScreen, Note, PaymentFilter } from '@/components/ui';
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
    <>
      <Stack.Screen options={{ title: district ?? `District ${NOT_LISTED}` }} />
      <ListScreen
        data={branches.status === 'done' ? branches.data : []}
        keyExtractor={(b) => b.ifsc}
        ListHeaderComponent={
          <View style={{ gap: 8, marginBottom: 12 }}>
            <Heading>{`${code} · ${place}`}</Heading>
            <PaymentFilter value={flags} onChange={setFlags} />
            {flags !== 0 && <Note>Filters use support reported in the dataset, not live availability.</Note>}
            {branches.status === 'loading' && <Note>Loading…</Note>}
            {branches.status === 'error' && (
              <Note tone="danger">Couldn’t read the offline directory. Close and reopen the app, then try again.</Note>
            )}
            {count !== null && (
              <Note>{count === 0 ? 'No branches match these filters.' : `${count.toLocaleString('en-IN')} ${count === 1 ? 'branch' : 'branches'}`}</Note>
            )}
          </View>
        }
        renderItem={({ item }) => <BranchSummaryRow branch={item} extra={describeReported(item.flags)} />}
      />
    </>
  );
}
