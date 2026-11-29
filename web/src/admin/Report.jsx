import ScrollList from '../ui/ScrollList.jsx'
import { useMemo, useState } from 'react'
import { change, fileName, followUp, presetRange } from '../lib/report.js'
import { Badge } from '../ui/common.jsx'
import DateField from '../ui/DateField.jsx'
import Icon from '../ui/Icon.jsx'
import SearchField from '../ui/SearchField.jsx'
import { BLOCK, BTN, BTN_PRIMARY, BTN_SMALL, EMPTY, ERROR, PANEL, SEGMENTED, SMALL, TABLE, TD, TH } from '../ui/styles.js'
import { Heading, LoadState, useLoad } from './shared.jsx'

const PRESETS = [['today', 'Today'], ['7d', '7 days'], ['14d', '14 days'], ['30d', '30 days'], ['month', 'This month'], ['lastMonth', 'Last month'], ['90d', '90 days']]

// Every set of data the report is made of can be pulled as its own CSV file.
const DATASETS = [
  ['attendance', 'Attendance log', 'One row for each person each day: status, times in and out, method, minutes late.'],
  ['checkins', 'Check-in attempts', 'Every attempt a screen sent, matched or not, with the time, method and computer.'],
  ['changes', 'Admin changes', 'Who changed which record, the old and new values, the reason and the time.'],
  ['people', 'Results by person', 'Each person’s days on time, late, excused, absent and not checked in, with rates.'],
  ['classes', 'Results by class', 'Attendance, punctuality and average lateness for each class.'],
  ['daily', 'Daily trend', 'Totals, rates and check-in methods for each day.'],
  ['summary', 'Summary', 'The headline numbers, and when the file was made.'],
]

function KPI({ label, value, hint, badgeTone = '', badgeText, delta }) {
  return (
    <div className={`${BLOCK} flex flex-col gap-2`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted">{label}</span>
        {badgeText && <Badge tone={badgeTone}>{badgeText}</Badge>}
      </div>
      <div className="text-4xl font-semibold tracking-[-0.03em] tabular-nums text-ink">{value}</div>
      <p className="text-xs text-muted">{hint}</p>
      {delta !== undefined && (
        <p className="flex items-center gap-1.5 text-xs text-muted">
          {delta ? <><Badge tone={delta.tone}>{delta.text}</Badge> from the period before</> : 'No earlier records to compare'}
        </p>
      )}
    </div>
  )
}

function DailyChart({ daily }) {
  if (!daily.length) return <p className={EMPTY}>No recorded activity in this date range.</p>
  const maxDay = Math.max(1, ...daily.map((d) => d.onTime + d.late + d.excused + d.absent + d.notCheckedIn))
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end gap-1.5 h-44 pt-2" role="img" aria-label="Daily attendance bar chart">
        {daily.map((d) => {
          const pctH = (n) => `${(n / maxDay) * 100}%`
          const tip = `${d.date}: ${d.onTime} on time, ${d.late} late, ${d.excused} excused, ${d.absent} absent`
          return (
            <div key={d.date} className="flex-1 min-w-[10px] h-full flex flex-col justify-end items-center gap-1" data-tip={tip}>
              <div className="w-full max-w-[28px] h-full flex flex-col justify-end rounded-md overflow-hidden bg-subtle/60">
                {d.absent > 0 && <div className="w-full bg-danger" style={{ height: pctH(d.absent) }} />}
                {d.excused > 0 && <div className="w-full bg-info" style={{ height: pctH(d.excused) }} />}
                {d.late > 0 && <div className="w-full bg-warning" style={{ height: pctH(d.late) }} />}
                {d.onTime > 0 && <div className="w-full bg-success" style={{ height: pctH(d.onTime) }} />}
              </div>
              <span className="text-[10px] text-muted tabular-nums truncate max-w-full">
                {daily.length <= 16 || d === daily[0] || d === daily[daily.length - 1] ? d.date.slice(5) : ''}
              </span>
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-xs bg-success" />On time</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-xs bg-warning" />Late</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-xs bg-info" />Excused</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-xs bg-danger" />Absent</span>
      </div>
    </div>
  )
}

function ArrivalHistogram({ buckets, methods }) {
  const maxCount = Math.max(1, ...buckets.map((b) => b.count))
  const methodRows = [
    ['Face', methods.face ?? 0, 'bg-primary'],
    ['Card', methods.card ?? 0, 'bg-success'],
    ['Manual', methods.manual ?? 0, 'bg-warning'],
    ['Admin', methods.admin ?? 0, 'bg-info'],
  ]
  const totalMethods = Math.max(1, methodRows.reduce((acc, [, n]) => acc + n, 0))

  return (
    <div className="flex flex-col gap-5">
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-muted">Arrival window (15-min buckets)</span>
          <span className={SMALL}>{buckets.length ? `${buckets[0].label} – ${buckets[buckets.length - 1].label}` : 'No arrivals'}</span>
        </div>
        {buckets.length === 0 ? (
          <p className={EMPTY}>No check-in arrival times yet.</p>
        ) : (
          <div className="flex items-end gap-1.5 h-28 pt-2">
            {buckets.map((b) => {
              const onTime = Math.max(0, b.count - b.lateCount)
              return (
                <div key={b.label} className="flex-1 min-w-[14px] h-full flex flex-col justify-end items-center gap-1"
                  data-tip={`${b.label}: ${b.count} arrival(s), ${b.lateCount} late`}>
                  <div className="w-full max-w-[26px] h-full flex flex-col justify-end rounded-md overflow-hidden bg-subtle/60">
                    {b.lateCount > 0 && <div className="w-full bg-warning" style={{ height: `${(b.lateCount / maxCount) * 100}%` }} />}
                    {onTime > 0 && <div className="w-full bg-primary" style={{ height: `${(onTime / maxCount) * 100}%` }} />}
                  </div>
                  <span className="text-[10px] text-muted tabular-nums">{buckets.length <= 10 ? b.label : ''}</span>
                </div>
              )
            })}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2 pt-3 border-t border-line">
        <span className="text-xs font-medium text-muted">Check-in method share</span>
        {methodRows.map(([label, count, color]) => (
          <div key={label} className="grid grid-cols-[68px_minmax(0,1fr)_40px] items-center gap-3 text-xs">
            <span className="font-medium text-ink">{label}</span>
            <div className="h-2 rounded-full bg-subtle overflow-hidden">
              <div className={`h-full rounded-full ${color}`} style={{ width: `${(count / totalMethods) * 100}%` }} />
            </div>
            <span className="text-right font-semibold tabular-nums text-muted">{count}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function Report({ group, onSignedOut }) {
  const [range, setRange] = useState({ from: '', to: '', preset: '14d' }) // empty dates: the server's last 14 days
  const [query, setQuery] = useState('')
  const [exportError, setExportError] = useState('')
  const [exporting, setExporting] = useState('') // what is being prepared

  const params = new URLSearchParams({ group: group.id })
  if (range.from && range.to) {
    params.set('from', range.from)
    params.set('to', range.to)
  }
  const load = useLoad(`/admin/analytics?${params.toString()}`, onSignedOut)
  const data = load.data
  const sum = data?.summary

  const effFrom = range.from || sum?.from || ''
  const effTo = range.to || sum?.to || ''

  const pickPreset = (key) => setRange({ ...presetRange(key, sum?.today || new Date().toLocaleDateString('en-CA')), preset: key })

  // The server names each file, with the screen, the data, the dates and the time made.
  const download = async (what, path, extra, fallback) => {
    setExporting(what)
    setExportError('')
    try {
      const q = new URLSearchParams({ group: group.id, ...extra, ...(effFrom && effTo ? { from: effFrom, to: effTo } : {}) })
      const res = await fetch(`/api/admin/analytics/${path}?${q.toString()}`, { credentials: 'same-origin' })
      if (res.status === 401) {
        onSignedOut()
        return
      }
      if (!res.ok) {
        const err = await res.json().catch(() => null)
        throw new Error(err?.error ?? `Download failed (${res.status}).`)
      }
      const url = URL.createObjectURL(await res.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = fileName(res.headers.get('Content-Disposition'), fallback)
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setExportError(`Not downloaded. ${err.message}`)
    } finally {
      setExporting('')
    }
  }
  const pullCSV = (dataset) => download(dataset, 'csv', { dataset }, `mas-report-${dataset}.${dataset === 'all' ? 'zip' : 'csv'}`)

  const toFollowUp = useMemo(() => followUp(data?.people ?? []), [data?.people])

  const filteredPeople = useMemo(() => {
    const list = data?.people ?? []
    const q = query.trim().toLowerCase()
    if (!q) return list
    return list.filter((p) => `${p.code} ${p.name} ${p.class}`.toLowerCase().includes(q))
  }, [data?.people, query])

  const attended = sum ? sum.totals.on_time + sum.totals.late + sum.totals.excused : 0
  const totalSlots = sum ? attended + sum.totals.absent + sum.totals.not_checked_in : 0

  return (
    <>
      <Heading title="Report" actions={<>
        <button type="button" className={BTN_PRIMARY} disabled={Boolean(exporting) || !sum} onClick={() => pullCSV('all')}>
          <Icon name="download" size={18} />{exporting === 'all' ? 'Preparing…' : 'Download all data (CSV .zip)'}
        </button>
        <button type="button" className={BTN} disabled={Boolean(exporting) || !sum} onClick={() => download('excel', 'export', {}, 'mas-report.xlsx')}>
          {exporting === 'excel' ? 'Preparing…' : 'Excel (.xlsx)'}
        </button>
      </>}>
        Attendance results and data for {group.name}, compared with the period before.
      </Heading>

      <div className={`${BLOCK} !py-4 flex items-center justify-between flex-wrap gap-3`}>
        <div className={SEGMENTED} role="group" aria-label="Quick date range">
          {PRESETS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={range.preset === key} onClick={() => pickPreset(key)}>{label}</button>
          ))}
        </div>
        <div className="flex items-center flex-wrap gap-3">
          <div className="flex items-center gap-2"><span className={SMALL}>From</span><DateField label="From date" value={effFrom} onChange={(from) => setRange({ from, to: effTo || from, preset: 'custom' })} /></div>
          <div className="flex items-center gap-2"><span className={SMALL}>To</span><DateField label="To date" value={effTo} onChange={(to) => setRange({ from: effFrom || to, to, preset: 'custom' })} /></div>
        </div>
      </div>

      {exportError && <p className={ERROR} role="alert">{exportError}</p>}
      <LoadState load={load} />

      {data && (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-4">
            <KPI label="Attendance rate" value={`${sum.attendanceRatePct}%`}
              badgeTone={sum.attendanceRatePct >= 90 ? 'success' : 'warning'} badgeText={`${sum.activeDays} active day(s)`}
              hint={`${attended} of ${totalSlots} person-days present or excused`}
              delta={change(sum.attendanceRatePct, data.previous, 'attendanceRatePct', ' points')} />
            <KPI label="Punctuality rate" value={`${sum.punctualityRatePct}%`}
              badgeTone={sum.punctualityRatePct >= 90 ? 'success' : 'warning'} badgeText={`Avg in ${sum.avgCheckIn || '—'}`}
              hint={`Avg check-out ${sum.avgCheckOut || '—'} · ${sum.totals.on_time} on time`}
              delta={change(sum.punctualityRatePct, data.previous, 'punctualityRatePct', ' points')} />
            <KPI label="Average lateness" value={`${sum.avgLateMinutes} min`}
              badgeTone={sum.totals.late === 0 ? 'success' : 'warning'} badgeText={`${sum.totals.late} late`}
              hint={`${sum.totals.absent} absent · ${sum.totals.excused} excused`}
              delta={change(sum.avgLateMinutes, data.previous, 'avgLateMinutes', ' min', true)} />
            <KPI label="Face & exceptions" value={`${sum.faceCoveragePct}%`}
              badgeTone={sum.faceCoveragePct >= 80 ? 'success' : 'info'} badgeText={`${sum.faceEnrolled}/${sum.totalPeople} face`}
              hint={`${sum.exceptions.manualEntries} manual · ${sum.exceptions.adminEdits} edits · ${sum.exceptions.unmatchedEvents} unmatched`} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <section className={PANEL}>
              <div className="px-6 py-4 border-b border-line">
                <h2 className="text-base font-semibold">Needs follow-up</h2>
                <p className={SMALL}>{toFollowUp.length} of {sum.totalPeople} people had a late, absent or missing day. Most days first.</p>
              </div>
              {toFollowUp.length === 0
                ? <p className="px-6 py-4 text-sm text-muted">Nobody needs following up in this period.</p>
                : (
                  <ScrollList rows={5} label="People who need following up" loaded={toFollowUp.length}>
                    <ul className="divide-y divide-line px-6">
                      {toFollowUp.map((p) => (
                        <li key={p.staffId} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-ink truncate">{p.name}</div>
                            <div className="text-xs text-muted">{p.code} · {p.class} · {p.attendanceRatePct}% attendance</div>
                          </div>
                          <div className="flex items-center flex-wrap justify-end gap-1.5 shrink-0">
                            {p.late > 0 && <Badge tone="warning">{p.late} late</Badge>}
                            {p.absent > 0 && <Badge tone="danger">{p.absent} absent</Badge>}
                            {p.notCheckedIn > 0 && <Badge tone="">{p.notCheckedIn} not checked in</Badge>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </ScrollList>
                )}
            </section>
            <section className={PANEL}>
              <div className="px-6 py-4 border-b border-line">
                <h2 className="text-base font-semibold">Download data (CSV)</h2>
                <p className={SMALL}>For {sum.from} to {sum.to}. File names carry the time made. Card codes and face data are not included.</p>
              </div>
              {/* A fixed menu, so every choice stays in view. */}
                <ul className="divide-y divide-line px-6">
                  {DATASETS.map(([key, title, what]) => (
                    <li key={key} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-ink">{title}</div>
                        <div className="text-xs text-muted">{what}</div>
                      </div>
                      <button type="button" className={BTN_SMALL} disabled={Boolean(exporting)} aria-label={`Download ${title} as CSV`} onClick={() => pullCSV(key)}>
                        <Icon name="download" size={16} />{exporting === key ? 'Preparing…' : 'CSV'}
                      </button>
                    </li>
                  ))}
                </ul>
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className={BLOCK}>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold">Daily attendance trend</h2>
                <span className={SMALL}>{sum.from} to {sum.to}</span>
              </div>
              <DailyChart daily={data.daily} />
            </section>
            <section className={BLOCK}>
              <h2 className="text-base font-semibold mb-4">Arrival peak & check-in methods</h2>
              <ArrivalHistogram buckets={data.arrivalBuckets} methods={sum.methods} />
            </section>
          </div>

          <section className={PANEL}>
            <div className="px-6 py-4 border-b border-line flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="text-base font-semibold">Class breakdown</h2>
                <p className={SMALL}>Lowest punctuality first.</p>
              </div>
            </div>
            <ScrollList rows={5} label="Class breakdown" loaded={data.classes.length}>
              <table className={TABLE}>
                <thead><tr>
                  <th className={TH}>Class</th><th className={TH}>People</th><th className={TH}>On time</th><th className={TH}>Late</th><th className={TH}>Excused</th><th className={TH}>Absent</th><th className={TH}>Attendance</th><th className={TH}>Punctuality</th><th className={TH}>Avg late</th>
                </tr></thead>
                <tbody>
                  {data.classes.map((c) => (
                    <tr key={c.class}>
                      <td className={`${TD} font-medium text-ink`}>{c.class}</td>
                      <td className={TD}>{c.people}</td>
                      <td className={TD}>{c.onTime}</td>
                      <td className={TD}>{c.late}</td>
                      <td className={TD}>{c.excused}</td>
                      <td className={TD}>{c.absent}</td>
                      <td className={TD}>{c.attendanceRatePct}%</td>
                      <td className={TD}>
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 rounded-full bg-subtle overflow-hidden">
                            <div className="h-full rounded-full bg-success" style={{ width: `${c.punctualityRatePct}%` }} />
                          </div>
                          <span>{c.punctualityRatePct}%</span>
                        </div>
                      </td>
                      <td className={TD}>{c.avgLateMinutes} min</td>
                    </tr>
                  ))}
                  {data.classes.length === 0 && <tr><td className={TD} colSpan="9">No class records in this range.</td></tr>}
                </tbody>
              </table>
            </ScrollList>
          </section>

          <section className={PANEL}>
            <div className="px-6 py-4 border-b border-line flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="text-base font-semibold">People performance</h2>
                <p className={SMALL}>Full detail including Attendance Log is included in the Excel export.</p>
              </div>
              <SearchField label="Filter people" placeholder="Filter ID, name or class" value={query} onChange={setQuery} />
            </div>
            <ScrollList key={query} rows={8} label="People performance" loaded={filteredPeople.length}>
              <table className={TABLE}>
                <thead><tr>
                  <th className={TH}>ID</th><th className={TH}>Name</th><th className={TH}>Class</th><th className={TH}>Face</th><th className={TH}>On time</th><th className={TH}>Late</th><th className={TH}>Absent</th><th className={TH}>Avg in</th><th className={TH}>Avg late</th><th className={TH}>Manual / Edits</th>
                </tr></thead>
                <tbody>
                  {filteredPeople.map((p) => (
                    <tr key={p.staffId}>
                      <td className={TD}>{p.code}</td>
                      <td className={`${TD} font-medium text-ink`}>{p.name}</td>
                      <td className={TD}>{p.class}</td>
                      <td className={TD}><Badge tone={p.hasFace ? 'success' : ''}>{p.hasFace ? 'Available' : 'Not available'}</Badge></td>
                      <td className={TD}>{p.onTime}</td>
                      <td className={TD}>{p.late}</td>
                      <td className={TD}>{p.absent}</td>
                      <td className={TD}>{p.avgCheckIn || '—'}</td>
                      <td className={TD}>{p.avgLateMinutes} min</td>
                      <td className={TD}>{p.manualCount} / {p.editCount}</td>
                    </tr>
                  ))}
                  {filteredPeople.length === 0 && <tr><td className={TD} colSpan="10">Nobody matches.</td></tr>}
                </tbody>
              </table>
            </ScrollList>
          </section>
        </>
      )}
    </>
  )
}
