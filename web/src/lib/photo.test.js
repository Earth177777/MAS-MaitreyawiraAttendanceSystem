import { describe, expect, it } from 'vitest'
import { fitWithin, initials } from './photo.js'

describe('shrinking a photo before it is sent', () => {
  it('keeps the shape and fits the longer side', () => {
    expect(fitWithin(3000, 4000, 600)).toEqual({ width: 450, height: 600 })
    expect(fitWithin(4000, 3000, 600)).toEqual({ width: 600, height: 450 })
  })

  it('never makes a small photo bigger, or a side disappear', () => {
    expect(fitWithin(300, 200, 600)).toEqual({ width: 300, height: 200 })
    expect(fitWithin(5000, 2, 600)).toEqual({ width: 600, height: 1 })
  })
})

describe('letters shown when there is no photo', () => {
  it('takes the first letters of the first and last words', () => {
    expect(initials('Sample Person Ten')).toBe('ST')
    expect(initials('  alice  ')).toBe('A')
    expect(initials('老师 王')).toBe('老王')
    expect(initials('')).toBe('?')
  })
})
