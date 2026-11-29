import Icon from '../ui/Icon.jsx'
import { BTN, BTN_PRIMARY } from '../ui/styles.js'

// The words under the scanner, and what to do next.
export default function ScanGuide({ guide, onManual, onRetry }) {
  return (
    <>
      <div className={`scan-guide shrink-0 ${guide.warning ? 'p-3.5 compact:p-2.5 rounded-xl border border-warning/40 bg-warning-soft' : ''}`} role="status">
        <strong className="flex items-center gap-2 text-lg compact:text-base font-semibold tracking-[-0.01em] text-ink">
          {guide.warning && <Icon name="alert" size={20} />}{guide.title}
        </strong>
        {guide.hint && <p className={`mt-0.5 ${guide.warning ? 'text-base compact:text-sm font-medium text-ink' : 'text-sm text-muted'}`}>{guide.hint}</p>}
      </div>
      {(guide.retry || guide.manual === 'button') && (
        <div className="shrink-0 flex gap-2.5 [&>button]:flex-1">
          {guide.retry && <button type="button" className={BTN} onClick={onRetry}><Icon name="refresh" />Try face again</button>}
          {guide.manual === 'button' && <button type="button" className={guide.retry ? BTN : BTN_PRIMARY} onClick={onManual}><Icon name="edit" />Manual entry</button>}
        </div>
      )}
      {guide.manual === 'link' && (
        <button type="button" className="shrink-0 self-start min-h-[32px] p-0 border-0 bg-transparent text-sm font-medium text-link underline underline-offset-2 cursor-pointer" onClick={onManual}>
          Can’t check in? Use manual entry
        </button>
      )}
    </>
  )
}
