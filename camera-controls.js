const cameraStatusObserver = new MutationObserver(() => {
  if (status.classList.contains("ready")) {
    startCameraButton.textContent = "体感已启动";
    startCameraButton.disabled = true;
  } else if (status.classList.contains("error")) {
    startCameraButton.textContent = "重试启动";
    startCameraButton.disabled = false;
  }
});

cameraStatusObserver.observe(status, {
  attributes: true,
  attributeFilter: ["class"]
});
