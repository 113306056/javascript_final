// 施工微壓力：遊戲中的內心獨白、結算畫面的微壓力儀表板、封面的說明卡。參數與台詞在 config.js。

let pressure = null; // 本局統計：{ stopTime, sidestep, noiseTime, phones }
let monologue = null; // { text, timer }
let monologueCd = 0;
let lastLine = "";
let blockedTime = 0; // 這一次被圍籬卡住多久
let saidBlocked = false;

function resetPressure() {
  pressure = { stopTime: 0, sidestep: 0, noiseTime: 0, phones: 0 };
  monologue = null;
  monologueCd = blockedTime = 0;
  saidBlocked = false;
}

// 冒出一句碎念（冷卻中就不說，避免一直洗畫面）
function say(kind) {
  if (monologueCd > 0) return;
  const lines = MONOLOGUE[kind].filter((l) => l !== lastLine);
  lastLine = random(lines);
  monologue = { text: lastLine, timer: MONOLOGUE_TIME };
  monologueCd = MONOLOGUE_COOLDOWN;
}

// 每個影格更新：stopped = 這一格沒有前進；sidestep = 左右移動了幾 px；inNoise = 站在噪音裡
function updatePressure(dt, { stopped, blocked, sidestep, inNoise }) {
  monologueCd = Math.max(0, monologueCd - dt);
  if (monologue) {
    monologue.timer -= dt;
    if (monologue.timer <= 0) monologue = null;
  }
  if (stopped) pressure.stopTime += dt;
  pressure.sidestep += sidestep;
  if (inNoise) pressure.noiseTime += dt;
  if (blocked) {
    blockedTime += dt;
    if (blockedTime > BLOCKED_SAY_TIME && !saidBlocked) {
      saidBlocked = true;
      monologueCd = 0;
      say("blocked");
    }
  } else {
    blockedTime = 0;
    saidBlocked = false;
  }
}

function drawMonologue() {
  if (!monologue) return;
  const fade = Math.min(1, monologue.timer / 0.3);
  const top = PLAYER_Y - player.img.height / 2;
  drawingContext.globalAlpha = fade;
  thoughtBubble(monologue.text, player.x, top - 34);
  drawingContext.globalAlpha = 1;
}

// ---------- 結算：微壓力儀表板 ----------
// 寫在結算背景的三列裡：左邊是這一類壓力的具體消耗，右邊是次數
function drawPressureRows() {
  const p = pressure || { stopTime: 0, sidestep: 0, noiseTime: 0, phones: 0 };
  const rows = [
    ["圍籬擋路", `原地停了 ${p.stopTime.toFixed(1)} 秒`, stats.fence],
    ["噪音干擾", `泡在噪音裡 ${p.noiseTime.toFixed(1)} 秒`, stats.bubble],
    ["人潮推擠", `左右閃避 ${Math.round(p.sidestep / PX_PER_METER)} 公尺`, stats.ped],
  ];
  rows.forEach(([name, detail, count], i) => {
    const y = 183 + i * 56.5;
    SUMMARY_ICONS[i](SUMMARY_ICON_X, y);
    label(name, 352, y, 20, "#a87a1e", { body: true, bold: true }); // 深土黃色
    label(detail, 560, y, 20, INK, { body: true });
    label(`${count} 次`, 943, y, 22, INK, { body: true, bold: true });
  });
  if (p.phones > 0) label(`撿到 ${p.phones} 副耳機`, 640, 498, 16, "#2f8f4e", { body: true, bold: true });
}

// ---------- 結算圖示：每列左邊的小圖，和遊戲裡的障礙物同一套圖 ----------
const SUMMARY_ICON_X = 274; // 圖示中心的 x
const SUMMARY_ICON_H = 34; // 圖示高度上限（px）

// 圖片置中縮放到 SUMMARY_ICON_H 以內；crop 是 [上方透明高度, 可見高度]，只畫看得到的部分
function drawIcon(img, cx, cy, crop = [0, img.height]) {
  const [top, h] = crop;
  const s = Math.min(1, SUMMARY_ICON_H / h);
  const w = img.width * s;
  image(img, Math.round(cx - w / 2), Math.round(cy - (h * s) / 2), Math.round(w), Math.round(h * s), 0, top, img.width, h);
}

const SUMMARY_ICONS = [
  // 圍籬：施工圍籬的中段片
  (x, y) => drawIcon(imgs.fence.b.mid, x, y, [FENCE_SETS.b.top.mid, FENCE_SETS.b.h]),
  // 噪音：跟遊戲裡的氣泡一樣的同心圓
  (x, y) => {
    push();
    noStroke();
    fill(70, 150, 255, 40);
    circle(x, y, 30);
    noFill();
    stroke(CREAM);
    strokeWeight(5);
    circle(x, y, 30);
    stroke(30, 95, 215);
    strokeWeight(2.5);
    for (const d of [32, 20, 9]) circle(x, y, d);
    pop();
  },
  // 人潮：一群停下來聊天的人
  (x, y) => drawIcon(imgs.ped.stop[0], x, y),
];

// 稻草列：站在結算圖下方的橫線上，背了幾根就亮幾根（跟左上角稻草欄同一個畫法）
const SUMMARY_STRAW_Y = 555; // 稻草底部的 y（結算圖的橫線）
const SUMMARY_STRAW_GAP = 40;
const SUMMARY_STRAW_SCALE = 2; // 要整數倍，像素才不會糊（跟左上角稻草欄一樣）
function drawSummaryStraws() {
  for (let i = 0; i < MAX_STRAWS; i++) {
    const full = i < straws;
    const x = 640 + (i - (MAX_STRAWS - 1) / 2) * SUMMARY_STRAW_GAP;
    drawStraw(x, SUMMARY_STRAW_Y, SUMMARY_STRAW_SCALE, full ? (i % 2 ? 0.08 : -0.08) : 0, full ? "full" : "empty");
  }
}

// ---------- 封面說明卡（右上角「i」按鈕打開） ----------
const HOW_CARD = { x: 410, y: 200, w: 460, h: 278 };
const HOW_CARD_SCALE = 0.95; // 說明卡整張縮放
const HOW_CARD_DROP = 24; // 說明卡往下移幾 px
const INFO_BUTTON = { x: 1222, y: 56, r: 30 };
let howOpen = false;

function overInfo(x = mouseX, y = mouseY) {
  return dist(x, y, INFO_BUTTON.x, INFO_BUTTON.y) <= INFO_BUTTON.r + 4;
}

// 圓形「i」：深藍底、奶油色雙框，跟選單按鈕同一套配色
function drawInfoButton() {
  const { x, y, r } = INFO_BUTTON;
  const hover = overInfo() || howOpen;
  push();
  noStroke();
  fill(20, 25, 40, 70);
  circle(x + 3, y + 4, r * 2); // 陰影
  fill(INK);
  circle(x, y, r * 2 + 6);
  fill(CREAM);
  circle(x, y, r * 2);
  fill(hover ? "#2f5f9e" : NAVY);
  circle(x, y, r * 2 - 10);
  pop();
  label("i", x, y + 1, 30, CREAM, { bold: true });
  if (hover && !howOpen) label("遊戲說明", x - 2, y + r + 20, 16, CREAM, { body: true, outline: NAVY });
}

function drawHowToOverlay() {
  push();
  noStroke();
  fill(20, 25, 40, 150);
  rect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  pop();
  drawHowToCard();
  label("點一下任意處，或按空白鍵關閉", 640, HOW_CARD.y + HOW_CARD.h + HOW_CARD_DROP + 24, 18, CREAM, { body: true, outline: NAVY });
}

// 封面的點擊：回傳 true 表示已處理（不要開始遊戲）
function titleInfoClick(x, y) {
  if (howOpen) {
    howOpen = false;
    return true;
  }
  if (overInfo(x, y)) {
    howOpen = true;
    return true;
  }
  return false;
}

function titleInfoKey() {
  if (key === "i" || key === "I") {
    howOpen = !howOpen;
    return true;
  }
  if (howOpen && (key === " " || keyCode === ESCAPE)) {
    howOpen = false;
    return true;
  }
  return false;
}

// 以卡片中心縮放，文字跟著一起縮
function drawHowToCard() {
  const { x, y, w, h } = HOW_CARD;
  push();
  translate(x + w / 2, y + h / 2 + HOW_CARD_DROP);
  scale(HOW_CARD_SCALE);
  translate(-w / 2, -h / 2);
  image(imgs.ui.howCard, 0, 0, w, h);
  label("遊戲說明", 262, 25, 20, CREAM, { bold: true });
  // 內容從緞帶下方開始，不會被標題擋到
  HOW_TO_PLAY.forEach(([head, text], i) => {
    const ly = 80 + i * 27;
    label(head, 88, ly, 16, "#2f5f9e", { body: true, bold: true });
    leftLabel(text, 114, ly, 14, INK);
  });
  pop();
}

function leftLabel(str, x, y, size, col) {
  const ctx = drawingContext;
  ctx.save();
  ctx.font = `${Math.round(size * 1.08)}px ${BODY_FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = col;
  ctx.fillText(str, x, y);
  ctx.restore();
}
