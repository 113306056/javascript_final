// 所有可調參數。名稱與初始值對照 design.md，調手感只要改這個檔案。
// 速度單位為「px／影格（以 60fps 計）」，程式會依實際更新率換算。

// ---------- 畫布與角色 ----------
const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 720;
const PLAYER_Y = 576; // 角色中心的垂直位置
const PLAYER_SPEED = 6;
const BOB_AMPLITUDE = 2;
const BOB_PERIOD = 0.4; // 秒
const PLAYER_FILE = "ped/npc_stop_14.png"; // 玩家圖
const STEP_TIME = 0.2; // 走路時左右腳交替一次的時間（秒）
const LEG_HEIGHT = 14; // 玩家圖最下方多少 px 是腳，走路時左右交替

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
const PED_ATTRACT_FORCE = 0.02; // 試玩驗收（12/19）：0.05 追得太緊，模擬中是最大扣稻草來源
const PED_MAX_SPEED = 0.6; // 試玩驗收（12/19）：原 1.2
const PED_PUSH_SPEED = 8; // 行人把角色推開的速度

// ---------- 路線與倒數 ----------
const ROUTE_LENGTH = 9000; // 每段 = 總長 ÷ 3，不可超過 3120
const SCROLL_SPEED_START = 2;
const SCROLL_SPEED_MAX = 4;
const TUTORIAL_LENGTH = 900;
const STAGE_BANNER_TIME = 1.5; // 秒
const TIME_LIMIT = 70; // 秒；時鐘從 01:10 倒數到 00:00（不撞任何東西約 52 秒走完）。原 60，撞 4 次幾乎必遲到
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
    lane: [430, 760], interval: { fence: 800, bubble: 1000, ped: 500, phones: 2200 }, blockRatio: 0.5,
  },
  {
    bg: "bg/bg_admin.png", name: "行政大樓前", sub: "下課了。",
    lane: [420, 860], interval: { fence: 700, bubble: 800, ped: 250, phones: 1800 }, blockRatio: 0.6,
  },
];

// ---------- 結局 ----------
const ENDING_DURATION = 8; // 結局動畫長度（秒），播完才顯示「繼續」；途中按空白鍵或點一下可直接跳到最後
const COLLAPSE_PAUSE = 5; // 「壓垮」第一張畫面（有動畫）的長度，之後換成靜止的第二張（秒）
// 結局文字每一行在第幾秒出現（抵達三種結局共用 arrive）
const ENDING_LINE_TIMES = { arrive: [2.0, 3.4, 4.8], late: [2.4, 4.4, 5.8], collapsed: [0.3, COLLAPSE_PAUSE] };
const ENDING_STAMP_AT = 6.6; // 結局名稱的緞帶在第幾秒落下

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
const ASSET_VERSION = "20261217-pixelbg8b"; // 換了圖片素材就改這個字串，瀏覽器才會重新下載
const numbered = (prefix, ids) => ids.map((id) => `ped/${prefix}_${id}.png`);

const PED_FILES = {
  stop: [
    ...numbered("group_stop", ["01", "02", "03", "04", "05", "06", "07", "08", "10", "11", "12", "13", "14", "15", "16"]),
    ...numbered("npc_stop", ["03", "04", "07", "08", "13", "15", "16"]), // 14 是玩家，不當路人
  ].filter((f) => f !== PLAYER_FILE),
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
  howCard: "ui/ui_07.png", // 封面說明卡
};

// ---------- 倒數壓迫感 ----------
const HURRY_TIME = 10; // 剩幾秒時時鐘變紅、閃爍並發出滴答聲
const STAGE_TIME_BONUS = 0; // 進入下一段時加回的秒數；0 = 不加回，時鐘就是真實秒數（原 2）

// ---------- 腳步變重：讓碰撞與繞路真的會拖到時間 ----------
const STRAW_WEIGHT = 0.07; // 每背一根稻草，前進速度少 7%（4 根時剩 72%）
const HIT_SLOW = 0.6; // 撞到之後（停頓結束後）還會腳步變慢一陣子，速度剩這個倍率
const HIT_SLOW_TIME = 1.5; // 撞到後腳步變慢多久（秒）
const NOISE_SLOW = 0.55; // 走在噪音泡泡裡（沒戴耳機）的速度倍率

// ---------- 回饋與畫面細節 ----------
const HIT_FX_TIME = 0.7; // 撞到時頭上「！」顯示多久（秒）
const STRAW_SHAKE_TIME = 0.4; // 稻草欄抖動多久（秒）
const STAGE_FADE_TIME = 0.8; // 換段時畫面從暗轉亮的時間（秒）
const FADE_IN_TOP = 40; // 障礙物腳底在此 y 以上完全透明（避開上方時鐘）
const FADE_IN_RANGE = 100; // 從透明到完全不透明的距離（px）
const VIGNETTE_STRENGTH = 0.45; // 畫面四周暗角的濃度（0–1）
const PED_LEG_HEIGHT = 12; // 不讓路的人圖片下方屬於腳的高度
const CHAT_CHANCE = 0.4; // 停滯的人頭上冒出對話泡泡的機率
const PED_CHATTER = [
  "等一下吃什麼？", "作業寫完了嗎？", "欸你有聽說嗎", "好想睡……", "社課幾點？",
  "這裡怎麼又在施工", "拍一張再走", "我忘記帶傘了", "期中考幾分？", "等我一下！",
];

// ---------- 聲音（Web Audio 合成，M 鍵開關） ----------
const SOUND_VOLUME = 0.6;
const MUSIC_VOLUME = 0.35;
const MUSIC_BPM = 112;
// 旋律（八分音符，0 = 休止）與每小節的低音，C 大調五聲音階
const MUSIC_MELODY = [
  523, 587, 659, 0, 784, 659, 587, 0, 523, 587, 659, 784, 880, 0, 784, 0,
  659, 784, 880, 0, 1047, 880, 784, 0, 659, 587, 523, 587, 659, 0, 0, 0,
];
const MUSIC_BASS = [131, 165, 175, 196, 131, 165, 147, 196];

// ---------- 紀錄與評價 ----------
const RECORD_KEY = "nccu-maze-best"; // localStorage 的鍵名
const RATINGS = {
  calm: "從容學霸",
  curt: "匆忙趕路人",
  annoyed: "狼狽衝刺王",
  late: "遲到也要優雅",
  collapsed: "被壓垮的稻草人",
};

// ---------- 結局動畫 ----------
const ENDING_SCALE = 2; // 結局畫面裡的人物放大倍率（像素圖整數倍放大）
const ENDING_WALK_TIME = 2; // 抵達結局：角色走到朋友面前的時間（秒），之後才開始出現對話
const LATE_DOOR_AT = 2; // 遲到結局：走廊跑到教室門口、推門的時間（秒），之後切到教室裡
const LATE_WALK_TIME = 2; // 遲到結局：進教室後走到座位的時間（秒）
const ENDING_FRIEND_FILE = "ped/npc_stop_03.png"; // 跟你說早安的朋友
// 人物頭上的對話泡泡：[朋友, 你, 你的內心話]
const ENDING_BUBBLES = {
  calm: ["早安！", "早！", "♪"],
  curt: ["早安！", "嗯。", "……？"],
  annoyed: ["早安！", "齁呦，什麼啦——", "……"],
};

// ---------- 彩蛋：擠出教室 ----------
// 準時抵達（從容／敷衍／煩躁）後才會出現。下課鐘響，全班一起往門口擠。
const EGG_TIME = 30; // 秒
const EGG_INTRO_TIME = 2.2; // 開場說明顯示多久（秒）
const EGG_PLAYER_SPEED = 2.6; // px／影格
const EGG_CROWD_SPEED = [1.2, 1.8]; // 同學走路速度範圍
const EGG_CROWD_DELAY = 2.5; // 同學收書包的時間，0 到這個秒數之間隨機
const EGG_RADIUS = 14; // 每個人腳下的碰撞圓半徑
const EGG_PLAYER_MASS = 2; // 你比同學「重」，推擠時比較不會被推開
const EGG_SHOUT_RADIUS = 90; // 「借過！」影響範圍
const EGG_SHOUT_FORCE = 7; // 「借過！」把周圍同學推開的速度
const EGG_SHOUT_COOLDOWN = 1.2; // 秒
const EGG_CROWD_FILES = [
  ...numbered("npc_block", ["01", "02", "05", "10", "11"]),
  ...numbered("npc_stop", ["03", "07", "13", "15"]),
].filter((f) => f !== PLAYER_FILE); // 不放玩家的圖
// 依名次給稱號：[名次上限, 稱號]
const EGG_RATINGS = [
  [6, "人潮破浪者"],
  [12, "順流而出"],
  [20, "跟著大家走"],
  [Infinity, "最後一個關燈"],
];

// ---------- 噪音泡泡：來源、耳鳴、耳機 ----------
const RING_PERIOD = 0.5; // 泡泡每隔幾秒「敲」一下，擴散出一圈同心圓並發出聲音（秒）
const RING_COUNT = 3; // 同時看得到幾圈
const NOISE_HEAR_RANGE = 520; // 離泡泡多遠以內聽得到敲擊聲（px）
const TINNITUS_SHAKE = 2; // 站在泡泡裡時畫面輕微震動的幅度（px）
const TINNITUS_BLUR = 5; // 畫面邊緣模糊的程度（px）
const TINNITUS_FADE = 0.25; // 耳鳴效果淡入淡出的時間（秒）
const MUFFLE_FREQ = 450; // 耳鳴時音樂只剩這個頻率以下（Hz），聽起來悶悶的
const HEADPHONE_TIME = 6; // 戴上耳機後多久不受噪音干擾（秒）
const HEADPHONE_NOTES = [523, 587, 659, 784, 880, 1047]; // 戴耳機時，敲擊聲變成這些音

// ---------- 施工微壓力：內心獨白 ----------
// 被擋、被撞、走進噪音、撿到耳機時，角色頭上冒出的碎念。可以換成向同學蒐集來的真實台詞。
const MONOLOGUE = {
  fence: ["又要繞去四維堂？", "這條路上週還能走……", "圍籬又長出來了", "施工到底要到什麼時候", "繞一圈又多五分鐘"],
  blocked: ["……又是死路？", "前面到底過不過得去", "缺口在哪裡啦"],
  bubble: ["叩叩叩，頭好痛", "講電話可以小聲一點嗎", "聽不到自己在想什麼", "耳機忘記帶了……"],
  ped: ["借過一下啦", "可以走旁邊一點嗎", "為什麼要停在路中間", "人怎麼這麼多"],
  phones: ["終於安靜了", "耳機真是救星"],
};
const MONOLOGUE_TIME = 2; // 每句顯示幾秒
const MONOLOGUE_COOLDOWN = 2.5; // 兩句之間至少隔幾秒
const BLOCKED_SAY_TIME = 1.2; // 被圍籬卡住超過幾秒才碎念
const PX_PER_METER = 40; // 換算「左右閃避幾公尺」：角色約 64 px 高 ≈ 1.6 公尺

// ---------- 封面說明卡 ----------
const HOW_TO_PLAY = [
  ["目標", "70 秒內穿過三段施工路，準時進教室"],
  ["操作", "左右鍵移動，長按上鍵 2 秒衝刺"],
  ["稻草", "撞到圍籬、人潮、噪音 +1，越多走越慢"],
  ["噪音", "走進泡泡會耳鳴：畫面晃、聲音變悶"],
  ["耳機", "撿到後 6 秒內不怕噪音"],
  ["彩蛋", "準時抵達的話，下課還有一關……"],
];

// ---------- 開場動畫 ----------
const INTRO_RUN_AT = 2.8; // 第幾秒從宿舍切到衝出門
const INTRO_END = 5.6; // 開場總長（秒），之後進入第一段
// [第幾秒出現, 對話框文字]
const INTRO_LINES = [
  [0.3, "鈴鈴鈴——鬧鐘響個不停。"],
  [1.3, "（八點十分的課……現在幾點？！）"],
  [3.0, "抓起書包衝出宿舍，只剩 70 秒！"],
];

// ---------- 衝刺：長按 ↑（或 W）2 秒 ----------
const DASH_HOLD = 2; // 要按住幾秒才會衝刺
const DASH_TIME = 0.6; // 衝刺持續幾秒
const DASH_MULT = 2.2; // 衝刺時前進速度是平常的幾倍

// ---------- 耳機音效 ----------
// 戴上耳機時，從這個音檔的 HEADPHONE_CLIP_FROM～HEADPHONE_CLIP_TO 秒之間隨機挑一段播 HEADPHONE_CLIP_LEN 秒。
// 音檔有版權，只放在本機（已列在 .gitignore），不要上傳到公開的地方。
const HEADPHONE_CLIP_FILE = "audio/headphones.mp3";
const HEADPHONE_CLIP_FROM = 5;
const HEADPHONE_CLIP_TO = 15;
const HEADPHONE_CLIP_LEN = 3;
