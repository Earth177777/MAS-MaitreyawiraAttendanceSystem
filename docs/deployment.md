# Running it for real (server)

> **Not ready for real use yet.** The release blockers in [architecture.md](architecture.md#7-security-limits-to-know) must be fixed or accepted by the school first. Nothing on this page has been tried on a real server; it was only run on one development Mac. Commands marked **example** are untested.

## What the school needs

- One server (Linux or macOS) that the check-in computers can reach.
- PostgreSQL 18 on it or nearby.
- A **domain name and HTTPS certificate**, for example `attendance.<school-domain>`. The desktop app refuses plain `http://` to another computer.
- An HTTPS reverse proxy in front of the Go server, such as Caddy or nginx. The Go server does not do HTTPS itself.

## 1. Build

On a computer with Go 1.27 and Node 24+, from the project folder:

```bash
scripts/fetch-models.sh
```

```bash
cd web && npm ci && npm run build && cd ..
```

```bash
cd server && GOOS=linux GOARCH=amd64 go build -o ../mas-server . && cd ..
```

Copy `mas-server` and the whole `web/dist/` folder to the server. Leave out `GOOS`/`GOARCH` to build for the computer you are on. The time zone data is built into the program.

## 2. Settings

The server reads environment variables only:

| Name | Needed | Meaning |
| --- | --- | --- |
| `MAS_DATABASE_URL` | Yes | PostgreSQL address, for example `postgres://mas:PASSWORD@127.0.0.1:5432/mas`. Keep it secret |
| `MAS_ADDR` | No | Where it listens. Default `127.0.0.1:8080` (this computer only). Keep it that way behind a proxy on the same machine |
| `MAS_ALLOW_REMOTE` | No | `1` lets it listen on a network address. Not needed behind a local proxy. Without HTTPS, use only on a private test network |
| `MAS_WEB_DIR` | No | The built screens. Default `../web/dist` |
| `MAS_SECURE_COOKIES` | **Yes, behind HTTPS** | `1` marks the sign-in cookie as HTTPS only. The server cannot see the proxy's HTTPS by itself |

## 3. First start

1. Make an empty database and a database user for it.
2. Create the first whole admin. The password is read from `MAS_PASSWORD`, so it does not show in the process list:

   ```bash
   MAS_PASSWORD='choose-a-long-password' ./mas-server create-user -username yourname
   ```

   It prints the **manual admin password once**. Store it in the school's password manager. A lost one is replaced with `./mas-server admin-key -username yourname -out FILE`.
3. Start the server:

   ```bash
   MAS_SECURE_COOKIES=1 MAS_WEB_DIR=/opt/mas/web/dist ./mas-server serve
   ```

4. Sign in, then in **Institution** set the school's time zone, make the screen groups and add screen admins. Never run `seed-demo` on a real database; it is for development only.

Run it as a service so it restarts after a reboot. Use systemd on Linux or launchd on macOS; there is no service file in the project yet.

## 4. HTTPS proxy (example)

A Caddyfile **example**. Caddy gets the certificate itself and passes the `Host` header on unchanged, which the server's same-site check needs:

```text
attendance.example.sch.id {
    reverse_proxy 127.0.0.1:8080
}
```

With nginx, keep `proxy_set_header Host $host;`, allow uploads of at least 6 MB (`client_max_body_size 6m;`: banners can be 5 MB, photos 2 MB), and renew the certificate before it expires.

## 5. Check-in computers

- **Browser:** open `https://<your-domain>/` and connect with the screen name and a 6-digit code. Face check-in needs the browser's camera permission. Without a connection, the website cannot record check-ins.
- **Desktop app:** install it, put `{ "serverUrl": "https://<your-domain>", "kiosk": true }` in its settings file ([desktop-builds.md](desktop-builds.md#settings-on-each-computer)), then connect.
- A USB card reader must type the card number and press Enter, like a keyboard. No real reader has been tested.

## Backups

Everything important is in PostgreSQL: people, records, history, face data, photos, banners and accounts. **Example** commands, not yet tested:

```bash
pg_dump -Fc -d "$MAS_DATABASE_URL" -f mas-$(date +%Y%m%d).dump
```

```bash
pg_restore --no-owner -d postgres://mas:PASSWORD@127.0.0.1:5432/mas_restore_test mas-YYYYMMDD.dump
```

- Backups contain face data and photos **unencrypted**. Store them encrypted, with limited access.
- Restore into a separate test database regularly, and check that people and records are there. A backup file alone does not prove it can be restored.
- Offline check-ins on desktop computers are not in the database until they are sent.

## Upgrading

1. Back up the database.
2. Stop the server.
3. Replace `mas-server` and `web/dist/` with the new build.
4. Start the server. New migrations run by themselves ([database.md](database.md#how-the-schema-changes)).
5. Check that you can sign in and that a check-in is recorded.

To go back, restore the backup taken in step 1 together with the old program. Migrations cannot be undone automatically.

## Retiring a computer or person

- **Computer:** remove it under **Screens**. If it is offline, its saved data stays on it until it connects; delete the app's data folder by hand.
- **Person:** turning a person off deletes their face data and photo. Their check-ins and history are kept.

---

**Maitreyawira Innovation Technology Club** · Co-developed with **Webtinous · by Continous Group**
