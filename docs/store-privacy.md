# Store privacy answers

What to enter in the Google Play **Data safety** form for Pocket IFSC, and the facts behind each
answer. Keep this file in step with the app: if what Observe collects changes, the About screen,
the README and these answers change in the same commit (see [AGENTS.md](../AGENTS.md)).

Checked against `expo-observe 58.1.2` / `expo-app-metrics` on 2026-12-22 and
`react-native-google-mobile-ads 17.6.1` on 2026-12-23. Re-check after every upgrade of either
(read the CHANGELOG and the permissions in the merged manifest). The AdMob rows below follow
Google's own publisher disclosure guidance at
<https://support.google.com/admob/answer/11140645>; **re-read that page before submitting**,
because the list Google asks publishers to declare changes over time.

## What the app does

- Performance metrics are **opt-in**. The `expo-observe` plugin in `app.json` ships consent as
  `not-granted`; nothing is stored or sent until the user picks **On** under About → Performance
  metrics. **Off** deletes the measurements stored on the device (`Observe.setConsent`).
- Nothing about branches goes through Observe: no searches, no IFSC/MICR/SWIFT codes, no saved
  branches, no recents. There is no `logEvent` and no route integration, and
  `errorHandlingEnabled` and `networkTraces` are both `false` (`src/app/_layout.tsx`). The single
  `Observe.reportError` call (`GlobalErrorBoundary`) sends only an error type and component stack.
- Apart from ads (below), the app makes **no network requests of its own**: branch data is bundled
  and every lookup is local. (`Linking.openURL` is used only for `tel:` links.)
- **Ads** are Google AdMob banners on four screens (see [admob-setup.md](admob-setup.md)). Google
  is an advertising partner acting for its own purposes, not a service provider, so unlike Observe
  this is **shared** data. Nothing about the user's activity in the app is passed to it: no
  searches, no IFSC/MICR/SWIFT codes, no saved branches, no recents, no keywords and no custom
  targeting. Consent is gathered through Google's User Messaging Platform before the SDK starts,
  and `delayAppMeasurementInit` is on so Google Analytics for Firebase measurement cannot start
  before that happens.
- Data goes over HTTPS to Expo's collector (`https://o.expo.dev/`, OpenTelemetry). Expo is a
  service provider acting for the developer, not an advertiser or data broker.

## What is sent when the user turns it on

| Data | Notes |
|---|---|
| Start-up, first-render and interactive timings, frame statistics | Performance of the app itself. |
| App name, package name, version, build number, Expo SDK and React Native versions | |
| Android/iOS version, device model and device name, language tag | |
| Battery level, thermal state, connection type and cost | Used by Expo to tell a slow device from a slow network. |
| Random installation ID (`expo.eas_client.id`) | Stable across launches. Changes on reinstall or data clear. Identifies an installation, not a person or a device. |
| Native crash report: signal, termination reason, stack trace of the crashing thread, app version | Written at crash time and sent on a later launch. Unhandled JavaScript errors are **not** sent. |
| Render-error report, when the app shows its error screen: error type name and component stack (screen/component names) | Never the error message or JS stack, which could echo a searched code. Sent only if the user opted in. |

## Google Play – Data safety form

**Data collection and security**

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data collected by your app encrypted in transit? | **Yes** (HTTPS) |
| Do you provide a way for users to request that their data is deleted? | **Decide before release.** Off in the app deletes only what is on the device. Data already sent is keyed to a random installation ID that you cannot match to a person, so a deletion request cannot be answered from your side. Choose **No** unless you add a contact route and a way to look up the ID; do not claim a mechanism that does not exist. |

**Data types.** Answer **No** for every type not listed here (personal info, financial info,
health, messages, photos and files, audio, calendar, contacts, web browsing, **search history**,
and so on). In particular: the app never sends what was searched for, any IFSC/MICR/SWIFT code, a
saved branch or a recent search anywhere, to Expo or to Google.

*Performance metrics (Expo Observe) — opt-in:*

| Play category → type | Collected | Shared | Optional? | Purpose | Why |
|---|---|---|---|---|---|
| App info and performance → **Crash logs** | Yes | No | **Yes, users can choose** | Analytics | Native crash reports. |
| App info and performance → **Diagnostics** | Yes | No | **Yes, users can choose** | Analytics | Timings, frame stats, battery, thermal and connection type. |
| App info and performance → **Other app performance data** | Yes | No | **Yes, users can choose** | Analytics | Start-up and render timings. |
| Device or other IDs → **Device or other IDs** | Yes | No | **Yes, users can choose** | Analytics | The installation ID. |

*Ads (Google AdMob) — not optional, because the banners are part of the free app:*

| Play category → type | Collected | Shared | Optional? | Purpose | Why |
|---|---|---|---|---|---|
| Device or other IDs → **Device or other IDs** | Yes | **Yes** | No | Advertising or marketing | The Android advertising ID, used by Google to select and measure ads. |
| Location → **Approximate location** | Yes | **Yes** | No | Advertising or marketing | Google derives a coarse region from the IP address of an ad request. The app itself asks for **no** location permission and reads no device location. |
| App activity → **App interactions** | Yes | **Yes** | No | Advertising or marketing | Ad impressions and clicks. Declare it; it covers interaction with the ad, not with the directory. |

Everything above: **processed ephemerally: No**.

Why the two blocks differ on "Shared". For Observe, "No" relies on Google's exemption for a service
provider handling data on the developer's behalf (Expo). Google AdMob is **not** a service provider
in that sense — it uses the data for its own advertising purposes — so those rows are **shared**.
The device model, OS and language are context sent with the diagnostics above; Play has no separate
type for them.

If `PRODUCTION_BANNER_UNIT_IDS` is still all `null` in the build you submit, the ad SDK is never
initialized and the AdMob rows do not apply yet — but the Play answers must match the build that is
actually live, so fill the units in first and declare them, rather than shipping ads against a
"no ads" declaration.

## Other things the Play Console asks for

- **Privacy policy URL.** Required because the app handles this data. The repo has none yet, so
  one has to be written and hosted (a public page, not a PDF download). It should repeat the
  tables above, say that metrics are off until switched on in About, name Google as the
  advertising partner, link to <https://policies.google.com/technologies/partner-sites>, and
  explain how to change ad consent (About → Ad privacy choices, where UMP requires it) and how to
  reset or delete the advertising ID in Android settings.
- **Permissions.** Observe's WorkManager dependency adds four *normal* permissions to the merged
  manifest: `WAKE_LOCK`, `ACCESS_NETWORK_STATE`, `RECEIVE_BOOT_COMPLETED` and `FOREGROUND_SERVICE`.
  `INTERNET` was already present. None is a runtime permission, so no prompt appears.
  The AdMob SDK adds `com.google.android.gms.permission.AD_ID` (also normal, no prompt) when the
  manifests are merged — it is not in `android/app/src/main/AndroidManifest.xml` after prebuild, so
  check the **merged** manifest of a release build. Play's "Advertising ID" declaration under App
  content must then say the app uses it.
  The merged manifest declares WorkManager's `SystemForegroundService` with no
  `foregroundServiceType`, and the app never starts a foreground service itself. If Play Console
  asks about foreground services, check the permission list again with the steps in the change log.
- **Ads.** Answer **"Yes, my app contains ads"** under App content → Ads. Pocket IFSC is not
  directed at children: `tagForChildDirectedTreatment` and `tagForUnderAgeOfConsent` are both
  `false` and `maxAdContentRating` is `G` (`src/ads/mobile-ads.ts`). Keep the Target audience
  answers in step with that.
- **App access and login:** unchanged (no login).
- **`app-ads.txt`.** Publish [`app-ads.txt`](app-ads.txt) at the root of the developer website
  named on the store listing before the first release with ads.

## Apple App Store (iOS builds only)

Not covered by the Play answers. The same four items map to **Diagnostics → Crash Data /
Performance Data** and **Identifiers → Device ID**, not linked to identity and not used for
tracking. `expo-observe` ships its own privacy manifest on iOS. Review this before any iOS release.
