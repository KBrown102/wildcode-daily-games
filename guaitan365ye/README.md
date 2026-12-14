# 怪谈365夜 · 边境夜检

边境夜班检察官推理游戏，单文件已重构为**模块化分层结构**。

## 目录结构（四层分离）

```
guaitan365ye/
├── index.html          入口：HTML 骨架 + CSS + 模块加载顺序
├── data/
│   ├── levels.js       数据层：关卡 JSON 数组（GT.Data.LEVELS）
│   └── taxonomy.js     数据层：外观/职业/关系 分类法与调色板（GT.Data.Taxonomy）
├── core/
│   ├── logic.js        逻辑层：推理引擎（GT.Logic）
│   ├── solver.js       逻辑层：唯一解求解器（GT.Solver）
│   ├── state.js        状态层：全局状态 + localStorage（GT.State）
│   └── game.js         控制层：胜负判定 / 模式应用 / 解锁（GT.Game）
├── ui/
│   ├── audio.js        UI：音效（GT.Audio）
│   ├── toast.js        UI：提示气泡（GT.Toast）
│   ├── avatar.js       UI：程序化 SVG 半身像合成（GT.UI.Avatar）
│   └── render.js       UI：渲染与界面交互（GT.UI.Render）
├── docs/
│   ├── DESIGN.md       角色系统 & 美术资产 设计文档（结构/外观/职业/关系/规则/模块改动）
│   ├── ROADMAP.md      实现路线与文档计划（6 阶段）
│   └── avatar-preview.html  美术方向预览（24 组合，不参与运行）
└── main.js             装配层：事件总线 + 启动校验
```

> **角色系统（发型/装饰/职业/关系）**：设计见 `docs/DESIGN.md`，路线见 `docs/ROADMAP.md`。
> 阶段 1 已落地——`data/taxonomy.js`（分类法+调色板）+ `ui/avatar.js` 分层合成半身像。
> 旧关卡角色无 `appearance/profession` 字段时，头像按 id 哈希稳定派生（各卡互异，不崩）。

## 耦合规则（已严格执行）

| 层 | 允许调用 | 禁止调用 |
|---|---|---|
| **data/** | — | core / ui / main |
| **core/logic** | — | core / ui / main（纯函数） |
| **core/solver** | 外部注入的 Logic | 直接引用 window.GT.* |
| **core/state** | localStorage | Logic / Game / UI |
| **core/game** | Logic / State | UI / Solver |
| **ui/** | State / Logic / Data | Game / Solver |
| **main.js** | 一切层 | 业务规则本身 |

## 启动

双击 `index.html` 即可，浏览器控制台会输出每关的：

```
🕯️ 怪谈365夜 · 关卡自洽 + 唯一解校验
  第1夜: 自洽=✓  唯一性=✅ 唯一解
  第2夜: 自洽=✓  唯一性=✅ 唯一解
  第3夜: 自洽=✓  唯一性=✅ 唯一解
```

## 自定义关卡

往 `data/levels.js` 的 `LEVELS` 数组追加：

```js
{
  id: 4, name: "第4夜", subtitle: "副标题",
  impostorCount: 3, life: 3, rows: 3, cols: 3,
  characters: [
    { id:"X", name:"姓名", row:0, col:0, isImpostor:false, avatar:null,
      testimony:{ text:"给玩家看的证词",
                  rule:{ kind:"vouch", target:"Y", good:true } } },
    ...
  ],
  hints: ["线索1","线索2","线索3"]
}
```

**证词文案里的名字占位（重要）**：
- 卡面显示 `name`（如"阿福"），但引擎的 `vouch`/`contradict` 规则按内部 `id`（如"D"）查人。
- 证词台词和 `hints` 里**凡是提到别的角色，一律写 `{{id}}` 占位符**，UI 会自动替换成该角色的 `name`。
- 例：`text:"我担保 {{D}} 是好人。"` 显示给玩家时是"我担保 阿福 是好人。"
- **不要**在台词里手写名字或光杆字母——手写名字会和 `id` 漂移，光杆字母玩家看不懂。统一用 `{{id}}` 即可。

**★ 核心机制：好人说真话、伪人说谎 ★（写关卡的铁律）**
- 每个角色的证词在「真相解」下：**好人 → 为真；伪人 → 为假**。
- 因此写关卡时：**伪人的 `text` 必须是一句【假话】，好人的 `text` 必须是一句【真话】**（rule 要与之匹配）。
- 引擎 `Logic.validateLevel` 会自动检查这一点：好人说假话 / 伪人说真话 → 报「设计有误」。
- 求解器 `Solver.solveLevel` 按「伪人⇔证词假」枚举，只接受唯一解的关卡。
- 玩家界面顶部与证词弹窗均常驻提示这条规则，保证推理闭环。

**规则类型（已内置 6 种）**：
- `rowCount` `{kind,row,count}` —— 第 row 行有 count 个伪人
- `colCount` `{kind,col,count}` —— 第 col 列有 count 个伪人
- `adjacent` `{kind,count,of}` —— 上下左右有 count 个 `of:"impostor"|"good"`
- `vouch` `{kind,target,good}` —— 担保 target 是好人(`good:true`) / 伪人(`good:false`)
- `contradict` `{kind,target}` —— 说话者与 target 必有一个是伪人（恰好一个）
- `global` `{kind,type,value}` —— 数量描述：`type:"goodMinusImp"` 好人-伪人=value

**新增规则**：在 `core/logic.js` 的 `evalRule` switch 里加一个 case，UI 不动。

## 立绘替换

每个角色可填 `avatar: "图片URL"`，UI 层会自动用 `<img>`；不填则走 SVG 占位。

## 调试 / 验证

浏览器控制台：

```js
GT.Logic.validateLevel(GT.Data.LEVELS[0])   // 自洽校验
GT.Solver.solveLevel(GT.Data.LEVELS[0], GT.Logic)   // 解数 + 唯一性
```