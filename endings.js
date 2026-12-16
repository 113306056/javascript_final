// 結局小動畫：畫在對話框上方，對話框文字仍依 specs/ending 逐行出現。
// 抵達（從容／敷衍／煩躁）：走到行政大樓前，朋友打招呼；遲到：衝進教室；壓垮：擦肩後停住。

// 對話開始前的動畫時間
function endingIntro() {
  if (ending === "late") return LATE_WALK_TIME;
  if (ending === "collapsed") return 0;
  return ENDING_WALK_TIME;
}

// 目前出現了幾行文字
function endingLinesShown() {
  const t = endingTimer - endingIntro();
  if (t < 0) return 0;
  return Math.min(ENDINGS[ending].lines.length, 1 + Math.floor(t / LINE_REVEAL_TIME));
}

// 第 n 行出現後經過的秒數（還沒出現回傳 -1）
function sinceLine(n) {
  const t = endingTimer - endingIntro() - (n - 1) * LINE_REVEAL_TIME;
  return t >= 0 ? t : -1;
}

const easeOut = (t) => 1 - (1 - t) * (1 - t);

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
  if (ending === "late") drawLateScene();
  else if (ending === "collapsed") drawCollapseScene();
  else drawGreetingScene();
}

// ---------- 抵達：朋友說早安 ----------
function drawGreetingScene() {
  const t = endingTimer;
  const bg = imgs.bg[STAGES.length - 1];
  image(bg, 0, CANVAS_HEIGHT - bg.height + STAGE_LENGTH); // 路線終點的畫面
  image(vignette, 0, 0);

  const feet = 468;
  const bubbles = ENDING_BUBBLES[ending];
  const friend = eggImgs.friend;
  const me = imgs.player;
  const walk = Math.min(1, t / ENDING_WALK_TIME);
  let meX = lerp(330, 570, easeOut(walk));
  let meDy = 0;
  let friendX = 730;
  let friendDy = 0;

  const t1 = sinceLine(1);
  const t2 = sinceLine(2);
  const t3 = sinceLine(3);
  if (t1 >= 0 && t1 < 0.5) friendDy = -Math.abs(Math.sin(t1 * 2 * PI)) * 10; // 朋友揮手跳一下
  if (t2 >= 0) {
    if (ending === "calm") meDy = t2 < 0.8 ? -Math.abs(Math.sin(t2 * 2.5 * PI)) * 10 : 0;
    if (ending === "curt") meDy = t2 < 0.3 ? 4 : 0; // 點個頭
    if (ending === "annoyed") {
      if (t2 < 0.5) meX += Math.sin(t2 * 70) * 4; // 氣到發抖
      friendX += Math.min(1, t2 / 0.3) * 30; // 朋友嚇得退一步
    }
  }

  drawBig(friend, friendX, feet, null, { dy: friendDy, flip: true });
  drawBig(me, meX, feet, walk < 1 ? t : null, { dy: meDy });
  drawCarriedStraws(meX, headY(me, feet) + meDy, straws, ENDING_SCALE); // 這一路背來的稻草

  const meHead = headY(me, feet) + meDy;
  const friendHead = headY(friend, feet) + friendDy;
  if (t1 >= 0 && t3 < 0) chatBubble(bubbles[0], friendX, friendHead - 8);
  if (t2 >= 0 && t3 < 0) chatBubble(bubbles[1], meX, meHead - 8);
  if (t3 >= 0) thoughtBubble(bubbles[2], meX, meHead - 8);

  if (ending === "calm" && t2 >= 0) floatingNotes(meX + 40, meHead + 10, t2);
  if (ending === "curt" && t3 >= 0) label("？", friendX + 30, friendHead - 10 - Math.min(t3, 0.2) * 40, 30, "#f28c28", { bold: true, outline: CREAM });
  if (ending === "annoyed" && t2 >= 0) {
    if (t3 < 0) angerMark(meX + 34, meHead + 20);
    sweatDrop(friendX - 34, friendHead + 26 + Math.min(t2, 1) * 10);
  }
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

function floatingNotes(x, y, t) {
  for (let k = 0; k < 3; k++) {
    const phase = (t * 0.7 + k / 3) % 1;
    drawingContext.globalAlpha = 1 - phase;
    label(k % 2 ? "♫" : "♪", x + k * 14 + Math.sin((phase + k) * 6) * 6, y - phase * 70, 26, "#2f8f4e", { bold: true, outline: CREAM });
  }
  drawingContext.globalAlpha = 1;
}

// 生氣符號：四個小彎角
function angerMark(x, y) {
  push();
  noFill();
  stroke("#d22f2f");
  strokeWeight(4);
  for (let i = 0; i < 4; i++) {
    const a = HALF_PI * i + QUARTER_PI;
    arc(x + Math.cos(a) * 12, y + Math.sin(a) * 12, 14, 14, a + PI - 0.9, a + PI + 0.9);
  }
  pop();
}

function sweatDrop(x, y) {
  push();
  noStroke();
  fill("#5aa7e6");
  triangle(x - 6, y, x + 6, y, x, y - 14);
  circle(x, y + 2, 13);
  fill(CREAM);
  circle(x - 2, y + 1, 4);
  pop();
}

// ---------- 遲到：衝進教室，全班回頭 ----------
const LATE_SEAT = 7; // 空著的座位（第一排最右邊那張桌子的右側）
let lateCrowd = null;

function drawLateScene() {
  const t = endingTimer;
  if (!lateCrowd) {
    lateCrowd = SEATS.map((s, i) => ({ x: s.x, y: s.y, img: eggImgs.crowd[(i * 7) % eggImgs.crowd.length] }))
      .filter((_, i) => i !== LATE_SEAT);
  }
  const turned = t > 0.5; // 你一出現在門口，全班一起回頭
  const hop = (p) => (turned && t < 0.8 ? Math.abs(Math.sin((t - 0.5) * PI / 0.3)) * 6 : 0);
  const people = lateCrowd.map((p) => ({ ...p, hop: hop(p), mark: turned && t < 2.4 ? "！" : null }));

  // 從門口走進來，再橫走到空位
  const seat = SEATS[LATE_SEAT];
  const doorX = (DOOR.left + DOOR.right) / 2;
  const path = [[doorX, 40], [doorX, seat.y], [seat.x, seat.y]];
  const k = Math.min(1, t / LATE_WALK_TIME) * 2;
  const seg = Math.min(1, Math.floor(k));
  const u = k - seg;
  const from = path[seg];
  const to = path[Math.min(2, seg + 1)];
  const me = {
    x: lerp(from[0], to[0], seg < 2 ? u : 1),
    y: lerp(from[1], to[1], seg < 2 ? u : 1),
    img: imgs.player,
    walk: t,
    moving: t < LATE_WALK_TIME,
  };
  people.push(me);
  // 講台上的老師
  people.push({ x: 300, y: 236, img: eggImgs.crowd[1], hop: hop(), mark: turned && t < 2.4 ? "……" : null });

  drawClassroom(people, "p.128 ～ p.???");
  image(vignette, 0, 0);
  if (sinceLine(2) >= 0) thoughtBubble("第幾頁了？", me.x, me.y - me.img.height - 8);
}

// ---------- 壓垮：有人擦肩，然後停住 ----------
function drawCollapseScene() {
  const index = stageIndex(progress);
  const bg = imgs.bg[index];
  image(bg, 0, Math.round(CANVAS_HEIGHT - bg.height + progress - index * STAGE_LENGTH));
  const me = imgs.player;
  const feet = 470;

  if (!endingReady()) {
    // 第一張：路人從右邊走過來，擦過你的肩
    const t = endingTimer / COLLAPSE_PAUSE;
    dimScreen(90);
    const passer = imgs.ped.block[0];
    const px = lerp(1000, 260, t);
    const bumped = px < 700;
    const jolt = bumped && px > 560 ? Math.sin(endingTimer * 50) * 3 : 0;
    // 背上的稻草；被擦到的那一下，最後一根從肩上滑落到地上
    const bumpAt = (1000 - 700) / (1000 - 260) * COLLAPSE_PAUSE;
    const fall = constrain((endingTimer - bumpAt) / 0.45, 0, 1);
    const top = headY(me, feet);
    drawBig(me, 620 + jolt, feet, null, { angle: bumped ? 0.04 : 0 });
    drawCarriedStraws(620 + jolt, top, MAX_STRAWS - 1, ENDING_SCALE);
    if (fall > 0) drawStraw(lerp(650, 700, fall), lerp(top + 100, feet + 8, fall * fall), ENDING_SCALE, lerp(0.35, 1.45, fall));
    else drawStraw(650, top + 100, ENDING_SCALE, 0.35);
    drawBig(passer, px, feet + 14, endingTimer);
    if (px < 900 && px > 380) chatBubble("借過。", px, headY(passer, feet + 14) - 8);
    image(vignette, 0, 0);
  } else {
    // 第二張：靜止畫面，不播放任何動畫
    dimScreen(170);
    drawScatteredStraws(620, feet - 12, MAX_STRAWS, ENDING_SCALE); // 稻草散了一地
    drawBig(me, 620, feet + 18, null, { angle: 0.22 });
    image(vignette, 0, 0);
  }
}
