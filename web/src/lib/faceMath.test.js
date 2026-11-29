import { describe, expect, it } from 'vitest'
import {
  SFACE_DST,
  checkPoseStep,
  cosineSimilarity,
  createLivenessTracker,
  estimatePose,
  extractFivePoints,
  l2Normalize,
  matchFace,
  rgbImageDataToSfaceTensor,
  serializeTemplate,
  similarityTransform,
} from './faceMath.js'

const unitAxis = (index) => {
  const v = Array(128).fill(0)
  v[index] = 1
  return v
}

function makeLandmarks({ noseX = 0.5, noseY = 0.5, eyeSpan = 0.24 } = {}) {
  const map = {}
  const half = eyeSpan / 2
  map[33] = { x: 0.5 - half - 0.03, y: 0.42 }
  map[133] = { x: 0.5 - half + 0.03, y: 0.42 }
  map[362] = { x: 0.5 + half - 0.03, y: 0.42 }
  map[263] = { x: 0.5 + half + 0.03, y: 0.42 }
  map[1] = { x: noseX, y: noseY }
  map[61] = { x: 0.43, y: 0.65 }
  map[291] = { x: 0.57, y: 0.65 }
  return map
}

describe('faceMath', () => {
  it('computes an accurate similarity transform back to SFACE_DST', () => {
    const scale = 1.8
    const angle = 0.25
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const src = SFACE_DST.map(([u, v]) => [
      scale * (cos * u - sin * v) + 40,
      scale * (sin * u + cos * v) + 25,
    ])
    const { a, b, tx, ty } = similarityTransform(src, SFACE_DST)
    for (let i = 0; i < src.length; i++) {
      const [x, y] = src[i]
      expect(a * x - b * y + tx).toBeCloseTo(SFACE_DST[i][0], 3)
      expect(b * x + a * y + ty).toBeCloseTo(SFACE_DST[i][1], 3)
    }
  })

  it('orders extracted 5 points left-to-right regardless of landmark swap', () => {
    const lm = makeLandmarks()
    const pts = extractFivePoints(lm, 100, 100)
    expect(pts[0][0]).toBeLessThan(pts[1][0])
    expect(pts[3][0]).toBeLessThan(pts[4][0])
    expect(pts[2]).toEqual([50, 50])
  })

  it('detects all five Glance enrollment pose steps', () => {
    const base = estimatePose(makeLandmarks({ noseX: 0.5, noseY: 0.48 }))
    expect(checkPoseStep('center', base, null)).toBe(true)
    expect(checkPoseStep('left', estimatePose(makeLandmarks({ noseX: 0.56, noseY: 0.48 })), base)).toBe(true)
    expect(checkPoseStep('right', estimatePose(makeLandmarks({ noseX: 0.44, noseY: 0.48 })), base)).toBe(true)
    expect(checkPoseStep('up', estimatePose(makeLandmarks({ noseX: 0.5, noseY: 0.43 })), base)).toBe(true)
    expect(checkPoseStep('down', estimatePose(makeLandmarks({ noseX: 0.5, noseY: 0.55 })), base)).toBe(true)
    expect(checkPoseStep('left', base, base)).toBe(false)
  })

  it('L2-normalizes and matches embeddings with margin rejection', () => {
    const a = l2Normalize([3, 4, ...Array(126).fill(0)])
    expect(cosineSimilarity(a, a)).toBeCloseTo(1, 5)

    const p1 = { staffId: 1, name: 'One', embeddings: [unitAxis(0)] }
    const p2 = { staffId: 2, name: 'Two', embeddings: [unitAxis(1)] }
    const clear = matchFace(unitAxis(0), [p1, p2])
    expect(clear.matched).toBe(true)
    expect(clear.person.staffId).toBe(1)

    // Ambiguous probe equally close to person 1 and person 2 must be rejected as uncertain.
    const tie = Array(128).fill(0)
    tie[0] = Math.SQRT1_2
    tie[1] = Math.SQRT1_2
    const ambiguous = matchFace(tie, [p1, p2])
    expect(ambiguous.matched).toBe(false)
    expect(ambiguous.uncertain).toBe(true)

    expect(matchFace(unitAxis(5), [p1, p2]).matched).toBe(false)
    expect(serializeTemplate([[3, 4, ...Array(126).fill(0)]]).dim).toBe(128)
  })

  it('rejects static frames and passes blink or natural head movement liveness', () => {
    const staticTracker = createLivenessTracker()
    for (let i = 0; i < 10; i++) {
      const res = staticTracker.push({ at: i * 150, yaw: 0.01, pitch: 0.25, blinkScore: 0.05 })
      expect(res.live).toBe(false)
    }

    const blinkTracker = createLivenessTracker()
    let blinkRes
    for (let i = 0; i < 8; i++) {
      blinkRes = blinkTracker.push({ at: i * 150, yaw: 0.01, pitch: 0.25, blinkScore: i === 4 ? 0.62 : 0.05 })
    }
    expect(blinkRes.live).toBe(true)
    expect(blinkRes.blinked).toBe(true)

    const motionTracker = createLivenessTracker()
    let motionRes
    for (let i = 0; i < 8; i++) {
      motionRes = motionTracker.push({ at: i * 150, yaw: i * 0.008, pitch: 0.25, blinkScore: 0.05 })
    }
    expect(motionRes.live).toBe(true)
    expect(motionRes.moved).toBe(true)
  })

  it('packs RGBA ImageData into NCHW RGB [0, 255] Float32Array for SFace', () => {
    const rgba = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255])
    const tensor = rgbImageDataToSfaceTensor(rgba, 2, 1)
    expect(Array.from(tensor)).toEqual([10, 40, 20, 50, 30, 60])
  })
})
