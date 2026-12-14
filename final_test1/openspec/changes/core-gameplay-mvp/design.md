# Design: Core Gameplay MVP

## State & Timing
- `gameState`: `"PLAYING" | "COLLAPSED" | "LATE" | "ARRIVED"`
- `elapsedSec` 累計遊玩時間，`timeLeft` 負責上課倒數計時；碰撞時觸發 `hitPauseTimer` 短暫停頓捲動與玩家移動，但 `timeLeft` 持續扣減。

## Difficulty & Stage Curve
- 隨 `elapsedSec` 提升捲動速度（`scrollSpeed`）與縮短生成間隔（`spawnInterval`），並依時間階段帶出圍籬、噪音氣泡與人潮。

## Obstacles & Collision
- 以 `Obstacle` 類別管理 `fence`、`noise`、`crowd`，放入陣列更新並在離開畫面下方後移除。
- 以 `hitObstacleIds` (`Set`) 記錄已碰撞障礙物 `id`，確保同一障礙物只增加 1 根稻草，並以 `stats` 物件累計各類次數。