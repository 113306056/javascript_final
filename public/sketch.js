// 政大移動迷宮。參數、文字與素材清單都在 config.js。

const INK = "#3c281e";
const NAVY = "#22304f";
const CREAM = "#fff8eb";
const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
const STAGE_LENGTH = ROUTE_LENGTH / STAGES.length;

// ======================= 狀態 =======================
let scene = "TITLE"; // "TITLE" | "PLAYING" | "ENDING" | "SUMMARY"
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

let obstacles = [];
let nextAt = {}; // 各種障礙物下一次生成的路線進度
let nextPedKind = null; // 抽中的行人種類保留到放得下為止，維持兩種行人的比例
let pendingPair = null; // S 形繞路的第二座圍籬：{ at, gapOnLeft }

const player = { x: 0, img: null }; // x 為中心
const imgs = { ui: {}, straws: [], bg: [], ped: { stop: [], block: [] }, fence: {}, players: [] };
const failedAssets = [];

// ======================= 載入 =======================
function loadAsset(path) {
  return loadImage(ASSET_ROOT + path, undefined, () => {
    failedAssets.push(path);
    console.warn("圖片載入失敗：", path);
  });
}

function preload() {
  imgs.title = loadAsset("screens/title.png");
  imgs.result = loadAsset("screens/result_bg.png");
  imgs.players = [loadAsset("player/player_male.png"), loadAsset("player/player_female.png")];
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
}

function setup() {
  createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
  noSmooth(); // 保持像素圖邊緣銳利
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
  bannerTimer = STAGE_BANNER_TIME;
  obstacles = [];
  nextAt = { ped: 150, fence: TUTORIAL_LENGTH, bubble: null };
  pendingPair = nextPedKind = null;
  ending = null;
  menuOpen = false;
  player.x = CANVAS_WIDTH / 2;
  player.img = random(imgs.players);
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
  }
  get radius() {
    const t = (1 - Math.cos((this.age / BUBBLE_PULSE_PERIOD) * TWO_PI)) / 2;
    return lerp(BUBBLE_RADIUS_MIN, BUBBLE_RADIUS_MAX, t);
  }
  update(dt) { this.age += dt; }
  hits(box) {
    const cy = this.y + this.h / 2;
    return dist(this.x, cy, constrain(this.x, box.left, box.right), constrain(cy, box.top, box.bottom)) < this.radius;
  }
  draw() {
    const cy = this.y + this.h / 2;
    const r = this.radius;
    push();
    fill(70, 150, 255, 45);
    stroke(CREAM);
    strokeWeight(6);
    circle(this.x, cy, r * 2 - 6);
    noFill();
    stroke(30, 95, 215); // 最外圈 = 碰撞範圍
    strokeWeight(3);
    circle(this.x, cy, r * 2 - 3);
    stroke(30, 95, 215, 190);
    circle(this.x, cy, r * 1.3);
    circle(this.x, cy, r * 0.65);
    pop();
  }
}

class Pedestrian extends Obstacle {
  constructor(kind, img, x) {
    super("ped", x, img.height);
    this.kind = kind; // "stop" | "block"
    this.img = img;
    this.w = img.width;
    this.vx = 0;
    this.age = random(BOB_PERIOD);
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
    const bob = this.kind === "block" ? bobOffset(this.age) : 0;
    image(this.img, Math.round(this.x - this.w / 2), Math.round(this.y + bob));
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
  for (const type of ["fence", "bubble", "ped"]) {
    const interval = stage.interval[type];
    if (interval === null) continue;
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
  invincibleTimer = INVINCIBLE_TIME;
  if (o.type === "bubble") noiseTimer = NOISE_DURATION;
}

function movePlayer(f) {
  const left = keyIsDown(LEFT_ARROW) || keyIsDown(65);
  const right = keyIsDown(RIGHT_ARROW) || keyIsDown(68);
  const dir = (right ? 1 : 0) - (left ? 1 : 0);
  if (dir === 0) return;
  player.x += dir * PLAYER_SPEED * f;
  if (noiseTimer > 0) player.x += random(-INPUT_JITTER, INPUT_JITTER) * f;
}

// 捲動一個影格，遇到圍籬會停在它前面
function scrollWorld(f) {
  let dy = scrollSpeed() * f;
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
  if (stageIndex(progress) !== before) bannerTimer = STAGE_BANNER_TIME;
}

function updateGame(dt) {
  const f = dt * 60;
  elapsed += dt;
  const stalled = stallTimer > 0;
  stallTimer = Math.max(0, stallTimer - dt);
  invincibleTimer = Math.max(0, invincibleTimer - dt);
  noiseTimer = Math.max(0, noiseTimer - dt);
  bannerTimer = Math.max(0, bannerTimer - dt);

  for (const o of obstacles) o.update(dt);
  if (!stalled) {
    walkTime += dt;
    movePlayer(f);
    clampPlayer();
    scrollWorld(f);
    updateSpawns();
  }

  for (const o of obstacles) {
    if (o.type === "fence" || !o.hits(playerBox())) continue;
    touch(o);
    if (o.type === "ped") player.x += (player.x < o.x ? -1 : 1) * PED_PUSH_SPEED * f;
  }
  clampPlayer();
  obstacles = obstacles.filter((o) => o.y < CANVAS_HEIGHT + 20);

  // 判定順序：壓垮 > 遲到 > 準時抵達
  if (straws >= MAX_STRAWS) finish("collapsed");
  else if (elapsed >= TIME_LIMIT) finish("late");
  else if (progress >= ROUTE_LENGTH) finish(straws <= 1 ? "calm" : straws <= 3 ? "curt" : "annoyed");
}

function finish(key) {
  ending = key;
  endingTimer = 0;
  scene = "ENDING";
}

// ======================= 繪圖小工具 =======================
// 直接設定 canvas 字型：p5 的 textFont 會把整串名稱加引號，無法指定備用字型
function label(str, x, y, size, col, { bold = false, outline = null } = {}) {
  const ctx = drawingContext;
  ctx.save();
  ctx.font = `${bold ? "bold" : "normal"} ${size}px ${FONT}`;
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

function inRect(r) {
  return mouseX >= r.x && mouseX <= r.x + r.w && mouseY >= r.y && mouseY <= r.y + r.h;
}

// ======================= 畫面 =======================
function drawTitle() {
  image(imgs.title, 0, 0);
  image(imgs.ui.titleBanner, 470, 24);
  label("政大移動迷宮", 640, 112, 32, INK, { bold: true });
  const style = { bold: true, outline: NAVY };
  label("今天也要準時到教室。", 640, 586, 26, CREAM, style);
  label("←→ 或 A／D 左右移動", 640, 630, 20, CREAM, style);
  label("按空白鍵開始", 640, 676, 24, "#ffe08a", style);
  if (failedAssets.length) {
    label(`有 ${failedAssets.length} 張圖片載入失敗，請看 Console`, 640, 14, 14, CREAM, { outline: "#a02020" });
  }
}

function drawWorld() {
  push();
  if (noiseTimer > 0 && !menuOpen) {
    translate(random(-SHAKE_AMPLITUDE, SHAKE_AMPLITUDE), random(-SHAKE_AMPLITUDE, SHAKE_AMPLITUDE));
  }
  const index = stageIndex(progress);
  const bg = imgs.bg[index];
  image(bg, 0, Math.round(CANVAS_HEIGHT - bg.height + progress - index * STAGE_LENGTH));

  // 依腳底位置由遠到近繪製
  const feet = PLAYER_Y + player.img.height / 2;
  const sorted = [...obstacles].sort((a, b) => a.bottom - b.bottom);
  for (const o of sorted) if (o.bottom <= feet) o.draw();
  drawPlayer();
  for (const o of sorted) if (o.bottom > feet) o.draw();
  pop();
}

function drawPlayer() {
  if (invincibleTimer > 0 && Math.floor(invincibleTimer * 10) % 2 === 1) return; // 閃爍
  const bob = stallTimer > 0 ? 0 : bobOffset(walkTime);
  const box = playerBox();
  image(player.img, Math.round(box.left), Math.round(box.top + bob));
}

function clockText() {
  const minutes = Math.floor(lerp(CLOCK_START, CLOCK_END, Math.min(1, elapsed / TIME_LIMIT)));
  return `${nf(Math.floor(minutes / 60), 2)}:${nf(minutes % 60, 2)}`;
}

function drawHud() {
  image(imgs.straws[Math.min(straws, MAX_STRAWS)], 20, 16);
  const clockX = Math.round((CANVAS_WIDTH - imgs.ui.clock.width) / 2);
  image(imgs.ui.clock, clockX, 4);
  label(clockText(), clockX + 194, 58, 32, INK, { bold: true });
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
  if (ending === "collapsed") return endingTimer >= COLLAPSE_PAUSE;
  return endingTimer >= LINE_REVEAL_TIME * (ENDINGS[ending].lines.length - 1);
}

function drawEnding() {
  const { lines } = ENDINGS[ending];
  // 遲到與壓垮的美術圖尚未完成，暫用深色背景
  if (ending === "late" || ending === "collapsed") background(24, 28, 40);
  else image(imgs.title, 0, 0);

  const x = 450;
  const y = 488;
  image(imgs.ui.dialog, x, y);
  if (ending === "collapsed") {
    label(lines[endingReady() ? 1 : 0], x + 190, y + 98, 20, INK);
  } else {
    const shown = Math.min(lines.length, 1 + Math.floor(endingTimer / LINE_REVEAL_TIME));
    for (let i = 0; i < shown; i++) label(lines[i], x + 190, y + 66 + i * 32, 19, INK);
  }
  if (endingReady()) label("按空白鍵繼續", 640, 692, 18, CREAM, { bold: true, outline: NAVY });
}

// ---------- 結算 ----------
function drawSummary() {
  image(imgs.result, 0, 0);
  const rows = [["圍籬", stats.fence], ["噪音", stats.bubble], ["人潮", stats.ped]];
  rows.forEach(([name, count], i) => {
    const y = 190 + i * 55.5;
    label(name, 514, y, 22, INK, { bold: true });
    label(`${count} 次`, 931, y, 22, INK, { bold: true });
  });
  label(straws === 0 ? "今天一根稻草都沒有。" : `今天你累積了 ${straws} 根稻草。`, 641, 387, 20, CREAM, { bold: true });
  label(ENDINGS[ending].summary, 640, 468, 24, INK);
  label("按空白鍵，再走一次。", 640, 628, 20, INK);
}

// ======================= 輸入 =======================
function hasMenu() {
  return scene === "PLAYING" || scene === "SUMMARY";
}

// 只攔截用到的按鍵，其餘（F12、重新整理等）交還瀏覽器
function keyPressed() {
  if (keyCode === ESCAPE && hasMenu()) {
    menuOpen = !menuOpen;
    return false;
  }
  if (key === " ") {
    if (menuOpen) return false;
    if (scene === "TITLE" || scene === "SUMMARY") resetGame();
    else if (scene === "ENDING" && endingReady()) scene = "SUMMARY";
    return false;
  }
  if ([LEFT_ARROW, RIGHT_ARROW, UP_ARROW, DOWN_ARROW].includes(keyCode)) return false;
}

function mousePressed() {
  if (!hasMenu()) return;
  if (inRect(MENU_BUTTON)) menuOpen = !menuOpen;
  else if (menuOpen) MENU_OPTIONS.find(inRect)?.run();
}

// ======================= 主迴圈 =======================
function draw() {
  const dt = Math.min(deltaTime / 1000, 0.1); // 切換分頁回來時避免暴衝
  if (scene === "PLAYING" && !menuOpen) updateGame(dt);
  else if (scene === "ENDING") endingTimer += dt;

  if (scene === "TITLE") drawTitle();
  else if (scene === "ENDING") drawEnding();
  else {
    if (scene === "SUMMARY") drawSummary();
    else {
      drawWorld();
      drawHud();
    }
    drawMenu();
  }
}
