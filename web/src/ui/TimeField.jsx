import { useEffect, useRef, useState } from 'react'
import { stepIndex } from '../lib/pickers.js'
import Icon from './Icon.jsx'
import PickerDialog from './PickerDialog.jsx'
import { BTN, BTN_PRIMARY, CHOICE_LIST, SMALL, TRIGGER } from './styles.js'

const two = (n) => String(n).padStart(2, '0')
const HOURS = Array.from({ length: 24 }, (_, i) => two(i))
const MINUTES = Array.from({ length: 60 }, (_, i) => two(i))

function Column({ label, values, value, onPick, start }) {
  const list = useRef(null)
  const index = Math.max(0, values.indexOf(value))
  useEffect(() => {
    list.current.children[index]?.scrollIntoView({ block: 'center' })
  }, []) // eslint-disable-line
  return (
    <div className="flex flex-col gap-1.5 min-h-0">
      <small className={SMALL}>{label}</small>
      <div ref={list} className={`${CHOICE_LIST} h-[260px] max-h-[40dvh] border border-line rounded-xl bg-subtle/40 [&_button]:justify-center`} role="listbox" aria-label={label} onKeyDown={(e) => {
        const next = stepIndex(index, e.key, values.length)
        if (next === null) return
        e.preventDefault()
        onPick(values[next])
        list.current.children[next].focus()
      }}>
        {values.map((v, i) => (
          <button key={v} type="button" role="option" aria-selected={v === value} tabIndex={i === index ? 0 : -1}
            data-start={start && i === index ? true : undefined} onClick={() => onPick(v)}>{v}</button>
        ))}
      </div>
    </div>
  )
}

function Clock({ value, required, onCancel, onSet }) {
  const [hour, setHour] = useState(value.slice(0, 2))
  const [minute, setMinute] = useState(value.slice(3, 5))
  const ready = hour !== '' && minute !== ''
  return (
    <>
      <div className="grid grid-cols-2 gap-3 min-h-0">
        <Column label="Hour" values={HOURS} value={hour} start onPick={(h) => { setHour(h); if (!minute) setMinute('00') }} />
        <Column label="Minute" values={MINUTES} value={minute} onPick={(m) => { setMinute(m); if (!hour) setHour('00') }} />
      </div>
      <div className="flex items-center justify-end flex-wrap gap-2.5 pt-1">
        {!required && <button type="button" className={`${BTN} px-3.5 whitespace-nowrap`} onClick={() => onSet('')}>No time</button>}
        <button type="button" className={`${BTN} px-3.5 whitespace-nowrap`} onClick={onCancel}>Cancel</button>
        <button type="button" className={`${BTN_PRIMARY} px-3.5 whitespace-nowrap`} disabled={!ready} onClick={() => onSet(`${hour}:${minute}`)}>{ready ? `Set ${hour}:${minute}` : 'Set time'}</button>
      </div>
    </>
  )
}

// value and onChange use 24-hour 'HH:MM', or '' when a time may be left out.
export default function TimeField({ label, value, onChange, required = false }) {
  const [open, setOpen] = useState(false)
  const text = value || 'Not set'
  return (
    <>
      <button type="button" className={TRIGGER} aria-haspopup="dialog" aria-label={`${label}: ${text}`} onClick={() => setOpen(true)}>
        <span>{text}</span><Icon name="clock" size={18} />
      </button>
      {open && (
        <PickerDialog title={label} onClose={() => setOpen(false)} className="!w-[min(360px,calc(100vw-24px))]">
          <Clock value={value} required={required} onCancel={() => setOpen(false)} onSet={(next) => { setOpen(false); onChange(next) }} />
        </PickerDialog>
      )}
    </>
  )
}
