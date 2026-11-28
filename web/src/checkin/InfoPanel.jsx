import { useEffect, useState } from 'react'
import { Badge } from '../ui/common.jsx'

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export default function InfoPanel({ settings, timezone, recent, pending }) {
  const now = useNow()
  // Show the clock in the schedule's time zone, which is what decides "late".
  const zone = timezone
  const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone })
  const date = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: zone })
  const waiting = [...pending].reverse().slice(0, 5)

  const at = (value) => new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone })

  return (
    <section className="info-panel" aria-label="Information">
      <div>
        <div className="bigtime">{time}</div>
        <div className="bigdate">{date}</div>
      </div>
      {settings && (
        <dl className="rules">
          <div><dt>{settings.scheduleName}: late after</dt><dd>{settings.lateAfter}</dd></div>
          <div><dt>Check-out from</dt><dd>{settings.checkoutFrom}</dd></div>
        </dl>
      )}
      <div className="recent">
        <h3>Latest check-ins</h3>
        <ul>
          {waiting.map((e) => (
            <li key={e.id}>
              <span>Card ending {e.cardNumber.slice(-4)}</span><Badge tone="warning">Not updated</Badge><time>{at(e.capturedAt)}</time>
            </li>
          ))}
          {recent.slice(0, 5 - Math.min(waiting.length, 4)).map((r, i) => (
            <li key={`${r.name}-${r.time}-${i}`}>
              <span>{r.name}</span><small>{r.method === 'card' ? 'Card' : 'Manual'}, {r.direction === 'out' ? 'out' : 'in'}</small><time>{r.time}</time>
            </li>
          ))}
        </ul>
        {waiting.length === 0 && recent.length === 0 && <p className="empty">No check-ins yet today.</p>}
      </div>
    </section>
  )
}
