# MAS Attendance: control-to-evidence register

**Webtinous · by Continous Group**

2026-11-28 (+08:00). Basis proposed: OWASP ASVS 5.0, Level 2 (decision P-14). Individual ASVS control IDs are **not mapped yet**.

**Updated 2026-11-29.** "Tested locally" means automated tests passed on one development Mac ([report](foundation-verification.md)). No control is verified for production. Owners are not assigned and no reviewer is named.

| ID | Control | Applicability | Planned verification | State | Remaining issue |
| --- | --- | --- | --- | --- | --- |
| C-01 | Sign-in for admins and approvers, with limited attempts | Applicable | Wrong, repeated and expired sign-ins | Tested locally | Passwords, two admin roles, third secret for whole admins, 15-minute lock, sessions. Second-device sign-in step not built (release blocker). |
| C-02 | Permissions enforced by the Go server on every protected action | Applicable | Refused requests sent straight to the server | Tested locally | Direct requests without sign-in or role are refused; cross-site writes refused. |
| C-03 | Device approval and removal | Applicable | Unapproved, copied and removed device requests | Tested locally | Password-app or manual screen keys; removal; code reuse, guessing limit, simultaneous use. Password-app secrets unencrypted. |
| C-04 | Face data protected on the server | Applicable | Review of access, storage and backups | Not assessed | Method not designed |
| C-05 | Face data protected on check-in computers | Applicable if P-01 | Attempt to read it from a copied or stolen computer profile | Not assessed | P-05; offline wipe is not possible |
| C-06 | HTTPS with trusted certificates; certificate owner and renewal | Applicable | Check the real endpoint, wrong name and expiry | Not assessed | P-03 |
| C-07 | Change history for attendance records | Applicable | Every change path writes history; no product path edits it | Tested locally | History written with each admin change; database triggers refuse edits. A direct database owner could still bypass them. |
| C-08 | Input checks for check-in events, staff import, banner upload and export files | Applicable | Bad, huge and hostile input at the server | Tested locally | Check-in input and banner type and size. Staff import and export do not exist yet. |
| C-09 | Duplicate and replayed check-ins refused; clock differences flagged | Applicable | Resend and altered-time tests | Tested locally | Repeated event IDs; clock difference flag. |
| C-10 | Electron hardening: isolated screen code, narrow device bridge, signed updates | Applicable | Configuration review and tests | Implemented but unverified | Sandboxed screens, fixed origin, camera-only permission, file paths tested. No security review; updates not designed. |
| C-11 | Secrets kept out of source, builds, logs and screenshots | Applicable | Scan and review of release files | Implemented but unverified | Development secrets generated into the ignored `.devdata/` folder. No release-file scan. |
| C-12 | Dependency, licence and face model licence review | Applicable | Review before adoption and before release | Not assessed | P-02 |
| C-13 | Consent, retention and deletion of personal data | Applicable | Deletion reaches server, devices and backups as designed | Not assessed | P-06; legal review not done |
| C-14 | Backup and restore | Applicable | Restore into a separate copy and check records | Not assessed | Targets not agreed |
| C-15 | Face spoof resistance | Applicable | Printed photo, screen and video attempts | Not assessed | No face engine yet. |
| C-16 | Separation between screen groups (one organisation) | Applicable | Screen admin and screen requests for another group | Tested locally | Server checks on every group route; one shared database. A staff ID or card already used elsewhere is reported as in use. |

---

**Webtinous · by Continous Group**
