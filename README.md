<div align="center">
<h1>每日小游戏 · 游戏实验场</h1>
<p><b>用不同题材，试不同的玩法机制。</b></p>
<p>
<img src="https://img.shields.io/badge/games-498-blue?style=flat-square" alt="498 款游戏">
<img src="https://img.shields.io/badge/i18n-5%20languages-blueviolet?style=flat-square" alt="五语索引">
<img src="https://img.shields.io/badge/portrait-76%20adapted-orange?style=flat-square" alt="76 款竖屏适配">
<img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="MIT">
<img src="https://img.shields.io/badge/deploy-GitHub%20Pages-181717?style=flat-square&logo=github" alt="GitHub Pages">
</p>
<p><a href="https://kbrown102.github.io/wildcode-daily-games/"><b>在线打开</b></a> · <a href="docs/CATALOG.md">全量目录</a> · <a href="docs/DEVELOPMENT.md">开发手册</a> · <a href="docs/TESTING.md">测试方法</a></p>
</div>

![首页 · 每日小游戏](docs/screenshots/home.png)

> 一个持续更新的网页小游戏合集。每款独立可玩，点开链接即进；不设输赢包袱，
> 重在「**这个动词本身有没有意思**」。2026-07 → 2026-12，约 5 个月产出 498 款条目，日均 3 款左右。

---

## 站点长什么样

三张真浏览器实拍，覆盖 PC 端三个主要视图：

<table>
<tr>
<td width="33.3%" align="center"><img src="docs/screenshots/home.png" width="400" alt="首页"><br/><b>首页 · 发现</b><br/>当日精选 / 日历 / 最近游玩</td>
<td width="33.3%" align="center"><img src="docs/screenshots/browse.png" width="400" alt="分类浏览"><br/><b>分类浏览</b><br/>六列网格 / 标签四维筛选 / 列表布局</td>
<td width="33.3%" align="center"><img src="docs/screenshots/detail.png" width="400" alt="详情页"><br/><b>详情页</b><br/>iframe 嵌入 / 竖屏按稿出框 / 相关推荐</td>
</tr>
</table>

- **PC 分类页**用自适应网格铺满（1440px 下 6 列），工具条吸顶、筛选状态全部写进 URL，链接可分享、刷新不丢。
- **竖屏设计稿**的游戏不套 16:9 框：`manifest.json` 里记各自的 `{w,h}`，PC 详情页按真实比例出框，76 款受益；手机端本来就走沉浸式全屏。
- **手机端**导航收进底部 4 个 tab，游戏 iframe 铺满 `100dvh` 并处理安全区；iPad 保持桌面布局。

---

## 这是什么

围绕一个具体题材找合适的画风与机制 —— 钓鱼、磨坊、投石机、噪音检测仪、叠塔、染缸……
**题材决定表现形式**：像素、水墨、霓虹、写实插画混用，不为统一风格牺牲题材的表达力。
每款游戏把「核心动词」放在第一位：拖、按、甩、叠、听、吹 —— 先看机制，再看包装。

### 画风一览

仓库里存着各批次的真浏览器冒烟截图，随手挑 6 张，能看出画风跨度：

<table>
<tr>
<td align="center"><img src="games/349-strata/shot_02_play.png" width="300" alt="层叠"><br/><sub>和风米纸 · 349 层叠</sub></td>
<td align="center"><img src="games/317-puttgreen/shot-desktop.png" width="300" alt="推杆"><br/><sub>绿茵极简 · 317 推杆绿径</sub></td>
<td align="center"><img src="games/321-starbeat/shot-desktop.png" width="300" alt="星拍"><br/><sub>深靛霓虹 · 321 星拍</sub></td>
</tr>
<tr>
<td align="center"><img src="games/077.01-craneshang/s2_hang.png" width="300" alt="纸鹤"><br/><sub>暮紫纸鹤 · 077 千纸鹤</sub></td>
<td align="center"><img src="games/340-marblestar/shot2_flying.png" width="300" alt="弹星"><br/><sub>竖屏星海 · 340 弹星</sub></td>
<td align="center"><img src="games/316-forgecraft/shot-desktop.png" width="300" alt="锻冶"><br/><sub>暗木合成 · 316 锻冶</sub></td>
</tr>
</table>

498 款各有一张 `covers/<目录名>.webp` 封面，首页与分类页直接从这里取图：

<p align="center">
<img src="covers/476-swarm-dive.webp" width="150" alt="蜂阵">
<img src="covers/477-traffic-pulse.webp" width="150" alt="绿灯调度">
<img src="covers/404-lumen-merge.webp" width="150" alt="光融">
<img src="covers/445-aqua-rings.webp" width="150" alt="水机套圈">
<img src="covers/450-stardust-pusher.webp" width="150" alt="星屑推台">
<img src="covers/377-lattice-weave.webp" width="150" alt="窗棂">
</p>

---

## 怎么玩

| | |
| --- | --- |
| **在线** | 打开 [Pages 站点](https://kbrown102.github.io/wildcode-daily-games/)，或直接访问分享链接 `…/#/game/477-traffic-pulse/index.html` |
| **本地** | 双击根目录 `index.html`，或任意 `games/NNN-slug/index.html` —— **零安装、零外链、离线可玩** |
| **数据** | 收藏、最近游玩、语言偏好只存在本机浏览器 localStorage，不上传 |
| **五语** | 中 / 英 / 西 / 葡 / 日 索引切换（`i18n/`） |

首页提供日历、分类浏览、收藏与最近游玩；分类页支持 `mode / cat / filter / sort / q / layout / tags` 全部进地址栏。

---

## 工程演进 · 我们是怎么做的

一开始只是**我描述一个游戏，让小油桃做出来**；后来把这件事自动化，让它自己每天跑一款。
跑了一阵发现瓶颈不在「做」，而在**灵感不够** —— 于是有了神经元，把我自己所有知道的
（知识库笔记、看过的玩法、审美偏好）全灌进去。脑长出来后，先花了一阵做**显示上的优化**
（2D → 3D 星图 → HUD / 超图），因为看得见才调得动；再补上**自动采集**，让热点和新玩法持续进库；
做游戏时也不再现想，而是**从脑里自动取出一条链路**；又给这条链路加了**转成游戏制作的机制**
（设计骨架 / 技能树 / 查重），最后才落到制作 —— 而我负责**测试、挑毛病、改**。

| 阶段 | 当时卡在哪 | 补了什么 |
| --- | --- | --- |
| ① 口述 | 一款一款地说 | 我描述，做出来 |
| ② 自动化 | 每次都要人起头 | 让做游戏这件事自己跑起来 |
| ③ 神经元 | 灵感不够 | 把我知道的全灌进去，概念连成突触与脑区 |
| ④ 显示优化 | 脑看不见、调不动 | 2D → 3D 星图 → HUD / 超图 |
| ⑤ 自动采集 | 库不再长 | 热点 / 站点 / 经典玩法持续补料 |
| ⑥ 取一条链路 | 每款还得现想 | 做游戏时自动抽出题材 → 玩法 → 画风 → 配色 |
| ⑦ 灵感转制作 | 链路不等于能开工 | 翻成设计骨架，查重后判渲染方式 |
| ⑧ 制作与调试 | 做完不等于做对 | 制作 → 真机测试 → 修改 → 收录 |

一条经验：**这些层不是提前设计出来的，是上一层撞到瓶颈才补的**；最后那道「我去测试、修改」始终留给人。

## 工作流程图

把上面每一层串起来，就是目前为止的完全体 —— 一圈闭环，做过什么都会回到脑里影响下一轮：

```mermaid
flowchart TB
  ME["<b>我</b><br/>描述想法 · 把所知灌进去 · 最后测试与修改"]
  NE["<b>神经元</b><br/>概念连成突触与脑区，自行演化"]
  CO["<b>自动采集</b><br/>热点 / 站点 / 经典玩法持续补料"]
  VI["<b>显示优化</b><br/>2D → 3D 星图 → HUD / 超图"]
  CH["<b>取一条链路</b><br/>题材 → 玩法 → 画风 → 配色"]
  BR["<b>灵感转制作</b><br/>链路翻成设计骨架，查重定渲染"]
  MAKE["<b>制作游戏</b><br/>自动化流水线 + 验收"]
  TEST["<b>我测试、修改</b><br/>真机点验 → 定位 → 返工"]
  PUB["<b>收录</b><br/>上线入库，成为下一次的历史"]
  ME --> NE
  CO -.->|持续喂入| NE
  NE --> VI --> CH --> BR --> MAKE --> TEST
  TEST -->|通过| PUB
  TEST -.->|不通过 / 新症状| MAKE
  PUB -.->|回喂 · 权重随历史变化| NE
```

举个能对上的例子：某次脑里跑出的种子是「过马路 / 车流 / 十字路口 / 红绿灯」，
最后长成 [477 绿灯调度](games/477-traffic-pulse/index.html)。竖屏被压成窄带、分类页挤成单列、
手机顶栏溢出这类症状，也都是「我测试、修改」那段回到制作段返工修掉的 —— 图里那条虚线回边就是它。

<details>
<summary><b>工程附录 · 构建流水线与 7 步发布流程</b>（展开看工程侧流程）</summary>

游戏定稿之后，落到仓库与上线是另一套流程；这里是工程侧的记录，不是创作链路。

**① 从数据到页面：单一真源的构建流水线** —— 新增一款游戏只动 `manifest.json`，产物由脚本生成，不手写、不漂移。

```mermaid
flowchart LR
  subgraph SRC["唯一真源 · 人工维护"]
    M["manifest.json<br/>498 款元数据<br/>含 portrait / assets"]
    CSV["i18n/*.csv<br/>五语索引词表"]
    ART["covers/ · thumbs/<br/>封面与缩略图"]
    GAME["games/NNN-slug/<br/>自包含游戏目录"]
  end
  subgraph BUILD["构建脚本 · 可重跑"]
    BI["build_index.py"]
    B18["build_i18n.py"]
  end
  subgraph OUT["生成产物 · 不手改"]
    GD["games-data.js"]
    I18["i18n-data.js"]
  end
  M --> BI
  BI --> GD
  CSV --> B18
  B18 --> I18
  GD --> IDX["index.html<br/>首页 / 分类 / 收藏 / 详情"]
  I18 --> IDX
  ART --> IDX
  GAME --> IDX
  IDX --> PAGES["GitHub Pages<br/>静态站点 · 零后端"]
```

`games/NNN-slug/` 里是一款游戏的完整实现：单文件 Canvas 版，或 `game.js` 内核 + `render.js` 渲染层 + `index.html` 粘合，
需要 3D 时相对路径引用共享库 `../../_lib/three.global.js`。

**② 从改动到上线：7 步发布流程**

```mermaid
flowchart TD
  A["<b>1</b> 改数据<br/>manifest.json → build_index.py"] --> B["<b>2</b> 跑三套测试<br/>home / browser / bgm-attach"]
  B --> C["<b>3</b> git status<br/>只出现本次要改的文件"]
  C --> D["<b>4</b> 隐私自检<br/>结果必须为空"]
  D --> E["<b>5</b> 一件事一 commit<br/>push origin main"]
  E --> F["<b>6</b> 等 Pages 部署<br/>线上点一遍：首页 / 分享链接 / 返回键 / 手机"]
  F --> G["<b>7</b> 分工边界<br/>先 pull 再改"]
  G -->|小油桃| X["首页代码 · manifest<br/>games-data.js · i18n · docs"]
  G -->|豆姐| Y["covers/ · thumbs/<br/>同名覆盖，不增删"]
```

第 3、4 步不能跳；完整口径见 [docs/DEVELOPMENT.md §7](docs/DEVELOPMENT.md)。
当前常驻测试全绿：home **100/0**、browser **111/0**、bgm-attach **280/0**、traffic **37/0**、traffic-browser **31/0**。

**③ 实现侧的演进**（单款游戏怎么组织，工程侧的细节）

| 阶段 | 做法 | 重点 |
| --- | --- | --- |
| 早期（~#400） | Canvas 单文件快速验证 | 「机制有没有意思」 |
| 中期（#400–445） | 拆 `game.js` 内核 + `render.js` 渲染 + `index.html` 粘合 | 核心逻辑零 DOM 依赖，可 Node 桩测；引入 `noop 恒 0` / 梯度验收 |
| 后期（#445+） | 部分题材上真 3D（`_lib/` 共享 three.js） | 保留 2D 版做对照；76 款竖屏设计稿按稿出框 |

验收纪律：`noop 恒 0`、`strong/random ≥5×` 梯度、`save/restore`、Node 内核桩测、
CDP 真浏览器（hash 路由、手机沉浸式、封面懒加载、竖屏框、分类网格），完整口径见
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) 与 [docs/TESTING.md](docs/TESTING.md)。

</details>

---

## 最新发布

| # | 标题 | 核心机制 | 日期 |
| --- | --- | --- | --- |
| 487 | [掷彩 · Farkle Dice](games/487-farkle-dice/index.html) | 六颗青瓷骰掷计分组合、锁骰收彩、见好就收落袋，攒够一万分赢局；掷空只丢本回合暂存分，热骰连彩、护符救场、组合谱六格 | 2026-12-19 |
| 486 | [翻瓶 · Bottle Flip](games/486-bottle-flip/index.html) | 蓄力抛瓶→持续自转→落地转正立稳，力度甜点区约 0.51–0.55 正好转一圈落垫心；瓶子册六印章、稳手护符救半分立稳 | 2026-12-19 |
| 485 | [回弦 · Orbit Yoyo](games/485-orbit-yoyo/index.html) | 摆锤蓄能—最低点绕线—回环接绳，一手一绳连续接绳刷自旋高光；技巧册六印章、最长连环与总圈数入最佳成绩 | 2026-12-18 |
| 484 | [霓虹雷区](games/484-neon-sweep/index.html) | 读格子邻域回传计数逐一标定干扰源，chording 按已确认情报一次排除邻域；四档难度 + 日期种子每日同题，3BV 效率评级 | 2026-12-18 |
| 483 | [拂布 · Cloth Flick](games/483-cloth-flick/index.html) | 按住桌布一角朝远离镇纸方向快甩，摩擦冲量拖动杯盘、倾倒阈值判翻倒；连击最高 ×2.25，五类餐具图鉴 + 稳手护符 | 2026-12-17 |
| 482 | [辨微 · Fine Spot](games/482-fine-spot/index.html) | 对照原画在几乎相同的明信片上找出换色/大小/翻转/挪位/消失/多出，5 关从 8 物件 3 差异递增到 16 物件 7 差异，每关 2–3 次提示 | 2026-12-17 |
| 481 | [夜班调酒](games/481-shift-pour/index.html) | 按订单把原料倒到准确毫升、匹配冰块，摇合光圈最亮处松手出杯；90 秒打烊，8 款配方册、品质 ≥74% 连单倍率最高 ×2 | 2026-12-16 |
| 480 | [深海打捞 · Deep Salvage](games/480-deep-salvage/index.html) | 摆锤惯性 + 磁力吸附 + 有限载重，按住下放磁铁捞废铁/齿轮/遗物/古像，提前松手卸货比装满更赚；90 秒班次，打捞图鉴四类、连捞叠倍率 | 2026-12-16 |
| 479 | [铁壁 · Iron Bulwark](games/479-iron-bulwark/index.html) | 俯视坦克保卫战：守住底部中央的信标，直线弹道 + 可破砖墙，敌军按波次自适应来袭（scout / gunner / heavy），开火与移动解耦、清波回基地耐久，连续击毁叠倍率；累计击杀解锁五款涂装 | 2026-12-16 |
| 478 | [玉牌 · Jade Tiles](games/478-jade-tiles/index.html) | 麻将纸牌：点两张相同的「通透牌」（无压牌、左右至少一侧空）成对请走，清空牌阵过关；12 局从 28 张叠到 144 张整副，3 秒连击叠倍率、5 连击送锦囊（提示/重排），死局自动重排绝不卡死 | 2026-12-16 |
| 477 | [绿灯调度 · Traffic Pulse](games/477-traffic-pulse/index.html) | 全红开局，按 Q / E 切换方向，先清空路口 1.15 秒再放行；四向车流真实跟车排队，连续通过叠倍率，90 秒一班、三城区随最佳分解锁 | 2026-12-15 |

<details>
<summary><b>精选十款</b>（展开看机制摘要；<a href="docs/CATALOG.md">docs/CATALOG.md</a> 收录到 476，之后的见首页）</summary>

| # | 标题 | 一句话机制 |
| --- | --- | --- |
| 476 | [蜂阵 · Swarm Dive](games/476-swarm-dive/index.html) | 固定编队俯冲式街机射击，敌机离队沿弧线追人，像素掩体逐格蚀刻 |
| 475 | [投石机 · Trebuchet Bench](games/475-trebuchet/index.html) | 配重扭矩驱动臂架，石子走真抛物线，12 根木梁 Verlet 约束真实倒塌 |
| 445 | [水机套圈 · Aqua Rings](games/445-aqua-rings/index.html) | 泵水托圈、倾斜横移、松手沉落，柱尖漏斗引导穿孔 |
| 404 | [光融 · Lumen Merge](games/404-lumen-merge/index.html) | 深靛星空 2048 光点合成，合并瞬间粒子爆裂＋五声音阶升调 |
| 403 | [落袋 · Pocket Master](games/403-pocket-master/index.html) | 顶视霓虹台球，拉弓蓄势＋圆圆弹性碰撞＋六袋入袋 |
| 434 | [风车磨坊 · Windmill Mill](games/434-windmill/index.html) | 连续量调帆＋谷闸刹车，扭矩/磨阻/过热/精度耦合出粉 |
| 435 | [纸船 · Paper Drift](games/435-paper-drift/index.html) | 俯视水墨溪流 steering，顺流满 100 手动触发 4.5s 静水 |
| 450 | [星屑推台 · Stardust Pusher](games/450-stardust-pusher/index.html) | 伪 3D 推币机，投币→蓄势→收割的节奏 |
| 393 | [浮光田 · Lumina Field](games/393-lumina-field/index.html) | 夜色池塘种会吐光的草，关掉页面仍在长，回来结算离线收成 |
| 377 | [窗棂 · Lattice Weave](games/377-lattice-weave/index.html) | 暖木米纸窗棂落块拼砌，满行满列即「落成」并连消 |

</details>

## 目录

| 路径 | 内容 |
| --- | --- |
| `index.html` | 首页：日历 / 分类 / 收藏 / 最近游玩 |
| `games/NNN-slug/` | 每款游戏一个目录，自包含、相对路径引用共享库 |
| `_lib/` | 共享库（bgm / three.js / 控制组件，MIT 声明见 `_lib/THREE-LICENSE.txt`） |
| `covers/` · `thumbs/` | 498 款封面与缩略图 |
| `docs/` | 设计文档、开发手册、测试方法、[全量目录](docs/CATALOG.md) |
| `i18n/` | 中 / 英 / 西 / 葡 / 日 五语索引数据 |
| `tests/` · `tools/` | 验收与截图工具 |

## 致谢与许可

- 代码 [MIT](LICENSE)；three.js 为 MIT，声明见 `_lib/THREE-LICENSE.txt`。
- 灵感来源在所借鉴游戏的说明里注明；本仓库是个人游戏实验，非商业产品。

---

<p align="center"><em>一个小游戏实验场，慢慢长。</em></p>
