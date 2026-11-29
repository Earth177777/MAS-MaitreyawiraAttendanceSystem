import NumberField from '../ui/NumberField.jsx'
import { FIELD, FIELD_LABEL } from '../ui/styles.js'
import TimeField from '../ui/TimeField.jsx'

export function ScheduleFields({ value, onChange }) {
  const put = (name) => (next) => onChange({ ...value, [name]: next })
  const set = (name) => (e) => put(name)(e.target.value)
  return (
    <>
      <label className={FIELD_LABEL}>Schedule name<input className={FIELD} required maxLength={80} value={value.scheduleName} onChange={set('scheduleName')} /></label>
      <div className="grid grid-cols-2 max-[520px]:grid-cols-1 gap-4 items-start">
        <div className={FIELD_LABEL}>Opens<TimeField label="Opens" required value={value.opens} onChange={put('opens')} /></div>
        <div className={FIELD_LABEL}>Late after<TimeField label="Late after" required value={value.lateAfter} onChange={put('lateAfter')} /></div>
      </div>
      <div className={FIELD_LABEL}>Check-out from (earlier taps count as check-in)<TimeField label="Check-out from" required value={value.checkoutFrom} onChange={put('checkoutFrom')} /></div>
    </>
  )
}

export function MethodFields({ value, onChange }) {
  const put = (name) => (next) => onChange({ ...value, [name]: next })
  const set = (name) => (e) => put(name)(e.target.checked)
  return (
    <>
      <fieldset className="grid gap-2.5 m-0 p-0 border-0">
        <legend className="pt-0 pb-2 text-[13px] font-semibold">Check-in methods</legend>
        {/* The check-in screen is one scanner: it uses what is ticked here, in this order, without tabs. */}
        {[
          ['showFace', 'Face', 'The camera checks people in by itself.'],
          ['allowCard', 'Card', 'A tap on the reader works at any time, and is asked for when a face is not recognised.'],
          ['allowManual', 'Manual entry', 'Offered last. The card code is typed in, with a reason. Nobody has to approve it.'],
        ].map(([name, title, what]) => (
          <label key={name} className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5" checked={value[name]} onChange={set(name)} />
            <span><strong className="block font-semibold text-ink">{title}</strong><span className="text-muted">{what}</span></span>
          </label>
        ))}
        <small className="text-xs text-muted">Keep Card or Manual entry on, so there is a way in when a face is not recognised.</small>
      </fieldset>
      <div className={FIELD_LABEL}>Seconds before the idle banners show (10 to 600)<NumberField label="Seconds before the idle banners show" min={10} max={600} value={value.idleSeconds} onChange={put('idleSeconds')} /></div>
    </>
  )
}

// Combined fields used when creating a new screen group manually.
export default function SettingsFields({ value, onChange }) {
  return (
    <>
      <ScheduleFields value={value} onChange={onChange} />
      <MethodFields value={value} onChange={onChange} />
    </>
  )
}
