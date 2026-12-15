/* 逐格成王 · 西洋跳棋规则引擎（纯逻辑，零 DOM）
 * UMD：浏览器挂 window.CKRules，Node 走 module.exports。
 * 棋盘 8×8，只用深色格 (r+c)%2===1；值：0 空 / 1 玩家兵 / 2 玩家王 / -1 AI兵 / -2 AI王。
 * 玩家在下方(r 大)向上(r 减)前进；AI 在上方(r 小)向下(r 增)前进。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CKRules = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var N = 8;
  var CAP = 60000; // AI 搜索节点上限

  function clone(b) { return b.map(function (row) { return row.slice(); }); }
  function sideOf(p) { return p > 0 ? 1 : (p < 0 ? -1 : 0); }
  function isKing(p) { return Math.abs(p) === 2; }
  function inBoard(r, c) { return r >= 0 && r < N && c >= 0 && c < N; }

  // 标准开局：双方各 12 子，占前三行深色格
  function createBoard() {
    var b = [];
    for (var r = 0; r < N; r++) {
      b[r] = [];
      for (var c = 0; c < N; c++) {
        var dark = (r + c) % 2 === 1;
        if (!dark) { b[r][c] = 0; continue; }
        if (r <= 2) b[r][c] = -1;      // AI 兵（上方）
        else if (r >= 5) b[r][c] = 1;  // 玩家兵（下方）
        else b[r][c] = 0;
      }
    }
    return b;
  }

  function dirsFor(p) {
    if (isKing(p)) return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    return p > 0 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
  }

  // 单个棋子的所有吃子序列（含连跳）。返回 [{to:[r,c], caps:[[r,c],...]}, ...]
  function genCaptures(bd, r, c) {
    var p = bd[r][c];
    if (!p) return [];
    var king = isKing(p), dirs = dirsFor(p), out = [];
    function rec(br, bc, caps, cur) {
      for (var i = 0; i < dirs.length; i++) {
        var dr = dirs[i][0], dc = dirs[i][1];
        var mr = br + dr, mc = bc + dc, tr = br + 2 * dr, tc = bc + 2 * dc;
        if (!inBoard(tr, tc)) continue;
        var mid = cur[mr][mc];
        if (mid === 0 || sideOf(mid) === sideOf(p)) continue;
        if (cur[tr][tc] !== 0) continue;
        var nb = clone(cur);
        nb[mr][mc] = 0; nb[br][bc] = 0;
        var promote = !king && ((p > 0 && tr === 0) || (p < 0 && tr === 7));
        nb[tr][tc] = promote ? (p > 0 ? 2 : -2) : p;
        var nCaps = caps.concat([[mr, mc]]);
        if (promote) {
          // 英式规则：兵在连跳中升王即停
          out.push({ to: [tr, tc], caps: nCaps });
        } else {
          var before = out.length;
          rec(tr, tc, nCaps, nb);
          if (out.length === before) out.push({ to: [tr, tc], caps: nCaps });
        }
      }
    }
    rec(r, c, [], bd);
    return out;
  }

  // 生成某方所有合法走法；强制吃子（有吃子则只能吃）
  function genMoves(bd, side) {
    var caps = [], r, c, p, i;
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      p = bd[r][c];
      if (sideOf(p) !== side) continue;
      var cs = genCaptures(bd, r, c);
      for (i = 0; i < cs.length; i++) caps.push({ from: [r, c], to: cs[i].to, caps: cs[i].caps });
    }
    if (caps.length) return caps;

    var simple = [];
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      p = bd[r][c];
      if (sideOf(p) !== side) continue;
      var dirs = dirsFor(p);
      for (i = 0; i < dirs.length; i++) {
        var nr = r + dirs[i][0], nc = c + dirs[i][1];
        if (inBoard(nr, nc) && bd[nr][nc] === 0) {
          simple.push({ from: [r, c], to: [nr, nc], caps: [] });
        }
      }
    }
    return simple;
  }

  function applyMove(bd, m, side) {
    var nb = clone(bd);
    var fr = m.from[0], fc = m.from[1], tr = m.to[0], tc = m.to[1];
    var p = nb[fr][fc];
    nb[fr][fc] = 0;
    for (var i = 0; i < m.caps.length; i++) nb[m.caps[i][0]][m.caps[i][1]] = 0;
    if (!isKing(p) && ((p > 0 && tr === 0) || (p < 0 && tr === 7))) p = p > 0 ? 2 : -2;
    nb[tr][tc] = p;
    return nb;
  }

  function countPieces(bd, side) {
    var n = 0;
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) if (sideOf(bd[r][c]) === side) n++;
    return n;
  }

  function hasMove(bd, side) { return genMoves(bd, side).length > 0; }

  // 站在 side 视角的局面分（越高越好）
  function evaluate(bd, side) {
    var s = 0;
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var p = bd[r][c];
      if (!p) continue;
      var v = isKing(p) ? 175 : 100;
      if (!isKing(p)) {
        var advance = p > 0 ? (7 - r) : r;   // 兵推进度
        v += advance * 6;
      }
      v += (3.5 - Math.abs(c - 3.5)) * 2;    // 中心略优
      s += sideOf(p) === side ? v : -v;
    }
    return s;
  }

  // negamax + alpha-beta；终局（无走法）返回大负值
  function negamax(bd, depth, alpha, beta, side, nodes) {
    nodes.n++;
    var moves = genMoves(bd, side);
    if (!moves.length) return -100000;            // 无棋可走 = 输
    if (depth <= 0 || nodes.n > CAP) return evaluate(bd, side);
    var best = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      var nb = applyMove(bd, moves[i], side);
      var sc = -negamax(nb, depth - 1, -beta, -alpha, -side, nodes);
      if (sc > best) best = sc;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  var DEPTH = [2, 3, 4];
  // 难度扰动：初级 45% 概率让一手，中级 16%，高级 0 —— 避免新手被劝退
  var BLUNDER = [0.45, 0.16, 0.0];

  function chooseMove(bd, side, diff, rng) {
    rng = rng || Math.random;
    var moves = genMoves(bd, side);
    if (!moves.length) return null;
    var depth = DEPTH[diff] || DEPTH[0];
    var scored = [], bestScore = -Infinity, nodes = { n: 0 };
    for (var i = 0; i < moves.length; i++) {
      var nb = applyMove(bd, moves[i], side);
      var sc = -negamax(nb, depth - 1, -Infinity, Infinity, -side, nodes);
      scored.push({ m: moves[i], s: sc });
      if (sc > bestScore) bestScore = sc;
    }
    var best = scored.filter(function (x) { return x.s === bestScore; });
    var blunder = BLUNDER[diff] || 0;
    if (moves.length > 1 && rng() < blunder) {
      var others = scored.filter(function (x) { return x.s !== bestScore; });
      if (others.length) return others[Math.floor(rng() * others.length)].m;
    }
    return best[Math.floor(rng() * best.length)].m;
  }

  // 文字棋谱坐标：列 a-h（c0->a），行 8-1（r0->8）
  function cellName(r, c) { return 'abcdefgh'[c] + (N - r); }
  function moveName(m) {
    var s = cellName(m.from[0], m.from[1]) + '-' + cellName(m.to[0], m.to[1]);
    if (m.caps.length > 1) s += '×' + m.caps.length;
    return s;
  }

  return {
    N: N, createBoard: createBoard, clone: clone, sideOf: sideOf, isKing: isKing,
    genMoves: genMoves, genCaptures: genCaptures, applyMove: applyMove,
    countPieces: countPieces, hasMove: hasMove, evaluate: evaluate,
    chooseMove: chooseMove, cellName: cellName, moveName: moveName, DEPTH: DEPTH
  };
});
