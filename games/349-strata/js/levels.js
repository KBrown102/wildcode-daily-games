// 349-strata · 关卡数据（纯数据，零依赖）
// shape 生成器在 game.js 的 genFossil 中实现；这里只描述每关参数。
// 字段：name 关名 / whisper 岩语（思想内核）/ cols rows 网格 / brush 笔刷半径(格)
//       shape 造型 / seed 决定论随机种子 / scale 造型相对网格的比例系数
(function (global) {
  'use strict';

  var LEVELS = [
    { name: '初醒 · 螺',      whisper: '最先醒来的，往往埋得最浅。',            cols: 9,  rows: 9,  brush: 1.15, shape: 'spiral',  seed: 101, scale: 0.82 },
    { name: '星芒 · 簇',      whisper: '散开，也是一种圆满。',                  cols: 10, rows: 10, brush: 1.15, shape: 'star',    seed: 202, scale: 1.00 },
    { name: '浮贝 · 轮',      whisper: '它听过很多潮声，才长成这样。',          cols: 11, rows: 11, brush: 1.20, shape: 'ring',    seed: 303, scale: 1.00 },
    { name: '游鳞 · 影',      whisper: '有些形状，是水替它记下的。',            cols: 11, rows: 12, brush: 1.20, shape: 'fish',    seed: 404, scale: 1.00 },
    { name: '蕨语 · 卷',      whisper: '它朝着光，所以弯成了弧度。',            cols: 12, rows: 12, brush: 1.25, shape: 'fern',    seed: 505, scale: 1.00 },
    { name: '珊瑚 · 枝',      whisper: '不动的东西，也在慢慢长。',              cols: 12, rows: 13, brush: 1.25, shape: 'coral',   seed: 606, scale: 1.00 },
    { name: '琥珀 · 瞳',      whisper: '被留住的，都曾是全速奔跑的。',          cols: 13, rows: 13, brush: 1.30, shape: 'blob',    seed: 707, scale: 1.00 },
    { name: '日轮 · 芒',      whisper: '中心安静，四周才亮得起来。',            cols: 13, rows: 14, brush: 1.30, shape: 'sun',     seed: 808, scale: 1.00 },
    { name: '岩脉 · 流',      whisper: '水流走了，路却留了下来。',              cols: 14, rows: 14, brush: 1.35, shape: 'chain',   seed: 909, scale: 1.00 },
    { name: '晶巢 · 聚',      whisper: '各自成点，凑近了才叫矿脉。',            cols: 14, rows: 15, brush: 1.35, shape: 'geode',   seed: 110, scale: 1.00 },
    { name: '古蕨 · 冠',      whisper: '它撑开那一下，整片地都亮了。',          cols: 15, rows: 15, brush: 1.45, shape: 'fernBig', seed: 121, scale: 1.00 },
    { name: '终焉 · 合',      whisper: '所有的纹路，最后都汇到同一道中心。',    cols: 16, rows: 16, brush: 1.55, shape: 'finale',  seed: 132, scale: 1.00 }
  ];

  var API = { LEVELS: LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else global.LEVELS = LEVELS;
})(typeof window !== 'undefined' ? window : globalThis);
