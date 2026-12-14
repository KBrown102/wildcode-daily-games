/* 266-blockline · 核心逻辑（零 DOM 依赖、可被 Node 直接 require） */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.GameLib = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const COLS = 10;
const ROWS = 10;

// 调色板（鲜明但和谐，索引 1 起，0 表示空格）
const PALETTE = [
  '#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff',
  '#c77dff', '#ff9f1c', '#2ec4b6', '#ff70a6'
];

// 形状定义（已归一化，左上角 [0,0]）。classic 1010! 全集：
// 单点 / 双 / 三 / 四 / 五 横竖 / 2x2 / 3x3 / L 角 x4
function S(cells){ return cells; }
const SHAPES = [
  S([[0,0]]),                                   // 0  dot
  S([[0,0],[0,1]]),                             // 1  2h
  S([[0,0],[1,0]]),                             // 2  2v
  S([[0,0],[0,1],[0,2]]),                       // 3  3h
  S([[0,0],[1,0],[2,0]]),                       // 4  3v
  S([[0,0],[0,1],[0,2],[0,3]]),                 // 5  4h
  S([[0,0],[1,0],[2,0],[3,0]]),                 // 6  4v
  S([[0,0],[0,1],[0,2],[0,3],[0,4]]),           // 7  5h
  S([[0,0],[1,0],[2,0],[3,0],[4,0]]),           // 8  5v
  S([[0,0],[0,1],[1,0],[1,1]]),                 // 9  2x2
  S([[0,0],[0,1],[0,2],[1,0],[1,1],[1,2],[2,0],[2,1],[2,2]]), // 10 3x3
  S([[0,0],[1,0],[1,1]]),                       // 11 L0
  S([[0,0],[0,1],[1,0]]),                       // 12 L1
  S([[0,0],[0,1],[1,1]]),                       // 13 L2
  S([[0,1],[1,0],[1,1]])                        // 14 L3
];

function shapeSize(shape){
  let maxR = 0, maxC = 0;
  for (const [r, c] of shape){ if (r > maxR) maxR = r; if (c > maxC) maxC = c; }
  return { w: maxC + 1, h: maxR + 1 };
}

function createStore(storage, key){
  let best = 0;
  if (storage && typeof storage.getItem === 'function'){
    const v = parseInt(storage.getItem(key) || '0', 10);
    best = (v >= 0 && v < 1e9) ? v : 0;
  }
  return {
    get best(){ return best; },
    save(v){
      best = v;
      if (storage && typeof storage.setItem === 'function'){
        try{ storage.setItem(key, String(v)); }catch(e){}
      }
    }
  };
}

function createGame(opts){
  opts = opts || {};
  const rng = opts.rng || Math.random;
  const store = createStore(opts.storage, opts.bestKey || 'blockline_best');

  let board = [];
  let tray = [null, null, null];
  let score = 0;
  let combo = 0;        // 连续消除的连击数（无消除则归零）
  let linesCleared = 0;
  let over = false;

  function rndShapeIdx(){ return Math.floor(rng() * SHAPES.length); }
  function rndColorIdx(){ return 1 + Math.floor(rng() * PALETTE.length); }

  function refillTray(){
    tray[0] = { shapeIdx: rndShapeIdx(), color: rndColorIdx() };
    tray[1] = { shapeIdx: rndShapeIdx(), color: rndColorIdx() };
    tray[2] = { shapeIdx: rndShapeIdx(), color: rndColorIdx() };
  }

  function reset(){
    board = [];
    for (let r = 0; r < ROWS; r++){
      const row = new Array(COLS); row.fill(0);
      board.push(row);
    }
    score = 0; combo = 0; linesCleared = 0; over = false;
    refillTray();
  }

  function canPlace(shapeIdx, r, c){
    const shape = SHAPES[shapeIdx];
    if (!shape) return false;
    for (const [dr, dc] of shape){
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) return false;
      if (board[rr][cc] !== 0) return false;
    }
    return true;
  }

  function anyMovePossible(){
    for (let i = 0; i < 3; i++){
      const t = tray[i];
      if (!t) continue;
      for (let r = 0; r < ROWS; r++){
        for (let c = 0; c < COLS; c++){
          if (canPlace(t.shapeIdx, r, c)) return true;
        }
      }
    }
    return false;
  }

  // 返回 true 表示成功落子，并回传本次结算详情
  function place(trayIndex, r, c){
    if (over) return { ok: false, reason: 'over' };
    const t = tray[trayIndex];
    if (!t) return { ok: false, reason: 'empty' };
    if (!canPlace(t.shapeIdx, r, c)) return { ok: false, reason: 'invalid' };

    const shape = SHAPES[t.shapeIdx];
    const placedCells = [];
    for (const [dr, dc] of shape){
      const rr = r + dr, cc = c + dc;
      board[rr][cc] = t.color;
      placedCells.push({ r: rr, c: cc });
    }

    // 落子基础分 = 格子数
    let gained = placedCells.length;
    score += gained;

    // 找满行 / 满列
    const fullRows = [], fullCols = [];
    for (let row = 0; row < ROWS; row++){
      let full = true;
      for (let col = 0; col < COLS; col++){ if (board[row][col] === 0){ full = false; break; } }
      if (full) fullRows.push(row);
    }
    for (let col = 0; col < COLS; col++){
      let full = true;
      for (let row = 0; row < ROWS; row++){ if (board[row][col] === 0){ full = false; break; } }
      if (full) fullCols.push(col);
    }

    const clearedCells = [];
    const clearedLines = [];
    for (const row of fullRows){
      const cells = [];
      for (let col = 0; col < COLS; col++){ cells.push({ r: row, c: col }); }
      clearedLines.push({ type: 'row', index: row, cells });
    }
    for (const col of fullCols){
      const cells = [];
      for (let row = 0; row < ROWS; row++){ cells.push({ r: row, c: col }); }
      clearedLines.push({ type: 'col', index: col, cells });
    }

    let cleared = false;
    if (clearedLines.length > 0){
      cleared = true;
      // 收集被消除格子（含颜色），用于特效，然后清空
      const seen = new Set();
      for (const line of clearedLines){
        for (const cell of line.cells){
          const key = cell.r * COLS + cell.c;
          if (seen.has(key)) continue;
          seen.add(key);
          clearedCells.push({ r: cell.r, c: cell.c, color: board[cell.r][cell.c] });
        }
      }
      const mult = 1 + combo * 0.5;           // 连击倍率：combo=1→x1, 2→x1.5, 3→x2 ...
      const linePts = clearedCells.length * 10 * mult;
      gained += Math.round(linePts);
      score += Math.round(linePts);
      combo += 1;
      linesCleared += clearedLines.length;
      // 清空被消除的格子
      for (const cell of clearedCells){ board[cell.r][cell.c] = 0; }
    } else {
      combo = 0;
    }

    tray[trayIndex] = null;
    let refilled = false;
    if (tray[0] === null && tray[1] === null && tray[2] === null){
      refillTray();
      refilled = true;
    }
    if (score > store.best) store.save(score);

    over = !anyMovePossible();

    return {
      ok: true,
      placedCells,
      gained,
      cleared,
      clearedCells,
      clearedLines,
      comboAfter: combo,
      linesCleared,
      level: Math.floor(linesCleared / 10) + 1,
      over,
      refilled,
      score,
      best: store.best
    };
  }

  reset();

  return {
    COLS, ROWS, PALETTE, SHAPES,
    getBoard: () => board,
    getTray: () => tray,
    getScore: () => score,
    getBest: () => store.best,
    getCombo: () => combo,
    getLines: () => linesCleared,
    getLevel: () => Math.floor(linesCleared / 10) + 1,
    isOver: () => over,
    canPlace,
    anyMovePossible,
    place,
    reset
  };
}

return {
  COLS, ROWS, PALETTE, SHAPES, shapeSize,
  createGame
};
});
