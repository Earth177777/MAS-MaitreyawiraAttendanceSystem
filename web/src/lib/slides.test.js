import { describe, expect, it } from 'vitest'
import { DEFAULT_SLIDES, slidesFor } from './slides.js'

describe('idle banner slides', () => {
  it('shows MPS, then MITC, then a test banner by default', () => {
    expect(DEFAULT_SLIDES.map((s) => s.id)).toEqual(['mps', 'mitc', 'test'])
    const [mps, mitc, test] = DEFAULT_SLIDES
    expect(mps.address).toBe('mps.maitreyawira.com')
    expect(mps.kicker.toLowerCase()).toContain('point system')
    expect(mitc.title).toBe('Maitreyawira Innovation Technology Club')
    expect(test.title).toBe('TEST BANNER')
  })

  it('marks the pale banner, so the dots over it can be dark', () => {
    expect(DEFAULT_SLIDES.filter((s) => s.light).map((s) => s.id)).toEqual(['mitc'])
  })

  it('uses the defaults when the screen has no banners of its own', () => {
    expect(slidesFor([], [])).toBe(DEFAULT_SLIDES)
  })

  it('shows only the uploaded banners when there are some', () => {
    expect(slidesFor([4, 5], ['blob:a', 'blob:b'])).toEqual([{ id: 'blob:a', src: 'blob:a' }, { id: 'blob:b', src: 'blob:b' }])
  })

  it('does not swap in the defaults while uploaded banners are still downloading', () => {
    expect(slidesFor([4, 5], [])).toEqual([])
  })

  it('shows nothing before the screen settings have arrived', () => {
    expect(slidesFor(undefined, [])).toEqual([])
  })
})
