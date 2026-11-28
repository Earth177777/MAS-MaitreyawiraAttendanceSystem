import { useEffect, useState } from 'react'
import { api, clockTime } from '../lib/api.js'
import { Badge } from '../ui/common.jsx'
import BannerManager from './BannerManager.jsx'
import ConnectScreen from './ConnectScreen.jsx'
import { Heading, LoadState, screenStatus, useLoad } from './shared.jsx'

export default function Screens({ group, reloadGroups, onSignedOut }) {
  const load = useLoad(`/admin/devices?group=${group.id}`, onSignedOut)
  const [error, setError] = useState('')
  const { reload } = load
  useEffect(() => {
    const timer = setInterval(reload, 10000)
    return () => clearInterval(timer)
  }, [reload])

  const revoke = async (screen) => {
    if (!window.confirm(`Remove ${screen.name}? It stops recording at once. Check-ins it has not sent yet will be refused and stay on that computer.`)) return
    setError('')
    try {
      await api(`/admin/devices/${screen.id}/revoke`, { method: 'POST' })
      reload()
      reloadGroups()
    } catch (problem) {
      if (problem.status === 401) onSignedOut()
      else setError(problem.message)
    }
  }

  return (
    <>
      <Heading title="Screens">{group.name}: its key, connected computers and idle banners.</Heading>
      <ConnectScreen group={group} onChanged={reloadGroups} onSignedOut={onSignedOut} />
      {error && <p className="error" role="alert">{error}</p>}
      <LoadState load={load} />
      {load.data && (
        <div className="panel table-wrap">
          <table>
            <thead><tr><th>Computer</th><th>Last seen</th><th>State</th><th><span className="hidden">Action</span></th></tr></thead>
            <tbody>
              {load.data.rows.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td><td>{s.lastSeen ? `${new Date(s.lastSeen).toLocaleDateString('en-GB')} ${clockTime(s.lastSeen)}` : '—'}</td>
                  <td><Badge tone={s.revoked ? '' : s.notUpdated ? 'warning' : 'success'}>{s.revoked ? 'Removed' : s.notUpdated ? screenStatus(s) : 'Updated'}</Badge></td>
                  <td>{!s.revoked && <button type="button" className="button small" onClick={() => revoke(s)}>Remove</button>}</td>
                </tr>
              ))}
              {load.data.rows.length === 0 && <tr><td colSpan="4">No computers yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <BannerManager group={group} onSignedOut={onSignedOut} />
    </>
  )
}
