# How it works: parts and connections

This describes the code as it is on 2026-11-29. Proposals and open questions are in the [decision record](../webtinousQA/decisions/decision-record.md).

## 1. The parts

| Part | Folder | Made with | What it does |
| --- | --- | --- | --- |
| Server | `server/` | Go 1.27, standard `net/http`, `pgx` | The only part that touches the database. Serves the API under `/api/` and the built screens. Decides who may do what. |
| Database | (PostgreSQL 18) | SQL migrations in `server/internal/store/migrations/` | Holds people, check-ins, records, accounts and screens. See [database.md](database.md). |
| Screens | `web/` | React 19, Vite, Tailwind CSS 4 | The check-in screen, the admin panel and the 404 page. One build serves both the browser and the desktop app. |
| Desktop app | `desktop/` | Electron 45 | Shows the same screens in a window or full screen, keeps card taps while offline, and has the camera. |
| Face models | `web/public/models/` (downloaded) | MediaPipe Face Landmarker, OpenCV Zoo SFace | Find a face and turn it into 128 numbers. Run inside the screen, on the check-in computer. |

```mermaid
flowchart LR
  subgraph Kiosk["Check-in computer"]
    B["Browser\nhttps://server/"]
    D["Desktop app\napp://mas/"]
  end
  A["Admin's browser\nhttps://server/admin/..."]
  S["Go server\n/api/..."]
  P[("PostgreSQL")]
  B -- "same address" --> S
  D -- "/api is forwarded" --> S
  A --> S
  S --> P
```

## 2. How a check-in screen connects

A **screen group** (such as Staff or Students) has its own people, settings, banners and records. Computers join a group like this:

1. An admin opens **Screens** and chooses **Add key**. The server makes a random secret (TOTP, RFC 6238) and shows it once as a QR code. The admin scans it into a password app. A group can have several keys, each with a label, and each can be revoked on its own.
2. On the check-in computer, someone types the **screen name** and the **6-digit code** the password app shows now (`POST /api/connect`).
3. The server checks the code against every active key of that group. A code works once only. **Five wrong codes lock that group's connecting for 15 minutes.**
4. The server gives the computer a **private screen key** of its own (64 hex characters). Only a hash of it is stored (`devices.token_hash`).
5. The screen saves the key in the browser's storage and sends it with every request as `Authorization: Bearer ...` to `/api/kiosk/*`.

Removing a computer under **Screens** stops its key at once. Revoking a group key only stops new computers from joining with it; computers already connected keep working.

**Keep screen keys private.** Anyone with a computer's key can record check-ins for that group. Do not share screenshots of the browser's developer tools or React data from a check-in screen.

## 3. How the desktop app talks to the server

- The screens are inside the app and load from `app://mas/`, so the app opens even with no server.
- Every request to `app://mas/api/...` is forwarded by the app to the configured server address (`desktop/shell.js`, `desktop/route.js`).
- The server address must be **`https://`**, or `http://` only for the same computer (`localhost`, `127.0.0.1`). The app refuses anything else, because passwords and screen keys travel over this connection.
- The address comes from the app's settings file or environment. See [desktop-builds.md](desktop-builds.md#settings-on-each-computer).
- Only the camera is allowed, never the microphone. Links open outside the app only for `https://webtinous.com` and `mailto:`.

### Offline (desktop app only)

When the server cannot be reached, **card taps** are saved on the computer (`web/src/lib/outbox.js`), the top bar shows **Not updated · N waiting to send**, and they are sent when the connection returns. Each check-in has its own ID, so sending one twice records it once. Face check-in and manual entry need a connection. The saved list is **not encrypted** yet (release blocker).

## 4. How check-in works

| Method | Where it runs | What the server gets |
| --- | --- | --- |
| Face | The screen downloads the face numbers of people in its group who have recorded consent (`GET /api/kiosk/faces`, only while Face is on). It checks liveness (blink and head movement over a short window) and matches on the computer. When only partly sure, it asks the person to turn left and right. | The matched person and the time. **The server trusts the screen's match.** |
| Card | A USB reader that types the card number and Enter, like a keyboard. | The card code. The server finds the person. |
| Manual | Typed on the screen, last choice. | Card code and a reason. Nobody approves it. |

The server records every attempt in `checkin_events`, which can never be edited or deleted. The day's status (on time, late, check-out) is worked out from these events, using the group's rules as they were on that day (`workdays`). An admin's change is stored separately with its reason and history.

## 5. Admin sign-in

- The admin panel is at `/admin/{screen}/{page}`, for example `/admin/staff/attendance`. On the check-in screen, **8 taps on the logo** open the sign-in. The taps only hide the door; the server's sign-in is the protection.
- **Whole admin:** username, password and a 64-character manual admin password. Manages every group and the Institution page.
- **Screen admin:** screen name and password. Manages one group only.
- Passwords are stored with bcrypt. Five wrong tries lock the account for 15 minutes. A sign-in lasts 12 hours, in an `HttpOnly`, `SameSite=Strict` cookie, marked HTTPS only when the server is on HTTPS or `MAS_SECURE_COOKIES=1`.
- Every admin action is checked by the server for the admin's role and group (`server/internal/httpapi/access.go`). Writes from another website are refused.

## 6. API at a glance

All routes are in `server/internal/httpapi/server.go`.

| Group | Routes | Who |
| --- | --- | --- |
| Sign-in | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Anyone |
| Connect | `POST /api/connect` | Anyone with a current code |
| Check-in screen | `GET /api/kiosk/config`, `recent`, `faces`, `photos/{id}`, `banners/{id}`; `POST /api/kiosk/events` | Connected screens (Bearer key) |
| Admin | `/api/admin/today`, `records`, `records/history`, `analytics` (+ `export`, `csv`), `staff` (+ `face`, `photo`), `groups`, `keys`, `devices`, `banners`, `institution` | Signed-in admins, own groups only |
| Whole admin only | `POST /api/admin/groups`, `PUT /api/admin/institution`, `/api/admin/users` | Whole admins |

Requests and answers are JSON. Unknown fields are refused. Errors come back as `{"error": "plain message"}`.

## 7. Security limits to know

These are **release blockers**, also listed in the [verification report](../webtinousQA/reports/foundation-verification.md):

1. No second sign-in step for admins.
2. No HTTPS built into the server; it must sit behind an HTTPS proxy ([deployment.md](deployment.md)).
3. Password-app secrets, face data, photos and the desktop's offline list are stored unencrypted.
4. The server trusts a connected screen's face match and liveness check.
5. Face recognition has not been tested with real people, a real camera or spoofing attempts.
6. No consent review for students' (minors') face data.
7. Installers are unsigned, and Windows is untested.

---

**Maitreyawira Innovation Technology Club** · Co-developed with **Webtinous · by Continous Group**
