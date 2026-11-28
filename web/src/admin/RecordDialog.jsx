import { useState } from 'react'
import { api, STATUS } from '../lib/api.js'
import { Dialog, screenStatus, useLoad } from './shared.jsx'

const describe = (v) => [STATUS[v.status]?.label ?? v.status, v.timeIn && `in ${v.timeIn}`, v.timeOut && `out ${v.timeOut}`].filter(Boolean).join(', ')

function History({ date, staffId, onSignedOut }) {
  const load = useLoad(`/admin/records/history?date=${date}&staffId=${staffId}`, onSignedOut)
  if (load.error) return <p className="error">History could not be loaded. {load.error}</p>
  if (!load.data) return <small>Loading history…</small>
  return (
    <div className="history">
      {load.data.rows.map((h, i) => (
        <div key={i}>{new Date(h.at).toLocaleString('en-GB')} · {h.by} changed “{describe(h.old)}” to “{describe(h.new)}”. Reason: {h.reason}</div>
      ))}
      {load.data.rows.length === 0 && <div>No changes yet.</div>}
    </div>
  )
}

export default function RecordDialog({ group, date, people, onClose, onSaved, onSignedOut }) {
  const one = people.length === 1 ? people[0] : null
  const [fields, setFields] = useState({
    status: one && one.status !== 'not_checked_in' ? one.status : 'excused',
    timeIn: one?.timeIn ?? '', timeOut: one?.timeOut ?? '', reason: '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const devices = useLoad(`/admin/devices?group=${group.id}`, onSignedOut)
  const quiet = devices.data?.rows.filter((s) => s.notUpdated) ?? []
  const came = fields.status === 'on_time' || fields.status === 'late'
  const set = (name) => (e) => setFields({ ...fields, [name]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const body = { groupId: group.id, date, staffIds: people.map((p) => p.staffId), status: fields.status, reason: fields.reason }
    // With several people, each keeps their own times.
    if (came && one) Object.assign(body, { timeIn: fields.timeIn, timeOut: fields.timeOut })
    try {
      const reply = await api('/admin/records', { method: 'POST', body })
      onSaved(reply.updated)
    } catch (problem) {
      if (problem.status === 401) onSignedOut()
      setError(`Not saved. ${problem.message}`)
      setBusy(false)
    }
  }

  return (
    <Dialog title="Set attendance" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <small>{one ? `${one.name} · ${one.code}` : `${people.length} people selected`} · {date}</small>
        <label className="field-label">Status
          <select className="field" value={fields.status} onChange={set('status')}>
            {['on_time', 'late', 'excused', 'absent'].map((key) => <option key={key} value={key}>{STATUS[key].label}</option>)}
          </select>
        </label>
        {fields.status === 'absent' && quiet.map((s) => (
          <p className="note warning" key={s.id}>{s.name}: {screenStatus(s)}. A check-in made there may not have arrived yet.</p>
        ))}
        {came && one && (
          <div className="two">
            <label className="field-label">Time in<input className="field" type="time" value={fields.timeIn} onChange={set('timeIn')} /></label>
            <label className="field-label">Time out<input className="field" type="time" value={fields.timeOut} onChange={set('timeOut')} /></label>
          </div>
        )}
        <label className="field-label">Reason (required)<textarea className="field" required maxLength={500} rows="2" placeholder="Example: sick note received" value={fields.reason} onChange={set('reason')} /></label>
        {one && <History date={date} staffId={one.staffId} onSignedOut={onSignedOut} />}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row end">
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save change'}</button>
        </div>
      </form>
    </Dialog>
  )
}
