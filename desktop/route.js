// Decides what an app:// address may reach: a bundled screen file, or the server's API.
import { statSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

// Passwords and screen codes travel to this address, so only HTTPS may leave the computer.
export function checkServerUrl(value) {
  const url = new URL(value)
  const safe = url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname))
  if (!safe || url.username || url.password) {
    throw new Error(`Server address "${value}" is not allowed. Use https://, or http:// only for this computer.`)
  }
  return url.origin
}

const isFile = (path) => {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

export function resolveRequest(address, { webDir, serverUrl }) {
  const url = new URL(address)
  if (url.protocol !== 'app:' || url.host !== 'mas') return { kind: 'refused' }
  if (url.pathname.startsWith('/api/')) return { kind: 'api', target: `${serverUrl}${url.pathname}${url.search}` }

  let decoded
  try {
    decoded = decodeURIComponent(url.pathname)
  } catch {
    return { kind: 'refused' }
  }
  const root = resolve(webDir)
  const wanted = resolve(join(root, decoded))
  if (wanted !== root && !wanted.startsWith(root + sep)) return { kind: 'refused' }
  return { kind: 'file', path: isFile(wanted) ? wanted : join(root, 'index.html') }
}

// Links that may open in the computer's own browser or mail app. Everything else is blocked.
export function mayOpenOutside(address) {
  let url
  try {
    url = new URL(address)
  } catch {
    return false
  }
  if (url.protocol === 'mailto:') return true
  return url.origin === 'https://webtinous.com' && !url.username && !url.password
}
