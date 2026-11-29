# Desktop app: building the .dmg and .exe

The desktop app (`desktop/`) is the check-in screen in its own window, with offline card taps. It is built with [electron-builder](https://www.electron.build/) 26.18.0 on a Mac.

## Build

From the project folder, on a Mac with the tools in [getting-started.md](getting-started.md):

```bash
scripts/build-desktop.sh 1.0.0 all
```

- The first value is the **version** of this build. Use the version MITC decides for the release (see [Versions](#versions)).
- The second value is `mac`, `win` or `all`. The default is `mac`.
- The script downloads the face models if needed, builds the screens (`web/dist`), puts them inside the app, and builds the installers. The first build downloads Electron for each system (about 120 MB each).

**Result in `desktop/dist/`** (sizes from a test build on 2026-11-29):

| File | For | Size |
| --- | --- | --- |
| `MAS-Attendance-1.0.0-mac-arm64.dmg` | Macs with Apple silicon (M1 and later) | about 195 MB |
| `MAS-Attendance-1.0.0-mac-x64.dmg` | Intel Macs | about 200 MB |
| `MAS-Attendance-1.0.0-win-x64.exe` | Windows 10/11, 64-bit (installer) | about 184 MB |

Most of the size is Electron and the face models. `desktop/dist/` is ignored by Git; attach installers to a GitHub Release instead of committing them. Record each file's checksum with `shasum -a 256 desktop/dist/*.dmg desktop/dist/*.exe`.

The build settings are the `build` section of [desktop/package.json](../desktop/package.json). The app icon is `desktop/build/icon.png` (the MITC logo, 1024 x 1024).

## What has been checked

| Check | Result (2026-11-29, test version 0.0.0-test) |
| --- | --- |
| Building all three installers on macOS (Apple silicon) | Passed |
| The Apple silicon app opened its bundled screens, read its settings file and reached the server | Passed |
| Nothing but the app's five code files, the screens and the face models inside the app | Passed |
| Installing from the `.dmg` by dragging to Applications | Not run |
| Running the Intel Mac app | Not run |
| Installing or running the `.exe` on Windows | **Not run. Windows is untested.** |
| Camera and card reader in the installed app | Not run |

## Signing

The installers are **not signed** (open decision P-11: signing costs money).

- **Mac:** after downloading, macOS says it cannot check the app. Open **System Settings → Privacy & Security** and choose **Open Anyway** once. To sign and notarize, MITC needs an Apple Developer account. Then remove `"identity": null` from `desktop/package.json` and follow electron-builder's code-signing guide.
- **Windows:** SmartScreen warns about an unknown publisher. Choose **More info → Run anyway**. Signing needs a code-signing certificate.

Expect these warnings for unsigned apps. They were not tried on another computer.

## Settings on each computer

The app reads `settings.json` from its data folder:

| System | File |
| --- | --- |
| macOS | `~/Library/Application Support/Maitreyawira Attendance System/settings.json` |
| Windows | `%APPDATA%\Maitreyawira Attendance System\settings.json` |

```json
{ "serverUrl": "https://attendance.example.sch.id", "kiosk": true }
```

- `serverUrl`: the school's server. It **must start with `https://`**. Only `http://localhost` or `http://127.0.0.1` may use plain http. Without the file, the app uses `http://127.0.0.1:8080`.
- `kiosk`: `true` opens full screen with no window frame (for a check-in stand). Leave it out or use `false` for a normal window.
- Any other setting, or a mistake in the file, stops the app with a message that names the file. The message has a button that opens the folder.
- For testing, the environment variables `MAS_SERVER_URL` and `MAS_KIOSK=1` win over the file.

After the app starts, connect it to a screen group with the screen name and a 6-digit code, as described in [architecture.md](architecture.md#2-how-a-check-in-screen-connects). The connection, the offline list and the sign-in cookie are kept in the same data folder. Uninstalling the app does **not** delete that folder; delete it by hand when a computer is retired.

## Versions

No version has been released yet, and the source has no version number. `scripts/build-desktop.sh` sets the version **for that build only**. When MITC makes its first release, follow `webtinousQA/standards/BUILD.MD`: decide the version, add it to `desktop/package.json`, update the changelog, build, test the installers, and write the release record in `webtinousQA/reports/releases/<version>/README.md`.

## Development without installers

```bash
cd desktop && npm install && npm start
```

`npm start` uses the screens in `web/dist`, so build them first (`cd web && npm run build`).

---

**Maitreyawira Innovation Technology Club** · Co-developed with **Webtinous · by Continous Group**
