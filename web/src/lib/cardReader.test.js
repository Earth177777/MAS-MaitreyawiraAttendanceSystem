import { describe, expect, test } from 'vitest'
import { createCardReader } from './cardReader.js'

// A USB reader that types like a keyboard sends characters a few milliseconds apart, then Enter.
function setup() {
  const cards = []
  let time = 1000
  const reader = createCardReader({ onCard: (n) => cards.push(n), now: () => time })
  const press = (key, extra = {}, gap = 10) => {
    time += gap
    const e = { key, target: { tagName: 'BODY' }, prevented: false, preventDefault() { this.prevented = true }, ...extra }
    reader.handleKey(e)
    return e
  }
  const swipe = (text, extra, gap) => { for (const c of text) press(c, extra, gap); return press('Enter', extra, gap) }
  const wait = (ms) => { time += ms }
  return { cards, press, swipe, wait }
}

describe('card reader', () => {
  test('reads fast typing that ends with Enter, once', () => {
    const { cards, swipe } = setup()
    swipe('1000001')
    expect(cards).toEqual(['1000001'])
  })

  test('ignores a person typing slowly', () => {
    const { cards, swipe } = setup()
    swipe('1000001', {}, 200)
    expect(cards).toEqual([])
  })

  test('ignores keys typed into a form field', () => {
    const { cards, swipe } = setup()
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) swipe('1000001', { target: { tagName } })
    swipe('1000001', { target: { tagName: 'DIV', isContentEditable: true } })
    expect(cards).toEqual([])
  })

  test('counts a double tap once, and the same card again later', () => {
    const { cards, swipe, wait } = setup()
    swipe('1000001')
    wait(500)
    swipe('1000001')
    wait(3500)
    swipe('1000001')
    expect(cards).toEqual(['1000001', '1000001'])
  })

  test('ignores short bursts and keyboard shortcuts', () => {
    const { cards, swipe } = setup()
    swipe('12')
    swipe('1000001', { ctrlKey: true })
    expect(cards).toEqual([])
  })

  test('stops the Enter of a card from also pressing a focused button', () => {
    const { swipe, press } = setup()
    expect(swipe('1000001', { target: { tagName: 'BUTTON' } }).prevented).toBe(true)
    expect(press('Enter', { target: { tagName: 'BUTTON' } }, 500).prevented).toBe(false)
  })

  test('does not join an old partial read to a new card', () => {
    const { cards, press, swipe, wait } = setup()
    press('9')
    press('9')
    wait(400)
    swipe('1000002')
    expect(cards).toEqual(['1000002'])
  })
})
