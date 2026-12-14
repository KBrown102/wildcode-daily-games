/* 活水 · Living Water — 逻辑内核（UMD，零 DOM，node/浏览器共用） */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LW = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var GW = 80, GH = 50;            // 网格（逻辑 960x600，格 12px）
  var EMPTY = 0, SOIL = 1, ROCK = 2, WATER = 3, FIELD = 4;

  // 田谱十友（每关一种水田作物）
  var CROPS = [
    { name: '稻',   color: '#E0B45C' },
    { name: '菱角', color: '#8B6F4E' },
    { name: '莲',   color: '#E8A0A8' },
    { name: '芋',   color: '#9CBF6E' },
    { name: '茭白', color: '#CFDCB4' },
    { name: '慈姑', color: '#D8C8E8' },
    { name: '荸荠', color: '#A06E4E' },
    { name: '香蒲', color: '#B08850' },
    { name: '浮萍', color: '#6FAE7E' },
    { name: '荷',   color: '#E898B0' }
  ];

  // 关卡：spring [x,y]；rocks/mounds [x,y,w,h]；well [x,w,y0,y1]（可两个）
  // paddy {x,y,w,h}：roof 行 y 为可挖土，四周岩石衬砌；spill 为侧壁溢口+跌水槽
  var LEVELS = [
    { key: 'init',  name: '初引', spring: [40, 2], budget: 190,
      rocks: [[34, 14, 18, 2]], wells: [[4, 11, 8, 25]],
      paddies: [{ x: 26, y: 28, w: 16, h: 6 }],
      hint: '按住拖动挖土，从水口下方挖一条渠通到田顶' },
    { key: 'split', name: '分流', spring: [12, 2], budget: 200,
      rocks: [[20, 8, 4, 20]], wells: [[65, 11, 8, 22]],
      paddies: [{ x: 28, y: 18, w: 14, h: 5 }, { x: 48, y: 30, w: 14, h: 5 }],
      hint: '一块石壁挡在中间，两块田得各挖各的渠' },
    { key: 'gorge', name: '石峡', spring: [56, 2], budget: 200,
      rocks: [[30, 10, 24, 18]], wells: [[65, 11, 8, 22]],
      paddies: [{ x: 34, y: 32, w: 14, h: 5 }, { x: 8, y: 20, w: 14, h: 5 }],
      hint: '大石挡路，渠要绕到石根底下' },
    { key: 'mound', name: '高台', spring: [40, 1], budget: 200,
      mounds: [[28, 2, 26, 12]], wells: [[65, 11, 8, 22]],
      paddies: [{ x: 34, y: 6, w: 14, h: 5 }, { x: 10, y: 26, w: 14, h: 5 }],
      hint: '水先落在高台上，在台顶开口就能灌到台里的田' },
    { key: 'chain', name: '三梯', spring: [20, 2], budget: 400,
      wells: [[4, 11, 8, 25]],
      paddies: [
        { x: 26, y: 14, w: 16, h: 6, spill: { side: 'R', gap: [15, 16], end: 22 } },
        { x: 40, y: 30, w: 16, h: 6, spill: { side: 'R', gap: [31, 32], end: 38 } },
        { x: 52, y: 42, w: 16, h: 6 }
      ],
      hint: '上层田灌满会从侧口溢出去——挖通下一层，水自己往下走' },
    { key: 'ring',  name: '环壁', spring: [36, 2], budget: 240,
      rocks: [[18, 15, 18, 8], [46, 27, 18, 8]], wells: [[65, 11, 8, 22]],
      paddies: [{ x: 20, y: 14, w: 14, h: 5 }, { x: 48, y: 26, w: 14, h: 5 }],
      hint: '田被岩壁围着，只有顶上那层土挖得动' },
    { key: 'twin',  name: '双瀑', spring: [38, 2], budget: 380,
      rocks: [[36, 8, 4, 8]], wells: [[4, 11, 8, 22], [65, 11, 8, 22]],
      paddies: [
        { x: 16, y: 14, w: 14, h: 5, spill: { side: 'R', gap: [15, 16], end: 21 } },
        { x: 22, y: 26, w: 14, h: 5 },
        { x: 52, y: 14, w: 14, h: 5, spill: { side: 'L', gap: [15, 16], end: 21 } },
        { x: 42, y: 26, w: 14, h: 5 }
      ],
      hint: '左右两串梯田，渠挖到顶田，溢水会替你往下送' },
    { key: 'deep',  name: '深渠', spring: [36, 2], budget: 280,
      rocks: [[24, 10, 3, 12], [46, 12, 3, 16]], wells: [[4, 11, 8, 22]],
      paddies: [{ x: 16, y: 24, w: 12, h: 5 }, { x: 30, y: 32, w: 14, h: 5 }, { x: 52, y: 34, w: 14, h: 5 }],
      hint: '田埋得深，渠要一路竖着挖到底' },
    { key: 'quad',  name: '环灌', spring: [39, 2], budget: 380,
      rocks: [[36, 8, 8, 6], [8, 25, 64, 2]], wells: [[4, 11, 8, 22], [65, 11, 8, 22]],
      paddies: [
        { x: 14, y: 14, w: 14, h: 5 }, { x: 52, y: 14, w: 14, h: 5 },
        { x: 14, y: 32, w: 14, h: 5 }, { x: 52, y: 32, w: 14, h: 5 }
      ],
      hint: '四块田一口泉——渠怎么分，决定春水够不够' },
    { key: 'home',  name: '归田', spring: [40, 1], budget: 380,
      mounds: [[30, 2, 24, 10]], wells: [[4, 11, 8, 22], [65, 11, 8, 22]],
      paddies: [
        { x: 34, y: 4, w: 14, h: 5 },
        { x: 18, y: 20, w: 14, h: 5, spill: { side: 'R', gap: [21, 22], end: 27 } },
        { x: 24, y: 32, w: 14, h: 5 },
        { x: 56, y: 30, w: 14, h: 5 }
      ],
      hint: '最后一园田：高台、梯串、平田都在，慢慢引' }
  ];

  function idx(x, y) { return y * GW + x; }

  function buildGrid(L) {
    var g = new Uint8Array(GW * GH), x, y, i, r, p, sp, c;
    for (y = 0; y < GH; y++) {
      for (x = 0; x < GW; x++) {
        g[idx(x, y)] = y < 8 ? EMPTY : (y < 45 ? SOIL : ROCK);
      }
    }
    // 边框岩石
    for (y = 0; y < GH; y++) { g[idx(0, y)] = g[idx(1, y)] = ROCK; g[idx(GW - 1, y)] = g[idx(GW - 2, y)] = ROCK; }
    // 土丘（高台）
    if (L.mounds) for (i = 0; i < L.mounds.length; i++) {
      r = L.mounds[i];
      for (y = r[1]; y < r[1] + r[3]; y++) for (x = r[0]; x < r[0] + r[2]; x++) g[idx(x, y)] = SOIL;
    }
    // 岩石
    if (L.rocks) for (i = 0; i < L.rocks.length; i++) {
      r = L.rocks[i];
      for (y = r[1]; y < r[1] + r[3]; y++) for (x = r[0]; x < r[0] + r[2]; x++) g[idx(x, y)] = ROCK;
    }
    // 水瓮（挖空 + 岩衬）
    if (L.wells) for (i = 0; i < L.wells.length; i++) {
      var w = L.wells[i], wx = w[0], ww = w[1], wy0 = w[2], wy1 = w[3];
      for (y = wy0; y <= wy1; y++) {
        for (x = wx; x < wx + ww; x++) g[idx(x, y)] = EMPTY;
        g[idx(wx - 1, y)] = ROCK; g[idx(wx + ww, y)] = ROCK;
      }
      for (x = wx; x < wx + ww; x++) g[idx(x, wy1 + 1)] = ROCK;
    }
    // 田：内部挖空，四周岩石，顶为可挖土
    for (i = 0; i < L.paddies.length; i++) {
      p = L.paddies[i];
      for (y = p.y + 1; y <= p.y + p.h - 2; y++)
        for (x = p.x + 1; x <= p.x + p.w - 2; x++) g[idx(x, y)] = EMPTY;
      for (y = p.y; y <= p.y + p.h - 1; y++) { g[idx(p.x, y)] = ROCK; g[idx(p.x + p.w - 1, y)] = ROCK; }
      for (x = p.x; x <= p.x + p.w - 1; x++) g[idx(x, p.y + p.h - 1)] = ROCK;
      for (x = p.x + 1; x <= p.x + p.w - 2; x++) g[idx(x, p.y)] = SOIL; // 顶盖必为可挖土
      if (p.spill) {
        sp = p.spill;
        var wc = sp.side === 'R' ? p.x + p.w - 1 : p.x;
        for (c = sp.gap[0]; c <= sp.gap[1]; c++) g[idx(wc, c)] = EMPTY;
        for (c = sp.gap[1] + 1; c <= sp.end; c++) g[idx(wc, c)] = EMPTY; // 跌水槽
        if (g[idx(wc, sp.end + 1)] === EMPTY) g[idx(wc, sp.end + 1)] = SOIL; // 槽底落地
      }
    }
    return g;
  }

  function createState(li) {
    var L = LEVELS[li];
    var paddies = [], i, p;
    for (i = 0; i < L.paddies.length; i++) {
      p = L.paddies[i];
      paddies.push({
        x: p.x, y: p.y, w: p.w, h: p.h, spill: p.spill || null,
        cap: (p.w - 2) * (p.h - 2), filled: false, count: 0, bloom: 0
      });
    }
    return {
      li: li, L: L, g: buildGrid(L), disp: new Uint8Array(GW * GH),
      paddies: paddies, budget: L.budget, spawned: 0, absorbed: 0, evap: 0,
      jar: 0, gate: false, phase: 'dig', still: 0, stall: 0, quiet: 0, frame: 0, flip: false,
      score: 0, filledCount: 0
    };
  }

  // 可挖性：spring 经非岩格 4 连通可达每块田顶盖（结构性可解校验）
  function reachable(li) {
    var L = LEVELS[li], g = buildGrid(L), seen = new Uint8Array(GW * GH), p;
    var q = [[L.spring[0], L.spring[1]]], head = 0, n = 0, x, y, d, D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    seen[idx(q[0][0], q[0][1])] = 1;
    while (head < q.length) {
      x = q[head][0]; y = q[head][1]; head++;
      for (d = 0; d < 4; d++) {
        var nx = x + D[d][0], ny = y + D[d][1];
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        if (seen[idx(nx, ny)]) continue;
        var t = g[idx(nx, ny)];
        if (t === ROCK) continue;
        seen[idx(nx, ny)] = 1; q.push([nx, ny]);
      }
    }
    for (var i = 0; i < L.paddies.length; i++) {
      p = L.paddies[i];
      var ok = false;
      for (x = p.x + 1; x <= p.x + p.w - 2; x++) if (seen[idx(x, p.y)]) ok = true;
      if (!ok) return false;
      n++;
    }
    return n === L.paddies.length;
  }

  function dig(S, cx, cy, r) {
    r = r || 2.3;
    var n = 0, x0 = Math.max(2, Math.floor(cx - r)), x1 = Math.min(GW - 3, Math.ceil(cx + r));
    var y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(GH - 1, Math.ceil(cy + r));
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy > r * r) continue;
      if (S.g[idx(x, y)] === SOIL) { S.g[idx(x, y)] = EMPTY; n++; }
    }
    return n;
  }

  function fill(S, cx, cy, r) {
    r = r || 2.3;
    var n = 0, x0 = Math.max(2, Math.floor(cx - r)), x1 = Math.min(GW - 3, Math.ceil(cx + r));
    var y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(GH - 1, Math.ceil(cy + r));
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy > r * r) continue;
      if (S.g[idx(x, y)] === EMPTY) { S.g[idx(x, y)] = SOIL; n++; }
    }
    return n;
  }

  function setGate(S, open) {
    if (S.phase !== 'dig' && S.phase !== 'pour') return false;
    S.gate = !!open;
    if (S.gate && S.phase === 'dig') S.phase = 'pour';
    return true;
  }

  function moveCell(S, x, y, dx, dy, flow) {
    var id = idx(x, y), t = idx(x + dx, y + dy);
    if (S.g[t] !== EMPTY) return false;
    S.g[t] = WATER; S.g[id] = EMPTY;
    S.disp[t] = dy === 1 ? 0 : (flow || 0);   // 垂直清流向，横向保留方向记忆
    S.disp[id] = 0;
    return true;
  }

  // 落沙式水步进：下 → 斜下 → 横向平流（方向记忆，摊平快）
  // 🩸 流向记忆下必须固定扫描方向——逐帧交替扫描会与流向共振成「驻波」，水块原地抖动永不摊平
  function stepWater(S) {
    var g = S.g, moved = 0, x, y, i, id;
    for (y = GH - 2; y >= 1; y--) {
      for (i = 0; i < GW; i++) {
        x = i;
        id = idx(x, y);
        if (g[id] !== WATER) continue;
        if (moveCell(S, x, y, 0, 1)) { moved++; continue; }
        var d0 = Math.random() < 0.5 ? 1 : -1;
        if (moveCell(S, x, y, d0, 1) || moveCell(S, x, y, -d0, 1)) { moved++; continue; }
        var canL = g[id - 1] === EMPTY, canR = g[id + 1] === EMPTY;
        if (!canL && !canR) continue;
        var fl = S.disp[id]; // 0 未定 / 1 向右 / 2 向左
        var dir;
        if (fl === 1) dir = canR ? 1 : -1;
        else if (fl === 2) dir = canL ? -1 : 1;
        else {
          var fallL = canL && g[id - 1 + GW] === EMPTY, fallR = canR && g[id + 1 + GW] === EMPTY;
          if (fallL && !fallR) dir = -1;
          else if (fallR && !fallL) dir = 1;
          else dir = (canL && canR) ? (Math.random() < 0.5 ? -1 : 1) : (canL ? -1 : 1);
        }
        if (!moveCell(S, x, y, dir, 0, dir === 1 ? 1 : 2)) {
          dir = -dir;
          if (moveCell(S, x, y, dir, 0, dir === 1 ? 1 : 2)) moved++;
        } else moved++;
      }
    }
    return moved;
  }

  function fillPaddy(S, p, ev) {
    var x, y;
    if (!p.spill) {
      // 密封田：蓄满即吸干成田
      for (y = p.y + 1; y <= p.y + p.h - 2; y++)
        for (x = p.x + 1; x <= p.x + p.w - 2; x++)
          if (S.g[idx(x, y)] === WATER) { S.g[idx(x, y)] = FIELD; S.absorbed++; }
      S.score += 100 + p.cap;
    } else {
      // 溢口田：保持湿润（水要继续溢流去下一层），过关时再收割
      S.score += 100 + countPaddy(S, p);
    }
    p.filled = true; p.count = p.cap; p.bloom = 0.001;
    S.filledCount++;
    ev.push({ type: 'fill', p: p });
    if (S.filledCount === S.paddies.length) winRound(S, ev);
  }

  // 溢口田：水进入溢口/跌水槽才算灌满（保证溢流先真实发生）
  function chuteHasWater(S, p) {
    var sp = p.spill, wc = sp.side === 'R' ? p.x + p.w - 1 : p.x, c;
    for (c = sp.gap[0]; c <= sp.end; c++) if (S.g[idx(wc, c)] === WATER) return true;
    return false;
  }

  function countPaddy(S, p) {
    var c = 0, x, y;
    for (y = p.y + 1; y <= p.y + p.h - 2; y++)
      for (x = p.x + 1; x <= p.x + p.w - 2; x++)
        if (S.g[idx(x, y)] === WATER) c++;
    return c;
  }

  function winRound(S, ev) {
    // 溢口田收割：湿润的水吸成田
    var i, p, x, y;
    for (i = 0; i < S.paddies.length; i++) {
      p = S.paddies[i];
      if (p.filled && p.spill) {
        for (y = p.y + 1; y <= p.y + p.h - 2; y++)
          for (x = p.x + 1; x <= p.x + p.w - 2; x++)
            if (S.g[idx(x, y)] === WATER) { S.g[idx(x, y)] = FIELD; S.absorbed++; }
      }
    }
    S.phase = 'won';
    // 剩余水全部入瓮折奖励
    var left = 0;
    for (i = 0; i < S.g.length; i++) if (S.g[i] === WATER) left++;
    S.jar += left;
    S.score += left * 2;
    ev.push({ type: 'win' });
  }

  function inAnyPaddy(S, x, y) {
    for (var i = 0; i < S.paddies.length; i++) {
      var p = S.paddies[i];
      if (x > p.x && x < p.x + p.w - 1 && y > p.y && y < p.y + p.h - 1) return true;
    }
    return false;
  }

  function settleRound(S, ev) {
    S.phase = 'settled';
    // 只蒸发露天之水（从水格向上到天顶全空的才算晒得到）；
    // 田块内的水与有盖的地下渠水留给再引复用
    var x, y, d, open;
    for (y = 1; y < GH; y++) for (x = 0; x < GW; x++) {
      if (S.g[idx(x, y)] !== WATER || inAnyPaddy(S, x, y)) continue;
      open = true;
      for (d = y - 1; d >= 0; d--) if (S.g[idx(x, d)] !== EMPTY) { open = false; break; }
      if (open) { S.g[idx(x, y)] = EMPTY; S.evap++; }
    }
    ev.push({ type: 'settle' });
  }

  function stars(S) {
    var r = S.evap / Math.max(1, S.L.budget);
    if (S.filledCount < S.paddies.length) return 0;
    if (r <= 0.30) return 3;
    if (r <= 0.55) return 2;
    return 1;
  }

  function repour(S) {
    if (S.phase === 'settled' && S.jar > 0) {
      S.budget += S.jar; S.jar = 0; S.phase = 'pour'; S.gate = true; S.still = 0; S.stall = 0; S.quiet = 0;
      return true;
    }
    return false;
  }

  // 一帧（60fps）
  function tick(S) {
    S.frame++;
    var ev = [], moved = 0, x, y, id;
    if (S.phase === 'pour') {
      var spawnedNow = 0;
      if (S.gate && S.budget > 0) {
        var sx = S.L.spring[0], sy = S.L.spring[1], dx, ddy, yy;
        // 泉水散布在 ±2 列（乱序），避免水柱在泉口正下方堆塔
        var order = [-2, -1, 0, 1, 2].sort(function () { return Math.random() - 0.5; });
        for (var oi = 0; oi < order.length && !spawnedNow; oi++) {
          dx = order[oi];
          if (sx + dx < 2 || sx + dx > GW - 3) continue;
          for (ddy = 0; ddy <= sy; ddy++) {          // 泉眼上涌：被水面堵住就从更高处冒出
            yy = sy - ddy;
            if (S.g[idx(sx + dx, yy)] === EMPTY) {
              S.g[idx(sx + dx, yy)] = WATER; S.budget--; S.spawned++; spawnedNow = 1; break;
            }
          }
        }
      }
      moved = stepWater(S);
      // 水瓮即入即收（总量单调收敛，池子必然归于静）
      var Lw = S.L.wells, wi, w;
      if (Lw) for (wi = 0; wi < Lw.length; wi++) {
        w = Lw[wi];
        for (y = w[2]; y <= w[3]; y++) for (x = w[0]; x < w[0] + w[1]; x++)
          if (S.g[idx(x, y)] === WATER) { S.g[idx(x, y)] = EMPTY; S.jar++; }
      }
      // 田位计数
      for (var i = 0; i < S.paddies.length; i++) {
        var p = S.paddies[i];
        if (!p.filled) {
          if (p.spill) {
            if (chuteHasWater(S, p)) fillPaddy(S, p, ev);
          } else {
            p.count = countPaddy(S, p);
            if (p.count >= Math.ceil(p.cap * 0.85)) fillPaddy(S, p, ev);
          }
        } else if (p.bloom > 0 && p.bloom < 1) p.bloom = Math.min(1, p.bloom + 0.02);
      }
      // 春水用尽后静置 8 秒（480 帧）→ 收尾结算；泉眼堵死另有泄压保险
      // 🩸 内层 phase 守卫：本 tick 内可能刚触发 winRound，不许被结算覆盖
      if (S.phase === 'pour') {
        if (S.budget <= 0) {
          S.quiet++;
          if (S.quiet > 480) settleRound(S, ev);
        } else {
          S.quiet = 0;
          if (!spawnedNow && moved === 0) {
            S.stall++;
            if (S.stall > 300) { S.evap += S.budget; S.budget = 0; settleRound(S, ev); }
          } else S.stall = 0;
        }
      }
    }
    return { moved: moved, ev: ev };
  }

  return {
    GW: GW, GH: GH, EMPTY: EMPTY, SOIL: SOIL, ROCK: ROCK, WATER: WATER, FIELD: FIELD,
    CROPS: CROPS, LEVELS: LEVELS, idx: idx,
    createState: createState, reachable: reachable,
    dig: dig, fill: fill, setGate: setGate, tick: tick, repour: repour, stars: stars
  };
});
