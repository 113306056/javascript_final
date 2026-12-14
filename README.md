# 政大移動迷宮

左右閃避校園施工圍籬、噪音與人潮，在 08:10 上課前趕到教室的網頁小遊戲。每撞一次多一根稻草，第 5 根就被壓垮。

從開始畫面、三段關卡、五種結局到結算畫面都能完整遊玩。尚未完成的部分見[待辦與已知問題](#待辦與已知問題)。

## 執行方式

不需要安裝套件或建置，但要透過本機伺服器開啟（直接點開 `index.html` 會讀不到圖片），並需要網路（p5.js 1.9.4 從 CDN 載入）。在專案根目錄執行：

```bash
python3 -m http.server 8000
```

再開啟 http://localhost:8000 。改完程式或圖片卻沒變化時，按 Cmd+Shift+R（Windows：Ctrl+Shift+R）清除快取。

操作：←→ 或 A／D 移動，空白鍵開始與繼續，Esc 或右上角按鈕開啟選單。

## 檔案

| 位置 | 內容 |
| --- | --- |
| `index.html` | 頁面與 canvas 縮放樣式 |
| `config.js` | 所有可調數值、各段設定、結局文字、素材清單 |
| `sketch.js` | 遊戲邏輯與繪圖 |
| `public/assets/` | 圖片素材 |
| `design.md` | 參數表，名稱與 `config.js` 一致 |
| `specs/player/spec.md` | 角色位置、左右移動、道路邊界 |
| `specs/obstacles/spec.md` | 施工圍籬、噪音氣泡、兩種行人；必定留有可通過的路 |
| `specs/straw/spec.md` | 稻草累積、碰撞後停頓、無敵時間、被壓垮 |
| `specs/countdown/spec.md` | 路線與捲動、三段關卡與換景、上課倒數、抵達與遲到 |
| `specs/ending/spec.md` | 開始畫面、右上角選單、五種結局、結算畫面、重新開始 |

規格以 Requirement（SHALL／MUST）+ Scenario（GIVEN／WHEN／THEN）撰寫，每個 Scenario 都可以直接當成試玩驗收的檢查項目。

## 素材

`public/assets/` 底下的資料夾：

| 資料夾 | 內容 |
| --- | --- |
| `player/` | 男、女玩家（每局隨機） |
| `ped/` | 行人：`group_stop_*`、`npc_stop_*` 為停滯的人，`npc_block_*` 為不讓路的人 |
| `fence/` | 圍籬拼接片：`fence_a/b/c` 各有 `_left`、`_mid`、`_right` 三片；`fence_whole_*`、`fence_panel` 為備用，目前沒有使用 |
| `bg/` | 三段場景圖，1280×3840 |
| `screens/` | 封面 `title.png`、結算 `result_bg.png`，1280×720 |
| `ui/` | 稻草欄 `straw_0–5`、時鐘底框 `clock_frame`、UI 元件 `ui_*`（實際使用的列在 `config.js` 的 `UI_FILES`） |

`mapping.csv` 列出每個檔名對應的原始檔與顯示尺寸。

- 只能用 PNG 等網頁圖片格式，**不能用 PDF**。
- 圖片一律以原尺寸顯示，程式不縮放，尺寸要先做對。
- 每段路線為 3000px，背景高度至少要 3720px 才不會捲出圖片。
- 素材位置由 `config.js` 的 `ASSET_ROOT` 決定。**搬動 `index.html` 或 `assets/` 時要一起改**，否則圖片會全部載入失敗（開始畫面上方會出現紅色提示）。

## 想改什麼，改哪裡

| 需求 | 位置 |
| --- | --- |
| 速度、秒數、生成頻率、難度 | `config.js`，並同步 `design.md`，不必改規格 |
| 地點名稱、副標、道路範圍 | `config.js` 的 `STAGES`，並同步 `specs/countdown/spec.md`（名稱、副標）或 `design.md`（道路範圍） |
| 結局與結算文字 | `config.js` 的 `ENDINGS`，並同步 `specs/ending/spec.md` |
| 遊戲規則 | 先改 `specs/`，再改 `sketch.js` |
| 更換背景 | 覆蓋 `public/assets/bg/` 的同名 PNG，再重新核對 `STAGES` 的 `lane` |

## 已確認的決定

- 角色、行人與圍籬缺口限制在背景中間的道路，不延伸到畫布邊緣。各段寬度不同（320／330／440px）。
- 主角每局隨機男女，不提供選角。
- 使用純 p5.js，沒有用 p5.play。
- 同時成立時的判定順序：壓垮 > 遲到 > 準時抵達。
- 圍籬上下 110px 內不生成其他障礙物，且 `FENCE_CLEARANCE` 必須大於角色高度（72px）。調小可能讓玩家被圍籬和行人夾住而卡關。
- 離缺口 8px 以內會自動滑進去（`FENCE_SLIP`），避免看起來對準了卻過不去。

## 待辦與已知問題

更新日期：2026-12-15

- [ ] 真人試玩並調整難度。目前只用自動玩家模擬過：會規劃路線的自動玩家 150 局中有 115 局拿到 0–1 根稻草，但這不代表真人的難度。
- [ ] 「遲到」與「壓垮」結局的圖（`end_late.png`、`end_collapse1.png`、`end_collapse2.png`）尚未提供，目前是深色背景。收到後改 `sketch.js` 的 `preload()` 與 `drawEnding()`。
- [ ] 結算畫面上方與選單上方的緞帶是空白的，規格沒有指定文字，需要企劃決定。
- [ ] 第三段開頭，右側的樹有一小部分伸進道路，角色靠右時會短暫走在樹上。
- [ ] 沒有音效，也不支援手機觸控操作。
- [ ] 專案沒有自動化測試；先前的模擬腳本沒有放進專案。
- [ ] `.DS_Store` 被 git 追蹤，建議加入 `.gitignore`。

## 測試範圍

- 以自動玩家模擬 1600 局，沒有卡關，角色也沒有走出道路。
- 在瀏覽器確認過：圖片全部載入、選單暫停時倒數停止、回主畫面、結局與結算畫面、再走一次會重設。
- 沒有測過：手機、Windows，以及不同瀏覽器的差異。
