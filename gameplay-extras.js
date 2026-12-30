const gameplayFrame = document.querySelector(".game-frame");
const gameplayStatus = document.createElement("div");
gameplayStatus.className = "gameplay-status";
gameplayStatus.hidden = true;
gameplayStatus.setAttribute("aria-live", "polite");

const missionBadge = document.createElement("div");
missionBadge.className = "gameplay-badge mission";
const comboBadge = document.createElement("div");
comboBadge.className = "gameplay-badge combo";
const powerupBadge = document.createElement("div");
powerupBadge.className = "gameplay-badge powerup";
gameplayStatus.append(missionBadge, comboBadge, powerupBadge);
gameplayFrame.appendChild(gameplayStatus);

const missionList = [
  { type: "survive", goal: 35, title: "生存挑战：撑过 35 秒" },
  { type: "gems", goal: 3, title: "能量收集：获得 3 颗能量" },
  { type: "near-miss", goal: 4, title: "惊险闪避：完成 4 次贴身闪避" }
];

let missionIndex = 0;
let currentMission = null;
let missionProgress = 0;
let missionComplete = false;
let nearMissCombo = 0;
let nearMissTotal = 0;
let shieldTimer = 0;
let slowTimer = 0;

function renderGameplayStatus() {
  gameplayStatus.hidden = !running || !currentMission;
  if (!currentMission) return;

  const progress = currentMission.type === "survive"
    ? Math.min(currentMission.goal, Math.floor(elapsedGameSeconds))
    : missionProgress;
  missionBadge.textContent = missionComplete
    ? `${currentMission.title} · 完成 +50`
    : `${currentMission.title} · ${progress}/${currentMission.goal}`;
  comboBadge.textContent = nearMissCombo > 0
    ? `闪避连击 ×${nearMissCombo}`
    : "闪避连击 —";

  if (shieldTimer > 0) {
    powerupBadge.textContent = `护盾 ${Math.ceil(shieldTimer)} 秒`;
    powerupBadge.hidden = false;
  } else if (slowTimer > 0) {
    powerupBadge.textContent = `时间减速 ${Math.ceil(slowTimer)} 秒`;
    powerupBadge.hidden = false;
  } else {
    powerupBadge.hidden = true;
  }
}

function finishMission() {
  if (missionComplete) return;
  missionComplete = true;
  score += 50;
  playTone(659.25, 0.12, "triangle", 0.1);
  playTone(987.77, 0.2, "sine", 0.1, 0.1);
  createParticles(gameCanvas.getBoundingClientRect().width / 2, 80, "#ffd166", 22);
}

const startGameWithMission = startGame;
startGame = function () {
  currentMission = missionList[missionIndex % missionList.length];
  missionIndex++;
  missionProgress = 0;
  missionComplete = false;
  nearMissCombo = 0;
  nearMissTotal = 0;
  shieldTimer = 0;
  slowTimer = 0;
  startGameWithMission();
  renderGameplayStatus();
};

const updateHudWithExtras = updateHud;
updateHud = function () {
  updateHudWithExtras();
  renderGameplayStatus();
};

const spawnObstacleWithHealth = spawnObstacle;
spawnObstacle = function (width, height) {
  spawnObstacleWithHealth(width, height);
  if (Math.random() < 0.08) {
    obstacles[obstacles.length - 1].kind = Math.random() < 0.5 ? "shield" : "slow";
  }
};

const drawGameWithPowerups = drawGame;
drawGame = function (width, height, player) {
  drawGameWithPowerups(width, height, player);

  obstacles.filter(obstacle => obstacle.kind === "shield" || obstacle.kind === "slow").forEach(obstacle => {
    const radius = obstacle.size * 0.38;
    const color = obstacle.kind === "shield" ? "#71c7ff" : "#c09aff";
    gameCtx.save();
    gameCtx.translate(obstacle.x, obstacle.y);
    gameCtx.rotate(obstacle.rotation);
    gameCtx.shadowColor = color;
    gameCtx.shadowBlur = 18;
    gameCtx.fillStyle = "rgba(14, 24, 48, .95)";
    gameCtx.beginPath();
    gameCtx.roundRect(-obstacle.size / 2, -obstacle.size / 2, obstacle.size, obstacle.size, 5);
    gameCtx.fill();
    gameCtx.strokeStyle = color;
    gameCtx.lineWidth = 2;
    gameCtx.beginPath();
    gameCtx.arc(0, 0, radius, 0, Math.PI * 2);
    gameCtx.stroke();
    gameCtx.fillStyle = color;
    if (obstacle.kind === "shield") {
      gameCtx.beginPath();
      gameCtx.moveTo(0, -radius * 0.58);
      gameCtx.lineTo(radius * 0.48, -radius * 0.3);
      gameCtx.lineTo(radius * 0.38, radius * 0.3);
      gameCtx.lineTo(0, radius * 0.62);
      gameCtx.lineTo(-radius * 0.38, radius * 0.3);
      gameCtx.lineTo(-radius * 0.48, -radius * 0.3);
      gameCtx.closePath();
      gameCtx.fill();
    } else {
      gameCtx.lineWidth = 3;
      gameCtx.beginPath();
      gameCtx.moveTo(-radius * 0.28, -radius * 0.48);
      gameCtx.lineTo(radius * 0.28, -radius * 0.48);
      gameCtx.moveTo(radius * 0.28, -radius * 0.48);
      gameCtx.lineTo(-radius * 0.28, radius * 0.48);
      gameCtx.moveTo(-radius * 0.28, radius * 0.48);
      gameCtx.lineTo(radius * 0.28, radius * 0.48);
      gameCtx.stroke();
    }
    gameCtx.restore();
  });

  if (shieldTimer > 0) {
    gameCtx.save();
    gameCtx.globalAlpha = 0.55 + Math.sin(performance.now() / 120) * 0.15;
    gameCtx.strokeStyle = "#71c7ff";
    gameCtx.lineWidth = 3;
    gameCtx.shadowColor = "#71c7ff";
    gameCtx.shadowBlur = 18;
    gameCtx.beginPath();
    gameCtx.arc(player.x, player.y, 31, 0, Math.PI * 2);
    gameCtx.stroke();
    gameCtx.restore();
  }
};

function gameplayExtrasLoop(now) {
  if (!running) return;
  const dt = Math.min((now - lastTime) / 1000, 0.034);
  lastTime = now;
  elapsedGameSeconds += dt;
  shieldTimer = Math.max(0, shieldTimer - dt);
  slowTimer = Math.max(0, slowTimer - dt);

  const rect = gameCanvas.getBoundingClientRect();
  const width = rect.width;
  const height = rect.height;

  playerX += (targetX - playerX) * Math.min(1, dt * 16);
  spawnTimer -= dt;
  invulnerable -= dt;

  if (spawnTimer <= 0) {
    spawnObstacle(width, height);
    spawnTimer = Math.max(0.42, 1.05 - score / 650) + Math.random() * 0.22;
  }

  const obstacleSpeedScale = slowTimer > 0 ? 0.48 : 1;
  obstacles.forEach(obstacle => {
    obstacle.y += obstacle.speed * dt * obstacleSpeedScale;
    obstacle.rotation += obstacle.spin * dt;
  });

  particles.forEach(particle => {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 180 * dt;
    particle.life -= dt;
  });
  particles = particles.filter(particle => particle.life > 0);

  const player = { x: playerX * width, y: height - 72, radius: 22 };
  obstacles = obstacles.filter(obstacle => {
    const dx = obstacle.x - player.x;
    const dy = obstacle.y - player.y;
    const collisionDistance = obstacle.size * 0.48 + player.radius;
    const horizontalDistance = Math.abs(dx);
    const verticalDistance = Math.abs(dy);

    if (
      obstacle.kind === "block" &&
      !obstacle.nearMissed &&
      horizontalDistance > collisionDistance + 3 &&
      horizontalDistance < collisionDistance + 26 &&
      verticalDistance < collisionDistance
    ) {
      obstacle.nearMissed = true;
      nearMissCombo++;
      nearMissTotal++;
      score += Math.min(nearMissCombo, 8) * 5;
      if (currentMission.type === "near-miss") missionProgress = nearMissTotal;
      playTone(520 + Math.min(nearMissCombo, 8) * 45, 0.09, "triangle", 0.07);
      updateHud();
      if (!missionComplete && missionProgress >= currentMission.goal) finishMission();
    }

    if (horizontalDistance < collisionDistance && verticalDistance < collisionDistance) {
      if (obstacle.kind === "heal") {
        if (lives < maximumLives) {
          lives++;
          score += 10;
          playTone(784, 0.12, "triangle", 0.12);
          playTone(1174.66, 0.18, "sine", 0.08, 0.08);
          createParticles(obstacle.x, obstacle.y, "#8bff9a", 16);
        } else {
          score += 25;
          playTone(988, 0.14, "triangle", 0.1);
          createParticles(obstacle.x, obstacle.y, "#ffd166", 12);
        }
        updateHud();
        return false;
      }

      if (obstacle.kind === "shield" || obstacle.kind === "slow") {
        if (obstacle.kind === "shield") {
          shieldTimer = 7;
          playTone(523.25, 0.12, "sine", 0.09);
          playTone(783.99, 0.2, "triangle", 0.1, 0.08);
          createParticles(obstacle.x, obstacle.y, "#71c7ff", 16);
        } else {
          slowTimer = 6;
          playTone(587.33, 0.14, "sine", 0.09);
          playTone(440, 0.22, "triangle", 0.08, 0.1);
          createParticles(obstacle.x, obstacle.y, "#c09aff", 16);
        }
        score += 10;
        updateHud();
        return false;
      }

      if (obstacle.kind === "gem") {
        score += 25;
        missionProgress += currentMission.type === "gems" ? 1 : 0;
        playTone(880, 0.10, "triangle", 0.10);
        playTone(1320, 0.12, "sine", 0.055, 0.055);
        createParticles(obstacle.x, obstacle.y, "#66f2df", 12);
        updateHud();
        if (!missionComplete && missionProgress >= currentMission.goal) finishMission();
        return false;
      }

      if (obstacle.kind === "block") {
        nearMissCombo = 0;
        if (shieldTimer > 0) {
          shieldTimer = 0;
          playTone(392, 0.12, "triangle", 0.1);
          playNoise(0.06, 0.035);
          createParticles(player.x, player.y, "#71c7ff", 14);
          updateHud();
          return false;
        }
      }

      if (invulnerable <= 0) {
        lives--;
        invulnerable = 1.2;
        playTone(110, 0.26, "sawtooth", 0.12);
        playNoise(0.10, 0.09);
        createParticles(player.x, player.y, "#ff5d9e", 18);
        updateHud();
        if (lives <= 0) {
          endGame();
          return false;
        }
      }
      return false;
    }

    if (obstacle.y > height + obstacle.size) {
      if (obstacle.kind === "block") {
        score += 3;
        updateHud();
      }
      return false;
    }
    return true;
  });

  if (currentMission.type === "survive") {
    missionProgress = Math.floor(elapsedGameSeconds);
  }
  if (!missionComplete && missionProgress >= currentMission.goal) finishMission();

  score += dt * 4;
  updateHud();
  drawGame(width, height, player);
  if (running) animationId = requestAnimationFrame(gameLoop);
}

gameLoop = gameplayExtrasLoop;
