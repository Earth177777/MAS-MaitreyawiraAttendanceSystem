import { useEffect, useRef, useState } from 'react'
import { filterOptions, stepIndex, typeAhead } from '../lib/pickers.js'
import Icon from './Icon.jsx'
import PickerDialog from './PickerDialog.jsx'
import { CHOICE_LIST, FIELD, SMALL, TRIGGER } from './styles.js'

function Choices({ options, value, onPick, searchable }) {
  const [query, setQuery] = useState('')
  const shown = searchable ? filterOptions(options, query) : options
  const chosen = Math.max(0, shown.findIndex((o) => String(o.value) === String(value)))
  const [active, setActive] = useState(chosen)
  const list = useRef(null)
  const current = Math.min(active, shown.length - 1)
  const focusAt = (index) => {
    setActive(index)
    list.current.children[index]?.focus()
  }
  useEffect(() => {
    list.current.children[chosen]?.scrollIntoView({ block: 'center' })
  }, []) // eslint-disable-line

  const onKeyDown = (e) => {
    let next = stepIndex(current, e.key, shown.length)
    if (next === null && e.key.length === 1 && e.key !== ' ') {
      const found = typeAhead(shown.map((o) => o.label), current, e.key)
      if (found >= 0) next = found
    }
    if (next === null) return
    e.preventDefault()
    focusAt(next)
  }

  return (
    <>
      {searchable && (
        <input className={`${FIELD} w-full`} type="text" data-start aria-label="Search the choices" placeholder="Type to search" autoComplete="off" value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && shown.length) { e.preventDefault(); focusAt(0) }
            if (e.key === 'Enter') { e.preventDefault(); if (shown.length) onPick(shown[0].value) }
          }} />
      )}
      <div ref={list} className={CHOICE_LIST} role="listbox" aria-label="Choices" onKeyDown={onKeyDown}>
        {shown.map((option, i) => {
          const selected = String(option.value) === String(value)
          return (
            <button key={option.value} type="button" role="option" aria-selected={selected} tabIndex={i === current ? 0 : -1}
              data-start={!searchable && i === current ? true : undefined} onClick={() => onPick(option.value)}>
              <span>{option.label}</span>{selected && <Icon name="tick" size={18} />}
            </button>
          )
        })}
      </div>
      {shown.length === 0 && <p className={SMALL}>Nothing matches.</p>}
    </>
  )
}

// A drop-down in the app's own design. options are { value, label }; onChange gets the value.
export default function Select({ label, value, options, onChange, searchable = false, disabled = false }) {
  const [open, setOpen] = useState(false)
  const text = options.find((o) => String(o.value) === String(value))?.label ?? 'Choose'
  return (
    <>
      <button type="button" className={TRIGGER} aria-haspopup="dialog" aria-label={`${label}: ${text}`} disabled={disabled} onClick={() => setOpen(true)}>
        <span>{text}</span><Icon name="down" size={18} />
      </button>
      {open && (
        <PickerDialog title={label} onClose={() => setOpen(false)}>
          <Choices options={options} value={value} searchable={searchable} onPick={(next) => { setOpen(false); onChange(next) }} />
        </PickerDialog>
      )}
    </>
  )
}
