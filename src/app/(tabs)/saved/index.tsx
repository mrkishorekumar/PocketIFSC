import { router, Stack } from 'expo-router';
import { AccessibilityInfo, Alert } from 'react-native';

import { Button, ButtonRow, Callout, EmptyState, Heading, ListRow, Loading, Note, Screen } from '@/components/ui';
import { DATASET_RELEASE } from '@/data/dataset-meta';
import { useRecents, useReviewedSaved, useUserData } from '@/hooks/user-data';
import { displayValue } from '@/lib/ifsc';
import { clearRecents, clearSaved, type RecentSearch, removeRecent, type ReviewedSaved } from '@/lib/user-store';

function statusText(s: ReviewedSaved): string | null {
  switch (s.status.kind) {
    case 'unchanged':
      return null;
    case 'changed':
      return `Changed in this data version: ${s.status.changes.map((c) => c.label).join(', ')}`;
    case 'not-listed':
      return 'Not listed in this data version (doesn’t mean closed)';
  }
}

function confirm(title: string, message: string, action: string, onConfirm: () => void) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, style: 'destructive', onPress: onConfirm },
  ]);
}

function rerun(r: RecentSearch) {
  if (r.kind === 'text') router.navigate({ pathname: '/search', params: { q: r.query } });
  else router.navigate({ pathname: '/', params: { mode: r.kind, q: r.query } });
}

export default function SavedScreen() {
  const { write } = useUserData();
  const saved = useReviewedSaved();
  const recents = useRecents();
  const flagged = saved.status === 'done' ? saved.data.filter((s) => s.status.kind !== 'unchanged').length : 0;

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Saved' }} />
      <Note>Saved branches and recent searches stay on this device. There’s no account and nothing is uploaded.</Note>

      <Heading icon="starFilled">Saved branches</Heading>
      {(saved.status === 'loading' || saved.status === 'idle') && <Loading label="Loading saved branches…" />}
      {saved.status === 'error' && (
        <Callout tone="danger" title="Couldn’t read saved branches">Close and reopen the app, then try again.</Callout>
      )}
      {saved.status === 'done' && saved.data.length === 0 && (
        <EmptyState
          icon="star"
          title="Nothing saved yet"
          hint="Open a branch and tap “Save branch” to keep it here, on this device."
        />
      )}
      {flagged > 0 && (
        <Callout tone="danger" title="Some saved entries differ from this data version">
          {`${flagged} saved ${flagged === 1 ? 'entry differs' : 'entries differ'} from the bundled data (${DATASET_RELEASE}). Open one to see what changed. Your saved copies are kept.`}
        </Callout>
      )}
      {saved.status === 'done' &&
        saved.data.map((s) => (
          <ListRow
            key={s.ifsc}
            icon={s.status.kind === 'unchanged' ? 'starFilled' : 'warning'}
            title={s.label ?? `${displayValue(s.snapshot.bankName)} – ${displayValue(s.snapshot.branch)}`}
            subtitle={
              [s.label ? `${displayValue(s.snapshot.bankName)} – ${displayValue(s.snapshot.branch)}` : null, statusText(s)]
                .filter(Boolean)
                .join('\n') || null
            }
            detail={s.ifsc}
            hint="Opens branch details"
            onPress={() => router.push({ pathname: '/branch/[ifsc]', params: { ifsc: s.ifsc } })}
          />
        ))}
      {saved.status === 'done' && saved.data.length > 0 && (
        <Button
          label="Clear all saved branches"
          icon="trash"
          danger
          onPress={() =>
            confirm('Clear all saved branches?', 'This removes every saved branch and label from this device.', 'Clear all', () =>
              write(async (db) => {
                await clearSaved(db);
                AccessibilityInfo.announceForAccessibility('All saved branches cleared');
              })
            )
          }
        />
      )}

      <Heading icon="history">Recent searches</Heading>
      {(recents.status === 'loading' || recents.status === 'idle') && <Loading label="Loading recent searches…" />}
      {recents.status === 'error' && (
        <Callout tone="danger" title="Couldn’t read recent searches">Close and reopen the app, then try again.</Callout>
      )}
      {recents.status === 'done' && recents.data.length === 0 && <Note>No recent searches.</Note>}
      {recents.status === 'done' &&
        recents.data.map((r) => (
          <ButtonRow key={`${r.kind}:${r.query}`}>
            <Button
              label={r.kind === 'text' ? `“${r.query}”` : `${r.kind.toUpperCase()} ${r.query}`}
              icon="history"
              accessibilityHint="Runs this search again"
              onPress={() => rerun(r)}
            />
            <Button
              label="Remove"
              icon="clear"
              accessibilityLabel={`Remove recent search ${r.query}`}
              onPress={() => write((db) => removeRecent(db, r.kind, r.query))}
            />
          </ButtonRow>
        ))}
      {recents.status === 'done' && recents.data.length > 0 && (
        <Button
          label="Clear recent searches"
          icon="trash"
          danger
          onPress={() =>
            confirm('Clear recent searches?', 'Your saved branches are kept.', 'Clear', () =>
              write(async (db) => {
                await clearRecents(db);
                AccessibilityInfo.announceForAccessibility('Recent searches cleared');
              })
            )
          }
        />
      )}
    </Screen>
  );
}
