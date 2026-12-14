// data.js — 《拾物 · 一铺光》物候合成发现 数据层（UMD：Node / 浏览器通用）
// 7 个基础元素 + 21 条合成配方 → 共 28 种物候；集齐即拼出「年」。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GAMEDATA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 元素表：id 即显示字（极简留白，字即形）。base=true 为开局即持有。
  // line = 发现时浮现的一句安静物候诗（留白、不鸡汤）。
  const elements = [
    { id: '风', base: true,  line: '总在动，不为什么。' },
    { id: '水', base: true,  line: '低处的事，它都愿意做。' },
    { id: '光', base: true,  line: '白天的底气。' },
    { id: '土', base: true,  line: '万物落脚的地方。' },
    { id: '种', base: true,  line: '还没说要长成什么。' },
    { id: '火', base: true,  line: '急脾气，烧完就安静。' },
    { id: '夜', base: true,  line: '光下班以后，它来值班。' },

    { id: '云', line: '风把水托起来，就成了天上底色。' },
    { id: '露', line: '夜里结在叶尖的一点，天亮前最亮。' },
    { id: '草', line: '风路过，把种子留在了墙根。' },
    { id: '苗', line: '土里拱出一点绿，谁也没注意。' },
    { id: '炭', line: '火把木头说完了，留下沉静的黑。' },
    { id: '星', line: '光熄了以后，夜才把星星递过来。' },
    { id: '泥', line: '水和土和好，可以捏东西了。' },
    { id: '烟', line: '风把火接走，留下一缕白。' },

    { id: '雨', line: '云攒够了心事，就落下来。' },
    { id: '叶', line: '草晒够了太阳，伸出了手臂。' },
    { id: '花', line: '苗等到了光，忽然就敢开了。' },
    { id: '炉', line: '炭燃起来，屋里有了等客的理由。' },
    { id: '月', line: '星聚久了，夜就圆了一回。' },
    { id: '雾', line: '烟不肯走，把巷子裹软了。' },

    { id: '茶', line: '露落在叶上，被火收成一杯安静。' },
    { id: '汤', line: '炉上水开了，替晚归的人留了盏。' },
    { id: '春', line: '雨落到苗上，年份就翻了一页。' },
    { id: '窗', line: '泥裹住花，墙就有了看外面的眼。' },

    { id: '灯', line: '星落进炉里，小铺第一次有了自己的光。' },
    { id: '猫', line: '月下的草丛动了动，它自己来了。' },

    { id: '年', line: '春和灯都齐了——这一年，没白过。' }
  ];

  // 合成配方：[a, b, 子]。顺序无关（取 sorted key）。
  const recipes = [
    ['风', '水', '云'],
    ['水', '光', '露'],
    ['风', '种', '草'],
    ['土', '种', '苗'],
    ['火', '土', '炭'],
    ['光', '夜', '星'],
    ['水', '土', '泥'],
    ['风', '火', '烟'],

    ['云', '水', '雨'],
    ['草', '光', '叶'],
    ['苗', '光', '花'],
    ['炭', '火', '炉'],
    ['星', '夜', '月'],
    ['烟', '风', '雾'],

    ['露', '叶', '茶'],
    ['炉', '水', '汤'],
    ['雨', '苗', '春'],
    ['泥', '花', '窗'],

    ['星', '炉', '灯'],
    ['月', '草', '猫'],

    ['春', '灯', '年']
  ];

  // —— 构建索引 ——
  const byId = {};
  elements.forEach(function (e) { byId[e.id] = e; });

  const baseIds = elements.filter(function (e) { return e.base; }).map(function (e) { return e.id; });
  const derivedIds = elements.filter(function (e) { return !e.base; }).map(function (e) { return e.id; });
  const allIds = elements.map(function (e) { return e.id; });

  function pairKey(a, b) { return a < b ? a + '+' + b : b + '+' + a; }

  const recipeMap = {};   // "a+b" -> childId
  const childToParents = {}; // childId -> [a,b]
  recipes.forEach(function (r) {
    var k = pairKey(r[0], r[1]);
    recipeMap[k] = r[2];
    childToParents[r[2]] = [r[0], r[1]];
  });

  function combine(a, b) {
    if (a == null || b == null) return null;
    return recipeMap[pairKey(a, b)] || null;
  }

  return {
    elements: elements,
    byId: byId,
    recipes: recipes,
    recipeMap: recipeMap,
    childToParents: childToParents,
    baseIds: baseIds,
    derivedIds: derivedIds,
    allIds: allIds,
    total: allIds.length,
    derivedTotal: derivedIds.length,
    pairKey: pairKey,
    combine: combine
  };
});
