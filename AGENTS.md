# Pocket IFSC – instructions for AI coding agents

This file is the single source of truth for agents and "vibe coding" sessions in this repo.
The per-tool files listed under [Running under any agent](#running-under-any-agent) only point here.
Edit this file, not those.

## Required: log every change in `CHANGELOG.md`

At the end of **every** agent or vibe-coding session that changes files, add a dated entry at the
top of the log in [`CHANGELOG.md`](CHANGELOG.md), using the template there:

- One bullet per change: **what** changed and **why**. Don't merge unrelated changes into one bullet.
- The checks you ran and their results. Name any you skipped and say why.
- Known issues, caveats or things not verified (for example "not tested on a device").

A session isn't finished until its entry is written. Never rewrite or delete earlier entries; add
a new entry that corrects them instead.

## What the app is

Offline Indian bank branch finder for Android and iOS: IFSC, MICR and SWIFT lookup,
text search, bank → state → district browsing, and saved branches. The README lists every feature.

## Hard rules (don't break these)

- **Offline only.** Branch data is bundled in `assets/data/ifsc.db` (SQLite) and read through
  `src/lib/bundled-database.ts`. Never fetch branch data at runtime.
- **No user tracking, login or backend**, and no location or other runtime permissions.
  Check the Android APK permissions if you add a native module.
- **Ads are Google AdMob banners only, and they are the one part of the app allowed to need the
  network.** All identifiers, placements and switches live in `src/ads/config.ts`; the gate that
  decides whether a banner may appear is the pure `shouldShowAd` in `src/ads/policy.ts`, and
  `src/ads/mobile-ads.ts` is the one file that imports `react-native-google-mobile-ads` (lazily,
  so Expo Go, which has no native module, runs ad-free). Never add an ad to the Lookup or Saved
  tabs, never between result rows, never over a button, and never more than one on screen. No ad
  may gate a lookup, a code, a copy or anything else. Interstitial, native and rewarded ads stay
  off (`INTERSTITIAL_ADS_ENABLED`, `NATIVE_ADS_ENABLED`, `REWARDED_ADS_ENABLED`): turning one on
  needs a UX and policy pass, and updates to the About screen, the README and
  `docs/store-privacy.md` in the same change. Never commit a Google test ad unit as a production
  unit — `resolveBannerUnitId` refuses it and `src/ads/config.test.ts` fails on it.
  See `docs/admob-setup.md`.
- **Expo Observe is the only analytics allowed** (anonymous performance metrics: start-up, render
  time, native crash reports). It is on from first launch: the `expo-observe` plugin in `app.json`
  ships `consent: "granted"`, and the app has no switch for it. The About screen must keep listing
  what is sent. Keep it to the root wrapper and `ObserveInteractiveMarker` in `src/app/_layout.tsx`. Import `expo-observe` only in `src/components/observe.tsx`: it loads the package lazily and turns every call into a no-op in Expo Go, which has no native metrics module.
  Never send searches, IFSC/MICR/SWIFT codes, saved branches or recents through it: no `logEvent`,
  no per-route integration (route params carry IFSC codes), and keep `errorHandlingEnabled` and
  `networkTraces` `false`. The one `Observe.reportError` call is in `GlobalErrorBoundary` and sends
  only the error type and component stack via `buildObserveError`, never the message or JS stack. If what Observe collects changes (check the
  `expo-observe` CHANGELOG on every upgrade), update the About screen, the README and
  `docs/store-privacy.md` together.
- **IFSC, MICR and SWIFT are strings** (TEXT columns, no numeric parsing) so leading zeroes are kept.
  IFSC lookup is an exact match after trimming and upper-casing input.
- **Missing values display as "Not listed".** Never invent a value or show a code as a bank name.
- **"Not found in this dataset" is not "closed".** Don't imply a branch is closed or suggest a
  successor code. Payment systems are "reported", not live availability.
- **Sub-member affiliations come only from the release's `sublet.json`**, never inferred from names.
- User data (saved branches, recents) stays on-device in `pocket-ifsc-user.db`.

## Stack and environment

- Expo SDK 58 (`expo ~58.1.3`), React Native 0.88, React 19.3, Expo Router (`src/app/`),
  TypeScript strict (`~6.0`), npm (not bun or yarn), `expo-sqlite`, NativeTabs plus `expo-symbols`.
- Node is pinned in `.nvmrc` (v26.15.0). In each new shell run:
  `export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"; nvm use`.
  **Never** run `nvm alias default` or otherwise change the machine-wide Node default.
- Add Expo or React Native packages with `npx expo install <pkg>`.

## Data pipeline

- The pinned Razorpay IFSC release (currently `v2.0.62`) is set in one place:
  `scripts/ifsc-source.json`. It holds the tag, URLs, RBI data date and SHA-256 checksums.
- `npm run data:build` downloads the pinned files, verifies the checksums and rebuilds
  `assets/data/ifsc.db` with `scripts/build-ifsc-db.mjs`. To move to a new release, update the pin and
  its checksums, rebuild, and run the tests.
- Release details (tag, source URL, RBI date) live in the DB `meta` table and appear on the About screen.

## Setup and checks

```bash
npm run setup     # pinned Node via nvm (this shell only), npm ci, bundled-DB check. Non-interactive.
npm run verify    # data:check, tsc --noEmit, expo lint, jest --ci, expo-doctor. Stops at first failure.
```

Run `npm run verify` before you finish; it must pass. Also run these when relevant:

```bash
npx expo export --output-dir /tmp/pocket-export   # confirm bundling, then delete the folder
npm run smoke:android      # if an Android emulator/device is available (after a release build)
```

Individual steps: `npm run typecheck`, `npm run lint`, `npm test`, `npm run data:check`,
`npx expo-doctor`. `expo-doctor` needs network access; if you're offline, run
`SKIP_DOCTOR=1 npm run verify` and say so in your change-log entry. Never drop a failing check silently.

`npm run data:check` reads `assets/data/ifsc.db` only — no network. It fails when the database is
missing or corrupt, when its `meta` rows disagree with `scripts/ifsc-source.json` or
`src/data/dataset-meta.ts`, or when the data breaks a hard rule (a code stored as a number, `''`
where a value should be `NULL`, an unusable full-text index).

Typecheck and an iOS launch do **not** catch Android-only render errors. Run `smoke:android` when
you touch navigation, native modules or icons. After adding or renaming routes, start the dev server
briefly (`npx expo start`) so typed routes regenerate before `tsc`.

## Coding style

Lint (`eslint-config-expo`) and `tsc` (strict) enforce part of this. Follow the rest by matching the
existing code.

**TypeScript**
- `strict` stays on. Don't use `any`, `@ts-ignore` or `@ts-expect-error`. Use `unknown` and narrow it.
  Use non-null `!` only where an earlier check guarantees the value.
- Use `type` aliases, not `interface`. Model outcomes as discriminated unions with a `kind` or
  `status` field (for example `searchIfsc` returns `found | not-found | invalid-format | incomplete |
  error`), and handle every case.
- Missing data is `null`, never `''`, `'NA'` or a made-up value. Convert it to "Not listed" only at
  display time, with `displayValue` / `NOT_LISTED` from `src/lib/ifsc.ts`.
- Codes (IFSC, MICR, SWIFT, phone) are always `string`. Never `Number()` or `parseInt` them.

**Files and folders**
- `src/app/`: routes only (Expo Router). Screens use a default export.
- `src/components/`: reusable UI. Shared primitives live in `src/components/ui.tsx` (`Screen`,
  `Button`, `Field`, `Detail`, `Note`, `useCopyFeedback`…).
- `src/hooks/`: React hooks, in files named `use-*.ts(x)`.
- `src/lib/`: pure logic and SQL. No React imports and no `expo-*` imports, except
  `bundled-database.ts`, which is the one native file-system adapter.
- `src/ads/`: everything to do with AdMob — config, the placement policy, the native adapter and
  the banner UI. Nothing outside this folder imports `react-native-google-mobile-ads`.
- `src/data/`: files generated by the importer (`dataset-meta.ts`). Don't edit by hand.
- `scripts/`: Node build and dev tooling (`.mjs`/`.sh`). It never ships in the app.
- Use kebab-case file names (`branch-format.ts`, `use-async.ts`), PascalCase components and
  camelCase functions. Constants are `UPPER_SNAKE_CASE` (`SEARCH_LIMIT`, `NOT_LISTED`).
- Prefer named exports. The only default exports are route screens.

**Imports**
- External packages come first, then a blank line, then internal imports through the `@/` alias
  (`@/lib/ifsc`, `@/assets/...`). Don't use deep `../../` paths.
- Use `import { type X }` for type-only imports.

**Components and hooks**
- Keep screens thin. They compose components and hooks; queries and formatting belong in `src/lib/`.
- Read async data with `useAsync(key, load)`. The `key` must encode every input to `load`.
- Use colours from `useTheme()` and fonts and spacing from `src/constants/theme.ts`. Don't add new
  hard-coded colours.

**Errors**
- Never turn a failed read into "not found" or "empty". Return or show an `error` outcome
  (see `searchIfsc`).
- Get the message with `err instanceof Error ? err.message : String(err)`. Don't swallow errors
  silently. If a fallback is deliberate (such as a missing meta row), comment why.

**Accessibility (required)**
- Every touchable has an `accessibilityRole` and, if its text isn't enough, an `accessibilityLabel`.
  Headings use `accessibilityRole="header"`.
- Confirm actions such as copy or save both visibly and with
  `AccessibilityInfo.announceForAccessibility`.
- Support font scaling. Don't set `allowFontScaling={false}`, a `maxFontSizeMultiplier`, a fixed
  height on text containers, or `numberOfLines` on values people need to read (codes, addresses).

**Comments**
- Comment only the *why*: constraints, data quirks, non-obvious decisions. Use a short `/** … */` on
  exported functions whose behaviour isn't clear from the name. Don't narrate the code.

## SOLID in this codebase

Apply these pragmatically, matching the existing structure. Don't add abstractions that have only
one possible implementation.

- **Single responsibility.** Each module does one job. `src/lib/ifsc.ts` normalizes, validates and
  looks up IFSCs. `branch-format.ts` formats them for display, sharing and dialling.
  `user-store.ts` handles saved branches and recents. `bundled-database.ts` only copies the bundled
  DB into place. The importer (`scripts/build-ifsc-db.mjs`) is the only code that knows the CSV
  layout.
- **Open/closed.** Add behaviour by adding cases or modules, not by editing callers. A new lookup
  outcome is a new union member that the compiler forces every `switch` to handle. A new payment
  system is a new entry in `PaymentFlag` (plus its importer column). `decodePaymentFlags` and the
  flag filters then work without changes to the query code.
- **Liskov substitution.** Anything typed `IfscDatabase` or `UserDatabase` must behave the same,
  whether it's `expo-sqlite` in the app or the `node:sqlite` adapters in `src/lib/test-support.ts`.
  Keep these types to the methods actually used, with the same semantics: `getFirstAsync` resolves
  to `null` when there's no row.
- **Interface segregation.** `IfscDatabase` (read-only: `getFirstAsync`, `getAllAsync`) and
  `UserDatabase` (`execAsync`, `runAsync`, `getAllAsync`) are separate and minimal. Directory code
  can't write, and nothing has to fake methods it doesn't use.
- **Dependency inversion.** Library functions take the database as a parameter
  (`findBranch(db, ifsc)`, `searchBranches(db, text)`). They never import `expo-sqlite`, so tests run
  them against fixtures and the real bundled DB in Node. Screens get the concrete DB from
  `useSQLiteContext()` and pass it in.

## Unit testing

- **Setup:** Jest with the `jest-expo` preset (`package.json` → `jest`). Tests are colocated as
  `src/lib/<module>.test.ts`. Shared helpers are in `src/lib/test-support.ts`:
  - `adapt` / `adaptUser` wrap `node:sqlite` as the app's DB types.
  - `BUNDLED_DB` is the real `assets/data/ifsc.db`.
  - `buildFixture` writes release files and runs the real importer on them.
- **What must be tested:**
  - Pure logic: normalization, validation, formatting, flag decoding.
  - Every query against the real bundled DB, with known IFSC, MICR and SWIFT values.
  - The importer, through `buildFixture`.
  - User-store behaviour and the data-version snapshot diff.
  - Every bug fix: add a test that fails without the fix.
  - New logic always comes with tests in the same change.
- **Fixtures:** build tiny CSVs inline using `CSV_HEADER`. Write codes exactly as text. For example,
  the importer test uses the row
  `Test Bank,TEST0000001,"MAIN, HQ",…,011002001,…` to prove that MICR `011002001` keeps its leading
  zero and that empty cells become `NULL`. Data-update tests build two versions with `buildFixture`
  (see `user-store.test.ts`: releases `'v1'` and `'v2'`); don't rely on a future public release. Always call the
  fixture's `cleanup()`, in `afterEach`.
- **No network** in tests: no `fetch` and no downloads. The importer reads local files (`--from`).
  Tests must pass in airplane mode.
- **Naming:** `describe` names the unit (`'validateIfsc (RBI format: …)'`). `it` states the behaviour
  as a sentence (`'reports a failed query as an error, never as not found'`). Use `it.each` for
  tables of inputs.
- **Assertions:** check observable results (returned outcomes, rows, display strings), not
  implementation details. Where a lib function produces user-facing text, assert the exact string
  (for example "Not listed").
- **Commands:** `npm test`, `npx jest src/lib/ifsc.test.ts`, `npx jest -t 'MICR'`. `npm run verify`
  runs the whole suite with `--ci`.
- UI isn't unit-tested yet. Cover Android rendering with `npm run smoke:android`.

## Running under any agent

`AGENTS.md` is read natively by Codex, Cursor, Windsurf/Devin, Zed and GitHub Copilot's coding agent.
For the others, thin pointer files load or reference this file and never copy its content:

| Agent | File |
|---|---|
| Claude Code | `CLAUDE.md` (imports `@AGENTS.md`) |
| GitHub Copilot (IDE) | `.github/copilot-instructions.md` |
| Gemini CLI | `GEMINI.md` (imports `@./AGENTS.md`) |
| Cursor | `.cursor/rules/agents.mdc` (`alwaysApply: true`) |
| Windsurf (legacy rules) | `.windsurfrules` |
| Aider | `.aider.conf.yml` (`read: AGENTS.md`) |

Rules for every agent:
- Run `npm run setup`, then `npm run verify`. Neither prompts for input or changes anything
  machine-wide.
- If a shell has no `node`, run `bash scripts/setup.sh`. It sources nvm itself and only installs the
  `.nvmrc` version, without making it the default.
- Don't run interactive commands (`npx expo start` without `CI=1`, `eas` login prompts,
  `npm init`). Pass `--yes`/`CI=1` where a tool might prompt.
- Without nvm, use a Node that matches `.nvmrc`. The scripts warn on a mismatch.

## Workflow

- Don't commit, push, create branches or open PRs unless the user asks.
- Add focused tests for behaviour you add or fix (see [Unit testing](#unit-testing)).
- Update `README.md` when features, data or commands change.

---

# General Expo guidance

This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
