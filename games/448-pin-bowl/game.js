/* 引珠归碗 Pin & Bowl —— 448
 * 拔销引珠：按正确顺序拔木销，让汤圆滚过糖浆环与分珠楔，落进对应颜色的碗。
 * Canvas 2D 画世界 + DOM/CSS 做 UI；固定步长确定性物理（1/120s），无 RNG。
 * 调试接口 __TP：{st, load, pull, step, solve} 供冒烟测试驱动。
 */
(function () {
'use strict';

/* ---------- 常量 ---------- */
var SW = 720, SH = 1120;          // 逻辑舞台
var G = 1750;                     // 重力 px/s^2
var BR = 17;                      // 汤圆半径
var DT = 1 / 120;                 // 固定步长
var REST = 0.22;                  // 弹性
var SEG_TH = 7;                   // 墙/轨半厚
var PIN_TH = 7;                   // 木销半厚
var POST_R = 7;                   // 碗沿柱半径

var COLORS = {
  W: { fill: '#fdf6e4', sh: '#e2d0ad', line: '#c9b48c' },
  P: { fill: '#a685cc', sh: '#7d5fa6', line: '#6a4f92' },
  G: { fill: '#8fb573', sh: '#699451', line: '#577d41' },
  R: { fill: '#c4553b', sh: '#9c3f2a', line: '#8a3a28' },
  Y: { fill: '#e2b13c', sh: '#b98a26', line: '#a67a22' },
  O: { fill: '#df7f3e', sh: '#b25e28', line: '#9d5424' }
};

/* 调色表：白球过任何糖浆环都被染色；红+黄=橙（双染成橙碗）。
   未定义的组合默认染成糖浆色（保持"过环必染色"的老行为，
   否则紫/绿球过环不变色会砸掉老关卡的判型闭环）。 */
var MIX = {
  R: { Y: 'O' },
  Y: { R: 'O' }
};
function mixColor(c1, c2) {
  if (c1 === c2) return c1;
  var m = MIX[c1] && MIX[c1][c2];
  return m != null ? m : c2;   // 未定义组合：默认染成糖浆色
}

/* ---------- 存档 ---------- */
function load(k, d) {
  try { var v = localStorage.getItem('tp_' + k); return v == null ? d : JSON.parse(v); }
  catch (e) { return d; }
}
function save(k, v) { try { localStorage.setItem('tp_' + k, JSON.stringify(v)); } catch (e) {} }

/* ---------- 关卡 ---------- */
function tubeSegs(x1, x2, y1, y2) {
  return [
    { x1: x1, y1: y1, x2: x1, y2: y2, th: SEG_TH },
    { x1: x2, y1: y1, x2: x2, y2: y2, th: SEG_TH }
  ];
}
function stack(cx, topY, n, color, decoy) {
  var out = [];
  for (var i = 0; i < n; i++) out.push({ x: cx, y: topY + i * BR * 2, color: color, decoy: !!decoy });
  return out;
}
function Pin(x, y, len, ang) { return { x: x, y: y, len: len, ang: ang || 0, pulled: false, anim: 0 }; }

function wedgeSegs(ax, ay, lx, ly, rx, ry) {
  /* 楔面低弹性：落上就粘住往下滑，不把珠弹飞过楔尖 */
  return [
    { x1: ax, y1: ay, x2: lx, y2: ly, th: 8, rest: 0.08 },
    { x1: ax, y1: ay, x2: rx, y2: ry, th: 8, rest: 0.08 }
  ];
}

var LEVELS = [
  /* ===== 手作 8 关（教学章，全部验证过；sol = 推荐拔销序） ===== */
  /* L1 直落教学 */
  {
    balls: stack(360, 220, 3, 'W'),
    pins: [Pin(322, 312, 76, 0)],
    segs: tubeSegs(320, 400, 130, 400),
    rings: [],
    bowls: [{ x: 360, y: 980, w: 150, c: 'W' }],
    allowLost: 0, hole: null, sol: [0]
  },
  /* L2 双管齐下 */
  {
    balls: stack(290, 180, 2, 'W').concat(stack(430, 180, 2, 'W')),
    pins: [Pin(252, 238, 76, 0), Pin(392, 238, 76, 0)],
    segs: tubeSegs(250, 330, 130, 380).concat(tubeSegs(390, 470, 130, 380)),
    rings: [],
    bowls: [{ x: 290, y: 980, w: 120, c: 'W' }, { x: 430, y: 980, w: 120, c: 'W' }],
    allowLost: 0, hole: null, sol: [0, 1]
  },
  /* L3 串销与糖浆环 */
  {
    balls: stack(360, 150, 2, 'P').concat(stack(360, 455, 2, 'W')),
    pins: [Pin(302, 208, 116, 0), Pin(302, 513, 116, 0)],
    segs: tubeSegs(300, 420, 110, 700),
    rings: [{ x: 360, y: 790, r: 30, c: 'G' }],
    bowls: [{ x: 360, y: 980, w: 150, c: 'G' }],
    allowLost: 0, hole: null, sol: [1, 0]
  },
  /* L4 分珠楔 */
  {
    balls: stack(360, 150, 6, 'W'),
    pins: [Pin(282, 344, 156, 0)],
    segs: tubeSegs(280, 440, 110, 540)
      .concat(wedgeSegs(360, 640, 250, 780, 470, 780))
      .concat([{ x1: 180, y1: 760, x2: 180, y2: 890, th: SEG_TH },
               { x1: 540, y1: 760, x2: 540, y2: 890, th: SEG_TH }]),
    rings: [],
    bowls: [{ x: 245, y: 900, w: 140, c: 'W' }, { x: 475, y: 900, w: 140, c: 'W' }],
    allowLost: 1, hole: null, sol: [0]
  },
  /* L5 双管汇流 */
  {
    balls: stack(290, 180, 2, 'W').concat(stack(430, 180, 2, 'P')),
    pins: [Pin(252, 238, 76, 0), Pin(392, 238, 76, 0)],
    segs: tubeSegs(250, 330, 130, 400).concat(tubeSegs(390, 470, 130, 400))
      .concat([{ x1: 240, y1: 470, x2: 312, y2: 610, th: SEG_TH },
               { x1: 480, y1: 470, x2: 408, y2: 610, th: SEG_TH },
               { x1: 312, y1: 610, x2: 312, y2: 780, th: SEG_TH },
               { x1: 408, y1: 610, x2: 408, y2: 780, th: SEG_TH }]),
    rings: [{ x: 360, y: 680, r: 30, c: 'P' }],
    bowls: [{ x: 360, y: 980, w: 150, c: 'P' }],
    allowLost: 0, hole: null, sol: [0, 1]
  },
  /* L6 陷阱：斜跳板销（先拔跳板再放珠；先放珠则滚进漏勺） */
  {
    balls: stack(340, 150, 6, 'W'),
    pins: [Pin(242, 344, 196, 0), Pin(250, 700, 240, 0.12)],
    segs: tubeSegs(240, 500, 110, 620),
    rings: [],
    bowls: [{ x: 340, y: 900, w: 130, c: 'W' }],
    allowLost: 2, hole: { x: 560, y: 1052, w: 150 },
    sol: [1, 0], trap: true
  },
  /* L7 三碗判型 */
  {
    balls: stack(240, 180, 2, 'W').concat(stack(360, 180, 2, 'P')).concat(stack(480, 180, 2, 'W')),
    pins: [Pin(202, 238, 76, 0), Pin(322, 238, 76, 0), Pin(442, 238, 76, 0)],
    segs: tubeSegs(200, 280, 130, 420).concat(tubeSegs(320, 400, 130, 420)).concat(tubeSegs(440, 520, 130, 420)),
    rings: [{ x: 480, y: 640, r: 30, c: 'G' }],
    bowls: [{ x: 240, y: 980, w: 110, c: 'W' }, { x: 360, y: 980, w: 110, c: 'P' }, { x: 480, y: 980, w: 110, c: 'G' }],
    allowLost: 0, hole: null, sol: [0, 1, 2]
  },
  /* L8 大合流（双管汇流 + 环 + 固定分珠楔双碗） */
  {
    balls: stack(290, 140, 4, 'W').concat(stack(430, 140, 4, 'W')),
    pins: [Pin(252, 266, 76, 0), Pin(392, 266, 76, 0)],
    segs: tubeSegs(250, 330, 100, 350).concat(tubeSegs(390, 470, 100, 350))
      .concat([{ x1: 240, y1: 440, x2: 315, y2: 545, th: SEG_TH },
               { x1: 480, y1: 440, x2: 405, y2: 545, th: SEG_TH },
               { x1: 315, y1: 545, x2: 315, y2: 600, th: SEG_TH },
               { x1: 405, y1: 545, x2: 405, y2: 600, th: SEG_TH }])
      .concat(wedgeSegs(360, 650, 245, 785, 475, 785))
      .concat([{ x1: 150, y1: 720, x2: 150, y2: 960, th: SEG_TH },
               { x1: 570, y1: 720, x2: 570, y2: 960, th: SEG_TH }]),
    rings: [{ x: 360, y: 595, r: 30, c: 'P' }],
    bowls: [{ x: 245, y: 920, w: 140, c: 'P' }, { x: 475, y: 920, w: 140, c: 'P' }],
    allowLost: 0, hole: null, sol: [0, 1]
  }
];

/* ================================================================
   关卡扩容到 100：手作 8 关是验证过的原型，用参数化 builder 繁殖
   92 关（镜像 + 换色 + 数量/位置变体），每关带 sol，全部过无头
   solver（0 漏通关）+ noop（5s 位移<1px）双重验证后才入库。
   ================================================================ */
function pinUnder(cx, len, botY, ang) {
  return Pin(cx - len / 2, botY + BR + PIN_TH, len, ang || 0);
}

/* --- 十个原型 builder（几何全部取自已验证的手作关，不新造形状） --- */
function bT1(cx, n, col) {                      /* 单销直落（原型 L1） */
  var bot = 220 + (n - 1) * 34;
  return {
    balls: stack(cx, 220, n, col),
    pins: [pinUnder(cx, 76, bot)],
    segs: tubeSegs(cx - 40, cx + 40, 130, 400),
    rings: [],
    bowls: [{ x: cx, y: 980, w: 150, c: col }],
    allowLost: 0, hole: null, sol: [0]
  };
}
function bT2(cx1, cx2, n1, n2, c1, c2) {        /* 双管齐下（原型 L2） */
  return {
    balls: stack(cx1, 180, n1, c1).concat(stack(cx2, 180, n2, c2)),
    pins: [pinUnder(cx1, 76, 180 + (n1 - 1) * 34), pinUnder(cx2, 76, 180 + (n2 - 1) * 34)],
    segs: tubeSegs(cx1 - 40, cx1 + 40, 130, 380).concat(tubeSegs(cx2 - 40, cx2 + 40, 130, 380)),
    rings: [],
    bowls: [{ x: cx1, y: 980, w: 120, c: c1 }, { x: cx2, y: 980, w: 120, c: c2 }],
    allowLost: 0, hole: null, sol: [0, 1]
  };
}
function bT3(cTop, nTop, cBot, nBot, rc) {      /* 串销与糖浆环（原型 L3） */
  var botA = 150 + (nTop - 1) * 34, botB = 455 + (nBot - 1) * 34;
  return {
    balls: stack(360, 150, nTop, cTop).concat(stack(360, 455, nBot, cBot)),
    pins: [pinUnder(360, 116, botA), pinUnder(360, 116, botB)],
    segs: tubeSegs(300, 420, 110, 700),
    rings: [{ x: 360, y: 790, r: 30, c: rc }],
    bowls: [{ x: 360, y: 980, w: 150, c: rc }],
    allowLost: 0, hole: null, sol: [1, 0]
  };
}
function bT4(n, rc) {                           /* 分珠楔（原型 L4） */
  var bot = 150 + (n - 1) * 34;
  return {
    balls: stack(360, 150, n, 'W'),
    pins: [pinUnder(360, 156, bot)],
    segs: tubeSegs(280, 440, 110, 540)
      .concat(wedgeSegs(360, 640, 250, 780, 470, 780))
      .concat([{ x1: 180, y1: 760, x2: 180, y2: 890, th: SEG_TH },
               { x1: 540, y1: 760, x2: 540, y2: 890, th: SEG_TH }]),
    rings: rc ? [{ x: 360, y: 585, r: 30, c: rc }] : [],
    bowls: [{ x: 245, y: 900, w: 140, c: rc || 'W' }, { x: 475, y: 900, w: 140, c: rc || 'W' }],
    allowLost: 1, hole: null, sol: [0]
  };
}
function bT5(c1, c2, rc, n) {                   /* 双管汇流（原型 L5） */
  n = n || 2;
  var bot = 180 + (n - 1) * 34;
  return {
    balls: stack(290, 180, n, c1).concat(stack(430, 180, n, c2)),
    pins: [pinUnder(290, 76, bot), pinUnder(430, 76, bot)],
    segs: tubeSegs(250, 330, 130, 400).concat(tubeSegs(390, 470, 130, 400))
      .concat([{ x1: 240, y1: 470, x2: 312, y2: 610, th: SEG_TH },
               { x1: 480, y1: 470, x2: 408, y2: 610, th: SEG_TH },
               { x1: 312, y1: 610, x2: 312, y2: 780, th: SEG_TH },
               { x1: 408, y1: 610, x2: 408, y2: 780, th: SEG_TH }]),
    rings: [{ x: 360, y: 680, r: 30, c: rc }],
    bowls: [{ x: 360, y: 980, w: 150, c: rc }],
    allowLost: 0, hole: null, sol: [0, 1]
  };
}
function bT6(col, n) {                          /* 斜跳板陷阱（原型 L6） */
  var bot = 150 + (n - 1) * 34;
  return {
    balls: stack(340, 150, n, col),
    pins: [pinUnder(340, 196, bot), Pin(250, 700, 240, 0.12)],
    segs: tubeSegs(240, 500, 110, 620),
    rings: [],
    bowls: [{ x: 340, y: 900, w: 130, c: col }],
    allowLost: 2, hole: { x: 560, y: 1052, w: 150 },
    sol: [1, 0], trap: true
  };
}
function bT7(colors, rc, ri, counts) {          /* 三碗判型（原型 L7） */
  var xs = [240, 360, 480], balls = [], pins = [], segs = [], bowls = [];
  for (var i = 0; i < 3; i++) {
    var n = counts ? counts[i] : 2;
    balls = balls.concat(stack(xs[i], 180, n, colors[i]));
    pins.push(pinUnder(xs[i], 76, 180 + (n - 1) * 34));
    segs = segs.concat(tubeSegs(xs[i] - 40, xs[i] + 40, 130, 420));
    bowls.push({ x: xs[i], y: 980, w: 110, c: colors[i] });
  }
  var rings = [];
  if (rc) { rings.push({ x: xs[ri], y: 640, r: 30, c: rc }); bowls[ri].c = rc; }
  return { balls: balls, pins: pins, segs: segs, rings: rings, bowls: bowls, allowLost: 0, hole: null, sol: [0, 1, 2] };
}
function bT8(rc, n) {                           /* 大合流（原型 L8） */
  var bot = 140 + (n - 1) * 34;
  var allC = rc || 'W';
  return {
    balls: stack(290, 140, n, 'W').concat(stack(430, 140, n, 'W')),
    pins: [pinUnder(290, 76, bot), pinUnder(430, 76, bot)],
    segs: tubeSegs(250, 330, 100, 350).concat(tubeSegs(390, 470, 100, 350))
      .concat([{ x1: 240, y1: 440, x2: 315, y2: 545, th: SEG_TH },
               { x1: 480, y1: 440, x2: 405, y2: 545, th: SEG_TH },
               { x1: 315, y1: 545, x2: 315, y2: 600, th: SEG_TH },
               { x1: 405, y1: 545, x2: 405, y2: 600, th: SEG_TH }])
      .concat(wedgeSegs(360, 650, 245, 785, 475, 785))
      .concat([{ x1: 150, y1: 720, x2: 150, y2: 960, th: SEG_TH },
               { x1: 570, y1: 720, x2: 570, y2: 960, th: SEG_TH }]),
    rings: rc ? [{ x: 360, y: 595, r: 30, c: rc }] : [],
    bowls: [{ x: 245, y: 920, w: 140, c: allC }, { x: 475, y: 920, w: 140, c: allC }],
    allowLost: 0, hole: null, sol: [0, 1]
  };
}
function bT9(colors, rc) {                      /* 三串连环（L3 加长：一管三销） */
  var ys = [150, 350, 550], balls = [], pins = [];
  for (var i = 0; i < 3; i++) {
    balls = balls.concat(stack(360, ys[i], 2, colors[i]));
    pins.push(pinUnder(360, 116, ys[i] + 34));
  }
  return {
    balls: balls, pins: pins,
    segs: tubeSegs(300, 420, 110, 700),
    rings: [{ x: 360, y: 790, r: 30, c: rc }],
    bowls: [{ x: 360, y: 980, w: 150, c: rc }],
    allowLost: 0, hole: null, sol: [2, 1, 0]
  };
}
function bT10(colors, rc, ri) {                 /* 四碗并开（L7 加宽：四柱四碗） */
  var xs = [180, 300, 420, 540], balls = [], pins = [], segs = [], bowls = [], rings = [];
  for (var i = 0; i < 4; i++) {
    balls = balls.concat(stack(xs[i], 180, 2, colors[i]));
    pins.push(pinUnder(xs[i], 76, 214));
    segs = segs.concat(tubeSegs(xs[i] - 40, xs[i] + 40, 130, 420));
    bowls.push({ x: xs[i], y: 980, w: 100, c: colors[i] });
  }
  if (rc) { rings.push({ x: xs[ri], y: 640, r: 30, c: rc }); bowls[ri].c = rc; }
  return { balls: balls, pins: pins, segs: segs, rings: rings, bowls: bowls, allowLost: 0, hole: null, sol: [0, 1, 2, 3] };
}

/* ================================================================
   益智机关 builder（第 11-13 章）：摆绳剪断 / 软土挖掘 / 混合
   —— 时机谜题 + 改道谜题，每关由无头 solver 搜出剪绳时机并验证
   ================================================================ */

/* T11 摆绳飞渡：汤圆吊在木钩上摆动，点绳剪断，靠摆出去的冲量飞进碗。
   剪早了直落、剪晚了甩过头——时机窗由 solver 全扫验证。 */
function bT11(dx, len, col, rc, ang0) {
  ang0 = ang0 == null ? 0.62 : ang0;
  var L = {
    balls: [{ x: 360 + len * Math.sin(ang0), y: 230 + len * Math.cos(ang0), color: col }],
    pins: [], segs: [], rings: [],
    bowls: [{ x: 360 + dx, y: 980, w: 170, c: col }],
    allowLost: 0, hole: null,
    ropes: [{ ax: 360, ay: 230, len: len, bi: 0, ang0: ang0 }],
    sol: { pins: [], digs: [], cut: 'same' }
  };
  if (rc) {
    /* 糖浆环挂在摆弧最低点——每摆一次必穿过，剪断前先染色 */
    L.rings.push({ x: 360, y: 230 + len, r: 30, c: rc });
    L.bowls[0].c = rc;
  }
  return L;
}
/* T11d 双摆交叉：两根摆绳镜像同步，剪断后互相甩到对面碗里 */
function bT11d(len, col) {
  var a0 = 0.62;
  return {
    balls: [
      { x: 230 + len * Math.sin(-a0), y: 240 + len * Math.cos(-a0), color: col },
      { x: 490 + len * Math.sin(a0), y: 240 + len * Math.cos(a0), color: col }
    ],
    pins: [], segs: [], rings: [],
    bowls: [{ x: 150, y: 980, w: 120, c: col }, { x: 570, y: 980, w: 120, c: col }],
    allowLost: 0, hole: null,
    ropes: [
      { ax: 230, ay: 240, len: len, bi: 0, ang0: -a0 },
      { ax: 490, ay: 240, len: len, bi: 1, ang0: a0 }
    ],
    sol: { pins: [], digs: [], cut: 'same' }
  };
}
/* T12 掘土引流：土桥盖住缺口，先挖土让汤圆从缺口落进碗里；
   不挖就拔销 → 汤圆滚过土桥、顺坡滚进漏勺（错序惩罚）。
   坡面带摩擦（fric 0.95）控制滑行终端速度，出口不会过冲。 */
function bT12(col, n, rc) {
  var bot = 150 + (n - 1) * 34;
  var L = {
    balls: stack(300, 150, n, col),
    pins: [pinUnder(300, 76, bot)],
    segs: tubeSegs(260, 340, 110, 390)
      .concat([{ x1: 230, y1: 430, x2: 400, y2: 510, th: 8, rest: 0.05, fric: 0.95 }])
      .concat([{ x1: 400, y1: 510, x2: 460, y2: 510, th: 7 }])
      /* 滑槽墙：兜住高速过冲的球，反弹回来照样进碗 */
      .concat([{ x1: 575, y1: 530, x2: 575, y2: 700, th: 7 }])
      .concat([{ x1: 580, y1: 510, x2: 680, y2: 510, th: 7 }])
      .concat([{ x1: 680, y1: 510, x2: 680, y2: 1000, th: SEG_TH }]),
    dirts: [{ x: 460, y: 503, w: 120, h: 26 }],
    rings: [],
    bowls: [{ x: 510, y: 710, w: 140, c: col }],
    allowLost: 0, hole: { x: 600, y: 1052, w: 150 },
    sol: { pins: [0], digs: [0] }, trap: true
  };
  if (rc) {
    /* 糖浆环套在横轨道上——所有球滚过时必定穿环染色 */
    L.rings.push({ x: 430, y: 490, r: 30, c: rc });
    L.bowls[0].c = rc;
  }
  return L;
}
/* T13a 摆绳+拔销：拔销碗喂白碗，摆绳剪断甩进糖浆环染色的远碗 */
function bT13a(col, rcol) {
  var L = {
    balls: stack(200, 160, 2, col),
    pins: [pinUnder(200, 76, 194)],
    segs: tubeSegs(160, 240, 130, 380),
    rings: [],
    bowls: [{ x: 200, y: 980, w: 120, c: col }],
    allowLost: 0, hole: null,
    ropes: [{ ax: 380, ay: 230, len: 220, bi: 2, ang0: 0.62 }],
    sol: { pins: [0], digs: [], cut: 'same' }
  };
  L.balls.push({ x: 380 + 220 * Math.sin(0.62), y: 230 + 220 * Math.cos(0.62), color: col });
  L.rings.push({ x: 380, y: 450, r: 30, c: rcol });
  L.bowls.push({ x: 660, y: 980, w: 120, c: rcol });
  return L;
}
/* T13b 掘土+摆绳：左边挖土放珠，右边摆绳剪断往右甩进碗。
   不先挖土的话，甩出的汤圆会砸在土桥上——两件事有先后依赖 */
function bT13b(col, rcol) {
  var L = {
    balls: stack(160, 160, 2, col),
    pins: [pinUnder(160, 76, 194)],
    segs: tubeSegs(120, 200, 130, 380)
      .concat([{ x1: 90, y1: 430, x2: 260, y2: 510, th: 8, rest: 0.05, fric: 0.95 }])
      .concat([{ x1: 260, y1: 510, x2: 340, y2: 510, th: 7 }])
      .concat([{ x1: 470, y1: 560, x2: 470, y2: 700, th: 7 }]),
    dirts: [{ x: 340, y: 503, w: 120, h: 26 }],
    rings: [],
    bowls: [{ x: 380, y: 710, w: 120, c: col }],
    allowLost: 0, hole: { x: 480, y: 1052, w: 150 },
    ropes: [{ ax: 480, ay: 200, len: 230, bi: 2, ang0: -0.62 }],
    sol: { pins: [0], digs: [0], cut: 'same' }, trap: true
  };
  L.balls.push({ x: 480 + 230 * Math.sin(-0.62), y: 200 + 230 * Math.cos(-0.62), color: col });
  /* 摆弧底染色环只管吊绳球（销柱球进自己颜色的碗，无需染色） */
  L.rings.push({ x: 480, y: 430, r: 30, c: rcol });
  L.bowls.push({ x: 660, y: 980, w: 110, c: rcol });
  return L;
}
/* T13c 双柱+摆绳：两根销柱各归各碗，中央摆绳剪断甩进糖浆环染色的远碗 */
function bT13c(col, rcol) {
  var L = {
    balls: stack(240, 160, 2, col).concat(stack(480, 160, 2, col)),
    pins: [pinUnder(240, 76, 194), pinUnder(480, 76, 194)],
    segs: tubeSegs(200, 280, 130, 380).concat(tubeSegs(440, 520, 130, 380)),
    rings: [],
    bowls: [{ x: 240, y: 980, w: 110, c: col }, { x: 480, y: 980, w: 110, c: col }],
    allowLost: 0, hole: null,
    ropes: [{ ax: 360, ay: 200, len: 280, bi: 4, ang0: 0.62 }],
    sol: { pins: [0, 1], digs: [], cut: 'same' }
  };
  L.balls.push({ x: 360 + 280 * Math.sin(0.62), y: 200 + 280 * Math.cos(0.62), color: col });
  L.rings.push({ x: 360, y: 480, r: 30, c: rcol });
  L.bowls.push({ x: 640, y: 980, w: 170, c: rcol });
  return L;
}

/* ================================================================
   益智机关 2 期 builder（第 14-16 章）：诱饵陷阱 / 调色混合 / 顺序土桥
   ================================================================ */

/* T14 诱饵陷阱：主珠走主路进碗；旁边一根"看起来也能拔"的诱饵销
   吊着几颗诱饵珠在漏勺正上方——不碰它什么事都没有（诱饵珠不计入
   收纳目标），拔了它诱饵珠全进漏勺 = 立刻失败。
   rc：主路糖浆环（仅 base=W 时生效）。 */
function bT14(col, n, nd, rc) {
  var bot = 150 + (n - 1) * 34, dbot = 150 + (nd - 1) * 34;
  return {
    balls: stack(240, 150, n, col).concat(stack(540, 150, nd, col, true)),
    pins: [pinUnder(240, 76, bot), pinUnder(540, 76, dbot)],
    segs: tubeSegs(200, 280, 110, 480).concat(tubeSegs(500, 580, 110, 960)),
    rings: rc ? [{ x: 240, y: 600, r: 30, c: rc }] : [],
    bowls: [{ x: 240, y: 980, w: 150, c: (col === 'W' && rc) ? rc : col }],
    allowLost: 0, hole: { x: 490, y: 1052, w: 130 },
    sol: [0], trap: true
  };
}

/* T15 调色工坊：白球穿糖浆环染色；两环串联 = 双染（红+黄=橙）。
   碗色由混色表算出，solver 只验证可通关。 */
function bT15(n, r1, r2) {
  var bot = 150 + (n - 1) * 34;
  var rings = [{ x: 360, y: 700, r: 30, c: r1 }];
  if (r2) rings.push({ x: 360, y: 810, r: 30, c: r2 });
  var bowlC = r2 ? mixColor(r1, r2) : r1;
  return {
    balls: stack(360, 150, n, 'W'),
    pins: [pinUnder(360, 116, bot)],
    segs: tubeSegs(300, 420, 110, r2 ? 880 : 740),
    rings: rings,
    bowls: [{ x: 360, y: 980, w: 150, c: bowlC }],
    allowLost: 0, hole: null, sol: [0]
  };
}
/* T15x 双列判型：左列白球穿环染色进彩碗，右列白球直落必须保持白色进白碗 */
function bT15x(n1, r1, n2) {
  var b1 = 150 + (n1 - 1) * 34, b2 = 150 + (n2 - 1) * 34;
  return {
    balls: stack(240, 150, n1, 'W').concat(stack(480, 150, n2, 'W')),
    pins: [pinUnder(240, 116, b1), pinUnder(480, 116, b2)],
    segs: tubeSegs(200, 280, 110, 740).concat(tubeSegs(440, 520, 110, 740)),
    rings: [{ x: 240, y: 700, r: 30, c: r1 }],
    bowls: [{ x: 240, y: 980, w: 140, c: r1 }, { x: 480, y: 980, w: 140, c: 'W' }],
    allowLost: 0, hole: null, sol: [0, 1]
  };
}
/* T15y 诱饵+染色：主列白球穿环染色进彩碗；诱饵列的竖管也穿一只
   糖浆环再通漏勺——拔了诱饵销，染了色的珠照样全漏。 */
function bT15y(n, r1, rd) {
  var bot = 150 + (n - 1) * 34, dbot = 150 + 34;
  return {
    balls: stack(240, 150, n, 'W').concat(stack(540, 150, 2, 'W', true)),
    pins: [pinUnder(240, 116, bot), pinUnder(540, 76, dbot)],
    segs: tubeSegs(200, 280, 110, 740).concat(tubeSegs(500, 580, 110, 960)),
    rings: [{ x: 240, y: 700, r: 30, c: r1 }, { x: 540, y: 820, r: 30, c: rd }],
    bowls: [{ x: 240, y: 980, w: 150, c: r1 }],
    allowLost: 0, hole: { x: 490, y: 1052, w: 130 },
    sol: [0], trap: true
  };
}

/* T16 顺序双土桥：两块土桥两重身份——
   土桥1 盖住桥珠轨道的缺口：桥珠要趁它完整先滚过去进对面的碗；
   挖早了桥珠从缺口直落屏底（缺口正下方完全悬空，确定性惩罚）。
   土桥2 盖住吊珠竖管正下方的接台：吊珠（已在竖管里染色）要等挖开
   土桥2 才能落进自己的碗。
   正解：放桥珠 → 挖土1 → 放吊珠（坐上土桥2）→ 挖土2 → 收工。 */
function bT16(bridgeCol, rc, nB, nA) {
  nB = nB || 2; nA = nA || 2;
  var bBot = 150 + (nB - 1) * 34, aBot = 150 + (nA - 1) * 34;
  return {
    balls: stack(600, 150, nA, 'W').concat(stack(440, 150, nB, bridgeCol)),
    pins: [pinUnder(600, 76, aBot), pinUnder(440, 76, bBot)],
    segs: tubeSegs(560, 640, 110, 400)
      .concat(tubeSegs(400, 480, 110, 400))
      /* 桥珠：斜坡向左 → 平轨 → 土桥1 缺口(190-310) → 平轨 → 挡墙滑落进碗 */
      .concat([{ x1: 560, y1: 430, x2: 410, y2: 510, th: 8, rest: 0.05 }])
      .concat([{ x1: 310, y1: 510, x2: 410, y2: 510, th: 7 }])
      .concat([{ x1: 120, y1: 510, x2: 190, y2: 510, th: 7 }])
      /* 左端低弹性挡墙（下方悬空）：桥珠撞墙顺墙滑落进正下方的碗 */
      .concat([{ x1: 60, y1: 430, x2: 60, y2: 610, th: 7, rest: 0.05 }]),
    dirts: [{ x: 190, y: 503, w: 120, h: 26 }, { x: 560, y: 633, w: 120, h: 26 }],
    rings: [{ x: 600, y: 330, r: 30, c: rc }],
    bowls: [{ x: 600, y: 760, w: 140, c: rc }, { x: 100, y: 770, w: 140, c: bridgeCol }],
    allowLost: 0, hole: { x: 200, y: 1052, w: 130 },
    sol: { pins: [], digs: [], cut: null,
           seq: [{ pin: 1 }, { dig: 0 }, { pin: 0 }, { dig: 1 }] },
    trap: true
  };
}

/* withDecoy：给现有关卡接一根诱饵竖管（诱饵珠+诱饵销），
   诱饵珠落屏底即漏。诱饵销永远排在最后一位，sol 不含它。
   诱饵珠一旦进漏勺必须当场判负 → allowLost 清零。 */
function withDecoy(L, cx, n, col) {
  var dbot = 150 + (n - 1) * 34;
  L.balls = L.balls.concat(stack(cx, 150, n, col, true));
  L.pins = L.pins.concat([pinUnder(cx, 76, dbot)]);
  L.segs = L.segs.concat(tubeSegs(cx - 40, cx + 40, 110, 960));
  L.allowLost = 0;
  L.trap = true;
  return L;
}

/* --- 变换：镜像 / 换色（保可解性：只改标签与 x 对称位置） --- */
function mirrorL(L) {
  function M(x) { return SW - x; }
  var out = {
    balls: L.balls.map(function (b) { return { x: M(b.x), y: b.y, color: b.color, decoy: !!b.decoy }; }),
    pins: L.pins.map(function (p) {
      var c = Math.cos(p.ang), s = Math.sin(p.ang);
      return { x: SW - p.x - p.len * c, y: p.y + p.len * s, len: p.len, ang: -p.ang };
    }),
    segs: L.segs.map(function (s) { return { x1: M(s.x1), y1: s.y1, x2: M(s.x2), y2: s.y2, th: s.th, rest: s.rest, fric: s.fric }; }),
    rings: L.rings.map(function (r) { return { x: M(r.x), y: r.y, r: r.r, c: r.c }; }),
    bowls: L.bowls.map(function (b) { return { x: M(b.x), y: b.y, w: b.w, c: b.c }; }),
    allowLost: L.allowLost,
    hole: L.hole ? { x: M(L.hole.x + L.hole.w), y: L.hole.y, w: L.hole.w } : null,
    sol: Array.isArray(L.sol) ? L.sol.slice() : JSON.parse(JSON.stringify(L.sol)),
    trap: !!L.trap
  };
  if (L.ropes) out.ropes = L.ropes.map(function (r) { return { ax: M(r.ax), ay: r.ay, len: r.len, bi: r.bi, ang0: -(r.ang0 || 0.62) }; });
  if (L.dirts) out.dirts = L.dirts.map(function (d) { return { x: M(d.x + d.w), y: d.y, w: d.w, h: d.h }; });
  return out;
}
function recolorL(L, map) {
  function rc(c) { return map[c] || c; }
  var out = {
    balls: L.balls.map(function (b) { return { x: b.x, y: b.y, color: rc(b.color), decoy: !!b.decoy }; }),
    pins: L.pins.map(function (p) { return { x: p.x, y: p.y, len: p.len, ang: p.ang }; }),
    segs: L.segs.map(function (s) { return { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, th: s.th, rest: s.rest }; }),
    rings: L.rings.map(function (r) { return { x: r.x, y: r.y, r: r.r, c: rc(r.c) }; }),
    bowls: L.bowls.map(function (b) { return { x: b.x, y: b.y, w: b.w, c: rc(b.c) }; }),
    allowLost: L.allowLost, hole: L.hole,
    sol: Array.isArray(L.sol) ? L.sol.slice() : JSON.parse(JSON.stringify(L.sol)),
    trap: !!L.trap
  };
  if (L.ropes) out.ropes = JSON.parse(JSON.stringify(L.ropes));
  if (L.dirts) out.dirts = JSON.parse(JSON.stringify(L.dirts));
  return out;
}
function lvKey(L) {
  return JSON.stringify([L.balls, L.pins, L.segs, L.rings, L.bowls, L.hole, L.ropes || null, L.dirts || null]);
}

/* --- 92 个生成关（按章分布：难度随章递进） --- */
var GEN = (function () {
  var out = [];
  function add(L, mir, cm) {
    var l = L;
    if (cm) l = recolorL(l, cm);
    if (mir) l = mirrorL(l);
    out.push(l);
  }
  /* 第一章补位（9-10）：最简单的单销直落 */
  add(bT1(300, 2, 'W'));
  add(bT1(420, 2, 'P'));
  /* 第二章 11-20：单销进阶 + 双管 */
  add(bT1(300, 3, 'W'));
  add(bT1(420, 4, 'P'));
  add(bT1(300, 4, 'G'));
  add(bT1(420, 5, 'W'));
  add(bT2(260, 460, 2, 3, 'W', 'P'));
  add(bT2(260, 460, 3, 2, 'P', 'G'), true);
  add(bT2(290, 430, 3, 3, 'W', 'G'));
  add(bT2(290, 430, 2, 2, 'G', 'P'), true);
  add(bT1(300, 5, 'P'), true);
  add(bT2(260, 460, 3, 3, 'P', 'W'));
  add(bT2(290, 430, 2, 3, 'G', 'W'));
  /* 第三章 21-30：串销与糖浆环 */
  add(bT3('P', 2, 'W', 2, 'G'));
  add(bT3('W', 2, 'P', 2, 'G'));
  add(bT3('W', 3, 'P', 2, 'G'));
  add(bT3('P', 2, 'W', 3, 'P'));
  add(bT3('G', 2, 'W', 2, 'P'));
  add(bT3('W', 2, 'G', 3, 'P'));
  add(bT3('P', 3, 'G', 2, 'W'));
  add(bT3('W', 3, 'G', 3, 'G'));
  add(bT3('G', 3, 'P', 2, 'W'));
  add(bT3('P', 2, 'G', 2, 'W'));
  add(bT3('G', 2, 'W', 3, 'G'));
  /* 第四章 31-40：分珠楔（含糖浆环预染色变体） */
  add(bT4(5, null));
  add(bT4(6, null));
  add(bT4(5, null), false, { W: 'P' });
  add(bT4(6, null), false, { W: 'P' });
  add(bT4(5, null), false, { W: 'G' });
  add(bT4(6, null), false, { W: 'G' });
  add(bT4(5, 'P'));
  add(bT4(6, 'P'));
  add(bT4(5, 'G'));
  add(bT4(6, 'G'));
  /* 第五章 41-50：双管汇流 */
  add(bT5('W', 'P', 'G', 2));
  add(bT5('W', 'P', 'G', 3));
  add(bT5('W', 'G', 'P', 2));
  add(bT5('P', 'G', 'W', 2));
  add(bT5('P', 'G', 'W', 3));
  add(bT5('W', 'P', 'P', 2));
  add(bT5('W', 'G', 'G', 3));
  add(bT5('P', 'W', 'W', 3));
  add(bT5('G', 'P', 'P', 2));
  add(bT5('W', 'P', 'G', 2), true);
  add(bT5('P', 'W', 'G', 3));
  /* 第六章 51-60：斜跳板陷阱 */
  add(bT6('W', 5));
  add(bT6('W', 6));
  add(bT6('P', 5));
  add(bT6('P', 6));
  add(bT6('G', 5));
  add(bT6('G', 6));
  add(bT6('W', 6), true);
  add(bT6('P', 6), true);
  add(bT6('G', 6), true);
  add(bT6('P', 5), true);
  /* 第七章 61-70：三碗判型 */
  add(bT7(['W', 'P', 'W'], 'G', 2));
  add(bT7(['W', 'P', 'G'], null));
  add(bT7(['P', 'W', 'G'], null));
  add(bT7(['W', 'G', 'P'], 'G', 0));
  add(bT7(['P', 'W', 'W'], 'G', 1));
  add(bT7(['G', 'W', 'P'], 'P', 1));
  add(bT7(['W', 'W', 'G'], 'P', 0));
  add(bT7(['P', 'G', 'W'], null));
  add(bT7(['W', 'P', 'G'], null), true);
  add(bT7(['P', 'W', 'W'], 'G', 1), true);
  add(bT7(['W', 'G', 'W'], 'P', 1));
  /* 第八章 71-80：大合流与混合 */
  add(bT8('P', 4));
  add(bT8('G', 4));
  add(bT8('P', 3));
  add(bT8('G', 3));
  add(bT8(null, 3));
  add(bT8(null, 3), false, { W: 'P' });
  add(bT8(null, 3), false, { W: 'G' });
  add(bT8(null, 4), false, { W: 'P' });
  add(bT8(null, 4), false, { W: 'G' });
  add(bT7(['G', 'P', 'G'], 'P', 0, [3, 2, 2]));
  /* 第九章 81-90：三串连环（一管三销） */
  add(bT9(['W', 'P', 'G'], 'P'));
  add(bT9(['W', 'P', 'G'], 'G'));
  add(bT9(['P', 'G', 'W'], 'W'));
  add(bT9(['G', 'W', 'P'], 'G'));
  add(bT9(['W', 'W', 'P'], 'G'));
  add(bT9(['P', 'P', 'W'], 'W'));
  add(bT9(['G', 'G', 'W'], 'P'));
  add(bT9(['W', 'G', 'P'], 'W'));
  add(bT9(['P', 'W', 'G'], 'P'));
  add(bT9(['G', 'P', 'W'], 'G'));
  add(bT9(['P', 'G', 'W'], 'P'));
  /* 第十章 91-100：大师关（四碗并开 + 混合高难） */
  add(bT10(['W', 'P', 'G', 'W'], null));
  add(bT10(['P', 'W', 'G', 'P'], null));
  add(bT10(['W', 'P', 'G', 'W'], 'G', 2));
  add(bT10(['P', 'W', 'G', 'W'], 'P', 1));
  add(bT10(['W', 'G', 'P', 'G'], 'W', 0));
  add(bT9(['G', 'P', 'W'], 'W'));
  add(bT9(['W', 'P', 'W'], 'G'));
  add(bT7(['G', 'P', 'W'], null, 0, [3, 2, 3]));
  add(bT3('G', 3, 'P', 3, 'W'));
  add(bT5('W', 'G', 'P', 3), true);
  add(bT10(['G', 'W', 'P', 'G'], 'W', 1));
  return out;
})();

/* 合成 100 关：手作在前、生成在后，按键去重保序 */
(function () {
  var seen = {};
  for (var i = 0; i < LEVELS.length; i++) seen[lvKey(LEVELS[i])] = true;
  for (var j = 0; j < GEN.length && LEVELS.length < 100; j++) {
    if (!seen[lvKey(GEN[j])]) { seen[lvKey(GEN[j])] = true; LEVELS.push(GEN[j]); }
  }
})();

/* ================================================================
   益智扩容 30 关（第 11-13 章）：摆绳剪断 / 掘土引流 / 混合机关
   形状全新不与百关撞车，直接追加；可解性全部过无头 solver。
   ================================================================ */
var NEW30 = (function () {
  var out = [];
  function add(L, mir, cm) {
    var l = L;
    if (cm) l = recolorL(l, cm);
    if (mir) l = mirrorL(l);
    out.push(l);
  }
  /* 第十一章 101-110：摆绳飞渡（时机谜题） */
  add(bT11(280, 280, 'W'));
  add(bT11(280, 280, 'P'));
  add(bT11(280, 280, 'G'));
  add(bT11(280, 280, 'W'), true);
  add(bT11(280, 280, 'P'), true);
  add(bT11(240, 260, 'W', 'G'));
  add(bT11(240, 260, 'W', 'P'));
  add(bT11d(260, 'W'));
  add(bT11d(280, 'P'));
  add(bT11(300, 340, 'G'));
  /* 第十二章 111-120：掘土引流（改道谜题，错序惩罚） */
  add(bT12('W', 4));
  add(bT12('P', 4));
  add(bT12('G', 4));
  add(bT12('W', 5), true);
  add(bT12('P', 4), true);
  add(bT12('W', 4, 'G'));
  add(bT12('P', 4, 'W'));
  add(bT12('G', 5, 'W'));
  add(bT12('W', 3));
  add(bT12('G', 3, 'P'));
  /* 第十三章 121-130：混合机关（拔销 × 摆绳 × 掘土） */
  add(bT13a('W', 'G'));
  add(bT13a('W', 'G'), true);
  add(bT13a('P', 'W'));
  add(bT13a('G', 'P'), true);
  add(bT13b('W', 'G'));
  add(bT13b('P', 'G'));
  add(bT13b('W', 'G'), true);
  add(bT13c('W', 'G'));
  add(bT13c('P', 'W'));
  add(bT13c('G', 'P'), true);
  return out;
})();
for (var ni = 0; ni < NEW30.length; ni++) LEVELS.push(NEW30[ni]);

/* ================================================================
   益智 2 期 30 关（第 14-16 章）：诱饵陷阱 / 调色混合 / 顺序机关
   诱饵珠不计入收纳目标；染色走 MIX 表；顺序关用 seq 剧本。
   ================================================================ */
var NEW30B = (function () {
  var out = [];
  function add(L, mir) {
    out.push(mir ? mirrorL(L) : L);
  }
  /* 第十四章 131-140：诱饵陷阱（看着能拔、拔了全漏） */
  add(bT14('W', 3, 2));
  add(bT14('P', 3, 2));
  add(bT14('G', 4, 2));
  add(bT14('W', 4, 3), true);
  add(bT14('W', 3, 2, 'G'));
  add(bT14('W', 3, 2, 'P'), true);
  add(bT14('G', 3, 3));
  add(bT14('W', 5, 2));
  add(bT14('W', 4, 2, 'G'), true);
  add(bT14('P', 4, 3));
  /* 第十五章 141-150：调色工坊（红+黄=橙，双染与判型） */
  add(bT15(2, 'R'));
  add(bT15(2, 'Y'));
  add(bT15(3, 'G'));
  add(bT15(2, 'P'));
  add(bT15(3, 'R', 'Y'));
  add(bT15(4, 'R', 'Y'));
  add(bT15x(2, 'R', 2));
  add(bT15y(2, 'R', 'G'));
  add(bT15(4, 'Y', 'R'));
  add(bT15x(3, 'Y', 2), true);
  /* 第十六章 151-160：混合大师（顺序土桥 / 诱饵组合 / 多机关联动） */
  add(bT16('P', 'R', 2, 2));
  add(bT16('P', 'R', 2, 2), true);
  add(bT16('G', 'Y', 3, 2));
  add(bT16('P', 'Y', 2, 3), true);
  add(withDecoy(bT12('W', 4), 100, 2, 'W'));
  add(withDecoy(bT6('W', 5), 100, 2, 'W'));
  add(withDecoy(bT15(3, 'R', 'Y'), 620, 2, 'W'));
  add(bT15y(3, 'Y', 'P'));
  add(bT9(['W', 'W', 'W'], 'R'));
  add(withDecoy(bT15(4, 'R', 'Y'), 620, 2, 'W'));
  return out;
})();
for (var ni2 = 0; ni2 < NEW30B.length; ni2++) LEVELS.push(NEW30B[ni2]);

/* ---------- 状态 ---------- */
var st = {
  phase: 'home',            // home | playing | win | fail
  lv: 0,
  balls: [], pins: [], segs: [], rings: [], bowls: [], posts: [],
  ropes: [], dirts: [],
  allowLost: 0, hole: null,
  collected: 0, lost: 0, total: 0,
  combo: 0, comboT: 0,
  pops: [],                 // 飘字 {x,y,t,txt,col}
  hint: 0,                  // 首次提示脉冲
  pulledAny: false,
  stars: load('stars', {}),
  unlock: load('unlock', 1),
  muted: load('mute', false),
  hoverPin: -1
};

function pinEnds(p) {
  var c = Math.cos(p.ang), s = Math.sin(p.ang);
  return { x1: p.x, y1: p.y, x2: p.x + p.len * c, y2: p.y + p.len * s };
}

function loadLevel(i) {
  var L = LEVELS[i];
  st.lv = i;
  st.balls = L.balls.map(function (b, k) {
    return { x: b.x, y: b.y, vx: 0, vy: 0, r: BR, c: b.color, dead: false, contact: false, id: k, ropeR: null, decoy: !!b.decoy, dyeHit: null };
  });
  st.ropes = (L.ropes || []).map(function (r) {
    return { ax: r.ax, ay: r.ay, len: r.len, bi: r.bi, ang: r.ang0 == null ? 0.62 : r.ang0, w: 0, cut: false };
  });
  st.ropes.forEach(function (r, ri) {
    var b = st.balls[r.bi];
    b.ropeR = ri;
    b.x = r.ax + r.len * Math.sin(r.ang);
    b.y = r.ay + r.len * Math.cos(r.ang);
  });
  st.dirts = (L.dirts || []).map(function (d) { return { x: d.x, y: d.y, w: d.w, h: d.h, dug: false, anim: 0 }; });
  st.pins = L.pins.map(function (p) { return { x: p.x, y: p.y, len: p.len, ang: p.ang, pulled: false, anim: 0 }; });
  st.segs = L.segs.map(function (s) { return { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, th: s.th, rest: s.rest, fric: s.fric }; });
  st.rings = L.rings.map(function (r) { return { x: r.x, y: r.y, r: r.r, c: r.c }; });
  st.bowls = L.bowls.map(function (b) { return { x: b.x, y: b.y, w: b.w, c: b.c, glow: 0 }; });
  st.posts = [];   /* 碗沿柱仅作视觉，不参与碰撞（柱顶是完美平衡点，会卡珠） */
  st.allowLost = L.allowLost;
  st.hole = L.hole || null;
  st.collected = 0; st.lost = 0; st.combo = 0; st.comboT = 0;
  st.total = 0;
  for (var ti = 0; ti < st.balls.length; ti++) if (!st.balls[ti].decoy) st.total++;
  st.pops = []; st.pulledAny = false; st.hoverPin = -1;
  st.phase = 'playing';
  /* 静默沉降：压实珠堆（首帧前完成，玩家看不见），此后 noop 恒 0 */
  for (var si = 0; si < 60; si++) step(DT);
  st.collected = 0; st.lost = 0; st.combo = 0; st.comboT = 0;
  st.pops = [];
  syncHUD();
  hideAll();
  show('ovGame');
  /* 新机关首见提示 */
  if (st.lv === 100 && !loadLevel._h1) { loadLevel._h1 = 1; toast('看准摆动方向，点绳子一刀剪断！'); }
  if (st.lv === 110 && !loadLevel._h2) { loadLevel._h2 = 1; toast('先点土块挖开缺口，再拔销放汤圆'); }
  if (st.lv === 130 && !loadLevel._h3) { loadLevel._h3 = 1; toast('有的销子是诱饵——不碰它没事，拔了它珠子全进漏勺！'); }
  if (st.lv === 140 && !loadLevel._h4) { loadLevel._h4 = 1; toast('白汤圆穿糖浆环会染色：红+黄=橙！'); }
  if (st.lv === 150 && !loadLevel._h5) { loadLevel._h5 = 1; toast('桥上的珠先过，挖开缺口再放吊着的珠——顺序就是答案'); }
}

/* ---------- 物理 ---------- */
/* fric：坡面摩擦系数（每接触步乘一次）——让球以可控终端速度滑下坡，
   并且落坡瞬间完全无弹性吸收（不朝坡上反冲）。rest/fric 都缺省时走默认弹性。 */
function collideCapsule(b, x1, y1, x2, y2, th, rest, fric) {
  var R = rest == null ? REST : rest;
  var dx = x2 - x1, dy = y2 - y1;
  var len2 = dx * dx + dy * dy || 1;
  var t = ((b.x - x1) * dx + (b.y - y1) * dy) / len2;
  var tt = t;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  var px = x1 + dx * t, py = y1 + dy * t;
  var nx = b.x - px, ny = b.y - py;
  var d = Math.sqrt(nx * nx + ny * ny) || 0.0001;
  var rr = b.r + th;
  if (d >= rr) return false;
  nx /= d; ny /= d;
  var pen = rr - d;
  if (pen > 6) pen = 6;
  b.x += nx * pen; b.y += ny * pen;
  var vn = b.vx * nx + b.vy * ny;
  if (vn < 0) {
    if (fric != null) {
      b.vx -= vn * nx; b.vy -= vn * ny;      // 坡面：完全吸收法向
    } else if (vn < -90) {
      b.vx -= (1 + R) * vn * nx; b.vy -= (1 + R) * vn * ny;
    } else {
      b.vx -= vn * nx; b.vy -= vn * ny;      // 小法向速度直接吸收
    }
    /* 尖端平衡破解：球停在胶囊端点圆帽顶部时，给它一个确定性侧向力让它滚下去
       （完美对称场景下楔尖/柱顶是平衡点，静止整定会把它稳住 → 卡关） */
    if ((tt <= 0 || tt >= 1) && ny < -0.5 && Math.abs(vn) < 60) {
      b.vx += (Math.abs(b.x - px) < 0.5 ? (b.id % 2 ? 2.4 : -2.4) : (b.x > px ? 2.4 : -2.4));
    }
  }
  if (fric != null && vn < 0) { b.vx *= fric; b.vy *= fric; }   // 仅压入坡面时摩擦（擦边滑过不磨速度）
  /* 斜面接触标记：静态整定豁免（否则球在缓坡上被"冻住"爬不动） */
  if (ny < -0.4 && Math.abs(nx) > 0.22) b.slope = true;
  b.contact = true;
  return true;
}

function collideCircle(b, cx, cy, r) {
  var nx = b.x - cx, ny = b.y - cy;
  var d = Math.sqrt(nx * nx + ny * ny) || 0.0001;
  var rr = b.r + r;
  if (d >= rr) return false;
  nx /= d; ny /= d;
  var pen = Math.min(rr - d, 6);
  b.x += nx * pen; b.y += ny * pen;
  var vn = b.vx * nx + b.vy * ny;
  if (vn < 0) {
    if (vn < -90) { b.vx -= (1 + REST) * vn * nx; b.vy -= (1 + REST) * vn * ny; }
    else { b.vx -= vn * nx; b.vy -= vn * ny; }
  }
  b.contact = true;
  return true;
}

/* 软土矩形碰撞：近弹性（撞上就贴着走）+ 切向摩擦（土面滚得慢） */
function collideDirt(b, d) {
  var cx = Math.max(d.x, Math.min(b.x, d.x + d.w));
  var cy = Math.max(d.y, Math.min(b.y, d.y + d.h));
  var dx = b.x - cx, dy = b.y - cy;
  var d2 = dx * dx + dy * dy;
  var nx, ny, pen;
  if (d2 > b.r * b.r) return;
  if (d2 > 0.0001) {
    var dist = Math.sqrt(d2);
    nx = dx / dist; ny = dy / dist;
    pen = b.r - dist;
  } else {
    /* 球心陷入矩形内：沿最小穿透轴推出 */
    var l = b.x - d.x, r2 = d.x + d.w - b.x, t = b.y - d.y, bo = d.y + d.h - b.y;
    var m = Math.min(l, r2, t, bo);
    if (m === t) { nx = 0; ny = -1; pen = t + b.r; }
    else if (m === bo) { nx = 0; ny = 1; pen = bo + b.r; }
    else if (m === l) { nx = -1; ny = 0; pen = l + b.r; }
    else { nx = 1; ny = 0; pen = r2 + b.r; }
  }
  if (pen > 6) pen = 6;
  b.x += nx * pen; b.y += ny * pen;
  var vn = b.vx * nx + b.vy * ny;
  if (vn < 0) {
    if (vn < -90) { b.vx -= 1.06 * vn * nx; b.vy -= 1.06 * vn * ny; }
    else { b.vx -= vn * nx; b.vy -= vn * ny; }
    b.vx *= 0.999;   // 极轻摩擦：只蹭速度不拦路（强摩擦会让球停死在桥中间）
  }
  /* 土面豁免静态整定：球在土桥上永不停止（否则错序球停死桥中间=软锁） */
  b.slope = true;
  b.contact = true;
}

function step(dt) {
  if (st.phase !== 'playing') return;
  var i, j, k, b;

  for (i = 0; i < st.balls.length; i++) {
    b = st.balls[i];
    if (b.dead) continue;
    b.contact = false;
    if (b.ropeR != null) {
      /* 吊绳球：单摆积分（无阻尼，摆动永续、周期固定可学习） */
      var rp = st.ropes[b.ropeR];
      rp.w += -(G / rp.len) * Math.sin(rp.ang) * dt;
      rp.ang += rp.w * dt;
      b.x = rp.ax + rp.len * Math.sin(rp.ang);
      b.y = rp.ay + rp.len * Math.cos(rp.ang);
      b.vx = rp.len * Math.cos(rp.ang) * rp.w;
      b.vy = -rp.len * Math.sin(rp.ang) * rp.w;
      continue;
    }
    b.vy += G * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
  }

  for (k = 0; k < 2; k++) {
    for (i = 0; i < st.balls.length; i++) {
    b = st.balls[i];
    if (b.dead) continue;
    if (b.ropeR != null) continue;   // 吊绳球不参与碰撞
    b.slope = false;
    /* 侧墙 */
      if (b.x - b.r < 0) { b.x = b.r; if (b.vx < 0) b.vx = -b.vx * REST; b.contact = true; }
      if (b.x + b.r > SW) { b.x = SW - b.r; if (b.vx > 0) b.vx = -b.vx * REST; b.contact = true; }
      for (j = 0; j < st.segs.length; j++) {
        var s = st.segs[j];
        collideCapsule(b, s.x1, s.y1, s.x2, s.y2, s.th, s.rest, s.fric);
      }
      for (j = 0; j < st.pins.length; j++) {
        var p = st.pins[j];
        if (p.pulled) continue;
        var e = pinEnds(p);
        collideCapsule(b, e.x1, e.y1, e.x2, e.y2, PIN_TH);
      }
      /* 软土：可挖矩形块 */
      for (j = 0; j < st.dirts.length; j++) {
        var dd = st.dirts[j];
        if (!dd.dug) collideDirt(b, dd);
      }
      for (j = 0; j < st.posts.length; j++) collideCircle(b, st.posts[j].x, st.posts[j].y, st.posts[j].r);
    }
    /* 球间 */
    for (i = 0; i < st.balls.length; i++) {
      var a = st.balls[i];
      if (a.dead) continue;
      for (j = i + 1; j < st.balls.length; j++) {
        var c = st.balls[j];
        if (c.dead) continue;
        if (a.ropeR != null || c.ropeR != null) continue;   // 吊绳球不参与球间碰撞
        var nx = c.x - a.x, ny = c.y - a.y;
        var d = Math.sqrt(nx * nx + ny * ny) || 0.0001;
        var rr = a.r + c.r;
        if (d < rr) {
          nx /= d; ny /= d;
          var pen = Math.min(rr - d, 6);
          a.x -= nx * pen / 2; a.y -= ny * pen / 2;
          c.x += nx * pen / 2; c.y += ny * pen / 2;
          var rvx = c.vx - a.vx, rvy = c.vy - a.vy;
          var vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            var imp = vn < -90 ? -(1 + 0.15) * vn / 2 : -vn / 2;
            a.vx -= imp * nx; a.vy -= imp * ny;
            c.vx += imp * nx; c.vy += imp * ny;
          }
          a.contact = true; c.contact = true;
        }
      }
    }
  }

  /* 静止整定：接触时压微小抖动（斜面上豁免——坡上球要能滚起来） */
  for (i = 0; i < st.balls.length; i++) {
    b = st.balls[i];
    if (b.dead) continue;
    if (b.slope) continue;
    if (b.contact && Math.abs(b.vx) < 9 && Math.abs(b.vy) < 9) { b.vx *= 0.6; b.vy *= 0.6; }
    if (b.contact && Math.abs(b.vx) < 0.7) b.vx = 0;
  }

  /* 糖浆环染色（走 MIX 调色表；每颗球对每只环只染一次，
     否则球在环区内滞留会被默认覆盖色反复改写，比如 R→O→Y） */
  for (i = 0; i < st.balls.length; i++) {
    b = st.balls[i];
    if (b.dead) continue;
    for (j = 0; j < st.rings.length; j++) {
      var rg = st.rings[j];
      var ddx = b.x - rg.x, ddy = b.y - rg.y;
      if (ddx * ddx + ddy * ddy < rg.r * rg.r) {
        if (!b.dyeHit) b.dyeHit = {};
        if (!b.dyeHit[j]) {
          b.dyeHit[j] = true;
          var mc = mixColor(b.c, rg.c);
          if (mc && mc !== b.c) {
            b.c = mc;
            pop(b.x, b.y - 26, '染色!', COLORS[mc].fill, 0.8);
            sfxTint();
          }
        }
      }
    }
  }

  /* 碗口收集 / 弹出 */
  for (i = 0; i < st.balls.length; i++) {
    b = st.balls[i];
    if (b.dead) continue;
    if (b.ropeR != null) continue;     // 吊着的球不进碗
    if (b.vy < -50) continue;
    for (j = 0; j < st.bowls.length; j++) {
      var bw = st.bowls[j];
      if (b.y > bw.y - 4 && b.y < bw.y + 42 && Math.abs(b.x - bw.x) < bw.w / 2 - 6) {
        if (!b.decoy && b.c === bw.c) {
          b.dead = true;
          st.collected++;
          st.comboT = 1.2;
          st.combo++;
          bw.glow = 1;
          pop(bw.x, bw.y - 30, '+' + (10 * st.combo), COLORS[bw.c].fill, 1);
          sfxCollect(st.combo);
        } else {
          /* 诱饵珠不属于任何碗；颜色不对的珠弹出判定区 */
          b.vy = -400;
          b.vx = (b.x < bw.x ? -1 : 1) * 260;   // 大横速弹出判定区，别在碗口无限弹跳
          pop(b.x, b.y - 30, b.decoy ? '诱饵珠…' : '颜色不对', '#c0605a', 0.9);
          sfxWrong();
        }
        break;
      }
    }
  }

  /* 漏珠 */
  for (i = 0; i < st.balls.length; i++) {
    b = st.balls[i];
    if (!b.dead && b.ropeR == null && b.y > SH + 40) {
      b.dead = true;
      st.lost++;
      pop(st.hole ? st.hole.x + st.hole.w / 2 : SW / 2, SH - 60, '掉了…', '#a08a6a', 0.9);
      sfxLost();
    }
  }

  /* 连击窗 */
  if (st.comboT > 0) { st.comboT -= dt; if (st.comboT <= 0) st.combo = 0; }

  /* 销动画 */
  for (j = 0; j < st.pins.length; j++) {
    if (st.pins[j].pulled && st.pins[j].anim < 1) st.pins[j].anim = Math.min(1, st.pins[j].anim + dt * 4);
  }
  /* 软土挖开消散 */
  for (j = 0; j < st.dirts.length; j++) {
    if (st.dirts[j].dug && st.dirts[j].anim < 1) st.dirts[j].anim = Math.min(1, st.dirts[j].anim + dt * 2.5);
  }
  for (j = 0; j < st.bowls.length; j++) {
    if (st.bowls[j].glow > 0) st.bowls[j].glow = Math.max(0, st.bowls[j].glow - dt * 2);
  }
  for (j = st.pops.length - 1; j >= 0; j--) {
    var pp = st.pops[j];
    pp.t -= dt; pp.y -= 34 * dt;
    if (pp.t <= 0) st.pops.splice(j, 1);
  }

  syncHUD();

  /* 终局判定：超容忍额度立刻判负（诱饵珠进漏勺当场失败） */
  if (st.lost > st.allowLost) { failLevel(); return; }
  var done = 0;
  for (i = 0; i < st.balls.length; i++) if (!st.balls[i].decoy && st.balls[i].dead) done++;
  if (done === st.total) {
    winLevel();
  }
}

function pop(x, y, txt, col, life) { st.pops.push({ x: x, y: y, txt: txt, col: col, t: life, T: life }); }

/* ---------- 终局 ---------- */
function starCount() {
  if (st.lost === 0) return 3;
  if (st.lost <= Math.ceil(st.allowLost / 2)) return 2;
  return 1;
}
function winLevel() {
  st.phase = 'win';
  var n = st.lv + 1, s = starCount();
  if ((st.stars[n] || 0) < s) { st.stars[n] = s; save('stars', st.stars); }
  if (st.unlock < Math.min(n + 1, LEVELS.length)) { st.unlock = Math.min(n + 1, LEVELS.length); save('unlock', st.unlock); }
  showEnd(true, s);
  sfxWin();
}
function failLevel() {
  st.phase = 'fail';
  showEnd(false, 0);
  sfxFail();
}

/* ---------- 交互 ---------- */
function toWorld(cx, cy) {
  var v = view;
  return { x: (cx - v.ox) / v.s, y: (cy - v.oy) / v.s };
}
function pinDist(p, wx, wy) {
  var e = pinEnds(p);
  var dx = e.x2 - e.x1, dy = e.y2 - e.y1;
  var len2 = dx * dx + dy * dy || 1;
  var t = ((wx - e.x1) * dx + (wy - e.y1) * dy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  var px = e.x1 + dx * t, py = e.y1 + dy * t;
  var ddx = wx - px, ddy = wy - py;
  return Math.sqrt(ddx * ddx + ddy * ddy);
}
function pointerDown(cx, cy) {
  ensureAudio();
  if (st.phase !== 'playing') return;
  var w = toWorld(cx, cy);
  var best = -1, bd = 30;
  for (var i = 0; i < st.pins.length; i++) {
    if (st.pins[i].pulled) continue;
    var d = pinDist(st.pins[i], w.x, w.y);
    if (d < bd) { bd = d; best = i; }
  }
  if (best >= 0) { pullPin(best); return; }
  /* 软土挖掘 */
  for (i = 0; i < st.dirts.length; i++) {
    var dd = st.dirts[i];
    if (dd.dug) continue;
    if (w.x > dd.x - 16 && w.x < dd.x + dd.w + 16 && w.y > dd.y - 16 && w.y < dd.y + dd.h + 16) { digDirt(i); return; }
  }
  /* 摆绳剪断：点到绳身或绳球 */
  for (i = 0; i < st.ropes.length; i++) {
    var rp = st.ropes[i];
    if (rp.cut) continue;
    var bb = st.balls[rp.bi];
    var dseg = segDist(w.x, w.y, rp.ax, rp.ay, bb.x, bb.y);
    var dbd = Math.sqrt((w.x - bb.x) * (w.x - bb.x) + (w.y - bb.y) * (w.y - bb.y));
    if (dseg < 26 || dbd < bb.r + 12) { cutRope(i); return; }
  }
}
function segDist(px, py, x1, y1, x2, y2) {
  var dx = x2 - x1, dy = y2 - y1;
  var len2 = dx * dx + dy * dy || 1;
  var t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  var qx = x1 + dx * t - px, qy = y1 + dy * t - py;
  return Math.sqrt(qx * qx + qy * qy);
}
function digDirt(i) {
  var d = st.dirts[i];
  if (!d || d.dug) return;
  d.dug = true;
  st.pulledAny = true;
  sfxDig();
  pop(d.x + d.w / 2, d.y - 12, '挖开！', '#8a6a48', 0.8);
}
function cutRope(i) {
  var r = st.ropes[i];
  if (!r || r.cut) return;
  r.cut = true;
  st.balls[r.bi].ropeR = null;
  st.pulledAny = true;
  sfxCut();
  pop(st.balls[r.bi].x, st.balls[r.bi].y - 26, '剪断！', '#8a5a34', 0.8);
}
function cutAllRopes() { for (var i = 0; i < st.ropes.length; i++) cutRope(i); }
function pointerMove(cx, cy) {
  if (st.phase !== 'playing') { st.hoverPin = -1; return; }
  var w = toWorld(cx, cy);
  st.hoverPin = -1;
  for (var i = 0; i < st.pins.length; i++) {
    if (!st.pins[i].pulled && pinDist(st.pins[i], w.x, w.y) < 30) { st.hoverPin = i; break; }
  }
}
function pullPin(i) {
  var p = st.pins[i];
  if (!p || p.pulled) return;
  p.pulled = true;
  st.pulledAny = true;
  sfxPull();
}

/* ---------- 音效 ---------- */
var AC = null;
function ensureAudio() {
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  }
  if (AC && AC.state === 'suspended') AC.resume();
}
function tone(f, dur, type, vol, delay) {
  if (st.muted || !AC) return;
  var t0 = AC.currentTime + (delay || 0);
  var o = AC.createOscillator(), g = AC.createGain();
  o.type = type || 'triangle'; o.frequency.value = f;
  g.gain.setValueAtTime(vol || 0.18, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(AC.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
var PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
function sfxCollect(combo) { tone(PENTA[Math.min(combo - 1, PENTA.length - 1)], 0.32, 'triangle', 0.2); tone(PENTA[Math.min(combo - 1, PENTA.length - 1)] * 2, 0.18, 'sine', 0.08, 0.02); }
function sfxPull() { tone(180, 0.1, 'square', 0.1); tone(120, 0.14, 'triangle', 0.14, 0.02); }
function sfxDig() { tone(140, 0.1, 'square', 0.1); tone(95, 0.16, 'triangle', 0.12, 0.04); tone(70, 0.2, 'triangle', 0.08, 0.09); }
function sfxCut() { tone(880, 0.06, 'square', 0.12); tone(1320, 0.1, 'sine', 0.1, 0.03); }
function sfxWrong() { tone(200, 0.12, 'square', 0.1); tone(150, 0.16, 'triangle', 0.12, 0.05); }
function sfxLost() { tone(320, 0.18, 'triangle', 0.1); tone(240, 0.22, 'triangle', 0.1, 0.1); }
function sfxTint() { tone(660, 0.12, 'sine', 0.1); }
function sfxWin() { [0, 1, 2, 3].forEach(function (i) { tone(PENTA[i + 1], 0.25, 'triangle', 0.16, i * 0.09); }); }
function sfxFail() { tone(300, 0.2, 'triangle', 0.12); tone(220, 0.28, 'triangle', 0.12, 0.12); }

/* ---------- 渲染 ---------- */
var cv = document.getElementById('cv');
var ctx = cv.getContext('2d');
var view = { s: 1, ox: 0, oy: 0, w: 0, h: 0 };
var time = 0;

function resize() {
  var dpr = Math.min(window.devicePixelRatio || 1, 2.6);
  var w = window.innerWidth, h = window.innerHeight;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  var s = Math.min(w / SW, h / SH);
  view.s = s;
  view.ox = (w - SW * s) / 2;
  view.oy = (h - SH * s) / 2;
  view.w = w; view.h = h; view.dpr = dpr;
}
window.addEventListener('resize', resize);

function draw() {
  var W = view.w, H = view.h, dpr = view.dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  /* 后厨底色 */
  var bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#f3e2c3');
  bg.addColorStop(0.62, '#ecd4a8');
  bg.addColorStop(1, '#dfc290');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  /* 墙面格纹 */
  ctx.globalAlpha = 0.05;
  ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 1;
  var gy = (time * 0) + 0;
  for (var yy = 40; yy < H; yy += 64) { ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(view.ox, view.oy);
  ctx.scale(view.s, view.s);

  /* 舞台区域木纹台面 */
  var tg = ctx.createLinearGradient(0, 0, 0, SH);
  tg.addColorStop(0, 'rgba(255,248,232,0.5)');
  tg.addColorStop(1, 'rgba(214,178,122,0.35)');
  ctx.fillStyle = tg;
  ctx.fillRect(0, 0, SW, SH);
  /* 台面木板缝 */
  ctx.globalAlpha = 0.10;
  ctx.strokeStyle = '#6b4a2c'; ctx.lineWidth = 2;
  for (yy = 200; yy < SH; yy += 150) { ctx.beginPath(); ctx.moveTo(30, yy); ctx.lineTo(SW - 30, yy); ctx.stroke(); }
  ctx.globalAlpha = 1;

  /* 下水黑洞（漏珠区） */
  if (st.hole) {
    ctx.fillStyle = 'rgba(70,50,34,0.85)';
    roundRect(st.hole.x, st.hole.y, st.hole.w, 26, 13);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,220,0.5)';
    ctx.font = '700 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('漏勺口', st.hole.x + st.hole.w / 2, st.hole.y + 50);
  }

  /* 蒸汽 */
  drawSteam();

  /* 墙/轨 */
  for (var i = 0; i < st.segs.length; i++) {
    var s = st.segs[i];
    drawRail(s.x1, s.y1, s.x2, s.y2, s.th, '#9a6b3f');
  }

  /* 软土块 */
  for (i = 0; i < st.dirts.length; i++) drawDirt(st.dirts[i]);

  /* 糖浆环 */
  for (i = 0; i < st.rings.length; i++) {
    var rg = st.rings[i];
    var col = COLORS[rg.c].fill;
    ctx.strokeStyle = col; ctx.lineWidth = 9; ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 3; ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r + 8, 0.3, 2.2); ctx.stroke();
    ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r + 8, 3.4, 5.3); ctx.stroke();
    /* 滴挂 */
    ctx.globalAlpha = 0.85; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(rg.x - rg.r * 0.5, rg.y + rg.r - 2);
    ctx.quadraticCurveTo(rg.x - rg.r * 0.5, rg.y + rg.r + 10, rg.x - rg.r * 0.5, rg.y + rg.r + 14 + Math.sin(time * 2) * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = col;
    ctx.font = '800 14px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('糖浆', rg.x, rg.y - rg.r - 10);
  }

  /* 碗 */
  for (i = 0; i < st.bowls.length; i++) drawBowl(st.bowls[i]);

  /* 木销 */
  for (i = 0; i < st.pins.length; i++) drawPin(st.pins[i], i);

  /* 摆绳（画在球下面） */
  for (i = 0; i < st.ropes.length; i++) drawRope(st.ropes[i]);

  /* 汤圆 */
  for (i = 0; i < st.balls.length; i++) {
    var b = st.balls[i];
    if (!b.dead) drawBall(b);
  }

  /* 飘字 */
  for (i = 0; i < st.pops.length; i++) {
    var pp = st.pops[i];
    ctx.globalAlpha = Math.min(1, pp.t / pp.T * 1.6);
    ctx.fillStyle = pp.col;
    ctx.font = '900 ' + (pp.T > 0.95 ? 22 : 18) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(255,250,238,0.9)'; ctx.lineWidth = 4;
    ctx.strokeText(pp.txt, pp.x, pp.y);
    ctx.fillText(pp.txt, pp.x, pp.y);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawRail(x1, y1, x2, y2, th, col) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(90,60,32,0.5)'; ctx.lineWidth = th * 2 + 3;
  ctx.beginPath(); ctx.moveTo(x1, y1 + 2); ctx.lineTo(x2, y2 + 2); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = th * 2;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,238,210,0.55)'; ctx.lineWidth = th * 0.7;
  ctx.beginPath(); ctx.moveTo(x1, y1 - th * 0.35); ctx.lineTo(x2, y2 - th * 0.35); ctx.stroke();
}

function drawPin(p, idx) {
  var e = pinEnds(p);
  var off = p.anim * 90;               // 拔出滑移
  var c = Math.cos(p.ang), s = Math.sin(p.ang);
  var x1 = e.x1 + c * off, y1 = e.y1 + s * off;
  var x2 = e.x2 + c * off, y2 = e.y2 + s * off;
  var hot = (idx === st.hoverPin && !p.pulled);
  var pulse = (!st.pulledAny && !p.pulled && st.lv === 0) ? 0.5 + 0.5 * Math.sin(time * 4) : 0;
  if (p.anim >= 1) return;
  ctx.globalAlpha = 1 - p.anim * 0.55;
  drawRail(x1, y1, x2, y2, PIN_TH, hot ? '#c98a4b' : '#a5714a');
  /* 握柄圆头 */
  ctx.fillStyle = hot ? '#d99a55' : '#b57e4d';
  ctx.beginPath(); ctx.arc(x1, y1, PIN_TH + 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,238,210,0.6)';
  ctx.beginPath(); ctx.arc(x1 - 2, y1 - 2, PIN_TH * 0.5, 0, Math.PI * 2); ctx.fill();
  if (pulse > 0) {
    ctx.strokeStyle = 'rgba(224,90,78,' + (0.35 + pulse * 0.3) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x1, y1, PIN_TH + 10 + pulse * 6, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/* 软土块：棕土圆角砖 + 确定性土粒，挖开时抖动消散 */
function drawDirt(d) {
  if (d.dug && d.anim >= 1) return;
  var a = d.dug ? 1 - d.anim : 1;
  var shake = d.dug ? Math.sin(d.anim * 40) * 3 * (1 - d.anim) : 0;
  ctx.globalAlpha = a;
  var g = ctx.createLinearGradient(0, d.y, 0, d.y + d.h);
  g.addColorStop(0, '#a97e52'); g.addColorStop(1, '#86603e');
  ctx.fillStyle = g;
  roundRect(d.x, d.y + shake, d.w, d.h, 9); ctx.fill();
  ctx.strokeStyle = '#6e4c2e'; ctx.lineWidth = 2;
  roundRect(d.x, d.y + shake, d.w, d.h, 9); ctx.stroke();
  ctx.fillStyle = '#755233';
  for (var i = 0; i < 6; i++) {
    var fx = d.x + 7 + ((i * 37 + Math.round(d.x)) % Math.max(1, d.w - 14));
    var fy = d.y + 6 + shake + ((i * 53 + Math.round(d.y)) % Math.max(1, d.h - 12));
    ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  if (!d.dug) {
    ctx.fillStyle = 'rgba(80,52,30,0.85)';
    ctx.font = '800 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('挖', d.x + d.w / 2, d.y + d.h / 2 + 5);
  }
  ctx.globalAlpha = 1;
}

/* 摆绳：麻绳 + 木钩锚点 */
function drawRope(r) {
  if (r.cut) return;
  var b = st.balls[r.bi];
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#7c4f2c'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(r.ax, r.ay); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,236,205,0.45)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(r.ax, r.ay); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.fillStyle = '#8a5a34';
  ctx.beginPath(); ctx.arc(r.ax, r.ay, 10, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5f3d20'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#e8d3ae';
  ctx.beginPath(); ctx.arc(r.ax, r.ay, 3.5, 0, Math.PI * 2); ctx.fill();
}

function drawBall(b) {
  var c = COLORS[b.c];
  var g = ctx.createRadialGradient(b.x - 5, b.y - 6, 3, b.x, b.y, b.r + 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.4, c.fill);
  g.addColorStop(1, c.sh);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = c.line; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.6;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(b.x - 5, b.y - 7, 4.5, 3, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawBowl(bw) {
  var w = bw.w, h = w * 0.58;
  var x = bw.x, y = bw.y;
  var col = COLORS[bw.c].fill;
  var glow = bw.glow;
  /* 碗影 */
  ctx.fillStyle = 'rgba(90,60,32,0.18)';
  ctx.beginPath(); ctx.ellipse(x, y + 8, w * 0.52, 9, 0, 0, Math.PI * 2); ctx.fill();
  /* 碗身 */
  var g = ctx.createLinearGradient(x, y - 6, x, y + h);
  g.addColorStop(0, '#fffdf6');
  g.addColorStop(1, '#e8dabf');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.quadraticCurveTo(x - w * 0.42, y + h * 0.9, x - w * 0.2, y + h);
  ctx.lineTo(x + w * 0.2, y + h);
  ctx.quadraticCurveTo(x + w * 0.42, y + h * 0.9, x + w / 2, y);
  ctx.closePath(); ctx.fill();
  /* 青花沿 */
  ctx.strokeStyle = '#3f5e9e'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(x, y, w / 2, 7, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 2; ctx.globalAlpha = 0.8;
  ctx.beginPath(); ctx.ellipse(x, y + 4, w * 0.4, 5, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 1;
  /* 归属色点 */
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(x, y + h * 0.5, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,32,0.4)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y + h * 0.5, 8, 0, Math.PI * 2); ctx.stroke();
  /* 收集辉光 */
  if (glow > 0) {
    ctx.strokeStyle = 'rgba(240,194,90,' + glow * 0.7 + ')';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(x, y, w / 2 + 8 + glow * 6, 10, 0, 0, Math.PI * 2); ctx.stroke();
  }
  /* 碗沿柱 */
  ctx.fillStyle = '#fffdf6';
  ctx.strokeStyle = '#3f5e9e'; ctx.lineWidth = 2;
  [[x - w / 2, y], [x + w / 2, y]].forEach(function (pt) {
    ctx.beginPath(); ctx.arc(pt[0], pt[1], POST_R, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  });
}

var steam = [];
for (var si = 0; si < 6; si++) steam.push({ x: 120 + si * 100 + (si % 2) * 30, y: 60 + (si % 3) * 40, ph: si * 1.7 });
function drawSteam() {
  ctx.globalAlpha = 0.10;
  ctx.fillStyle = '#ffffff';
  for (var i = 0; i < steam.length; i++) {
    var s = steam[i];
    var t = time * 0.35 + s.ph;
    var fx = s.x + Math.sin(t) * 22;
    var fy = ((s.y - t * 26) % (SH * 0.5) + SH * 0.5) % (SH * 0.5);
    var r = 14 + Math.sin(t * 1.3) * 5;
    ctx.beginPath(); ctx.arc(fx, fy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ---------- HUD / 遮罩 ---------- */
function $(id) { return document.getElementById(id); }
function show(id) { var el = $(id); if (el) el.classList.add('on'); }
function hide(id) { var el = $(id); if (el) el.classList.remove('on'); }
function hideAll() { ['ovHome', 'ovEnd'].forEach(hide); }

function syncHUD() {
  $('lvNum').textContent = '第 ' + (st.lv + 1) + ' 关';
  var left = 0;
  for (var i = 0; i < st.balls.length; i++) if (!st.balls[i].dead) left++;
  $('ballCnt').textContent = '碗里 ' + st.collected + ' / ' + st.total;
  $('lostCnt').textContent = '漏 ' + st.lost + ' / ' + (st.allowLost + 1) + ' 容忍';
}

function toast(txt) {
  var t = $('toast');
  t.textContent = txt;
  t.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { t.classList.remove('on'); }, 1600);
}

function showEnd(win, stars) {
  var ov = $('ovEnd');
  $('endTitle').textContent = win ? (stars === 3 ? '满碗三星！' : '开饭！') : '有汤圆摔丢了…';
  var starHtml = '';
  for (var i = 0; i < 3; i++) starHtml += '<span class="star' + (i < stars ? ' lit' : '') + '">★</span>';
  if (!win) starHtml = '<div class="failMsg">漏了 ' + st.lost + ' 颗，超过容忍额度。没关系，销子还在原位，再来一次。</div>';
  $('endStars').innerHTML = starHtml;
  $('btnNext').style.display = (win && st.lv + 1 < LEVELS.length) ? '' : 'none';
  $('btnAgain').textContent = win ? '再玩这关' : '再来一次';
  $('btnHome2').style.display = '';
  setTimeout(function () { show('ovEnd'); }, win ? 700 : 400);
}

function renderHome() {
  var grid = $('lvGrid');
  grid.innerHTML = '';
  var total = LEVELS.length;
  var pages = Math.ceil(total / LV_PER);
  if (lvPage >= pages) lvPage = pages - 1;
  var totalStars = 0;
  for (var k = 1; k <= total; k++) totalStars += (st.stars[k] || 0);
  $('totalStars').textContent = '★ ' + totalStars + ' / ' + total * 3;
  $('chLabel').textContent = '第 ' + (lvPage + 1) + ' 章 · ' + (lvPage * LV_PER + 1) + '-' + Math.min(total, (lvPage + 1) * LV_PER) + ' 关';
  $('chPrev').style.visibility = lvPage > 0 ? 'visible' : 'hidden';
  $('chNext').style.visibility = lvPage < pages - 1 ? 'visible' : 'hidden';
  var from = lvPage * LV_PER + 1, to = Math.min(total, from + LV_PER - 1);
  for (var i = from; i <= to; i++) {
    var b = document.createElement('button');
    b.className = 'lvBtn' + (i <= st.unlock ? '' : ' lock');
    var s = st.stars[i] || 0;
    var ss = '';
    for (var j = 0; j < 3; j++) ss += '<span class="s' + (j < s ? ' lit' : '') + '">★</span>';
    b.innerHTML = '<b>' + (i <= st.unlock ? i : '🔒') + '</b>' + ss;
    if (i <= st.unlock) b.addEventListener('click', function (lv) {
      return function () { ensureAudio(); loadLevel(lv - 1); };
    }(i));
    grid.appendChild(b);
  }
}

var lvPage = 0, LV_PER = 20;      /* 关卡页：每章 20 关，共 5 章 */

function goHome() {
  st.phase = 'home';
  hideAll();
  show('ovHome');
  renderHome();
}

/* ---------- 主循环 ---------- */
var last = 0, acc = 0;
function frame(ts) {
  var dt = Math.min(0.05, (ts - last) / 1000 || 0);
  last = ts;
  time += dt;
  if (st.phase === 'playing') {
    acc += dt;
    var n = 0;
    while (acc >= DT && n < 6) { step(DT); acc -= DT; n++; }
    if (acc > DT) acc = 0;
  } else {
    acc = 0;
    /* 飘字继续飘 */
    for (var j = st.pops.length - 1; j >= 0; j--) {
      var pp = st.pops[j];
      pp.t -= dt; pp.y -= 34 * dt;
      if (pp.t <= 0) st.pops.splice(j, 1);
    }
  }
  draw();
  requestAnimationFrame(frame);
}

/* ---------- 事件绑定 ---------- */
cv.addEventListener('pointerdown', function (e) { pointerDown(e.clientX, e.clientY); });
cv.addEventListener('pointermove', function (e) { pointerMove(e.clientX, e.clientY); });
$('btnHome').addEventListener('click', goHome);
$('btnRetry').addEventListener('click', function () { ensureAudio(); loadLevel(st.lv); });
$('btnMute').addEventListener('click', function () {
  st.muted = !st.muted;
  save('mute', st.muted);
  $('btnMute').classList.toggle('off', st.muted);
  if (window.BGM) BGM.setMuted(st.muted);
});
$('btnHome2').addEventListener('click', goHome);
$('btnAgain').addEventListener('click', function () { hide('ovEnd'); loadLevel(st.lv); });
$('btnNext').addEventListener('click', function () {
  hide('ovEnd');
  if (st.lv + 1 < LEVELS.length) loadLevel(st.lv + 1);
  else goHome();
});
$('ovHome').addEventListener('click', function () { ensureAudio(); }, { once: true });
$('chPrev').addEventListener('click', function () { if (lvPage > 0) { lvPage--; renderHome(); } });
$('chNext').addEventListener('click', function () { lvPage++; renderHome(); });

/* ---------- 自动演示（?auto=1 截图用） ---------- */
function autoRun() {
  document.documentElement.classList.add('autoshot');
  var lv = 7;                       // L8 大合流：双管+汇流+糖浆环+分珠楔双碗，最有戏
  function play() {
    loadLevel(lv);
    LEVELS[lv].sol.forEach(function (pi, i) {
      /* 截图工具 virtual-time 下 rAF 几乎不跑帧——拔销后在定时器里同步推物理，
         保证缩略图截到汤圆半空的动态画面 */
      setTimeout(function () { pullPin(pi); window.__TP.step(50); }, 600 + i * 900);
    });
    setTimeout(function () {
      if (st.phase === 'win' || st.phase === 'fail') play();   // 循环演示
    }, 3600);
  }
  play();
}

/* ---------- 调试接口 ---------- */
/* 归一化解法：数组 sol → {pins, digs, cut:null}；对象 sol 原样 */
function normSol(L) {
  if (Array.isArray(L.sol)) return { pins: L.sol, digs: [], cut: null };
  return L.sol;
}
/* 按解法剧本跑一关：挖土(90步间隔)→拔销(420步间隔)→t=cutStep 时剪绳；
   有 seq 剧本的顺序关按 seq 逐条执行（每步 420 步间隔给足球滚完的时间） */
function runSol(lv, cutStep) {
  loadLevel(lv);
  var s = normSol(LEVELS[lv]);
  var acts = [];
  if (s.seq) {
    s.seq.forEach(function (a, i) {
      acts.push({ t: 300 + i * 420, fn: (a.pin != null) ? function () { pullPin(a.pin); } : function () { digDirt(a.dig); } });
    });
  } else {
    (s.digs || []).forEach(function (di, i) { acts.push({ t: 90 + i * 90, fn: function () { digDirt(di); } }); });
    (s.pins || []).forEach(function (pi, i) { acts.push({ t: 420 + i * 420, fn: function () { pullPin(pi); } }); });
  }
  var maxT = 420 + (s.pins || []).length * 420 + 1100;
  if (s.seq) maxT = 300 + s.seq.length * 420 + 1300;
  if (cutStep != null) maxT = Math.max(maxT, cutStep + 1100);
  var ai = 0;
  for (var t = 0; t <= maxT; t++) {
    while (ai < acts.length && acts[ai].t === t) { acts[ai].fn(); ai++; }
    if (cutStep != null && t === cutStep) cutAllRopes();
    step(DT);
    if (st.phase !== 'playing') break;
  }
  return { collected: st.collected, lost: st.lost, total: st.total, phase: st.phase, pass: st.phase === 'win' };
}
/* 摆绳关：暴力扫剪断时机（确定性物理，搜到即真解），结果缓存。
   三档步长细化：粗扫 8 步 → 没解再 4 → 再 2，防窄时机窗漏解。 */
function searchCut(lv) {
  var L = LEVELS[lv];
  if (L._cutT != null) return L._cutT;
  for (var g = 0; g < 3; g++) {
    var st2 = 8 >> g;
    for (var t = 140; t <= 1500; t += st2) {
      if (runSol(lv, t).pass) { L._cutT = t; return t; }
    }
  }
  return null;
}

window.__TP = {
  st: st,
  LEVELS: LEVELS,
  load: loadLevel,
  pull: pullPin,
  dig: digDirt,
  cutAll: cutAllRopes,
  step: function (n) { for (var i = 0; i < n; i++) step(DT); },
  solve: function (lv) {
    var L = LEVELS[lv];
    if (L.ropes && L.ropes.length) {
      var t = searchCut(lv);
      if (t == null) return { collected: 0, lost: 0, total: st.total, phase: 'fail', pass: false, noSol: true };
      return runSol(lv, t);
    }
    return runSol(lv, null);
  },
  noopCheck: function (lv) {
    loadLevel(lv);
    var hasRope = !!(LEVELS[lv].ropes && LEVELS[lv].ropes.length);
    var before = st.balls.map(function (b) { return { x: b.x, y: b.y }; });
    this.step(600);
    /* 不操作 = 一颗都不能进碗 / 漏掉（摆绳关挂着摆是正常静止态） */
    for (var i = 0; i < st.balls.length; i++) if (st.balls[i].dead) return false;
    if (hasRope) return true;
    var maxD = 0;
    for (i = 0; i < before.length; i++) {
      var dx = Math.abs(st.balls[i].x - before[i].x), dy = Math.abs(st.balls[i].y - before[i].y);
      if (dx > maxD) maxD = dx;
      if (dy > maxD) maxD = dy;
    }
    return maxD < 1 ? true : maxD;   // 5 秒内位移 <1px 视为静止（noop 恒 0）
  }
};

/* ---------- 启动 ---------- */
resize();
$('btnMute').classList.toggle('off', st.muted);
if (window.BGM) BGM.setMuted(st.muted);
goHome();
var q = location.search.indexOf('auto=1') >= 0;
if (q) autoRun();
requestAnimationFrame(frame);
if (!q) {
  setTimeout(function () {
    if (st.phase === 'home') toast('点击木销拔出来，让汤圆滚进该去的碗');
  }, 800);
}

})();
