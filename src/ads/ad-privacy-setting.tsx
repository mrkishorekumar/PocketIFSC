import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useAds } from '@/ads/ads-context';
import { IS_ADS_AVAILABLE, openAdsPrivacyOptions } from '@/ads/mobile-ads';
import { ThemedText } from '@/components/themed-text';
import { Button, Note } from '@/components/ui';

/**
 * The way back into Google's consent form, so an ad-consent choice can be changed or withdrawn
 * after the first run.
 *
 * It appears only where UMP says a privacy entry point is required (the EEA and the UK). Elsewhere
 * no consent form was ever shown, so a button that opened an empty one would be noise.
 */
export function AdPrivacySetting() {
  const { status, privacyOptionsRequired, applySetup } = useAds();
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);

  if (!IS_ADS_AVAILABLE) {
    return <Note>Ads are not available in Expo Go. They work in development and release builds.</Note>;
  }
  if (status === 'unavailable') return <Note>This version of the app shows no ads.</Note>;
  if (!privacyOptionsRequired) return null;

  const open = async () => {
    let result: { text: string; failed: boolean };
    try {
      const setup = await openAdsPrivacyOptions();
      applySetup(setup);
      result = {
        text: setup.canRequestAds
          ? 'Your ad choices were saved. They apply to the next ad the app loads.'
          : 'Your ad choices were saved. The app will stop showing ads.',
        failed: false,
      };
    } catch (err) {
      result = {
        text: `Couldn’t open ad choices: ${err instanceof Error ? err.message : String(err)}`,
        failed: true,
      };
    }
    setMessage(result);
    AccessibilityInfo.announceForAccessibility(result.text);
  };

  return (
    <>
      <Button
        label="Ad privacy choices"
        icon="info"
        accessibilityHint="Opens Google’s consent form so you can change or withdraw your ad choices"
        onPress={() => void open()}
      />
      {message && (
        <ThemedText type="small" accessibilityRole="alert" themeColor={message.failed ? 'danger' : 'text'}>
          {message.text}
        </ThemedText>
      )}
    </>
  );
}
