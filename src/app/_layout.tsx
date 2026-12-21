import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { Suspense, use } from 'react';
import { ActivityIndicator, StyleSheet, useColorScheme } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { UserDataProvider } from '@/hooks/user-data';
import { assertBundledDatabase, DATABASE_NAME, prepareBundledDatabase } from '@/lib/bundled-database';

function LoadingDirectory() {
  return (
    // Themed, so the text is readable and there's no white flash in dark mode.
    <ThemedView style={styles.loading}>
      <ActivityIndicator />
      <ThemedText type="small">Preparing offline bank directory…</ThemedText>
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

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <StatusBar style="auto" />
      <Suspense fallback={<LoadingDirectory />}>
        <OfflineDirectory>
          <UserDataProvider>
            <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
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
