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
