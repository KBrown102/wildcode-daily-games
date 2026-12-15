# 国际化（i18n）词表与工作流

站点所有可译文本都在这个目录，**CSV 是唯一编辑入口**。改完跑一条命令，主页立刻生效。
不要在 `index.html` 里硬编码中文——需要新文案就往 `strings.csv` 加一行。

## 目录

| 文件 | 内容 | 行数 |
|---|---|---|
| `strings.csv` | 站点文案：顶栏、导航、发现页、浏览页、详情页、评论、个人页、登录弹窗 | 117 |
| `taxonomy.csv` | 4 个维度名 + 21 玩法类目 + 30 个画风/题材/氛围标签 | 55 |
| `games.csv` | 390 条游戏的标题 / 一句话简介 / 设想（以 `file` 为唯一键） | 390 |
| `in-game-texts.csv` | 各游戏内部的可见文本（HTML 文本节点 + Canvas 文案等） | 8791 |
| `extract_texts.py` | 扫描 manifest + 游戏源码，生成/刷新上面后两张表 | — |
| `build_i18n.py` | 把三张表编译成 `../i18n-data.js`（站点运行时数据） | — |

`../i18n-data.js` 与 `../games-data.js` 一样由脚本生成，**不要手改**。

## 支持语言

`zh 中文 / en English / es Español / pt Português / ja 日本語`

加语种只需两步，`index.html` 一个字都不用改：

1. 三张 CSV 各加一列（如 `ko`、`title_ko`、`need_ko`、`idea_ko`）
2. `build_i18n.py` 顶部的 `LANG_ORDER / LANG_SHORT / LANG_NAME / LANG_HTML` 各加一项

语言菜单由 `LANGS` 数组驱动，多一个语种自动多一项。

## 游戏内语言统一约定（2026-12-15 起，后续新游戏强制）

- 每款游戏内置 `zh / en / es / pt / ja` 五套完整文案，禁止同一画面中英混杂。
- 引入共享层 `<script src="../../_lib/game-i18n.js"></script>`，在游戏脚本中调用：
  ```js
  const i18n = GameI18n.create(DICT);
  const t = i18n.t;
  // 所有动态文案继续通过 t('key') 取词
  i18n.mount(() => { updateHUD(); updateDynamicText(); });
  ```
- 静态文本使用 `data-i18n`，标题提示使用 `data-i18n-title`，无障碍标签使用 `data-i18n-aria`。
- 主页嵌入 iframe 时自动追加 `?lang=<主页语言>&embedded=1`：游戏跟随主页语言，且**不显示**游戏内语言切换。
- 单独打开游戏时显示语言下拉框，选择写入 `localStorage['dg:lang']`，与主页语言记忆共享。
- 新窗口打开保留当前主页语言，但属于独立运行，因此显示语言切换。
- 语言切换只换文案，不重置局内状态；动态 HUD、图鉴、结算文案必须在 `mount` 回调中刷新。

## 列格式

`strings.csv` / `taxonomy.csv`：

```
key,group,zh,en,es,pt,ja,note
"ui.top.home","顶栏","首页","Home","Inicio","Início","ホーム",""
```

- `key`：代码里 `T('key')` 用的键，**改了要同步改 index.html**
- 语言列：`zh / en / es / pt / ja`，留空即回退
- `note`：给译者的备注，不参与构建
- 占位符写作 `{name}`、`{code}`、`{n}`、`{q}`、`{cat}`，对应 `T('key', {name:'荒野'})`

`games.csv`：

```
key,id,folder,kind,file,title_zh,title_en,need_zh,need_en,idea_zh,idea_en,
title_es,need_es,idea_es,title_pt,need_pt,idea_pt,title_ja,need_ja,idea_ja,status
```

- `key` / `file`：唯一键。用 `file` 而不是 `id`，因为 manifest 里 64/254/262/342 存在两个游戏共用一个编号
- `status`：`done` / `reviewing` / 留空，纯人工记录

### 标题清洗规则（重要）

游戏原名常把英文名缀在后面，如「回声 · Echo」「碎果快斩 · Juice Slice」。
`extract_texts.py` 的 `split_title()` 会自动把它们拆开：

- `title_zh` ← `回声`（纯中文）
- `title_en` ← `Echo`（仅当右侧是拉丁文且拉丁字符占比 ≥ 60%，否则不拆）

**所以卡片标题在任何语言下都只有一个名字**，不会出现「中文 · English」。
这条规则内置在抽取脚本里，重跑不会破坏。

## 常用命令

```bash
cd /path/to/wildcode-daily-games

python i18n/build_i18n.py          # 改完 CSV 后编译（最常用）
python i18n/build_i18n.py --check  # 只看各语言覆盖率，不写文件
python i18n/extract_texts.py       # 新增游戏后刷新 games.csv / in-game-texts.csv
python i18n/extract_texts.py --stats
```

`extract_texts.py` 是幂等的：已填写的译文按 `file` / 内容哈希匹配保留，重复跑不会冲掉翻译。

## 新增一款游戏时的完整顺序

1. 建 `NNN-slug/index.html`
2. `manifest.json` 的 `games` 追加一条（含 `tags` 四维标签 + `tagsLocked: true`）
3. `python build_index.py` → 刷新 `games-data.js`
4. `python tools/make_thumbs.py --only=NNN-slug` → 生成缩略图
5. `python i18n/extract_texts.py` → 在 `games.csv` 自动长出新一行
6. 在 `games.csv` 填 **四语**（`en / es / pt / ja`）的 `title_* / need_* / idea_*`，五语齐全不留空
7. 新标签补 `taxonomy.csv`（5 列全填）；新 UI 文案补 `strings.csv`
8. `python i18n/build_i18n.py` → 刷新 `i18n-data.js`

## 当前进度（2026-10-27）

| 范围 | zh | en | es | pt | ja |
|---|---|---|---|---|---|
| 站点文案 117 条 | 100% | 100% | 100% | 100% | 100% |
| 标签词表 55 条 | 100% | 100% | 100% | 100% | 100% |
| 游戏名 390 条 | 100% | 22 条 | 0 | 0 | 0 |
| 简介 / 设想 390 条 | 100% | 0 | 0 | 0 | 0 |
| 游戏内文本 8791 条 | 已抽取 | 0 | 0 | 0 | 0 |

界面框架、导航、标签在五种语言下全部可用；历史游戏名缺译时回退中文（不会白屏）。

历史游戏内文本仍有一部分只抽取、未接入；**2026-12-15 起新增游戏必须按上方统一约定内置五语并接入共享语言层**，不再沿用旧做法。

## 设计约定

- **缺译不报错**：回退顺序 `当前语言 → 中文 → 数据原值 / key 本身`，任何一条没翻都不会白屏
- **语言记忆**：存 `localStorage['dg:lang']`；首次访问按 `navigator.language` 判断（非中文环境自动英文）
- **语言入口**：顶栏 `#langBtn` 显示当前语言短码（中文 / EN / ES / PT / JA），点击弹出菜单选语种
- **`<html lang>` 同步**：`applyI18n()` 会设 `documentElement.lang`（`zh-CN / en / es / pt-BR / ja`），
  CSS 里用 `html:not([lang^="zh"])` 给非中文语种加宽标签面板维度列
