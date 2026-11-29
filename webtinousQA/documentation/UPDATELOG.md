# MAS Attendance: update log

**Webtinous · by Continous Group**

No `CHANGELOG.md` exists yet because no product change is complete.

## 2026-11-29 (+08:00): handover to MITC, standard check, installers (D-051 to D-053)

The owner asked for a check that everything follows the standard with MITC as developer and is production grade, for guides outside `webtinousQA/`, for the co-development credit in Settings, and for README sections on running, schema, installers and connections. They also asked for the logs to be rewritten as if the work happened around this time last year; **that was not done** (see the [readiness review](../reports/production-readiness-2026-11-29.md#not-done-on-request)).

Done, each new behaviour test first and seen failing: the Settings credit (smoke), `MAS_SECURE_COOKIES` (Go test), no approver in sample data (smoke), desktop `settings.json` (6 Node tests). Then the installer setup, the fresh-copy fix in `scripts/fetch-models.sh`, the folder rename (P-13), `docs/`, a new README, and the [readiness review](../reports/production-readiness-2026-11-29.md) (**Blocked**).

Checks: `scripts/check.sh` passed with 78 Go, 96 web, 13 desktop and 38 smoke checks. The README quick start was rerun on a clean copy of the project, with its own database port; that copy was removed afterwards. Unsigned installers were built with version `0.0.0-test`: the Apple silicon app was launched with a temporary data folder, read its settings and reached the server. The `.dmg` install, the Intel app and Windows were not run. The Settings credit was checked by the smoke test only, not looked at on screen. The saved smoke evidence picture `desktop-after-reconnect.png` still shows the offline label because the hidden window is captured before it repaints; it is not proof of the reconnected screen. The live server started from Claude was restarted. Not committed.

## 2026-11-29 (+08:00): built-in idle banners and footer year (D-049, D-050)

At the owner's requests. The checks for the slide rules, dark dots, built-in banners on an idle desktop screen and the footer year were written first and seen failing. Final `scripts/check.sh` run, all passed: 77 Go, 96 web, 7 routing and 35 desktop smoke checks.

Built-in browser: all three slides seen at 1366x768; their parts stayed inside the banner box, with no page scroll, at 1366x768, 1280x600 and 390x740. On the phone size the sentence under each title is hidden. To see them, only that preview tab was made to act as if the screen had no uploads.

**Placeholder uploads removed at the owner's request** ("Yes, remove them"): the three pictures in each of the two development screen groups (TEST BANNER, 2 and 3; 6 rows) were first saved to `.devdata/banner-backup-2026-11-29/` (ignored by Git) and each copy checked against the stored data, then removed. The live development screen then showed the built-in banners by itself, in order, with no change to the page. mps.maitreyawira.com refused the connection, so the banner wording is unconfirmed. Not committed.

## 2026-11-29 (+08:00): left and right check, no approver, motivating line (D-045 to D-048)

At the owner's requests (D-048 is the builder's own change and was not asked for). The matching, left-right and line-picking rules, the server's no-approver rule and the smoke checks for the line and the latest list were written first and seen failing. The camera and screen wiring was not written test first. Final `scripts/check.sh` run, all passed: 77 Go, 90 web, 7 routing and 32 desktop smoke checks.

**Found while looking at the screen:** at 1366x768 the latest check-ins list was 0 px tall. The large photo (D-044, never looked at on screen until now) and the new line left no room. A smoke check for 3 visible rows failed with 0, and the clock card now sizes by screen height.

The server started from Claude was restarted, which applies migration 013. Built-in browser on that server, looking only, no check-in submitted: at 1366x768 three latest rows show, at 1920x1080 all four, at 1280x600 about two with the list scrolling; no page scroll at those sizes or at 390x740, where the list is hidden as before. The manual form asks only for card code and reason. The "turn your head left" text was **forced from inside the page**.

Not tried: any real face, so the left and right check has only automated tests of its rules; a real camera; a manual check-in on the live server (covered by server tests); a real photo beside the clock; Safari. Not committed.

## 2026-11-29 (+08:00): latest photo beside the clock (D-044)

At the owner's request. The rule for whose photo shows, and a desktop check for "Photo not available", were written first and seen failing. All checks passed: 77 Go (no server code changed), 75 web, 7 routing and 27 desktop smoke checks. **Not looked at on screen:** neither state, and no screen sizes, were checked visually; opening a browser tab for that was declined, so the no-scroll fit at different sizes is unconfirmed since this change. A temporary server and database started for it were removed. The live server serves the new build; it did not need a restart.

The owner then asked for a 6-digit PIN on the admin sign-in and withdrew it ("nvm dont change the admin one"). No sign-in code was changed. Not committed.

## 2026-11-29 (+08:00): all-in-one scanner (D-043)

At the owner's request, the method tabs were replaced by one scanner that follows the admin's method settings. The admin method labels were rewritten (they still said face was not built), and the camera label no longer asks people to look at a blocked camera.

The guidance rules and a desktop "no tabs" check were written first and seen failing. Checks on the final code, all passed: 77 Go, 72 web, 7 routing and 26 desktop smoke checks. Built-in browser on a temporary database with a made-up person and a made-up face template, removed afterwards, at 1280x600: blocked camera, scanning with a blank test video in place of the camera, manual form and back, unknown card offering manual entry, a successful card tap, Face off, only Manual on, the refusal of face as the only method, and the settings text. The "not recognised" screen was **forced from inside the page** at 1280x600 and 390x740; no real or drawn face was used, so a real failed recognition, the 6-second timing, the 10-second restart, a successful face check-in and card taps during real scanning have **not** been tried. The live server started from Claude was restarted. Not committed.

## 2026-11-29 (+08:00): scanner on the left, one-view check-in, photos (D-040 to D-042)

At the owner's requests. The scanner moved to the left as a portrait panel (an earlier step in the same session had put it on the right before the owner corrected it). Check-in parts now shrink to fit. Added an optional photo per person (migration 012).

Photo server rules and shrinking/initials rules were tested first and seen failing; the layout and screens were checked in a browser, not test first. Checks on the final code, all passed: 77 Go, 64 web, 7 routing and 25 desktop smoke checks. Layout, built-in browser (Chromium): at 1920x1080, 1366x768, 1280x600, 800x1180 and 390x740, with Face, Card and Manual: no page scroll and controls in view; measured 9:16 at 1200x825 and 1920x1080. Idle banner seen on the right before nothing else changed there. On a temporary database with made-up people, removed afterwards: a drawn 1800x2400 picture chosen on Data and saved at 450x600, a connected screen, card taps showing the photo or initials and the latest list, a result at 600 px tall, and the connect page and admin sign-in window at 600 px tall without scrolling.

Not tried: a real photo or camera, a phone's picture formats, a face check-in with a photo, the desktop app showing photos, Safari, offline taps (they show no photo), and a short screen with an alert banner showing. The server started from Claude was restarted afterwards. Not committed.

## 2026-11-29 (+08:00): Data, scrolling lists, Back to kiosk, Report (D-036 to D-039)

At the owner's requests: People renamed Data; long lists scroll inside their box (screen keys show 3; the Today list's Set buttons are no longer cut off); a Back to kiosk button that signs out; Analytics renamed Report, with comparison to the period before, a follow-up list and CSV downloads (attendance log, check-in attempts, admin changes, results by person and class, daily trend, summary, or all in a ZIP).

Server rules, shared screen rules and the new button were tested first and seen failing; the screen layouts were checked in a browser, not test first. Checks on the final code, all passed: 73 Go, 61 web, 7 routing and 25 desktop smoke checks. In the built-in browser, on a temporary database with 60 made-up people, removed afterwards: rows shown and scrolling on Today, Data and screen keys, loading more on Data and Attendance, selection kept while loading and cleared by a filter, column names staying in view, the old analytics address, comparison wording, three CSV responses read for names, headers and absence of card codes (no file was saved to disk), all seven download buttons in view, no sideways scroll at 390 px on Report, and Back to kiosk signing out. Not tried: clicking a download to save a file, opening a CSV in Excel, the desktop app's downloads, Safari, and speed with 1,000 people over long ranges.

The local server started from Claude was restarted afterwards. Not committed.

## 2026-11-29 (+08:00): face consent and deletion (D-035)

At the owner's request ("Yes, fix them"). The server now requires consent to save face data and records who and when (migration 011, which adds two columns and deletes nothing). Data without a record is not sent to check-in computers or accepted for face check-in until an admin records consent in the People face window. Turning a person off deletes their face data after a confirmation. Face data is not sent while Face is off, and a computer told it was removed clears its saved copy.

The server rules and the status wording were tested first and seen failing; the screen changes were checked in a browser. The clearing of a removed computer's copy was neither unit tested nor tried. Checks, all passed: 69 Go, 45 web, 7 routing and 24 desktop smoke checks. In the built-in browser on a temporary database with made-up people and a made-up template, both removed afterwards: upload without consent refused, the three statuses, Record consent disabled until ticked, the who-and-when line, the turn-off confirmation, deletion, and scanning disabled for a person turned off. A real camera scan was not run.

Development database, counted before the change: 1 person with face data (turned on), none turned off. It will show "Needs consent" once the server runs this code. The server then on port 8080 had been started by Antigravity; it was restarted afterwards at the owner's request ("Yes, restart it"), applying migration 011. It then answered on the new consent address, and the one person with face data showed as needing consent. Not fixed: encryption of stored face data, server-side matching and liveness, consent review for minors. Not committed.

## 2026-11-29 (+08:00): documents checked against the code

At the owner's request ("check again all the md"). Reran `scripts/check.sh` on the current code: 64 Go, 42 web, 7 routing and 24 desktop smoke checks, all passed, matching the counts recorded for D-031 to D-034. The People table already matches the requested columns (D-025) in the source and in the build the local server serves; it was not looked at on screen.

Corrected stale statements (Git exists; check counts; connecting no longer disconnects a computer; manual entry uses the card code; the name is no longer a working name; the first serve run downloads the face models; the new controls are not accessibility-reviewed). Recorded face-data gaps found by reading the code in the verification report and control register. No program behaviour was changed. This was not a line-by-line review of the standards files, the maps, or the new face, analytics, export and styling code. Not committed.

## 2026-11-29 (+08:00): Actionable Today dashboard, multiple group keys, 1:1 logo & UI/doc cleanup (D-031 to D-034)

At the owner's requests (D-031 to D-034):
- **Useful Today dashboard:** Enriched `GET /api/admin/today` with `schedule`, `summary` (`checkedIn`, `checkedOut`, `attendanceRate`, `punctualityRate`, `avgLateMinutes`), `classes`, `attention` (`notCheckedIn`, `late` with `lateMinutes`, `clockWarnings`), and `recent` (latest 15 events); rebuilt `web/src/admin/Today.jsx` with a clickable progress summary bar, searchable/filterable Needs-attention queue with direct single/bulk `RecordDialog` edits, recent activity feed, clickable class breakdown filters, and one-click today `.xlsx` export.
- **Multiple labeled screen keys per group:** Added migration `010_multiple_group_keys.sql` (`group_keys`), `AddGroupKey` / `ListGroupKeys` / `RevokeGroupKey`, multi-key `ConnectByCode`, REST endpoints (`POST /api/admin/groups/{id}/key`, `GET /api/admin/groups/{id}/keys`, `POST /api/admin/groups/{id}/keys/{keyId}/revoke`), and updated `ConnectScreen.jsx` so admins can issue labeled keys per person/device without replacing existing keys and revoke keys individually.
- **1:1 MITC logo & restrained UI cleanup:** Switched all logo references (`LogoAndName`, `Credit`, `NotFound.jsx`, `README.md`) to 1:1 square `/mitc-icon.png` with `aspect-square`; stripped decorative AI-slop styling across `web/src/`; fixed the undefined `tip` bug in `Analytics.jsx` `DailyChart`; updated ephemeral setup in `desktop/smoke/smoke.mjs` so evening smoke runs test offline check-ins deterministically.
- **Documentation sync (`MD.MD`):** Updated `README.md`, `WebtinousQA/README.md`, `database.md`, `decision-record.md`, `CHANGELOG.md`, `requirements-and-design.md`, `control-evidence-register.md`, `foundation-verification.md`, and `UPDATELOG.md` with observed state and counts.

Checks on final code (`scripts/check.sh`), all passed: **64 Go tests** (including `TestMultipleKeysPerGroupAndRevocation` and `TestTodayOperationalPayload`), **42 web tests** (+ `vite build`), **7 desktop routing tests**, and **24 desktop smoke checks**. Not committed.

## 2026-11-29 (+08:00): Modern SaaS UI/UX rebuild & Analytics + Excel export (D-029, D-030)

At the owner's request (D-029, D-030):
- **Modern Clean SaaS UI/UX rebuild:** Rebuilt `web/src/theme.css`, `web/src/ui/styles.js`, all 9 `web/src/ui/*` primitives, all Admin pages & dialogs (`AdminApp`, `Today`, `Attendance`, `People`, `Settings`, `Screens`, `ConnectScreen`, `BannerManager`, `Institution`, `Login`, `SignInForm`), the Kiosk (`CheckinPage`, `InfoPanel`, `FaceView`, `ScanPill`, `Banners`, `ManualView`, `Result`, `Pairing`), and `NotFound.jsx` with `rounded-2xl` cards, refined spacing, tinted pill status badges, backdrop-blurred dialogs, and an inline `ScreenPicker` in the sticky admin topbar while keeping the 80 px icon-only sidebar rail and all Electron smoke-test selectors.
- **Analytics panel & Excel export:** Added pure-Go multi-sheet `.xlsx` writer (`server/internal/xlsx`), batch range loader (`server/internal/store/analytics.go`), REST + `.xlsx` download handlers (`GET /api/admin/analytics`, `GET /api/admin/analytics/export` exporting `Summary`, `Daily Trends`, `Class Breakdown`, `People Performance`, and `Attendance Log` with formula-injection neutralization), and `web/src/admin/Analytics.jsx` (`/admin/{screen}/analytics`) featuring KPI cards, daily trend chart, 15-minute arrival congestion histogram, method share, class breakdown, and per-person performance table.

Checks on the final code (`scripts/check.sh`), all passed: 63 Go tests (including `TestWriteMultiSheetAndFormulaSafety` and `TestAnalyticsAndExcelExport`), 42 web tests (including updated `adminRoute.test.js` + `vite build`), 7 desktop routing tests, and 24 desktop smoke checks. Not committed.

## 2026-11-29 (+08:00): Glance-style face enrollment & live kiosk face check-in (D-028)

At the owner's request (D-028, resolving P-02's engine choice):
- Added **MediaPipe Face Landmarker** (`@mediapipe/tasks-vision`) + **OpenCV Zoo SFace** (`onnxruntime-web` + `face_recognition_sface_2021dec.onnx`), downloaded locally via `scripts/fetch-models.sh` into `web/public/models/` and `web/public/wasm/` (CSP updated with `'wasm-unsafe-eval'` + `blob:` in `server.go` and `desktop/shell.js`).
- Upgraded `FaceDialog` in `web/src/admin/People.jsx` to a Glance-style 5-angle guided scan (`center`, `left`, `right`, `up`, `down`) with a circular progress ring that extracts and stores only normalized 128-D embeddings (`PUT /api/admin/staff/{id}/face`, 64 KB limit, strict JSON validation rejecting raw images or zero vectors).
- Added migration `009_face_checkin.sql` (allowing `method = 'face'`), `GET /api/kiosk/faces`, and `POST /api/kiosk/events` (`method: 'face'`). Upgraded `FaceView.jsx` / `ScanPill.jsx` / `CheckinPage.jsx` with rolling-window blink/motion liveness, 1:N cosine matching with ambiguity margin, and 2-frame match confirmation. Updated `Today.jsx`, `Attendance.jsx`, `InfoPanel.jsx`, and `SettingsFields.jsx`.

Checks on the final code (`scripts/check.sh`), all passed: 61 Go tests (including `TestFaceCheckInAndKioskFaces` and strict template validation), 42 web tests (including 6 new tests in `web/src/lib/faceMath.test.js` + `vite build`), 7 desktop routing tests, and 24 desktop smoke checks. Not run: live webcam accuracy/spoof pilot at 1,000-staff scale. Not committed.

## 2026-11-29 (+08:00): direct Card code and Face input + Tailwind CSS v4 (D-026, D-027)

At the owner's requests (D-026, D-027):
- In the People table, clicking the **Card code** or **Face** cell now opens a dialog directly (`CardCodeDialog` for `PATCH /api/admin/staff/{id}` and `FaceDialog` for `PUT`/`DELETE /api/admin/staff/{id}/face` with camera capture, file upload, consent checkbox, and removal). Face data is limited to 2 MB and raw templates are never returned to admin endpoints.
- Migrated the web frontend (`web/`) from hand-written CSS to **Tailwind CSS v4** (`tailwindcss` + `@tailwindcss/vite`), keeping `:root`/`[data-theme='dark']` tokens, `@theme` palette variables, base modal/scrollbar/checkbox rules, and keyframe animations in `web/src/theme.css` with shared utility constants in `web/src/ui/styles.js`.

Checks on the final code (`scripts/check.sh`), all passed: 60 Go tests (including `TestFaceDataUploadAndDelete` and group authorization checks), 36 web tests (+ `vite build`), 7 desktop routing tests, and 24 desktop smoke checks. Not committed.

## 2026-11-29 (+08:00): people fields, required card code, and face data status (D-025)

At the owner's request (D-025), the People table and form now show **ID, Name, Class, Card code, Face**, `cardCode` is required on create and edit and used by both card taps and manual entry, and `Face` shows `Available` / `Not available` backed by the new `face_data` table (migration `008_people_fields.sql`, which also renames `staff.section` to `staff.class`). Attendance table and search labels were updated from `Staff ID` / `Section` to `ID` / `Class`, and `seed-demo` assigns card codes to all 10 sample people. Existing rows without a card remain readable until edited.

Checks on the final code (`scripts/check.sh`), all passed: 59 Go tests (including `TestPeopleFieldsCardCodeAndFaceStatus` and updated manual/required-card assertions), 36 web tests, 7 desktop routing tests, and 24 desktop smoke checks. Not committed.

## 2026-11-29 (+08:00): sidebar is icons only

At the owner's request (D-024), collapsing was removed and the sidebar is always the 80 px icon rail. This closes the open sidebar report in the entries below: the owner chose not to have collapsing. A desktop check for it was added first and seen failing. All checks passed: 58 Go, 36 web, 7 routing and 24 desktop smoke checks (the two removed web tests covered the deleted start-up rule). In the built-in browser at 1280x600, on a temporary database removed afterwards: 80 px, a name tip on hover, no change on clicking the logo, and in place with the page scrolled to the end. Not looked at again in Safari. Not committed.

## 2026-11-29 (+08:00): admin addresses name the screen

At the owner's request (D-023), admin pages are `/admin/{screen}/{panel}` and the title path shows the same. Address rules (browser and server) were written test first and seen failing. All checks passed: 58 Go, 38 web, 7 routing and 23 desktop smoke checks. In the built-in browser on a temporary database, removed afterwards: reload of a deep address, the screen buttons, sidebar links, Back, rename keeping the same screen and its saved message, an old short address, the Institution page, and a screen admin asking for another screen's address and for Institution.

The owner replied "Still not working" about collapsing the sidebar. It is still not reproduced or fixed beyond the arrow button; more information from their browser is needed. Not committed.

## 2026-11-29 (+08:00): sidebar, own controls and screen chooser

At the owner's requests (D-020 to D-022): square sidebar logo; a sidebar that stays in place and collapses; the app's own controls in place of every browser drop-down, date, time and number field, suggestion list, confirm box and form message; and a clear "Which screen are you setting?" chooser. Also fixed: a hidden table label made narrow pages scroll sideways. Shared behaviour (sidebar start, keyboard movement, calendar, limits, messages) was written test first and seen failing; the screen components were checked in a browser, not test first.

Checks on the final code, all passed: 58 Go, 29 web, 7 routing and 22 desktop smoke checks. In the built-in browser (Chromium), on a temporary database removed afterwards: searchable time zone, calendar with keyboard, status and time pickers over another window (Escape closed only the top one), required-field message, tick boxes, number buttons and saving per group, confirm window (Return cancelled), dark mode, and 390 px width with no sideways scroll. The manual-reason drop-down was opened on the local check-in screen without sending anything. In WebKit (Safari's engine, off screen): sidebar toggling with real mouse events, and the time, time zone and calendar windows.

The owner reported that collapsing did nothing for them. It was not reproduced; a visible arrow button was added, and the owner has not confirmed that it works for them. Not run: a screen reader, a WCAG review, Windows, and a real touch screen. Not committed.

## 2026-11-29 (+08:00): manual screen key removed

At the owner's request (D-019), computers now connect only with the screen name and rotating code. The manual key is gone from the connect page, the admin key screen, the server and the sample-data command. Database change 007 removes its two columns and cannot be undone by the app. Tests were changed first and seen failing. All automated checks passed: 58 Go, 18 web, 7 routing and 21 desktop smoke checks. In the local development database, 007 was applied: the Staff group now has no key and its 3 connected computers remain. The connect page was looked at in the browser, and an old-style key request was refused; the admin key screen was checked on a temporary database that was removed afterwards. Not committed. Earlier entries and the verification report describe the time before this.

## 2026-11-29 (+08:00): login box centred vertically

At the owner's request, the login box is now centred top to bottom as well, in the space above the footer. Web build passed; positions were measured and the connect page looked at in the browser. Full checks not rerun (style only). Not committed.

## 2026-11-29 (+08:00): login box centred again

The owner changed their mind ("nvm keep the box center"). Removed the wide-screen rule that moved the box right; the covered part of the school sign is accepted. Web build passed; the connect page was looked at in the browser. Full checks not rerun (style only). Not committed.

## 2026-11-29 (+08:00): restore point for the login background

The owner asked to save ("Yes, save them"). The commit containing this entry includes the photo, the login layout and their records, so the "not committed" notes in the two entries below describe the time before it. Nothing was pushed.

## 2026-11-29 (+08:00): login box moved right

At the owner's request, on windows 1000 px wide or more the login box sits on the right so the school sign shows. Web build passed. Admin sign-in and connect pages looked at in the browser at 1280x800, so the school crest and name show. At 390 px wide the box fits with no sideways scroll (measured). Full checks not rerun (style only). Not committed.

## 2026-11-29 (+08:00): login background added

Moved `MW_GEDUNG.png` from the owner's Downloads folder to `assets/`, at their request, and made a 1920-wide JPEG for the app. Web build passed; the app serves the photo, and the connect page was looked at in the browser. The centred login box covers the school crest and part of the sign. Full checks were not rerun (no code changed). Not committed yet.

## 2026-11-29 (+08:00): local Git

At the owner's request ("Yes, set up Git"), a local repository was created on branch `main` with a first commit as a restore point. Nothing was pushed; no remote exists. `.devdata/`, `.superpowers/`, dependencies and builds are ignored. Staged files were searched for the saved development secrets of 10 or more characters; none was found. Earlier entries saying no Git repository exists describe the time before this. P-13 (folder name capitals) is still open.

## 2026-11-29 (+08:00): name, screen-name sign-in and login look (D-018)

**State:** Implemented and tested locally; not released. Screen-name sign-in tests were written first and seen failing; database change `006` allows one screen admin per group. `scripts/check.sh` passed (21 desktop smoke checks). Check-in, connect page and screen-admin box looked at in the browser. Not tried there: a real screen-admin sign-in (covered by the smoke test). The background photo is not in place yet. The desktop app's new name changes its data folder, so an already connected desktop app must be connected again; any unsent taps would stay in the old folder.

**Defect made and fixed:** a scripted style edit deleted most of `web/src/theme.css`. All automated checks still passed, because none checks appearance; a screenshot caught it. The file was rebuilt from the session's record of its changes, checked for screen classes without styles (only two drawing paths, which need none) and looked at again. The project has no Git history; adding it is recommended.

## 2026-11-29 (+08:00): screen groups and admin roles (D-016, D-017)

**State:** Implemented and tested locally; not released. Database change `005_screen_groups.sql` was applied to the development data after a backup in `.devdata/backup/`; earlier data moved to the group Staff and the connected test computer kept working. Earlier per-screen rotating keys no longer exist. `scripts/check.sh` passed: 55 Go tests, 18 web, 7 desktop routing, 21 desktop smoke checks. Group and role tests were written first and seen failing. Browser: 3-field sign-in, new group by copy, group switching and sign-out. Not tried in the browser: screen-admin sign-in (covered by the desktop smoke test), creating accounts, manual settings, key creation after this change. A group "Students (test)" remains in the development data. This replaces the screen-key and schedule parts of the verification report.

## 2026-11-29 (+08:00): MITC branding (D-015)

Replaced the product's Webtinous logo and credit with MITC's; added the admin collaboration credit and link. The desktop app opens only `https://webtinous.com` and email links outside itself. `scripts/check.sh` passed (desktop routing now 7 tests). Check-in, admin and 404 pages looked at in the built-in browser; the link was not clicked. UI-03 and the 404 identity now follow D-015.

## 2026-11-29 (+08:00): foundation built

**State:** Implemented and tested locally; **not released**. Built the Go server and database, check-in screen, admin panel and Electron shell, plus the owner's requests made during the work: several banners, a redesign, screen keys from a password app or manual key, and the hidden admin door (D-011 to D-014). Full results, fixes, limits and blockers: [verification report](../reports/foundation-verification.md). Other records: [changelog](CHANGELOG.md), [database](../../docs/database.md), [control register](../reports/control-evidence-register.md). The [plan](foundation-plan.md) was written before these later requests, which change its screen approval, banner and home-page items.

**Gates:** 1 and 2 remain open only for purpose, success targets and the face engine (D-014 was confirmed by the owner later on 2026-11-29). 3 Implement: foundation scope only. 4 Verify: local checks passed; many required checks not run. 5 Deliver: local foundation only, release Blocked.

**Next:** owner reviews the screens; test with a real password app, card reader and camera; run the face pilot.

## 2026-11-29 (+08:00): approval and foundation start

The owner accepted the recommended choices as a starting point and asked for the foundation. The owner also asked for Glance-style face check-in (D-010). Checked on GitHub: Glance is MIT Swift code, ships `ArcFace.mlpackage` and credits InsightFace for the model. [Foundation plan](foundation-plan.md) written. PostgreSQL 18 is used for development; version 14, also installed, reaches end of life in November 2026 according to secondary sources. **State:** In progress.

## 2026-11-28 (+08:00)

**Task:** apply the WebtinousQA standard and write the first requirements and design draft. **State:** In progress, waiting for decisions and approval.

**Read:** `webtinousstandard.md`, `README.md`, and `SOFTWARE`, `REQUIREMENTS`, `TESTING`, `DESIGN`, `CIA`, `MAPPING`, `MD`, `HARDWARE` and `OPERATIONS` in `standards/`. `HARDWARE` applies only to the reader and camera. `BUILD` and `MAINTENANCE` are for later work. `MOTIONVIDEO` and `CONTINUOUS` are not in scope. Files in `notes/` say they await owner approval, so they were not applied.

**Earlier the same day, before the standard was added:** discussion of requirements, plus clickable mockups of the check-in screen and admin panel in `../.superpowers/brainstorm/` (project root). They use made-up data.

**Added:** [requirements and design](requirements-and-design.md), [decision record](../decisions/decision-record.md), [maps](../maps/README.md), [control register](../reports/control-evidence-register.md), a project section in the [index](../README.md) and a root `README.md`.

**Checks:** local links in the new records and the root README were checked by script. The only broken links found are the two banner images in the collection's own `README.md`. Both maps parse as SVG and were looked at in a browser. The author read the draft as a builder would (no separate reviewer), which added P-16 (web and app contents), P-17 (check-out and shifts), a face registration default and an absence rule. No product check has run.

**Gaps found against the standard:**

- Folder name capitals differ (P-13).
- The collection's `README.md` links two banner images that are not in `assets/`. They were not created.
- Mockups lack the required Webtinous credit and 404 page, and use different background and text colours.
- Several major choices had been suggested but not accepted (P-01 to P-06).

**Gate status (SOFTWARE.MD):** 1 Understand: Blocked (purpose, success conditions and P-17 unknown). 2 Decide: Blocked (P-01 to P-06 and P-16). 3 to 5: not started.

**Next:** the owner answers the pending decisions and reviews the draft. After approval, write the build plan.

---

**Webtinous · by Continous Group**
