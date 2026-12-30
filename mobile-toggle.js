const cameraPanel = document.querySelector(".camera-panel");
const cameraViewToggle = document.getElementById("cameraViewToggle");

cameraViewToggle.addEventListener("click", () => {
  const collapsed = cameraPanel.classList.toggle("collapsed");
  cameraViewToggle.textContent = collapsed ? "显示预览" : "隐藏预览";
  cameraViewToggle.setAttribute("aria-expanded", String(!collapsed));
  document.getElementById("cameraFrame").setAttribute("aria-hidden", String(collapsed));

  if (!collapsed) {
    resizeAll();
  }
});
