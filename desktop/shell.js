// The desktop shell: serves the bundled screens from app://mas and passes /api to the server.
// Webtinous · by Continous Group
import { BrowserWindow, net, protocol, session, shell } from 'electron'
import { pathToFileURL } from 'node:url'
import { mayOpenOutside, resolveRequest } from './route.js'

const HOME = 'app://mas/'
const POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; connect-src 'self' blob: data:; " +
  "img-src 'self' blob: data:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"

// Must run before the app is ready.
export function registerScheme() {
  protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }])
}

async function forward(request, target) {
  const headers = new Headers(request.headers)
  // The server's same-site check is for web browsers. Here the shell itself makes the request,
  // and it only accepts requests from its own bundled screens.
  headers.delete('origin')
  headers.delete('referer')
  const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer()
  try {
    return await net.fetch(target, { method: request.method, headers, body, credentials: 'include', redirect: 'error' })
  } catch {
    return Response.json({ error: 'No connection to the server.' }, { status: 502 })
  }
}

export function setup({ webDir, serverUrl, allowCamera = true }) {
  protocol.handle('app', async (request) => {
    const wanted = resolveRequest(request.url, { webDir, serverUrl })
    if (wanted.kind === 'api') return forward(request, wanted.target)
    if (wanted.kind !== 'file') return new Response('Not allowed', { status: 403 })
    const file = await net.fetch(pathToFileURL(wanted.path).toString())
    const headers = new Headers(file.headers)
    headers.set('Content-Security-Policy', POLICY)
    headers.set('X-Content-Type-Options', 'nosniff')
    return new Response(file.body, { status: file.status, headers })
  })

  // Only the camera (never the microphone) and copying text, and only for our own screens.
  const allowed = (permission, from, mediaTypes) => {
    if (from !== 'app://mas' && !from?.startsWith(HOME)) return false
    if (permission === 'media') return allowCamera && !mediaTypes.includes('audio')
    return permission === 'clipboard-sanitized-write'
  }
  session.defaultSession.setPermissionRequestHandler((_contents, permission, done, details) =>
    done(allowed(permission, details.requestingUrl, details.mediaTypes ?? [])))
  session.defaultSession.setPermissionCheckHandler((_contents, permission, origin, details) =>
    allowed(permission, origin, [details.mediaType]))
}

export function createWindow({ page = '', kiosk = false, show = true } = {}) {
  const window = new BrowserWindow({
    width: 1280, height: 800, minWidth: 720, minHeight: 600, show, kiosk, title: 'Maitreyawira Attendance System',
    backgroundColor: '#f4f5f7', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  })
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(HOME)) event.preventDefault()
  })
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (mayOpenOutside(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  window.loadURL(HOME + page)
  return window
}
