// 30 秒廣告。重用遊戲的繪圖與規則程式，只負責「什麼時候演什麼」和鏡頭、字幕。
// 每一格只由時間 t 決定：亂數都有固定種子，遊玩片段用固定步長重新模擬到 t。
// 預覽：在專案根目錄開 python3 -m http.server，再開 http://localhost:8000/ad/?play=1 或 ?t=12.3

let CUES = null;
let T = 0; // 目前的影片時間（秒）
const SS = 3; // 以 3840×2160 繪製再縮成 1920×1080，像素邊緣與文字都不會閃爍
const YELLOW = "#ffe08a", ORANGE = "#f28c28", SKY = "#2f5f9e";
const bt = (n) => (n * 60) / CUES.bpm; // 拍 → 秒
const hit = (k) => bt(CUES.hits[k]);

// ---------- 可重現的亂數 ----------
let rngState = 1;
Math.random = () => {
  rngState = (rngState + 0x6d2b79f5) | 0;
  let r = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
  return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
};
const seed = (a, b = 0) => { rngState = (a * 7919 + b * 104729 + 17) | 0; };

// ---------- 覆寫遊戲裡不適合錄影的部分 ----------
// 遊戲的說明字體授權不允許轉交他人，影片一律改用遊戲標題用的系統字體
loadBodyFont = () => {};
label = (str, x, y, size, col, { bold = false, outline = null } = {}) => {
  if (str === "嗡——") return; // 耳鳴改用聲音和雜訊表現，避免和字幕重疊
  const ctx = drawingContext;
  ctx.save();
  ctx.font = `${bold ? "bold" : "500"} ${size}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = Math.max(5, size * 0.2);
    ctx.lineJoin = "round";
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = col;
  ctx.fillText(str, x, y);
  ctx.restore();
};
let bubbleRange = null; // 限制泡泡左右範圍（分割畫面用）
let bubbleSkip = null;
let bubbleSize = 17; // 影片要一眼看懂，對話泡泡的字放大
chatBubble = (str, x, bottom) => {
  if (str === bubbleSkip) return;
  const ctx = drawingContext, z = bubbleSize;
  ctx.save();
  ctx.font = `bold ${z}px ${FONT}`;
  const w = ctx.measureText(str).width + z * 1.3;
  ctx.restore();
  const h = z * 1.85;
  const left = bubbleRange ? constrain(x - w / 2, bubbleRange[0], bubbleRange[1] - w) : x - w / 2;
  push();
  fill(CREAM); stroke(INK); strokeWeight(2);
  rect(left, bottom - h - 6, w, h, 8);
  triangle(x - 5, bottom - 7, x + 5, bottom - 7, x, bottom);
  noStroke(); rect(x - 4, bottom - 9, 8, 3);
  pop();
  label(str, left + w / 2, bottom - 6 - h / 2, z, INK, { bold: true });
};
// 遊戲走路時身體上移 2 px 會和腳之間露出一條縫，放大後很明顯：身體多畫 3 列蓋住
const walker = drawWalker;
drawWalker = (im, x, y, t, legH) => {
  walker(im, x, y, t, legH);
  const bob = Math.round(Math.abs(Math.sin((t / STEP_TIME) * PI)) * -BOB_AMPLITUDE);
  const sway = Math.floor(t / STEP_TIME) % 2 ? 1 : -1, b = im.height - legH;
  if (bob) image(im, x + sway, y + bob + b, im.width, 3, 0, b, im.width, 3);
};
updateSpawns = () => {}; // 障礙物由分鏡安排
finish = () => {};
drawEndingStamp = () => {};
Sound.loadClip = Sound.playClip = () => {}; // 不使用有版權的耳機音檔
let simSpeed = 5;
scrollSpeed = () => simSpeed;
const keys = new Set();

// ---------- 啟動 ----------
setup = () => {
  pixelDensity(SS);
  createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
  noSmooth();
  vignette = createVignette();
  noLoop();
  window.millis = () => T * 1000;
  window.keyIsDown = (c) => keys.has(c);
  fetch("./ad/cues.json").then((r) => r.json()).then(async (c) => {
    CUES = c;
    for (const s of Object.values(SIMS)) solve(s);
    window.ready = true;
    const q = new URLSearchParams(location.search);
    if (q.has("play")) {
      const t0 = performance.now();
      (function loop() { renderFrame(Math.floor(((performance.now() - t0) / 1000) * CUES.fps) % (CUES.duration * CUES.fps)); requestAnimationFrame(loop); })();
    } else if (q.has("t")) renderFrame(Math.round(+q.get("t") * CUES.fps));
  });
};
draw = () => { if (CUES) film(T); };

const out = document.getElementById("out");
const octx = out.getContext("2d", { willReadFrequently: true });
function renderFrame(i) {
  T = i / CUES.fps;
  redraw();
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = "high";
  octx.drawImage(drawingContext.canvas, 0, 0, 1920, 1080);
  post(T, i);
}
const toBlob = () => new Promise((r) => out.toBlob(r, "image/png"));

// ======================= 小工具 =======================
const prog = (t, a, b) => clamp01((t - a) / (b - a));
const easeIn = (k) => k * k * k;
const easeOutC = (k) => 1 - (1 - k) ** 3;
const backOut = (k, s = 1.9) => 1 + (s + 1) * (k - 1) ** 3 + s * (k - 1) ** 2;
const decay = (t, at, d) => (t < at || t > at + d ? 0 : (1 - (t - at) / d) ** 2);
const wob = (t, amp) => [Math.sin(t * 97) * amp, Math.cos(t * 83) * amp];

function cam(zoom, cx, cy, sh, fn) {
  push();
  const [a, b] = wob(T, sh);
  translate(640 + a, 360 + b);
  scale(zoom);
  translate(-cx, -cy);
  fn();
  pop();
}
function clipRect(x, y, w, h, fn) {
  drawingContext.save();
  drawingContext.beginPath();
  drawingContext.rect(x, y, w, h);
  drawingContext.clip();
  fn();
  drawingContext.restore();
}
function img(im, cx, cy, s = 1, sx = s) { image(im, cx - (im.width * sx) / 2, cy - (im.height * s) / 2, im.width * sx, im.height * s); }

// ---------- 像素大字 ----------
// 把字先畫在低解析度再二值化、加描邊與陰影，放大後和遊戲的像素圖同一種質感
const glyphs = new Map();
function glyph(ch, size, cell, col, line) {
  const id = [ch, size, cell, col, line].join();
  if (glyphs.has(id)) return glyphs.get(id);
  const n = Math.round(size / cell), pad = 4, W = n + pad * 2;
  const c = document.createElement("canvas");
  c.width = c.height = W;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.font = `600 ${n}px ${FONT}`;
  g.textBaseline = "middle";
  g.textAlign = "center";
  const adv = /[\u0020-\u007e]/.test(ch) ? g.measureText(ch).width + 1 : n;
  g.fillText(ch, W / 2, W / 2);
  const src = g.getImageData(0, 0, W, W).data;
  const on = (x, y) => x >= 0 && y >= 0 && x < W && y < W && src[(y * W + x) * 4 + 3] > 118;
  g.clearRect(0, 0, W, W);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    let near = false;
    if (line) for (let j = -2; j <= 3 && !near; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) + Math.abs(j) < 4 + (j > 0) && on(x + i, y - j)) { near = true; break; }
    if (on(x, y)) { g.fillStyle = col; g.fillRect(x, y, 1, 1); } else if (near) { g.fillStyle = line; g.fillRect(x, y, 1, 1); }
  }
  const r = { c, w: W * cell, adv: Math.round(adv) * cell };
  glyphs.set(id, r);
  return r;
}
// 一行大字；tIn 起逐字彈出，tOut 起整行往下收走。align：0 靠左、0.5 置中、1 靠右
function big(str, x, y, size, { col = CREAM, line = NAVY, cell = 3, tIn = -9, tOut = 99, align = 0, step = 0.035 } = {}) {
  if (T < tIn || T > tOut + 0.16) return;
  const gs = [...str].map((ch) => glyph(ch, size, cell, col, line));
  let px = x - gs.reduce((s, g) => s + g.adv, 0) * align;
  const ctx = drawingContext;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const off = easeIn(prog(T, tOut, tOut + 0.16));
  gs.forEach((g, i) => {
    const k = prog(T, tIn + i * step, tIn + i * step + 0.24);
    if (k <= 0) { px += g.adv; return; }
    const s = lerp(0.4, 1, backOut(k, 2.6));
    const dy = snap((1 - easeOutC(k)) * 36 + off * 60, 3);
    ctx.globalAlpha = Math.min(1, k * 4) * (1 - off);
    ctx.drawImage(g.c, px + g.adv / 2 - (g.w * s) / 2, y + dy - (g.w * s) / 2, g.w * s, g.w * s);
    px += g.adv;
  });
  ctx.restore();
}

// ---------- 地名牌：從上方掉下來，帶一點擺動 ----------
function plaque(title, sub, cx, cy, tIn, tOut, s = 1.12) {
  const k = prog(T, tIn, tIn + 0.42);
  if (k <= 0 || T > tOut + 0.25) return;
  const off = easeIn(prog(T, tOut, tOut + 0.25));
  push();
  translate(cx, cy - (1 - backOut(k, 1.7)) * 330 - off * 420);
  rotate(Math.sin((T - tIn) * 13) * 0.07 * Math.exp(-(T - tIn) * 4));
  scale(s);
  image(imgs.ui.stageBanner, -190, -98);
  label(title, 0, sub ? -18 : 0, title.length > 7 ? 25 : 30, INK, { bold: true });
  if (sub) label(sub, 0, 16, 18, "#8a5a36", { bold: true });
  pop();
}

// ---------- 圍籬轉場：圍籬從上方砸下把畫面封住，換景後再吊起來 ----------
function wall(t, at) {
  const fall = 0.2, hold = 0.1, lift = 0.34;
  if (t < at - fall || t > at + hold + lift) return;
  const y = t < at ? lerp(-60, 720, easeIn(prog(t, at - fall, at)) * 0.8 + prog(t, at - fall, at) * 0.2)
    : t < at + hold ? 720 - Math.abs(Math.sin(((t - at) / hold) * PI)) * 14
    : lerp(720, -90, easeInOut(prog(t, at + hold, at + hold + lift)));
  drawWall(snap(y, 4));
  if (t >= at) dustLine(t - at);
}
function drawWall(bottom) {
  const s = 5, f = imgs.fence.b.mid, rowH = 330;
  push();
  noStroke();
  fill("#6f7480");
  rect(0, bottom - 800, 1280, 760);
  for (let r = 2; r >= 0; r--) {
    const y = bottom - 80 * s - r * rowH;
    for (let i = -1; i < 5; i++) image(f, i * 60 * s - (r % 2) * 150 - 10, y, f.width * s, f.height * s);
  }
  pop();
}
function dustLine(a) {
  if (a > 0.5) return;
  push();
  noStroke();
  for (let i = 0; i < 34; i++) {
    const q = (i * 0.618) % 1, k = a / 0.5;
    fill(255, 248, 235, 230 * (1 - k));
    const sz = snap(26 * (1 - k) * (0.5 + q), 4);
    rect(snap(i * 39 + (q - 0.5) * 90 * k), snap(706 - easeOutC(k) * (30 + q * 110)), sz, sz);
  }
  pop();
}
// 以 (x, y) 為中心噴出的像素碎片
function burst(x, y, a, n, r, cols, size = 14) {
  if (a < 0 || a > 0.7) return;
  const k = a / 0.7;
  push();
  noStroke();
  for (let i = 0; i < n; i++) {
    const q = (i * 0.618) % 1, an = (i / n) * TWO_PI + q;
    fill(cols[i % cols.length]);
    const d = r * (0.45 + q * 0.75) * easeOutC(k), sz = snap(size * (1 - k) * (0.6 + q), 4);
    rect(snap(x + Math.cos(an) * d * 1.5), snap(y + Math.sin(an) * d + k * k * 120), sz, sz);
  }
  pop();
}

// ======================= 遊玩片段：真的跑遊戲規則 =======================
// items：[種類, 幾拍時碰到角色的高度, 設定]；path：[幾拍, 角色要走到的 x]
const SIMS = {
  s1: {
    from: "stage1", stage: 0, offset: 380, speed: 5.4, straws: 0, elapsed: 4, x: 600,
    items: [["fence", 9.2, { gap: 596, w: 104 }], ["fence", 10.8, { gap: 478, w: 104 }], ["fence", 12, { gap: 636, w: 124 }]],
    path: [[8, 560], [8.5, 648], [10.05, 530], [13.1, 698]],
  },
  s2: {
    from: "stage2", stage: 1, offset: 700, speed: 5, straws: 1, elapsed: 33, x: 600,
    items: [["bubble", 18, { x: 590, src: "drill", c: 1 }], ["phones", 20, { x: 650 }], ["bubble", 22, { x: 620, src: "phone", c: 2 }]],
    path: [[16, 600], [19.2, 650], [21, 620]],
  },
  s3: {
    from: "stage3", stage: 2, offset: 900, speed: 5.4, straws: 2, elapsed: 65.4, x: 640, dash: true,
    items: [["ped", 25.5, { kind: "stop", i: 6, x: 540 }], ["ped", 25.7, { kind: "block", i: 0, x: 820 }], ["ped", 26.7, { kind: "stop", i: 12, x: 740 }], ["ped", 27, { kind: "stop", i: 1, x: 480 }],
      ["ped", 28.3, { kind: "block", i: 1, x: 820 }], ["ped", 28.6, { kind: "stop", i: 2, x: 500 }], ["ped", 28.9, { kind: "stop", i: 14, x: 770 }], ["ped", 29.5, { kind: "stop", i: 10, x: 520 }], ["ped", 30.1, { kind: "stop", i: 11, x: 760 }], ["ped", 30.6, { kind: "stop", i: 8, x: 500 }]],
    path: [[24, 640], [24.6, 690], [26.1, 610], [27.6, 636]],
  },
};

function makeItem([type, , o], y0) {
  let ob;
  if (type === "fence") ob = new Fence(STAGES[o.stage].lane, o.gap, o.w);
  else if (type === "bubble") {
    ob = new Bubble(o.x);
    ob.source = o.src; ob.srcImg = eggImgs.crowd[o.c]; ob.age = 0.4;
  } else if (type === "phones") ob = new Headphones(o.x);
  else {
    ob = new Pedestrian(o.kind, imgs.ped[o.kind][o.i], o.x);
    ob.chat = null;
  }
  ob.y = y0;
  return ob;
}

function simReset(s, count) {
  seed(s.stage + 50);
  resetGame();
  progress = s.stage * STAGE_LENGTH + s.offset;
  simSpeed = s.speed;
  straws = s.straws;
  elapsed = s.elapsed;
  fadeTimer = bannerTimer = 0;
  player.x = s.x;
  keys.clear();
  s.events = [];
  s.items.forEach((it) => { it[2].stage = s.stage; });
  obstacles = s.items.slice(0, count).map((it, i) => makeItem(it, s.y0[i]));
  s.step = 0;
}

function simStep(s) {
  const beat = CUES.scenes[s.from] + ((s.step / 60) * CUES.bpm) / 60;
  seed(s.stage + 60, s.step);
  let tx = s.x;
  for (const [b, x] of s.path) if (beat >= b) tx = x;
  const d = tx - player.x;
  keys.clear();
  if (Math.abs(d) > PLAYER_SPEED) keys.add(d > 0 ? RIGHT_ARROW : LEFT_ARROW);
  else if (stallTimer <= 0) player.x = tx;
  if (s.dash && beat >= CUES.hits.dashCharge && dashTimer <= 0 && !s.dashed) keys.add(UP_ARROW);
  const before = { straws, phones: headphoneTimer, dash: dashTimer, step: lastStep };
  updateGame(1 / 60);
  const t = bt(CUES.scenes[s.from]) + s.step / 60;
  if (straws > before.straws) s.events.push({ type: "hit", t });
  if (headphoneTimer > before.phones) s.events.push({ type: "phones", t });
  if (dashTimer > before.dash) { s.events.push({ type: "dash", t }); s.dashed = true; }
  if (lastStep !== before.step) s.events.push({ type: "step", t });
  s.step++;
}

// 依序算出每個障礙物該放多遠，才會剛好在指定的拍子碰到角色
function solve(s) {
  s.y0 = [];
  const top = PLAYER_Y - imgs.player.height / 2;
  s.items.forEach(([type, beat], i) => {
    s.y0[i] = -9999;
    s.dashed = false;
    simReset(s, i);
    const p0 = progress;
    const n = Math.round(bt(beat - CUES.scenes[s.from]) * 60);
    for (let k = 0; k < n; k++) simStep(s);
    const h = makeItem(s.items[i], 0).h;
    s.y0[i] = top - h - (progress - p0) + (type === "ped" ? 10 : type === "bubble" ? 22 : 0);
  });
}

let current = null;
function simTo(s, t) {
  const n = Math.max(0, Math.round((t - bt(CUES.scenes[s.from])) * 60));
  if (current !== s || s.step > n) {
    s.dashed = false;
    simReset(s, s.items.length);
    current = s;
  }
  while (s.step < n) simStep(s);
  s.live = true;
}

function drawPlay(zoom, cx, cy, sh) {
  const index = stageIndex(progress);
  const bg = imgs.bg[index];
  cam(zoom, cx, cy, sh + (tinnitus > 0 ? 2 * tinnitus : 0), () => {
    drawBg(bg, CANVAS_HEIGHT - bgHeight(bg) + progress - index * STAGE_LENGTH);
    const feet = PLAYER_Y + player.img.height / 2;
    const sorted = [...obstacles].sort((a, b) => a.bottom - b.bottom);
    for (const o of sorted) if (o.bottom <= feet) o.draw();
    drawPlayer();
    drawPlayerHeadphones();
    for (const o of sorted) if (o.bottom > feet) o.draw();
    drawHitFx();
  });
  image(vignette, 0, 0);
}

function drawPlayHud() {
  push(); translate(44, 14);
  const sh = strawShakeTimer > 0 ? Math.round(Math.sin(strawShakeTimer * 60) * 5 * (strawShakeTimer / STRAW_SHAKE_TIME)) : 0;
  drawStrawHud(Math.min(straws, MAX_STRAWS), sh);
  drawHeadphoneHud();
  pop();
  const left = TIME_LIMIT - elapsed, hurry = left <= HURRY_TIME;
  const blink = hurry && Math.floor(elapsed * 4) % 2 === 0;
  image(imgs.ui.clock, 893, 22);
  label(clockText(), 1087, 76, hurry ? 36 : 32, blink ? "#d22f2f" : hurry ? "#9e1f1f" : INK, { bold: true });
}

// ======================= 分鏡 =======================
function film(t) {
  seed(1, Math.round(t * CUES.fps));
  const S = CUES.scenes;
  const list = [["end", sEnd], ["summary", sSummary], ["egg", sEgg], ["collapse", sCollapse], ["late", sLate], ["endings", sEndings], ["stage3", sStage3], ["stage2", sStage2], ["stage1", sStage1], ["title", sTitle], ["run", sRun], ["alarm", sAlarm]];
  const [name, fn] = list.find(([k]) => t >= bt(S[k]) - 1e-6);
  textAlign(CENTER);
  fn(t, t - bt(S[name]));
  for (const b of CUES.walls) wall(t, bt(b));
}

// 0–3 拍：第一格就是狂響的鬧鐘，再猛然拉遠
function sAlarm(t) {
  const sp = hit("surprise");
  const k = easeOutC(prog(t, sp - 0.06, sp + 0.3));
  const beep = Math.floor(t / 0.125) % 2 ? 1 : 0;
  cam(lerp(2.75 + t * 0.12 + beep * 0.03, 1.06, k), lerp(734, 640, k), lerp(208, 350, k), lerp(5, 3, k), () => drawAlarmScene((t * 1.3) / sp + 0.02));
  // 手機兩側的「鈴」，跟著八分音符跳
  for (let i = 0; i < 4; i++) {
    const a = bt(i * 0.5);
    const [x, y, z] = [[196, 250, 168], [1090, 200, 150], [210, 520, 138], [1084, 500, 174]][i];
    if (t < sp) big("鈴", x + (beep ? 4 : -4), y, z, { align: 0.5, cell: 6, tIn: a - 0.12, col: i % 2 ? YELLOW : CREAM });
  }
  if (t > sp) {
    const q = backOut(prog(t, sp + 0.04, sp + 0.28), 1.4);
    push();
    translate(640, 600 + (1 - q) * 240);
    scale(1.5);
    image(imgs.ui.dialog, -190, -100);
    label("八點十分的課……", 0, -24, 24, INK, { bold: true });
    label("現在幾點？！", 0, 12, 24, "#c0503a", { bold: true });
    pop();
  }
}
// 3–4 拍：衝出門
function sRun(t, u) {
  cam(1.5 + u * 0.3, 640, 430, 3, () => { bubbleSize = 22; drawRunScene(u * 2.1); bubbleSize = 17; });
  logo(t, hit("titleSlam"), 208); // 片名牌先從鏡頭前掉下來，下一拍砸定
}

function logo(t, at, y) {
  const a = t - at;
  if (a < -0.16) return;
  const k = prog(t, at - 0.16, at);
  const sq = a > 0 ? Math.sin(a * 26) * 0.11 * Math.exp(-a * 7) : 0; // 砸下後壓扁回彈
  const s = a < 0 ? lerp(3.4, 2, easeIn(k)) : 2;
  push();
  drawingContext.globalAlpha = Math.min(1, k * 3);
  translate(640, y);
  scale(s * (1 + sq), s * (1 - sq));
  image(imgs.ui.titleBanner, -170, -88);
  drawingContext.globalAlpha = 1;
  const g = [..."政在施工中"].map((c, i) => glyph(c, 46, 1.5, i === 2 || i === 3 ? "#d9622b" : INK, null));
  drawingContext.imageSmoothingEnabled = false;
  g.forEach((q, i) => drawingContext.drawImage(q.c, (i - 2) * 43 - q.w / 2, 0 - q.w / 2, q.w, q.w));
  pop();
}

// 4–8 拍：片名砸下
function sTitle(t, u) {
  const at = hit("titleSlam");
  cam(1.16 - 0.08 * easeOutC(prog(u, 0, 2.2)), 640, 372, 12 * decay(t, at, 0.4), () => image(imgs.title, 0, 0));
  drawPetals(t, 22, ["#ffd0d8", "#f2a6b8", CREAM], { wind: 70, speed: 110 });
  burst(640, 220, t - at, 40, 360, [YELLOW, CREAM, ORANGE, "#ffffff"], 22);
  logo(t, at, 208);
  big("70 秒內，", 640, 560, 60, { align: 0.5, tIn: hit("tagline"), col: YELLOW });
  big("穿過施工中的校園", 640, 634, 57, { align: 0.5, tIn: hit("tagline") + bt(0.5), step: 0.025 });
  flash(255 * decay(t, at, 0.18));
}

function sStage1(t) {
  const s = SIMS.s1;
  simTo(s, t);
  const h = hit("fence");
  drawPlay(1.5 + 0.22 * Math.sin(prog(t, h, h + 0.9) * PI), 470, 440, 10 * decay(t, h, 0.35));
  drawPlayHud();
  plaque("四維道", "施工中，請改道。", 276, 238, bt(8.25), bt(15.4));
  big("左閃右躲", 72, 400, 96, { tIn: bt(9), tOut: bt(11.7) });
  big("撞一次，", 72, 372, 84, { tIn: h, col: YELLOW });
  big("多背一根稻草", 72, 468, 72, { tIn: h + bt(0.5) });
  flash(150 * decay(t, h, 0.12));
}

function sStage2(t) {
  const s = SIMS.s2;
  simTo(s, t);
  const p = hit("phones"), n = hit("noiseIn");
  drawPlay(1.5 + 0.14 * prog(t, n, p) * (t < p ? 1 : 1 - easeOutC(prog(t, p, p + 0.3))), 725, 440, 6 * decay(t, n, 0.4));
  drawTinnitus();
  if (t > p) burst(lerp(player.x, 640, 0.3), 480, t - p, 26, 260, [YELLOW, "#c64fa0", "#8fd6ff", CREAM], 18);
  drawPlayHud();
  plaque("中正圖書館前的樓梯", "叩叩叩叩叩。", 988, 238, bt(16.25), bt(23.4));
  big("走進噪音", 800, 396, 90, { tIn: n - 0.05, tOut: p - 0.16 });
  big("世界變悶", 800, 492, 90, { tIn: n + bt(0.5), tOut: p - 0.16 });
  big("撿到耳機", 800, 396, 90, { tIn: p, col: YELLOW });
  big("叩叩叩變音樂", 800, 486, 69, { tIn: p + bt(0.5) });
}

function sStage3(t) {
  const s = SIMS.s3;
  simTo(s, t);
  const d = hit("dash");
  const push2 = easeInOut(prog(t, d, d + 0.35));
  drawPlay(1.36 + 0.16 * push2, 528 - 10 * push2, 430, 5 * decay(t, d, 0.5));
  if (t > d) speedLines(t, prog(t, d, d + 0.2) * (1 - prog(t, d + 1.1, d + 1.8) * 0.5));
  drawPlayHud();
  plaque("行政大樓前", "下課了。", 262, 238, bt(24.25), bt(31));
  big("下課人潮", 72, 396, 90, { tIn: bt(25), tOut: d - 0.18 });
  big("全擠上來", 72, 492, 90, { tIn: bt(25.5), tOut: d - 0.18 });
  big("長按 ↑", 72, 396, 90, { tIn: d, col: YELLOW });
  big("衝刺！", 72, 498, 105, { tIn: d + bt(0.5) });
}
function speedLines(t, a) {
  push();
  noStroke();
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1, q = (i * 0.618) % 1;
    const x = 640 + side * (330 + q * 300), y = ((t * 2600 + q * 2100 + i * 190) % 1100) - 240;
    fill(255, 248, 235, 170 * a);
    rect(snap(x), snap(y), 4, 180);
  }
  pop();
}

// 結局標籤：第幾個結局 + 稱號
function endingTag(n, name, cx, cy, tIn, dark = false) {
  const k = prog(T, tIn, tIn + 0.26);
  if (k <= 0) return;
  push();
  translate(cx, cy + (1 - backOut(k, 1.8)) * 130);
  scale(1.16);
  image(dark ? imgs.ui.optionHover : imgs.ui.option, -126, -30);
  label(name, 0, 0, 26, dark ? CREAM : INK, { bold: true });
  label(`結局 ${n}／5`, 0, -46, 24, YELLOW, { bold: true, outline: NAVY });
  pop();
}

// 32–36 拍：同一句「早安！」，三種回答
function sEndings(t) {
  const names = ["calm", "curt", "annoyed"], st = [0, 2, 4];
  // 畫面由一格擠成兩格、三格：新的一格從右邊推進來
  const ins = names.map((_, i) => (i === 0 ? 1 : easeOutC(prog(t, bt(CUES.hits.panels[i]) - 0.04, bt(CUES.hits.panels[i]) + 0.32))));
  const total = ins.reduce((p, c) => p + c, 0);
  let x0 = 0;
  names.forEach((name, i) => {
    const a = bt(CUES.hits.panels[i]) - (i === 0 ? 0.2 : 0), r = bt(CUES.hits.replies[i]);
    const W = (1280 * ins[i]) / total, left = x0;
    x0 += W;
    if (W < 1) return;
    clipRect(left, 0, W + 1, 720, () => {
      push();
      ending = name;
      straws = st[i];
      endingTimer = t < r ? 2 + Math.min(1.35, Math.max(0, t - a)) : 3.42 + (t - r) * 0.8;
      endingTimer = Math.min(endingTimer, 4.78);
      const [wx, wy] = wob(t, name === "annoyed" ? 7 * decay(t, r, 0.4) : 0);
      const z = 1.36 + 0.5 * (W / 1280 - 1 / 3) + 0.05 * prog(t, a, bt(36));
      const cx = name === "annoyed" ? 668 : 654;
      translate(left + W / 2 + wx, 366 + wy);
      scale(z);
      translate(-cx, -378);
      bubbleSize = 20;
      const half = Math.min(W, 427) / 2 / z - 8;
      bubbleRange = [cx - half, cx + half];
      bubbleSkip = name === "annoyed" && t >= r ? "早安！" : null;
      drawGreetingWorld();
      bubbleSize = 17; bubbleRange = bubbleSkip = null;
      pop();
    });
    if (i) { push(); noStroke(); fill(NAVY); rect(left - 4, 0, 8, 720); pop(); }
    endingTag(i + 1, ["從容學霸", "匆忙趕路人", "狼狽衝刺王"][i], left + W / 2, 640, r + 0.05);
  });
  image(vignette, 0, 0);
  big("同一句早安，三種回答", 640, 84, 63, { align: 0.5, tIn: bt(32.4), step: 0.025 });
}

// 36–39 拍：推開門，全班回頭
function sLate(t, u) {
  ending = "late"; straws = 2;
  endingTimer = LATE_DOOR_AT + u * 1.1;
  const k = easeOutC(prog(u, 0, 1.6));
  cam(1.72 - 0.14 * k, 800, 262, 8 * decay(t, bt(36), 0.3), () => { bubbleSize = 22; drawClassShot(u * 1.1); bubbleSize = 17; });
  flash(230 * (1 - prog(u, 0, 0.22)));
  endingTag(4, "遲到也要優雅", 250, 640, bt(36.75), true);
}

// 39–45 拍：全片唯一安靜下來的地方
function sCollapse(t) {
  ending = "collapsed"; straws = 5;
  progress = STAGE_LENGTH * 2 + 1250;
  const b = hit("bump"), e = bt(44.4);
  endingTimer = t < b ? 1 - (b - t) * 0.9 : lerp(1, 5, prog(t, b, e));
  const k = easeInOut(prog(t, bt(39), bt(45)));
  cam(1.5 + 0.4 * k, 620, 396 + 14 * k, 4 * decay(t, b, 0.3), () => { bubbleSize = 20; drawCollapseScene(); bubbleSize = 17; });
  drawLetterbox(1.7 * easeOutC(prog(t, bt(39.2), b)));
  const ln = hit("line");
  if (t > ln) {
    drawingContext.globalAlpha = prog(t, ln, ln + 0.35);
    big("壓垮你的，不是這個人。", 640, 590, 60, { align: 0.5 });
    drawingContext.globalAlpha = 1;
  }
  const a = prog(t, bt(43), bt(43.4));
  if (a > 0) {
    drawingContext.globalAlpha = a;
    label("結局 5／5　被壓垮的稻草人", 640, 681, 26, "#d9c9a6", { bold: true });
    drawingContext.globalAlpha = 1;
  }
}

// 45–49 拍：彩蛋，同樣用遊戲的推擠模擬
const eggSim = { step: -1 };
const EGG_PRE = 205; // 先跑幾步讓人潮擠到門口
function eggTo(u) {
  const n = EGG_PRE + Math.round(u * 60);
  if (eggSim.step < 0 || eggSim.step > n) {
    seed(77);
    keys.clear();
    startEgg();
    egg.phase = "play";
    egg.me.x = 892; egg.me.y = 256;
    eggSim.step = 0;
    eggSim.events = [];
  }
  while (eggSim.step < n) {
    const s = eggSim.step, beat = CUES.scenes.egg + (((s - EGG_PRE) / 60) * CUES.bpm) / 60;
    seed(78, s);
    keys.clear();
    if (egg.phase === "play" && s > EGG_PRE) {
      if (egg.me.x < 1000) keys.add(RIGHT_ARROW);
      if (egg.me.y > 215 || egg.me.x > 985) keys.add(UP_ARROW);
      if (beat >= CUES.hits.shout && !(eggSim.shouted)) { eggShout(); eggSim.shouted = true; }
    } else egg.me.vx = egg.me.vy = 0;
    const was = egg.phase;
    updateEgg(1 / 60);
    if (egg.phase === "done" && was === "play") eggSim.events.push({ type: "eggOut", t: bt(CUES.scenes.egg) + (s - EGG_PRE) / 60, rank: egg.rank });
    eggSim.step++;
  }
}
function sEgg(t, u) {
  if (eggSim.step > EGG_PRE + Math.round(u * 60)) eggSim.shouted = false;
  eggTo(u);
  const sh = hit("shout");
  cam(1.62, 868, 232, 6 * decay(t, sh, 0.35), () => {
    drawClassroom([egg.me, ...egg.crowd]);
    if (egg.shoutFx <= 0) drawYouMarker(egg.me);
    if (egg.shoutFx > 0) {
      const k = 1 - egg.shoutFx / 0.8;
      push(); noFill(); stroke(255, 248, 235, 220 * (1 - k)); strokeWeight(5);
      circle(egg.me.x, egg.me.y - 20, EGG_SHOUT_RADIUS * 2 * (0.4 + k * 0.6)); pop();
      bubbleSize = 24; chatBubble("借過！", egg.me.x, egg.me.y - egg.me.img.height - 40); bubbleSize = 17;
    }
  });
  image(vignette, 0, 0);
  plaque("彩蛋：下課了！", "全班都在擠門口", 276, 238, bt(45.25), bt(60));
  if (egg.phase === "done") {
    const at = eggSim.events[0].t;
    big(`第 ${egg.rank} 個`, 72, 420, 96, { tIn: at, col: YELLOW });
    big("擠出教室！", 72, 520, 81, { tIn: at + 0.12 });
  }
}

// 49–52 拍：結算
function sSummary(t, u) {
  straws = 2; ending = "curt";
  const k = easeOutC(prog(u, 0.1, 0.85));
  stats = { fence: Math.round(k), bubble: Math.round(k), ped: 0 };
  pressure = { stopTime: 1.2 * k, sidestep: 46 * PX_PER_METER * k, noiseTime: 1.1 * k, phones: 0 };
  record = { best: { timeLeft: 1, straws: 2 }, newTime: k > 0.95, newStraws: false };
  eggResult = null; // 畫面只停 1.6 秒，彩蛋成績上一幕已經講過
  const y = (1 - backOut(prog(u, 0, 0.34), 1.3)) * 560;
  const st = hit("stamp"), title = "匆忙趕路人";
  RATINGS.curt = ""; // 稱號改由下面的動畫畫
  cam(1.0 + 0.04 * prog(u, 0, 1.7), 640, 360, 0, () => {
    image(imgs.title, 0, 0);
    push(); translate(0, y); drawSummary(); pop();
  });
  if (t > st - 0.1) { // 稱號砸進緞帶
    const q = prog(t, st - 0.1, st + 0.04);
    push();
    translate(640, 80);
    scale(lerp(3.2, 1.15, easeIn(q)) * (1 + 0.12 * decay(t, st, 0.3)));
    drawingContext.globalAlpha = q;
    label(title, 0, 0, 30, YELLOW, { bold: true, outline: NAVY });
    drawingContext.globalAlpha = 1;
    pop();
    burst(640, 84, t - st, 24, 230, [YELLOW, CREAM], 16);
  }
}
// 52–56 拍：收尾定格，花瓣持續飄
function sEnd(t, u) {
  const at = hit("endSlam");
  cam(1.08 + 0.03 * easeOut(prog(u, 0, 2.2)), 640, 372, 8 * decay(t, at, 0.35), () => image(imgs.title, 0, 0));
  drawPetals(t, 26, ["#ffd0d8", "#f2a6b8", CREAM], { wind: 45, speed: 80 });
  burst(640, 220, t - at, 34, 340, [YELLOW, CREAM, ORANGE], 20);
  logo(t, at, 208);
  big("今天也要準時到教室", 640, 572, 54, { align: 0.5, tIn: hit("endLine"), step: 0.03 });
  const b = hit("endButton"), k = prog(t, b, b + 0.3);
  if (k > 0) {
    push();
    translate(640, 652 + (1 - backOut(k)) * 120);
    scale(1.12 + Math.sin((t - b) * 5.8) * 0.012);
    image(imgs.ui.optionHover, -126, -31);
    label("打開瀏覽器就能玩", 0, 0, 24, YELLOW, { bold: true });
    pop();
  }
}

// ======================= 後製：只有走進噪音時才有的錄影帶雜訊 =======================
function post(t, i) {
  const a = hit("noiseIn"), b = hit("phones");
  const k = t >= a && t < b ? 0.35 + 0.65 * decay(t, a, 0.5) + 0.5 * decay(b - t + a, a, 0.2) : 0;
  if (k <= 0) return;
  seed(900, i >> 1); // 每兩格才換一次 = 15 fps 的卡頓感
  const W = 1920, H = 1080, src = octx.getImageData(0, 0, W, H), d = src.data, o = new Uint8ClampedArray(d);
  const sp = Math.round(3 + 5 * k), tears = Array.from({ length: 3 }, () => [Math.random() * H, 10 + Math.random() * 46, (Math.random() - 0.5) * 70 * k]);
  for (let y = 0; y < H; y++) {
    let dx = Math.round(Math.sin(y / 47 + (i >> 1) * 1.9) * 2.4 * k);
    for (const [ty, th, tx] of tears) if (y > ty && y < ty + th) dx += Math.round(tx);
    const dark = y % 4 < 2 ? 1 : 1 - 0.12 * Math.min(1, k * 1.6);
    for (let x = 0; x < W; x++) {
      const p = (y * W + x) * 4, at = (c) => (y * W + Math.min(W - 1, Math.max(0, x + dx + c))) * 4;
      d[p] = o[at(-sp)] * dark;
      d[p + 1] = o[at(0) + 1] * dark;
      d[p + 2] = o[at(sp) + 2] * dark;
    }
  }
  octx.putImageData(src, 0, 0);
}

// 給 render.mjs：模擬中實際發生的事件時間，聲音直接對這份時間
function collectEvents() {
  const all = [];
  for (const [k, s] of Object.entries(SIMS)) { current = null; simTo(s, bt(CUES.scenes[s.from] + 8)); all.push(...s.events.map((e) => ({ ...e, scene: k }))); }
  eggSim.step = -1; eggSim.shouted = false; eggTo(bt(4));
  all.push(...eggSim.events);
  current = null; eggSim.step = -1; eggSim.shouted = false;
  return all;
}
