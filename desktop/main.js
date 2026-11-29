// Start (development): npm start. Build installers: scripts/build-desktop.sh (see docs/desktop-builds.md).
// Settings: a settings.json file in the app's data folder ({ "serverUrl": "https://...", "kiosk": true }),
// or the environment variables MAS_SERVER_URL and MAS_KIOSK=1, which win over the file.
// Webtinous · by Continous Group
import { app, BrowserWindow, dialog, shell } from 'electron'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadSettings } from './config.js'
import { createWindow, registerScheme, setup } from './shell.js'

registerScheme()

// An installer carries the built screens in its resources folder. In development they come from web/dist.
const webDir = app.isPackaged
  ? join(process.resourcesPath, 'web')
  : join(dirname(fileURLToPath(import.meta.url)), '..', 'web', 'dist')

app.whenReady().then(async () => {
  const settingsFile = join(app.getPath('userData'), 'settings.json')
  let settings
  try {
    if (!existsSync(join(webDir, 'index.html'))) throw new Error('The screens are missing. In development, run "npm run build" in web/ first.')
    settings = loadSettings({ env: process.env, file: settingsFile })
    setup({ webDir, serverUrl: settings.serverUrl })
  } catch (error) {
    const { response } = await dialog.showMessageBox({
      type: 'error',
      title: 'Maitreyawira Attendance System cannot start',
      message: 'Maitreyawira Attendance System cannot start',
      detail: `${error.message}\n\nSettings file: ${settingsFile}`,
      buttons: ['Quit', 'Show the settings folder'],
    })
    if (response === 1) await shell.openPath(dirname(settingsFile))
    app.exit(1)
    return
  }
  const open = () => createWindow({ kiosk: settings.kiosk })
  open()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) open()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
