import { describe, expect, it } from 'vitest'
import { scanGuide } from './scanGuide.js'

const all = { face: true, card: true, manual: true }

describe('the all-in-one scanner with every method on', () => {
  it('just shows the camera, with card working at the same time and manual tucked away', () => {
    const guide = scanGuide(all, 'scanning')
    expect(guide).toMatchObject({ show: 'camera', warning: false, title: 'Look at the camera', manual: 'link', retry: false })
    expect(guide.hint).toContain('tap your card on the reader')
  })

  it('says the face was not recognised, asks for the card, and offers manual entry last', () => {
    expect(scanGuide(all, 'failed')).toEqual({
      show: 'camera', warning: true, title: 'Face not recognised', hint: 'Tap your card on the reader.', manual: 'button', retry: true,
    })
  })

  it('asks the person to look left, then right, when it is only partly sure', () => {
    expect(scanGuide(all, 'turn-left')).toMatchObject({ show: 'camera', warning: false, title: 'Turn your head left', manual: 'link', retry: false })
    expect(scanGuide(all, 'turn-right')).toMatchObject({ show: 'camera', title: 'Now turn your head right' })
    expect(scanGuide(all, 'turn-left').hint).toContain('Almost there')
  })

  it('moves to the card when the camera cannot be used', () => {
    expect(scanGuide(all, 'unavailable')).toMatchObject({ show: 'camera', warning: true, title: 'The camera is not available', hint: 'Tap your card on the reader.', manual: 'button', retry: false })
  })

  it('does not turn the camera on when nobody here has a face set up', () => {
    expect(scanGuide(all, 'no-faces')).toMatchObject({ show: 'card', title: 'Tap your card on the reader', manual: 'link' })
  })
})

describe('the scanner with some methods off', () => {
  it('only asks for the card when face is off', () => {
    expect(scanGuide({ face: false, card: true, manual: true }, 'scanning')).toMatchObject({ show: 'card', title: 'Tap your card on the reader', manual: 'link' })
    expect(scanGuide({ face: false, card: true, manual: false }, 'scanning')).toMatchObject({ show: 'card', manual: null })
  })

  it('goes straight to the form when only manual entry is on', () => {
    expect(scanGuide({ face: false, card: false, manual: true }, 'scanning')).toMatchObject({ show: 'form' })
  })

  it('never mentions a card that is switched off', () => {
    const noCard = { face: true, card: false, manual: true }
    for (const camera of ['scanning', 'failed', 'unavailable', 'no-faces']) {
      expect(JSON.stringify(scanGuide(noCard, camera))).not.toMatch(/card/i)
    }
    expect(scanGuide(noCard, 'failed')).toMatchObject({ hint: 'Look at the camera again, or use manual entry.', manual: 'button' })
    expect(scanGuide(noCard, 'no-faces')).toMatchObject({ show: 'form' })
  })

  it('says who to ask when nothing else is on', () => {
    expect(scanGuide({ face: true, card: false, manual: false }, 'unavailable')).toMatchObject({ hint: 'Ask an admin for help.', manual: null })
  })
})
