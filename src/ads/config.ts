/**
 * Every AdMob identifier and monetization switch in one place. Nothing else in the app hard-codes
 * an ad unit, a placement or a feature flag.
 *
 * This file is pure data and pure functions: no React, no `react-native`, no native package. That
 * keeps it testable in Node (`config.test.ts`), which is where the "never ship a test ad unit"
 * guarantee below is actually enforced.
 */

/**
 * The screens that may carry a banner, and nowhere else. Deliberately absent:
 *
 * - **Lookup tab** – the IFSC/MICR/SWIFT entry screen. It is keyboard-first and its primary action
 *   is "Copy IFSC"; an ad anywhere near either is how people mis-tap.
 * - **Saved tab** – short, personal, and the place people go to clear their own data.
 * - **About** – carries the privacy copy, including the copy about these ads.
 */
export const AD_PLACEMENTS = ['search-results', 'bank-directory', 'branch-list', 'branch-details'] as const;

export type AdPlacement = (typeof AD_PLACEMENTS)[number];

/** AdMob publisher account that owns the app and every unit below. */
export const ADMOB_PUBLISHER_ID = 'pub-5230281793483036';

/**
 * AdMob *app* IDs (the `~` ones), written into the native manifests by the
 * `react-native-google-mobile-ads` config plugin in `app.json`. One per store listing.
 *
 * `ios` is `null`: no iOS app has been registered in AdMob yet. See `docs/admob-setup.md`.
 */
export const ADMOB_APP_ID: { android: string; ios: string | null } = {
  android: 'ca-app-pub-5230281793483036~5234995162',
  ios: null,
};

/**
 * Production banner units (the `/` ones), per placement.
 *
 * `null` means "not created in the AdMob console yet", and a `null` unit renders **nothing** in a
 * release build — no ad, no empty container, no fallback to a test unit. Fill these in from
 * AdMob → Ad units; `resolveBannerUnitId` refuses anything that isn't a real unit under this
 * publisher, so a stray test ID can't reach production.
 */
export const PRODUCTION_BANNER_UNIT_IDS: Record<AdPlacement, string | null> = {
  'search-results': 'ca-app-pub-5230281793483036/1371258420',
  'bank-directory': 'ca-app-pub-5230281793483036/8553770566',
  'branch-list': 'ca-app-pub-5230281793483036/3133922928',
  'branch-details': 'ca-app-pub-5230281793483036/8358329445',
};

/**
 * Interstitials are off and have no code path. They are the format that interrupts, and every
 * transition in this app is someone part-way through checking a bank code. Turning this on is a
 * deliberate decision that needs a UX pass first: see `docs/admob-setup.md`.
 */
export const INTERSTITIAL_ADS_ENABLED = false;

/**
 * Native ads are off. A native ad on a branch or search list would sit in the same card shape as
 * real branch records, which is exactly what must never happen in a bank-details app — a mis-read
 * ad is a mis-read IFSC. Banners stay visibly separate chrome instead.
 */
export const NATIVE_ADS_ENABLED = false;

/**
 * Rewarded ads are off. Every feature (lookup, search, browse, copy, save, offline data) is free
 * and stays free, so there is nothing to reward and nothing to gate behind a video.
 */
export const REWARDED_ADS_ENABLED = false;

/** AdMob unit IDs look like `ca-app-pub-<16 digits>/<10 digits>`. */
export const AD_UNIT_ID_PATTERN = /^ca-app-pub-\d{16}\/\d{10}$/;

/** AdMob app IDs look like `ca-app-pub-<16 digits>~<10 digits>`. */
export const AD_APP_ID_PATTERN = /^ca-app-pub-\d{16}~\d{10}$/;

/** Google's sample publisher. Anything under it serves test creatives and earns nothing. */
export const GOOGLE_TEST_PUBLISHER_ID = 'pub-3940256099942544';

export type BannerUnitResolution =
  | { kind: 'test'; unitId: string }
  | { kind: 'production'; unitId: string }
  | { kind: 'none'; reason: 'not-configured' | 'test-unit-in-production' | 'malformed' };

/**
 * Picks the unit ID for a placement, or refuses.
 *
 * In development it is always Google's official test unit, so nobody ever generates an impression
 * (let alone a click) on a live unit while building. In a release build it is a configured
 * production unit or nothing at all — a test unit in production is invalid traffic and gets
 * publisher accounts suspended, so it is rejected rather than rendered.
 */
export function resolveBannerUnitId(
  placement: AdPlacement,
  { testUnitId, development }: { testUnitId: string; development: boolean }
): BannerUnitResolution {
  if (development) {
    return testUnitId ? { kind: 'test', unitId: testUnitId } : { kind: 'none', reason: 'not-configured' };
  }
  const unitId = PRODUCTION_BANNER_UNIT_IDS[placement];
  if (unitId === null) return { kind: 'none', reason: 'not-configured' };
  if (unitId.includes(GOOGLE_TEST_PUBLISHER_ID)) return { kind: 'none', reason: 'test-unit-in-production' };
  if (!AD_UNIT_ID_PATTERN.test(unitId)) return { kind: 'none', reason: 'malformed' };
  return { kind: 'production', unitId };
}

/**
 * Whether this platform has an AdMob app registered for it.
 *
 * iOS has none yet, so a release build there shows no ads at all rather than initializing an SDK
 * against someone else's app ID. Development builds are exempt: they run on Google's sample app ID
 * from `app.json` and serve test creatives only, which is how banners get checked on iOS at all.
 */
export function isPlatformAdConfigured(platform: 'ios' | 'android', development: boolean): boolean {
  return development || ADMOB_APP_ID[platform] !== null;
}

/**
 * Whether any placement has a usable unit. False in a release build until the units above are
 * filled in — and then the SDK is never initialized at all, so an app with no ad units does no
 * ad work whatsoever rather than initializing for nothing.
 */
export function hasAnyBannerUnit(options: { testUnitId: string; development: boolean }): boolean {
  return AD_PLACEMENTS.some((placement) => resolveBannerUnitId(placement, options).kind !== 'none');
}
