import { TurboModuleRegistry } from 'react-native';

type AdsLib = typeof import('react-native-google-mobile-ads');

/**
 * The one place the app touches `react-native-google-mobile-ads`.
 *
 * The package resolves its native module with `TurboModuleRegistry.getEnforcing`, which throws at
 * import time when the module is absent — and it is absent in Expo Go, which only bundles Expo's
 * own native modules. So it is probed first and required lazily, exactly like `components/observe.tsx`
 * does for `expo-observe`. Without the native module every export below is a no-op, `IS_ADS_AVAILABLE`
 * is false, and the app runs as a completely ad-free offline directory.
 */
function loadAds(): AdsLib | null {
  if (!TurboModuleRegistry.get('RNGoogleMobileAdsModule')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- must stay lazy, see above
    return require('react-native-google-mobile-ads') as AdsLib;
  } catch {
    // Ads are optional revenue, never a dependency: a package that fails to load must not stop
    // the app from starting or from looking anything up.
    return null;
  }
}

const lib = loadAds();

/** False in Expo Go. Ads need a development or release build. */
export const IS_ADS_AVAILABLE = lib !== null;

/** Google's official adaptive-banner test unit, or `''` when the SDK isn't present. */
export const TEST_BANNER_UNIT_ID: string = lib?.TestIds.ADAPTIVE_BANNER ?? '';

export type AdsSetup = {
  /** UMP says ads may be requested (consent obtained, or not required in this region). */
  canRequestAds: boolean;
  /** UMP requires an in-app entry point back to the consent form (EEA/UK). */
  privacyOptionsRequired: boolean;
};

const NO_ADS: AdsSetup = { canRequestAds: false, privacyOptionsRequired: false };

/**
 * Gathers consent, then configures and initializes the SDK — in that order, because the SDK can
 * preload ads during `initialize()` and must not do so before the user's choice is known.
 *
 * Never throws. Every failure path resolves to "don't show ads", because the app's job is the
 * offline directory and the ad SDK is a bolt-on that is allowed to be unavailable (no network on
 * first run, no consent form published yet, user declined).
 */
export async function prepareAds(): Promise<AdsSetup> {
  if (!lib) return NO_ADS;

  let info;
  try {
    info = await lib.AdsConsent.gatherConsent();
  } catch {
    // The form needs the network, and this app is used offline. Google's guidance is to fall back
    // to the decision stored from a previous session rather than give up on ads entirely.
    try {
      info = await lib.AdsConsent.getConsentInfo();
    } catch {
      return NO_ADS;
    }
  }

  const privacyOptionsRequired =
    info.privacyOptionsRequirementStatus === lib.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
  if (!info.canRequestAds) return { canRequestAds: false, privacyOptionsRequired };

  try {
    await lib.default().setRequestConfiguration({
      // A bank-branch directory is general-audience content; G keeps the creatives in step with it
      // and off the formats that would be out of place next to account details.
      maxAdContentRating: lib.MaxAdContentRating.G,
      // Not a children's app, and no age signal is collected, so neither flag is claimed.
      tagForChildDirectedTreatment: false,
      tagForUnderAgeOfConsent: false,
    });
    await lib.default().initialize();
  } catch {
    return { canRequestAds: false, privacyOptionsRequired };
  }
  return { canRequestAds: true, privacyOptionsRequired };
}

/**
 * Reopens the UMP privacy form so someone can change or withdraw their ad-consent choice.
 * Resolves to the refreshed setup; the caller decides what to do with a now-false `canRequestAds`.
 */
export async function openAdsPrivacyOptions(): Promise<AdsSetup> {
  if (!lib) throw new Error('Ad settings are not available in Expo Go.');
  const info = await lib.AdsConsent.showPrivacyOptionsForm();
  return {
    canRequestAds: info.canRequestAds,
    privacyOptionsRequired:
      info.privacyOptionsRequirementStatus === lib.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED,
  };
}

/**
 * The banner view and its size enum, or `null` without the SDK. Returned together so a caller can
 * narrow once and render, instead of null-checking each piece. Built once, so rendering a banner
 * doesn't allocate a fresh object on every pass.
 */
const BANNER = lib ? { BannerAd: lib.BannerAd, BannerAdSize: lib.BannerAdSize } : null;

export function getBannerAd(): { BannerAd: AdsLib['BannerAd']; BannerAdSize: AdsLib['BannerAdSize'] } | null {
  return BANNER;
}
