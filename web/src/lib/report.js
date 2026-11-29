// The Report page's rules: date shortcuts, comparison with the period before, who needs
// following up, and download file names.
import { addDays, addMonths } from './pickers.js'

// presetRange returns { from, to } for a shortcut, counted from the institution's today.
export function presetRange(key, today) {
  if (key === 'today') return { from: today, to: today }
  const firstOfMonth = `${today.slice(0, 7)}-01`
  if (key === 'month') return { from: firstOfMonth, to: today }
  if (key === 'lastMonth') return { from: addMonths(firstOfMonth, -1), to: addDays(firstOfMonth, -1) }
  return { from: addDays(today, 1 - Number.parseInt(key, 10)), to: today }
}

// change compares a number with the period before. null means that period has no records.
export function change(current, previous, field, unit, lessIsBetter = false) {
  if (!previous || previous.activeDays === 0) return null
  const difference = Math.round((current - previous[field]) * 10) / 10
  if (difference === 0) return { text: 'No change', tone: '' }
  const better = lessIsBetter ? difference < 0 : difference > 0
  return { text: `${difference > 0 ? 'Up' : 'Down'} ${Math.abs(difference)}${unit}`, tone: better ? 'success' : 'danger' }
}

const missed = (p) => p.absent + p.notCheckedIn

// followUp lists the people with late or missing days: the most such days first, and
// with the same number, the most missing days first.
export function followUp(people) {
  return people.filter((p) => p.late + missed(p) > 0)
    .sort((a, b) => (b.late + missed(b)) - (a.late + missed(a)) || missed(b) - missed(a) || a.code.localeCompare(b.code))
}

export function fileName(disposition, fallback) {
  return disposition?.match(/filename="([^"]+)"/)?.[1] ?? fallback
}
