// Where the desktop app finds its server and whether it opens full screen.
// Order: environment (for testing), then the settings file, then this computer's server.
import { existsSync, readFileSync } from 'node:fs'
import { checkServerUrl } from './route.js'

const DEFAULT_SERVER = 'http://127.0.0.1:8080'
const KNOWN = new Set(['serverUrl', 'kiosk'])

function readFile(file) {
  if (!existsSync(file)) return {}
  let data
  try {
    data = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(`The settings file ${file} is not valid JSON: ${error.message}`)
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(`The settings file ${file} must hold one JSON object.`)
  for (const key of Object.keys(data)) {
    if (!KNOWN.has(key)) throw new Error(`The settings file ${file} has an unknown setting "${key}". Known: serverUrl, kiosk.`)
  }
  if ('serverUrl' in data && typeof data.serverUrl !== 'string') throw new Error(`In ${file}, serverUrl must be text.`)
  if ('kiosk' in data && typeof data.kiosk !== 'boolean') throw new Error(`In ${file}, kiosk must be true or false.`)
  return data
}

export function loadSettings({ env, file }) {
  const saved = readFile(file)
  const serverUrl = checkServerUrl(env.MAS_SERVER_URL || saved.serverUrl || DEFAULT_SERVER)
  const kiosk = env.MAS_KIOSK ? env.MAS_KIOSK === '1' : saved.kiosk === true
  return { serverUrl, kiosk }
}
