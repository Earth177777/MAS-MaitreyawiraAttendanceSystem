// Start: npm start. Settings (environment): MAS_SERVER_URL, MAS_KIOSK=1 for full screen.
import { app, BrowserWindow, dialog } from 'electron'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkServerUrl } from './route.js'
import { createWindow, registerScheme, setup } from './shell.js'

registerScheme()

app.whenReady().then(() => {
  const webDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'web', 'dist')
  try {
    if (!existsSync(join(webDir, 'index.html'))) throw new Error('Build the screens first: run "npm run build" in web/.')
    setup({ webDir, serverUrl: checkServerUrl(process.env.MAS_SERVER_URL || 'http://127.0.0.1:8080') })
  } catch (error) {
    dialog.showErrorBox('Maitreyawira Attendance System cannot start', error.message)
    app.exit(1)
    return
  }
  const open = () => createWindow({ kiosk: process.env.MAS_KIOSK === '1' })
  open()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) open()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
