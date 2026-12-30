const maximumLives = 5;
let elapsedGameSeconds = 0;

while (livesElement.children.length < maximumLives) {
  livesElement.appendChild(document.createElement("i"));
}

const originalStartGame = startGame;
startGame = function () {
  elapsedGameSeconds = 0;
  originalStartGame();
};

const originalSpawnObstacle = spawnObstacle;
spawnObstacle = function (width, height) {
  originalSpawnObstacle(width, height);
  obstacles[obstacles.length - 1].speed += elapsedGameSeconds * 1.6;
  if (Math.random() < 0.14) {
    obstacles[obstacles.length - 1].kind = "heal";
  }
};

const originalDrawGame = drawGame;
drawGame = function (width, height, player) {
  originalDrawGame(width, height, player);

  obstacles.filter(obstacle => obstacle.kind === "heal").forEach(obstacle => {
    const size = obstacle.size * 0.52;
    gameCtx.save();
    gameCtx.translate(obstacle.x, obstacle.y);
    gameCtx.shadowColor = "#8bff9a";
    gameCtx.shadowBlur = 18;
    gameCtx.fillStyle = "#153f35";
    gameCtx.beginPath();
    gameCtx.arc(0, 0, size * 0.72, 0, Math.PI * 2);
    gameCtx.fill();
    gameCtx.fillStyle = "#8bff9a";
    gameCtx.fillRect(-size * 0.2, -size * 0.55, size * 0.4, size * 1.1);
    gameCtx.fillRect(-size * 0.55, -size * 0.2, size * 1.1, size * 0.4);
    gameCtx.restore();
  });
};

const originalUpdateHud = updateHud;
updateHud = function () {
  originalUpdateHud();
  livesElement.setAttribute("aria-label", `${lives} of ${maximumLives} lives`);
};

function healthPickupGameLoop(now) {
  if (!running) return;
  const dt = Math.min((now - lastTime) / 1000, 0.034);
  lastTime = now;
  elapsedGameSeconds += dt;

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

  obstacles.forEach(obstacle => {
    obstacle.y += obstacle.speed * dt;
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

    if (Math.abs(dx) < collisionDistance && Math.abs(dy) < collisionDistance) {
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

  score += dt * 4;
  updateHud();
  drawGame(width, height, player);
  if (running) animationId = requestAnimationFrame(gameLoop);
}

gameLoop = healthPickupGameLoop;
