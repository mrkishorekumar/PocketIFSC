import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { AccessibilityInfo, Alert, Linking, Share, StyleSheet, View } from 'react-native';

import { AdBanner } from '@/ads/ad-banner';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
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
  useCopyFeedback,
} from '@/components/ui';
import { IconSize, Spacing } from '@/constants/theme';
import { DATASET_RELEASE } from '@/data/dataset-meta';
import { useAsync } from '@/hooks/use-async';
import { describeDataDate, useDatasetMeta } from '@/hooks/use-dataset-meta';
import { useTheme } from '@/hooks/use-theme';
import { useReviewedSaved, useUserData } from '@/hooks/user-data';
import { dialableNumber, formatShareCard, paymentSupport } from '@/lib/branch-format';
import { describeBankType } from '@/lib/directory';
import { type Branch, displayValue, findBranch, normalizeIfscInput, NOT_LISTED } from '@/lib/ifsc';
import {
  type BranchSnapshot,
  type FieldChange,
  removeSaved,
  type ReviewedSaved,
  saveBranch,
  setSavedLabel,
} from '@/lib/user-store';

const READ_ERROR_TITLE = 'Couldn’t read the offline directory';
const READ_ERROR = 'This is a problem reading app storage, not a search result. Close and reopen the app, then try again.';

function formatChangeValue(change: FieldChange, value: string | number | null): string {
  if (change.key === 'flags') {
    const reported = paymentSupport(Number(value ?? 0))
      .filter((p) => p.reported)
      .map((p) => p.system);
    return reported.length ? reported.join(', ') : 'none reported';
  }
  return displayValue(value === null ? null : String(value));
}

/** Saved-entry status for this IFSC: what changed since it was saved, with a way to accept the new data. */
function SavedNotice({ saved, branch }: { saved: ReviewedSaved; branch: Branch | null }) {
  const { write } = useUserData();
  if (saved.status.kind === 'unchanged') {
    return (
      <Callout tone="accent" icon="starFilled">
        {`Saved${saved.label ? ` as “${saved.label}”` : ''}. Matches this data version.`}
      </Callout>
    );
  }
  if (saved.status.kind === 'not-listed') {
    return (
      <Card>
        <Heading icon="warning">Not listed in this data version</Heading>
        <Note>
          You saved this IFSC from data {saved.snapshotRelease}, but this version of the dataset doesn’t list it. That
          doesn’t mean the branch has closed, and no replacement code is implied. Check with the bank before using it.
          Your saved copy below is kept.
        </Note>
      </Card>
    );
  }
  const changes = saved.status.changes;
  return (
    <Card>
      <Heading icon="warning">Details changed since you saved this</Heading>
      <Note>
        Compared with your saved copy (data {saved.snapshotRelease}), this data version lists {changes.length}{' '}
        {changes.length === 1 ? 'change' : 'changes'}:
      </Note>
      {changes.map((c) => (
        <View key={c.key} accessible accessibilityLabel={`${c.label} was ${formatChangeValue(c, c.before)}, now ${formatChangeValue(c, c.after)}`}>
          <ThemedText type="smallBold">{c.label}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Was: {formatChangeValue(c, c.before)}
          </ThemedText>
          <ThemedText type="small">Now: {formatChangeValue(c, c.after)}</ThemedText>
        </View>
      ))}
      {branch && (
        <Button
          label="Update saved copy"
          icon="update"
          accessibilityHint="Replaces your saved copy with the details shown here. Your label is kept."
          onPress={() =>
            write(async (db) => {
              await saveBranch(db, branch, DATASET_RELEASE);
              AccessibilityInfo.announceForAccessibility('Saved copy updated');
            })
          }
        />
      )}
    </Card>
  );
}

function SaveControls({ branch, saved }: { branch: Branch | null; saved: ReviewedSaved | undefined }) {
  const { write } = useUserData();
  const [label, setLabel] = useState<string | null>(null);
  const shownLabel = label ?? saved?.label ?? '';
  const ifsc = branch?.ifsc ?? saved?.ifsc ?? '';

  if (!saved) {
    if (!branch) return null;
    return (
      <View style={{ gap: Spacing.two }}>
        <Heading icon="star">Save on this device</Heading>
        <Field
          icon="label"
          onClear={() => setLabel('')}
          accessibilityLabel="Optional label"
          accessibilityHint="For example Rent or Mum’s account"
          placeholder="Optional label, e.g. Rent"
          value={shownLabel}
          onChangeText={setLabel}
          maxLength={60}
        />
        <Button
          label="Save branch"
          icon="star"
          primary
          accessibilityLabel="Save branch"
          accessibilityHint="Keeps this branch in the Saved tab on this device"
          onPress={() =>
            write(async (db) => {
              await saveBranch(db, branch, DATASET_RELEASE, shownLabel);
              setLabel(null);
              AccessibilityInfo.announceForAccessibility('Branch saved');
            })
          }
        />
      </View>
    );
  }

  return (
    <View style={{ gap: Spacing.two }}>
      <Heading icon="starFilled">Saved on this device</Heading>
      <Field
        icon="label"
        onClear={() => setLabel('')}
        accessibilityLabel="Label for this saved branch"
        placeholder="Optional label"
        value={shownLabel}
        onChangeText={setLabel}
        maxLength={60}
      />
      <ButtonRow>
        <Button
          label="Save label"
          icon="check"
          disabled={label === null || label.trim() === (saved.label ?? '')}
          onPress={() =>
            write(async (db) => {
              await setSavedLabel(db, ifsc, shownLabel);
              setLabel(null);
              AccessibilityInfo.announceForAccessibility('Label saved');
            })
          }
        />
        <Button
          label="Remove from saved"
          icon="trash"
          danger
          onPress={() =>
            Alert.alert('Remove saved branch?', `${ifsc} will be removed from this device.`, [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Remove',
                style: 'destructive',
                onPress: () =>
                  write(async (db) => {
                    await removeSaved(db, ifsc);
                    AccessibilityInfo.announceForAccessibility('Removed from saved');
                  }),
              },
            ])
          }
        />
      </ButtonRow>
    </View>
  );
}

function Phone({ contact }: { contact: string | null }) {
  const tel = dialableNumber(contact);
  return (
    <Detail label="Phone" value={contact}>
      {tel ? (
        <Button
          label="Call"
          icon="call"
          accessibilityLabel={`Call ${contact}`}
          accessibilityHint="Opens the phone app"
          onPress={() => Linking.openURL(tel)}
        />
      ) : contact ? (
        <Note>This number isn’t in a dialable format, so there’s no call button.</Note>
      ) : null}
    </Detail>
  );
}

function BankRelation({ branch }: { branch: Branch }) {
  const prefix = branch.ifsc.slice(0, 4);
  const openBank = (code: string) => router.push({ pathname: '/bank/[code]', params: { code } });
  if (branch.sponsorCode) {
    return (
      <Card>
        <Heading icon="bank">Sub-member bank</Heading>
        <Note>
          This IFSC uses the code of {displayValue(branch.sponsorName)} ({branch.sponsorCode}) but belongs to{' '}
          {displayValue(branch.bankProfileName)} ({branch.bankCode}), per the release’s sub-member (sublet) list.
        </Note>
        <ButtonRow>
          <Button label={`${branch.bankCode} profile`} icon="bank" onPress={() => openBank(branch.bankCode)} />
          <Button label={`Sponsor ${branch.sponsorCode}`} icon="bank" onPress={() => openBank(branch.sponsorCode!)} />
        </ButtonRow>
      </Card>
    );
  }
  const differs =
    branch.bankName && branch.bankProfileName && branch.bankName.toLowerCase() !== branch.bankProfileName.toLowerCase();
  return (
    <Detail label="Bank code" value={`${prefix}${branch.bankProfileName ? ` – registered to ${branch.bankProfileName}` : ''}`}>
      {differs && (
        <Note>
          This record names a different bank than the one code {prefix} is registered to. The release’s sub-member
          list doesn’t cover this IFSC, so no affiliation is shown.
        </Note>
      )}
      <Button
        label="Bank profile"
        icon="bank"
        accessibilityHint="Opens the bank profile and branch browser"
        onPress={() => openBank(branch.bankCode)}
      />
    </Detail>
  );
}

function BranchDetails({ branch, saved, dataDate }: { branch: Branch; saved?: ReviewedSaved; dataDate: string | null }) {
  const theme = useTheme();
  const { copied, copy } = useCopyFeedback();
  const share = () =>
    Share.share({ message: formatShareCard(branch, dataDate), title: `${displayValue(branch.bankName)} ${branch.ifsc}` });
  return (
    <>
      {saved && <SavedNotice saved={saved} branch={branch} />}
      <Card>
        <CardTitle>{branch.bankName ?? `Bank: ${NOT_LISTED}`}</CardTitle>
        <Detail label="Branch" value={branch.branch} />
        <Detail label="IFSC" value={branch.ifsc} mono />
        <Button
          primary
          label={copied === 'IFSC' ? 'Copied' : 'Copy IFSC'}
          icon={copied === 'IFSC' ? 'check' : 'copy'}
          accessibilityLabel={copied === 'IFSC' ? `Copied IFSC ${branch.ifsc}` : `Copy IFSC ${branch.ifsc}`}
          accessibilityHint="Copies the code to the clipboard"
          onPress={() => copy('IFSC', branch.ifsc)}
        />
        <CopiedNote copied={copied} />
        <ButtonRow>
          <Button
            label={copied === 'MICR' ? 'Copied' : 'Copy MICR'}
            icon={copied === 'MICR' ? 'check' : 'copy'}
            disabled={!branch.micr}
            accessibilityHint={branch.micr ? undefined : 'MICR not listed'}
            onPress={() => branch.micr && copy('MICR', branch.micr)}
          />
          <Button
            label={copied === 'Address' ? 'Copied' : 'Copy address'}
            icon={copied === 'Address' ? 'check' : 'copy'}
            disabled={!branch.address}
            onPress={() => branch.address && copy('Address', [branch.address, branch.location].filter(Boolean).join(', '))}
          />
          <Button label="Share" icon="share" accessibilityHint="Shares bank, branch, codes and address as text" onPress={share} />
        </ButtonRow>
      </Card>

      <Card>
        <Detail label="Address" value={branch.address} />
        <Detail label="City" value={branch.city} />
        <Detail label="District" value={branch.district} />
        <Detail label="State" value={branch.state} />
        <Detail label="MICR" value={branch.micr} mono />
        <Detail label="SWIFT/BIC (published)" value={branch.swift} mono>
          {branch.swift && (
            <Button
              label={copied === 'SWIFT/BIC' ? 'Copied' : 'Copy SWIFT/BIC'}
              icon={copied === 'SWIFT/BIC' ? 'check' : 'copy'}
              onPress={() => branch.swift && copy('SWIFT/BIC', branch.swift)}
            />
          )}
        </Detail>
        <Phone contact={branch.contact} />
      </Card>

      <Card>
        <Heading icon="payments">Payment systems (reported)</Heading>
        {paymentSupport(branch.flags).map((p) => (
          <View
            key={p.system}
            accessible
            accessibilityLabel={`${p.system}: ${p.reported ? 'reported as supported' : 'not reported'}`}
            style={styles.paymentRow}>
            <Icon
              name={p.reported ? 'checkFilled' : 'dash'}
              size={IconSize.row}
              color={p.reported ? theme.tint : theme.textSecondary}
            />
            <ThemedText type={p.reported ? 'bodyStrong' : 'default'} themeColor={p.reported ? 'text' : 'textSecondary'}>
              {p.system}: {p.reported ? 'Reported' : 'Not reported'}
            </ThemedText>
          </View>
        ))}
        <Note>As reported in the dataset. This isn’t live service availability.</Note>
      </Card>

      <Card>
        <BankRelation branch={branch} />
        <Detail label="Reported bank type" value={describeBankType(branch.bankType)} />
      </Card>

      <SaveControls branch={branch} saved={saved} />
      <Note>Data date: {dataDate ?? NOT_LISTED}</Note>
    </>
  );
}

/** A saved entry whose IFSC isn't in this data version: show what was saved, clearly marked. */
function SavedOnly({ saved }: { saved: ReviewedSaved }) {
  const s: BranchSnapshot = saved.snapshot;
  return (
    <>
      <SavedNotice saved={saved} branch={null} />
      <Card>
        <Heading icon="star">{`Your saved copy (data ${saved.snapshotRelease})`}</Heading>
        <Detail label="Bank" value={s.bankName} />
        <Detail label="Branch" value={s.branch} />
        <Detail label="IFSC" value={saved.ifsc} mono />
        <Detail label="Address" value={s.address} />
        <Detail label="MICR" value={s.micr} mono />
      </Card>
      <SaveControls branch={null} saved={saved} />
    </>
  );
}

export default function BranchScreen() {
  const params = useLocalSearchParams<{ ifsc: string }>();
  const ifsc = normalizeIfscInput(params.ifsc ?? '');
  const db = useSQLiteContext();
  const branch = useAsync(`branch:${ifsc}`, () => findBranch(db, ifsc));
  const reviewed = useReviewedSaved();
  const saved = reviewed.status === 'done' ? reviewed.data.find((s) => s.ifsc === ifsc) : undefined;
  const dataDate = describeDataDate(useDatasetMeta());

  let body: React.ReactNode;
  if (branch.status === 'error')
    body = (
      <Callout tone="danger" title={READ_ERROR_TITLE}>
        {READ_ERROR}
      </Callout>
    );
  else if (branch.status !== 'done') body = <Loading />;
  else if (branch.data) body = <BranchDetails branch={branch.data} saved={saved} dataDate={dataDate} />;
  else if (saved) body = <SavedOnly saved={saved} />;
  else
    body = (
      <Callout tone="accent" icon="noResults" title="Not found in this dataset">
        {`${ifsc} isn’t in the offline directory. The record may simply be absent from this dataset.`}
      </Callout>
    );

  return (
    <Screen>
      <Stack.Screen options={{ title: ifsc }} />
      {body}
      {/* In the flow at the very end of the record, not anchored over it: by the time this is on
          screen the reader has scrolled past every code, every Copy button and Save. An ad must
          never be a mis-tap away from "Copy IFSC". */}
      <AdBanner placement="branch-details" variant="inline" contentRows={branch.status === 'done' && branch.data ? 1 : 0} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  paymentRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
