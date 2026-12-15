// 319-carslide · 纯逻辑层（浏览器与 Node 共用，可被 require 跑冒烟）
// 玩法：华容道式滑块逃脱。把朱柿红车沿其所在行的右侧出口开出。
(function (global) {
  'use strict';
  var N = 6;

  var LEVELS = (typeof window !== 'undefined' && window.LEVELS) ? window.LEVELS
    : (global.LEVELS || []);

  function occGrid(cars) {
    var g = [];
    for (var i = 0; i < N; i++) { g.push([]); for (var j = 0; j < N; j++) g[i].push(-1); }
    for (var k = 0; k < cars.length; k++) {
      var c = cars[k];
      for (var t = 0; t < c.len; t++) {
        var r = c.r + (c.o === 'h' ? 0 : t);
        var cc = c.c + (c.o === 'h' ? t : 0);
        if (r < 0 || r >= N || cc < 0 || cc >= N) throw new Error('OOB ' + JSON.stringify(c));
        g[r][cc] = k;
      }
    }
    return g;
  }

  // 返回第 idx 辆车可滑动到的【左上角坐标】范围 [lo, hi]
  function freeRange(cars, idx) {
    var c = cars[idx];
    var g = occGrid(cars);
    for (var t = 0; t < c.len; t++) { g[c.r + (c.o === 'h' ? 0 : t)][c.c + (c.o === 'h' ? t : 0)] = -1; }
    var lo = c.o === 'h' ? c.c : c.r;
    var hi = lo;
    if (c.o === 'h') {
      while (lo - 1 >= 0 && g[c.r][lo - 1] === -1) lo--;
      while (hi + c.len < N && g[c.r][hi + c.len] === -1) hi++;
    } else {
      while (lo - 1 >= 0 && g[lo - 1][c.c] === -1) lo--;
      while (hi + c.len < N && g[hi + c.len][c.c] === -1) hi++;
    }
    return [lo, hi];
  }

  function cloneCars(cars) {
    return cars.map(function (c) { return { id: c.id, o: c.o, len: c.len, r: c.r, c: c.c, col: c.col }; });
  }

  function isWon(cars) {
    for (var i = 0; i < cars.length; i++) if (cars[i].id === 'R') return cars[i].c + cars[i].len === N;
    return false;
  }

  // BFS：返回 {dist, path:[{idx,pos}]}；不可解 dist=-1；状态爆炸 dist=-2
  function bfsPath(cars) {
    function enc(a) { return a.join(','); }
    var start = cars.map(function (c) { return c.o === 'h' ? c.c : c.r; });
    var seen = {};
    seen[enc(start)] = true;
    var q = [{ cars: cars, path: [] }];
    var visited = 0;
    while (q.length) {
      var node = q.shift();
      if (isWon(node.cars)) return { dist: node.path.length, path: node.path };
      if (++visited > 300000) return { dist: -2, path: [] };
      for (var i = 0; i < node.cars.length; i++) {
        var range = freeRange(node.cars, i);
        var base = node.cars[i].o === 'h' ? node.cars[i].c : node.cars[i].r;
        for (var vi = 0; vi < 2; vi++) {
          var v = range[vi];
          if (v === base) continue;
          var nc = cloneCars(node.cars);
          if (nc[i].o === 'h') nc[i].c = v; else nc[i].r = v;
          var key = nc.map(function (c) { return c.o === 'h' ? c.c : c.r; });
          if (!seen[enc(key)]) {
            seen[enc(key)] = true;
            var np = node.path.slice();
            np.push({ idx: i, pos: v });
            q.push({ cars: nc, path: np });
          }
        }
      }
    }
    return { dist: -1, path: [] };
  }

  function hasLS() { try { return typeof localStorage !== 'undefined'; } catch (e) { return false; } }
  function loadBest(idx) {
    if (!hasLS()) return null;
    try { var v = localStorage.getItem('cs319_best_' + idx); return v == null ? null : parseInt(v, 10); } catch (e) { return null; }
  }
  function saveBest(idx, moves) {
    if (!hasLS()) return;
    try {
      var prev = loadBest(idx);
      if (prev == null || moves < prev) localStorage.setItem('cs319_best_' + idx, String(moves));
    } catch (e) { }
  }
  function loadUnlocked() {
    if (!hasLS()) return 1;
    try { var v = localStorage.getItem('cs319_unlocked'); return v == null ? 1 : Math.max(1, parseInt(v, 10)); } catch (e) { return 1; }
  }
  function unlockUpTo(idx) {
    if (!hasLS()) return;
    try { var cur = loadUnlocked(); if (idx + 1 > cur) localStorage.setItem('cs319_unlocked', String(idx + 1)); } catch (e) { }
  }

  function starsFor(moves, opt) {
    if (opt < 1) opt = 1;
    if (moves <= opt + 1) return 3;
    if (moves <= Math.ceil(opt * 1.5) + 1) return 2;
    return 1;
  }

  // —— 状态机 ——
  function newGame(levelIndex) {
    var lvl = LEVELS[levelIndex];
    var cars = lvl.cars.map(function (c) { return { id: c.id, o: c.o, len: c.len, r: c.r, c: c.c, col: c.col }; });
    var st = {
      index: levelIndex,
      exitRow: lvl.exitRow,
      cars: cars,
      init: cloneCars(cars),
      moves: 0,
      history: [],
      won: false,
      opt: bfsPath(cloneCars(cars)).dist,
      best: loadBest(levelIndex),
      unlocked: loadUnlocked()
    };
    return st;
  }

  // 尝试把第 idx 辆车滑到 pos（左上角坐标）。成功返回 true 并记一步。
  function tryMove(st, idx, pos) {
    if (st.won) return false;
    var c = st.cars[idx];
    var cur = c.o === 'h' ? c.c : c.r;
    if (pos === cur) return false;
    var range = freeRange(st.cars, idx);
    if (pos < range[0] || pos > range[1]) return false;
    st.history.push({ idx: idx, prev: cur });
    if (c.o === 'h') c.c = pos; else c.r = pos;
    st.moves++;
    if (isWon(st.cars)) {
      st.won = true;
      saveBest(st.index, st.moves);
      unlockUpTo(st.index);
      st.best = loadBest(st.index);
    }
    return true;
  }

  function canMoveTo(st, idx, pos) {
    var c = st.cars[idx];
    var cur = c.o === 'h' ? c.c : c.r;
    if (pos === cur) return false;
    var range = freeRange(st.cars, idx);
    return pos >= range[0] && pos <= range[1];
  }

  function undo(st) {
    if (st.won) return false;
    if (!st.history.length) return false;
    var h = st.history.pop();
    var c = st.cars[h.idx];
    if (c.o === 'h') c.c = h.prev; else c.r = h.prev;
    st.moves = Math.max(0, st.moves - 1);
    return true;
  }

  function reset(st) {
    st.cars = cloneCars(st.init);
    st.moves = 0;
    st.history = [];
    st.won = false;
  }

  function carAt(st, r, c) {
    for (var i = 0; i < st.cars.length; i++) {
      var car = st.cars[i];
      for (var t = 0; t < car.len; t++) {
        var rr = car.r + (car.o === 'h' ? 0 : t);
        var cc = car.c + (car.o === 'h' ? t : 0);
        if (rr === r && cc === c) return i;
      }
    }
    return -1;
  }

  // 自动解（供浏览器探针接管 / 验证）
  function solve(st) { return bfsPath(cloneCars(st.cars)); }

  var API = {
    N: N, LEVELS: LEVELS,
    occGrid: occGrid, freeRange: freeRange, cloneCars: cloneCars,
    isWon: isWon, bfsPath: bfsPath, starsFor: starsFor,
    newGame: newGame, tryMove: tryMove, canMoveTo: canMoveTo, undo: undo,
    reset: reset, carAt: carAt, solve: solve,
    loadBest: loadBest, loadUnlocked: loadUnlocked
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.Game319 = API;
})(typeof window !== 'undefined' ? window : globalThis);
