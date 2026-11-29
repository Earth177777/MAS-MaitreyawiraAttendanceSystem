// Pure geometry, pose, liveness, tensor preprocessing, and embedding matching for
// Glance-style face enrollment and recognition (OpenCV SFace + MediaPipe Face Landmarker).
export const SFACE_DST = [
  [38.2946, 51.6963], // left eye
  [73.5318, 51.5014], // right eye
  [56.0252, 71.7366], // nose tip
  [41.5493, 92.3655], // left mouth corner
  [70.7299, 92.2041], // right mouth corner
]

export const POSE_STEPS = [
  { id: 'center', label: 'Look straight ahead' },
  { id: 'left', label: 'Slowly turn your head left' },
  { id: 'right', label: 'Slowly turn your head right' },
  { id: 'up', label: 'Tilt your head slightly up' },
  { id: 'down', label: 'Tilt your head slightly down' },
]

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

// Extracts 5 pixel coordinates ordered to match SFACE_DST [leftEye, rightEye, nose, leftMouth, rightMouth].
export function extractFivePoints(landmarks, width, height) {
  const eyeA = landmarks.length > 473 ? landmarks[468] : mid(landmarks[33], landmarks[133])
  const eyeB = landmarks.length > 473 ? landmarks[473] : mid(landmarks[362], landmarks[263])
  const [leftEye, rightEye] = eyeA.x <= eyeB.x ? [eyeA, eyeB] : [eyeB, eyeA]
  const nose = landmarks[1]
  const mA = landmarks[61]
  const mB = landmarks[291]
  const [leftMouth, rightMouth] = mA.x <= mB.x ? [mA, mB] : [mB, mA]
  return [leftEye, rightEye, nose, leftMouth, rightMouth].map((p) => [p.x * width, p.y * height])
}

// Closed-form 2D similarity transform mapping src -> dst:
// x' = a*x - b*y + tx, y' = b*x + a*y + ty (matches ctx.setTransform(a, b, -b, a, tx, ty)).
export function similarityTransform(src, dst = SFACE_DST) {
  const n = src.length
  let sx = 0
  let sy = 0
  let ux = 0
  let uy = 0
  for (let i = 0; i < n; i++) {
    sx += src[i][0]
    sy += src[i][1]
    ux += dst[i][0]
    uy += dst[i][1]
  }
  sx /= n
  sy /= n
  ux /= n
  uy /= n

  let denom = 0
  let numA = 0
  let numB = 0
  for (let i = 0; i < n; i++) {
    const dx = src[i][0] - sx
    const dy = src[i][1] - sy
    const du = dst[i][0] - ux
    const dv = dst[i][1] - uy
    denom += dx * dx + dy * dy
    numA += dx * du + dy * dv
    numB += dx * dv - dy * du
  }
  const a = denom > 1e-9 ? numA / denom : 1
  const b = denom > 1e-9 ? numB / denom : 0
  return { a, b, tx: ux - (a * sx - b * sy), ty: uy - (b * sx + a * sy) }
}

export function estimatePose(landmarks) {
  const leftEye = landmarks[33]
  const rightEye = landmarks[263]
  const nose = landmarks[1]
  const mouthMid = mid(landmarks[61], landmarks[291])
  const eyeMid = mid(leftEye, rightEye)
  const eyeSpan = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y)
  const verticalSpan = Math.max(0.02, mouthMid.y - eyeMid.y)
  const yaw = eyeSpan > 1e-4 ? (nose.x - eyeMid.x) / eyeSpan : 0
  const pitch = (nose.y - eyeMid.y) / verticalSpan
  const centered = nose.x >= 0.25 && nose.x <= 0.75 && nose.y >= 0.22 && nose.y <= 0.78
  return { yaw, pitch, faceSpan: eyeSpan, centered }
}

export function checkPoseStep(stepId, pose, basePose) {
  if (!pose || !pose.centered || pose.faceSpan < 0.11) return false
  if (stepId === 'center') return Math.abs(pose.yaw) <= 0.14
  if (!basePose) return false
  switch (stepId) {
    case 'left':
      return pose.yaw - basePose.yaw >= 0.14
    case 'right':
      return pose.yaw - basePose.yaw <= -0.14
    case 'up':
      return pose.pitch - basePose.pitch <= -0.10
    case 'down':
      return pose.pitch - basePose.pitch >= 0.10
    default:
      return false
  }
}

export function l2Normalize(vec) {
  let sum = 0
  for (let i = 0; i < vec.length; i++) sum += vec[i] * vec[i]
  const norm = Math.sqrt(sum)
  const out = new Float32Array(vec.length)
  if (norm <= 1e-12) return out
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm
  return out
}

export function cosineSimilarity(a, b) {
  let dot = 0
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i]
  return dot
}

export function serializeTemplate(embeddings) {
  return {
    version: 1,
    model: 'sface-2021dec',
    dim: 128,
    embeddings: embeddings.map((vec) => Array.from(l2Normalize(vec), (v) => Number(v.toFixed(5)))),
  }
}

export function matchFace(embedding, people, { threshold = 0.45, margin = 0.06 } = {}) {
  if (!people?.length) return { matched: false, bestScore: 0, uncertain: false }
  const probe = l2Normalize(embedding)
  let best = null
  let bestScore = -Infinity
  let secondScore = -Infinity

  for (const person of people) {
    let personBest = -Infinity
    for (const stored of person.embeddings ?? []) {
      const score = cosineSimilarity(probe, stored)
      if (score > personBest) personBest = score
    }
    if (personBest > bestScore) {
      secondScore = bestScore
      bestScore = personBest
      best = person
    } else if (personBest > secondScore) {
      secondScore = personBest
    }
  }

  // candidate is who it looks most like, whether or not that is enough to pass.
  if (bestScore < threshold) {
    return { matched: false, bestScore: Math.max(0, bestScore), uncertain: false, candidate: best }
  }
  const gap = people.length === 1 ? 1 : bestScore - secondScore
  if (gap < margin) {
    return { matched: false, bestScore, uncertain: true, candidate: best }
  }
  return { matched: true, person: best, candidate: best, score: bestScore, bestScore, margin: gap }
}

// Rolling-window liveness check: requires either a blink or subtle natural 3D head movement
// over >= 700ms so a static printed photograph is rejected.
export function createLivenessTracker({ windowMs = 2500, blinkThreshold = 0.35, minMotion = 0.035, minFrames = 6, minDurationMs = 700 } = {}) {
  let samples = []
  return {
    reset() {
      samples = []
    },
    push({ at, yaw, pitch, blinkScore = 0 }) {
      samples.push({ at, yaw, pitch, blinkScore })
      const cutoff = at - windowMs
      while (samples.length > 0 && samples[0].at < cutoff) samples.shift()
      if (samples.length < minFrames || at - samples[0].at < minDurationMs) {
        return { live: false, reason: 'observing' }
      }
      let minYaw = Infinity
      let maxYaw = -Infinity
      let minPitch = Infinity
      let maxPitch = -Infinity
      let minBlink = Infinity
      let maxBlink = -Infinity
      for (const s of samples) {
        if (s.yaw < minYaw) minYaw = s.yaw
        if (s.yaw > maxYaw) maxYaw = s.yaw
        if (s.pitch < minPitch) minPitch = s.pitch
        if (s.pitch > maxPitch) maxPitch = s.pitch
        if (s.blinkScore < minBlink) minBlink = s.blinkScore
        if (s.blinkScore > maxBlink) maxBlink = s.blinkScore
      }
      const blinked = maxBlink - minBlink >= blinkThreshold
      const moved = (maxYaw - minYaw) + (maxPitch - minPitch) >= minMotion
      return { live: blinked || moved, blinked, moved }
    },
  }
}

// OpenCV FaceRecognizerSF expects [1, 3, 112, 112] NCHW float32 in RGB [0, 255].
export function rgbImageDataToSfaceTensor(rgba, width = 112, height = 112) {
  const plane = width * height
  const out = new Float32Array(3 * plane)
  for (let i = 0; i < plane; i++) {
    const j = i * 4
    out[i] = rgba[j]
    out[plane + i] = rgba[j + 1]
    out[2 * plane + i] = rgba[j + 2]
  }
  return out
}
