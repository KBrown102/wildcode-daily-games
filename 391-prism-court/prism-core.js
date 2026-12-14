/* Prism Court — core simulation + level data (no DOM, runs in browser & node) */
(function (global) {
  "use strict";
  // dirs: 0=up 1=right 2=down 3=left
  var DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  function rotL(d) { return (d + 3) & 3; }
  function rotR(d) { return (d + 1) & 3; }
  // mirror orientation: 0='/', 1='\'
  var MIRROR = {
    0: { 0: 1, 1: 0, 2: 3, 3: 2 }, // '/' : up<->right, down<->left
    1: { 0: 3, 3: 0, 2: 1, 1: 2 }  // '\' : up<->left, down<->right
  };
  function prismOut(rot, dir, color) {
    var bits = [];
    if (color & 1) bits.push(1);
    if (color & 2) bits.push(2);
    if (color & 4) bits.push(4);
    if (bits.length <= 1) return [{ dir: dir, color: color }];
    var dd = [dir, rotL(dir), rotR(dir)];
    return bits.map(function (b, i) { return { dir: (dd[i] + rot) & 3, color: b }; });
  }

  function cellAt(L, x, y) {
    if (x < 0 || y < 0 || x >= L.w || y >= L.h) return { t: "oob" };
    if (L._wallSet.has(x + "," + y)) return { t: "wall" };
    if (L._sourceMap[x + "," + y]) return { t: "source" };
    if (L._targetMap[x + "," + y]) return { t: "target", tg: L._targetMap[x + "," + y] };
    return { t: "empty" };
  }

  // place: map "x,y" -> {type,rot,color}
  function simulate(L, place) {
    var segs = [], recv = {}, visited = {}, q = [];
    L.sources.forEach(function (s) {
      q.push({ x: s.x + DIRS[s.dir][0], y: s.y + DIRS[s.dir][1], dir: s.dir, color: s.color, from: [s.x, s.y] });
    });
    var guard = 0;
    while (q.length && guard++ < 30000) {
      var st = q.pop();
      var key = st.x + "," + st.y + "," + st.dir + "," + st.color;
      if (visited[key]) continue;
      visited[key] = 1;
      var c = cellAt(L, st.x, st.y);
      if (c.t === "oob" || c.t === "wall" || c.t === "source") continue;
      if (st.from) segs.push({ x1: st.from[0], y1: st.from[1], x2: st.x, y2: st.y, color: st.color });
      if (c.t === "target") {
        var tk = st.x + "," + st.y;
        recv[tk] = (recv[tk] || 0) | st.color;
        continue;
      }
      var outs = [], p = place[st.x + "," + st.y];
      if (p) {
        if (p.type === "mirror") outs = [{ dir: MIRROR[p.rot][st.dir], color: st.color }];
        else if (p.type === "prism") outs = prismOut(p.rot, st.dir, st.color);
        else if (p.type === "filter") { var cc = st.color & (p.color || 0); if (cc) outs = [{ dir: st.dir, color: cc }]; }
      } else outs = [{ dir: st.dir, color: st.color }];
      for (var i = 0; i < outs.length; i++) {
        var o = outs[i];
        q.push({ x: st.x + DIRS[o.dir][0], y: st.y + DIRS[o.dir][1], dir: o.dir, color: o.color, from: [st.x, st.y] });
      }
    }
    var solved = true, tstate = {};
    L.targets.forEach(function (tg) {
      var got = recv[tg.x + "," + tg.y] || 0;
      tstate[tg.x + "," + tg.y] = got;
      if ((got & tg.need) !== tg.need) solved = false;
    });
    return { segments: segs, recv: recv, solved: solved, tstate: tstate };
  }

  // color helper: name + css rgb
  var COLORS = {
    1: { name: "红", css: "#ff5a6e", r: 255, g: 90, b: 110 },
    2: { name: "绿", css: "#46e6a0", r: 70, g: 230, b: 160 },
    4: { name: "蓝", css: "#5aa8ff", r: 90, g: 168, b: 255 },
    3: { name: "黄", css: "#ffd25a", r: 255, g: 210, b: 90 },
    5: { name: "品红", css: "#ff7ad6", r: 255, g: 122, b: 214 },
    6: { name: "青", css: "#5af0e6", r: 90, g: 240, b: 230 },
    7: { name: "白", css: "#f2f0ff", r: 242, g: 240, b: 255 }
  };
  function colorBits(n) { return [1, 2, 4].filter(function (b) { return n & b; }); }
  function colorCss(n) {
    if (COLORS[n]) return COLORS[n].css;
    var bs = colorBits(n);
    var r = 0, g = 0, b = 0;
    bs.forEach(function (bt) { r += COLORS[bt].r; g += COLORS[bt].g; b += COLORS[bt].b; });
    var k = bs.length;
    return "rgb(" + Math.round(r / k) + "," + Math.round(g / k) + "," + Math.round(b / k) + ")";
  }

  // ---- Levels (8x8). sol = verified solution placements ----
  var LEVELS = [
    { id: 1, w: 8, h: 8, name: "折光入门",
      sources: [{ x: 0, y: 4, dir: 1, color: 7 }],
      walls: [], targets: [{ x: 6, y: 1, need: 7 }],
      tray: [{ type: "mirror", count: 3 }], par: 1,
      sol: [{ x: 6, y: 4, type: "mirror", rot: 0 }] },

    { id: 2, w: 8, h: 8, name: "绕行",
      sources: [{ x: 0, y: 1, dir: 1, color: 7 }],
      walls: [], targets: [{ x: 0, y: 6, need: 7 }],
      tray: [{ type: "mirror", count: 3 }], par: 2,
      sol: [{ x: 7, y: 1, type: "mirror", rot: 1 }, { x: 7, y: 6, type: "mirror", rot: 0 }] },

    { id: 3, w: 8, h: 8, name: "分光三棱",
      sources: [{ x: 0, y: 3, dir: 1, color: 7 }],
      walls: [], targets: [{ x: 7, y: 3, need: 1 }, { x: 3, y: 0, need: 2 }, { x: 3, y: 7, need: 4 }],
      tray: [{ type: "prism", count: 1 }], par: 1,
      sol: [{ x: 3, y: 3, type: "prism", rot: 0 }] },

    { id: 4, w: 8, h: 8, name: "黄之合",
      sources: [{ x: 0, y: 4, dir: 1, color: 7 }],
      walls: [], targets: [{ x: 7, y: 4, need: 3 }],
      tray: [{ type: "prism", count: 1 }, { type: "mirror", count: 4 }], par: 3,
      sol: [{ x: 2, y: 4, type: "prism", rot: 0 }, { x: 2, y: 0, type: "mirror", rot: 0 }, { x: 7, y: 0, type: "mirror", rot: 1 }] },

    { id: 5, w: 8, h: 8, name: "红蓝双晶",
      sources: [{ x: 0, y: 3, dir: 1, color: 7 }],
      walls: [], targets: [{ x: 7, y: 1, need: 1 }, { x: 7, y: 5, need: 4 }],
      tray: [{ type: "prism", count: 1 }, { type: "mirror", count: 4 }], par: 3,
      sol: [{ x: 2, y: 3, type: "prism", rot: 0 }, { x: 7, y: 3, type: "mirror", rot: 0 }, { x: 2, y: 5, type: "mirror", rot: 1 }] },

    { id: 6, w: 8, h: 8, name: "上行红绿",
      sources: [{ x: 0, y: 3, dir: 1, color: 7 }],
      walls: [], targets: [{ x: 7, y: 5, need: 1 }, { x: 7, y: 1, need: 2 }],
      tray: [{ type: "prism", count: 1 }, { type: "mirror", count: 4 }], par: 4,
      sol: [{ x: 3, y: 3, type: "prism", rot: 0 }, { x: 7, y: 3, type: "mirror", rot: 1 }, { x: 3, y: 0, type: "mirror", rot: 0 }, { x: 7, y: 0, type: "mirror", rot: 1 }] },

    { id: 7, w: 8, h: 8, name: "青色交汇",
      sources: [{ x: 0, y: 3, dir: 1, color: 7 }],
      walls: [], targets: [{ x: 5, y: 5, need: 6 }],
      tray: [{ type: "prism", count: 1 }, { type: "mirror", count: 4 }], par: 4,
      sol: [{ x: 3, y: 3, type: "prism", rot: 0 }, { x: 3, y: 5, type: "mirror", rot: 1 }, { x: 3, y: 0, type: "mirror", rot: 0 }, { x: 5, y: 0, type: "mirror", rot: 1 }] },

    { id: 8, w: 8, h: 8, name: "穿墙引光",
      sources: [{ x: 0, y: 0, dir: 2, color: 7 }],
      walls: [[0, 4]], targets: [{ x: 7, y: 7, need: 7 }],
      tray: [{ type: "mirror", count: 3 }], par: 2,
      sol: [{ x: 0, y: 3, type: "mirror", rot: 1 }, { x: 7, y: 3, type: "mirror", rot: 1 }] },

    { id: 9, w: 8, h: 8, name: "三色归位",
      sources: [{ x: 0, y: 3, dir: 1, color: 7 }],
      walls: [], targets: [{ x: 7, y: 1, need: 1 }, { x: 1, y: 0, need: 2 }, { x: 7, y: 7, need: 4 }],
      tray: [{ type: "prism", count: 1 }, { type: "mirror", count: 5 }], par: 4,
      sol: [{ x: 3, y: 3, type: "prism", rot: 0 }, { x: 7, y: 3, type: "mirror", rot: 0 }, { x: 3, y: 0, type: "mirror", rot: 1 }, { x: 3, y: 7, type: "mirror", rot: 1 }] },

    { id: 10, w: 8, h: 8, name: "品红与绿",
      sources: [{ x: 0, y: 4, dir: 1, color: 7 }],
      walls: [], targets: [{ x: 7, y: 4, need: 5 }, { x: 7, y: 0, need: 2 }],
      tray: [{ type: "prism", count: 1 }, { type: "mirror", count: 5 }], par: 4,
      sol: [{ x: 2, y: 4, type: "prism", rot: 0 }, { x: 2, y: 5, type: "mirror", rot: 1 }, { x: 7, y: 5, type: "mirror", rot: 0 }, { x: 2, y: 0, type: "mirror", rot: 0 }] },

    { id: 11, w: 8, h: 8, name: "七镜回旋",
      sources: [{ x: 0, y: 4, dir: 1, color: 7 }],
      walls: [], targets: [{ x: 7, y: 6, need: 1 }, { x: 0, y: 1, need: 2 }, { x: 7, y: 1, need: 4 }],
      tray: [{ type: "prism", count: 1 }, { type: "mirror", count: 8 }], par: 8,
      sol: [
        { x: 3, y: 4, type: "prism", rot: 0 },
        { x: 7, y: 4, type: "mirror", rot: 1 },
        { x: 3, y: 0, type: "mirror", rot: 1 }, { x: 0, y: 0, type: "mirror", rot: 0 },
        { x: 3, y: 6, type: "mirror", rot: 1 }, { x: 5, y: 6, type: "mirror", rot: 0 }, { x: 5, y: 1, type: "mirror", rot: 0 }
      ] },

    { id: 12, w: 8, h: 8, name: "棱光庭",
      sources: [{ x: 0, y: 4, dir: 1, color: 7 }],
      walls: [], targets: [{ x: 7, y: 4, need: 3 }, { x: 3, y: 7, need: 4 }],
      tray: [{ type: "prism", count: 1 }, { type: "mirror", count: 4 }], par: 3,
      sol: [{ x: 3, y: 4, type: "prism", rot: 0 }, { x: 3, y: 0, type: "mirror", rot: 0 }, { x: 7, y: 0, type: "mirror", rot: 1 }] }
  ];

  LEVELS.forEach(function (L) {
    L._wallSet = new Set((L.walls || []).map(function (w) { return w[0] + "," + w[1]; }));
    L._sourceMap = {}; L.sources.forEach(function (s) { L._sourceMap[s.x + "," + s.y] = s; });
    L._targetMap = {}; L.targets.forEach(function (t) { L._targetMap[t.x + "," + t.y] = t; });
  });

  var api = {
    LEVELS: LEVELS, simulate: simulate, DIRS: DIRS, rotL: rotL, rotR: rotR,
    MIRROR: MIRROR, prismOut: prismOut, COLORS: COLORS, colorBits: colorBits, colorCss: colorCss
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.PrismCore = api;
})(typeof window !== "undefined" ? window : globalThis);
