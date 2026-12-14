# 政大移動迷宮：規格使用說明

這個資料夾是遊戲的完整規格草稿，由企劃撰寫，作為 OpenSpec 規格驅動開發（SDD）的輸入。

## 檔案

| 檔案 | 內容 |
| --- | --- |
| `specs/player/spec.md` | 角色位置、左右移動、道路邊界 |
| `specs/obstacles/spec.md` | 施工圍籬、噪音氣泡、兩種行人；必定留有可通過的路 |
| `specs/straw/spec.md` | 稻草累積、碰撞後停頓、無敵時間、被壓垮 |
| `specs/countdown/spec.md` | 路線與捲動、三段關卡與換景、上課倒數、抵達與遲到 |
| `specs/ending/spec.md` | 開始畫面、右上角選單、五種結局、結算畫面、重新開始 |
| `design.md` | 所有參數的初始值（試玩時調整這份就好） |

規格以 Requirement（SHALL／MUST）+ Scenario（GIVEN／WHEN／THEN）撰寫。每個 Scenario 都可以直接當成試玩驗收的檢查項目。

## 素材

處理好的素材包（`assets.zip`）解壓後，整個 `assets/` 資料夾放到專案的 `public/assets/`，保留裡面的子資料夾：

| 資料夾 | 內容 |
| --- | --- |
| `player/` | 男、女玩家（每局隨機） |
| `ped/` | 行人：`group_stop_*`、`npc_stop_*` 為停滯的人，`npc_block_*` 為不讓路的人 |
| `fence/` | 圍籬拼接片：`fence_a/b/c` 各有 `_left`、`_mid`、`_right` 三片；另有整排的 `fence_whole_*`、`fence_panel` 備用 |
| `bg/` | 三段場景圖，1280×3840 |
| `screens/` | 封面 `title.png`、結算 `result_bg.png`，1280×720 |
| `ui/` | 稻草欄 `straw_0–5`、時鐘底框 `clock_frame`、原始 UI 元件 `ui_*` |

素材包裡的 `mapping.csv` 列出每個新檔名對應的原始檔與顯示尺寸。所有圖片都已縮成遊戲中的實際顯示尺寸，程式以原尺寸繪製即可。

## 放在哪裡

請把整個資料夾放在專案 repo 的 `docs/game-spec/`，**不要**直接放進 `openspec/specs/`。
`openspec/specs/` 是「系統現在已經做到的行為」，要等每次變更實作完、跑 `/openspec-archive-change` 後才由 OpenSpec 合併進去。

## 分三次變更

每次在 Copilot Chat（Agent 模式）跑 `/openspec-propose`，請 AI 依指定的規格段落產生變更，產生後先審查 proposal、specs、tasks 是否和草稿一致，再跑 `/openspec-apply-change`。

### 變更 1：核心迴圈 `add-core-loop`

做完就有一個可以玩的版本：左右閃避圍籬、累積稻草、撞滿 5 根結束。

- `player`：全部
- `obstacles`：障礙物的生成與移動、必定留有可通過的路、施工圍籬（S 形繞路先不做）
- `straw`：全部（「被壓垮」先顯示簡單的 Game Over 文字即可）
- `countdown`：路線與捲動（只做捲動與速度提高，先不判定抵達）

素材未完成前，角色與圍籬先用色塊代替。

建議 prompt：

```
/openspec-propose 依 docs/game-spec/ 的規格建立核心迴圈：
player 全部；obstacles 的「障礙物的生成與移動」「必定留有可通過的路」「施工圍籬」（不含第三段 S 形繞路）；
straw 全部，被壓垮時先顯示 Game Over 文字；countdown 只做「路線與捲動」。
參數一律從 config.js 讀取，名稱與 docs/game-spec/design.md 一致。技術：p5.js + p5.play。
```

### 變更 2：完整障礙與關卡 `add-obstacles-and-stages`

- `obstacles`：噪音氣泡、行人、圍籬的第三段 S 形繞路、障礙物外觀
- `countdown`：三段關卡、換景與地點提示、上課倒數、抵達與遲到

### 變更 3：結局與流程 `add-endings-and-flow`

- `ending`：全部

完成後把 `straw` 的 Game Over 文字換成正式的「壓垮」結局。

## 修改規則

- 想改遊戲規則：先改這裡的規格，再跑 `/openspec-update-change` 或開新的變更，**不要直接請 AI 改程式**
- 只想調手感（速度、秒數、生成頻率）：改 `design.md` 和 `config.js`，不必改規格
- 每次變更歸檔後，把 `openspec/` 資料夾連同程式一起 commit 到 GitHub
