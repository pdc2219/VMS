/**
 * Genuine Human Face / Portrait Photo Validator
 * Combines browser FaceDetector API (when available) with an offline Canvas
 * portrait skin-tone, lighting, variance, and edge-contrast check so non-human
 * images (walls, ceilings, documents, dark/covered cameras, logos) are rejected.
 */

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not decode image file'))
    img.src = src
  })
}

export async function validateHumanPhoto(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return { valid: false, reason: 'Please capture or upload a valid visitor photograph.' }
  }

  let img
  try {
    img = await loadImage(dataUrl)
  } catch {
    return { valid: false, reason: 'Unreadable image format. Please capture or upload a JPG/PNG portrait.' }
  }

  const w = img.naturalWidth || img.width
  const h = img.naturalHeight || img.height
  if (w < 120 || h < 120) {
    return { valid: false, reason: 'Photo resolution is too small. Please take a clear close-up face photo.' }
  }

  const targetW = 240
  const targetH = Math.max(120, Math.round((h / w) * targetW))
  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return { valid: true }

  ctx.drawImage(img, 0, 0, targetW, targetH)

  // Tier 1: Native Chromium FaceDetector API (if available and supported on OS)
  if (typeof window !== 'undefined' && typeof window.FaceDetector === 'function') {
    try {
      const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 3 })
      const faces = await detector.detect(canvas)
      if (Array.isArray(faces)) {
        if (faces.length === 0) {
          return {
            valid: false,
            reason: 'No genuine human face detected. Please face the camera clearly with good lighting (avoid objects or blank walls).'
          }
        }
        const biggest = faces.reduce((max, f) =>
          (f.boundingBox.width * f.boundingBox.height > max.boundingBox.width * max.boundingBox.height ? f : max),
          faces[0]
        )
        if (biggest.boundingBox.width < targetW * 0.1 || biggest.boundingBox.height < targetH * 0.1) {
          return {
            valid: false,
            reason: 'Detected face is too far away or small. Please move closer to the camera.'
          }
        }
        return { valid: true }
      }
    } catch {
      // Fallback cleanly to Canvas portrait analysis below
    }
  }

  // Tier 2: Offline Canvas Portrait Analysis (YCbCr Skin Tone + Contrast + Luminance)
  const { data } = ctx.getImageData(0, 0, targetW, targetH)
  const totalPixels = targetW * targetH

  let sumLuma = 0
  let sumSqLuma = 0
  let brightWhiteCount = 0

  // Central portrait region (head/face typically sits here)
  const xMin = Math.floor(targetW * 0.16)
  const xMax = Math.ceil(targetW * 0.84)
  const yMin = Math.floor(targetH * 0.10)
  const yMax = Math.ceil(targetH * 0.88)

  let centerPixels = 0
  let skinPixels = 0
  let centerEdgeSum = 0

  for (let y = 0; y < targetH; y++) {
    for (let x = 0; x < targetW; x++) {
      const idx = (y * targetW + x) * 4
      const r = data[idx]
      const g = data[idx + 1]
      const b = data[idx + 2]

      const luma = 0.299 * r + 0.587 * g + 0.114 * b
      sumLuma += luma
      sumSqLuma += luma * luma
      if (r > 242 && g > 242 && b > 242) brightWhiteCount++

      if (x >= xMin && x < xMax && y >= yMin && y < yMax) {
        centerPixels++

        // YCbCr human skin locus (covers fair to deep complexions under indoor lighting)
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b

        const isSkinYCbCr = luma >= 35 && luma <= 240 && cb >= 74 && cb <= 130 && cr >= 131 && cr <= 182
        const isWarmRgb = r > 55 && g > 30 && b > 18 && r >= g && (r - b) >= 10 && Math.abs(r - g) <= 95
        if (isSkinYCbCr && isWarmRgb) {
          skinPixels++
        }

        if (x > xMin && y > yMin) {
          const prevIdx = (y * targetW + (x - 1)) * 4
          const prevLuma = 0.299 * data[prevIdx] + 0.587 * data[prevIdx + 1] + 0.114 * data[prevIdx + 2]
          centerEdgeSum += Math.abs(luma - prevLuma)
        }
      }
    }
  }

  const avgLuma = sumLuma / totalPixels
  const variance = Math.max(0, sumSqLuma / totalPixels - avgLuma * avgLuma)
  const stdDev = Math.sqrt(variance)
  const whiteRatio = brightWhiteCount / totalPixels
  const skinRatio = centerPixels > 0 ? skinPixels / centerPixels : 0
  const avgCenterEdge = centerPixels > 0 ? centerEdgeSum / centerPixels : 0

  if (avgLuma < 26) {
    return {
      valid: false,
      reason: 'Photo is too dark or camera is covered. Please turn on lighting and show your face clearly.'
    }
  }
  if (avgLuma > 244 || whiteRatio > 0.78) {
    return {
      valid: false,
      reason: 'Photo looks overexposed or like a blank document/wall. Please capture a clear live human selfie.'
    }
  }
  if (stdDev < 13) {
    return {
      valid: false,
      reason: 'Image appears flat or solid-colored. Please capture a real human face portrait.'
    }
  }
  if (skinRatio < 0.065) {
    return {
      valid: false,
      reason: 'No human face detected in the photo. Please ensure a real person’s face is centered and clearly visible.'
    }
  }
  if (avgCenterEdge < 2.2) {
    return {
      valid: false,
      reason: 'Face details are too blurry or indistinct. Please hold steady in good light and capture again.'
    }
  }

  return { valid: true }
}
