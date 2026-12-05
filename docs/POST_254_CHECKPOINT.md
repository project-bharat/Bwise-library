# Post-254 source checkpoint

Build 253 is the visual reference for the drawer. Build 254 is the last APK for this checkpoint. The changes below are on the integration branch for review before another APK is requested.

| Area | Source and verification |
| --- | --- |
| Drawer and reader summary | Restored the 253 menu styling with a header watermark. The footer stays at the bottom. Checked the last menu action against the footer at 568, 640, 740 and 844 CSS pixels high. The Books column is wider and reader actions use unboxed icons. The reader name is retained during PDF export. |
| ISBN and entry | Unified search, provider filters, pagination, aligned covers, edition details, optional fields and compact tags. Verified the result-to-form flow with sample provider data. A late English lookup preserved the selected Marathi language in the form, saved record, summary and reopened editor. |
| Storage and restore | Checked wishlist promotion of two same-title editions in different languages, empty fields, zero price, lending snapshots, and JSON and CSV restore. A ZIP containing one JSON or CSV backup feeds the existing preview and confirmation flow. |
| First launch and Premium | Language choices use the supplied monument SVGs. Permissions, illustrated tour and four quick-start actions are present. Premium uses the supplied badge and native Back. Quick-start Premium sign-in routes an active subscriber home and offers the upgrade prompt to a free user. Drive restore has its own destination. |
| Launcher and reminder | Three static shortcut targets were inspected in the generated manifest/resources. Simulated cold and warm shortcut events exercised the wishlist form, new book form and scanner callback. The recurring morning reminder uses the reading filter and checks notification permission. |
| Remaining screens | Source includes the framed native scanner with gallery and torch, reading history with localized genre chips, protected default and editable custom genres, the wishlist possession toggle and the status/journey bottom sheet with dated notes. |

## Device acceptance before release

1. Exercise all three launcher shortcuts from a closed app, from a running app with a dialog open, and from previously pinned shortcuts after upgrade.
2. Check the camera cutout, gallery decoding, torch, status-bar contrast and hardware Back in English and Marathi.
3. Verify morning reminder delivery, permission denial, tap-through and cancellation. Exercise Google sign-in, a licensed Play test purchase and restore, and Drive restore using a test account.
4. Upgrade with a backed-up test library, reopen user-entered values offline, and inspect the shared reader PDF on a phone.

Existing records that already say English require an authoritative backup or an explicit user correction to establish a different language.
