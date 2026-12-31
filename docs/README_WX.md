# 2048 射击：数字合成（微信小游戏版）

## 1. 快速运行（微信开发者工具）
1. 打开 **微信开发者工具** → 导入项目 → 选择 `wx-minigame/` 目录。
2. `project.config.json` 中默认使用 `touristappid`（测试号），上线前请替换为你自己的小游戏 `appid`。
3. 工程已接入 `js/game-core.js`（由 `node scripts/build-wx-minigame.mjs` 从 `src/core`、`GameConfig`、`SaveManager`、`AdManager` 自动编译生成）。

## 2. 替换流量主（IAA）广告位 ID
打开 `src/config/GameConfig.ts`，在 `GAME_CONFIG.ads` 中替换以下占位符，然后重新运行 `node scripts/build-wx-minigame.mjs`（以及 `node scripts/bundle-standalone.mjs`）：

- `rewardedVideoAdUnitId`: 激励视频广告位 ID（`adunit-xxxx`）
- `interstitialAdUnitId`: 插屏广告位 ID（`adunit-xxxx`）
- `bannerAdUnitId`: Banner 横幅广告位 ID（`adunit-xxxx`）

> 在未替换真实 `adunit-` ID 或处于网页预览时，`mockWhenUnavailable: true` 会自动弹出模拟观看确认框，方便直接体验完整激励流程。上线前请确保填入真实 ID。

## 3. IAA 广告设计与频次控制
- **激励视频（核心变现，主动触发）**
  - **免费领金币**：底部 `🎬 +60` 按钮，看完得 **+60 金币**（够用 2 次道具），每日上限 **3 次**（跨日自动重置）。
  - **复活继续**：Game Over 弹窗提供 `🎬 看视频复活（消3格）`，优先清除最满列的底部阻碍方块并自动触发连锁合成，每局限 **1 次**。
  - **结算加赠金币**：Game Over 弹窗可额外观看视频领 **+60 金币**（共用每日次数）。
- **插屏广告（克制低频）**
  - 仅在点击「重开 / 再来一局」时尝试触发。
  - 启动前 **60 秒** 不弹；两次插屏间隔至少 **90 秒**。
- **Banner 广告（零遮挡）**
  - 底部已预留 `64px` 安全区域，自动避开棋盘、发射轨道和道具栏，并适配全面屏底部 `safeArea`。

## 4. 数值与规则
- 发射数字固定为 **`2、4、8、16、32`**，等概率（各 20%）。
- 合成结果 ≥ **128**（含连锁合成）每次奖励 **+30 金币**。
- 道具：**🔨 消除**（30 金币）、**⇄ 换位**（30 金币）。
