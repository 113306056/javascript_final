"""配樂與音效：全部用 numpy 合成，旋律與音效音高取自遊戲的 audio.js。
用法：python3 ad/music.py 輸出.wav   （讀 ad/cues.json 與 ad/events.json）"""
import json, os, re, subprocess, sys, tempfile, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CUES = json.load(open(f"{HERE}/cues.json"))
EV = json.load(open(f"{HERE}/events.json"))
H, SC = CUES["hits"], CUES["scenes"]
SR, B = 48000, 60 / CUES["bpm"]
N = SR * CUES["duration"]
rng = np.random.default_rng(112)
music, sfx = np.zeros((N, 2)), np.zeros((N, 2))
send = np.zeros((N, 2))  # 殘響

MEL = [523, 587, 659, 0, 784, 659, 587, 0, 523, 587, 659, 784, 880, 0, 784, 0,
       659, 784, 880, 0, 1047, 880, 784, 0, 659, 587, 523, 587, 659, 0, 0, 0]
BASS = [131, 165, 175, 196, 131, 165, 147, 196]
CHORD = [(262, 330, 392), (247, 330, 392), (262, 349, 440), (247, 294, 392)] * 2
CHORD[6] = (294, 349, 440)

def put(bus, x, t, vol=1.0, pan=0.0, rev=0.0):
    i = int(round(t * SR))
    if i < 0: x, i = x[-i:], 0
    x = x[: max(0, N - i)]
    st = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * vol * 1.414
    bus[i:i + len(x)] += st
    if rev: send[i:i + len(x)] += st * rev

def osc(f, n, kind):
    """f 可為數字或逐樣本頻率；諧波加總避免鋸齒雜音"""
    f = np.broadcast_to(np.asarray(f, float), (n,))
    ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == "sine": return np.sin(ph)
    top, y = f.max(), np.zeros(n)
    for k in range(1, 40):
        if k * top > 16000: break
        if kind == "tri" and k % 2: y += np.sin(k * ph) * (-1) ** ((k - 1) // 2) / k ** 2 * 0.81
        if kind == "square" and k % 2: y += np.sin(k * ph) / k * 1.1
        if kind == "saw": y += np.sin(k * ph) / k * 0.6
    return y

def tone(f, d, kind="tri", a=0.004, curve=4.0, slide=None):
    n = int(d * SR)
    fr = f * (slide / f) ** (np.arange(n) / n) if slide else f
    t = np.arange(n) / SR
    return osc(fr, n, kind) * np.minimum(1, t / a) * np.exp(-curve * t / d) * np.minimum(1, (d - t) / 0.01)

def band(x, lo, hi):
    X, f = np.fft.rfft(x, axis=0), np.fft.rfftfreq(len(x), 1 / SR)
    g = 1 / (1 + (f / hi) ** 6) * (1 - 1 / (1 + (f / max(lo, 1)) ** 4))
    return np.fft.irfft(X * (g if x.ndim == 1 else g[:, None]), len(x), axis=0)

def noise(d, lo, hi, curve=6.0, a=0.002):
    n = int(d * SR); t = np.arange(n) / SR
    x = band(rng.standard_normal(n + 2000), lo, hi)[1000:1000 + n]
    return x / (np.abs(x).max() + 1e-9) * np.minimum(1, t / a) * np.exp(-curve * t / d) * np.minimum(1, (d - t) / 0.005)

def rise(d, lo, hi):
    n = int(d * SR); t = np.arange(n) / n
    return noise(d, lo, hi, 0) * t ** 2.5

def add(a, b):  # 長度不同的兩段聲音相加
    a, b = (a, b) if len(a) >= len(b) else (b, a)
    a = a.copy(); a[:len(b)] += b
    return a

def kick(): return add(tone(150, 0.22, "sine", 0.001, 5, 42), 0.25 * noise(0.012, 1500, 8000, 3))
def snare(): return add(0.8 * noise(0.16, 900, 9000, 6), 0.5 * tone(210, 0.1, "tri", 0.001, 5, 150))
def hat(d=0.045): return noise(d, 7000, 15000, 5)
def crash(): return noise(1.9, 3000, 14000, 5)
KICK, SNARE, CRASH = kick(), snare(), crash()

# ---------- 音樂 ----------
def lead(f, t, d, v=0.2, pan=0.0, kind="tri"):
    put(music, tone(f, d, kind, 0.006, 2.2), t, v, pan, 0.25)
    put(music, tone(f * 2.003, d, "sine", 0.006, 3), t, v * 0.25, pan, 0.2)

def band_on(a, b, mel_from=None, octave=1, drums=1, double=False, arp=0.05):
    """a～b 拍的樂團；和弦每兩拍一換，跟遊戲的低音走向相同"""
    for k in range(int(round((b - a) * 2))):
        beat = a + k / 2
        i = int(round(((mel_from if mel_from is not None else a) % 16) * 2)) + k
        t, c = beat * B, CHORD[(i // 4) % 8]
        bass = BASS[(i // 4) % 8]
        if mel_from is not None and MEL[i % 32]:
            lead(MEL[i % 32] * octave, t, B * 0.62, 0.21 / octave ** 0.4)
        put(music, tone(bass / 2 * (2 if i % 2 else 1), B * 0.42, "saw", 0.004, 2.5), t, 0.2)
        put(music, tone(bass / 2, B * 0.45, "sine", 0.004, 1.5), t, 0.26)
        if i % 2:  # 反拍和弦
            for j, f in enumerate(c): put(music, tone(f, 0.14, "square", 0.003, 4), t, 0.036, (j - 1) * 0.5, 0.2)
        for s in range(2): put(music, tone(c[(i * 2 + s) % 3] * 2, 0.1, "square", 0.002, 5), t + s * B / 4, arp, 0.6 * (-1) ** s, 0.3)
        if drums:
            if i % 2 == 0: put(music, KICK, t, 0.5 * drums)
            if i % 4 == 2: put(music, SNARE, t, 0.27 * drums, 0, 0.15)
            put(music, hat(), t, (0.1 if i % 2 else 0.055) * drums, 0.25)
            if double:
                put(music, hat(), t + B / 4, 0.06 * drums, -0.25)
                if i % 2: put(music, KICK, t + B / 4, 0.22 * drums)

def chord(fs, t, d, v=0.07):
    for j, f in enumerate(fs):
        for det in (0.997, 1.003): put(music, tone(f * det, d, "saw", 0.01, 3), t, v, (j / (len(fs) - 1) - 0.5) * 1.4, 0.4)

def fill(a, n, v0=0.12, v1=0.3, div=4):
    for k in range(n): put(music, SNARE, (a + k / div) * B, v0 + (v1 - v0) * k / max(1, n - 1), 0, 0.1)

# 鬧鐘：低音脈衝堆疊 → 片名
for k in range(8): put(music, tone(65, 0.2, "saw", 0.003, 4), k * B / 2, 0.16 + 0.015 * k)
put(music, rise(4 * B, 400, 7000), 0, 0.16)
for k in (4, 5, 6, 7): put(music, KICK, k * B / 2, 0.42)
fill(3, 4)
chord((262, 330, 392, 523, 784), 4 * B, 1.6); put(music, CRASH, 4 * B, 0.26, 0, 0.2); put(music, KICK, 4 * B, 0.8)
put(music, tone(65, 1.2, "sine", 0.002, 3), 4 * B, 0.4)
band_on(4, 8, None, drums=0.75)
for k, f in enumerate([523, 659, 784, 1047, 0, 880, 784, 0]):
    if f: lead(f, (4 + k / 2) * B, B * 0.7, 0.2)
fill(7, 4)
band_on(8, 16, 8 - 8)
fill(15.25, 3)
band_on(16, 24, 8)
fill(23.25, 3)
# 第三段：高八度、碎拍、半音往上推
band_on(24, 31.5, 0, octave=2, double=True, arp=0.07)
put(music, rise(4 * B, 600, 9000), 28 * B, 0.2)
fill(30, 7, 0.1, 0.34)
# 三種回答：樂團收小
put(music, CRASH, 32 * B, 0.18)
band_on(32, 36, 8, drums=0.55, arp=0.03)
# 遲到：上課鐘聲旋律（同遊戲）
for k, f in enumerate([659, 523, 587, 392]): put(music, add(tone(f, 1.5, "sine", 0.004, 4), 0.4 * tone(f * 2.76, 0.8, "sine", 0.002, 6)), (36 + k * 0.75) * B, 0.2, 0, 0.6)
for k in range(6): put(music, tone(98, 0.12, "tri", 0.003, 4), (36 + k / 2) * B, 0.22)
# 壓垮：音樂抽掉，只剩低風聲、慢慢下行的四個音、心跳
put(music, noise(6 * B, 60, 420, 0.4, 0.5), 39 * B, 0.1, 0, 0.3)
for k, f in enumerate([392, 330, 262, 196]): put(music, tone(f, 2.4, "sine", 0.03, 4), (40.5 + k) * B, 0.16, 0, 0.9)
put(music, tone(98, 2.8, "sine", 0.4, 1.5), 40 * B, 0.12, 0, 0.3)
put(music, rise(1.2 * B, 800, 9000), 43.8 * B, 0.16)
# 彩蛋到結算
put(music, CRASH, 45 * B, 0.22)
band_on(45, 52, 0, arp=0.055)
fill(51.25, 3)
# 收尾：IV–V–I，最後一個和弦自然收掉
put(music, CRASH, H["endSlam"] * B, 0.24, 0, 0.2); put(music, KICK, H["endSlam"] * B, 0.8)
for b0, c, ba in ((52.25, (349, 440, 523, 698), 87), (53, (392, 494, 587, 784), 98)):
    chord(c, b0 * B, 0.75 * B * 1.2, 0.06); put(music, tone(ba, B * 0.9, "saw", 0.004, 2), b0 * B, 0.22)
for b0, f in ((52.25, 880), (52.625, 1047), (53, 988), (53.5, 1175)): lead(f, b0 * B, B * 0.5, 0.2)
for b0 in (53, 53.5): put(music, SNARE, b0 * B, 0.2)
chord((262, 330, 392, 523, 784, 1047), 54 * B, 2 * B, 0.075); lead(1047, 54 * B, 1.9 * B, 0.24)
put(music, tone(65, 1.9 * B, "sine", 0.003, 2.5), 54 * B, 0.45); put(music, KICK, 54 * B, 0.7); put(music, CRASH, 54 * B, 0.2, 0, 0.2)
for k, f in enumerate([523, 659, 784, 1047, 1319, 1568]): put(music, tone(f * 2, 0.3, "tri", 0.003, 4), 54 * B + k * B / 4, 0.06, (-1) ** k * 0.5, 0.5)

# 走進噪音：音樂只剩低頻（同遊戲 MUFFLE_FREQ），撿到耳機那一拍才打開
hits = [e["t"] for e in EV if e["type"] == "hit"]
t_in, t_ph = hits[1], next(e["t"] for e in EV if e["type"] == "phones")
def muffle(x):
    lo = band(x, 1, 420) * 0.9
    t = np.arange(N) / SR
    m = np.clip((t - t_in) / 0.1, 0, 1) * np.clip((t_ph - t) / 0.02, 0, 1)
    return x * (1 - m[:, None]) + lo * m[:, None]

# ---------- 音效 ----------
for k in range(16):  # 鬧鐘：遊戲的 1760 Hz 嗶嗶嗶
    if k % 4 != 3 and k * B / 4 < 3 * B: put(sfx, tone(1760, 0.08, "square", 0.002, 1.5), k * B / 4, 0.13 if k < 8 else 0.06)
put(sfx, tone(330, 0.22, "square", 0.002, 3, 880), H["surprise"] * B, 0.14, 0, 0.3)
put(sfx, noise(0.3, 500, 5000, 3, 0.1), H["surprise"] * B - 0.1, 0.16)
put(sfx, noise(0.2, 700, 6000, 2, 0.12), H["titleSlam"] * B - 0.18, 0.2)
put(sfx, noise(0.35, 80, 900, 6), H["titleSlam"] * B, 0.5, 0, 0.3)

def clang(t, v):  # 圍籬落地：非整數倍諧波的金屬聲
    for f, g in ((173, 1), (286, 0.8), (467, 0.7), (751, 0.5), (1214, 0.35), (2310, 0.2)):
        put(sfx, tone(f, 0.55, "sine", 0.001, 7), t, 0.12 * v * g, rng.uniform(-0.5, 0.5), 0.35)
    put(sfx, noise(0.16, 300, 5000, 6), t, 0.42 * v); put(sfx, tone(90, 0.25, "sine", 0.001, 5, 45), t, 0.5 * v)
for w in CUES["walls"]:
    put(sfx, noise(0.2, 400, 3000, 0, 0.18), w * B - 0.2, 0.12)
    clang(w * B, 0.9)
    for k in range(4): put(sfx, noise(0.03, 1500, 5000, 4), w * B + 0.14 + k * 0.07, 0.09)  # 吊起來的鏈條聲

for e in EV:
    t = e["t"]
    if e["type"] == "step": put(sfx, noise(0.05, 300, 900, 4), t, 0.07, 0)
    if e["type"] == "dash":
        put(sfx, tone(300, 0.35, "saw", 0.003, 2, 1200), t, 0.12, 0, 0.3); put(sfx, noise(0.5, 1500, 9000, 4), t, 0.22)
    if e["type"] == "phones":
        for k, f in enumerate([659, 880, 1319]): put(sfx, tone(f, 0.22, "square", 0.002, 3), t + k * 0.06, 0.1, 0, 0.4)
    if e["type"] == "eggOut":
        for k, f in enumerate([523, 659, 784, 1047]): put(sfx, tone(f, 0.3, "tri", 0.003, 3), t + k * B / 8, 0.14, 0, 0.3)
clang(hits[0], 0.8); put(sfx, tone(320, 0.25, "tri", 0.002, 3, 180), hits[0], 0.26)
# 電鑽與耳鳴
for k in range(8):
    t = t_in + k * B / 4
    if t < t_ph - 0.03: put(sfx, noise(0.07, 500, 1300, 4), t, 0.5); put(sfx, tone(140, 0.07, "saw", 0.002, 3), t, 0.14)
n = t_ph - t_in
put(sfx, tone(3150, n, "sine", 0.15, 0.3) + 0.6 * tone(3168, n, "sine", 0.15, 0.3), t_in, 0.022)
put(sfx, noise(n, 200, 1100, 0, 0.1), t_in, 0.035)
for k in range(12):  # 戴上耳機後，敲擊聲變成音符（同遊戲 HEADPHONE_NOTES）
    put(sfx, tone([1047, 1319, 1568, 2093][k % 4], 0.22, "tri", 0.002, 4), t_ph + (k + 2) * B / 4, 0.075, (-1) ** k * 0.6, 0.5)
for k in range(8): put(sfx, tone(1500, 0.05, "square", 0.001, 3), (24 + k) * B, 0.07)  # 倒數滴答
for k, b0 in enumerate(H["panels"]): put(sfx, tone(880, 0.08, "square", 0.002, 2), b0 * B, 0.05); put(sfx, tone(1175, 0.12, "square", 0.002, 2), b0 * B + 0.09, 0.05)
a, b, c = H["replies"]
for k, f in enumerate([659, 784, 1047]): put(sfx, tone(f, 0.18, "tri", 0.003, 3), a * B + k * 0.07, 0.15, -0.5, 0.3)
put(sfx, tone(392, 0.14, "tri", 0.003, 3), b * B, 0.22)
put(sfx, tone(150, 0.32, "saw", 0.003, 2, 105), c * B, 0.2, 0.5)
put(sfx, noise(0.2, 150, 1600, 5), H["door"] * B, 0.5, 0.3, 0.3); put(sfx, tone(90, 0.2, "square", 0.002, 3), H["door"] * B, 0.14)
for k in range(5): put(sfx, tone(1300 + 120 * k, 0.05, "square", 0.002, 3), H["door"] * B + 0.16 + k * 0.05, 0.05)
put(sfx, noise(0.25, 150, 1200, 5, 0.02), H["bump"] * B, 0.2)
put(sfx, noise(0.09, 400, 1500, 4), (H["bump"] + 1.75) * B, 0.16, 0.2, 0.5)
for b0 in H["heartbeats"]: put(sfx, tone(62, 0.3, "sine", 0.004, 4, 40), b0 * B, 0.4); put(sfx, tone(124, 0.18, "sine", 0.004, 5, 80), b0 * B, 0.12)
for k, f in enumerate([659, 523, 587, 392]): put(sfx, tone(f, 0.9, "sine", 0.003, 5), (45 + k * 0.5) * B, 0.15, 0, 0.5)
put(sfx, tone(260, 0.2, "square", 0.002, 3, 420), H["shout"] * B, 0.15); put(sfx, noise(0.3, 500, 4000, 4, 0.01), H["shout"] * B, 0.22)
for k in range(8): put(sfx, tone(1000 + k * 60, 0.04, "square", 0.002, 3), (49.2 + k / 8) * B, 0.05)
put(sfx, noise(0.2, 100, 1800, 6), H["stamp"] * B, 0.45, 0, 0.2); put(sfx, tone(784, 0.25, "tri", 0.002, 3), H["stamp"] * B, 0.14)
put(sfx, noise(0.35, 80, 900, 6), H["endSlam"] * B, 0.4, 0, 0.3)

# ---------- 混音與母帶 ----------
t = np.arange(int(1.1 * SR)) / SR
ir = np.stack([band(rng.standard_normal(len(t)), 250, 6500) * np.exp(-5.5 * t) for _ in range(2)], 1)
ir /= np.sqrt((ir ** 2).sum(0))
L = 2 ** int(np.ceil(np.log2(N + len(ir))))
wet = np.fft.irfft(np.fft.rfft(send, L, axis=0) * np.fft.rfft(ir, L, axis=0), L, axis=0)[:N]
for b0 in CUES["walls"] + [H["fence"], H["titleSlam"]]:  # 大撞擊時音樂讓一下
    i = int(b0 * B * SR); m = int(0.22 * SR); music[i:i + m] *= np.linspace(0.45, 1, m)[:len(music[i:i + m]), None]
mix = muffle(music + 0.5 * wet) + sfx
mix = band(mix, 28, 19000)
end = int(0.12 * SR); mix[-end:] *= np.linspace(1, 0, end)[:, None] ** 2

def peak_env(x, os_=4):  # 4 倍過取樣的真峰值
    X = np.fft.rfft(x, axis=0)
    y = np.fft.irfft(np.concatenate([X, np.zeros((N * os_ // 2 + 1 - len(X), 2))]), N * os_, axis=0) * os_
    return np.abs(y).max(1).reshape(N, os_).max(1)

def limit(x, ceil):
    e = peak_env(x)
    g = np.minimum(1, ceil / np.maximum(e, 1e-9))
    w = int(0.003 * SR)
    v = np.lib.stride_tricks.sliding_window_view(np.pad(g, (w, w), mode="edge"), 2 * w + 1).min(1)
    rel = np.exp(-1 / (0.08 * SR)); out, c = np.empty(N), 1.0
    for i, q in enumerate(v): c = q if q < c else 1 - (1 - c) * rel if 1 - (1 - c) * rel < q else q; out[i] = c
    k = np.hanning(2 * w + 1); out = np.convolve(np.pad(out, (w, w), mode="edge"), k / k.sum(), "valid")
    return x * np.minimum(out, 1)[:, None]

def save(x, f):
    d = (rng.random(x.shape) - rng.random(x.shape)) / 32768
    with wave.open(f, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(x + d, -1, 1) * 32767).astype("<i2").tobytes())

def lufs(f):
    s = subprocess.run(["ffmpeg", "-hide_banner", "-i", f, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    s = s[s.rindex("Summary"):]
    return float(re.search(r"I:\s+(-?[\d.]+)", s)[1]), float(re.search(r"Peak:\s+(-?[\d.]+)", s)[1])

tmp = tempfile.mktemp(suffix=".wav")
gain = 0.3 / np.sqrt((mix ** 2).mean()) * 0.5
for _ in range(6):
    y = limit(mix * gain, 10 ** (-1.8 / 20)); save(y, tmp)
    i, p = lufs(tmp); print(f"{i:.1f} LUFS  {p:.1f} dBTP")
    if abs(i + 14) < 0.06: break
    gain *= 10 ** ((-14 - i) / 20)
os.replace(tmp, sys.argv[1]) if os.path.dirname(tmp) == os.path.dirname(sys.argv[1]) else (save(y, sys.argv[1]), os.remove(tmp))
