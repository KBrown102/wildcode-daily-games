/*
 * 旋流 · 一脉连 — 纯逻辑核心（UMD，浏览器 <script> 与 Node require 双可用）
 * 旋转连通类解谜：把每一格的水流接口转对，让源头（朱柿泉眼）的流光
 * 一路连通到「黑洞星」汇点，整片蓝绿水域被点亮。
 * 不依赖 DOM / Canvas / Audio —— 可在 Node 直接冒烟。
 */
(function (global, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else global.Game339 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // —— 方向：0=N 1=E 2=S 3=W ——
  var DR = [-1, 0, 1, 0];
  var DC = [0, 1, 0, -1];
  function opp(d) { return (d + 2) % 4; }

  // 可复现随机数
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 12 关配置（网格 / 汇点数 / 提示次数）
  var LEVELS = [
    { r: 3, c: 3, sinks: 1, hints: 3 },
    { r: 3, c: 4, sinks: 1, hints: 3 },
    { r: 4, c: 4, sinks: 1, hints: 3 },
    { r: 4, c: 4, sinks: 1, hints: 3 },
    { r: 4, c: 5, sinks: 1, hints: 3 },
    { r: 5, c: 5, sinks: 1, hints: 4 },
    { r: 5, c: 5, sinks: 1, hints: 4 },
    { r: 5, c: 6, sinks: 1, hints: 4 },
    { r: 6, c: 6, sinks: 1, hints: 4 },
    { r: 6, c: 6, sinks: 1, hints: 4 },
    { r: 6, c: 6, sinks: 2, hints: 5 },
    { r: 6, c: 6, sinks: 2, hints: 5 }
  ];

  function key(r, c) { return r + ',' + c; }

  // 生成一关：随机 DFS 生成全连通生成树（保证有解），再把非端点格随机旋转打乱
  function generateLevel(idx, seed) {
    var cfg = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, idx))];
    var rng = mulberry32(((seed >>> 0) ^ ((idx + 1) * 0x9E3779B1)) >>> 0);
    var R = cfg.r, C = cfg.c;

    var src = { r: 0, c: Math.floor((C - 1) / 2) };
    var sinks = [];
    var bottomR = R - 1;
    if (cfg.sinks === 1) {
      sinks.push({ r: bottomR, c: Math.floor((C - 1) / 2) });
    } else {
      sinks.push({ r: bottomR, c: Math.max(0, Math.floor(C / 3) - 1) });
      sinks.push({ r: bottomR, c: Math.min(C - 1, Math.floor(2 * C / 3) + 1) });
    }

    var tiles = [];
    for (var r = 0; r < R; r++) {
      var row = [];
      for (var c = 0; c < C; c++) {
        row.push({ r: r, c: c, sol: [false, false, false, false], rot: 0, isSource: false, isSink: false });
      }
      tiles.push(row);
    }
    tiles[src.r][src.c].isSource = true;
    sinks.forEach(function (s) { tiles[s.r][s.c].isSink = true; });

    // 随机 DFS 生成树
    var visited = [];
    for (var i = 0; i < R; i++) visited.push(new Array(C).fill(false));
    var stack = [src];
    visited[src.r][src.c] = true;
    while (stack.length) {
      var cur = stack[stack.length - 1];
      var neigh = [];
      for (var d = 0; d < 4; d++) {
        var nr = cur.r + DR[d], nc = cur.c + DC[d];
        if (nr >= 0 && nr < R && nc >= 0 && nc < C && !visited[nr][nc]) neigh.push(d);
      }
      if (neigh.length === 0) { stack.pop(); continue; }
      var pick = neigh[Math.floor(rng() * neigh.length)];
      var nr2 = cur.r + DR[pick], nc2 = cur.c + DC[pick];
      tiles[cur.r][cur.c].sol[pick] = true;
      tiles[nr2][nc2].sol[opp(pick)] = true;
      visited[nr2][nc2] = true;
      stack.push({ r: nr2, c: nc2 });
    }

    // 打乱：非端点格随机旋转 0~3 步；并避免「一出生就通关」
    var par = 0, attempt = 0;
    do {
      par = 0; attempt++;
      var rr = mulberry32((((seed >>> 0) ^ (idx * 2654435761) ^ (attempt * 40503)) >>> 0));
      for (var r2 = 0; r2 < R; r2++) {
        for (var c2 = 0; c2 < C; c2++) {
          var t = tiles[r2][c2];
          if (t.isSource || t.isSink) { t.rot = 0; continue; }
          var steps = Math.floor(rr() * 4);
          t.rot = steps;
          par += steps === 0 ? 0 : (4 - steps);
        }
      }
    } while (computePowered({ R: R, C: C, src: src, sinks: sinks, tiles: tiles }).allPowered && attempt < 30);

    return {
      idx: idx, R: R, C: C, src: src, sinks: sinks,
      tiles: tiles, par: par, hints: cfg.hints
    };
  }

  // 取某格在 rot 旋转后的开口（sol 定义在 rot=0 的解集）
  function openEdges(tile) {
    var o = [false, false, false, false];
    for (var d = 0; d < 4; d++) {
      if (tile.sol[(d - tile.rot + 4) % 4]) o[d] = true;
    }
    return o;
  }

  // 从源头洪水填充，返回被点亮的格集合与「黑洞星是否点亮」
  function computePowered(level) {
    var R = level.R, C = level.C, tiles = level.tiles;
    var powered = [];
    for (var r = 0; r < R; r++) powered.push(new Array(C).fill(false));
    var q = [level.src];
    powered[level.src.r][level.src.c] = true;
    while (q.length) {
      var cur = q.shift();
      var oe = openEdges(tiles[cur.r][cur.c]);
      for (var d = 0; d < 4; d++) {
        if (!oe[d]) continue;
        var nr = cur.r + DR[d], nc = cur.c + DC[d];
        if (nr < 0 || nr >= R || nc < 0 || nc >= C) continue;
        if (powered[nr][nc]) continue;
        var noe = openEdges(tiles[nr][nc]);
        if (noe[opp(d)]) { powered[nr][nc] = true; q.push({ r: nr, c: nc }); }
      }
    }
    var sinkPowered = false;
    level.sinks.forEach(function (s) { if (powered[s.r][s.c]) sinkPowered = true; });
    var count = 0;
    for (var r2 = 0; r2 < R; r2++) for (var c2 = 0; c2 < C; c2++) if (powered[r2][c2]) count++;
    return { powered: powered, sinkPowered: sinkPowered, allPowered: count === R * C, count: count, total: R * C };
  }

  // 状态化游戏实例
  function createGame(levelIndex, seed) {
    var level = generateLevel(levelIndex, seed);
    var state = { moves: 0, hintUsed: 0, won: false };

    function checkWin() {
      var p = computePowered(level);
      state.won = p.allPowered;
      return state.won;
    }

    return {
      level: level,
      get moves() { return state.moves; },
      get hintUsed() { return state.hintUsed; },
      get won() { return state.won; },
      get par() { return level.par; },
      get hintsLeft() { return level.hints - state.hintUsed; },

      openEdges: function (r, c) { return openEdges(level.tiles[r][c]); },
      powered: function () { return computePowered(level); },
      isWin: function () { return computePowered(level).sinkPowered; },

      // 顺时针旋转 90°，端点（源头/汇）锁定不可转
      rotate: function (r, c) {
        if (state.won) return false;
        var t = level.tiles[r][c];
        if (t.isSource || t.isSink) return false;
        t.rot = (t.rot + 1) % 4;
        state.moves++;
        checkWin();
        return true;
      },

      // 充电宝：把一格直接转正到解集朝向（不算步数，受次数限制）
      hint: function () {
        if (state.won) return false;
        if (state.hintUsed >= level.hints) return false;
        var R = level.R, C = level.C;
        for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) {
          var t = level.tiles[r][c];
          if (t.isSource || t.isSink) continue;
          if (t.rot !== 0) {
            t.rot = 0;
            state.hintUsed++;
            checkWin();
            return true;
          }
        }
        return false;
      },

      // 评分：步数越省星越高（存在更优替代解时仍可 ≤ par）
      stars: function () {
        if (!state.won) return 0;
        var m = state.moves;
        if (m <= level.par) return 3;
        if (m <= Math.round(level.par * 1.6)) return 2;
        return 1;
      },

      // 把每一格直接转正到解集朝向（绕过「通关后锁输入」），用于强 AI / 自动求解验证
      solve: function () {
        var R = level.R, C = level.C;
        for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) {
          var t = level.tiles[r][c];
          if (t.isSource || t.isSink) continue;
          while (t.rot !== 0) { t.rot = (t.rot + 1) % 4; state.moves++; }
        }
        checkWin();
        return state.won;
      },

      reset: function () {
        // 重新生成同一关（新打乱）
        level = generateLevel.call(null, level.idx, (seed ^ 0x5BD1E995) >>> 0);
        state.moves = 0; state.hintUsed = 0; state.won = false;
      }
    };
  }

  // 强 AI：把所有非端点格转回解集朝向（rot=0）
  function solveWithStrong(game) {
    return game.solve();
  }

  return {
    LEVELS: LEVELS,
    mulberry32: mulberry32,
    generateLevel: generateLevel,
    openEdges: openEdges,
    computePowered: computePowered,
    createGame: createGame,
    solveWithStrong: solveWithStrong,
    DIR: { N: 0, E: 1, S: 2, W: 3 }
  };
});
