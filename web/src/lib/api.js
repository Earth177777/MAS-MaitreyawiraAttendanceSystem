export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
    // Only a request the server calls malformed is given up on. Everything else may work later.
    this.permanent = status === 400 || status === 415 || status === 422
  }
}

export async function api(path, { method = 'GET', body, token, file } = {}) {
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (file) headers['Content-Type'] = file.type || 'application/octet-stream'
  let response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: file ?? (body === undefined ? undefined : JSON.stringify(body)),
      signal: AbortSignal.timeout(file ? 30000 : 10000),
    })
  } catch {
    throw new ApiError(0, 'No connection to the server.')
  }
  if (response.status === 204) return null
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(response.status, data?.error ?? `The server answered ${response.status}.`)
  // A sign-in page from a public network can answer 200 without being our server.
  if (data === null) throw new ApiError(0, 'The server did not confirm the request.')
  return data
}

export async function apiImage(path, token) {
  const response = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30000) })
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('image/')) return null
  return response.blob()
}

export const STATUS = {
  on_time: { label: 'On time', tone: 'success' },
  late: { label: 'Late', tone: 'warning' },
  excused: { label: 'Excused', tone: 'info' },
  absent: { label: 'Absent', tone: 'danger' },
  not_checked_in: { label: 'Not checked in', tone: '' },
}

export const clockTime = (value) => new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
