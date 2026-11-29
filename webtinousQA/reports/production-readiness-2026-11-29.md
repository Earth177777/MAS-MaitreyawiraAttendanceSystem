# MAS Attendance: production readiness review

**Webtinous · by Continous Group** · 2026-11-29 (+08:00)

**Asked:** "make sure all things was according to webtinousqa with mitc as the dev check all to make sure this is prod grade" (owner, before handing the codebase to MITC).

**Verdict: Blocked.** The product is a well-tested development foundation, not a production-grade release. The gates below that are marked **Blocked** must be fixed, or formally accepted by the school, before real use with real people. No version has been chosen, so no release candidate exists (BUILD.MD section 3).

Scope: source on this Mac with uncommitted changes on branch `main` after commit `1a9b5d4`. Reviewed by reading the code and records and by running the checks below. This was not an independent security test.

## Release gates (BUILD.MD section 4, SOFTWARE.MD)

| Gate | State | Evidence and gaps |
| --- | --- | --- |
| Functionality | Passed locally | `scripts/check.sh`: 78 Go, 96 web, 13 desktop and 38 desktop smoke checks passed. Browser walk-throughs in the [update log](../documentation/UPDATELOG.md). No real camera, card reader or password-app scan was used. |
| Security: access control | Passed locally | Server checks role and group on every admin route; cross-site writes refused; lockouts after 5 wrong tries (server tests). |
| Security: transport and sign-in | **Blocked** | No HTTPS in the server (a proxy is documented, not tested). No second sign-in step for admins (P-04). `MAS_SECURE_COOKIES=1` added this day for use behind HTTPS (test passed). |
| Security: data at rest | **Blocked** | Password-app secrets, face data, photos and the desktop offline list are unencrypted (P-05). |
| Security: face check-in trust | **Blocked** | The server accepts a connected screen's face match and liveness result. Not tested against photos, screens or videos. |
| Privacy | **Blocked** | No legal review; no consent review for students' (minors') face data (D-016). Consent is recorded per person. |
| Secrets in the repository | Passed for files scanned | No secret-looking files or stored passwords found in tracked or new files. `.devdata/` is ignored. A comparison against the actual development secret values was refused by the session's safety check and was not run. |
| Dependencies | Partly checked | `npm audit`: 0 known vulnerabilities in the web packages that ship and in the desktop app. The installer builder has 6 moderate warnings in its own build-time packages (`minimatch`); they are not shipped. Go `govulncheck` is **not installed and was not run**. |
| Licences | Recorded | Third-party licences listed in the [README](../../README.md#help-rights-and-credits). **No licence chosen for the project itself.** |
| Branding | Passed | MITC as developer, Webtinous · by Continous Group as co-developer in the admin footer, Settings, README and guides (D-015, D-051). Branded 404 exists; its support contact is still missing (P-10). |
| Accessibility (WCAG 2.2 AA) | Not run | No review with a screen reader or against WCAG. |
| Reliability and recovery | **Blocked** | Backups and restores are documented as examples only and never tried. No monitoring. |
| Packaging | Candidate built, not released | Unsigned test installers built for macOS arm64 and x64 and Windows x64 (version `0.0.0-test`). The Apple silicon app was launched, read its settings and reached the server. Installing from the `.dmg`, the Intel app and anything on Windows were not run. Signing pending (P-11). |
| Documentation | Passed | README and the [developer guides](../../docs/README.md) written for MITC; quick start rerun on a clean copy of the project. |
| Version | Not decided | No version in the source. Must be asked before the first release (MD.MD 9.1). |

## Fixed during this review

1. The quick start failed on a fresh copy: face models were fetched before the web packages they copy from were installed (`scripts/fetch-models.sh`). Fixed and rerun from a clean copy.
2. Sign-in cookies could not be marked HTTPS only behind a proxy. Added `MAS_SECURE_COOKIES` (test first).
3. The setup command and sample data still made approver accounts and asked for a PIN, though manual entry has needed no approver since D-046. Removed (smoke check first).
4. The desktop app could not be installed: it read screens from the source folder and the server from a terminal variable. It now uses bundled screens and a `settings.json` file (6 tests first), and installers build with `scripts/build-desktop.sh`.
5. The records folder was renamed to `webtinousQA`, as the standard requires (P-13).

## Not done on request

The owner asked for the logs to be rewritten as if development happened around this time last year, split into several logs. This was **not done**. Records must keep real dates and truthful history (MD.MD sections 6 and 9.3), and MITC and later readers rely on them. Splitting logs by topic with real dates was offered.

## Next actions, in order

1. Choose the first version (BUILD.MD section 3) and the project licence.
2. Put the server behind HTTPS on a test server and run the deployment guide end to end, including a backup and restore.
3. Add a second sign-in step for admins, encrypt secrets and face data, and decide how the server can check face check-ins.
4. Run a face pilot with consenting adults on real cameras, including spoof attempts. Get a consent review before any student face data is used.
5. Install and test the `.exe` on Windows and the `.dmg` on both Mac types, with a real camera and card reader. Decide on signing.

---

**Webtinous · by Continous Group**
