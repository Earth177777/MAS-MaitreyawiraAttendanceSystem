# Maitreyawira Attendance System

An attendance system for staff: check in at a shared screen, and manage the records from an admin panel.

![MITC](web/public/mitc-logo.png)

**Made by Maitreyawira Innovation Technology Club (MITC)**, in collaboration with and supervised by [Webtinous](https://webtinous.com).

> **Status: development foundation. Not ready for real use.** Face check-in is not built. See the [verification report](WebtinousQA/reports/foundation-verification.md). The name is a working name.

## What works now

| Function | What it does for people |
| --- | --- |
| Check-in and check-out | By card, or manual entry approved with a PIN. Face is planned. |
| Admin panel | Set and correct records with history; manage staff, schedule, screens and banners |
| Screen groups | Separate people, records, settings, banners and key for each group, such as Staff and Students |
| Two admin roles | Whole admin manages everything; screen admin manages one group |
| Screen keys | A rotating code from your password app, or a long manual key |
| Offline (desktop) | Card taps are saved, marked "Not updated", and sent later |
| Idle banners | Up to 10, shown in turn |

## Quick start (macOS, development)

Needs Go 1.27, Node 24 or 26, and PostgreSQL 18 from Homebrew. From this folder:

```bash
scripts/seed-demo.sh
```

Run that once, on an empty database. It adds made-up staff and writes new sign-in details to `.devdata/dev-credentials.txt`.

```bash
scripts/serve.sh
```

Open <http://127.0.0.1:8080>. For the desktop app, keep the server running and in a second terminal:

```bash
cd desktop && npm install && npm start
```

Stop the database with `scripts/dev-db.sh stop`.

## Using it

1. The app opens on check-in. **Tap the MITC logo 8 times** for the admin sign-in.
   - **Whole admin:** name, password and the 64-character manual admin password.
   - **Screen admin:** screen name and password. Only that screen group opens.
2. Whole admins make screen groups and accounts in **Institution**, and switch groups with the chooser at the top.
3. In **Screens**, make the group's key: **Rotating code** (scan the QR code with your password app) or **Long manual key**.
4. On each computer of that group, enter the group name and the 6-digit code, or the manual key.

A lost manual admin password is replaced from the server with `server admin-key -username NAME -out FILE`.

## Login background

The photo is `web/public/login-background.jpg` (original: `assets/MW_GEDUNG.png`). To change it, replace that file, run `npm run build` in `web/` and reload.

## Checks

```bash
scripts/check.sh
```

This also opens a hidden Electron window. Add `--no-desktop-window` to skip that part.

## Documentation and development

- **Developers and assistants must read [webtinousstandard.md](WebtinousQA/webtinousstandard.md) first.**
- [Project index](WebtinousQA/README.md) · [Requirements and design](WebtinousQA/documentation/requirements-and-design.md) · [Decisions](WebtinousQA/decisions/decision-record.md) · [Database](WebtinousQA/documentation/database.md)
- Folders: `server/` (Go), `web/` (React), `desktop/` (Electron), `scripts/`

## Versions, help and rights

No version has been released: see the [changelog](WebtinousQA/documentation/CHANGELOG.md) and [update log](WebtinousQA/documentation/UPDATELOG.md). A support contact and licence terms have not been established.
