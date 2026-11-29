#!/bin/sh
# Downloads local on-device face models (Apache-2.0) and copies WASM runtimes from web/node_modules.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
MODELS="$ROOT/web/public/models"
MP_WASM="$ROOT/web/public/wasm/mediapipe"
ORT_WASM="$ROOT/web/public/wasm/ort"

mkdir -p "$MODELS" "$MP_WASM" "$ORT_WASM"
# The runtimes are copied from the web packages, so install them first on a fresh copy.
[ -d "$ROOT/web/node_modules" ] || (cd "$ROOT/web" && npm ci --no-fund)

if [ ! -s "$MODELS/face_landmarker.task" ]; then
  echo "Downloading MediaPipe face_landmarker.task..."
  curl -fsSL "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task" -o "$MODELS/face_landmarker.task"
fi

if [ ! -s "$MODELS/face_recognition_sface_2021dec.onnx" ]; then
  echo "Downloading OpenCV Zoo face_recognition_sface_2021dec.onnx..."
  curl -fsSL "https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx" -o "$MODELS/face_recognition_sface_2021dec.onnx"
fi

cp -f "$ROOT/web/node_modules/@mediapipe/tasks-vision/wasm/"* "$MP_WASM/"
cp -f "$ROOT/web/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded"* "$ORT_WASM/"
