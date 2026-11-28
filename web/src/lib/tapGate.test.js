import { describe, expect, test } from 'vitest'
import { createTapGate } from './tapGate.js'

function setup() {
  let time = 0
  let opened = 0
  const gate = createTapGate({ onOpen: () => opened++, now: () => time })
  const tap = (times, gap = 200) => { for (let i = 0; i < times; i++) { time += gap; gate.tap() } }
  return { tap, opened: () => opened }
}

describe('logo tap gate', () => {
  test('opens on the eighth quick tap, not before', () => {
    const { tap, opened } = setup()
    tap(7)
    expect(opened()).toBe(0)
    tap(1)
    expect(opened()).toBe(1)
  })

  test('starts counting again after a pause', () => {
    const { tap, opened } = setup()
    tap(5)
    tap(1, 3000)
    tap(6)
    expect(opened()).toBe(0)
    tap(1)
    expect(opened()).toBe(1)
  })

  test('needs eight fresh taps to open a second time', () => {
    const { tap, opened } = setup()
    tap(9)
    expect(opened()).toBe(1)
    tap(7)
    expect(opened()).toBe(2)
  })
})
