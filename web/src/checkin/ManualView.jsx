import { useState } from 'react'
import Icon from '../ui/Icon.jsx'

const EMPTY = { staffCode: '', reason: 'Forgot card', approver: '', pin: '' }

export default function ManualView({ online, submit }) {
  const [fields, setFields] = useState(EMPTY)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (name) => (e) => setFields({ ...fields, [name]: e.target.value })

  const send = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await submit(fields)
    } catch (problem) {
      setError(`Not recorded. ${problem.message}`)
      setFields((current) => ({ ...current, pin: '' }))
      setBusy(false)
    }
  }

  return (
    <form className="stack" onSubmit={send}>
      <label className="field-label">Staff ID<input className="field" required maxLength={64} autoComplete="off" value={fields.staffCode} onChange={set('staffCode')} /></label>
      <label className="field-label">Why manual?
        <select className="field" value={fields.reason} onChange={set('reason')}>
          <option>Forgot card</option><option>Face not recognised</option><option>Card or camera not working</option><option>Other</option>
        </select>
      </label>
      <div className="two">
        <label className="field-label">Approver username<input className="field" required autoComplete="off" autoCapitalize="none" value={fields.approver} onChange={set('approver')} /></label>
        <label className="field-label">Approver PIN<input className="field" required type="password" inputMode="numeric" autoComplete="off" value={fields.pin} onChange={set('pin')} /></label>
      </div>
      <div className="note"><Icon name="shield" /><span>An approver enters their own PIN. {online ? '' : 'Manual entry needs a connection.'}</span></div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary" type="submit" disabled={busy || !online}>{busy ? 'Sending…' : 'Record attendance'}</button>
    </form>
  )
}
