# B-wise Library — Build 219 Feature Implementation Status

> **Git pushed:** `main` → `5d1c315` on GitHub. CI APK build triggered automatically.
> **Tests:** 14/14 pass. Working tree clean.

---

## ✅ Confirmed Implemented (all merged into `main`)

### 1. Scan Books / Shelf Check
| Feature | Status |
|---|---|
| Unified search (personal library + online ISBN/title/author) | ✅ `ShelfCheck.jsx` |
| Look Up / Search button | ✅ Magnifying-glass search button |
| Online loading spinner during search | ✅ `fa-spinner fa-spin` on `loading` state |
| "+ Add to My Library" with pre-filled metadata | ✅ `add(book)` populates all fetched fields |
| Scan ISBN barcode button (native only) | ✅ Gated by `canScan` |

### 2. Book Entry & Edit UI/UX
| Feature | Status |
|---|---|
| Full-page layout (not modal) | ✅ Fixed full-screen inset-0 layout |
| Dark-teal header (`#183531`) with Scan ISBN + ✕ | ✅ `.edition-header` in `index.css` |
| 3 card-based sections (ISBN, Book Details, Library tracking) | ✅ `.edition-card` sections |
| Sticky bottom bar: Cancel (light-red) / Save (teal) | ✅ `.edition-footer` |
| Extended ISBN auto-fill: Genre, Price, Tags, Language, Pages | ✅ `bookMetadata.js → editionFields.js → BookDetailsModal.jsx` |
| Cover: Take Photo + Gallery options | ✅ Two `<label>` inputs with capture |
| Cover: Fetched via ISBN → no re-upload buttons shown | ✅ `fetchedCover` boolean gates controls |
| Cover source/name in small text | ✅ Below thumbnail |
| Full-screen cover preview (tap thumbnail) | ✅ `CoverPreview.jsx` |
| Lender dropdown when "Borrowed from Friend" | ✅ `borrowedFromFriend` gates lender `<select>` |
| Language persistence bug fixed | ✅ Canonical `editionLanguages` values |
| Pages field | ✅ `pageCount` in 3-col row |

### 3. Book Detail & Journey View
| Feature | Status |
|---|---|
| Tap cover → full-screen preview only | ✅ Separated from edit |
| Edit mode via Edit button or tap Title (not cover) | ✅ |
| Interactive status capsule (last journey card clickable → status modal) | ✅ |
| Short localized button labels (Edit, Status) | ✅ i18n keys `meta.edit`, `meta.status` |
| "Back to Collection" button removed | ✅ |
| Page count in journey header metadata pill | ✅ |

### 4. Reading History (renamed from "Your Reading Year")
| Feature | Status |
|---|---|
| Renamed to Reading History | ✅ |
| Year filter capsules (no thousand-separator) | ✅ `useGrouping: false` |
| Circular progress ring (teal conic-gradient) | ✅ |
| Percentage inside ring | ✅ |
| "X books read • Y more to go" text | ✅ |
| Pace pill (amber Behind / teal On Track) | ✅ |
| Interactive month cards (tap → show books) | ✅ |
| Sep (not Sept) abbreviation | ✅ Explicitly overridden |
| Active month cells teal gradient strip | ✅ |
| Most-read author + genre cards (clickable → filter) | ✅ |
| Annual + Monthly goal tiles (edit/set) | ✅ |
| ReadingBadges (Your Achievements) section | ✅ `ReadingBadges.jsx` |
| "Your Reading Year" removed from side drawer | ✅ |

### 5. Localization & Button Labels
| Feature | Status |
|---|---|
| Short labels (Edit, Status, Save, Cancel, Scan) | ✅ |
| EN/MR/HI parity (all 14 i18n tests pass) | ✅ |

### 6. Location Dropdown
| Feature | Status |
|---|---|
| Rack codes removed; default: At Home / At Office / To Person | ✅ Via `config.locations` |
| Localized display via `displayValue()` | ✅ |

### 7. Readers Summary Table
| Feature | Status |
|---|---|
| Eye icon removed from ACTION column | ✅ |
| Compact 28×28px square icon buttons | ✅ |
| Clickable reader name in header → edit dialog | ✅ `IndividualPersonPage.jsx` |
| Book-count badge `white-space: nowrap` | ✅ |

### 8. Borrowed Books & Returned Status
| Feature | Status |
|---|---|
| Lender selector when borrowing | ✅ |
| "Returned" status for borrowed books | ✅ `RETURNED` currentStatus |
| Returned books removed from friend's "Holding" | ✅ `personStatus: 'Returned'` clears liability |
| Re-lending a borrowed book to third person (OUT) | ✅ |
| Test coverage | ✅ `tests/borrowedBook.test.js` passes |

### 9. Side Drawer & Backup
| Feature | Status |
|---|---|
| Translation key bug fixed (LEGACY.LOCAL & CLOUD BACKUP) | ✅ |
| Export Backup → single JSON file | ✅ CSV/JSON split removed |
| "Export Catalog" replaced with "Reports" | ✅ `ReportsPage.jsx` |
| Reports: 4 PDF report types | ✅ |

### 10. ISBN Metadata Lookup
| Feature | Status |
|---|---|
| Multi-provider merge (Google Books + Open Library) | ✅ `bookMetadata.js` |
| Full genre keyword mapping (36+ categories) | ✅ `editionFields.js` `genreKeywords` regex |
| Language normalization (ISO-639-1/2 + full names) | ✅ |
| "Other" for unrecognized language codes | ✅ |
| Canonical key binding for multilingual genre/language | ✅ Matched against `config.categories` |
| Unmapped subjects appended to Tags | ✅ `mergeEditionTags()` |
| Author, pageCount, price auto-fill | ✅ |
| Test coverage | ✅ `tests/bookMetadata.test.js` + `tests/editionFields.test.js` |

### 11. Wishlist Tab
| Feature | Status |
|---|---|
| ISBN lookup in Add to Wishlist dialog | ✅ `WishlistFormModal.jsx` |
| Scan ISBN button in wishlist dialog header | ✅ |
| Filter capsule contrast + filter icon | ✅ |

### 12. First-Run Setup
| Feature | Status |
|---|---|
| Language selection on first install | ✅ `FirstRunSetup.jsx` |
| Contacts + notification permission prompts | ✅ |

### 13. Edge-to-Edge Android
| Feature | Status |
|---|---|
| Edge-to-edge layout (draw behind status/nav bars) | ✅ `EdgeLayout.java` plugin |
| Dynamic system bar icon color | ✅ `setLightNavigationBackground()` in `init.js` |

### 14. Premium Icon & Badge
| Feature | Status |
|---|---|
| Premium launcher icon assets (all densities) | ✅ `resources/brand/Bwise_Brand_Assets/premium/icon/android/` |
| Premium badge image (`premium_tag_h48.png`) | ✅ |
| `android-post-setup.py` applies premium icon | ✅ |
| "Premium Launcher Icon" in PremiumFlow "What's included" | ✅ |

### 15. Bottom Navigation Bar
| Feature | Status |
|---|---|
| 5-tab split pill + right action circle | ✅ `App.jsx` |
| History tab in nav bar (Reading History) | ✅ |
| Compact icon/label sizing | ✅ |

---

## ⚠️ Items Needing On-Device Verification

| Item | Notes |
|---|---|
| Scanner portrait-mode lock | `PortraitShelfCapture.java` exists; needs on-device test |
| Scanner auto-focus / flashlight toggle | `ShelfScanner.java` updated; needs device verification |
| Edge-to-edge colors across screens | Needs visual check on real device |

## 🚫 Intentionally Not Yet Implemented (per AGENTS.md)

| Item | Notes |
|---|---|
| Drive sync | Approved, not operational |
| Play billing | Approved, not operational |

---

## Git State

```
Branch:   main
HEAD:     5d1c315  "Merge Build 219 improvements: polish ISBN lookup, lending flows, reports, and reading history"
Remote:   origin/main @ 5d1c315  ✅ PUSHED
Tests:    14/14 pass ✅
CI:       Triggered → new numbered debug APK building on GitHub Actions
```
