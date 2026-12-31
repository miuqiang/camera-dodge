const cameraBackdrop = document.getElementById("cameraBackdrop");
const gameFrame = document.querySelector(".game-frame");

const cameraStatusObserver = new MutationObserver(() => {
  if (status.classList.contains("ready")) {
    cameraBackdrop.srcObject = video.srcObject;
    cameraBackdrop.play().catch(error => {
      console.warn("Unable to start the blurred camera background.", error);
    });
    gameFrame.classList.add("camera-active");
    startCameraButton.textContent = "体感已启动";
    startCameraButton.disabled = true;
    calibrateMotionButton.disabled = false;
    beginMotionCalibration();
  } else if (status.classList.contains("error")) {
    startCameraButton.textContent = "重试启动";
    startCameraButton.disabled = false;
    calibrateMotionButton.disabled = true;
  }
});

cameraStatusObserver.observe(status, {
  attributes: true,
  attributeFilter: ["class"]
});

const motionSensitivityInput = document.getElementById("motionSensitivity");
const motionSensitivityValue = document.getElementById("motionSensitivityValue");
const trackingHint = document.getElementById("trackingHint");
const calibrateMotionButton = document.getElementById("calibrateMotion");

motionSensitivityInput.addEventListener("input", () => {
  const sensitivity = Number(motionSensitivityInput.value);
  setMotionSensitivity(sensitivity);
  motionSensitivityValue.value = `${sensitivity.toFixed(1)}×`;
});

calibrateMotionButton.addEventListener("click", () => {
  beginMotionCalibration();
});
