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
let cameraFrameCallback = null;

bestElement.textContent = String(best).padStart(4, "0");

let audioContext = null;
let masterGain = null;
let musicGain = null;
let musicTimer = null;
let musicStep = 0;
let soundEnabled = true;

function initAudio() {
  if (audioContext) {
    if (audioContext.state === "suspended") audioContext.resume();
    return;
  }

  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;

  audioContext = new AudioContext();
  masterGain = audioContext.createGain();
  musicGain = audioContext.createGain();
  masterGain.gain.value = 0.9;
  musicGain.gain.value = 0.48;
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
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  const source = audioContext.createBufferSource();
  const gain = audioContext.createGain();
  gain.gain.value = volume;
  source.buffer = buffer;
  source.connect(gain);
  gain.connect(masterGain);
  source.start();
}

function scheduleMusic() {
  if (!soundEnabled) return;
  initAudio();
  if (!audioContext || !musicGain) return;

  const bassNotes = [55, 55, 65.41, 55, 73.42, 73.42, 65.41, 49];
  const leadNotes = [220, 261.63, 329.63, 261.63, 246.94, 293.66, 369.99, 293.66];
  const step = musicStep++;

  playMusicTone(bassNotes[step % bassNotes.length], 0.19, "sawtooth", 0.14);
  if (step % 2 === 0) {
    playMusicTone(leadNotes[(step / 2) % leadNotes.length], 0.12, "triangle", 0.075);
  }
  if (step % 4 === 0) playMusicNoise(0.045, 0.06);
  if (step % 4 === 2) playMusicNoise(0.025, 0.035);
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
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
        width: { ideal: 640, max: 1280 },
        height: { ideal: 480, max: 720 },
        frameRate: { ideal: 30, max: 30 }
      },
      audio: false
    });
    video.srcObject = stream;
    await video.play();

    cameraReady = true;
    statusText.textContent = "正在校准";
    cameraOverlay.classList.add("hidden");
    status.className = "status ready";
    statusText.textContent = "已连接";
    cameraLabel.textContent = "TRACKING";
    startCameraButton.textContent = "体感已启动";
    startCameraButton.disabled = true;
    startGameButton.disabled = false;
    resizeAll();
    previousFrame = null;
    startMotionTracking();
  } catch (error) {
    console.error(error);
    status.className = "status error";
    statusText.textContent = "摄像头不可用";
    startCameraButton.disabled = false;
    startCameraButton.textContent = "重试";
  }
}

function startMotionTracking() {
  if (!cameraReady) return;
  if ("requestVideoFrameCallback" in video) {
    const processFrame = () => {
      if (!cameraReady) return;
      poseCtx.clearRect(0, 0, poseCanvas.width, poseCanvas.height);
      if (video.readyState >= 2) detectMotion();
      drawTrackingGuide();
      cameraFrameCallback = video.requestVideoFrameCallback(processFrame);
    };
    cameraFrameCallback = video.requestVideoFrameCallback(processFrame);
    return;
  }
  const processFrame = () => {
    if (!cameraReady) return;
    poseCtx.clearRect(0, 0, poseCanvas.width, poseCanvas.height);
    if (video.readyState >= 2) detectMotion();
    drawTrackingGuide();
    poseAnimationId = setTimeout(processFrame, 33);
  };
  processFrame();
}

function stopMotionTracking() {
  cameraReady = false;
  if (cameraFrameCallback !== null && "cancelVideoFrameCallback" in video) {
    video.cancelVideoFrameCallback(cameraFrameCallback);
    cameraFrameCallback = null;
  }
  if (poseAnimationId !== null) {
    cancelAnimationFrame(poseAnimationId);
    clearTimeout(poseAnimationId);
    poseAnimationId = null;
  }
}

function detectMotion() {
  const width = 128;
  const height = 96;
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
      const currentX = targetX;
      const nextX = currentX + (detectedX - currentX) * 0.42;
      targetX = Math.max(0.06, Math.min(0.94, nextX));

      const rect = poseCanvas.getBoundingClientRect();
      drawDetectionPoint(targetX * rect.width, detectedY * rect.height);
    }
  }

  previousFrame = frame;
}

function drawDetectionPoint(x, y) {
  const rect = poseCanvas.getBoundingClientRect();
  x = x || rect.width / 2;
  y = y || rect.height / 2;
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
  poseCtx.restore();
}

function drawTrackingGuide() {
  const rect = poseCanvas.getBoundingClientRect();
  const x = targetX * rect.width;
  poseCtx.save();
  poseCtx.fillStyle = "rgba(102,242,223,.09)";
  poseCtx.fillRect(x - 18, rect.height * 0.12, 36, rect.height * 0.76);
  poseCtx.strokeStyle = "rgba(102,242,223,.25)";
  poseCtx.setLineDash([5, 6]);
  poseCtx.beginPath();
  poseCtx.moveTo(rect.width / 2, 0);
  poseCtx.lineTo(rect.width / 2, rect.height);
  poseCtx.stroke();
  poseCtx.restore();
}

function createParticles(x, y, color, count = 10) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 180;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.35 + Math.random() * 0.45,
      maxLife: 0.8,
      color,
      size: 2 + Math.random() * 3
    });
  }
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

function updateHud() {
  scoreElement.textContent = String(Math.floor(score)).padStart(4, "0");
  bestElement.textContent = String(best).padStart(4, "0");
  livesElement.innerHTML = "";
  for (let i = 0; i < lives; i++) {
    const heart = document.createElement("i");
    livesElement.appendChild(heart);
  }
  livesElement.setAttribute("aria-label", `${lives} lives`);
}

function spawnObstacle(width, height) {
  const roll = Math.random();
  const size = roll < 0.14 ? 20 : 28 + Math.random() * 14;
  const x = 28 + Math.random() * (width - 56);
  const isPickup = roll >= 0.14 && roll < 0.25;
  obstacles.push({
    x,
    y: -size,
    size,
    speed: (isPickup ? 180 : 240) + Math.random() * 100,
    kind: isPickup ? "gem" : "hazard",
    rotation: Math.random() * Math.PI
  });
}

function drawGame(width, height, player) {
  gameCtx.clearRect(0, 0, width, height);
  gameCtx.save();
  gameCtx.strokeStyle = "rgba(102,242,223,.09)";
  gameCtx.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    const x = (width / 6) * i;
    gameCtx.beginPath();
    gameCtx.moveTo(x, 0);
    gameCtx.lineTo(x, height);
    gameCtx.stroke();
  }
  gameCtx.restore();

  for (const obstacle of obstacles) {
    gameCtx.save();
    gameCtx.translate(obstacle.x, obstacle.y);
    gameCtx.rotate(obstacle.rotation);
    gameCtx.fillStyle = obstacle.kind === "gem" ? "#ffd166" : "#ff5d9e";
    gameCtx.shadowColor = gameCtx.fillStyle;
    gameCtx.shadowBlur = 18;
    gameCtx.beginPath();
    gameCtx.moveTo(0, -obstacle.size / 2);
    gameCtx.lineTo(obstacle.size / 2, 0);
    gameCtx.lineTo(0, obstacle.size / 2);
    gameCtx.lineTo(-obstacle.size / 2, 0);
    gameCtx.closePath();
    gameCtx.fill();
    gameCtx.restore();
  }

  gameCtx.save();
  gameCtx.translate(player.x, player.y);
  gameCtx.fillStyle = "#66f2df";
  gameCtx.shadowColor = "#66f2df";
  gameCtx.shadowBlur = 24;
  gameCtx.beginPath();
  gameCtx.moveTo(0, -player.radius);
  gameCtx.lineTo(player.radius * 0.78, player.radius * 0.72);
  gameCtx.lineTo(0, player.radius * 0.38);
  gameCtx.lineTo(-player.radius * 0.78, player.radius * 0.72);
  gameCtx.closePath();
  gameCtx.fill();
  gameCtx.restore();
}

function updateGame(dt) {
  const rect = gameCanvas.getBoundingClientRect();
  const width = rect.width;
  const height = rect.height;

  playerX += (targetX - playerX) * Math.min(1, dt * 16);
  spawnTimer -= dt;
  invulnerable -= dt;
  score += dt * 2;

  if (spawnTimer <= 0) {
    spawnObstacle(width, height);
    const difficulty = Math.min(0.32, score * 0.0015);
    spawnTimer = 0.66 - difficulty;
  }

  for (const obstacle of obstacles) {
    obstacle.y += obstacle.speed * dt;
    obstacle.rotation += dt * 1.8;
  }

  const player = { x: playerX * width, y: height - 72, radius: 22 };
  obstacles = obstacles.filter(obstacle => {
    const dx = obstacle.x - player.x;
    const dy = obstacle.y - player.y;
    const collisionDistance = obstacle.size * 0.48 + player.radius * 0.65;

    if (Math.abs(dx) < collisionDistance && Math.abs(dy) < collisionDistance) {
      if (obstacle.kind === "gem") {
        score += 25;
        playTone(880, 0.10, "triangle", 0.10);
        playTone(1320, 0.12, "sine", 0.055, 0.055);
        createParticles(obstacle.x, obstacle.y, "#66f2df", 12);
      } else if (invulnerable <= 0) {
        lives--;
        invulnerable = 1.2;
        playTone(110, 0.26, "sawtooth", 0.12);
        playNoise(0.10, 0.09);
        createParticles(player.x, player.y, "#ff5d9e", 18);
        updateHud();
        if (lives <= 0) endGame();
      }
      return false;
    }

    return obstacle.y < height + obstacle.size;
  });
}

function renderGame() {
  const rect = gameCanvas.getBoundingClientRect();
  const player = { x: playerX * rect.width, y: rect.height - 72, radius: 22 };
  drawGame(rect.width, rect.height, player);
}

function gameLoop(time) {
  if (!running) return;
  const dt = Math.min(0.04, (time - lastTime) / 1000);
  lastTime = time;
  updateGame(dt);
  renderGame();
  scoreElement.textContent = String(Math.floor(score)).padStart(4, "0");
  animationId = requestAnimationFrame(gameLoop);
}

function updateHud() {
  scoreElement.textContent = String(Math.floor(score)).padStart(4, "0");
  bestElement.textContent = String(best).padStart(4, "0");
  livesElement.innerHTML = "";
  for (let i = 0; i < lives; i++) {
    const heart = document.createElement("i");
    livesElement.appendChild(heart);
  }
  livesElement.setAttribute("aria-label", `${lives} lives`);
}

function startGame() {
  if (running) return;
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

function gameOver() {
  running = false;
  cancelAnimationFrame(animationId);
  stopMusic();
  playTone(220, 0.18, "triangle", 0.10);
  playTone(164.81, 0.24, "triangle", 0.10, 0.16);
  playTone(130.81, 0.32, "triangle", 0.10, 0.34);
  localStorage.setItem("neon-dodge-best", String(best));
  overlayTitle.textContent = "挑战结束";
  overlayText.textContent = `本局得分 ${Math.floor(score)} · 最佳 ${best}`;
  gameOverlay.classList.remove("hidden");
}

function startCountdown() {
  if (!cameraReady) return;
  gameOverlay.classList.add("hidden");
  countdown.classList.add("show");
  let value = 3;
  countdown.textContent = value;
  const timer = setInterval(() => {
    value--;
    if (value > 0) {
      countdown.textContent = value;
      playTone(330, 0.12, "square", 0.07);
    } else {
      clearInterval(timer);
      countdown.textContent = "GO!";
      playTone(660, 0.22, "square", 0.09);
      setTimeout(() => {
        countdown.classList.remove("show");
        startGame();
      }, 500);
    }
  }, 750);
}

startCameraButton.addEventListener("click", startCamera);
startGameButton.addEventListener("click", startCountdown);
soundToggle.addEventListener("click", () => {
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
