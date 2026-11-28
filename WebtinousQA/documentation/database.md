# MAS Attendance: database as built

**Webtinous · by Continous Group** · 2026-11-29

The source of truth is the numbered files in [server/internal/store/migrations](../../server/internal/store/migrations/). The server applies them at start.

| Table | Holds |
| --- | --- |
| `institution` | The time zone |
| `screen_groups` | Each group's name, settings and screen key (hashed manual key, or **unencrypted** password-app secret) |
| `users`, `auth_sessions` | Whole admins, screen admins (with their group) and approvers; hashed passwords, PINs and manual admin passwords; sessions |
| `staff`, `cards` | People, each in one screen group; one card per person for now |
| `devices` | Connected computers: group and hashed private key |
| `workdays` | Each used day's copy of a group's rules |
| `checkin_events` | What screens captured. Triggers refuse update and delete. |
| `record_overrides`, `record_changes` | Admin values and their history. Triggers refuse changes to history. |
| `banners` | Idle banner images, per group |

**Difference from the [conceptual model](../maps/data-model-chen.svg):** "attendance record" is not a table. It is worked out from the day's events, and an admin value replaces it. The model has no face tables yet.

---

**Webtinous · by Continous Group**
