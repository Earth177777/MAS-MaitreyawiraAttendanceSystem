import { describe, expect, it } from 'vitest'
import { adminPath, findScreen, parseAdminPath, screenSlug } from './adminRoute.js'

const GROUPS = [{ id: 1, name: 'Staff' }, { id: 2, name: 'Students (test)' }, { id: 3, name: 'students test' }, { id: 4, name: '老师' }, { id: 5, name: '!!!' }]

describe('the screen part of an admin address', () => {
  it('is the screen name in plain address form', () => {
    expect(screenSlug(GROUPS[0], GROUPS)).toBe('staff')
    expect(screenSlug(GROUPS[1], GROUPS)).toBe('students-test')
    expect(screenSlug(GROUPS[3], GROUPS)).toBe('老师')
  })

  it('stays different when two names would look the same, or have no letters', () => {
    expect(screenSlug(GROUPS[2], GROUPS)).toBe('students-test-3')
    expect(screenSlug(GROUPS[4], GROUPS)).toBe('screen-5')
  })
})

describe('admin addresses', () => {
  it('are read as /admin/{screen}/{panel}', () => {
    expect(parseAdminPath('/admin/staff/attendance')).toEqual({ screen: 'staff', panel: 'attendance' })
    expect(parseAdminPath('/admin/staff/analytics')).toEqual({ screen: 'staff', panel: 'report' })
    expect(parseAdminPath('/admin/%E8%80%81%E5%B8%88/today')).toEqual({ screen: '老师', panel: 'today' })
  })

  it('also accept the start page, the institution page and the older short addresses', () => {
    expect(parseAdminPath('/admin')).toEqual({ screen: null, panel: 'today' })
    expect(parseAdminPath('/admin/institution')).toEqual({ screen: null, panel: 'institution' })
    expect(parseAdminPath('/admin/analytics')).toEqual({ screen: null, panel: 'report' })
    expect(parseAdminPath('/admin/attendance')).toEqual({ screen: null, panel: 'attendance' })
  })

  it('call the analytics page Report, and still understand the old addresses', () => {
    expect(parseAdminPath('/admin/staff/report')).toEqual({ screen: 'staff', panel: 'report' })
    expect(parseAdminPath('/admin/staff/analytics')).toEqual({ screen: 'staff', panel: 'report' })
    expect(parseAdminPath('/admin/analytics')).toEqual({ screen: null, panel: 'report' })
  })

  it('call the people list Data, and still understand the old People addresses', () => {
    expect(parseAdminPath('/admin/staff/data')).toEqual({ screen: 'staff', panel: 'data' })
    expect(parseAdminPath('/admin/staff/people')).toEqual({ screen: 'staff', panel: 'data' })
    expect(parseAdminPath('/admin/people')).toEqual({ screen: null, panel: 'data' })
  })

  it('refuse everything else', () => {
    for (const path of ['/', '/administrator', '/admin/staff', '/admin/staff/nonsense', '/admin/staff/institution', '/admin/staff/today/more', '/admin/%E0%A4%A/today']) {
      expect(parseAdminPath(path)).toBeNull()
    }
  })

  it('are written the same way', () => {
    expect(adminPath('staff', 'attendance')).toBe('/admin/staff/attendance')
    expect(adminPath('老师', 'today')).toBe('/admin/%E8%80%81%E5%B8%88/today')
    expect(adminPath('staff', 'institution')).toBe('/admin/institution')
  })
})

describe('which screen an address means', () => {
  it('is the one it names', () => {
    expect(findScreen(GROUPS, 'students-test', 1).id).toBe(2)
  })

  it('falls back to the last one used, so renaming a screen keeps you on it', () => {
    expect(findScreen(GROUPS, 'old-name', 4).id).toBe(4)
    expect(findScreen(GROUPS, null, 2).id).toBe(2)
  })

  it('falls back to the first one the admin may manage', () => {
    expect(findScreen([GROUPS[1]], 'staff', 1).id).toBe(2)
  })
})
