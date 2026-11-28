# MAS Attendance: update log

**Webtinous · by Continous Group**

No `CHANGELOG.md` exists yet because no product change is complete.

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

**State:** Implemented and tested locally; **not released**. Built the Go server and database, check-in screen, admin panel and Electron shell, plus the owner's requests made during the work: several banners, a redesign, screen keys from a password app or manual key, and the hidden admin door (D-011 to D-014). Full results, fixes, limits and blockers: [verification report](../reports/foundation-verification.md). Other records: [changelog](CHANGELOG.md), [database](database.md), [control register](../reports/control-evidence-register.md). The [plan](foundation-plan.md) was written before these later requests, which change its screen approval, banner and home-page items.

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
