// 彩蛋小遊戲「擠出教室」，以及「遲到」結局共用的教室場景。參數在 config.js。
// 玩法：下課鐘響，全班一起往門口擠。每個人腳下是一個碰撞圓，彼此推擠；
// 你可以用方向鍵鑽過人群，按空白鍵喊「借過！」把身邊的人推開一點。

// ---------- 教室配置（俯視、略帶前視角） ----------
const ROOM = { left: 140, right: 1140, wall: 170, bottom: 704 };
const DOOR = { left: 958, right: 1048 };
const EXIT_Y = 96; // 腳底超過這條線就算擠出教室
const FRONT_Y = 285; // 第一排桌子前方的空地
const DESK_W = 130;
const DESK_H = 44;
const DESK_LIFT = 30; // 桌面往上多畫的高度，用來蓋住坐在後面的人的腳
const DESK_COLS = [280, 470, 660, 850];
const DESK_ROWS = [330, 450, 570];
const AISLES = [178, 375, 565, 755, 1003];
const DESKS = DESK_ROWS.flatMap((y) => DESK_COLS.map((x) => ({
  left: x - DESK_W / 2, right: x + DESK_W / 2, top: y - DESK_H / 2, bottom: y + DESK_H / 2,
})));
// 座位在每張桌子後面（畫面上方），一張桌子坐兩人
const SEATS = DESK_ROWS.flatMap((y) => DESK_COLS.flatMap((x) => [
  { x: x - 32, y: y - DESK_H / 2 - EGG_RADIUS - 1 },
  { x: x + 32, y: y - DESK_H / 2 - EGG_RADIUS - 1 },
]));

const ROOM_COLORS = {
  corridor: "#cfc3ab", corridorLine: "#bfb196",
  wall: "#efe3c8", wallShade: "#d9c9a6", baseboard: "#8a5a36",
  board: "#2f5243", boardFrame: "#8a5a36", chalk: "#e8efe6",
  floor: "#dcbc92", plank: "#c9a476",
  side: "#c4ae8a", window: "#a9d3ea", windowFrame: "#f6efe0",
  desk: "#b9834f", deskTop: "#cf9a63", deskEdge: "#7a4c2c", paper: "#fff8eb",
  door: "#9b6a42",
};

const eggImgs = { crowd: [], friend: null };

// 由 sketch.js 的 preload() 呼叫
function preloadExtras() {
  eggImgs.crowd = EGG_CROWD_FILES.map(loadAsset);
  eggImgs.friend = loadAsset(ENDING_FRIEND_FILE);
}

// ======================= 狀態 =======================
let egg = null; // { phase, timer, me, crowd, exited, shoutCd, shoutFx, rank }
let eggResult = null; // 給結算畫面用：{ escaped, rank, title }

function startEgg() {
  const me = makeBody(178, ROOM.bottom - 30, imgs.player, EGG_PLAYER_SPEED, 0);
  me.mass = EGG_PLAYER_MASS;
  me.isPlayer = true;
  const crowd = SEATS.map((s, i) => makeBody(
    s.x + random(-4, 4), s.y,
    eggImgs.crowd[i % eggImgs.crowd.length],
    random(EGG_CROWD_SPEED[0], EGG_CROWD_SPEED[1]),
    random(EGG_CROWD_DELAY),
  ));
  // 走道上也站幾個人
  for (const x of [375, 565, 755]) {
    for (const y of [410, 520, 640]) {
      crowd.push(makeBody(x + random(-6, 6), y, random(eggImgs.crowd), random(EGG_CROWD_SPEED[0], EGG_CROWD_SPEED[1]), random(EGG_CROWD_DELAY)));
    }
  }
  egg = { phase: "intro", timer: 0, me, crowd, exited: 0, shoutCd: 0, shoutFx: 0, rank: 0 };
  eggResult = null;
  scene = "EGG";
  Sound.bell();
}

function makeBody(x, y, img, speed, delay) {
  return { x, y, vx: 0, vy: 0, img, speed, delay, mass: 1, walk: random(STEP_TIME), moving: false, out: false };
}

// ======================= 更新 =======================
function updateEgg(dt) {
  egg.timer += dt;
  if (egg.phase === "intro") {
    if (egg.timer >= EGG_INTRO_TIME) {
      egg.phase = "play";
      egg.timer = 0;
    }
    return;
  }
  if (egg.phase === "done") return;

  const f = dt * 60;
  egg.shoutCd = Math.max(0, egg.shoutCd - dt);
  egg.shoutFx = Math.max(0, egg.shoutFx - dt);
  steerPlayer();
  for (const a of egg.crowd) steerCrowd(a, f);

  const bodies = [egg.me, ...egg.crowd.filter((a) => !a.out)];
  for (const b of [egg.me, ...egg.crowd]) {
    b.px = b.x;
    b.py = b.y;
    b.x += b.vx * f;
    b.y += b.vy * f;
  }
  for (let i = 0; i < 3; i++) {
    separate(bodies);
    for (const b of bodies) collideRoom(b);
  }
  for (const b of [egg.me, ...egg.crowd]) {
    b.moving = Math.hypot(b.x - b.px, b.y - b.py) > 0.3 * f;
    if (b.moving) b.walk += dt;
  }
  const steps = Math.floor(egg.me.walk / STEP_TIME);
  if (steps !== egg.lastStep) Sound.step();
  egg.lastStep = steps;

  for (const a of egg.crowd) {
    if (!a.out && a.y < EXIT_Y) {
      a.out = true;
      egg.exited++;
    }
  }
  egg.crowd = egg.crowd.filter((a) => a.y > -10);

  if (egg.me.y < EXIT_Y) endEgg(true);
  else if (egg.timer >= EGG_TIME) endEgg(false);
}

function endEgg(escaped) {
  egg.phase = "done";
  egg.timer = 0;
  egg.rank = egg.exited + 1;
  const title = escaped ? EGG_RATINGS.find(([max]) => egg.rank <= max)[1] : "被人潮留在教室";
  eggResult = { escaped, rank: egg.rank, title };
  if (escaped) Sound.arrive();
  else Sound.collapse();
}

function steerPlayer() {
  const me = egg.me;
  let ix = (keyIsDown(RIGHT_ARROW) || keyIsDown(68) ? 1 : 0) - (keyIsDown(LEFT_ARROW) || keyIsDown(65) ? 1 : 0);
  let iy = (keyIsDown(DOWN_ARROW) || keyIsDown(83) ? 1 : 0) - (keyIsDown(UP_ARROW) || keyIsDown(87) ? 1 : 0);
  // 觸控：往手指按住的位置走
  const t = touches.find((p) => p.y > 110);
  if (t) {
    ix = t.x - me.x;
    iy = t.y - me.y;
    if (Math.hypot(ix, iy) < 12) ix = iy = 0;
  }
  const len = Math.hypot(ix, iy);
  me.vx = len ? (ix / len) * me.speed : 0;
  me.vy = len ? (iy / len) * me.speed : 0;
}

function steerCrowd(a, f) {
  if (a.out) { // 出了門就往走廊上方走掉
    a.vx = 0;
    a.vy = -a.speed;
    return;
  }
  if (egg.timer < a.delay) {
    a.vx *= 0.8;
    a.vy *= 0.8;
    return;
  }
  const [tx, ty] = crowdTarget(a);
  const dx = tx - a.x;
  const dy = ty - a.y;
  const d = Math.hypot(dx, dy) || 1;
  const k = Math.min(1, 0.12 * f);
  a.vx += ((dx / d) * a.speed - a.vx) * k;
  a.vy += ((dy / d) * a.speed - a.vy) * k;
}

// 先走到最近的走道，沿走道往前，到了前方空地再朝門口走
function crowdTarget(a) {
  if (a.y > FRONT_Y) {
    const ax = AISLES.reduce((best, x) => (Math.abs(x - a.x) < Math.abs(best - a.x) ? x : best));
    if (Math.abs(a.x - ax) > 12) return [ax, a.y];
    return [ax, FRONT_Y - 40];
  }
  return [(DOOR.left + DOOR.right) / 2, EXIT_Y - 60];
}

// 「借過！」：把身邊的人往外推
function eggShout() {
  if (egg.phase !== "play" || egg.shoutCd > 0) return;
  egg.shoutCd = EGG_SHOUT_COOLDOWN;
  egg.shoutFx = 0.8;
  Sound.push();
  for (const a of egg.crowd) {
    const dx = a.x - egg.me.x;
    const dy = a.y - egg.me.y;
    const d = Math.hypot(dx, dy);
    if (d === 0 || d > EGG_SHOUT_RADIUS) continue;
    const p = EGG_SHOUT_FORCE * (1 - d / EGG_SHOUT_RADIUS);
    a.vx += (dx / d) * p;
    a.vy += (dy / d) * p;
  }
}

// ======================= 碰撞 =======================
function separate(bodies) {
  const min = EGG_RADIUS * 2;
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d >= min) continue;
      if (d < 0.01) {
        dx = random(-1, 1);
        dy = random(-1, 1);
        d = Math.hypot(dx, dy);
      }
      const wa = 1 / a.mass;
      const wb = 1 / b.mass;
      const s = (min - d) / (wa + wb);
      a.x -= (dx / d) * s * wa;
      a.y -= (dy / d) * s * wa;
      b.x += (dx / d) * s * wb;
      b.y += (dy / d) * s * wb;
    }
  }
}

function collideRoom(b) {
  const r = EGG_RADIUS;
  b.x = constrain(b.x, ROOM.left + r, ROOM.right - r);
  b.y = Math.min(b.y, ROOM.bottom - r);
  // 前方牆壁：只有門口可以通過
  const inDoor = b.x > DOOR.left + r * 0.6 && b.x < DOOR.right - r * 0.6;
  if (b.y < ROOM.wall + r && !inDoor && b.y > ROOM.wall - r) b.y = ROOM.wall + r;
  if (b.y < ROOM.wall) b.x = constrain(b.x, DOOR.left + r, DOOR.right - r);
  for (const k of DESKS) {
    const cx = constrain(b.x, k.left, k.right);
    const cy = constrain(b.y, k.top, k.bottom);
    const dx = b.x - cx;
    const dy = b.y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= r) continue;
    if (d > 0) {
      b.x = cx + (dx / d) * r;
      b.y = cy + (dy / d) * r;
    } else {
      b.y = k.top - r; // 圓心在桌子裡：往上推出去
    }
  }
}

// ======================= 繪圖 =======================
// people：{ x, y（腳底）, img, walk, moving, isPlayer, hop, mark }
function drawClassroom(people, boardText = "下課！") {
  push();
  noStroke();
  // 走廊
  fill(ROOM_COLORS.corridor);
  rect(0, 0, CANVAS_WIDTH, 92);
  fill(ROOM_COLORS.corridorLine);
  for (let x = 0; x < CANVAS_WIDTH; x += 64) rect(x, 0, 2, 92);
  // 前方牆壁與黑板
  fill(ROOM_COLORS.wall);
  rect(0, 92, CANVAS_WIDTH, ROOM.wall - 92);
  fill(ROOM_COLORS.wallShade);
  rect(0, 92, CANVAS_WIDTH, 6);
  fill(ROOM_COLORS.baseboard);
  rect(0, ROOM.wall - 8, CANVAS_WIDTH, 8);
  fill(ROOM_COLORS.boardFrame);
  rect(380, 100, 528, 60);
  fill(ROOM_COLORS.board);
  rect(386, 106, 516, 48);
  // 門口（打開的門）
  fill(ROOM_COLORS.corridor);
  rect(DOOR.left, 92, DOOR.right - DOOR.left, ROOM.wall - 92);
  fill(ROOM_COLORS.door);
  rect(DOOR.left - 8, 88, 8, ROOM.wall - 88);
  rect(DOOR.right, 88, 8, ROOM.wall - 88);
  rect(DOOR.right + 8, 96, 26, ROOM.wall - 104); // 門板往外推開
  // 地板
  fill(ROOM_COLORS.floor);
  rect(ROOM.left, ROOM.wall, ROOM.right - ROOM.left, CANVAS_HEIGHT - ROOM.wall);
  fill(ROOM_COLORS.plank);
  for (let y = ROOM.wall + 24, row = 0; y < CANVAS_HEIGHT; y += 24, row++) {
    rect(ROOM.left, y, ROOM.right - ROOM.left, 2);
    for (let x = ROOM.left + (row % 2 ? 60 : 0); x < ROOM.right; x += 120) rect(x, y - 22, 2, 22);
  }
  // 左右牆與窗戶
  fill(ROOM_COLORS.side);
  rect(0, ROOM.wall, ROOM.left, CANVAS_HEIGHT - ROOM.wall);
  rect(ROOM.right, ROOM.wall, CANVAS_WIDTH - ROOM.right, CANVAS_HEIGHT - ROOM.wall);
  for (const y of [250, 420, 590]) {
    fill(ROOM_COLORS.windowFrame);
    rect(ROOM.right + 30, y, 70, 110);
    fill(ROOM_COLORS.window);
    rect(ROOM.right + 36, y + 6, 27, 98);
    rect(ROOM.right + 67, y + 6, 27, 98);
  }
  pop();
  label(boardText, 644, 131, 26, ROOM_COLORS.chalk, { bold: true });

  // 桌子與人依腳底位置由遠到近畫
  const items = [
    ...DESKS.map((k) => ({ y: k.bottom, draw: () => drawDesk(k) })),
    ...people.map((p) => ({ y: p.y, draw: () => drawPerson(p) })),
  ].sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
  for (const p of people) if (p.mark) drawMark(p);
}

function drawDesk(k) {
  push();
  noStroke();
  fill(ROOM_COLORS.deskEdge);
  rect(k.left, k.top - DESK_LIFT, DESK_W, DESK_H + DESK_LIFT, 3);
  fill(ROOM_COLORS.deskTop);
  rect(k.left + 3, k.top - DESK_LIFT + 3, DESK_W - 6, DESK_LIFT + 10, 2);
  fill(ROOM_COLORS.desk);
  rect(k.left + 3, k.top + 13, DESK_W - 6, DESK_H - 16);
  fill(ROOM_COLORS.paper);
  rect(k.left + 18, k.top - DESK_LIFT + 9, 26, 18);
  rect(k.right - 46, k.top - DESK_LIFT + 11, 22, 16);
  pop();
}

function drawPerson(p) {
  const img = p.img;
  const x = Math.round(p.x - img.width / 2);
  const y = Math.round(p.y - img.height - (p.hop || 0));
  if (p.alpha !== undefined) drawingContext.globalAlpha = p.alpha;
  if (p.moving) drawWalker(img, x, y, p.walk, LEG_HEIGHT);
  else image(img, x, y);
  drawingContext.globalAlpha = 1;
}

// 人物頭上的「！」
function drawMark(p) {
  label(p.mark, p.x, p.y - p.img.height - 16 - (p.hop || 0), 24, "#f28c28", { bold: true, outline: CREAM });
}

// 玩家頭上的小箭頭，在人群中比較好找
function drawYouMarker(p) {
  const y = p.y - p.img.height - 22 + Math.sin(millis() / 150) * 3;
  push();
  fill("#ffe08a");
  stroke(NAVY);
  strokeWeight(3);
  triangle(p.x - 9, y - 8, p.x + 9, y - 8, p.x, y + 4);
  pop();
  label("你", p.x, y - 22, 16, "#ffe08a", { bold: true, outline: NAVY });
}

function drawEgg() {
  const people = [egg.me, ...egg.crowd];
  drawClassroom(people);
  drawYouMarker(egg.me);
  if (egg.shoutFx > 0) {
    const t = 1 - egg.shoutFx / 0.8;
    push();
    noFill();
    stroke(255, 248, 235, 220 * (1 - t));
    strokeWeight(4);
    circle(egg.me.x, egg.me.y - 20, EGG_SHOUT_RADIUS * 2 * (0.4 + t * 0.6));
    pop();
    chatBubble("借過！", egg.me.x, egg.me.y - egg.me.img.height - 40);
  }
  image(vignette, 0, 0);

  // HUD：時鐘放左上，旁邊寫已經擠出去幾個人
  const left = egg.phase === "play" ? Math.max(0, Math.ceil(EGG_TIME - egg.timer)) : egg.phase === "intro" ? EGG_TIME : 0;
  const hurry = egg.phase === "play" && left <= 5;
  image(imgs.ui.clock, 10, 0);
  label(formatTime(left), 10 + 194, 54, 32, hurry ? "#d22f2f" : INK, { bold: true });
  label(`已經擠出去 ${egg.exited} 人`, 190, 132, 20, CREAM, { body: true, bold: true, outline: NAVY });
  label("方向鍵／WASD 移動　空白鍵：借過！", 640, 690, 18, CREAM, { body: true, bold: true, outline: NAVY });

  if (egg.phase === "intro") {
    dimScreen(110);
    image(imgs.ui.stageBanner, 450, 250);
    label("彩蛋：下課了！", 640, 330, 26, INK, { bold: true });
    label("（一堂課過去了……）", 640, 226, 20, CREAM, { body: true, outline: NAVY });
    label("全班都在擠門口，你能第幾個出去？", 640, 362, 14, INK, { body: true });
  } else if (egg.phase === "done") {
    dimScreen(140);
    image(imgs.ui.menuPanel, 446, 225);
    const r = eggResult;
    label(r.escaped ? `你是第 ${r.rank} 個擠出教室的人` : "下課 30 秒，你還在教室裡", 640, 300, 22, INK, { body: true, bold: true });
    label(r.title, 640, 350, 30, "#2f8f4e", { bold: true });
    label(r.escaped ? "（門口那幾秒，大家都一樣急）" : "（不急，反正下一堂也在這間）", 640, 400, 16, INK, { body: true });
    if (egg.timer > 0.8) label("按空白鍵或點一下畫面繼續", 640, 520, 18, CREAM, { body: true, bold: true, outline: NAVY });
  }
}

function dimScreen(alpha) {
  push();
  noStroke();
  fill(20, 25, 40, alpha);
  rect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  pop();
}

// 空白鍵或點擊
function eggPressed(x, y, isTouch) {
  if (egg.phase === "intro") {
    egg.phase = "play";
    egg.timer = 0;
  } else if (egg.phase === "play") {
    // 手機：點自己身上喊「借過！」
    if (!isTouch || dist(x, y, egg.me.x, egg.me.y - 30) < 60) eggShout();
  } else if (egg.timer > 0.8) {
    scene = "SUMMARY";
  }
}
