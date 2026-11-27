# Project status after Build 213

**Report date:** 28 Nov 2026

**Repository:** `project-bharat/Bwise-library`

**Current branch:** `main`

**Current commit:** `bf807b94d759b42663cf258b0406500f5dd43e2d`

**Local/remote status:** The committed `main` branch matches `origin/main`. This report and two related documentation corrections are local and uncommitted. The separate untracked file `docs/instructions for devAGENTS.md` was left out of the earlier commit because it contains stale, generic project and Play-policy guidance.

## Executive summary

The current `main` branch is a local-first React/Capacitor library app with safer local backup and restore, reader progress goals and badges, updated supplied brand assets, and project documentation. Google sign-in has code in place but needs Firebase/OAuth configuration and device verification. Google Drive sync and Google Play billing are not implemented. There is no signed release App Bundle.

The web build and seven focused Node tests passed locally. The latest GitHub Actions run for current `main` (Build 216) failed during Android Java compilation: the workflow uses JDK 17, while the generated Capacitor Android code requests Java source level 21 (`invalid source release: 21`). Therefore the latest mainline change does **not** yet have a successful Android APK artifact.

## What “after Build 213” means

Build 213 is identifiable in GitHub Actions:

- [Build 213 workflow run](https://github.com/project-bharat/Bwise-library/actions/runs/45966018986) completed successfully and produced the artifact **“B-wise Library - Build 213 - Debug APK”** (about 9.1 MB).
- GitHub reported that artifact as unexpired, with an expiry date of 25 Feb 2027 at the time checked.
- Its branch was `codex/shelf-entry-and-brand`, at commit `84841fdedf035c1f87da4fa990e850d1ad1b5520` (“Retrieve missing covers on book details and distinguish catalog outages”).
- Build 213 was **not a build of `main`**. That feature branch and current `main` diverged at `dac92d290d0cc8e4448bd12167c1f554985deece` (`fix: repair translated JSX expressions`). The local `main` history does not descend from the Build 213 commit.

Consequently, this report treats “changes after Build 213” as the changes made on the local/main line after that shared base, rather than describing Build 213 as the direct parent of the current code. The ten commits unique to Build 213's branch included ISBN/catalog work, offline scanning and Shelf Check, Premium/Drive backup work, extra reading insights, filters, and localization. They were not merged into current `main`; their presence in the Build 213 APK does not mean they are present in today's mainline source. Reintegrating any of them requires a separate port and validation.

## Mainline changes since the shared base

Current `main` has three commits after the shared base:

1. `23a95a0` — added repository release and integration documentation.
2. `350a351` — added current project/agent guidance.
3. `bf807b9` — migrated the app to local-first behavior and added reader progress and brand assets.

### Application and data changes

- Removed the old Google Apps Script/Sheets bridge, bridge configuration and shim, and obsolete sync-settings UI. App operations now go through the local library API and on-device persistence.
- Kept the local library usable without a Google account. Added Firebase Google sign-in groundwork and an account UI; it remains configuration-dependent.
- Added schema/versioned local reading-completion metadata and an annual reading goal.
- Added a Progress screen with an editable annual goal (default 12; accepted range 1–5000), current-year dated completion counts, lifetime unique finished-book counts, and earned/locked badges at 1, 5, 10, 25, 50, 100, 250, and 500 books.
- Legacy books already marked finished count toward lifetime badges but are not given an invented completion date for the annual goal.
- Strengthened local persistence with a rolling backup, temporary-file write/replace handling, preservation of damaged data, recovery from a valid backup when possible, and explicit errors rather than silently replacing unreadable data with an empty library.
- Added full-backup validation and a record-count preview before restore; preserve the previous valid library before replacement.
- Corrected local-calendar date handling, retained the selected lent/event date, exposed configured rack locations in the relevant status flow, surfaced overdue loans, and corrected due/overdue reminder wording.
- Removed startup permission prompts and stopped adding `WRITE_CONTACTS`; permissions are deferred to feature use.

### Brand, build and project documentation

- Added the supplied 98-file brand kit (about 8.5 MB), including badge illustrations, logo variants, web assets, social graphics, Play listing artwork, and construction guidance.
- Regenerated app/web icon assets and updated the Android setup scripts to copy supplied Android launcher and splash artwork.
- Added an asset inventory and updated the architecture, data, migration, test, build/release, Drive, billing, and Play preparation docs.
- Corrected the release checklist to distinguish the installed purchase-plugin dependency from an implemented purchase flow.
- Added Node tests for backup parsing/validation, progress calculations, and localization-key parity; CI now runs `npm ci` and `npm test` before its build steps.
- Updated `AGENTS.md` and `AGENT_README.md` to reflect the new tests and progress/backup behavior.

### Deliberately not claimed as complete

- The Google sign-in implementation needs real Firebase and OAuth configuration and a successful web/native sign-in test.
- Drive sync has no implemented Drive authorization, appDataFolder operations, conflict merge, or Pro entitlement gate.
- The `@capgo/native-purchases` dependency is present, but there is no completed purchase UI/flow, restore/acknowledgement logic, entitlement system, product configuration, or trusted purchase-verification backend.
- No products or product IDs were created, and no Firebase/Play Console account configuration was performed.
- Current CI only intends to produce a debug APK; there is no protected signing setup or signed AAB workflow.

## Current verification and release state

| Check | Result | Meaning |
|---|---|---|
| `npm test` locally | Pass: 7 tests | Covers backup validation, progress rules, and translation-key parity; it does not exercise Android file APIs or a real device. |
| `npm run build` locally | Pass | Vite production web bundle builds and contains the milestone artwork. |
| Progress UI browser check | Pass | The screen, goal editor, and locked badge states rendered in the browser. |
| `git diff --check` | Pass | No whitespace errors in the committed change set. |
| GitHub Build 214 | Success | Earlier mainline documentation commit. |
| GitHub Build 215 | Success | Earlier mainline agent-guidance commit. |
| [GitHub Build 216](https://github.com/project-bharat/Bwise-library/actions/runs/46070994876) | **Failed** | Tests and web/native setup steps passed, but `:capacitor-android:compileDebugJavaWithJavac` failed with `invalid source release: 21`; APK packaging/upload steps were skipped. |
| Signed Android App Bundle / Play release | Not built | Signing and release workflow are not configured. |

Build 216 used the current main commit `bf807b9`. Its workflow currently configures Java 17; that is inconsistent with the generated Android compile requirement reported by Gradle. The immediate CI fix is to use a Java 21 toolchain, rerun the workflow, and inspect any subsequent native build errors. A successful web build is not evidence that the Android build or Play release is ready.

## Work still to do, in priority order

### 1. Restore a green Android CI build

**Action:** Update the Android workflow's Java toolchain from 17 to 21, then rerun the full workflow and confirm APK and ZIP artifacts are uploaded.

**Why:** Build 216 reached Java compilation and failed because source level 21 cannot be compiled by the configured Java 17 compiler. The most recent mainline build has no APK.

### 2. Install and exercise the Android debug build

**Action:** After CI succeeds, install that exact APK on a device and test startup, navigation, local persistence, backup/restore, permissions, notifications, and the Progress screen. Add focused native persistence/recovery tests where feasible.

**Why:** The local checks exercised browser storage and pure functions; they did not validate Capacitor Filesystem behavior or device permission flows.

### 3. Configure and verify Google sign-in

**Action:** The owner must configure the Firebase project, enable Google Auth, supply the listed web configuration and OAuth client ID through the supported environment variables, register the Android package/signing fingerprints, and test sign-in/sign-out on web and Android.

**Why:** The code intentionally fails closed or shows setup-needed state when configuration is absent. No credentials or Console settings were invented or changed.

### 4. Decide whether to port Build 213-only features

**Action:** Review the separate Build 213 branch and decide which ISBN scanning/catalog, offline queue, Shelf Check, Premium/Drive, reading-insight, filter, and localization work should be ported to current `main`. Port each feature against the current local-first data model with tests.

**Why:** Build 213 was built from a sibling feature branch and is not an ancestor of current `main`; directly assuming those features survived would be incorrect. Some involve data-model changes and network, camera, or payment behavior.

### 5. Implement Drive sync only after its prerequisites

**Action:** Implement separate Drive authorization for the narrow `appDataFolder` scope, durable two-way change tracking, conflict handling, deletion semantics, and Pro gating. Test offline, revoked-access, and expired-entitlement cases.

**Why:** Drive sync is currently a documented design, not an app capability. Firebase sign-in alone does not grant Drive authorization, and local data must remain authoritative and recoverable.

### 6. Implement and verify Play billing

**Action:** Owner creates the intended Play products and IDs; implement product lookup/prices, purchase, pending/cancel/refund handling, restore, acknowledgement, entitlement expiry, and trusted server-side token verification. Test with licensed users and an internal-track build.

**Why:** The dependency alone is not a purchase system. Product IDs and account access are owner-controlled, and client-only purchase callbacks are not a safe entitlement authority.

### 7. Prepare a real Play release

**Action:** Configure protected signing outside Git, build and test a signed AAB, inspect the generated target SDK/merged manifest/dependencies, and complete current Play Console listing, privacy, Data safety, content rating, app access, and testing requirements.

**Why:** The repository currently targets a debug APK workflow only. A successful debug build would still not satisfy signing, policy, account, or release-track requirements. Policy and account-specific requirements must be checked at release time.

### 8. Continue product correctness and UX work

**Action:** Prioritize a stable loan ledger/person IDs, ISBN and author tools if wanted, full status-code/localization migration, remaining English literals, accessible text/table layouts, and remaining backup/device acceptance cases. Resolve product decisions such as default loan period/due-date rules before encoding them.

**Why:** These items are identified as follow-up work in the study notes; they require product decisions or separate migrations and were not part of this progress-and-branding change.

## Bottom line

Current `main` is pushed and synchronized, and its web app and focused tests pass. It is suitable for continued development and browser review, but it is **not yet validated as an installable Android build**, and it is **not release-ready for Google Play**. The first concrete blocker is the CI Java 17/21 mismatch. After that, native testing and owner-controlled Firebase, Drive, billing, signing, privacy, and Console work remain.
