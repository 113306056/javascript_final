// 稻草：用程式畫成像素風（深咖啡描邊、金黃稻稈、紅色綁繩），和人物、UI 的風格一致。
// HUD 的稻草欄、背在角色身上的稻草、結局散落在地上的稻草都用同一個圖。

const STRAW_COLORS = {
  full: { outline: "#3c281e", a: "#e8b64a", b: "#c98f2e", tip: "#f8dc8a", band: "#c0503a", bandHi: "#e07a5a" },
  empty: { outline: "#b5a07e", a: "#eadcc0", b: "#e2d2b2", tip: "#f1e6cf", band: "#d6c4a2", bandHi: "#dfcfb0" },
};
const STRAW_W = 11;
const STRAW_H = 24;
const strawSprites = {};

// 產生一束稻草的像素圖：四根稻稈中間收攏、兩端散開，中間綁一圈繩子
function strawSprite(kind) {
  if (strawSprites[kind]) return strawSprites[kind];
  const c = STRAW_COLORS[kind];
  const grid = Array.from({ length: STRAW_H }, () => Array(STRAW_W).fill(null));
  const tie = 13;
  for (let y = 1; y < STRAW_H - 1; y++) {
    const t = Math.abs(y - tie) / (tie - 1);
    const spread = Math.min(2.6, 1 + t * 1.8);
    for (let i = 0; i < 4; i++) {
      const x = Math.round(5 + (i - 1.5) * spread);
      grid[y][x] = y <= 2 ? c.tip : i % 2 ? c.b : c.a;
    }
  }
  for (const y of [tie, tie + 1]) {
    for (let x = 3; x <= 7; x++) grid[y][x] = y === tie ? c.bandHi : c.band;
  }
  // 描邊：空白格只要旁邊有顏色就塗成深咖啡
  const out = grid.map((row) => row.slice());
  for (let y = 0; y < STRAW_H; y++) {
    for (let x = 0; x < STRAW_W; x++) {
      if (grid[y][x]) continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[y + dy]?.[x + dx]);
      if (near) out[y][x] = c.outline;
    }
  }
  const g = createGraphics(STRAW_W, STRAW_H);
  g.pixelDensity(1);
  g.noStroke();
  for (let y = 0; y < STRAW_H; y++) {
    for (let x = 0; x < STRAW_W; x++) {
      if (!out[y][x]) continue;
      g.fill(out[y][x]);
      g.rect(x, y, 1, 1);
    }
  }
  strawSprites[kind] = g;
  return g;
}

// 一束稻草，(x, y) 為底部中央
function drawStraw(x, y, s, angle = 0, kind = "full") {
  push();
  translate(Math.round(x), Math.round(y));
  rotate(angle);
  image(strawSprite(kind), -(STRAW_W * s) / 2, -STRAW_H * s, STRAW_W * s, STRAW_H * s);
  pop();
}

// 左上角稻草欄：奶油色底框，拿到幾根就亮幾根，空的格子是淡淡的輪廓
function drawStrawHud(count, shake) {
  const x = 14 + shake;
  const y = 20;
  image(imgs.ui.option, x, y);
  for (let i = 0; i < MAX_STRAWS; i++) {
    const full = i < count;
    // 最新的一根剛放上去時會彈一下
    const pop = full && i === count - 1 && strawShakeTimer > 0 ? -Math.sin((strawShakeTimer / STRAW_SHAKE_TIME) * PI) * 6 : 0;
    drawStraw(x + 38 + i * 44, y + 54 + pop, 2, full ? (i % 2 ? 0.08 : -0.08) : 0, full ? "full" : "empty");
  }
}

// 背在角色背上的稻草（玩家圖是背影）：一束束插在背上，越多越往兩邊散開。
// 要在角色之後畫，top 為角色圖的上緣
function drawCarriedStraws(cx, top, count, s = 1) {
  for (let i = 0; i < count; i++) {
    const k = count === 1 ? 0.3 : i / (count - 1) - 0.5;
    drawStraw(cx + k * 12 * s, top + 54 * s, s, k * 0.7);
  }
}

// 結局：散落在地上的稻草（固定位置，畫面不會跳動）
const STRAW_SCATTER = [[-70, 6, -1.35], [62, 10, 1.2], [-30, 20, -1.6], [96, -4, 1.5], [24, 24, 1.45]];
function drawScatteredStraws(cx, feet, count, s) {
  for (let i = 0; i < Math.min(count, STRAW_SCATTER.length); i++) {
    const [dx, dy, a] = STRAW_SCATTER[i];
    drawStraw(cx + dx * s / 2, feet + dy, s, a);
  }
}
