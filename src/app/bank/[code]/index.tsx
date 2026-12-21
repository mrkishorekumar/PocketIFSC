import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { toParam } from '@/components/branch-list';
import {
  Button,
  ButtonRow,
  Callout,
  Card,
  CardTitle,
  CopiedNote,
  Detail,
  Heading,
  ListRow,
  Loading,
  Note,
  Screen,
  useCopyFeedback,
} from '@/components/ui';
import { useAsync } from '@/hooks/use-async';
import { type BankProfile, describeBankType, getBankProfile, type RelatedBank } from '@/lib/directory';
import { displayValue, NOT_LISTED } from '@/lib/ifsc';

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

function Related({ title, banks, note }: { title: string; banks: RelatedBank[]; note: string }) {
  if (!banks.length) return null;
  return (
    <>
      <Heading icon="bank">{title}</Heading>
      <Note>{note}</Note>
      {banks.map((b) => (
        <ListRow
          key={b.code}
          icon="bank"
          title={displayValue(b.name)}
          subtitle={plural(b.count, 'IFSC', 'IFSCs')}
          detail={b.code}
          hint="Opens that bank’s profile"
          onPress={() => router.push({ pathname: '/bank/[code]', params: { code: b.code } })}
        />
      ))}
    </>
  );
}

function Profile({ bank }: { bank: BankProfile }) {
  const { copied, copy } = useCopyFeedback();
  return (
    <Screen>
      <Stack.Screen options={{ title: bank.code }} />
      <Card>
        <CardTitle>{bank.name ?? `Name: ${NOT_LISTED}`}</CardTitle>
        <Detail label="Bank code" value={bank.code} mono />
        <Detail label="Reported type" value={describeBankType(bank.type)} />
        <Detail label="Branches in this dataset" value={bank.branchCount.toLocaleString('en-IN')} />
        <Note>Type and counts are as reported in the bundled dataset.</Note>
      </Card>

      <Related
        title="Sub-member banks using this code"
        banks={bank.subMembers}
        note="From the release’s sub-member (sublet) list, which the source says isn’t complete. Other banks may also use this code."
      />
      <Related
        title="Sponsor bank codes used"
        banks={bank.sponsors}
        note="Some of this bank’s IFSCs are issued under these banks’ codes, per the release’s sub-member (sublet) list."
      />

      <Heading icon="globe">Published SWIFT/BIC codes</Heading>
      {bank.swiftCodes.length === 0 ? (
        <Note>{NOT_LISTED} – the dataset publishes no SWIFT/BIC for this bank.</Note>
      ) : (
        <>
          <ButtonRow>
            {bank.swiftCodes.slice(0, 20).map((s) => (
              <Button
                key={s.swift}
                label={copied === `SWIFT/BIC ${s.swift}` ? 'Copied' : `${s.swift} (${s.count})`}
                icon={copied === `SWIFT/BIC ${s.swift}` ? 'check' : 'copy'}
                accessibilityLabel={`Copy SWIFT/BIC ${s.swift}, listed for ${plural(s.count, 'branch', 'branches')}`}
                onPress={() => copy(`SWIFT/BIC ${s.swift}`, s.swift)}
              />
            ))}
          </ButtonRow>
          {bank.swiftCodes.length > 20 && (
            <Note>
              {plural(bank.swiftCodes.length - 20, 'more code', 'more codes')} – look them up in the Lookup tab’s SWIFT/BIC mode.
            </Note>
          )}
          <CopiedNote copied={copied} />
        </>
      )}

      <Heading icon="branch">Browse branches by state</Heading>
      {bank.states.map((s) => (
        <ListRow
          key={s.name ?? '~'}
          icon="branch"
          title={s.name ?? `State ${NOT_LISTED}`}
          subtitle={plural(s.count, 'branch', 'branches')}
          hint="Shows districts in this state"
          onPress={() =>
            router.push({ pathname: '/bank/[code]/[state]', params: { code: bank.code, state: toParam(s.name) } })
          }
        />
      ))}
    </Screen>
  );
}

export default function BankProfileScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const db = useSQLiteContext();
  const profile = useAsync(`bank:${code}`, () => getBankProfile(db, code));
  if (profile.status === 'done' && profile.data) return <Profile bank={profile.data} />;
  return (
    <Screen>
      <Stack.Screen options={{ title: code }} />
      {profile.status === 'error' ? (
        <Callout tone="danger" title="Couldn’t read the offline directory">
          This is a problem reading app storage, not a search result. Close and reopen the app, then try again.
        </Callout>
      ) : profile.status === 'done' ? (
        <Callout tone="accent" icon="noResults" title="Not found in this dataset">
          {`Bank code ${code} isn’t in this dataset.`}
        </Callout>
      ) : (
        <Loading />
      )}
    </Screen>
  );
}
