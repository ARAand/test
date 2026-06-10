const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d", { alpha: false });
const shootButton = document.querySelector("#shootButton");
const rankStack = document.querySelector("#rankStack");
const rankGoals = document.querySelector("#rankGoals");
const rankPosition = document.querySelector("#rankPosition");
const rankNextGoals = document.querySelector("#rankNextGoals");
const appModal = document.querySelector("#appModal");
const rankModal = document.querySelector("#rankModal");
const rankForm = document.querySelector("#rankForm");
const rankTitle = document.querySelector("#rankTitle");
const rankCopy = document.querySelector("#rankCopy");
const nicknameInput = document.querySelector("#nickname");
const rankSkip = document.querySelector("#rankSkip");
const rankList = document.querySelector("#rankList");
const shareScoreButton = document.querySelector("#shareScore");
const sharePreview = document.querySelector("#sharePreview");
const shareHeadline = document.querySelector("#shareHeadline");
const shareText = document.querySelector("#shareText");
const shareConfirm = document.querySelector("#shareConfirm");
const shareClose = document.querySelector("#shareClose");
const tutorialLayer = document.querySelector("#tutorialLayer");
const tutorialText = document.querySelector("#tutorialText");
const tutorialNext = document.querySelector("#tutorialNext");

const W = 360;
const H = 640;

const ballImage = loadImage("./assets/football.svg");
const grassImage = loadImage("./assets/grass-optimized.jpg");
const goalkeeperImage = loadImage("./assets/goalkeeper.png");
const DEVICE_RECORD_KEY = "weatherdol-device-record";
const LEGACY_BEST_KEY = "weatherdol-best";
const DEVICE_ID_KEY = "weatherdol-device-id";
const TRY_COUNT_KEY = "weatherdol-try-count";
const TUTORIAL_KEY = "weatherdol-tutorial-seen";
const FREE_TRY_LIMIT = 3;
const TUTORIAL_LINES = [
  "안녕! 나는 날씨돌. 골대를 향해 슛을 넣는 간단한 게임이야.",
  "맨 아래 노란 버튼을 꾹 누르면 게이지가 움직여.",
  "게이지가 노란 테두리 안에 들어왔을 때 손을 떼면 슛! 정확히 맞추면 골이야.",
  "그럼 1등을 향해서 화이팅!",
];

const GAUGE = {
  x: 34,
  y: H - 205,
  w: W - 68,
  h: 36,
  pad: 8,
};

const state = {
  phase: "ready",
  score: 0,
  best: getDeviceRecord().score,
  runBestTarget: getDeviceRecord().score,
  playerName: getDeviceRecord().name,
  deviceId: getDeviceId(),
  tryCount: getTryCount(),
  tutorialOpen: false,
  tutorialIndex: 0,
  countedResult: false,
  finalScore: 0,
  rankPending: false,
  power: 0,
  renderedPower: 0,
  direction: 1,
  sweetMin: 0.48,
  sweetMax: 0.72,
  speed: 0.72,
  sweetSpeed: 0,
  sweetDirection: 1,
  holdStartedAt: 0,
  shotT: 0,
  kickPulse: 0,
  progressToast: "",
  progressToastT: 0,
  hudKey: "",
  hudFlipT: 0,
  hudBeatT: 0,
  shot: null,
  result: "",
  resultT: 0,
  particles: [],
  flash: 0,
  crowdBoost: 0,
  cameraZoom: 1,
  shake: 0,
  lastTime: 0,
  elapsed: 0,
};

let grassPattern = null;
let pressed = false;
const render = {
  dpr: 1,
  cssW: W,
  cssH: H,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
};

function loadImage(src) {
  const image = new Image();
  image.decoding = "async";
  image.src = src;
  image.onload = () => {
    if (src.includes("grass")) grassPattern = ctx.createPattern(image, "repeat");
  };
  return image;
}

function resetChallenge() {
  const difficulty = Math.min(state.score, 60);
  const width = Math.max(0.035, 0.26 - difficulty * 0.0086);
  const minStart = difficulty < 3 ? 0.28 : 0.035;
  const maxStart = difficulty < 3 ? 0.72 - width : 0.965 - width;
  const edgeRoll = Math.random();
  let start;
  if (difficulty >= 3 && edgeRoll < 0.34) {
    start = Math.random() < 0.5
      ? rand(minStart, Math.min(minStart + 0.16, maxStart))
      : rand(Math.max(maxStart - 0.16, minStart), maxStart);
  } else {
    start = rand(minStart, maxStart);
  }
  state.sweetMin = clamp(start, minStart, maxStart);
  state.sweetMax = state.sweetMin + width;
  state.speed = Math.min(5.6, 0.78 + difficulty * 0.12);
  state.sweetSpeed = state.score < 20 ? 0 : Math.min(0.82, 0.16 + (state.score - 20) * 0.026);
  state.sweetDirection = Math.random() < 0.5 ? -1 : 1;
  state.power = 0;
  state.direction = 1;
  state.phase = "ready";
  state.result = "";
  state.resultT = 0;
  state.countedResult = false;
  state.shotT = 0;
  state.kickPulse = 0;
  state.progressToast = "";
  state.progressToastT = 0;
  state.shot = null;
  state.particles = [];
  state.flash = 0;
  state.crowdBoost = 0;
  state.cameraZoom = 1;
  if (state.score === 0) {
    state.runBestTarget = state.best;
  }
}

function startHold() {
  if (state.tutorialOpen || !rankModal.classList.contains("hidden") || !appModal.classList.contains("hidden")) return;
  if (state.tryCount >= FREE_TRY_LIMIT) {
    showAppModal();
    return;
  }
  if (state.phase === "result") return;
  if (state.phase === "gameover") {
    state.score = 0;
    resetChallenge();
    return;
  }
  if (state.phase !== "ready") return;
  pressed = true;
  shootButton.classList.add("is-pressed");
  state.phase = "charging";
  state.holdStartedAt = performance.now();
}

function releaseHold() {
  if (!pressed || state.phase !== "charging") return;
  pressed = false;
  shootButton.classList.remove("is-pressed");
  shoot();
}

function shoot() {
  const p = clamp(state.renderedPower, 0, 1);
  const hit = getHitWindow();
  const isGoal = p >= hit.min && p <= hit.max;
  const isOut = !isGoal && (p > 0.92 || p > state.sweetMax);
  const result = isGoal ? "goal" : isOut ? "out" : "save";

  const start = { x: W / 2, y: H - 124 };
  const sweetT = clamp((p - state.sweetMin) / (state.sweetMax - state.sweetMin), 0, 1);
  const weakT = clamp(p / state.sweetMin, 0, 1);
  const overT = clamp((p - state.sweetMax) / (1 - state.sweetMax), 0, 1);
  const outSide = state.direction < 0 ? -1 : 1;
  const target = {
    goal: {
      x: lerp(112, 248, sweetT),
      y: lerp(168, 128, 1 - Math.abs(sweetT - 0.5) * 2),
    },
    save: {
      x: lerp(124, 236, weakT),
      y: lerp(236, 162, weakT),
    },
    out: {
      x: outSide < 0 ? W - lerp(238, 340, overT) : lerp(238, 340, overT),
      y: lerp(118, 42, overT),
    },
  }[result];

  const curveSide = result === "goal" ? (sweetT - 0.5) * 2 : p < state.sweetMin ? -0.55 : 0.55;
  const arcHeight = result === "goal"
    ? lerp(138, 210, 1 - Math.abs(sweetT - 0.5) * 2)
    : result === "out"
      ? 230
      : 118;
  const control = {
    x: W / 2 + curveSide * (result === "goal" ? 92 : 120),
    y: H - 318 - arcHeight * 0.25,
  };

  const keeperTarget = result === "save"
    ? { x: target.x, y: target.y + 18 }
    : result === "goal"
      ? { x: target.x < W / 2 ? 248 : 112, y: 190 }
      : { x: W / 2 + (target.x < W / 2 ? -64 : 64), y: 182 };

  state.phase = "shot";
  state.result = result;
  state.shotT = 0;
  state.kickPulse = 0.28;
  state.shake = 0.1;
  state.shot = { start, target, control, keeperTarget, releasePower: p, spin: lerp(-1.2, 1.2, p) };
}

function finishShot() {
  if (state.result === "goal") {
    state.score += 1;
    const nextBest = getBestTarget(state.score);
    if (nextBest > 0) {
      state.progressToast = `최고 -${nextBest}`;
      state.progressToastT = 0.9;
    } else {
      state.progressToast = "신기록!";
      state.progressToastT = 0.9;
    }
    state.flash = 0.48;
    state.crowdBoost = 0.9;
    state.shake = 0.16;
    burst(W / 2, 146, "#ffe66d", 52);
    if (state.score > state.best) {
      state.hudBeatT = 1.15;
      state.hudFlipT = Math.max(state.hudFlipT, 0.72);
      state.best = state.score;
    }
    saveDeviceRecord(state.playerName, state.best);
  } else {
    countFinishedTry();
    state.finalScore = state.score;
    state.rankPending = true;
    state.flash = 0.18;
    state.shake = state.result === "out" ? 0.18 : 0.24;
    burst(W / 2, 176, state.result === "out" ? "#ff8f3d" : "#ff5a5f", 24);
  }
  state.phase = "result";
  state.resultT = 0;
}

function update(dt) {
  state.elapsed += dt;
  if ((state.phase === "ready" || state.phase === "charging") && state.sweetSpeed > 0) {
    moveSweetWindow(dt);
  }

  if (state.phase === "charging") {
    state.power += state.direction * state.speed * dt;
    if (state.power >= 1 || state.power <= 0) {
      state.power = clamp(state.power, 0, 1);
      state.direction *= -1;
    }
  }

  if (state.phase === "shot") {
    state.shotT += dt * 1.24;
    if (state.shotT >= 1) finishShot();
  }

  if (state.phase === "result") {
    if (!rankModal.classList.contains("hidden")) return;
    state.resultT += dt;
    if (state.resultT > 0.82) {
      if (state.rankPending) {
        state.rankPending = false;
        showRankModal(state.finalScore);
      } else {
        resetChallenge();
      }
    }
  }

  updateParticles(dt);
  state.flash = Math.max(0, state.flash - dt);
  state.crowdBoost = Math.max(0, state.crowdBoost - dt);
  state.progressToastT = Math.max(0, state.progressToastT - dt);
  state.kickPulse = Math.max(0, state.kickPulse - dt);
  state.shake = Math.max(0, state.shake - dt);
  updateHudMotion(dt);
  updateShootButton();
}

function updateHudMotion(dt) {
  const key = getHudKey();
  if (state.hudKey && key !== state.hudKey) {
    state.hudFlipT = 0.72;
    playRankCardAnimation();
  }
  state.hudKey = key;
  state.hudFlipT = Math.max(0, state.hudFlipT - dt);
  state.hudBeatT = Math.max(0, state.hudBeatT - dt);
  updateRankCard();
}

function playRankCardAnimation() {
  rankStack.classList.remove("is-changing");
  void rankStack.offsetWidth;
  rankStack.classList.add("is-changing");
}

function updateRankCard() {
  rankGoals.textContent = `${state.score}골`;
  rankPosition.textContent = `${Math.max(state.best, state.score)}골`;
  if (rankNextGoals) rankNextGoals.textContent = "";
}

function moveSweetWindow(dt) {
  const width = state.sweetMax - state.sweetMin;
  const min = 0.035;
  const max = 0.965 - width;
  let nextMin = state.sweetMin + state.sweetDirection * state.sweetSpeed * dt;

  if (nextMin <= min || nextMin >= max) {
    nextMin = clamp(nextMin, min, max);
    state.sweetDirection *= -1;
  }

  state.sweetMin = nextMin;
  state.sweetMax = nextMin + width;
}

function updateShootButton() {
  const blocked = state.tryCount >= FREE_TRY_LIMIT
    || state.tutorialOpen
    || !rankModal.classList.contains("hidden")
    || !appModal.classList.contains("hidden")
    || state.phase === "shot"
    || state.phase === "result";
  shootButton.disabled = blocked;
  const label = state.phase === "charging" ? "떼면 슛!" : "슛!";
  shootButton.querySelector("span").textContent = label;
  shootButton.setAttribute("aria-label", label);
  if (blocked || state.phase !== "charging") {
    shootButton.classList.remove("is-pressed");
  }
}

function draw() {
  syncCanvasSize();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.setTransform(render.dpr, 0, 0, render.dpr, 0, 0);
  ctx.fillStyle = "#16733e";
  ctx.fillRect(0, 0, render.cssW, render.cssH);
  ctx.translate(render.offsetX, render.offsetY);
  ctx.scale(render.scale, render.scale);
  ctx.save();
  if (state.shake > 0) ctx.translate(rand(-5, 5), rand(-3, 3));
  const camera = getCamera();
  ctx.translate(W / 2, H / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  state.cameraZoom = camera.zoom;
  drawWorld();
  ctx.restore();
  drawGauge();
  drawParticles();
  drawProgressToast();
  drawResult();
  drawFlash();
  ctx.restore();
}

function syncCanvasSize() {
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(1, rect.width || W);
  const cssH = Math.max(1, rect.height || H);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixelW = Math.round(cssW * dpr);
  const pixelH = Math.round(cssH * dpr);

  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
    if (grassImage.complete) grassPattern = ctx.createPattern(grassImage, "repeat");
  }

  render.dpr = dpr;
  render.cssW = cssW;
  render.cssH = cssH;
  render.scale = Math.max(cssW / W, cssH / H);
  render.offsetX = (cssW - W * render.scale) / 2;
  render.offsetY = (cssH - H * render.scale) / 2;
}

function drawWorld() {
  drawGrass();
  drawGoalHint();
  drawKickPulse();
  drawGoalkeeper();
  drawBall();
}

function getCamera() {
  if (state.phase !== "shot" || !state.shot) return { x: W / 2, y: H / 2, zoom: 1 };
  const t = clamp(state.shotT, 0, 1);
  const ball = getBallState(t);
  const forward = ball.forward;
  const dolly = easeOutCubic(clamp((t - 0.08) / 0.72, 0, 1));
  const zoom = 1.04 + dolly * 0.48 + rushProgress(t) * (state.result === "save" ? 0.56 : 0.44);
  return {
    x: lerp(W / 2, ball.groundX, forward * 0.82),
    y: lerp(H / 2, ball.groundY - ball.height * 0.28, forward * 0.72),
    zoom,
  };
}

function drawGrass() {
  drawStadium();

  if (grassPattern) {
    ctx.save();
    ctx.fillStyle = grassPattern;
    ctx.scale(0.62, 0.62);
    ctx.fillRect(0, 168 / 0.62, W / 0.62, (H - 168) / 0.62);
    ctx.restore();
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#3db85f");
    grad.addColorStop(1, "#16733e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 168, W, H - 168);
  }

  ctx.fillStyle = "rgba(255,255,255,0.08)";
  for (let y = 168; y < H; y += 54) ctx.fillRect(0, y, W, 23);

  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.strokeStyle = "#f6fff3";
  ctx.lineWidth = 2;
  line(0, 322, W, 296);
  line(0, 418, W, 374);
  line(64, H, 153, 168);
  line(296, H, 207, 168);
  ctx.restore();

  const vignette = ctx.createRadialGradient(W / 2, H * 0.54, 20, W / 2, H * 0.54, 390);
  vignette.addColorStop(0, "rgba(255,255,255,0.08)");
  vignette.addColorStop(1, "rgba(0,0,0,0.32)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
}

function drawStadium() {
  const t = state.elapsed;
  const boost = state.crowdBoost;
  const sky = ctx.createLinearGradient(0, 0, 0, 178);
  sky.addColorStop(0, "#d9eef8");
  sky.addColorStop(0.42, "#a9d8e9");
  sky.addColorStop(0.43, "#45515a");
  sky.addColorStop(1, "#1e2b28");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, 178);

  ctx.fillStyle = "#d7dde2";
  ctx.fillRect(0, 78, W, 9);
  ctx.fillStyle = "#293236";
  ctx.fillRect(0, 88, W, 12);

  for (let row = 0; row < 4; row += 1) {
    const y = 102 + row * 18;
    ctx.fillStyle = row % 2 ? "#526267" : "#697b7f";
    ctx.fillRect(0, y, W, 15);
    for (let i = 0; i < 54; i += 1) {
      const x = (i * 13 + row * 5) % (W + 18) - 9;
      const bob = Math.sin(t * (4 + boost * 8) + i * 0.7 + row) * (1.3 + boost * 3.4);
      const hue = (i * 47 + row * 80) % 360;
      ctx.fillStyle = `hsl(${hue}, 72%, ${62 + (i % 3) * 8}%)`;
      ctx.fillRect(x, y + 4 + bob, 5, 7);
      ctx.fillStyle = "#f3d0b6";
      ctx.fillRect(x + 1, y + 1 + bob, 3, 3);
    }
  }

  drawFlag(42, 82, t, "#2b7cff", "#ffffff");
  drawFlag(305, 86, t + 1.8 + boost * 2, "#ffffff", "#2b7cff");
  drawKoreanAdBoards(t);

  if (boost > 0) {
    ctx.save();
    ctx.globalAlpha = boost * 0.28;
    ctx.fillStyle = "#fff4a3";
    ctx.fillRect(0, 98, W, 68);
    ctx.restore();
  }

  ctx.fillStyle = "#0e5c35";
  ctx.fillRect(0, 168, W, 20);
}

function drawKoreanAdBoards(time) {
  const boards = [
    { x: 4, w: 96, color: "#ff4d8d", text: "대한민국 파이팅" },
    { x: 106, w: 74, color: "#ffffff", text: "날씨돌" },
    { x: 186, w: 78, color: "#2b7cff", text: "가자 골!" },
    { x: 270, w: 86, color: "#ffe66d", text: "월드컵 도전" },
  ];

  ctx.save();
  ctx.font = "900 10px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const board of boards) {
    const glow = 0.5 + Math.sin(time * 3 + board.x) * 0.5;
    ctx.fillStyle = board.color;
    roundRect(board.x, 151, board.w, 15, 3);
    ctx.fill();
    ctx.fillStyle = board.color === "#ffffff" || board.color === "#ffe66d" ? "#13211f" : "#ffffff";
    ctx.globalAlpha = 0.9 + glow * 0.1;
    ctx.fillText(board.text, board.x + board.w / 2, 159);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawFlag(x, y, time, a, b) {
  ctx.save();
  ctx.strokeStyle = "#e8eef1";
  ctx.lineWidth = 2;
  line(x, y, x, y + 42);
  const wave = Math.sin(time * 5) * 4;
  ctx.fillStyle = a;
  ctx.beginPath();
  ctx.moveTo(x + 1, y + 2);
  ctx.quadraticCurveTo(x + 22, y + wave, x + 44, y + 6);
  ctx.lineTo(x + 44, y + 28);
  ctx.quadraticCurveTo(x + 22, y + 20 + wave, x + 1, y + 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = b;
  ctx.globalAlpha = 0.75;
  ctx.fillRect(x + 10, y + 7 + wave * 0.2, 24, 6);
  ctx.restore();
}

function drawGoalHint() {
  ctx.save();
  ctx.globalAlpha = 0.78;
  ctx.shadowColor = "rgba(255,255,255,0.55)";
  ctx.shadowBlur = 8;
  ctx.strokeStyle = "#f6fff3";
  ctx.lineWidth = 4;
  ctx.fillStyle = "rgba(3,12,12,0.42)";
  roundRect(86, 116, 188, 76, 6);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.07)";
  ctx.fillRect(91, 126, 178, 58);
  roundRect(90, 120, 180, 66, 5);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.28;
  for (let x = 102; x < 268; x += 17) line(x, 122, x - 17, 184);
  for (let y = 132; y < 184; y += 12) line(94, y, 266, y);
  ctx.restore();
}

function drawGoalkeeper() {
  if (state.phase !== "shot" && state.phase !== "result") return;

  let x = W / 2;
  let y = 182;
  let size = 98;
  let angle = 0;

  if (state.shot) {
    const t = clamp(state.shotT, 0, 1);
    const appear = easeOutBack(clamp(t * 4.2, 0, 1));
    const move = easeOutCubic(clamp(t * 1.28, 0, 1));
    x = lerp(W / 2, state.shot.keeperTarget.x, move);
    y = lerp(182, state.shot.keeperTarget.y, move);
    size = lerp(42, 98, appear) + (state.result === "save" ? 34 : 14) * Math.sin(t * Math.PI);
    angle = state.result === "save" ? Math.sin(t * 28) * 0.08 : (x < W / 2 ? -0.12 : 0.12) * Math.sin(t * Math.PI);
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.shadowColor = "rgba(0,0,0,0.28)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 10;
  if (goalkeeperImage.complete) {
    ctx.drawImage(goalkeeperImage, -size / 2, -size / 2, size, size);
  } else {
    ctx.fillStyle = "#8b8f88";
    ctx.beginPath();
    ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawKickPulse() {
  if (state.kickPulse <= 0) return;
  const t = 1 - state.kickPulse / 0.28;
  ctx.save();
  ctx.globalAlpha = (1 - t) * 0.55;
  ctx.strokeStyle = "#fff4a3";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(W / 2, H - 124, 24 + t * 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,230,109,0.22)";
  ctx.beginPath();
  ctx.arc(W / 2, H - 124, 14 + t * 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function getBallState(t) {
  let x = W / 2;
  let y = H - 124;
  let groundX = x;
  let groundY = y;
  let height = 0;
  let forward = 0;
  let size = 82;
  let alpha = 1;
  let rotation = 0;

  if (state.phase === "shot" && state.shot) {
    const lift = easeOutBack(clamp(t / 0.24, 0, 1)) * 0.18;
    forward = lift + rushProgress(t) * 0.82;
    const path = quadPoint(state.shot.start, state.shot.control, state.shot.target, forward);
    groundX = path.x;
    groundY = lerp(state.shot.start.y, state.shot.target.y, forward);
    const launchPop = Math.sin(clamp(t / 0.34, 0, 1) * Math.PI) * 72;
    const curveLift = state.shot.start.y - path.y;
    height = Math.max(0, curveLift) + Math.sin(forward * Math.PI) * (state.result === "out" ? 74 : 48) + launchPop;
    x = groundX;
    y = groundY - height;

    const perspective = lerp(96, state.result === "save" ? 68 : 46, forward);
    const closePunch = Math.sin(clamp((t - 0.16) / 0.6, 0, 1) * Math.PI) * 42;
    size = perspective + closePunch;
    alpha = state.result === "out" ? lerp(1, 0.65, t) : 1;
    rotation = state.shot.spin * (forward * 2.5) * Math.PI * 3;
  }

  return { x, y, groundX, groundY, height, forward, size, alpha, rotation };
}

function drawBall() {
  const ball = getBallState(clamp(state.shotT, 0, 1));
  const { x, y, size, alpha, rotation } = ball;

  if (state.phase === "shot" && state.shotT > 0.28 && state.shotT < 0.92) {
    drawBallStreaks(ball);
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.shadowColor = "rgba(0,0,0,0.34)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 12;
  if (ballImage.complete) {
    ctx.drawImage(ballImage, -size / 2, -size / 2, size, size);
  } else {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = state.phase === "shot" ? 0.14 : 0.28;
  ctx.fillStyle = "#07170c";
  ctx.beginPath();
  ctx.ellipse(ball.groundX, ball.groundY + 45, Math.max(20, size * 0.7 - ball.height * 0.16), 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBallStreaks(ball) {
  const t = clamp(state.shotT, 0, 1);
  const rush = rushProgress(t);
  const dx = ball.x - state.shot.start.x;
  const dy = ball.y - state.shot.start.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;

  ctx.save();
  ctx.globalAlpha = 0.52 * Math.sin(rush * Math.PI);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  for (let i = 0; i < 9; i += 1) {
    const spread = (i - 4) * 10;
    const sx = ball.x - nx * (34 + i * 15) + -ny * spread;
    const sy = ball.y - ny * (34 + i * 15) + nx * spread;
    line(sx, sy, sx - nx * (34 + i * 4), sy - ny * (34 + i * 4));
  }
  ctx.restore();
}

function getHudKey() {
  return [state.score, state.best].join("|");
}

function drawGauge() {
  if (state.phase === "shot") return;
  state.renderedPower = state.power;
  const { x, y, w, h, pad } = GAUGE;
  const innerW = w - pad * 2;
  const fillW = state.power * innerW;
  const sweetX = x + pad + state.sweetMin * innerW;
  const sweetW = (state.sweetMax - state.sweetMin) * innerW;

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.28)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#2c3033";
  roundRect(x, y, w, h, 11);
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#d5d8d7";
  roundRect(x + 5, y + 5, w - 10, h - 10, 7);
  ctx.fill();
  ctx.fillStyle = "#151b1b";
  roundRect(x + pad, y + pad, innerW, h - pad * 2, 5);
  ctx.fill();

  const grad = ctx.createLinearGradient(x + 8, 0, x + w - 8, 0);
  grad.addColorStop(0, "#26f247");
  grad.addColorStop(0.48, "#c9ff2c");
  grad.addColorStop(0.78, "#ffe12a");
  grad.addColorStop(1, "#ef3232");
  ctx.fillStyle = grad;
  roundRect(x + pad, y + pad, fillW, h - pad * 2, 5);
  ctx.fill();

  ctx.fillStyle = "rgba(255,255,255,0.24)";
  roundRect(sweetX, y + 6, sweetW, h - 12, 4);
  ctx.fill();
  const pulse = 0.5 + Math.sin(state.elapsed * 8) * 0.5;
  ctx.shadowColor = "#ffe66d";
  ctx.shadowBlur = 8 + pulse * 10;
  ctx.strokeStyle = "#fff4a3";
  ctx.lineWidth = 2;
  roundRect(sweetX, y + 6, sweetW, h - 12, 4);
  ctx.stroke();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.fillRect(x + pad + fillW - 1.5, y + 4, 3, h - 8);

  ctx.fillStyle = "rgba(8,18,14,0.74)";
  roundRect(W / 2 - 82, y + h + 6, 164, 26, 9);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const gaugeHint = state.sweetSpeed > 0
    ? (state.phase === "charging" ? "움직이는 노란 칸!" : "노란 칸도 움직입니다")
    : (state.phase === "charging" ? "노란 칸에서 떼기" : "길게 눌러 충전");
  ctx.fillText(gaugeHint, W / 2, y + h + 24);
  ctx.restore();
}

function getHitWindow() {
  const innerW = GAUGE.w - GAUGE.pad * 2;
  const visualGrace = 5 / innerW;
  return {
    min: clamp(state.sweetMin - visualGrace, 0, 1),
    max: clamp(state.sweetMax + visualGrace, 0, 1),
  };
}

function drawResult() {
  if (state.phase !== "result") return;
  const label = state.result === "goal" ? "골인!" : state.result === "out" ? "아웃!" : "선방!";
  const color = state.result === "goal" ? "#ffe66d" : "#ff5a5f";
  const pop = easeOutBack(clamp(state.resultT * 5, 0, 1));
  ctx.save();
  ctx.globalAlpha = clamp(1 - state.resultT * 0.25, 0, 1);
  ctx.translate(W / 2, 234);
  ctx.scale(pop, pop);
  ctx.translate(-W / 2, -234);
  ctx.fillStyle = "rgba(6,15,11,0.72)";
  roundRect(72, 188, W - 144, 92, 18);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.font = "900 42px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, W / 2, 228);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 14px system-ui, sans-serif";
  const sub = state.result === "goal" ? "난이도 상승" : state.result === "out" ? "힘이 너무 셉니다" : "힘이 부족합니다";
  ctx.fillText(sub, W / 2, 260);
  ctx.restore();
}

function drawProgressToast() {
  if (state.progressToastT <= 0 || !state.progressToast) return;
  const t = clamp(state.progressToastT / 0.9, 0, 1);
  ctx.save();
  ctx.globalAlpha = Math.min(1, t * 1.8);
  ctx.translate(W / 2, 116 - (1 - t) * 18);
  ctx.scale(1 + (1 - t) * 0.18, 1 + (1 - t) * 0.18);
  ctx.fillStyle = "rgba(8,18,14,0.78)";
  roundRect(-58, -18, 116, 36, 13);
  ctx.fill();
  ctx.fillStyle = "#ffe66d";
  ctx.font = "900 16px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(state.progressToast, 0, 1);
  ctx.restore();
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const a = rand(0, Math.PI * 2);
    const speed = rand(90, state.result === "goal" ? 310 : 190);
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - rand(20, 120),
      life: rand(0.32, 0.62),
      maxLife: 0,
      size: rand(3, 7),
      color,
    });
  }
  for (const p of state.particles) p.maxLife ||= p.life;
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 440 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function drawParticles() {
  if (!state.particles.length) return;
  ctx.save();
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFlash() {
  if (state.flash <= 0) return;
  ctx.save();
  ctx.globalAlpha = state.flash * 1.4;
  ctx.fillStyle = state.result === "goal" ? "#fff4a3" : "#ff6f61";
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function getDeviceRecord() {
  const legacyBest = Number(localStorage.getItem(LEGACY_BEST_KEY) || 0);
  try {
    const parsed = JSON.parse(localStorage.getItem(DEVICE_RECORD_KEY) || "null");
    if (parsed && Number.isFinite(parsed.score)) {
      return {
        name: sanitizeName(parsed.name || "날씨돌"),
        score: Math.max(Number(parsed.score), legacyBest),
        saved: true,
      };
    }
  } catch (error) {
    // Ignore corrupted local records and rebuild below.
  }
  return { name: "날씨돌", score: legacyBest, saved: false };
}

function getDeviceId() {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : `device_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function saveDeviceRecord(name, score) {
  const record = {
    name: sanitizeName(name),
    score: Math.max(0, Math.floor(score)),
  };
  localStorage.setItem(DEVICE_RECORD_KEY, JSON.stringify(record));
  localStorage.setItem(LEGACY_BEST_KEY, String(record.score));
  state.playerName = record.name;
  state.best = record.score;
}

function countFinishedTry() {
  if (state.countedResult) return;
  state.countedResult = true;
  saveTryCount(state.tryCount + 1);
}

function showAppModal() {
  appModal.classList.remove("hidden");
  shootButton.disabled = true;
}

function hideAppModal() {
  if (state.tryCount >= FREE_TRY_LIMIT) return;
  appModal.classList.add("hidden");
  updateShootButton();
}

function shouldShowTutorial() {
  return localStorage.getItem(TUTORIAL_KEY) !== "1" && state.tryCount < FREE_TRY_LIMIT;
}

function showTutorial() {
  if (!tutorialLayer || !tutorialText || !tutorialNext) return;
  state.tutorialOpen = true;
  state.tutorialIndex = 0;
  tutorialLayer.classList.remove("hidden");
  renderTutorialLine();
  updateShootButton();
}

function renderTutorialLine() {
  tutorialText.textContent = TUTORIAL_LINES[state.tutorialIndex];
  tutorialNext.textContent = state.tutorialIndex === TUTORIAL_LINES.length - 1 ? "시작" : "다음";
}

function advanceTutorial() {
  if (!state.tutorialOpen) return;
  if (state.tutorialIndex < TUTORIAL_LINES.length - 1) {
    state.tutorialIndex += 1;
    renderTutorialLine();
    return;
  }

  localStorage.setItem(TUTORIAL_KEY, "1");
  state.tutorialOpen = false;
  tutorialLayer.classList.add("hidden");
  updateShootButton();
}

function getTryCount() {
  const saved = Number(localStorage.getItem(TRY_COUNT_KEY) || 0);
  return Number.isFinite(saved) ? Math.max(0, Math.floor(saved)) : 0;
}

function saveTryCount(value) {
  state.tryCount = Math.max(0, Math.floor(value));
  localStorage.setItem(TRY_COUNT_KEY, String(state.tryCount));
}

function sanitizeName(name) {
  return (name || "날씨돌").trim().replace(/\s+/g, " ").slice(0, 10) || "날씨돌";
}

function getBestTarget(score) {
  if (state.best <= score) return 0;
  return state.best - score;
}

async function showRankModal(score) {
  const previousBest = state.runBestTarget;
  const isRecord = score > previousBest;
  const bestScore = Math.max(score, state.best);
  rankTitle.textContent = isRecord ? "신기록 달성!" : "도전 종료";
  rankCopy.textContent = isRecord
    ? `${score}골! 내 최고 기록을 새로 세웠습니다.`
    : `${score}골. 내 최고 기록은 ${bestScore}골입니다.`;
  rankList.innerHTML = `
    <div class="record-card"><span>이번 기록</span><strong>${score}골</strong></div>
    <div class="record-card best"><span>내 최고 기록</span><strong>${bestScore}골</strong></div>
  `;
  hideSharePreview();
  document.querySelector(".rank-panel").classList.remove("saved-player");
  rankSkip.textContent = "다시";
  rankModal.classList.remove("hidden");
}

function closeRankModal(shouldSave) {
  void closeRankModalAsync(shouldSave);
}

async function closeRankModalAsync(shouldSave) {
  const recordScore = Math.max(state.finalScore, state.best);
  saveDeviceRecord(state.playerName, recordScore);
  if (state.tryCount >= FREE_TRY_LIMIT) {
    rankModal.classList.add("hidden");
    showAppModal();
    return;
  }
  rankModal.classList.add("hidden");
  state.score = 0;
  state.finalScore = 0;
  state.countedResult = false;
  resetChallenge();
}

function getShareScore() {
  return Math.max(state.finalScore, state.score, state.best);
}

function getShareMessage(score = getShareScore()) {
  return `나는 ${score}골 넣었어. 너도 할 수 있겠어?`;
}

function showSharePreview() {
  const score = getShareScore();
  shareHeadline.textContent = `나는 ${score}골 넣었어`;
  shareText.textContent = "너도 할 수 있겠어?";
  document.querySelector(".rank-panel").classList.add("sharing");
  shareScoreButton.classList.add("feedback");
  sharePreview.classList.remove("hidden");
}

function hideSharePreview() {
  document.querySelector(".rank-panel").classList.remove("sharing");
  shareScoreButton.classList.remove("feedback");
  sharePreview.classList.add("hidden");
}

async function shareScore() {
  const score = getShareScore();
  const baseUrl = location.href.split("?")[0];
  const shareUrl = `${baseUrl}?score=${encodeURIComponent(score)}`;
  const text = `친구가 메세지를 보냈어요\n${getShareMessage(score)}`;
  const copyText = `${text}\n${shareUrl}`;
  const shareData = {
    title: "친구가 메세지를 보냈어요",
    text,
    url: shareUrl,
  };

  try {
    if (navigator.share) {
      await navigator.share(shareData);
      shareScoreButton.textContent = "완료";
      shareScoreButton.classList.add("feedback");
    } else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(copyText);
      shareScoreButton.textContent = "복사됨";
      shareScoreButton.classList.add("feedback");
    } else {
      fallbackCopy(copyText);
      shareScoreButton.textContent = "복사됨";
      shareScoreButton.classList.add("feedback");
    }
  } catch (error) {
    shareScoreButton.textContent = "공유";
  }

  setTimeout(() => {
    shareScoreButton.textContent = "공유";
    if (sharePreview.classList.contains("hidden")) {
      shareScoreButton.classList.remove("feedback");
    }
  }, 1200);
}

function fallbackCopy(text) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

function frame(time) {
  const dt = Math.min(0.033, (time - state.lastTime) / 1000 || 0);
  state.lastTime = time;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

function pointerDown(event) {
  event.preventDefault();
  if (shootButton.disabled) return;
  shootButton.setPointerCapture?.(event.pointerId);
  startHold();
}

function pointerUp(event) {
  event.preventDefault();
  shootButton.releasePointerCapture?.(event.pointerId);
  releaseHold();
}

shootButton.addEventListener("pointerdown", pointerDown, { passive: false });
shootButton.addEventListener("pointerup", pointerUp, { passive: false });
shootButton.addEventListener("pointercancel", pointerUp, { passive: false });
shootButton.addEventListener("lostpointercapture", () => {
  if (pressed) releaseHold();
});
window.addEventListener("pointerup", pointerUp, { passive: false });
window.addEventListener("pointercancel", pointerUp, { passive: false });
window.addEventListener("blur", () => {
  if (pressed) {
    shootButton.classList.remove("is-pressed");
    releaseHold();
  }
});

rankForm.addEventListener("submit", (event) => event.preventDefault());

rankSkip.addEventListener("click", () => {
  closeRankModal(false);
});

shareScoreButton.addEventListener("click", async () => {
  showSharePreview();
});

shareConfirm.addEventListener("click", async () => {
  await shareScore();
});

shareClose.addEventListener("click", () => {
  hideSharePreview();
});

tutorialNext?.addEventListener("click", () => {
  advanceTutorial();
});

resetChallenge();
if (state.tryCount >= FREE_TRY_LIMIT) showAppModal();
else if (shouldShowTutorial()) showTutorial();
requestAnimationFrame(frame);

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function quadPoint(a, b, c, t) {
  const ab = { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
  const bc = { x: lerp(b.x, c.x, t), y: lerp(b.y, c.y, t) };
  return { x: lerp(ab.x, bc.x, t), y: lerp(ab.y, bc.y, t) };
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function rushProgress(t) {
  return easeInExpo(clamp((t - 0.3) / 0.7, 0, 1));
}

function easeInExpo(t) {
  return t === 0 ? 0 : Math.pow(2, 10 * t - 10);
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function line(x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function roundRect(x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
