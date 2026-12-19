// 用本機 Chrome 逐格輸出。用法：
//   node ad/render.mjs stills 0.2,3,12.5 輸出資料夾     → 靜態畫面
//   node ad/render.mjs video 輸出.mp4 [分頁數]          → 無聲影片
//   node ad/render.mjs events ad/events.json            → 模擬事件時間
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
const ROOT = path.resolve(import.meta.dirname, "..");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const [mode, a1, a2] = process.argv.slice(2);
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png" };
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
// 每個分頁用不同子網域，Chrome 才會各開一個行程、真正平行算圖
let tab = 0;
const base = () => `http://w${tab++}.localhost:${server.address().port}/ad/index.html`;
const prof = fs.mkdtempSync(path.join(os.tmpdir(), "ad-chrome-"));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${prof}`, "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((r, j) => { let s = ""; chrome.stderr.on("data", (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) r(m[0]); }); chrome.on("exit", () => j(new Error(s))); });
const ws = new WebSocket(wsUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w[1](new Error(JSON.stringify(m.error))) : w[0](m.result); }
  else if (m.method === "Runtime.exceptionThrown") console.error("頁面錯誤", m.params.exceptionDetails.exception?.description);
};
const send = (method, params = {}, sessionId) => new Promise((r, j) => { wait.set(++id, [r, j]); ws.send(JSON.stringify({ id, method, params, sessionId })); });
async function open() {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Runtime.enable", {}, sessionId);
  await send("Page.enable", {}, sessionId);
  await send("Page.navigate", { url: base() }, sessionId);
  const ev = async (x) => {
    const r = await send("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };
  for (let i = 0; i < 300 && !(await ev("!!window.ready").catch(() => 0)); i++) await new Promise((r) => setTimeout(r, 100));
  const missing = await ev("failedAssets.join()");
  if (missing) throw new Error("素材載入失敗 " + missing);
  return { ev, frame: async (i) => Buffer.from(await ev(`(async()=>{renderFrame(${i});const b=await toBlob();const u=new Uint8Array(await b.arrayBuffer());let s='';for(let k=0;k<u.length;k+=32768)s+=String.fromCharCode.apply(null,u.subarray(k,k+32768));return btoa(s)})()`), "base64") };
}
try {
  const cues = JSON.parse(fs.readFileSync(path.join(ROOT, "ad/cues.json")));
  if (mode === "events") {
    const p = await open();
    fs.writeFileSync(a1, JSON.stringify(await p.ev("collectEvents()"), null, 1));
  } else if (mode === "stills") {
    const p = await open();
    fs.mkdirSync(a2, { recursive: true });
    for (const t of a1.split(",")) fs.writeFileSync(path.join(a2, `${(+t).toFixed(2).padStart(5, "0")}.png`), await p.frame(Math.round(t * cues.fps)));
  } else {
    const N = cues.fps * cues.duration, n = +(a2 || 7), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ad-seg-"));
    let done = 0;
    const segs = await Promise.all(Array.from({ length: n }, async (_, w) => {
      const from = Math.round((N * w) / n), to = Math.round((N * (w + 1)) / n), f = path.join(tmp, `${w}.mkv`);
      const p = await open();
      const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "png", "-r", String(cues.fps), "-i", "-", "-c:v", "libx264rgb", "-qp", "0", "-preset", "ultrafast", f], { stdio: ["pipe", "inherit", "inherit"] });
      for (let i = from; i < to; i++) {
        if (!ff.stdin.write(await p.frame(i))) await new Promise((r) => ff.stdin.once("drain", r));
        if (++done % 100 === 0) console.log(`${done}/${N}`);
      }
      ff.stdin.end();
      await new Promise((r) => ff.on("close", r));
      return f;
    }));
    fs.writeFileSync(path.join(tmp, "l.txt"), segs.map((s) => `file '${s}'`).join("\n"));
    const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", path.join(tmp, "l.txt"), "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "15", "-r", String(cues.fps), "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", a1], { stdio: "inherit" });
    await new Promise((r, j) => ff.on("close", (c) => (c ? j(new Error("ffmpeg " + c)) : r())));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
} finally {
  chrome.removeAllListeners("exit"); chrome.kill(); server.close(); ws.close();
  setTimeout(() => { fs.rmSync(prof, { recursive: true, force: true }); process.exit(); }, 500);
}
