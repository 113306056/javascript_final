// 所有可調參數。名稱與初始值對照 design.md，調手感只要改這個檔案。
// 速度單位為「px／影格（以 60fps 計）」，程式會依實際更新率換算。

// ---------- 畫布與角色 ----------
const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 720;
const PLAYER_Y = 576; // 角色中心的垂直位置
const PLAYER_SPEED = 6;
const BOB_AMPLITUDE = 2;
const BOB_PERIOD = 0.4; // 秒

// ---------- 碰撞與稻草 ----------
const MAX_STRAWS = 5;
const HIT_STALL = 0.6; // 秒
const INVINCIBLE_TIME = 1.0; // 秒
const HITBOX_INSET = 4; // 角色與行人的碰撞框比圖片每邊內縮多少，避免擦到透明邊就算撞到

// ---------- 障礙物 ----------
const PATH_MIN_WIDTH = 96;
const FENCE_GAP_MIN = 96;
const FENCE_GAP_MAX = 130;
const FENCE_SLIP = 8; // 離缺口差幾 px 以內就自動滑進去
const FENCE_PAIR_SPACING = 220;
const FENCE_PAIR_CHANCE = 0.4; // 第三段成對出現（S 形繞路）的機率
const FENCE_CLEARANCE = 110; // 圍籬上下多少距離內不放其他障礙物（須大於角色高度）
const ROW_GAP = 100; // 垂直間距小於此值的障礙物，必須共用同一條通路
const BUBBLE_RADIUS_MIN = 24;
const BUBBLE_RADIUS_MAX = 56;
const BUBBLE_PULSE_PERIOD = 1.5; // 秒
const NOISE_DURATION = 1.5; // 秒
const SHAKE_AMPLITUDE = 4;
const INPUT_JITTER = 2;
const PED_ATTRACT_FORCE = 0.05;
const PED_MAX_SPEED = 1.2;
const PED_PUSH_SPEED = 8; // 行人把角色推開的速度

// ---------- 路線與倒數 ----------
const ROUTE_LENGTH = 9000; // 每段 = 總長 ÷ 3，不可超過 3120
const SCROLL_SPEED_START = 2;
const SCROLL_SPEED_MAX = 4;
const TUTORIAL_LENGTH = 900;
const STAGE_BANNER_TIME = 1.5; // 秒
const CLOCK_START = 8 * 60; // 08:00（以分鐘表示）
const CLOCK_END = 8 * 60 + 10; // 08:10
const TIME_LIMIT = 60; // 秒
const SPAWN_JITTER = 0.3; // 生成間隔 ±30%

// lane：場景圖中道路的左右邊界（x）。interval：生成間隔（距離 px），null = 不生成。
// blockRatio：行人中「不讓路的人」的比例。
const STAGES = [
  {
    bg: "bg/bg_siwei.png", name: "四維道", sub: "施工中，請改道。",
    lane: [440, 760], interval: { fence: 900, bubble: null, ped: 600 }, blockRatio: 0.5,
  },
  {
    bg: "bg/bg_library.png", name: "中正圖書館前的樓梯", sub: "叩叩叩叩叩。",
    lane: [430, 760], interval: { fence: 800, bubble: 1000, ped: 500 }, blockRatio: 0.5,
  },
  {
    bg: "bg/bg_admin.png", name: "行政大樓前", sub: "下課了。",
    lane: [420, 860], interval: { fence: 700, bubble: 800, ped: 250 }, blockRatio: 0.6,
  },
];

// ---------- 結局 ----------
const COLLAPSE_PAUSE = 2; // 秒
const LINE_REVEAL_TIME = 0.9; // 結局文字逐行出現的間隔（秒）

const ENDINGS = {
  calm: {
    lines: ["朋友：「早安！」", "你笑著揮手：「早！」", "（今天的路，好像特別好走。）"],
    summary: "今天走得順，也許是你與誰相互讓了一步。",
  },
  curt: {
    lines: ["朋友：「早安！」", "你點了個頭：「嗯。」", "（他剛剛是不是還說了什麼？）"],
    summary: "那句沒聽清楚的話，明天還來得及問。",
  },
  annoyed: {
    lines: ["朋友：「早安！」", "「齁呦，什麼啦——」", "（說出口才發現，他什麼也沒做。）"],
    summary: "對你說早安的人，今天也許也是一路繞過來的。",
  },
  late: {
    lines: ["你衝進教室，全班一起回頭看你。", "（蛤……講到第幾頁了？）", "人坐下了，心還在四維道。"],
    summary: "剛剛擋住你的人，可能也正趕著去上課。",
  },
  collapsed: {
    lines: ["有人輕輕擦過你的肩。「借過。」", "壓垮你的，不是這個人。"], // 兩張畫面各一行
    summary: "剛剛擋住你的那位同學，今天可能也背著好幾根稻草。",
  },
};

// ---------- 素材（檔名對照 assets/mapping.csv，一律原尺寸顯示） ----------
const ASSET_ROOT = "./public/assets/";
const numbered = (prefix, ids) => ids.map((id) => `ped/${prefix}_${id}.png`);

const PED_FILES = {
  stop: [
    ...numbered("group_stop", ["01", "02", "03", "04", "05", "06", "07", "08", "10", "11", "12", "13", "14", "15", "16"]),
    ...numbered("npc_stop", ["03", "04", "07", "08", "13", "14", "15", "16"]),
  ],
  block: numbered("npc_block", ["01", "02", "05", "06", "10", "11"]),
};

// top：各片圖片上方的透明高度，用來對齊拼接；h：圍籬實際可見的高度
const FENCE_SETS = {
  a: { top: { left: 19, mid: 19, right: 19 }, h: 45 },
  b: { top: { left: 8, mid: 9, right: 7 }, h: 71 },
  c: { top: { left: 16, mid: 16, right: 17 }, h: 55 },
};

const UI_FILES = {
  clock: "ui/clock_frame.png",
  stageBanner: "ui/ui_01.png",
  dialog: "ui/ui_02.png",
  optionHover: "ui/ui_03.png",
  option: "ui/ui_04.png",
  menuButton: "ui/ui_18.png",
  menuPanel: "ui/ui_23.png",
  titleBanner: "ui/ui_25.png",
};
