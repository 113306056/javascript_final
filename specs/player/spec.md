# player Specification

## Purpose

定義玩家角色的位置、左右移動方式與道路邊界，讓玩家在捲動的校園中閃避障礙物。

> 本規格中以 `大寫名稱` 標示的數值為可調參數，初始值見 `design.md`。

## Requirements

### Requirement: 畫布與角色位置

遊戲畫布 SHALL 為橫式，尺寸為 `CANVAS_WIDTH` × `CANVAS_HEIGHT`。
角色的垂直位置 MUST 固定在 `PLAYER_Y`（畫面下方約 1/5 處），遊戲進行中不得改變。

#### Scenario: 遊戲開始時的角色位置
- **GIVEN** 玩家從開始畫面進入遊戲
- **WHEN** 第一段關卡開始
- **THEN** 角色出現在畫布水平中央、垂直位置 `PLAYER_Y`

#### Scenario: 角色不會前進或後退
- **GIVEN** 遊戲進行中
- **WHEN** 玩家按下任何按鍵（包含上、下方向鍵）
- **THEN** 角色的垂直位置維持在 `PLAYER_Y`

### Requirement: 左右移動

玩家 SHALL 能以左、右方向鍵或 A、D 鍵控制角色左右移動，速度為 `PLAYER_SPEED`。
沒有按鍵時，角色 MUST 停在原地。

#### Scenario: 按住左鍵
- **GIVEN** 角色位於畫布中央，且未處於停頓狀態
- **WHEN** 玩家按住左方向鍵或 A 鍵
- **THEN** 角色以 `PLAYER_SPEED` 持續向左移動

#### Scenario: 放開按鍵
- **GIVEN** 角色正在向右移動
- **WHEN** 玩家放開右方向鍵與 D 鍵
- **THEN** 角色停止水平移動

#### Scenario: 同時按下左右鍵
- **GIVEN** 遊戲進行中
- **WHEN** 玩家同時按住向左與向右的按鍵
- **THEN** 角色不移動

### Requirement: 道路邊界

角色 MUST NOT 離開場景圖中間的道路範圍（`ROAD_LEFT` 到 `ROAD_RIGHT`）。
三張場景圖的道路寬度不同，因此道路範圍 SHALL 依目前所在的路段設定。

#### Scenario: 走到道路左邊緣
- **GIVEN** 角色的左側已貼齊目前路段的道路左邊緣
- **WHEN** 玩家繼續按住左方向鍵
- **THEN** 角色停在道路邊緣，不會走到兩側的建築或草地上

### Requirement: 停頓時無法移動

角色處於停頓狀態時（見 `straw` 規格的「碰撞後停頓」），玩家的左右操作 MUST 暫時無效。

#### Scenario: 停頓中按方向鍵
- **GIVEN** 角色剛撞到障礙物，正處於停頓狀態
- **WHEN** 玩家按下左方向鍵
- **THEN** 角色不移動，直到停頓結束

### Requirement: 角色外觀

每一局開始時，玩家角色 SHALL 使用 `PLAYER_FILE`（`ped/npc_stop_14.png`）。移動中角色 SHALL 有走路效果：身體上下晃動，腳每隔 `STEP_TIME` 左右交替；碰撞停頓時站著不動。
角色圖 MUST 以素材包中已縮好的尺寸原尺寸顯示，不再於程式中縮放。
角色沒有逐格走路動畫，改由程式讓角色以 `BOB_AMPLITUDE` 的幅度、`BOB_PERIOD` 的週期上下輕微晃動，表現走路；停頓時 MUST 停止晃動。

#### Scenario: 隨機角色
- **GIVEN** 玩家在開始畫面按下空白鍵
- **WHEN** 新的一局開始
- **THEN** 角色是男玩家或女玩家其中之一，整局不變

#### Scenario: 走路晃動
- **GIVEN** 遊戲進行中，角色沒有停頓
- **WHEN** 畫面更新
- **THEN** 角色上下輕微晃動

#### Scenario: 停頓時不晃動
- **GIVEN** 角色剛撞到障礙物，正在停頓
- **WHEN** 畫面更新
- **THEN** 角色停止晃動，直到停頓結束
