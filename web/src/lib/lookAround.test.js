import { describe, expect, it } from 'vitest'
import { createLookAround, isPartlySure } from './lookAround.js'
import { matchFace } from './faceMath.js'

const ana = { staffId: 1, name: 'Ana' }
const ben = { staffId: 2, name: 'Ben' }
// What the matcher answers for one camera frame.
const full = (person, score = 0.6) => ({ matched: true, person, candidate: person, score, bestScore: score })
const partly = (person, score = 0.38) => ({ matched: false, candidate: person, bestScore: score })
const poor = (person = ana) => partly(person, 0.12)

const run = (check, frames) => frames.reduce((_, frame) => check.observe(frame), null)

describe('when to ask someone to look left and right', () => {
  it('is when the camera is partly sure who it is', () => {
    expect(isPartlySure(partly(ana, 0.3))).toBe(true)
    expect(isPartlySure(partly(ana, 0.44))).toBe(true)
    // Good score, but too close to a second person.
    expect(isPartlySure({ matched: false, uncertain: true, candidate: ana, bestScore: 0.55 })).toBe(true)
  })

  it('is not for a clear match, a stranger, or nobody enrolled', () => {
    expect(isPartlySure(full(ana))).toBe(false)
    expect(isPartlySure(partly(ana, 0.29))).toBe(false)
    expect(isPartlySure({ matched: false, bestScore: 0 })).toBe(false)
  })

  it('learns the likely person from the matcher even below the pass score', () => {
    const at = (x, y) => [x, y, ...Array(126).fill(0)]
    const result = matchFace(at(0.4, Math.sqrt(1 - 0.16)), [{ ...ana, embeddings: [at(1, 0)] }, { ...ben, embeddings: [at(0, -1)] }])
    expect(result.matched).toBe(false)
    expect(result.candidate.staffId).toBe(1)
  })
})

describe('the look left and right check', () => {
  it('asks for left first, then right', () => {
    const check = createLookAround(ana.staffId)
    expect(check.side()).toBe('left')
    expect(run(check, [full(ana), full(ana)])).toEqual({ state: 'turn', side: 'right' })
  })

  it('accepts only after both sides agree and two frames fully match', () => {
    const check = createLookAround(ana.staffId)
    run(check, [partly(ana), full(ana, 0.52)])
    expect(run(check, [partly(ana), full(ana, 0.61)])).toEqual({ state: 'accepted', person: ana, score: 0.61 })
  })

  it('never lowers the pass score: partly sure on both sides is still a no', () => {
    const check = createLookAround(ana.staffId)
    run(check, [partly(ana), partly(ana)])
    expect(run(check, [partly(ana), partly(ana)])).toEqual({ state: 'rejected' })
  })

  it('is a no with only one full match', () => {
    const check = createLookAround(ana.staffId)
    run(check, [full(ana), partly(ana)])
    expect(run(check, [partly(ana), partly(ana)])).toEqual({ state: 'rejected' })
  })

  it('stops at once if any frame fully matches someone else', () => {
    const check = createLookAround(ana.staffId)
    run(check, [full(ana), full(ana)])
    expect(check.observe(full(ben))).toEqual({ state: 'rejected' })
  })

  it('is a no when one side never looks like the same person', () => {
    const check = createLookAround(ana.staffId)
    run(check, [full(ana), full(ana)])
    expect(run(check, [poor(), poor(), poor(), partly(ben), poor()])).toEqual({ state: 'rejected' })
  })

  it('allows a few blurred frames on a side', () => {
    const check = createLookAround(ana.staffId)
    expect(run(check, [poor(), poor(), full(ana), full(ana)])).toEqual({ state: 'turn', side: 'right' })
  })

  it('stays decided once it has answered', () => {
    const check = createLookAround(ana.staffId)
    check.observe(full(ben))
    expect(run(check, [full(ana), full(ana), full(ana), full(ana)])).toEqual({ state: 'rejected' })
  })
})
