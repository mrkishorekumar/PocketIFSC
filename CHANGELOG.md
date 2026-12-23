# Change log

Every agent or vibe-coding session that changes files adds an entry here when its work is done
(see [AGENTS.md](AGENTS.md)). Newest entries go at the top. Never edit or delete old entries; add a new
entry that corrects them instead.

## Entry template

```markdown
## YYYY-MM-DD – Short title

**Requested by:** who asked and what, in one line

### Changes
- What changed (file or area) – why.
- One bullet per change; don't merge unrelated changes.

### Checks
- typecheck ✅ · lint ✅ · tests ✅ (N/N) · expo-doctor ✅ · export ✅ · smoke:android ✅ / skipped (why)

### Known issues / not verified
- Anything left open, any caveats, anything not tested on a device. Write "None" if nothing.
```

---

## 2026-12-23 – Performance metrics on from first launch, About switch removed

**Requested by:** user asked for performance metrics to be on by default for new installs, with no option to turn them on or off in About.

### Changes
- `app.json` – `expo-observe` plugin consent changed from `"not-granted"` to `"granted"`, so Observe collects from the first launch. `expo config --type introspect` shows `ExpoObserve.consent: 'granted'` in the iOS Info.plist.
- `src/components/metrics-consent.tsx` (deleted), `src/app/about.tsx` – removed the Off/On switch. The Performance metrics section still lists what is sent; "Off unless you turn it on" and "Turning it off deletes…" are gone.
- `src/lib/user-store.ts`, `src/lib/user-store.test.ts` – removed `getMetricsConsent` / `setMetricsConsent`, the `settings` table they used, and their 2 tests. Nothing else read that table. Existing installs keep an orphan `settings` table; it is harmless.
- `src/components/observe.tsx`, `src/components/observe.test.ts` – removed the now-unused `setObserveConsent` and `IS_OBSERVE_AVAILABLE` and their 2 tests.
- `src/app/_layout.tsx`, `src/components/global-error-boundary.tsx`, `src/lib/error-reporting.ts` – comments no longer say collection is opt-in.
- `AGENTS.md` – hard rule changed from "opt-in" to "on from first launch, no switch; About must keep listing what is sent".
- `README.md`, `docs/store-privacy.md`, `docs/admob-setup.md` – describe metrics as on by default with no opt-out. The Play Data safety Observe rows change from "Yes, users can choose" to **No** (not optional), and the deletion-request note no longer mentions an in-app Off.

### Checks
- typecheck ✅ · lint ✅ · tests ✅ (129/129) · expo-doctor ✅ · export ✅ (android bundle) · smoke:android skipped (no emulator run; no navigation or native module change)

### Known issues / not verified
- The plugin value only sets the starting consent. Any install that already saved "not-granted" (the old default, or someone who picked Off) may stay off, and there is now no way in the app to change it. Not tested on a device.
- With no opt-out, check that this is allowed for every market you ship to (for example GDPR in the EU/UK, India's DPDP Act). Update the Play Data safety form to match `docs/store-privacy.md` before the next release.

---

## 2026-12-23 – Production AdMob banner unit IDs

**Requested by:** user created the four banner units in AdMob and supplied the IDs.

### Changes
- `src/ads/config.ts` – filled `PRODUCTION_BANNER_UNIT_IDS` with the four real units (search-results, bank-directory, branch-list, branch-details) so release builds can serve ads.
- `docs/admob-setup.md` – marked unit creation as done.
- `app.json`, `scripts/android-smoke.sh` – app id changed from `com.pocketifsc.app` to `com.rigial.pocketifsc` (Android `package`, iOS `bundleIdentifier`, smoke-test `PKG`) so it matches the owner's domain before any store listing exists.
- `src/ads/config.test.ts` – two tests assumed the units were unset; they now null the map themselves and a new test asserts a release build has units.

### Checks
- data:check ✅ · typecheck ✅ · lint ✅ · tests ✅ (121/121) · expo-doctor skipped (SKIP_DOCTOR=1, to avoid network) · export / smoke:android skipped (no navigation or native change).

### Known issues / not verified
- The new app id needs a fresh native build; an installed build with the old id is a different app. Link the AdMob app to the Play listing by `com.rigial.pocketifsc`.
- No ads will serve until the app is published on Google Play and linked in AdMob, app-ads.txt is hosted, and a new native build is made. Not tested on a device.

---

## 2026-12-23 – Google AdMob banner monetization

**Requested by:** user asked to implement Google AdMob in the existing Expo app so it earns
advertising revenue without irritating users or harming usability — non-intrusive banners first,
native ads only where they genuinely fit, interstitials disabled behind a flag, consent and
offline-first behaviour preserved, and no changes to lookup, search, copy or the bundled data.

**Note on a hard rule:** `AGENTS.md` listed "No ads" among the hard rules. This change supersedes
that on the user's instruction, and rewrites the rule rather than leaving the repo contradicting
itself: ads are now allowed, but only as AdMob banners, only in the places listed below, and never
gating any feature. The README, the About screen and `docs/store-privacy.md` were updated in the
same change, as that rule requires.

### Changes
- `package.json` / `package-lock.json` – added `react-native-google-mobile-ads` 17.6.1 via
  `npx expo install`. It needs React Native ≥ 0.86 and the New Architecture; this project is on
  RN 0.88.2 with the New Architecture, so no other change was needed. Expo Go has no native module
  for it, so it only works in development and release builds.
- `app.json` – configured the package's Expo config plugin with `androidAppId`
  (`ca-app-pub-5230281793483036~5234995162`, the ID the user supplied) and
  `delayAppMeasurementInit: true`, so Google's app-measurement cannot start before consent is
  gathered. `iosAppId` is Google's **sample** app ID: no iOS app is registered in AdMob, and it is
  there only so development builds can serve test banners on iOS without the SDK crashing on a
  missing `GADApplicationIdentifier`. `skAdNetworkItems` and `userTrackingUsageDescription` are
  deliberately omitted while iOS ads are off, to keep `Info.plist` free of keys the app never uses.
- `src/ads/config.ts` (new) – the single place holding ad identifiers, placements and feature
  switches. Production unit IDs are all `null`, and `resolveBannerUnitId` returns "show nothing"
  for a `null`, malformed, or Google-test unit in a release build, so (a) a release build today
  shows no ads at all rather than broken or test ones, and (b) shipping a test unit — invalid
  traffic, and grounds for account suspension — is structurally impossible rather than a
  convention. Development always uses Google's official test unit. Pure (no React, no
  `react-native`), so the guarantee is testable in Node.
- `src/ads/policy.ts` (new) – `shouldShowAd`, the one pure function deciding whether a banner may
  appear: a configured unit, consent and SDK ready, the screen focused, keyboard down, a minimum
  amount of real content (5 results / 8 banks / 5 branches / 1 record), the single app-wide slot
  free, ≥ 5 s since launch and ≥ 30 s since the last banner went away. A banner already on screen
  skips the slot, warm-up and cooldown checks, so a running ad is never torn down mid-view.
- `src/ads/mobile-ads.ts` (new) – the only file importing the ad SDK. It probes
  `TurboModuleRegistry` and requires the package lazily, mirroring `components/observe.tsx`, so
  Expo Go (and any build without the native module) runs completely ad-free instead of crashing.
  Gathers UMP consent *before* `setRequestConfiguration` + `initialize`, because the SDK can
  preload ads during initialization. Every failure path resolves to "no ads" and never throws:
  ad revenue must not be able to break an offline directory.
- `src/ads/ads-context.tsx` (new) – `AdsProvider`: owns consent/SDK start-up and the single
  app-wide banner slot. The SDK work runs in an effect 5 s after launch and is never awaited by a
  screen, so ads cannot delay start-up or a lookup. The slot is mirrored in a ref so two banners
  mounting in the same tick cannot both claim it.
- `src/ads/ad-banner.tsx` (new) – `AdBanner` and the `AdAnchor` layout wrapper. The banner is
  mounted at zero height and only takes up space once `onAdLoaded` reports real dimensions, so
  there is never an empty ad container and never a layout jump into content being read; a failed
  load releases the slot and is not retried for that mount (this app is normally offline). Banners
  are anchored *below* the scrolling content, never over it, with safe-area padding so they clear
  the gesture bar, a hairline separator and a visible "Ad" label (`accessibilityLabel`
  "Advertisement") so an ad can never read as bank data.
- `src/ads/ad-privacy-setting.tsx` (new) – About-screen button that reopens Google's UMP form,
  shown only where UMP reports a privacy entry point is required (EEA/UK).
- `src/hooks/use-keyboard-visible.ts` (new) – keyboard visibility, used to keep banners off screen
  while someone is typing.
- `src/app/_layout.tsx` – mounted `AdsProvider` inside `UserDataProvider`.
- `src/app/(tabs)/search/index.tsx`, `src/app/(tabs)/banks/index.tsx`,
  `src/app/bank/[code]/[state]/[district].tsx` – wrapped in `AdAnchor` so a banner can sit under
  the list. No query, state or rendering logic changed.
- `src/app/branch/[ifsc].tsx` – one inline banner after the last line of the record, not anchored.
  Branch details is where "Copy IFSC" lives, so the ad sits past every code and button rather than
  a mis-tap away from one.
- **No ads on the Lookup or Saved tabs, or About** – Lookup is keyboard-first with "Copy IFSC" as
  its primary action, Saved is short and personal, About carries the privacy copy.
- **Native ads not implemented**, deliberately: in a bank-details app a native ad shaped like a
  branch card is a mis-read IFSC waiting to happen. `NATIVE_ADS_ENABLED` records the decision.
- **Interstitials and rewarded ads disabled with no code path** (`INTERSTITIAL_ADS_ENABLED`,
  `REWARDED_ADS_ENABLED`). Rewarded ads have nothing to reward: every feature is free and stays
  free. `docs/admob-setup.md` records what a future interstitial would need.
- `src/ads/config.test.ts`, `src/ads/policy.test.ts` (new, 42 tests) – the unit-ID guard (including
  that `app.json`'s `androidAppId` stays in step with `config.ts`) and the full placement-decision
  table including both timing boundaries and per-placement content minimums.
- `docs/admob-setup.md` (new) – what ships, the placement table and rationale, the production
  checklist (ad units, `app-ads.txt`, Play Console answers, UMP messages), the iOS steps, and
  testing rules.
- `docs/app-ads.txt` (new) – the `app-ads.txt` line for publisher `pub-5230281793483036`, to be
  published at the root of the developer website named on the store listing.
- `README.md` – dropped the "ad-free" claim, added an **Ads** section and a feature bullet, listed
  `src/ads/` in the project layout, and corrected the permissions bullet (`INTERNET` is now used by
  ads; the SDK adds the normal `AD_ID` permission at manifest merge).
- `src/app/about.tsx` – new "Ads" section stating where banners appear, that Google may use the
  advertising ID, that searches/codes/saved branches/recents are never shared with it, and that no
  ad is ever required to see anything; plus the privacy-choices control.
- `AGENTS.md` – rewrote the "no ads" hard rule as the ad rules above, and added `src/ads/` to the
  folder list.
- `docs/store-privacy.md` – split the Data safety types into Observe (opt-in, not shared) and
  AdMob (not optional, **shared**: Device or other IDs, Approximate location, App interactions),
  explained why the two differ on "Shared", added the `AD_ID` permission note and the advertising
  additions to the privacy-policy requirements.
- **Self-review pass before production (user's request), and the fixes it produced:**
  - `src/ads/policy.ts` + `src/ads/ad-banner.tsx` – **bug fix.** The gate was only re-evaluated
    when one of the effect's inputs changed, but `AD_WARM_UP_MS` and `AD_COOLDOWN_MS` expire on
    their own, so a `cooling-down` hold was permanent. In practice that meant at most one banner
    per app session: dismissing the keyboard on Search within 30 s of the banner being released
    hid it for the rest of the visit, and navigating between two ad-bearing screens inside the
    cooldown left the destination permanently ad-free. Added the pure `holdRetryDelay`, and a
    `setTimeout` in the banner that re-runs the gate exactly when the hold expires. Only
    `warming-up` and `cooling-down` get a timer; every other reason already re-renders the banner
    when it changes.
  - `src/ads/ad-banner.tsx` – `AdAnchor` now reserves the iOS home-indicator inset itself. Its
    wrapper `View` means the scroll view inside is no longer the first subview of the screen's
    view controller, which is the condition iOS puts on the automatic safe-area adjustment that
    `useScrollBottomInset` (`src/components/ui.tsx`) relies on — it returns 0 on iOS for exactly
    that reason, so the last row of the Search, Banks and district lists could have been drawn
    under the home indicator whenever no banner was showing. The padding sits on the anchor, so it
    applies to whatever is at the bottom edge (the banner, or the list), and the anchored banner no
    longer adds it on iOS. Android is unchanged.
  - `src/ads/ad-banner.tsx` – the pre-load wrapper is now `position: 'absolute'`. `Screen` puts a
    16 px `gap` between its children, so an in-flow zero-height view still reserved that gap under
    a branch record while the ad loaded — and kept it forever if the request neither loaded nor
    failed. Also dropped the stored banner height: the library's own view is already 0×0 until it
    loads, so the frame only needs a loaded/not-loaded flag.
  - `src/ads/config.test.ts` – the production *unit* IDs were guarded by `resolveBannerUnitId` and
    a test, but the *app* IDs were not: registering an iOS app in AdMob and forgetting `app.json`
    would have attributed every iOS request to Google's demo app with every check still green.
    The app.json/config consistency test now covers `iosAppId` as well as `androidAppId`.
  - `src/ads/policy.test.ts` – 13 new tests for `holdRetryDelay`, including that the delay it
    returns is exactly long enough for `shouldShowAd` to pass on the next run.
  - `README.md` – corrected "`INTERNET` is used by ads only"; opt-in Expo Observe uses it too.
  - `app.json` – fixed the indentation of the new plugin block.
- `package.json` / `package-lock.json` – at the user's request, ran `npx expo install --fix` to
  clear the pre-existing `expo-doctor` failure described below: `expo` 58.1.4 → 58.1.5,
  `expo-linking` 58.0.17 → 58.0.18, `expo-router` 58.1.1 → 58.1.2, `expo-splash-screen`
  58.0.15 → 58.0.16, `expo-sqlite` 58.0.19 → 58.0.20 and `jest-expo` 58.0.17 → 58.0.18, plus the
  `@expo/*` build tooling they pull in. All patch-level inside SDK 58; no SDK, React Native or
  React change. Unrelated to the AdMob work, done in the same session so `npm run verify` passes.

### Checks
- `npm run verify` ✅ – data:check ✅ · typecheck ✅ · lint ✅ · tests ✅ (133/133, was 78) ·
  expo-doctor ✅ (20/20). Re-run after the review fixes; still ✅.
- expo-doctor first failed on **pre-existing, unrelated** patch drift (the six packages above were
  each one patch behind what SDK 58 expects, from upstream releases since the 2026-12-22 entry;
  `git diff package-lock.json` confirmed this session had not touched their versions). The user
  then asked for the bump, so it was done and expo-doctor went from 19/20 to 20/20.
- `npm audit` unchanged by all of the above: 0 critical, 0 high, 20 moderate — the same counts as
  the 2026-12-22 entry left behind.
- `npx expo export` ✅ – both Android and iOS bundles build with the SDK included (4.5 MB each).
  Re-run after the version bump; still ✅.
- `npx expo prebuild --platform android --no-install` ✅ – confirmed the plugin writes
  `com.google.android.gms.ads.APPLICATION_ID` = `ca-app-pub-5230281793483036~5234995162` and
  `DELAY_APP_MEASUREMENT_INIT` = `true` into `AndroidManifest.xml`. The generated `android/` folder
  was deleted again (it is git-ignored and CNG-generated).
- `smoke:android`: **skipped** – no Android emulator or device available in this session.

### Known issues / not verified
- The iOS bottom-inset fix in `AdAnchor` (see Changes) is **not confirmed on a device**. It is
  written so that the screen reserves the home-indicator inset itself rather than depending on
  iOS's automatic adjustment, which should be correct either way — but if iOS *was* still applying
  that adjustment, the three anchored screens would now have a little extra space at the bottom on
  iOS rather than too little. Check on a simulator; nothing in `tsc` or the tests can see it.
- **Nothing has been run on a device or emulator.** No banner has actually been seen to load, no
  consent form has been shown, and the anchored/inline layouts have not been looked at on a real
  screen. Everything above is typecheck, lint, unit tests, a bundle export and a prebuild. Run
  `npx expo run:android` and check all four placements before trusting the layout, and
  `npm run smoke:android` for the Android render check `tsc` cannot do.
- **No ads will appear in any release build yet.** `PRODUCTION_BANNER_UNIT_IDS` is all `null`, by
  design — the four ad units have to be created in AdMob and pasted in. Until then the SDK is not
  even initialized in production. See `docs/admob-setup.md`.
- **iOS shows no ads at all** in a release build (`ADMOB_APP_ID.ios` is `null`). The `iosAppId` in
  `app.json` is Google's sample ID for development only and must be replaced before any iOS release,
  along with adding `skAdNetworkItems` and deciding on App Tracking Transparency.
- The `AD_ID` permission is added by the SDK at manifest-merge time and so is **not** visible in the
  prebuilt `AndroidManifest.xml`. It was not confirmed in a merged manifest; check one from a
  release build before answering the Play advertising-ID question.
- The AdMob rows in `docs/store-privacy.md` follow Google's publisher disclosure guidance but were
  not re-read against Google's live page in this session. Re-check before submitting the form.
- No ProGuard/R8 keep rule was added for the UMP consent SDK. Expo does not enable minification for
  Android release builds by default, so it is not needed today; it would be if
  `enableProguardInReleaseBuilds` is ever turned on.
- The 30 s cooldown and 5 s warm-up are deliberately conservative guesses, not measured. They mean
  moving between two screens quickly shows an ad on only one of them. Tune after seeing real fill
  and retention numbers.
- Expo Go remains completely ad-free (no native module), so ads cannot be tested there at all.

---

## 2026-12-23 – Clear HIGH npm audit findings (plist, parse5)

**Requested by:** user asked to fix only HIGH-severity `npm audit` findings with minimal, targeted changes (no `npm audit fix`, no SDK/RN/React upgrades), then approved the two overrides below after the fix was reported as blocked by major versions.

### Changes
- `package.json` – added `overrides: { "plist": "5.0.1" }`. `plist` < 5.0.1 has uncontrolled recursion in its parser (GHSA-rwwr-mcmf-whxp). It is reached only through `expo-splash-screen` → `@expo/config-plugins` → `xcode@4.0.0` → `simple-plist@1.3.1`, which pins `^3.0.5`, and no patched 3.x/4.x exists. Build-time tooling only; not bundled in the app.
- `package.json` – added `overrides: { "parse5": "8.1.1" }`. `parse5` 7.0.0–8.1.0 has a denial-of-service bug (GHSA-wp8c-jm64-5g84). It is reached only through `jest-expo` → `jest-environment-jsdom` → `jsdom@26` / `@types/jsdom`, which want `^7`; 8.1.1 is the only patched version. Test tooling only.
- `package-lock.json` – regenerated by `npm install --ignore-scripts` for those two overrides: `plist` 3.1.1 → 5.0.1, `parse5` 7.3.0 → 8.1.1, and `parse5`'s own dependency `entities` 6.0.1 → 9.0.0 (needs Node ≥ 20.19). `plist` 5 no longer depends on `base64-js`. No other package changed.

### Checks
- `npm audit`: HIGH 16 → 0, CRITICAL 0. Moderate 19 → 20 only because `expo` dropped from high to moderate (via `@expo/fingerprint`); left alone as out of scope.
- `npm ls --all` ✅ · `npm run verify` ✅ (data:check, typecheck, lint, tests 78/78, expo-doctor 20/20)
- `expo prebuild --platform ios --no-install` ✅ on a throwaway copy outside the repo (exercises `xcode` → `simple-plist` → `plist` 5.0.1)
- jsdom 26 under Jest with `parse5` 8.1.1 ✅ (temporary test, removed; the repo's own tests use the native environment and do not load jsdom)
- smoke:android and `expo export` skipped: no app source, native module or route change, and both packages are dev/build-time only.

### Known issues / not verified
- Overrides force both packages across a major version that their parents do not declare support for. Both new versions are ESM-only. They work on the pinned Node 26 and under Jest 30, but older Node versions (< 20.19 / 22.12) may fail to `require()` them. Remove the overrides once `xcode`/`simple-plist` and `jsdom` release versions that accept the patched ranges.
- Only an iOS prebuild was tried, not Android prebuild, an EAS cloud build or a run on a device.

---

## 2026-12-22 – Fix Expo Go crash "Cannot find native module 'ExpoAppMetrics'"

**Requested by:** user reported the red-screen error when opening the app in Expo Go.

### Changes
- `src/components/observe.tsx` (new) – only place that touches `expo-observe`. Importing the package throws at load time when its native modules (`ExpoAppMetrics`, `ExpoObserve`) are missing, as in Expo Go. It now checks for both with `requireOptionalNativeModule`, requires the package lazily, and otherwise makes configure, reportError, the root wrapper and the interactive marker no-ops.
- `src/app/_layout.tsx`, `src/components/global-error-boundary.tsx`, `src/components/metrics-consent.tsx` – import from the adapter instead of `expo-observe`.
- `src/components/metrics-consent.tsx` – in Expo Go the Off/On switch is replaced by a note saying metrics need a development or release build, so the switch can't claim a state it can't set.
- `src/components/observe.test.ts` (new) – 4 tests with the native lookup forced empty: unavailable flag, no-op configure/reportError, root component returned unchanged, consent change rejects.
- `AGENTS.md` – Observe rule now says to import `expo-observe` only through the adapter.

### Checks
- typecheck ✅ · lint ✅ · tests ✅ (78/78) · expo-doctor ✅ · export ✅ (android bundle) · smoke:android skipped (no emulator run; no native module or route change)

### Known issues / not verified
- Not opened in Expo Go on a device after the change. Metrics stay off in Expo Go by design; they work in dev-client and release builds.
- Not re-checked that Observe still collects in a release build (the adapter requires `expo-observe` the same way as before once the native modules exist).

## 2026-12-22 – Observe opt-in consent, network check and Play Data safety answers

**Requested by:** user asked to work on the store privacy (Play Data safety) and on network monitoring. They chose an opt-in toggle over always-on collection.

### Changes
- `app.json` – `expo-observe` plugin now has `consent: "not-granted"`, so nothing is stored or sent until the user opts in. A scratch `expo prebuild` wrote `expo.modules.observe.CONSENT = not-granted` into `AndroidManifest.xml`.
- `src/components/metrics-consent.tsx` (new), `src/app/about.tsx` – About → Performance metrics has an Off/On switch calling `Observe.setConsent`. It lists what is sent. It announces the result for screen readers and shows an error if Observe cannot save the value. Observe is called first, so the screen never shows a state it failed to set.
- `src/lib/user-store.ts` – new `settings` table plus `getMetricsConsent` / `setMetricsConsent`. Observe has no way to read its consent back, so the app keeps its own copy to show the switch; Observe's native copy is what gates collection.
- `src/lib/user-store.test.ts` – 2 new tests: default is off, the choice survives an app restart and re-running init, and clearing saved branches and recents keeps it.
- `src/app/_layout.tsx` – `networkTraces: false` pinned explicitly. It is Observe's default, but a future default change would otherwise start recording request URLs.
- `docs/store-privacy.md` (new) – Play Data safety answers (Crash logs, Diagnostics, Other app performance data, Device or other IDs; all optional, not shared, HTTPS) and the facts behind them. Also notes the privacy-policy URL requirement and a short iOS pointer.
- `AGENTS.md`, `README.md` – Observe is described as opt-in and point to the store doc.

### Checks
- Network monitoring: the app has no `fetch`, `XMLHttpRequest` or `WebSocket` (only `tel:` links), so Observe's launch-time request summary has nothing in it. There is no switch for that summary in `expo-observe 58.1.2`; with consent off nothing is stored at all.
- Android permissions: a throwaway `expo prebuild` plus `processReleaseMainManifest` (JDK 17, in the scratchpad, since deleted) showed 4 new normal permissions from WorkManager (`WAKE_LOCK`, `ACCESS_NETWORK_STATE`, `RECEIVE_BOOT_COMPLETED`, `FOREGROUND_SERVICE`) next to the existing `INTERNET`. No runtime permission was added.
- `npm run verify` ✅ (data:check, typecheck, lint, tests 74/74, expo-doctor 20/20) · `npx expo export` ✅ · smoke:android skipped (no emulator run).

### Known issues / not verified
- Earlier entry today said Observe's network monitoring "has no off switch" and that Observe has no crash reporting. Both were incomplete: consent is the off switch, and `expo-app-metrics` includes native crash reports on Android. The Play answers above include crash logs.
- The switch and the consent flow were not run on a device or emulator. `Observe.setConsent` was not exercised, and I have not confirmed in the dashboard that nothing arrives while consent is off.
- Play "request data deletion" question is left for the owner to decide (see the doc). A privacy policy URL does not exist yet and is required by Play.
- Apple privacy labels were only sketched, not worked through. Use the consent switch's "on" state as the basis, and review before an iOS release.
- The `Segmented` control is reused as an Off/On switch (it is a tablist), not a native switch.

---

## 2026-12-22 – Report error-boundary errors to Observe (type and component stack only)

**Requested by:** user pointed to https://docs.expo.dev/eas/observe/errors/index.md and chose "report boundary errors, redacted" (error name and component stack, never the message).

### Changes
- `src/lib/error-reporting.ts` – added `buildObserveError`: returns an `Error` carrying only the original error's type name (validated as an identifier) and the redacted component stack. The message and JS stack are dropped because they can echo a searched IFSC/MICR code.
- `src/components/global-error-boundary.tsx` – `componentDidCatch` now also calls `Observe.reportError(buildObserveError(...))` inside a try/catch. Observe only dispatches if the user opted in (About → Performance metrics); the full report still goes to the device log only.
- `AGENTS.md` – the "no `reportError`" rule now allows this one call and states what it may send. `errorHandlingEnabled` stays `false`, so unhandled JS errors (whose messages are not controlled) are still not sent.
- `README.md`, `src/app/about.tsx`, `docs/store-privacy.md` – disclosure updated: a render-error report (type and screen names, no message) is sent when metrics are on. Store-form note: re-check the "Crash logs / Diagnostics" answers.
- `src/lib/error-reporting.test.ts` – 5 new tests: message and stack never appear, odd or non-Error names become neutral, missing component stack.

### Checks
- typecheck ✅ · lint ✅ · tests ✅ (74/74) · expo-doctor ✅ · data:check ✅ · export and smoke:android not run

### Known issues / not verified
- Not run on a device, so I haven't confirmed the event appears in the EAS Observe dashboard. Observe doesn't dispatch from debug builds by default (`dispatchInDebug`), so test with a release/preview build with metrics switched on.
- Observe's docs say error reporting needs SDK 57+ and show an `attributes` option; none are used here.
- The component stack lists component names and source paths; it should hold no user data, but I haven't inspected a real release-build stack.

---

## 2026-12-22 – Add Expo Observe (performance metrics)

**Requested by:** user asked to set up Expo Observe for `@mrkishorekumar18/pocketifsc` following https://docs.expo.dev/eas/observe/get-started.md. They confirmed that the "no analytics" promise should be replaced with an accurate disclosure.

### Changes
- `package.json`, `package-lock.json` – added `expo-observe ~58.1.2` via `npx expo install`, the native library that collects the metrics.
- `app.json` – `expo-observe` config plugin added by the install, so the native module is built in. `extra.eas.projectId` was already set.
- `src/app/_layout.tsx` – root layout exported through `ObserveRoot.wrap(RootLayout)` to record time to first render.
- `src/app/_layout.tsx` – `<ObserveInteractiveMarker />` rendered inside the DB and user-data providers, so time to interactive is recorded when fonts and the bundled DB are ready.
- `src/app/_layout.tsx` – `Observe.configure({ errorHandlingEnabled: false })` so unhandled-error messages (which can echo a searched IFSC or MICR code) are never sent. Not in the guide; added for the privacy rules.
- Deliberately not enabled: the Expo Router per-route integration (route params carry IFSC codes), `logEvent`, `reportError`, error source-map upload.
- `AGENTS.md` – hard rule changed from "no analytics" to "no user tracking", plus a rule that Observe is the only analytics allowed and what must never go through it.
- `README.md`, `src/app/about.tsx`, `src/lib/error-reporting.ts` – wording updated so users and developers are told that anonymous performance metrics are sent.

### Checks
- `npm run verify` ✅ (data:check, typecheck, lint, tests 69/69, expo-doctor 20/20) · `npx expo export` ✅ (iOS and Android bundles) · smoke:android skipped (no emulator run; no navigation or icon change).

### Known issues / not verified
- No build was made or run on a device, so no metrics have been seen in the Observe dashboard yet. Needs an `eas build` (development or production); Expo Go does not include the native module.
- Observe also records launch-time network request hosts and device info with no off switch (`expo-observe` docs). The app makes no runtime requests, but this is the reason the privacy text was changed.
- The store privacy answers (Play Data safety, App Store privacy labels) are not updated and need review before release.
- Free EAS plan limits Observe to 10,000 monthly active users.

---

## 2026-12-22 – Android-only APK builds on EAS

**Requested by:** user wants EAS to build only an Android APK and never trigger an iOS build.

### Changes
- `eas.json` – the `production` profile now uses `buildType: "apk"` instead of `app-bundle`, so every profile (development, preview, production) produces an installable APK. `autoIncrement` is kept.
- `package.json` – added `build:apk` (preview profile) and `build:apk:production` scripts that always pass `--platform android`. `eas.json` has no setting that disables a platform; the platform comes from the CLI, so only `--platform all` (or choosing iOS at the prompt) would queue an iOS build.
- `README.md` – noted the scripts and that `--platform android` must always be passed.

### Checks
- JSON validity of `eas.json` and `package.json` checked by loading them with Node. `npm run verify` not run: no code or data changed.

### Known issues / not verified
- No EAS build was started, so the APK output is not confirmed on a device.
- A Play Store upload needs an AAB, so `eas submit` to Google Play won't accept the production APK.

---

## 2026-12-22 – Global React error boundary with recovery screen

**Requested by:** user asked for a production-ready global error boundary wrapping the whole Expo app, with a themed fallback, safe recovery, centralised logging and a dev-only test trigger.

### Changes
- `src/lib/error-reporting.ts` (new) – builds an error report (message, stack, component stack, UTC timestamp, platform, app version), redacts bearer tokens, `password/token/api_key=…` pairs and emails, truncates long traces, and writes to a pluggable sink (default: `console.error` tagged `[PocketIFSC]`). Never throws, so a failing sink can't replace the fallback with a crash. No monitoring service exists in the app (and the hard rules forbid analytics), so the device log is the only sink.
- `src/components/global-error-boundary.tsx` (new) – class boundary (`getDerivedStateFromError` + `componentDidCatch`) with a `reset` that only clears its own state: no storage, auth or data is touched and there is no automatic retry, so no recovery loop. Also hides the splash screen on error, because the root layout holds it until fonts load.
- `src/components/error-fallback.tsx` (new) – "Something went wrong" screen using the app's theme, Inter, `Icon` and spacing; light/dark; `SafeAreaView` (no provider needed); roles, labels, announcement for screen readers; 48pt "Try Again" button. Fade-in and press-scale use RN `Animated` (not Reanimated) and are skipped when Reduce Motion is on. Shows no technical details.
- `src/app/_layout.tsx` – the default export now renders `<GlobalErrorBoundary><AppShell/></GlobalErrorBoundary>`; the previous layout body moved unchanged into `AppShell`. This puts fonts, providers, the database `Suspense` gate and the navigator inside the boundary. Expo Router adds no root boundary of its own (only for routes exporting `ErrorBoundary`; none do), so this is not a duplicate.
- `src/components/dev-crash-button.tsx` (new) and `src/app/about.tsx` – "Simulate render error" button under "Developer tools" on About, rendered only when `__DEV__`, to exercise the boundary by hand.
- `src/lib/error-reporting.test.ts` (new) – 17 tests for report building, non-Error throws, redaction, truncation and sink failure.
- `README.md` – documented crash recovery and the new files.
- Skipped: **Restart App** button (no `expo-updates`; `DevSettings.reload` is development-only, so no supported restart exists) and **haptics** (`expo-haptics` isn't installed, and `app.json` deliberately blocks the `VIBRATE` permission; adding it would contradict the no-permissions rule).

### Checks
- typecheck ✅ · lint ✅ · tests ✅ (69/69) · expo-doctor ✅ (20/20) · data:check ✅ · `expo export` (Android bundle) ✅ · smoke:android skipped (not run: no emulator or device attached)

### Known issues / not verified
- The fallback has **not been seen running**: the iOS Simulator isn't set up in this environment and no Android emulator or device was attached. Please run a dev build, open About → "Simulate render error", and check the screen in light and dark mode, Try Again, and Reduce Motion.
- The boundary component itself has no unit test (no React test renderer is installed; UI isn't unit-tested yet per AGENTS.md). The reporting logic it depends on is tested.
- In development, React Native still shows its red LogBox for a caught error; dismiss it to see the fallback. Release builds show only the fallback.
- "Try Again" remounts the whole app tree, so navigation returns to the first tab. Errors in event handlers, async code, timers and native crashes are not caught by React error boundaries and keep their existing behaviour.

---

## 2026-12-22 – Fix status bar / layout regression from KeyboardProvider on Android

**Requested by:** user rebuilt the dev client after the `KeyboardProvider` change (below) and
reported the status bar turned solid white and extra blank space appeared at the top and bottom of
the screen, versus the correct edge-to-edge look before that change.

### Changes
- `src/app/_layout.tsx` – `KeyboardProvider` defaults `statusBarTranslucent` / `navigationBarTranslucent`
  to `false`, which makes it redraw the Android system bars as opaque and shrinks the content area to
  fit, fighting the edge-to-edge layout Expo already sets up by default. Passed
  `statusBarTranslucent navigationBarTranslucent` so it matches the app's existing edge-to-edge
  bars instead.
- `package.json` – a prior `npx expo install` step in this session had silently dropped the existing
  `react-native-safe-area-context` dependency entry (visible as `expo-doctor` failing "required peer
  dependencies" afterwards); restored it at its previous pinned version (`~5.11.1`) and reinstalled.
  This wasn't related to the status bar symptom the user reported, but was caught while re-verifying.

### Checks
- typecheck ✅ · lint ✅ · tests ✅ (52/52) · expo-doctor ✅ (20/20, was failing on the missing
  `react-native-safe-area-context` peer dependency before this fix) · export: not run (no
  bundling-affecting change) · smoke:android: skipped (no emulator/device available)

### Known issues / not verified
- Not verified on a physical device or simulator in this session (none available). The user should
  rebuild the dev client again and confirm the status bar and top/bottom spacing look correct, and
  that the keyboard-avoidance fix (see the two entries below) still works.

---

## 2026-12-22 – Correct the keyboard fix for Android (edge-to-edge)

**Requested by:** user tested the previous same-day fix on an Android device (screenshot) and the
"Optional label" input on the branch screen was still hidden behind the keyboard.

### Changes
- Corrects the entry below ("Fix keyboard covering the save-label field on the branch screen"): the
  `KeyboardAvoidingView` wrapper only had a `behavior` on iOS. On Android, recent Expo SDKs enable
  edge-to-edge by default, so the window no longer resizes for the keyboard and that wrapper did
  nothing there.
- `package.json` – added `react-native-keyboard-controller` and its peer dependencies
  `react-native-reanimated` and `react-native-worklets` via `npx expo install`, per Expo's own
  [keyboard-handling guide](https://docs.expo.dev/guides/keyboard-handling/), which recommends this
  library's `KeyboardAwareScrollView` over `KeyboardAvoidingView` for scrollable forms, especially on
  edge-to-edge Android.
- `src/components/ui.tsx` – `Screen` now renders `KeyboardAwareScrollView` (from
  `react-native-keyboard-controller`) instead of `ScrollView` wrapped in `KeyboardAvoidingView`. It
  auto-scrolls the focused input above the keyboard on both platforms. `Screen` is shared by every
  route, so this fixes the same class of bug anywhere a text field sits near the bottom of a
  scrollable screen.
- `src/app/_layout.tsx` – wrapped the root in `<KeyboardProvider>` (required by
  `react-native-keyboard-controller`), outermost so it's available to every screen.
- `README.md` – noted that `react-native-keyboard-controller` has native code Expo Go doesn't bundle,
  so the quick dev loop now needs a development build (`npx expo run:android` / `run:ios` once, then
  `npx expo start`) instead of plain Expo Go.

### Checks
- typecheck ✅ · lint ✅ · tests ✅ (52/52) · expo-doctor ✅ (20/20) · `npx expo export` ✅ (bundled
  cleanly for both platforms, exported folder deleted after) · smoke:android: skipped (no
  emulator/device available)

### Known issues / not verified
- Not verified on a physical device or simulator in this session (none available). The user should
  rebuild a development client (`npx expo run:android` / `run:ios`, since this adds a native module)
  and confirm the "Optional label" field is fully visible above the keyboard on both platforms.

---

## 2026-12-22 – Fix keyboard covering the save-label field on the branch screen

**Requested by:** user reported that on the branch detail screen, focusing the "Optional label"
input below "Save on this device" (at the bottom of the screen) hid the input and keyboard behind
each other.

### Changes
- `src/components/ui.tsx` – wrapped `Screen`'s `ScrollView` in a `KeyboardAvoidingView` (`behavior:
  'padding'` on iOS, none on Android, which already resizes) so the focused field scrolls above the
  keyboard instead of being covered. `Screen` is used by every route, so this fixes the same issue
  anywhere a text field sits near the bottom of a scrollable screen.

### Checks
- typecheck ✅ · lint ✅ · tests ✅ (52/52) · expo-doctor ✅ (20/20) · export: not run (no
  bundling-affecting change) · smoke:android: skipped (no emulator/device available)

### Known issues / not verified
- Not verified on a physical device or simulator (no iOS/Android device available in this session).
  The fix follows the standard `KeyboardAvoidingView` pattern used by Expo/React Native apps; please
  confirm on-device that the label field is fully visible above the keyboard.

---

## 2026-12-22 – Fix expo-doctor patch-version mismatches

**Requested by:** user pasted an `expo-doctor` failure: `expo`, `expo-router` and `jest-expo` were a
patch behind the versions SDK 58 expects.

### Changes
- `package.json` / `package-lock.json` – ran `npx expo install --fix` to bump `expo` 58.1.3→58.1.4,
  `expo-router` 58.1.0→58.1.1 and `jest-expo` 58.0.16→58.0.17, matching the installed Expo SDK.

### Checks
- typecheck ✅ · lint ✅ · tests ✅ (52/52) · expo-doctor ✅ (20/20) · export: not run (no bundling-affecting change) · smoke:android: skipped (no emulator/device available)

### Known issues / not verified
- None.


**Requested by:** user: the Expo dashboard build failed with `Failed to read "/eas.json"`.

### Changes
- `eas.json` (new) – the repo had no EAS config, so the dashboard could not read it. Adds `development` and `preview` (internal APK) and `production` (app bundle, auto-increment) profiles.

### Checks
- Not run: JSON config only; no app code changed.

### Known issues / not verified
- `development` is a plain internal APK, not a dev-client build (`expo-dev-client` is not installed).
- Not tested with an actual EAS build. The file must be committed and pushed to GitHub before the dashboard sees it.

## 2026-12-22 – Restore the missing setup, verify and data-check scripts

**Requested by:** user, following the UI/UX pass: add the scripts `AGENTS.md` and `package.json`
reference but the repo does not contain.

### Changes
- `scripts/check-db.mjs` (new) – `npm run data:check`. Reads `assets/data/ifsc.db` with `node:sqlite`
  and no network: file present and plausibly sized, `PRAGMA integrity_check`, every table and index
  the app's adapter requires, every `meta` row, and agreement between the database, the pin in
  `scripts/ifsc-source.json` and the generated `src/data/dataset-meta.ts` constants. A stale trio is
  how a build ships data the About screen misdescribes.
- `scripts/check-db.mjs` – also enforces the hard rules against the real data: row counts match the
  `meta` counters, IFSC/MICR/SWIFT are stored as `text` (not numbers), every MICR is 9 characters,
  every IFSC is 4 letters then `0` then 6 characters, no nullable column holds `''`, an exact IFSC
  lookup returns its row, and a full-text search returns the branch it names.
- `scripts/setup.sh` (new) – `npm run setup`. Sources nvm itself, installs and selects the `.nvmrc`
  version **for that shell only** (never `nvm alias default`), warns on a version mismatch, runs
  `npm ci`, then the bundled-DB check. Non-interactive and re-runnable.
- `scripts/verify.sh` (new) – `npm run verify`. Runs data:check → typecheck → lint → `jest --ci` →
  expo-doctor, printing a banner per step and stopping at the first failure. `SKIP_DOCTOR=1` skips
  only the one step that needs network, and says so in its output so it cannot pass unnoticed.
- `AGENTS.md` – documented `SKIP_DOCTOR=1` for offline runs and what `data:check` actually checks.
  The surrounding instructions were already correct; only these two points were missing.

### Checks
- `npm run data:check` ✅ – 1,83,214 branches, 1,408 bank codes, release v2.0.62, schema 2.
- `SKIP_DOCTOR=1 npm run verify` ✅ – data:check, typecheck, lint and 52/52 tests all pass.
- `npm run verify` (full) ❌ at the expo-doctor step, as expected: the pre-existing patch drift in
  `expo`, `expo-router` and `jest-expo`. This was the point of running it – it confirms the
  stop-at-first-failure path reports the step by name and exits non-zero.
- Negative test on `data:check`: `DATASET_RELEASE` was temporarily set to a wrong value and the check
  failed with "DATASET_RELEASE is v9.9.9 but the database holds v2.0.62". The file was restored.
- `bash -n` ✅ on both shell scripts.

### Known issues / not verified
- **`scripts/setup.sh` was not run end to end.** Its first real action is `npm ci`, which deletes
  `node_modules` before reinstalling, and npm cannot reach the registry from this machine
  (`UNABLE_TO_GET_ISSUER_CERT_LOCALLY`), so running it would have left the checkout unbuildable. Only
  its syntax and its nvm/Node selection were exercised. Run it on a machine with working npm access
  before trusting it.
- `npm run verify` still fails on this machine for the pre-existing expo-doctor drift. Fixing that
  needs `npx expo install --check`, which needs the registry.
- `scripts/android-smoke.sh` was already present and is unchanged; it still needs a release APK and a
  running emulator, neither of which was available.
- The first-char survey behind the MICR check: no MICR in this release starts with `0`, and one reads
  `X`, so the check asserts length rather than a leading zero or digits-only. The importer's own unit
  test still covers the leading-zero case with a fixture.

---

## 2026-12-22 – Inter type system, real icons, and a UI polish pass

**Requested by:** user. Act as a senior RN/Expo developer and UI/UX designer: use the Impeccable and
Expo skills to audit the app, then implement the UI/UX improvements (Inter font system, icons,
spacing, states, accessibility) without breaking any behaviour.

### Changes
- `assets/fonts/` (new) – Inter 400/500/600/700 as static TTFs, plus `Inter-OFL.txt`. The files were
  extracted from the published `@expo-google-fonts/inter` tarball and vendored rather than installed:
  npm cannot reach the registry from this machine (TLS: `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`), and
  bundling the files keeps the app offline-only with no new dependency.
- `src/constants/theme.ts` – added `FontFamily`, `InterFonts` and a `Typography` role scale
  (`title`, `subtitle`, `cardTitle`, `heading`, `body`, `bodyStrong`, `button`, `small`, `smallBold`,
  `label`). Each role names a weight-specific Inter family and sets no `fontWeight`, because Android
  does not synthesise weights for a custom font – asking for 700 on `Inter_400Regular` renders regular
  there and bold on iOS, so the two platforms would have drifted.
- `src/constants/theme.ts` – added `border`, `dangerSurface` and `accentSurface` colours (both schemes),
  `IconSize`, `CardShadow`, `TabularNumbers`, and a `Spacing.twoHalf` (12) step. Contrast of every new
  text-on-surface pair was computed: 5.4–6.2:1, all clearing WCAG AA.
- `src/constants/theme.ts` – codes (IFSC/MICR/SWIFT) deliberately stay in the platform monospace face;
  they are compared character by character, so a fixed advance beats matching Inter.
- `src/components/themed-text.tsx` – `type` now maps onto the `Typography` roles, so no screen sets a
  size or weight by hand. The old `default` name still works, so no call site had to change.
- `src/app/_layout.tsx` – loads the four Inter files with `useFonts` and holds the splash screen until
  they are in memory, so nothing paints in the system face and then reflows. A font error hides the
  splash anyway rather than trapping the user, falling back to the system face.
- `src/app/_layout.tsx` – navigation chrome (header, card and border colours, header title font) now
  comes from the app palette instead of React Navigation's stock light/dark theme, so headers match
  the screens under them.
- `src/components/icon.tsx` (new) – one semantic icon vocabulary (`search`, `copy`, `star`, `warning`…)
  drawn by `expo-symbols`: SF Symbols on iOS, Material Symbols on Android/web. Both fonts are already
  bundled in the app, so icons need no network and no new dependency. Icons are marked decorative,
  since the control or row around them already carries the label.
- `src/components/ui.tsx` – replaced the Unicode glyphs that stood in for icons (`★`, `✓`, `–`, `⚠`)
  with real icons throughout; `Button` gained an `icon` prop and a consistent `button` type label,
  and a destructive button now carries a danger outline instead of only a red word.
- `src/components/ui.tsx` – `Field` gained a focus state (the existing border changes colour, so
  nothing reflows), an optional leading icon, and a cross-platform clear button. `clearButtonMode` is
  iOS-only, so Android had no way to clear the search and bank filters at all.
- `src/components/ui.tsx` – new `Callout` for messages that must be noticed (failed reads, saved
  entries that no longer match the data): tinted surface, icon and title, replacing plain red text.
- `src/components/ui.tsx` – `Card` and `ListRow` gained a hairline border (plus a soft offset shadow
  on cards), so a surface no longer separates from the page by a near-identical fill alone; `ListRow`
  gained a leading icon slot and a trailing chevron; `EmptyState` gained an icon and centred layout;
  `Segmented` became a real segmented track instead of loose pills.
- `src/components/ui.tsx` – `Detail` labels moved to the new 13pt `label` role, so a label no longer
  looks like the value next to it, and counts render with tabular numerals.
- `src/app/(tabs)/(lookup)/index.tsx` – invalid-format and storage-read problems render as a `Callout`;
  guidance ("keep typing", "searching") stays quiet text so it never reads as an error. The separate
  "Clear" button went away in favour of the field's own clear control. Icons on paste, copy, recents.
- `src/app/(tabs)/search/index.tsx`, `banks/index.tsx` – search fields gained a leading icon and a
  working clear button on Android; read errors became callouts; empty states gained icons.
- `src/app/(tabs)/saved/index.tsx` – the `⚠` prefix on a changed/not-listed entry became a warning
  icon on the row itself; the "nothing saved yet" note became a proper empty state; clear actions
  gained a trash icon.
- `src/app/branch/[ifsc].tsx` – payment-system rows use check/dash icons instead of `✓`/`–`; "★ Save
  branch" became a primary button with a star icon; share, call, copy, update and remove gained icons;
  the not-found and read-error states became callouts.
- `src/app/bank/[code]/**`, `src/app/about.tsx` – section headings gained icons, list rows gained
  leading icons, and read errors became callouts.
- `src/app/(tabs)/_layout.tsx` – the Lookup tab's Android icon was `pin` against `number` on iOS; it
  is now `numbers`, so the two platforms show the same idea.
- `src/types/assets.d.ts` – declared `*.ttf` so the font requires typecheck.

No business logic, query, navigation, data or storage code was touched: the diff is confined to
`src/components`, `src/constants`, `src/app` and the new font assets.

### Checks
- typecheck ✅ · lint ✅ (0 problems) · tests ✅ (52/52) · export ✅ (`npx expo export --platform all`
  bundles iOS and Android, with all four Inter files and the Material Symbols font listed as assets).
- expo-doctor ❌ 19/20 – the one failure is pre-existing patch drift (`expo`, `expo-router`,
  `jest-expo` behind the SDK's pinned patches). Unrelated to this change and unfixable here, since npm
  cannot reach the registry from this machine.
- `npm run verify`, `npm run setup`, `npm run data:check` and `npm run smoke:android` ❌ could not run:
  `scripts/verify.sh`, `scripts/setup.sh`, `scripts/check-db.mjs` and `scripts/android-smoke.sh`'s
  companions are missing from the repo (only `android-smoke.sh`, `build-ifsc-db.mjs` and
  `ifsc-source.json` are present). Pre-existing gap, not introduced here. The individual checks above
  were run directly instead.

### Known issues / not verified
- **Nothing was verified at runtime or visually.** Xcode on this machine is not set up, so no iOS
  simulator could be attached, and no Android emulator was available. Fonts, icons, focus rings,
  callouts and the segmented control are verified only by typecheck, lint and a successful bundle.
  A device or simulator pass is still needed – in particular the Android `SymbolView` path, which
  renders Material Symbols from a font loaded at runtime and shows an empty box until it is ready.
- `android.predictiveBackGestureEnabled: false` in `app.json` still disables Android's predictive back
  gesture. Left alone deliberately: it changes navigation behaviour, which was out of scope.
- The splash screen's `#208AEF` does not match the app's `#1259D6` tint. Left alone as brand identity.
- The `title`, `subtitle`, `link` and `code` text roles are still unused by any screen; they were
  retuned to the new scale rather than removed, so the component API did not change.
- Inter is bundled as four static weights (~1.4 MB total). Italics are not shipped, since nothing uses
  them.

---

## 2026-12-22 – Install Impeccable UI/UX skill (tooling only)

**Requested by:** user. Install and configure the Impeccable design skill at project level next to the
existing Expo plugin skills, without touching app code or starting any UI fixes.

### Changes
- `.claude/skills/impeccable/` (new) – the Impeccable v4.13.16 skill (`/impeccable`), installed with
  `npx impeccable install --providers=claude --scope=project --no-hooks --yes` from the official
  `pbakaus/impeccable` package.
- `.claude/agents/impeccable-*.md` (5 new files) – helper subagents the installer adds for Claude Code
  (documenter, finish/motion reviewers, asset producer, manual-edit applier).
- Installed with `--no-hooks` – so `.claude/settings.json` is unchanged and no design hook runs
  outside model approval. Enable later with `/impeccable hooks on` if wanted.
- Outside the repo: the installer created `~/.impeccable/bin/0.1.51/` (the engine binary, per its README).

### Checks
- Source untouched: `git status` shows only `.claude/skills/` and `.claude/agents/` as new; no tracked file
  modified. typecheck / lint / tests / expo-doctor / export / smoke:android skipped – no app or package
  files changed.
- `impeccable doctor` runs; its only finding is the optional design hook not installed (deliberate).
- Expo plugin still enabled (`claude plugin list`); `.claude/settings.json` identical.

### Known issues / not verified
- `/impeccable init` (writes `PRODUCT.md`) not run yet. The new skill appears in Claude Code only after
  reloading or starting a new session. Impeccable telemetry is on by default (`npx impeccable telemetry off`
  to disable) – this conflicts with nothing in the app, which ships none of it.

---

## 2026-12-21 – UI/UX audit and fixes

**Requested by:** user. Audit the whole app's UI/UX and fix identifiable issues without changing
any functionality or business logic.

### Changes
- `src/constants/theme.ts`: darkened the light-mode `tint` (`#1F6FEB` → `#1259D6`) and `danger`
  (`#C62828` → `#B71C1C`) – as text they only reached 4.07:1 and 4.31:1 on `backgroundElement` /
  `backgroundSelected`, below the WCAG AA 4.5:1 minimum. Both now clear it on every surface they
  are used on.
- `src/constants/theme.ts`: added an `onTint` colour (white in light mode, near-black in dark) –
  the filled primary button used hard-coded white, which is only 2.53:1 on the dark-mode tint
  `#58A6FF`. It is now 8.31:1.
- `src/constants/theme.ts`: added `Radius` and `MinTouchTarget` tokens – corner radii (12/16/999)
  and the 44pt minimum were repeated as raw numbers, so they could drift apart.
- `src/components/ui.tsx`: `Screen` and `ListScreen` now add the bottom safe-area inset to their
  content padding on Android – with edge-to-edge layout the last row sat under the gesture bar.
  iOS is untouched because `contentInsetAdjustmentBehavior="automatic"` already does this there.
- `src/components/ui.tsx`: `Button` now shrinks instead of overflowing (`flexShrink`, `maxWidth`)
  – a long recent-search label pushed its pill past the edge of the screen on small devices.
- `src/components/ui.tsx`: added `Loading` (spinner plus label) and `EmptyState`; busy and empty
  states were plain grey text with no visual indicator.
- `src/components/ui.tsx`: added `CardTitle` – the bank/branch card heading was an inline
  `{ fontSize: 22, lineHeight: 30, fontWeight: 700 }` repeated in three screens.
- `src/components/ui.tsx`: `Screen` now also sets `keyboardDismissMode="on-drag"`, matching
  `ListScreen`, so scrolling dismisses the keyboard the same way everywhere.
- `src/components/themed-text.tsx`: added the `cardTitle` type backing `CardTitle`, and removed the
  unused `linkPrimary` type, which carried a hard-coded `#3c87f7` outside the theme. Gave the unused
  `link` type the body line-height instead of its mismatched `lineHeight: 30` on 14px text.
- `src/app/_layout.tsx`: the startup Suspense fallback is now a `ThemedView` – it had no background,
  so "Preparing offline bank directory…" rendered as white-on-white in dark mode.
- `src/app/about.tsx`: rebuilt on the shared `Screen`, `Heading`, `Detail` and `Note` primitives –
  it had its own padding (24 vs 16 elsewhere), 8px gaps between every element, and section headings
  the same size as body text, so it had no visual hierarchy and did not match any other screen.
- `src/app/(tabs)/(lookup)/index.tsx`: "Searching…" now shows a spinner; the "About" header link got
  padding so its touch target is not just the glyphs; raw `gap: 4` / `gap: 8` replaced with spacing
  tokens; card heading uses `CardTitle`.
- `src/app/(tabs)/search/index.tsx`: no-results is now an `EmptyState` with advice on narrowing the
  query instead of a bare heading; "Searching…" shows a spinner.
- `src/app/(tabs)/banks/index.tsx`: added a list empty state (filtering to nothing showed a blank
  screen under a "0 banks" line), a loading spinner, and spacing tokens for the raw 12px values.
- `src/app/(tabs)/saved/index.tsx`: loading and error states for saved branches and recent searches
  – a failed read of recents silently showed nothing. Dropped a wrapper `View` that only re-wrapped
  a `ButtonRow`.
- `src/app/branch/[ifsc].tsx`: `CardTitle` for the bank heading, spinner while loading, spacing
  tokens, and an `accessibilityLabel` on "★ Save branch" so the star is not read out.
- `src/app/bank/[code]/index.tsx`, `bank/[code]/[state]/index.tsx`,
  `bank/[code]/[state]/[district].tsx`: `CardTitle`, loading spinners, list empty states and
  spacing tokens. The district list's "No branches match these filters." note became an empty state
  that says which filter to turn off.

No business logic, queries, routes, route params or data handling were changed; every edit is
presentation only.

### Checks
- typecheck ✅ · lint ✅ (0 errors, 0 warnings) · tests ⚠️ 51/52 · expo-doctor ⚠️ · export ✅
  (iOS and Android bundles) · smoke:android – see below.
- `npm run verify` and `npm run setup` could not run: `scripts/verify.sh`, `scripts/setup.sh` and
  `scripts/check-db.mjs` are documented in `AGENTS.md` but are not in the repository. The individual
  steps were run instead.

### Known issues / not verified
- Pre-existing test failure, not caused by this session: `src/lib/directory.test.ts` →
  "finds published SWIFT codes exactly…" expects `lookupSwift(db, 'sbininbb101')` to return
  `['SBININBB101']`. Confirmed failing on a clean checkout (`git stash`) before any change here.
- Pre-existing `expo-doctor` failure, not touched: patch-version drift on `expo` (58.1.3 vs ~58.1.4),
  `expo-router` (58.1.0 vs ~58.1.1) and `jest-expo` (58.0.16 vs ~58.0.17). Dependencies were left
  alone deliberately.
- `scripts/verify.sh`, `scripts/setup.sh`, `scripts/check-db.mjs` are missing from the repo.
- **Nothing was verified on a device or simulator.** The iOS Simulator needs Xcode set up on this
  machine first, and the Android release build (`npx expo run:android --variant release`) was
  stopped before it finished, so `smoke:android` never ran. Every change here is verified only by
  typecheck, lint, the unit tests, `npx expo export` and by reading the code; the Android
  bottom-inset fix, the keyboard-dismiss change and the contrast fixes still need a look on a real
  screen. Contrast ratios were computed, not observed.

## 2026-12-15 – Coding style, SOLID, unit testing and multi-agent setup

**Requested by:** user. Document coding style, SOLID principles and unit testing, and make the
project work under any AI agent.

### Changes
- `AGENTS.md`: added a **Coding style** section based on the existing code: strict TypeScript, union
  outcomes, `null` → "Not listed" only at display time, folder roles, naming, `@/` imports, thin
  screens, error handling, accessibility and comments. Gives agents concrete rules instead of
  guessing.
- `AGENTS.md`: added **SOLID in this codebase**, with one repo-specific example per principle
  (`IfscDatabase` / `UserDatabase`, DB passed as a parameter, `PaymentFlag`, module responsibilities).
  Explains the existing architecture so new code follows it.
- `AGENTS.md`: added **Unit testing**: Jest/`jest-expo` setup, colocated `src/lib/*.test.ts`,
  `test-support.ts` helpers, what must be tested, fixtures (leading-zero MICR `011002001` row,
  two-version `buildFixture`), no network, naming and commands. New logic must come with tests.
- `AGENTS.md`: added **Running under any agent**, listing which agents read `AGENTS.md` natively and
  which pointer file each other agent uses, plus non-interactive rules. Replaced "Checks before you
  finish" with **Setup and checks**, built around `npm run setup` / `npm run verify`.
- `GEMINI.md` (new): Gemini CLI pointer that imports `@./AGENTS.md`. Gemini reads `GEMINI.md` by
  default.
- `.cursor/rules/agents.mdc` (new): `alwaysApply` Cursor project rule pointing to `AGENTS.md`.
  Current Cursor rules must be `.mdc` files with frontmatter.
- `.windsurfrules` (new): pointer for Windsurf's legacy rules file. Current Windsurf/Devin Local also
  reads `AGENTS.md` natively.
- `.aider.conf.yml` (new): `read: AGENTS.md`, because Aider doesn't load `AGENTS.md` by itself.
- `scripts/setup.sh` + `npm run setup` (new): non-interactive bootstrap. Selects the `.nvmrc` Node for
  this shell only, then runs `npm ci` and the DB check. It installs that Node if it's missing and
  removes any default alias that `nvm install` would create. Works from a shell with no `node`
  on PATH.
- `scripts/verify.sh` + `npm run verify` (new): one command for data check, `tsc`, `expo lint`,
  `jest --ci` and `expo-doctor` (`npx --yes`, no prompts), stopping at the first failure.
- `scripts/node-env.sh` (new): shared pinned-Node selection for both scripts. Tolerates nvm under
  `set -u` and warns on a Node mismatch when nvm isn't available.
- `scripts/check-db.mjs` + `npm run data:check` (new): offline, read-only check that
  `assets/data/ifsc.db` exists, has the required tables and matches the pinned release tag and
  `IFSC.csv` checksum.
- `README.md`: Setup now uses `npm run setup`, Checks lists `verify` and `data:check`, and the
  Contributing / AI agents section lists the pointer files.

### Checks
- `npm run verify` ✅, run from a shell on the machine-default Node v22.16.0; the script switched to
  v26.15.0 itself. data:check ✅ · typecheck ✅ · lint ✅ · tests ✅ (52/52) · expo-doctor ✅ (20/20).
- `bash scripts/setup.sh` under `env -i` (no node on PATH) ✅. nvm default still v22.16.0 afterwards.
- `check-db.mjs` failure paths tested by hand: a mismatched pinned release and a missing DB both exit 1
  with a rebuild hint.
- Export and smoke:android skipped: no app code changed.

### Known issues / not verified
- No app behaviour changed. The new docs describe some gaps in the existing code that weren't
  refactored in this pass:
  - `src/hooks/user-data.tsx` doesn't follow the `use-*` file naming.
  - Screens such as `src/app/(tabs)/(lookup)/index.tsx` (~400 lines) define data hooks inline instead
    of in `src/hooks/`.
  - Seven screens call `useSQLiteContext()` directly.
  - Two hard-coded colours remain (`themed-text.tsx` link colour, white primary-button text in
    `ui.tsx`).
  - There are no UI/component unit tests; Android rendering relies on `smoke:android`.
- The pointer files for Cursor, Windsurf, Gemini and Aider were written from each tool's current docs
  (Cursor `.mdc` and Windsurf/Devin docs as fetched today), but haven't been opened in those tools.
- `npm run setup` reinstalls `node_modules` with `npm ci` every time, which takes about a minute.
  `expo-doctor` in `verify` needs network access.

## 2026-12-15 – Agent instructions and change log

**Requested by:** user. Add Markdown instructions for vibe coding and keep a record of every change.

### Changes
- `AGENTS.md`: added project-specific instructions above the existing Expo guidance (purpose, hard
  rules, stack, Node/nvm usage, data pipeline, checks, workflow). This makes it the single source of
  truth for agents.
- `AGENTS.md`: added the rule that every session must finish by adding a dated entry to
  `CHANGELOG.md` (one bullet per change with the reason, plus checks run and known issues).
- `CLAUDE.md` (new): points to `AGENTS.md` (and imports it with `@AGENTS.md`) instead of duplicating it.
- `.github/copilot-instructions.md` (new): points Copilot to `AGENTS.md` and the change-log rule.
- `CHANGELOG.md` (new): entry template, plus entries backfilled for all earlier sessions.
- `README.md`: added a short "Contributing / AI agents" section linking to `AGENTS.md` and
  `CHANGELOG.md` so human contributors can find them too.

### Checks
- Documentation only; no app code or behaviour changed. typecheck ✅ · lint ✅ · tests ✅ (52/52) · expo-doctor ✅ (20/20).

### Known issues / not verified
- The backfilled entries below were written afterwards from session notes, not at the time of the
  work.
- `node_modules` was missing from the working tree when these checks started, so it was restored
  from the lockfile with `npm ci`. No dependency versions changed.

## 2026-12-14 – Fix Android launch crash (NativeTabs `md` icons)

**Requested by:** user. The app crashed on Android with "NativeTabs.Trigger.Icon `md` icons on
Android require 'expo-symbols'".

### Changes
- Added `expo-symbols` (`npx expo install`). All four tab icons use `md` names, and Android needs
  this package to render them. The icon font is bundled, so it works offline.
- Added `scripts/android-smoke.sh` and `npm run smoke:android`. They install the release APK on an
  emulator, launch it in airplane mode, and fail on any JS or Android runtime error. Typecheck,
  export and an iOS launch had missed this crash.
- README: documented the Android smoke check.

### Checks
- Reproduced the crash with the old APK on a Pixel 9 Pro emulator (Android 17). The fixed APK
  launches cleanly offline.
- typecheck ✅ · lint ✅ · tests ✅ (52/52) · expo-doctor ✅ (20/20) · smoke:android ✅

### Known issues / not verified
- No Jest render test for the tabs layout. The emulator smoke check covers the real Android path.

## 2026-12-14 – Implement all 12 features

**Requested by:** user. Audit the 12-feature list and implement anything missing or partial.

### Changes
- Importer schema v2 (`scripts/build-ifsc-db.mjs`): tables for banks, labels, places and branches,
  an FTS5 search index, and `sponsor_code` from `sublet.json`. `banks.json` (bank types) is now pinned
  with a checksum. Needed for search, browsing, bank profiles and sub-member banks.
- Navigation: tabs for Lookup, Search, Banks and Saved, plus the `branch/[ifsc]` and
  `bank/[code]/[state]/[district]` routes.
- Lookup: IFSC, MICR and SWIFT/BIC modes. Invalid format, not found and a database read error are
  now separate outcomes; a read error used to show as "not found".
- Search: full-text search across bank, branch, place and address, with district and state to tell
  results apart, and a NEFT/RTGS/IMPS/UPI filter.
- Banks: bank list with reported type and branch count, co-operative and sub-member filters, and bank
  profiles with published SWIFT codes and state → district → branch browsing.
- Branch details:
  - Copy IFSC (primary), Copy MICR, Copy address and Share (a plain-text card).
  - A Call button only for a usable phone number.
  - Payment systems shown as "reported" (not live availability).
  - Sub-member / sponsor information only when `sublet.json` maps the IFSC.
- Saved: saved branches with optional labels and the last 20 recent searches, each with clear
  controls, stored only on the device (`src/lib/user-store.ts`).
- Data-version check: saved snapshots are compared with the bundled data.
  - Changed details are flagged with "Update saved copy".
  - An IFSC that's no longer listed is marked without implying the branch closed, and the saved copy
    is kept.
- About screen and README: updated for the new features and data figures.
- Fixed the Saved tab badge showing "0" when nothing was flagged.
- Tests: `directory.test.ts`, `user-store.test.ts` (including two importer-built data versions) and
  `test-support.ts`.

### Checks
- typecheck ✅ · lint ✅ · tests ✅ (52/52) · expo-doctor ✅ (20/20) · export ✅
- iOS Release simulator build ✅. Android release APK ✅; permissions are INTERNET only.

### Known issues / not verified
- The bundled DB is about 49 MB (about 18 MB compressed). It's copied on first launch, so it takes
  about twice that on the device.
- `sublet.json` coverage is partial. No real MICR starts with 0, so leading zeroes are tested only
  with fixtures.
- Not tested on a device: share sheet, dialling, clipboard, screen-reader announcements and very
  large text on the new screens.
- The Android release APK wasn't launched this session; the next entry fixes the crash this missed.

## 2026-12-14 – IFSC search and branch details

**Requested by:** user. Build one complete search → details feature.

### Changes
- IFSC input is trimmed and upper-cased, then checked against the RBI pattern
  (4 letters, `0`, 6 letters or digits).
- "Invalid IFSC format" and "Not found in this dataset" are separate messages. The not-found message
  says the record may simply be absent.
- Branch card with bank, branch, address, IFSC and MICR, Copy IFSC as the primary action, and the
  data date. Copy confirmation is visible and announced to screen readers.
- Accessibility: labels and roles on controls, and layouts that grow with large text.
- No location or other unneeded permissions (`android.blockedPermissions` in `app.json`).
- Tests: normalisation, format validation, and invalid format vs not found.

### Checks
- typecheck ✅ · lint ✅ · tests ✅ · expo-doctor ✅ · export ✅ · iOS Release simulator launch ✅

### Known issues / not verified
- Screen-reader announcements were not tested on a device.

## 2026-12-14 – Genuinely offline data pipeline

**Requested by:** user. Use a pinned Razorpay IFSC release bundled as SQLite, with no fetch at launch.

### Changes
- `scripts/ifsc-source.json`: a single pin for release `v2.0.62` (tag, URLs, RBI data date, SHA-256
  checksums). The importer refuses files whose checksums don't match.
- `scripts/build-ifsc-db.mjs`: a repeatable import from `IFSC.csv` into `assets/data/ifsc.db`. IFSC is
  unique TEXT and MICR is TEXT (leading zeroes kept); empty and `NA` cells become NULL.
- `meta` table with the release tag, source URL and RBI date (from the release notes); shown on the
  About screen.
- `src/lib/bundled-database.ts`: only copies and opens the bundled DB; no network path.
- Missing values show as "Not listed". The bank code is no longer shown in place of a missing bank
  name.
- Tests: a MICR with a leading zero stays TEXT; the importer rejects a checksum mismatch.

### Checks
- typecheck ✅ · lint ✅ · tests ✅ · expo-doctor ✅ · export ✅

### Known issues / not verified
- None recorded.

## 2026-12-14 – Project scaffold

**Requested by:** user. Set up Pocket IFSC with Expo, React Native, strict TypeScript, Expo Router
and npm.

### Changes
- Scaffolded with `create-expo-app` on the latest stable Expo SDK (58).
- `.nvmrc` pins Node v26.15.0. The machine-wide nvm default was not changed.
- Bundled the full Razorpay IFSC dataset in SQLite and built a first IFSC lookup screen that works
  in airplane mode.
- No ads, analytics or tracking dependencies.

### Checks
- typecheck ✅ · lint ✅ · tests ✅ · expo-doctor ✅ · export ✅

### Known issues / not verified
- Not run on a physical device.
