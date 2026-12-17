// 結局小動畫（約 ENDING_DURATION 秒）：畫在對話框上方，對話框文字依 ENDING_LINE_TIMES 逐行出現。
// 抵達（從容／敷衍／煩躁）：走到行政大樓前，朋友打招呼，三種反應各有不同的表情與天氣。
// 遲到：走廊上衝向教室 → 推門 → 全班回頭 → 走到空位坐下。
// 壓垮：有人擦肩，最後一根稻草慢動作落地 → 畫面褪色、心跳兩下 → 稻草散落，停在靜止畫面。
// 新增的小素材（表情符號、花瓣、走廊、時鐘）都用程式畫成像素圖，顏色沿用場景與 UI 的色票。

// ======================= 時間軸 =======================
let endingPrevTimer = 0; // 上一個影格的時間，用來在某個時間點只播一次音效

function lineTimes() {
  return ENDING_LINE_TIMES[ARRIVED.includes(ending) ? "arrive" : ending];
}

// 目前出現了幾行文字
function endingLinesShown() {
  return lineTimes().filter((at) => endingTimer >= at).length;
}

// 第 n 行出現後經過的秒數（還沒出現回傳 -1）
function sinceLine(n) {
  const t = endingTimer - lineTimes()[n - 1];
  return t >= 0 ? t : -1;
}

// 空白鍵或點擊：播完才繼續；播放途中則直接跳到最後一格
function endingPressed() {
  if (endingReady()) leaveEnding();
  else if (endingTimer > 0.6) endingTimer = ENDING_DURATION;
}

// 剛好走過 at 秒的那一格回傳 true（跳過動畫時不會補播）
function cue(at) {
  return endingPrevTimer < at && endingTimer >= at && endingTimer - at < 0.25;
}

const easeOut = (t) => 1 - (1 - t) * (1 - t);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const snap = (v, g = 4) => Math.round(v / g) * g; // 對齊像素格

// 放大畫人物：x 為中心、feet 為腳底
function drawBig(img, x, feet, walkT = null, { dy = 0, flip = false, angle = 0 } = {}) {
  push();
  translate(Math.round(x), Math.round(feet + dy));
  rotate(angle);
  scale(ENDING_SCALE * (flip ? -1 : 1), ENDING_SCALE);
  if (walkT === null) image(img, -img.width / 2, -img.height);
  else drawWalker(img, -img.width / 2, -img.height, walkT, LEG_HEIGHT);
  pop();
}

function headY(img, feet) {
  return feet - img.height * ENDING_SCALE;
}

function drawEndingScene() {
  if (endingTimer < endingPrevTimer) endingPrevTimer = -1; // 新的一局
  if (ending === "late") drawLateScene();
  else if (ending === "collapsed") drawCollapseScene();
  else drawGreetingScene();
  drawEndingStamp();
  endingPrevTimer = endingTimer;
}

// ======================= 共用的像素小素材 =======================
const PIX_PALETTE = {
  w: "#fff8eb", r: "#d22f2f", R: "#f07a6a", o: "#f28c28", y: "#ffd65a", b: "#5aa7e6",
  g: "#2f8f4e", G: "#6cc17e", c: "#a9a2b8", d: "#6f6884", p: "#f2a6b8", P: "#e07a98",
};
// 表情符號：一個字元一格，. 是透明；外圍自動加深咖啡描邊（跟稻草同一套做法）
const EMOTES = {
  heart: [".rr.rr.", "rwRrrrr", "rRrrrrr", ".rrrrr.", "..rrr..", "...r..."],
  note: ["...gg.", "...g.g", "...g..", ".ggg..", "gGgg..", ".gg..."],
  bang: ["oo", "oo", "oo", "oo", "..", "oo"],
  question: [".ooo.", "oo.oo", "...oo", "..oo.", "..o..", ".....", "..o.."],
  anger: [".rr.rr.", "rr...rr", "r.....r", ".......", "r.....r", "rr...rr", ".rr.rr."],
  sweat: ["..b.", ".bb.", ".bbb", "bwbb", "bbbb", ".bb."],
  sparkle: ["..y..", "..y..", "yywyy", "..y..", "..y.."],
  cloud: ["...cccc...", ".ccwwcccc.", "ccwcccccc.", "cccccccccc", "dddddddddd"],
};
const emoteSprites = {};

function emoteSprite(name) {
  if (emoteSprites[name]) return emoteSprites[name];
  const rows = EMOTES[name];
  const w = rows[0].length + 2;
  const h = rows.length + 2;
  const at = (x, y) => {
    const c = rows[y - 1]?.[x - 1];
    return c && c !== "." ? c : null;
  };
  const g = createGraphics(w, h);
  g.pixelDensity(1);
  g.noStroke();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = at(x, y);
      const near = !c && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy));
      if (!c && !near) continue;
      g.fill(c ? PIX_PALETTE[c] : INK);
      g.rect(x, y, 1, 1);
    }
  }
  return (emoteSprites[name] = g);
}

// 表情符號，(x, y) 為底部中央；age 是出現後的秒數，剛出現時會「啵」一下彈出來
function drawEmote(name, x, y, age = 1, s = 4) {
  if (age < 0) return;
  const g = emoteSprite(name);
  const pop = age < 0.15 ? lerp(0.3, 1.3, age / 0.15) : age < 0.28 ? lerp(1.3, 1, (age - 0.15) / 0.13) : 1;
  const w = g.width * s * pop;
  const h = g.height * s * pop;
  image(g, Math.round(x - w / 2), Math.round(y - h), w, h);
}

// 飄落的花瓣或葉子：位置只由時間決定，不用另外存狀態；一片是兩個 4 px 方塊
function drawPetals(t, n, colors, { wind = 30, speed = 60 } = {}) {
  push();
  noStroke();
  for (let i = 0; i < n; i++) {
    const seed = (i * 0.618) % 1;
    const fall = speed * (0.7 + seed * 0.6);
    const y = ((t * fall + seed * 900) % 820) - 50;
    const x = ((((i * 157 + t * wind) % 1360) + 1360) % 1360) - 40 + Math.sin(t * 1.6 + i) * 18;
    const flip = Math.floor(t * 4 + i) % 2;
    fill(colors[i % colors.length]);
    rect(snap(x), snap(y), 8, 4);
    rect(snap(x) + (flip ? 4 : -4), snap(y) + 4, 8, 4);
  }
  pop();
}

// 腳步揚起的小灰塵
function drawDust(x, feet, t, dir = -1) {
  push();
  noStroke();
  for (let k = 0; k < 3; k++) {
    const age = ((t + k * 0.18) % 0.54) / 0.54;
    fill(255, 248, 235, 200 * (1 - age));
    const size = Math.max(4, snap(12 * (1 - age)));
    rect(snap(x + dir * (24 + age * 36)), snap(feet - 6 - age * 14), size, size);
  }
  pop();
}

// 電影黑邊
function drawLetterbox(p) {
  if (p <= 0) return;
  const h = Math.round(44 * p);
  push();
  noStroke();
  fill(24, 20, 30);
  rect(0, 0, CANVAS_WIDTH, h);
  rect(0, CANVAS_HEIGHT - h, CANVAS_WIDTH, h);
  pop();
}

// 鏡頭：以 (cx, cy) 為中心放大 zoom 倍（中心會被限制在畫面內，不露出黑邊），shake 為晃動幅度
function withCamera(zoom, cx, cy, shake, fn) {
  const hw = CANVAS_WIDTH / 2 / zoom;
  const hh = CANVAS_HEIGHT / 2 / zoom;
  const x = constrain(cx, hw, CANVAS_WIDTH - hw);
  const y = constrain(cy, hh, CANVAS_HEIGHT - hh);
  push();
  translate(CANVAS_WIDTH / 2 + (Math.random() - 0.5) * shake, CANVAS_HEIGHT / 2 + (Math.random() - 0.5) * shake);
  scale(zoom);
  translate(-x, -y);
  fn();
  pop();
}

function flash(alpha, col = [255, 248, 235]) {
  if (alpha <= 0) return;
  push();
  noStroke();
  fill(...col, alpha);
  rect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  pop();
}

// 結局名稱：緞帶從上方落下（壓垮結局則安靜地淡入）
function drawEndingStamp() {
  const t = endingTimer - ENDING_STAMP_AT;
  if (t < 0) return;
  const quiet = ending === "collapsed";
  if (cue(ENDING_STAMP_AT) && !quiet) {
    Sound.tone(523, 0.12, { type: "triangle", vol: 0.15 });
    Sound.tone(784, 0.2, { type: "triangle", vol: 0.15, at: 0.1 });
  }
  const k = clamp01(t / 0.45);
  const back = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; // 落下後微微回彈
  const y = Math.round(quiet ? 24 : lerp(-170, 24, back));
  const banner = imgs.ui.titleBanner;
  const x = ending === "late" ? 230 : 640; // 遲到：放左邊，不要擋到黑板上的頁數
  drawingContext.globalAlpha = quiet ? clamp01(t / 1.2) : 1;
  image(banner, x - banner.width / 2, y);
  label("— 結局 —", x, y + 70, 15, "#8a5a36", { bold: true });
  label(RATINGS[ending], x, y + 98, 28, INK, { bold: true });
  drawingContext.globalAlpha = 1;
}

// ======================= 抵達：朋友說早安 =======================
function drawGreetingScene() {
  const t = endingTimer;
  const t2 = sinceLine(2);
  const t3 = sinceLine(3);
  const k = easeInOut(clamp01(t3 / 2.2)); // 第三行（內心話）出現後，鏡頭慢慢推近
  const shake = ending === "annoyed" && t2 >= 0 && t2 < 0.35 ? 8 : 0;

  if (cue(lineTimes()[0])) {
    Sound.tone(880, 0.08, { type: "square", vol: 0.07 });
    Sound.tone(1175, 0.12, { type: "square", vol: 0.07, at: 0.09 });
  }
  if (cue(lineTimes()[1])) {
    if (ending === "calm") [659, 784, 1047].forEach((f, i) => Sound.tone(f, 0.15, { type: "triangle", vol: 0.12, at: i * 0.08 }));
    if (ending === "curt") Sound.tone(392, 0.12, { type: "triangle", vol: 0.12 });
    if (ending === "annoyed") Sound.tone(150, 0.3, { type: "sawtooth", vol: 0.08, slideTo: 110 });
  }

  withCamera(1 + 0.12 * k, lerp(640, 640, k), lerp(360, 380, k), shake, drawGreetingWorld);
  image(vignette, 0, 0);
  drawLetterbox(easeOut(clamp01(t / 0.7)));
  flash(255 * (1 - clamp01(t / 0.6))); // 從白色淡入：早上的陽光
}

function drawGreetingWorld() {
  const t = endingTimer;
  const t1 = sinceLine(1);
  const t2 = sinceLine(2);
  const t3 = sinceLine(3);
  const bg = imgs.bg[STAGES.length - 1];
  const walk = clamp01(t / ENDING_WALK_TIME);
  // 畫面跟著主角往前推一小段，走到朋友面前時停下
  drawBg(bg, CANVAS_HEIGHT - bgHeight(bg) + STAGE_LENGTH - 140 * (1 - easeOut(walk)));
  if (ending === "calm") drawSunRays(t);

  const feet = 468;
  const bubbles = ENDING_BUBBLES[ending];
  const friend = eggImgs.friend;
  const me = imgs.player;
  let meX = lerp(290, 570, easeOut(walk));
  let meDy = 0;
  let friendX = 730;
  let friendDy = Math.floor(t * 2) % 2 ? -2 : 0; // 朋友站著等你，輕輕上下呼吸

  if (t1 >= 0 && t1 < 0.6) friendDy = -Math.abs(Math.sin((t1 * PI) / 0.3)) * 12; // 看到你，跳兩下
  if (t2 >= 0) {
    if (ending === "calm" && t2 < 0.9) meDy = -Math.abs(Math.sin((t2 * PI) / 0.45)) * 12;
    if (ending === "curt" && t2 < 0.35) meDy = 4; // 點個頭
    if (ending === "annoyed") {
      if (t2 < 0.6) meX += Math.sin(t2 * 70) * 4; // 氣到發抖
      friendX += easeOut(clamp01(t2 / 0.3)) * 34; // 朋友嚇得退一步
    }
  }

  if (walk < 1) drawDust(meX, feet, t);
  drawBig(friend, friendX, feet, null, { dy: friendDy, flip: true });
  drawBig(me, meX, feet, walk < 1 ? t * 1.2 : null, { dy: meDy });
  drawCarriedStraws(meX, headY(me, feet) + meDy, straws, ENDING_SCALE); // 這一路背來的稻草

  const meHead = headY(me, feet) + meDy;
  const friendHead = headY(friend, feet) + friendDy;

  // 煩躁：頭上一朵小烏雲，雨點落在對話泡泡後面
  if (ending === "annoyed" && t2 >= 0.5) drawRainCloud(meX, meHead - 70, t2 - 0.5);

  if (t1 >= 0 && t3 < 0) chatBubble(bubbles[0], friendX, friendHead - 8);
  if (t2 >= 0 && t3 < 0) chatBubble(bubbles[1], meX, meHead - 8);
  if (t3 >= 0) thoughtBubble(bubbles[2], meX, meHead - 8);

  if (t1 >= 0 && t1 < 1.4) { // 朋友身邊冒出小星星
    drawEmote("sparkle", friendX + 48, friendHead + 18, t1);
    drawEmote("sparkle", friendX - 44, friendHead + 44, t1 - 0.2, 2);
  }
  if (ending === "calm") {
    if (t2 >= 0) drawEmote("heart", meX + 50, meHead + 26, t2);
    if (t2 >= 0) floatingNotes(meX - 48, meHead + 34, t2);
    drawPetals(t, 26, [PIX_PALETTE.p, PIX_PALETTE.P, CREAM], { wind: 40 });
  }
  if (ending === "curt") {
    if (t3 >= 0) drawEmote("question", friendX + 44, friendHead + 6, t3);
    drawPetals(t, 10, ["#c98f2e", "#6cc17e"], { wind: 20, speed: 45 });
  }
  if (ending === "annoyed") {
    if (t2 >= 0 && t3 < 0.6) drawEmote("anger", meX + 50, meHead + 28, t2);
    if (t2 >= 0) drawEmote("sweat", friendX - 46, friendHead + 30 + Math.min(t2, 1) * 10, t2);
    drawPetals(t, 14, ["#c98f2e", "#8a5a36", "#6cc17e"], { wind: t2 >= 0 ? 260 : 60, speed: 70 });
  }
}

// 晨光：斜斜的半透明光帶
function drawSunRays(t) {
  push();
  noStroke();
  blendMode(SCREEN);
  for (let i = 0; i < 4; i++) {
    fill(255, 236, 190, 22 + 10 * Math.sin(t * 0.8 + i * 1.7));
    const x = 220 + i * 280;
    quad(x, -20, x + 90 + i * 10, -20, x - 260, 760, x - 350 - i * 10, 760);
  }
  blendMode(BLEND);
  pop();
}

function drawRainCloud(x, bottom, age) {
  const drift = Math.sin(age * 2) * 6;
  push();
  noStroke();
  for (let i = 0; i < 6; i++) { // 雨點
    const phase = (age * 2.2 + i * 0.37) % 1;
    fill(60, 130, 210, 240 * (1 - phase));
    rect(snap(x - 26 + i * 10 + drift), snap(bottom + 2 + phase * 54), 3, 8);
  }
  pop();
  drawEmote("cloud", x + drift, bottom + 4, age, 5);
}

function thoughtBubble(str, x, bottom) {
  push();
  fill(CREAM);
  stroke(INK);
  strokeWeight(2);
  circle(x - 4, bottom - 2, 7);
  circle(x + 4, bottom - 12, 11);
  pop();
  chatBubble(str, x + 10, bottom - 18);
}

// 從頭邊冒出、往上飄的像素音符
function floatingNotes(x, y, t) {
  for (let k = 0; k < 3; k++) {
    const phase = (t * 0.7 + k / 3) % 1;
    drawingContext.globalAlpha = 1 - phase;
    drawEmote("note", snap(x - k * 16 + Math.sin((phase + k) * 6) * 6, 3), snap(y - phase * 80, 3));
  }
  drawingContext.globalAlpha = 1;
}

// ======================= 遲到：走廊 → 推門 → 全班回頭 =======================
const LATE_SEAT = 7; // 空著的座位（第一排右邊）
let lateCrowd = null;
let hallLayer = null;

function drawLateScene() {
  const t = endingTimer;
  if (cue(1)) Sound.tick();
  if (cue(LATE_DOOR_AT)) {
    Sound.burst(0.18, { vol: 0.45, filter: 700, q: 0.8 });
    Sound.tone(90, 0.2, { type: "square", vol: 0.12 });
  }
  if (t < LATE_DOOR_AT) drawHallwayShot(t);
  else drawClassShot(t - LATE_DOOR_AT);
  drawLetterbox(easeOut(clamp01(t / 0.7)));
  flash(255 * (1 - clamp01(t / 0.5)), [20, 25, 40]); // 從黑畫面淡入
  if (t >= LATE_DOOR_AT) flash(230 * (1 - clamp01((t - LATE_DOOR_AT) / 0.3))); // 推開門的那一下閃白
}

// 第一幕：走廊上，主角衝向教室門，時鐘跳到 08:10（320×180 像素畫布放大 4 倍，和開場動畫同一套）
function drawHallwayShot(t) {
  if (!hallLayer) {
    hallLayer = createGraphics(CANVAS_WIDTH / PIX, CANVAS_HEIGHT / PIX);
    hallLayer.pixelDensity(1);
    hallLayer.noSmooth();
  }
  const g = hallLayer;
  const R = ROOM_COLORS;
  const C = PIX_COLORS;
  g.noStroke();
  // 牆、腰牆、地板
  g.fill(R.wall); g.rect(0, 0, 320, 100);
  g.fill(R.wallShade); g.rect(0, 0, 320, 4);
  g.fill(R.side); g.rect(0, 74, 320, 24);
  g.fill(R.baseboard); g.rect(0, 72, 320, 2); g.rect(0, 97, 320, 3);
  g.fill(R.corridor); g.rect(0, 100, 320, 80);
  g.fill(R.corridorLine);
  for (const y of [108, 120, 136, 158]) g.rect(0, y, 320, 1);
  for (let x = -160; x <= 480; x += 40) { // 地磚縫往畫面下方放射，做出走廊的深度
    for (let y = 100; y < 180; y += 2) g.rect(Math.round(160 + (x - 160) * (1 + (y - 100) / 40)), y, 1, 2);
  }
  // 窗戶：外面天已經大亮
  for (const wx of [14, 262]) {
    pixBox(g, wx, 18, 44, 40, C.frame);
    g.fill(C.glass); g.rect(wx + 3, 21, 18, 34); g.rect(wx + 23, 21, 18, 34);
    g.fill(C.glassHi); g.rect(wx + 6, 26, 8, 2); g.rect(wx + 27, 38, 10, 2);
  }
  // 布告欄
  pixBox(g, 70, 22, 52, 38, C.woodDk);
  g.fill("#d9a86a"); g.rect(72, 24, 48, 34);
  [[75, 27, C.pillow], [90, 30, "#f2a6b8"], [106, 26, "#a9d3ea"], [80, 42, "#fff1a8"], [100, 44, C.pillow]].forEach(([x, y, col]) => {
    g.fill(col); g.rect(x, y, 11, 11);
    g.fill(C.red); g.rect(x + 5, y, 1, 1);
  });
  // 教室門：門上有小窗，裡面坐滿了人；最後一刻被推開
  const open = clamp01((t - 1.5) / 0.4);
  pixBox(g, 136, 26, 58, 74, C.woodDk);
  g.fill(C.ink); g.rect(140, 30, 50, 70); // 門後的陰影
  const doorW = Math.round(50 * (1 - open * 0.7));
  g.fill(R.door); g.rect(140, 30, doorW, 70);
  if (doorW > 30) {
    g.fill(C.glass); g.rect(146, 36, doorW - 14, 16);
    g.fill(C.ink);
    for (let i = 0; i < 4; i++) g.rect(149 + i * 8, 44 + (i % 2), 5, 8 - (i % 2)); // 窗裡同學的頭
    g.fill(C.woodDk); g.rect(140 + doorW - 7, 66, 3, 6); // 門把
  }
  pixBox(g, 148, 14, 34, 10, C.frame); // 教室門牌
  // 時鐘：秒針一直轉，第 1 秒分針跳到 10 分
  const cx = 216;
  const cy = 38;
  for (let y = -12; y <= 12; y++) {
    for (let x = -12; x <= 12; x++) {
      const d = Math.hypot(x, y);
      if (d > 12.4) continue;
      g.fill(d > 10.6 ? C.ink : d > 9.4 ? C.red : C.frame);
      g.rect(cx + x, cy + y, 1, 1);
    }
  }
  g.fill(C.ink);
  for (let k = 0; k < 12; k++) g.rect(Math.round(cx + Math.sin((k * PI) / 6) * 8), Math.round(cy - Math.cos((k * PI) / 6) * 8), 1, 1);
  const minute = t < 1 ? 9 : 10;
  const hand = (a, len, col) => {
    g.fill(col);
    for (let k = 0; k <= len; k++) g.rect(Math.round(cx + Math.sin(a) * k), Math.round(cy - Math.cos(a) * k), 1, 1);
  };
  hand(((8 + minute / 60) * PI) / 6, 5, C.ink);
  hand((minute * PI) / 30, 8, C.ink);
  hand(Math.floor(t * 8) * 0.5, 8, C.red);

  image(g, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  label("教室", 165 * PIX, 19 * PIX, 18, INK, { bold: true });
  if (t >= 1) label("08:10", cx * PIX, (cy + 19) * PIX - Math.min(t - 1, 0.15) * 60, 22, C.red, { bold: true, outline: CREAM });

  // 主角從畫面下方衝向教室門（背影），身邊有速度線
  const me = imgs.player;
  const run = clamp01(t / 1.5);
  const feet = lerp(830, 404, easeOut(run));
  const x = 165 * PIX;
  if (run < 1) {
    push();
    noStroke();
    fill(255, 248, 235, 220);
    for (let i = 0; i < 6; i++) {
      const lx = x - 70 + (i % 3) * 56 + (i > 2 ? 28 : 0);
      rect(lx, snap(feet - 40 + ((t * 600 + i * 37) % 110)), PIX, PIX * 9);
    }
    pop();
  }
  drawBig(me, x, feet, run < 1 ? t * 1.8 : null);
  drawCarriedStraws(x, headY(me, feet), straws, ENDING_SCALE);
  drawEmote("sweat", x + 52, headY(me, feet) + 30, t - 0.3);
  image(vignette, 0, 0);
}

// 第二幕：教室裡，全班一起回頭
function drawClassShot(u) {
  if (!lateCrowd) {
    lateCrowd = SEATS.map((s, i) => ({ x: s.x, y: s.y, img: eggImgs.crowd[(i * 7) % eggImgs.crowd.length] }))
      .filter((_, i) => i !== LATE_SEAT);
  }
  const turned = u > 0.15;
  const hop = (i) => (turned && u < 0.45 ? Math.abs(Math.sin(((u - 0.15) * PI) / 0.3)) * 6 * (1 - (i % 3) * 0.25) : 0);
  const people = lateCrowd.map((p, i) => ({ ...p, hop: hop(i) }));

  // 從門口走進來，再橫走到空位
  const seat = SEATS[LATE_SEAT];
  const doorX = (DOOR.left + DOOR.right) / 2;
  const path = [[doorX, 40], [doorX, seat.y], [seat.x, seat.y]];
  const w = clamp01((u - 0.3) / LATE_WALK_TIME);
  const k = w * 2;
  const seg = Math.min(1, Math.floor(k));
  const from = path[seg];
  const to = path[seg + 1];
  const me = {
    x: lerp(from[0], to[0], k - seg),
    y: lerp(from[1], to[1], k - seg),
    img: imgs.player,
    walk: u,
    moving: w > 0 && w < 1,
  };
  people.push(me);
  const teacher = { x: 300, y: 236, img: eggImgs.crowd[1], hop: hop(1) };
  people.push(teacher);

  const t2 = sinceLine(2);
  const t3 = sinceLine(3);
  const z = easeInOut(clamp01(t3 / 1.8)); // 最後一行出現後，鏡頭推近到你的座位
  withCamera(1 + 0.18 * z, lerp(640, seat.x, z), lerp(360, seat.y - 40, z), u < 0.3 ? 10 * (1 - u / 0.3) : 0, () => {
    drawClassroom(people, "p.128 ～ p.???");
    if (turned && u < 2.8) { // 全班頭上一個接一個冒出「！」
      lateCrowd.forEach((p, i) => {
        if (i % 2) return;
        drawEmote("bang", p.x, p.y - p.img.height - 8 - hop(i), u - 0.15 - (i % 6) * 0.05);
      });
    }
    const tHead = teacher.y - teacher.img.height;
    if (u > 0.4 && u < 3) chatBubble("……", teacher.x, tHead - 8);
    if (u > 0.5 && u < 3) drawEmote("sweat", teacher.x + 26, tHead + 22, u - 0.5);
    const head = me.y - me.img.height;
    if (t2 >= 0) {
      thoughtBubble("第幾頁了？", me.x, head - 8);
      drawEmote("question", me.x - 40, head + 18, t2);
    }
    if (t3 >= 0) drawEmote("sweat", me.x + 28, head + 22 + Math.min(t3, 1.2) * 8, t3);
  });
  image(vignette, 0, 0);
}

// ======================= 壓垮：有人擦肩，然後停住 =======================
// 前 COLLAPSE_PAUSE 秒是第一張（有動畫）；所有動作在 4.8 秒前結束，之後停在同一張靜止畫面。
const COLLAPSE_X = 620;
const COLLAPSE_FEET = 470;
const BUMP_AT = 1;
const HEARTBEATS = [2.8, 3.35];

function drawCollapseScene() {
  const t = Math.min(endingTimer, COLLAPSE_PAUSE);
  if (cue(2.45)) Sound.burst(0.08, { vol: 0.2, filter: 600, q: 2 }); // 稻草落地
  for (const at of HEARTBEATS) if (cue(at)) Sound.tone(58, 0.28, { type: "sine", vol: 0.45, slideTo: 40 }); // 心跳

  // 背景慢慢褪色、變暗
  const gray = clamp01((t - 1.2) / 2.6);
  const index = stageIndex(progress);
  const bg = imgs.bg[index];
  drawingContext.filter = `grayscale(${gray}) brightness(${1 - 0.2 * gray})`;
  drawBg(bg, CANVAS_HEIGHT - bgHeight(bg) + progress - index * STAGE_LENGTH);
  drawingContext.filter = "none";
  dimScreen(lerp(70, 170, easeInOut(clamp01((t - 0.5) / 4.3))));

  const me = imgs.player;
  const feet = COLLAPSE_FEET;
  const top = headY(me, feet);
  const passer = imgs.ped.block[0];
  // 路人：走過來 → 擦肩時慢動作 → 走出畫面
  const px = t < BUMP_AT ? lerp(1000, 700, t / BUMP_AT)
    : t < 2.2 ? lerp(700, 676, (t - BUMP_AT) / 1.2) // 擦到肩膀的那一刻放慢
    : lerp(676, -120, clamp01((t - 2.2) / 1.4));
  const passerWalk = t < BUMP_AT ? t : t < 2.2 ? BUMP_AT + (t - BUMP_AT) * 0.3 : 1.36 + (t - 2.2);
  const jolt = t > BUMP_AT && t < BUMP_AT + 0.25 ? Math.sin(t * 50) * 3 : 0;

  // 擦肩之後慢慢往一邊倒下、坐到地上
  const sink = easeInOut(clamp01((t - 3) / 1.4));
  const angle = t > BUMP_AT ? lerp(0.04, 0.22, sink) : 0;

  // 地上的稻草：最後一根先慢動作落地，其他的跟著一根根滑下來
  const scatter = (i) => {
    const [dx, dy, a] = STRAW_SCATTER[i];
    return [COLLAPSE_X + dx, feet - 12 + dy, a];
  };
  const last = MAX_STRAWS - 1;
  const fall = clamp01((t - BUMP_AT - 0.05) / 1.4);
  const [lx, ly, la] = scatter(last);
  if (fall >= 1 && t - 2.45 < 0.5) drawDust(lx, ly + 6, t - 2.45, 1);

  drawBig(me, COLLAPSE_X + jolt, feet + 18 * sink, null, { angle });
  for (let i = 0; i < last; i++) {
    const k = easeOut(clamp01((t - 3.2 - i * 0.15) / 0.6));
    const ck = last === 1 ? 0.3 : i / (last - 1) - 0.5;
    const [tx, ty, ta] = scatter(i);
    drawStraw(
      lerp(COLLAPSE_X + jolt + ck * 12 * ENDING_SCALE, tx, k),
      lerp(top + 54 * ENDING_SCALE + 18 * sink, ty, k * k),
      ENDING_SCALE,
      lerp(ck * 0.7, ta, k),
    );
  }
  drawStraw(lerp(COLLAPSE_X + 30, lx, fall), lerp(top + 100, ly, fall * fall), ENDING_SCALE, lerp(0.35, la, fall));

  if (px > -100) drawBig(passer, px, feet + 14, passerWalk);
  if (t > 0.4 && t < 2.6) chatBubble("借過。", px, headY(passer, feet + 14) - 8);

  image(vignette, 0, 0);
  for (const at of HEARTBEATS) { // 心跳：畫面四周暗一下
    const p = t - at;
    if (p > 0 && p < 0.4) {
      drawingContext.globalAlpha = Math.sin((p / 0.4) * PI);
      image(vignette, 0, 0);
      image(vignette, 0, 0);
      drawingContext.globalAlpha = 1;
    }
  }
  drawLetterbox(easeInOut(clamp01((t - 2.6) / 1.4)));
}
