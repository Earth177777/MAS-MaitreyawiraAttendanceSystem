import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { checkServerUrl, mayOpenOutside, resolveRequest } from './route.js'

const webDir = mkdtempSync(join(tmpdir(), 'mas-web-'))
mkdirSync(join(webDir, 'assets'))
writeFileSync(join(webDir, 'index.html'), 'app')
writeFileSync(join(webDir, 'assets', 'app.js'), 'code')
const resolve = (url) => resolveRequest(url, { webDir, serverUrl: 'http://127.0.0.1:8080' })

test('API requests go to the server with their path and query', () => {
  assert.deepEqual(resolve('app://mas/api/admin/records?date=2026-11-30'),
    { kind: 'api', target: 'http://127.0.0.1:8080/api/admin/records?date=2026-11-30' })
})

test('page addresses load the bundled app, so it opens without a server', () => {
  for (const url of ['app://mas/', 'app://mas/checkin', 'app://mas/admin/people', 'app://mas/nope']) {
    assert.deepEqual(resolve(url), { kind: 'file', path: join(webDir, 'index.html') })
  }
})

test('bundled files load from the build folder', () => {
  assert.deepEqual(resolve('app://mas/assets/app.js'), { kind: 'file', path: join(webDir, 'assets', 'app.js') })
})

test('no address can read a file outside the build folder', () => {
  for (const url of ['app://mas/..%2f..%2fmain.js', 'app://mas/assets/..%2f..%2f..%2fetc%2fpasswd', 'app://mas/%2fetc%2fpasswd', 'app://mas/%E0%A4%A']) {
    const result = resolve(url)
    assert.ok(result.kind === 'refused' || result.path.startsWith(webDir), `${url} -> ${JSON.stringify(result)}`)
  }
})

test('other app hosts are refused', () => {
  assert.deepEqual(resolve('app://elsewhere/api/auth/me'), { kind: 'refused' })
})

test('plain HTTP is only accepted for a server on this computer', () => {
  for (const ok of ['https://attendance.example.org', 'http://127.0.0.1:8080', 'http://localhost:8080', 'http://[::1]:8080']) {
    assert.equal(checkServerUrl(ok), new URL(ok).origin)
  }
  for (const bad of ['http://attendance.example.org', 'http://192.168.1.5:8080', 'ftp://127.0.0.1', 'not a url', 'https://user:pass@example.org']) {
    assert.throws(() => checkServerUrl(bad), undefined, bad)
  }
})

test('only the Webtinous site and email links may open outside the app', () => {
  for (const ok of ['https://webtinous.com/', 'https://webtinous.com/about', 'mailto:help@example.org']) assert.equal(mayOpenOutside(ok), true, ok)
  for (const bad of ['http://webtinous.com/', 'https://webtinous.com.example.org/', 'https://example.org/?u=https://webtinous.com',
    'https://user@webtinous.com/', 'https://webtinous.com:8443/', 'file:///etc/passwd', 'not a url']) {
    assert.equal(mayOpenOutside(bad), false, bad)
  }
})
