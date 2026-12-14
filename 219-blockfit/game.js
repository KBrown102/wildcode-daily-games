// 方块拼放 · 纯逻辑层（无 DOM 依赖，可在 Node 下做单元测试）
// 浏览器中挂到 window.BLOCKFIT；Node 中 module.exports
(function (root) {
  'use strict';

  var N = 8; // 棋盘 8x8

  // 柔和调色板（pieces 按 colorIdx 取色）
  var PALETTE = [
    '#ef6f6c', // 珊瑚红
    '#f4a259', // 橙
    '#f6c453', // 黄
    '#8cb369', // 绿
    '#5b8e7d', // 青
    '#5b6c9e', // 蓝
    '#9b6a9e', // 紫
    '#d98ab3'  // 粉
  ];

  // 多连块定义：cells 为 [行,列] 偏移（已归一化，最小 0）
  // 每个定义带权重 weights（越大越常见）
  var RAW = [
    { cells: [[0, 0]], w: 1 },                                  // 0 单点
    { cells: [[0, 0], [0, 1]], w: 3 },                          // 1 横2
    { cells: [[0, 0], [1, 0]], w: 3 },                          // 2 竖2
    { cells: [[0, 0], [0, 1], [0, 2]], w: 3 },                  // 3 横3
    { cells: [[0, 0], [1, 0], [2, 0]], w: 3 },                  // 4 竖3
    { cells: [[0, 0], [0, 1], [0, 2], [0, 3]], w: 2 },          // 5 横4
    { cells: [[0, 0], [1, 0], [2, 0], [3, 0]], w: 2 },          // 6 竖4
    { cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], w: 1 },  // 7 横5
    { cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], w: 1 },  // 8 竖5
    { cells: [[0, 0], [0, 1], [1, 0], [1, 1]], w: 2 },          // 9 2x2
    { cells: [[0, 0], [1, 0], [1, 1]], w: 2 },                  // 10 L 角(下右)
    { cells: [[0, 0], [0, 1], [1, 0]], w: 2 },                  // 11 L 角(下左)
    { cells: [[0, 0], [0, 1], [0, 2], [1, 1]], w: 2 },          // 12 T
    { cells: [[0, 0], [1, 0], [2, 0], [2, 1]], w: 2 },          // 13 L 四
    { cells: [[0, 1], [1, 1], [2, 1], [2, 0]], w: 2 },          // 14 J 四
    { cells: [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2],[2,0],[2,1],[2,2]], w: 1 } // 15 3x3
  ];

  function bounds(cells) {
    var maxR = 0, maxC = 0;
    for (var i = 0; i < cells.length; i++) {
      if (cells[i][0] > maxR) maxR = cells[i][0];
      if (cells[i][1] > maxC) maxC = cells[i][1];
    }
    return { w: maxC + 1, h: maxR + 1 };
  }

  var PIECE_DEFS = RAW.map(function (d, idx) {
    var b = bounds(d.cells);
    return {
      cells: d.cells,
      w: b.w,
      h: b.h,
      colorIdx: idx % PALETTE.length,
      weight: d.w
    };
  });

  // 累计权重，用于加权随机
  var CUM = [];
  (function () {
    var s = 0;
    for (var i = 0; i < PIECE_DEFS.length; i++) {
      s += PIECE_DEFS[i].weight;
      CUM.push(s);
    }
  })();
  var TOTAL_W = CUM[CUM.length - 1];

  function makeGrid() {
    var g = [];
    for (var r = 0; r < N; r++) {
      var row = [];
      for (var c = 0; c < N; c++) row.push(0);
      g.push(row);
    }
    return g;
  }

  function canPlace(grid, piece, r0, c0) {
    for (var i = 0; i < piece.cells.length; i++) {
      var r = r0 + piece.cells[i][0];
      var c = c0 + piece.cells[i][1];
      if (r < 0 || r >= N || c < 0 || c >= N) return false;
      if (grid[r][c] !== 0) return false;
    }
    return true;
  }

  function place(grid, piece, r0, c0) {
    for (var i = 0; i < piece.cells.length; i++) {
      var r = r0 + piece.cells[i][0];
      var c = c0 + piece.cells[i][1];
      grid[r][c] = piece.colorIdx + 1; // 存 1..PALETTE.length
    }
  }

  function fullLines(grid) {
    var rows = [], cols = [];
    for (var r = 0; r < N; r++) {
      var full = true;
      for (var c = 0; c < N; c++) { if (grid[r][c] === 0) { full = false; break; } }
      if (full) rows.push(r);
    }
    for (var c2 = 0; c2 < N; c2++) {
      var full2 = true;
      for (var r2 = 0; r2 < N; r2++) { if (grid[r2][c2] === 0) { full2 = false; break; } }
      if (full2) cols.push(c2);
    }
    return { rows: rows, cols: cols };
  }

  function clearLines(grid, rows, cols) {
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      for (var c = 0; c < N; c++) grid[r][c] = 0;
    }
    for (var j = 0; j < cols.length; j++) {
      var c2 = cols[j];
      for (var r2 = 0; r2 < N; r2++) grid[r2][c2] = 0;
    }
  }

  function anyPlacement(grid, piece) {
    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        if (canPlace(grid, piece, r, c)) return true;
      }
    }
    return false;
  }

  function hasAnyMove(grid, pieces) {
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      if (p && anyPlacement(grid, p)) return true;
    }
    return false;
  }

  // 可选注入 rng（默认 Math.random），便于测试复现
  function weightedRandomPiece(rng) {
    var r = (rng || Math.random)() * TOTAL_W;
    for (var i = 0; i < CUM.length; i++) {
      if (r < CUM[i]) return PIECE_DEFS[i];
    }
    return PIECE_DEFS[PIECE_DEFS.length - 1];
  }

  // 计分：每放 1 格 +1；消除 n 行/列时，n*(n+1)/2 *10，连击额外加成
  function scoreFor(cellsPlaced, linesCleared, combo) {
    var s = cellsPlaced;
    if (linesCleared > 0) {
      var lineScore = linesCleared * (linesCleared + 1) / 2 * 10;
      var comboBonus = combo > 1 ? (combo - 1) * linesCleared * 5 : 0;
      s += lineScore + comboBonus;
    }
    return s;
  }

  var API = {
    N: N,
    PALETTE: PALETTE,
    PIECE_DEFS: PIECE_DEFS,
    makeGrid: makeGrid,
    canPlace: canPlace,
    place: place,
    fullLines: fullLines,
    clearLines: clearLines,
    anyPlacement: anyPlacement,
    hasAnyMove: hasAnyMove,
    weightedRandomPiece: weightedRandomPiece,
    scoreFor: scoreFor,
    bounds: bounds
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  } else {
    root.BLOCKFIT = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
