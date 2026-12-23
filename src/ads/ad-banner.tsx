import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAds } from '@/ads/ads-context';
import { type AdPlacement, resolveBannerUnitId } from '@/ads/config';
import { getBannerAd, TEST_BANNER_UNIT_ID } from '@/ads/mobile-ads';
import { holdRetryDelay, shouldShowAd } from '@/ads/policy';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useKeyboardVisible } from '@/hooks/use-keyboard-visible';
import { useTheme } from '@/hooks/use-theme';

/** Tallest an in-content banner may grow to, so it can't swallow the end of a branch record. */
const INLINE_MAX_HEIGHT = 160;

export type AdBannerProps = {
  placement: AdPlacement;
  /** Rows of real content on this screen; `policy.ts` requires a minimum before any ad shows. */
  contentRows: number;
  /** `anchored` pins it under the screen (use `AdAnchor`); `inline` sits at the end of content. */
  variant?: 'anchored' | 'inline';
};

/**
 * A single adaptive banner, or nothing at all.
 *
 * Three rules shape everything below:
 *
 * 1. **It is invisible until it has actually loaded.** The view is mounted at zero height and only
 *    takes up space once `onAdLoaded` reports real dimensions, so the screen never shows an empty
 *    ad slot and never reflows content that someone is part-way through reading.
 * 2. **A failure is final for this mount.** Offline is the normal state for this app, so a failed
 *    request releases the slot and is never retried in a loop.
 * 3. **One banner exists in the app at a time**, held through the slot in `AdsProvider` and gated
 *    by the pure rules in `policy.ts`.
 */
export function AdBanner({ placement, contentRows, variant = 'anchored' }: AdBannerProps) {
  const { status, startedAt, slotHeldBy, readSlot, readLastReleasedAt, claimSlot, releaseSlot } = useAds();
  const { width: windowWidth } = useWindowDimensions();
  const keyboardVisible = useKeyboardVisible();

  const [focused, setFocused] = useState(false);
  const [failed, setFailed] = useState(false);
  // Bumped by the timer below purely to re-run the gate; its value is never read.
  const [recheck, setRecheck] = useState(0);

  // Tab screens stay mounted when you switch tabs, so "is this screen mounted" is not "is the user
  // looking at it". Focus is what decides whether this placement may hold the slot.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  const unit = useMemo(
    () => resolveBannerUnitId(placement, { testUnitId: TEST_BANNER_UNIT_ID, development: __DEV__ }),
    [placement]
  );

  useEffect(() => {
    const now = Date.now();
    const lastReleasedAt = readLastReleasedAt();
    const decision = shouldShowAd({
      placement,
      now,
      startedAt,
      lastReleasedAt,
      slotHeldBy: readSlot(),
      contentRows,
      focused,
      keyboardVisible,
      sdkReady: status === 'ready',
      unitConfigured: unit.kind !== 'none' && !failed,
    });
    if (decision.kind === 'show') {
      claimSlot(placement);
      return;
    }
    releaseSlot(placement);
    // The warm-up and cooldown holds expire by themselves, and nothing else would re-run this
    // effect when they do. Without this timer, closing the keyboard inside the cooldown window
    // would hide the banner for the rest of the screen visit.
    const wait = holdRetryDelay(decision.reason, { now, startedAt, lastReleasedAt });
    if (wait === null) return;
    const timer = setTimeout(() => setRecheck((n) => n + 1), wait);
    return () => clearTimeout(timer);
    // `slotHeldBy` is not read directly here (the ref behind `readSlot` is), but a change to it is
    // the signal that the slot may now be free for a placement that was waiting.
  }, [
    placement,
    contentRows,
    focused,
    keyboardVisible,
    status,
    startedAt,
    unit.kind,
    failed,
    recheck,
    slotHeldBy,
    readSlot,
    readLastReleasedAt,
    claimSlot,
    releaseSlot,
  ]);

  // `releaseSlot` is stable and `placement` never changes for a given banner, so this cleanup only
  // runs when the screen itself goes away.
  useEffect(() => () => releaseSlot(placement), [placement, releaseSlot]);

  const banner = getBannerAd();
  if (slotHeldBy !== placement || unit.kind === 'none' || !banner) return null;

  const inline = variant === 'inline';
  return (
    <BannerFrame
      BannerAd={banner.BannerAd}
      size={inline ? banner.BannerAdSize.INLINE_ADAPTIVE_BANNER : banner.BannerAdSize.LARGE_ANCHORED_ADAPTIVE_BANNER}
      unitId={unit.unitId}
      inline={inline}
      // An anchored banner spans the device; an inline one has to fit the padded content column.
      width={inline ? Math.floor(Math.min(windowWidth - Spacing.three * 2, MaxContentWidth)) : undefined}
      onFailed={() => setFailed(true)}
    />
  );
}

type BannerFrameProps = {
  BannerAd: NonNullable<ReturnType<typeof getBannerAd>>['BannerAd'];
  size: string;
  unitId: string;
  inline: boolean;
  width: number | undefined;
  onFailed: () => void;
};

/**
 * Mounted only while this placement holds the slot, which is what keeps `loaded` honest: a
 * re-claimed slot remounts this and starts from "nothing loaded" rather than briefly showing the
 * previous ad's chrome around an empty view.
 */
function BannerFrame({ BannerAd, size, unitId, inline, width, onFailed }: BannerFrameProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [loaded, setLoaded] = useState(false);

  return (
    <View
      style={
        loaded
          ? [
              styles.shown,
              {
                backgroundColor: theme.background,
                borderTopColor: theme.border,
                // Clears the Android gesture bar. On iOS `AdAnchor` reserves the home-indicator
                // inset for the whole screen instead, so adding it here too would double it.
                paddingBottom: inline || Platform.OS === 'ios' ? 0 : insets.bottom,
              },
            ]
          : styles.measuring
      }>
      {loaded && (
        <ThemedText type="label" themeColor="textSecondary" accessibilityLabel="Advertisement" style={styles.label}>
          Ad
        </ThemedText>
      )}
      <BannerAd
        unitId={unitId}
        size={size}
        width={width}
        maxHeight={inline ? INLINE_MAX_HEIGHT : undefined}
        onAdLoaded={() => setLoaded(true)}
        onAdFailedToLoad={onFailed}
      />
    </View>
  );
}

/**
 * Pins a banner below a screen's scrolling content instead of over it, so an ad can never cover a
 * result, a code or a button. Wrap the screen's own root element.
 */
export function AdAnchor({
  placement,
  contentRows,
  children,
}: {
  placement: AdPlacement;
  contentRows: number;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    // This wrapper means the scroll view inside is no longer the first subview of the screen's
    // view controller, which is the condition iOS puts on the automatic safe-area adjustment that
    // `useScrollBottomInset` (components/ui.tsx) relies on — it returns 0 on iOS for exactly that
    // reason. Reserve the home-indicator inset here instead, so it applies to whatever ends up at
    // the bottom edge: the banner when one is showing, the list itself when none is. Android is
    // unchanged, where the scroll view and the banner each pad themselves.
    <View style={[styles.fill, Platform.OS === 'ios' && { paddingBottom: insets.bottom }]}>
      {children}
      <AdBanner placement={placement} contentRows={contentRows} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // Mounted but weightless, and out of flow: `Screen` puts a `gap` between its children, so an
  // in-flow zero-height view would still reserve that gap under a record while the ad loads.
  // (The library's own view is already 0x0 until it loads; this hides the label and chrome.)
  measuring: { position: 'absolute', height: 0, overflow: 'hidden' },
  shown: {
    alignItems: 'center',
    paddingTop: Spacing.one,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  label: { alignSelf: 'center', paddingBottom: Spacing.half },
});
