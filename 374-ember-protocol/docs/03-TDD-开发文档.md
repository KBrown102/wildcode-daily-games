# 《烬守 · 协议》开发文档（TDD / 架构）

> 目标：**多文件但零构建**。用经典 `<script>` + 全局命名空间 `EK`，保证 `file://` 双击可跑（离线不白屏），也保证 Node 侧能被测试桩加载。

---

## 1. 技术选型

| 项 | 选择 | 理由 |
|---|---|---|
| 语言 | ES5 风格原生 JS（`var`/`function`，不使用 ESM） | `file://` 下 `<script type="module">` 会被 CORS 拦；经典脚本无此问题 |
| 渲染 | Canvas 2D 画世界 + DOM/CSS 画 UI | 世界是"画"的（320 实体/帧），界面是"排"的（面板/卡片/列表） |
| 声音 | WebAudio 即时合成 | 零资源文件、零加载 |
| 存储 | `localStorage`（单键 `ek374_save_v1`） | 无需后端；所有读写 try/catch 包裹（隐私模式不崩） |
| 依赖 | 仅 `lib/smoothing.js`（本地，来自 codex 复用库） | 帧率无关跟随 / trauma² 屏抖 / 缓动 |
| 构建 | 无 | 直接打开 `index.html` |
| 测试 | Node + `vm` 桩环境（DOM/Canvas/Audio 全 stub） | 无浏览器也可跑逻辑断言；再用 Chrome 做真渲染验证 |

### 文件形态：B 档（本地依赖）
不是单文件，因为本作系统量是 373 的约 4 倍（12 个数据表 + 6 个逻辑模块 + 3 个 UI 模块 + 5 份文档），塞单文件会变成 4000 行不可维护的泥球。

---

## 2. 目录结构

```
374-ember-protocol/
├─ index.html                 # 唯一入口：DOM 骨架 + 按序加载脚本
├─ css/
│  └─ app.css                 # 全部 UI 样式（含移动端 compact 断点）
├─ lib/
│  └─ smoothing.js            # codex 复用：approach/ease/Shake/HitStop
├─ js/
│  ├─ core/
│  │  ├─ util.js              # 数学/RNG/格式化/对象池小工具
│  │  ├─ audio.js             # WebAudio 五声音阶 + 静音持久化
│  │  ├─ save.js              # 存档：实验室/记录/图鉴/每日契约/设置
│  │  └─ input.js             # 键盘 + 触摸摇杆 + 按钮动作（边沿触发）
│  ├─ data/
│  │  ├─ config.js            # 全部曲线与常量（唯一数值来源）
│  │  ├─ partners.js          # 3 伙伴
│  │  ├─ weapons.js           # 5 副武器 + 进化
│  │  ├─ passives.js          # 8 被动
│  │  ├─ enemies.js           # 敌人/ Boss 定义
│  │  ├─ items.js             # 6 掉落物 + 稀有度
│  │  ├─ lab.js               # 12 实验室节点
│  │  └─ modes.js             # 3 模式 + 8 契约
│  ├─ game/
│  │  ├─ run.js               # 局内状态机：生成导演/经验/分区/Boss/倒地/结算
│  │  ├─ combat.js            # 武器开火/弹道/敌人 AI/伤害与状态
│  │  ├─ loot.js              # 经验珠/掉落物/粒子/飘字
│  │  └─ render.js            # 世界绘制（辉光精灵、敌人轮廓、HUD 关联特效）
│  ├─ ui/
│  │  ├─ hud.js               # HUD 数值同步（节流到 10Hz）
│  │  └─ screens.js           # 主菜单/选伙伴/选契约/升级/实验室/图鉴/结算/暂停
│  └─ main.js                 # 启动、resize、主循环、测试钩子
└─ docs/                      # 五份文档
```

**加载顺序即依赖顺序**（全部同步脚本，无异步）：
`lib/smoothing` → `core/*` → `data/*` → `game/run` → `game/combat` → `game/loot` → `game/render` → `ui/*` → `main`

> `run.js` 在运行时调用 `EK.combat.*`，而 `combat.js` 后加载 —— 因为调用发生在 `main.js` 启动主循环之后，此时所有模块已就绪。**模块间只允许"运行时调用"，不允许加载期互相读取。**

---

## 3. 模块契约

### 3.1 `EK.util`
```js
clamp(v,a,b) lerp(a,b,t) rand(a,b) randInt(a,b) pick(arr) chance(p)
dist2(ax,ay,bx,by) len(x,y) norm(x,y)->{x,y} ang(dx,dy)
fmtTime(sec)->"3:07"  fmtNum(n)->"12,340"
mulberry32(seed)->fn()      // 确定性 RNG（每日契约用）
shuffle(arr,rng)
approach(cur,target,rate,dt) // 委托 SM.approach
```
> 所有随机走 `S.rng`（默认 `Math.random` 包装），每日契约换成 `mulberry32(seed)` —— **保证同一天同种子**。

### 3.2 `EK.save`
```js
P                      // 当前活动槽 profile（对象，勿整体替换）
activeSlot             // 当前活动槽下标 0..2
slots() -> [{i,name,empty,ec,bestScore,runs,last}]   // 三槽摘要
use(i) newSlot(i,name) deleteSlot(i) renameSlot(i,name)
load()                 // 读活动槽 + 兜底 + 迁移
persist()              // 写活动槽
addEC(n)
hasLab(id) labLv(branch)     // labLv = 该分支已买节点数
buyLab(id) -> {ok, reason}
recordRun(mode, res) -> {bestScore, bestTime, isBest}
markSeen(kind, id)           // kind: partners|weapons|enemies|items
dailyInfo() -> {key:'YYYY-MM-DD', seed, contracts:[3]}
resetAll()                    // 仅清活动槽
```
> **v2 多存档槽**：每个槽独立 key `ek374_slot_{i}_v1`；`P` 始终指向活动槽；跨槽元数据（上次选择 + 全局设置）存 `ek374_meta_v1`。`load/persist/buyLab/recordRun` 全部作用于活动槽，调用方无感。详见 `06-UI-界面与流程设计.md` §5。

profile 结构：
```js
{ v:1, ec:0, lab:{S1:true,...},
  best:{ classic:{score,time,kills,level,won}, endless:{...}, daily:{...} },
  daily:{ key:'', seed:0, score:0, time:0, attempts:0 },
  codex:{ partners:{}, weapons:{}, enemies:{}, items:{} },
  settings:{ mute:false, shake:true },
  total:{ runs:0, kills:0, time:0, wins:0 },
  name:'存档 1' }
```

### 3.3 `EK.input`
```js
init(canvas)
dir() -> {x,y}            // 已归一化，长度 0..1（触摸有死区 6px、满量程 42px）
peek(a) -> bool           // 边沿：本帧是否按下
consume(a)                // 取用后清除
joystick() -> {active,ox,oy,dx,dy}
bindButton(el, action)    // 移动端按钮 → 置位
endFrame()                // 主循环末尾清边沿
```
动作名：`dash` / `ult` / `pause`。
> 触摸摇杆**只认左半屏**（`clientX < innerWidth*0.55`），右半屏留给按钮，避免误触。

### 3.4 `EK.data.*`
纯数据，不写逻辑。形状见 `04-BALANCE`。关键约定：

- 伙伴：`{id,name,glyph,color,desc, base:{dmg,interval,...}, evolve:{id,name,desc,apply(S)}}`
- 武器：`{id,name,glyph,desc, evolveReq:{passive,lv}, lvls:[{dmg,...}×5], evolved:{name,apply(S),...}}`
- 被动：`{id,name,glyph,desc,max,apply(S)}`
- 敌人：`{id,name,hp,spd,r,dmg,xp,shape,tint,behavior,...}`
- 物品：`{id,name,glyph,rarity,desc,apply(S)}`
- 实验室：`{id,branch,name,desc,cost,req:[ids],apply(S)}`
- 契约：`{id,name,desc,mul,apply(S)}`

### 3.5 `EK.run`（核心状态机）
```js
S                        // 本局状态
start({mode, partnerId, contractId|null})
update(dt)               // 单帧推进（内部按固定顺序）
chooseCard(index) neutral
reroll()  -> bool
activateUlt()
pause() resume() quit()
stats() -> {score,time,kills,level,zone,bossKills}
```
`S` 关键字段：
```js
{ state:'play'|'levelup'|'pause'|'over'|'win',
  t, zone, mode, rng,
  player:{x,y,r,hp,maxHP,armor,shield,inv,dashCD,dashT,dx,dy,facing},
  partner:{...def, lvl, evolved, timer},
  weapons:[{def, lvl, evolved, timer, ...}],
  passives:{dmg:0,rate:0,...},
  enemies:[], bullets:[], projs:[], orbs:[], items:[], parts:[], floats:[],
  kills, bossKills, level, xp, xpNext, pendingLevels, rerolls,
  ult:{charge, active, t},
  reviveTokens, downedT,
  contract, scoreMul, score, best,
  spawn:{acc, interval, batch},
  shake, hitstop, flash, slowT, ... }
```

### 3.6 `EK.combat`
```js
tickPartner(S,dt)  tickWeapons(S,dt)
updateProjectiles(S,dt)  updateBullets(S,dt)
updateEnemies(S,dt)
damageEnemy(S,e,amount,{crit,source,element})
healPlayer(S,v)  hurtPlayer(S,v)
applyStatus(e,{burn,slow,stun}) 
```
伤害统一入口 `damageEnemy`：扣血 → 飘字 → 充能 → 死亡判定（调 `killEnemy`）。
> **禁止在别处直接 `e.hp -= x`**，否则充能/飘字/暴击会漏。

### 3.7 `EK.loot`
```js
spawnOrb(S,x,y,val)  updateOrbs(S,dt)
maybeDrop(S,e)  spawnItem(S,x,y,def)  applyItem(S,def)  updateItems(S,dt)
part(S,x,y,color,n)  float(S,x,y,text,opts)  updateFX(S,dt)
```

### 3.8 `EK.render`
```js
draw(ctx,S,tMs)          // 相机平移 → 世界(网格/边界/实体) → 屏幕叠加(暗角/小地图/Boss血条/摇杆)
resize(W,H,DPR)
```
渲染顺序（v2）：屏幕底渐变 → 屏抖 save → **相机平移** → 世界网格(滚动) → 世界边界 → 区域环(绕玩家) → 地火/冲击环/哨戒炮/灼环 → 经验珠 → 掉落物 → 敌人 → 敌弹 → 我弹 → 链雷 → 玩家 → 伙伴 → 粒子 → 飘字 → 屏抖 restore → 受击闪/大招闪/倒地压暗/超载边缘(屏幕) → **暗角 + 小地图 + Boss 血条 + 摇杆(屏幕)**。
> 相机：`ctx.translate(W/2 - S.cam.x, H/2 - S.cam.y)`，世界实体与网格随之滚动，制造位移感；屏幕空间元素（暗角/小地图/HUD 叠层）在 restore 之后画。只读 `cv.width/cv.style.width`，**绝不写 `clientWidth`**。

### 3.9 `EK.ui`
```js
init(cb)                 // cb: {start, choose, reroll, buy, back, retry, quit, useSlot, ...}
show(name)               // 单屏切换，内部统一 hide 其它；name∈ home|slots|character|stage|battle|pause|settings|codex|lab|stats|result|level
toast(msg)
showLevelUp(cards,{title,rerolls})
showResults(res)
```
> **v2 壳层**（`06-UI` §1）：首页/选存档/选角色/选关卡/暂停/系统页 全部由 `show(name)` 驱动；战斗态 `show('battle')` 仅显隐 HUD、不挡画布。HUD 同步频率：**10Hz**（`acc>0.1`），小地图另按 10Hz 节流。

---

## 4. 单帧推进顺序（严格）

```
1  dt = clamp(now-last, 0, 0.05)
2  if state==='pause' → 只更新背景粒子，return
3  if state==='levelup'|'over'|'win' → 更新粒子/飘字 + 屏幕震动衰减，return
4  player: 输入 → 位移 → 冲刺 → 边界钳制 → 回血/护盾
5  director: 时间 → 分区切换 → 生成（间隔/批量）→ Boss 日程
6  combat: 伙伴开火 → 副武器 → 我方弹丸 → 敌人 AI/接触 → 敌方子弹
7  loot: 经验珠吸附/拾取 → 掉落物 → 粒子/飘字
8  score/time → 升级判定（pendingLevels>0 → state='levelup' + 出卡）
9  HUD（节流）→ 震动/停顿衰减
```

**为什么顺序不能乱**：先移动再判定碰撞（否则贴脸时会被"上一帧位置"打到）；先弹丸再敌人（否则刚生成的弹丸当帧就飞出去一段）；升级判定放最后（避免同一帧多次进出 levelup）。

---

## 5. 性能预算

| 项 | 预算 | 实现手段 |
|---|---|---|
| 实体上限 | 敌 320 / 弹 240 / 经验珠 400 / 粒子 320 | 生成端与更新端双重截断 |
| 每帧分配 | 尽量 0 | 粒子和飘字复用对象池；避免 `filter`/`map` 造数组 |
| 绘制 | ≤ 4 次 `createRadialGradient`/帧 | 背景与暗角渐变缓存到 resize |
| 辉光 | 预渲染精灵缓存（按 color+radius） | 不用 `shadowBlur`（软件合成下 -20fps） |
| DPR | `min(2.2, devicePixelRatio)` | 高分屏不做 3x |
| CSS | 禁用 `transition:width` 于大范围元素；`backdrop-filter` 仅 3 处 | 血条用 `transform:scaleX` |
| HUD | 10Hz 节流 | 数值不变则不写 |

---

## 6. 兼容与离线

- 全部资源本地；无 `fetch`、无 CDN、无字体文件（系统字体栈）。
- `localStorage` 全部包 `try/catch`；读不到就用默认 profile（隐私模式可玩，只是不保存）。
- `AudioContext` 在首次用户手势后创建（自动播放策略）。
- 移动端：`touch-action:none`、`viewport-fit=cover`、安全区 padding。
- 页面不可见时（`visibilitychange`）自动暂停，避免回来被围死。

---

## 7. 测试钩子

`window.__EK374` 暴露：
```js
{ get S(), start(opts), update(dt), draw(), choose(i), reroll(),
  activateUlt(), hurt(n), spawn(id,x,y), forceLevelUp(n), setMode(m),
  lab:{buy,reset}, save:EK.save, cfg:EK.cfg, data:EK.data }
```
用途：无头 harness 直接驱动逻辑（不依赖 RAF），以及真浏览器 CDP 断言。

---

## 8. 已知坑位清单（写代码时逐条规避）

1. 🩸 **只读 DOM 属性不能当左值**：不写 `cv.clientWidth`，只用 `cv.width` + `cv.style.width`。
2. 🩸 **`ctx.fillRect` 必须 4 参**（漏宽高在真浏览器抛 TypeError，且会静默停掉 rAF）。
3. 🩸 **`save()/restore()` 必须配平**：每个 `globalCompositeOperation` 改动都成对还原；harness 计数校验。
4. 🩸 **一个字段只一种语义**：`S.items` 是掉落物数组，数量必须用 `S.itemsGot`；`S.weapons` 是数组，槽位数用 `S.weapons.length`。
5. 🩸 **初始化顺序**：`main.boot()` 先建 `S`（空态）再 `ui.show('menu')`；任何 HUD 更新都要 `if(!S) return`。
6. 🩸 **hit-stop 用真实时间**，不能喂缩放后的 dt（否则 0 倍速下永远出不来）。
7. 🩸 **弹丸命中按实体 id 记账**（`p.hits[e.id]`），不按下标（击杀 splice 后下标漂移）。
8. 🩸 **不要每帧 `Math.random()` 做抖动源**，用 `SM.Shake` 的确定性噪声。
9. 🩸 **UI 覆盖层打开时主循环仍在跑** —— levelup 状态必须冻结逻辑但继续渲染。
10. 🩸 **`backdrop-filter` 别大面积用**；移动端会掉到 30fps。

---

## 9. 扩展指引（如何加内容）

- **加一把副武器**：`data/weapons.js` 追加一条（5 级数值 + `tick(S,dt)` + `evolve`），`combat.js` 的 `tickWeapons` 已按 `def.tick` 分发 —— 无需改逻辑。
- **加一个敌人**：`data/enemies.js` 追加；在 `run.js` 的 `pickEnemyType(zone)` 权重表里登记。
- **加一个实验室节点**：`data/lab.js` 追加（`branch/req/cost/apply`），UI 自动渲染 3 列；`apply` 在 `run.start` 里统一遍历。
- **加一个契约**：`data/modes.js` 追加（`mul` + `apply`），分数乘算自动生效。
- **回填 codex**：`lib/smoothing.js` 已被复用；本作的"数据驱动武器 tick + 定向卡池"可抽成 `codex/arsenal.js` 回填（见测试文档 §6）。
