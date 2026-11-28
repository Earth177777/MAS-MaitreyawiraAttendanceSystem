import { useEffect } from 'react'
import { STATUS } from '../lib/api.js'
import { Badge } from '../ui/common.jsx'
import Icon from '../ui/Icon.jsx'
import { Heading, LoadState, screenStatus, useLoad } from './shared.jsx'

export default function Today({ group, onSignedOut }) {
  const load = useLoad(`/admin/today?group=${group.id}`, onSignedOut)
  const { reload, data } = load
  useEffect(() => {
    const timer = setInterval(reload, 15000)
    return () => clearInterval(timer)
  }, [reload])

  const quiet = data?.screens.filter((s) => s.notUpdated) ?? []
  const shown = ['on_time', 'late', 'excused', 'not_checked_in', ...(data?.totals.absent ? ['absent'] : [])]
  return (
    <>
      <Heading title="Today">{data ? `${group.name} · ${data.date} · ${data.registered} people` : group.name}</Heading>
      <LoadState load={load} />
      {data && (
        <>
          {quiet.map((s) => (
            <div className="alert" key={s.id}><Icon name="alert" /><span><strong>{s.name}: {screenStatus(s)}.</strong> Counts may be missing its check-ins. Check before marking anyone absent.</span></div>
          ))}
          {data.unmatched > 0 && <div className="alert"><Icon name="alert" /><span>{data.unmatched} check-in attempt(s) matched no staff card or ID.</span></div>}
          <dl className="ledger">
            {shown.map((key) => (
              <div key={key}><dt><Badge tone={STATUS[key].tone}>{STATUS[key].label}</Badge></dt><dd>{data.totals[key]}</dd></div>
            ))}
          </dl>
          <div className="two">
            <section className="block">
              <h2>How people checked in</h2>
              <div className="line"><span>Card</span><strong>{data.methods.card}</strong></div>
              <div className="line"><span>Manual</span><strong>{data.methods.manual}</strong></div>
              <div className="line"><span>Set by admin</span><strong>{data.methods.admin}</strong></div>
              <div className="line"><span>Face</span><small>Not set up yet</small></div>
            </section>
            <section className="block">
              <h2>Connected computers</h2>
              {data.screens.map((s) => (
                <div className="line" key={s.id}><span>{s.name}</span><Badge tone={s.notUpdated ? 'warning' : 'success'}>{s.notUpdated ? screenStatus(s) : 'Updated'}</Badge></div>
              ))}
              {data.screens.length === 0 && <small>No computer is connected yet.</small>}
            </section>
          </div>
        </>
      )}
    </>
  )
}
