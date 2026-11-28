import { useState } from 'react'
import { api } from '../lib/api.js'
import { Brand, Credit, ThemeButton } from '../ui/common.jsx'

const KEY_LENGTH = 64

export default function Pairing({ onPaired, onLogoTap }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const cleanKey = key.replace(/[\s-]/g, '').toLowerCase()

  const run = async (work) => {
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (problem) {
      setError(problem.message)
      setBusy(false)
    }
  }

  const connectWithCode = (e) => {
    e.preventDefault()
    run(async () => {
      const reply = await api('/connect', { method: 'POST', body: { name, code } })
      // Save this computer's own key at once. The code cannot be used a second time.
      onPaired(reply.token, { screen: reply.screen })
    })
  }

  const connectWithKey = (e) => {
    e.preventDefault()
    run(async () => {
      // The group's key is exchanged for a key that belongs to this computer only.
      const reply = await api('/connect', { method: 'POST', body: { key: cleanKey } })
      onPaired(reply.token, { screen: reply.screen })
    })
  }

  return (
    <div className="page login-page">
      <div className="corner"><ThemeButton /></div>
      <div className="shell narrow">
        <header className="topbar"><Brand subtitle="Connect this screen" onTap={onLogoTap} /></header>
        <div className="stack pad">
          <form className="stack" onSubmit={connectWithCode}>
            <label className="field-label">Screen name
              <input className="field" required maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="field-label">6-digit code from your password app
              <input className="field code-input" required inputMode="numeric" autoComplete="one-time-code" maxLength={7}
                value={code.replace(/(\d{3})(?=\d)/, '$1 ')} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            </label>
            <button className="button primary" type="submit" disabled={busy || code.length !== 6 || !name.trim()}>{busy ? 'Connecting…' : 'Connect screen'}</button>
          </form>
          {error && <p className="error" role="alert">{error}</p>}
          <details>
            <summary>No rotating code? Use the long manual key</summary>
            <form className="stack" onSubmit={connectWithKey}>
              <label className="field-label">Manual key
                <textarea className="field key-input" rows="3" autoComplete="off" autoCapitalize="none" spellCheck="false" value={key} onChange={(e) => setKey(e.target.value)} />
              </label>
              <small>{Math.min(cleanKey.length, KEY_LENGTH)} of {KEY_LENGTH} characters{cleanKey.length > KEY_LENGTH ? ', which is too many' : ''}</small>
              <button className="button" type="submit" disabled={busy || cleanKey.length !== KEY_LENGTH}>Connect with manual key</button>
            </form>
          </details>
        </div>
      </div>
      <Credit />
    </div>
  )
}
