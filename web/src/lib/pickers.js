// The behaviour behind the app's own pick lists, calendar and fields. No screen code here.

// stepIndex says which choice a key moves to, or null for a key it does not use.
// With columns above 1 the choices are a grid.
export function stepIndex(index, key, length, columns = 1) {
  const moves = { ArrowDown: columns, ArrowUp: -columns, ...(columns > 1 ? { ArrowRight: 1, ArrowLeft: -1 } : {}) }
  if (key === 'Home') return 0
  if (key === 'End') return length - 1
  return key in moves ? Math.min(length - 1, Math.max(0, index + moves[key])) : null
}

export function typeAhead(labels, from, letter) {
  for (let step = 1; step <= labels.length; step++) {
    const next = (from + step) % labels.length
    if (labels[next].toLowerCase().startsWith(letter.toLowerCase())) return next
  }
  return -1
}

const plain = (text) => text.toLowerCase().replace(/[_/]+/g, ' ').trim()

export function filterOptions(options, query) {
  const wanted = plain(query)
  return options.filter((option) => plain(option.label).includes(wanted))
}

// Dates are 'YYYY-MM-DD' text. They are counted in UTC, so no time zone can shift the day.
const toDate = (iso) => new Date(`${iso}T00:00:00Z`)
const toIso = (date) => date.toISOString().slice(0, 10)

export function addDays(iso, days) {
  const date = toDate(iso)
  date.setUTCDate(date.getUTCDate() + days)
  return toIso(date)
}

export function addMonths(iso, months) {
  const date = toDate(iso)
  const day = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + months)
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
  date.setUTCDate(Math.min(day, lastDay))
  return toIso(date)
}

const fromMonday = (iso) => (toDate(iso).getUTCDay() + 6) % 7

// monthGrid returns six weeks, starting on Monday, around a 'YYYY-MM' month.
export function monthGrid(month) {
  const first = `${month}-01`
  const start = addDays(first, -fromMonday(first))
  return Array.from({ length: 42 }, (_, i) => {
    const date = addDays(start, i)
    return { date, inMonth: date.startsWith(month) }
  })
}

export function calendarKey(iso, key) {
  const days = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -fromMonday(iso), End: 6 - fromMonday(iso) }
  if (key in days) return addDays(iso, days[key])
  if (key === 'PageUp') return addMonths(iso, -1)
  if (key === 'PageDown') return addMonths(iso, 1)
  return null
}

export function clampNumber(text, min, max) {
  const number = Math.round(Number(text))
  if (String(text).trim() === '' || !Number.isFinite(number)) return min
  return Math.min(max, Math.max(min, number))
}

// fieldMessage replaces the browser's own "please fill out this field" wording.
export function fieldMessage(validity, input = {}) {
  if (validity.valueMissing) return 'Fill in this field.'
  if (validity.tooShort) return `Use at least ${input.minLength} characters.`
  if (validity.patternMismatch) return input.inputMode === 'numeric' ? 'Use numbers in the length asked for.' : 'Check how this is written.'
  return 'Check this field.'
}
