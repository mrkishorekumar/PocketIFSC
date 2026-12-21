import * as Clipboard from 'expo-clipboard';
import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';

import { BranchSummaryRow, openBranch } from '@/components/branch-list';
import {
  Button,
  ButtonRow,
  Callout,
  Card,
  CardTitle,
  CopiedNote,
  Detail,
  Field,
  Heading,
  Loading,
  Note,
  Screen,
  Segmented,
  useCopyFeedback,
} from '@/components/ui';
import { Spacing, Typography } from '@/constants/theme';
import { useAsync } from '@/hooks/use-async';
import { describeDataDate, useDatasetMeta } from '@/hooks/use-dataset-meta';
import { useTheme } from '@/hooks/use-theme';
import { useRecents, useUserData } from '@/hooks/user-data';
import { type CodeLookup, lookupMicr, lookupSwift, normalizeMicrInput, normalizeSwiftInput } from '@/lib/directory';
import {
  type Branch,
  IFSC_LENGTH,
  type IfscSearchResult,
  normalizeIfscInput,
  NOT_LISTED,
  searchIfsc,
  validateIfsc,
} from '@/lib/ifsc';
import { addRecent, type RecentKind } from '@/lib/user-store';

type Mode = 'ifsc' | 'micr' | 'swift';
const MODES: { value: Mode; label: string }[] = [
  { value: 'ifsc', label: 'IFSC' },
  { value: 'micr', label: 'MICR' },
  { value: 'swift', label: 'SWIFT/BIC' },
];
const NORMALIZE: Record<Mode, (raw: string) => string> = {
  ifsc: normalizeIfscInput,
  micr: normalizeMicrInput,
  swift: normalizeSwiftInput,
};
const PLACEHOLDER: Record<Mode, string> = { ifsc: 'SBIN0000001', micr: '400002002', swift: 'SBININBB' };
const FIELD_LABEL: Record<Mode, string> = { ifsc: 'IFSC code', micr: 'MICR code', swift: 'SWIFT or BIC code' };

type Status = { title?: string; text: string; tone: 'secondary' | 'danger'; busy?: boolean };

const READ_ERROR: Status = {
  title: 'Couldn’t read the offline directory',
  text: 'This is a problem reading app storage, not a search result. Close and reopen the app, then try again.',
  tone: 'danger',
};

function StatusBlock({ status }: { status: Status | null }) {
  const announcement = status?.title ? `${status.title}. ${status.text}` : null;
  useEffect(() => {
    if (announcement) AccessibilityInfo.announceForAccessibility(announcement);
  }, [announcement]);
  if (!status) return null;
  // A problem with the input or with app storage is boxed and tinted; ordinary guidance
  // ("keep typing", "searching") stays quiet text so it never looks like an error.
  if (status.title) {
    return (
      <Callout
        tone={status.tone === 'danger' ? 'danger' : 'accent'}
        icon={status.tone === 'danger' ? 'warning' : 'info'}
        title={status.title}>
        {status.text}
      </Callout>
    );
  }
  return status.busy ? <Loading label={status.text} /> : <Note>{status.text}</Note>;
}

function useRememberSearch(kind: RecentKind, query: string | null) {
  const { write } = useUserData();
  useEffect(() => {
    if (query) void write((db) => addRecent(db, kind, query));
  }, [kind, query, write]);
}

// ---- IFSC ---------------------------------------------------------------------------------------

type IfscState = IfscSearchResult | { kind: 'searching' };

function useIfscLookup(code: string): IfscState {
  const db = useSQLiteContext();
  const validation = validateIfsc(code);
  const ifsc = validation.status === 'valid' ? validation.ifsc : null;
  const result = useAsync(ifsc, () => searchIfsc(db, ifsc ?? ''));
  switch (validation.status) {
    case 'empty':
      return { kind: 'empty' };
    case 'incomplete':
      return { kind: 'incomplete', code };
    case 'invalid':
      return { kind: 'invalid-format', code, reason: validation.reason };
  }
  if (result.status === 'done') return result.data;
  if (result.status === 'error') return { kind: 'error', message: result.message };
  return { kind: 'searching' };
}

function ifscStatus(state: IfscState): Status | null {
  switch (state.kind) {
    case 'empty':
      return { text: `Enter or paste an ${IFSC_LENGTH}-character IFSC, for example SBIN0000001.`, tone: 'secondary' };
    case 'incomplete':
      return { text: `${state.code.length} of ${IFSC_LENGTH} characters`, tone: 'secondary' };
    case 'searching':
      return { text: 'Searching…', tone: 'secondary', busy: true };
    case 'invalid-format':
      return {
        title: 'Invalid IFSC format',
        text: `${state.reason} An IFSC is 4 letters, then 0, then 6 letters or digits.`,
        tone: 'danger',
      };
    case 'not-found':
      return {
        title: 'Not found in this dataset',
        text:
          `${state.ifsc} has a valid format${state.bankName ? ` and its first four letters are registered to ${state.bankName}` : ''}, ` +
          'but it isn’t in the offline directory. The record may simply be absent from this dataset, ' +
          'so check the code with the bank or the payee.',
        tone: 'secondary',
      };
    case 'error':
      return READ_ERROR;
    case 'found':
      return null;
  }
}

function BranchQuickCard({ branch, dataDate }: { branch: Branch; dataDate: string | null }) {
  const { copied, copy } = useCopyFeedback();
  return (
    <Card>
      <CardTitle>{branch.bankName ?? `Bank: ${NOT_LISTED}`}</CardTitle>
      <Detail label="Branch" value={branch.branch} />
      <Detail label="Address" value={branch.address} />
      <Detail label="IFSC" value={branch.ifsc} mono />
      <Detail label="MICR" value={branch.micr} mono />
      <Button
        label={copied ? 'Copied' : 'Copy IFSC'}
        icon={copied ? 'check' : 'copy'}
        accessibilityLabel={copied ? `Copied IFSC ${branch.ifsc}` : `Copy IFSC ${branch.ifsc}`}
        accessibilityHint="Copies the code to the clipboard"
        onPress={() => copy('IFSC', branch.ifsc)}
        primary
      />
      <CopiedNote copied={copied && `IFSC ${branch.ifsc}`} />
      <Button
        label="All details, share and save"
        icon="document"
        accessibilityHint="Opens every detail for this branch"
        onPress={() => openBranch(branch.ifsc)}
      />
      <Note>Data date: {dataDate ?? NOT_LISTED}</Note>
    </Card>
  );
}

function IfscLookup({ code }: { code: string }) {
  const state = useIfscLookup(code);
  const dataDate = describeDataDate(useDatasetMeta());
  const found = state.kind === 'found' ? state.branch : null;
  useRememberSearch('ifsc', found ? found.ifsc : state.kind === 'not-found' ? state.ifsc : null);
  useEffect(() => {
    if (found) {
      AccessibilityInfo.announceForAccessibility(
        `Found: ${found.bankName ?? 'bank name not listed'}, ${found.branch ?? 'branch name not listed'}`
      );
    }
  }, [found]);
  return (
    <>
      <StatusBlock status={ifscStatus(state)} />
      {found && <BranchQuickCard branch={found} dataDate={dataDate} />}
    </>
  );
}

// ---- MICR and SWIFT -----------------------------------------------------------------------------

type CodeState<T> = CodeLookup<T> | { kind: 'typing' } | { kind: 'searching' };

function useCodeLookup<T>(key: string, code: string, ready: boolean, lookup: () => Promise<CodeLookup<T>>): CodeState<T> {
  const result = useAsync(code && ready ? `${key}:${code}` : null, lookup);
  if (!code) return { kind: 'empty' };
  if (!ready) return { kind: 'typing' };
  if (result.status === 'done') return result.data;
  if (result.status === 'error') return { kind: 'error', message: result.message };
  return { kind: 'searching' };
}

function codeStatus(state: CodeState<unknown>, label: string, help: string): Status | null {
  switch (state.kind) {
    case 'empty':
      return { text: help, tone: 'secondary' };
    case 'typing':
      return { text: 'Keep typing…', tone: 'secondary' };
    case 'searching':
      return { text: 'Searching…', tone: 'secondary', busy: true };
    case 'invalid-format':
      return { title: `Invalid ${label} format`, text: state.reason, tone: 'danger' };
    case 'not-found':
      return {
        title: 'Not found in this dataset',
        text: `No record in the offline directory lists ${label} ${state.code}. The record may simply be absent from this dataset.`,
        tone: 'secondary',
      };
    case 'error':
      return READ_ERROR;
    case 'found':
      return null;
  }
}

function MicrLookup({ code }: { code: string }) {
  const db = useSQLiteContext();
  const ready = code.length >= 9 || /\D/.test(code);
  const state = useCodeLookup('micr', code, ready, () => lookupMicr(db, code));
  const { copied, copy } = useCopyFeedback();
  useRememberSearch('micr', state.kind === 'found' || state.kind === 'not-found' ? state.code : null);
  return (
    <>
      <StatusBlock
        status={codeStatus(
          state,
          'MICR',
          'Enter the 9-digit MICR code from a cheque, for example 400002002. Leading zeroes are kept.'
        )}
      />
      {state.kind === 'found' && (
        <>
          <Heading icon="branch">
            {state.results.length === 1
              ? `1 branch lists MICR ${state.code}`
              : `${state.results.length} branches list MICR ${state.code}`}
          </Heading>
          <Button
            label={copied ? 'Copied' : 'Copy MICR'}
            icon={copied ? 'check' : 'copy'}
            accessibilityLabel={`Copy MICR ${state.code}`}
            onPress={() => copy('MICR', state.code)}
          />
          <CopiedNote copied={copied && `MICR ${state.code}`} />
          {state.results.map((b) => (
            <BranchSummaryRow key={b.ifsc} branch={b} />
          ))}
        </>
      )}
    </>
  );
}

function SwiftLookup({ code }: { code: string }) {
  const db = useSQLiteContext();
  const ready = code.length === 8 || code.length >= 11 || /[^A-Z0-9]/.test(code);
  const state = useCodeLookup('swift', code, ready, () => lookupSwift(db, code));
  const { copied, copy } = useCopyFeedback();
  useRememberSearch('swift', state.kind === 'found' || state.kind === 'not-found' ? state.code : null);
  const codes = state.kind === 'found' ? [...new Set(state.results.map((r) => r.swift))] : [];
  return (
    <>
      <StatusBlock
        status={codeStatus(
          state,
          'SWIFT/BIC',
          'Enter an 8- or 11-character SWIFT/BIC code, for example SBININBB. Only values published in the dataset are shown.'
        )}
      />
      {state.kind === 'found' && (
        <>
          <Heading icon="globe">
            {state.truncated
              ? `First ${state.results.length} branches listing this SWIFT/BIC`
              : `${state.results.length} ${state.results.length === 1 ? 'branch lists' : 'branches list'} this SWIFT/BIC`}
          </Heading>
          <Note>Published values from the dataset. Confirm with the bank before an international transfer.</Note>
          <ButtonRow>
            {codes.slice(0, 12).map((swift) => (
              <Button
                key={swift}
                label={copied === `SWIFT/BIC ${swift}` ? 'Copied' : `Copy ${swift}`}
                icon={copied === `SWIFT/BIC ${swift}` ? 'check' : 'copy'}
                accessibilityLabel={`Copy SWIFT/BIC ${swift}`}
                onPress={() => copy(`SWIFT/BIC ${swift}`, swift)}
              />
            ))}
          </ButtonRow>
          <CopiedNote copied={copied} />
          {state.results.map((b) => (
            <BranchSummaryRow key={b.ifsc} branch={b} extra={`SWIFT ${b.swift}`} />
          ))}
        </>
      )}
    </>
  );
}

// ---- Screen -------------------------------------------------------------------------------------

function RecentCodes({ onPick }: { onPick: (mode: Mode, query: string) => void }) {
  const recents = useRecents();
  if (recents.status !== 'done') return null;
  const codes = recents.data.filter((r) => r.kind !== 'text').slice(0, 8);
  if (!codes.length) return null;
  return (
    <View style={{ gap: Spacing.two }}>
      <Heading icon="history">Recent lookups</Heading>
      <ButtonRow>
        {codes.map((r) => (
          <Button
            key={`${r.kind}:${r.query}`}
            label={r.kind === 'ifsc' ? r.query : `${r.kind.toUpperCase()} ${r.query}`}
            icon="history"
            accessibilityHint="Looks this code up again"
            onPress={() => onPick(r.kind as Mode, r.query)}
          />
        ))}
      </ButtonRow>
      <Note>Recent lookups stay on this device. Clear them from the Saved tab.</Note>
    </View>
  );
}

function Lookup({ initialMode, initialQuery }: { initialMode: Mode; initialQuery: string }) {
  const theme = useTheme();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [input, setInput] = useState(initialQuery);
  const code = NORMALIZE[mode](input);

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: 'Pocket IFSC',
          headerRight: () => (
            // Padding widens the header link's touch target beyond the glyphs.
            <Link
              href="/about"
              accessibilityRole="link"
              accessibilityLabel="About and data source"
              style={{
                color: theme.tint,
                ...Typography.heading,
                paddingVertical: Spacing.two,
                paddingLeft: Spacing.two,
              }}>
              About
            </Link>
          ),
        }}
      />
      <Segmented
        label="Code type"
        options={MODES}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setInput('');
        }}
      />
      <Field
        mono
        icon="code"
        onClear={() => setInput('')}
        accessibilityLabel={FIELD_LABEL[mode]}
        accessibilityHint={`Type or paste a ${FIELD_LABEL[mode]}`}
        value={input}
        onChangeText={(t) => setInput(mode === 'micr' ? t : t.toUpperCase())}
        placeholder={PLACEHOLDER[mode]}
        autoCapitalize="characters"
        autoCorrect={false}
        keyboardType={mode === 'micr' ? 'number-pad' : 'default'}
        returnKeyType="search"
      />
      <ButtonRow>
        <Button
          label="Paste"
          icon="paste"
          accessibilityHint={`Pastes a ${FIELD_LABEL[mode]} from the clipboard`}
          onPress={async () => setInput(NORMALIZE[mode](await Clipboard.getStringAsync()))}
        />
      </ButtonRow>
      {mode === 'ifsc' && <IfscLookup code={code} />}
      {mode === 'micr' && <MicrLookup code={code} />}
      {mode === 'swift' && <SwiftLookup code={code} />}
      {code === '' && (
        <RecentCodes
          onPick={(m, q) => {
            setMode(m);
            setInput(q);
          }}
        />
      )}
    </Screen>
  );
}

const asMode = (m: string | undefined): Mode => (m === 'micr' || m === 'swift' ? m : 'ifsc');

export default function LookupScreen() {
  const { mode, q } = useLocalSearchParams<{ mode?: string; q?: string }>();
  const initialMode = asMode(mode);
  return <Lookup key={`${initialMode}:${q ?? ''}`} initialMode={initialMode} initialQuery={q ?? ''} />;
}
