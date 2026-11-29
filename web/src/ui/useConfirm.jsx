import { useCallback, useState } from 'react'
import PickerDialog from './PickerDialog.jsx'
import { BTN, BTN_PRIMARY } from './styles.js'

// The app's own "are you sure?" window, in place of the browser's.
// const [confirm, confirmWindow] = useConfirm()
// if (!(await confirm({ title, message, action }))) return
export function useConfirm() {
  const [question, setQuestion] = useState(null)
  const ask = useCallback((next) => new Promise((resolve) => setQuestion({ ...next, resolve })), [])
  const answer = (yes) => {
    question.resolve(yes)
    setQuestion(null)
  }
  const confirmWindow = question && (
    <PickerDialog title={question.title} onClose={() => answer(false)}>
      <p className="text-sm text-muted leading-relaxed">{question.message}</p>
      <div className="flex items-center justify-end gap-2.5 pt-2">
        {/* Cancel has the keyboard first, so a stray Enter changes nothing. */}
        <button type="button" className={BTN} data-start onClick={() => answer(false)}>Cancel</button>
        <button type="button" className={BTN_PRIMARY} onClick={() => answer(true)}>{question.action}</button>
      </div>
    </PickerDialog>
  )
  return [ask, confirmWindow]
}
