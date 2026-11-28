// Reads a USB card reader that types the card number like a keyboard, then Enter.
// A reader types far faster than a person, which is how the two are told apart.
const FORM_FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export function createCardReader({ onCard, now = Date.now, maxGapMs = 60, minLength = 4, repeatMs = 3000 }) {
  let buffer = ''
  let lastKeyAt = 0
  let lastCard = { number: '', at: -Infinity }

  return {
    handleKey(event) {
      const target = event.target ?? {}
      if (FORM_FIELDS.has(target.tagName) || target.isContentEditable || event.ctrlKey || event.metaKey || event.altKey) {
        buffer = ''
        return
      }
      const time = now()
      if (time - lastKeyAt > maxGapMs) buffer = ''
      lastKeyAt = time

      if (event.key === 'Enter') {
        const number = buffer
        buffer = ''
        if (number.length < minLength) return
        event.preventDefault() // otherwise this Enter would also press a focused button
        if (number === lastCard.number && time - lastCard.at < repeatMs) return
        lastCard = { number, at: time }
        onCard(number)
      } else if (event.key.length === 1) {
        buffer = (buffer + event.key).slice(-64)
      }
    },
  }
}
