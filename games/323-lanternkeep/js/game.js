// game.js — 《守巷 · 一灯列阵》 纯逻辑层（无 DOM，可 Node require 跑冒烟）
// 设计：夜巷塔防 + 合成升阶 + 连击 + 灯油收集；零惩罚（无 game over，分数为唯一对比轴）
(function (global) {
  'use strict';

  var COLS = 13, ROWS = 7, CS = 64;

  // —— 灯阶（合成升阶）——
  var TIER = [
    null,
    { name: '一灯', dmg: 7,  range: 2.6, rate: 1.7, inc: 20, color: '#E8B04B' },
    { name: '二灯', dmg: 16, range: 2.9, rate: 2.0, inc: 30, color: '#D98E3A' },
    { name: '三灯', dmg: 34, range: 3.3, rate: 2.3, inc: 55, color: '#C4553B' }, // 朱柿唯一暖点
    { name: '四灯', dmg: 72, range: 3.8, rate: 2.7, inc: 90, color: '#E2C044' }
  ];
  var MAXTIER = 4;

  // —— 暗影（敌人）——
  var ENEMY = {
    you:   { hp: 22, speed: 1.5,  value: 10, name: '游萤' },
    ji:    { hp: 14, speed: 2.7,  value: 14, name: '疾影' },
    zhong: { hp: 82, speed: 0.95, value: 26, name: '重翳' }
  };

  var COMBO_WINDOW = 1.25;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function d2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  function dist(ax, ay, bx, by) { return Math.sqrt(d2(ax, ay, bx, by)); }

  function segDist(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    var l2 = dx * dx + dy * dy;
    if (l2 < 1e-9) return dist(px, py, ax, ay);
    var t = ((px - ax) * dx + (py - ay) * dy) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return dist(px, py, ax + t * dx, ay + t * dy);
  }

  // —— 巷道曲线（每关不同）——
  function genPath(level, seed) {
    var rng = mulberry32((seed >>> 0) ^ (level * 2654435761));
    var amp = 1.30 + 0.42 * Math.sin(level * 1.27 + 0.5);
    var freq = 0.85 + level * 0.085;
    var phase = rng() * Math.PI * 2;
    var N = 240, pts = [], acc = [0];
    for (var i = 0; i <= N; i++) {
      var t = i / N;
      var x = -0.6 + t * (COLS + 0.2);
      var y = 3 + amp * Math.sin(t * freq * Math.PI * 2 + phase);
      y = Math.max(0.8, Math.min(ROWS - 0.8, y));
      pts.push([x, y]);
      if (i > 0) acc[i] = acc[i - 1] + dist(pts[i][0], pts[i][1], pts[i - 1][0], pts[i - 1][1]);
    }
    return { pts: pts, acc: acc, len: acc[N] };
  }

  function pointAt(path, s) {
    var pts = path.pts, acc = path.acc, len = path.len;
    if (s <= 0) { var p0 = pts[0]; var q0 = pts[1]; return { x: p0[0], y: p0[1], dx: q0[0] - p0[0], dy: q0[1] - p0[1] }; }
    if (s >= len) { var n = pts.length; var pa = pts[n - 2], pb = pts[n - 1]; return { x: pb[0], y: pb[1], dx: pb[0] - pa[0], dy: pb[1] - pa[1] }; }
    // 二分/线性找段
    var lo = 0, hi = acc.length - 1;
    while (lo + 1 < hi) { var mid = (lo + hi) >> 1; if (acc[mid] <= s) lo = mid; else hi = mid; }
    var a = pts[lo], b = pts[hi];
    var seg = acc[hi] - acc[lo] || 1e-6;
    var f = (s - acc[lo]) / seg;
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, dx: b[0] - a[0], dy: b[1] - a[1] };
  }

  function minDistToPath(path, x, y) {
    var pts = path.pts, m = 1e9;
    for (var i = 1; i < pts.length; i++) {
      var d = segDist(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
      if (d < m) m = d;
    }
    return m;
  }

  function buildableCells(path) {
    var cells = [];
    for (var cx = 0; cx < COLS; cx++) {
      for (var cy = 0; cy < ROWS; cy++) {
        var x = cx + 0.5, y = cy + 0.5;
        if (minDistToPath(path, x, y) > 0.55) cells.push({ cx: cx, cy: cy, x: x, y: y });
      }
    }
    return cells;
  }

  // —— 波次 ——
  function genWaves(level, seed) {
    var rng = mulberry32(((seed >>> 0) ^ 0x9e3779b9) + level * 131);
    var waves = [];
    var nWaves = 4 + Math.floor(level / 2); // 4..7
    for (var w = 0; w < nWaves; w++) {
      var cnt = 5 + level + Math.floor(w * 0.8);
      var entries = [];
      var roll = rng();
      if (roll < 0.5) {
        entries.push({ type: 'you', count: cnt, gap: 0.7 });
      } else if (roll < 0.78) {
        entries.push({ type: 'you', count: Math.floor(cnt * 0.6), gap: 0.7 });
        entries.push({ type: 'ji', count: Math.floor(cnt * 0.4), gap: 0.5 });
      } else {
        entries.push({ type: 'you', count: Math.floor(cnt * 0.5), gap: 0.7 });
        entries.push({ type: 'zhong', count: Math.max(1, Math.floor(cnt * 0.25)), gap: 1.2 });
        entries.push({ type: 'ji', count: Math.floor(cnt * 0.3), gap: 0.5 });
      }
      waves.push({ entries: entries, delay: w === 0 ? 1.2 : 2.2, bonus: 8 + level * 2 });
    }
    return waves;
  }

  function buildTimeline(waves) {
    var spawns = [], t = 0;
    for (var i = 0; i < waves.length; i++) {
      var w = waves[i];
      t += w.delay;
      var wt = t;
      for (var e = 0; e < w.entries.length; e++) {
        var en = w.entries[e];
        for (var k = 0; k < en.count; k++) { spawns.push({ t: wt, type: en.type }); wt += en.gap; }
      }
      t = wt;
    }
    spawns.sort(function (a, b) { return a.t - b.t; });
    return spawns;
  }

  function hpMul(level) { return 1 + level * 0.20; }

  function newGame(levelIndex, seed) {
    seed = seed || 20260925;
    var level = levelIndex;
    var path = genPath(level, seed);
    var cells = buildableCells(path);
    var waves = genWaves(level, seed);
    var spawns = buildTimeline(waves);
    var occupied = {};
    var cellMap = {};
    cells.forEach(function (c) { cellMap[c.cx + ',' + c.cy] = c; });
    var startOil = 50 + level * 12;
    var totalValue = 0;
    spawns.forEach(function (s) { totalValue += ENEMY[s.type].value; });
    var estMax = totalValue * 1.55;
    return {
      level: level, seed: seed, path: path, cells: cells, cellMap: cellMap, occupied: occupied,
      waves: waves, spawns: spawns, totalValue: totalValue, estMax: estMax,
      time: 0, nextSpawn: 0, oil: startOil, startOil: startOil,
      towers: [], enemies: [], bullets: [], pid: 1, eid: 1, bid: 1,
      score: 0, combo: 0, lastKill: -99, maxCombo: 0,
      killed: 0, leaked: 0, spawned: 0, total: spawns.length,
      over: false, win: false, _aiTimer: 0
    };
  }

  function towerAt(st, cx, cy) {
    for (var i = 0; i < st.towers.length; i++) if (st.towers[i].cx === cx && st.towers[i].cy === cy) return st.towers[i];
    return null;
  }

  function tryBuild(st, cx, cy) {
    if (st.over) return false;
    var c = st.cellMap[cx + ',' + cy];
    if (!c) return false;
    if (st.occupied[cx + ',' + cy]) return false;
    if (st.oil < TIER[1].inc) return false;
    st.oil -= TIER[1].inc;
    st.towers.push({ id: st.pid++, cx: cx, cy: cy, x: c.x, y: c.y, tier: 1, cd: 0 });
    st.occupied[cx + ',' + cy] = 1;
    return true;
  }

  function tryUpgrade(st, cx, cy) {
    if (st.over) return false;
    var tw = towerAt(st, cx, cy);
    if (!tw || tw.tier >= MAXTIER) return false;
    var cost = TIER[tw.tier + 1].inc;
    if (st.oil < cost) return false;
    st.oil -= cost;
    tw.tier++;
    return true;
  }

  function comboMult(st) { return 1 + Math.min(st.combo, 25) * 0.08; }

  function update(st, dt) {
    if (st.over) return;
    if (dt > 0.05) dt = 0.05; // 防卡帧爆步
    st.time += dt;

    // 出怪
    while (st.nextSpawn < st.spawns.length && st.spawns[st.nextSpawn].t <= st.time) {
      var sp = st.spawns[st.nextSpawn];
      var base = ENEMY[sp.type];
      var m = hpMul(st.level);
      st.enemies.push({
        id: st.eid++, type: sp.type, s: 0, hp: base.hp * m, maxhp: base.hp * m,
        speed: base.speed * (1 + st.level * 0.018), value: base.value,
        x: st.path.pts[0][0], y: st.path.pts[0][1], dead: false, leaked: false, hitFlash: 0
      });
      st.spawned++;
      st.nextSpawn++;
    }

    // 敌人移动
    for (var i = 0; i < st.enemies.length; i++) {
      var e = st.enemies[i];
      if (e.dead) continue;
      e.s += e.speed * dt;
      if (e.s >= st.path.len) { e.leaked = true; e.dead = true; st.leaked++; st.combo = 0; continue; }
      var pt = pointAt(st.path, e.s);
      e.x = pt.x; e.y = pt.y; e.dx = pt.dx; e.dy = pt.dy;
      if (e.hitFlash > 0) e.hitFlash -= dt;
    }

    // 灯开火
    for (var t = 0; t < st.towers.length; t++) {
      var tw = st.towers[t];
      var T = TIER[tw.tier];
      tw.cd -= dt;
      if (tw.cd > 0) continue;
      // 选目标：射程内 s 最大（最接近出口）
      var best = null, bestS = -1;
      for (var j = 0; j < st.enemies.length; j++) {
        var en = st.enemies[j];
        if (en.dead) continue;
        if (d2(tw.x, tw.y, en.x, en.y) <= T.range * T.range && en.s > bestS) { best = en; bestS = en.s; }
      }
      if (best) {
        st.bullets.push({ id: st.bid++, x: tw.x, y: tw.y, target: best.id, dmg: T.dmg, speed: 9, dead: false, tier: tw.tier });
        tw.cd = 1 / T.rate;
      }
    }

    // 子弹飞行
    for (var b = 0; b < st.bullets.length; b++) {
      var bu = st.bullets[b];
      if (bu.dead) continue;
      var tgt = null;
      for (var k = 0; k < st.enemies.length; k++) if (st.enemies[k].id === bu.target) { tgt = st.enemies[k]; break; }
      if (!tgt || tgt.dead) { bu.dead = true; continue; }
      var ddx = tgt.x - bu.x, ddy = tgt.y - bu.y;
      var dd = Math.sqrt(ddx * ddx + ddy * ddy) || 1e-6;
      var step = bu.speed * dt;
      if (dd <= Math.max(step, 0.18)) {
          tgt.hp -= bu.dmg; tgt.hitFlash = 0.12;
          if (tgt.hp <= 0 && !tgt.dead) {
            tgt.dead = true; st.killed++; st.oil += Math.floor(tgt.value * 0.3);
          if (st.time - st.lastKill <= COMBO_WINDOW) st.combo++; else st.combo = 1;
          st.lastKill = st.time;
          var mult = comboMult(st);
          st.score += tgt.value * mult;
          if (st.combo > st.maxCombo) st.maxCombo = st.combo;
        }
        bu.dead = true;
      } else { bu.x += ddx / dd * step; bu.y += ddy / dd * step; }
    }

    // 连击衰减
    if (st.time - st.lastKill > COMBO_WINDOW) st.combo = 0;

    // 清理
    st.enemies = st.enemies.filter(function (e) { return !e.dead; });
    st.bullets = st.bullets.filter(function (x) { return !x.dead; });

    // 关卡结束：全部出完且无存活敌人（零惩罚，无失败）
    if (st.nextSpawn >= st.spawns.length && st.enemies.length === 0) {
      st.over = true; st.win = true;
    }
  }

  function starsFor(score, estMax) {
    if (score >= estMax * 0.80) return 3;
    if (score >= estMax * 0.60) return 2;
    if (score >= estMax * 0.40) return 1;
    return 0;
  }

  // —— AI 对照 ——
  function pathCoverage(st) {
    var samples = 140, covered = 0, total = 0;
    var pts = st.path.pts, acc = st.path.acc, len = st.path.len;
    for (var i = 0; i < samples; i++) {
      var s = (i + 0.5) / samples * len;
      var p = pointAt(st.path, s);
      total++;
      var cov = false;
      for (var t = 0; t < st.towers.length; t++) {
        var tw = st.towers[t], T = TIER[tw.tier];
        if (d2(tw.x, tw.y, p.x, p.y) <= T.range * T.range) { cov = true; break; }
      }
      if (cov) covered++;
    }
    return covered / total;
  }

  function bestBuildCell(st) {
    var best = null, bestAdd = -1;
    for (var i = 0; i < st.cells.length; i++) {
      var c = st.cells[i];
      if (st.occupied[c.cx + ',' + c.cy]) continue;
      var add = 0, samples = 120, len = st.path.len;
      for (var k = 0; k < samples; k++) {
        var s = (k + 0.5) / samples * len;
        var p = pointAt(st.path, s);
        var near = false;
        for (var t = 0; t < st.towers.length; t++) {
          var tw = st.towers[t], T = TIER[tw.tier];
          if (d2(tw.x, tw.y, p.x, p.y) <= T.range * T.range) { near = true; break; }
        }
        if (!near && d2(c.x, c.y, p.x, p.y) <= TIER[1].range * TIER[1].range) add++;
      }
      if (add > bestAdd) { bestAdd = add; best = c; }
    }
    return best;
  }

  function aiNoop(st) { /* do nothing */ }

  function aiRandom(st, rng) {
    if (st.over) return;
    // naive：只乱铺、不升阶、不挑位置 —— 代表「无策略」 baseline
    if (st.oil >= TIER[1].inc && st.towers.length < st.cells.length && rng() < 0.8) {
      var empty = st.cells.filter(function (c) { return !st.occupied[c.cx + ',' + c.cy]; });
      if (empty.length) { var c = empty[Math.floor(rng() * empty.length)]; tryBuild(st, c.cx, c.cy); }
    }
  }

  function aiStrong(st) {
    if (st.over) return;
    var cov = pathCoverage(st);
    if (cov < 0.97 && st.oil >= TIER[1].inc) {
      var c = bestBuildCell(st);
      if (c) { tryBuild(st, c.cx, c.cy); return; }
    }
    // 覆盖差不多了 → 升阶最低阶的灯（优先靠近巷道密度）
    if (st.oil >= 30 && st.towers.length) {
      var low = null;
      for (var i = 0; i < st.towers.length; i++) { var tw = st.towers[i]; if (tw.tier < MAXTIER && (!low || tw.tier < low.tier)) low = tw; }
      if (low && st.oil >= TIER[low.tier + 1].inc) tryUpgrade(st, low.cx, low.cy);
    }
  }

  function runHeadless(level, ai, seed, opts) {
    opts = opts || {};
    var dt = 1 / 60, st = newGame(level, seed);
    var t = 0, maxT = opts.maxT || 300, acc = 0;
    var interval = ai.interval || 0.4;
    while (!st.over && t < maxT) {
      update(st, dt);
      acc -= dt;
      if (acc <= 0) { ai.fn(st); acc = interval; }
      t += dt;
    }
    if (!st.over) update(st, dt);
    return {
      win: st.over && st.win, score: Math.round(st.score), stars: starsFor(st.score, st.estMax),
      killed: st.killed, leaked: st.leaked, oil: Math.round(st.oil), towers: st.towers.length, estMax: Math.round(st.estMax)
    };
  }

  var API = {
    COLS: COLS, ROWS: ROWS, CS: CS, TIER: TIER, ENEMY: ENEMY, MAXTIER: MAXTIER, COMBO_WINDOW: COMBO_WINDOW,
    mulberry32: mulberry32, genPath: genPath, pointAt: pointAt, buildableCells: buildableCells,
    genWaves: genWaves, buildTimeline: buildTimeline, hpMul: hpMul, newGame: newGame,
    towerAt: towerAt, tryBuild: tryBuild, tryUpgrade: tryUpgrade, comboMult: comboMult,
    update: update, starsFor: starsFor, pathCoverage: pathCoverage, bestBuildCell: bestBuildCell,
    aiNoop: aiNoop, aiRandom: aiRandom, aiStrong: aiStrong, runHeadless: runHeadless
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else global.SC323 = API;
})(typeof window !== 'undefined' ? window : globalThis);
