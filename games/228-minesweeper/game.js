/* 228 扫雷 · 心里有数 —— 纯逻辑层（可在 node 里直接 require 做测试）
 * 关键设计：
 *  1) 首次点击后才布雷，且首点及其八邻不放雷，保证第一下必开一片；
 *  2) 布雷后跑一个约束推理求解器，尽量给出「不用猜」的棋盘（推不出来就重摆，有时间预算）；
 *  3) 踩雷不直接结束：每局带护盾，过关再补，零焦虑；
 *  4) 所有视觉需要的变化都写进 g.events，渲染层每帧取走即可。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MS = api;
})(typeof globalThis !== 'undefined' ? globalThis : null, function () {
  'use strict';

  var MAX_SHIELD = 2;
  var nbCache = {};

  function now() {
    return (typeof performance === 'object' && performance && performance.now) ? performance.now() : Date.now();
  }

  /* 关卡配置：盘面从 8x8 长到 16x16，雷密度 12.5% 缓升到 21.5% 封顶 */
  function conf(level) {
    var L = Math.max(1, level | 0);
    var size = Math.min(8 + (L - 1), 16);
    var dens = Math.min(0.125 + 0.011 * (L - 1), 0.215);
    var mines = Math.max(6, Math.round(size * size * dens));
    if (mines > size * size - 12) mines = size * size - 12;
    return { size: size, mines: mines };
  }

  function nbTable(n) {
    if (nbCache[n]) return nbCache[n];
    var t = new Array(n * n);
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var a = [];
        for (var dy = -1; dy <= 1; dy++) {
          for (var dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            var nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
            a.push(ny * n + nx);
          }
        }
        t[y * n + x] = a;
      }
    }
    nbCache[n] = t;
    return t;
  }

  function numsOf(mine, n, nb) {
    var N = n * n, num = new Uint8Array(N);
    for (var i = 0; i < N; i++) {
      var a = nb[i], c = 0;
      for (var k = 0; k < a.length; k++) if (mine[a[k]]) c++;
      num[i] = c;
    }
    return num;
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* 求解器：只用「数字约束」推理，能全推完说明这盘不用猜 */
  function solvable(mine, n, start) {
    var N = n * n, nb = nbTable(n), num = numsOf(mine, n, nb);
    var rev = new Uint8Array(N), km = new Uint8Array(N);
    var total = 0, i, k;
    for (i = 0; i < N; i++) if (mine[i]) total++;

    function open(idx) {
      if (rev[idx] || km[idx] || mine[idx]) return;
      var q = [idx];
      while (q.length) {
        var c = q.pop();
        if (rev[c]) continue;
        rev[c] = 1;
        if (num[c] === 0) {
          var a = nb[c];
          for (var j = 0; j < a.length; j++) if (!rev[a[j]] && !mine[a[j]]) q.push(a[j]);
        }
      }
    }

    open(start);
    var guard = 0;
    for (;;) {
      if (++guard > 500) break;
      var progress = false, cons = [];
      for (i = 0; i < N; i++) {
        if (!rev[i]) continue;
        var a = nb[i], unk = [], f = 0;
        for (k = 0; k < a.length; k++) {
          var j = a[k];
          if (km[j]) f++; else if (!rev[j]) unk.push(j);
        }
        if (!unk.length) continue;
        var need = num[i] - f;
        if (need <= 0) { for (k = 0; k < unk.length; k++) open(unk[k]); progress = true; }
        else if (need === unk.length) { for (k = 0; k < unk.length; k++) km[unk[k]] = 1; progress = true; }
        else cons.push({ c: unk, m: need });
      }
      if (progress) continue;
      /* 子集规则：A 的未知格是 B 的子集时，可推出差集的状态 */
      for (var p = 0; p < cons.length && !progress; p++) {
        for (var q2 = 0; q2 < cons.length; q2++) {
          if (p === q2) continue;
          var A = cons[p], B = cons[q2];
          if (A.c.length >= B.c.length) continue;
          var sub = true;
          for (k = 0; k < A.c.length; k++) if (B.c.indexOf(A.c[k]) < 0) { sub = false; break; }
          if (!sub) continue;
          var diff = [];
          for (k = 0; k < B.c.length; k++) if (A.c.indexOf(B.c[k]) < 0) diff.push(B.c[k]);
          if (!diff.length) continue;
          var dm = B.m - A.m;
          if (dm === 0) { for (k = 0; k < diff.length; k++) open(diff[k]); progress = true; }
          else if (dm === diff.length) { for (k = 0; k < diff.length; k++) km[diff[k]] = 1; progress = true; }
          if (progress) break;
        }
      }
      if (!progress) break;
    }
    var rc = 0;
    for (i = 0; i < N; i++) if (rev[i]) rc++;
    return rc === N - total;
  }

  function place(g, first) {
    var n = g.size, N = n * n, nb = nbTable(n), i, k;
    var ban = new Uint8Array(N);
    ban[first] = 1;
    var a = nb[first], banCount = 1;
    for (k = 0; k < a.length; k++) { ban[a[k]] = 1; banCount++; }
    if (g.mines > N - banCount) { ban = new Uint8Array(N); ban[first] = 1; }
    var pool = [];
    for (i = 0; i < N; i++) if (!ban[i]) pool.push(i);

    var best = null, t0 = now();
    for (var att = 0; att < 60; att++) {
      for (var s = pool.length - 1; s > 0; s--) {
        var r = (g.rng() * (s + 1)) | 0, tmp = pool[s]; pool[s] = pool[r]; pool[r] = tmp;
      }
      var mine = new Uint8Array(N);
      for (var m = 0; m < g.mines; m++) mine[pool[m]] = 1;
      if (!best) best = mine;
      if (solvable(mine, n, first)) { best = mine; g.noGuess = true; break; }
      if (now() - t0 > 170) break;
    }
    g.mine = best;
    g.num = numsOf(best, n, nb);
    g.placed = true;
  }

  function startLevel(g, level) {
    var c = conf(level);
    var N = c.size * c.size;
    g.level = level;
    g.size = c.size;
    g.mines = c.mines;
    g.nb = nbTable(c.size);
    g.mine = new Uint8Array(N);
    g.num = new Uint8Array(N);
    g.revealed = new Uint8Array(N);
    g.flag = new Uint8Array(N);
    g.placed = false;
    g.noGuess = false;
    g.revealCount = 0;
    g.flagCount = 0;
    g.safeTotal = N - c.mines;
    g.state = 'playing';
    g.events = [];
    g.lastGain = 0;
    return g;
  }

  function createGame(opts) {
    opts = opts || {};
    var g = {
      rng: mulberry32(opts.seed == null ? ((Math.random() * 1e9) | 0) : opts.seed),
      score: 0,
      shields: 1,
      cleared: 0,
      elapsed: 0
    };
    startLevel(g, Math.max(1, opts.level || 1));
    return g;
  }

  function minesLeft(g) { return g.mines - g.flagCount; }

  /* 洪水揭开：返回揭开数量，并按到起点的层数写入 events（渲染层做波纹延迟） */
  function cascade(g, start) {
    var q = [start], dist = { }, opened = 0;
    dist[start] = 0;
    while (q.length) {
      var i = q.shift();
      if (g.revealed[i] || g.flag[i]) continue;
      g.revealed[i] = 1;
      g.revealCount++;
      opened++;
      g.events.push({ t: 'reveal', i: i, d: dist[i] });
      if (g.num[i] === 0) {
        var a = g.nb[i];
        for (var k = 0; k < a.length; k++) {
          var j = a[k];
          if (g.revealed[j] || g.flag[j] || g.mine[j]) continue;
          if (dist[j] == null) { dist[j] = dist[i] + 1; q.push(j); }
        }
      }
    }
    return opened;
  }

  function checkWin(g) {
    if (g.revealCount < g.safeTotal) return false;
    g.state = 'won';
    g.cleared++;
    var bonus = 250 * g.level;
    g.score += bonus;
    g.lastGain = bonus;
    if (g.shields < MAX_SHIELD) g.shields++;
    for (var i = 0; i < g.mine.length; i++) {
      if (g.mine[i] && !g.flag[i]) { g.flag[i] = 1; g.flagCount++; g.events.push({ t: 'flag', i: i, auto: 1 }); }
    }
    g.events.push({ t: 'win' });
    return true;
  }

  function boom(g, i) {
    if (g.shields > 0) {
      g.shields--;
      g.flag[i] = 1;
      g.flagCount++;
      g.events.push({ t: 'shield', i: i });
      return 'shield';
    }
    g.state = 'dead';
    g.events.push({ t: 'boom', i: i });
    for (var k = 0; k < g.mine.length; k++) {
      if (g.mine[k] && !g.flag[k] && k !== i) g.events.push({ t: 'showmine', i: k });
    }
    return 'boom';
  }

  function dig(g, x, y) {
    if (g.state !== 'playing') return 'idle';
    var n = g.size;
    if (x < 0 || y < 0 || x >= n || y >= n) return 'idle';
    var i = y * n + x;
    if (g.flag[i]) return 'flagged';
    if (g.revealed[i]) return 'already';
    if (!g.placed) place(g, i);
    if (g.mine[i]) return boom(g, i);
    var opened = cascade(g, i);
    var gain = opened * 10 + (opened > 1 ? opened * 2 : 0);
    g.score += gain;
    g.lastGain = gain;
    g.events.push({ t: 'gain', i: i, v: gain, n: opened });
    checkWin(g);
    return 'open';
  }

  function toggleFlag(g, x, y) {
    if (g.state !== 'playing') return 'idle';
    var n = g.size;
    if (x < 0 || y < 0 || x >= n || y >= n) return 'idle';
    var i = y * n + x;
    if (g.revealed[i]) return 'already';
    if (g.flag[i]) { g.flag[i] = 0; g.flagCount--; g.events.push({ t: 'unflag', i: i }); return 'unflag'; }
    g.flag[i] = 1; g.flagCount++;
    g.events.push({ t: 'flag', i: i });
    return 'flag';
  }

  /* 数字格上再点一下：旗数够了就自动挖开旁边（插错旗会踩雷，护盾可挡） */
  function chord(g, x, y) {
    if (g.state !== 'playing') return 'idle';
    var n = g.size, i = y * n + x;
    if (!g.revealed[i] || g.num[i] === 0) return 'idle';
    var a = g.nb[i], f = 0, k;
    for (k = 0; k < a.length; k++) if (g.flag[a[k]]) f++;
    if (f !== g.num[i]) return 'nochord';
    var res = 'open', any = false;
    for (k = 0; k < a.length; k++) {
      var j = a[k];
      if (g.flag[j] || g.revealed[j]) continue;
      any = true;
      var r = dig(g, j % n, (j / n) | 0);
      if (r === 'boom' || r === 'shield') res = r;
      if (g.state !== 'playing') break;
    }
    return any ? res : 'nochord';
  }

  /* 统一入口：mode 为 flag 时点击＝插旗；数字格一律走 chord */
  function tap(g, x, y, mode) {
    if (g.state !== 'playing') return 'idle';
    var n = g.size;
    if (x < 0 || y < 0 || x >= n || y >= n) return 'idle';
    var i = y * n + x;
    if (g.revealed[i]) return chord(g, x, y);
    if (mode === 'flag') return toggleFlag(g, x, y);
    return dig(g, x, y);
  }

  function nextLevel(g) {
    startLevel(g, g.level + 1);
    return g;
  }

  function restart(g) {
    g.score = 0;
    g.shields = 1;
    g.cleared = 0;
    g.elapsed = 0;
    startLevel(g, 1);
    return g;
  }

  return {
    MAX_SHIELD: MAX_SHIELD,
    conf: conf,
    createGame: createGame,
    startLevel: startLevel,
    nextLevel: nextLevel,
    restart: restart,
    dig: dig,
    toggleFlag: toggleFlag,
    chord: chord,
    tap: tap,
    minesLeft: minesLeft,
    solvable: solvable,
    nbTable: nbTable,
    numsOf: numsOf
  };
});
