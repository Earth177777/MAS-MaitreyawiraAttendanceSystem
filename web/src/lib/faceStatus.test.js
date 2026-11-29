import { describe, expect, it } from 'vitest'
import { faceStatus } from './faceStatus.js'

describe('face status in the People table', () => {
  it('is available only when consent for the data is recorded', () => {
    expect(faceStatus({ hasFace: true, faceConsentAt: '2026-11-29T10:00:00Z' })).toEqual({ label: 'Available', tone: 'success' })
  })

  it('asks for consent when data has no record of it', () => {
    expect(faceStatus({ hasFace: true, faceConsentAt: null })).toEqual({ label: 'Needs consent', tone: 'warning' })
  })

  it('says when there is no face data', () => {
    expect(faceStatus({ hasFace: false, faceConsentAt: null })).toEqual({ label: 'Not available', tone: '' })
  })
})
