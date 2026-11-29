import { describe, expect, it } from 'vitest'
import { LINES, nextLine } from './motivation.js'

describe('motivation lines', () => {
  it('has plenty of different, short lines', () => {
    expect(LINES.length).toBeGreaterThanOrEqual(20)
    expect(new Set(LINES).size).toBe(LINES.length)
    for (const line of LINES) expect(line.length).toBeLessThanOrEqual(70)
  })

  it('never shows the same line twice in a row', () => {
    for (let previous = 0; previous < LINES.length; previous++) {
      for (const draw of [0, 0.25, 0.5, 0.75, 0.999999]) {
        const next = nextLine(previous, () => draw)
        expect(next).not.toBe(previous)
        expect(LINES[next]).toBeTruthy()
      }
    }
  })

  it('can start on any line', () => {
    expect(nextLine(-1, () => 0)).toBe(0)
    expect(nextLine(-1, () => 0.999999)).toBe(LINES.length - 1)
  })
})
