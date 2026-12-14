/* 304-breathpool · game.js
 * 《同息 · 一池灯》—— 纯逻辑层，零 DOM 零 Canvas，可被 Node 直接 require 做冒烟。
 * 核心：池中的灯各自以固有周期「呼吸」；玩家在池面择点发一圈波，
 *      波以有限速度扩散，抵达某盏灯的那一瞬，若灯正向上走（同相）→ 加能，反之 → 消能。
 *      于是「在哪拍」= 编排抵达时刻，「何时拍」= 对齐相位。唯一资源 = 息（呼吸）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SC304 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 900, H = 600;

  var K = {
    W: W, H: H,
    WAVE_C: 232,      // 波速 px/s
    WAVE_W: 30,       // 波环视觉宽度
    R_MAX: 430,       // 波的最大射程——一圈波只影响局部
    R_RAMP: 170,      // 波「成形」的距离：贴着发波点几乎推不动，走一段才有势
    AMP_NEAR: 0.18,   // d=0 处的力度
    AMP_FAR: 0.38,    // d=R_MAX 处的力度
    GAIN: 0.54,       // 一次完美同相的最大增益
    E_MIN: -0.45,     // 能量下限（反相会扣分）
    COOL: 0.032,      // 灯芯变凉：能量指数衰减 /s（堵死「乱拍也能攒满」的棘轮）
    QI_COST: 26,      // 发一波耗息
    QI_REGEN: 6.2,    // 息回复 /s  → 强制呼吸节奏（≈5.2s 一波）
    SEND_CD: 0.22,
    BOB_A: 7,         // 灯随相位上下浮动的幅度
    SEG: 180,         // 遮挡角度分段（2°/段）
    LAMP_R: 15,
    MARGIN_X: 84,
    MARGIN_Y: 98,
    LAMP_GAP: 96,
    PENTA: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26]
  };

  var LEVELS = [
    { name: '初息', n: 4,  pads: 0, pmin: 4.4, pmax: 5.2, qi: 100, time: 108, line: '你只有一口气。慢一点——池子也在呼吸。' },
    { name: '双灯', n: 5,  pads: 1, pmin: 4.2, pmax: 5.5, qi: 100, time: 120, line: '灯的快慢不一样，一次只能应一盏。' },
    { name: '隔叶', n: 6,  pads: 2, pmin: 4.0, pmax: 5.8, qi: 96,  time: 132, line: '荷叶挡住了波。换个地方拍。' },
    { name: '反相', n: 6,  pads: 3, pmin: 3.8, pmax: 6.0, qi: 92,  time: 142, line: '同一圈波，帮了一盏，就压了另一盏。' },
    { name: '三叠', n: 7,  pads: 3, pmin: 3.6, pmax: 6.2, qi: 88,  time: 154, line: '先应哪一盏，是有代价的。' },
    { name: '慢板', n: 8,  pads: 4, pmin: 3.4, pmax: 6.4, qi: 86,  time: 166, line: '快的灯等不得，慢的灯急不来。' },
    { name: '深息', n: 9,  pads: 5, pmin: 3.2, pmax: 6.6, qi: 82,  time: 178, line: '息不够了。每一口都要花在点上。' },
    { name: '满池', n: 10, pads: 5, pmin: 3.0, pmax: 7.0, qi: 78,  time: 192, line: '满池的灯，没有一盏踩着同一个节拍。' }
  ];


  // 三星阈值 = 通关地板分（n×100+260）+ 变量分（息/时/效率，上限 580）的 8%/30%/48%
  // 由 _stars304.cjs 对 max(mid,strong) 实测分布校验：strong 中位数各关均稳过 3★
  var STARS = LEVELS.map(function (L) {
    var base = L.n * 100 + 260;
    return [base + 45, base + 174, base + 278];
  });

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 力度曲线：近处弱（波还没成形）→ R_RAMP 处最强 → 远处线性衰减
  function ampAt(d) {
    if (d >= K.R_MAX) return 0;
    if (d <= K.R_RAMP) return K.AMP_NEAR + (1 - K.AMP_NEAR) * (d / K.R_RAMP);
    var u = (d - K.R_RAMP) / (K.R_MAX - K.R_RAMP);
    return 1 - (1 - K.AMP_FAR) * u;
  }

  function phaseAt(l, t) {
    var p = (t / l.T + l.ph0) % 1;
    if (p < 0) p += 1;
    return p;
  }
  function cosv(l, t) { return Math.cos(2 * Math.PI * phaseAt(l, t)); }

  function occluded(st, sx, sy, tx, ty, stopD) {
    var dx = tx - sx, dy = ty - sy;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1e-6) return false;
    var ux = dx / d, uy = dy / d;
    var lim = (stopD === undefined) ? d : stopD;
    for (var i = 0; i < st.pads.length; i++) {
      var p = st.pads[i];
      var px = p.x - sx, py = p.y - sy;
      var t = px * ux + py * uy;
      if (t <= 0 || t >= lim) continue;
      var perp = Math.abs(px * (-uy) + py * ux);
      if (perp < p.r) return true;
    }
    return false;
  }

  function buildMask(st, sx, sy) {
    var mask = new Uint8Array(K.SEG);
    for (var k = 0; k < K.SEG; k++) {
      var a = k * 2 * Math.PI / K.SEG;
      var ux = Math.cos(a), uy = Math.sin(a);
      for (var i = 0; i < st.pads.length; i++) {
        var p = st.pads[i];
        var px = p.x - sx, py = p.y - sy;
        var t = px * ux + py * uy;
        if (t <= 0) continue;
        var perp = Math.abs(px * (-uy) + py * ux);
        if (perp < p.r) { mask[k] = 1; break; }
      }
    }
    return mask;
  }

  // ---------- 关卡生成 ----------
  function genLevel(idx, seed) {
    var L = LEVELS[idx];
    var rnd = mulberry32(seed * 7919 + idx * 131 + 17);
    var lamps = [], pads = [];
    var tries = 0;
    while (lamps.length < L.n && tries < 8000) {
      tries++;
      var x = K.MARGIN_X + rnd() * (W - 2 * K.MARGIN_X);
      var y = K.MARGIN_Y + rnd() * (H - K.MARGIN_Y - 82);
      var ok = true;
      for (var i = 0; i < lamps.length; i++) {
        var dx = lamps[i].x - x, dy = lamps[i].y - y;
        if (dx * dx + dy * dy < K.LAMP_GAP * K.LAMP_GAP) { ok = false; break; }
      }
      if (!ok) continue;
      lamps.push({ id: lamps.length, x: x, y: y, T: 0, ph0: 0, e: 0, lit: false, litAt: -1, note: 0 });
    }
    // 周期：在 [pmin,pmax] 上均匀铺开 + 小抖动，保证相位快速去相关
    var order = [];
    for (var q = 0; q < lamps.length; q++) order.push(q);
    for (var s = order.length - 1; s > 0; s--) { var j = (rnd() * (s + 1)) | 0; var tmp = order[s]; order[s] = order[j]; order[j] = tmp; }
    var nn = Math.max(1, lamps.length - 1);
    for (var m = 0; m < lamps.length; m++) {
      var u = (order[m] + rnd() * 0.55) / (nn + 0.55);
      lamps[m].T = L.pmin + (L.pmax - L.pmin) * Math.min(1, Math.max(0, u));
      lamps[m].ph0 = rnd();
      lamps[m].note = K.PENTA[m % K.PENTA.length];
      lamps[m].id = m;
    }
    // 荷叶
    var pt = 0;
    while (pads.length < L.pads && pt < 6000) {
      pt++;
      var pr = 30 + rnd() * 26;
      var px2 = 90 + rnd() * (W - 180);
      var py2 = 110 + rnd() * (H - 220);
      var good = true;
      for (var a = 0; a < lamps.length; a++) {
        var ddx = lamps[a].x - px2, ddy = lamps[a].y - py2;
        if (Math.sqrt(ddx * ddx + ddy * ddy) < pr + 34) { good = false; break; }
      }
      if (good) for (var b = 0; b < pads.length; b++) {
        var ex = pads[b].x - px2, ey = pads[b].y - py2;
        if (Math.sqrt(ex * ex + ey * ey) < pr + pads[b].r + 26) { good = false; break; }
      }
      if (!good) continue;
      pads.push({ x: px2, y: py2, r: pr, rot: rnd() * Math.PI * 2 });
    }
    return { lamps: lamps, pads: pads, cfg: L };
  }

  // 每盏灯必须能被池中相当一部分发波点看见，否则静默卡死
  function visibilityOk(st) {
    var gx = 13, gy = 9, seen, total = 0;
    for (var i = 0; i < st.lamps.length; i++) {
      seen = 0;
      for (var a = 0; a < gx; a++) for (var b = 0; b < gy; b++) {
        var x = 90 + a * (W - 180) / (gx - 1);
        var y = 110 + b * (H - 220) / (gy - 1);
        total++;
        if (!occluded(st, x, y, st.lamps[i].x, st.lamps[i].y)) seen++;
      }
      if (seen / (gx * gy) < 0.42) return false;
    }
    return true;
  }

  function makeState(idx, seed) {
    var g = genLevel(idx, seed);
    var L = g.cfg;
    return {
      idx: idx, seed: seed, cfg: L,
      lamps: g.lamps, pads: g.pads,
      waves: [], wid: 0,
      t: 0, time: L.time, qiMax: L.qi, qi: L.qi,
      cd: 0, wavesUsed: 0, litCount: 0, litOrder: [],
      cursor: { x: W / 2, y: H / 2 },
      events: [], over: false, win: false, finalScore: null,
      stars: STARS[idx] || [1, 2, 3]
    };
  }

  function push(st, ev) {
    st.events.push(ev);
    if (st.events.length > 48) st.events.splice(0, st.events.length - 48);
  }

  function sendWave(st, x, y) {
    if (st.over) return false;
    if (!isFinite(x) || !isFinite(y)) return false;
    x = Math.max(8, Math.min(W - 8, x));
    y = Math.max(8, Math.min(H - 8, y));
    if (st.cd > 0) return false;
    if (st.qi < K.QI_COST) { push(st, { type: 'denied', x: x, y: y }); return false; }
    st.qi -= K.QI_COST;
    st.cd = K.SEND_CD;
    st.wavesUsed++;
    st.waves.push({
      id: ++st.wid, x: x, y: y, t0: st.t, r: 0,
      mask: buildMask(st, x, y),
      hit: new Uint8Array(st.lamps.length)
    });
    push(st, { type: 'wave', x: x, y: y, id: st.wid });
    return true;
  }

  function settle(st) {
    if (st.win) {
      st.finalScore = score(st);
    } else {
      st.finalScore = score(st);
    }
    st.over = true;
  }

  function update(st, dt) {
    if (!(dt > 0)) dt = 0;
    if (!isFinite(dt)) dt = 0;
    if (dt > 0.05) dt = 0.05;
    if (st.over) return st;

    st.t += dt;
    if (st.cd > 0) st.cd -= dt;
    st.qi = Math.min(st.qiMax, st.qi + K.QI_REGEN * dt);

    var i, j, w, l, d, amp, ph, delta;
    for (i = 0; i < st.waves.length; i++) {
      w = st.waves[i];
      w.r = (st.t - w.t0) * K.WAVE_C;
    }

    // 灯芯会凉：能量指数衰减回 0（正能往下、负能往上），堵死「乱拍也能攒满」的棘轮
    var cool = Math.exp(-K.COOL * dt);
    for (j = 0; j < st.lamps.length; j++) {
      l = st.lamps[j];
      if (l.lit) continue;
      l.e = l.e * cool;
      if (l.e > -1e-4 && l.e < 1e-4) l.e = 0;
    }

    for (i = 0; i < st.waves.length; i++) {
      w = st.waves[i];
      for (j = 0; j < st.lamps.length; j++) {
        l = st.lamps[j];
        if (l.lit || w.hit[l.id]) continue;
        var dx = l.x - w.x, dy = l.y - w.y;
        d = Math.sqrt(dx * dx + dy * dy);
        if (w.r < d) continue;         // 波前尚未抵达
        if (d > K.R_MAX) continue;     // 射程外，永远到不了
        w.hit[l.id] = 1;
        if (occluded(st, w.x, w.y, l.x, l.y)) {
          push(st, { type: 'blocked', id: l.id, x: l.x, y: l.y });
          continue;
        }
        amp = ampAt(d);
        ph = phaseAt(l, w.t0 + d / K.WAVE_C);
        delta = K.GAIN * amp * Math.cos(2 * Math.PI * ph);
        l.e = Math.max(K.E_MIN, Math.min(1, l.e + delta));
        push(st, { type: 'hit', id: l.id, delta: delta, ph: ph, x: l.x, y: l.y, amp: amp });
        if (l.e >= 1 && !l.lit) {
          l.lit = true; l.litAt = st.t;
          st.litCount++; st.litOrder.push(l.id);
          push(st, { type: 'lit', id: l.id, x: l.x, y: l.y, note: l.note, order: st.litCount - 1 });
        }
      }
    }

    var keep = [];
    for (i = 0; i < st.waves.length; i++) if (st.waves[i].r < K.R_MAX + 24) keep.push(st.waves[i]);
    st.waves = keep;

    if (st.litCount >= st.lamps.length) {
      st.win = true;
      settle(st);
      return st;
    }
    if (st.t >= st.time) { settle(st); return st; }
    return st;
  }

  function score(st) {
    if (st.finalScore != null) return st.finalScore;
    var s = st.litCount * 100;
    if (st.win) {
      s += 260;
      s += 200 * Math.max(0, st.qi / st.qiMax);
      s += 160 * Math.max(0, (st.time - st.t) / st.time);
      s += 220 * (st.lamps.length / Math.max(1, st.wavesUsed));
    }
    return Math.round(s);
  }

  function starOf(st) {
    var s = score(st), th = st.stars, n = 0;
    for (var i = 0; i < 3; i++) if (s >= th[i]) n = i + 1;
    return n;
  }

  // ---------- 预测（AI / 生成校验 / 渲染辅助共用） ----------
  function predictDelta(st, l, sx, sy, tSend) {
    var dx = l.x - sx, dy = l.y - sy;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d > K.R_MAX) return 0;
    if (occluded(st, sx, sy, l.x, l.y)) return 0;
    var amp = ampAt(d);
    return K.GAIN * amp * Math.cos(2 * Math.PI * phaseAt(l, tSend + d / K.WAVE_C));
  }

  // 已在途的波对未来能量的确定贡献
  function pending(st) {
    var arr = new Float64Array(st.lamps.length);
    for (var i = 0; i < st.waves.length; i++) {
      var w = st.waves[i];
      for (var j = 0; j < st.lamps.length; j++) {
        var l = st.lamps[j];
        if (l.lit || w.hit[l.id]) continue;
        arr[l.id] += predictDelta(st, l, w.x, w.y, w.t0);
      }
    }
    return arr;
  }

  // 网格搜索最优发波点 + 等待时长（strong AI 的核心；也用于生成期可解性校验）
  var GX = 16, GY = 11, WAITS = [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.3, 1.6, 2.0, 2.5, 3.2];
  function bestShot(st, opt) {
    opt = opt || {};
    var gridN = opt.gridN || GX, gridM = opt.gridM || GY;
    var WSET = opt.waits || WAITS;
    var pen = pending(st);
    var pe = new Float64Array(st.lamps.length);
    for (var q = 0; q < st.lamps.length; q++) {
      pe[q] = Math.max(K.E_MIN, Math.min(1, st.lamps[q].e + pen[q]));
    }
    var best = null, bestS = -1e9;
    for (var a = 0; a < gridN; a++) {
      for (var b = 0; b < gridM; b++) {
        var sx = 80 + a * (W - 160) / (gridN - 1);
        var sy = 100 + b * (H - 200) / (gridM - 1);
        // 预筛：该点能看到几盏未点亮的灯
        var vis = [];
        for (var j = 0; j < st.lamps.length; j++) {
          var l0 = st.lamps[j];
          if (l0.lit) continue;
          var ddx = l0.x - sx, ddy = l0.y - sy;
          var dd = Math.sqrt(ddx * ddx + ddy * ddy);
          if (dd > K.R_MAX) continue;
          if (occluded(st, sx, sy, l0.x, l0.y)) continue;
          vis.push(l0);
        }
        if (!vis.length) continue;
        for (var wi = 0; wi < WSET.length; wi++) {
          var wt = WSET[wi];
          var tS = st.t + wt;
          var sc = 0;
          for (var k = 0; k < vis.length; k++) {
            var l = vis[k];
            var delta = predictDelta(st, l, sx, sy, tS);
            var nd = Math.max(K.E_MIN, Math.min(1, pe[l.id] + delta));
            sc += (nd - pe[l.id]) * 1.0;
            if (nd >= 1) sc += 0.55;
          }
          sc -= wt * 0.012;
          if (sc > bestS) { bestS = sc; best = { x: sx, y: sy, wait: wt, score: sc }; }
        }
      }
    }
    return best;
  }

  // 只看最近的灯、不看传播延迟的「半吊子」打法（用于 AI 对照）
  function bestNaive(st) {
    var target = null, bd = 1e9;
    for (var i = 0; i < st.lamps.length; i++) {
      var l = st.lamps[i];
      if (l.lit) continue;
      var dx = l.x - st.cursor.x, dy = l.y - st.cursor.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < bd) { bd = d; target = l; }
    }
    if (!target) return { wait: 0, x: st.cursor.x, y: st.cursor.y, target: null };
    // 把发波点放在目标灯旁边 46px，等它「亮起来」（cos>0.55）就拍
    var ux = (st.cursor.x - target.x), uy = (st.cursor.y - target.y);
    var un = Math.sqrt(ux * ux + uy * uy) || 1;
    var sx = target.x + ux / un * 46, sy = target.y + uy / un * 46;
    sx = Math.max(20, Math.min(W - 20, sx));
    sy = Math.max(20, Math.min(H - 20, sy));
    var wait = 0, ph;
    for (var s = 0; s <= 200; s++) {
      wait = s * 0.05;
      ph = phaseAt(target, st.t + wait + 46 / K.WAVE_C);
      if (Math.cos(2 * Math.PI * ph) > 0.55) break;
    }
    return { wait: wait, x: sx, y: sy, target: target };
  }

  // 每关固定种子（均已过 strong AI 可解性校验）→ 关卡可复盘、可比拼
  var DEFSEED = [2, 5, 1, 4, 3, 6, 2, 5];
  function create(idx) { return makeState(idx, DEFSEED[idx % DEFSEED.length]); }

  var API = {
    K: K, W: W, H: H, LEVELS: LEVELS, STARS: STARS, DEFSEED: DEFSEED, create: create,
    mulberry32: mulberry32,
    phaseAt: phaseAt, cosv: cosv,
    occluded: occluded, buildMask: buildMask, ampAt: ampAt,
    genLevel: genLevel, visibilityOk: visibilityOk,
    makeState: makeState, update: update, sendWave: sendWave,
    score: score, starOf: starOf,
    predictDelta: predictDelta, pending: pending,
    bestShot: bestShot, bestNaive: bestNaive,
    WAITS: WAITS
  };
  return API;
});
