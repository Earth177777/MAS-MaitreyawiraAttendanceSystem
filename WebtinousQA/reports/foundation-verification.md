# MAS Attendance foundation: verification report

**Webtinous · by Continous Group** · 2026-11-29 (+08:00)

**Release decision: not ready for release.** This is a local development foundation. No version is assigned, nothing is published, and no separate reviewer has checked it. No Git repository exists, so there is no source revision to cite.

**Environment:** one Apple M4 Mac, Go 1.27.4, PostgreSQL 18, Node 25.6.0, Electron 45.5.0, made-up data. Vitest 5 does not list Node 25 as supported (the tests ran); use Node 24 or 26.

> **Updated the same day:** screen groups and two admin roles were added after this report. Current automated counts are 55 Go, 18 web, 7 routing and 21 smoke checks (all passed); see the [update log](../documentation/UPDATELOG.md). Screen keys now belong to groups, one key connects several computers, and connecting does not disconnect another. The speed check below predates this change.

## Automated checks (`scripts/check.sh`, last full run passed)

| Check | Result |
| --- | --- |
| Go format, vet and tests (attendance rules, API against a real test database, password-app codes including the RFC 6238 values, listen address) | Passed, 48 tests |
| Web logic (offline queue, card reader, logo taps) | Passed, 18 tests |
| Desktop address routing | Passed, 6 tests |
| Desktop smoke test with a hidden window: connect by password-app code, card tap, server stopped, restart while offline, reconnect, one record, 8 taps and passkey, sign-out, file access refused | Passed, 15 checks. [Offline](../evidence/desktop-offline.png), [after reconnect](../evidence/desktop-after-reconnect.png) |

Most behaviour was written test first and seen failing. The desktop shell file, the screens and the sample-data command were checked by the smoke test and by hand, not test first.

## Browser walk-through (the app's built-in browser, localhost)

Run during the day as features changed. Checked: real keystroke card taps (known, unknown, back to back), manual entry with wrong and right PIN, three idle banners rotating, a refused non-image upload, the earlier single banner surviving the database upgrade, attendance change with history and the Absent warning, selection cleared on filter change, duplicate staff ID refused, schedule save, 404 status and Home link, 8 taps and passkey, QR code display, leaving admin signs out, light and dark. No page scrolled sideways at 390 px wide (measured before the final key and admin-door screens).

## Speed check (not a load test of a deployment)

1,000 made-up staff on the same Mac: admin Today and a 50-row records page answered in about 2 ms (median of 10). 500 card taps, 10 at a time, were all recorded in 0.3 s (median 3 ms, 95th percentile 10 ms). Network, hosting and real arrival patterns were not tested. It ran before the screen-key change.

## Defects found and fixed during testing

- "Excused" label drawn as a large block (style name clash).
- The 404 loop looked like a loading spinner, which DESIGN.MD Part E forbids.
- PostgreSQL would not start in a shell without a locale.

## Not run or not built

| Item | State |
| --- | --- |
| Face recognition, registration, spoof tests | Not built. Pilot comes first (P-02). |
| Real camera, real card reader | Not run. The camera was blocked in tests; card taps were simulated keystrokes. |
| Scanning the QR code with a real password app | Not run. Codes were checked against the standard's published values. |
| Windows | Not run. |
| `.dmg` and `.exe` installers, signing, updates | Not built. |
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
5. Face check-in, the default method, does not exist yet.
6. Installers and Windows are untested.

## Behaviour to know about

- Five wrong codes or PINs lock that screen key or approver for 15 minutes, so someone could lock them on purpose.
- A manual key never expires until the screen is removed.
- Connecting a rotating-code screen again disconnects the computer used before.
- A removed screen keeps unsent taps. If that computer is connected again under a new key, they are sent.
- The 8 logo taps only hide the admin door. The server's sign-in is the protection, and `/admin` asks for it too.

---

**Webtinous · by Continous Group**
