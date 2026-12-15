/* 222-connect4 · 纯逻辑层（无 DOM，可 Node 单测，也可被 index.html 经 <script> 加载为全局函数）
   规则：7 列 × 6 行，轮流派子，四子横/竖/斜连成一线即胜；AI 用 minimax + alpha-beta。
   玩家=1，AI=2，空格=0。所有落子函数返回新棋盘（不修改入参），便于搜索与回滚。 */
'use strict';

var ROWS = 6;
var COLS = 7;
var WIN = 4;

function createBoard(rows, cols) {
  rows = rows || ROWS;
  cols = cols || COLS;
  var b = [];
  for (var r = 0; r < rows; r++) {
    var row = [];
    for (var c = 0; c < cols; c++) row.push(0);
    b.push(row);
  }
  return b;
}

function cloneBoard(board) {
  return board.map(function (row) { return row.slice(); });
}

function inBounds(board, r, c) {
  return r >= 0 && r < board.length && c >= 0 && c < board[0].length;
}

function validCols(board) {
  var cols = board[0].length;
  var res = [];
  for (var c = 0; c < cols; c++) {
    if (board[0][c] === 0) res.push(c);
  }
  return res;
}

function isColFull(board, col) {
  return board[0][col] !== 0;
}

/* 返回该列落子后棋子停在哪一行；满则返回 -1 */
function dropRow(board, col) {
  var rows = board.length;
  for (var r = rows - 1; r >= 0; r--) {
    if (board[r][col] === 0) return r;
  }
  return -1;
}

/* 落子：返回 { board, row, col } 或 null（非法列/满列）。不修改入参。 */
function applyMove(board, col, player) {
  if (col < 0 || col >= board[0].length) return null;
  var row = dropRow(board, col);
  if (row < 0) return null;
  var nb = cloneBoard(board);
  nb[row][col] = player;
  return { board: nb, row: row, col: col };
}

/* 从 (row,col) 出发，沿四个方向找 >=4 的同色连续段；返回该段坐标数组（含落子点），否则 null */
function winningCells(board, row, col, player) {
  var dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (var d = 0; d < dirs.length; d++) {
    var dr = dirs[d][0], dc = dirs[d][1];
    var cells = [[row, col]];
    var r = row + dr, c = col + dc;
    while (inBounds(board, r, c) && board[r][c] === player) { cells.push([r, c]); r += dr; c += dc; }
    r = row - dr; c = col - dc;
    while (inBounds(board, r, c) && board[r][c] === player) { cells.unshift([r, c]); r -= dr; c -= dc; }
    if (cells.length >= WIN) return cells;
  }
  return null;
}

function checkWin(board, row, col, player) {
  return winningCells(board, row, col, player) !== null;
}

function isFull(board) {
  return validCols(board).length === 0;
}

/* 所有长度为 4 的窗口（横/竖/两斜），用于评估 */
function getWindows(board) {
  var rows = board.length, cols = board[0].length, wins = [], r, c;
  for (r = 0; r < rows; r++)
    for (c = 0; c <= cols - 4; c++)
      wins.push([board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]]);
  for (c = 0; c < cols; c++)
    for (r = 0; r <= rows - 4; r++)
      wins.push([board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]]);
  for (r = 0; r <= rows - 4; r++)
    for (c = 0; c <= cols - 4; c++)
      wins.push([board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]]);
  for (r = 3; r < rows; r++)
    for (c = 0; c <= cols - 4; c++)
      wins.push([board[r][c], board[r - 1][c + 1], board[r - 2][c + 2], board[r - 3][c + 3]]);
  return wins;
}

function scoreWindow(cells, aiPlayer, human) {
  var aiCount = 0, huCount = 0, empty = 0, i, v;
  for (i = 0; i < cells.length; i++) {
    v = cells[i];
    if (v === aiPlayer) aiCount++;
    else if (v === human) huCount++;
    else empty++;
  }
  var s = 0;
  if (aiCount === 4) s += 100000;
  else if (aiCount === 3 && empty === 1) s += 100;
  else if (aiCount === 2 && empty === 2) s += 8;
  if (huCount === 4) s -= 100000;
  else if (huCount === 3 && empty === 1) s -= 120;
  else if (huCount === 2 && empty === 2) s -= 8;
  return s;
}

function evaluateBoard(board, aiPlayer, human) {
  var wins = getWindows(board), score = 0;
  for (var i = 0; i < wins.length; i++) score += scoreWindow(wins[i], aiPlayer, human);
  return score;
}

function minimax(board, toMove, aiPlayer, human, depth, alpha, beta) {
  if (validCols(board).length === 0) return 0;
  if (depth === 0) return evaluateBoard(board, aiPlayer, human);
  var maximizing = (toMove === aiPlayer);
  var best = maximizing ? -Infinity : Infinity;
  var center = Math.floor(board[0].length / 2);
  var cols = validCols(board).slice().sort(function (a, b) { return Math.abs(a - center) - Math.abs(b - center); });
  for (var i = 0; i < cols.length; i++) {
    var c = cols[i];
    var res = applyMove(board, c, toMove);
    if (!res) continue;
    if (checkWin(res.board, res.row, res.col, toMove)) {
      return maximizing ? (1000000 + depth) : (-1000000 - depth);
    }
    var score = minimax(res.board, toMove === aiPlayer ? human : aiPlayer, aiPlayer, human, depth - 1, alpha, beta);
    if (maximizing) {
      if (score > best) best = score;
      if (best > alpha) alpha = best;
    } else {
      if (score < best) best = score;
      if (best < beta) beta = best;
    }
    if (alpha >= beta) break;
  }
  return best;
}

function minimaxRoot(board, aiPlayer, human, depth) {
  var cols = validCols(board);
  var bestScore = -Infinity, bestCol = cols[0];
  var center = Math.floor(board[0].length / 2);
  var ordered = cols.slice().sort(function (a, b) { return Math.abs(a - center) - Math.abs(b - center); });
  for (var i = 0; i < ordered.length; i++) {
    var c = ordered[i];
    var res = applyMove(board, c, aiPlayer);
    if (!res) continue;
    if (checkWin(res.board, res.row, res.col, aiPlayer)) return { col: c, score: 1000000 + depth };
    var score = minimax(res.board, human, aiPlayer, human, depth - 1, -Infinity, Infinity);
    if (score > bestScore) { bestScore = score; bestCol = c; }
  }
  return { col: bestCol, score: bestScore };
}

/* level: 1 随机(只吃现成胜) / 2 拦截+浅搜 / 3 中搜 / 4 深搜 */
var LEVEL_DEPTH = [0, 0, 2, 4, 6];

function chooseMove(board, aiPlayer, level) {
  level = level || 1;
  var human = aiPlayer === 1 ? 2 : 1;
  var cols = validCols(board);
  if (cols.length === 0) return -1;

  // 必杀：自己能连成一线
  for (var i = 0; i < cols.length; i++) {
    var w = applyMove(board, cols[i], aiPlayer);
    if (w && checkWin(w.board, w.row, w.col, aiPlayer)) return cols[i];
  }
  // 拦截：对手下一手能连成一线
  if (level >= 2) {
    for (var j = 0; j < cols.length; j++) {
      var b = applyMove(board, cols[j], human);
      if (b && checkWin(b.board, b.row, b.col, human)) return cols[j];
    }
  }
  if (level <= 1) {
    return cols[Math.floor(Math.random() * cols.length)];
  }
  var depth = LEVEL_DEPTH[level] || 4;
  var best = minimaxRoot(board, aiPlayer, human, depth);
  if (best.col !== -1 && cols.indexOf(best.col) !== -1) return best.col;
  return cols[Math.floor(Math.random() * cols.length)];
}

var API = {
  ROWS: ROWS, COLS: COLS, WIN: WIN,
  createBoard: createBoard, cloneBoard: cloneBoard, validCols: validCols,
  isColFull: isColFull, dropRow: dropRow, applyMove: applyMove,
  winningCells: winningCells, checkWin: checkWin, isFull: isFull,
  getWindows: getWindows, evaluateBoard: evaluateBoard,
  chooseMove: chooseMove, minimaxRoot: minimaxRoot
};

if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (typeof window !== 'undefined') window.Connect4Logic = API;
