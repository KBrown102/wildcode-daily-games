# 开发文档 · 每日小游戏实验场

> 最后更新：2026-10-27　｜　规格说明看 `DESIGN.md`，验证方法看 `TESTING.md`

---

## 1. 目录结构

```
daily-games/
├─ index.html              站点本体（单页：发现/浏览/详情/个人）
├─ games-data.js           自动生成 —— 游戏列表 + 标签索引（勿手改）
├─ i18n-data.js            自动生成 —— 五语种文案包（勿手改）
├─ manifest.json           唯一内容源：游戏元信息 + 标签
├─ build_index.py          manifest → games-data.js（含分类重算、标签聚合）
├─ tag_games.py            manifest + 源码 → 自动打标写回 manifest
├─ tag-taxonomy.json       标签词表（打标规则的单一事实来源）
├─ tags-override.json      可选，人工纠偏（按 id 覆盖某维度）
├─ covers/                 设计封面 <folder>.webp + 类目底图 cat-<类目>.webp（自动生成）
├─ thumbs/                 游戏内截图 <folder>.webp（自动生成，仅做 hover 预览）
├─ _lib/                   跨游戏共享库（不属于任何单个游戏）
│   ├─ three.global.js     Three.js r160，654KB（gzip 162KB）——由 module 版转成的经典脚本
│   ├─ charge-control.js   蓄力拖拽通用件（内联用，勿 import）
│   └─ README.md           为什么必须转 global、三条必知坑
├─ tools/
│   ├─ make_covers.py      批量生成封面（程序化 SVG 海报）+ --cats 出 21 张类目底图
│   ├─ make_thumbs.py      批量截取游戏首屏（--auto 跳过开场遮罩，3D 自动用 2x 窗口）
│   ├─ build_three_global.py  three module 版 → window.THREE 经典脚本
│   └─ shot.cjs            CDP 真实浏览器截图/交互（支持 hover、执行 JS、WebGL 软渲染）
├─ tests/
│   ├─ home.test.cjs       桩 DOM 断言测试（90 项）
│   ├─ browser.test.cjs    真浏览器 CDP 集成测试（27 项）
│   ├─ hoop3d.test.cjs     3D 篮球专项（40 项：WebGL 起没起、相机、手感窗口、手势）
│   ├─ suran.test.cjs      素染单款 2D 专项（35 项：生成有解、像素取样、动画不断帧、真点击）
│   ├─ clay.test.cjs       飞靶单款伪 3D 专项（48 项：投影单调、看到即打得中、弹药边界）
│   ├─ bgm.test.cjs        共享音乐引擎（26 项：预设数据、手势门控、静音增益、时钟）
│   └─ bgm-attach.test.cjs 接入回归（每款 5 项：真响了、静音联动、零异常）
├─ docs/                   本目录：DESIGN / DEVELOPMENT / TESTING / PACKAGING / ASSETS
│   ├─ ASSETS.md           技术约束：什么能破什么不能破 + 素材三档 + 预算 + 授权
│   ├─ FC-DESIGN-ATLAS.md  FC 1815 款品类图谱与机制候选池（选题参考）
│   └─ designs/            未实现的完整设计案（card-builder.md：牌堆构筑类）
├─ i18n/
│   ├─ strings.csv         站点文案（117 条 × 5 语种）
│   ├─ taxonomy.csv        标签 + 维度名译文（55 条 × 5 语种）
│   ├─ games.csv           游戏名/简介/设想（390 条 × 5 语种）
│   ├─ in-game-texts.csv   游戏内文本（8791 条，仅抽取未接入）
│   ├─ extract_texts.py    manifest + 源码 → 两张 CSV（幂等）
│   ├─ build_i18n.py       三张 CSV → i18n-data.js
│   └─ README.md           词表编辑说明
├─ games/
│   └─ NNN-slug/           单个游戏（自包含），494 个游戏目录统一收在这里
│       └─ index.html
└─ _archive/               历史归档（备份、实验页、早期调试产物）
```

> **路径约定**：`manifest.json` 的 `file`（如 `394-slug/index.html`）是**逻辑 id**——
> 分享链接 `#/game/<file>`、收藏 / 最近游玩的 localStorage key、i18n 词表 key 都基于它；
> 物理文件在 `games/<file>`。首页只在 `gameSrc()` 一处拼 `games/` 前缀，其余各处一律不写物理前缀。

---

## 2. 两条数据链

站点运行时只读两个生成文件，两条链**互不依赖**：

```
① 内容链
   manifest.json ──build_index.py──> games-data.js
        ↑                                 (GAMES_DATA / TAG_INDEX / TAG_META)
        └── tag_games.py ──┘

② 翻译链
   i18n/strings.csv ┐
   i18n/taxonomy.csv├─build_i18n.py──> i18n-data.js
   i18n/games.csv   ┘        ↑
                             └── extract_texts.py ← manifest + 源码

③ 缩略图链（独立）
   manifest + 源码 ──tools/make_thumbs.py──> thumbs/*.webp
```

### 2.1 build_index.py 做了什么

1. 读 `manifest.json` 的 `games` + `derivatives`，按 **`(<来源>, <id>)` 键去重**（不是按 `file`）：
   `games` 与 `derivatives` 分开计数，同一 id 在两数组各一条会都保留；只有同数组内 id 撞号才去掉后出现的那条
   （历史上有 262/342 等同数组撞号）。因此「衍生」不会丢，假衍生（与 game 完全同 file）要在 `derivatives`
   里删掉才不会生成重复卡。
2. 用**关键词三级判定**重算 `cat`（玩法分类），不信任 manifest 里手写的 cat。
3. 输出 `GAMES_DATA`（`n/title/date/file/kind/cat/hue/tags/cover/thumb`）。
4. 聚合 `TAG_INDEX`（每维度 → `[{t:标签, n:数量}]`，按数量降序）与 `TAG_META`。
5. 同时打印分类分布，便于核对。

> **`manifest.json` 是唯一内容源**：`games-data.js` 由本脚本全量生成，手改会被下次重跑冲掉。
> 当前 manifest 共 492 条原始条目（含 262/342 两组同数组撞号，去重后产出 490 条），
> 重跑结果与 `games-data.js` 一致（diff 为空）、不产生死链或重复卡。
> 新增/下架游戏一律改 manifest 再重跑本脚本，不要直接编辑生成物。

### 2.2 标签锁定机制

`manifest.json` 里某条带 `"tagsLocked": true` 时，`tag_games.py` **整条跳过重算**。

用途：新游戏入库时按真实画面手写四维标签并加锁，之后批量重跑打标器不会冲掉。
历史条目没有锁定，所以调整 `tag-taxonomy.json` 词表后重跑能生效。

优先级：`tagsLocked` > `tags-override.json` > 自动计算。

---

## 3. 新增一款游戏（完整 SOP）

> **第 0 步：先判渲染方式**。动态实体/粒子/物理 → Canvas 2D；UI 密集/文字排版 → DOM+CSS；
> **本质三维的题材 → Three.js**（判据见 `DESIGN.md` 8bis）。最常见的正解是混合：
> 画世界用 Canvas/WebGL，做界面用 DOM。拿 Canvas 排文字等于用画笔画表格。



```bash
cd /path/to/wildcode-daily-games
```

**① 写游戏**
建 `games/NNN-slug/index.html`，NNN 接 manifest 最大 id + 1。**文件夹自包含**（可带 `_lib/` 与本地素材）、
运行时不外链、双端可玩。渲染技术不限，素材规则见 `docs/ASSETS.md`。

**② 追加 manifest**

```json
{
  "id": 394,
  "folder": "394-slug",
  "file": "394-slug/index.html",
  "title": "中文名",
  "date": "2026-10-28",
  "need": "一句话：玩家需求 / 上手感",
  "idea": "一句话：这个游戏想说什么",
  "mechanic": "核心操作描述（越具体，分类越准）",
  "tags": { "play": ["玩法"], "art": ["画风"], "theme": ["题材"], "mood": ["氛围"] },
  "tagsLocked": true
}
```

- `tags` 四维齐全，每维 1–3 个，取值只能来自 `tag-taxonomy.json`。
- 必须加 `tagsLocked: true`。
- **竖屏设计稿游戏**（固定 `W×H` 且 `H>W`、靠 `min(vw/W, vh/H)` 等比缩放的）追加
  `"portrait": {"w": 720, "h": 1160}`。`build_index.py` 会透传到 `games-data.js`，
  PC 详情页据此按该比例改用竖屏 iframe 框，避免写死的 16:9 框把游戏压成中间一条窄带；
  手机沉浸式已经 `100dvh` 铺满，不受此字段影响。当前 75 款带此字段（2026-12-15）。
- 追加后校验：`python -c "import json;json.load(open('manifest.json',encoding='utf-8'))"`

**③ 重建索引**

```bash
python build_index.py
```

确认输出里有新 id、分类落在预期桶里。

**④ 生成两套图（封面 = 卡片主图，截图 = hover 预览）**

```bash
python tools/make_covers.py --only=394-slug   # covers/394-slug.webp —— 卡片默认显示的就是它
python tools/make_thumbs.py --only=394-slug   # thumbs/394-slug.webp —— 鼠标悬浮时的预览
```

⚠️ 封面是按 `tags.art`（配色/质感）+ `cat`（主形）程序化生成的，**manifest 里的标签填得不诚实时封面也会不对味**。
⚠️ 若本次引入了新的玩法类目，还要 `python tools/make_covers.py --cats` 重出 21 张分类入口底图。

**⑤ 抽取并翻译**

```bash
python i18n/extract_texts.py        # 会在 games.csv 长出本款一行
```

在 `i18n/games.csv` 给该行补 `title_en / title_es / title_pt / title_ja` 和对应的 `need_* / idea_*`（**五语齐全，不许留空**）。
新标签补 `i18n/taxonomy.csv`，新 UI 文案补 `i18n/strings.csv`。

```bash
python i18n/build_i18n.py
```

**⑥ 验证**

```bash
node tests/home.test.cjs          # 90 项
node tests/browser.test.cjs       # 27 项真浏览器
node tests/suran.test.cjs         # 35 项单款 2D 专项（生成有解 / 像素 / 动画 / 点击）
node tests/clay.test.cjs          # 48 项单款伪 3D 专项（投影单调 / 看到即打得中 / 弹药边界）
node tests/bgm.test.cjs           # 26 项共享音乐引擎（预设 / 手势门控 / 静音增益 / 时钟）
node tests/bgm-attach.test.cjs    # 接入回归：每款接了 bgm.js 的自动带进来
node tools/shot.cjs --url "file://$(pwd)/index.html" --out _v.png --w 1440 --h 900
```

浏览器硬刷新（`Ctrl+Shift+R`）看首页。

---

## 4. 命令速查

| 命令 | 作用 |
|---|---|
| `python build_index.py` | 重建 `games-data.js`（必跑） |
| `python tag_games.py` | 全库自动打标（`--dry` 只看不写，`--sample 40` 打印样本） |
| `python tools/make_covers.py` | 补缺失封面（`--force` 全重出，`--only=a,b` 指定，`--preview=24` 按画风取样预览，`--report` 只看覆盖） |
| `python tools/make_covers.py --cats` | 重出 21 张玩法类目底图（改了 `CAT_HUES` / 新增玩法类目时跑） |
| `python tools/make_thumbs.py` | 补缺失的游戏内截图（`--force` 全重截，`--only=a,b` 指定，`--report` 只看覆盖，`--auto` 跳过开场遮罩） |
| `python tools/build_three_global.py --ver=0.170.0` | 升级 Three.js（下载 module 版 → 转成 `_lib/three.global.js`） |
| `python tools/serve.py` | 从仓库根起本地服务（默认 8899，`--no-browser` 不开浏览器）。**只在需要 http 时用**——纯玩双击 `games/` 下的游戏 html 即可，WebGL 不需要服务 |
| `python i18n/extract_texts.py` | 刷新两张游戏文本 CSV（幂等，保留已填译文；`--stats` 只看进度） |
| `python i18n/build_i18n.py` | 编译 `i18n-data.js`（`--check` 只报缺译） |
| `node tests/home.test.cjs` | 90 项桩 DOM 断言 |
| `node tests/browser.test.cjs` | 27 项真浏览器集成断言（翻页缓动 / hover 预览 / 封面加载 / 零报错） |
| `node tests/hoop3d.test.cjs` | 40 项 3D 专项（WebGL 是否真起来、相机构图、命中窗口连续性、真实滑动手势） |
| `node tests/suran.test.cjs` | 35 项单款 2D 专项（关卡是否真有解、缸与染液是否真画出来、动画中途是否整帧断掉、鼠标点击是否命中） |
| `node tests/clay.test.cjs` | 48 项单款伪 3D 专项（投影是否单调、画面上的碟是否真的打得到、8 发上限、回合收尾与评级） |
| `node tests/bgm.test.cjs` | 26 项共享音乐引擎（五套预设数据、手势前不建 AudioContext、静音是增益归零、时钟以 AC 为准） |
| `node tests/bgm-attach.test.cjs` | 接入回归：扫 manifest 里所有引用了 `_lib/bgm.js` 的游戏，每款验真响了 / 静音联动 / 零异常 |
| `node tools/shot.cjs --url ... --out x.png` | CDP 截图；加 `--hover ".rail .gcard"` 触发 hover，`--js "goBrowse('cat','解谜')"` 切视图，`--mobile` 移动端 |

---

## 5. 文件职责与"能不能手改"

| 文件 | 能否手改 | 说明 |
|---|---|---|
| `index.html` | ✅ 可以 | 站点唯一逻辑所在 |
| `manifest.json` | ✅ 可以 | 内容源；改完必须重跑 build_index |
| `tag-taxonomy.json` | ✅ 可以 | 改完重跑 tag_games（未锁定条目生效） |
| `i18n/*.csv` | ✅ 应该 | **翻译只在这三张表里改** |
| `games-data.js` | ❌ 生成物 | 重跑即覆盖 |
| `i18n-data.js` | ❌ 生成物 | 重跑即覆盖 |
| `thumbs/*.webp` | ❌ 生成物 | make_thumbs 覆盖 |
| `covers/*.webp` | ❌ 生成物 | make_covers 覆盖（想改画面就改 `make_covers.py` 的模板，别手绘单张） |

---

## 6. 已知陷阱（都是踩过的）

### 6.1 分类

- **裸单字是分类杀手**。`棋/牌` 会吸走「门牌号/招牌/令牌」，`跑/跳/蹦` 会吸走「先搁着也不跑」，`防守/守护/防御` 会吸走「守住微光」。裸字只允许出现在**仅标题**判定级。
- **诗意文案不能当主判定依据**。`need`/`idea` 是文案，会写「更重防守」「竞速」这类修辞，只能作第三级兜底。
- **manifest 的 `cat` 字段不可信**。历史手写错过多条（258 抱团→治愈休息、246 五子棋→塔防）。

### 6.2 多语言

- **`build_i18n.py` 早期跳过了默认语言**，导致中文态读的是 manifest 原始 title（含「· Echo」英文名），中文界面出现双语言标题。现在 zh 也进 `I18N.games`。
- **`games-data.js` 不带 `need` 字段**。所以 `needOf()` 的回退链必须是「当前语言 → 中文（CSV）→ 空」，不能指望 `g.need`。
- **CSV 必须带 BOM**（`utf-8-sig`），否则 Excel 打开中文乱码。手写 CSV 后跑一次：

  ```bash
  python -c "p='i18n/strings.csv';r=open(p,'rb').read();open(p,'wb').write(b'\xef\xbb\xbf'+r if not r.startswith(b'\xef\xbb\xbf') else r)"
  ```

- **加语种要改两处**：CSV 加列 + `build_i18n.py` 的 `LANG_ORDER / LANG_SHORT / LANG_NAME / LANG_HTML`。`index.html` 不用动。

### 6.3 数据

- **manifest 里 id 会撞号**（64/254/262/342 是两条不同游戏共用一个 id）。所有以 file 为键，别用 id。
- **`build_index.py` 输出 390 条但 manifest 有 393 条**，因为按 file 去重。

### 6.4 前端

- **`state` 一定要在顶层 `let` 声明并给默认值**，`boot()` 里会立即读 `state.view`。
- **轮播定时器要在离开发现页时清掉**（`heroStop()` 已挂在 renderGame / renderProfile / renderBrowse）。
- **CSS `:hover` 无法用 `dispatchEvent` 触发**，验证 hover 必须用真实鼠标事件（`tools/shot.cjs` 的 `--hover`）。

### 6.5 封面（本轮新增）

- **封面靠标签生成，标签填错封面就整张不对味**。`make_covers.py` 用 `tags.art` 定配色/质感、用 `cat` 定主形。早期把 `SHAPE_BY_CAT` 的键写成 manifest 里的手写 cat（「动手竞技」「解谜思考」…），而 `games-data.js` 里的 cat 是 `build_index.py` 重算后的 21 个类目（「反应街机」「解谜」…），**两边一个都没对上**，结果全部主形走随机、看不出区别。改 `CAT_ORDER` 时同步改 `SHAPE_BY_CAT`。
- **别在 data 里省 `cover` / `thumb` 标记**。少了标记，前端只能无条件写 `url(...)`，缺图的 21 张卡每次开首页都在控制台刷 `ERR_FILE_NOT_FOUND`（虽然渐变兜底不破版，但真报错会淹掉真问题）。
- **file:// 下 `fetch()` 一律失败**。想在浏览器里验证图片能不能加载，只能用 `new Image()` 的 `onload/onerror`，别用 `fetch(...).status`——那会得到一堆假阴性和一堆假的 `ERR_FILE_NOT_FOUND`。
- **滑条藏掉后，边界阈值不能卡 1px**。`.rail` 有 2px padding，`scroll-snap-align:start` 把起始 `scrollLeft` 顶到 2；阈值写 `<=1` 会让"已经在最左"永远判不出来，prev 按钮一直亮着。用 `RAIL_EPS=6`。
- **动画期间必须临时关 `scroll-snap-type`**，否则逐帧 `scrollLeft` 赋值会被吸附回最近的 snap 点，看起来像"点了没动"。

### 6.6 3D / Three.js（2026-10-29 新增）

- **`file://` 下 ES module 一定挂**。`<script type="module">` 里的 `import` 被当成跨源请求，
  origin 是 `null`，Chrome 直接 CORS 拦掉。所以官方 `three.module.min.js` 不能直接用，
  必须用 `tools/build_three_global.py` 转成挂 `window.THREE` 的经典脚本。
- **`CanvasTexture` 必须设 `colorSpace = SRGBColorSpace`**。漏了整张纹理发暗发灰，
  看起来像"蒙了一层"，而且**一个错都不报**，极难定位。
- **相机不能正对主体**。正对篮架拍，篮板是纯矩形、篮筐是正圆、立柱是竖线——
  3D 看起来和 2D 没区别。横向偏 1~1.5m 做 3/4 侧视，透视才出来。
- **竖屏不是"改个 fov"就完事**。竖屏水平视野只有横屏的 1/2.6，同样的相机距离下
  主体会撑满画面、前景球还会和背景叠在一条线上。竖屏要**后撤相机 + 加大侧移**，
  而且 fov 不能放大（放大了反而把主体压到画面正中）。
- **碰撞优先级决定手感**。球穿过判定区时，必须先判"进球"再判"撞框"。
  顺序反了，命中区间中间会出现洞，产出"明明进了却弹出来"的经典 bug。
  这个 bug 肉眼看不出来，只能靠**扫描力度区间看有没有洞**才发现。
- **headless 截图必须显式允软渲染**。加 `--enable-unsafe-swiftshader --use-gl=angle
  --use-angle=swiftshader`，否则 WebGL 起不来 → canvas 全黑，且不报任何错。
  `tools/shot.cjs` 和 `tools/make_thumbs.py` 都已加。
- **带开场遮罩的游戏，缩略图要传 `--auto`**。否则截到的是标题卡片。
  游戏侧要支持 `?auto=1`（直接 `startGame()` 并把遮罩 `display:none`，
  只切 class 走 transition 会抓到淡出中途那一帧，整张图糊在 backdrop-filter 上）。
- **3D 缩略图用 2x 窗口截再缩**。480×270 的视口下 HUD 药丸会占掉大半个画面。

### 6.7 技术约束：什么能破、什么不能破（2026-11-15）

旧铁律「单文件 + 零依赖/CDN + 只用 Canvas 程序化绘制」是**三件事捆成一条**，已拆开，
完整版见 `docs/ASSETS.md`。要点：

- **不能破的**：运行时不请求外部域名。所有资源必须落盘（含 `../../_lib/`）。
  拔网线 + `file://` 双击必须能玩 —— `file://`、离线、微信小游戏三条硬约束都压在这一条上。
- **已放开的**：渲染技术（Canvas 2D / Three.js / WebGL / SVG / CSS 混合随便选）；
  美术来源（程序化 / AI 生成 / CC0 外部素材三档可混用）。
- **两个判据**：①玩家会盯这个物件超过 3 秒吗？会→上素材，不会→程序化。
  ②同一形状要出现很多次且需变化吗？是→程序化（参数化），否则→素材。
- **预算**：单款素材 ≤800 KB、≤12 张、位图长边 ≤2048（UI ≤512）。
- **风格**：一款只用一套调色板，素材要有透明底或同心色描边，不许有贴纸感。
  `covers/` 仍程序化生成，站点观感由封面统一兜住。
- **版权**：B/C 档素材必须能一句话说清来源与授权，写 `CREDITS.md`。
  CC0 不等于零风险（不覆盖第三方素材/商标/上游模型协议），故不进主界面、不做品牌形象。

### 6.8 工具

- 本机 `python` 是 3.13（`.workbuddy/binaries`），Pillow 要装到它上面；`python3.12` 是另一个环境，装错会 `ModuleNotFoundError`。
- `ms-playwright` 自带的 ffmpeg 是精简版，**没有 PNG 解码器**，不能拿它转图；用 Pillow。
- Windows 下 Python 看不到 Git Bash 的 `/tmp`，脚本里一律用相对路径。

---

## 7. 发布流程（每次改动都照做 · 2026-12-15 定）

不管谁接手，改动上线一律走下面 7 步；顺序不能跳，尤其第 3、4 步。

1. **改数据**：新游戏或改数据只动 `manifest.json`（唯一真源）→ `python build_index.py` → 核对生成的 `games-data.js`
   （新增条目数对得上、没被去重键吞掉，见 §6.3；i18n 改动再跑 `cd i18n && python build_i18n.py`）。
2. **跑三套测试**：`node tests/home.test.cjs`、`node tests/browser.test.cjs`、`node tests/bgm-attach.test.cjs`，全绿。
   browser.test 内置了 hash 路由回退、手机沉浸式、封面懒加载的真浏览器断言。
3. **`git status` 看改动范围**：只出现这次打算改的文件。提交总数「2167」只是首发基线，新增游戏后会变，以 `git status` 为准。
4. **隐私自检，结果必须为空**：检查提交范围里有没有内部绝对路径、本机用户名、个人邮箱等。
   具体正则见验收记录（正则本身不能在公开文档里写出，否则文档自己会被命中）。
   命中说明有私密信息进了暂存区，先排除再提交。
5. **commit → push**：一件事一个 commit，信息写清楚；`git push origin main`。
6. **等 Pages 部署完**（仓库 Actions 页 `pages-build-deployment` 变绿），线上点一遍：首页、`#/game/` 分享链接、返回键、改动涉及的游戏、手机打开一次。
7. **分工**：`covers/`、`thumbs/` 只有豆姐改；首页代码、`games-data.js`、manifest、i18n、docs 只有小油桃改。
   两边同时有活时先 `git pull` 再改，避免冲突。豆姐换图只同名覆盖、不增删，所以提交数不变。

**两条必须记住的坑**（补充 §6.3 / §6.5）：
- **编号撞车会被 `build_index.py` 静默吞掉**：去重键是 `(kind_key, id)` 而非 file，同 kind 同 id 只留第一个，连 warning 都没有。新游戏编号先查重。
- **封面文件名错一个字符不报错，只会静默回落渐变**：卡片按 `covers/<目录名>.webp` 找图，找不到不报错、只是那张卡变丑。批量换图务必逐字核对文件名。
- **`_archive/` 被 `.gitignore` 的 `_*` 规则匹配**：目录里已跟踪的文件不受影响，但**新放进去的文件默认不会被提交**，需要 `git add -f <路径>` 显式加。归档只作留档，别把它当常规产出目录。

---

## 8. 待办

- [ ] 历史 368 款游戏名的 es/pt/ja 翻译（现在回退中文）
- [ ] 游戏内文本（8791 条）接入语言切换 —— 需逐款改成读词表，或部署后 iframe 注入
- [x] 根目录历史 `_probe*/_shot*` 调试产物归档到 `_archive/`（2026-12-15，52MB，未删除，说明见归档目录内文件）
- [ ] wildcode.club 上线：把 `games-data.js` + `i18n-data.js` 当数据源，做详情页与站点化外壳
