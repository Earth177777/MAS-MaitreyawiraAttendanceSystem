# MAS Attendance foundation: implementation plan

**Webtinous · by Continous Group** · 2026-11-29 (+08:00)

**Goal:** a linked foundation: one Go server and database, a React check-in screen and admin panel, and an Electron shell, all running locally.

**Spec:** [requirements and design](requirements-and-design.md) and [decision record](../decisions/decision-record.md). The owner's go-ahead: "yeah buaild the foundation first, i will change more latter".

**Stack:** Go 1.27 (standard `net/http`, `pgx` v5, `x/crypto`), PostgreSQL 18, React 19 and Vite 8 in JavaScript, Hugeicons, Electron 45, Vitest.

## Scope

| In the foundation | Left for later |
| --- | --- |
| Admin sign-in, roles, approver PIN, screen approval | Second sign-in step for admins (**release blocker**) |
| Card and approved manual check-in, check-in and check-out | Face recognition and face registration (pilot first, P-02) |
| Admin: today, records with reason and history, staff and cards, schedule, screens, banner | Staff import, export, managing admin accounts in the panel |
| Check-in screen with a Glance-style scan pill and camera preview | Offline face and manual entry, encrypted local store (P-05) |
| Desktop offline queue for **card** taps, "Not updated" label | `.dmg` and `.exe` installers, signing, updates |
| Webtinous credit, 404 page, light and dark | Hosting, HTTPS, backups, support contact (P-10) |

## Global constraints

- Colours from DESIGN.MD Part E: `#2b57f5`, `#9d3bf2`, `#f03aa6`, `#ff7b29`, background `#f4f5f7`, text `#2d3436`.
- The manual check-in credential is called **Approver PIN**.
- Nothing may pretend that a face was recognised.
- The server listens on `127.0.0.1` only, unless `MAS_ALLOW_REMOTE=1` is set.
- No real personal data or real secrets in source, fixtures, logs or documents.
- The user's existing PostgreSQL data is not touched. Development uses its own cluster in `.devdata/`.

## Rules the code must follow

- **Work date** is the date of the capture time in the schedule's time zone, not UTC.
- A day's rules are copied when first used, so a later schedule change does not rewrite past days.
- **Time in** is the earliest event before "check-out from". **Time out** is the latest event at or after it. Arrival order does not matter.
- **Late** when time in, to the minute, is after "late after". With only a time out, the status stays "Not checked in".
- An admin's value wins over events. Events are never edited. The system never sets Absent itself.
- Event IDs are UUIDs made by the screen. A repeated ID changes nothing.
- An unknown card or staff code is stored as **unmatched**, not dropped.
- The screen sends its own clock time. More than 5 minutes from the server's clock flags the event.
- A screen unseen for 5 minutes is "Not updated" (builder's default).
- 5 wrong passwords or PINs lock that credential for 15 minutes. PIN: 6 to 12 digits. Password: at least 12 characters.

## Review focus

1. The same event sent twice after a lost reply gives one event.
2. A delayed event arriving after an admin change leaves the admin's value.
3. Events arriving out of order give the same record.
4. A 07:00 check-in in a UTC+8 zone belongs to that local day.
5. Card reader keystrokes while someone types in a form never create a check-in.

## Interfaces

- Kiosk (header `Authorization: Bearer <screen code>`): `GET /api/kiosk/config`, `GET /api/kiosk/recent`, `GET /api/kiosk/banner`, `POST /api/kiosk/events`.
- Auth (cookie): `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`.
- Admin (cookie, role admin): `today`, `records` (paged), `records/history`, `staff`, `schedule`, `devices`, `banner` under `/api/admin/`.
- `attendance.Derive(events []time.Time, rules DayRules, override *Override) Record`
- `createOutbox({storage, send}) → {add(event), flush(), pending()}`
- `createCardReader({onCard, now}) → handleKey(event)`

## Tasks

- [ ] **1. Rules:** `server/internal/attendance`. Tests first: local work date, early and late boundary, order independence, check-out only, admin override.
- [ ] **2. Database:** migrations and store in `server/internal/store`; `scripts/dev-db.sh`.
- [ ] **3. API:** `server/internal/httpapi`. Integration tests against a real test database: refused without sign-in or with a removed screen, duplicate event, unmatched card, PIN lockout, admin change with history, delayed event, bad banner, 404 status.
- [ ] **4. Screen logic:** `web/src/lib`. Tests first: outbox keeps events until confirmed; card reader ignores slow typing and form fields.
- [ ] **5. Screens:** check-in, admin, 404, credit.
- [ ] **6. Desktop:** `desktop/` serves the built screens from `app://` and forwards `/api` to the server. Test the routing, then a hidden-window smoke test including an offline card tap.
- [ ] **7. Verify and record:** all tests, a browser walk-through, then update the records. `scripts/check.sh` runs the automated checks.

No commits: the folder is not a Git repository and no commit was requested.

**Execution:** implemented directly in this session. No separate reviewer.

---

**Webtinous · by Continous Group**
