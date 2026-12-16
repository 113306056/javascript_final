// 音效與背景音樂：全部用 Web Audio 即時合成，不需要音檔。
// 瀏覽器規定要等玩家按鍵或點擊後才能出聲，所以在第一次輸入時呼叫 Sound.init()。

const Sound = {
  ctx: null,
  master: null,
  musicBus: null,
  muted: false,
  nextNoteAt: 0,
  noteIndex: 0,

  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = SOUND_VOLUME;
    this.master.connect(this.ctx.destination);
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = MUSIC_VOLUME;
    // 耳鳴時把音樂的高音濾掉，聽起來像隔著一層東西
    this.lowpass = this.ctx.createBiquadFilter();
    this.lowpass.type = "lowpass";
    this.lowpass.frequency.value = 20000;
    this.musicBus.connect(this.lowpass).connect(this.master);
    this.loadClip(); // 先把耳機音檔載好
  },

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.stopClip();
    if (this.master) this.master.gain.value = this.muted ? 0 : SOUND_VOLUME;
  },

  get ready() {
    return this.ctx && this.ctx.state === "running";
  },

  // 單一音：freq 可滑到 slideTo
  tone(freq, dur, { type = "sine", vol = 0.3, at = 0, slideTo = null, bus = null } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(bus || this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  },

  // 短促的雜音（腳步、敲擊）
  burst(dur, { vol = 0.3, at = 0, filter = 1200, q = 1 } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + at;
    const len = Math.ceil(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = filter;
    bp.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(bp).connect(gain).connect(this.master);
    src.start(t);
  },

  // level：0 = 正常，1 = 最悶
  setMuffled(level) {
    if (!this.lowpass) return;
    const freq = 20000 * Math.pow(MUFFLE_FREQ / 20000, level);
    this.lowpass.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.05);
    this.musicBus.gain.setTargetAtTime(MUSIC_VOLUME * (1 - level * 0.4), this.ctx.currentTime, 0.05);
  },

  // 噪音泡泡的敲擊：電鑽是低沉的叩，講電話是尖銳的嘰
  knock(vol, kind) {
    if (kind === "phone") this.tone(900 + Math.random() * 300, 0.08, { type: "square", vol: vol * 0.4, slideTo: 600 });
    else this.burst(0.07, { vol, filter: 800, q: 5 });
  },
  // 戴耳機時，敲擊聲變成音符
  chime(vol) {
    const f = HEADPHONE_NOTES[Math.floor(Math.random() * HEADPHONE_NOTES.length)];
    this.tone(f, 0.3, { type: "triangle", vol });
  },
  dash() { this.tone(300, 0.25, { type: "sawtooth", vol: 0.08, slideTo: 900 }); this.burst(0.2, { vol: 0.2, filter: 3000, q: 0.7 }); },
  // 耳機音效：從音檔隨機挑 3 秒播放（找不到音檔就安靜略過）
  clip: null,
  clipTimer: null,
  loadClip() {
    if (this.clip) return;
    this.clip = new Audio(ASSET_ROOT + HEADPHONE_CLIP_FILE);
    this.clip.preload = "auto";
    this.clip.load();
  },
  playClip() {
    if (this.muted) return;
    this.loadClip();
    const a = this.clip;
    const start = HEADPHONE_CLIP_FROM + Math.random() * (HEADPHONE_CLIP_TO - HEADPHONE_CLIP_LEN - HEADPHONE_CLIP_FROM);
    const go = () => {
      a.volume = SOUND_VOLUME;
      a.currentTime = start;
      a.play().then(() => {
        clearTimeout(this.clipTimer);
        this.clipTimer = setTimeout(() => a.pause(), HEADPHONE_CLIP_LEN * 1000);
      }).catch(() => console.warn("耳機音效無法播放：", HEADPHONE_CLIP_FILE));
    };
    // 還沒讀到長度時不能跳到指定秒數，等讀到再播
    if (a.readyState >= 1) go();
    else a.addEventListener("loadedmetadata", go, { once: true });
  },
  get clipPlaying() { return this.clip && !this.clip.paused; },
  stopClip() {
    if (this.clip) this.clip.pause();
    clearTimeout(this.clipTimer);
  },
  pickup() { [659, 880, 1319].forEach((f, i) => this.tone(f, 0.15, { type: "square", vol: 0.1, at: i * 0.06 })); },

  step() { this.burst(0.05, { vol: 0.12, filter: 500 + Math.random() * 200 }); },
  tick() { this.tone(1500, 0.05, { type: "square", vol: 0.08 }); },
  bump() { // 撞到圍籬：金屬聲
    this.burst(0.15, { vol: 0.5, filter: 2500, q: 4 });
    this.tone(320, 0.25, { type: "triangle", vol: 0.25, slideTo: 180 });
  },
  push() { this.tone(260, 0.18, { type: "square", vol: 0.12, slideTo: 140 }); }, // 被行人擋到
  noise() { // 噪音氣泡：一串施工敲擊聲「叩叩叩叩」
    for (let i = 0; i < 6; i++) this.burst(0.06, { vol: 0.45, at: i * 0.22, filter: 900, q: 6 });
    this.tone(110, NOISE_DURATION, { type: "sawtooth", vol: 0.05 });
  },
  bonus() { [784, 988, 1319].forEach((f, i) => this.tone(f, 0.18, { type: "triangle", vol: 0.15, at: i * 0.08 })); },
  bell() { [659, 523, 587, 392].forEach((f, i) => this.tone(f, 0.7, { type: "sine", vol: 0.3, at: i * 0.45 })); },
  arrive() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, { type: "triangle", vol: 0.2, at: i * 0.12 })); },
  collapse() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.45, { type: "triangle", vol: 0.2, at: i * 0.25 })); },

  // 背景音樂：輕快的五聲音階小曲，每個影格呼叫一次，只在遊戲進行中排程
  updateMusic(playing) {
    if (!this.ready || !playing) {
      if (this.ctx) this.nextNoteAt = this.ctx.currentTime + 0.05;
      return;
    }
    const beat = 60 / MUSIC_BPM / 2; // 八分音符
    while (this.nextNoteAt < this.ctx.currentTime + 0.2) {
      const at = Math.max(0, this.nextNoteAt - this.ctx.currentTime);
      const i = this.noteIndex % MUSIC_MELODY.length;
      const note = MUSIC_MELODY[i];
      if (note) this.tone(note, beat * 0.9, { type: "triangle", vol: 0.25, at, bus: this.musicBus });
      if (i % 4 === 0) {
        const bass = MUSIC_BASS[Math.floor(i / 4) % MUSIC_BASS.length];
        this.tone(bass, beat * 3.5, { type: "sine", vol: 0.3, at, bus: this.musicBus });
      }
      this.nextNoteAt += beat;
      this.noteIndex++;
    }
  },
};
