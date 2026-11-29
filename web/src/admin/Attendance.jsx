import { useState } from 'react'
import { STATUS } from '../lib/api.js'
import { nextWanted } from '../lib/scrollList.js'
import { Badge } from '../ui/common.jsx'
import DateField from '../ui/DateField.jsx'
import ScrollList from '../ui/ScrollList.jsx'
import SearchField from '../ui/SearchField.jsx'
import { BTN_PRIMARY, BTN_SMALL, PANEL, SEGMENTED, SMALL, TABLE, TD, TH } from '../ui/styles.js'
import RecordDialog from './RecordDialog.jsx'
import { Heading, LoadState, useLoad } from './shared.jsx'

const BATCH = 50 // rows asked for at a time while scrolling
const METHOD = { face: 'Face', card: 'Card', manual: 'Manual', admin: 'Admin' }

export default function Attendance({ group, onSignedOut }) {
  const [view, setView] = useState({ date: '', q: '', status: '' })
  const [wanted, setWanted] = useState(BATCH)
  const [picked, setPicked] = useState(new Map())
  const [editing, setEditing] = useState(null)
  const [saved, setSaved] = useState('')
  const query = new URLSearchParams({ ...view, group: group.id, limit: wanted }).toString()
  const load = useLoad(`/admin/records?${query}`, onSignedOut)
  const rows = load.data?.rows ?? []

  // Selection is cleared when the view changes, so a bulk change never reaches hidden rows.
  const change = (next) => {
    setPicked(new Map())
    setSaved('')
    setWanted(BATCH)
    setView((v) => ({ ...v, ...next }))
  }
  const total = load.data?.total ?? 0
  const more = () => setWanted((current) => nextWanted(current, rows.length, total, BATCH))
  // Only ticked people still in the table are changed, also after it reloads.
  const selected = rows.filter((r) => picked.has(r.staffId))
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
        <button type="button" className={BTN_PRIMARY} disabled={selected.length === 0} onClick={() => setEditing(selected)}>
          Set selected{selected.length ? ` (${selected.length})` : ''}
        </button>}>
        Set or correct a record. Every change keeps who, when and why.
      </Heading>
      {saved && <p className={SMALL} role="status">{saved}</p>}
      <LoadState load={load} />
      <div className={PANEL}>
        <div className="p-4 border-b border-line flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center flex-wrap gap-3">
            {/* With no date chosen, the server answers for its own today and says which day that is. */}
            <DateField label="Date" value={view.date || load.data?.date || ''} onChange={(date) => change({ date })} onToday={() => change({ date: '' })} />
            <SearchField label="Search ID or name" placeholder="Search ID or name" value={view.q} onChange={(q) => change({ q })} />
          </div>
          <div className={SEGMENTED} role="group" aria-label="Filter by status">
            {['', ...Object.keys(STATUS)].map((key) => (
              <button key={key || 'all'} type="button" aria-pressed={view.status === key} onClick={() => change({ status: key })}>{key ? STATUS[key].label : 'All'}</button>
            ))}
          </div>
        </div>
        {load.data && (
          <ScrollList key={`${view.date}-${view.q}-${view.status}`} rows={8} label="Attendance records" loaded={rows.length} total={total} onMore={more}>
            <table className={TABLE}>
              <thead><tr>
                <th className={TH}><input type="checkbox" aria-label={`Select all ${rows.length} loaded`} checked={allPicked} onChange={() => setPicked(allPicked ? new Map() : new Map(rows.map((r) => [r.staffId, r])))} /></th>
                <th className={TH}>ID</th><th className={TH}>Name</th><th className={TH}>Class</th><th className={TH}>In</th><th className={TH}>Out</th><th className={TH}>Method</th><th className={TH}>Status</th><th className={TH}><span className="sr-only">Action</span></th>
              </tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.staffId}>
                    <td className={TD}><input type="checkbox" aria-label={`Select ${r.name}`} checked={picked.has(r.staffId)} onChange={() => toggle(r)} /></td>
                    <td className={TD}>{r.code}</td>
                    <td className={`${TD} font-medium text-ink`}>{r.name} {r.edited && <Badge tone="info">Edited</Badge>} {r.clockWarning && <Badge tone="warning">Check screen clock</Badge>}</td>
                    <td className={TD}>{r.class || '—'}</td><td className={TD}>{r.timeIn || '—'}</td><td className={TD}>{r.timeOut || '—'}</td><td className={TD}>{METHOD[r.method] ?? '—'}</td>
                    <td className={TD}><Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge></td>
                    <td className={TD}><button type="button" className={BTN_SMALL} aria-label={`Set attendance for ${r.name}`} onClick={() => setEditing([r])}>Set</button></td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td className={TD} colSpan="9">No records match.</td></tr>}
              </tbody>
            </table>
          </ScrollList>
        )}
      </div>
      {editing && <RecordDialog group={group} date={load.data?.date ?? view.date} people={editing} onClose={() => setEditing(null)} onSaved={done} onSignedOut={onSignedOut} />}
    </>
  )
}
