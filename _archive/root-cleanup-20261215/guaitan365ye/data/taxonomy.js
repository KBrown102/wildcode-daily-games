/* ==========================================================================
 * data/taxonomy.js —— 数据层 · 角色外观 / 职业 / 关系 分类法（纯数据）
 * 零依赖：UI / 逻辑只读它，不调用任何模块。
 *
 * 这是「外观 / 职业 / 关系」成为证词语言的基础设施：
 *   - 卡面特征（发色、配饰、职业徽记）由本文件驱动绘制；
 *   - 逻辑层的新规则（traitState / professionState / relationCount）按本文件的
 *     key 引用角色属性；
 *   - 加新发型 / 职业 / 关系，只在本文件加枚举，UI 与逻辑无需大改。
 *
 * 职业第一阶段落地 12 种高频（DESIGN §9 决策）。其余预留扩展位。
 *
 * 暴露：window.GT.Data.Taxonomy
 * ======================================================================== */
(function(){
  "use strict";
  if(!window.GT) window.GT = {};
  GT.Data = GT.Data || {};

  const Taxonomy = {
    /* —— 年龄（影响头身比 / 脸型 / 皱纹） —— */
    AGE: ["child", "youth", "adult", "elder"],

    /* —— 发型（与发色解耦） —— */
    HAIR_STYLE: ["bald", "buzz", "short", "long", "bun", "ponytail", "curly", "mohawk", "balding"],

    /* —— 发色（关键区分维度，暗场保持高饱和） —— */
    HAIR_COLOR: {
      black:   "#1a1a1a",
      brown:   "#5b3a29",
      blonde:  "#e6c200",
      red:     "#c0392b",
      gray:    "#bdc3c7",
      blue:    "#4a90d9",
      pink:    "#ff9ec4"
    },

    /* —— 肤色（多样性，弱参与推理） —— */
    SKIN: {
      pale: "#f3d9c0",
      fair: "#e8b98f",
      tan:  "#c98a5e",
      dark: "#8a5a3b"
    },

    /* —— 上衣色（12 色，沉稳互异） —— */
    TOP: {
      navy:    "#3b5b7a",
      maroon:  "#7a2e2e",
      olive:   "#5a6b3b",
      teal:    "#2e5a4f",
      mustard: "#b8862b",
      plum:    "#5b3b6b",
      slate:   "#556270",
      brick:   "#a0473a",
      forest:  "#3b6b4a",
      mauve:   "#8a6b8a",
      charcoal:"#2b2b2b",
      cream:   "#d8cdb5"
    },

    /* —— 配饰（独立可叠加图层） —— */
    ACCESSORY: ["earring", "necklace", "scar", "tattoo", "glasses", "earbuds", "mask"],

    /* —— 关系类型 —— */
    RELATIONS: ["couple", "spouse", "grudge", "boss", "classmate", "friend", "neighbor", "oldNeighbor", "sibling", "parent", "mentor"],

    /* —— 关系 → 显示（角标 + 颜色，UI 用；连线按决策改为「对话体现」为主） —— */
    RELATION_META: {
      couple:       { icon: "💞", color: "#ff9ec4", label: "情侣" },
      spouse:       { icon: "💍", color: "#e6c200", label: "夫妻" },
      grudge:       { icon: "⚔",  color: "#e74c3c", label: "恩怨" },
      boss:         { icon: "👔", color: "#b8862b", label: "上下级" },
      classmate:    { icon: "🎓", color: "#5bc0de", label: "同学" },
      friend:       { icon: "🤝", color: "#5bc0de", label: "朋友" },
      neighbor:     { icon: "🏠", color: "#7ec07e", label: "邻居" },
      oldNeighbor:  { icon: "🏚",  color: "#7ec07e", label: "老街坊" },
      sibling:      { icon: "👫", color: "#c9a0dc", label: "兄弟姐妹" },
      parent:       { icon: "👪", color: "#f0a868", label: "亲子" },
      mentor:       { icon: "📜", color: "#d4a017", label: "师徒" }
    },

    /* —— 职业（第一阶段 12 种高频） ——
     * topColor：默认上衣色；emblem：徽记标识码（avatar.js 据此画剪影）。
     * label：中文名（UI 角标 / 证词替换用）。 */
    PROFESSIONS: {
      chef:         { label: "厨师",       topColor: "#d8cdb5", emblem: "chef" },
      programmer:   { label: "程序员",     topColor: "#2b2b2b", emblem: "programmer" },
      model:        { label: "模特",       topColor: "#5b3b6b", emblem: "model" },
      streamer:     { label: "主播",       topColor: "#8a6b8a", emblem: "streamer" },
      influencer:   { label: "网红",       topColor: "#5b3b6b", emblem: "influencer" },
      police:       { label: "警官",       topColor: "#3b5b7a", emblem: "police" },
      waiter:       { label: "服务员",     topColor: "#3b5b7a", emblem: "waiter" },
      factoryOwner: { label: "工厂老板",   topColor: "#2b2b2b", emblem: "factoryOwner" },
      fishmonger:   { label: "鱼贩",       topColor: "#5a6b3b", emblem: "fishmonger" },
      hostess:      { label: "商K小姐",    topColor: "#7a2e2e", emblem: "hostess" },
      doctor:       { label: "医生",       topColor: "#d8cdb5", emblem: "doctor" },
      nurse:        { label: "护士",       topColor: "#2e5a4f", emblem: "nurse" }
    },

    /* —— 通用描边色 —— */
    INK: "#1a120c"
  };

  GT.Data.Taxonomy = Taxonomy;
})();
