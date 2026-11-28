import { useState } from 'react'
import { api } from '../lib/api.js'
import { Badge } from '../ui/common.jsx'
import Icon from '../ui/Icon.jsx'
import { Dialog, Heading, LoadState, Pager, useLoad } from './shared.jsx'

const LIMIT = 50

function PersonDialog({ group, person, onClose, onSaved, onSignedOut }) {
  const adding = !person.id
  const [fields, setFields] = useState({
    code: person.code ?? '', name: person.name ?? '', section: person.section ?? '', cardNumber: person.cardNumber ?? '', active: person.active ?? true,
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (name) => (e) => setFields({ ...fields, [name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { code, active, ...rest } = fields
    try {
      if (adding) await api('/admin/staff', { method: 'POST', body: { groupId: group.id, code, ...rest } })
      else await api(`/admin/staff/${person.id}`, { method: 'PATCH', body: { ...rest, active } })
      onSaved()
    } catch (problem) {
      if (problem.status === 401) onSignedOut()
      setError(`Not saved. ${problem.message}`)
      setBusy(false)
    }
  }

  // A card reader typing into the card box fills it in; its Enter must not save the form early.
  const holdEnter = (e) => e.key === 'Enter' && e.preventDefault()

  return (
    <Dialog title={adding ? 'Add person' : 'Edit person'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label className="field-label">Staff ID<input className="field" required maxLength={64} disabled={!adding} value={fields.code} onChange={set('code')} /></label>
        <label className="field-label">Name<input className="field" required maxLength={120} value={fields.name} onChange={set('name')} /></label>
        <label className="field-label">Section or class<input className="field" maxLength={80} value={fields.section} onChange={set('section')} /></label>
        <label className="field-label">Card number (tap the card here, or leave empty)<input className="field" maxLength={64} autoComplete="off" value={fields.cardNumber} onChange={set('cardNumber')} onKeyDown={holdEnter} /></label>
        {!adding && <label className="row"><input type="checkbox" checked={fields.active} onChange={set('active')} />Works here (untick to stop check-ins; past records stay)</label>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row end">
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Dialog>
  )
}

export default function People({ group, onSignedOut }) {
  const [view, setView] = useState({ q: '', offset: 0 })
  const [editing, setEditing] = useState(null)
  const load = useLoad(`/admin/staff?${new URLSearchParams({ ...view, group: group.id, limit: LIMIT })}`, onSignedOut)
  return (
    <>
      <Heading title="People" actions={<button type="button" className="button primary" onClick={() => setEditing({})}><Icon name="add" />Add person</button>}>
        People in {group.name} and their cards. Face consent and registration come after the face test.
      </Heading>
      <input className="field" type="search" aria-label="Search name or staff ID" placeholder="Search name or ID" value={view.q} onChange={(e) => setView({ q: e.target.value, offset: 0 })} />
      <LoadState load={load} />
      {load.data && (
        <>
          <div className="panel table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Staff ID</th><th>Section</th><th>Card</th><th>State</th><th><span className="hidden">Action</span></th></tr></thead>
              <tbody>
                {load.data.rows.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td><td>{p.code}</td><td>{p.section}</td>
                    <td><Badge tone={p.cardNumber ? 'success' : 'warning'}>{p.cardNumber ? `Ends ${p.cardNumber.slice(-4)}` : 'No card'}</Badge></td>
                    <td><Badge tone={p.active ? 'success' : ''}>{p.active ? 'Active' : 'Removed'}</Badge></td>
                    <td><button type="button" className="button small" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>Edit</button></td>
                  </tr>
                ))}
                {load.data.rows.length === 0 && <tr><td colSpan="6">Nobody matches.</td></tr>}
              </tbody>
            </table>
          </div>
          <Pager total={load.data.total} offset={view.offset} limit={LIMIT} onChange={(offset) => setView({ ...view, offset })} />
        </>
      )}
      {editing && <PersonDialog group={group} person={editing} onClose={() => setEditing(null)} onSignedOut={onSignedOut} onSaved={() => { setEditing(null); load.reload() }} />}
    </>
  )
}
