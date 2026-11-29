// When the camera is only partly sure who someone is, the screen asks them to turn their
// head left and then right. The turned views are compared with the angles saved at
// enrolment. The pass score is not lowered: a partial match only starts the check.
//
// To be accepted, both sides must look like the same person, at least two frames must
// fully match that person, and no frame may fully match anyone else.

export const PARTLY_SURE = 0.3 // the pass score is 0.45 (faceMath.js)
const SIDES = ['left', 'right']
const AGREEING_FRAMES = 2 // enough to move on from a side
const MAX_FRAMES = 5 // looked at on one side before giving up on it
const FULL_MATCHES = 2 // the same as a straight-ahead check-in needs

// isPartlySure: not a pass, but near enough to be worth another look. That includes a good
// score that is too close to a second person's.
export function isPartlySure(result) {
  return !result.matched && Boolean(result.candidate) && result.bestScore >= PARTLY_SURE
}

export function createLookAround(candidateId) {
  let side = 0
  let frames = 0
  let agreeing = 0
  let fullMatches = 0
  let best = { score: 0, person: null }
  let decision = null
  const decide = (answer) => (decision = answer)

  return {
    side: () => SIDES[side],
    // observe takes the matcher's answer for one frame in which the asked-for turn is held.
    observe(result) {
      if (decision) return decision
      if (result.matched && result.person.staffId !== candidateId) return decide({ state: 'rejected' })
      frames++
      if (result.candidate?.staffId === candidateId && result.bestScore >= PARTLY_SURE) {
        agreeing++
        if (result.matched) {
          fullMatches++
          if (result.score > best.score) best = { score: result.score, person: result.person }
        }
      }
      if (agreeing < AGREEING_FRAMES && frames < MAX_FRAMES) return { state: 'turn', side: SIDES[side] }
      if (agreeing === 0) return decide({ state: 'rejected' })
      if (side < SIDES.length - 1) {
        side++
        frames = 0
        agreeing = 0
        return { state: 'turn', side: SIDES[side] }
      }
      return decide(fullMatches >= FULL_MATCHES ? { state: 'accepted', ...best } : { state: 'rejected' })
    },
  }
}
