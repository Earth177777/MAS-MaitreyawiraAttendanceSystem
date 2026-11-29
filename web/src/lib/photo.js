// A person's photo: shrinking it before it is sent, and what to show without one.

// fitWithin keeps the shape and makes the longer side at most `max`. It never enlarges.
export function fitWithin(width, height, max) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

export function initials(name) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const letters = words.length === 1 ? [words[0]] : [words[0], words[words.length - 1]]
  return letters.map((word) => [...word][0].toUpperCase()).join('')
}

// preparePhoto turns any picture the browser can read into a small JPEG, turned the right
// way up. The server checks it and rewrites it again.
export async function preparePhoto(file, max = 600) {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const size = fitWithin(picture.width, picture.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const draw = canvas.getContext('2d')
  draw.fillStyle = '#fff'
  draw.fillRect(0, 0, size.width, size.height)
  draw.drawImage(picture, 0, 0, size.width, size.height)
  picture.close()
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('not made'))), 'image/jpeg', 0.85))
}
