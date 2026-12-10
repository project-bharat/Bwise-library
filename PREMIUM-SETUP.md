# B-wise Library Premium setup

Premium uses the existing offline library snapshot. Manual CSV export and restore remain free. Premium backup uses the Google Drive `appDataFolder` for the account the user connects and keeps one copy of the library there. This is periodic backup with explicit restore, so it does not merge edits from multiple phones.

## Google Play Console

In the listing for `com.bharatrasve.bwiselibrary`, activate the following products and add a Play license tester:

| Product type | Product ID | Base plan | Intended India price |
| --- | --- | --- | --- |
| Auto-renewing subscription | `bwise_premium` | `monthly` | ₹29/month |
| Auto-renewing subscription | `bwise_premium` | `yearly` | ₹265/year |
| One-time non-consumable | `bwise_premium_lifetime` | — | ₹2,049 |

The paywall uses the current Google Play price for each available product. Purchase buttons require a returned offer. Test with a signing key and distribution track that the Play Console recognizes, using the account that owns the test purchase. Configure regional prices, the privacy policy, and listing disclosures in Play Console before release.

## Google OAuth

Enable Drive API in Google Cloud. Configure the OAuth consent screen and register an Android OAuth client for the package and the SHA-1 of the signing certificate used by the test or release build. Use the Play app signing certificate for Play-distributed builds. Add a web OAuth client in the same Cloud project for Credential Manager. The app requests only `https://www.googleapis.com/auth/drive.appdata` for Drive.

Set the repository Actions variable `GOOGLE_WEB_CLIENT_ID` to the web OAuth client ID. For a local build, pass `GOOGLE_WEB_CLIENT_ID` to `scripts/android-post-setup.py`, which writes the generated Android `default_web_client_id` string. If configuring the generated app by hand, set that string in `android/app/src/main/res/values/strings.xml`. A web client secret is unnecessary.

## Release checks

Use a Play-distributed test build to exercise purchase, cancellation, pending payment, acknowledgement, restore purchase after reinstall, subscription expiry, and the lifetime plan. Link a test Google account, verify manual and periodic backup, restore on a second phone using the same Play purchase and Drive account, then check the conflict message on the first phone. Test disconnecting, revoking Drive authorization, and opening the app offline. Check manual CSV backup with a free account.

## Internal test build

1. Set the repository Actions variable `GOOGLE_WEB_CLIENT_ID` to the Web application client ID. Use the Google Cloud project where Drive API is enabled and add your OAuth test accounts to the consent screen audience.
2. If the existing Play product IDs differ from the table, set the repository variables `PLAY_SUBSCRIPTION_ID`, `PLAY_MONTHLY_BASE_PLAN_ID`, `PLAY_YEARLY_BASE_PLAN_ID`, and `PLAY_LIFETIME_PRODUCT_ID`.
3. In the repository’s Actions secrets, add `PLAY_UPLOAD_KEYSTORE_BASE64` (the upload keystore encoded as Base64), `PLAY_UPLOAD_STORE_PASSWORD`, `PLAY_UPLOAD_KEY_PASSWORD`, and `PLAY_UPLOAD_KEY_ALIAS`. The upload key must match the certificate registered in Play Console. Share fingerprints, package name, product IDs, and the Web client ID with the implementer. Keep the upload key and passwords in the secret store.
4. Run **Build APK** with **Produce a signed AAB for Play internal testing only** enabled. Download the **Internal Play test AAB** and upload it to the Play Console internal test track for `com.bharatrasve.bwiselibrary`. Add testers to both the track and Play Console license testing and install through the opt-in link. Register the Play app-signing SHA-1 for the Android OAuth client.
5. Verify purchase and Drive backup with a licensed tester. Internal-test entitlement uses Play’s device query. Keep that AAB in the internal test track. A production release requires trusted purchase verification.

A normal APK build uses the same OAuth configuration but shows an internal-test diagnostic for Premium billing.
