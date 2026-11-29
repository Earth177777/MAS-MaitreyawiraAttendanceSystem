import { describe, expect, it } from 'vitest'
import { boxHeight, listNote, nearEnd, nextWanted } from './scrollList.js'

describe('a list that shows a few rows and scrolls for the rest', () => {
  it('is as tall as the rows it shows', () => {
    expect(boxHeight([40, 80, 120, 160, 200], 3)).toBe(120)
  })

  it('needs no height limit when everything fits', () => {
    expect(boxHeight([40, 80, 120], 3)).toBeNull()
    expect(boxHeight([], 3)).toBeNull()
  })

  it('knows when the end is close', () => {
    expect(nearEnd(0, 300, 1000)).toBe(false)
    expect(nearEnd(630, 300, 1000)).toBe(true)
    expect(nearEnd(700, 300, 1000)).toBe(true)
  })

  it('says that there is more to scroll to', () => {
    expect(listNote(3, 3, 3)).toBeNull()
    expect(listNote(12, 12, 3)).toBe('12 in total. Scroll down to see more.')
    expect(listNote(50, 1000, 8)).toBe('50 of 1000 loaded. Scroll down for more.')
  })
})

describe('loading more rows from the server', () => {
  it('asks for the next batch once the last one has arrived', () => {
    expect(nextWanted(50, 50, 1000, 50)).toBe(100)
  })

  it('does not ask again while a batch is still on its way, or when all have arrived', () => {
    expect(nextWanted(100, 50, 1000, 50)).toBe(100)
    expect(nextWanted(100, 70, 70, 50)).toBe(100)
  })
})
