import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { IconSize, MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export const ERROR_TITLE = 'Something went wrong';
export const ERROR_DESCRIPTION = 'We encountered an unexpected issue. Please try again.';

const FADE_IN_MS = 250;
const PRESS_IN_MS = 90;
const PRESS_OUT_MS = 140;
const PRESSED_SCALE = 0.97;

/**
 * Shown in place of the whole app after an unexpected render error.
 *
 * This renders while the app is already broken, so it leans on as little as possible: no router,
 * no database, no user-data context and no `useSafeAreaInsets` (which needs a provider that may be
 * the very thing that failed). Theme, fonts and icons are all bundled and need no provider.
 * It uses React Native's own `Animated` rather than Reanimated so a worklet problem can't stop
 * the recovery screen from appearing. Technical details are never shown here; they go to the log.
 */
export function ErrorFallback({ onRetry }: { onRetry: () => void }) {
  const theme = useTheme();
  const [opacity] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(1));
  // Read at press time, not render time, so the answer is current without a re-render.
  const reduceMotion = useRef(false);

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (cancelled) return;
        reduceMotion.current = reduced;
        if (reduced) {
          opacity.setValue(1);
        } else {
          Animated.timing(opacity, {
            toValue: 1,
            duration: FADE_IN_MS,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }).start();
        }
      })
      // If the setting can't be read, showing the screen at once beats leaving it invisible.
      .catch(() => opacity.setValue(1));
    // Screen readers should hear what happened without having to find the screen first.
    AccessibilityInfo.announceForAccessibility(`${ERROR_TITLE}. ${ERROR_DESCRIPTION}`);
    return () => {
      cancelled = true;
    };
  }, [opacity]);

  const press = (to: number, duration: number) => {
    if (reduceMotion.current) return;
    Animated.timing(scale, { toValue: to, duration, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
      <StatusBar style="auto" />
      <Animated.View style={[styles.content, { opacity }]}>
        <View style={[styles.iconWrap, { backgroundColor: theme.dangerSurface }]}>
          <Icon name="error" size={IconSize.state * 2} color={theme.danger} />
        </View>
        <ThemedText type="subtitle" accessibilityRole="header" style={styles.centered}>
          {ERROR_TITLE}
        </ThemedText>
        <ThemedText type="body" themeColor="textSecondary" style={styles.centered}>
          {ERROR_DESCRIPTION}
        </ThemedText>
        <Animated.View style={[styles.buttonWrap, { transform: [{ scale }] }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try Again"
            accessibilityHint="Reloads the screen. Your saved branches are not affected."
            onPress={onRetry}
            onPressIn={() => press(PRESSED_SCALE, PRESS_IN_MS)}
            onPressOut={() => press(1, PRESS_OUT_MS)}
            style={[styles.button, { backgroundColor: theme.tint }]}>
            <Icon name="update" size={IconSize.row} color={theme.onTint} />
            <ThemedText type="bodyStrong" style={{ color: theme.onTint }}>
              Try Again
            </ThemedText>
          </Pressable>
        </Animated.View>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: {
    width: '100%',
    maxWidth: 480,
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  iconWrap: {
    width: 96,
    height: 96,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  centered: { textAlign: 'center' },
  buttonWrap: { alignSelf: 'stretch', marginTop: Spacing.three },
  button: {
    minHeight: MinTouchTarget + Spacing.two,
    borderRadius: Radius.element,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.twoHalf,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
});
