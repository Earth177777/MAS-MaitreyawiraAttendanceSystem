import ScrollList from '../ui/ScrollList.jsx'
import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { Badge } from '../ui/common.jsx'
import Select from '../ui/Select.jsx'
import { BLOCK, BTN, BTN_PRIMARY, BTN_SMALL, ERROR, FIELD, FIELD_LABEL, NOTE, PANEL, SECRET, SEGMENTED, SMALL, TABLE, TD, TH } from '../ui/styles.js'
import { useConfirm } from '../ui/useConfirm.jsx'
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
  const note = <p role="status" className={message.bad ? ERROR : SMALL}>{message.text}</p>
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
    <form className={`${BLOCK} flex flex-col gap-4`} onSubmit={submit}>
      <h2 className="text-base font-semibold text-ink">New screen group</h2>
      <label className={FIELD_LABEL}>Name<input className={FIELD} required maxLength={80} placeholder="Such as Students" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className={SEGMENTED} role="group" aria-label="Start the settings from">
        {[['default', 'Default'], ['manual', 'Manual'], ['copy', 'Copy another group']].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={from === key} onClick={() => setFrom(key)}>{label}</button>
        ))}
      </div>
      {from === 'default' && <small className={SMALL}>Starts with the standard times and every method switched on.</small>}
      {from === 'manual' && <SettingsFields value={settings} onChange={setSettings} />}
      {from === 'copy' && (
        <div className={FIELD_LABEL}>Copy settings and banners from
          <Select label="Copy settings and banners from" value={copyFrom} onChange={setCopyFrom} options={groups.map((g) => ({ value: g.id, label: g.name }))} />
          <small className={SMALL}>People, records, computers and keys are not copied.</small>
        </div>
      )}
      {note}
      <button className={`${BTN_PRIMARY} self-start`} type="submit">Create group</button>
    </form>
  )
}

const ZONES = Intl.supportedValuesOf('timeZone')
const ZONE_OPTIONS = ZONES.map((z) => ({ value: z, label: z }))

function Timezone({ onSignedOut }) {
  const load = useLoad('/admin/institution', onSignedOut)
  const [zone, setZone] = useState('')
  const [send, note] = useSend(onSignedOut)
  useEffect(() => {
    if (load.data) setZone(load.data.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone)
  }, [load.data])
  return (
    <form className={`${BLOCK} flex flex-col gap-4`} onSubmit={(e) => { e.preventDefault(); send(() => api('/admin/institution', { method: 'PUT', body: { timezone: zone } }), 'Time zone saved.') }}>
      <h2 className="text-base font-semibold text-ink">Time zone for the whole institution</h2>
      <Select label="Time zone" searchable value={zone} onChange={setZone} options={ZONES.includes(zone) || !zone ? ZONE_OPTIONS : [{ value: zone, label: zone }, ...ZONE_OPTIONS]} />
      {note}
      <button className={`${BTN} self-start`} type="submit">Save time zone</button>
    </form>
  )
}

const ROLE_OPTIONS = [
  { value: 'screen_admin', label: 'Screen admin (one group)' },
  { value: 'admin', label: 'Whole admin (everything)' },
]

const NEW_ACCOUNT = { username: '', password: '', role: 'screen_admin', groupId: 0 }

function Accounts({ groups, me, onSignedOut }) {
  const load = useLoad('/admin/users', onSignedOut)
  const [fields, setFields] = useState({ ...NEW_ACCOUNT, groupId: groups[0].id })
  const [master, setMaster] = useState(null)
  const [send, note] = useSend(onSignedOut)
  const put = (name) => (value) => setFields({ ...fields, [name]: value })
  const set = (name) => (e) => put(name)(e.target.value)
  const [confirm, confirmWindow] = useConfirm()

  const add = async (e) => {
    e.preventDefault()
    const body = { username: fields.username, password: fields.password, role: fields.role }
    if (fields.role === 'screen_admin') body.groupId = Number(fields.groupId)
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
    if (!(await confirm({ title: 'Turn off this account?', message: `“${account.username}” is signed out at once.`, action: 'Turn off account' }))) return
    if (await send(() => api(`/admin/users/${account.id}/disable`, { method: 'POST' }), 'Account turned off.')) load.reload()
  }
  const groupName = (id) => groups.find((g) => g.id === id)?.name ?? '—'

  return (
    <section className="flex flex-col gap-6">
      {master && (
        <div className={`${NOTE} flex-col items-start gap-3`} role="status">
          <span>Manual admin password for <strong>{master.name}</strong>. <strong>It is shown only once.</strong> Give it to that person privately.</span>
          <code className={SECRET}>{master.value.match(/.{4}/g).join(' ')}</code>
          <button type="button" className={BTN_SMALL} onClick={() => setMaster(null)}>It has been saved</button>
        </div>
      )}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-6 items-start">
        <div className={PANEL}>
          <div className="px-6 py-4 border-b border-line">
            <h2 className="text-base font-semibold text-ink">Admin accounts</h2>
          </div>
          <div className="p-4 pb-0"><LoadState load={load} /></div>
          {load.data && (
            <ScrollList rows={5} label="Accounts" loaded={load.data.rows.length}>
              <table className={TABLE}>
                <thead><tr><th className={TH}>Name</th><th className={TH}>Role</th><th className={TH}>Screen group</th><th className={TH}>State</th><th className={TH}><span className="sr-only">Action</span></th></tr></thead>
                <tbody>
                  {load.data.rows.map((a) => (
                    <tr key={a.id}>
                      <td className={`${TD} font-medium text-ink`}>{a.username}</td><td className={TD}>{ROLE[a.role]}</td><td className={TD}>{a.role === 'screen_admin' ? groupName(a.groupId) : 'All'}</td>
                      <td className={TD}><Badge tone={a.active ? 'success' : ''}>{a.active ? 'Active' : 'Off'}</Badge></td>
                      <td className={TD}>{a.active && a.username !== me && <button type="button" className={BTN_SMALL} onClick={() => turnOff(a)}>Turn off</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollList>
          )}
        </div>
        <form className={`${BLOCK} flex flex-col gap-4`} onSubmit={add}>
          <h3 className="text-base font-semibold text-ink">Add an account</h3>
          <div className={FIELD_LABEL}>Role
            <Select label="Role" value={fields.role} onChange={put('role')} options={ROLE_OPTIONS} />
          </div>
          {fields.role === 'screen_admin' && (
            <div className={FIELD_LABEL}>Screen group
              <Select label="Screen group" value={fields.groupId} onChange={put('groupId')} options={groups.map((g) => ({ value: g.id, label: g.name }))} />
              <small className={SMALL}>Signs in with this group's name and the password below. One screen admin per group; the admin name is used in change history.</small>
            </div>
          )}
          <label className={FIELD_LABEL}>Admin name (lowercase)<input className={FIELD} required autoCapitalize="none" autoComplete="off" value={fields.username} onChange={set('username')} /></label>
          <label className={FIELD_LABEL}>Password (12 characters or more)<input className={FIELD} required type="password" minLength={12} maxLength={72} autoComplete="new-password" value={fields.password} onChange={set('password')} /></label>
          {note}
          <button className={`${BTN_PRIMARY} self-start`} type="submit">Add account</button>
        </form>
      </div>
      {confirmWindow}
    </section>
  )
}

export default function Institution({ groups, defaults, user, selectGroup, reloadGroups, onSignedOut }) {
  return (
    <>
      <Heading title="Institution">Whole admin only: screen groups, accounts and the time zone.</Heading>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <NewGroup groups={groups} defaults={defaults} onSignedOut={onSignedOut} onCreated={async (id) => { await reloadGroups(); selectGroup(id) }} />
        <Timezone onSignedOut={onSignedOut} />
      </div>
      <Accounts groups={groups} me={user.username} onSignedOut={onSignedOut} />
    </>
  )
}
