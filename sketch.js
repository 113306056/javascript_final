// 政在施工中。參數、文字與素材清單都在 config.js。

const INK = "#3c281e";
const NAVY = "#22304f";
const CREAM = "#fff8eb";
const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
// 一般說明文字（封面說明、結算、提示）用的字體：public/assets/fonts/jf-jinxuan-regular.otf
// 對話框、標題、時鐘等像素風格的文字仍用 FONT
const BODY_FONT = `"jf-jinxuan", ${FONT}`;
const STAGE_LENGTH = ROUTE_LENGTH / STAGES.length;

// ======================= 狀態 =======================
let scene = "TITLE"; // "TITLE" | "INTRO" | "PLAYING" | "ENDING" | "EGG" | "SUMMARY"
let menuOpen = false;
let ending = null; // ENDINGS 的 key
let endingTimer = 0;

let progress = 0; // 路線進度（px）
let elapsed = 0; // 上課倒數已經過的秒數
let straws = 0;
let stats = { fence: 0, bubble: 0, ped: 0 };
let stallTimer = 0;
let invincibleTimer = 0;
let noiseTimer = 0;
let bannerTimer = 0;
let walkTime = 0; // 走路晃動用，停頓時不增加
let hitFxTimer = 0; // 頭上「！」
let strawShakeTimer = 0;
let fadeTimer = 0; // 換段轉場
let lastStep = 0; // 上一次腳步聲的步數
let lastSecond = 0; // 最後 10 秒滴答聲用
let bonusTimer = 0; // 「+5 秒」提示
let record = null; // 本局結束時的紀錄比較結果
let vignette = null;

let obstacles = [];
let nextAt = {}; // 各種障礙物下一次生成的路線進度
let nextPedKind = null; // 抽中的行人種類保留到放得下為止，維持兩種行人的比例
let pendingPair = null; // S 形繞路的第二座圍籬：{ at, gapOnLeft }

const player = { x: 0, img: null }; // x 為中心
const imgs = { ui: {}, straws: [], bg: [], ped: { stop: [], block: [] }, fence: {}, player: null };
const failedAssets = [];

// ======================= 載入 =======================
function loadAsset(path) {
  const fail = () => {
    failedAssets.push(path);
    console.warn("圖片載入失敗：", path);
  };
  if (location.protocol === "file:") return loadImageFromFile(path, fail);
  return loadImage(`${ASSET_ROOT}${path}?v=${ASSET_VERSION}`, undefined, fail); // 換圖後改 ASSET_VERSION，避免瀏覽器用舊圖
}

// 直接點開 index.html（file://）時，瀏覽器會擋下 loadImage 使用的 fetch，
// 改用 <img> 載入再畫進 p5.Image，讓不開本機伺服器也能玩。
function loadImageFromFile(path, fail) {
  const pImg = new p5.Image(1, 1);
  const inst = p5.instance;
  inst._incrementPreload();
  const el = new Image();
  el.onload = () => {
    pImg.width = pImg.canvas.width = el.width;
    pImg.height = pImg.canvas.height = el.height;
    pImg.drawingContext.drawImage(el, 0, 0);
    pImg.modified = true;
    inst._decrementPreload();
  };
  el.onerror = () => {
    fail();
    inst._decrementPreload();
  };
  el.src = ASSET_ROOT + path;
  return pImg;
}

// 說明字體：用 FontFace 載入，載完才開始遊戲（失敗就用系統字體）
function loadBodyFont() {
  if (!window.FontFace) return;
  const inst = p5.instance;
  inst._incrementPreload();
  new FontFace("jf-jinxuan", `url(${ASSET_ROOT}fonts/jf-jinxuan-regular.otf)`).load()
    .then((font) => document.fonts.add(font))
    .catch(() => console.warn("字體載入失敗，改用系統字體"))
    .finally(() => inst._decrementPreload());
}

function preload() {
  loadBodyFont();
  imgs.title = loadAsset("screens/title.png");
  imgs.result = loadAsset("screens/result_bg.png");
  imgs.player = loadAsset(PLAYER_FILE);
  imgs.bg = STAGES.map((s) => loadAsset(s.bg));
  for (let i = 0; i <= MAX_STRAWS; i++) imgs.straws.push(loadAsset(`ui/straw_${i}.png`));
  for (const key in UI_FILES) imgs.ui[key] = loadAsset(UI_FILES[key]);
  for (const kind in PED_FILES) imgs.ped[kind] = PED_FILES[kind].map(loadAsset);
  for (const set in FENCE_SETS) {
    imgs.fence[set] = {};
    for (const part of ["left", "mid", "right"]) {
      imgs.fence[set][part] = loadAsset(`fence/fence_${set}_${part}.png`);
    }
  }
  preloadExtras(); // bonus.js：彩蛋與結局動畫用的人物
}

function setup() {
  createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
  noSmooth(); // 保持像素圖邊緣銳利
  vignette = createVignette();
  previewEnding(); // 網址加 ?ending=late 可直接預覽結局
}

// 預覽結局（開發用）：index.html?ending=calm|curt|annoyed|late|collapsed，可加 &straws=0~5
// 例：http://localhost:8000/?ending=late&straws=3
function previewEnding() {
  const params = new URLSearchParams(location.search);
  const key = params.get("ending");
  if (!key || !ENDINGS[key]) return;
  resetGame();
  const n = parseInt(params.get("straws"), 10);
  straws = Number.isNaN(n) ? { calm: 0, curt: 2, annoyed: 4, late: 2, collapsed: MAX_STRAWS }[key] : constrain(n, 0, MAX_STRAWS);
  progress = key === "late" || key === "collapsed" ? STAGE_LENGTH * 1.5 : ROUTE_LENGTH;
  const saved = localStorage.getItem(RECORD_KEY); // 預覽不算成績：還原原本的最佳紀錄
  finish(key);
  if (saved === null) localStorage.removeItem(RECORD_KEY);
  else localStorage.setItem(RECORD_KEY, saved);
  record = { best: loadRecord(), newTime: false, newStraws: false };
}

// 四周暗角：只畫一次，之後每個影格直接貼上
function createVignette() {
  const g = createGraphics(CANVAS_WIDTH, CANVAS_HEIGHT);
  const ctx = g.drawingContext;
  const cx = CANVAS_WIDTH / 2;
  const cy = CANVAS_HEIGHT / 2;
  const grad = ctx.createRadialGradient(cx, cy, CANVAS_HEIGHT * 0.35, cx, cy, CANVAS_WIDTH * 0.62);
  grad.addColorStop(0, "rgba(20, 15, 30, 0)");
  grad.addColorStop(1, `rgba(20, 15, 30, ${VIGNETTE_STRENGTH})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  return g;
}

// ======================= 路線 =======================
function stageIndex(p) {
  return constrain(Math.floor(p / STAGE_LENGTH), 0, STAGES.length - 1);
}

function scrollSpeed() {
  return lerp(SCROLL_SPEED_START, SCROLL_SPEED_MAX, Math.min(1, progress / ROUTE_LENGTH));
}

function resetGame() {
  progress = elapsed = straws = 0;
  stats = { fence: 0, bubble: 0, ped: 0 };
  stallTimer = invincibleTimer = noiseTimer = walkTime = 0;
  hitFxTimer = strawShakeTimer = bonusTimer = lastStep = 0;
  fadeTimer = STAGE_FADE_TIME;
  lastSecond = TIME_LIMIT;
  record = null;
  bannerTimer = STAGE_BANNER_TIME;
  obstacles = [];
  nextAt = { ped: 150, fence: TUTORIAL_LENGTH, bubble: null, phones: null };
  headphoneTimer = tinnitus = 0;
  Sound.setMuffled(0);
  resetPressure(); // stress.js
  dashCharge = dashTimer = slowTimer = 0;
  wasInNoise = false;
  pendingPair = nextPedKind = null;
  ending = null;
  eggResult = null;
  menuOpen = false;
  player.x = CANVAS_WIDTH / 2;
  player.img = imgs.player;
  scene = "PLAYING";
}

// ======================= 障礙物 =======================
// 座標：x 為中心、y 為可見範圍的上緣
class Obstacle {
  constructor(type, x, h) {
    this.type = type; // "fence" | "bubble" | "ped"
    this.x = x;
    this.h = h;
    this.y = -10 - h;
    this.touched = false; // 碰過就不再計算稻草
  }
  get bottom() { return this.y + this.h; }
  update() {}
}

class Fence extends Obstacle {
  constructor(lane, gapLeft, gapWidth) {
    const set = random(Object.keys(FENCE_SETS));
    super("fence", gapLeft + gapWidth / 2, FENCE_SETS[set].h);
    this.set = set;
    this.gapLeft = gapLeft;
    this.gapRight = gapLeft + gapWidth;
    this.pieces = [];
    this.buildSide("left", this.gapLeft, this.gapLeft - lane[0]);
    this.buildSide("right", this.gapRight, lane[1] - this.gapRight);
  }
  // 從缺口往外拼：若干 mid，最外側放端片
  buildSide(end, edge, span) {
    if (span <= 0) return;
    const art = imgs.fence[this.set];
    const dir = end === "left" ? -1 : 1;
    const add = (part) => {
      const w = art[part].width;
      this.pieces.push({ part, x: dir < 0 ? edge - w : edge });
      edge += dir * w;
      span -= w;
    };
    while (span > art[end].width) add("mid");
    add(end);
  }
  draw() {
    const { top } = FENCE_SETS[this.set];
    for (const p of this.pieces) image(imgs.fence[this.set][p.part], Math.round(p.x), Math.round(this.y) - top[p.part]);
  }
}

class Bubble extends Obstacle {
  constructor(x) {
    super("bubble", x, BUBBLE_RADIUS_MAX * 2);
    this.w = BUBBLE_RADIUS_MAX * 2;
    this.age = random(BUBBLE_PULSE_PERIOD);
    setupNoiseSource(this); // noise.js：中心的電鑽或講電話的人
  }
  get radius() {
    const t = (1 - Math.cos((this.age / BUBBLE_PULSE_PERIOD) * TWO_PI)) / 2;
    return lerp(BUBBLE_RADIUS_MIN, BUBBLE_RADIUS_MAX, t);
  }
  update(dt) {
    this.age += dt;
    updateNoiseSource(this);
  }
  hits(box) {
    const cy = this.y + this.h / 2;
    return dist(this.x, cy, constrain(this.x, box.left, box.right), constrain(cy, box.top, box.bottom)) < this.radius;
  }
  draw() { drawNoiseBubble(this); }
}

class Pedestrian extends Obstacle {
  constructor(kind, img, x) {
    super("ped", x, img.height);
    this.kind = kind; // "stop" | "block"
    this.img = img;
    this.w = img.width;
    this.vx = 0;
    this.age = random(BOB_PERIOD);
    this.chat = kind === "stop" && random() < CHAT_CHANCE ? random(PED_CHATTER) : null;
  }
  update(dt) {
    if (this.kind !== "block") return;
    this.age += dt;
    if (this.y > PLAYER_Y) return; // 已經走過角色就不再靠近
    const f = dt * 60;
    const gap = player.x - this.x;
    this.vx = constrain(this.vx + Math.sign(gap) * PED_ATTRACT_FORCE * f, -PED_MAX_SPEED, PED_MAX_SPEED);
    this.x += this.vx * f;
  }
  hits(box) {
    const half = this.w / 2 - HITBOX_INSET;
    return this.x - half < box.right && this.x + half > box.left
      && this.y + HITBOX_INSET < box.bottom && this.bottom - HITBOX_INSET > box.top;
  }
  draw() {
    const x = Math.round(this.x - this.w / 2);
    const y = Math.round(this.y);
    if (this.kind === "block") drawWalker(this.img, x, y, this.age, PED_LEG_HEIGHT);
    else image(this.img, x, y);
  }
  // 對話泡泡另外畫在最上層，才不會被其他人擋住
  drawChat() {
    if (!this.chat || this.y < 110 || this.y > 430) return;
    chatBubble(this.chat, this.x, this.y - 6);
  }
}

function bobOffset(t) {
  return Math.sin((t / BOB_PERIOD) * TWO_PI) * BOB_AMPLITUDE;
}

// ======================= 生成 =======================
// 障礙物抵達角色高度時的道路範圍。
// 換段前後刻意多留 100px 沿用前一段較窄的道路，避免缺口落在角色還到不了的地方
function spawnLane() {
  return STAGES[stageIndex(progress + PLAYER_Y - 100)].lane;
}

// 放入 candidate 後，是否仍有足夠寬的通路
function leavesPath(candidate, lane) {
  const isBlock = (o) => o.kind === "block";
  const group = [candidate];
  let bottom = candidate.bottom;
  for (const o of [...obstacles].sort((a, b) => a.y - b.y)) {
    const gap = o.y - bottom;
    if (o.type === "fence" && o.y - candidate.bottom < FENCE_CLEARANCE) return false;
    if (gap >= ROW_GAP) break;
    group.push(o);
    bottom = Math.max(bottom, o.bottom);
  }
  if (group.length > 1 && group.some(isBlock)) return false; // 會橫移的人獨占一排

  let free = lane[0];
  for (const o of group.sort((a, b) => a.x - a.w / 2 - (b.x - b.w / 2))) {
    if (o.x - o.w / 2 - free >= PATH_MIN_WIDTH) return true;
    free = Math.max(free, o.x + o.w / 2);
  }
  return lane[1] - free >= PATH_MIN_WIDTH;
}

// 隨機找一個不會封路的位置；找不到就回傳 false，稍後再試
function tryPlace(make, width, lane) {
  for (let i = 0; i < 10; i++) {
    const o = make(random(lane[0] + width / 2, lane[1] - width / 2));
    if (leavesPath(o, lane)) {
      obstacles.push(o);
      return true;
    }
  }
  return false;
}

function trySpawnFence(gapOnLeft) {
  const clear = obstacles.every((o) => o.y >= -10 + (o.type === "fence" ? FENCE_PAIR_SPACING : FENCE_CLEARANCE));
  if (!clear) return false;
  const lane = spawnLane();
  const gapWidth = random(FENCE_GAP_MIN, FENCE_GAP_MAX);
  const min = lane[0];
  const max = lane[1] - gapWidth;
  const mid = (min + max) / 2;
  let left = random(min, max);
  if (gapOnLeft === true) left = random(min, lerp(min, mid, 0.5));
  if (gapOnLeft === false) left = random(lerp(mid, max, 0.5), max);
  // 離道路邊緣太近就貼齊，避免出現走不過去的小縫
  if (left - min < 30) left = min;
  if (max - left < 30) left = max;
  obstacles.push(new Fence(lane, Math.round(left), Math.round(gapWidth)));
  return true;
}

function trySpawn(type, stage) {
  if (type === "fence") return trySpawnFence();
  const lane = spawnLane();
  if (type === "bubble") return tryPlace((x) => new Bubble(x), BUBBLE_RADIUS_MAX * 2, lane);
  if (type === "phones") return tryPlace((x) => new Headphones(x), 44, lane);
  nextPedKind ??= random() < stage.blockRatio ? "block" : "stop";
  const kind = nextPedKind;
  const img = random(imgs.ped[kind]);
  const placed = tryPlace((x) => new Pedestrian(kind, img, x), img.width, lane);
  if (placed) nextPedKind = null;
  return placed;
}

function updateSpawns() {
  const index = stageIndex(progress);
  const stage = STAGES[index];

  if (pendingPair) {
    // 兩座圍籬之間保持淨空
    if (progress >= pendingPair.at && trySpawnFence(pendingPair.gapOnLeft)) pendingPair = null;
    return;
  }
  for (const type of ["fence", "bubble", "ped", "phones"]) {
    const interval = stage.interval[type];
    if (interval == null) continue;
    if (nextAt[type] === null) nextAt[type] = progress + random(interval * 0.5);
    if (progress < nextAt[type]) continue;
    if (!trySpawn(type, stage)) {
      if (type === "fence") return; // 圍籬需要淨空，先不放別的
      continue;
    }
    // 因淨空而延後時，從原訂位置起算，讓平均密度接近設定值
    nextAt[type] = Math.max(nextAt[type], progress - interval) + interval * random(1 - SPAWN_JITTER, 1 + SPAWN_JITTER);
    if (type === "fence" && index === 2 && random() < FENCE_PAIR_CHANCE) {
      const first = obstacles[obstacles.length - 1];
      const [l, r] = spawnLane();
      pendingPair = { at: progress + FENCE_PAIR_SPACING, gapOnLeft: first.x > (l + r) / 2 };
      return;
    }
  }
}

// ======================= 衝刺 =======================
let slowTimer = 0; // 撞到後腳步變慢還剩幾秒
let wasInNoise = false; // 上一格是否在噪音泡泡裡

// 前進速度倍率：衝刺加快；背的稻草、剛撞到、噪音裡都會變慢
function paceMult() {
  let m = dashTimer > 0 ? DASH_MULT : 1;
  m *= Math.max(0.5, 1 - STRAW_WEIGHT * straws);
  if (slowTimer > 0) m *= HIT_SLOW;
  if (wasInNoise && headphoneTimer <= 0) m *= NOISE_SLOW;
  return m;
}

let dashCharge = 0; // 已經按住 ↑ 幾秒
let dashTimer = 0; // 衝刺還剩幾秒

function updateDash(dt, stalled) {
  dashTimer = Math.max(0, dashTimer - dt);
  const holding = keyIsDown(UP_ARROW) || keyIsDown(87);
  if (!holding || stalled || dashTimer > 0) {
    dashCharge = 0;
    return;
  }
  dashCharge += dt;
  if (dashCharge >= DASH_HOLD) {
    dashCharge = 0;
    dashTimer = DASH_TIME;
    Sound.dash();
  }
}

// 集氣圈（腳邊）與衝刺時身後的像素速度線
function drawDash(x, y) {
  const img = player.img;
  if (dashCharge > 0.15) {
    const p = dashCharge / DASH_HOLD;
    const cx = player.x;
    const cy = y + img.height + 6;
    push();
    noFill();
    stroke(20, 25, 40, 120);
    strokeWeight(5);
    arc(cx, cy, 44, 16, 0, TWO_PI);
    stroke(p >= 0.99 ? "#ffe08a" : "#f28c28");
    strokeWeight(5);
    arc(cx, cy, 44, 16, -HALF_PI, -HALF_PI + TWO_PI * p);
    pop();
  }
  if (dashTimer > 0) {
    push();
    noStroke();
    fill(255, 248, 235, 220 * (dashTimer / DASH_TIME));
    for (let i = 0; i < 4; i++) {
      const lx = Math.round(x + 4 + i * 10);
      const ly = Math.round(y + img.height + 4 + ((millis() / 4 + i * 23) % 40));
      rect(lx, ly, 4, 20);
    }
    pop();
  }
}

// ======================= 遊戲更新 =======================
function playerBox() {
  const w = player.img.width / 2;
  const h = player.img.height / 2;
  return { left: player.x - w, right: player.x + w, top: PLAYER_Y - h, bottom: PLAYER_Y + h };
}

// 差一點點就對準時視為已進入缺口，clampPlayer 會把角色帶進去
function inGap(fence, box) {
  return box.left >= fence.gapLeft - FENCE_SLIP && box.right <= fence.gapRight + FENCE_SLIP;
}

// 道路邊界；身處圍籬之間時，只能待在缺口內
function clampPlayer() {
  const half = player.img.width / 2;
  let [min, max] = STAGES[stageIndex(progress)].lane;
  const box = playerBox();
  for (const o of obstacles) {
    if (o.type === "fence" && o.bottom > box.top && o.y < box.bottom) {
      min = Math.max(min, o.gapLeft);
      max = Math.min(max, o.gapRight);
    }
  }
  player.x = constrain(player.x, min + half, max - half);
}

// 第一次碰到某個障礙物；無敵時間內碰到的也標記，之後不再計算
function touch(o) {
  if (o.touched) return;
  o.touched = true;
  if (invincibleTimer > 0) return;
  straws += 1;
  stats[o.type] += 1;
  stallTimer = HIT_STALL;
  slowTimer = HIT_STALL + HIT_SLOW_TIME;
  invincibleTimer = INVINCIBLE_TIME;
  hitFxTimer = HIT_FX_TIME;
  strawShakeTimer = STRAW_SHAKE_TIME;
  say(o.type); // 內心獨白
  if (o.type === "bubble") {
    noiseTimer = NOISE_DURATION;
    Sound.noise();
  } else if (o.type === "fence") Sound.bump();
  else Sound.push();
}

function movePlayer(f) {
  // 觸控：按住畫面左半邊往左、右半邊往右（上方 HUD 區域不算）
  const held = touches.filter((t) => t.y > 110);
  const left = keyIsDown(LEFT_ARROW) || keyIsDown(65) || held.some((t) => t.x < CANVAS_WIDTH / 2);
  const right = keyIsDown(RIGHT_ARROW) || keyIsDown(68) || held.some((t) => t.x >= CANVAS_WIDTH / 2);
  const dir = (right ? 1 : 0) - (left ? 1 : 0);
  if (dir === 0) return;
  player.x += dir * PLAYER_SPEED * f;
  if (noiseTimer > 0) player.x += random(-INPUT_JITTER, INPUT_JITTER) * f;
}

// 捲動一個影格，遇到圍籬會停在它前面
function scrollWorld(f) {
  let dy = scrollSpeed() * f * paceMult(); // 衝刺加快；稻草、撞到、噪音會變慢
  const box = playerBox();
  for (const o of obstacles) {
    if (o.type !== "fence" || o.bottom > box.top || inGap(o, box)) continue;
    const room = box.top - o.bottom;
    if (room <= dy) {
      dy = room;
      touch(o);
    }
  }
  for (const o of obstacles) o.y += dy;
  const before = stageIndex(progress);
  progress += dy;
  if (stageIndex(progress) !== before) {
    bannerTimer = STAGE_BANNER_TIME;
    fadeTimer = STAGE_FADE_TIME;
    elapsed = Math.max(0, elapsed - STAGE_TIME_BONUS);
    if (STAGE_TIME_BONUS > 0) {
      bonusTimer = STAGE_BANNER_TIME;
      Sound.bonus();
    }
  }
  return dy;
}

function updateGame(dt) {
  const f = dt * 60;
  elapsed += dt;
  const stalled = stallTimer > 0;
  stallTimer = Math.max(0, stallTimer - dt);
  invincibleTimer = Math.max(0, invincibleTimer - dt);
  noiseTimer = Math.max(0, noiseTimer - dt);
  bannerTimer = Math.max(0, bannerTimer - dt);
  hitFxTimer = Math.max(0, hitFxTimer - dt);
  strawShakeTimer = Math.max(0, strawShakeTimer - dt);
  fadeTimer = Math.max(0, fadeTimer - dt);
  bonusTimer = Math.max(0, bonusTimer - dt);
  slowTimer = Math.max(0, slowTimer - dt);
  headphoneTimer = Math.max(0, headphoneTimer - dt);
  updateDash(dt, stalled);

  const secondsLeft = Math.ceil(TIME_LIMIT - elapsed);
  if (secondsLeft < lastSecond && secondsLeft <= HURRY_TIME && secondsLeft > 0) Sound.tick();
  lastSecond = secondsLeft;

  for (const o of obstacles) o.update(dt);
  let blocked = false;
  let sidestep = 0;
  if (!stalled) {
    const x0 = player.x;
    movePlayer(f);
    clampPlayer();
    const dy = scrollWorld(f);
    blocked = dy < scrollSpeed() * f * paceMult() * 0.5; // 被圍籬擋住
    sidestep = Math.abs(player.x - x0);
    if (dy > 0.01 || Math.abs(player.x - x0) > 0.01) walkTime += dt; // 被圍籬擋住又沒左右移動時，原地站著
    const steps = Math.floor(walkTime / STEP_TIME);
    if (steps !== lastStep) Sound.step();
    lastStep = steps;
    updateSpawns();
  }

  let inNoise = false;
  for (const o of obstacles) {
    if (o.type === "fence" || o.touched && o.type === "phones" || !o.hits(playerBox())) continue;
    if (o.type === "phones") {
      collectHeadphones(o);
      pressure.phones++;
      monologueCd = 0;
      say("phones");
      continue;
    }
    if (o.type === "bubble") {
      if (headphoneTimer > 0) continue; // 戴著耳機：噪音變音樂，不受干擾
      inNoise = true;
    }
    touch(o);
    if (o.type === "ped") player.x += (player.x < o.x ? -1 : 1) * PED_PUSH_SPEED * f;
  }
  clampPlayer();
  wasInNoise = inNoise;
  updateTinnitus(dt, inNoise);
  updatePressure(dt, { stopped: stalled || blocked, blocked, sidestep, inNoise });
  obstacles = obstacles.filter((o) => o.y < CANVAS_HEIGHT + 20);

  // 判定順序：壓垮 > 遲到 > 準時抵達
  if (straws >= MAX_STRAWS) finish("collapsed");
  else if (elapsed >= TIME_LIMIT) finish("late");
  else if (progress >= ROUTE_LENGTH) finish(straws <= 1 ? "calm" : straws <= 3 ? "curt" : "annoyed");
}

function finish(key) {
  Sound.stopClip();
  tinnitus = 0;
  Sound.setMuffled(0);
  ending = key;
  endingTimer = 0;
  scene = "ENDING";
  if (key === "collapsed") Sound.collapse();
  else if (key === "late") Sound.bell();
  else Sound.arrive();
  record = saveRecord(key);
}

// 最佳紀錄存在瀏覽器（localStorage）：準時抵達時剩最多時間、最少稻草
function loadRecord() {
  try {
    return JSON.parse(localStorage.getItem(RECORD_KEY)) || {};
  } catch {
    return {};
  }
}

function saveRecord(key) {
  const best = loadRecord();
  const result = { best, newTime: false, newStraws: false };
  if (key === "late" || key === "collapsed") return result;
  const left = Math.max(0, Math.ceil(TIME_LIMIT - elapsed));
  if (best.timeLeft === undefined || left > best.timeLeft) {
    best.timeLeft = left;
    result.newTime = true;
  }
  if (best.straws === undefined || straws < best.straws) {
    best.straws = straws;
    result.newStraws = true;
  }
  try {
    localStorage.setItem(RECORD_KEY, JSON.stringify(best));
  } catch {
    // 無痕模式等無法儲存時就不記錄
  }
  return result;
}

function formatTime(sec) {
  return `${nf(Math.floor(sec / 60), 2)}:${nf(sec % 60, 2)}`;
}

// ======================= 繪圖小工具 =======================
// 直接設定 canvas 字型：p5 的 textFont 會把整串名稱加引號，無法指定備用字型
function label(str, x, y, size, col, { bold = false, outline = null, body = false } = {}) {
  const ctx = drawingContext;
  ctx.save();
  // 說明字體只有一種粗細，不加粗，略放大一點比較好讀
  ctx.font = body ? `normal ${Math.round(size * 1.08)}px ${BODY_FONT}` : `${bold ? "bold" : "normal"} ${size}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = col;
  ctx.fillText(str, x, y);
  ctx.restore();
}

function inRect(r, x = mouseX, y = mouseY) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

// ======================= 畫面 =======================
function drawTitle() {
  image(imgs.title, 0, 0);
  image(imgs.ui.titleBanner, 470, 24);
  label("政在施工中", 640, 112, 32, INK, { bold: true });
  drawInfoButton(); // stress.js：右上角「i」，點了才打開遊戲說明
  const style = { bold: true, outline: NAVY };
  label("今天也要準時到教室", 640, 586, 26, CREAM, { ...style, body: true });
  label("左右鍵／A D 移動，長按上鍵／W 2 秒衝刺（手機：按住畫面左右半邊）　M：聲音", 640, 630, 18, CREAM, { ...style, body: true });
  label("按空白鍵或點一下畫面開始", 640, 676, 24, "#ffe08a", { ...style, body: true });
  if (failedAssets.length) {
    label(`有 ${failedAssets.length} 張圖片載入失敗，請看 Console`, 640, 14, 14, CREAM, { outline: "#a02020" });
  }
  if (howOpen) drawHowToOverlay();
}

function drawWorld() {
  push();
  if (noiseTimer > 0 && !menuOpen) {
    translate(random(-SHAKE_AMPLITUDE, SHAKE_AMPLITUDE), random(-SHAKE_AMPLITUDE, SHAKE_AMPLITUDE));
  } else if (tinnitus > 0 && !menuOpen) {
    const a = TINNITUS_SHAKE * tinnitus;
    translate(random(-a, a), random(-a, a));
  }
  const index = stageIndex(progress);
  const bg = imgs.bg[index];
  drawBg(bg, CANVAS_HEIGHT - bgHeight(bg) + progress - index * STAGE_LENGTH);

  // 依腳底位置由遠到近繪製
  const feet = PLAYER_Y + player.img.height / 2;
  const sorted = [...obstacles].sort((a, b) => a.bottom - b.bottom);
  for (const o of sorted) if (o.bottom <= feet) drawFaded(o);
  drawPlayer();
  drawPlayerHeadphones();
  for (const o of sorted) if (o.bottom > feet) drawFaded(o);
  for (const o of sorted) if (o.drawChat) o.drawChat();
  drawHitFx();
  drawMonologue(); // stress.js：頭上的碎念
  pop();

  image(vignette, 0, 0);
  drawTinnitus(); // noise.js：站在泡泡裡時畫面四周模糊
  if (fadeTimer > 0) {
    push();
    noStroke();
    fill(20, 25, 40, 255 * (fadeTimer / STAGE_FADE_TIME));
    rect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    pop();
  }
}

// 障礙物從畫面上方淡入，避免突然出現在時鐘後面
function drawFaded(o) {
  const a = constrain((o.bottom - FADE_IN_TOP) / FADE_IN_RANGE, 0, 1);
  if (a <= 0) return;
  drawingContext.globalAlpha = a;
  o.draw();
  drawingContext.globalAlpha = 1;
}

let lastWalkTime = 0;
let standingFrames = 0;
function isWalking() {
  if (walkTime !== lastWalkTime) standingFrames = 0;
  else standingFrames++;
  lastWalkTime = walkTime;
  return standingFrames < 2;
}

function drawPlayer() {
  if (invincibleTimer > 0 && Math.floor(invincibleTimer * 10) % 2 === 1) return; // 閃爍
  const img = player.img;
  const box = playerBox();
  const x = Math.round(box.left);
  const y = Math.round(box.top);
  if (stallTimer > 0 || !isWalking()) image(img, x, y); // 被撞停頓或被擋住時站著不動
  else drawWalker(img, x, y, walkTime, LEG_HEIGHT);
  drawCarriedStraws(player.x, y, Math.min(straws, MAX_STRAWS)); // 稻草背在背上
  drawDash(x, y);
}

// 走路：身體上下晃動、左右微擺，腳每一步左右交替（把腳的部分水平翻轉）
function drawWalker(img, x, y, t, legH) {
  const step = Math.floor(t / STEP_TIME) % 2;
  const bob = Math.round(Math.abs(Math.sin((t / STEP_TIME) * PI)) * -BOB_AMPLITUDE);
  const sway = step ? 1 : -1;
  const bodyH = img.height - legH;
  if (step) {
    // 只翻轉腳的那一段（以腳自己的中心翻），兩側其他東西（例如傘柄）不動，
    // 否則像撐傘的人這種腳不在圖片正中間的圖，翻過去腳會跑到身體旁邊
    const { l, r } = legSpan(img);
    const w = r - l;
    if (l > 0) image(img, x, y + bodyH, l, legH, 0, bodyH, l, legH);
    if (r < img.width) image(img, x + r, y + bodyH, img.width - r, legH, r, bodyH, img.width - r, legH);
    push();
    translate(x + r, y + bodyH);
    scale(-1, 1);
    image(img, 0, 0, w, legH, l, bodyH, w, legH);
    pop();
  } else {
    image(img, x, y + bodyH, img.width, legH, 0, bodyH, img.width, legH);
  }
  image(img, x + sway, y + bob, img.width, bodyH, 0, 0, img.width, bodyH);
}

// 腳的左右範圍：看圖片最下面幾列不透明的像素，算一次就記住
const legSpans = new WeakMap();
function legSpan(img) {
  if (legSpans.has(img)) return legSpans.get(img);
  let l = img.width;
  let r = 0;
  try {
    img.loadPixels();
    const d = img.pixelDensity ? img.pixelDensity() : 1;
    const W = img.width * d;
    for (let y = (img.height - 4) * d; y < img.height * d; y++) {
      for (let x = 0; x < W; x++) {
        if (img.pixels[(y * W + x) * 4 + 3] > 20) {
          l = Math.min(l, Math.floor(x / d));
          r = Math.max(r, Math.floor(x / d) + 1);
        }
      }
    }
  } catch {
    // 讀不到像素（例如瀏覽器限制）就用整張寬度
  }
  const span = r > l ? { l: Math.max(0, l - 1), r: Math.min(img.width, r + 1) } : { l: 0, r: img.width };
  legSpans.set(img, span);
  return span;
}

// 撞到時頭上的橘色「！」與三條驚嚇線
function drawHitFx() {
  if (hitFxTimer <= 0) return;
  const t = 1 - hitFxTimer / HIT_FX_TIME;
  const x = player.x;
  const y = PLAYER_Y - player.img.height / 2 - 18 - Math.min(t, 0.2) * 40;
  push();
  stroke("#f28c28");
  strokeWeight(4);
  for (const a of [-0.6, 0, 0.6]) {
    line(x + 14 + Math.sin(a) * 10, y - 6 - Math.cos(a) * 10, x + 14 + Math.sin(a) * 18, y - 6 - Math.cos(a) * 18);
  }
  pop();
  label("！", x, y, 28, "#f28c28", { bold: true, outline: CREAM });
}

function chatBubble(str, x, bottom) {
  const ctx = drawingContext;
  ctx.save();
  ctx.font = `bold 13px ${FONT}`;
  const w = ctx.measureText(str).width + 16;
  ctx.restore();
  const h = 24;
  const left = constrain(x - w / 2, 4, CANVAS_WIDTH - w - 4);
  push();
  fill(CREAM);
  stroke(INK);
  strokeWeight(2);
  rect(left, bottom - h - 6, w, h, 8);
  triangle(x - 5, bottom - 7, x + 5, bottom - 7, x, bottom);
  noStroke();
  rect(x - 4, bottom - 9, 8, 3); // 蓋掉三角形與框之間的線
  pop();
  label(str, left + w / 2, bottom - 6 - h / 2, 13, INK, { bold: true });
}

// 剩餘時間 mm:ss，從 TIME_LIMIT 倒數到 00:00
function clockText() {
  return formatTime(Math.max(0, Math.ceil(TIME_LIMIT - elapsed)));
}

function drawHud() {
  const shake = strawShakeTimer > 0 ? Math.round(Math.sin(strawShakeTimer * 60) * 5 * (strawShakeTimer / STRAW_SHAKE_TIME)) : 0;
  drawStrawHud(Math.min(straws, MAX_STRAWS), shake); // straw.js
  drawHeadphoneHud();
  const clockX = Math.round((CANVAS_WIDTH - imgs.ui.clock.width) / 2);
  const hurry = TIME_LIMIT - elapsed <= HURRY_TIME;
  const blink = hurry && Math.floor(elapsed * 4) % 2 === 0;
  const size = hurry ? 32 + Math.round(Math.abs(Math.sin(elapsed * PI)) * 4) : 32;
  image(imgs.ui.clock, clockX, 4);
  label(clockText(), clockX + 194, 58, size, blink ? "#d22f2f" : hurry ? "#9e1f1f" : INK, { bold: true });
  if (bonusTimer > 0) {
    const t = 1 - bonusTimer / STAGE_BANNER_TIME;
    label(`+${STAGE_TIME_BONUS} 秒`, clockX + 194, 120 - t * 16, 24, "#2f8f4e", { bold: true, outline: CREAM });
  }
  if (bannerTimer > 0) {
    const stage = STAGES[stageIndex(progress)];
    image(imgs.ui.stageBanner, 450, 250);
    label(stage.name, 640, 330, 26, INK, { bold: true });
    label(stage.sub, 640, 362, 16, INK);
  }
}

// ---------- 選單 ----------
const MENU_BUTTON = { x: 1187, y: 16, w: 77, h: 76 };
const MENU_OPTIONS = [
  { text: "繼續", run: () => { menuOpen = false; } },
  { text: "重新開始", run: () => resetGame() },
  { text: "回主畫面", run: () => { menuOpen = false; scene = "TITLE"; } },
].map((o, i) => ({ ...o, x: 513, y: 275 + i * 64, w: 253, h: 60 }));

function drawMenu() {
  image(imgs.ui.menuButton, MENU_BUTTON.x, MENU_BUTTON.y);
  push();
  stroke(CREAM);
  strokeWeight(5);
  for (const dy of [26, 38, 50]) line(MENU_BUTTON.x + 24, MENU_BUTTON.y + dy, MENU_BUTTON.x + 53, MENU_BUTTON.y + dy);
  pop();
  if (!menuOpen) return;

  push();
  noStroke();
  fill(20, 25, 40, 130);
  rect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  pop();
  image(imgs.ui.menuPanel, 446, 225);
  for (const o of MENU_OPTIONS) {
    const hover = inRect(o);
    image(hover ? imgs.ui.optionHover : imgs.ui.option, o.x, o.y);
    label(o.text, o.x + o.w / 2, o.y + o.h / 2, 20, hover ? CREAM : INK, { bold: true });
  }
}

// ---------- 結局 ----------
function endingReady() {
  return endingTimer >= ENDING_DURATION;
}

const ARRIVED = ["calm", "curt", "annoyed"];

// 準時抵達的結局之後先玩彩蛋「擠出教室」，其他結局直接結算
function leaveEnding() {
  if (ARRIVED.includes(ending)) startEgg();
  else scene = "SUMMARY";
}

function drawEnding() {
  const { lines } = ENDINGS[ending];
  drawEndingScene(); // endings.js：結局小動畫

  const x = 450;
  const y = 488;
  image(imgs.ui.dialog, x, y);
  if (ending === "collapsed") {
    label(lines[endingLinesShown() >= 2 ? 1 : 0], x + 190, y + 98, 20, INK);
  } else {
    const shown = endingLinesShown();
    for (let i = 0; i < shown; i++) label(lines[i], x + 190, y + 66 + i * 32, 19, INK);
  }
  if (endingReady()) {
    const next = ARRIVED.includes(ending) ? "按空白鍵或點一下畫面繼續（下課彩蛋！）" : "按空白鍵或點一下畫面繼續";
    label(next, 640, 692, 18, CREAM, { body: true, bold: true, outline: NAVY });
  }
}

// ---------- 結算 ----------
function drawSummary() {
  image(imgs.result, 0, 0);
  drawPressureRows(); // stress.js：微壓力儀表板（含圍籬、噪音、人潮圖示）
  drawSummaryStraws(); // stress.js：稻草列
  label(straws === 0 ? "今天一根稻草都沒有。" : `今天你累積了 ${straws} 根稻草。`, 641, 379, 20, CREAM, { body: true, bold: true });
  label(ENDINGS[ending].summary, 640, 463, 24, INK, { body: true });
  label(RATINGS[ending], 640, 82, 28, CREAM, { bold: true, outline: NAVY });
  label(recordText(), 640, 578, 18, INK, { body: true, bold: true });
  if (eggResult) {
    const egg = eggResult.escaped ? `彩蛋：第 ${eggResult.rank} 個擠出教室・${eggResult.title}` : "彩蛋：被人潮留在教室";
    label(egg, 640, 668, 18, CREAM, { body: true, bold: true, outline: NAVY });
  }
  label("按空白鍵或點一下畫面，再走一次。", 640, 616, 17, "#5c3a21", { body: true }); // 縮小 15%、深咖啡色
}

function recordText() {
  const best = record ? record.best : loadRecord();
  if (best.timeLeft === undefined) return "最佳紀錄：還沒有準時抵達過";
  const isNew = record && (record.newTime || record.newStraws) ? "　★ 新紀錄！" : "";
  return `最佳紀錄：剩 ${formatTime(best.timeLeft)} 抵達・最少 ${best.straws} 根稻草${isNew}`;
}

// ======================= 輸入 =======================
function hasMenu() {
  return scene === "PLAYING" || scene === "EGG" || scene === "SUMMARY";
}

// 只攔截用到的按鍵，其餘（F12、重新整理等）交還瀏覽器
function keyPressed() {
  Sound.init();
  if (scene === "TITLE" && titleInfoKey()) return false; // stress.js：I 開關說明，說明打開時空白鍵／Esc 關閉
  if (key === "m" || key === "M") {
    Sound.toggleMute();
    return false;
  }
  if (keyCode === ESCAPE && hasMenu()) {
    menuOpen = !menuOpen;
    return false;
  }
  if (key === " ") {
    if (menuOpen) return false;
    if (scene === "TITLE") startIntro(); // intro.js：開場動畫
    else if (scene === "INTRO" || scene === "SUMMARY") resetGame();
    else if (scene === "ENDING") endingPressed(); // endings.js：播完才繼續，途中按則跳到最後
    else if (scene === "EGG") eggPressed(0, 0, false);
    return false;
  }
  if ([LEFT_ARROW, RIGHT_ARROW, UP_ARROW, DOWN_ARROW].includes(keyCode)) return false;
}

// 滑鼠點擊與手機點擊共用：選單按鈕、選單選項，或當作「空白鍵」
function pointerPressed(x, y, isTouch = false) {
  Sound.init();
  if (scene === "TITLE" && titleInfoClick(x, y)) return;
  if (hasMenu() && inRect(MENU_BUTTON, x, y)) {
    menuOpen = !menuOpen;
    return;
  }
  if (menuOpen) {
    MENU_OPTIONS.find((o) => inRect(o, x, y))?.run();
    return;
  }
  if (scene === "TITLE") startIntro();
  else if (scene === "INTRO" || scene === "SUMMARY") resetGame();
  else if (scene === "ENDING") endingPressed(); // endings.js：播完才繼續，途中按則跳到最後
  else if (scene === "EGG") eggPressed(x, y, isTouch);
}

function mousePressed() {
  pointerPressed(mouseX, mouseY);
}

function touchStarted() {
  const t = touches[touches.length - 1];
  if (t) pointerPressed(t.x, t.y, true);
  return false; // 避免手機捲動或縮放畫面
}

function touchEnded() {
  return false;
}

// ======================= 主迴圈 =======================
function draw() {
  const dt = Math.min(deltaTime / 1000, 0.1); // 切換分頁回來時避免暴衝
  if (scene === "PLAYING" && !menuOpen) updateGame(dt);
  else if (scene === "ENDING") endingTimer += dt;
  else if (scene === "EGG" && !menuOpen) updateEgg(dt);
  else if (scene === "INTRO") updateIntro(dt);
  Sound.updateMusic(!menuOpen && (scene === "PLAYING" || (scene === "EGG" && egg.phase === "play")));

  if (scene === "TITLE") drawTitle();
  else if (scene === "INTRO") drawIntro();
  else if (scene === "ENDING") drawEnding();
  else {
    if (scene === "SUMMARY") drawSummary();
    else if (scene === "EGG") drawEgg();
    else {
      drawWorld();
      drawHud();
    }
    drawMenu();
  }
}

// 背景圖一律縮放到畫布寬度，避免不同尺寸的素材（例如較小的 bg_siwei.png）只畫到一部分
function bgHeight(bg) { return bg.height * CANVAS_WIDTH / bg.width; }
function drawBg(bg, y) { image(bg, 0, Math.round(y), CANVAS_WIDTH, bgHeight(bg)); }
