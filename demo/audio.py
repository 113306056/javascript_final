"""Demo 影片的聲音。遊戲音效照遊戲實際發出的時間與參數重新合成，配樂用遊戲的旋律改編。
沒有使用任何外部音檔（包含 headphones.mp3）。
用法：python3 demo/audio.py 事件.json 輸出資料夾 [旁白資料夾]
  輸出 bed.wav（配樂＋音效，旁白處已壓低）；給了旁白資料夾（01.wav、02.wav…）再輸出 mix.wav"""
import glob, json, os, re, subprocess, sys, wave
import numpy as np

D = json.load(open(sys.argv[1])); OUT = sys.argv[2]; VOX = sys.argv[3] if len(sys.argv) > 3 else None
SR, B = 48000, 60 / 112
N = int(round(SR * D["duration"]))
S, E, EV, LINES = D["scenes"], D["ends"], D["events"], D["lines"]
rng = np.random.default_rng(7)
music, sfx, send = (np.zeros((N, 2)) for _ in range(3))
MEL = [523, 587, 659, 0, 784, 659, 587, 0, 523, 587, 659, 784, 880, 0, 784, 0, 659, 784, 880, 0, 1047, 880, 784, 0, 659, 587, 523, 587, 659, 0, 0, 0]
MEL2 = [784, 0, 659, 784, 880, 0, 784, 659, 587, 0, 523, 587, 659, 0, 587, 0, 880, 0, 784, 880, 1047, 0, 880, 784, 659, 0, 784, 659, 587, 0, 523, 0]
BASS = [131, 165, 175, 196, 131, 165, 147, 196]
CHORD = [(262, 330, 392), (247, 330, 392), (262, 349, 440), (247, 294, 392), (262, 330, 392), (247, 330, 392), (294, 349, 440), (247, 294, 392)]

def put(bus, x, t, vol=1.0, pan=0.0, rev=0.0):
    i = int(round(t * SR))
    if i < 0 or i >= N: return
    x = x[:N - i]
    st = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * vol * 1.414
    bus[i:i + len(x)] += st
    if rev: send[i:i + len(x)] += st * rev

def osc(f, n, kind):
    f = np.broadcast_to(np.asarray(f, float), (n,)); ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == "sine": return np.sin(ph)
    y = np.zeros(n)
    for k in range(1, 30):
        if k * f.max() > 15000: break
        if kind == "triangle" and k % 2: y += np.sin(k * ph) * (-1) ** ((k - 1) // 2) / k ** 2 * 0.81
        if kind == "square" and k % 2: y += np.sin(k * ph) / k * 1.2
        if kind == "sawtooth": y += np.sin(k * ph) / k * 0.64
    return y

cache = {}
def tone(f, d, kind="triangle", a=0.004, curve=4.0):
    key = (f, round(d, 4), kind, a, curve)
    if key not in cache:
        n = int(d * SR); t = np.arange(n) / SR
        cache[key] = osc(f, n, kind) * np.minimum(1, t / a) * np.exp(-curve * t / d) * np.minimum(1, (d - t) / 0.01)
    return cache[key]

def band(x, lo, hi):
    X, f = np.fft.rfft(x, axis=0), np.fft.rfftfreq(len(x), 1 / SR)
    g = 1 / (1 + (f / hi) ** 6) * (1 - 1 / (1 + (f / max(lo, 1)) ** 4))
    return np.fft.irfft(X * (g if x.ndim == 1 else g[:, None]), len(x), axis=0)

def noise(d, lo, hi, curve=6.0, a=0.002):
    n = int(d * SR); t = np.arange(n) / SR
    x = band(rng.standard_normal(n + 2000), lo, hi)[1000:1000 + n]
    return x / np.abs(x).max() * np.minimum(1, t / a) * np.exp(-curve * t / d) * np.minimum(1, (d - t) / 0.005)

def slide(f0, f1, d, kind, vol):  # 與遊戲 Sound.tone 相同的包絡線
    n = int(d * SR); t = np.arange(n) / SR
    f = f0 * ((f1 or f0) / f0) ** (t / d)
    up = np.minimum(1, t / 0.01); env = np.where(t < 0.01, 1e-4 * (vol / 1e-4) ** up, vol * (1e-4 / vol) ** np.clip((t - 0.01) / max(d - 0.01, 1e-3), 0, 1))
    return osc(f, n, kind) * env

def burst(d, f, q, vol):  # 與遊戲 Sound.burst 相同：帶通雜音
    n = int(d * SR); x = rng.uniform(-1, 1, n + 1) * np.linspace(1, 0, n + 1)
    X, w = np.fft.rfft(x), np.fft.rfftfreq(n + 1, 1 / SR) + 1e-6
    return np.fft.irfft(X / (1 + 1j * q * (w / f - f / w)), n + 1)[:n] * vol * 1.6

KICK = slide(150, 42, 0.22, "sine", 1.0); SNARE = 0.8 * noise(0.16, 900, 9000) ; SNARE[:4800] += 0.4 * tone(190, 0.1)[:4800]
HAT = noise(0.045, 7000, 15000, 5); CRASH = noise(1.8, 3000, 14000, 5)

def band_on(a, b, style):
    """a～b 秒：style(第幾小節) → dict(mel, drums, arp, bass)。和弦每兩拍一換，同遊戲低音走向"""
    n = int((b - a) / (B / 2))
    for k in range(n):
        t = a + k * B / 2; bar = k // 8; st = style(bar); i = k % 32; c = CHORD[(i // 4) % 8]
        m = st.get("mel")
        if m is not None and m[i]:
            f = m[i] * st.get("oct", 1); v = st.get("vol", 0.2)
            put(music, tone(f, B * 0.62, "triangle", 0.006, 2.4), t, v, 0, 0.25)
            if st.get("harm"): put(music, tone(c[k % 3], B * 0.5, "square", 0.006, 3), t, v * 0.18, 0.35, 0.2)
        bs = BASS[(i // 4) % 8]
        if st.get("bass", 1) and (i % 4 == 0 or st.get("bass", 1) > 1):
            put(music, tone(bs / (1 if i % 2 else 2), B * (0.42 if st.get("bass", 1) > 1 else 1.7), "sawtooth", 0.004, 2.5), t, 0.13)
            put(music, tone(bs / 2, B * (0.45 if st.get("bass", 1) > 1 else 1.8), "sine", 0.004, 2), t, 0.24)
        if i % 2 and st.get("chop", 1):
            for j, f in enumerate(c): put(music, tone(f, 0.14, "square", 0.003, 4), t, 0.03, (j - 1) * 0.5, 0.2)
        for s in range(2): put(music, tone(c[(k * 2 + s) % 3] * 2, 0.1, "square", 0.002, 5), t + s * B / 4, st.get("arp", 0.03), 0.6 * (-1) ** s, 0.3)
        d = st.get("drums", 0)
        if d:
            if i % 2 == 0 and (d > 0.6 or i % 4 == 0): put(music, KICK, t, 0.42 * d)
            if i % 4 == 2: put(music, SNARE, t, 0.22 * d, 0, 0.15)
            put(music, HAT, t, (0.09 if i % 2 else 0.05) * d, 0.25)
            if d > 0.95: put(music, HAT, t + B / 4, 0.05, -0.25)
            if bar % 4 == 3 and i % 8 >= 6: put(music, SNARE, t + B / 4, 0.13 * d)

def chord(fs, t, d, v=0.05):
    for j, f in enumerate(fs):
        for det in (0.997, 1.003): put(music, tone(f * det, d, "sawtooth", 0.01, 3), t, v, (j / (len(fs) - 1) - 0.5) * 1.4, 0.4)

# ---------- 配樂 ----------
for k in range(11): put(music, tone(65, 0.2, "sawtooth", 0.003, 4), k * B / 2, 0.1 + 0.008 * k)
run2 = 3.0  # 衝出宿舍
band_on(run2, S["title"], lambda b: dict(drums=0.7, bass=2, arp=0.03))
slam = S["title"] + 0.3
chord((262, 330, 392, 523, 784), slam, 1.6); put(music, CRASH, slam, 0.2, 0, 0.2)
band_on(slam, S["how"], lambda b: dict(mel=MEL, drums=0.6, bass=2))
band_on(S["how"], S["run"] - 2.2, lambda b: dict(mel=MEL2 if b % 8 >= 4 else None, vol=0.1, drums=0.35, arp=0.026))
t2, t3 = (next(l["t"] for l in LINES if l.get("p") == p) - 0.3 for p in (3000, 6000))
hurry = next(f[1] for f in D["freezes"] if f[0] == "hurry")
def stage1(b): return dict(mel=[MEL, MEL2][b // 4 % 2], drums=0.65, bass=2, harm=b // 4 % 4 > 1)
def stage2(b): return dict(mel=[MEL2, MEL][b // 4 % 2], drums=0.75, bass=2, arp=0.045, harm=True, vol=0.17)
def stage3(b): return dict(mel=MEL, oct=2 if b >= 4 else 1, vol=0.15, drums=1.0, bass=2, arp=0.05, harm=True)
band_on(S["run"], t2, stage1); band_on(t2, t3, stage2); band_on(t3, E["run"], stage3)
put(music, noise(E["run"] - hurry, 600, 9000, 0) * np.linspace(0, 1, int((E["run"] - hurry) * SR)) ** 2, hurry, 0.1)
band_on(S["five"], S["calm"], lambda b: dict(drums=0.6, bass=2))
band_on(S["calm"], S["curt"], lambda b: dict(mel=MEL, vol=0.14, arp=0.02, chop=0))
band_on(S["curt"], S["annoyed"], lambda b: dict(mel=None, arp=0.026, drums=0.3))
for k in range(int((S["late"] - S["annoyed"]) / (2 * B))):  # 煩躁：低沉的小調
    for f in ((110, 131, 165), (98, 123, 147))[k // 2 % 2]: put(music, tone(f, 2 * B, "sawtooth", 0.01, 2), S["annoyed"] + k * 2 * B, 0.055, 0, 0.2)
    put(music, KICK, S["annoyed"] + k * 2 * B, 0.3)
for k, f in enumerate([659, 523, 587, 392]): put(music, tone(f, 1.3, "sine", 0.004, 4), S["late"] + k * 0.45, 0.16, 0, 0.6)
band_on(S["late"] + 2.2, S["collapsed"], lambda b: dict(arp=0.018, chop=0, bass=1))
c = S["collapsed"]; put(music, noise(10, 60, 420, 0.4, 0.8), c, 0.09, 0, 0.3)
for k, f in enumerate([392, 330, 262, 196, 262]): put(music, tone(f, 2.6, "sine", 0.03, 4), c + 2 + k * 1.5, 0.13, 0, 0.9)
band_on(S["egg"] + 1.9, S["eggDone"], lambda b: dict(mel=MEL if b % 8 < 4 else MEL2, drums=0.9, bass=2, vol=0.16, arp=0.045))
band_on(S["eggDone"] + 0.6, S["summary"], lambda b: dict(arp=0.026, drums=0.35))
band_on(S["summary"], S["end"], lambda b: dict(mel=MEL2 if b < 4 else MEL, vol=0.12, drums=0.35, arp=0.024))
e = S["end"] + 0.35
for k, (fs, ba) in enumerate([((349, 440, 523, 698), 87), ((392, 494, 587, 784), 98), ((262, 330, 392, 523), 65)]):
    L = 2 * B if k < 2 else 4.5; chord(fs, e + k * 2 * B, L * 1.1, 0.045); put(music, tone(ba, L, "sine", 0.004, 2), e + k * 2 * B, 0.35); put(music, KICK, e + k * 2 * B, 0.5)
for k, f in enumerate([880, 1047, 988, 1175, 1047]): put(music, tone(f, B * (1 if k < 4 else 5), "triangle", 0.006, 2.5), e + k * B, 0.2, 0, 0.35)
for k, f in enumerate([523, 659, 784, 1047, 1319, 1568]): put(music, tone(f * 2, 0.4), e + 4 * B + k * B / 4, 0.05, (-1) ** k * 0.5, 0.5)

# ---------- 音效：遊戲發出的聲音 ----------
for x in EV:
    if x["k"] == "tone": put(sfx, slide(x["f"], x["to"], x["d"], x["type"], x["vol"]), x["t"], 0.9, 0, 0.12)
    if x["k"] == "burst": put(sfx, burst(x["d"], x["f"], x["q"], x["vol"]), x["t"], 0.9, 0, 0.05)
def clang(t, v):
    for f, g in ((173, 1), (286, 0.8), (467, 0.7), (751, 0.5), (1214, 0.35), (2310, 0.2)): put(sfx, tone(f, 0.55, "sine", 0.001, 7), t, 0.09 * v * g, rng.uniform(-0.5, 0.5), 0.35)
    put(sfx, noise(0.16, 300, 5000), t, 0.3 * v); put(sfx, slide(90, 45, 0.25, "sine", 1), t, 0.4 * v)
for w in D["walls"]:
    clang(w, 0.85)
    for k in range(4): put(sfx, noise(0.03, 1500, 5000, 4), w + 0.14 + k * 0.07, 0.07)
for t in (slam, S["end"] + 0.35): put(sfx, noise(0.35, 80, 900), t, 0.4, 0, 0.3)
for name, t, d in D["freezes"]:  # 說明卡彈出、收起
    if d:
        for k, f in enumerate((784, 1175)): put(sfx, tone(f, 0.14, "square", 0.002, 3), t + 0.08 * k, 0.06, 0, 0.3)
        put(sfx, tone(587, 0.1, "square", 0.002, 3), t + d - 0.3, 0.04, 0, 0.2)
ph = next(x["t"] for x in EV if x["k"] == "tone" and x["f"] == 1319 and x["type"] == "square") - 0.12
for k in range(40):  # 戴上耳機的亮音（重新合成，不是原本的音檔）
    put(sfx, tone([1047, 1319, 1568, 2093, 1760, 1568][k % 6], 0.24, "triangle", 0.002, 4), ph + 0.3 + k * B / 4, 0.055 * (1 - k / 46), (-1) ** k * 0.6, 0.5)

# ---------- 混音 ----------
tt = np.arange(N) / SR
env = np.zeros(N)  # 0 = 正常，1 = 悶住（走進噪音、暫停說明）
mt = [(x["t"], x["v"]) for x in EV if x["k"] == "muffle"]
grid = np.zeros(int(D["duration"] * 60) + 2)
for t, v in mt: grid[int(round(t * 60))] = v
for _, t, d in D["freezes"]:
    if d: grid[int(t * 60):int((t + d) * 60)] = np.maximum(grid[int(t * 60):int((t + d) * 60)], 0.55)
grid = np.convolve(np.pad(grid, 4, mode="edge"), np.ones(9) / 9, "valid")
env = np.interp(tt, np.arange(len(grid)) / 60, grid)[:, None]
ir_t = np.arange(SR) / SR
ir = np.stack([band(rng.standard_normal(SR), 250, 6500) * np.exp(-5.5 * ir_t) for _ in range(2)], 1); ir /= np.sqrt((ir ** 2).sum(0))
L = 2 ** int(np.ceil(np.log2(N + SR)))
wet = np.stack([np.fft.irfft(np.fft.rfft(send[:, c], L) * np.fft.rfft(ir[:, c], L), L)[:N] for c in (0, 1)], 1)
m = music + 0.45 * wet
m = m * (1 - env) + band(m, 1, 450) * 0.9 * env

def load(f):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<f4").astype(float)
vox = np.zeros(N); duck = np.zeros(N)
files = sorted(glob.glob(f"{VOX}/*.wav")) if VOX else []
for i, l in enumerate(LINES):
    d = len(l["text"]) / 4.4
    if files:
        v = load(files[i]); v = band(v, 90, 12000); v *= 0.14 / np.sqrt((v[np.abs(v) > 0.01] ** 2).mean())
        a = int((l["t"] + 0.1) * SR); v = v[:N - a]; vox[a:a + len(v)] += v
        nxt = LINES[i + 1]["t"] if i + 1 < len(LINES) else D["duration"]
        if l["t"] + 0.1 + len(v) / SR > nxt + 0.05: print("旁白重疊", i + 1, l["text"], round(len(v) / SR, 2), "可用", round(nxt - l["t"], 2))
    duck[int(l["t"] * SR):int(min(l["t"] + d + 0.3, D["duration"]) * SR)] = 1
w = int(0.18 * SR); cs = np.cumsum(np.pad(duck, (w, w), mode="edge")); duck = ((cs[2 * w:] - cs[:-2 * w]) / (2 * w))[:N]
bed = m * (1 - 0.52 * duck)[:, None] + sfx * (1 - 0.35 * duck)[:, None]
bed = band(bed, 30, 18000)
f = int(0.5 * SR); bed[-f:] *= np.linspace(1, 0, f)[:, None]

def limit(x, ceil=0.8):
    e = np.abs(x).max(1); g = np.minimum(1, ceil / np.maximum(e, 1e-9)); w = 240
    v = np.lib.stride_tricks.sliding_window_view(np.pad(g, (w, w), mode="edge"), 2 * w + 1).min(1)
    k = np.hanning(2 * w + 1); g = np.convolve(np.pad(v, (w, w), mode="edge"), k / k.sum(), "valid")
    return x * g[:, None]
def save(x, f):
    with wave.open(f, "wb") as o:
        o.setnchannels(2); o.setsampwidth(2); o.setframerate(SR); o.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
def lufs(f):
    s = subprocess.run(["ffmpeg", "-hide_banner", "-i", f, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr; s = s[s.rindex("Summary"):]
    return float(re.search(r"I:\s+(-?[\d.]+)", s)[1]), float(re.search(r"Peak:\s+(-?[\d.]+)", s)[1])
VG = 1.0
bed *= 0.062 / np.sqrt((bed ** 2).mean())
full = bed + vox[:, None] * VG
gain = 1.0
if files:
    for _ in range(4):
        save(limit(full * gain), f"{OUT}/mix.wav"); i, p = lufs(f"{OUT}/mix.wav"); print(f"mix {i} LUFS {p} dBTP")
        if abs(i + 15) < 0.1: break
        gain *= 10 ** ((-15 - i) / 20)
    voice_only = np.sqrt(((vox * gain)[np.abs(vox) > 0.01] ** 2).mean()); inside = duck > 0.95
    print("旁白比背景大", round(20 * np.log10(voice_only / np.sqrt(((bed[inside] * gain) ** 2).mean())), 1), "dB")
save(limit(bed * gain), f"{OUT}/bed.wav"); print("bed", lufs(f"{OUT}/bed.wav"), "gain", round(gain, 3))
