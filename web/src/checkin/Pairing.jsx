import { useState } from 'react'
import { api } from '../lib/api.js'
import { Brand, Credit, ThemeButton } from '../ui/common.jsx'
import { BTN_PRIMARY, ERROR, FIELD, FIELD_LABEL, LOGIN_BG, TOPBAR } from '../ui/styles.js'

export default function Pairing({ onPaired, onLogoTap }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const connect = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const reply = await api('/connect', { method: 'POST', body: { name, code } })
      // Save this computer's own key at once. The code cannot be used a second time.
      onPaired(reply.token, { screen: reply.screen })
    } catch (problem) {
      setError(problem.message)
      setBusy(false)
    }
  }

  return (
    <div className={`flex flex-col min-h-dvh ${LOGIN_BG}`}>
      <div className="fixed top-4 right-4 z-[2]"><ThemeButton /></div>
      <div className="w-[min(460px,calc(100%-32px))] m-auto bg-panel border border-line rounded-xl shadow-xl flex flex-col overflow-hidden">
        <header className={`${TOPBAR} border-b border-line`}><Brand subtitle="Connect this screen" onTap={onLogoTap} /></header>
        <div className="flex flex-col gap-5 p-7">
          <form className="flex flex-col gap-4" onSubmit={connect}>
            <label className={FIELD_LABEL}>Screen name
              <input className={FIELD} required maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className={FIELD_LABEL}>6-digit code from your password app
              <input className={`code-input ${FIELD} min-h-[72px] text-[34px] font-semibold tracking-[0.14em] text-center tabular-nums`}
                required inputMode="numeric" autoComplete="one-time-code" maxLength={7}
                value={code.replace(/(\d{3})(?=\d)/, '$1 ')} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            </label>
            <button className={BTN_PRIMARY} type="submit" disabled={busy || code.length !== 6 || !name.trim()}>{busy ? 'Connecting…' : 'Connect screen'}</button>
          </form>
          {error && <p className={ERROR} role="alert">{error}</p>}
        </div>
      </div>
      <Credit />
    </div>
  )
}
