const cameraPanel = document.querySelector(".camera-panel");
const cameraViewToggle = document.getElementById("cameraViewToggle");

cameraViewToggle.addEventListener("click", () => {
  const collapsed = cameraPanel.classList.toggle("collapsed");
  cameraViewToggle.textContent = collapsed ? "展开摄像画面" : "收起摄像画面";
  cameraViewToggle.setAttribute("aria-expanded", String(!collapsed));

  if (!collapsed) {
    resizeAll();
  }
});
