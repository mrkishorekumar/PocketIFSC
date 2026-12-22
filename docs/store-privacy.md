# Store privacy answers

What to enter in the Google Play **Data safety** form for Pocket IFSC, and the facts behind each
answer. Keep this file in step with the app: if what Observe collects changes, the About screen,
the README and these answers change in the same commit (see [AGENTS.md](../AGENTS.md)).

Checked against `expo-observe 58.1.2` / `expo-app-metrics` on 2026-12-22. Re-check after every
`expo-observe` upgrade (read its CHANGELOG and the permissions in the merged manifest).

## What the app does

- Performance metrics are **opt-in**. The `expo-observe` plugin in `app.json` ships consent as
  `not-granted`; nothing is stored or sent until the user picks **On** under About → Performance
  metrics. **Off** deletes the measurements stored on the device (`Observe.setConsent`).
- Nothing about branches goes through Observe: no searches, no IFSC/MICR/SWIFT codes, no saved
  branches, no recents. There is no `logEvent` and no route integration, and
  `errorHandlingEnabled` and `networkTraces` are both `false` (`src/app/_layout.tsx`). The single
  `Observe.reportError` call (`GlobalErrorBoundary`) sends only an error type and component stack.
- The app makes **no network requests of its own**, so the launch network summary Observe attaches to
  the start-up event has no request hosts in it. (`Linking.openURL` is used only for `tel:` links.)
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

**Data types.** Answer **No** for every type not listed here (location, personal info, financial
info, health, messages, photos and files, audio, calendar, contacts, web browsing, **app activity**
including search history, and so on).

| Play category → type | Collected | Shared | Optional? | Purpose | Why |
|---|---|---|---|---|---|
| App info and performance → **Crash logs** | Yes | No | **Yes, users can choose** | Analytics | Native crash reports. |
| App info and performance → **Diagnostics** | Yes | No | **Yes, users can choose** | Analytics | Timings, frame stats, battery, thermal and connection type. |
| App info and performance → **Other app performance data** | Yes | No | **Yes, users can choose** | Analytics | Start-up and render timings. |
| Device or other IDs → **Device or other IDs** | Yes | No | **Yes, users can choose** | Analytics | The installation ID. |

For all four: **processed ephemerally: No**.

"Shared: No" relies on Google's exemption for a service provider that handles the data on the
developer's behalf (Expo). It would change to Yes if the data were ever sent to anyone for their own use.
The device model, OS and language are context sent with the diagnostics above; Play has no separate
type for them.

## Other things the Play Console asks for

- **Privacy policy URL.** Required because the app handles this data. The repo has none yet, so
  one has to be written and hosted (a public page, not a PDF download). It should repeat the
  table above and say that metrics are off until switched on in About.
- **Permissions.** Observe's WorkManager dependency adds four *normal* permissions to the merged
  manifest: `WAKE_LOCK`, `ACCESS_NETWORK_STATE`, `RECEIVE_BOOT_COMPLETED` and `FOREGROUND_SERVICE`.
  `INTERNET` was already present. None is a runtime permission, so no prompt appears.
  The merged manifest declares WorkManager's `SystemForegroundService` with no
  `foregroundServiceType`, and the app never starts a foreground service itself. If Play Console
  asks about foreground services, check the permission list again with the steps in the change log.
- **Target audience, ads, app access:** unchanged (no ads, no login).

## Apple App Store (iOS builds only)

Not covered by the Play answers. The same four items map to **Diagnostics → Crash Data /
Performance Data** and **Identifiers → Device ID**, not linked to identity and not used for
tracking. `expo-observe` ships its own privacy manifest on iOS. Review this before any iOS release.
