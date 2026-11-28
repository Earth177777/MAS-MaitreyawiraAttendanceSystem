import { STATUS } from '../lib/api.js'
import { Badge } from '../ui/common.jsx'
import Icon from '../ui/Icon.jsx'

export default function Result({ result, onDone }) {
  if (result.kind === 'sending') return <div className="stage result info"><p>Sending…</p></div>

  let tone = 'success'
  let icon = 'check'
  let title
  let detail
  if (result.kind === 'error') {
    ;[tone, icon, title, detail] = ['danger', 'alert', 'Not recorded', result.message]
  } else if (result.kind === 'saved') {
    ;[tone, title, detail] = ['warning', 'Saved on this computer', 'It will be sent when the connection returns.']
  } else if (result.outcome === 'unmatched') {
    ;[tone, icon, title] = ['warning', 'alert', result.manual ? 'Staff ID not found' : 'Card not recognised']
    detail = 'You are not checked in. An admin can see that this was tried.'
  } else {
    title = result.name
    detail = `${result.direction === 'out' ? 'Check-out' : 'Check-in'} recorded at ${result.time}`
  }
  return (
    <>
      <div className={`stage result ${tone}`}>
        <div>
          <Icon name={icon} size={56} />
          <h3>{title}</h3>
          <p>{detail}</p>
          {result.kind === 'saved' && <Badge tone="warning">Not updated</Badge>}
          {result.direction === 'in' && STATUS[result.status] && <Badge tone={STATUS[result.status].tone}>{STATUS[result.status].label}</Badge>}
        </div>
      </div>
      <button type="button" className="button" onClick={onDone}>Next person</button>
    </>
  )
}
