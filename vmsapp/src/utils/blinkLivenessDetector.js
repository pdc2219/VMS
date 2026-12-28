/**
 * Real-Time Eye-Blink + Face Movement Liveness Tracker for Live Selfie Camera
 * Detects a live human face via fast natural eye-blinks OR gentle head/face movement
 * completely offline in the browser so static photos or gallery uploads cannot spoof verification.
 */

export function createBlinkLivenessSession({ requiredBlinks = 2 } = {}) {
  const workCanvas = document.createElement('canvas')
  const W = 160
  const H = 120
  workCanvas.width = W
  workCanvas.height = H
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true })

  let prevOuterLuma = null
  let openBaseline = 0
  let calibratedFrames = 0
  let eyeState = 'open' // 'open' | 'closing'
  let closedAt = 0
  let lastBlinkAt = 0
  let blinkCount = 0
  let noFaceStreak = 0

  // Face-movement tracking state (centroid displacement while outer background stays steady)
  let minCx = null
  let maxCx = null
  let minCy = null
  let maxCy = null
  let prevCx = null
  let prevCy = null
  let movementFrames = 0
  let movementProgress = 0

  let faceDetector = null
  if (typeof window !== 'undefined' && typeof window.FaceDetector === 'function') {
    try {
      faceDetector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 2 })
    } catch {
      faceDetector = null
    }
  }
  let cachedNativeBox = null
  let lastNativeCheckAt = 0
  let nativeCheckInFlight = false
  let nativeSupported = Boolean(faceDetector)

  const refreshNativeFaceBox = (now) => {
    if (!nativeSupported || !faceDetector || nativeCheckInFlight || (now - lastNativeCheckAt < 280)) return
    nativeCheckInFlight = true
    lastNativeCheckAt = now
    faceDetector.detect(workCanvas)
      .then(faces => {
        if (Array.isArray(faces) && faces.length > 0) {
          const biggest = faces.reduce((best, f) =>
            (f.boundingBox.width * f.boundingBox.height > best.boundingBox.width * best.boundingBox.height ? f : best),
            faces[0]
          )
          cachedNativeBox = {
            x: biggest.boundingBox.x,
            y: biggest.boundingBox.y,
            w: biggest.boundingBox.width,
            h: biggest.boundingBox.height,
            at: Date.now()
          }
        } else {
          cachedNativeBox = { empty: true, at: Date.now() }
        }
      })
      .catch(() => {
        nativeSupported = false
        cachedNativeBox = null
      })
      .finally(() => {
        nativeCheckInFlight = false
      })
  }

  const resetMovement = () => {
    minCx = null
    maxCx = null
    minCy = null
    maxCy = null
    prevCx = null
    prevCy = null
    movementFrames = 0
    movementProgress = 0
  }

  return {
    reset() {
      prevOuterLuma = null
      openBaseline = 0
      calibratedFrames = 0
      eyeState = 'open'
      closedAt = 0
      lastBlinkAt = 0
      blinkCount = 0
      noFaceStreak = 0
      cachedNativeBox = null
      resetMovement()
    },

    processFrame(videoEl) {
      if (!ctx || !videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) {
        return { status: 'loading', blinkCount, requiredBlinks, movementProgress, verified: false, message: 'Starting camera…' }
      }

      const now = performance.now()
      const vw = videoEl.videoWidth
      const vh = videoEl.videoHeight

      // Center-crop aspect to 4:3 onto workCanvas
      const targetAspect = W / H
      let sx = 0, sy = 0, sw = vw, sh = vh
      if (vw / vh > targetAspect) {
        sw = Math.round(vh * targetAspect)
        sx = Math.round((vw - sw) / 2)
      } else {
        sh = Math.round(vw / targetAspect)
        sy = Math.round((vh - sh) / 2)
      }

      ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, W, H)
      const { data } = ctx.getImageData(0, 0, W, H)

      refreshNativeFaceBox(now)

      // 1. Luminance & skin-tone cluster detection
      let sumLuma = 0
      let skinPixels = 0
      let skinSumX = 0
      let skinSumY = 0
      let minX = W, maxX = 0, minY = H, maxY = 0
      let skinSumLuma = 0

      // Global outer motion metric (outer border) to distinguish camera shake from genuine head turn
      let outerDiffSum = 0
      let outerCount = 0
      const currOuter = new Float32Array(W * H)

      const roiX1 = Math.floor(W * 0.12)
      const roiX2 = Math.ceil(W * 0.88)
      const roiY1 = Math.floor(H * 0.06)
      const roiY2 = Math.ceil(H * 0.94)

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4
          const r = data[i], g = data[i + 1], b = data[i + 2]
          const luma = 0.299 * r + 0.587 * g + 0.114 * b
          sumLuma += luma
          const flatIdx = y * W + x
          currOuter[flatIdx] = luma

          if (x < roiX1 || x >= roiX2 || y < roiY1) {
            outerCount++
            if (prevOuterLuma) {
              outerDiffSum += Math.abs(luma - prevOuterLuma[flatIdx])
            }
          }

          if (x >= roiX1 && x < roiX2 && y >= roiY1 && y < roiY2) {
            const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b
            const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b
            const isSkin = luma >= 35 && luma <= 240 && cb >= 74 && cb <= 132 && cr >= 130 && cr <= 182
              && r > 52 && g > 28 && b > 16 && r >= g && (r - b) >= 8
            if (isSkin) {
              skinPixels++
              skinSumX += x
              skinSumY += y
              skinSumLuma += luma
              if (x < minX) minX = x
              if (x > maxX) maxX = x
              if (y < minY) minY = y
              if (y > maxY) maxY = y
            }
          }
        }
      }

      const globalMotion = (prevOuterLuma && outerCount > 0) ? (outerDiffSum / outerCount) : 0
      prevOuterLuma = currOuter

      const avgLuma = sumLuma / (W * H)
      if (avgLuma < 26) {
        eyeState = 'open'
        return { status: 'dark', blinkCount, requiredBlinks, movementProgress, verified: false, message: 'Too dark — improve lighting on your face.' }
      }

      let fx = minX, fy = minY, fw = maxX - minX, fh = maxY - minY
      let cx = skinPixels > 0 ? (skinSumX / skinPixels) : (fx + fw / 2)
      let cy = skinPixels > 0 ? (skinSumY / skinPixels) : (fy + fh / 2)

      const freshNative = cachedNativeBox && (Date.now() - cachedNativeBox.at < 900)
      if (freshNative && cachedNativeBox.empty && skinPixels < 240) {
        noFaceStreak++
        if (noFaceStreak > 4) {
          openBaseline = 0
          calibratedFrames = 0
          eyeState = 'open'
          resetMovement()
        }
        return { status: 'no_face', blinkCount, requiredBlinks, movementProgress, verified: false, message: 'Align your face clearly inside the camera frame.' }
      }
      if (freshNative && !cachedNativeBox.empty && cachedNativeBox.w >= 24) {
        fx = Math.max(0, Math.round(cachedNativeBox.x))
        fy = Math.max(0, Math.round(cachedNativeBox.y))
        fw = Math.min(W - fx, Math.round(cachedNativeBox.w))
        fh = Math.min(H - fy, Math.round(cachedNativeBox.h))
        cx = fx + fw / 2
        cy = fy + fh / 2
      }

      const roiArea = (roiX2 - roiX1) * (roiY2 - roiY1)
      const skinRatio = skinPixels / roiArea
      if (skinRatio < 0.055 || fw < 26 || fh < 32) {
        noFaceStreak++
        if (noFaceStreak > 5) {
          openBaseline = 0
          calibratedFrames = 0
          eyeState = 'open'
          resetMovement()
        }
        return { status: 'no_face', blinkCount, requiredBlinks, movementProgress, verified: false, message: 'No human face detected — look straight into camera.' }
      }
      noFaceStreak = 0

      if (globalMotion > 18) {
        eyeState = 'open'
        return { status: 'moving', blinkCount, requiredBlinks, movementProgress, verified: false, message: 'Keep camera steady — gently move head or blink…' }
      }

      // 2. Analyze Left & Right Eye Regions inside detected face box
      const cheekRefLuma = skinPixels > 0 ? (skinSumLuma / skinPixels) : avgLuma
      const eyeY1 = Math.max(1, Math.floor(fy + fh * 0.24))
      const eyeY2 = Math.min(H - 1, Math.ceil(fy + fh * 0.47))
      const leftX1 = Math.max(1, Math.floor(fx + fw * 0.17))
      const leftX2 = Math.min(W - 1, Math.ceil(fx + fw * 0.44))
      const rightX1 = Math.max(1, Math.floor(fx + fw * 0.56))
      const rightX2 = Math.min(W - 1, Math.ceil(fx + fw * 0.83))

      const measureEyePatch = (x1, x2, y1, y2) => {
        let edgeSum = 0
        let darkCount = 0
        let count = 0
        const darkThresh = cheekRefLuma * 0.72
        for (let y = y1; y < y2; y++) {
          for (let x = x1; x < x2; x++) {
            const idx = (y * W + x) * 4
            const upIdx = ((y - 1) * W + x) * 4
            const l = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]
            const lu = 0.299 * data[upIdx] + 0.587 * data[upIdx + 1] + 0.114 * data[upIdx + 2]
            edgeSum += Math.abs(l - lu)
            if (l < darkThresh) darkCount++
            count++
          }
        }
        if (count === 0) return 0
        const vertEdge = edgeSum / count
        const darkRatio = darkCount / count
        return vertEdge * (1 + darkRatio * 1.5)
      }

      const leftScore = measureEyePatch(leftX1, leftX2, eyeY1, eyeY2)
      const rightScore = measureEyePatch(rightX1, rightX2, eyeY1, eyeY2)
      const eyeScore = (leftScore + rightScore) / 2

      if (eyeScore <= 0.1) {
        return { status: 'no_face', blinkCount, requiredBlinks, movementProgress, verified: false, message: 'Move closer so your face & eyes are clearly visible.' }
      }

      // 3. Fast calibration (3 frames ~ 210ms)
      if (calibratedFrames < 3) {
        openBaseline = calibratedFrames === 0 ? eyeScore : (openBaseline * 0.6 + eyeScore * 0.4)
        calibratedFrames++
        if (calibratedFrames === 3) {
          minCx = maxCx = prevCx = cx
          minCy = maxCy = prevCy = cy
        }
        return {
          status: 'calibrating',
          blinkCount,
          requiredBlinks,
          movementProgress,
          verified: false,
          message: 'Face locked! Blink eyes OR gently move face left/right…'
        }
      }

      // 4. Track Face Movement (head turn / gentle nod while background stays steady)
      if (minCx === null) {
        minCx = maxCx = prevCx = cx
        minCy = maxCy = prevCy = cy
      } else {
        if (cx < minCx) minCx = cx
        if (cx > maxCx) maxCx = cx
        if (cy < minCy) minCy = cy
        if (cy > maxCy) maxCy = cy

        const stepDist = Math.hypot(cx - prevCx, cy - prevCy)
        if (stepDist >= 0.7 && globalMotion <= 15) {
          movementFrames++
        }
        prevCx = cx
        prevCy = cy

        const spanX = (maxCx - minCx) / Math.max(fw, 32)
        const spanY = (maxCy - minCy) / Math.max(fh, 36)
        const dispRatio = Math.max(spanX, spanY)
        movementProgress = Math.min(100, Math.round((dispRatio / 0.085) * 100))
      }

      // 5. Eye-Blink State Machine: OPEN -> CLOSING (dip >= 12%) -> OPEN (rebound)
      if (eyeState === 'open') {
        if (eyeScore < openBaseline * 0.88 && (now - lastBlinkAt) > 240) {
          eyeState = 'closing'
          closedAt = now
        } else if (eyeScore >= openBaseline * 0.91) {
          openBaseline = openBaseline * 0.90 + eyeScore * 0.10
        }
      } else if (eyeState === 'closing') {
        const closedDuration = now - closedAt
        if (eyeScore >= openBaseline * 0.91) {
          if (closedDuration >= 30 && closedDuration <= 1400) {
            blinkCount += 1
            lastBlinkAt = now
          }
          eyeState = 'open'
        } else if (closedDuration > 1400) {
          eyeState = 'open'
          openBaseline = eyeScore
        }
      }

      const blinkVerified = blinkCount >= requiredBlinks && eyeState === 'open'
      const moveVerified = movementProgress >= 100 && movementFrames >= 3
      const comboVerified = blinkCount >= 1 && movementProgress >= 50 && movementFrames >= 2 && eyeState === 'open'
      const verified = blinkVerified || moveVerified || comboVerified

      const message = verified
        ? `${moveVerified ? 'Face Movement' : 'Liveness'} Verified! Capturing selfie…`
        : blinkCount === 0
          ? 'Blink eyes OR gently move face left/right to verify'
          : `${blinkCount} blink detected — blink once more or move head slightly`

      return {
        status: verified ? 'verified' : eyeState === 'closing' ? 'blinking' : 'tracking',
        blinkCount: Math.min(blinkCount, requiredBlinks),
        requiredBlinks,
        movementProgress,
        verified,
        message
      }
    }
  }
}
