import { useEffect, useState } from 'react'
import { latestPerson } from '../lib/latestPerson.js'
import { ScreenAvatar } from '../ui/Avatar.jsx'
import { Badge } from '../ui/common.jsx'
import { SMALL } from '../ui/styles.js'
import LatestPhoto from './LatestPhoto.jsx'

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export default function InfoPanel({ code, motivation, settings, timezone, recent, pending }) {
  const now = useNow()
  // Show the clock in the schedule's time zone, which is what decides "late".
  const zone = timezone
  const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone })
  const date = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: zone })
  const waiting = [...pending].reverse().slice(0, 5)
  const latest = latestPerson(recent, pending)

  const at = (value) => new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone })

  return (
    <section className="flex flex-col gap-[clamp(12px,2vh,24px)] min-w-0 min-h-0 justify-between" aria-label="Information">
      <div className="shrink-0 p-[clamp(16px,2.6vh,32px)] bg-panel border border-line rounded-xl flex flex-col gap-[clamp(10px,2vh,24px)]">
        <div className="flex items-center justify-between gap-5 max-[900px]:gap-3">
        <div className="min-w-0">
          <div className="text-[clamp(56px,min(8vw,19vh),168px)] max-[900px]:text-[40px] font-semibold leading-[0.9] tracking-[-0.045em] tabular-nums text-ink">{time}</div>
          <div className="mt-4 compact:mt-1.5 text-[clamp(18px,2vw,26px)] max-[900px]:text-sm font-medium text-muted tracking-[-0.01em]">{date}</div>
        </div>
        {latest && <LatestPhoto key={`${latest.staffId ?? latest.name}-${latest.time}`} code={code} person={latest} />}
        </div>
        <p key={motivation} className="motivation shrink-0 m-0 pt-[clamp(8px,1.6vh,20px)] max-[900px]:pt-2 border-t border-line text-[clamp(18px,1.9vw,28px)] max-[900px]:text-sm font-semibold leading-snug tracking-[-0.01em] text-primary line-clamp-2 animate-[fade_.5s_ease-out]">{motivation}</p>
        {settings && (
          <dl className="grid grid-cols-2 gap-6 pt-[clamp(8px,1.6vh,20px)] border-t border-line max-[900px]:hidden">
            <div>
              <dt className="text-xs font-medium text-muted">{settings.scheduleName}: late after</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">{settings.lateAfter}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted">Check-out from</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">{settings.checkoutFrom}</dd>
            </div>
          </dl>
        )}
      </div>
      <div className="flex flex-col min-h-0 p-[clamp(12px,2vh,24px)] bg-panel border border-line rounded-xl max-[900px]:hidden">
        <div className="shrink-0 flex items-center justify-between pb-3 compact:pb-1.5 mb-1 border-b border-line">
          <h3 className="text-sm font-semibold tracking-[-0.01em] text-ink">Latest check-ins</h3>
          <span className="text-xs text-muted">Today</span>
        </div>
        {/* The list takes the height that is left, and scrolls inside its box. */}
        <ul className="min-h-0 overflow-y-auto divide-y divide-line">
          {waiting.map((e) => (
            <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto_64px] items-center gap-4 py-[clamp(4px,0.8vh,12px)]">
              <span className="font-medium truncate">{e.method === 'face' ? (e.staffName ? `${e.staffName} (Face)` : 'Face check-in') : `Card ending ${e.cardNumber.slice(-4)}`}</span>
              <Badge tone="warning">Not updated</Badge>
              <time className="text-right font-semibold tabular-nums text-sm">{at(e.capturedAt)}</time>
            </li>
          ))}
          {recent.slice(0, 5 - Math.min(waiting.length, 4)).map((r, i) => (
            <li key={`${r.name}-${r.time}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto_64px] items-center gap-4 py-[clamp(4px,0.8vh,12px)]">
              <span className="flex items-center gap-3 min-w-0">
                <ScreenAvatar code={code} staffId={r.staffId} version={r.photo} name={r.name} className="w-9 h-9 compact:w-7 compact:h-7 rounded-full text-xs" />
                <span className="font-medium truncate">{r.name}</span>
              </span>
              <small className={SMALL}>{r.method === 'card' ? 'Card' : r.method === 'face' ? 'Face' : 'Manual'}, {r.direction === 'out' ? 'out' : 'in'}</small>
              <time className="text-right font-semibold tabular-nums text-sm">{r.time}</time>
            </li>
          ))}
        </ul>
        {waiting.length === 0 && recent.length === 0 && <p className="py-4 text-sm text-muted">No check-ins yet today.</p>}
      </div>
    </section>
  )
}
