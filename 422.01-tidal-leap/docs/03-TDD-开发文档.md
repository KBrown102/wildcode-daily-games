# 03 · TDD 技术开发文档 —《踏汐·跃》

> 版本 v1.0 ｜ 架构、模块职责、数据流、接口约定、技术约束与历史坑规避

---

## 1. 技术选型

| 层 | 技术 | 理由 |
|---|---|---|
| 游戏世界 | Canvas 2D | 浮冰/极光/粒子/抛物线，大量动态实体，"画"出来的用 Canvas |
| 界面/HUD | DOM + CSS | 文字排版/网格/多屏幕，"排"出来的用 DOM |
| 音频 | WebAudio（五声音阶，代码合成） | 零外部音频、离线可玩 |
| 存储 | localStorage（带内存降级） | 存档/图鉴/成就/静音 |
| 模块 | 经典 `<script>` + 全局命名空间 `window.TidalLeap` | **不用 ES module**——module 在 file:// 下被 CORS 拦死 |
| 3D | 不用 | 题材一屏可读、蓄力跳跃是 2D 平面动作，不满足上 3D 的任何判据 |

---

## 2. 目录结构与模块职责

```
422.01-tidal-leap/
├── index.html              # 入口：DOM 骨架 + 本地脚本加载
├── css/app.css             # 全部样式（HUD/屏幕/网格/窄屏适配）
├── js/
│   ├── data/config.js      # 【数据层】所有数值常量、蓄力/位移公式、章节/物种/存档键
│   ├── core/save.js        # 【核心层】localStorage 封装 + 内存降级
│   ├── core/audio.js       # 【核心层】WebAudio 五声 + 蓄力升调
│   ├── game/run.js         # 【玩法层】纯逻辑状态机：生成/位移/跳跃/判定/计分（不碰 DOM）
│   ├── game/render.js      # 【玩法层】Canvas 渲染（只画，不改状态）
│   ├── game/achievements.js# 【玩法层】成就判定（纯函数）
│   ├── ui/screens.js       # 【界面层】HUD 更新 + 屏幕管理
│   └── main.js             # 【主控】串联模块、输入、主循环、测试钩子
├── docs/                   # 01 PRD / 02 GDD / 03 TDD / 04 BALANCE / 05 TEST / 06 UI
└── test/                   # harness.node.js（L2）/ smoke.playwright.js（L3）/ 截图
```

**分层纪律**：
- `run.js` 是纯逻辑，可在 node 里直接 require 测试（不依赖 DOM/Canvas）——这是 L2 harness 能跑的前提。
- `render.js` 只读 run 状态、只写 canvas，不修改任何游戏状态。
- `ui/` 只碰 DOM，不碰玩法数值。
- 所有模块挂 `window.TidalLeap.*`，加载顺序由 index.html 底部脚本顺序保证（config 必须最先）。

---

## 3. 数据流

```
输入(pointer/space)
   ↓ beginCharge → chargeStart 时间戳
主循环 frame():
   updateCharge(now) → chargeMs = now - chargeStart (clamp 1200)
   run.update(dt)  → 推进 t / 三角波 / 抛物线 / 落地判定
   renderer.draw(chargeMs, charging) → 画世界 + 弧线 + 落点圈
   ui.updateHUD(run, best)
   ↓ 落地结果 → onLand(result) → 音效/粒子/图鉴/章节 toast
松手 releaseCharge():
   run.jump(chargeMs) → dist = 44 + 0.205×chargeMs → vx = dist / T_air
```

---

## 4. 关键接口

### 4.1 Config（数据层）
```js
TidalLeap.Config.CHARGE.distanceForHold(ms) → number   // 44 + 0.205*clamp(ms,0,1200)
TidalLeap.Config.CHARGE.holdForDistance(dist) → number  // 反向
TidalLeap.Config.PLATFORM.driftOffset(elapsed, drift) → number  // 三角波偏移
TidalLeap.Config.PLATFORM.pulseScale(elapsed, pulse) → number    // 缩放系数
```

### 4.2 Run（玩法层，纯逻辑）
```js
new Run({seed, mode, dex})
run.update(dt)          // 推进一帧；状态 ready/air/fall/rescue/over
run.jump(holdMs)        // 起跳，返回 bool
run.predict(holdMs)     // {x, hit, perfect, target, error}
run.islandX(isl)        // 台子当前 x（含漂移）
run.islandHalf(isl)     // 台子当前半宽（含缩放）
run.playerPos()         // {x,y,squash} 供渲染
run.state               // 当前状态
run.lastResult          // {type:'land'|'perfect'|'miss', error, gain}
```

### 4.3 测试钩子 `window.TidalLeap.debug`
```
state() / start() / finish() / jump(ms) / tick(dt) / predict(ms)
islandX(i) / islandHalf(i) / islands() / render() / run() / config
```

---

## 5. 技术约束与历史坑规避（来自 daily-games 项目纪律）

| 坑 | 规避方式 | 落点 |
|---|---|---|
| ES module 在 file:// 被 CORS 拦死 | 用经典 `<script>` + 全局命名空间 | index.html 加载段 |
| 桩 ctx 吞 NaN，真浏览器崩（403 教训） | 真浏览器 CDP 冒烟断言 `Runtime.exceptionThrown=0` | test/smoke.playwright.js |
| save/restore 栈泄漏 | 渲染层每处 `save()` 配对 `restore()`，逐场景真渲染验证 | render.js |
| 只读 DOM 属性当左值崩（367 教训） | 只写 `cv.width`/`cv.style.width`，绝不写 `clientWidth` | render.resize() |
| 静音恢复只设 icon 漏 aria（319 教训） | `setMute` 同时设 textContent + aria-pressed + aria-label | screens.js |
| 收 overlay 漏恢复 HUD（373.1 教训） | 统一 `show(name)` 入口，同时管 screens + HUD + body class | screens.js |
| "已处理"用区间推断跳过 d≈0（311 教训） | 落地判定用显式 `frozen` 标记 + 直接 error 比较 | run.js |
| 累积型能量棘轮 | 删除能量条，安全垫由"落水托回"提供 | config/main.js |
| noop 得分 | 只有 `jump()`→落地才加分；不操作全程 0 | run.js + harness 断言 |
| Write 工具静默不落盘 | 每次 Write 后 statSync 复核 | 本次开发全程 |

---

## 6. 性能策略

- DPR 上限 2.6，避免高分屏过度绘制。
- 极光用三层正弦波带 `lighter` 叠加，无实时 blur/backdrop-filter（HUD 的玻璃 blur 是 DOM 层静态开销）。
- 粒子有寿命上限并回收，最多同时约数十个。
- 主循环单 RAF，逻辑 update 与渲染 draw 解耦。
- 目标：桌面/移动 60fps。

---

## 7. 上线移植准备（微信小游戏方向）

本作已把"无 DOM 依赖"的玩法层（`run.js` / `config.js` / `achievements.js` / `save.js` 的逻辑）隔离：
- 移植到微信小游戏时，`render.js` 改为 Canvas 绘制所有 UI（矩形命中），`ui/` 层替换为 Canvas 屏幕管理；
- `save.js` 的 localStorage 换成 `wx.setStorageSync`；
- `audio.js` 的 AudioContext 换成 `wx.createWebAudioContext`；
- 玩法层 `run.js` 可原样复用。

详见 daily-games 项目记忆中的《Web → 微信小游戏》章节。
