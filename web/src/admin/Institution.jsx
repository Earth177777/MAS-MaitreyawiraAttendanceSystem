import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { Badge } from '../ui/common.jsx'
import SettingsFields from './SettingsFields.jsx'
import { Heading, LoadState, useLoad } from './shared.jsx'

const ROLE = { admin: 'Whole admin', screen_admin: 'Screen admin', approver: 'Approver' }

// Sends one change and reports the result. Shared by the three forms on this page.
function useSend(onSignedOut) {
  const [message, setMessage] = useState({ text: '', bad: false })
  const send = async (work, done) => {
    try {
      await work()
      setMessage({ text: done, bad: false })
      return true
    } catch (problem) {
      if (problem.status === 401) onSignedOut()
      setMessage({ text: `Not saved. ${problem.message}`, bad: true })
      return false
    }
  }
  const note = <p role="status" className={message.bad ? 'error' : ''}>{message.text}</p>
  return [send, note]
}

function NewGroup({ groups, defaults, onCreated, onSignedOut }) {
  const [name, setName] = useState('')
  const [from, setFrom] = useState('default')
  const [copyFrom, setCopyFrom] = useState(groups[0].id)
  const [settings, setSettings] = useState(defaults)
  const [send, note] = useSend(onSignedOut)

  const submit = async (e) => {
    e.preventDefault()
    const body = { name, from, ...(from === 'copy' && { copyFrom: Number(copyFrom) }), ...(from === 'manual' && { settings }) }
    let id
    if (await send(async () => { id = (await api('/admin/groups', { method: 'POST', body })).id }, `${name} was created. Make its screen key in Screens.`)) {
      setName('')
      onCreated(id)
    }
  }

  return (
    <form className="block stack limited" onSubmit={submit}>
      <h2>New screen group</h2>
      <label className="field-label">Name<input className="field" required maxLength={80} placeholder="Such as Students" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="segmented" role="group" aria-label="Start the settings from">
        {[['default', 'Default'], ['manual', 'Manual'], ['copy', 'Copy another group']].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={from === key} onClick={() => setFrom(key)}>{label}</button>
        ))}
      </div>
      {from === 'default' && <small>Starts with the standard times and every method switched on.</small>}
      {from === 'manual' && <SettingsFields value={settings} onChange={setSettings} />}
      {from === 'copy' && (
        <label className="field-label">Copy settings and banners from
          <select className="field" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <small>People, records, computers and keys are not copied.</small>
        </label>
      )}
      {note}
      <button className="button primary" type="submit">Create group</button>
    </form>
  )
}

function Timezone({ onSignedOut }) {
  const load = useLoad('/admin/institution', onSignedOut)
  const [zone, setZone] = useState('')
  const [send, note] = useSend(onSignedOut)
  useEffect(() => {
    if (load.data) setZone(load.data.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone)
  }, [load.data])
  return (
    <form className="block stack limited" onSubmit={(e) => { e.preventDefault(); send(() => api('/admin/institution', { method: 'PUT', body: { timezone: zone } }), 'Time zone saved.') }}>
      <h2>Time zone for the whole institution</h2>
      <input className="field" required list="zones" aria-label="Time zone" value={zone} onChange={(e) => setZone(e.target.value)} />
      <datalist id="zones">{Intl.supportedValuesOf('timeZone').map((z) => <option key={z} value={z} />)}</datalist>
      {note}
      <button className="button start" type="submit">Save time zone</button>
    </form>
  )
}

const NEW_ACCOUNT = { username: '', password: '', pin: '', role: 'screen_admin', groupId: 0 }

function Accounts({ groups, me, onSignedOut }) {
  const load = useLoad('/admin/users', onSignedOut)
  const [fields, setFields] = useState({ ...NEW_ACCOUNT, groupId: groups[0].id })
  const [master, setMaster] = useState(null)
  const [send, note] = useSend(onSignedOut)
  const set = (name) => (e) => setFields({ ...fields, [name]: e.target.value })

  const add = async (e) => {
    e.preventDefault()
    const body = { username: fields.username, password: fields.password, role: fields.role }
    if (fields.role === 'screen_admin') body.groupId = Number(fields.groupId)
    if (fields.pin) body.pin = fields.pin
    const ok = await send(async () => {
      const reply = await api('/admin/users', { method: 'POST', body })
      if (reply.masterPassword) setMaster({ name: fields.username, value: reply.masterPassword })
    }, `Account ${fields.username} was added.`)
    if (ok) {
      setFields({ ...NEW_ACCOUNT, groupId: groups[0].id })
      load.reload()
    }
  }
  const turnOff = async (account) => {
    if (!window.confirm(`Turn off the account “${account.username}”? It is signed out at once.`)) return
    if (await send(() => api(`/admin/users/${account.id}/disable`, { method: 'POST' }), 'Account turned off.')) load.reload()
  }
  const groupName = (id) => groups.find((g) => g.id === id)?.name ?? '—'

  return (
    <section className="stack">
      <h2>Admin and approver accounts</h2>
      <LoadState load={load} />
      {load.data && (
        <div className="panel table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Role</th><th>Screen group</th><th>State</th><th><span className="hidden">Action</span></th></tr></thead>
            <tbody>
              {load.data.rows.map((a) => (
                <tr key={a.id}>
                  <td>{a.username}</td><td>{ROLE[a.role]}</td><td>{a.role === 'screen_admin' ? groupName(a.groupId) : 'All'}</td>
                  <td><Badge tone={a.active ? 'success' : ''}>{a.active ? 'Active' : 'Off'}</Badge></td>
                  <td>{a.active && a.username !== me && <button type="button" className="button small" onClick={() => turnOff(a)}>Turn off</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {master && (
        <div className="note stack" role="status">
          <span>Manual admin password for <strong>{master.name}</strong>. <strong>It is shown only once.</strong> Give it to that person privately.</span>
          <code className="secret">{master.value.match(/.{4}/g).join(' ')}</code>
          <button type="button" className="button small" onClick={() => setMaster(null)}>It has been saved</button>
        </div>
      )}
      <form className="block stack limited" onSubmit={add}>
        <h3>Add an account</h3>
        <label className="field-label">Role
          <select className="field" value={fields.role} onChange={set('role')}>
            <option value="screen_admin">Screen admin (one group)</option><option value="admin">Whole admin (everything)</option><option value="approver">Approver (manual check-in PIN)</option>
          </select>
        </label>
        {fields.role === 'screen_admin' && (
          <label className="field-label">Screen group<select className="field" value={fields.groupId} onChange={set('groupId')}>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
            <small>Signs in with this group's name and the password below. One screen admin per group; the admin name is used in change history.</small>
          </label>
        )}
        <label className="field-label">Admin name (lowercase)<input className="field" required autoCapitalize="none" autoComplete="off" value={fields.username} onChange={set('username')} /></label>
        <label className="field-label">Password (12 characters or more)<input className="field" required type="password" minLength={12} maxLength={72} autoComplete="new-password" value={fields.password} onChange={set('password')} /></label>
        <label className="field-label">Approver PIN (6 to 12 digits{fields.role === 'approver' ? '' : ', optional'})<input className="field" type="password" inputMode="numeric" required={fields.role === 'approver'} pattern="[0-9]{6,12}" autoComplete="off" value={fields.pin} onChange={set('pin')} /></label>
        {note}
        <button className="button primary" type="submit">Add account</button>
      </form>
    </section>
  )
}

export default function Institution({ groups, defaults, user, selectGroup, reloadGroups, onSignedOut }) {
  return (
    <>
      <Heading title="Institution">Whole admin only: screen groups, accounts and the time zone.</Heading>
      <NewGroup groups={groups} defaults={defaults} onSignedOut={onSignedOut} onCreated={async (id) => { await reloadGroups(); selectGroup(id) }} />
      <Accounts groups={groups} me={user.username} onSignedOut={onSignedOut} />
      <Timezone onSignedOut={onSignedOut} />
    </>
  )
}
