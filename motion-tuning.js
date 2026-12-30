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

    for (let y = 6; y < height - 4; y++) {
      for (let x = 4; x < width - 4; x++) {
        const i = (y * width + x) * 4;
        const delta =
          Math.abs(frame.data[i] - previousFrame.data[i]) +
          Math.abs(frame.data[i + 1] - previousFrame.data[i + 1]) +
          Math.abs(frame.data[i + 2] - previousFrame.data[i + 2]);

        if (delta > 27) {
          const pixelWeight = delta - 27;
          weightedX += x * pixelWeight;
          weightedY += y * pixelWeight;
          weight += pixelWeight;
          activePixels++;
        }
      }
    }

    if (activePixels >= 7 && weight > 80) {
      const detectedX = weightedX / weight / width;
      const detectedY = weightedY / weight / height;
      const nextX = targetX + (detectedX - targetX) * 0.42;
      targetX = Math.max(0.06, Math.min(0.94, nextX));
      playerX += (targetX - playerX) * 0.5;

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
