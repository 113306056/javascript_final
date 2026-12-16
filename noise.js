// 噪音泡泡的畫面與聲音、走進泡泡時的「耳鳴」、以及撿耳機。參數在 config.js。
// 這個檔案要在 sketch.js 之後載入（用到 Obstacle 類別）。

let headphoneTimer = 0; // 戴著耳機還剩幾秒
let tinnitus = 0; // 耳鳴強度 0–1，站在泡泡裡會升高，離開就降回 0
let blurLayer = null;

// ---------- 耳機（路上撿的道具） ----------
class Headphones extends Obstacle {
  constructor(x) {
    super("phones", x, 40);
    this.w = 44;
    this.age = random(1);
  }
  update(dt) { this.age += dt; }
  hits(box) {
    const cy = this.y + this.h / 2;
    return this.x + 18 > box.left && this.x - 18 < box.right && cy + 18 > box.top && cy - 18 < box.bottom;
  }
  draw() {
    const cy = this.y + this.h / 2 + Math.sin(this.age * 4) * 3;
    // 底下的光圈，提醒玩家這是可以撿的東西
    push();
    noStroke();
    fill(255, 224, 138, 90 + Math.sin(this.age * 6) * 40);
    circle(this.x, cy, 52);
    pop();
    drawHeadphoneIcon(this.x, cy, 1);
  }
}

function drawHeadphoneIcon(x, y, s) {
  push();
  translate(x, y);
  scale(s);
  noFill();
  stroke(NAVY);
  strokeWeight(5);
  arc(0, 2, 30, 30, PI, TWO_PI);
  stroke("#f28c28");
  strokeWeight(3);
  arc(0, 2, 30, 30, PI + 0.3, TWO_PI - 0.3);
  noStroke();
  fill(NAVY);
  rect(-19, -1, 10, 16, 3);
  rect(9, -1, 10, 16, 3);
  fill("#f28c28");
  rect(-17, 2, 6, 10, 2);
  rect(11, 2, 6, 10, 2);
  pop();
}

function collectHeadphones(o) {
  o.touched = true;
  o.y = CANVAS_HEIGHT + 100; // 撿起來就從畫面移除
  headphoneTimer = HEADPHONE_TIME;
  Sound.pickup();
  Sound.playClip(); // 戴上耳機：播一小段音樂
}

// ---------- 噪音泡泡 ----------
// 泡泡中心的噪音來源：「drill」施工電鑽，「phone」大聲講電話的人
function setupNoiseSource(b) {
  b.source = random() < 0.5 ? "drill" : "phone";
  b.srcImg = random(eggImgs.crowd);
  b.rings = 0;
}

// 每 RING_PERIOD 秒敲一下：擴散一圈並發出聲音，離角色越近越大聲
function updateNoiseSource(b) {
  const rings = Math.floor(b.age / RING_PERIOD);
  if (rings === b.rings) return;
  b.rings = rings;
  const cy = b.y + b.h / 2;
  if (cy < 0 || cy > CANVAS_HEIGHT) return;
  const d = dist(player.x, PLAYER_Y, b.x, cy);
  const vol = 0.3 * Math.max(0, 1 - d / NOISE_HEAR_RANGE);
  if (vol <= 0.01) return;
  if (headphoneTimer > 0) {
    if (!Sound.clipPlaying) Sound.chime(vol * 0.6); // 音樂播放中就不疊叮叮聲
  }
  else Sound.knock(vol, b.source);
}

function drawNoiseBubble(b) {
  const cy = b.y + b.h / 2;
  const r = b.radius;
  const happy = headphoneTimer > 0;
  const hue = (millis() / 8 + b.x) % 360;
  push();
  if (happy) colorMode(HSB, 360, 100, 100, 255);
  const ring = (a) => (happy ? color((hue + a * 120) % 360, 60, 100, 255) : color(30, 95, 215));
  // 底色
  noStroke();
  fill(happy ? color(hue, 35, 100, 60) : color(70, 150, 255, 40));
  circle(b.x, cy, r * 2 - 6);
  // 跟著敲擊節奏往外擴散的同心圓
  noFill();
  const phase = (b.age % RING_PERIOD) / RING_PERIOD;
  for (let i = 0; i < RING_COUNT; i++) {
    const a = (phase + i) / RING_COUNT;
    const c = ring(a);
    c.setAlpha(230 * (1 - a));
    stroke(c);
    strokeWeight(3);
    circle(b.x, cy, Math.max(8, r * 2 * a));
  }
  // 最外圈 = 碰撞範圍
  stroke(happy ? color(hue, 20, 100) : color(CREAM));
  strokeWeight(6);
  circle(b.x, cy, r * 2 - 6);
  stroke(ring(0));
  strokeWeight(3);
  circle(b.x, cy, r * 2 - 3);
  pop();

  const hit = Math.floor(b.age / RING_PERIOD) % 2 === 0 && phase < 0.25; // 敲下去的那一瞬間
  if (b.source === "drill") drawDrill(b.x, cy, hit);
  else drawPhoneTalker(b, cy, hit);
  if (happy) label("♪", b.x + 20, cy - 34 - phase * 10, 22, "#fff8eb", { bold: true, outline: "#c64fa0" });
}

// 施工電鑽：敲下去時整支往下彈、噴出灰塵
function drawDrill(x, cy, hit) {
  const y = cy + (hit ? 4 : 0);
  push();
  noStroke();
  // 三角錐
  fill("#f28c28");
  triangle(x + 22, cy + 18, x + 34, cy + 18, x + 28, cy - 2);
  fill(CREAM);
  rect(x + 25, cy + 6, 6, 3);
  // 電鑽本體
  fill("#5b6476");
  rect(x - 3, y + 6, 6, 14); // 鑽頭
  fill("#f2c230");
  rect(x - 9, y - 14, 18, 22, 3); // 機身
  fill(NAVY);
  rect(x - 16, y - 18, 32, 6, 3); // 握把
  rect(x - 2, y - 26, 4, 8);
  if (hit) {
    fill(220, 205, 180, 220);
    circle(x - 10, cy + 20, 10);
    circle(x + 11, cy + 21, 8);
    circle(x, cy + 24, 7);
  }
  pop();
  if (hit && headphoneTimer <= 0) label("叩！", x - 28, cy - 24, 16, INK, { bold: true, outline: CREAM });
}

// 大聲講電話的人：拿著手機，頭上冒「喂？！」
function drawPhoneTalker(b, cy, hit) {
  const img = b.srcImg;
  const x = Math.round(b.x - img.width / 2);
  const y = Math.round(cy - img.height / 2 + (hit ? -2 : 0));
  image(img, x, y);
  push();
  noStroke();
  fill(NAVY);
  rect(b.x + img.width / 2 - 14, y + 14, 7, 12, 2);
  fill("#a9d3ea");
  rect(b.x + img.width / 2 - 13, y + 16, 5, 7);
  pop();
  if (headphoneTimer <= 0) label(hit ? "喂？！" : "喂？", b.x, y - 10, hit ? 18 : 15, INK, { bold: true, outline: CREAM });
}

// ---------- 耳鳴 ----------
// 站在泡泡裡（沒戴耳機）時耳鳴升高，離開後慢慢恢復
function updateTinnitus(dt, inside) {
  const target = inside && headphoneTimer <= 0 ? 1 : 0;
  const step = dt / TINNITUS_FADE;
  tinnitus = target > tinnitus ? Math.min(1, tinnitus + step) : Math.max(0, tinnitus - step);
  Sound.setMuffled(tinnitus);
}

// 畫面四周模糊：把畫面縮小一半加上模糊，再用中間透明的遮罩貼回去
function drawTinnitus() {
  if (tinnitus <= 0) return;
  const w = CANVAS_WIDTH / 2;
  const h = CANVAS_HEIGHT / 2;
  if (!blurLayer) {
    blurLayer = document.createElement("canvas");
    blurLayer.width = w;
    blurLayer.height = h;
  }
  const g = blurLayer.getContext("2d");
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, w, h);
  g.filter = `blur(${TINNITUS_BLUR}px)`;
  g.drawImage(drawingContext.canvas, 0, 0, w, h);
  g.filter = "none";
  g.globalCompositeOperation = "destination-in";
  const grad = g.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.6);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(0,0,0,1)");
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);

  const ctx = drawingContext;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = tinnitus;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(blurLayer, 0, 0, ctx.canvas.width, ctx.canvas.height);
  // 再蒙上一層淡淡的灰白，像耳朵嗡嗡作響
  const fog = ctx.createRadialGradient(ctx.canvas.width / 2, ctx.canvas.height / 2, ctx.canvas.height * 0.3, ctx.canvas.width / 2, ctx.canvas.height / 2, ctx.canvas.width * 0.6);
  fog.addColorStop(0, "rgba(235,235,245,0)");
  fog.addColorStop(1, "rgba(235,235,245,0.35)");
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
  label("嗡——", 640, 200 + Math.sin(millis() / 120) * 2, 28, "rgba(60,40,30,0.6)", { bold: true, outline: "rgba(255,248,235,0.6)" });
}

// ---------- HUD 與玩家身上的耳機 ----------
function drawHeadphoneHud() {
  if (headphoneTimer <= 0) return;
  const x = 300;
  const y = 50;
  drawHeadphoneIcon(x, y, 1.2);
  const w = 90;
  push();
  noStroke();
  fill(NAVY);
  rect(x + 28, y - 6, w + 4, 14, 7);
  fill("#ffe08a");
  rect(x + 30, y - 4, w * (headphoneTimer / HEADPHONE_TIME), 10, 5);
  pop();
}

function drawPlayerHeadphones() {
  if (headphoneTimer <= 0) return;
  const top = PLAYER_Y - player.img.height / 2;
  drawHeadphoneIcon(player.x, top + 10, 0.9);
}
