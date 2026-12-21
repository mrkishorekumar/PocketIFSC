import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  FlatList,
  type FlatListProps,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewProps,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, MaxContentWidth, MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { displayValue, PaymentFlag, type PaymentSystem } from '@/lib/ifsc';

/**
 * Bottom padding so the last row clears the Android gesture bar. iOS scroll views already get
 * this from `contentInsetAdjustmentBehavior="automatic"`, so adding it there would double up.
 */
function useScrollBottomInset() {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'android' ? insets.bottom : 0;
}

export function Screen({ children, ...props }: ScrollViewProps & { children: React.ReactNode }) {
  const theme = useTheme();
  const bottom = useScrollBottomInset();
  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={[styles.screen, { paddingBottom: Spacing.three + bottom }]}
      {...props}>
      <View style={styles.inner}>{children}</View>
    </ScrollView>
  );
}

/** A virtualised list with the same padding and width limit as Screen, for long lists. */
export function ListScreen<T>(props: FlatListProps<T>) {
  const theme = useTheme();
  const bottom = useScrollBottomInset();
  return (
    <FlatList
      style={{ backgroundColor: theme.background }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={[styles.list, { paddingBottom: Spacing.three + bottom }]}
      ItemSeparatorComponent={Separator}
      {...props}
    />
  );
}

function Separator() {
  return <View style={{ height: Spacing.two }} />;
}

export function Button({
  label,
  onPress,
  primary,
  danger,
  disabled,
  accessibilityLabel,
  accessibilityHint,
  selected,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  selected?: boolean;
}) {
  const theme = useTheme();
  const background = primary ? theme.tint : selected ? theme.text : theme.backgroundSelected;
  const color = primary ? theme.onTint : selected ? theme.background : danger ? theme.danger : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, ...(selected !== undefined && { selected }) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary && styles.primaryButton,
        { backgroundColor: background, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}>
      <ThemedText type={primary ? 'default' : 'smallBold'} style={[{ color }, primary && styles.primaryLabel]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

export function ButtonRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function Field(props: TextInputProps & { mono?: boolean }) {
  const theme = useTheme();
  const { mono, style, ...rest } = props;
  return (
    <TextInput
      placeholderTextColor={theme.textSecondary}
      autoCorrect={false}
      autoComplete="off"
      spellCheck={false}
      {...rest}
      style={[
        styles.input,
        mono && styles.monoInput,
        { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected },
        style,
      ]}
    />
  );
}

export function Heading({ children }: { children: React.ReactNode }) {
  return (
    <ThemedText type="smallBold" accessibilityRole="header" style={styles.heading}>
      {children}
    </ThemedText>
  );
}

/** The name of the thing a card is about (bank or branch). Announced as a heading. */
export function CardTitle({ children }: { children: React.ReactNode }) {
  return (
    <ThemedText type="cardTitle" accessibilityRole="header">
      {children}
    </ThemedText>
  );
}

export function Note({ children, tone }: { children: React.ReactNode; tone?: 'danger' | 'accent' }) {
  const theme = useTheme();
  const color = tone === 'danger' ? theme.danger : tone === 'accent' ? theme.tint : theme.textSecondary;
  return (
    <ThemedText type="small" style={{ color }}>
      {children}
    </ThemedText>
  );
}

/** Busy state with a spinner, so waiting is visible and not only announced in words. */
export function Loading({ label = 'Loading…' }: { label?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.loadingRow} accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator color={theme.textSecondary} />
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

/** What a list says when it has nothing to show, so the screen never reads as broken. */
export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <View style={styles.empty}>
      <ThemedText type="smallBold" accessibilityRole="header">
        {title}
      </ThemedText>
      {hint ? <Note>{hint}</Note> : null}
    </View>
  );
}

export function Card({ children }: { children: React.ReactNode }) {
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      {children}
    </ThemedView>
  );
}

/** A labelled value; missing values read "Not listed". The pair is one screen-reader element. */
export function Detail({
  label,
  value,
  mono,
  children,
}: {
  label: string;
  value: string | null;
  mono?: boolean;
  children?: React.ReactNode;
}) {
  const shown = displayValue(value);
  return (
    <View style={styles.detail}>
      <View accessible accessibilityLabel={`${label}: ${shown}`}>
        <ThemedText type="small" themeColor="textSecondary">
          {label}
        </ThemedText>
        <ThemedText selectable themeColor={value ? 'text' : 'textSecondary'} style={value && mono ? styles.mono : undefined}>
          {shown}
        </ThemedText>
      </View>
      {children}
    </View>
  );
}

/** A tappable list row that opens something (bank, branch). */
export function ListRow({
  title,
  subtitle,
  detail,
  onPress,
  hint,
}: {
  title: string;
  subtitle?: string | null;
  detail?: string | null;
  onPress: () => void;
  hint?: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, detail].filter(Boolean).join(', ')}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [
        styles.listRow,
        { backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement },
      ]}>
      <ThemedText type="default" style={styles.rowTitle}>
        {title}
      </ThemedText>
      {subtitle ? (
        <ThemedText type="small" themeColor="textSecondary">
          {subtitle}
        </ThemedText>
      ) : null}
      {detail ? (
        <ThemedText type="small" style={styles.mono}>
          {detail}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

/** Copy to the clipboard with visible confirmation plus a screen-reader announcement. */
export function useCopyFeedback() {
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 4000);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async (what: string, value: string) => {
    await Clipboard.setStringAsync(value);
    setCopied(what);
    AccessibilityInfo.announceForAccessibility(`${what} copied to clipboard`);
  };
  return { copied, copy };
}

export function CopiedNote({ copied }: { copied: string | null }) {
  const theme = useTheme();
  if (!copied) return null;
  return (
    <ThemedText type="small" style={{ color: theme.tint }} importantForAccessibility="no" accessibilityElementsHidden>
      ✓ {copied} copied to clipboard.
    </ThemedText>
  );
}

/** Toggle chips for "reported support" filters. Returns a bit mask of PaymentFlag values. */
export function PaymentFilter({ value, onChange }: { value: number; onChange: (mask: number) => void }) {
  return (
    <View style={styles.detail}>
      <Note>Only show branches reported to support:</Note>
      <View style={styles.row} accessibilityRole="toolbar">
        {(Object.keys(PaymentFlag) as PaymentSystem[]).map((system) => {
          const on = (value & PaymentFlag[system]) !== 0;
          return (
            <Button
              key={system}
              label={on ? `✓ ${system}` : system}
              selected={on}
              accessibilityLabel={`${system} filter`}
              accessibilityHint={on ? 'Stops filtering by this payment system' : 'Shows only branches reported to support it'}
              onPress={() => onChange(value ^ PaymentFlag[system])}
            />
          );
        })}
      </View>
    </View>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <View style={styles.row} accessibilityRole="tablist" accessibilityLabel={label}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="tab"
          accessibilityState={{ selected: o.value === value }}
          onPress={() => onChange(o.value)}
          style={({ pressed }) => [styles.button, { opacity: pressed ? 0.7 : 1 }]}>
          <SegmentLabel selected={o.value === value}>{o.label}</SegmentLabel>
        </Pressable>
      ))}
    </View>
  );
}

function SegmentLabel({ selected, children }: { selected: boolean; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <ThemedText
      type="smallBold"
      style={[
        styles.segment,
        { color: selected ? theme.background : theme.text, backgroundColor: selected ? theme.text : theme.backgroundSelected },
      ]}>
      {children}
    </ThemedText>
  );
}

export const uiStyles = StyleSheet.create({ mono: { fontFamily: Fonts.mono, letterSpacing: 1 } });

const styles = StyleSheet.create({
  screen: { padding: Spacing.three, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three },
  list: { padding: Spacing.three, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  button: {
    minHeight: MinTouchTarget,
    minWidth: MinTouchTarget,
    // Shrink rather than overflow the row when a label (a recent search, say) is long.
    flexShrink: 1,
    maxWidth: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  primaryButton: { alignSelf: 'stretch', minHeight: 52, borderRadius: Radius.element },
  primaryLabel: { fontWeight: 700, textAlign: 'center' },
  segment: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, borderRadius: Radius.pill, overflow: 'hidden' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  input: {
    fontSize: 18,
    minHeight: 52,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.element,
    borderWidth: 1,
  },
  monoInput: { fontFamily: Fonts.mono, fontSize: 22, letterSpacing: 2 },
  heading: { fontSize: 17, lineHeight: 24, marginTop: Spacing.two },
  card: { padding: Spacing.three, borderRadius: Radius.card, gap: Spacing.three },
  detail: { gap: Spacing.one },
  listRow: { padding: Spacing.three, borderRadius: Radius.element, gap: Spacing.half },
  rowTitle: { fontWeight: 700 },
  mono: { fontFamily: Fonts.mono, letterSpacing: 1 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  empty: { paddingVertical: Spacing.four, gap: Spacing.one },
});
