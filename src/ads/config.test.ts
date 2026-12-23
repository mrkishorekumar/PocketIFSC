import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  AD_APP_ID_PATTERN,
  AD_PLACEMENTS,
  AD_UNIT_ID_PATTERN,
  ADMOB_APP_ID,
  ADMOB_PUBLISHER_ID,
  type AdPlacement,
  GOOGLE_TEST_PUBLISHER_ID,
  hasAnyBannerUnit,
  INTERSTITIAL_ADS_ENABLED,
  isPlatformAdConfigured,
  NATIVE_ADS_ENABLED,
  PRODUCTION_BANNER_UNIT_IDS,
  resolveBannerUnitId,
  REWARDED_ADS_ENABLED,
} from '@/ads/config';

const TEST_UNIT = `ca-app-pub-3940256099942544/9214589741`;
const REAL_UNIT = `ca-app-pub-5230281793483036/1234567890`;

describe('resolveBannerUnitId (never ship a test ad unit)', () => {
  it('uses the official Google test unit in development, whatever is configured', () => {
    expect(resolveBannerUnitId('search-results', { testUnitId: TEST_UNIT, development: true })).toEqual({
      kind: 'test',
      unitId: TEST_UNIT,
    });
  });

  it('shows nothing in development when the SDK gave no test unit (Expo Go)', () => {
    expect(resolveBannerUnitId('search-results', { testUnitId: '', development: true })).toEqual({
      kind: 'none',
      reason: 'not-configured',
    });
  });

  it('shows nothing in a release build for a placement with no unit configured', () => {
    const saved = PRODUCTION_BANNER_UNIT_IDS['branch-details'];
    PRODUCTION_BANNER_UNIT_IDS['branch-details'] = null;
    try {
      expect(resolveBannerUnitId('branch-details', { testUnitId: TEST_UNIT, development: false })).toEqual({
        kind: 'none',
        reason: 'not-configured',
      });
    } finally {
      PRODUCTION_BANNER_UNIT_IDS['branch-details'] = saved;
    }
  });

  describe('with a unit configured', () => {
    const original = { ...PRODUCTION_BANNER_UNIT_IDS };
    afterEach(() => Object.assign(PRODUCTION_BANNER_UNIT_IDS, original));

    it('serves a well-formed production unit', () => {
      PRODUCTION_BANNER_UNIT_IDS['search-results'] = REAL_UNIT;
      expect(resolveBannerUnitId('search-results', { testUnitId: TEST_UNIT, development: false })).toEqual({
        kind: 'production',
        unitId: REAL_UNIT,
      });
    });

    it('refuses a Google test unit left in the production config', () => {
      PRODUCTION_BANNER_UNIT_IDS['search-results'] = TEST_UNIT;
      expect(resolveBannerUnitId('search-results', { testUnitId: TEST_UNIT, development: false })).toEqual({
        kind: 'none',
        reason: 'test-unit-in-production',
      });
    });

    it.each([
      ['an app ID pasted in place of a unit ID', 'ca-app-pub-5230281793483036~5234995162'],
      ['a truncated unit', 'ca-app-pub-5230281793483036/123'],
      ['a placeholder', 'ca-app-pub-5230281793483036/XXXXXXXXXX'],
      ['empty', ''],
    ])('refuses %s', (_name, value) => {
      PRODUCTION_BANNER_UNIT_IDS['bank-directory'] = value;
      expect(resolveBannerUnitId('bank-directory', { testUnitId: TEST_UNIT, development: false })).toEqual({
        kind: 'none',
        reason: 'malformed',
      });
    });
  });
});

describe('the units actually committed to this repo', () => {
  it.each(AD_PLACEMENTS)('%s is either unset or a real unit under our own publisher', (placement: AdPlacement) => {
    const unitId = PRODUCTION_BANNER_UNIT_IDS[placement];
    if (unitId === null) return;
    expect(unitId).toMatch(AD_UNIT_ID_PATTERN);
    expect(unitId).not.toContain(GOOGLE_TEST_PUBLISHER_ID);
    expect(unitId).toContain(ADMOB_PUBLISHER_ID.replace('pub-', ''));
  });

  it('has an Android app ID under our own publisher', () => {
    expect(ADMOB_APP_ID.android).toMatch(AD_APP_ID_PATTERN);
    expect(ADMOB_APP_ID.android).toContain(ADMOB_PUBLISHER_ID.replace('pub-', ''));
  });

  describe('app.json, which writes the IDs into the native manifests', () => {
    const appJson = JSON.parse(readFileSync(join(__dirname, '..', '..', 'app.json'), 'utf8')) as {
      expo: { plugins: (string | [string, Record<string, unknown>])[] };
    };
    const options = appJson.expo.plugins.find(
      (p): p is [string, Record<string, unknown>] => Array.isArray(p) && p[0] === 'react-native-google-mobile-ads'
    )?.[1];

    it('keeps the Android app ID in step with config.ts', () => {
      expect(options?.androidAppId).toBe(ADMOB_APP_ID.android);
    });

    // The unit IDs have `resolveBannerUnitId` guarding them; the app ID has nothing but this test.
    // Without it, registering an iOS app in AdMob and forgetting app.json would attribute every
    // iOS ad request to Google's demo app, silently and with every check still green.
    it('keeps the iOS app ID in step with config.ts once one is registered', () => {
      if (ADMOB_APP_ID.ios === null) {
        // Development-only placeholder: allowed precisely while iOS serves no ads.
        expect(options?.iosAppId).toContain(GOOGLE_TEST_PUBLISHER_ID.replace('pub-', ''));
        return;
      }
      expect(options?.iosAppId).toBe(ADMOB_APP_ID.ios);
      expect(ADMOB_APP_ID.ios).toMatch(AD_APP_ID_PATTERN);
      expect(ADMOB_APP_ID.ios).not.toContain(GOOGLE_TEST_PUBLISHER_ID.replace('pub-', ''));
    });
  });
});

describe('platform and feature gates', () => {
  it('allows ads on Android, where an AdMob app is registered', () => {
    expect(isPlatformAdConfigured('android', false)).toBe(true);
  });

  // When an iOS app is registered in AdMob, set `ADMOB_APP_ID.ios` and `app.json`'s `iosAppId`
  // together, then update this expectation and docs/admob-setup.md. Failing here is the reminder.
  it('shows no ads in an iOS release build until an iOS AdMob app exists', () => {
    expect(ADMOB_APP_ID.ios).toBeNull();
    expect(isPlatformAdConfigured('ios', false)).toBe(false);
  });

  it('still allows test ads on iOS in development', () => {
    expect(isPlatformAdConfigured('ios', true)).toBe(true);
  });

  it('initializes nothing in a release build while no production unit exists', () => {
    const saved = { ...PRODUCTION_BANNER_UNIT_IDS };
    for (const placement of AD_PLACEMENTS) PRODUCTION_BANNER_UNIT_IDS[placement] = null;
    try {
      expect(hasAnyBannerUnit({ testUnitId: TEST_UNIT, development: false })).toBe(false);
    } finally {
      Object.assign(PRODUCTION_BANNER_UNIT_IDS, saved);
    }
  });

  it('has a production unit in a release build now that the units exist', () => {
    expect(hasAnyBannerUnit({ testUnitId: TEST_UNIT, development: false })).toBe(true);
  });

  it('has something to show in development', () => {
    expect(hasAnyBannerUnit({ testUnitId: TEST_UNIT, development: true })).toBe(true);
  });

  // Tripwires, not tautologies: each of these formats interrupts a lookup or imitates a branch
  // record, so switching one on has to be a deliberate edit that also updates docs/admob-setup.md.
  it('keeps interstitial, native and rewarded ads off', () => {
    expect(INTERSTITIAL_ADS_ENABLED).toBe(false);
    expect(NATIVE_ADS_ENABLED).toBe(false);
    expect(REWARDED_ADS_ENABLED).toBe(false);
  });
});
