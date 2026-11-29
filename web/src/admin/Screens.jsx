import ScrollList from '../ui/ScrollList.jsx'
import { useEffect, useState } from 'react'
import { api, clockTime } from '../lib/api.js'
import { Badge } from '../ui/common.jsx'
import { BTN_SMALL, ERROR, PANEL, TABLE, TD, TH } from '../ui/styles.js'
import { useConfirm } from '../ui/useConfirm.jsx'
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

  const [confirm, confirmWindow] = useConfirm()

  const revoke = async (screen) => {
    if (!(await confirm({ title: `Remove ${screen.name}?`, message: 'It stops recording at once. Check-ins it has not sent yet will be refused and stay on that computer.', action: 'Remove computer' }))) return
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
      {error && <p className={ERROR} role="alert">{error}</p>}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-6 items-start">
        <ConnectScreen group={group} onChanged={reloadGroups} onSignedOut={onSignedOut} />
        <section className={PANEL}>
          <div className="px-6 py-4 border-b border-line">
            <h2 className="text-base font-semibold text-ink">Connected computers</h2>
          </div>
          <div className="p-4 pb-0"><LoadState load={load} /></div>
          {load.data && (
            <ScrollList rows={5} label="Connected computers" loaded={load.data.rows.length}>
              <table className={TABLE}>
                <thead><tr><th className={TH}>Computer</th><th className={TH}>Last seen</th><th className={TH}>State</th><th className={TH}><span className="sr-only">Action</span></th></tr></thead>
                <tbody>
                  {load.data.rows.map((s) => (
                    <tr key={s.id}>
                      <td className={`${TD} font-medium text-ink`}>{s.name}</td><td className={TD}>{s.lastSeen ? `${new Date(s.lastSeen).toLocaleDateString('en-GB')} ${clockTime(s.lastSeen)}` : '—'}</td>
                      <td className={TD}><Badge tone={s.revoked ? '' : s.notUpdated ? 'warning' : 'success'}>{s.revoked ? 'Removed' : s.notUpdated ? screenStatus(s) : 'Updated'}</Badge></td>
                      <td className={TD}>{!s.revoked && <button type="button" className={BTN_SMALL} onClick={() => revoke(s)}>Remove</button>}</td>
                    </tr>
                  ))}
                  {load.data.rows.length === 0 && <tr><td className={TD} colSpan="4">No computers yet.</td></tr>}
                </tbody>
              </table>
            </ScrollList>
          )}
        </section>
      </div>
      <BannerManager group={group} onSignedOut={onSignedOut} />
      {confirmWindow}
    </>
  )
}
