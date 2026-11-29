// Desktop smoke test: the real Electron shell against a real server, including an outage.
// Run it with scripts/smoke-desktop.sh. The window stays hidden and the camera is refused.
import { app } from 'electron'
import { spawn } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createWindow, registerScheme, setup } from '../shell.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const { MAS_SERVER_BINARY, MAS_SMOKE_CREDENTIALS, MAS_SMOKE_EVIDENCE } = process.env
const address = '127.0.0.1:8099'
const serverUrl = `http://${address}`
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

app.setPath('userData', mkdtempSync(join(tmpdir(), 'mas-smoke-')))
registerScheme()

let server
async function startServer() {
  server = spawn(MAS_SERVER_BINARY, ['serve'], {
    env: { ...process.env, MAS_ADDR: address, MAS_WEB_DIR: join(root, 'web', 'dist') }, stdio: 'ignore',
  })
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`${serverUrl}/api/auth/me`)
      return
    } catch {
      await sleep(100)
    }
  }
  throw new Error('the server did not start')
}
const stopServer = () => new Promise((resolve) => {
  if (!server || server.exitCode !== null) return resolve()
  server.once('exit', resolve)
  server.kill('SIGTERM')
})

const secret = (label) => readFileSync(MAS_SMOKE_CREDENTIALS, 'utf8').split('\n').find((l) => l.startsWith(`${label}: `)).slice(label.length + 2)

// The admin's side of the test talks to the server directly.
let cookie = ''
async function admin(path, options = {}) {
  const response = await fetch(`${serverUrl}/api${path}`, {
    ...options, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: options.body && JSON.stringify(options.body),
  })
  cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie
  if (!response.ok) throw new Error(`admin ${path}: ${response.status}`)
  return response.status === 204 ? null : response.json()
}

// What a password app does with the setup key (RFC 6238).
function passwordAppCode(setupKey) {
  const bits = [...setupKey].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('')
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))
  const step = Buffer.alloc(8)
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
  const sum = createHmac('sha1', key).update(step).digest()
  const number = sum.readUInt32BE(sum[sum.length - 1] & 15) & 0x7fffffff
  return String(number % 1_000_000).padStart(6, '0')
}

let passed = 0
function check(name, condition, detail = '') {
  if (!condition) throw new Error(`FAILED: ${name} ${detail}`)
  passed++
  console.log(`ok - ${name}`)
}

async function run() {
  setup({ webDir: join(root, 'web', 'dist'), serverUrl, allowCamera: false })
  await startServer()
  const window = createWindow({ show: false })
  const page = (code) => window.webContents.executeJavaScript(code, true)
  const text = (selector) => page(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`)
  async function waitFor(name, read, wanted, ms = 20000) {
    let last
    for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) {
      last = await read()
      if (wanted(last)) return check(name, true)
    }
    check(name, false, `(last seen: ${JSON.stringify(last)})`)
  }
  const tap = (card) => page(`for (const key of [...${JSON.stringify(card)}, 'Enter']) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))`)
  const picture = async (file) => {
    const image = await window.webContents.capturePage()
    if (!image.isEmpty()) writeFileSync(join(MAS_SMOKE_EVIDENCE, file), image.toPNG())
  }

  check('the sample data makes no approver account (manual entry needs no approver, D-046)', !/approver/i.test(readFileSync(MAS_SMOKE_CREDENTIALS, 'utf8')))
  await waitFor('the app opens on the connect screen', () => page("Boolean(document.querySelector('.code-input'))"), Boolean)
  check('screens are served from app://, not from the server', (await page('location.protocol')) === 'app:')

  await admin('/auth/login', { method: 'POST', body: { username: 'admin', password: secret('admin password'), masterPassword: secret('manual admin password (admin)') } })
  await admin('/admin/groups/1', {
    method: 'PUT',
    body: {
      name: 'Staff',
      settings: {
        scheduleName: 'Work day', opens: '06:00', lateAfter: '07:30', checkoutFrom: '23:59',
        showFace: true, allowCard: true, allowManual: true, idleSeconds: 45,
      },
    },
  })
  const made = await admin('/admin/groups/1/key', { method: 'POST', body: {} })
  await page(`(() => { const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }; set(document.querySelector('form input'), 'Staff'); set(document.querySelector('.code-input'), '${passwordAppCode(made.setupKey)}'); setTimeout(() => document.querySelector('form button[type=submit]').click(), 100) })()`)
  await waitFor('the group\'s password-app code connects the desktop app', () => text('.brand small'), (v) => v === 'Staff')
  await waitFor('the check-in screen is one scanner, with no method tabs', () => page("Boolean(document.querySelector('.scan-guide')) && !document.querySelector('[aria-label=\\'Check-in method\\']')"), Boolean)

  check('the footer says © 2025', (await text('footer')).includes('© 2025'))
  const lineBefore = await text('.motivation')
  check('a motivation line shows by the clock', lineBefore.length > 10)
  await tap('1000001')
  await waitFor('a card tap is recorded while online', () => text('.result h3'), (v) => v === 'Sample Person 001')
  await waitFor('the motivation line changes after a check-in', () => text('.motivation'), (v) => v.length > 10 && v !== lineBefore)
  await waitFor('beside the clock, the latest person without a photo says so', () => text('.latest-photo'), (v) => v.includes('Photo not available') && v.includes('Sample Person 001'))
  // A common front-desk screen. The clock, photo and motivation line must leave room for the list.
  window.setContentSize(1366, 768)
  await tap('1000003')
  await waitFor('a second card tap is recorded', () => text('.result h3'), (v) => v === 'Sample Person 003')
  await tap('1000004')
  await waitFor('a third card tap is recorded', () => text('.result h3'), (v) => v === 'Sample Person 004')
  await waitFor('at 1366 by 768 the top 3 latest check-ins can be seen', () => page(`(() => {
    const list = document.querySelector('[aria-label="Information"] ul')
    const box = list.getBoundingClientRect()
    return [...list.children].filter((row) => { const r = row.getBoundingClientRect(); return r.top >= box.top - 1 && r.bottom <= box.bottom + 1 }).length
  })()`), (v) => v >= 3, 5000)

  await stopServer()
  await tap('1000002')
  await waitFor('with the server stopped, the tap is saved on the computer', () => text('.result h3'), (v) => v === 'Saved on this computer')
  await waitFor('the top bar says Not updated, 1 waiting', () => text('.topbar [role=status]'), (v) => v === 'Not updated · 1 waiting to send')
  await picture('desktop-offline.png')

  window.webContents.reload()
  await sleep(500)
  await waitFor('after a restart with no server, the app still opens and keeps the waiting tap', () => text('.topbar [role=status]'), (v) => v === 'Not updated · 1 waiting to send')

  await startServer()
  await page("window.dispatchEvent(new Event('online'))")
  await waitFor('when the server returns, the label clears', () => text('.topbar [role=status]'), (v) => v === '', 30000)
  const { rows } = await admin('/admin/records?group=1&q=S-002')
  check('the offline tap reached the records once, as a card check-in', rows.length === 1 && rows[0].method === 'card' && rows[0].timeIn !== '', JSON.stringify(rows))
  await picture('desktop-after-reconnect.png')

  const screenPassword = 'smoke-screen-admin-pass-1'
  await admin('/admin/users', { method: 'POST', body: { username: 'screenlead', role: 'screen_admin', password: screenPassword, groupId: 1 } })
  const tapLogo = (times) => page(`for (let i = 0; i < ${times}; i++) document.querySelector('button.logo').click()`)
  const signIn = (kind, values) => page(`(async () => {
    [...document.querySelectorAll('dialog .two-way button')].find((b) => b.textContent === ${JSON.stringify(kind)}).click()
    await new Promise((r) => setTimeout(r, 150))
    const fields = document.querySelectorAll('dialog input')
    ;${JSON.stringify(values)}.forEach((v, i) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(fields[i], v); fields[i].dispatchEvent(new Event('input', { bubbles: true })) })
    setTimeout(() => document.querySelector('dialog button[type=submit]').click(), 100)
    return fields.length
  })()`)
  const leave = async (control = '.sidebar .button.bottom') => {
    await page(`document.querySelector(${JSON.stringify(control)}).click()`)
    await waitFor('leaving the admin panel returns to check-in', () => page("Boolean(document.querySelector('.kiosk'))"), Boolean)
    check('leaving the admin panel signs out', (await page("fetch('/api/auth/me').then((r) => r.status)")) === 401)
  }
  const navigation = () => page("[...document.querySelectorAll('.nav-item')].map((a) => a.getAttribute('aria-label'))")

  await tapLogo(7)
  await sleep(300)
  check('seven taps on the logo do nothing', !(await page("Boolean(document.querySelector('dialog'))")))
  await tapLogo(1)
  await waitFor('the eighth tap asks for the admin passkey', () => page("Boolean(document.querySelector('dialog'))"), Boolean)
  check('a screen admin has 2 fields', (await signIn('Screen admin', ['Staff', screenPassword])) === 2)
  await waitFor('the screen admin opens the panel', () => text('.content h1'), (v) => v === 'Today')
  check('a screen admin has no Institution page or screen chooser', !(await navigation()).includes('Institution') && !(await page("Boolean(document.querySelector('.screen-picker'))")))
  await leave()
  await tapLogo(8)
  await sleep(300)
  check('a whole admin has 3 fields', (await signIn('Whole admin', ['admin', secret('admin password'), secret('manual admin password (admin)')])) === 3)
  // This also proves the sign-in cookie works through the desktop shell.
  await waitFor('the whole admin gets the Institution page', navigation, (v) => v.includes('Institution'))
  check('the admin sidebar is icons only, with no way to collapse or widen it', await page(`(() => {
    const bar = document.querySelector('.sidebar')
    return bar.offsetWidth === 80 && bar.innerText.trim() === '' && !document.querySelector('.shell.admin [aria-expanded]')
      && [...bar.querySelectorAll('.nav-item, .button')].every((el) => el.dataset.tip && el.getAttribute('aria-label'))
  })()`))
  await waitFor('the whole admin chooses which screen to set', () => page("[...document.querySelectorAll('.screen-picker button')].map((b) => b.textContent)"), (v) => v.includes('Staff'))
  await page("[...document.querySelectorAll('.nav-item')].find((a) => a.getAttribute('aria-label') === 'Attendance').click()")
  await waitFor('the address names the screen and the panel', () => page('location.pathname'), (v) => v === '/admin/staff/attendance')
  await page("[...document.querySelectorAll('.nav-item')].find((a) => a.getAttribute('aria-label') === 'Settings').click()")
  await waitFor('Settings credits MITC as developer and Webtinous as co-developer', () => text('.about-credit'),
    (v) => v.includes('Maitreyawira Innovation Technology Club (MITC)') && v.includes('Co-developed with Webtinous · by Continous Group'))
  check('the admin footer says the same', (await text('.content ~ * footer, .shell footer, footer')).includes('Co-developed with Webtinous'))
  check('the top bar has a Back to kiosk button', await page("document.querySelector('.topbar .back-to-kiosk')?.textContent === 'Back to kiosk'"))
  // With no uploaded banners, an idle screen shows the built-in ones.
  await admin('/admin/groups/1', {
    method: 'PUT',
    body: {
      name: 'Staff',
      settings: {
        scheduleName: 'Work day', opens: '06:00', lateAfter: '07:30', checkoutFrom: '23:59',
        showFace: true, allowCard: true, allowManual: true, idleSeconds: 10,
      },
    },
  })
  await leave('.topbar .back-to-kiosk')
  await waitFor('an idle screen with no uploads shows the MPS banner first', () => text('.slide[data-current]'), (v) => v.includes('mps.maitreyawira.com'), 30000)
  check('the built-in banners are MPS, MITC, then a test banner', (await page("[...document.querySelectorAll('.slide')].map((s) => s.dataset.slide).join()")) === 'mps,mitc,test')

  const outside = await page("fetch('app://mas/..%2f..%2fmain.js').then((r) => r.text(), () => 'blocked')")
  check('the screens cannot read files outside the build folder', !outside.includes('registerScheme'))
}

app.whenReady().then(async () => {
  mkdirSync(MAS_SMOKE_EVIDENCE, { recursive: true })
  let code = 0
  try {
    await run()
    console.log(`desktop smoke test: ${passed} checks passed`)
  } catch (error) {
    console.log(error.message)
    code = 1
  }
  await stopServer()
  app.exit(code)
})
app.on('window-all-closed', () => {})
