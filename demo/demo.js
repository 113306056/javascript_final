// Demo 介紹影片的分鏡。在 ad/film.js 之後載入：沿用它的鏡頭、像素大字、圍籬轉場，換掉分鏡。
// 三個場景是同一局從頭玩到尾的完整一局：照遊戲原本的速度、倒數、碰撞規則，只有說明時會暫停畫面。
// 旁白與字幕在 lines.json。預覽：在專案根目錄開 python3 -m http.server，再開 /demo/?t=50 或 /demo/?play=1

const FPS = 60;
drawEndingStamp = GAME.drawEndingStamp;
leftLabel = (str, x, y, size, col) => { // 不使用金萱字體（授權不可轉交）
  const c = drawingContext;
  c.save();
  c.font = `500 ${Math.round(size * 1.08)}px ${FONT}`;
  c.textAlign = "left"; c.textBaseline = "middle"; c.fillStyle = col;
  c.fillText(str, x, y);
  c.restore();
};
const rawLabel = label;
let hide = null; // 這個場景不要畫的文字
label = (str, ...a) => { if (!(hide && hide.test(str))) rawLabel(str, ...a); };
scrollSpeed = () => lerp(SCROLL_SPEED_START, SCROLL_SPEED_MAX, Math.min(1, progress / ROUTE_LENGTH)); // 遊戲原速
post = () => {};

// ---------- 聲音事件：遊戲呼叫的每個音都記下來，交給 audio.py 合成 ----------
let LOG = null;
const log = (e) => { if (LOG) LOG.push({ t: T + (e.at || 0), ...e }); };
Sound.tone = (f, d, o = {}) => log({ k: "tone", f, d, type: o.type || "sine", vol: o.vol ?? 0.3, at: o.at || 0, to: o.slideTo || null });
Sound.burst = (d, o = {}) => log({ k: "burst", d, vol: o.vol ?? 0.3, at: o.at || 0, f: o.filter ?? 1200, q: o.q ?? 1 });
Sound.setMuffled = (v) => { if (v > 0) log({ k: "muffle", v }); };
Object.defineProperty(Sound, "clipPlaying", { value: false });

// ---------- 時間軸：遊玩段落的長度由模擬決定，其餘場景接在後面 ----------
const S = {};
const END = {};
let LINES = [], WALLS = [];
function buildTimeline(lines) {
  const seq = (list, t) => { for (const [k, d] of list) { S[k] = t; t = +(t + d).toFixed(3); END[k] = t; } return t; };
  let t = seq([["intro", 6], ["title", 11.6], ["how", 8.4], ["keys", 7.8], ["straws", 13.8]], 0);
  S.run = t;
  planRun();
  t = END.run = +(t + run.length / 60 + 0.35).toFixed(3);
  t = seq([["five", 8.2], ["calm", 8.2], ["curt", 8.2], ["annoyed", 8.2], ["late", 8.4], ["collapsed", 10.4]], t);
  S.egg = t;
  planEgg();
  S.eggDone = +(t + eggRun.doneAt / 60).toFixed(3);
  t = END.egg = S.eggDone + 5.4;
  t = seq([["summary", 16.6], ["end", 8.4]], t);
  LINES = lines.map((l) => ({ ...l, t: +((l.s ? S[l.s] : l.f ? S.run + run.freezeAt[l.f] / 60 : S.run + run.atProgress(l.p) / 60) + l.at).toFixed(3) }));
  WALLS = [S.how, S.run, S.five, S.egg, S.summary, S.end];
  CUES = { fps: FPS, bpm: MUSIC_BPM, duration: Math.ceil(t * FPS) / FPS, hits: {}, scenes: S, walls: [] };
}

// ======================= 完整一局 =======================
// items：[種類, 路線進度到多少時碰到角色, 設定]；path：[路線進度, 角色要走到的 x]
const G = (n) => n - 1; // group_stop 編號 → imgs.ped.stop 的索引（09 缺號）
const ITEMS = [
  ["ped", 700, { kind: "stop", i: G(1), x: 590, id: "stop" }],
  ["ped", 1130, { kind: "block", i: 0, x: 462, id: "block" }],
  ["fence", 1600, { gap: 470, w: 118, id: "fence" }],
  ["fence", 2180, { gap: 630, w: 120 }],
  ["ped", 2560, { kind: "stop", i: 15, x: 520 }],
  ["ped", 2780, { kind: "stop", i: G(5), x: 700 }],
  ["ped", 3330, { kind: "stop", i: G(3), x: 690 }],
  ["fence", 3680, { gap: 580, w: 112 }],
  ["bubble", 4120, { x: 600, src: "drill", c: 1, id: "bubble" }],
  ["phones", 4480, { x: 700, id: "phones" }],
  ["bubble", 4800, { x: 640, src: "phone", c: 2 }],
  ["fence", 5180, { gap: 445, w: 115 }],
  ["bubble", 5440, { x: 500, src: "drill", c: 3 }],
  ["ped", 5700, { kind: "stop", i: G(8), x: 520 }],
  ["ped", 6130, { kind: "stop", i: 9, x: 560 }],
  ["ped", 6330, { kind: "stop", i: G(6), x: 760 }],
  ["ped", 6560, { kind: "stop", i: 11, x: 515 }],
  ["ped", 6800, { kind: "stop", i: G(7), x: 780 }],
  ["fence", 7110, { gap: 460, w: 116, id: "pair" }],
  ["fence", 7330, { gap: 700, w: 116, id: "pair2" }],
  ["ped", 7620, { kind: "block", i: 3, x: 640 }],
  ["ped", 7780, { kind: "stop", i: 12, x: 800 }],
  ["ped", 7960, { kind: "stop", i: G(4), x: 500 }],
  ["ped", 8350, { kind: "stop", i: 13, x: 790 }],
  ["ped", 8470, { kind: "stop", i: G(2), x: 490 }],
  ["ped", 8660, { kind: "stop", i: 10, x: 790 }],
  ["ped", 8880, { kind: "stop", i: 17, x: 500 }],
];
const PATH = [[0, 640], [560, 694], [1270, 640], [1400, 528], [1760, 560], [2200, 690], [2600, 570], [3150, 560], [3500, 636], [3850, 620], [4250, 700], [4620, 640], [5010, 502], [5260, 700], [6000, 690], [6190, 620], [6950, 518], [7160, 758], [7430, 680], [7850, 650]];
const WAIT_FROM = 2060, WAIT_SECS = 3.4; // 示範撞圍籬：撞上、愣住找缺口，過幾秒才移過去
const DASH_AT = 59.6; // 第幾秒開始按住 ↑
// 暫停說明：[名稱, 進度, 秒數, 標的 id, 說明卡]
const FREEZES = [
  ["stop", 490, 3.5, "stop", ["停住的人", "障礙", "聚在路中間聊天", "站著不動，從旁邊繞過"]],
  ["block", 880, 3.5, "block", ["不讓路的人", "障礙", "看到你還是走過來", "會慢慢靠近，要提早閃"]],
  ["fence", 1330, 3.7, "fence", ["施工圍籬", "障礙", "整條路只留一個缺口", "對準缺口才過得去"]],
  ["bubble", 3880, 6.8, "bubble", ["噪音泡泡", "障礙", "電鑽和講電話的人", "耳鳴、畫面晃、走更慢"]],
  ["phones", 4270, 3.6, "phones", ["耳機", "道具", "撿到就自動戴上", "6 秒內不怕噪音"]],
  ["pair", 6930, 3.6, "pair", ["連續圍籬", "障礙", "兩座缺口一左一右", "鑽過一個馬上換邊"]],
];
const run = { freezeAt: {}, freezes: [], prog: [] };

function makeRunItem([type, , o]) {
  const ob = makeItem([type, 0, { ...o, stage: 0 }], 0);
  if (type === "fence") {
    const st = STAGES[o.stageOf];
    const f = new Fence(st.lane, o.gap, o.w);
    f.y = -10 - f.h; f.id = o.id;
    return f;
  }
  ob.y = -10 - ob.h; ob.id = o.id;
  if (type === "ped") ob.chat = o.kind === "stop" ? PED_CHATTER[(o.i * 3) % PED_CHATTER.length] : null;
  return ob;
}
const PLAYER_TOP = () => PLAYER_Y - imgs.player.height / 2;
updateSpawns = () => { // 依路線進度放障礙物，取代隨機生成
  while (run.next < ITEMS.length && progress >= ITEMS[run.next][1] - PLAYER_TOP() - 10) {
    const it = ITEMS[run.next++];
    it[2].stageOf = stageIndex(it[1]);
    obstacles.push(makeRunItem(it));
  }
};
finish = (key) => { run.done = key; run.snap = { straws, stats: { ...stats }, pressure: { ...pressure }, elapsed, key }; };

function runReset() {
  seed(500);
  resetGame();
  keys.clear();
  run.step = run.next = 0;
  run.done = null; run.dashed = false; run.hitAt = 0;
}
function runStep() {
  if (run.done) return;
  seed(501, run.step);
  let tx = 640;
  for (const [p, x] of PATH) if (progress >= p) tx = x;
  if (progress > WAIT_FROM && progress < 2560) {
    if (straws && !run.hitAt) run.hitAt = elapsed;
    tx = run.hitAt && elapsed > run.hitAt + WAIT_SECS ? 690 : 560;
  }
  keys.clear();
  const d = tx - player.x;
  if (Math.abs(d) > PLAYER_SPEED) keys.add(d > 0 ? RIGHT_ARROW : LEFT_ARROW);
  if (elapsed > DASH_AT && !run.dashed) keys.add(UP_ARROW);
  updateGame(1 / 60);
  if (dashTimer > 0) run.dashed = true;
  run.step++;
}
// 先空跑一次：找出每個進度在影片中的時間、哪裡要暫停
function planRun() {
  runReset();
  run.trace = [];
  while (!run.done && run.step < 9000) { run.prog[run.step] = progress; run.trace.push([progress, elapsed, straws]); runStep(); }
  const steps = run.step;
  const find = (p) => run.prog.findIndex((v) => v >= p);
  const list = FREEZES.map(([name, p, d, id, card]) => ({ name, step: find(p), n: Math.round(d * 60), id, card }));
  list.push({ name: "hurry", step: run.trace.findIndex(([, e]) => TIME_LIMIT - e <= HURRY_TIME), n: 0 });
  list.sort((a, b) => a.step - b.step);
  let extra = 0;
  for (const f of list) { f.at = f.step + extra; extra += f.n; run.freezeAt[f.name] = f.at; }
  run.freezes = list;
  run.length = steps + extra;
  run.atProgress = (p) => frameOfStep(find(p));
  run.plan = steps;
}
const frameOfStep = (s) => s + run.freezes.reduce((a, f) => a + (f.step < s ? f.n : 0), 0);
// 影片第 n 格對應到模擬第幾步（暫停期間停在同一步）
function stepOfFrame(n) {
  let cut = 0;
  for (const f of run.freezes) {
    if (n <= f.at) break;
    cut += Math.min(f.n, n - f.at);
  }
  return n - cut;
}
let active = null;
function runTo(frame) {
  const n = Math.min(run.plan, stepOfFrame(frame));
  if (active !== "run" || run.step > n) { const l = LOG; LOG = null; runReset(); active = "run"; while (run.step < n - 1) runStep(); LOG = l; }
  while (run.step < n && !run.done) runStep();
}
function ensureSnap() { if (!run.snap) { runReset(); while (!run.done) runStep(); active = null; } return run.snap; }

// 取景框與說明卡
function focusBox(o) {
  if (o.id === "pair") { const b = obstacles.find((q) => q.id === "pair2"); return { x: 650, y: ((b ? b.y : o.y) + o.bottom) / 2, w: 530, h: o.bottom - (b ? b.y : o.y) + 34 }; }
  if (o.type === "fence") return { x: 600, y: o.y + o.h / 2, w: 370, h: o.h + 30 };
  if (o.type === "bubble") return { x: o.x, y: o.y + o.h / 2, w: 136, h: 136 };
  return { x: o.x, y: o.y + o.h / 2, w: (o.w || 60) + 26, h: o.h + 28 };
}
function drawFocus(b, k) {
  const c = drawingContext;
  c.save();
  c.fillStyle = `rgba(20,25,40,${0.42 * k})`;
  c.beginPath();
  c.rect(-400, -400, 2400, 1800);
  c.rect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
  c.fill("evenodd");
  c.restore();
  const g = (1 - k) * 40 + Math.sin(T * 5) * 2, w = b.w / 2 + g, h = b.h / 2 + g;
  push();
  noStroke();
  for (const [col, p] of [[INK, 2], ["#ffe08a", 0]]) {
    fill(col);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const x = b.x + sx * w, y = b.y + sy * h;
      rect(x - (sx > 0 ? 20 : 0) - p, y - 2 - p, 20 + p * 2, 4 + p * 2);
      rect(x - 2 - p, y - (sy > 0 ? 20 : 0) - p, 4 + p * 2, 20 + p * 2);
    }
  }
  pop();
}
function infoCard([name, kind, l1, l2], cx, cy, k) {
  const good = kind === "道具";
  push();
  drawingContext.globalAlpha = Math.min(1, k * 2);
  translate(cx + (1 - backOut(k, 1.4)) * 300, cy);
  scale(1.12);
  image(imgs.ui.menuPanel, -194, -130);
  label(kind, 0, -105, 20, good ? "#ffe08a" : CREAM, { bold: true });
  label(name, 0, -42, 38, good ? "#2f8f4e" : "#c0503a", { bold: true });
  label(l1, 0, 14, 22, INK, { bold: true });
  label(l2, 0, 50, 22, INK, { bold: true });
  label(good ? "對你有幫助" : "碰到：稻草 +1", 0, 92, 20, good ? "#2f8f4e" : "#8a5a36", { bold: true });
  drawingContext.globalAlpha = 1;
  pop();
}

// 鍵盤提示：按下去的鍵會變黃
function keycap(ch, x, y, w, on, s = 1) {
  push();
  translate(x, y + (on ? 3 : 0));
  scale(s);
  noStroke();
  fill(INK); rect(-w / 2 - 3, -25, w + 6, on ? 50 : 54, 8);
  fill(on ? "#e0a83a" : "#d9c9a6"); rect(-w / 2, -22, w, on ? 44 : 48, 6);
  fill(on ? "#ffe08a" : CREAM); rect(-w / 2, -22, w, 40, 6);
  label(ch, 0, -2, 22, INK, { bold: true });
  pop();
}
function keyHud(x, y, s = 1, space = null) {
  const a = [["←", -56, 0, LEFT_ARROW], ["→", 56, 0, RIGHT_ARROW], ["↑", 0, -56, UP_ARROW], ["↓", 0, 0, DOWN_ARROW]];
  push();
  translate(x, y); scale(s);
  for (const [c, dx, dy, k] of a) if (k !== DOWN_ARROW || space !== null) keycap(c, dx, dy, 46, keys.has(k));
  if (space !== null) keycap("空白鍵", -190, 0, 150, space);
  pop();
}

function sPlay(t, u) {
  const frame = Math.round(u * 60);
  runTo(frame);
  const fz = run.freezes.find((f) => f.n && frame >= f.at && frame < f.at + f.n);
  let k = 0, box = null;
  if (fz) {
    const a = (frame - fz.at) / 60, d = fz.n / 60;
    k = easeInOut(prog(a, 0, 0.4)) * (1 - easeInOut(prog(a, d - 0.35, d)));
    box = focusBox(obstacles.find((o) => o.id === fz.id));
  }
  const z = box ? lerp(1, constrain(480 / box.w, 1.04, 1.75), k) : 1;
  const vx = box ? lerp(640, box.x + 250 / z, k) : 640, vy = box ? lerp(360, box.y + 10, k) : 360;
  const sh = fz ? 0 : (noiseTimer > 0 ? SHAKE_AMPLITUDE : 0) + tinnitus * TINNITUS_SHAKE;
  const bg = imgs.bg[stageIndex(progress)];
  withCamera(z, vx, vy, sh, () => {
    drawBg(bg, CANVAS_HEIGHT - bgHeight(bg) + progress - stageIndex(progress) * STAGE_LENGTH);
    const feet = PLAYER_Y + player.img.height / 2;
    const sorted = [...obstacles].sort((a, b) => a.bottom - b.bottom);
    for (const o of sorted) if (o.bottom <= feet) drawFaded(o);
    drawPlayer();
    drawPlayerHeadphones();
    for (const o of sorted) if (o.bottom > feet) drawFaded(o);
    for (const o of sorted) if (o.drawChat) o.drawChat();
    drawHitFx();
    drawMonologue();
    if (box) drawFocus(box, k);
  });
  image(vignette, 0, 0);
  drawTinnitus();
  if (fadeTimer > 0) dimScreen(255 * (fadeTimer / STAGE_FADE_TIME));
  if (k < 1) { drawingContext.globalAlpha = 1 - k; drawHud(); drawMenu(); if (!fz) keyHud(1150, 600); drawingContext.globalAlpha = 1; }
  if (fz) infoCard(fz.card, fz.id === "pair" ? 1070 : 960, 350, prog((frame - fz.at) / 60, 0.2, 0.6) * (1 - prog((frame - fz.at) / 60, fz.n / 60 - 0.3, fz.n / 60)));
}

// ======================= 開頭、規則 =======================
function sIntro(t, u) {
  introTimer = (u * INTRO_END) / 6;
  hide = /跳過/;
  if (LOG) { const b = Math.floor(introTimer / 0.25); if (introTimer < INTRO_RUN_AT - 0.3 && b !== introBeeps && b % 4 !== 3) Sound.tone(1760, 0.08, { type: "square", vol: 0.12 }); introBeeps = b; }
  if (u === 0) introTimer = 0.4; // 第一格不要全黑，當縮圖也看得懂
  drawIntro();
}
function sTitle2(t, u) {
  cam(1.1 - 0.06 * easeOutC(prog(u, 0, 3)), 640, 372, 10 * decay(u, 0.3, 0.4), () => image(imgs.title, 0, 0));
  drawPetals(t, 24, ["#ffd0d8", "#f2a6b8", CREAM], { wind: 45, speed: 80 });
  burst(640, 220, u - 0.3, 40, 360, [YELLOW, CREAM, ORANGE, "#ffffff"], 22);
  logo(t, S.title + 0.3, 208);
  const a = S.title + 4.6;
  big("70 秒", 640, 540, 84, { align: 0.5, tIn: a, col: YELLOW });
  big("穿過三段施工路，趕進教室", 640, 620, 48, { align: 0.5, tIn: a + 0.8, step: 0.03 });
  flash(255 * decay(u, 0.3, 0.2));
}
function cursor(x, y, down) {
  push(); translate(x, y); scale(down ? 0.88 : 1);
  stroke(INK); strokeWeight(3); fill(CREAM);
  beginShape(); for (const [a, b] of [[0, 0], [0, 34], [9, 26], [15, 39], [22, 36], [16, 23], [28, 23]]) vertex(a, b); endShape(CLOSE);
  pop();
}
function sHow(t, u) {
  const open = u > 1.2;
  howOpen = open;
  hide = /空白鍵/;
  const k = easeInOut(prog(u, 1.35, 1.95));
  withCamera(lerp(1, 1.85, k), 640, lerp(360, 372, k), 0, () => {
    drawTitle();
    if (open) {
      const i = Math.min(HOW_TO_PLAY.length - 1, Math.floor((u - 2.1) / 0.95)); // 逐行亮起
      if (u > 2.1) {
        const y = 363 + (80 + i * 27 - HOW_CARD.h / 2) * HOW_CARD_SCALE;
        push(); noStroke(); blendMode(MULTIPLY); fill(255, 224, 138); rect(452, y - 12, 376, 24, 5); blendMode(BLEND); pop();
      }
    }
  });
  howOpen = false;
  const m = easeInOut(prog(u, 0.3, 1.05));
  if (u < 1.6) cursor(lerp(760, 1222, m), lerp(470, 58, m), u > 1.08 && u < 1.25);
  if (LOG && Math.abs(u - 1.2) < 0.005) { Sound.tone(880, 0.06, { type: "square", vol: 0.1 }); Sound.tone(1175, 0.1, { type: "square", vol: 0.1, at: 0.06 }); }
}

// 操作示範：空的路上左右走、集氣、衝刺
const keySim = { step: 0 };
function sKeys(t, u) {
  const n = Math.round(u * 60);
  if (active !== "keys" || keySim.step > n) { const l = LOG; LOG = null; seed(40); resetGame(); run.next = 999; fadeTimer = bannerTimer = 0; progress = 900; player.x = 600; keySim.step = 0; keySim.dashed = false; active = "keys"; LOG = l; }
  while (keySim.step < n) {
    const s = keySim.step / 60;
    keys.clear();
    if (s > 0.6 && s < 0.95 || s > 1.9 && s < 2.15) keys.add(LEFT_ARROW);
    if (s > 1.15 && s < 1.7) keys.add(RIGHT_ARROW);
    if (s > 2.9 && !keySim.dashed) keys.add(UP_ARROW);
    seed(41, keySim.step);
    updateGame(1 / 60);
    if (dashTimer > 0) keySim.dashed = true;
    keySim.step++;
  }
  const bg = imgs.bg[0];
  withCamera(1.6, 780, 470, 0, () => { drawBg(bg, CANVAS_HEIGHT - bgHeight(bg) + progress); drawPlayer(); });
  image(vignette, 0, 0);
  if (dashTimer > 0) speedLines(t, 1);
  plaque("操作", "鍵盤就能玩", 950, 190, S.keys + 0.15, 999, 1);
  keyHud(950, 420, 1.5);
  const ph = u < 2.9 ? "左右移動" : keySim.dashed ? "衝刺！" : `集氣 ${Math.min(2, dashCharge).toFixed(1)} 秒`;
  label(ph, 950, 510, 34, "#ffe08a", { bold: true, outline: NAVY });
}

// 稻草示範：一根一根往背上加
const STRAW_AT = [1.0, 6.8, 7.7, 8.6, 11.2];
function sStraws(t, u) {
  const n = STRAW_AT.filter((a) => u >= a).length;
  const last = n ? STRAW_AT[n - 1] : -9, fell = n === 5;
  let dist0 = 0, p = 0; // 走過的距離：越背越慢
  STRAW_AT.concat(99).forEach((a, i) => { const e = Math.min(u, a); if (e > p) { dist0 += (e - p) * (i < 5 ? 1 - STRAW_WEIGHT * i : 0); p = e; } });
  const bg = imgs.bg[0];
  withCamera(1.35, 700, 430, 8 * decay(u, last, 0.35), () => {
    drawBg(bg, CANVAS_HEIGHT - bgHeight(bg) + 1100 + dist0 * 110);
    const sink = fell ? easeInOut(prog(u, 11.3, 11.9)) : 0;
    drawBig(imgs.player, 560, 520 + 14 * sink, fell ? null : dist0 * 1.1, { angle: 0.2 * sink });
    for (let i = 0; i < n; i++) {
      const c = n === 1 ? 0.3 : i / (n - 1) - 0.5, top = headY(imgs.player, 520 + 14 * sink);
      const drop = i === n - 1 ? (1 - easeOutC(prog(u, last, last + 0.22))) * 150 : 0;
      drawStraw(560 + c * 24, top + 108 - drop, 2, c * 0.7);
    }
    if (n && u - last < 0.7) label("+1", 640, 400 - (u - last) * 40, 34, "#f28c28", { bold: true, outline: CREAM });
  });
  image(vignette, 0, 0);
  if (fell) dimScreen(90 * prog(u, 11.2, 12));
  plaque("稻草", "撞一次，多一根", 950, 190, S.straws + 0.15, 999, 1);
  push(); translate(950, 400); scale(1.9); translate(-140, -50);
  strawShakeTimer = Math.max(0, STRAW_SHAKE_TIME - (u - last));
  drawStrawHud(n, u - last < 0.4 ? Math.sin(u * 60) * 4 : 0);
  pop();
  label(fell ? "第 5 根：被壓垮" : `前進速度 ${Math.round((1 - STRAW_WEIGHT * n) * 100)}%`, 950, 510, 36, fell ? "#ff9d7a" : "#ffe08a", { bold: true, outline: NAVY });
  if (LOG) for (const a of STRAW_AT) if (Math.abs(u - a) < 0.005) { if (a === 11.2) Sound.collapse(); else Sound.bump(); }
}

// ======================= 五種結局 =======================
const END_INFO = { calm: [1, "0～1 根稻草", 0], curt: [2, "2～3 根稻草", 3], annoyed: [3, "4 根稻草", 4], late: [4, "70 秒用完", 2], collapsed: [5, "第 5 根稻草", 5] };
function sFive(t, u) {
  const names = Object.keys(END_INFO);
  names.forEach((name, i) => {
    const k = easeOutC(prog(u, 0.15 + i * 0.8, 0.55 + i * 0.8));
    const x = i * 256, dy = (1 - k) * (i % 2 ? 760 : -760);
    push(); noStroke(); fill(NAVY); rect(x, 0, 257, 720); pop();
    if (k <= 0) return;
    clipRect(x + 3, dy, 250, 720, () => {
      push();
      ending = name; straws = END_INFO[name][2];
      translate(x + 128, 350 + dy);
      if (name === "late") { scale(1.5); translate(-660, -330); endingTimer = LATE_DOOR_AT + 1.2; drawClassShot(1.2); }
      else if (name === "collapsed") { scale(1.25); translate(-620, -390); progress = STAGE_LENGTH * 2 + 1250; endingTimer = 3.0; drawCollapseScene(); }
      else { scale(1.3); translate(-570, -390); endingTimer = 4.5; bubbleRange = [480, 664]; bubbleSkip = "早安！"; drawGreetingWorld(); bubbleRange = bubbleSkip = null; }
      pop();
    });
    label(`結局 ${i + 1}`, x + 128, 560 + dy, 26, YELLOW, { bold: true, outline: NAVY });
    label(RATINGS[name], x + 128, 598 + dy, 25, CREAM, { bold: true, outline: NAVY });
    if (LOG && Math.abs(u - 0.5 - i * 0.8) < 0.005) Sound.push();
  });
  image(vignette, 0, 0);
  big("五種結局", 640, 110, 84, { align: 0.5, tIn: S.five + 4.4, tOut: 999, col: YELLOW });
}
function sEnding(name) {
  return (t, u) => {
    ending = name; straws = END_INFO[name][2];
    progress = STAGE_LENGTH * 2 + 1250;
    endingTimer = Math.min(u * (name === "collapsed" ? 0.9 : 1), 9.4);
    hide = /繼續/;
    drawEnding();
    const k = backOut(prog(u, 0.5, 0.85), 1.4);
    if (u > 0.5) {
      push(); translate(1110 + (1 - k) * 340, 112);
      image(imgs.ui.optionHover, -126, -31);
      label(END_INFO[name][1], 0, 0, 22, "#ffe08a", { bold: true });
      label(`結局 ${END_INFO[name][0]}／5`, 0, -46, 22, CREAM, { bold: true, outline: NAVY });
      pop();
    }
  };
}

// ======================= 彩蛋：照遊戲規則從座位擠到門口 =======================
const eggRun = {};
const EGG_PATH = [[178, 262], [880, 236], [1000, 226], [1003, 60]];
function eggReset() { seed(902); keys.clear(); const l = LOG; LOG = null; startEgg(); LOG = l; if (LOG) Sound.bell(); eggRun.step = 0; eggRun.wp = 0; eggRun.space = 0; }
function eggStep() {
  const s = eggRun.step++;
  seed(903, s);
  keys.clear();
  if (egg.phase === "play" && egg.timer > 1) {
    const me = egg.me;
    let [x, y] = EGG_PATH[eggRun.wp];
    if (Math.hypot(x - me.x, y - me.y) < 22 && eggRun.wp < EGG_PATH.length - 1) [x, y] = EGG_PATH[++eggRun.wp];
    if (x - me.x > 5) keys.add(RIGHT_ARROW); if (me.x - x > 5) keys.add(LEFT_ARROW);
    if (me.y - y > 5) keys.add(UP_ARROW); if (y - me.y > 5) keys.add(DOWN_ARROW);
    const near = egg.crowd.filter((a) => !a.out && Math.hypot(a.x - me.x, a.y - me.y) < 46).length;
    if (near >= 2 && egg.shoutCd <= 0 && eggRun.wp > 0) { eggShout(); eggRun.space = 14; }
  }
  eggRun.space = Math.max(0, eggRun.space - 1);
  updateEgg(1 / 60);
}
function planEgg() {
  eggReset();
  while (egg.phase !== "done" && eggRun.step < 4000) eggStep();
  eggRun.doneAt = eggRun.step;
  eggRun.result = { ...eggResult };
  active = null;
}
function sEgg2(t, u) {
  const n = Math.round(u * 60);
  if (active !== "egg" || eggRun.step > n) { eggReset(); active = "egg"; }
  while (eggRun.step < n) eggStep();
  hide = /方向鍵|繼續/;
  // 靠近門口時推近，人群中才找得到自己；時鐘與人數固定在畫面上
  const z = easeInOut(prog(egg.me.x, 560, 860)) * (egg.phase === "done" ? 1 - easeInOut(prog(egg.timer, 0, 0.4)) : 1);
  withCamera(1 + 0.6 * z, egg.me.x, 200, 0, drawEgg);
  if (z > 0 && egg.phase === "play") {
    drawingContext.globalAlpha = z;
    image(imgs.ui.clock, 10, 0);
    label(formatTime(Math.max(0, Math.ceil(EGG_TIME - egg.timer))), 204, 54, 32, INK, { bold: true });
    label(`已經擠出去 ${egg.exited} 人`, 190, 132, 20, CREAM, { bold: true, outline: NAVY });
    drawingContext.globalAlpha = 1;
  }
  if (egg.phase === "play") keyHud(1180, 620, 0.95, eggRun.space > 0);
}

// ======================= 結算、收尾 =======================
function sSummary2(t, u) {
  const s = ensureSnap(), k = easeOutC(prog(u, 0.6, 3.2));
  straws = s.straws; ending = s.key;
  const r = (v) => Math.round(v * k);
  stats = { fence: r(s.stats.fence), bubble: r(s.stats.bubble), ped: r(s.stats.ped) };
  pressure = { stopTime: s.pressure.stopTime * k, sidestep: s.pressure.sidestep * k, noiseTime: s.pressure.noiseTime * k, phones: s.pressure.phones };
  record = { best: { timeLeft: Math.max(0, Math.ceil(TIME_LIMIT - s.elapsed)), straws: s.straws }, newTime: true, newStraws: false };
  eggResult = eggRun.result;
  const z = easeInOut(prog(u, 1.2, 2.6)) * (1 - easeInOut(prog(u, 7.6, 8.4))), q = easeInOut(prog(u, 8.6, 9.8));
  withCamera(1 + 0.3 * z + 0.4 * q, 640, z > 0 ? 240 : 463, 0, drawSummary);
  if (LOG && u > 0.6 && u < 3 && Math.round(u * 60) % 6 === 0) Sound.tone(1000 + u * 150, 0.04, { type: "square", vol: 0.05 });
}
function sEnd2(t, u) {
  cam(1.08 + 0.03 * easeOut(prog(u, 0, 7)), 640, 372, 8 * decay(u, 0.35, 0.35), () => image(imgs.title, 0, 0));
  drawPetals(t, 26, ["#ffd0d8", "#f2a6b8", CREAM], { wind: 45, speed: 80 });
  burst(640, 220, u - 0.35, 34, 340, [YELLOW, CREAM, ORANGE], 20);
  logo(t, S.end + 0.35, 208);
  big("今天也要準時到教室", 640, 548, 57, { align: 0.5, tIn: S.end + 2.6, tOut: 999, step: 0.04 });
  const k = prog(u, 3.4, 3.7);
  if (k > 0) {
    push(); translate(640, 628 + (1 - backOut(k)) * 120); scale(1.05);
    image(imgs.ui.optionHover, -126, -31);
    label("打開瀏覽器就能玩", 0, 0, 24, YELLOW, { bold: true });
    pop();
  }
}

// ======================= 主流程 =======================
const SCENES = { intro: sIntro, title: sTitle2, how: sHow, keys: sKeys, straws: sStraws, run: sPlay, five: sFive, calm: sEnding("calm"), curt: sEnding("curt"), annoyed: sEnding("annoyed"), late: sEnding("late"), collapsed: sEnding("collapsed"), egg: sEgg2, summary: sSummary2, end: sEnd2 };
film = (t) => {
  seed(1, Math.round(t * FPS));
  const name = Object.keys(SCENES).reverse().find((k) => t >= S[k] - 1e-6);
  hide = null;
  textAlign(CENTER);
  SCENES[name](t, t - S[name]);
  hide = null;
  if (["keys", "straws", "run", "calm", "curt", "annoyed", "late", "collapsed"].includes(name) && !WALLS.includes(S[name])) dimScreen(255 * (1 - prog(t - S[name], 0, 0.25)) * (name === "run" ? 0 : 1));
  for (const b of WALLS) wall(t, b);
  const l = LINES.findLast((q) => t >= q.t && t < q.t + q.show);
  if (l) {
    drawingContext.globalAlpha = Math.min(1, (t - l.t) / 0.12, (l.t + l.show - t) / 0.12);
    drawingContext.font = `bold 27px ${FONT}`;
    const w = snap(drawingContext.measureText(l.text).width / 2 + 22);
    push(); noStroke(); fill(34, 48, 79, 205); // 字幕底：遊戲的深藍，邊角切一格像素
    rect(640 - w, 678, w * 2, 36); rect(636 - w, 682, w * 2 + 8, 28); pop();
    label(l.text, 640, 696, 27, CREAM, { bold: true, outline: NAVY });
    drawingContext.globalAlpha = 1;
  }
  if (t > CUES.duration - 0.6) dimScreen(255 * prog(t, CUES.duration - 0.6, CUES.duration - 0.05));
};
setup = () => {
  pixelDensity(+(new URLSearchParams(location.search).get("ss") || SS));
  createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
  noSmooth();
  vignette = createVignette();
  noLoop();
  window.millis = () => T * 1000;
  window.keyIsDown = (c) => keys.has(c);
  fetch("./demo/lines.json").then((r) => r.json()).then((lines) => {
    buildTimeline(lines);
    LINES.forEach((l, i) => { l.show = Math.min(l.text.length / 4.1 + 0.9, (LINES[i + 1]?.t ?? CUES.duration - 0.6) - l.t); });
    window.ready = true;
    const q = new URLSearchParams(location.search);
    if (q.has("play")) {
      const t0 = performance.now() - 1000 * +(q.get("t") || 0);
      (function loop() { renderFrame(Math.floor(((performance.now() - t0) / 1000) * FPS) % Math.round(CUES.duration * FPS)); requestAnimationFrame(loop); })();
    } else if (q.has("t")) renderFrame(Math.round(+q.get("t") * FPS));
  });
};
const demoMeta = () => ({ fps: FPS, duration: CUES.duration, scenes: S, ends: END, walls: WALLS, lines: LINES, freezes: run.freezes.map((f) => [f.name, S.run + f.at / 60, f.n / 60]), snap: ensureSnap(), egg: eggRun.result, eggSecs: eggRun.doneAt / 60 });
// 從頭到尾跑一遍，收集遊戲發出的所有聲音
async function collectSounds() {
  LOG = [];
  active = null; endingPrevTimer = 99;
  const n = Math.round(CUES.duration * FPS);
  for (let i = 0; i < n; i++) { T = i / FPS; redraw(); if (i % 200 === 0) await new Promise((r) => setTimeout(r)); }
  return { ...demoMeta(), events: LOG };
}
