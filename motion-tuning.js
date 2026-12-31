const fastMotionCanvas = document.createElement("canvas");
const fastMotionContext = fastMotionCanvas.getContext("2d", { willReadFrequently: true });

let motionSensitivity = 1.2;
let motionNoiseFloor = 0;
let calibrationRunning = false;
let calibrationEndsAt = 0;
let calibrationDeltaSum = 0;
let calibrationDeltaSquaredSum = 0;
let calibrationSampleCount = 0;
let calibrationProgress = -1;
let previousMotionTime = 0;
let steeringOffset = 0;

function setMotionSensitivity(value) {
  motionSensitivity = Math.max(0.6, Math.min(2, value));
}

function beginMotionCalibration(duration = 1400) {
  if (!cameraReady) return;

  calibrationRunning = true;
  calibrationEndsAt = performance.now() + duration;
  calibrationDeltaSum = 0;
  calibrationDeltaSquaredSum = 0;
  calibrationSampleCount = 0;
  calibrationProgress = -1;
  previousMotionTime = 0;
  steeringOffset = 0;
  previousFrame = null;
  calibrateMotionButton.disabled = true;
  trackingHint.textContent = "校准中：请站在画面中央并保持静止";
}

function updateMotionCalibration(frameDeltaSum, frameDeltaSquaredSum, sampleCount, now) {
  calibrationDeltaSum += frameDeltaSum;
  calibrationDeltaSquaredSum += frameDeltaSquaredSum;
  calibrationSampleCount += sampleCount;

  const remaining = Math.max(0, Math.ceil((calibrationEndsAt - now) / 1000));
  if (remaining !== calibrationProgress) {
    calibrationProgress = remaining;
    trackingHint.textContent = remaining > 0
      ? `正在校准 ${remaining}…请保持静止`
      : "正在完成校准…";
  }

  if (now < calibrationEndsAt) return;

  const mean = calibrationDeltaSum / Math.max(1, calibrationSampleCount);
  const variance = Math.max(
    0,
    calibrationDeltaSquaredSum / Math.max(1, calibrationSampleCount) - mean * mean
  );
  motionNoiseFloor = Math.min(20, mean + Math.sqrt(variance) * 1.5);
  calibrationRunning = false;
  calibrateMotionButton.disabled = false;
  trackingHint.textContent = "校准完成；移动滑杆调整远近灵敏度";
}

function detectMotion() {
  const width = 128;
  const height = 96;
  if (!motionInitialized) {
    fastMotionCanvas.width = width;
    fastMotionCanvas.height = height;
    motionInitialized = true;
  }

  fastMotionContext.save();
  fastMotionContext.translate(width, 0);
  fastMotionContext.scale(-1, 1);
  fastMotionContext.drawImage(video, 0, 0, width, height);
  fastMotionContext.restore();

  const frame = fastMotionContext.getImageData(0, 0, width, height);
  if (!previousFrame) {
    previousFrame = frame;
    return;
  }

  let weightedX = 0;
  let weightedY = 0;
  let weight = 0;
  let activePixels = 0;
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  let frameDeltaSum = 0;
  let sampleCount = 0;
  let frameDeltaSquaredSum = 0;
  const calibratingThisFrame = calibrationRunning;
  const pixelThreshold = Math.max(
    12,
    Math.min(48, (25 + motionNoiseFloor * 1.5) / motionSensitivity)
  );

  for (let y = 8; y < height - 8; y++) {
    for (let x = 8; x < width - 8; x++) {
      const i = (y * width + x) * 4;
      const delta =
        Math.abs(frame.data[i] - previousFrame.data[i]) +
        Math.abs(frame.data[i + 1] - previousFrame.data[i + 1]) +
        Math.abs(frame.data[i + 2] - previousFrame.data[i + 2]);

      frameDeltaSum += delta;
      frameDeltaSquaredSum += delta * delta;
      sampleCount++;

      if (calibratingThisFrame) continue;

      if (delta > pixelThreshold) {
        const pixelWeight = delta - pixelThreshold;
        weightedX += x * pixelWeight;
        weightedY += y * pixelWeight;
        weight += pixelWeight;
        activePixels++;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
  }

  previousFrame = frame;
  if (calibratingThisFrame) {
    updateMotionCalibration(
      frameDeltaSum,
      frameDeltaSquaredSum,
      sampleCount,
      performance.now()
    );
    return;
  }

  const detectedX = weightedX / Math.max(weight, 1) / width;
  const detectedY = weightedY / Math.max(weight, 1) / height;
  const boundingArea = Math.max(1, (maxX - minX + 1) * (maxY - minY + 1));
  const motionDensity = activePixels / boundingArea;
  const frameActivity = activePixels / Math.max(1, sampleCount);
  const coherentMotion =
    activePixels >= 7 &&
    maxX - minX >= 6 &&
    maxY - minY >= 4 &&
    motionDensity >= 0.02 &&
    frameActivity < 0.24 &&
    weight > 45;

  if (coherentMotion) {
    const centerOffset = detectedX - 0.5;
    const deadZone = 0.012 / motionSensitivity;
    steeringOffset = Math.abs(centerOffset) > deadZone
      ? centerOffset - Math.sign(centerOffset) * deadZone
      : 0;
  }

  const now = performance.now();
  const deltaTime = previousMotionTime
    ? Math.min(0.08, Math.max(0, (now - previousMotionTime) / 1000))
    : 1 / 30;
  previousMotionTime = now;
  const speed = Math.sign(steeringOffset) * Math.min(
    2.8,
    Math.abs(steeringOffset) * 9 * motionSensitivity
  );
  targetX = Math.max(0.06, Math.min(0.94, targetX + speed * deltaTime));

  if (coherentMotion) {
    const rect = poseCanvas.getBoundingClientRect();
    drawDetectionPoint(targetX * rect.width, detectedY * rect.height);
  }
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
