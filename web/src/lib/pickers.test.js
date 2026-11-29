import { describe, expect, it } from 'vitest'
import { addDays, addMonths, calendarKey, clampNumber, fieldMessage, filterOptions, monthGrid, stepIndex, typeAhead } from './pickers.js'

describe('keyboard movement in a pick list', () => {
  it('moves up, down, to the start and to the end, without wrapping round', () => {
    expect(stepIndex(1, 'ArrowDown', 4)).toBe(2)
    expect(stepIndex(1, 'ArrowUp', 4)).toBe(0)
    expect(stepIndex(0, 'ArrowUp', 4)).toBe(0)
    expect(stepIndex(3, 'ArrowDown', 4)).toBe(3)
    expect(stepIndex(2, 'Home', 4)).toBe(0)
    expect(stepIndex(0, 'End', 4)).toBe(3)
    expect(stepIndex(0, 'Tab', 4)).toBeNull()
  })

  it('moves by a whole row in a grid', () => {
    expect(stepIndex(1, 'ArrowDown', 24, 6)).toBe(7)
    expect(stepIndex(7, 'ArrowUp', 24, 6)).toBe(1)
    expect(stepIndex(7, 'ArrowRight', 24, 6)).toBe(8)
    expect(stepIndex(7, 'ArrowLeft', 24, 6)).toBe(6)
    expect(stepIndex(21, 'ArrowDown', 24, 6)).toBe(23)
  })

  it('jumps to the next choice that starts with the typed letter', () => {
    const labels = ['Staff', 'Students', 'Teachers']
    expect(typeAhead(labels, 0, 's')).toBe(1)
    expect(typeAhead(labels, 1, 'S')).toBe(0)
    expect(typeAhead(labels, 0, 't')).toBe(2)
    expect(typeAhead(labels, 0, 'z')).toBe(-1)
  })

  it('finds a time zone however its words are typed', () => {
    const zones = ['America/New_York', 'Asia/Jakarta', 'Asia/Singapore'].map((z) => ({ value: z, label: z }))
    expect(filterOptions(zones, 'new york').map((o) => o.value)).toEqual(['America/New_York'])
    expect(filterOptions(zones, 'ASIA').length).toBe(2)
    expect(filterOptions(zones, '  ').length).toBe(3)
    expect(filterOptions(zones, 'mars')).toEqual([])
  })
})

describe('calendar', () => {
  it('shows six weeks starting on Monday', () => {
    const days = monthGrid('2026-11')
    expect(days.length).toBe(42)
    expect(days[0]).toEqual({ date: '2026-10-26', inMonth: false })
    expect(days[6]).toEqual({ date: '2026-11-01', inMonth: true })
    expect(days.filter((d) => d.inMonth).length).toBe(30)
  })

  it('moves across months and years, and stays on a real day', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15')
  })

  it('moves with the arrow, page, Home and End keys', () => {
    expect(calendarKey('2026-11-11', 'ArrowRight')).toBe('2026-11-12')
    expect(calendarKey('2026-11-11', 'ArrowUp')).toBe('2026-11-04')
    expect(calendarKey('2026-11-11', 'PageDown')).toBe('2026-12-11')
    expect(calendarKey('2026-11-11', 'Home')).toBe('2026-11-09')
    expect(calendarKey('2026-11-11', 'End')).toBe('2026-11-15')
    expect(calendarKey('2026-11-11', 'Enter')).toBeNull()
  })
})

describe('number field', () => {
  it('keeps a number inside its limits', () => {
    expect(clampNumber('45', 10, 600)).toBe(45)
    expect(clampNumber('5', 10, 600)).toBe(10)
    expect(clampNumber('900', 10, 600)).toBe(600)
    expect(clampNumber('', 10, 600)).toBe(10)
  })
})

describe('own form messages', () => {
  it('says what to do about each kind of problem', () => {
    expect(fieldMessage({ valueMissing: true })).toBe('Fill in this field.')
    expect(fieldMessage({ tooShort: true }, { minLength: 12 })).toBe('Use at least 12 characters.')
    expect(fieldMessage({ patternMismatch: true }, { inputMode: 'numeric' })).toBe('Use numbers in the length asked for.')
    expect(fieldMessage({ patternMismatch: true })).toBe('Check how this is written.')
    expect(fieldMessage({})).toBe('Check this field.')
  })
})
