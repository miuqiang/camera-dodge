const fastMotionCanvas = document.createElement("canvas");
const fastMotionContext = fastMotionCanvas.getContext("2d", { willReadFrequently: true });

function detectMotion() {
  const width = 128;
  const height = 96;
  if (fastMotionCanvas.width !== width || fastMotionCanvas.height !== height) {
    fastMotionCanvas.width = width;
    fastMotionCanvas.height = height;
    previousFrame = null;
  }

  fastMotionContext.save();
  fastMotionContext.translate(width, 0);
  fastMotionContext.scale(-1, 1);
  fastMotionContext.drawImage(video, 0, 0, width, height);
  fastMotionContext.restore();

  const frame = fastMotionContext.getImageData(0, 0, width, height);
  if (previousFrame) {
    let weightedX = 0;
    let weightedY = 0;
    let weight = 0;
    let activePixels = 0;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    const xBands = new Uint16Array(16);
    const yBands = new Uint16Array(12);

    for (let y = 8; y < height - 8; y++) {
      for (let x = 8; x < width - 8; x++) {
        const i = (y * width + x) * 4;
        const delta =
          Math.abs(frame.data[i] - previousFrame.data[i]) +
          Math.abs(frame.data[i + 1] - previousFrame.data[i + 1]) +
          Math.abs(frame.data[i + 2] - previousFrame.data[i + 2]);

        if (delta > 42) {
          const pixelWeight = delta - 42;
          weightedX += x * pixelWeight;
          weightedY += y * pixelWeight;
          weight += pixelWeight;
          activePixels++;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
          xBands[Math.floor(x / 8)]++;
          yBands[Math.floor(y / 8)]++;
        }
      }
    }

    const occupiedXBands = xBands.filter(count => count >= 2).length;
    const occupiedYBands = yBands.filter(count => count >= 2).length;
    const boundingArea = (maxX - minX + 1) * (maxY - minY + 1);
    const motionDensity = activePixels / Math.max(boundingArea, 1);
    const frameActivity = activePixels / ((width - 16) * (height - 16));
    const coherentMotion =
      activePixels >= 14 &&
      maxX - minX >= 8 &&
      maxY - minY >= 6 &&
      occupiedXBands >= 2 &&
      occupiedYBands >= 2 &&
      motionDensity >= 0.035 &&
      frameActivity < 0.22;

    if (coherentMotion && weight > 60) {
      const detectedX = weightedX / weight / width;
      const detectedY = weightedY / weight / height;
      if (Math.abs(detectedX - targetX) < 0.035) {
        previousFrame = frame;
        return;
      }

      const nextX = targetX + (detectedX - targetX) * 0.32;
      targetX = Math.max(0.06, Math.min(0.94, nextX));
      playerX += (targetX - playerX) * 0.35;

      const rect = poseCanvas.getBoundingClientRect();
      drawDetectionPoint(targetX * rect.width, detectedY * rect.height);
    }
  }
  previousFrame = frame;
}

function startFastMotionTracking() {
  if (!cameraReady) return;

  const processFrame = () => {
    if (!cameraReady) return;
    poseCtx.clearRect(0, 0, poseCanvas.width, poseCanvas.height);
    if (video.readyState >= 2) detectMotion();
    drawTrackingGuide();
    if ("requestVideoFrameCallback" in video) {
      cameraFrameCallback = video.requestVideoFrameCallback(processFrame);
    } else {
      poseAnimationId = setTimeout(processFrame, 33);
    }
  };

  if ("requestVideoFrameCallback" in video) {
    cameraFrameCallback = video.requestVideoFrameCallback(processFrame);
  } else {
    processFrame();
  }
}

runPoseDetection = startFastMotionTracking;
