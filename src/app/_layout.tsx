import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { Suspense, use, useEffect, useMemo } from 'react';
import { ActivityIndicator, StyleSheet, useColorScheme } from 'react-native';

import { AdsProvider } from '@/ads/ads-context';
import { GlobalErrorBoundary } from '@/components/global-error-boundary';
import { configureObserve, ObserveInteractiveMarker, withObserveRoot } from '@/components/observe';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors, FontFamily, InterFonts, Spacing, Typography } from '@/constants/theme';
import { UserDataProvider } from '@/hooks/user-data';
import { assertBundledDatabase, DATABASE_NAME, prepareBundledDatabase } from '@/lib/bundled-database';
import { KeyboardProvider } from 'react-native-keyboard-controller';

// Hold the splash until Inter is in memory, so no screen paints in the system face first and
// then reflows into Inter.
void SplashScreen.preventAutoHideAsync();

// Performance metrics only: error messages can echo a searched IFSC or MICR code, which must never
// leave the device (AGENTS.md). `networkTraces` is off by default; it is pinned so a future default
// change can't start recording request URLs. No route integration either. Collection is on from
// first launch: the plugin in app.json ships consent as 'granted', and there is no in-app switch.
configureObserve({ errorHandlingEnabled: false, networkTraces: false });

function LoadingDirectory() {
  return (
    // Themed, so the text is readable and there's no white flash in dark mode.
    <ThemedView style={styles.loading}>
      <ActivityIndicator />
      <ThemedText type="small" themeColor="textSecondary">
        Preparing offline bank directory…
      </ThemedText>
    </ThemedView>
  );
}

function OfflineDirectory({ children }: { children: React.ReactNode }) {
  use(prepareBundledDatabase());
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={assertBundledDatabase} useSuspense>
      {children}
    </SQLiteProvider>
  );
}

/** Navigation chrome (headers, card backgrounds) drawn from the app's own palette and Inter. */
function useNavigationTheme(dark: boolean): Theme {
  return useMemo(() => {
    const base = dark ? DarkTheme : DefaultTheme;
    const palette = dark ? Colors.dark : Colors.light;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: palette.tint,
        background: palette.background,
        card: palette.background,
        text: palette.text,
        border: palette.border,
      },
    };
  }, [dark]);
}

/**
 * The boundary is outside every provider, font load and the splash gate, so an error in any of
 * them still lands on a recovery screen. Expo Router has no root-level boundary of its own: it only
 * adds one to routes that export `ErrorBoundary`, and none here do.
 */
function RootLayout() {
  return (
    <GlobalErrorBoundary>
      <AppShell />
    </GlobalErrorBoundary>
  );
}

// Observe measures time to first render from this wrapper (see AGENTS.md, "Expo Observe").
export default withObserveRoot(RootLayout);

function AppShell() {
  const colorScheme = useColorScheme();
  const dark = colorScheme === 'dark';
  const navigationTheme = useNavigationTheme(dark);
  const [fontsLoaded, fontError] = useFonts(InterFonts);

  useEffect(() => {
    // A missing or corrupt font file must not leave the user staring at the splash screen:
    // React Native falls back to the system face and the app stays usable.
    if (fontsLoaded || fontError) void SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    // Edge-to-edge is on by default (Expo SDK 58+ / Android 15+), so tell the provider the status
    // and navigation bars are already translucent – otherwise it redraws them opaque and the app
    // gains extra top/bottom padding. https://github.com/kirillzyusko/react-native-keyboard-controller/issues/14
    <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
      <ThemeProvider value={navigationTheme}>
        <StatusBar style="auto" />
        <Suspense fallback={<LoadingDirectory />}>
          <OfflineDirectory>
            <UserDataProvider>
              {/* Mounts only after fonts and the bundled DB are ready, so it marks the point the user can act. */}
              <ObserveInteractiveMarker />
              {/* Ads gather consent and start their SDK in an effect, after a delay: nothing here
                  is awaited, so a slow or unreachable ad network can never hold up a lookup. */}
              <AdsProvider>
                <Stack
                  screenOptions={{
                    headerBackButtonDisplayMode: 'minimal',
                    headerTitleStyle: { fontFamily: FontFamily.semiBold, fontSize: Typography.heading.fontSize },
                  }}>
                  <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Pocket IFSC' }} />
                  <Stack.Screen name="branch/[ifsc]" options={{ title: 'Branch' }} />
                  <Stack.Screen name="bank/[code]/index" options={{ title: 'Bank' }} />
                  <Stack.Screen name="bank/[code]/[state]/index" options={{ title: 'Districts' }} />
                  <Stack.Screen name="bank/[code]/[state]/[district]" options={{ title: 'Branches' }} />
                  <Stack.Screen name="about" options={{ title: 'About', presentation: 'modal' }} />
                </Stack>
              </AdsProvider>
            </UserDataProvider>
          </OfflineDirectory>
        </Suspense>
      </ThemeProvider>
    </KeyboardProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
});
