# 怪谈365夜 · 角色系统与美术资产 · 设计文档

> 版本：v1（设计稿，未实现） · 日期：2026-10-23
> 本文档只做**方案设计**，游戏代码暂不改动。前三关难度与内容保持不变。

---

## 0. 目标与原则

1. **保留前三关**：第1/2/3夜的网格、伪人数量、难度曲线原样不动。
2. **核心铁律不变**：好人说真话、伪人说谎（角色是伪人 ⟺ 其证词为假）。所有新机制都建立在这条铁律之上。
3. **架构四层不变**：`data / core / ui / main` 职责与依赖方向继续遵守，本次扩展零破坏耦合。
4. **关键设计决策——外观与关系成为「证词的语言」**：
   过去角色只在证词里点名 `{{id}}`（如"我担保 阿福 是好人"）。扩展后，角色会用**外观特征、职业、关系**来指认他人，例如：
   - "那个**红头发**的是伪人"
   - "**厨师**都是好人"
   - "我和**那对情侣**里至少有一个是伪人"
   
   因此：**卡面外观、职业、关系线不再是装饰，而是玩家必须读取的推理素材**。头像必须把这些特征画得足够清晰可辨。
5. **美术方向（推荐）**：程序化 **SVG 半身像**（纸娃娃分层合成）。理由——
   - 365 夜 × 每夜 ~9–12 人 ≈ 4000+ 张独特肖像，手绘/AI 立绘成本不可行；
   - 组合爆炸（发型×发色×服装×配饰×年龄×职业）天然给出近乎无限的区分度；
   - 零素材依赖、离线可跑、与现有 `Avatar.make` 占位体系无缝衔接；
   - 保留 `char.avatar` 接口，未来可对任意角色一键替换为真人/AI 立绘。

---

## 1. 角色数据模型（结构升级）

在现有字段基础上**增量新增**三个区块：`appearance`（外观）、`profession`（职业）、`relations`（关系）。旧字段 `id/name/row/col/isImpostor/avatar/testimony` 全部保留。

```js
{
  id: "A", name: "阿木",
  row: 0, col: 0, isImpostor: false, avatar: null,

  // —— 新增：外观特征（驱动头像合成 + 可作为证词指认维度）——
  appearance: {
    age:    "adult",            // child | youth | adult | elder
    skin:   "fair",             // pale | fair | tan | dark
    hair:   { style: "short", color: "black" }, // style: bald|buzz|short|long|bun|ponytail|curly|mohawk...
    outfit: { topColor: "#3b5b7a" },            // 上衣颜色；职业剪影由 profession 决定
    accessories: ["glasses"],    // earring|necklace|scar|tattoo|glasses|earbuds|mask ...
    hat:    null                 // 或 { color: "#b03a2e" } ；帽子颜色独立
  },

  // —— 新增：职业（语义标签 + 驱动服装剪影 + 可作为证词指认维度）——
  profession: "programmer",      // chef|police|nurse|doctor|model|streamer|...

  // —— 新增：关系（与谁存在何种关系）——
  relations: [
    { type: "friend", with: ["B"] },
    { type: "neighbor", with: ["C","D"] }
  ],

  // —— 保留 ——
  testimony: { text: "第一行只有 1 个伪人。", rule: { kind: "rowCount", row: 0, count: 1 } }
}
```

> 关系也可集中写在 `level.relations: [{ type, members:[id,...] }]`，两种写法二选一，渲染层统一读取。
> 推荐**写在 level 上**（关系是一关内的拓扑，不属于单个角色私有）。

---

## 2. 外观特征分类法（Taxonomy）

集中在新增的纯数据文件 `data/taxonomy.js`，UI/逻辑只读它，方便扩展与改配色。

### 2.1 年龄 `age`
| 值 | 说明 | 头像影响 |
|---|---|---|
| `child` 小孩 | 头大身小、圆脸、无胡须 | 头身比↑、脸型圆 |
| `youth` 青年 | 紧致、无纹 | 标准 |
| `adult` 成年 | 标准 | 标准 |
| `elder` 老人 | 皱纹、灰白发、略缩 | 加皱纹线、发色默认 gray、脸略长 |

### 2.2 发型 `hair.style`（与发色解耦）
光头 `bald` · 寸头 `buzz` · 短发 `short` · 长发 `long` · 丸子头 `bun` · 马尾 `ponytail` · 卷发 `curly` · 莫西干 `mohawk` · 秃顶 `balding` · 爆炸头 `afro`
> 注：「金发 / 红发」不是发型，是 `hair.color`，见 2.3。

### 2.3 发色 `hair.color`（调色板）
黑 `black` · 棕 `brown` · 金 `blonde` · 红 `red` · 灰白 `gray` · 蓝 `blue`（网红风）· 粉 `pink`
> 这是关键区分维度——红发/金发在暗色调场景里极醒目，优先用于"外貌指认"型线索。

### 2.4 肤色 `skin`
苍白 `pale` · 白皙 `fair` · 小麦 `tan` · 深棕 `dark`（增加人口多样性，弱参与推理）

### 2.5 服装 `outfit`
半身像，重点可见**上衣 + 肩线**。由 `profession` 决定剪影（见 §3），`outfit.topColor` 独立控制上衣颜色（覆盖职业默认色）。

### 2.6 配饰 `accessories[]`
耳环 `earring` · 项链 `necklace` · 疤痕 `scar` · 纹身 `tattoo`（手臂/颈）· 眼镜 `glasses` · 耳机 `earbuds` · 口罩 `mask`
> 每个配饰都是独立可辨的小型 SVG 图层，可叠加。

### 2.7 帽子 `hat`
独立字段 `hat:{color}`，与发色/上衣色区分。帽型可随职业（厨师帽、警帽），也可单独戴（如毛线帽）。

### 2.8 颜色系统（统一调色板）
- **发色**：黑 `#1a1a1a`、棕 `#5b3a29`、金 `#e6c200`、红 `#c0392b`、灰 `#bdc3c7`、蓝 `#4a90d9`、粉 `#ff9ec4`
- **上衣色**（12 色，沉稳但互异）：藏蓝 `#3b5b7a`、暗红 `#7a2e2e`、橄榄 `#5a6b3b`、墨绿 `#2e5a4f`、赭黄 `#b8862b`、紫棠 `#5b3b6b`、石板 `#556270`、砖红 `#a0473a`、森绿 `#3b6b4a`、藕荷 `#8a6b8a`、炭黑 `#2b2b2b`、米白 `#d8cdb5`
- **帽色**：同上上衣色 + 职业白 `#f0ece0`
- 氛围基调沿用现有：暗灰 `#2a2622`、暗红 `#7a2e2e`、米黄纸 `#fff7e6`、墨黑描边 `#1a120c`

---

## 3. 职业系统（Profession）

### 3.1 枚举（用户清单全收 + 可扩展）
厨师 `chef` · 程序员 `programmer` · 模特 `model` · 主播 `streamer` · 网红 `influencer` · 警官 `police` · 服务员 `waiter` · 工厂老板 `factoryOwner` · 鱼贩 `fishmonger` · 商K小姐 `hostess` · 医生 `doctor` · 护士 `nurse` · 老师 `teacher` · 司机 `driver` · 记者 `journalist` · 律师 `lawyer` · 农民 `farmer` · 理发师 `barber` · 歌手 `singer` · 画家 `painter` · 保安 `guard` · 外卖员 `delivery` · 学生 `student` · 退休老人 `retiree` · 老板 `boss` · 店员 `clerk`

### 3.2 职业 → 服装剪影映射（在 `taxonomy.js` 定义）
每个职业给出：上衣默认色 + 专属剪影/徽记（SVG 片段或标识码），例如：
- `chef`：厨师帽 + 双排扣白上衣 + 颈巾
- `police`：警帽 + 制服肩章 + 胸徽星
- `nurse`/`doctor`：医护领 + 护士十字 / 听诊器
- `model`：修身礼服 + 高跟暗示
- `streamer`/`influencer`：潮服 + 手机 + 耳机
- `waiter`：马甲 + 围裙
- `factoryOwner`：西装 + 腕表
- `fishmonger`：胶靴暗示 + 围裙 + 鱼鳞点
- `hostess`：华丽连衣 + 亮片
- `programmer`：连帽卫衣 + 眼镜（默认带）
- 通用兜底：素色上衣 + 姓名牌

### 3.3 职业作为证词指认维度
新规则类型 `professionState` 支持"厨师都是好人""网红里恰好 1 个是伪人"等（见 §5）。

---

## 4. 人物关系系统（Relations）

### 4.1 关系类型枚举
情侣 `couple` · 夫妻 `spouse` · 恩怨 `grudge` · 上下级 `boss` · 同学 `classmate` · 朋友 `friend` · 邻居 `neighbor` · 老街坊 `oldNeighbor` · 兄弟姐妹 `sibling` · 亲子 `parent` · 师徒 `mentor`

### 4.2 数据结构（推荐写在 level 上）
```js
level.relations = [
  { type: "couple", members: ["A","C"] },
  { type: "grudge", members: ["B","F"] },
  { type: "boss",   members: ["E","H"], directed: true } // directed: 上级→下级
]
```

### 4.3 UI 可视化
- 卡牌右下角显示关系徽标（如 💞/⚔/👔）。
- **长按 / 悬停**某卡时，向与其有关系的卡绘制**连线缎带**（情侣=粉、恩怨=红、上下级=金、朋友=青…），并在对局页顶部铁律下方增加"关系图例"。
- 连线仅作提示，不直接泄底（不标好坏）。

### 4.4 关系作为证词指认维度
新规则类型 `relationCount` 支持"这对情侣里恰好 1 个是伪人""我和我的上司不会都是伪人"等（见 §5）。

---

## 5. 逻辑推理扩展（让外观/关系参与判定）

在现有 6 种规则（`rowCount / colCount / adjacent / vouch / contradict / global`）基础上**增量新增** 3 类，全部天然兼容"真话/谎言"铁律（伪人⇔证词假），`solver.js` 因通用枚举而**无需改动**。

| 新规则 | 语义 | 示例证词 | 结构 |
|---|---|---|---|
| `traitState` | 满足某外观特征的人，状态为 good/impostor（quantifier: all/none/exactly+count） | "所有红发都是好人" | `{kind:"traitState", attr:"hair.color", value:"red", state:"good", quantifier:"all"}` |
| `traitCount` | 满足某外观特征且为某状态的人数 | "戴眼镜的人里恰好 2 个是伪人" | `{kind:"traitCount", attr:"accessories", op:"includes", value:"glasses", state:"impostor", count:2}` |
| `professionState` | 某职业的人状态（quantifier 同） | "厨师都是好人" | `{kind:"professionState", value:"chef", state:"good", quantifier:"all"}` |
| `relationCount` | 某关系组内某状态的人数 | "这对情侣里恰好 1 个伪人" | `{kind:"relationCount", relId:0, state:"impostor", count:1}` |

### 5.1 必须新增的校验：`validateTraitReferences`
外貌/职业/关系指认必须**可解析且唯一**，否则玩家无法对应卡面：
- `traitState/traitCount` 引用的特征，在本关角色集中必须**恰好存在可匹配对象**（不能 0 个，也不能因"all/none"之外产生歧义）；
- `relationCount` 引用的 `relId` 必须在 `level.relations` 中存在；
- 工具人证词若用外貌指认（如"红发是伪人"），本关必须**有且仅有 1 个红发**，否则校验报错。
> 这条校验加进 `Logic.validateLevel`（或独立 `Logic.validateReferences`），启动 `main.js` 自动打印。

---

## 6. 美术资产设计（程序化 SVG 半身像）

### 6.1 分层合成（底层→顶层，函数 `Avatar.compose(char, taxonomy)`）
1. `backdrop` 做旧纸/暗砖面板 + 粗黑描边圆角
2. `torso` 肩线 + 上衣（topColor）+ 职业剪影/徽记
3. `neck` 颈 +（可选）项链 `necklace`
4. `head` 脸型（age 调制宽高/圆角）+ 肤色
5. `ears` +（可选）耳环 `earring`
6. `hair` 发型路径 + 发色（bald 则不画）
7. `face` 眼/眉/鼻/嘴 +（可选）眼镜 `glasses`、疤痕 `scar`、纹身 `tattoo`
8. `hat` 帽子 + 帽色（职业帽或独立帽）
9. `nameTag` 姓名条 + 职业/关系微标

### 6.2 规范
- 描边：统一 `#1a120c`，线宽 2–3（粗黑漫画风）；
- 头顶留白、半身取胸线以上；viewBox `0 0 100 120`（竖屏半身比）；
- 暗场氛围不压特征：特征色（红发/金发/亮配饰）保持高饱和以易辨；
- 与现有 `Avatar.make` 兼容：`char.avatar` 有值仍优先 `<img>`，否则走 `compose`。

### 6.3 预览与验收
- 随文档附 `avatar-preview.html`：纯前端网格预览 24+ 组组合（年龄×发型×发色×职业×配饰），**用来锁定视觉方向**，不参与游戏运行。
- 验收：肉眼能 100% 区分任意两组组合的关键特征（尤其发色/配饰/职业徽记）。

---

## 7. 结构 / 模块改动清单（实现阶段用）

| 文件 | 改动 | 依赖方向 |
|---|---|---|
| `data/taxonomy.js` | **新增**：枚举 + 调色板 + 职业→剪影映射（纯数据） | 无 |
| `ui/avatar.js` | `make` → `compose(char, taxonomy)`，分层合成 | 读 taxonomy，不读 core |
| `core/logic.js` | `evalRule` 新增 4 类规则；`validateLevel` 加 `validateReferences` | 纯函数 |
| `core/solver.js` | **不改**（通用枚举） | — |
| `data/levels.js` | 角色加 `appearance/profession/relations` + 新规则示例关 | 无 |
| `ui/render.js` | 卡牌调用 `compose`；新增关系连线渲染 | 读 Avatar/State |
| `guaitan365ye-tools/level-importer.html` | 支持新字段 + 特征引用唯一性校验 | 复用 logic/solver |

---

## 8. 示例关卡草图（展示新机制）

> 第 N 夜（新机制示范，不进前三关）：3×4 网格，伪人 3。
> - `relationCount`：本关存在一对`couple`(A,C)，证词"我俩里恰好 1 个是伪人" → 关系线暴露结构。
> - `traitState`：唯一红发 `E` 说"红发都是好人"——若 E 是伪人则其谎，红发里藏着伪人；唯一性校验保证全场仅 1 红发。
> - `professionState`：`chef` 两人说"厨师都不是伪人"，与红发线索交叉锁定。
> 求解器验证 UNIQUE 后再入库。

---

## 9. 待确认决策点（请在实现前拍板）

1. **美术方向**：程序化 SVG（本文推荐） vs 真人/AI 立绘（需素材管线，见 ROADMAP 阶段 6）。
2. **关系线可视化强度**：仅徽标 vs 徽标+连线缎带（推荐后者，更贴合"关系即线索"）。
3. **特征引用唯一性约束**：严格（0 个或歧义即报错，推荐） vs 宽松（仅警告）。
4. **职业数量**：先用本文 27 种，还是先落地 12 种高频（厨师/警官/护士/医生/模特/主播/网红/服务员/工厂老板/鱼贩/商K小姐/程序员）再扩。

---
*下一版：根据决策点更新本文 → 进入 ROADMAP 阶段 1 实现 `taxonomy.js` + `avatar.compose`。*

---

## 10. 实现笔记（阶段 1 落地，2026-11 补充）

> 本节记录 `ui/avatar.js` `compose` 的实际实现，供后续维护与"换模板"参考。

### 10.1 模板选型：Open Peeps（CC0 白模）
- 来源：Pablo Stanley 原版 Open Peeps 的 DiceBear CC0 重制版，本地化在 `ui/openpeeps.js`（`window.GT.Data.OpenPeeps`）。
- 结构：`canvas.elements`（skin+clothing+ink 三层身体 + head/expression/facialHair/mask/accessories 组件引用）+ `components.*.variants`。
- 改色即"白模 + 项目调色板"：`skin`→项目肤色、`clothing`→上衣色、`headContrast`→发色（彩发变体）、`ink`→描边墨色。
- **关键结构事实**：Open Peeps 这版是**头+肩+向底部外扩的外套半身像**，原始画布里**没有独立手臂路径与手部**，只在 y≈735~765 有"短袖上臂残端"。因此手臂必须自绘补全。
- 帽子烘焙进 `head` 变体（`hatBeanie/hatHip/hijab`），戴帽会替换整颗头（连带发型）。

### 10.2 坐标锚点（Open Peeps 原生空间，实测）
- 头 bbox ≈ `x201–571, y182–625`（脸心 ≈ `386, 375`）；身体画布 `x−50–733, y144–1227`；
- 颈根 `y≈655`、肩线 `y≈680`、胸徽中心 `(386, 642)`、手停 `y≈752`；
- `compose` 输出 `viewBox="-50 120 783 780"` + `BUST_H=660` 半身裁剪（裁到 y780），手臂画在裁剪之上、不被裁掉。

### 10.3 已实现
- **手臂补全**：`_arms()` 自绘「上臂(袖,上衣色)+前臂(肤色)+手(放大+拇指+手指线)」，加粗墨线 + 袖口分界，双手收在下腹偏前、避开胸口徽记；解决用户"上半身没手臂"。
- **职业徽记** `_professionEmblem()`：12 职业各绘高辨识 SVG（厨师帽/警星/护士十字/医生白领绿十字/服务员领结/工厂老板领带/商K深V金边亮片/主播手机/鱼贩小鱼/程序员笔记本/模特深V金边等）。
- **头巾修复**：`HAT_VARIANT.turban` 曾指向不存在变体→整颗头消失，已回落 `hijab`。
- **配饰重校准**：耳环/项链/疤痕/纹身/耳塞按真实脸心 `(386,375)` 重定位。

### 10.4 已知限制 & 提示
1. **调性错配**：Open Peeps 是休闲涂鸦风，与"怪谈365夜"的哥特暗调**不完全契合**。若用户坚持"符合项目需求的模板"，后续可换更贴合的 CC0 模板（更线描/暗黑风的角色部件库），`compose` 只需替换 `openpeeps.js` + 微调 `_emit`/`_selectHead`/`_arms`/`_professionEmblem` 坐标——分层与调色机制可复用。
2. **帽色**：帽型颜色由模板决定，`hat.color` 暂不作模板帽染色输入（戴帽只换头型）。
3. **深制服对比**：炭黑等极深上衣下，袖子(同色)与外套对比低、缩略图里手臂偏弱；手部(肤色)仍清晰，属可接受。
4. **旧数据兜底**：角色无 `appearance` 时走 `_deriveAppearance`（稳定哈希派生），无 `profession` 则不画徽记，均不崩。

### 10.5 换模板的最小改动点
`ui/avatar.js` 内：`_emit`（解释器）、`_selectHead/_selectExpr`（变体映射）、`_arms`（手臂）、`_professionEmblem`（徽记坐标）、`compose` 的 `viewBox`/`BUST_H`。改 `ui/openpeeps.js` 换底模后，按 10.2 重新量坐标即可。
