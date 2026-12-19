// 用本機 Chrome 逐格輸出。用法：
//   node demo/render.mjs stills 0.2,3,12.5 輸出資料夾     → 靜態畫面
//   node demo/render.mjs video 輸出.mp4 [分頁數]        → 無聲影片
//   node demo/render.mjs events demo/events.json            → 模擬事件時間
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
const base = () => `http://w${tab++}.localhost:${server.address().port}/demo/index.html${process.env.SS ? "?ss=" + process.env.SS : ""}`;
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
  return { ev, frame: async (i, type = "image/png") => Buffer.from(await ev(`(async()=>{renderFrame(${i});const b=await new Promise(r=>out.toBlob(r,'${type}',0.97));const u=new Uint8Array(await b.arrayBuffer());let s='';for(let k=0;k<u.length;k+=32768)s+=String.fromCharCode.apply(null,u.subarray(k,k+32768));return btoa(s)})()`), "base64") };
}
try {
  const probe = await open(), cues = JSON.parse(await probe.ev("JSON.stringify(demoMeta())"));
  if (mode === "meta") console.log(JSON.stringify(cues));
  else if (mode === "eval") console.log(await probe.ev(a1));
  else if (mode === "events") {
    const p = await open();
    fs.writeFileSync(a1, JSON.stringify(await p.ev("collectSounds()"), null, 1));
  } else if (mode === "stills") {
    const p = await open();
    fs.mkdirSync(a2, { recursive: true });
    for (const t of a1.split(",")) fs.writeFileSync(path.join(a2, `${(+t).toFixed(2).padStart(5, "0")}.png`), await p.frame(Math.round(t * cues.fps)));
  } else {
    // 每 600 格一段，存在「輸出檔.segs」資料夾；已算好的段落會跳過，刪掉某段就能只重算那一段
    const N = Math.round(cues.fps * cues.duration), CH = 600, dir = a1 + ".segs", list = [];
    fs.mkdirSync(dir, { recursive: true });
    for (let s = 0; s < N; s += CH) list.push([s, Math.min(N, s + CH), path.join(dir, String(s).padStart(6, "0") + ".mp4")]);
    const todo = list.filter(([, , f]) => !fs.existsSync(f));
    let done = 0;
    await Promise.all(Array.from({ length: +(a2 || 7) }, async () => {
      const p = await open();
      for (let job; (job = todo.shift()); ) {
        const [from, to, f] = job;
        const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-r", String(cues.fps), "-i", "-", "-vf", "scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", process.env.CRF || "19", "-threads", "2", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-f", "mp4", f + ".tmp"], { stdio: ["pipe", "inherit", "inherit"] });
        for (let i = from; i < to; i++) {
          if (!ff.stdin.write(await p.frame(i, "image/jpeg"))) await new Promise((r) => ff.stdin.once("drain", r));
          if (++done % 600 === 0) console.log(`${done}/${N}`);
        }
        ff.stdin.end();
        await new Promise((r, j) => ff.on("close", (c) => (c ? j(new Error("ffmpeg " + c)) : r())));
        fs.renameSync(f + ".tmp", f);
      }
    }));
    fs.writeFileSync(path.join(dir, "list.txt"), list.map(([, , f]) => `file '${path.resolve(f)}'`).join("\n"));
    const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", path.join(dir, "list.txt"), "-c", "copy", a1], { stdio: "inherit" });
    await new Promise((r, j) => ff.on("close", (c) => (c ? j(new Error("ffmpeg " + c)) : r())));
  }
} finally {
  chrome.removeAllListeners("exit"); chrome.kill(); server.close(); ws.close();
  setTimeout(() => { fs.rmSync(prof, { recursive: true, force: true }); process.exit(); }, 500);
}
