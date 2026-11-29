import { useEffect, useMemo, useState } from 'react'
import { STATUS } from '../lib/api.js'
import { Badge } from '../ui/common.jsx'
import Icon from '../ui/Icon.jsx'
import ScrollList from '../ui/ScrollList.jsx'
import SearchField from '../ui/SearchField.jsx'
import { ALERT, BLOCK, BTN, BTN_PRIMARY, BTN_SMALL, PANEL, SEGMENTED, SMALL, TABLE, TD, TH } from '../ui/styles.js'
import RecordDialog from './RecordDialog.jsx'
import { Heading, LoadState, screenStatus, useLoad } from './shared.jsx'

// The shared table is at least 640 px wide, which cut off this list's Set buttons.
const QUEUE_TABLE = TABLE.replace('min-w-[640px]', 'min-w-[440px]')
const METHOD_LABEL = { face: 'Face', card: 'Card', manual: 'Manual', admin: 'Admin' }

export default function Today({ group, navigate, onSignedOut }) {
  const load = useLoad(`/admin/today?group=${group.id}`, onSignedOut)
  const { reload, data } = load
  const [tab, setTab] = useState('not_checked_in')
  const [query, setQuery] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [picked, setPicked] = useState(new Map())
  const [editing, setEditing] = useState(null)
  const [saved, setSaved] = useState('')

  useEffect(() => {
    const timer = setInterval(reload, 15000)
    return () => clearInterval(timer)
  }, [reload])

  const quiet = data?.screens.filter((s) => s.notUpdated) ?? []
  const warnings = data?.attention?.clockWarnings ?? []
  const effectiveTab = tab === 'warnings' && warnings.length === 0 ? 'not_checked_in' : tab

  const activeRows = useMemo(() => {
    if (!data?.attention) return []
    const base = effectiveTab === 'late'
      ? data.attention.late
      : effectiveTab === 'warnings'
        ? data.attention.clockWarnings
        : data.attention.notCheckedIn
    const q = query.trim().toLowerCase()
    return base.filter((row) => {
      const cls = (row.class || '').trim() || 'Unassigned'
      if (classFilter && cls !== classFilter) return false
      if (!q) return true
      return `${row.code} ${row.name} ${row.class}`.toLowerCase().includes(q)
    })
  }, [data?.attention, effectiveTab, classFilter, query])

  const visibleRows = activeRows
  // Only ticked people still in this list are changed, also after it refreshes.
  const selected = visibleRows.filter((r) => picked.has(r.staffId))
  const allPicked = visibleRows.length > 0 && visibleRows.every((r) => picked.has(r.staffId))

  const resetSelection = () => {
    setPicked(new Map())
  }

  const pickTab = (next) => {
    setTab(next)
    resetSelection()
  }

  const toggleClass = (cls) => {
    setClassFilter((cur) => (cur === cls ? '' : cls))
    resetSelection()
  }

  const toggleRow = (row) => {
    const next = new Map(picked)
    if (next.has(row.staffId)) next.delete(row.staffId)
    else next.set(row.staffId, row)
    setPicked(next)
  }

  const onSaved = (count) => {
    setEditing(null)
    setPicked(new Map())
    setSaved(`${count} record(s) updated.`)
    reload()
  }

  const reg = data?.registered ?? 0
  const sum = data?.summary
  const pct = (n) => (reg > 0 ? `${(n / reg) * 100}%` : '0%')
  const shownStatuses = ['on_time', 'late', 'excused', 'not_checked_in', ...(data?.totals.absent ? ['absent'] : [])]
  const totalMethods = Math.max(1, (data?.methods.face ?? 0) + (data?.methods.card ?? 0) + (data?.methods.manual ?? 0) + (data?.methods.admin ?? 0))
  const methodRows = data ? [
    ['Face', data.methods.face ?? 0, 'bg-primary'],
    ['Card', data.methods.card ?? 0, 'bg-success'],
    ['Manual', data.methods.manual ?? 0, 'bg-warning'],
    ['Admin', data.methods.admin ?? 0, 'bg-info'],
  ] : []

  return (
    <>
      <Heading
        title="Today"
        actions={
          <>
            <button type="button" className={BTN_SMALL} onClick={reload}>
              <Icon name="refresh" size={16} />Refresh
            </button>
            {data && (
              <a className={BTN_SMALL} href={`/api/admin/analytics/export?group=${group.id}&from=${data.date}&to=${data.date}`} download>
                <Icon name="download" size={16} />Export .xlsx
              </a>
            )}
            <button type="button" className={BTN} onClick={() => navigate?.('attendance')}>
              Attendance
            </button>
          </>
        }
      >
        {data
          ? `${group.name} · ${data.date} · Now ${data.schedule.now} (${data.schedule.name}: late after ${data.schedule.lateAfter}, out ${data.schedule.checkoutFrom})`
          : group.name}
      </Heading>

      {saved && <p className={SMALL} role="status">{saved}</p>}
      <LoadState load={load} />

      {data && (
        <>
          {quiet.map((s) => (
            <div className={ALERT} key={s.id}>
              <Icon name="alert" />
              <span className="flex-1"><strong>{s.name}: {screenStatus(s)}.</strong> Counts may be missing check-ins. Verify before marking anyone absent.</span>
              <button type="button" className={BTN_SMALL} onClick={() => navigate?.('screens')}>Screens</button>
            </div>
          ))}
          {data.unmatched > 0 && (
            <div className={ALERT}>
              <Icon name="alert" />
              <span className="flex-1">{data.unmatched} check-in attempt(s) matched no enrolled card or ID today.</span>
              <button type="button" className={BTN_SMALL} onClick={() => navigate?.('attendance')}>Attendance</button>
            </div>
          )}

          <section className={`${BLOCK} flex flex-col gap-4`}>
            <div className="flex items-baseline justify-between flex-wrap gap-3">
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="text-3xl font-semibold tracking-[-0.03em] tabular-nums text-ink">{sum.checkedIn} / {reg}</span>
                <span className="text-sm font-medium text-muted">checked in ({sum.attendanceRate}%)</span>
              </div>
              <div className="flex items-center flex-wrap gap-x-5 gap-y-1 text-xs text-muted tabular-nums">
                <span>Checked out <strong className="text-ink font-semibold">{sum.checkedOut}</strong></span>
                <span>Punctuality <strong className="text-ink font-semibold">{sum.punctualityRate}%</strong></span>
                <span>Avg late <strong className="text-ink font-semibold">{sum.avgLateMinutes} min</strong></span>
              </div>
            </div>

            <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-subtle" role="img" aria-label="Attendance breakdown bar">
              {data.totals.on_time > 0 && <div className="bg-success" style={{ width: pct(data.totals.on_time) }} />}
              {data.totals.late > 0 && <div className="bg-warning" style={{ width: pct(data.totals.late) }} />}
              {data.totals.excused > 0 && <div className="bg-info" style={{ width: pct(data.totals.excused) }} />}
              {data.totals.absent > 0 && <div className="bg-danger" style={{ width: pct(data.totals.absent) }} />}
            </div>

            <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-3 pt-1">
              {shownStatuses.map((key) => {
                const clickable = key === 'not_checked_in' || key === 'late'
                const active = clickable && effectiveTab === key
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={!clickable && !navigate}
                    onClick={() => (clickable ? pickTab(key) : navigate?.('attendance'))}
                    className={`flex flex-col items-start gap-2 p-3 rounded-lg border text-left transition-colors ${active ? 'border-primary bg-primary-soft/30' : 'border-line bg-surface/60 hover:bg-subtle'}`}
                  >
                    <Badge tone={STATUS[key].tone}>{STATUS[key].label}</Badge>
                    <span className="text-2xl font-semibold tabular-nums text-ink">{data.totals[key]}</span>
                  </button>
                )
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-6 items-start">
            <section className={PANEL} aria-label="Needs attention">
              <div className="p-4 border-b border-line flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className={SEGMENTED} role="group" aria-label="Queue filter">
                    <button type="button" aria-pressed={effectiveTab === 'not_checked_in'} onClick={() => pickTab('not_checked_in')}>
                      Not checked in ({data.attention.notCheckedIn.length})
                    </button>
                    <button type="button" aria-pressed={effectiveTab === 'late'} onClick={() => pickTab('late')}>
                      Late ({data.attention.late.length})
                    </button>
                    {warnings.length > 0 && (
                      <button type="button" aria-pressed={effectiveTab === 'warnings'} onClick={() => pickTab('warnings')}>
                        Clock warnings ({warnings.length})
                      </button>
                    )}
                  </div>
                  {selected.length > 0 && (
                    <button type="button" className={BTN_PRIMARY} onClick={() => setEditing(selected)}>
                      Set selected ({selected.length})
                    </button>
                  )}
                </div>

                <div className="flex items-center flex-wrap gap-2.5">
                  <SearchField label="Filter people" placeholder="Search ID, name or class" value={query} onChange={(v) => { setQuery(v); resetSelection() }} />
                  {classFilter && (
                    <button type="button" className={BTN_SMALL} onClick={() => toggleClass(classFilter)}>
                      Class: {classFilter} ×
                    </button>
                  )}
                </div>
              </div>

              <ScrollList key={`${effectiveTab}-${classFilter}-${query}`} rows={5} label="People to follow up" loaded={visibleRows.length}>
                <table className={QUEUE_TABLE}>
                  <thead>
                    <tr>
                      <th className={TH}>
                        <input
                          type="checkbox"
                          aria-label={`Select all ${visibleRows.length} in this list`}
                          checked={allPicked}
                          onChange={() => setPicked(allPicked ? new Map() : new Map(visibleRows.map((r) => [r.staffId, r])))}
                        />
                      </th>
                      <th className={TH}>ID</th>
                      <th className={TH}>Name</th>
                      <th className={TH}>Class</th>
                      {effectiveTab !== 'not_checked_in' && <th className={TH}>Arrival</th>}
                      <th className={TH}><span className="sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => (
                      <tr key={row.staffId}>
                        <td className={TD}>
                          <input type="checkbox" aria-label={`Select ${row.name}`} checked={picked.has(row.staffId)} onChange={() => toggleRow(row)} />
                        </td>
                        <td className={TD}>{row.code}</td>
                        <td className={`${TD} font-medium text-ink`}>
                          {row.name}
                          {row.edited && <> <Badge tone="info">Edited</Badge></>}
                          {row.clockWarning && <> <Badge tone="warning">Clock warning</Badge></>}
                        </td>
                        <td className={TD}>{row.class || '—'}</td>
                        {effectiveTab !== 'not_checked_in' && (
                          <td className={TD}>
                            {row.timeIn || '—'}
                            {row.lateMinutes > 0 && <span className="ml-1.5 text-warning font-medium">+{row.lateMinutes}m</span>}
                          </td>
                        )}
                        <td className={`${TD} text-right`}>
                          <button type="button" className={BTN_SMALL} onClick={() => setEditing([row])}>Set</button>
                        </td>
                      </tr>
                    ))}
                    {visibleRows.length === 0 && (
                      <tr>
                        <td className={`${TD} text-muted`} colSpan={effectiveTab !== 'not_checked_in' ? 6 : 5}>
                          {activeRows.length === 0 && !query && !classFilter ? 'Nobody requires follow-up in this queue.' : 'No matching people.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </ScrollList>

            </section>

            <div className="flex flex-col gap-5">
              <section className={PANEL} aria-label="Recent check-ins">
                <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-ink">Recent check-ins</h2>
                  <span className="text-xs text-muted">{data.recent.length} latest</span>
                </div>
                <ScrollList rows={5} label="Recent check-ins" loaded={data.recent.length}>
                <div data-rows className="divide-y divide-line/80 px-5">
                  {data.recent.map((e, i) => (
                    <div key={`${e.staffId}-${e.time}-${i}`} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <div className="font-medium text-ink truncate">{e.name}</div>
                        <div className="text-xs text-muted">{METHOD_LABEL[e.method] ?? e.method} · {e.direction === 'out' ? 'Check-out' : 'Check-in'}</div>
                      </div>
                      <time className="font-semibold tabular-nums text-ink shrink-0">{e.time}</time>
                    </div>
                  ))}
                  {data.recent.length === 0 && <p className="py-4 text-sm text-muted">No check-ins recorded today.</p>}
                </div>
                </ScrollList>
              </section>

              <section className={PANEL} aria-label="Class breakdown">
                <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-ink">By class</h2>
                  <span className="text-xs text-muted">Click to filter</span>
                </div>
                <ScrollList rows={5} label="Classes" loaded={data.classes.length}>
                <div data-rows className="divide-y divide-line/80 px-5">
                  {data.classes.map((c) => {
                    const selected = classFilter === c.class
                    return (
                      <button
                        key={c.class}
                        type="button"
                        onClick={() => toggleClass(c.class)}
                        className={`w-full text-left py-2.5 flex flex-col gap-1.5 transition-colors ${selected ? 'text-primary' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="font-medium truncate">{c.class}</span>
                          <span className="text-xs tabular-nums text-muted shrink-0">
                            {c.checkedIn}/{c.total} in{c.late > 0 ? ` · ${c.late} late` : ''}{c.notCheckedIn > 0 ? ` · ${c.notCheckedIn} missing` : ''}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${c.rate}%` }} />
                        </div>
                      </button>
                    )
                  })}
                  {data.classes.length === 0 && <p className="py-4 text-sm text-muted">No people enrolled yet.</p>}
                </div>
                </ScrollList>
              </section>

              <section className={`${BLOCK} flex flex-col gap-3`}>
                <h2 className="text-sm font-semibold text-ink">Check-in methods</h2>
                <div className="flex flex-col gap-2.5">
                  {methodRows.map(([label, count, color]) => (
                    <div key={label} className="grid grid-cols-[64px_minmax(0,1fr)_32px] items-center gap-3 text-xs">
                      <span className="text-muted font-medium">{label}</span>
                      <div className="h-2 rounded-full bg-subtle overflow-hidden">
                        <div className={`h-full rounded-full ${color}`} style={{ width: `${(count / totalMethods) * 100}%` }} />
                      </div>
                      <strong className="text-right font-semibold tabular-nums text-ink">{count}</strong>
                    </div>
                  ))}
                </div>
              </section>

              <section className={`${BLOCK} flex flex-col gap-2.5`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-ink">Connected computers</h2>
                  <button type="button" className={BTN_SMALL} onClick={() => navigate?.('screens')}>Manage</button>
                </div>
                <div className="divide-y divide-line/80">
                  {data.screens.map((s) => (
                    <div className="flex justify-between items-center gap-3 py-2 first:pt-0.5 last:pb-0" key={s.id}>
                      <span className="text-sm font-medium text-ink">{s.name}</span>
                      <Badge tone={s.notUpdated ? 'warning' : 'success'}>{s.notUpdated ? screenStatus(s) : 'Updated'}</Badge>
                    </div>
                  ))}
                  {data.screens.length === 0 && <small className={SMALL}>No computer is connected yet.</small>}
                </div>
              </section>
            </div>
          </div>
        </>
      )}

      {editing && data && (
        <RecordDialog group={group} date={data.date} people={editing} onClose={() => setEditing(null)} onSaved={onSaved} onSignedOut={onSignedOut} />
      )}
    </>
  )
}
