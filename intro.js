// 開場小動畫：鬧鐘響了 → 發現快遲到 → 衝出宿舍，接到第一段「四維道」。
// 按空白鍵或點一下可以跳過。對話框文字在 config.js 的 INTRO_LINES。

let introTimer = 0;
let introBeeps = 0;

function startIntro() {
  introTimer = 0;
  introBeeps = 0;
  scene = "INTRO";
}

function updateIntro(dt) {
  introTimer += dt;
  // 鬧鐘：第一幕每 0.25 秒嗶一聲
  const beeps = Math.floor(introTimer / 0.25);
  if (introTimer < INTRO_RUN_AT - 0.3 && beeps !== introBeeps && beeps % 4 !== 3) Sound.tone(1760, 0.08, { type: "square", vol: 0.12 });
  introBeeps = beeps;
  if (introTimer >= INTRO_END) resetGame();
}

function drawIntro() {
  const t = introTimer;
  if (t < INTRO_RUN_AT) drawAlarmScene(t);
  else drawRunScene(t - INTRO_RUN_AT);

  // 對話框：跟結局同一款
  const x = 450;
  const y = 488;
  image(imgs.ui.dialog, x, y);
  INTRO_LINES.forEach(([at, text], i) => {
    if (t >= at) label(text, x + 190, y + 66 + i * 32, 19, INK);
  });
  label("按空白鍵或點一下跳過", 1180, 700, 14, CREAM, { body: true, outline: NAVY });

  // 開頭淡入、結尾淡出接到遊戲
  const fadeIn = constrain(1 - t / 0.4, 0, 1);
  const fadeOut = constrain((t - (INTRO_END - 0.5)) / 0.5, 0, 1);
  if (fadeIn > 0 || fadeOut > 0) dimScreen(255 * Math.max(fadeIn, fadeOut));
}

// ---------- 第一幕：宿舍，鬧鐘狂響 ----------
// 像素風：先畫在 320×180 的小畫布，再放大 4 倍、不做平滑，和場景圖一樣是一格一格的像素
const PIX = 4;
const PIX_COLORS = {
  ink: "#3c281e", wall: "#efe3c8", wallShade: "#d9c9a6", base: "#8a5a36",
  floor: "#dcbc92", plank: "#c9a476", frame: "#f6efe0", glass: "#a9d3ea", glassHi: "#d4ecf7",
  curtain: "#e9a7a0", curtainDk: "#cf8a84", wood: "#b9834f", woodDk: "#8a5a36",
  pillow: "#fff8eb", blanket: "#7a9cc6", blanketHi: "#9dbbe0", blanketDk: "#5f7fab", hair: "#6b4a3a",
  phone: "#22304f", screen: "#fff8eb", red: "#d22f2f", orange: "#f28c28",
};
let pixLayer = null;

// 3×5 像素數字
const PIX_DIGITS = {
  0: ["111", "101", "101", "101", "111"], 1: ["010", "110", "010", "010", "111"],
  2: ["111", "001", "111", "100", "111"], 8: ["111", "101", "111", "101", "111"],
  9: ["111", "101", "111", "001", "111"],
  ":": ["0", "1", "0", "1", "0"],
};
function pixText(g, str, x, y, s, col) {
  g.fill(col);
  for (const ch of str) {
    const rows = PIX_DIGITS[ch];
    rows.forEach((row, ry) => [...row].forEach((v, rx) => v === "1" && g.rect(x + rx * s, y + ry * s, s, s)));
    x += (rows[0].length + 1) * s;
  }
}

// 有深色描邊的方塊
function pixBox(g, x, y, w, h, col) {
  g.fill(PIX_COLORS.ink);
  g.rect(x, y, w, h);
  g.fill(col);
  g.rect(x + 1, y + 1, w - 2, h - 2);
}

function drawAlarmScene(t) {
  if (!pixLayer) {
    pixLayer = createGraphics(CANVAS_WIDTH / PIX, CANVAS_HEIGHT / PIX);
    pixLayer.pixelDensity(1);
    pixLayer.noSmooth();
  }
  const g = pixLayer;
  const C = PIX_COLORS;
  const ring = t < INTRO_RUN_AT - 0.3;
  g.noStroke();
  // 牆與地板
  g.fill(C.wall); g.rect(0, 0, 320, 108);
  g.fill(C.wallShade); g.rect(0, 0, 320, 3);
  g.fill(C.base); g.rect(0, 105, 320, 3);
  g.fill(C.floor); g.rect(0, 108, 320, 72);
  g.fill(C.plank);
  for (let y = 114, r = 0; y < 180; y += 6, r++) {
    g.rect(0, y, 320, 1);
    for (let x = (r % 2) * 20; x < 320; x += 40) g.rect(x, y - 5, 1, 5);
  }
  // 窗戶與窗簾：外面天已經大亮
  pixBox(g, 224, 16, 70, 56, C.frame);
  g.fill(C.glass); g.rect(228, 20, 29, 48); g.rect(261, 20, 29, 48);
  g.fill(C.glassHi); g.rect(232, 26, 10, 3); g.rect(268, 40, 14, 3);
  g.fill(C.pillow); g.rect(236, 32, 12, 3); g.rect(234, 33, 16, 2); g.rect(270, 50, 12, 3);
  g.fill(C.curtain); g.rect(216, 12, 10, 64); g.rect(292, 12, 10, 64);
  g.fill(C.curtainDk); g.rect(219, 12, 2, 64); g.rect(296, 12, 2, 64);
  g.fill(C.woodDk); g.rect(212, 10, 94, 3);
  // 床
  pixBox(g, 20, 58, 10, 56, C.wood); // 床頭板
  pixBox(g, 26, 84, 130, 34, C.woodDk); // 床架
  pixBox(g, 30, 78, 32, 16, C.pillow); // 枕頭
  g.fill(C.hair); // 露出被子的頭髮
  g.rect(40, 80, 16, 6); g.rect(38, 82, 2, 4); g.rect(56, 82, 2, 3);
  const breathe = Math.floor(t * 1.5) % 2;
  pixBox(g, 68, 79 - breathe, 64, 12, C.blanket); // 被子裡隆起的人形
  g.fill(C.blanketHi); g.rect(70, 80 - breathe, 60, 2);
  pixBox(g, 56, 86, 98, 28, C.blanket); // 被子
  g.fill(C.blanket); g.rect(69, 86, 62, 2); // 接合隆起處
  g.fill(C.blanketHi); g.rect(57, 87, 12, 3); g.rect(131, 87, 22, 3);
  g.fill(C.blanketDk); g.rect(57, 110, 96, 3);
  g.fill(C.pillow); g.rect(57, 89, 8, 2); // 被子翻摺
  // 床頭櫃
  pixBox(g, 162, 92, 30, 26, C.wood);
  g.fill(C.woodDk); g.rect(166, 103, 22, 1); g.rect(175, 98, 4, 2);

  // 手機鬧鐘：在床頭櫃上方放大顯示，狂響時左右抖動
  const shake = ring ? (Math.floor(t * 20) % 2 ? 1 : -1) : 0;
  const px = 160 + shake;
  const py = 14;
  g.fill(C.ink); g.rect(px - 1, py - 1, 48, 80);
  g.fill(C.phone); g.rect(px, py, 46, 78);
  g.fill(C.screen); g.rect(px + 4, py + 7, 38, 58);
  g.fill(C.ink); g.rect(px + 19, py + 3, 8, 1);
  const blink = ring && Math.floor(t * 4) % 2;
  pixText(g, "08:09", px + 6, py + 12, 2, blink ? C.red : C.ink);
  pixText(g, "08:10", px + 10, py + 32, 1, C.ink);
  g.fill(C.red); g.rect(px + 30, py + 33, 3, 3);
  g.fill(ring ? C.orange : C.plank); g.rect(px + 9, py + 50, 28, 9);
  g.fill(C.screen); g.rect(px + 20, py + 53, 6, 3);
  if (ring) { // 震動線
    g.fill(C.ink);
    for (const s of [-1, 1]) {
      const ex = s < 0 ? px - 5 : px + 50;
      g.rect(ex, py + 14, 3, 1); g.rect(ex, py + 34, 4, 1); g.rect(ex, py + 54, 3, 1);
      g.rect(ex + (s < 0 ? -2 : 2), py + 10, 2, 1); g.rect(ex + (s < 0 ? -2 : 2), py + 58, 2, 1);
    }
  }
  image(g, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  image(vignette, 0, 0);

  label("第一堂課", (px + 23) * PIX, (py + 44) * PIX, 14, INK, { bold: true });
  if (ring) label("鈴鈴鈴——", (px + 23) * PIX, (py - 8) * PIX, 26, INK, { bold: true, outline: CREAM });
  // 被子裡冒出驚嚇
  if (t > INTRO_LINES[1][0]) {
    label("！？", 50 * PIX, 66 * PIX - Math.min(t - INTRO_LINES[1][0], 0.2) * 60, 40, "#f28c28", { bold: true, outline: CREAM });
  }
}

// ---------- 第二幕：衝出宿舍，往四維道跑 ----------
function drawRunScene(t) {
  const bg = imgs.bg[0];
  drawBg(bg, CANVAS_HEIGHT - bgHeight(bg) + t * 90); // 第一段的起點，畫面往前推表示在跑
  image(vignette, 0, 0);
  const me = imgs.player;
  const run = INTRO_END - INTRO_RUN_AT;
  const feet = lerp(800, 400, easeOut(Math.min(1, t / (run * 0.45))));
  // 速度線
  // 速度線：對齊 4 px 的像素格
  push();
  noStroke();
  fill(255, 248, 235, 220);
  for (let i = 0; i < 6; i++) {
    const lx = 584 + (i % 3) * 40 + (i > 2 ? 20 : 0);
    const ly = Math.round((feet + 10 + ((t * 600 + i * 37) % 120)) / PIX) * PIX;
    rect(lx, ly, PIX, PIX * 10);
  }
  pop();
  drawBig(me, 640, feet, t * 1.6); // 跑步：走路動畫加快
  thoughtBubble("要遲到了！", 640, headY(me, feet) - 8);
}
