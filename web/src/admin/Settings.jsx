import { useState } from 'react'
import { api } from '../lib/api.js'
import SettingsFields from './SettingsFields.jsx'
import { Heading } from './shared.jsx'

export default function Settings({ group, reloadGroups, onSignedOut }) {
  const [name, setName] = useState(group.name)
  const [settings, setSettings] = useState(group.settings)
  const [message, setMessage] = useState({ text: '', bad: false })

  const save = async (e) => {
    e.preventDefault()
    try {
      await api(`/admin/groups/${group.id}`, { method: 'PUT', body: { name, settings } })
      setMessage({ text: 'Saved. Screens update within a few seconds.', bad: false })
      reloadGroups()
    } catch (problem) {
      if (problem.status === 401) onSignedOut()
      setMessage({ text: `Not saved. ${problem.message}`, bad: true })
    }
  }

  return (
    <>
      <Heading title="Settings">Only for {group.name}. New times apply to days that have no check-ins or admin changes yet.</Heading>
      <form className="block stack limited" onSubmit={save}>
        <label className="field-label">Screen group name (also the screen name typed with a rotating code)
          <input className="field" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <SettingsFields value={settings} onChange={setSettings} />
        <p role="status" className={message.bad ? 'error' : ''}>{message.text}</p>
        <button className="button primary" type="submit">Save settings</button>
      </form>
    </>
  )
}
