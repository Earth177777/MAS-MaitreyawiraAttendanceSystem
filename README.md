# Maitreyawira Attendance System

![MITC logo](web/public/mitc-icon.png)

**Check-in and attendance for Maitreyawira's staff and students.** People check in at a shared screen by face, card or manual entry. Admins see who is in, correct records with a full history, and download reports.

**Developed by Maitreyawira Innovation Technology Club (MITC).** Co-developed with [Webtinous · by Continous Group](https://webtinous.com).

> **Status: not released, not ready for real use.** It runs and is tested on a development Mac. Release blockers include no HTTPS, no second sign-in step, unencrypted face data, and face recognition not yet tried with real people. See the [verification report](webtinousQA/reports/foundation-verification.md).

[Core functions](#core-functions) · [Quick start](#quick-start) · [Using it](#using-it) · [Guides](#guides) · [Building installers](#building-the-dmg-and-exe) · [Versions](#versions-and-changes) · [Help and rights](#help-rights-and-credits)

## Core functions

| Function | What it does |
| --- | --- |
| **One check-in scanner** | Face check-in works by itself, and a card tap works at any time. Manual entry (card code and a reason) comes last. If the camera is only partly sure, it asks the person to turn left, then right. Admins choose the methods for each screen group. |
| **Today and attendance** | Who has not checked in, who is late, clock warnings and recent check-ins. Change one record or many, always with a reason and a history that cannot be edited. |
| **Report and downloads** | Results for any dates compared with the period before, trends, arrival peaks and tables by class and person. CSV files (one at a time or all in a ZIP) and an Excel workbook. Card codes and face data are never exported. |
| **People data** | ID, name, class, card code, optional photo and face status, with recorded face consent. |
| **Screen groups** | Separate people, rules, banners and records for groups such as Staff and Students. Whole admins manage everything; screen admins manage one group. |
| **Desktop app** | A Mac and Windows app for check-in stands. It keeps card taps when the network is down and sends them later, marked **Not updated** until then. |

## Quick start

On a Mac with Go 1.27, Node.js 24+ and PostgreSQL 18 (`brew install postgresql@18`), from this folder:

```bash
scripts/seed-demo.sh
```

```bash
scripts/serve.sh
```

Open <http://127.0.0.1:8080>. You should see **Connect this screen**. The first run needs internet to download packages and two face models (about 42 MB). The sample sign-in details are in `.devdata/dev-credentials.txt`, which is only on your computer and ignored by Git.

The full walkthrough is in [docs/getting-started.md](docs/getting-started.md).

## Using it

1. **Open the admin panel:** on the check-in screen, tap the MITC logo **8 times**.
   - **Whole admin:** username, password and the 64-character manual admin password.
   - **Screen admin:** screen name and password. Only that group opens.
2. **Add a screen key:** in **Screens**, choose **Add key** and scan the QR code with a password app.
3. **Connect a check-in computer:** type the screen name (for example `Staff`) and the 6-digit code from the password app.
4. **Add people** on the **Data** page: ID, name, class and card code. Face check-in needs face consent and a 5-angle face capture.
5. **Check in:** look at the camera, tap a card, or use manual entry.
6. **Follow up** in **Today**, **Attendance** and **Report**. **Back to kiosk** in the top bar signs out.

Admin addresses look like `/admin/{screen}/{page}`, for example `/admin/staff/attendance`.

## Guides

For MITC developers taking over the code:

| Guide | Covers |
| --- | --- |
| [Getting started](docs/getting-started.md) | Setup, first run, sample data, everyday commands, checks, problems |
| [How it works](docs/architecture.md) | The parts, how screens and the desktop app connect, check-in, sign-in, the API, security limits |
| [Database](docs/database.md) | Every table, the diagram, migrations |
| [Desktop builds](docs/desktop-builds.md) | Building the `.dmg` and `.exe`, settings on each computer, signing |
| [Running it for real](docs/deployment.md) | Server settings, HTTPS proxy, first admin, backups, upgrades |

| Folder | Contents |
| --- | --- |
| `server/` | Go API server and database migrations |
| `web/` | React screens: check-in, admin panel, 404 |
| `desktop/` | Electron desktop app and its installer settings |
| `scripts/` | Run, check and build scripts |
| `docs/` | The guides above |
| `webtinousQA/` | Quality records: standards, decisions, reports, logs |

**Before changing anything, read [webtinousQA/webtinousstandard.md](webtinousQA/webtinousstandard.md).** Then write tests first and run all checks:

```bash
scripts/check.sh
```

It must end with `All checks that ran have passed.`

## Building the .dmg and .exe

```bash
scripts/build-desktop.sh 1.0.0 all
```

This makes `desktop/dist/MAS-Attendance-1.0.0-mac-arm64.dmg`, `...-mac-x64.dmg` and `...-win-x64.exe`. The installers are **not signed**, and the Windows installer has not been run on Windows yet. Each computer points to the server in its `settings.json`. Details are in [docs/desktop-builds.md](docs/desktop-builds.md).

## Versions and changes

No version has been released, and none has been chosen. Changes waiting for the first release are in the [changelog](webtinousQA/documentation/CHANGELOG.md). The work history is in the [update log](webtinousQA/documentation/UPDATELOG.md), and decisions are in the [decision record](webtinousQA/decisions/decision-record.md).

## Help, rights and credits

- **Help:** ask the MITC maintainers. No public support contact has been set yet (decision P-10).
- **Licence:** none has been chosen yet. Ask MITC before reusing the code.
- **Credits:** developed by Maitreyawira Innovation Technology Club (MITC), co-developed with Webtinous · by Continous Group.
- **Third-party parts:** React (MIT), Vite (MIT), Tailwind CSS (MIT), Hugeicons free icons (MIT), IBM Plex Sans font (OFL-1.1), MediaPipe Tasks Vision and Face Landmarker model (Apache-2.0), OpenCV Zoo SFace model (Apache-2.0), ONNX Runtime Web (MIT), qrcode-generator (MIT), Electron (MIT), electron-builder (MIT), pgx (MIT), Go x/crypto (BSD-3-Clause).

---

**Maitreyawira Innovation Technology Club** · Co-developed with **Webtinous · by Continous Group**
