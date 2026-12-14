/* 265-bubblepop · 核心逻辑（零 DOM 依赖、可被 Node 直接 require 冒烟测试）
 * 设计：经典泡泡龙（Bubble Shooter）。
 *   - 顶部铺满彩色泡泡（六边形错排网格），底部中央是发射台。
 *   - 玩家唯一动作＝瞄准并发射：泡泡沿直线飞出，撞到已有泡泡或顶墙就吸附到最近空格。
 *   - 吸附后若与同色相连≥3 颗，整簇炸开；炸完后再把"不再连到顶行"的悬空泡泡抖落（额外加分）。
 *   - 清空整屏进下一关（颜色变多、起始行变多）；泡泡堆到死亡线即结算。
 *   - 重置无读条无惩罚，点一下立刻再来。分数／关卡／最佳分存 localStorage。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.GameLib = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

// 调色板（实际用前 nColors 个）
const PALETTE = [
  { fill: '#ff5d73', rgb: [255, 93, 115] },  // 红
  { fill: '#ffd166', rgb: [255, 209, 102] }, // 黄
  { fill: '#06d6a0', rgb: [6, 214, 160] },   // 绿
  { fill: '#4dabf7', rgb: [77, 171, 247] },  // 蓝
  { fill: '#b197fc', rgb: [177, 151, 252] }, // 紫
  { fill: '#ff9f1c', rgb: [255, 159, 28] }   // 橙
];

const W = 360, H = 640;
const MARGIN_X = 10;
const COLS = 11;
const D = (W - 2 * MARGIN_X) / COLS;     // 泡泡直径
const R = D / 2;                         // 半径
const ROW_H = D * Math.sqrt(3) / 2;      // 六边形行高
const GRID_TOP = 40;                     // 顶行泡泡中心 y 起点之上留白
const ROWS = 20;
const SHOOTER_X = W / 2;
const SHOOTER_Y = H - 44;
const DEAD_Y = SHOOTER_Y - R - 10;       // 泡泡底触及此线即结算
const SPEED = 7.2;                       // 飞行像素/帧
const STORAGE_KEY = 'bubblepop_best';

function maxCol(r){ return (r % 2 === 0) ? COLS - 1 : COLS - 2; }
function inBounds(r, c){ return r >= 0 && r < ROWS && c >= 0 && c <= maxCol(r); }
function cellX(r, c){ return MARGIN_X + R + c * D + (r % 2) * (D / 2); }
function cellY(r){ return GRID_TOP + R + r * ROW_H; }

// 六边形（odd-r 偏移）邻居
function neighbors(r, c){
  const even = (r % 2 === 0);
  const d = even
    ? [[0,-1],[0,1],[-1,-1],[-1,0],[1,-1],[1,0]]
    : [[0,-1],[0,1],[-1,0],[-1,1],[1,0],[1,1]];
  const out = [];
  for (const [dr, dc] of d){
    const nr = r + dr, nc = c + dc;
    if (inBounds(nr, nc)) out.push([nr, nc]);
  }
  return out;
}

function nColorsFor(level){ return Math.min(5, 4 + Math.floor((level - 1) / 2)); }
function startRowsFor(level){ return Math.min(8, 5 + Math.floor((level - 1) / 2)); }

function createGame(opts){
  opts = opts || {};
  const storage = opts.storage || null;
  const rng = opts.rng || Math.random;

  let best = 0;
  if (storage && typeof storage.getItem === 'function'){
    const v = parseInt(storage.getItem(STORAGE_KEY) || '0', 10);
    best = (v >= 0 && v < 1e9) ? v : 0;
  }

  const state = {
    phase: 'idle',          // idle | play | dead | levelclear
    score: 0,
    best: best,
    level: 1,
    nColors: 4,
    grid: [],               // grid[r][c] = colorIndex | null
    balls: [],              // 飞行中的泡泡 {x,y,vx,vy,color}
    currentColor: 0,
    nextColor: 1,
    aimAngle: -Math.PI / 2, // 朝上
    particles: [],
    popups: [],             // 飘分 {x,y,text,life,vy}
    flashTime: 0,
    deadAt: 0,
    levelClearTimer: 0,
    elapsed: 0,
    shake: 0
  };

  function buildLevel(level){
    const nC = nColorsFor(level);
    const rows = startRowsFor(level);
    const grid = [];
    for (let r = 0; r < ROWS; r++){
      const row = [];
      for (let c = 0; c <= maxCol(r); c++){
        row.push(r < rows ? Math.floor(rng() * nC) : null);
      }
      grid.push(row);
    }
    state.grid = grid;
    state.nColors = nC;
    // 当前/下一发从场上已有颜色里取
    const present = presentColors();
    state.currentColor = pickFrom(present);
    state.nextColor = pickFrom(present);
  }

  function presentColors(){
    const s = new Set();
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c <= maxCol(r); c++)
        if (state.grid[r][c] !== null) s.add(state.grid[r][c]);
    return s.size ? Array.from(s) : [0];
  }
  function pickFrom(arr){ return arr[Math.floor(rng() * arr.length)]; }

  function reset(){
    state.phase = 'idle';
    state.score = 0;
    state.level = 1;
    state.balls = [];
    state.particles = [];
    state.popups = [];
    state.flashTime = 0;
    state.shake = 0;
    state.levelClearTimer = 0;
    state.aimAngle = -Math.PI / 2;
    buildLevel(1);
  }

  function start(){
    reset();
    state.phase = 'play';
  }

  // ---- 瞄准 / 发射 ----
  function aimAt(px, py){
    let a = Math.atan2(py - SHOOTER_Y, px - SHOOTER_X);
    // 限定在上半区（不小于 -π+0.16，不大于 -0.16）
    if (a > -0.16) a = (a > 0 && a < Math.PI / 2) ? -0.16 : (-Math.PI + 0.16);
    if (a > 0) a = -0.16;
    a = Math.max(-Math.PI + 0.16, Math.min(-0.16, a));
    state.aimAngle = a;
  }
  function nudgeAim(d){
    state.aimAngle = Math.max(-Math.PI + 0.16, Math.min(-0.16, state.aimAngle + d));
  }

  function shoot(){
    if (state.phase !== 'play') return false;
    if (state.balls.length > 0) return false;       // 一次只能有一颗在飞
    const a = state.aimAngle;
    state.balls.push({
      x: SHOOTER_X, y: SHOOTER_Y - R - 2,
      vx: Math.cos(a) * SPEED, vy: Math.sin(a) * SPEED,
      color: state.currentColor
    });
    // 换弹
    state.currentColor = state.nextColor;
    state.nextColor = pickFrom(presentColors());
    return true;
  }
  function shootAt(px, py){
    if (state.phase !== 'play') return false;
    aimAt(px, py);
    return shoot();
  }

  // ---- 飞行物理 ----
  function updateBalls(){
    if (state.balls.length === 0) return;
    const b = state.balls[0];
    const steps = 5;
    for (let s = 0; s < steps; s++){
      b.x += b.vx / steps;
      b.y += b.vy / steps;
      // 侧墙反弹
      if (b.x < R){ b.x = R; b.vx = Math.abs(b.vx); }
      if (b.x > W - R){ b.x = W - R; b.vx = -Math.abs(b.vx); }
      // 顶墙
      if (b.y - R <= GRID_TOP){
        snapBall(b); return;
      }
      // 撞泡泡
      if (hitsBubble(b)){
        snapBall(b); return;
      }
    }
  }

  function hitsBubble(b){
    const cell = nearestCell(b.x, b.y);
    const cand = [[cell.r, cell.c]].concat(neighbors(cell.r, cell.c));
    for (const [r, c] of cand){
      if (!inBounds(r, c)) continue;
      if (state.grid[r][c] === null) continue;
      const dx = b.x - cellX(r, c), dy = b.y - cellY(r);
      if (dx * dx + dy * dy <= (D * 0.9) * (D * 0.9)) return true;
    }
    return false;
  }

  function nearestCell(x, y){
    let r = Math.round((y - (GRID_TOP + R)) / ROW_H);
    r = Math.max(0, Math.min(ROWS - 1, r));
    const baseX = MARGIN_X + R + (r % 2) * (D / 2);
    let c = Math.round((x - baseX) / D);
    c = Math.max(0, Math.min(maxCol(r), c));
    return { r: r, c: c };
  }

  function snapBall(b){
    const cell = nearestCell(b.x, b.y);
    // 候选空格：自身 + 邻居，取离飞行点最近者
    let bestCell = null, bestDist = Infinity;
    const cand = [[cell.r, cell.c]].concat(neighbors(cell.r, cell.c));
    for (const [r, c] of cand){
      if (!inBounds(r, c)) continue;
      if (state.grid[r][c] !== null) continue;
      const dx = b.x - cellX(r, c), dy = b.y - cellY(r);
      const d = dx * dx + dy * dy;
      if (d < bestDist){ bestDist = d; bestCell = [r, c]; }
    }
    if (!bestCell){
      // 兜底：直接放最近格（清掉占用）
      bestCell = [cell.r, Math.min(maxCol(cell.r), cell.c)];
      if (state.grid[bestCell[0]][bestCell[1]] !== null) state.grid[bestCell[0]][bestCell[1]] = null;
    }
    state.grid[bestCell[0]][bestCell[1]] = b.color;
    state.balls = [];

    const popped = resolveMatches(bestCell[0], bestCell[1], b.color);
    if (popped){
      // 加分飘字
      state.popups.push({
        x: cellX(bestCell[0], bestCell[1]),
        y: cellY(bestCell[0]),
        text: '+' + (popped * 10 * state.level),
        life: 40, vy: -0.8
      });
    }

    // 胜负判定
    if (countBubbles() === 0){
      state.phase = 'levelclear';
      state.levelClearTimer = 70;
      state.score += 500 * state.level;
      return;
    }
    if (reachedDeadLine()){
      die();
    }
  }

  function resolveMatches(r, c, color){
    // 同色洪泛
    const cluster = [];
    const seen = new Set();
    const stack = [[r, c]];
    seen.add(r + ',' + c);
    while (stack.length){
      const [cr, cc] = stack.pop();
      if (state.grid[cr][cc] !== color) continue;
      cluster.push([cr, cc]);
      for (const [nr, nc] of neighbors(cr, cc)){
        const k = nr + ',' + nc;
        if (seen.has(k)) continue;
        if (inBounds(nr, nc) && state.grid[nr][nc] === color){
          seen.add(k); stack.push([nr, nc]);
        }
      }
    }
    if (cluster.length < 3) return 0;

    for (const [cr, cc] of cluster){
      const col = PALETTE[state.grid[cr][cc]];
      spawnBurst(cellX(cr, cc), cellY(cr), col.fill, 6);
      state.grid[cr][cc] = null;
    }
    state.score += cluster.length * 10 * state.level;
    state.shake = Math.min(6, cluster.length);

    // 悬空抖落
    const supported = computeSupported();
    let dropped = 0;
    for (let rr = 0; rr < ROWS; rr++){
      for (let cc = 0; cc <= maxCol(rr); cc++){
        if (state.grid[rr][cc] === null) continue;
        if (!supported.has(rr + ',' + cc)){
          const col = PALETTE[state.grid[rr][cc]];
          spawnBurst(cellX(rr, cc), cellY(rr), col.fill, 4);
          state.grid[rr][cc] = null;
          dropped++;
        }
      }
    }
    if (dropped > 0) state.score += dropped * 20 * state.level;
    return cluster.length;
  }

  function computeSupported(){
    const sup = new Set();
    const stack = [];
    // 顶行所有存活泡泡为锚点
    for (let c = 0; c <= maxCol(0); c++){
      if (state.grid[0][c] !== null){ sup.add('0,' + c); stack.push([0, c]); }
    }
    while (stack.length){
      const [r, c] = stack.pop();
      for (const [nr, nc] of neighbors(r, c)){
        const k = nr + ',' + nc;
        if (sup.has(k)) continue;
        if (inBounds(nr, nc) && state.grid[nr][nc] !== null){
          sup.add(k); stack.push([nr, nc]);
        }
      }
    }
    return sup;
  }

  function countBubbles(){
    let n = 0;
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c <= maxCol(r); c++)
        if (state.grid[r][c] !== null) n++;
    return n;
  }

  function reachedDeadLine(){
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c <= maxCol(r); c++)
        if (state.grid[r][c] !== null && cellY(r) + R >= DEAD_Y) return true;
    return false;
  }

  // ---- 粒子 / 飘字 ----
  function spawnBurst(x, y, color, n){
    for (let i = 0; i < n; i++){
      const a = Math.random() * Math.PI * 2;
      const sp = 1 + Math.random() * 2.4;
      state.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6,
        life: 26 + Math.random() * 10, color, size: 2 + Math.random() * 2
      });
    }
  }

  function die(){
    state.phase = 'dead';
    state.deadAt = state.elapsed;
    state.shake = 8;
    if (state.score > state.best){
      state.best = state.score;
      if (storage && typeof storage.setItem === 'function'){
        try { storage.setItem(STORAGE_KEY, String(state.best)); } catch (e) {}
      }
    }
  }

  function nextLevel(){
    state.level++;
    buildLevel(state.level);
    state.phase = 'play';
  }

  function tick(){
    state.elapsed++;
    if (state.shake > 0) state.shake--;
    if (state.flashTime > 0) state.flashTime--;

    if (state.phase === 'play'){
      updateBalls();
    } else if (state.phase === 'levelclear'){
      state.levelClearTimer--;
      if (state.levelClearTimer <= 0) nextLevel();
    }

    // 粒子
    for (const p of state.particles){
      p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life--;
    }
    state.particles = state.particles.filter(p => p.life > 0);
    // 飘字
    for (const t of state.popups){ t.y += t.vy; t.life--; }
    state.popups = state.popups.filter(t => t.life > 0);
  }

  // 给渲染层用的瞄准预览（最多一次侧墙反弹）
  function getAimPath(){
    const pts = [];
    let x = SHOOTER_X, y = SHOOTER_Y - R - 2;
    let vx = Math.cos(state.aimAngle), vy = Math.sin(state.aimAngle);
    for (let i = 0; i < 400; i++){
      x += vx * 6; y += vy * 6;
      if (x < R){ x = R; vx = Math.abs(vx); }
      if (x > W - R){ x = W - R; vx = -Math.abs(vx); }
      if (i % 3 === 0) pts.push({ x, y });
      if (y - R <= GRID_TOP){ pts.push({ x, y }); break; }
      const cell = nearestCell(x, y);
      const cand = [[cell.r, cell.c]].concat(neighbors(cell.r, cell.c));
      let hit = false;
      for (const [r, c] of cand){
        if (!inBounds(r, c) || state.grid[r][c] === null) continue;
        const dx = x - cellX(r, c), dy = y - cellY(r);
        if (dx * dx + dy * dy <= (D * 0.9) * (D * 0.9)){ hit = true; break; }
      }
      if (hit){ pts.push({ x, y }); break; }
    }
    return pts;
  }

  // 初始化：先铺一屏，让 idle 起始画面即可渲染
  buildLevel(1);

  return {
    state: state,
    PALETTE: PALETTE,
    W: W, H: H, R: R, D: D, ROW_H: ROW_H,
    COLS: COLS, ROWS: ROWS,
    MARGIN_X: MARGIN_X, GRID_TOP: GRID_TOP,
    SHOOTER_X: SHOOTER_X, SHOOTER_Y: SHOOTER_Y, DEAD_Y: DEAD_Y,
    STORAGE_KEY: STORAGE_KEY,
    maxCol: maxCol, inBounds: inBounds,
    cellX: cellX, cellY: cellY, neighbors: neighbors,
    start: start, reset: reset,
    aimAt: aimAt, nudgeAim: nudgeAim,
    shoot: shoot, shootAt: shootAt,
    tick: tick, getAimPath: getAimPath,
    countBubbles: countBubbles,
    isActive: function(){ return state.phase === 'play'; }
  };
}

return { createGame: createGame };
});
