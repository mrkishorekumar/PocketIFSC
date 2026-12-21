import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { Suspense, use, useEffect, useMemo } from 'react';
import { ActivityIndicator, StyleSheet, useColorScheme } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors, FontFamily, InterFonts, Spacing, Typography } from '@/constants/theme';
import { UserDataProvider } from '@/hooks/user-data';
import { assertBundledDatabase, DATABASE_NAME, prepareBundledDatabase } from '@/lib/bundled-database';

// Hold the splash until Inter is in memory, so no screen paints in the system face first and
// then reflows into Inter.
void SplashScreen.preventAutoHideAsync();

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

export default function RootLayout() {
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
    <ThemeProvider value={navigationTheme}>
      <StatusBar style="auto" />
      <Suspense fallback={<LoadingDirectory />}>
        <OfflineDirectory>
          <UserDataProvider>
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
          </UserDataProvider>
        </OfflineDirectory>
      </Suspense>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
});
