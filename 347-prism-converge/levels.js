/*
 * levels.js — 析光·三色合 关卡数据（UMD）
 * 坐标从 0 开始；dir: R/D/L/U；lantern.color: R/G/B
 * solution 为内置求解器/提示用的参考解（校验保证可解、且与 noop 不同）
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.LEVELS = api;
  if (typeof root !== 'undefined' && root) root.LEVELS = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  return [
    { id: 1, name: '初见棱镜', w: 7, h: 7,
      sources: [{ x: 0, y: 3, dir: 'R' }], prisms: [{ x: 3, y: 3 }], walls: [],
      lanterns: [{ x: 6, y: 1, color: 'R' }, { x: 1, y: 0, color: 'G' }, { x: 1, y: 6, color: 'B' }],
      par: 3,
      solution: [{ x: 6, y: 3, o: '/' }, { x: 3, y: 0, o: '\\' }, { x: 3, y: 6, o: '/' }] },

    { id: 2, name: '折向三方', w: 7, h: 7,
      sources: [{ x: 3, y: 0, dir: 'D' }], prisms: [{ x: 3, y: 3 }], walls: [{ x: 4, y: 4 }, { x: 2, y: 2 }],
      lanterns: [{ x: 6, y: 6, color: 'R' }, { x: 6, y: 0, color: 'G' }, { x: 0, y: 6, color: 'B' }],
      par: 3,
      solution: [{ x: 3, y: 6, o: '\\' }, { x: 6, y: 3, o: '/' }, { x: 0, y: 3, o: '/' }] },

    { id: 3, name: '绕行', w: 7, h: 7,
      sources: [{ x: 0, y: 1, dir: 'R' }], prisms: [{ x: 3, y: 1 }], walls: [{ x: 1, y: 4 }, { x: 4, y: 4 }],
      lanterns: [{ x: 6, y: 5, color: 'R' }, { x: 0, y: 0, color: 'G' }, { x: 0, y: 6, color: 'B' }],
      par: 3,
      solution: [{ x: 6, y: 1, o: '\\' }, { x: 3, y: 0, o: '\\' }, { x: 3, y: 6, o: '/' }] },

    { id: 4, name: '石阵', w: 7, h: 7,
      sources: [{ x: 0, y: 3, dir: 'R' }], prisms: [{ x: 3, y: 3 }],
      walls: [{ x: 4, y: 1 }, { x: 5, y: 2 }, { x: 1, y: 4 }, { x: 5, y: 4 }, { x: 2, y: 2 }],
      lanterns: [{ x: 1, y: 6, color: 'R' }, { x: 0, y: 1, color: 'G' }, { x: 0, y: 5, color: 'B' }],
      par: 4,
      solution: [{ x: 6, y: 3, o: '\\' }, { x: 6, y: 6, o: '/' }, { x: 3, y: 1, o: '\\' }, { x: 3, y: 5, o: '/' }] },

    { id: 5, name: '扩场', w: 8, h: 8,
      sources: [{ x: 0, y: 4, dir: 'R' }], prisms: [{ x: 3, y: 4 }],
      walls: [{ x: 1, y: 1 }, { x: 5, y: 1 }, { x: 6, y: 3 }, { x: 2, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }],
      lanterns: [{ x: 1, y: 7, color: 'R' }, { x: 0, y: 2, color: 'G' }, { x: 0, y: 6, color: 'B' }],
      par: 4,
      solution: [{ x: 7, y: 4, o: '\\' }, { x: 7, y: 7, o: '/' }, { x: 3, y: 2, o: '\\' }, { x: 3, y: 6, o: '/' }] },

    { id: 6, name: '双镜回环', w: 8, h: 8,
      sources: [{ x: 0, y: 2, dir: 'R' }], prisms: [{ x: 4, y: 2 }],
      walls: [{ x: 1, y: 1 }, { x: 5, y: 1 }, { x: 6, y: 3 }, { x: 2, y: 4 }, { x: 5, y: 4 }, { x: 3, y: 5 }, { x: 6, y: 5 }],
      lanterns: [{ x: 1, y: 7, color: 'R' }, { x: 0, y: 0, color: 'G' }, { x: 0, y: 6, color: 'B' }],
      par: 4,
      solution: [{ x: 7, y: 2, o: '\\' }, { x: 7, y: 7, o: '/' }, { x: 4, y: 0, o: '\\' }, { x: 4, y: 6, o: '/' }] },

    { id: 7, name: '暗礁', w: 8, h: 8,
      sources: [{ x: 0, y: 3, dir: 'R' }], prisms: [{ x: 4, y: 3 }],
      walls: [{ x: 2, y: 2 }, { x: 6, y: 2 }, { x: 1, y: 4 }, { x: 5, y: 4 }, { x: 6, y: 5 }, { x: 6, y: 4 }, { x: 6, y: 1 }],
      lanterns: [{ x: 1, y: 7, color: 'R' }, { x: 0, y: 1, color: 'G' }, { x: 0, y: 5, color: 'B' }],
      par: 4,
      solution: [{ x: 7, y: 3, o: '\\' }, { x: 7, y: 7, o: '/' }, { x: 4, y: 1, o: '\\' }, { x: 4, y: 5, o: '/' }] },

    { id: 8, name: '迷阵', w: 8, h: 8,
      sources: [{ x: 0, y: 3, dir: 'R' }], prisms: [{ x: 4, y: 3 }],
      walls: [{ x: 1, y: 1 }, { x: 5, y: 1 }, { x: 6, y: 2 }, { x: 2, y: 5 }, { x: 5, y: 5 }, { x: 1, y: 6 }, { x: 6, y: 6 }, { x: 3, y: 6 }],
      lanterns: [{ x: 2, y: 7, color: 'R' }, { x: 0, y: 2, color: 'G' }, { x: 0, y: 4, color: 'B' }],
      par: 4,
      solution: [{ x: 7, y: 3, o: '\\' }, { x: 7, y: 7, o: '/' }, { x: 4, y: 2, o: '\\' }, { x: 4, y: 4, o: '/' }] },

    { id: 9, name: '双棱合鸣', w: 9, h: 9,
      sources: [{ x: 0, y: 2, dir: 'R' }, { x: 0, y: 6, dir: 'R' }],
      prisms: [{ x: 3, y: 2 }, { x: 6, y: 6 }], walls: [],
      lanterns: [
        { x: 8, y: 0, color: 'R' }, { x: 0, y: 0, color: 'G' }, { x: 0, y: 8, color: 'B' },
        { x: 8, y: 8, color: 'R' }, { x: 4, y: 0, color: 'G' }, { x: 4, y: 8, color: 'B' }
      ],
      par: 6,
      solution: [
        { x: 8, y: 2, o: '/' }, { x: 3, y: 0, o: '\\' }, { x: 3, y: 8, o: '/' },
        { x: 8, y: 6, o: '\\' }, { x: 6, y: 0, o: '\\' }, { x: 6, y: 8, o: '/' }
      ] },

    { id: 10, name: '四方归色', w: 10, h: 10,
      sources: [{ x: 0, y: 3, dir: 'R' }, { x: 0, y: 7, dir: 'R' }],
      prisms: [{ x: 3, y: 3 }, { x: 7, y: 7 }], walls: [],
      lanterns: [
        { x: 9, y: 0, color: 'R' }, { x: 0, y: 0, color: 'G' }, { x: 0, y: 9, color: 'B' },
        { x: 9, y: 9, color: 'R' }, { x: 5, y: 0, color: 'G' }, { x: 5, y: 9, color: 'B' }
      ],
      par: 6,
      solution: [
        { x: 9, y: 3, o: '/' }, { x: 3, y: 0, o: '\\' }, { x: 3, y: 9, o: '/' },
        { x: 9, y: 7, o: '\\' }, { x: 7, y: 0, o: '\\' }, { x: 7, y: 9, o: '/' }
      ] },

    { id: 11, name: '棱镜迷园', w: 10, h: 10,
      sources: [{ x: 0, y: 3, dir: 'R' }, { x: 0, y: 7, dir: 'R' }],
      prisms: [{ x: 3, y: 3 }, { x: 7, y: 7 }],
      walls: [{ x: 1, y: 4 }, { x: 5, y: 4 }, { x: 8, y: 4 }, { x: 2, y: 6 }, { x: 6, y: 6 }, { x: 4, y: 8 }],
      lanterns: [
        { x: 9, y: 0, color: 'R' }, { x: 0, y: 0, color: 'G' }, { x: 0, y: 9, color: 'B' },
        { x: 9, y: 9, color: 'R' }, { x: 5, y: 0, color: 'G' }, { x: 5, y: 9, color: 'B' }
      ],
      par: 6,
      solution: [
        { x: 9, y: 3, o: '/' }, { x: 3, y: 0, o: '\\' }, { x: 3, y: 9, o: '/' },
        { x: 9, y: 7, o: '\\' }, { x: 7, y: 0, o: '\\' }, { x: 7, y: 9, o: '/' }
      ] },

    { id: 12, name: '光之汇', w: 10, h: 10,
      sources: [{ x: 0, y: 3, dir: 'R' }, { x: 0, y: 7, dir: 'R' }],
      prisms: [{ x: 3, y: 3 }, { x: 7, y: 7 }],
      walls: [{ x: 1, y: 1 }, { x: 8, y: 1 }, { x: 5, y: 2 }, { x: 2, y: 2 }, { x: 8, y: 5 }, { x: 1, y: 6 }, { x: 5, y: 6 }, { x: 6, y: 8 }, { x: 4, y: 5 }],
      lanterns: [
        { x: 9, y: 0, color: 'R' }, { x: 0, y: 0, color: 'G' }, { x: 0, y: 9, color: 'B' },
        { x: 9, y: 9, color: 'R' }, { x: 5, y: 0, color: 'G' }, { x: 5, y: 9, color: 'B' }
      ],
      par: 6,
      solution: [
        { x: 9, y: 3, o: '/' }, { x: 3, y: 0, o: '\\' }, { x: 3, y: 9, o: '/' },
        { x: 9, y: 7, o: '\\' }, { x: 7, y: 0, o: '\\' }, { x: 7, y: 9, o: '/' }
      ] }
  ];
});
