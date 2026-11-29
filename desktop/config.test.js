import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { loadSettings } from './config.js'

const folder = () => mkdtempSync(join(tmpdir(), 'mas-settings-'))
const withFile = (content) => {
  const file = join(folder(), 'settings.json')
  writeFileSync(file, content)
  return file
}

test('with nothing set, it uses the server on this computer, in a window', () => {
  assert.deepEqual(loadSettings({ env: {}, file: join(folder(), 'settings.json') }), { serverUrl: 'http://127.0.0.1:8080', kiosk: false })
})

test('an installed app reads the server address and full screen from its settings file', () => {
  const file = withFile('{ "serverUrl": "https://attendance.example.org/", "kiosk": true }')
  assert.deepEqual(loadSettings({ env: {}, file }), { serverUrl: 'https://attendance.example.org', kiosk: true })
})

test('environment settings win over the file, for testing', () => {
  const file = withFile('{ "serverUrl": "https://attendance.example.org", "kiosk": true }')
  assert.deepEqual(loadSettings({ env: { MAS_SERVER_URL: 'http://localhost:9000', MAS_KIOSK: '0' }, file }),
    { serverUrl: 'http://localhost:9000', kiosk: false })
})

test('passwords never travel over plain http to another computer', () => {
  const file = withFile('{ "serverUrl": "http://192.168.1.20:8080" }')
  assert.throws(() => loadSettings({ env: {}, file }), /not allowed/)
})

test('a broken settings file says which file and what is wrong', () => {
  const file = withFile('{ serverUrl: nope')
  assert.throws(() => loadSettings({ env: {}, file }), (error) => error.message.includes(file) && /JSON/.test(error.message))
})

test('unknown or mistyped settings are refused rather than ignored', () => {
  assert.throws(() => loadSettings({ env: {}, file: withFile('{ "serverURL": "https://attendance.example.org" }') }), /serverURL/)
  assert.throws(() => loadSettings({ env: {}, file: withFile('{ "kiosk": "yes" }') }), /kiosk/)
})
