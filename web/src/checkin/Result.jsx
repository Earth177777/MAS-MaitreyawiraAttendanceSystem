import { ScreenAvatar } from '../ui/Avatar.jsx'
import { STATUS } from '../lib/api.js'
import { Badge } from '../ui/common.jsx'
import Icon from '../ui/Icon.jsx'
import { BTN } from '../ui/styles.js'

const FILL = {
  success: 'bg-fill-success',
  warning: 'bg-fill-warning',
  danger: 'bg-fill-danger',
  info: 'bg-fill-info',
}

export default function Result({ result, code, onDone }) {
  if (result.kind === 'sending') {
    return (
      <div className="result relative flex-1 grid justify-items-start content-end min-h-[140px] p-8 compact:p-5 overflow-hidden rounded-xl text-left text-white bg-fill-info">
        <p className="mb-2 text-lg font-medium">Sending…</p>
      </div>
    )
  }

  let tone = 'success'
  let icon = 'check'
  let title
  let detail
  if (result.kind === 'error') {
    ;[tone, icon, title, detail] = ['danger', 'alert', 'Not recorded', result.message]
  } else if (result.kind === 'saved') {
    ;[tone, title, detail] = ['warning', 'Saved on this computer', 'It will be sent when the connection returns.']
  } else if (result.outcome === 'unmatched') {
    ;[tone, icon, title] = ['warning', 'alert', result.manual ? 'Card code not found' : 'Card not recognised']
    detail = 'You are not checked in. An admin can see that this was tried.'
  } else {
    title = result.name
    detail = `${result.direction === 'out' ? 'Check-out' : 'Check-in'} recorded at ${result.time}`
  }
  return (
    <>
      <div className={`result relative flex-1 grid justify-items-start content-end min-h-[180px] p-8 compact:p-5 overflow-hidden rounded-xl text-left text-white [&_span]:text-white ${FILL[tone]}`}>
        <div>
          {result.photo
            ? <ScreenAvatar code={code} staffId={result.staffId} version={result.photo} name={result.name} className="w-36 h-36 compact:w-24 compact:h-24 rounded-2xl text-3xl border-4 border-white/90" />
            : <Icon name={icon} size={44} />}
          <h3 className="mt-5 mb-1.5 text-[clamp(28px,3.2vw,44px)] font-semibold leading-[1.1] tracking-[-0.025em] [overflow-wrap:anywhere]">{title}</h3>
          <p className="mb-4 text-base text-white/90">{detail}</p>
          {result.kind === 'saved' && <Badge tone="warning">Not updated</Badge>}
          {result.direction === 'in' && STATUS[result.status] && <Badge tone={STATUS[result.status].tone}>{STATUS[result.status].label}</Badge>}
        </div>
      </div>
      <button type="button" className={BTN} onClick={onDone}>Next person</button>
    </>
  )
}
