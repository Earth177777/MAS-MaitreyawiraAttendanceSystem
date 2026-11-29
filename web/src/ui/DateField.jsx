import { useEffect, useRef, useState } from 'react'
import { addMonths, calendarKey, monthGrid } from '../lib/pickers.js'
import Icon from './Icon.jsx'
import PickerDialog from './PickerDialog.jsx'
import { BTN, ICON_BTN, TRIGGER } from './styles.js'

const format = (iso, options) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(new Date(`${iso}T00:00:00Z`))
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function Calendar({ value, onPick }) {
  const start = value || new Date().toLocaleDateString('en-CA')
  const [cursor, setCursor] = useState(start)
  const grid = useRef(null)
  const moveFocus = useRef(false)
  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    grid.current.querySelector(`[data-date="${cursor}"]`)?.focus()
  }, [cursor])

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={`${ICON_BTN} !w-9 !min-h-[36px]`} aria-label="Previous month" onClick={() => setCursor(addMonths(cursor, -1))}><Icon name="left" size={18} /></button>
        <strong className="text-sm font-semibold" aria-live="polite">{format(cursor, { month: 'long', year: 'numeric' })}</strong>
        <button type="button" className={`${ICON_BTN} !w-9 !min-h-[36px]`} aria-label="Next month" onClick={() => setCursor(addMonths(cursor, 1))}><Icon name="right" size={18} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center" aria-hidden="true">
        {WEEKDAYS.map((d) => <span key={d} className="text-[11px] font-semibold uppercase tracking-wide text-muted py-1">{d}</span>)}
      </div>
      <div ref={grid} className="grid grid-cols-7 gap-1 text-center" onKeyDown={(e) => {
        const next = calendarKey(cursor, e.key)
        if (!next) return
        e.preventDefault()
        moveFocus.current = true
        setCursor(next)
      }}>
        {monthGrid(cursor.slice(0, 7)).map((day) => (
          <button key={day.date} type="button" data-date={day.date}
            className={`min-h-[38px] p-0 border border-transparent rounded-lg text-[13px] transition-colors hover:border-primary aria-[pressed=true]:bg-primary aria-[pressed=true]:text-white aria-[pressed=true]:font-semibold ${day.inMonth ? 'bg-subtle/60 text-ink' : 'bg-transparent text-muted/60'}`}
            tabIndex={day.date === cursor ? 0 : -1} data-start={day.date === start ? true : undefined}
            aria-pressed={day.date === value} aria-label={format(day.date, { dateStyle: 'full' })} onClick={() => onPick(day.date)}>
            {Number(day.date.slice(8))}
          </button>
        ))}
      </div>
    </>
  )
}

// value and onChange use 'YYYY-MM-DD'. onToday, when given, asks for the server's own today.
export default function DateField({ label, value, onChange, onToday }) {
  const [open, setOpen] = useState(false)
  const text = value ? format(value, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Choose a date'
  return (
    <>
      <button type="button" className={TRIGGER} aria-haspopup="dialog" aria-label={`${label}: ${text}`} onClick={() => setOpen(true)}>
        <span>{text}</span><Icon name="calendar" size={18} />
      </button>
      {open && (
        <PickerDialog title={label} onClose={() => setOpen(false)}>
          <Calendar value={value} onPick={(next) => { setOpen(false); onChange(next) }} />
          {onToday && <button type="button" className={BTN} onClick={() => { setOpen(false); onToday() }}>Back to today</button>}
        </PickerDialog>
      )}
    </>
  )
}
