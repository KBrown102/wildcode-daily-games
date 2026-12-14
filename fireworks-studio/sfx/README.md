# 烟花音效素材（可选）

引擎已支持「真实录音优先，合成音兜底」。
把下面 4 个文件丢进本目录（`fireworks-studio/sfx/`），部署到站点的 http 环境下会自动启用；
本地双击 `index.html`（`file://` 协议）因浏览器安全策略无法加载，会自动回退到内置合成音，不会报错、也不会缺声。

| 文件名 | 对应声音 | 建议时长 | 说明 |
|--------|----------|----------|------|
| `rise.wav` | 升空哨音「嗖~」 | 0.6–1.5s | 越高越轻越闷由引擎按高度自动处理，素材本身录一段清亮的升空哨音即可 |
| `boom.wav` | 爆炸「嘭」 | 0.3–0.8s | 闷爆质感；高闪烁配方会自动叠加 `crackle` |
| `crackle.wav` | 二次噼啪 | 0.5–1.5s | 高闪烁配方（如彩菊）爆炸后的噼里啪啦 |
| `mini.wav` | 小爆弹「啵」 | 0.1–0.3s | 二次小爆弹的轻响 |

**格式**：`wav` / `mp3` 均可（浏览器支持即可），单声道或立体声都行，建议 44.1kHz、音量不要爆音（留一点余量）。
**命名必须严格如上**；少放某一个不影响其余几个生效（缺失的仍走合成兜底）。

## 去哪找 / 怎么做
- **免费无版权素材**：[Freesound.org](https://freesound.org)（搜 `fireworks` / `firecracker` / `whoosh` / `crackle`，选 CC0 或 CC-BY）、[Pixabay Sounds](https://pixabay.com/sound-effects/)、YouTube 音频库
- **AI 音效生成**：ElevenLabs SFX、Mubert、Google MusicFX（输入 `firework launch whistle` / `firework explosion with crackle` 等提示词）
- **自己录 / 剪**：手机录一段真实烟花，用 [Audacity](https://www.audacityteam.org/)（免费）裁成上面几段短素材
- **授权提醒**：公开分享或商用前确认素材授权（CC0 最省心）

## 调试小贴士
- 站点上放好文件后，点右上角 🔊 开声音，引擎会在那一刻尝试加载；加载成功就用真声，失败则静默回退合成音。
- 想确认是否生效：浏览器开发者工具 → Network 面板看 `sfx/rise.wav` 等是否 200；或在 Console 输入 `fw._samples` 看是否已解码。
