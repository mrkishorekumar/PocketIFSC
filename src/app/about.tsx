import { DevCrashButton } from '@/components/dev-crash-button';
import { MetricsConsentSetting } from '@/components/metrics-consent';
import { ThemedText } from '@/components/themed-text';
import { Detail, Heading, Note, Screen } from '@/components/ui';
import { useDatasetMeta } from '@/hooks/use-dataset-meta';
import { displayValue } from '@/lib/ifsc';

export default function AboutScreen() {
  const meta = useDatasetMeta();

  const rbiDate = meta?.rbiDataDate
    ? `${meta.rbiDataDate}${meta.rbiDataDateSource ? ` (from ${meta.rbiDataDateSource})` : ''}`
    : null;

  return (
    <Screen>
      <Heading icon="check">Works offline</Heading>
      <ThemedText type="small">
        Every lookup reads a branch directory built into the app. Branch data is never downloaded, and the app
        has no login or ads, and asks for no location or other permissions. Your searches and saved branches
        stay on this device.
      </ThemedText>

      <Heading icon="document">Data source</Heading>
      {meta && (
        <>
          <Detail label="Release" value={meta.release} />
          <Detail label="Source" value={meta.sourceUrl} />
          <Detail label="RBI data date" value={rbiDate} />
          <Detail label="Branches" value={meta.branchCount?.toLocaleString('en-IN') ?? null} />
          <Detail label="Licence" value={meta.licence} />
        </>
      )}
      <Note>
        Fields shown as “{displayValue(null)}” are missing from the source data. A code that isn’t found may
        simply be absent from this dataset; it doesn’t mean the branch is closed. Confirm with your bank before
        sending large payments.
      </Note>
      <Note>
        NEFT, RTGS, IMPS and UPI support is as reported in the dataset, not live availability. Co-operative and
        other sub-member banks are linked to a sponsor bank only where the release’s sub-member list says so;
        that list isn’t complete. SWIFT/BIC codes are shown only where the dataset publishes them.
      </Note>

      <Heading icon="star">Your data</Heading>
      <ThemedText type="small">
        Saved branches, labels and recent searches are stored only on this device and can be cleared from the
        Saved tab. When the app ships a newer dataset, saved branches are compared with it and differences are
        flagged; your saved copies are kept.
      </ThemedText>

      <Heading icon="check">Performance metrics</Heading>
      <ThemedText type="small">
        Off unless you turn it on. When on, the app sends measurements of how fast it starts and draws its
        first screen, your Android or iOS version, device model, language, app version, battery and connection
        type, a random ID for this installation, and a report if the app crashes or shows its error screen
        (the type of error and the screens involved, never its message). It never sends what you search for,
        any bank code, your saved branches or recents. Measurements are processed by Expo (EAS Observe).
        Turning it off deletes the measurements stored on this device.
      </ThemedText>
      <MetricsConsentSetting />

      {__DEV__ && (
        <>
          <Heading icon="warning">Developer tools</Heading>
          <DevCrashButton />
        </>
      )}
    </Screen>
  );
}
