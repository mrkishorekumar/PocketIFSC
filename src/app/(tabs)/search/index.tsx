import { Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useDeferredValue, useState } from 'react';

import { AdAnchor } from '@/ads/ad-banner';
import { BranchSummaryRow } from '@/components/branch-list';
import {
  Button,
  ButtonRow,
  Callout,
  EmptyState,
  Field,
  Heading,
  Loading,
  Note,
  PaymentFilter,
  Screen,
} from '@/components/ui';
import { useAsync } from '@/hooks/use-async';
import { useRecents, useUserData } from '@/hooks/user-data';
import { describeReported } from '@/lib/branch-format';
import { SEARCH_LIMIT, searchBranches, toFtsQuery } from '@/lib/directory';
import { addRecent } from '@/lib/user-store';

function RecentTexts({ onPick }: { onPick: (q: string) => void }) {
  const recents = useRecents();
  if (recents.status !== 'done') return null;
  const texts = recents.data.filter((r) => r.kind === 'text').slice(0, 8);
  if (!texts.length) return null;
  return (
    <>
      <Heading icon="history">Recent searches</Heading>
      <ButtonRow>
        {texts.map((r) => (
          <Button
            key={r.query}
            label={r.query}
            icon="history"
            accessibilityHint="Runs this search again"
            onPress={() => onPick(r.query)}
          />
        ))}
      </ButtonRow>
    </>
  );
}

function Search({ initial }: { initial: string }) {
  const db = useSQLiteContext();
  const { write } = useUserData();
  const [text, setText] = useState(initial);
  const [flags, setFlags] = useState(0);
  const query = useDeferredValue(text.trim());
  const fts = toFtsQuery(query);
  const results = useAsync(fts ? `${flags}:${fts}` : null, () => searchBranches(db, query, flags));
  const remember = () => {
    if (query) void write((u) => addRecent(u, 'text', query));
  };

  // The banner sits under the results, never between them, and `ads/policy.ts` keeps it away
  // while the keyboard is up or the result list is short.
  const resultRows = results.status === 'done' ? results.data.length : 0;

  return (
    <AdAnchor placement="search-results" contentRows={resultRows}>
      <Screen>
        <Stack.Screen options={{ title: 'Search branches' }} />
        <Field
          icon="search"
          onClear={() => setText('')}
          accessibilityLabel="Search bank, branch, place or address"
          accessibilityHint="For example Canara Bank Jayanagar"
          placeholder="e.g. Canara Bank Jayanagar"
          value={text}
          onChangeText={setText}
          onSubmitEditing={remember}
          autoCorrect={false}
          returnKeyType="search"
        />
        <PaymentFilter value={flags} onChange={setFlags} />
        {!fts && (
          <>
            <Note>Type words from the bank name, branch, locality, city or address. Every word must match.</Note>
            <RecentTexts onPick={setText} />
          </>
        )}
        {fts && results.status === 'loading' && <Loading label="Searching…" />}
        {results.status === 'error' && (
          <Callout tone="danger" title="Couldn’t read the offline directory">
            This is a problem reading app storage, not a search result. Close and reopen the app, then try again.
          </Callout>
        )}
        {results.status === 'done' && results.data.length === 0 && (
          <EmptyState
            title="No matching branches in this dataset"
            hint="Every word has to match. Try fewer words, or check the spelling of the bank, branch or place."
          />
        )}
        {results.status === 'done' && results.data.length > 0 && (
          <>
            <Heading icon="branch">
              {results.data.length >= SEARCH_LIMIT
                ? `Top ${SEARCH_LIMIT} matches – add words to narrow down`
                : `${results.data.length} matching ${results.data.length === 1 ? 'branch' : 'branches'}`}
            </Heading>
            {flags !== 0 && <Note>Payment filters use support reported in the dataset, not live availability.</Note>}
            {results.data.map((b) => (
              <BranchSummaryRow key={b.ifsc} branch={b} extra={describeReported(b.flags)} onOpen={remember} />
            ))}
          </>
        )}
      </Screen>
    </AdAnchor>
  );
}

export default function SearchScreen() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  return <Search key={q ?? ''} initial={q ?? ''} />;
}
