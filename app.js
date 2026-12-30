const video = document.getElementById("camera");
const poseCanvas = document.getElementById("poseCanvas");
const poseCtx = poseCanvas.getContext("2d");
const gameCanvas = document.getElementById("gameCanvas");
const gameCtx = gameCanvas.getContext("2d");
const startCameraButton = document.getElementById("startCamera");
const startGameButton = document.getElementById("startGame");
const cameraOverlay = document.getElementById("cameraOverlay");
const gameOverlay = document.getElementById("gameOverlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayText = document.getElementById("overlayText");
const status = document.getElementById("status");
const statusText = document.getElementById("statusText");
const cameraLabel = document.getElementById("cameraLabel");
const scoreElement = document.getElementById("score");
const bestElement = document.getElementById("best");
const livesElement = document.getElementById("lives");
const countdown = document.getElementById("countdown");
const soundToggle = document.getElementById("soundToggle");

let stream = null;
let cameraReady = false;
let running = false;
let animationId = null;
let poseAnimationId = null;
let lastTime = 0;
let score = 0;
let lives = 3;
let playerX = 0.5;
let targetX = 0.5;
let obstacles = [];
let particles = [];
let spawnTimer = 0;
let invulnerable = 0;
let best = Number(localStorage.getItem("neon-dodge-best") || 0);
const motionCanvas = document.createElement("canvas");
const motionCtx = motionCanvas.getContext("2d", { willReadFrequently: true });
let previousFrame = null;
let motionInitialized = false;
let audioContext = null;
let masterGain = null;
let musicGain = null;
let musicTimer = null;
let musicStep = 0;
let soundEnabled = true;

bestElement.textContent = String(best).padStart(4, "0");

function initAudio() {
  if (audioContext) {
    if (audioContext.state === "suspended") audioContext.resume();
    return;
  }
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  audioContext = new AudioContextClass();
  masterGain = audioContext.createGain();
  musicGain = audioContext.createGain();
  masterGain.gain.value = 0.72;
  musicGain.gain.value = 0.24;
  musicGain.connect(masterGain);
  masterGain.connect(audioContext.destination);
  soundToggle.classList.add("active");
}

function playTone(frequency, duration, type = "sine", volume = 0.12, delay = 0) {
  if (!soundEnabled) return;
  initAudio();
  if (!audioContext || !masterGain) return;
  const start = audioContext.currentTime + delay;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(masterGain);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function playNoise(duration = 0.08, volume = 0.08) {
  if (!soundEnabled) return;
  initAudio();
  if (!audioContext || !masterGain) return;
  const length = Math.ceil(audioContext.sampleRate * duration);
  const buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = audioContext.createBufferSource();
  const gain = audioContext.createGain();
  gain.gain.value = volume;
  source.buffer = buffer;
  source.connect(gain);
  gain.connect(masterGain);
  source.start();
}

function playMusicTone(frequency, duration, type, volume) {
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const now = audioContext.currentTime;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(gain);
  gain.connect(musicGain);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.02);
}

function playMusicNoise(duration, volume) {
  const length = Math.ceil(audioContext.sampleRate * duration);
  const buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const source = audioContext.createBufferSource();
  const gain = audioContext.createGain();
  gain.gain.value = volume;
  source.buffer = buffer;
  source.connect(gain);
  gain.connect(musicGain);
  source.start();
}

function scheduleMusic() {
  if (!soundEnabled) return;
  initAudio();
  if (!audioContext || !musicGain) return;
  const bassNotes = [55, 55, 65.41, 55, 73.42, 73.42, 65.41, 49];
  const leadNotes = [220, 261.63, 329.63, 261.63, 246.94, 293.66, 369.99, 293.66];
  const step = musicStep++;
  playMusicTone(bassNotes[step % bassNotes.length], 0.19, "sawtooth", 0.11);
  if (step % 2 === 0) playMusicTone(leadNotes[(step / 2) % leadNotes.length], 0.12, "triangle", 0.055);
  if (step % 4 === 0) playMusicNoise(0.045, 0.045);
  if (step % 4 === 2) playMusicNoise(0.025, 0.025);
}

function startMusic() {
  initAudio();
  if (!soundEnabled || musicTimer) return;
  scheduleMusic();
  musicTimer = setInterval(scheduleMusic, 180);
}

function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}

function resizeCanvas(canvas, ctx) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { width: rect.width, height: rect.height };
}

function resizeAll() {
  resizeCanvas(poseCanvas, poseCtx);
  resizeCanvas(gameCanvas, gameCtx);
}
window.addEventListener("resize", resizeAll);
resizeAll();

async function startCamera() {
  initAudio();
  startCameraButton.disabled = true;
  startCameraButton.textContent = "正在启动...";
  statusText.textContent = "请求摄像头权限";
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    video.srcObject = stream;
    await video.play();
    cameraReady = true;
    statusText.textContent = "已连接";
    cameraOverlay.classList.add("hidden");
    status.className = "status ready";
    cameraLabel.textContent = "TRACKING";
    startGameButton.disabled = false;
    resizeAll();
    runPoseDetection();
  } catch (error) {
    console.error(error);
    status.className = "status error";
    statusText.textContent = "摄像头不可用";
    startCameraButton.disabled = false;
    startCameraButton.textContent = "重试";
  }
}

async function runPoseDetection() {
  if (!cameraReady) return;
  poseCtx.clearRect(0, 0, poseCanvas.width, poseCanvas.height);
  if (video.readyState >= 2) detectMotion();
  drawTrackingGuide();
  poseAnimationId = requestAnimationFrame(runPoseDetection);
}

function detectMotion() {
  const width = 64;
  const height = 48;
  if (!motionInitialized) {
    motionCanvas.width = width;
    motionCanvas.height = height;
    motionInitialized = true;
  }
  motionCtx.save();
  motionCtx.translate(width, 0);
  motionCtx.scale(-1, 1);
  motionCtx.drawImage(video, 0, 0, width, height);
  motionCtx.restore();
  const frame = motionCtx.getImageData(0, 0, width, height);
  if (previousFrame) {
    let weightedX = 0;
    let weightedY = 0;
    let weight = 0;
    for (let y = 4; y < height - 4; y++) {
      for (let x = 2; x < width - 2; x++) {
        const i = (y * width + x) * 4;
        const delta = Math.abs(frame.data[i] - previousFrame.data[i]) + Math.abs(frame.data[i + 1] - previousFrame.data[i + 1]) + Math.abs(frame.data[i + 2] - previousFrame.data[i + 2]);
        if (delta > 42) { weightedX += x; weightedY += y; weight++; }
      }
    }
    if (weight > 32) {
      const detectedX = weightedX / weight / width;
      const detectedY = weightedY / weight / height;
      targetX = targetX * 0.82 + detectedX * 0.18;
      targetX = Math.max(0.08, Math.min(0.92, targetX));
      const rect = poseCanvas.getBoundingClientRect();
      drawDetectionPoint(targetX * rect.width, detectedY * rect.height);
    }
  }
  previousFrame = frame;
}

function drawDetectionPoint(x, y) {
  poseCtx.save();
  poseCtx.strokeStyle = "rgba(102,242,223,.75)";
  poseCtx.lineWidth = 1.5;
  poseCtx.beginPath();
  poseCtx.arc(x, y, 18, 0, Math.PI * 2);
  poseCtx.stroke();
  poseCtx.beginPath();
  poseCtx.moveTo(x - 28, y);
  poseCtx.lineTo(x + 28, y);
  poseCtx.moveTo(x, y - 28);
  poseCtx.lineTo(x, y + 28);
  poseCtx.stroke();
  poseCtx.fillStyle = "#66f2df";
  poseCtx.beginPath();
  poseCtx.arc(x, y, 3, 0, Math.PI * 2);
  poseCtx.fill();
  poseCtx.restore();
}

function drawTrackingGuide() {
  const rect = poseCanvas.getBoundingClientRect();
  const x = targetX * rect.width;
  poseCtx.save();
  poseCtx.fillStyle = "rgba(102,242,223,.09)";
  poseCtx.fillRect(x - 18, rect.height * 0.12, 36, rect.height * 0.76);
  poseCtx.strokeStyle = "rgba(102,242,223,.32)";
  poseCtx.setLineDash([5, 7]);
  poseCtx.beginPath();
  poseCtx.moveTo(x, rect.height * 0.12);
  poseCtx.lineTo(x, rect.height * 0.88);
  poseCtx.stroke();
  poseCtx.restore();
}

async function beginCountdown() {
  if (running) return;
  initAudio();
  gameOverlay.classList.add("hidden");
  startGameButton.disabled = true;
  countdown.classList.add("show");
  for (let value = 3; value > 0; value--) {
    countdown.textContent = value;
    playTone(330, 0.12, "square", 0.07);
    await new Promise(resolve => setTimeout(resolve, 750));
  }
  countdown.textContent = "GO!";
  playTone(660, 0.22, "square", 0.09);
  await new Promise(resolve => setTimeout(resolve, 500));
  countdown.classList.remove("show");
  startGame();
}

function startGame() {
  running = true;
  score = 0;
  lives = 3;
  obstacles = [];
  particles = [];
  spawnTimer = 0;
  invulnerable = 0;
  playerX = 0.5;
  targetX = 0.5;
  lastTime = performance.now();
  startMusic();
  updateHud();
  animationId = requestAnimationFrame(gameLoop);
}

function updateHud() {
  scoreElement.textContent = String(Math.floor(score)).padStart(4, "0");
  [...livesElement.children].forEach((heart, index) => heart.classList.toggle("lost", index >= lives));
  if (Math.floor(score) > best) {
    best = Math.floor(score);
    bestElement.textContent = String(best).padStart(4, "0");
  }
}

function spawnObstacle(width) {
  const laneCount = 5;
  const lane = Math.floor(Math.random() * laneCount);
  const laneWidth = width / laneCount;
  const size = 28 + Math.random() * 34;
  const kind = Math.random() < 0.18 ? "gem" : "block";
  obstacles.push({ kind, lane, x: laneWidth * lane + laneWidth / 2, y: -size, size, speed: 150 + Math.random() * 75 + Math.min(score * 1.5, 180), rotation: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 2.5 });
}

function gameLoop(now) {
  if (!running) return;
  const dt = Math.min((now - lastTime) / 1000, 0.034);
  lastTime = now;
  const rect = gameCanvas.getBoundingClientRect();
  const width = rect.width;
  const height = rect.height;
  playerX += (targetX - playerX) * Math.min(1, dt * 8);
  spawnTimer -= dt;
  invulnerable -= dt;
  if (spawnTimer <= 0) {
    spawnObstacle(width);
    spawnTimer = Math.max(0.42, 1.05 - score / 650) + Math.random() * 0.22;
  }
  obstacles.forEach(obstacle => { obstacle.y += obstacle.speed * dt; obstacle.rotation += obstacle.spin * dt; });
  particles.forEach(particle => { particle.x += particle.vx * dt; particle.y += particle.vy * dt; particle.vy += 180 * dt; particle.life -= dt; });
  particles = particles.filter(particle => particle.life > 0);
  const player = { x: playerX * width, y: height - 72, radius: 22 };
  obstacles = obstacles.filter(obstacle => {
    const dx = obstacle.x - player.x;
    const dy = obstacle.y - player.y;
    const collisionDistance = obstacle.size * 0.48 + player.radius;
    if (Math.abs(dx) < collisionDistance && Math.abs(dy) < collisionDistance) {
      if (obstacle.kind === "gem") {
        score += 25;
        playTone(880, 0.10, "triangle", 0.10);
        playTone(1320, 0.12, "sine", 0.055, 0.055);
        createParticles(obstacle.x, obstacle.y, "#66f2df", 12);
        updateHud();
        return false;
      }
      if (invulnerable <= 0) {
        lives--;
        invulnerable = 1.2;
        playTone(110, 0.26, "sawtooth", 0.12);
        playNoise(0.10, 0.09);
        createParticles(player.x, player.y, "#ff5d9e", 18);
        updateHud();
        if (lives <= 0) { endGame(); return false; }
      }
      return false;
    }
    if (obstacle.y > height + obstacle.size) {
      if (obstacle.kind === "block") { score += 3; updateHud(); }
      return false;
    }
    return true;
  });
  score += dt * 4;
  updateHud();
  drawGame(width, height, player);
  if (running) animationId = requestAnimationFrame(gameLoop);
}

function createParticles(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 150;
    particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.45 + Math.random() * 0.35, maxLife: 0.8, color });
  }
}

function drawGame(width, height, player) {
  gameCtx.clearRect(0, 0, width, height);
  const gradient = gameCtx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, "#11182a");
  gradient.addColorStop(1, "#080d18");
  gameCtx.fillStyle = gradient;
  gameCtx.fillRect(0, 0, width, height);
  gameCtx.strokeStyle = "rgba(102,242,223,.055)";
  gameCtx.lineWidth = 1;
  for (let x = 0; x <= width; x += width / 5) { gameCtx.beginPath(); gameCtx.moveTo(x, 0); gameCtx.lineTo(x, height); gameCtx.stroke(); }
  for (let y = (performance.now() * 0.08) % 48; y < height; y += 48) { gameCtx.beginPath(); gameCtx.moveTo(0, y); gameCtx.lineTo(width, y); gameCtx.stroke(); }
  obstacles.forEach(obstacle => {
    gameCtx.save();
    gameCtx.translate(obstacle.x, obstacle.y);
    gameCtx.rotate(obstacle.rotation);
    if (obstacle.kind === "gem") {
      gameCtx.shadowColor = "#66f2df";
      gameCtx.shadowBlur = 18;
      gameCtx.fillStyle = "#66f2df";
      gameCtx.beginPath();
      gameCtx.moveTo(0, -obstacle.size * 0.5); gameCtx.lineTo(obstacle.size * 0.42, 0); gameCtx.lineTo(0, obstacle.size * 0.5); gameCtx.lineTo(-obstacle.size * 0.42, 0); gameCtx.closePath(); gameCtx.fill();
    } else {
      gameCtx.shadowColor = "#ff5d9e";
      gameCtx.shadowBlur = 14;
      gameCtx.fillStyle = "#d94f82";
      gameCtx.strokeStyle = "#ff86b1";
      gameCtx.lineWidth = 2;
      gameCtx.beginPath();
      gameCtx.roundRect(-obstacle.size / 2, -obstacle.size / 2, obstacle.size, obstacle.size, 5); gameCtx.fill(); gameCtx.stroke();
    }
    gameCtx.restore();
  });
  particles.forEach(particle => { gameCtx.globalAlpha = Math.max(0, particle.life / particle.maxLife); gameCtx.fillStyle = particle.color; gameCtx.fillRect(particle.x - 2, particle.y - 2, 4, 4); });
  gameCtx.globalAlpha = 1;
  if (invulnerable > 0 && Math.floor(invulnerable * 12) % 2 === 0) gameCtx.globalAlpha = 0.35;
  gameCtx.save();
  gameCtx.translate(player.x, player.y);
  gameCtx.shadowColor = "#66f2df";
  gameCtx.shadowBlur = 22;
  gameCtx.fillStyle = "#66f2df";
  gameCtx.beginPath();
  gameCtx.moveTo(0, -26); gameCtx.lineTo(23, 18); gameCtx.lineTo(13, 24); gameCtx.lineTo(0, 18); gameCtx.lineTo(-13, 24); gameCtx.lineTo(-23, 18); gameCtx.closePath(); gameCtx.fill();
  gameCtx.fillStyle = "#09101b";
  gameCtx.beginPath(); gameCtx.arc(0, 0, 7, 0, Math.PI * 2); gameCtx.fill();
  gameCtx.restore();
  gameCtx.globalAlpha = 1;
}

function endGame() {
  running = false;
  cancelAnimationFrame(animationId);
  stopMusic();
  playTone(220, 0.18, "triangle", 0.10);
  playTone(164.81, 0.24, "triangle", 0.10, 0.16);
  playTone(130.81, 0.32, "triangle", 0.10, 0.34);
  localStorage.setItem("neon-dodge-best", String(best));
  overlayTitle.textContent = "挑战结束";
  overlayText.textContent = `本局得分 ${Math.floor(score)} · 最佳 ${best}`;
  document.querySelector("#gameOverlay .eyebrow").textContent = "MISSION COMPLETE";
  startGameButton.textContent = "再来一局";
  startGameButton.disabled = false;
  gameOverlay.classList.remove("hidden");
}

startCameraButton.addEventListener("click", startCamera);
startGameButton.addEventListener("click", () => { startGameButton.textContent = "开始游戏"; beginCountdown(); });
soundToggle.addEventListener("click", () => {
  initAudio();
  soundEnabled = !soundEnabled;
  soundToggle.classList.toggle("active", soundEnabled);
  soundToggle.setAttribute("aria-label", soundEnabled ? "关闭音乐" : "开启音乐");
  if (soundEnabled && running) startMusic();
  else stopMusic();
});
window.addEventListener("keydown", event => {
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    targetX += event.key === "ArrowLeft" ? -0.08 : 0.08;
    targetX = Math.max(0.08, Math.min(0.92, targetX));
  }
});

drawGame(gameCanvas.getBoundingClientRect().width, gameCanvas.getBoundingClientRect().height, { x: gameCanvas.getBoundingClientRect().width / 2, y: gameCanvas.getBoundingClientRect().height - 72 });
