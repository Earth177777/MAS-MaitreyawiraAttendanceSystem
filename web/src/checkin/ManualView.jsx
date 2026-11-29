import { useState } from 'react'
import Select from '../ui/Select.jsx'
import { BTN_PRIMARY, ERROR, FIELD, FIELD_LABEL, NOTE } from '../ui/styles.js'

const REASONS = ['Forgot card', 'Face not recognised', 'Card or camera not working', 'Other'].map((r) => ({ value: r, label: r }))
const EMPTY = { cardCode: '', reason: 'Forgot card' }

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
      setBusy(false)
    }
  }

  return (
    <form className="flex flex-col gap-4 compact:gap-2.5 pt-1" onSubmit={send}>
      {/* On short or narrow screens the first two fields share a row, so the whole form stays in view. */}
      <div className="flex flex-col gap-4 compact:grid compact:grid-cols-2 compact:gap-2.5 compact:items-start">
      <label className={FIELD_LABEL}>Card code<input className={FIELD} required maxLength={64} autoComplete="off" value={fields.cardCode} onChange={set('cardCode')} /></label>
      <div className={FIELD_LABEL}>Why manual?
        <Select label="Why manual?" value={fields.reason} options={REASONS} onChange={(reason) => setFields({ ...fields, reason })} />
      </div>
      </div>
      {!online && <p className={NOTE}>Manual entry needs a connection.</p>}
      {error && <p className={ERROR} role="alert">{error}</p>}
      <button className={BTN_PRIMARY} type="submit" disabled={busy || !online}>{busy ? 'Sending…' : 'Record attendance'}</button>
    </form>
  )
}
