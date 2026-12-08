
(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const overlay = document.getElementById('overlay');
  const headline = document.getElementById('headline');
  const message = document.getElementById('message');
  const startBtn = document.getElementById('start');
  const helpBtn = document.getElementById('help');
  const settingsBtn = document.getElementById('settings');
  const bestScoreBtn = document.getElementById('bestScore');

  const scoreElement = document.getElementById('score');
  const bestElement = document.getElementById('best');
  const levelElement = document.getElementById('level');

  let running = false;
  let score = 0;
  let best = Number(localStorage.getItem('yellowRushBest') || 0);
  let speed = 4;
  let roadOffset = 0;
  let lastTime = 0;
  let animationId = null;

  const player = {
    x: 0,
    y: 0,
    width: 42,
    height: 72,
    lane: 1
  };

  let obstacles = [];
  let spawnTimer = 0;

  const lanes = [0.25, 0.5, 0.75];

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    player.y = rect.height - 125;
    player.x = rect.width * lanes[player.lane];
  }

  window.addEventListener('resize', resize);
  resize();

  function toFa(number) {
    return Math.floor(number).toLocaleString('fa-IR');
  }

  function updateHUD() {
    if (scoreElement) scoreElement.textContent = toFa(score);
    if (bestElement) bestElement.textContent = toFa(best);

    if (levelElement) {
      levelElement.textContent = toFa(
        Math.min(30, Math.floor(score / 100) + 1)
      );
    }
  }

  function drawRoad(width, height) {
    ctx.fillStyle = '#454b52';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#30363d';
    ctx.fillRect(width * 0.1, 0, width * 0.8, height);

    ctx.strokeStyle = '#ffffff88';
    ctx.lineWidth = 3;
    ctx.setLineDash([25, 22]);

    roadOffset += speed;

    const laneX1 = width * 0.1 + width * 0.8 / 3;
    const laneX2 = width * 0.1 + width * 0.8 * 2 / 3;

    ctx.lineDashOffset = -roadOffset;

    ctx.beginPath();
    ctx.moveTo(laneX1, 0);
    ctx.lineTo(laneX1, height);
    ctx.moveTo(laneX2, 0);
    ctx.lineTo(laneX2, height);
    ctx.stroke();

    ctx.setLineDash([]);

    ctx.fillStyle = '#e6c45b';
    ctx.fillRect(width * 0.1 - 5, 0, 5, height);
    ctx.fillRect(width * 0.9, 0, 5, height);
  }

  function drawCar(x, y, color, width, height) {
    ctx.fillStyle = '#15191e';
    ctx.fillRect(x - width / 2 - 3, y + 12, 6, 18);
    ctx.fillRect(x + width / 2 - 3, y + 12, 6, 18);
    ctx.fillRect(x - width / 2 - 3, y + height - 30, 6, 18);
    ctx.fillRect(x + width / 2 - 3, y + height - 30, 6, 18);

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(
      x - width / 2,
      y,
      width,
      height,
      10
    );
    ctx.fill();

    ctx.fillStyle = '#a9d8e8';
    ctx.beginPath();
    ctx.roundRect(
      x - width / 2 + 6,
      y + 13,
      width - 12,
      19,
      5
    );
    ctx.fill();

    ctx.fillStyle = '#fff4bd';
    ctx.fillRect(x - width / 2 + 5, y + 4, 8, 5);
    ctx.fillRect(x + width / 2 - 13, y + 4, 8, 5);
  }

  function spawnObstacle(width) {
    const lane = Math.floor(Math.random() * 3);

    obstacles.push({
      lane,
      x: width * lanes[lane],
      y: -90,
      width: 42,
      height: 72,
      color: ['#e85d4a', '#4b91d1', '#8e70c7'][
        Math.floor(Math.random() * 3)
      ]
    });
  }

  function drawGame() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    ctx.clearRect(0, 0, width, height);

    drawRoad(width, height);

    player.x = width * lanes[player.lane];

    drawCar(
      player.x,
      player.y,
      '#ffd43b',
      player.width,
      player.height
    );

    for (const obstacle of obstacles) {
      drawCar(
        obstacle.x,
        obstacle.y,
        obstacle.color,
        obstacle.width,
        obstacle.height
      );
    }
  }

  function checkCollision(a, b) {
    return (
      a.x - a.width / 2 + 6 < b.x + b.width / 2 - 6 &&
      a.x + a.width / 2 - 6 > b.x - b.width / 2 + 6 &&
      a.y + 12 < b.y + b.height - 10 &&
      a.y + a.height - 10 > b.y + 12
    );
  }

  function gameLoop(timestamp) {
    if (!running) return;

    const delta = Math.min((timestamp - lastTime) / 16.67, 2);
    lastTime = timestamp;

    const width = canvas.clientWidth;

    spawnTimer += delta;

    if (spawnTimer > Math.max(28, 75 - score / 20)) {
      spawnObstacle(width);
      spawnTimer = 0;
    }

    speed = 4 + Math.min(score / 150, 5);

    for (const obstacle of obstacles) {
      obstacle.y += speed * delta;

      if (checkCollision(player, obstacle)) {
        endGame();
        return;
      }

      if (!obstacle.passed && obstacle.y > player.y + player.height) {
        obstacle.passed = true;
        score += 10;
        updateHUD();
      }
    }

    obstacles = obstacles.filter(
      obstacle => obstacle.y < canvas.clientHeight + 100
    );

    drawGame();

    animationId = requestAnimationFrame(gameLoop);
  }

  function startGame() {
    if (animationId) cancelAnimationFrame(animationId);

    score = 0;
    speed = 4;
    roadOffset = 0;
    spawnTimer = 0;
    obstacles = [];
    player.lane = 1;

    updateHUD();

    headline.textContent = 'YELLOW RUSH';
    message.hidden = true;
    message.textContent = '';

    overlay.style.display = 'none';
    running = true;

    resize();
    lastTime = performance.now();
    animationId = requestAnimationFrame(gameLoop);
  }

  function showMenu() {
    running = false;

    if (animationId) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }

    headline.textContent = 'YELLOW RUSH';
    message.hidden = true;
    message.textContent = '';

    startBtn.textContent = 'START GAME';
    overlay.style.display = 'grid';

    if (helpBtn) helpBtn.hidden = false;
    if (settingsBtn) settingsBtn.hidden = false;
    if (bestScoreBtn) bestScoreBtn.hidden = false;

    updateHUD();
  }

  function showPage(title, text) {
    headline.textContent = title;
    message.textContent = text;
    message.hidden = false;

    startBtn.textContent = 'BACK TO MENU';

    if (helpBtn) helpBtn.hidden = true;
    if (settingsBtn) settingsBtn.hidden = true;
    if (bestScoreBtn) bestScoreBtn.hidden = true;

    overlay.style.display = 'grid';
  }

  function endGame() {
    running = false;

    if (animationId) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }

    if (score > best) {
      best = score;
      localStorage.setItem('yellowRushBest', best);
    }

    updateHUD();

    headline.textContent = 'GAME OVER';
    message.textContent =
      'Your score: ' + toFa(score) +
      ' | Best score: ' + toFa(best);

    message.hidden = false;
    startBtn.textContent = 'PLAY AGAIN';

    if (helpBtn) helpBtn.hidden = true;
    if (settingsBtn) settingsBtn.hidden = true;
    if (bestScoreBtn) bestScoreBtn.hidden = true;

    overlay.style.display = 'grid';
  }

  startBtn.addEventListener('click', () => {
    if (startBtn.textContent === 'BACK TO MENU') {
      showMenu();
    } else {
      startGame();
    }
  });

  if (helpBtn) {
    helpBtn.addEventListener('click', () => {
      showPage(
        'HOW TO PLAY',
        'Use LEFT and RIGHT arrows or swipe to change lanes. Avoid other cars and earn points!'
      );
    });
  }

  if (settingsBtn) {
    settingsBtn.addEventListener('click', () => {
      showPage(
        'SETTINGS',
        'Sound settings will be available in a future update.'
      );
    });
  }

  if (bestScoreBtn) {
    bestScoreBtn.addEventListener('click', () => {
      showPage(
        'BEST SCORE',
        'Your best score: ' + toFa(best)
      );
    });
  }

  function moveLeft() {
    if (running) {
      player.lane = Math.max(0, player.lane - 1);
    }
  }

  function moveRight() {
    if (running) {
      player.lane = Math.min(2, player.lane + 1);
    }
  }

  document.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'a') {
      moveLeft();
    }

    if (event.key === 'ArrowRight' || event.key === 'd') {
      moveRight();
    }
  });

  let touchStartX = 0;

  canvas.addEventListener('touchstart', event => {
    touchStartX = event.touches[0].clientX;
  }, { passive: true });

  canvas.addEventListener('touchend', event => {
    const touchEndX = event.changedTouches[0].clientX;
    const difference = touchEndX - touchStartX;

    if (Math.abs(difference) > 25) {
      if (difference < 0) moveLeft();
      else moveRight();
    }
  }, { passive: true });

  updateHUD();
  showMenu();
})();
