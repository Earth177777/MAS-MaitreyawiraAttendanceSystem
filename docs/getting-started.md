# Getting started (development)

How to run the Maitreyawira Attendance System on one Mac for development and testing.
For a real school server, read [deployment.md](deployment.md) instead.

## 1. What you need

| Tool | Version used | Check with |
| --- | --- | --- |
| Go | 1.27 | `go version` |
| Node.js | 24 or newer (25 was used) | `node --version` |
| PostgreSQL | 18, from Homebrew | `ls /opt/homebrew/opt/postgresql@18/bin` |
| Internet | Needed the first time only | Downloads web packages and two face models (about 42 MB) |

Install the database on a Mac with:

```bash
brew install postgresql@18
```

PostgreSQL in another folder works too: set `PGBIN` to its `bin` folder before running the scripts.

Development has been done and tested on macOS only. Windows and Linux development are not tested.

## 2. First run

Run these from the project folder (the one with `server/`, `web/` and `desktop/`).

Add made-up people and accounts (only works on an empty database):

```bash
scripts/seed-demo.sh
```

Start the server:

```bash
scripts/serve.sh
```

**Expected result:** the terminal says `Maitreyawira Attendance System is listening on http://127.0.0.1:8080`. Open <http://127.0.0.1:8080> and you see **Connect this screen**.

What the scripts did:

- `scripts/dev-db.sh start` made a private PostgreSQL in `.devdata/pg` on port **54329**, with databases `mas` and `mas_test`. Your other databases are not touched.
- The database address was written to `.devdata/db.env`.
- The sample sign-in details were written to `.devdata/dev-credentials.txt`. They are random and only for this computer. **Never commit or share the `.devdata/` folder** (Git already ignores it).
- The face models were downloaded into `web/public/models/` and the screens were built into `web/dist/`.

## 3. Try it

1. Open <http://127.0.0.1:8080> and **tap the MITC logo 8 times**. Sign in as the whole admin with the three values from `.devdata/dev-credentials.txt`.
2. Go to **Screens**, choose **Add key** and scan the QR code with a password app (Google Authenticator, Microsoft Authenticator, 1Password and so on).
3. Choose **Back to kiosk**, then connect the screen with the screen name (`Staff`) and the 6-digit code the password app shows.
4. Type a sample card code (`1000001` to `1000010`) and press Enter. It acts like a USB card reader.

## 4. Desktop app (development)

Keep the server running. In a second terminal:

```bash
cd desktop && npm install && npm start
```

It opens the same check-in screen in a window and talks to `http://127.0.0.1:8080`. To build installers, see [desktop-builds.md](desktop-builds.md).

## 5. Checks

Run all automated checks before every commit:

```bash
scripts/check.sh
```

It runs Go formatting, vet and tests, the web tests and build, the desktop tests, and a desktop smoke test that opens a hidden window. On a computer without a screen session, use `scripts/check.sh --no-desktop-window`. It must end with `All checks that ran have passed.`

## 6. Everyday commands

| Task | Command |
| --- | --- |
| Start the server | `scripts/serve.sh` |
| Stop the database | `scripts/dev-db.sh stop` |
| Rebuild the screens after a web change | `cd web && npm run build` (the running server serves the new files on reload) |
| Restart after a Go or database change | Stop `scripts/serve.sh` with Ctrl+C and start it again |
| Web screens with live reload | `cd web && npm run dev` (Vite; sends `/api` to the server on port 8080) |
| Start again with an empty database | Stop the database, delete `.devdata/`, run the first-run steps again |

## 7. Problems

| You see | Do this |
| --- | --- |
| `PostgreSQL 18 not found` | Install it, or set `PGBIN` |
| `address already in use` | A server is already running on port 8080. Stop it, or use `MAS_ADDR=127.0.0.1:8081 scripts/serve.sh` |
| `the database already has data` | Sample data is only added once. Your earlier sign-in details are still in `.devdata/dev-credentials.txt` |
| `zsh: event not found` | The folder name has a `!`. Wrap the path in single quotes |
| **No connection to the server** on the screen | The server stopped. Start `scripts/serve.sh` again |
| Lost the manual admin password | `cd server && go run . admin-key -username admin -out ../.devdata/dev-credentials.txt` (needs `. .devdata/db.env` first) |

---

**Maitreyawira Innovation Technology Club** · Co-developed with **Webtinous · by Continous Group**
