import { useState } from 'react'
import { api } from '../lib/api.js'
import { BTN, BTN_PRIMARY, ERROR, FIELD, FIELD_LABEL, SEGMENTED } from '../ui/styles.js'

const EMPTY = { username: '', screenName: '', password: '', masterPassword: '' }

const connectedScreenName = () => {
  try {
    return JSON.parse(localStorage.getItem('mas.config'))?.screen ?? ''
  } catch {
    return ''
  }
}

// Two fields for a screen admin, three for a whole admin. The server decides what opens.
export default function SignInForm({ screenKey, onSignedIn, onCancel, cancelLabel }) {
  const [whole, setWhole] = useState(!screenKey) // a computer with no screen yet is set up by a whole admin
  const [fields, setFields] = useState(() => ({ ...EMPTY, screenName: screenKey ? connectedScreenName() : '' }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (name) => (e) => setFields({ ...fields, [name]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const body = whole
      ? { username: fields.username, password: fields.password, masterPassword: fields.masterPassword }
      : { screenName: fields.screenName, password: fields.password }
    try {
      // The computer's own key lets the server keep screen admins to their own screens.
      onSignedIn(await api('/auth/login', { method: 'POST', body, token: screenKey || undefined }))
    } catch (problem) {
      setError(problem.message)
      setFields((current) => ({ ...current, password: '', masterPassword: '' }))
      setBusy(false)
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <div className={`two-way !grid grid-cols-2 w-full ${SEGMENTED}`} role="group" aria-label="Kind of admin">
        <button type="button" aria-pressed={!whole} onClick={() => { setWhole(false); setError('') }}>Screen admin</button>
        <button type="button" aria-pressed={whole} onClick={() => { setWhole(true); setError('') }}>Whole admin</button>
      </div>
      {whole
        ? <label className={FIELD_LABEL} key="admin">Admin name<input className={FIELD} required autoFocus autoComplete="username" autoCapitalize="none" value={fields.username} onChange={set('username')} /></label>
        : <label className={FIELD_LABEL} key="screen">Screen name<input className={FIELD} required autoFocus autoComplete="off" value={fields.screenName} onChange={set('screenName')} /></label>}
      <label className={FIELD_LABEL}>Password<input className={FIELD} required type="password" autoComplete="current-password" value={fields.password} onChange={set('password')} /></label>
      {whole && (
        <label className={FIELD_LABEL}>Manual admin password (64 characters)
          <input className={FIELD} required type="password" autoComplete="off" value={fields.masterPassword} onChange={set('masterPassword')} />
        </label>
      )}
      {error && <p className={ERROR} role="alert">{error}</p>}
      <div className="flex items-center justify-end gap-2.5 pt-2">
        <button type="button" className={BTN} onClick={onCancel}>{cancelLabel}</button>
        <button type="submit" className={BTN_PRIMARY} disabled={busy}>{busy ? 'Checking…' : 'Open admin panel'}</button>
      </div>
    </form>
  )
}
