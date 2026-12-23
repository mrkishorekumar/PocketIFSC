# Pocket IFSC

An offline Indian bank branch finder for Android and iOS. Look up an IFSC, MICR or SWIFT code, search
branches by name or place, browse banks, and save branches on the device. All lookups run against
a database bundled inside the app, so it works in airplane mode. No login, backend or
user tracking. The app is supported by a single Google AdMob banner on a few screens — never on the
Lookup tab, never between results and never more than one on screen; see
[Ads](#ads) and [docs/admob-setup.md](docs/admob-setup.md). Anonymous performance metrics ([EAS Observe](https://docs.expo.dev/eas/observe/):
start-up time, device model and OS, a random installation ID, native crash reports, and the error type and screen names when the app shows its error screen) are **on
from first launch**, with no in-app switch; About → Performance metrics lists what is sent. Searches, bank codes, saved
branches and recents are never sent. What to answer in the store forms is in
[docs/store-privacy.md](docs/store-privacy.md).

Built with Expo SDK 58 (React Native 0.88), TypeScript (strict), Expo Router and npm.

## Features

Four tabs (Lookup, Search, Banks, Saved) plus branch and bank screens. Everything reads the bundled
database or an on-device user database; nothing goes over the network.

- **IFSC lookup** (Lookup tab): input is trimmed and upper-cased, then checked against the RBI format
  (`^[A-Z]{4}0[A-Z0-9]{6}$`). Nothing else is rewritten. Valid codes are looked up by exact match.
  "Invalid IFSC format" (with the reason), "Not found in this dataset" and "Couldn't read the offline
  directory" (a storage error) are separate outcomes. A missing record only means the code isn't in
  this copy of the RBI list, not that the branch is closed.
- **MICR lookup** (Lookup → MICR): 9 digits, compared as text so leading zeroes are kept. Lists every
  branch sharing the MICR (some are shared by dozens).
- **SWIFT/BIC lookup** (Lookup → SWIFT/BIC): only values published in the dataset. An 8-character
  code also lists published 11-character codes that start with it. Codes are never derived from an IFSC.
- **Text search** (Search tab): every word must prefix-match the bank, branch, city/district/state or
  address (SQLite FTS5), e.g. "Canara Bank Jayanagar". Results show city, district and state.
- **Payment systems**: NEFT/RTGS/IMPS/UPI are shown as "Reported" / "Not reported" on branch details,
  and search and district lists can be filtered by them. They are as reported in the dataset, not live
  service availability.
- **Banks** (Banks tab): bank list with reported type (e.g. "Urban co-operative bank (non-scheduled)
  (O-UCB)", "Not listed" when absent) and branch counts. Filter to co-operative or sub-member banks.
  A bank profile shows published SWIFT codes, sponsor/sub-member relations and branches by
  state → district → branch (the cascading finder).
- **Co-operative / sub-member banks**: an IFSC is attributed to another bank only when the release's
  `sublet.json` says so. Details then show "uses the code of <sponsor> but belongs to <sub-member>".
  Razorpay notes that list isn't complete. When a record names a different bank than its prefix but
  isn't in the list, the app shows the name as written and says no affiliation is known.
- **Branch details**: bank, branch, address, city, district, state, IFSC, MICR, SWIFT, phone and
  the data date. Missing values read "Not listed". "Copy IFSC" is the primary action, with Copy MICR,
  Copy address and Share (a plain-text card with bank, branch, codes and address). A Call button
  appears only for a usable Indian number (+91/0 + 10 digits, a mobile number or 1800 toll-free).
- **Saved and recent** (Saved tab): save branches with optional labels, stored in an on-device SQLite
  database (`pocket-ifsc-user.db`). Recent lookups and searches (last 20) can be re-run, removed or
  cleared. No account.
- **Data updates**: each saved branch keeps a snapshot and the data release it came from. On every
  launch, saved entries are compared with the bundled data. Changed fields are listed ("Was / Now")
  with an "Update saved copy" action, and IFSCs missing from the new data are marked "Not listed in
  this data version" while the saved copy is kept. Absence is never presented as a closure and no
  successor code is suggested. This is tested with two importer-built fixture versions.
- **Accessibility**: text scales with Dynamic Type / Android font size (no fixed heights; line heights
  scale with the font). Controls have roles, labels and hints. Results, errors and copy and save
  confirmations are announced to screen readers.
- **Crash recovery**: an unexpected render error shows a "Something went wrong" screen with Try Again
  instead of a blank app (`GlobalErrorBoundary` in the root layout). Try Again re-renders the app and
  touches no stored data. Full details (message, stack, component stack, platform, version) go to the
  device log only, tagged `[PocketIFSC]`, with secrets and emails redacted. Event-handler, async and native
  errors are not caught by React error boundaries. In development, About → "Simulate render error"
  exercises it.
- **Ads**: one Google AdMob banner at a time, and only below search results, below the bank list,
  below a district's branch list, or at the end of a branch record. Never on the Lookup or Saved
  tabs, never between results, never over a button, never while the keyboard is up, and not until
  a screen has enough content to be worth reading. No interstitials, no native ads, no rewarded
  ads. Everything in the app stays free and reachable without ever seeing one.
- **Permissions**: none that prompt the user. iOS has no usage-description keys. Android blocks
  `SYSTEM_ALERT_WINDOW`, `VIBRATE` and `READ/WRITE_EXTERNAL_STORAGE`
  (`android.blockedPermissions` in `app.json`). `INTERNET` is used by ads and by
  the performance metrics; development builds also need it to reach Metro. Lookups never use the
  network. The AdMob SDK adds the normal
  (non-prompting) `com.google.android.gms.permission.AD_ID` permission at manifest-merge time.
  Dialling uses a `tel:` link and needs no permission.

## Ads

The app is free and supported by a single Google AdMob banner (`react-native-google-mobile-ads`).
The whole integration is in [`src/ads/`](src/ads): identifiers and feature switches in
`config.ts`, the pure gate that decides whether a banner may show in `policy.ts`, the one lazy
import of the native SDK in `mobile-ads.ts`, and the banner itself in `ad-banner.tsx`.

What that buys, concretely:

- **Nothing is ever gated behind an ad** — not a lookup, a code, an address, a copy or the offline
  data. Ads are the only part of the app that needs a connection, and when there is none the app
  is exactly the offline directory it was before.
- **Ads never block start-up.** Consent and SDK initialization run in an effect five seconds after
  launch and are never awaited by a screen.
- **One banner at a time, app-wide**, held through a slot in `AdsProvider`, with a 30 s cooldown
  between one going away and the next appearing, so switching screens doesn't churn ads.
- **A banner takes up no space until it has actually loaded**, so there is no empty slot and no
  layout jump into content you are reading. A failed request is not retried.
- **Consent** uses Google's User Messaging Platform, gathered *before* the SDK starts. Where UMP
  requires it (the EEA and UK) About shows an "Ad privacy choices" button that reopens the form.
- **Nothing about your use of the app reaches the ad network**: no searches, no IFSC/MICR/SWIFT
  codes, no saved branches, no recents. There is no custom targeting and no keywords.

A release build shows **no ads at all** until production ad units are filled into
`PRODUCTION_BANNER_UNIT_IDS`, and iOS shows none until an iOS AdMob app is registered. Development
builds always use Google's official test units. The remaining manual steps (ad units, `app-ads.txt`,
Play Console answers, UMP messages, iOS) are in
[docs/admob-setup.md](docs/admob-setup.md).

## Setup

```bash
npm run setup      # or: bash scripts/setup.sh – non-interactive; see below
```

`setup` uses nvm (if installed) to select or install the Node version pinned in `.nvmrc`, for that
shell only; it never changes your default. It then runs `npm ci` and checks that the bundled database
matches the pinned release. The manual equivalent is `nvm install && nvm use && npm ci`.

## Run on a device

**Quick development loop (needs the dev server on your network):**

The app uses `react-native-keyboard-controller`, which has native code Expo Go doesn't bundle, so
it needs a development build rather than plain Expo Go:

```bash
npx expo run:android   # or: npx expo run:ios  – builds and installs a development client once
npx expo start          # subsequent runs: starts Metro, scan the QR code or press a/i to relaunch it
```

In development the JavaScript and the database are served by Metro, so this is *not*
an offline test.

**Installed build that works offline (airplane mode):**

```bash
npx expo run:android --variant release          # Android device/emulator, needs Android Studio SDK
npx expo run:ios --configuration Release --device  # iOS device, needs Xcode
# or build in the cloud without local tooling (first run `npx eas-cli@latest build:configure`):
npx eas-cli@latest build --platform android --profile preview   # or: npm run build:apk
# every EAS profile builds an APK; always pass --platform android so no iOS build is queued
```

The first launch copies the bundled database into app storage (a second or so), after
which every lookup is local.

## Checks

```bash
npm run verify      # all of the following except smoke:android, in one non-interactive command
npm run data:check  # bundled DB exists and matches the pinned release and checksum
npm run typecheck   # tsc --noEmit (strict)
npm run lint        # expo lint
npm test            # jest (includes queries against the real bundled database)
npx expo-doctor
npm run smoke:android  # with an emulator running: install the release APK, launch offline, fail on JS/runtime errors
```

Typecheck, export and an iOS launch don't catch Android-only render errors (for example, `md` tab
icons need `expo-symbols`), so run `smoke:android` after `npx expo run:android --variant release`.

## Data

`assets/data/ifsc.db` is a SQLite database built from the `IFSC.csv` of a pinned
[Razorpay IFSC](https://github.com/razorpay/ifsc/releases) release (MIT licence), which compiles
the IFSC lists published by the Reserve Bank of India. The app copies this embedded file into app
storage on first launch and never fetches branch data from the network. Release builds refuse a
non-embedded database asset.

- **Pinned release:** `v2.0.62`. The RBI data date `2026-08-15` comes from "RBI Update Date" in that
  release's notes. 183,214 branches across 1,408 banks (1,156 IFSCs mapped by `sublet.json`).
  About 49 MB (about 18 MB compressed), including a 11 MB full-text index. On the device the copy
  in app storage doubles that.
- **Single pin:** `scripts/ifsc-source.json` holds the tag, source URL, RBI date and SHA-256 for
  `IFSC.csv`, `banknames.json`, `sublet.json` and `banks.json` (bank types). The importer refuses
  inputs that don't match.
- **Schema (v2):** `branches.ifsc` is `TEXT NOT NULL UNIQUE` and is looked up by exact match.
  `micr`, `swift` and every other code are TEXT, so leading zeroes are preserved. `bank_code` comes
  from `sublet.json` (falling back to the IFSC prefix) and `sponsor_code` is set only when they differ.
  `banks` holds names (`banknames.json`), types (`banks.json`) and counts. `labels` keeps the CSV's
  BANK text as written, `places` holds city/district/state, and `branch_search` is an FTS5 index.
  Empty and `NA` cells are stored as NULL, and the app shows them as "Not listed".
- **Provenance:** the `meta` table records the release, source URL, licence, RBI data date (and
  where it came from), CSV checksum and counts. The About screen shows them.

Rebuild (needs Node ≥ 22.13 for the built-in `node:sqlite`). The output is byte-for-byte reproducible:

```bash
npm run data:build                   # download the pinned files, verify checksums, build
npm run data:build -- --from ./raw   # same, from already-downloaded files
```

To upgrade, update `scripts/ifsc-source.json` with the new tag, URLs, RBI date from the release notes
and checksums, then re-run. This also regenerates `src/data/dataset-meta.ts`, which carries the
release tag into the on-device file name so an app update gets a fresh copy.

## Project layout

- `src/app/` – screens (Expo Router): `(tabs)/` Lookup, Search, Banks and Saved; `branch/[ifsc]`;
  `bank/[code]/…` profile and state → district → branch browser; `about.tsx` data source
- `src/lib/ifsc.ts` – IFSC normalisation, validation and the branch query
- `src/lib/directory.ts` – text search, banks, cascade, MICR and SWIFT queries
- `src/lib/user-store.ts` – saved branches, recents and data-version comparison (on-device SQLite)
- `src/lib/branch-format.ts` – dial rule, payment-system labels, share card
- `src/components/global-error-boundary.tsx`, `error-fallback.tsx` and `src/lib/error-reporting.ts` – root
  error boundary, its recovery screen and the redacting error report
- `src/components/ui.tsx` – shared accessible UI (buttons, details, copy feedback, filters)
- `src/lib/bundled-database.ts` – copies/opens the embedded database (no network)
- `src/ads/` – AdMob: `config.ts` (identifiers, placements, feature switches), `policy.ts`
  (the pure rules deciding whether a banner may show), `mobile-ads.ts` (the only import of the
  native SDK), `ads-context.tsx` (consent, SDK start-up, the single banner slot),
  `ad-banner.tsx` and `ad-privacy-setting.tsx`
- `scripts/build-ifsc-db.mjs` + `scripts/ifsc-source.json` – pinned IFSC.csv → SQLite importer

## Contributing / AI agents

Agents and vibe-coding sessions follow [AGENTS.md](AGENTS.md) and log every change in
[CHANGELOG.md](CHANGELOG.md). AGENTS.md also covers coding style, SOLID guidelines and unit testing.
Claude, Copilot, Gemini, Cursor, Windsurf and Aider each have a small pointer file to it
(`CLAUDE.md`, `.github/copilot-instructions.md`, `GEMINI.md`, `.cursor/rules/agents.mdc`,
`.windsurfrules`, `.aider.conf.yml`). Any agent can start with `npm run setup` and finish with
`npm run verify`.
