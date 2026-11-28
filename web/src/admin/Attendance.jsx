import { useEffect, useState } from 'react'
import { STATUS } from '../lib/api.js'
import { Badge } from '../ui/common.jsx'
import RecordDialog from './RecordDialog.jsx'
import { Heading, LoadState, Pager, useLoad } from './shared.jsx'

const LIMIT = 50
const METHOD = { card: 'Card', manual: 'Manual', admin: 'Admin' }

export default function Attendance({ group, onSignedOut }) {
  const [view, setView] = useState({ date: '', q: '', status: '', offset: 0 })
  const [picked, setPicked] = useState(new Map())
  const [editing, setEditing] = useState(null)
  const [saved, setSaved] = useState('')
  const query = new URLSearchParams({ ...view, group: group.id, limit: LIMIT }).toString()
  const load = useLoad(`/admin/records?${query}`, onSignedOut)
  const rows = load.data?.rows ?? []

  // Selection is cleared when the view changes, so a bulk change never reaches hidden rows.
  const change = (next) => {
    setPicked(new Map())
    setSaved('')
    setView((v) => ({ ...v, offset: 0, ...next }))
  }
  // Keep the date box in step with the server's idea of today.
  const serverDate = load.data?.date
  useEffect(() => {
    if (serverDate && !view.date) setView((v) => ({ ...v, date: serverDate }))
  }, [serverDate, view.date])

  const toggle = (row) => {
    const next = new Map(picked)
    if (next.has(row.staffId)) next.delete(row.staffId)
    else next.set(row.staffId, row)
    setPicked(next)
  }
  const allPicked = rows.length > 0 && rows.every((r) => picked.has(r.staffId))
  const done = (count) => {
    setEditing(null)
    setPicked(new Map())
    setSaved(`${count} record(s) changed.`)
    load.reload()
  }

  return (
    <>
      <Heading title="Attendance" actions={
        <button type="button" className="button primary" disabled={picked.size === 0} onClick={() => setEditing([...picked.values()])}>
          Set selected{picked.size ? ` (${picked.size})` : ''}
        </button>}>
        Set or correct a record. Every change keeps who, when and why.
      </Heading>
      <div className="row wrap">
        <input className="field" type="date" aria-label="Date" value={view.date} onChange={(e) => change({ date: e.target.value })} />
        <input className="field" type="search" aria-label="Search name or staff ID" placeholder="Search name or ID" value={view.q} onChange={(e) => change({ q: e.target.value })} />
        <div className="segmented" role="group" aria-label="Filter by status">
          {['', ...Object.keys(STATUS)].map((key) => (
            <button key={key || 'all'} type="button" aria-pressed={view.status === key} onClick={() => change({ status: key })}>{key ? STATUS[key].label : 'All'}</button>
          ))}
        </div>
      </div>
      <p role="status">{saved}</p>
      <LoadState load={load} />
      {load.data && (
        <>
          <div className="panel table-wrap">
            <table>
              <thead><tr>
                <th><input type="checkbox" aria-label="Select all on this page" checked={allPicked} onChange={() => setPicked(allPicked ? new Map() : new Map(rows.map((r) => [r.staffId, r])))} /></th>
                <th>Name</th><th>Staff ID</th><th>Section</th><th>In</th><th>Out</th><th>Method</th><th>Status</th><th><span className="hidden">Action</span></th>
              </tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.staffId}>
                    <td><input type="checkbox" aria-label={`Select ${r.name}`} checked={picked.has(r.staffId)} onChange={() => toggle(r)} /></td>
                    <td>{r.name} {r.edited && <Badge tone="info">Edited</Badge>} {r.clockWarning && <Badge tone="warning">Check screen clock</Badge>}</td>
                    <td>{r.code}</td><td>{r.section}</td><td>{r.timeIn || '—'}</td><td>{r.timeOut || '—'}</td><td>{METHOD[r.method] ?? '—'}</td>
                    <td><Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge></td>
                    <td><button type="button" className="button small" aria-label={`Set attendance for ${r.name}`} onClick={() => setEditing([r])}>Set</button></td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan="9">No records match.</td></tr>}
              </tbody>
            </table>
          </div>
          <Pager total={load.data.total} offset={view.offset} limit={LIMIT} onChange={(offset) => { setPicked(new Map()); setView({ ...view, offset }) }} />
        </>
      )}
      {editing && <RecordDialog group={group} date={load.data?.date ?? view.date} people={editing} onClose={() => setEditing(null)} onSaved={done} onSignedOut={onSignedOut} />}
    </>
  )
}
