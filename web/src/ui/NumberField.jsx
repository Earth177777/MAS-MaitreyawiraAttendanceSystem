import { clampNumber } from '../lib/pickers.js'
import Icon from './Icon.jsx'
import { FIELD, ICON_BTN } from './styles.js'

export default function NumberField({ label, value, min, max, step = 5, onChange }) {
  const by = (amount) => onChange(clampNumber(Number(value) + amount, min, max))
  return (
    <span className="flex items-center gap-2">
      <button type="button" className={ICON_BTN} aria-label={`Less: ${label}`} disabled={value !== '' && Number(value) <= min} onClick={() => by(-step)}><Icon name="minus" size={18} /></button>
      <input className={`${FIELD} w-24 text-center tabular-nums font-medium`} type="text" inputMode="numeric" required aria-label={label} value={value}
        onChange={(e) => { const digits = e.target.value.replace(/\D/g, '').slice(0, String(max).length); onChange(digits === '' ? '' : Number(digits)) }}
        onBlur={() => onChange(clampNumber(value, min, max))} />
      <button type="button" className={ICON_BTN} aria-label={`More: ${label}`} disabled={Number(value) >= max} onClick={() => by(step)}><Icon name="add" size={18} /></button>
    </span>
  )
}
