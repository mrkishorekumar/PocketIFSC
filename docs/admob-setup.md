# AdMob setup

Everything the app does with Google AdMob, and the steps that are still manual. The code side lives
in [`src/ads/`](../src/ads); the identifiers and switches are all in
[`src/ads/config.ts`](../src/ads/config.ts), and nothing else in the app hard-codes an ad unit.

## What ships today

| | |
|---|---|
| SDK | `react-native-google-mobile-ads` 17.6.1, via its Expo config plugin in `app.json` |
| Formats | Adaptive **banners** only |
| Interstitial / native / rewarded | **Off**, with no code path (`INTERSTITIAL_ADS_ENABLED`, `NATIVE_ADS_ENABLED`, `REWARDED_ADS_ENABLED`) |
| Consent | Google UMP (`AdsConsent`), gathered before the SDK is initialized |
| Android AdMob app | `ca-app-pub-5230281793483036~5234995162` |
| iOS AdMob app | **none registered** – see [Before any iOS release](#before-any-ios-release) |
| Production ad units | **4 banner units created** (one per placement) and set in `PRODUCTION_BANNER_UNIT_IDS` |

Ads need a development or release build. In Expo Go there is no native module, `IS_ADS_AVAILABLE`
is false, and the app is a plain offline directory.

## Placement

One banner at a time, app-wide. Where it can appear, and the minimum content first
([`src/ads/policy.ts`](../src/ads/policy.ts)):

| Placement | Screen | Needs | Position |
|---|---|---|---|
| `search-results` | Search tab | 5 results | anchored under the list |
| `bank-directory` | Banks tab | 8 banks | anchored under the list |
| `branch-list` | Bank → state → district branches | 5 branches | anchored under the list |
| `branch-details` | Branch record | the record | inline, after the last line of content |

Where there is deliberately **no** ad:

- **Lookup tab.** The IFSC/MICR/SWIFT entry screen: keyboard-first, and its primary action is
  "Copy IFSC". An ad near either is how people mis-tap.
- **Saved tab.** Short, personal, and the place people go to clear their own data.
- **About.** It carries the privacy copy, including the copy about these ads.

Rules the gate applies, in order: a unit must be configured → consent gathered and the SDK up →
the screen must be the focused one → the keyboard must be down → the screen must have enough
content → the single app-wide slot must be free → the app must be more than 5 s old
(`AD_WARM_UP_MS`) → the previous banner must have gone at least 30 s ago (`AD_COOLDOWN_MS`).
A banner that is already on screen keeps running: the slot, warm-up and cooldown rules gate
*starting* one, never tear down one somebody is looking at.

The banner is mounted at zero height and only takes up space once the ad has actually loaded, so
there is no empty slot, no layout jump into content, and no broken container. A failed request
releases the slot and is not retried for that mount — offline is this app's normal state.

## Before the first release with ads

1. ~~Create four banner ad units~~ — done (`search-results`, `bank-directory`, `branch-list`, `branch-details`).
2. ~~Paste them into `PRODUCTION_BANNER_UNIT_IDS`~~ — done. Before that
   `resolveBannerUnitId` returns `none` and the SDK is never even initialized in a release build.
   The guard is not cosmetic: a Google test unit or a malformed ID in that map is **refused**
   rather than rendered, because test impressions on a live app are invalid traffic and get
   publisher accounts suspended. `src/ads/config.test.ts` fails if a test ID is ever committed.
3. **Publish `app-ads.txt`.** Copy [`docs/app-ads.txt`](app-ads.txt) to the root of the developer
   website listed on the store entry, so it resolves at `https://<your-domain>/app-ads.txt`. The
   domain has to match the one on the Play listing exactly. AdMob crawls it within about 24 hours;
   check the status in AdMob → Apps → app-ads.txt.
4. **Play Console → App content → Ads:** answer **"Yes, my app contains ads"**.
5. **Privacy policy.** One is already required for the opt-in performance metrics; it now also has
   to cover advertising (Google as an ad partner, the advertising ID, and how to change consent).
   See [`store-privacy.md`](store-privacy.md).
6. **UMP messages.** In AdMob → Privacy & messaging, publish a GDPR message (and an IDFA message
   before any iOS release). Without a published message `gatherConsent()` resolves without showing
   a form, and in the EEA `canRequestAds` stays false, so no ads serve.
7. Rebuild natively (`npx expo prebuild` / a fresh EAS build). Plugin options are compiled into the
   manifests; a JS-only update will not pick them up.

## Before any iOS release

`ADMOB_APP_ID.ios` is `null` and `isPlatformAdConfigured('ios', false)` is therefore false, so an
iOS release build shows no ads whatsoever. The `iosAppId` in `app.json` is Google's **sample** app
ID (`ca-app-pub-3940256099942544~1458002511`); it is there only so a development build can serve
test banners on iOS without the SDK crashing on a missing `GADApplicationIdentifier`.

To turn iOS on: register the iOS app in AdMob, put the real app ID in both `app.json` (`iosAppId`)
and `ADMOB_APP_ID.ios`, then add the two iOS-only plugin options that are deliberately omitted
today because no iOS ads serve:

- `skAdNetworkItems` – the identifiers from
  <https://developers.google.com/admob/ios/3p-skadnetworks>, refreshed periodically.
- `userTrackingUsageDescription` – the App Tracking Transparency prompt string. Note the app does
  **not** currently call `requestTrackingAuthorization`, so no ATT prompt is shown and iOS ads are
  non-personalized by default; adding the string without adding the prompt would put an unused key
  in `Info.plist`.

## Testing

Use **only** Google's official test ads, and never click a live ad to see if it works — both are
invalid traffic. In a development build `resolveBannerUnitId` returns `TestIds.ADAPTIVE_BANNER`
unconditionally, whatever is in the production map, so this is the default and takes no setup. A
correctly configured test ad is labelled "Test Ad" by Google.

To exercise a banner quickly, make a screen temporarily eligible: the gate needs ~5 s since launch,
a focused screen, the keyboard down, and enough rows (search for something broad, e.g. "state bank
mumbai"). To check the EEA consent flow on a device, pass `debugGeography` and
`testDeviceIdentifiers` to `AdsConsent.gatherConsent()` in `src/ads/mobile-ads.ts` while testing —
and take it out again before committing.

## If interstitials are ever enabled

`INTERSTITIAL_ADS_ENABLED` exists so this is a decision rather than a drift. Before flipping it,
note that the formats guidance this implementation follows rules out showing one at launch, during
a search, while typing, on copy, on opening branch details, during navigation, or on return from
background — which is nearly every transition this app has. The only candidate that is not
mid-task is returning to the Lookup tab after finishing a branch record, and even that needs a
frequency cap, a UX pass and a policy review first. Nothing in the code shows one today.
