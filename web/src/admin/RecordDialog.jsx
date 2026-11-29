import { useState } from 'react'
import { api, STATUS } from '../lib/api.js'
import Select from '../ui/Select.jsx'
import { ALERT, BTN, BTN_PRIMARY, ERROR, FIELD, FIELD_LABEL, SMALL } from '../ui/styles.js'
import TimeField from '../ui/TimeField.jsx'
import { Dialog, screenStatus, useLoad } from './shared.jsx'

const describe = (v) => [STATUS[v.status]?.label ?? v.status, v.timeIn && `in ${v.timeIn}`, v.timeOut && `out ${v.timeOut}`].filter(Boolean).join(', ')

function History({ date, staffId, onSignedOut }) {
  const load = useLoad(`/admin/records/history?date=${date}&staffId=${staffId}`, onSignedOut)
  if (load.error) return <p className={ERROR}>History could not be loaded. {load.error}</p>
  if (!load.data) return <small className={SMALL}>Loading history…</small>
  return (
    <div className="flex flex-col gap-2 max-h-40 overflow-auto p-3.5 border border-line rounded-xl bg-subtle/50 text-muted text-[13px]">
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
  const put = (name) => (value) => setFields({ ...fields, [name]: value })
  const set = (name) => (e) => put(name)(e.target.value)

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
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <small className={SMALL}>{one ? `${one.name} · ${one.code}` : `${people.length} people selected`} · {date}</small>
        <div className={FIELD_LABEL}>Status
          <Select label="Status" value={fields.status} onChange={put('status')} options={['on_time', 'late', 'excused', 'absent'].map((key) => ({ value: key, label: STATUS[key].label }))} />
        </div>
        {fields.status === 'absent' && quiet.map((s) => (
          <p className={ALERT} key={s.id}>{s.name}: {screenStatus(s)}. A check-in made there may not have arrived yet.</p>
        ))}
        {came && one && (
          <div className="grid grid-cols-2 max-[520px]:grid-cols-1 gap-4 items-start">
            <div className={FIELD_LABEL}>Time in<TimeField label="Time in" value={fields.timeIn} onChange={put('timeIn')} /></div>
            <div className={FIELD_LABEL}>Time out<TimeField label="Time out" value={fields.timeOut} onChange={put('timeOut')} /></div>
          </div>
        )}
        <label className={FIELD_LABEL}>Reason (required)<textarea className={FIELD} required maxLength={500} rows="2" placeholder="Example: sick note received" value={fields.reason} onChange={set('reason')} /></label>
        {one && <History date={date} staffId={one.staffId} onSignedOut={onSignedOut} />}
        {error && <p className={ERROR} role="alert">{error}</p>}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button type="button" className={BTN} onClick={onClose}>Cancel</button>
          <button type="submit" className={BTN_PRIMARY} disabled={busy}>{busy ? 'Saving…' : 'Save change'}</button>
        </div>
      </form>
    </Dialog>
  )
}
