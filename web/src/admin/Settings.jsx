import { useState } from 'react'
import { api } from '../lib/api.js'
import { BLOCK, BTN_PRIMARY, ERROR, FIELD, FIELD_LABEL, SMALL } from '../ui/styles.js'
import { ScheduleFields, MethodFields } from './SettingsFields.jsx'
import { Heading } from './shared.jsx'

// Who made the product (D-015, D-051).
function About() {
  return (
    <section className={`about-credit ${BLOCK} mt-6 flex items-start gap-4`} aria-labelledby="about-title">
      <img className="w-12 h-12 shrink-0 aspect-square p-1 rounded-lg bg-white border border-line object-contain" src="/mitc-icon.png" alt="MITC" width="48" height="48" />
      <div className="flex flex-col gap-1 text-sm">
        <h2 id="about-title" className="text-base font-semibold text-ink">About this system</h2>
        <p className="text-ink">Maitreyawira Attendance System</p>
        <p className="text-muted">Developed by Maitreyawira Innovation Technology Club (MITC).</p>
        <p className="text-muted">
          Co-developed with{' '}
          <a className="text-link font-medium hover:underline" href="https://webtinous.com" target="_blank" rel="noopener noreferrer">Webtinous · by Continous Group</a>.
        </p>
      </div>
    </section>
  )
}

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
      <form className="flex flex-col gap-6" onSubmit={save}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <section className={`${BLOCK} flex flex-col gap-4`}>
            <h2 className="text-base font-semibold text-ink">Screen group & schedule</h2>
            <label className={FIELD_LABEL}>Screen group name (also the screen name typed with a rotating code)
              <input className={FIELD} required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <ScheduleFields value={settings} onChange={setSettings} />
          </section>
          <section className={`${BLOCK} flex flex-col gap-4`}>
            <h2 className="text-base font-semibold text-ink">Methods & idle display</h2>
            <MethodFields value={settings} onChange={setSettings} />
          </section>
        </div>
        <div className={`${BLOCK} !py-4 flex items-center justify-between flex-wrap gap-3`}>
          <p role="status" className={message.bad ? ERROR : SMALL}>{message.text || 'Changes update connected screens within a few seconds.'}</p>
          <button className={BTN_PRIMARY} type="submit">Save {group.name} settings</button>
        </div>
      </form>
      <About />
    </>
  )
}
