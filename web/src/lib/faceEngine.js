// Lazy singleton on-device face engine: MediaPipe Face Landmarker + OpenCV Zoo SFace (ONNX Runtime Web).
// Neither runtime nor model is loaded until a camera is opened and face recognition is actually needed.
import { estimatePose, extractFivePoints, l2Normalize, rgbImageDataToSfaceTensor, similarityTransform } from './faceMath.js'

let loading = null
let cropCanvas = null
let cropCtx = null

function blinkFromBlendshapes(blendshapes) {
  const cats = blendshapes?.[0]?.categories
  if (!cats) return 0
  let left = 0
  let right = 0
  for (const c of cats) {
    if (c.categoryName === 'eyeBlinkLeft') left = c.score
    else if (c.categoryName === 'eyeBlinkRight') right = c.score
  }
  return (left + right) / 2
}

export async function ensureFaceEngine() {
  if (loading) return loading
  loading = (async () => {
    const [{ FaceLandmarker, FilesetResolver }, ort] = await Promise.all([
      import('@mediapipe/tasks-vision'),
      import('onnxruntime-web/wasm'),
    ])
    ort.env.wasm.wasmPaths = '/wasm/ort/'
    ort.env.wasm.numThreads = 1

    const vision = await FilesetResolver.forVisionTasks('/wasm/mediapipe')
    const [landmarker, session] = await Promise.all([
      FaceLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: '/models/face_landmarker.task' },
        runningMode: 'VIDEO',
        numFaces: 2,
        outputFaceBlendshapes: true,
      }),
      ort.InferenceSession.create('/models/face_recognition_sface_2021dec.onnx', {
        executionProviders: ['wasm'],
      }),
    ])
    return { landmarker, session, ort }
  })().catch((err) => {
    loading = null
    throw err
  })
  return loading
}

export function analyzeFrame(engine, video, timestampMs) {
  const res = engine.landmarker.detectForVideo(video, timestampMs)
  const faceCount = res.faceLandmarks?.length ?? 0
  if (faceCount !== 1) {
    return { faceCount, landmarks: null, pose: null, blinkScore: 0 }
  }
  const landmarks = res.faceLandmarks[0]
  return {
    faceCount: 1,
    landmarks,
    pose: estimatePose(landmarks),
    blinkScore: blinkFromBlendshapes(res.faceBlendshapes),
  }
}

export async function extractEmbedding(engine, video, landmarks) {
  if (!cropCanvas) {
    cropCanvas = document.createElement('canvas')
    cropCanvas.width = 112
    cropCanvas.height = 112
    cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true })
  }
  const src5 = extractFivePoints(landmarks, video.videoWidth, video.videoHeight)
  const { a, b, tx, ty } = similarityTransform(src5)
  cropCtx.setTransform(1, 0, 0, 1, 0, 0)
  cropCtx.clearRect(0, 0, 112, 112)
  cropCtx.setTransform(a, b, -b, a, tx, ty)
  cropCtx.drawImage(video, 0, 0)
  cropCtx.setTransform(1, 0, 0, 1, 0, 0)

  const rgba = cropCtx.getImageData(0, 0, 112, 112).data
  const data = rgbImageDataToSfaceTensor(rgba, 112, 112)
  const inputName = engine.session.inputNames[0]
  const outputName = engine.session.outputNames[0]
  const tensor = new engine.ort.Tensor('float32', data, [1, 3, 112, 112])
  const out = await engine.session.run({ [inputName]: tensor })
  return Array.from(l2Normalize(out[outputName].data))
}
