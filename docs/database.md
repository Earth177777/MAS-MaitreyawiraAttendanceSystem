# Database

PostgreSQL 18. The **source of truth** is the numbered SQL files in [server/internal/store/migrations](../server/internal/store/migrations/). This page was written from the live development database on 2026-11-29, at migration `013`.

## How the schema changes

- The server applies any new migration file **every time it starts** (`server`, `serve`, `create-user` and the other commands), in file-name order. Applied names are kept in `schema_migrations`.
- To change the schema, add the next file, such as `014_short_name.sql`. **Never edit a migration that has already run anywhere**: it will not run again, and databases will differ.
- There is no automatic "down" migration. Take a backup before upgrading ([deployment.md](deployment.md#backups)).
- `go test ./...` runs the migrations against the `mas_test` database, so a broken migration fails the checks.

## Tables

| Table | Holds | Key and links |
| --- | --- | --- |
| `institution` | The one time zone for the whole school | Exactly one row (`only_row`) |
| `screen_groups` | Each group (Staff, Students...): name, schedule (`opens`, `late_after`, `checkout_from`), methods (`show_face`, `allow_card`, `allow_manual`), `idle_seconds`, and the wrong-code lock (`totp_failures`, `totp_locked_until`) | `id`. Card or manual must stay on. Idle time 10 to 600 s |
| `group_keys` | Password-app secrets that let computers join a group, with a label, last use and `revoked_at`. **Secrets unencrypted** | `id` → `screen_groups` |
| `devices` | Connected computers: group, name, hash of the computer's private key, last seen, `revoked_at` | `id`, unique `token_hash` → `screen_groups` |
| `users` | Admin accounts: `role` (`admin`, `screen_admin`, or the unused `approver`), bcrypt password hash, hash of the manual admin password (`master_hash`), lock counters, `active`. A screen admin has a `group_id`; others do not | `id`, unique `username` |
| `auth_sessions` | Signed-in admins: hash of the cookie value and expiry (12 hours) | `token_hash` → `users` (deleted with the user) |
| `staff` | People who check in: `staff_code` (the ID shown as **ID**), `name`, `class`, `active`, group | `id`, unique `staff_code` → `screen_groups` |
| `cards` | One card code per person (also used for manual entry) | `card_number`, unique `staff_id` → `staff` |
| `face_data` | Face numbers (128 per look, up to 8 looks) as JSON, never a photo, with `consented_at` and `consent_recorded_by`. Used only when consent is recorded. **Unencrypted** | `id` → `staff` (deleted with the person) |
| `staff_photos` | Optional photo per person, re-encoded as JPEG. **Unencrypted** | `staff_id` → `staff` |
| `banners` | Idle banner images per group | `id` → `screen_groups` |
| `workdays` | A copy of a group's times on each day that was used, so later setting changes do not rewrite history | (`group_id`, `work_date`) |
| `checkin_events` | Every check-in a screen sent: method (`face`, `card`, `manual`), person, captured time (screen clock), received time (server clock), `clock_flag` when they differ a lot, reason for manual. **A trigger refuses UPDATE and DELETE** | `id` (UUID made by the screen, so re-sending is safe) → `devices`, `staff`, `users` (old approvals) |
| `record_overrides` | An admin's value for a person's day: status (`on_time`, `late`, `excused`, `absent`) and times | (`staff_id`, `work_date`) |
| `record_changes` | History of every admin change: who, when, old and new value (JSON) and the required reason. **A trigger refuses UPDATE and DELETE** | `id` → `staff`, `users` |
| `schema_migrations` | Names of applied migrations | `name` |

"Attendance record" is not a table. A person's day is worked out from that day's `checkin_events` and `workdays`, and an admin's `record_overrides` value replaces it.

## Diagram (as built)

Crow's foot notation, drawn from the live schema. GitHub shows it as a picture.

```mermaid
erDiagram
  screen_groups ||--o{ group_keys : "joined with"
  screen_groups ||--o{ devices : "has computers"
  screen_groups ||--o{ staff : "has people"
  screen_groups ||--o{ banners : "shows"
  screen_groups ||--o{ workdays : "rules per day"
  screen_groups |o--o{ users : "screen admin of"
  users ||--o{ auth_sessions : "signed in as"
  users ||--o{ record_changes : "made"
  staff ||--o| cards : "has"
  staff ||--o{ face_data : "has"
  staff ||--o| staff_photos : "has"
  staff ||--o{ checkin_events : "checked in"
  staff ||--o{ record_overrides : "has"
  staff ||--o{ record_changes : "about"
  devices ||--o{ checkin_events : "captured"
```

The older Chen-notation drawing in [webtinousQA/maps](../webtinousQA/maps/README.md) shows the **first proposed** design, not this one.

## Migrations so far

| File | Change |
| --- | --- |
| `001_init.sql` | First tables: users, sessions, staff, cards, devices, workdays, events, records, history |
| `002_banners.sql` | Idle banners |
| `003_pairings.sql`, `004_screen_keys.sql` | Connecting computers (later replaced) |
| `005_screen_groups.sql`, `006_one_screen_admin.sql` | Screen groups and screen admins |
| `007_rotating_keys_only.sql` | Password-app codes only; the long manual screen key removed |
| `008_people_fields.sql` | ID, Name, Class, required card code |
| `009_face_checkin.sql` | Face data and face check-ins |
| `010_multiple_group_keys.sql` | Several labelled keys per group |
| `011_face_consent.sql` | Who recorded face consent and when |
| `012_staff_photos.sql` | Photos |
| `013_manual_without_approver.sql` | Manual entry needs a reason, not an approver |

## Looking at the data (development)

```bash
. .devdata/db.env && /opt/homebrew/opt/postgresql@18/bin/psql "$MAS_DATABASE_URL"
```

Inside, `\dt` lists the tables and `\d staff` shows one. Do not change `checkin_events` or `record_changes` by hand; the triggers will refuse.

---

**Maitreyawira Innovation Technology Club** · Co-developed with **Webtinous · by Continous Group**
