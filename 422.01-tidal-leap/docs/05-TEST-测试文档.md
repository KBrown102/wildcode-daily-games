# 05 · TEST 测试文档 —《踏汐·跃》

> 版本 v1.0 ｜ 两层测试体系：L2 纯逻辑 harness + L3 真浏览器 CDP 冒烟

---

## 1. 测试分层

| 层 | 脚本 | 环境 | 覆盖 | 耗时 |
|---|---|---|---|---|
| L2 | `test/harness.node.js` | 纯 node（stub global.window） | 数值/逻辑/可达性/成就/noop | <1s |
| L3 | `test/smoke.playwright.js` | 真 Chrome headless（CDP） | 渲染/交互/屏幕/零异常/移动端/auto | ~10s |

**为什么分两层**（403 教训）：桩环境的 Canvas `createRadialGradient` 不校验 NaN 参数，真浏览器会抛异常导致整页黑屏。L2 验逻辑，L3 验真渲染，缺一不可。

---

## 2. L2 harness（`node test/harness.node.js`）— 30 项

| 组 | 断言 |
|---|---|
| 蓄力映射 | 瞬按 44 / 满蓄 290 / 线性 600ms=167 / 反函数一致 / 上限钳制 / 慢于 422 |
| 规律位移 | 三角波起点/半周期/整周期/冻结兼容 / 呼吸缩放最小最大 / 落上不冻结+角色随台同步 |
| noop | 10 秒不操作 gen/score/combo 全 0 |
| 落地计分 | 精准落地前进 / 得分>0 / 连击 / maxGen |
| 落水 | combo 归零 / maxGen 不倒退 / 不扣分 / 托回 ready |
| 图鉴章节 | 收物种 / 章节推进 / 满蓄可达最远台 |
| 成就 | 首步解锁 / 写入 / 批量 / 不重复 |

当前结果：**30 PASS / 0 FAIL**。

---

## 3. L3 真浏览器冒烟（`node test/smoke.playwright.js`）— 25 项

CDP 连接步骤（历史坑固化）：
1. 启动 `chrome-headless-shell` 带 `--remote-debugging-port`；
2. 轮询 `http://127.0.0.1:<port>/json/list` 拿 **page 目标**的 `webSocketDebuggerUrl`（**不是** `/json/version` 的浏览器级 socket——那个没有 Runtime 域，evaluate 永不 resolve）；
3. `Runtime.enable` + `Page.enable`，监听 `Runtime.exceptionThrown` 与 `console.error`；
4. 用 `Runtime.evaluate` 逐场景驱动，断言零异常。

| 组 | 断言 |
|---|---|
| 加载模块 | 命名空间就绪 / 蓄力满蓄 290 / 菜单可见 / 零异常 |
| 开局渲染 | play 屏 / canvas 非空白 range>30 |
| 蓄力落地 | 所需蓄力可达 / 预测命中 / 落地前进 / 得分>0 |
| 漂移台 | 真实往复 min/max / 落上不冻结 / 角色随台同步漂 / 呼吸台随缩放 |
| 落水屏幕 | 不倒退 / 不扣分 / 结算屏 / 再来一局 / 图鉴12格 / 成就6格 |
| 零异常 | 交互全程 `exceptionThrown=0`（关键：403 式崩溃在此暴露） |
| 移动端 | 390×844 视口 canvas 非空白 / 零异常 |
| auto | ?auto=1 自动开局 / autoshot 类 / 零异常 |

当前结果：**25 PASS / 0 FAIL**。

额外人工验证：CDP 截图 `test/_shot-auto.png` 确认极光/浮冰/水母/HUD/连击全在场，autoplay 3.7 秒内 maxGen 从 0→2（真实前进）。

---

## 4. 全站回归（daily-games 宿主）

本次是 `422.01` 衍生，登记进 manifest 后会跑：
- `node tests/home.test.cjs` — 90 项（首页/分类/标签/多语言），注意计数基线随条目 +1
- `node tests/browser.test.cjs` — 27 项（真浏览器首页横向翻页/缓动/封面 hover/零控制台错误）

---

## 5. 测试红线

1. 任何改动后 L2 + L3 必须全过，**不得以桩测试代替真浏览器渲染验证**。
2. 移动端 canvas 非空白检测必须采**画面中心区**（竖屏 contain 缩放后左上角是留白，采 0,0 会假阴性）。
3. 真浏览器 socket 必须取 page 目标；Node 22 的全局 `WebSocket` 是 EventTarget，用 `addEventListener('open'/'message')`。
4. noop 恒 0 是硬验收，任何新机制不得破坏。

- v1.2 追加：`TAIL_KEEP=2` 常量断言、真实落地路径不冻结、角色随台漂 Δsx≡Δcx、呼吸台随缩放比例不变、双侧漂移最坏 283<290 可达。L2 harness 61/0、L3 真浏览器 42/0。
