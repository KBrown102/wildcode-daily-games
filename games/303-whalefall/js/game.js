/* 303 鲸落 · 一鲸落万物生 — 纯逻辑层（零 DOM / 零 Canvas，Node 里可冒烟）
 *
 * 一具鲸尸从海面沉向深渊，这一路要沉几十年。沿途四个深度带里漂着各自的幼体，
 * 它们被沉降的扰流挡在外面 —— 只有你安静下来（悬停），它们才敢靠近、附着、住下。
 *
 * 核心：calm = 平静度，由下沉速度决定。悬停 → calm≈1，幼体追你、充能；
 *       自然下沉 → calm=0，幼体不动、充能归零。「一扫而过不算」不是数值巧合，是机制定义。
 * 唯一资源：余息（breath）。悬停与横移花掉它，自然下沉慢慢还回来。
 * 你的一生只有 WH 这么长 —— 悬停预算就是「你能养活多少生命」的预算。
 */
(function (g) {
  'use strict';

  var K = {
    W: 520, H: 720,               // 逻辑视口
    CAM_ANCHOR: 248,              // 鲸在屏幕上的 y

    HALF_L: 68,                   // 鲸体半长（刻意小于海宽的一半：够不着的地方必须自己横移过去）
    BODY_H: 40,
    X_MIN: 110, X_MAX: 410,

    V_SINK: 108,                  // 自然下沉
    V_HOLD: 8,                    // 悬停
    V_TIRED: 138,                 // 力竭硬沉
    SMOOTH: 0.34,                 // 下沉速度平滑时间常数

    B_MAX: 100,
    HOLD_COST: 10,
    SIDE_COST: 5,
    REGEN: 4.6,
    TIRED_OUT: 22,

    V_SIDE: 96,
    SIDE_COST: 0,                 // 横移不扣余息
    SIDE_SINK: 14,                // 横移的代价是「侧身沉得更快」→ 平静度下降、充能变慢，且更快掠过这一带
    // 深海横流：随深度变向（一个深度带大约一个方向），长期净位移 0，但会把你从幼体身上推开
    CURRENT_AMP: 14, CURRENT_K: 0.0085, CURRENT_K2: 0.021, CURRENT_A2: 6,

    R_ATTACH: 58,                 // 幼体到「最近的空节点」的距离阈值
    GROW: 0.62,                   // 充能速率（乘 calm 乘 对位精度）
    NEAR_PEN: 0.75,               // 对位越偏充得越慢：rate *= 1 - NEAR_PEN*(d/R) → 边缘只有 25%
    DECAY: 0.30,
    SEEK: 48, SEEK_R: 60,         // 幼体只在很近时才敢靠过来，其余靠你自己横移对位

    CL_EDGE: 28,                  // 簇离海域左右边缘的距离（越小 = 簇越靠边 = 越逼你横移）

    TOPPAD: 300, BOTPAD: 210,     // 可栖带上下留白
    FLOOR_OFF: 46,                // 落底时鲸心距海底

    RARE_VAL: 60,
    BAND_VAL: [14, 22, 30, 38],   // 越深的住客越值钱
    DIV_PT: 30,                   // 每个带都有住客的多样性分
    CLEAR_PT: 120,

    MAXDT: 0.05
  };

  var BAND_NAME = ['清道夫', '食骨者', '硫泉', '骨礁'];
  // 每带住客名（真实鲸落演替物种，落到节点时显示 —— 顺手教一点生态）
  var CREATURE = [
    ['盲鳗', '睡鲨', '深海蟹', '端足类'],
    ['食骨虫', '多毛虫', '铠甲虾', '海蜘蛛'],
    ['深海贻贝', '巨型管虫', '深海蛤', '硫菌席'],
    ['玻璃海绵', '海葵', '深海珊瑚', '海百合']
  ];

  var LEVELS = [
    { name: '一 · 沉',    wh: 1700, bands: 2, per: 5, nn: 12, b0: 100, target: 4, rare: 0, stars: [140, 200, 250] },
    { name: '二 · 盲鳗',  wh: 1900, bands: 2, per: 6, nn: 14, b0: 100, target: 5, rare: 1, stars: [200, 290, 380] },
    { name: '三 · 食骨',  wh: 2100, bands: 3, per: 5, nn: 16, b0: 100, target: 6, rare: 1, stars: [250, 360, 460] },
    { name: '四 · 硫泉',  wh: 2300, bands: 3, per: 6, nn: 17, b0: 100, target: 7, rare: 1, stars: [260, 380, 490] },
    { name: '五 · 骨礁',  wh: 2450, bands: 4, per: 5, nn: 18, b0: 98,  target: 8, rare: 1, stars: [260, 380, 490] },
    { name: '六 · 长夜',  wh: 2600, bands: 4, per: 6, nn: 19, b0: 94,  target: 9, rare: 1, stars: [290, 420, 540] },
    { name: '七 · 深渊',  wh: 2750, bands: 4, per: 7, nn: 20, b0: 90,  target: 11, rare: 1, stars: [290, 410, 530] },
    { name: '八 · 万物生', wh: 2900, bands: 4, per: 8, nn: 22, b0: 86, target: 12, rare: 1, stars: [300, 430, 550] }
  ];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  // 节点局部坐标：沿脊椎分上下两行交错，避免密到看不清
  function nodeLocal(i, nn) {
    var row = i % 2, k = Math.floor(i / 2);
    var per = Math.ceil(nn / 2), m = Math.max(1, per - 1);
    var t = m <= 0 ? 0.5 : k / m;
    return {
      x: -K.HALF_L + 6 + t * (2 * K.HALF_L - 12),
      y: (row ? 8 : -8) - 5 * Math.sin(t * Math.PI)
    };
  }

  // ---------- 关卡生成（可解性：幼体聚成簇，一簇一次悬停可吃下） ----------
  function genLevel(idx, seed) {
    var L = LEVELS[idx];
    var rnd = mulberry32((seed >>> 0) * 7919 + idx * 131 + 17);
    var TOP = K.TOPPAD, BOT = L.wh - K.BOTPAD;
    var bandH = (BOT - TOP) / L.bands;
    var larvae = [];
    var id = 0;

    for (var b = 0; b < L.bands; b++) {
      var bTop = TOP + b * bandH, bBot = TOP + (b + 1) * bandH;
      var names = CREATURE[b];
      var n = L.per;
      // 恒分 2 簇，左右各一 —— 中间绝不放簇（放在中间等于白送给不操作的玩家）
      // 簇内 y 收得很紧 → 一次悬停能并行吃下一整簇
      var nCl = 2;
      var made = 0;
      for (var c = 0; c < nCl && made < n; c++) {
        // 簇尽量推到两侧：中间的位置鲸自己就够得着，两侧才逼你横移
        var cx = nCl <= 1 ? (K.X_MIN + K.X_MAX) / 2
          : K.X_MIN + K.CL_EDGE + (K.X_MAX - K.X_MIN - 2 * K.CL_EDGE) * (c / (nCl - 1)) + (rnd() - 0.5) * 34;
        var cy = bTop + bandH * (0.24 + 0.52 * rnd());
        var cnt = Math.min(n - made, Math.max(2, Math.round(n / nCl)));
        for (var k = 0; k < cnt; k++) {
          larvae.push({
            id: id++, band: b, rare: 0,
            x: clamp(cx + (rnd() - 0.5) * 56, K.X_MIN - 24, K.X_MAX + 24),
            y: clamp(cy + (rnd() - 0.5) * 22, bTop + 24, bBot - 24),
            x0: 0, charge: 0, on: -1, name: names[(id + b) % names.length], ph: rnd() * 6.28
          });
          made++;
        }
      }
      // 稀客：带正中、远离所有簇的那一侧
      if (L.rare) {
        larvae.push({
          id: id++, band: b, rare: 1,
          x: (rnd() < 0.5 ? K.X_MIN + 16 : K.X_MAX - 16),
          y: bTop + bandH * 0.5,
          x0: 0, charge: 0, on: -1, name: names[0] + '·稀', ph: rnd() * 6.28
        });
      }
    }
    larvae.forEach(function (l) { l.x0 = l.x; });
    return {
      idx: idx, name: L.name, wh: L.wh, bands: L.bands, nn: L.nn, b0: L.b0, target: L.target,
      stars: L.stars.slice(), bandTop: TOP, bandBot: BOT, bandH: bandH,
      larvae: larvae, total: larvae.length
    };
  }

  function create(idx, seed) {
    var lv = genLevel(idx, seed);
    var nodes = [];
    for (var i = 0; i < lv.nn; i++) { var p = nodeLocal(i, lv.nn); nodes.push({ lx: p.x, ly: p.y, who: -1 }); }
    return {
      lv: lv, idx: idx, seed: seed,
      wx: (K.X_MIN + K.X_MAX) / 2, wy: 120,
      vs: K.V_SINK, breath: lv.b0, tired: false,
      camY: 0, t: 0, over: false, win: false, landed: false,
      nodes: nodes, larvae: lv.larvae.map(function (l) {
        return { id: l.id, band: l.band, rare: l.rare, x: l.x, y: l.y, x0: l.x, charge: 0, on: -1, name: l.name, ph: l.ph };
      }),
      attached: 0, bandCnt: [0, 0, 0, 0], rareCnt: 0,
      ev: [], finalScore: 0,
      holdT: 0, sideT: 0
    };
  }

  // 平静度：1 = 完全静止（悬停），0 = 全速下沉。幼体只在平静时靠近与充能。
  function calmOf(vs) {
    return clamp(1 - (vs - K.V_HOLD) / (K.V_SINK - K.V_HOLD), 0, 1);
  }

  function nearestEmpty(st, lx, ly) {
    var best = -1, bd = 1e9;
    for (var i = 0; i < st.nodes.length; i++) {
      var n = st.nodes[i];
      if (n.who >= 0) continue;
      var dx = st.wx + n.lx - lx, dy = st.wy + n.ly - ly;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < bd) { bd = d; best = i; }
    }
    return best < 0 ? null : { i: best, d: bd };
  }

  function update(st, dt, inp) {
    inp = inp || {};
    if (!(dt > 0)) dt = 0;
    if (dt > K.MAXDT) dt = K.MAXDT;
    if (st.over) return st;
    st.t += dt;

    var L = st.lv;
    var hold = !!inp.hold && !st.tired && st.breath > 0;
    var side = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (st.tired) side = 0;

    // ---- 余息 ----
    var sp = 0;
    if (hold) sp += K.HOLD_COST;
    if (side !== 0 && !st.tired && st.breath > 0) sp += K.SIDE_COST;
    if (sp > 0) {
      st.breath -= sp * dt;
      if (hold) st.holdT += dt;
      if (side !== 0) st.sideT += dt;
      if (st.breath <= 0) {
        st.breath = 0;
        if (!st.tired) { st.tired = true; st.ev.push({ t: 'tired' }); }
      }
    } else {
      st.breath = Math.min(K.B_MAX, st.breath + K.REGEN * dt);
      if (st.tired && st.breath >= K.TIRED_OUT) st.tired = false;
    }

    // ---- 下沉速度（横移 = 侧身 → 沉得更快，平静度下降、充能变慢） ----
    var tgt = st.tired ? K.V_TIRED : (hold ? K.V_HOLD : K.V_SINK);
    if (side !== 0 && !st.tired) tgt += K.SIDE_SINK;
    var a = 1 - Math.exp(-dt / K.SMOOTH);
    st.vs += (tgt - st.vs) * a;
    st.wy += st.vs * dt;

    // ---- 横向：洋流（净位移 0，但会持续把你推离幼体）+ 玩家横移 ----
    var cur = Math.sin(st.wy * K.CURRENT_K + st.seed * 0.7) * K.CURRENT_AMP
            + Math.sin(st.wy * K.CURRENT_K2 + st.seed * 1.9) * K.CURRENT_A2;
    st.cur = cur;
    st.wx += cur * dt;
    st.wx += side * K.V_SIDE * dt;
    st.wx = clamp(st.wx, K.X_MIN, K.X_MAX);

    // ---- 相机 ----
    st.camY = clamp(st.wy - K.CAM_ANCHOR, 0, Math.max(0, L.wh - K.H));
    if (st.ev.length > 40) st.ev.splice(0, st.ev.length - 40);

    // ---- 幼体 ----
    var calm = calmOf(st.vs);
    for (var i = 0; i < st.larvae.length; i++) {
      var l = st.larvae[i];
      if (l.on >= 0) continue;
      // 只在平静时朝鲸横向游（沉降扰流会把它挡在外面）
      var dxw = st.wx - l.x;
      if (calm > 0.02 && Math.abs(dxw) < K.SEEK_R) {
        var s = Math.sign(dxw) * Math.min(Math.abs(dxw), K.SEEK * calm * dt);
        l.x += s;
      }
      var ne = nearestEmpty(st, l.x, l.y);
      if (ne && ne.d < K.R_ATTACH && calm > 0) {
        // 对位精度：正对着充得快，偏在边缘只有 1/4 速 —— 横移不是「够得着」，是「省余息」
        var prec = 1 - K.NEAR_PEN * (ne.d / K.R_ATTACH);
        l.charge += K.GROW * calm * prec * dt;
        if (l.charge >= 1) {
          l.charge = 1; l.on = ne.i;
          st.nodes[ne.i].who = l.id;
          st.attached++;
          st.bandCnt[l.band]++;
          if (l.rare) st.rareCnt++;
          st.ev.push({ t: 'attach', band: l.band, rare: l.rare, name: l.name, id: l.id });
        }
      } else if (l.charge > 0) {
        l.charge = Math.max(0, l.charge - K.DECAY * dt);
      }
    }

    // ---- 落底 ----
    var floorY = L.wh - K.FLOOR_OFF;
    if (st.wy >= floorY) {
      st.wy = floorY; st.landed = true;
      st.win = st.attached >= L.target;
      st.finalScore = score(st);
      st.over = true;
      st.ev.push({ t: 'land', win: st.win });
    }
    return st;
  }

  function score(st) {
    if (st.over) return st.finalScore;
    var s = 0;
    for (var i = 0; i < st.larvae.length; i++) {
      var l = st.larvae[i];
      if (l.on < 0) continue;
      s += l.rare ? K.RARE_VAL : K.BAND_VAL[l.band];
    }
    for (var b = 0; b < st.lv.bands; b++) if (st.bandCnt[b] > 0) s += K.DIV_PT;
    if (st.attached >= st.lv.target) s += K.CLEAR_PT;
    return Math.round(s);
  }

  var API = {
    K: K, LEVELS: LEVELS, BAND_NAME: BAND_NAME, CREATURE: CREATURE,
    mulberry32: mulberry32, clamp: clamp, nodeLocal: nodeLocal,
    genLevel: genLevel, create: create, update: update, score: score,
    calmOf: calmOf, nearestEmpty: nearestEmpty
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  g.SC303 = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
