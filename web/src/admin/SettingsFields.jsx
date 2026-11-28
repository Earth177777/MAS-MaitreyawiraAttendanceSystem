// The settings every screen group has. Used when making a group and when editing one.
export default function SettingsFields({ value, onChange }) {
  const set = (name) => (e) => {
    const input = e.target
    onChange({ ...value, [name]: input.type === 'checkbox' ? input.checked : input.type === 'number' ? Number(input.value) : input.value })
  }
  return (
    <>
      <label className="field-label">Schedule name<input className="field" required maxLength={80} value={value.scheduleName} onChange={set('scheduleName')} /></label>
      <div className="two">
        <label className="field-label">Opens<input className="field" type="time" required value={value.opens} onChange={set('opens')} /></label>
        <label className="field-label">Late after<input className="field" type="time" required value={value.lateAfter} onChange={set('lateAfter')} /></label>
      </div>
      <label className="field-label">Check-out from (earlier taps count as check-in)<input className="field" type="time" required value={value.checkoutFrom} onChange={set('checkoutFrom')} /></label>
      <fieldset className="checks">
        <legend>Check-in methods</legend>
        <label className="row"><input type="checkbox" checked={value.showFace} onChange={set('showFace')} />Show the Face tab (face check-in is not built yet)</label>
        <label className="row"><input type="checkbox" checked={value.allowCard} onChange={set('allowCard')} />Card</label>
        <label className="row"><input type="checkbox" checked={value.allowManual} onChange={set('allowManual')} />Manual, with an approver PIN</label>
      </fieldset>
      <label className="field-label">Seconds before the idle banners show (10 to 600)<input className="field" type="number" required min="10" max="600" value={value.idleSeconds} onChange={set('idleSeconds')} /></label>
    </>
  )
}
