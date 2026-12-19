# 《政在施工中》Demo 介紹影片

3 分 50 秒，1920×1080、60 fps。開頭 → 規則 → 三段關卡 → 五種結局 → 彩蛋 → 結算 → 收尾。

畫面直接載入遊戲的程式與素材逐格算出。三段關卡是連續的一局，照遊戲原本的速度、倒數與碰撞規則進行；障礙物位置與角色走法是事先安排的，說明卡出現時暫停。

| 檔案 | 內容 |
| --- | --- |
| `demo_無旁白.mp4` | 配樂、音效、字幕齊全，用來配自己的旁白 |
| `subtitles.srt` | 字幕檔（畫面上已有字幕，上傳平台時可另外附上） |
| `lines.json` | 旁白與字幕文字、出現時機 |
| `demo.js` | 分鏡，沿用 `ad/film.js` 的鏡頭與像素大字 |
| `audio.py` | 配樂與音效合成 |

沒有使用 `headphones.mp3`（有版權）與金萱字體（授權不可轉交）。

重做（在專案根目錄，需要 Chrome、ffmpeg、Node 22、numpy）：

```bash
SS=1 node demo/render.mjs events events.json
python3 demo/audio.py events.json .
node demo/render.mjs video silent.mp4
ffmpeg -i silent.mp4 -i bed.wav -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart demo/demo_無旁白.mp4
```

預覽單一時間點：`python3 -m http.server 8000`，再開 http://localhost:8000/demo/?t=50 。
