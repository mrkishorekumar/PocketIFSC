import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { IS_OBSERVE_AVAILABLE, setObserveConsent } from '@/components/observe';
import { ThemedText } from '@/components/themed-text';
import { Note, Segmented } from '@/components/ui';
import { useAsync } from '@/hooks/use-async';
import { useUserData } from '@/hooks/user-data';
import { getMetricsConsent, type MetricsConsent, setMetricsConsent } from '@/lib/user-store';

const OPTIONS: { value: MetricsConsent; label: string }[] = [
  { value: 'not-granted', label: 'Off' },
  { value: 'granted', label: 'On' },
];

/**
 * The opt-in for anonymous performance metrics. Observe is off until the user picks "On" (the
 * `expo-observe` plugin in app.json ships it as `not-granted`), and "Off" again deletes what it
 * stored on the device.
 */
export function MetricsConsentSetting() {
  const { db, version, write } = useUserData();
  const consent = useAsync<MetricsConsent>(`metrics-consent:${version}`, () => getMetricsConsent(db), {
    keepPrevious: true,
  });
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);

  const change = async (next: MetricsConsent) => {
    let result: { text: string; failed: boolean };
    try {
      // Observe's own switch goes first: if it can't save the value, the screen must not claim
      // the new state.
      await setObserveConsent(next);
      await write((userDb) => setMetricsConsent(userDb, next));
      result =
        next === 'granted'
          ? { text: 'Performance metrics are on. Measuring starts no later than the next time the app opens.', failed: false }
          : { text: 'Performance metrics are off. Measurements stored on this device were deleted.', failed: false };
    } catch (err) {
      result = {
        text: `Couldn’t change this setting: ${err instanceof Error ? err.message : String(err)}`,
        failed: true,
      };
    }
    setMessage(result);
    AccessibilityInfo.announceForAccessibility(result.text);
  };

  // Expo Go has no metrics module, so a switch there would only ever fail.
  if (!IS_OBSERVE_AVAILABLE) {
    return <Note>Performance metrics are not available in Expo Go. They work in development and release builds.</Note>;
  }

  if (consent.status === 'error') return <Note tone="danger">Couldn’t read this setting: {consent.message}</Note>;

  return (
    <>
      <Segmented
        label="Share anonymous performance metrics"
        options={OPTIONS}
        value={consent.status === 'done' ? consent.data : 'not-granted'}
        onChange={(value) => void change(value)}
      />
      {message && (
        <ThemedText type="small" accessibilityRole="alert">
          {message.text}
        </ThemedText>
      )}
    </>
  );
}
