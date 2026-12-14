import { ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useDatasetMeta } from '@/hooks/use-dataset-meta';
import { useTheme } from '@/hooks/use-theme';
import { displayValue } from '@/lib/ifsc';

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${displayValue(value)}`}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="small" selectable>
        {displayValue(value)}
      </ThemedText>
    </View>
  );
}

export default function AboutScreen() {
  const theme = useTheme();
  const meta = useDatasetMeta();

  const rbiDate = meta?.rbiDataDate
    ? `${meta.rbiDataDate}${meta.rbiDataDateSource ? ` (from ${meta.rbiDataDateSource})` : ''}`
    : null;

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={styles.content}>
      <View style={styles.inner}>
        <ThemedText type="smallBold" accessibilityRole="header">
          Works offline
        </ThemedText>
        <ThemedText type="small">
          Every lookup reads a branch directory built into the app. Branch data is never downloaded, and the
          app has no login, ads, analytics, or tracking, and asks for no location or other permissions.
        </ThemedText>
        <ThemedText type="smallBold" accessibilityRole="header">
          Data source
        </ThemedText>
        {meta && (
          <>
            <Row label="Release" value={meta.release} />
            <Row label="Source" value={meta.sourceUrl} />
            <Row label="RBI data date" value={rbiDate} />
            <Row label="Branches" value={meta.branchCount?.toLocaleString('en-IN') ?? null} />
            <Row label="Licence" value={meta.licence} />
          </>
        )}
        <ThemedText type="small" themeColor="textSecondary">
          Fields shown as “Not listed” are missing from the source data. A code that isn’t found may simply be
          absent from this dataset; it doesn’t mean the branch is closed. Confirm with your bank before sending
          large payments.
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          NEFT, RTGS, IMPS and UPI support is as reported in the dataset, not live availability. Co-operative
          and other sub-member banks are linked to a sponsor bank only where the release’s sub-member list says
          so; that list isn’t complete. SWIFT/BIC codes are shown only where the dataset publishes them.
        </ThemedText>
        <ThemedText type="smallBold" accessibilityRole="header">
          Your data
        </ThemedText>
        <ThemedText type="small">
          Saved branches, labels and recent searches are stored only on this device and can be cleared from the
          Saved tab. When the app ships a newer dataset, saved branches are compared with it and differences are
          flagged; your saved copies are kept.
        </ThemedText>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.four, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.two },
  row: { gap: Spacing.half },
});
