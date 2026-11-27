# AGENTS.md — Personal Books Library Manager (React + Capacitor, Android first)

Instructions for Codex and any AI agent working in this repo.
Goal: a polished, policy-compliant app that passes Google Play review, earns user trust and good ratings, and makes revenue through Google Play Billing.

Last reviewed: 28 Nov 2026. Google policies and library versions change often. **Before changing anything listed under "Verify first", check the official docs (developer.android.com, support.google.com/googleplay/android-developer) and do not rely on memory.**

---

## 0. Ground rules for agents

1. Make small, focused changes. One feature or fix per branch/PR.
2. Never commit secrets: keystores (`*.jks`, `*.keystore`), `keystore.properties`, `google-services.json` with private values, service-account JSON, `.env`. Keep them in `.gitignore` and CI secrets.
3. Never invent APIs, package versions, or Play Console settings. If unsure, say so and cite the doc to check.
4. Before declaring a task done, run: lint, type-check, unit tests, `npm run build`, `npx cap sync android`, and a debug build (`./gradlew assembleDebug`). Report the results honestly, including failures.
5. Do not remove or weaken existing tests, permissions checks, or error handling to make a build pass.
6. Ask the owner before: changing the package name, signing config, billing product IDs, privacy-related data collection, or adding any SDK that collects data.
7. Keep a `CHANGELOG.md` and bump `versionCode` (always increasing) and `versionName` for every build uploaded to Play.

---

## 1. Tech stack (do not swap without approval)

- React + TypeScript (strict mode), Vite
- Capacitor (latest stable major; keep all `@capacitor/*` packages on the same major)
- Styling: Tailwind CSS + accessible primitives (Radix / shadcn/ui); motion via Framer Motion
- State: Zustand; routing: React Router
- Local storage: SQLite via a maintained Capacitor SQLite plugin (offline-first)
- Auth: Google Sign-In via Credential Manager ("Sign in with Google"), not the legacy Google Sign-In client
- Sync/backend (if used): Firebase Auth + Firestore, or Supabase
- Billing: Google Play Billing (see section 4)
- Long lists: virtualized (TanStack Virtual)

---

## 2. Google Play technical requirements (Verify first)

As of the review date:

- **Target API:** new apps and updates must target **Android 16 (API 36)** or higher. Set `compileSdk`/`targetSdk` accordingly in `android/variables.gradle`. `minSdk` must be at least 23 (Billing 8.1+ needs it).
- **Billing Library:** version **8.0.0 or higher** is required to publish; **9.x** is the current major and is recommended. Version 7 and below are rejected. Confirm the version your billing plugin bundles with `./gradlew app:dependencies | grep -i billing`, and confirm the merged manifest contains `com.android.billingclient.version`.
- **Android 16 behavior changes:** edge-to-edge is enforced (handle safe-area insets with `env(safe-area-inset-*)` and Capacitor's SystemBars/status bar config), predictive back is on by default (handle the back button correctly in the WebView and router), and large screens (≥600dp) ignore orientation locks (the UI must be responsive, not portrait-only).
- **App bundle:** publish a signed `.aab`, never an APK. Use **Play App Signing**.
- **16 KB page size:** if any plugin ships native `.so` libraries, they must support 16 KB page alignment. Check the Play Console warnings and the pre-launch report.
- **Android developer verification / package name registration:** check Play Console and developer.android.com for current status and complete anything required for the account and package name.
- **Package name** is permanent. Choose once, never change.
- Do **not** load the app UI from a remote URL in the WebView. Bundle all web assets locally. Remote-URL "website wrapper" apps get rejected.
- WebView hardening: no `allowMixedContent`, no `webContentsDebuggingEnabled` in release, restrict `allowNavigation` to required hosts only, use HTTPS only (`cleartext` off).

---

## 3. Signing and builds

- Upload key: generate once, store the keystore and passwords in a password manager plus an offline backup. **Losing the upload key blocks updates.**
- Release builds are produced via `./gradlew bundleRelease` (or CI) with signing read from environment/`keystore.properties` (gitignored).
- Enable R8 minify and resource shrinking in release; add ProGuard keep rules for plugins that need them and test the release build, not just debug.
- Keep Play App Signing's SHA-1/SHA-256 (from Play Console → App integrity) documented in `docs/signing.md`. They are needed for Google Sign-In and any API restrictions.
- CI (GitHub Actions): lint → test → build web → `cap sync` → bundleRelease → upload artifact. Never print secrets in logs.

---

## 4. Play Billing (monetization)

Business model (owner decides; default proposal): **free core library features + one "Pro" unlock** (one-time purchase), optionally a subscription later. Keep the free tier genuinely useful so ratings stay high.

Implementation rules:

1. Use a Capacitor billing plugin that bundles Billing Library 8+ (prefer 9). Verify the plugin's last release date and open issues before adopting. Wrap it behind our own `BillingService` interface so the plugin can be swapped.
2. Product IDs live in one constants file; they must match Play Console exactly.
3. Flow: connect → query product details → show price from `ProductDetails` (never hardcode prices) → launch billing flow → handle result → **acknowledge (or consume) the purchase within 3 days** or Google refunds it automatically.
4. **Restore purchases** on app start and on a visible "Restore purchases" button (`queryPurchasesAsync`). A reinstall or new phone must unlock Pro without paying again.
5. Handle every state: `PENDING` (do not grant yet), `PURCHASED`, user cancelled, network error, item already owned, billing unavailable, service disconnected (retry with backoff).
6. Store entitlement locally and (if a backend exists) server-side. For stronger protection, verify purchase tokens with the Google Play Developer API from a backend; never put service-account credentials in the app.
7. Subscriptions only: show clear price, billing period, trial terms, and how to cancel before purchase; link to Play subscription management. Handle grace period, on-hold, and resubscribe states.
8. Use only Google Play Billing for digital goods and features inside the app. Do not add other payment links or methods for unlocking digital content.
9. Test with license testers and a signed build from an Internal testing track: buy, cancel, refund, restore, pending, reinstall.
10. Configure Real-time developer notifications later if a backend is added.

---

## 5. Google Sign-In and accounts

- Use Credential Manager–based sign-in. Create a **Web** OAuth client and an **Android** OAuth client. Register SHA-1 for the **debug key, upload key, and Play App Signing key**. A missing Play signing SHA-1 is the most common reason sign-in works in debug and fails in release.
- If Firebase is used, add the same SHA-1s in Firebase project settings and refresh `google-services.json`.
- Request only the scopes needed (email/profile). Do not request Drive, Contacts, or anything unrelated.
- Handle: sign-in cancelled, no Google account on device, offline, token expiry, sign-out, and switching accounts.
- The app should remain usable without an account where possible (local-only mode). Offer sign-in for backup/sync as a benefit.
- **Account deletion:** if users can create an account, the app must offer in-app account deletion **and** a public web URL for deletion requests (declared in Play Console). Deletion must remove account data (or clearly state what is retained and why).
- Never log tokens or emails.

---

## 6. Privacy, policy, and Play Console declarations

Keep `docs/play-store/` up to date with the exact answers below, and re-check them whenever SDKs or data collection change.

- **Privacy policy:** public HTTPS URL, linked in Play Console and inside the app (Settings → Privacy). It must name the developer, list data collected, purpose, retention, sharing, security, deletion method, and contact email. It must match reality.
- **Data safety form:** must match the app's actual behavior and every SDK's behavior (Firebase, analytics, crash reporting, billing). Typical for this app: account info (email, user ID), app activity/library data if synced, purchase history, diagnostics if crash reporting is on. Declare encryption in transit; declare deletion availability.
- **Content rating (IARC):** answer honestly. Books can include user-entered titles, so check the user-generated-content questions.
- **Target audience:** adults/general audience, **not designed for children**. Do not use child-directed wording, characters, or ads that would trigger Families policy.
- **Ads:** declare "no ads" unless ads are added (then review Ads policy).
- **App access:** if sign-in is needed to review, provide test credentials or confirm that core features work without sign-in.
- **Permissions:** request the minimum. Do not request storage, contacts, location, or camera unless a visible feature needs it (for example camera for barcode scan, with a rationale screen shown before the system prompt). Remove unused permissions from the merged manifest.
- Photos/files: prefer the system photo picker or Storage Access Framework over broad media permissions.
- Do not collect or transmit data not disclosed in the privacy policy. No hidden analytics.
- Required store assets: 512×512 icon, 1024×500 feature graphic, at least 4–8 real screenshots (phone), optionally 7-inch/10-inch tablet screenshots, short description (≤80 chars), full description (≤4000 chars). No misleading claims, no keyword stuffing, no fake review language, no competitor names.

---

## 7. Testing and release process

1. **Internal testing** (up to 100 testers, fast iteration; does not count toward the closed-testing requirement).
2. **Closed testing:** if the personal developer account was created after 13 Nov 2023, run a closed test with **at least 12 testers opted in continuously for 14 days** before applying for production access. Recruit 15–20 testers to absorb dropouts. Real testers who actually use the app and send feedback. Never use fake or bot testers, which risks policy action.
3. Review the **pre-launch report** in Play Console and fix crashes, ANRs, accessibility, and security findings.
4. Apply for production access; answer honestly about what was tested and what changed.
5. **Production:** staged rollout for updates (for example 10% → 50% → 100%), watching crash rate and reviews between steps. Halt the rollout on regressions.
6. Test matrix: at least Android 8–16 (minSdk to latest), small phone, large phone, tablet/foldable, light/dark theme, offline mode, low storage, slow network, fresh install, upgrade install, uninstall/reinstall.

---

## 8. Quality bar (what gets good reviews)

**Stability**
- Target crash-free sessions ≥ 99.5% and ANR rate far below Play's bad-behavior thresholds. Add crash reporting only if declared in Data safety.
- Never lose user data. Library data is the product. Use transactions, schema migrations with tests, and an export/backup feature (JSON/CSV).

**Performance**
- Cold start fast: lazy-load routes, keep the initial bundle small, show a native splash screen (Android 12+ splash API via `@capacitor/splash-screen`), no blank white WebView flash.
- Lists: virtualized, images lazy-loaded and cached, thumbnails downsized. Debounce search; index SQLite columns used in search/sort.
- Keep the APK/AAB small: remove unused dependencies and large assets.

**UX / UI**
- Consistent design system: spacing scale, typography scale, color tokens for light and dark, 48dp minimum touch targets, bottom navigation for primary sections.
- Native feel: haptics on key actions, correct back-button behavior, pull-to-refresh where useful, keyboard-aware forms, safe-area handling, no text selection/bounce where it feels web-like (`user-select`, `overscroll-behavior`).
- Empty states, loading skeletons, and clear error messages with a next step. No dead ends.
- Onboarding under 30 seconds; do not demand sign-in or payment before the user sees value.
- Core features users expect from a book manager: add by title/ISBN (barcode scan optional), reading status (to-read/reading/read), ratings, notes/quotes, shelves/tags, search/filter/sort, stats, import/export, backup/restore.
- Paywall: shown only at natural moments (not on first launch, not repeatedly interrupting). Clear benefit list, honest price, "Restore purchases" visible, and an easy close button.

**Accessibility**
- Content descriptions/ARIA labels, sufficient contrast (WCAG AA), supports font scaling up to 200% without clipping, works with TalkBack, never relies on color alone.

**Localization**
- Externalize all strings (i18n). Handle long strings and RTL layout readiness. Date/number formats follow locale. Consider Marathi/Hindi if the target audience includes them.

**Security**
- HTTPS only, validate all input, parameterized SQL, no secrets in the bundle, no sensitive data in logs or `localStorage` (use secure storage for tokens), Content-Security-Policy for the WebView, dependency audit (`npm audit`) in CI.

---

## 9. Growth and earnings (supporting tasks agents can help with)

- Store listing optimization: clear value in first lines, real screenshots with short captions, a localized listing, and a feature graphic. Update screenshots with each major release.
- In-app review prompt: use the Play In-App Review API after a positive moment (for example after the user finishes a book or 10+ sessions), never on launch and never right after an error. Do not gate or incentivize reviews.
- Feedback channel: in-app "Send feedback" (email link with app version, no sensitive data). Respond to Play reviews politely and promptly.
- Retention: reading goals, streaks, gentle opt-in reminders (Android 13+ notification permission requested with context), export/backup reminders.
- Monetization hygiene: track conversion with privacy-compliant, disclosed analytics only. Never use dark patterns, fake urgency, or hidden auto-renewing subscriptions.
- Plan the tax/payments profile: complete the Play Console merchant (payments) profile accurately and keep records of earnings for tax filing in the owner's jurisdiction.
- Keep shipping: fix top crash/review themes first, release small updates regularly, and keep dependencies and target SDK current to avoid deadline surprises.

---

## 10. Pre-release checklist (agents must verify each item and report)

**Build**
- [ ] `targetSdk` = 36+, `minSdk` ≥ 23, `versionCode` increased
- [ ] Billing Library ≥ 8 confirmed from dependency tree and merged manifest
- [ ] Release `.aab` built, signed with the upload key, R8 on, release build smoke-tested on a real device
- [ ] No debug flags, test endpoints, or console logging of PII in release
- [ ] Native libs support 16 KB page size (if present)
- [ ] Edge-to-edge and back gesture verified; tablet/large-screen layout verified

**Features**
- [ ] Google Sign-In works on a Play-signed build (all three SHA-1s registered)
- [ ] Purchase, restore, pending, cancel, refund tested with license testers; purchase acknowledged
- [ ] Account deletion works in-app and the web deletion URL is live
- [ ] Offline mode, export/import, and data migration tested

**Play Console**
- [ ] Store listing complete, assets uploaded, no policy-violating text
- [ ] Privacy policy URL live and accurate
- [ ] Data safety, content rating, target audience, ads, app access declarations match the code
- [ ] Payments/merchant profile complete; products created and active
- [ ] Pre-launch report reviewed; no critical issues
- [ ] Closed test requirement satisfied (if applicable); production access applied
- [ ] Staged rollout configured

**Definition of done for any PR:** code reviewed, tests green, no new permissions/SDKs without approval, docs/changelog updated, and the relevant checklist items above re-verified.
