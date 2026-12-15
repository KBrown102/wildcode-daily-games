# `_lib/` — 跨游戏共享库

这里的文件**不属于任何单个游戏**，而是给多个游戏共用的。各游戏用普通
`<script src="../../_lib/xxx.js"></script>` 引入，**不要复制进游戏文件夹**。

---

## `game-i18n.js` — 小游戏统一语言层

后续新游戏强制接入。主页嵌入时跟随主页语言并隐藏语言入口；单独打开时显示语言下拉，选择与主页共用 `localStorage['dg:lang']`。

```html
<script src="../../_lib/game-i18n.js"></script>
<script src="game.js"></script>
```

```js
const i18n = GameI18n.create(DICT); // DICT 含 zh/en/es/pt/ja 五套完整文案
const t = i18n.t;
i18n.mount(() => { updateHUD(); updateDynamicText(); });
```

静态文案用 `data-i18n`，标题提示用 `data-i18n-title`，无障碍标签用 `data-i18n-aria`。动态文案全部通过 `t('key')` 取值。详细约定见 `i18n/README.md`。

---

## `three.global.js` — Three.js r160（654 KB，gzip 后 162 KB）

### 为什么是这个文件，不是官方的 `three.module.min.js`

官方从 r150 起只发 ES module 构建（`build/three.module.min.js`），UMD 版已删除。
而本库的硬性要求是**双击 `file://` 直接能玩**，在这个前提下 module 版必然失败：

```
Access to script at 'file:///.../three.module.min.js' from origin 'null'
has been blocked by CORS policy
```

`<script type="module">` 里的 `import` 会被当作跨源请求，`file://` 的 origin 是 `null`，
Chrome 直接拦掉。所以必须转成经典脚本 + 挂 `window.THREE`。

转换由 `tools/build_three_global.py` 自动完成（读 module 版末尾的
`export{a as B,...}`，替换成 `window.THREE={B:a,...}` 再套 IIFE）。全部 416 个导出项，
`REVISION` 仍是 `"160"`，API 与官方 module 版完全一致。

```bash
# 升级版本
python tools/build_three_global.py --ver=0.170.0
```

### 体积

| 项 | 大小 |
|---|---|
| `three.module.min.js`（源，留档） | 655 KB |
| `three.global.js`（实际使用） | 654 KB |
| gzip 后 | 162 KB |

浏览器缓存一次，之后**所有 3D 游戏复用**，边际成本只有第一次。
未压缩的 654 KB 在本地 `file://` 下几乎零延迟；发布到线上时服务器开 gzip 即可。

### 用法

```html
<script src="../../_lib/three.global.js"></script>
<script>
(function(){
  if(!window.THREE){ /* 显示降级提示，不要留一块黑屏 */ return; }
  var renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
  // ...
})();
</script>
```

### 三条必须知道的坑

1. **`file://` 下 module 一定能不用就不用**。除 three 之外，任何想引入的 npm 包
   都得走同样的"转 global"路子，或者直接把源码内联。
2. **`CanvasTexture` 必须设 `colorSpace = THREE.SRGBColorSpace`**。r152 之后
   颜色管理默认开启，漏了这一步，画在 canvas 上的纹理整体发暗发灰（看起来像
   "被蒙了一层"），而且**不报任何错**。
3. **发布到线上时 `_lib/` 要一起上传**。相对路径 `../../_lib/three.global.js`
   在站点目录结构里必须成立，否则 404 → `window.THREE` 不存在 → 白屏。

---

## `bgm.js` — 共享背景音乐引擎（约 9 KB，零音频文件）

432《飞靶》里那段「音级表 + 一串『音,拍』数字 + `setTimeout` 自调度」被抽成了库。
所有游戏共用一份，**不内嵌、不逐款作曲**——一首曲子只是一张音级表加一行数据。

### 用法：接入只要三处

```html
<!-- ① 在第一个 <script> 之前引引擎 -->
<script src="../../_lib/bgm.js"></script>

<!-- ② 在 </body> 之前起播（此时还没有用户手势也不要紧，引擎会等着） -->
<script>if (window.BGM) BGM.play('zen', { volume: 0.45 });</script>
```

```js
// ③ 在这款游戏自己的静音开关里加一句，让两个开关变成同一个
if (window.BGM) BGM.setMuted(muted);
```

### 五套预设

| key | 名字 | 单圈 | 用在哪 |
|---|---|---|---|
| `zen` | 禅意 | 21 s | 极慢极疏，五声音阶，只有一个低音垫底 |
| `heal` | 治愈 | 19 s | 中慢、成句的大调，低音两小节换根音 |
| `hype` | 热血 | 12 s | 快、密、方波，低音每四拍一记心跳 |
| `tense` | 紧张 | 15 s | 小调顽固音型，低音半音游走，不给解决 |
| `bright` | 欢快 | 15 s | 大调跳进、短句重复，像小铺子的门铃 |

按 `tags.mood` 选：治愈→`heal`、禅意→`zen`、热血→`hype`、紧张→`tense`、欢快→`bright`。
确实不合用再改预设——**加一套是改一行数据，不是写一首曲子**。

### 其他接口

`BGM.stop()` · `BGM.toggle()` · `BGM.setVolume(0~1)` · `BGM.setMuted(bool)` ·
`BGM.moods()`（列预设）· `BGM.state()`（排障用：`ctx / steps / gain / loop`）

### 四个坑

1. **不要在页面加载时就 `new AudioContext()`**。Chrome 会记一条 autoplay 警告，而且
   在移动端会真的哑掉。本库的做法是 `play()` 只登记意图，等第一次
   `pointerdown / touchstart / keydown` 才建上下文——所以接入时**不需要**把播放
   挪到开始按钮里。
2. **静音是增益归零，不是 `stop()`**。停了再开就从曲子中间开始，听感会断；
   而且用户调静音的动作不该改变播放进度。
3. **调度对齐的是 `AudioContext.currentTime`，不是 `setTimeout` 的累加**。
   后者在切后台、掉帧时会越漂越远，回到前台会一口气倒出欠下的拍子。
4. **预览面板里听不到**。面板是把单个 HTML 喂进沙箱路径的，兄弟目录 `../../_lib/`
   不在路径里——和 `three.global.js` 那个坑同源。要看效果用 `本地预览.cmd`
   或直接开站点。代码有 `if (!window.BGM) return;` 兜底，不会因此报错。

### 验证

```bash
node tests/bgm.test.cjs          # 26 项：预设数据、手势门控、静音增益、时钟
node tests/bgm-attach.test.cjs   # 每接一款自动多 5 项：真的响了、静音联动、零异常
```

---

## 分发：共用一份，不内嵌、不引外链

**所有 3D 游戏共用这一份**，统一写 `<script src="../../_lib/three.global.js"></script>`，
不要复制进各游戏文件夹。

| 方案 | 首款 | 之后每款 | 改引擎 bug |
|---|---|---|---|
| 共用本目录 | 654 KB（gzip 162 KB） | **0 KB**（同 URL 命中浏览器缓存） | 改 1 处 |
| 每款内嵌 | 654 KB | 654 KB | 改 N 处 |

**不要改成引 unpkg / jsdelivr**：破坏「零外部依赖、离线不白屏」；国内访问这两个域名
常年不稳；`three@latest` 会让行为随更新漂移；首屏还多一次外部 DNS + TLS。
正解是**把库放自己站点、由部署平台的 CDN 分发**——既拿到分发速度，又不引入外部依赖。
要锁版本可加查询串（`?v=160`）或给 `_lib/` 配长缓存头。

**WebGL 本身不需要任何服务**。它是浏览器内置的 GPU 接口，`file://` 双击就能跑
（本项目 3D 断言全部在 `file://` 下跑）。只有在 headless（CI / 截图）里因为没有真 GPU，
才需要显式允许 SwiftShader 软渲染——那是工具的事，与线上无关。

**为什么 three 走外链、而下面的 `charge-control.js` 要内联？** 判据是体积与复用面：
- three 654 KB，不可能内联进每个 HTML，且 N 个游戏都要用 → 走共享文件、缓存复用；
- `charge-control.js` 40 行，只有少数游戏用，内联后单文件仍可拷走 → 内联。

**报警要分开**。「引擎没加载」和「设备没 WebGL」不能共用一句兜底文案。最常见的
前一种是只把 `index.html` 单独拷出去（或预览面板把单文件喂进沙箱路径），兄弟目录
`_lib/` 不在那儿 → 404 → `window.THREE` 未定义。这时报「WebGL 没启动」会把人往
显卡驱动方向带。383 的 `fail('engine') / fail('gl')` 就是这两种情况的分离实现。

---

## `charge-control.js` — 蓄力拖拽通用件

**注意：这个文件不要 `import`，要把内容内联进游戏。** 库里游戏都是单文件自包含，
引用外部 JS 会让"文件夹自包含"这条规则失效（`file://` 下能跑，但单个 HTML 拷走就跑不了）。

内容是拖拽蓄力的三个通用修正：
1. `maxPull = min(视口宽, 视口高) × 0.34` 归一化，禁止写死像素；
2. `pointermove/up/cancel` 全绑 `window`，否则拖出画面蓄力就断；
3. 锚点用**按下点**而不是元素中心，360° 都能拉满。

已批量修过 206 / 211 / 223 / 227 / 234。
