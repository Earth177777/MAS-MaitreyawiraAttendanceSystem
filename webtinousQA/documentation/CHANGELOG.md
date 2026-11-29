# MAS Attendance: changelog

**Webtinous · by Continous Group**

## Unreleased

No version has been released. See the [verification report](../reports/foundation-verification.md) for limits.

### Added

- Check-in screen: Glance-style on-device face check-in (MediaPipe Face Landmarker + OpenCV Zoo SFace with rolling-window liveness), card tap, and manual entry with a card code and a reason; check-in and check-out.
- Today dashboard: check-in progress summary bar, interactive Needs-attention queue (`Not checked in`, `Late`, `Clock warnings`) with direct single/bulk `Set` edits, live recent check-in feed, clickable per-class breakdown filters, and same-day `.xlsx` export.
- Analytics panel (`/admin/{screen}/analytics`): KPI cards, daily stacked attendance trends, 15-min arrival congestion histogram, method share, class/person performance tables, and pure-Go 5-sheet `.xlsx` workbook export (`Summary`, `Daily Trends`, `Class Breakdown`, `People Performance`, `Attendance Log`).
- Attendance, People & Settings: attendance overrides with required reason and immutable history; `ID | Name | Class | Card code | Face` fields with direct inline Card code and 5-angle guided Face enrollment dialogs.
- Multiple labeled screen keys per group (`group_keys`): issue separate 6-digit password-app keys per admin/device without replacing existing ones, track last use, and revoke keys individually.
- Up to 10 idle banners per group, shown in turn.
- Admin navigation: sticky 80 px icon-only sidebar, inline `ScreenPicker` in the sticky top header, `/admin/{screen}/{panel}` routes, and `Institution` management page for whole admins.
- Custom UI controls (Tailwind CSS v4; no screen-reader or WCAG review yet): drop-downs, calendar, time and number pickers, search, confirm dialogs, form messages, tooltips, and light/dark themes.
- Hidden admin door: 8 taps on the 1:1 square MITC logo opens admin sign-in.
- Electron desktop shell with offline card taps marked "Not updated".
- Whole admin (3 sign-in fields) and screen admin (2 fields, one group, login by screen name).
- Co-branded MITC (`mitc-icon.png`) 404 page and footer crediting MITC alongside Webtinous as supervising collaborator.

### Added

- Desktop installers: `scripts/build-desktop.sh` builds unsigned `.dmg` (Apple silicon, Intel) and `.exe` (Windows x64). Installed apps read `settings.json` for the server address and full screen.
- `MAS_SECURE_COOKIES=1` for running behind an HTTPS proxy.
- Handover guides in `docs/`: getting started, how it works, database, desktop builds, running it for real.
- "About this system" in admin Settings: developed by MITC, co-developed with Webtinous · by Continous Group.

### Changed

- The admin footer says "Co-developed with Webtinous".
- `server create-user` makes whole admins only, and the sample data no longer makes an approver account.
- The records folder is now `webtinousQA`.
- A screen without uploaded banners shows built-in ones when idle: the point system (mps.maitreyawira.com), MITC and a test banner. It no longer keeps the clock while idle.
- The footer year is fixed at 2025.
- When the camera is only partly sure who someone is, it asks them to turn left, then right, before recording.
- Manual entry no longer needs an approver name or PIN, and approver accounts can no longer be made.
- A motivating line shows by the clock and changes after every check-in on that screen.
- The camera stays on while idle banners show; a face wakes the screen.
- The check-in screen shows the latest person's photo beside the clock, or "Photo not available".
- One all-in-one check-in scanner replaces the Face, Card and Manual tabs: face by itself, card at any time, manual entry last.
- Check-in screen: the scanner is on the left in a portrait shape, information and banners on the right, and everything fits without scrolling the page.
- Optional photo for each person, added on the Data page and shown on the check-in screen when they check in.

- The People page is now **Data**, and Analytics is now **Report** (old addresses still work).
- Report compares each headline number with the period before, lists who needs following up, and downloads its data as time-stamped CSV files, singly or in a ZIP.
- Long lists show a few rows and scroll inside their box; screen keys show 3. Previous and Next were removed.
- A **Back to kiosk** button in the admin top bar signs out and returns to check-in.

- Rebuilt the full web UI (Kiosk, Admin, Login/Connect, Dialogs, 404) in a clean utilitarian Tailwind v4 layout and standardized all brand marks to 1:1 `mitc-icon.png`.

### Fixed

- The first run on a fresh copy failed while fetching face models before the web packages were installed.
- The latest check-ins list was squeezed out of sight by the large photo and the new line; three rows show again at 1366 by 768.
- Face data is saved and used only with a recorded consent (who and when); older data without one shows "Needs consent" and is not used until it is recorded.
- Turning a person off deletes their face data, after a confirmation.
- No face data is sent to check-in computers while Face is off; a removed computer clears its saved copy.
- Defined missing tooltip text variable (`tip`) in `Analytics.jsx` `DailyChart`.
- Configured ephemeral desktop smoke test group checkout window (`23:59`) so offline card-tap verification runs deterministically at any time of day.

---

**Webtinous · by Continous Group**
