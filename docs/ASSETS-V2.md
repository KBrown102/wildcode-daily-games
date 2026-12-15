# V2 视觉资产登记 · 封面 + App 图标

> 建立：2026-12-15　｜　状态：**风格已验收并正式上线（2026-12-15）**；16 张封面已同名覆盖 `covers/`，卡片默认显示；`covers/v2/` 留作原始样张留档；图标 `icons/` 已入库但**前端零引用**，接入前置是「手机 App 网格布局」方案落地，不是漏接。
> 推进方式：按批次出图 → 本地验收 → 再替换；单款测试时再针对该款微调。
> 这批是为后续「手机 App 样式主页布局」打的样：每款一套方形图标 + 一张横版封面。
> 来源档：**B 档 · ImageGen 生成（自有）**，prompt 要点见下表；游戏内程序化素材仍是 A 档，未改动。

## 一、规格约定

| 资产 | 路径 | 尺寸 | 说明 |
|---|---|---|---|
| App 图标 | `icons/<folder>.webp` | 512×512 | 圆角方形底板（圆角约 24%），主形居中占约 62%，留安全边距；缩到 48px 仍清晰 |
| 横版封面 | `covers/v2/<folder>.webp` | 480×270（16:9） | 主形偏左，右侧约 40% 留干净渐变空间给 HTML 标题；图内不写字（多语言不进图） |

- 配色与各款游戏内主色对齐，一款一套调色板，不混画风。
- 图内均无文字 / 数字 / 水印 / 商标；AI 生成图只做主视觉与氛围，不做 UI 边角。
- 落盘脚本：`tools/import_v2_assets.py`（下载 → 归一化 → 存 webp q82，幂等可重跑）。

## 二、清单

| folder | 标题 | 图标 | 封面 | 主色 | 主形 / 构图 |
|---|---|---|---|---|---|
| 255-snake | 贪吃蛇 · 越吃越长 | `icons/255-snake.webp` | `covers/v2/255-snake.webp` | 深蓝紫 `#1b2240/#141a30`，青绿 `#d8f3ec` → 紫 `#8b6fd0`，红果粒 | S 形圆角蛇身横卧偏左，一颗红色食物果粒 |
| 258-suika | 抱团 · 越合越大 | `icons/258-suika.webp` | `covers/v2/258-suika.webp` | 深棕红 `#2a2320/#3a2420`，红 `#e2413f`、橙 `#ff8b7d`、紫 `#8b6fd0` | 三颗圆润果球叠成金字塔，带小高光与叶 |
| 252-tetris | 方块 · 落定成行 | `icons/252-tetris.webp` | `covers/v2/252-tetris.webp` | 近黑 `#0b0e13`，青 `#2ee6e6`、黄 `#f5d33f`、紫 `#b46cf0`、绿 `#5fd35f`、红 `#ef5a5a`、蓝 `#5b8dff` | 经典俄方彩色圆角积木错落堆叠 |
| 247-sudoku | 数独 · 一格一定 | `icons/247-sudoku.webp` | `covers/v2/247-sudoku.webp` | 米色纸 `#f3efe6`，墨灰 `#3a3a40/#5a554b` | 3×3 九宫格，部分格填墨灰块、余留白，疏朗 |
| 245-rhythmtap | 律动 · 跟拍 | `icons/245-rhythmtap.webp` | `covers/v2/245-rhythmtap.webp` | 午夜蓝 `#0d1020`，青 `#5ec8ff`、绿 `#74e69a`、黄 `#ffd166`、粉 `#ff8fb1`、红 `#ff6b6b` | 五根高低错落的圆角节拍条 + 高音符点 |
| 196-fruitslice | 果刃 · 手起刀落 | `icons/196-fruitslice.webp` | `covers/v2/196-fruitslice.webp` | 深海蓝 `#0e1535`，浅青 `#9be7ff`、暖黄 `#ffe98a` | 半块西瓜 + 两道弧形刀光，飞溅水滴 |

### 第二批 · 按日期倒序最新 10 款（2026-12-15）

| folder | 标题 | 图标 | 封面 | 主色 | 主形 / 构图 |
|---|---|---|---|---|---|
| 476-swarm-dive | 蜂阵 · Swarm Dive | `icons/476-swarm-dive.webp` | `covers/v2/476-swarm-dive.webp` | 深靛近黑 `#070512/#1b2a55`，青 `#5fe3ff`、冰白 `#bff2ff` | 像素风蜂群编队俯冲，领头蜂更亮，光轨 |
| 477-traffic-pulse | 绿灯调度 · Traffic Pulse | `icons/477-traffic-pulse.webp` | `covers/v2/477-traffic-pulse.webp` | 深青灰 `#10262b/#42677d`，绿 `#37b886`、红 `#c95445`、黄 `#e2ae45` | 俯瞰十字路口 + 红绿灯 + 四色小车 |
| 474-checkers | 逐格成王 · Checkers | `icons/474-checkers.webp` | `covers/v2/474-checkers.webp` | 米纸 `#e7ddc4`，墨 `#2c2a25`，赭红 `#c4553b`、橄榄绿 `#4a5a3c` | 斜角棋盘 + 红绿两枚棋子 |
| 475-trebuchet | 投石机 · Trebuchet Bench | `icons/475-trebuchet.webp` | `covers/v2/475-trebuchet.webp` | 深青灰 `#202b35/#111a22`，琥珀 `#ffd36a`、砖红 `#a8482e` | 侧影投石机 + 抛出的火球/石球 |
| 472-tumble-tower | 叠不倒 · Tumble Tower | `icons/472-tumble-tower.webp` | `covers/v2/472-tumble-tower.webp` | 米灰 `#e8e4d8`，墨绿 `#26302c`、苔绿 `#5f8067`、赭红 `#b5503c` | 错落倾斜的木块/石块平衡堆叠 |
| 473-overprint | 套印 · Overprint | `icons/473-overprint.webp` | `covers/v2/473-overprint.webp` | 米黄 `#e9dfc8`，墨 `#2b2823`，朱红 `#b23a2e` | 三个错位叠印圆块，套色偏移 + 剪纸叶 |
| 470-hoop-roll | 滚铁环 · Hoop Roll | `icons/470-hoop-roll.webp` | `covers/v2/470-hoop-roll.webp` | 深棕 `#1a1410/#5a4128`，麦黄 `#e8b878/#ffd980`、砖红 `#d4553b`、嫩绿 `#bfe0a0` | 铁环 + 推杆，滚动光弧，暖夜沙丘 |
| 471-ink-mill | 研墨 · Ink Mill | `icons/471-ink-mill.webp` | `covers/v2/471-ink-mill.webp` | 米纸 `#e9e0cf`，墨 `#242521`，朱砂 `#b34a38` | 砚台 + 墨锭 + 一滴浓墨，水墨晕染 |
| 468-yoyo | 溜溜球 · Yo-Yo | `icons/468-yoyo.webp` | `covers/v2/468-yoyo.webp` | 深蓝 `#070b16/#101a34`，青 `#67e8f9`、粉 `#f472b6`、黄 `#fbbf24` | 霓虹溜溜球 + 下垂弧线绳，发光环 |
| 469-ring-toss | 套圈 · Ring Toss | `icons/469-ring-toss.webp` | `covers/v2/469-ring-toss.webp` | 米黄 `#f5e7c8/#fff0c9`，深绿 `#243c38/#477568`、赭红 `#c4553b`、金 `#d8b873` | 三色圈套向短立柱，圆环错落 |

## 三、Prompt 共同约束（各批一致）

- 图标：mobile game app icon，圆角方形大圆角底板；主形居中；modern flat vector，柔和投影；高对比；充足安全边距；底板铺满整幅。
- 封面：landscape 16:9 banner；主形置于左侧三分之一；右侧 40% 保留干净渐变空间供标题叠加；与图标同一调色板。
- 负向约束：no text / letters / digits / numbers / watermark / logo / outline ring。

## 四、接入备注（2026-12-15 上线记录）

- 16 张样张已同名覆盖到 `covers/<folder>.webp`，前端 `coverPath()` 恒读 `covers/`；
  原先的 `?v2=1` 预览分支（`V2_COVERS` / `v2Preview` / `onerror` 回落）已删除，参数失效但不会报错。
- `covers/v2/` 保留为原始样张留档，便于日后比对与重跑 `tools/import_v2_assets.py`；两处文件逐张字节一致。
- `icons/` 16 张 512×512 图标已入库，但**前端暂未引用**：现有卡片是 250px 网格卡片，这套方形图标是为后续「手机 App 样式主页布局」准备的，接入需先定布局方案。
- 已按 `docs/ASSETS.md` 第七节为 16 款补 `games/<folder>/CREDITS.md`，并在 `manifest.json` 对应条目标 `"assets": true`
  （`build_index.py` 字段白名单不透传 `assets`，站点数据零变化）；`252-tetris` 未进 manifest，仅有本地目录与留档封面，故不加标记。
