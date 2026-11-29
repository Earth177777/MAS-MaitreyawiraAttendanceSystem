# MAS Attendance foundation: verification report

**Webtinous · by Continous Group** · 2026-11-29 (+08:00)

**Release decision: not ready for release.** This is a local development foundation. No version is assigned, nothing is published, and no separate reviewer has checked it. A local Git repository has two commits (latest `1a9b5d4`). The work since then is **not committed**, so no source revision covers what was tested.

**Environment:** one Apple M4 Mac, Go 1.27.4, PostgreSQL 18, Node 25.6.0, Electron 45.5.0, made-up data. Vitest 5 does not list Node 25 as supported (the tests ran); use Node 24 or 26.

> **Updated the same day:** screen groups and two admin roles were added after this report. Current automated counts are 55 Go, 18 web, 7 routing and 21 smoke checks (all passed); see the [update log](../documentation/UPDATELOG.md). Screen keys now belong to groups, one key connects several computers, and connecting does not disconnect another. The speed check below predates this change.

> **Later:** the long manual screen key was removed (D-019). All automated checks passed afterwards: 58 Go, 18 web, 7 routing and 21 smoke checks.

> **Later still:** the admin sidebar, the app's own controls and the screen chooser were added (D-020 to D-022). Current automated results: 58 Go, 29 web, 7 routing and 22 smoke checks, all passed. The own controls have had no screen-reader or WCAG review. After screen addresses were added (D-023): 58 Go, 38 web, 7 routing and 23 smoke checks, all passed. The owner's sidebar report is closed: collapsing was removed at their request (D-024). Results then: 58 Go, 36 web, 7 routing and 24 smoke checks, all passed. Icon names do not show on touch screens.

> **Updated for D-025:** People fields changed to `ID | Name | Class | Card code | Face`, `cardCode` is required on create/edit and used for manual check-in, and `face_data` tracks face availability. Automated results then (`scripts/check.sh`): 59 Go, 36 web, 7 routing and 24 smoke checks, all passed.

> **Updated for D-026, D-027:** Added direct Card code and Face input dialogs from the People table (`PUT`/`DELETE /api/admin/staff/{id}/face`) and migrated the web frontend to Tailwind CSS v4 (`@tailwindcss/vite`). Automated results then (`scripts/check.sh`): 60 Go, 36 web, 7 routing and 24 smoke checks, all passed.

> **Updated for D-028:** Implemented Glance-style on-device face enrollment and live kiosk face check-in using MediaPipe Face Landmarker + OpenCV Zoo SFace (`face_recognition_sface_2021dec.onnx`), with strict 128-D template validation and rolling-window liveness. Current automated results (`scripts/check.sh`): 61 Go, 42 web, 7 routing and 24 smoke checks, all passed. Live camera recognition accuracy and spoof resistance at 1,000-person scale remain to be tested in a pilot.

> **Updated for D-029, D-030:** Rebuilt the web UI/UX in Modern Clean SaaS styling (with inline header `ScreenPicker` and 80 px icon rail) and added `/admin/{screen}/analytics` plus pure-Go 5-sheet `.xlsx` export (`GET /api/admin/analytics` and `GET /api/admin/analytics/export`). Current automated results (`scripts/check.sh`): 63 Go, 42 web, 7 routing and 24 smoke checks, all passed.

> **Updated for D-031 to D-034:** Enriched `/api/admin/today` and rebuilt `Today.jsx` into an operational dashboard with direct bulk/single edits, live recent feed, and clickable class filters; added multiple labeled TOTP screen keys per group with individual revocation (`group_keys`, migration `010`); enforced 1:1 `mitc-icon.png` logo across UI and docs; removed decorative frontend AI-slop classes and fixed the `Analytics.jsx` `DailyChart` tooltip bug; set deterministic `23:59` checkout window in ephemeral smoke-test setup; updated all 9 project Markdown files per `MD.MD`. Latest `scripts/check.sh` run: **64 Go, 42 web, 7 routing, and 24 smoke checks**, all passed.

## Automated checks (`scripts/check.sh`, rerun and passed on 2026-11-29)

The dated notes above are history. This table holds the current counts.

| Check | Result |
| --- | --- |
| Go format, vet and tests (attendance rules, API against a real test database, password-app codes including the RFC 6238 values, listen address, secure-cookie setting) | Passed, 78 tests |
| Web logic (offline queue, card reader, logo taps, admin addresses, pick controls, face matching and status, scrolling lists, report rules, photo rules, scanner guidance, latest photo, left and right check, motivating line, idle slides) | Passed, 96 tests |
| Desktop address routing and settings file | Passed, 13 tests |
| Desktop smoke test with a hidden window: connect by password-app code, card tap, server stopped, restart while offline, reconnect, one record, 8 taps and passkey, sign-out, file access refused, motivating line changes, 3 latest check-ins visible at 1366x768, footer year, built-in idle banners, Settings credit, no approver in sample data | Passed, 38 checks. [Offline](../evidence/desktop-offline.png), [after reconnect](../evidence/desktop-after-reconnect.png) |

Most behaviour was written test first and seen failing. The desktop shell file, the screens and the sample-data command were checked by the smoke test and by hand, not test first.

## Browser walk-through (the app's built-in browser, localhost)

Run during the day as features changed. Checked: real keystroke card taps (known, unknown, back to back), manual entry with wrong and right PIN (the approver was later removed, D-046), three idle banners rotating, a refused non-image upload, the earlier single banner surviving the database upgrade, attendance change with history and the Absent warning, selection cleared on filter change, duplicate staff ID refused, schedule save, 404 status and Home link, 8 taps and passkey, QR code display, leaving admin signs out, light and dark. No page scrolled sideways at 390 px wide (measured before the final key and admin-door screens).

## Speed check (not a load test of a deployment)

1,000 made-up staff on the same Mac: admin Today and a 50-row records page answered in about 2 ms (median of 10). 500 card taps, 10 at a time, were all recorded in 0.3 s (median 3 ms, 95th percentile 10 ms). Network, hosting and real arrival patterns were not tested. It ran before the screen-key change.

## Defects found and fixed during testing

- "Excused" label drawn as a large block (style name clash).
- The 404 loop looked like a loading spinner, which DESIGN.MD Part E forbids.
- PostgreSQL would not start in a shell without a locale.

## Not run or not built

| Item | State |
| --- | --- |
| Face recognition pilot & spoof tests | Implemented locally (MediaPipe + SFace); 1,000-person live webcam accuracy pilot & physical spoof tests Not run. |
| Real camera, real card reader | Not run. The camera was blocked in tests; card taps were simulated keystrokes. |
| Scanning the QR code with a real password app | Not run. Codes were checked against the standard's published values. |
| Windows | Not run. |
| `.dmg` and `.exe` installers | Built unsigned with a test version (D-053). Apple silicon app launched and reached the server. `.dmg` install, Intel app and Windows not run. |
| Signing, automatic updates | Not done (P-11). |
| Offline face and manual entry, encrypted local store (P-05) | Not built. Only desktop card taps work offline. |
| Offline banners after a restart | Not supported: banners are not saved on the computer. |
| Accessibility review against WCAG 2.2 AA | Not run. The slideshow can only be stopped by waking the screen; review this. |
| Backup and restore, HTTPS, hosting, monitoring | Not built. |
| 404 contact link | Missing until P-10, so requirement UI-04 does not pass. |

## Release blockers

1. No second sign-in step for admins (P-04).
2. Password-app secrets are stored unencrypted in the database.
3. Check-in computers store their screen key, and desktop offline card numbers, unencrypted (P-05).
4. No HTTPS or hosting. The server refuses other computers unless `MAS_ALLOW_REMOTE=1`.
5. On-device face check-in has not passed a live camera accuracy or physical spoof pilot at ~1,000-person scale.
6. Installers and Windows are untested.
7. Face data does not yet meet what was accepted or designed (found by reading the code, not by an attack test):
   - **Fixed (D-035):** consent is now recorded with who and when; data without a record is not used. Turning a person off deletes their face data. No face data is sent while Face is off. The record is removed together with the data, so no history of consent or withdrawal is kept.
   - Face data is stored unencrypted. While Face is on, every connected computer of a group can download the face data and names of people with recorded consent, and the desktop app saves a copy. The copy is replaced at the next update and cleared when the computer learns it was removed. An offline computer keeps its copy.
   - The server accepts a face check-in on the computer's word. Matching and the liveness check run only in the browser, so someone holding a connected computer's key could record any enrolled person.
8. D-016 noted that face data of minors needs a consent review before any face work. No such review is recorded.
9. Manual entry has no second check (D-046): anyone who knows a card code can record attendance for that person at a connected screen.

## Behaviour to know about

- Five wrong codes lock connecting for that screen group for 15 minutes, so someone could lock it on purpose.
- Connecting another computer, or revoking a screen key, does not disconnect computers already connected (D-016, D-032).
- A removed screen keeps unsent taps. If that computer is connected again under a new key, they are sent.
- The 8 logo taps only hide the admin door. The server's sign-in is the protection, and `/admin` asks for it too.

---

**Webtinous · by Continous Group**
