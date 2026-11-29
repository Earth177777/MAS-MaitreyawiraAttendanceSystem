import { describe, expect, it } from 'vitest'
import { change, fileName, followUp, presetRange } from './report.js'

describe('report date shortcuts', () => {
  const today = '2026-11-29'
  it('counts back from today, today included', () => {
    expect(presetRange('today', today)).toEqual({ from: today, to: today })
    expect(presetRange('7d', today)).toEqual({ from: '2026-11-23', to: today })
    expect(presetRange('30d', today)).toEqual({ from: '2026-10-31', to: today })
    expect(presetRange('90d', today)).toEqual({ from: '2026-09-01', to: today })
  })

  it('knows this month so far and the whole of last month', () => {
    expect(presetRange('month', today)).toEqual({ from: '2026-11-01', to: today })
    expect(presetRange('lastMonth', today)).toEqual({ from: '2026-10-01', to: '2026-10-31' })
    expect(presetRange('lastMonth', '2027-01-15')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })
})

describe('change from the period before', () => {
  const before = { activeDays: 5, attendanceRatePct: 80, avgLateMinutes: 10 }

  it('says whether it got better or worse', () => {
    expect(change(85.5, before, 'attendanceRatePct', ' points')).toEqual({ text: 'Up 5.5 points', tone: 'success' })
    expect(change(70, before, 'attendanceRatePct', ' points')).toEqual({ text: 'Down 10 points', tone: 'danger' })
  })

  it('treats less lateness as better', () => {
    expect(change(4, before, 'avgLateMinutes', ' min', true)).toEqual({ text: 'Down 6 min', tone: 'success' })
  })

  it('says when nothing changed, or there is nothing to compare with', () => {
    expect(change(80, before, 'attendanceRatePct', ' points')).toEqual({ text: 'No change', tone: '' })
    expect(change(80, { activeDays: 0, attendanceRatePct: 0 }, 'attendanceRatePct', ' points')).toBeNull()
  })
})

describe('people to follow up', () => {
  const person = (code, late, absent, notCheckedIn) => ({ code, late, absent, notCheckedIn })

  it('lists only people with something to follow up, the most days first', () => {
    const list = followUp([person('A', 1, 0, 0), person('B', 0, 0, 0), person('C', 0, 2, 1), person('D', 0, 1, 0)])
    expect(list.map((p) => p.code)).toEqual(['C', 'D', 'A'])
  })

  it('puts missing days ahead of late days when the totals are equal', () => {
    expect(followUp([person('A', 2, 0, 0), person('B', 0, 1, 1)]).map((p) => p.code)).toEqual(['B', 'A'])
  })
})

describe('download file names', () => {
  it('uses the name the server gives, with its time stamp', () => {
    expect(fileName('attachment; filename="mas-report_staff_daily_2026-11-01_to_2026-11-29_20261129-181500.csv"', 'x.csv'))
      .toBe('mas-report_staff_daily_2026-11-01_to_2026-11-29_20261129-181500.csv')
    expect(fileName(null, 'report.csv')).toBe('report.csv')
  })
})
