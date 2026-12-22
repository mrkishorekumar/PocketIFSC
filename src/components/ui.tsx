import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  FlatList,
  type FlatListProps,
  Platform,
  Pressable,
  type ScrollViewProps,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  CardShadow,
  Fonts,
  IconSize,
  MaxContentWidth,
  MinTouchTarget,
  Radius,
  Spacing,
  TabularNumbers,
  Typography,
} from '@/constants/theme';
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
    <KeyboardAwareScrollView
      style={{ backgroundColor: theme.background }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      bottomOffset={Spacing.four}
      contentContainerStyle={[styles.screen, { paddingBottom: Spacing.four + bottom }]}
      {...props}>
      <View style={styles.inner}>{children}</View>
    </KeyboardAwareScrollView>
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
      contentContainerStyle={[styles.list, { paddingBottom: Spacing.four + bottom }]}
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
  icon,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  selected?: boolean;
  icon?: IconName;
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
        // A destructive action gets its own outline, so it reads as different before it is read.
        danger && !primary && { borderWidth: 1, borderColor: theme.danger },
        { backgroundColor: background, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}>
      {icon && <Icon name={icon} size={primary ? IconSize.row : IconSize.control} color={color} />}
      <ThemedText type={primary ? 'bodyStrong' : 'button'} style={[{ color }, primary && styles.primaryLabel]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

export function ButtonRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

/** A single pill for a recent search: tap the label to rerun it, tap the trailing icon to remove it. */
export function RecentSearchChip({
  label,
  onPress,
  onRemove,
  removeAccessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  onRemove: () => void;
  removeAccessibilityLabel: string;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Runs this search again"
        onPress={onPress}
        style={({ pressed }) => [styles.chipLabel, { opacity: pressed ? 0.7 : 1 }]}>
        <Icon name="history" size={IconSize.control} color={theme.text} />
        <ThemedText type="button" style={styles.chipText}>
          {label}
        </ThemedText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={removeAccessibilityLabel}
        hitSlop={Spacing.two}
        onPress={onRemove}
        style={({ pressed }) => [styles.chipRemove, { opacity: pressed ? 0.5 : 1 }]}>
        <Icon name="clear" size={IconSize.control} color={theme.textSecondary} />
      </Pressable>
    </View>
  );
}

export function Field({
  mono,
  icon,
  onClear,
  style,
  onFocus,
  onBlur,
  ...rest
}: TextInputProps & { mono?: boolean; icon?: IconName; onClear?: () => void }) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const showClear = !!onClear && !!rest.value;
  return (
    <View
      style={[
        styles.fieldWrap,
        {
          backgroundColor: theme.backgroundElement,
          // The focus ring is a colour change on the border already there, so nothing reflows
          // when a field gains focus.
          borderColor: focused ? theme.tint : theme.border,
        },
      ]}>
      {icon && <Icon name={icon} size={IconSize.row} color={focused ? theme.tint : theme.textSecondary} />}
      <TextInput
        placeholderTextColor={theme.textSecondary}
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        selectionColor={theme.tint}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, mono ? styles.monoInput : Typography.body, { color: theme.text }, style]}
      />
      {showClear && (
        // iOS has `clearButtonMode`, Android has nothing: this gives both platforms the same
        // affordance, at a full touch target.
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear the field"
          onPress={onClear}
          hitSlop={Spacing.two}
          style={({ pressed }) => [styles.fieldAction, { opacity: pressed ? 0.6 : 1 }]}>
          <Icon name="clear" size={IconSize.row} color={theme.textSecondary} />
        </Pressable>
      )}
    </View>
  );
}

export function Heading({ children, icon }: { children: React.ReactNode; icon?: IconName }) {
  const theme = useTheme();
  return (
    // More space above than below ties the heading to what follows it, not to what came before.
    <View style={styles.headingRow}>
      {icon && <Icon name={icon} size={IconSize.row} color={theme.textSecondary} />}
      <ThemedText type="heading" accessibilityRole="header" style={styles.headingText}>
        {children}
      </ThemedText>
    </View>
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

/**
 * A message that has to be noticed rather than read in passing: a failed read, a saved entry
 * that no longer matches the data. The tint and the icon say which before the words do.
 */
export function Callout({
  tone,
  icon,
  title,
  children,
}: {
  tone: 'danger' | 'accent';
  icon?: IconName;
  title?: string;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  const accent = tone === 'danger' ? theme.danger : theme.tint;
  const glyph: IconName = icon ?? (tone === 'danger' ? 'warning' : 'info');
  return (
    <View
      style={[styles.callout, { backgroundColor: tone === 'danger' ? theme.dangerSurface : theme.accentSurface }]}>
      <Icon name={glyph} size={IconSize.row} color={accent} style={styles.calloutIcon} />
      <View style={styles.calloutBody}>
        {title && (
          <ThemedText type="smallBold" accessibilityRole={tone === 'danger' ? 'alert' : 'text'} style={{ color: accent }}>
            {title}
          </ThemedText>
        )}
        {typeof children === 'string' ? <ThemedText type="small">{children}</ThemedText> : children}
      </View>
    </View>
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
export function EmptyState({ title, hint, icon = 'noResults' }: { title: string; hint?: string; icon?: IconName }) {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={IconSize.state} color={theme.textSecondary} />
      <ThemedText type="smallBold" accessibilityRole="header" style={styles.emptyText}>
        {title}
      </ThemedText>
      {hint ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.emptyText}>
          {hint}
        </ThemedText>
      ) : null}
    </View>
  );
}

export function Card({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }, CardShadow]}>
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
      <View accessible accessibilityLabel={`${label}: ${shown}`} style={styles.detailText}>
        <ThemedText type="label" themeColor="textSecondary">
          {label}
        </ThemedText>
        <ThemedText
          selectable
          type={mono && value ? 'default' : 'bodyStrong'}
          themeColor={value ? 'text' : 'textSecondary'}
          style={value && mono ? styles.mono : TabularNumbers}>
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
  icon,
}: {
  title: string;
  subtitle?: string | null;
  detail?: string | null;
  onPress: () => void;
  hint?: string;
  icon?: IconName;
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
        {
          borderColor: theme.border,
          backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement,
        },
      ]}>
      {icon && <Icon name={icon} size={IconSize.row} color={theme.textSecondary} />}
      <View style={styles.listRowBody}>
        <ThemedText type="bodyStrong">{title}</ThemedText>
        {subtitle ? (
          <ThemedText type="small" themeColor="textSecondary" style={TabularNumbers}>
            {subtitle}
          </ThemedText>
        ) : null}
        {detail ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.mono}>
            {detail}
          </ThemedText>
        ) : null}
      </View>
      <Icon name="chevron" size={IconSize.control} color={theme.textSecondary} style={styles.listRowChevron} />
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
    <View style={styles.copiedRow} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Icon name="checkFilled" size={IconSize.inline} color={theme.tint} />
      <ThemedText type="small" style={{ color: theme.tint }}>
        {copied} copied to clipboard.
      </ThemedText>
    </View>
  );
}

/** Toggle chips for "reported support" filters. Returns a bit mask of PaymentFlag values. */
export function PaymentFilter({ value, onChange }: { value: number; onChange: (mask: number) => void }) {
  return (
    <View style={styles.detail}>
      <Heading icon="filter">Only show branches reported to support</Heading>
      <View style={styles.row} accessibilityRole="toolbar">
        {(Object.keys(PaymentFlag) as PaymentSystem[]).map((system) => {
          const on = (value & PaymentFlag[system]) !== 0;
          return (
            <Button
              key={system}
              label={system}
              icon={on ? 'check' : undefined}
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
  const theme = useTheme();
  return (
    <View
      style={[styles.segmentTrack, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
      accessibilityRole="tablist"
      accessibilityLabel={label}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => [
              styles.segment,
              selected && { backgroundColor: theme.background, borderColor: theme.border },
              { opacity: pressed ? 0.7 : 1 },
            ]}>
            <ThemedText
              type={selected ? 'smallBold' : 'small'}
              style={[styles.segmentLabel, { color: selected ? theme.text : theme.textSecondary }]}>
              {o.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

export const uiStyles = StyleSheet.create({
  mono: { fontFamily: Fonts.mono, letterSpacing: 1 },
  tabular: TabularNumbers,
});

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
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  primaryButton: { alignSelf: 'stretch', minHeight: 52, borderRadius: Radius.element },
  primaryLabel: { textAlign: 'center' },
  segmentTrack: {
    flexDirection: 'row',
    gap: Spacing.half,
    padding: Spacing.half,
    borderRadius: Radius.element,
    borderWidth: 1,
  },
  segment: {
    flex: 1,
    minHeight: MinTouchTarget - Spacing.two,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    borderRadius: Radius.element - Spacing.half,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    maxWidth: '100%',
    borderRadius: Radius.pill,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.two,
  },
  chipLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  chipText: { flexShrink: 1 },
  chipRemove: {
    minHeight: MinTouchTarget - Spacing.one,
    minWidth: MinTouchTarget - Spacing.one,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fieldWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 52,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.element,
    borderWidth: 1,
  },
  fieldAction: { justifyContent: 'center', alignItems: 'center' },
  input: { flex: 1, paddingVertical: Spacing.two },
  monoInput: { fontFamily: Fonts.mono, fontSize: 22, lineHeight: 28, letterSpacing: 2 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.two },
  headingText: { flexShrink: 1 },
  callout: { flexDirection: 'row', gap: Spacing.twoHalf, padding: Spacing.three, borderRadius: Radius.element },
  calloutIcon: { marginTop: Spacing.half },
  calloutBody: { flex: 1, gap: Spacing.one },
  card: { padding: Spacing.three, borderRadius: Radius.card, borderWidth: 1, gap: Spacing.three },
  detail: { gap: Spacing.one },
  detailText: { gap: Spacing.half },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
    padding: Spacing.three,
    borderRadius: Radius.element,
    borderWidth: 1,
  },
  listRowBody: { flex: 1, gap: Spacing.half },
  listRowChevron: { flexShrink: 0 },
  segmentLabel: { textAlign: 'center' },
  mono: { fontFamily: Fonts.mono, letterSpacing: 1 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  empty: { paddingVertical: Spacing.five, gap: Spacing.two, alignItems: 'center' },
  emptyText: { textAlign: 'center' },
  copiedRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
