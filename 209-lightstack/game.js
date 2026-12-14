// 209 垒光 · 满一行就化光
// 落方块（Tetromino）+「化光」低挫败机制：顶到头不直接结束，烧一枚 ✦ 化光清掉底部两行续命。
// 纯 Canvas2D / WebAudio，零外部依赖。
(function () {
'use strict';

// ---------------------------------------------------------------- 基础
var cv = document.getElementById('stage');
var ctx = cv.getContext('2d', { alpha: false });
var W = 0, H = 0, DPR = 1;

var COLS = 10, ROWS = 20;
var cell = 20, bx = 0, by = 0;      // 单格像素 / 井的左上角
var HUD_H = 60, CTRL_H = 80, PAD = 12;
var SIDE = 0, sideX = 0;            // 宽屏右侧信息栏
var NEXT_N = 2;
var BTN = [];

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function rnd(a, b) { return a + Math.random() * (b - a); }
function px(gx) { return bx + gx * cell; }
function py(gy) { return by + gy * cell; }

function layout() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  HUD_H = clamp(H * 0.098, 54, 82);
  CTRL_H = clamp(H * 0.115, 60, 96);
  PAD = clamp(Math.min(W, H) * 0.03, 8, 20);

  SIDE = (W >= 660 && W > H * 0.9) ? clamp(W * 0.15, 100, 156) : 0;
  NEXT_N = SIDE ? 3 : 2;

  var availH = H - HUD_H - CTRL_H - PAD * 1.2;
  var gap = SIDE ? clamp(W * 0.022, 10, 22) : 0;
  var availW = W - PAD * 2 - (SIDE ? SIDE + gap : 0);
  cell = Math.max(8, Math.floor(Math.min(availH / ROWS, availW / COLS)));

  var bw = cell * COLS, bh = cell * ROWS;
  var totalW = bw + (SIDE ? gap + SIDE : 0);
  bx = Math.round((W - totalW) / 2);
  by = Math.round(HUD_H + (H - HUD_H - CTRL_H - bh) / 2);
  sideX = bx + bw + gap;

  layoutButtons();
  // 特效用的是像素坐标，尺寸变了就直接清掉，免得留在错位置（铁律：resize 重算缓存坐标）
  if (S) { S.parts.length = 0; S.popups.length = 0; }
}

function layoutButtons() {
  var keys = [['left', '◀'], ['rot', '↻'], ['right', '▶'], ['drop', '⤓'], ['light', '✦']];
  var n = keys.length;
  var gap = clamp(W * 0.02, 6, 14);
  var totalW = Math.min(W - PAD * 2, 540);
  var bw = (totalW - gap * (n - 1)) / n;
  var bh = Math.min(CTRL_H * 0.8, bw * 0.9);
  var x0 = (W - totalW) / 2, y0 = H - CTRL_H + (CTRL_H - bh) / 2;
  BTN.length = 0;
  for (var i = 0; i < n; i++) {
    BTN.push({ key: keys[i][0], label: keys[i][1], x: x0 + i * (bw + gap), y: y0, w: bw, h: bh, lit: 0 });
  }
}

// ---------------------------------------------------------------- 声音
var AC = null, muted = false, master = null;
function audio() {
  if (muted) return null;
  if (!AC) {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) { muted = true; return null; }
    AC = new C();
    master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination);
  }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
var PENTA = [261.63, 293.66, 329.63, 392.00, 440.00];
function tone(freq, dur, type, vol, delay) {
  var ac = audio(); if (!ac) return;
  var t0 = ac.currentTime + (delay || 0);
  var o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol || 0.14, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 0.2));
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + (dur || 0.2) + 0.05);
}
function sMove() { tone(300, 0.05, 'triangle', 0.05); }
function sRot() { tone(430, 0.06, 'triangle', 0.06); }
function sLock() { tone(146, 0.11, 'sine', 0.13); tone(98, 0.14, 'sine', 0.07, 0.01); }
function sClear(n) {
  for (var i = 0; i < n; i++) {
    var f = PENTA[i % 5] * (n >= 4 ? 2 : 1.5);
    tone(f, 0.26, 'sine', 0.15, i * 0.06);
    tone(f * 2, 0.14, 'triangle', 0.05, i * 0.06 + 0.01);
  }
}
function sLight() { tone(523.25, 0.3, 'sine', 0.14); tone(659.25, 0.36, 'sine', 0.1, 0.07); tone(783.99, 0.4, 'sine', 0.07, 0.15); }
function sLevel() { for (var i = 0; i < 5; i++) tone(PENTA[i] * 2, 0.32, 'triangle', 0.09, i * 0.08); }
function sOver() { [392, 329.63, 261.63].forEach(function (f, i) { tone(f, 0.8, 'sine', 0.12, i * 0.16); }); }

document.getElementById('snd').addEventListener('click', function (e) {
  e.stopPropagation();
  muted = !muted;
  this.textContent = muted ? '🔇' : '🔊';
  if (!muted) tone(440, 0.14, 'sine', 0.12);
});

// ---------------------------------------------------------------- 形状
// 每种方块 4 个朝向，坐标在 4×4 框里
var SHAPES = [
  [ // I
    [[0,1],[1,1],[2,1],[3,1]], [[2,0],[2,1],[2,2],[2,3]],
    [[0,2],[1,2],[2,2],[3,2]], [[1,0],[1,1],[1,2],[1,3]]
  ],
  [ // J
    [[0,0],[0,1],[1,1],[2,1]], [[1,0],[2,0],[1,1],[1,2]],
    [[0,1],[1,1],[2,1],[2,2]], [[1,0],[1,1],[0,2],[1,2]]
  ],
  [ // L
    [[2,0],[0,1],[1,1],[2,1]], [[1,0],[1,1],[1,2],[2,2]],
    [[0,1],[1,1],[2,1],[0,2]], [[0,0],[1,0],[1,1],[1,2]]
  ],
  [ // O
    [[1,0],[2,0],[1,1],[2,1]], [[1,0],[2,0],[1,1],[2,1]],
    [[1,0],[2,0],[1,1],[2,1]], [[1,0],[2,0],[1,1],[2,1]]
  ],
  [ // S
    [[1,0],[2,0],[0,1],[1,1]], [[1,0],[1,1],[2,1],[2,2]],
    [[1,1],[2,1],[0,2],[1,2]], [[0,0],[0,1],[1,1],[1,2]]
  ],
  [ // T
    [[1,0],[0,1],[1,1],[2,1]], [[1,0],[1,1],[2,1],[1,2]],
    [[0,1],[1,1],[2,1],[1,2]], [[1,0],[0,1],[1,1],[1,2]]
  ],
  [ // Z
    [[0,0],[1,0],[1,1],[2,1]], [[2,0],[1,1],[2,1],[1,2]],
    [[0,1],[1,1],[1,2],[2,2]], [[1,0],[0,1],[1,1],[0,2]]
  ]
];
var HUES = [186, 214, 30, 47, 142, 286, 6];
var KICKS = [[0,0],[-1,0],[1,0],[-2,0],[2,0],[0,-1],[-1,-1],[1,-1]];
var LINE_SCORE = [0, 100, 300, 500, 800];

var STAGES = [
  { lv: 1,  name: '微光' },
  { lv: 3,  name: '一线' },
  { lv: 5,  name: '流光' },
  { lv: 7,  name: '星带' },
  { lv: 9,  name: '银河' },
  { lv: 12, name: '极光' }
];

// ---------------------------------------------------------------- 状态
var S = null;
var grid = [];

function newGrid() {
  grid.length = 0;
  for (var y = 0; y < ROWS; y++) {
    var row = [];
    for (var x = 0; x < COLS; x++) row.push(0);
    grid.push(row);
  }
}

S = {
  phase: 'title',        // title | play | over
  piece: null, bag: [], next: [],
  dropMs: 800, acc: 0, soft: false,
  grounded: false, lockT: 0, lockReset: 0,
  clearing: null,        // {rows, t, light, resume}
  score: 0, lines: 0, level: 1, stage: 0,
  combo: 0, quads: 0,
  charge: 1, chargeP: 0,
  held: null, heldT: 0, heldRep: 0,
  banner: null, popups: [], parts: [],
  shake: 0, flash: 0, glow: 0,
  bestScore: 0, bestLines: 0, newRec: false,
  paused: false, t: 0
};
try {
  S.bestScore = parseInt(localStorage.getItem('lightstack_best_score') || '0', 10) || 0;
  S.bestLines = parseInt(localStorage.getItem('lightstack_best_lines') || '0', 10) || 0;
} catch (e) {}

var stars = [];
for (var si = 0; si < 80; si++) {
  stars.push({ x: Math.random(), y: Math.random(), r: rnd(0.5, 1.5), p: rnd(0, 6.28), s: rnd(0.5, 1.7) });
}

function warmth() { return clamp((S.level - 1) / 12, 0, 1); }

function stageName() { return STAGES[S.stage].name; }
function checkStage() {
  var s = S.stage;
  while (s + 1 < STAGES.length && S.level >= STAGES[s + 1].lv) s++;
  if (s !== S.stage) { S.stage = s; return true; }
  return false;
}

function reset() {
  newGrid();
  S.piece = null; S.bag.length = 0; S.next.length = 0;
  for (var i = 0; i < 4; i++) S.next.push(pull());
  S.dropMs = 800; S.acc = 0; S.soft = false;
  S.grounded = false; S.lockT = 0; S.lockReset = 0;
  S.clearing = null;
  S.score = 0; S.lines = 0; S.level = 1; S.stage = 0;
  S.combo = 0; S.quads = 0;
  S.charge = 1; S.chargeP = 0;
  S.held = null; S.heldT = 0; S.heldRep = 0;
  S.banner = null; S.popups.length = 0; S.parts.length = 0;
  S.shake = 0; S.flash = 0; S.glow = 0;
  S.newRec = false; S.paused = false;
  spawn();
}

// 七连袋随机，避免连续憋同一块
function pull() {
  if (!S.bag.length) {
    S.bag = [0, 1, 2, 3, 4, 5, 6];
    for (var i = S.bag.length - 1; i > 0; i--) {
      var j = (Math.random() * (i + 1)) | 0, tmp = S.bag[i];
      S.bag[i] = S.bag[j]; S.bag[j] = tmp;
    }
  }
  return S.bag.pop();
}

// ---------------------------------------------------------------- 规则
function collide(t, r, ox, oy) {
  var sh = SHAPES[t][r];
  for (var i = 0; i < 4; i++) {
    var x = ox + sh[i][0], y = oy + sh[i][1];
    if (x < 0 || x >= COLS || y >= ROWS) return true;
    if (y >= 0 && grid[y][x]) return true;
  }
  return false;
}

function spawn() {
  var t = S.next.shift();
  S.next.push(pull());
  S.piece = { t: t, r: 0, x: 3, y: -1, spin: 0 };
  S.grounded = false; S.lockT = 0; S.lockReset = 0; S.acc = 0;
  if (collide(t, 0, 3, -1)) {
    // 顶到头：烧一枚化光续命，没有就结算
    if (S.charge > 0) {
      S.charge--;
      clearBottom(2);
      S.flash = 0.8; S.shake = 1;
      setBanner('化光 -1 · 底部两行化作光', '还能接着垒');
      sLight();
      if (collide(t, 0, 3, -1)) { gameOver(); }
    } else {
      gameOver();
    }
  }
}

function tryMove(dx, dy) {
  var p = S.piece; if (!p) return false;
  if (collide(p.t, p.r, p.x + dx, p.y + dy)) return false;
  p.x += dx; p.y += dy;
  if (S.grounded && S.lockReset < 12) { S.lockT = 0; S.lockReset++; }
  return true;
}

function rotate(dir) {
  var p = S.piece; if (!p) return false;
  var nr = (p.r + dir + 4) % 4;
  for (var i = 0; i < KICKS.length; i++) {
    var kx = KICKS[i][0], ky = KICKS[i][1];
    if (!collide(p.t, nr, p.x + kx, p.y + ky)) {
      p.r = nr; p.x += kx; p.y += ky; p.spin = 1;
      if (S.grounded && S.lockReset < 12) { S.lockT = 0; S.lockReset++; }
      sRot();
      return true;
    }
  }
  return false;
}

function ghostY() {
  var p = S.piece; if (!p) return 0;
  var y = p.y;
  while (!collide(p.t, p.r, p.x, y + 1)) y++;
  return y;
}

function hardDrop() {
  var p = S.piece; if (!p || S.clearing) return;
  var dist = 0;
  while (tryMove(0, 1)) dist++;
  if (dist > 0) { S.score += dist * 2; }
  var gy = p.y;
  for (var i = 0; i < 4; i++) {
    var sh = SHAPES[p.t][p.r][i];
    burst(px(p.x + sh[0]) + cell / 2, py(gy + sh[1]) + cell * 0.9, HUES[p.t], 3, 0.7);
  }
  S.shake = Math.max(S.shake, 0.35);
  lockPiece();
}

function lockPiece() {
  var p = S.piece; if (!p) return;
  var sh = SHAPES[p.t][p.r];
  for (var i = 0; i < 4; i++) {
    var x = p.x + sh[i][0], y = p.y + sh[i][1];
    if (y >= 0 && y < ROWS && x >= 0 && x < COLS) grid[y][x] = p.t + 1;
  }
  S.piece = null;
  S.grounded = false; S.lockT = 0; S.lockReset = 0;
  sLock();

  var full = [];
  for (var y2 = 0; y2 < ROWS; y2++) {
    var ok = true;
    for (var x2 = 0; x2 < COLS; x2++) if (!grid[y2][x2]) { ok = false; break; }
    if (ok) full.push(y2);
  }

  if (full.length) {
    scoreLines(full);
    S.clearing = { rows: full, t: 0, light: false, resume: 'spawn' };
  } else {
    S.combo = 0;
    spawn();
  }
}

function scoreLines(rows) {
  var n = rows.length;
  S.combo++;
  var mul = Math.min(3, S.combo);
  var gain = LINE_SCORE[n] * S.level * mul;
  S.score += gain;
  S.lines += n;

  // 消行特效
  var midY = py(rows[Math.floor(n / 2)]) + cell / 2;
  for (var i = 0; i < rows.length; i++) {
    for (var x = 0; x < COLS; x++) {
      var hue = (grid[rows[i]][x] || 1) - 1;
      burst(px(x) + cell / 2, py(rows[i]) + cell / 2, HUES[hue] || 44, 4, 1.1);
    }
  }
  popup(bx + cell * COLS / 2, midY, '+' + gain + (mul > 1 ? ' ×' + mul : ''), n >= 4 ? 44 : 168);
  S.glow = 1;
  sClear(n);
  if (n >= 4) {
    S.quads++;
    setBanner('四行齐光', '+' + gain);
    S.shake = 1; S.flash = 0.55;
  } else if (mul > 1) {
    setBanner('连消 ×' + mul, '');
  }

  // 攒化光：每 6 行一枚，最多 3 枚
  S.chargeP += n;
  while (S.chargeP >= 6) {
    S.chargeP -= 6;
    if (S.charge < 3) {
      S.charge++;
      setBanner('攒到一枚 ✦ 化光', '顶到头会自动用掉一枚');
      sLight();
    } else {
      S.score += 200 * S.level;
      popup(bx + cell * COLS / 2, midY - cell, '化光满了 +' + (200 * S.level), 44);
    }
  }

  // 升级
  var lv = clamp(1 + Math.floor(S.lines / 10), 1, 15);
  if (lv !== S.level) {
    S.level = lv;
    S.dropMs = Math.max(85, 800 - (S.level - 1) * 55);
    if (checkStage()) setBanner('等级 ' + S.level + ' · ' + stageName(), '掉得更快了');
    else setBanner('等级 ' + S.level, '');
    sLevel();
  }
}

// 直接把 rows 抽掉、上面整体落下来（一次性重建，避免边删边插导致索引错位）
function removeRows(rows) {
  var kill = {};
  for (var i = 0; i < rows.length; i++) kill[rows[i]] = 1;
  var kept = [];
  for (var y = 0; y < ROWS; y++) if (!kill[y]) kept.push(grid[y]);
  var blanks = ROWS - kept.length;
  grid.length = 0;
  for (var k = 0; k < blanks; k++) {
    var row = [];
    for (var x = 0; x < COLS; x++) row.push(0);
    grid.push(row);
  }
  for (var j = 0; j < kept.length; j++) grid.push(kept[j]);
}

function bottomRows(n) {
  var out = [];
  for (var y = ROWS - 1; y >= 0 && out.length < n; y--) {
    var any = false;
    for (var x = 0; x < COLS; x++) if (grid[y][x]) { any = true; break; }
    if (any) out.push(y);
  }
  if (!out.length) out.push(ROWS - 1);
  return out;
}

function clearBottom(n) {
  var rows = bottomRows(n);
  for (var i = 0; i < rows.length; i++) {
    for (var x = 0; x < COLS; x++) {
      if (grid[rows[i]][x]) burst(px(x) + cell / 2, py(rows[i]) + cell / 2, 44, 4, 1.0);
    }
  }
  removeRows(rows);
}

// 手动化光：把底部（有方块的）两行化掉
function useLight() {
  if (S.phase !== 'play' || S.clearing || S.paused) return;
  if (S.charge <= 0) { setBanner('还没有 ✦ 化光', '消 6 行攒一枚'); tone(180, 0.16, 'sine', 0.1); return; }
  var rows = bottomRows(2);
  var empty = true;
  for (var i = 0; i < rows.length; i++) {
    for (var x = 0; x < COLS; x++) if (grid[rows[i]][x]) { empty = false; break; }
  }
  if (empty) { setBanner('底下还是空的', '先垒一点再化'); tone(180, 0.16, 'sine', 0.1); return; }
  S.charge--;
  S.clearing = { rows: rows, t: 0, light: true, resume: 'keep' };
  for (var j = 0; j < rows.length; j++) {
    for (var x2 = 0; x2 < COLS; x2++) {
      if (grid[rows[j]][x2]) burst(px(x2) + cell / 2, py(rows[j]) + cell / 2, 44, 5, 1.1);
    }
  }
  S.glow = 1; S.flash = 0.4;
  setBanner('底部两行化作光', '剩 ' + S.charge + ' 枚 ✦');
  sLight();
}

function gameOver() {
  S.phase = 'over';
  S.piece = null;
  S.newRec = false;
  if (S.score > S.bestScore) { S.bestScore = S.score; S.newRec = true; }
  if (S.lines > S.bestLines) { S.bestLines = S.lines; S.newRec = true; }
  try {
    localStorage.setItem('lightstack_best_score', String(S.bestScore));
    localStorage.setItem('lightstack_best_lines', String(S.bestLines));
  } catch (e) {}
  sOver();
}

// ---------------------------------------------------------------- 特效
function burst(x, y, hue, n, pw) {
  for (var i = 0; i < n; i++) {
    var a = Math.random() * 6.283, sp = rnd(0.5, 3.0) * (pw || 1);
    S.parts.push({
      x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.4,
      r: rnd(1.1, 3.0), life: 1, dec: rnd(0.014, 0.032), hue: hue + rnd(-12, 12)
    });
  }
  if (S.parts.length > 460) S.parts.splice(0, S.parts.length - 460);
}
function popup(x, y, text, hue) {
  S.popups.push({ x: x, y: y, text: text, life: 1, hue: hue });
  if (S.popups.length > 12) S.popups.shift();
}
function setBanner(text, sub) { S.banner = { text: text, sub: sub || '', life: 1 }; }

// ---------------------------------------------------------------- 输入
function primary() {
  audio();
  if (S.phase === 'title' || S.phase === 'over') { reset(); S.phase = 'play'; return true; }
  if (S.paused) { S.paused = false; last = performance.now(); return true; }
  return false;
}

function act(key) {
  if (S.phase !== 'play' || S.paused) return;
  if (key === 'light') { useLight(); return; }
  if (S.clearing) return;
  if (key === 'left') { if (tryMove(-1, 0)) sMove(); }
  else if (key === 'right') { if (tryMove(1, 0)) sMove(); }
  else if (key === 'rot') { rotate(1); }
  else if (key === 'rotccw') { rotate(-1); }
  else if (key === 'drop') { hardDrop(); }
}

function hitBtn(x, y) {
  for (var i = 0; i < BTN.length; i++) {
    var b = BTN[i];
    if (x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 8 && y <= b.y + b.h + 8) return b;
  }
  return null;
}

var gest = null;   // 棋盘上的拖动手势

function onDown(x, y) {
  if (S.phase !== 'play') { primary(); return; }
  if (S.paused) { primary(); return; }
  var b = hitBtn(x, y);
  if (b) {
    b.lit = 1;
    S.held = b.key; S.heldT = 0; S.heldRep = 0;
    if (b.key === 'drop') { S.soft = true; }
    else act(b.key);
    return;
  }
  gest = { x0: x, y0: y, px0: S.piece ? S.piece.x : 0, moved: false, t0: S.t };
}

function onMove(x, y) {
  if (!gest || S.phase !== 'play') return;
  var dx = x - gest.x0, dy = y - gest.y0;
  if (!gest.moved && dy > cell * 1.6 && Math.abs(dx) < cell * 0.9) {
    gest.moved = true; gest.dropped = true;
    act('drop');
    return;
  }
  if (gest.dropped) return;
  var want = gest.px0 + Math.round(dx / cell);
  var guard = 0;
  while (S.piece && S.piece.x !== want && guard++ < COLS) {
    var dir = want > S.piece.x ? 1 : -1;
    if (!tryMove(dir, 0)) break;
    sMove();
    gest.moved = true;
  }
  if (Math.abs(dx) > cell * 0.5 || Math.abs(dy) > cell * 0.9) gest.moved = true;
}

function onUp() {
  if (S.held === 'drop') {
    S.soft = false;
    if (S.heldT < 0.2) act('drop');
  }
  S.held = null; S.heldT = 0; S.heldRep = 0;
  if (gest) {
    if (!gest.moved && S.phase === 'play') act('rot');
    gest = null;
  }
}

cv.addEventListener('touchstart', function (e) {
  e.preventDefault();
  var t = e.changedTouches[0];
  onDown(t.clientX, t.clientY);
}, { passive: false });
cv.addEventListener('touchmove', function (e) {
  e.preventDefault();
  var t = e.changedTouches[0];
  onMove(t.clientX, t.clientY);
}, { passive: false });
cv.addEventListener('touchend', function (e) { e.preventDefault(); onUp(); }, { passive: false });
cv.addEventListener('touchcancel', function (e) { e.preventDefault(); onUp(); }, { passive: false });

var mouseDown = false;
cv.addEventListener('mousedown', function (e) { mouseDown = true; onDown(e.clientX, e.clientY); });
window.addEventListener('mousemove', function (e) { if (mouseDown) onMove(e.clientX, e.clientY); });
window.addEventListener('mouseup', function () { if (mouseDown) { mouseDown = false; onUp(); } });

window.addEventListener('keydown', function (e) {
  var k = e.key;
  if (k === ' ') {
    e.preventDefault();
    if (S.phase === 'play' && !S.paused) act('drop'); else primary();
    return;
  }
  if (k === 'Enter') { e.preventDefault(); primary(); return; }
  if (k === 'p' || k === 'P') { if (S.phase === 'play') S.paused = !S.paused; return; }
  if (S.phase !== 'play') { if (k.indexOf('Arrow') === 0) { e.preventDefault(); primary(); } return; }
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') { e.preventDefault(); act('left'); }
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') { e.preventDefault(); act('right'); }
  else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'x' || k === 'X') { e.preventDefault(); act('rot'); }
  else if (k === 'z' || k === 'Z') { e.preventDefault(); act('rotccw'); }
  else if (k === 'ArrowDown' || k === 's' || k === 'S') { e.preventDefault(); S.soft = true; }
  else if (k === 'c' || k === 'C' || k === 'f' || k === 'F') { e.preventDefault(); act('light'); }
});
window.addEventListener('keyup', function (e) {
  var k = e.key;
  if (k === 'ArrowDown' || k === 's' || k === 'S') S.soft = false;
});
document.addEventListener('visibilitychange', function () {
  if (document.hidden && S.phase === 'play') S.paused = true;
});
window.addEventListener('blur', function () { S.soft = false; S.held = null; });

// ---------------------------------------------------------------- 更新
function update(dt) {
  S.t += dt;
  for (var i = 0; i < stars.length; i++) stars[i].p += dt * stars[i].s * 0.8;

  var j;
  for (j = S.parts.length - 1; j >= 0; j--) {
    var p = S.parts[j];
    p.x += p.vx; p.y += p.vy; p.vx *= 0.955; p.vy = p.vy * 0.955 + 0.05;
    p.life -= p.dec;
    if (p.life <= 0) S.parts.splice(j, 1);
  }
  for (j = S.popups.length - 1; j >= 0; j--) {
    S.popups[j].y -= dt * 28; S.popups[j].life -= dt * 1.0;
    if (S.popups[j].life <= 0) S.popups.splice(j, 1);
  }
  if (S.banner) { S.banner.life -= dt * 0.62; if (S.banner.life <= 0) S.banner = null; }
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 2.6);
  if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 2.0);
  if (S.glow > 0) S.glow = Math.max(0, S.glow - dt * 1.6);
  for (j = 0; j < BTN.length; j++) if (BTN[j].lit > 0) BTN[j].lit = Math.max(0, BTN[j].lit - dt * 3.2);
  if (S.piece && S.piece.spin > 0) S.piece.spin = Math.max(0, S.piece.spin - dt * 5);

  if (S.phase !== 'play' || S.paused) return;

  // 按住左右：短暂延迟后连发
  if (S.held === 'left' || S.held === 'right') {
    S.heldT += dt;
    while (S.heldT > 0.2 + S.heldRep * 0.055) { act(S.held); S.heldRep++; }
  } else if (S.held === 'drop') {
    S.heldT += dt;
  }

  // 消行动画
  if (S.clearing) {
    S.clearing.t += dt;
    if (S.clearing.t >= 0.24) {
      removeRows(S.clearing.rows);
      var resume = S.clearing.resume;
      S.clearing = null;
      if (resume === 'spawn') spawn();
    }
    return;
  }

  if (!S.piece) { spawn(); return; }

  // 下落
  var step = S.soft ? Math.max(26, S.dropMs * 0.1) : S.dropMs;
  S.acc += dt * 1000;
  var guard = 0;
  while (S.acc >= step && guard++ < 24) {
    S.acc -= step;
    if (tryMove(0, 1)) {
      S.grounded = false;
      if (S.soft) S.score += 1;
    } else {
      S.grounded = true;
      break;
    }
  }

  // 落地锁定（有一点缓冲，能再挪一下）
  if (S.grounded || (S.piece && collide(S.piece.t, S.piece.r, S.piece.x, S.piece.y + 1))) {
    S.grounded = true;
    S.lockT += dt;
    if (S.lockT >= (S.soft ? 0.12 : 0.42) || S.lockReset >= 12) lockPiece();
  } else {
    S.lockT = 0;
  }
}

// ---------------------------------------------------------------- 绘制
function roundRect(x, y, w, h, r) {
  if (w < 2 * r) r = w / 2;
  if (h < 2 * r) r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawBlock(x, y, s, hue, alpha, live) {
  var a = alpha === undefined ? 1 : alpha;
  var w = warmth();
  var r = Math.max(2, s * 0.17);
  var inset = Math.max(1, s * 0.055);
  roundRect(x + inset, y + inset, s - inset * 2, s - inset * 2, r);
  ctx.fillStyle = 'hsla(' + hue + ',' + (68 + w * 12) + '%,' + (48 + w * 6) + '%,' + a + ')';
  ctx.fill();
  // 上方高光，像一层光皮
  roundRect(x + s * 0.2, y + s * 0.17, s * 0.6, s * 0.24, r * 0.55);
  ctx.fillStyle = 'hsla(' + hue + ',95%,' + (82 + w * 6) + '%,' + (a * 0.55) + ')';
  ctx.fill();
  ctx.strokeStyle = 'hsla(' + hue + ',95%,80%,' + (a * (live ? 0.55 : 0.3)) + ')';
  ctx.lineWidth = 1;
  roundRect(x + inset, y + inset, s - inset * 2, s - inset * 2, r);
  ctx.stroke();
}

function drawBG() {
  var w = warmth();
  var g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgb(' + (8 + w * 16) + ',' + (10 + w * 10) + ',' + (18 + w * 6) + ')');
  g.addColorStop(1, 'rgb(' + (4 + w * 9) + ',' + (5 + w * 5) + ',' + (10 + w * 4) + ')');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (var i = 0; i < stars.length; i++) {
    var s = stars[i];
    var a = (0.16 + 0.28 * w) * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(s.p)));
    ctx.fillStyle = 'rgba(200,225,255,' + a.toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, 6.283); ctx.fill();
  }
}

function drawWell() {
  var bw = cell * COLS, bh = cell * ROWS;
  ctx.fillStyle = 'rgba(120,165,220,.05)';
  roundRect(bx - 4, by - 4, bw + 8, bh + 8, 10); ctx.fill();
  var gl = 0.14 + S.glow * 0.4;
  ctx.strokeStyle = 'rgba(160,205,255,' + gl.toFixed(3) + ')';
  ctx.lineWidth = 1.3;
  roundRect(bx - 4, by - 4, bw + 8, bh + 8, 10); ctx.stroke();

  ctx.strokeStyle = 'rgba(150,190,235,.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (var x = 1; x < COLS; x++) { ctx.moveTo(px(x), by); ctx.lineTo(px(x), by + bh); }
  for (var y = 1; y < ROWS; y++) { ctx.moveTo(bx, py(y)); ctx.lineTo(bx + bw, py(y)); }
  ctx.stroke();
}

function drawSettled() {
  var flashRows = {};
  if (S.clearing) {
    var k = clamp(S.clearing.t / 0.24, 0, 1);
    for (var i = 0; i < S.clearing.rows.length; i++) flashRows[S.clearing.rows[i]] = k;
  }
  for (var y = 0; y < ROWS; y++) {
    var f = flashRows[y];
    for (var x = 0; x < COLS; x++) {
      var v = grid[y][x];
      if (!v) continue;
      if (f !== undefined) {
        var sh = 1 - f * 0.8;
        var s2 = cell * sh, off = (cell - s2) / 2;
        drawBlock(px(x) + off, py(y) + off, s2, 44, 1 - f * 0.5, true);
      } else {
        drawBlock(px(x), py(y), cell, HUES[v - 1], 1, false);
      }
    }
    if (f !== undefined) {
      ctx.fillStyle = 'rgba(255,248,230,' + (0.5 * (1 - Math.abs(f - 0.35) * 1.6)).toFixed(3) + ')';
      ctx.fillRect(bx, py(y), cell * COLS, cell);
    }
  }
}

function drawPiece() {
  var p = S.piece; if (!p) return;
  var sh = SHAPES[p.t][p.r], hue = HUES[p.t];
  var gy = ghostY();

  // 落点所在列的淡淡提示
  var cols = {};
  for (var i = 0; i < 4; i++) cols[p.x + sh[i][0]] = 1;
  ctx.fillStyle = 'hsla(' + hue + ',80%,70%,.05)';
  for (var c in cols) {
    var cxp = px(parseInt(c, 10));
    ctx.fillRect(cxp, by, cell, cell * ROWS);
  }

  // 落点虚影
  if (gy > p.y) {
    for (i = 0; i < 4; i++) {
      var gxx = px(p.x + sh[i][0]), gyy = py(gy + sh[i][1]);
      if (gy + sh[i][1] < 0) continue;
      ctx.strokeStyle = 'hsla(' + hue + ',85%,72%,.34)';
      ctx.lineWidth = 1.4;
      roundRect(gxx + cell * 0.1, gyy + cell * 0.1, cell * 0.8, cell * 0.8, Math.max(2, cell * 0.14));
      ctx.stroke();
    }
  }

  // 本体（带一层柔光）
  for (i = 0; i < 4; i++) {
    var x = p.x + sh[i][0], y = p.y + sh[i][1];
    if (y < 0) continue;
    var bxx = px(x), byy = py(y);
    var g = ctx.createRadialGradient(bxx + cell / 2, byy + cell / 2, 0, bxx + cell / 2, byy + cell / 2, cell * 1.15);
    g.addColorStop(0, 'hsla(' + hue + ',95%,72%,' + (0.3 + p.spin * 0.25) + ')');
    g.addColorStop(1, 'hsla(' + hue + ',95%,60%,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(bxx + cell / 2, byy + cell / 2, cell * 1.15, 0, 6.283); ctx.fill();
    drawBlock(bxx, byy, cell, hue, 1, true);
  }
}

function drawFX() {
  var i, o;
  for (i = 0; i < S.parts.length; i++) {
    o = S.parts[i];
    ctx.fillStyle = 'hsla(' + o.hue + ',95%,76%,' + (o.life * 0.85).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(o.x, o.y, o.r * o.life, 0, 6.283); ctx.fill();
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (i = 0; i < S.popups.length; i++) {
    o = S.popups[i];
    ctx.font = '700 ' + Math.round(clamp(cell * 0.86, 14, 26)) + 'px -apple-system, sans-serif';
    ctx.fillStyle = 'hsla(' + o.hue + ',95%,84%,' + clamp(o.life, 0, 1).toFixed(3) + ')';
    ctx.fillText(o.text, o.x, o.y);
  }
}

function miniSize() { return clamp(cell * 0.52, 7, 15); }
function drawMini(t, cxp, cyp, s) {
  var sh = SHAPES[t][0];
  var minx = 9, maxx = -9, miny = 9, maxy = -9;
  for (var i = 0; i < 4; i++) {
    minx = Math.min(minx, sh[i][0]); maxx = Math.max(maxx, sh[i][0]);
    miny = Math.min(miny, sh[i][1]); maxy = Math.max(maxy, sh[i][1]);
  }
  var w = (maxx - minx + 1) * s, h = (maxy - miny + 1) * s;
  var ox = cxp - w / 2 - minx * s, oy = cyp - h / 2 - miny * s;
  for (i = 0; i < 4; i++) drawBlock(ox + sh[i][0] * s, oy + sh[i][1] * s, s, HUES[t], 0.92, false);
}

function drawSidePanel() {
  var s = clamp(SIDE * 0.16, 9, 18);
  var x = sideX, w = SIDE;
  var top = by + 6;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '600 ' + Math.round(clamp(H * 0.019, 12, 15)) + 'px -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(180,205,235,.6)';
  ctx.fillText('下一个', x + 4, top);

  var boxH = s * 4.2;
  for (var i = 0; i < NEXT_N && i < S.next.length; i++) {
    var cy0 = top + 22 + boxH / 2 + i * (boxH + 8);
    ctx.fillStyle = 'rgba(140,180,230,.05)';
    roundRect(x, cy0 - boxH / 2, w, boxH, 8); ctx.fill();
    drawMini(S.next[i], x + w / 2, cy0, i === 0 ? s * 1.15 : s * 0.9);
  }

  var hy = top + 22 + (boxH + 8) * NEXT_N + 26;
  ctx.font = '500 ' + Math.round(clamp(H * 0.018, 11, 14)) + 'px -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(175,200,230,.55)';
  var hints = ['← → 移动', '↑ 转向', '空格 速落', 'C 化光'];
  for (var j = 0; j < hints.length; j++) ctx.fillText(hints[j], x + 4, hy + j * clamp(H * 0.028, 18, 24));
}

function drawNextInHUD() {
  var s = miniSize();
  var right = W - PAD - 46;
  var boxW = s * 4.4;
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.font = '500 ' + Math.round(clamp(H * 0.016, 10, 13)) + 'px -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(180,205,235,.5)';
  ctx.fillText('下一个', right - boxW * NEXT_N - 6, HUD_H * 0.36);
  for (var i = 0; i < NEXT_N && i < S.next.length; i++) {
    var cx0 = right - boxW * (NEXT_N - i) + boxW / 2;
    drawMini(S.next[i], cx0, HUD_H * 0.4, i === 0 ? s : s * 0.82);
  }
}

function drawHUD() {
  var fs = clamp(H * 0.024, 13, 18);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '700 ' + Math.round(fs * 1.5) + 'px -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(238,246,255,.96)';
  ctx.fillText(String(S.score), PAD, HUD_H * 0.36);

  ctx.font = '500 ' + Math.round(fs * 0.86) + 'px -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(180,205,235,.72)';
  var line2 = '等级 ' + S.level + ' · ' + stageName() + '   行 ' + S.lines;
  if (S.combo > 1) line2 += '   连消 ×' + Math.min(3, S.combo);
  ctx.fillText(line2, PAD, HUD_H * 0.72);

  // 化光存量
  var sx = PAD, sy = HUD_H * 0.72;
  var w2 = ctx.measureText(line2).width;
  sx = PAD + w2 + 14;
  if (sx + 60 > W - PAD - 46 && !SIDE) { sx = PAD; sy = HUD_H * 0.72; }
  ctx.font = '600 ' + Math.round(fs * 0.9) + 'px -apple-system, sans-serif';
  for (var i = 0; i < 3; i++) {
    var on = i < S.charge;
    ctx.fillStyle = on ? 'hsla(46,95%,72%,.95)' : 'rgba(255,255,255,.13)';
    ctx.fillText('✦', sx + i * fs * 1.05, sy);
  }

  if (SIDE) {
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(180,205,235,.55)';
    ctx.font = '500 ' + Math.round(fs * 0.82) + 'px -apple-system, sans-serif';
    ctx.fillText('最佳 ' + S.bestScore + ' 分 / ' + S.bestLines + ' 行', W - PAD - 46, HUD_H * 0.72);
    drawSidePanel();
  } else {
    drawNextInHUD();
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(180,205,235,.5)';
    ctx.font = '500 ' + Math.round(fs * 0.76) + 'px -apple-system, sans-serif';
    ctx.fillText('最佳 ' + S.bestScore, W - PAD - 46, HUD_H * 0.76);
  }
}

function drawCtrl() {
  for (var i = 0; i < BTN.length; i++) {
    var b = BTN[i];
    var hot = b.lit > 0 || S.held === b.key;
    var isLight = b.key === 'light';
    var ready = isLight && S.charge > 0;
    ctx.fillStyle = hot ? 'rgba(190,220,255,.20)' : (ready ? 'hsla(46,80%,70%,.10)' : 'rgba(160,195,240,.075)');
    roundRect(b.x, b.y, b.w, b.h, Math.max(8, b.h * 0.26)); ctx.fill();
    ctx.strokeStyle = ready ? 'hsla(46,90%,74%,.4)' : 'rgba(180,210,245,.16)';
    ctx.lineWidth = 1.2;
    roundRect(b.x, b.y, b.w, b.h, Math.max(8, b.h * 0.26)); ctx.stroke();

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 ' + Math.round(b.h * 0.42) + 'px -apple-system, sans-serif';
    ctx.fillStyle = isLight
      ? (ready ? 'hsla(46,95%,78%,.95)' : 'rgba(255,255,255,.28)')
      : 'rgba(225,238,255,' + (hot ? 0.98 : 0.8) + ')';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
    if (isLight && S.charge > 0) {
      ctx.font = '600 ' + Math.round(b.h * 0.22) + 'px -apple-system, sans-serif';
      ctx.fillStyle = 'hsla(46,90%,80%,.8)';
      ctx.fillText('×' + S.charge, b.x + b.w * 0.78, b.y + b.h * 0.76);
    }
  }
}

function drawBanner() {
  if (!S.banner) return;
  var a = clamp(S.banner.life * 1.6, 0, 1);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  var y = by + cell * ROWS * 0.12;
  ctx.font = '700 ' + Math.round(clamp(H * 0.031, 16, 25)) + 'px -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255,250,236,' + (a * 0.95).toFixed(3) + ')';
  ctx.fillText(S.banner.text, bx + cell * COLS / 2, y);
  if (S.banner.sub) {
    ctx.font = '500 ' + Math.round(clamp(H * 0.019, 12, 16)) + 'px -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(210,226,246,' + (a * 0.72).toFixed(3) + ')';
    ctx.fillText(S.banner.sub, bx + cell * COLS / 2, y + clamp(H * 0.032, 20, 30));
  }
}

function panel(lines, title, sub, action) {
  ctx.fillStyle = 'rgba(6,9,16,.76)';
  ctx.fillRect(0, 0, W, H);
  var cxp = W / 2;
  var top = clamp(H * 0.2, 90, 210);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 ' + Math.round(clamp(H * 0.05, 26, 42)) + 'px -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255,252,244,.96)';
  ctx.fillText(title, cxp, top);
  if (sub) {
    ctx.font = '500 ' + Math.round(clamp(H * 0.022, 13, 18)) + 'px -apple-system, sans-serif';
    ctx.fillStyle = 'hsla(45,90%,78%,.9)';
    ctx.fillText(sub, cxp, top + clamp(H * 0.045, 30, 44));
  }
  var y = top + clamp(H * 0.1, 62, 100);
  var lh = clamp(H * 0.037, 23, 33);
  ctx.font = '500 ' + Math.round(clamp(H * 0.023, 13, 18)) + 'px -apple-system, sans-serif';
  for (var i = 0; i < lines.length; i++) {
    ctx.fillStyle = lines[i].dim ? 'rgba(185,205,232,.7)' : 'rgba(232,242,255,.95)';
    ctx.fillText(lines[i].t, cxp, y + i * lh);
  }
  var pulse = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(S.t * 2.6));
  ctx.font = '600 ' + Math.round(clamp(H * 0.026, 15, 21)) + 'px -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,' + pulse.toFixed(3) + ')';
  ctx.fillText(action, cxp, Math.min(H - CTRL_H * 0.55, y + lines.length * lh + clamp(H * 0.06, 40, 70)));
}

function drawTitle() {
  panel([
    { t: '左右挪一挪，让方块落满一整行' },
    { t: '满行就化作光消掉，越消越快、分越高' },
    { t: '消 6 行攒一枚 ✦ 化光' },
    { t: '顶到头会自动烧一枚 ✦ 续命，不会一下就结束', dim: true },
    { t: '也能主动点 ✦，把底部两行直接化掉', dim: true },
    { t: '手机：底部按钮，或在井里拖动横移、下滑速落', dim: true },
    { t: '电脑：← → 移动，↑ 转向，空格速落，C 化光', dim: true }
  ], '垒光', '满一行就化光', '点一下开始');
}

function drawOver() {
  panel([
    { t: '分数 ' + S.score },
    { t: '消了 ' + S.lines + ' 行 · 等级 ' + S.level + ' ' + stageName() },
    { t: '四行齐光 ' + S.quads + ' 次', dim: true },
    { t: '最佳 ' + S.bestScore + ' 分 / ' + S.bestLines + ' 行', dim: true }
  ], S.newRec ? '新纪录' : '这局结束', S.newRec ? '' : '堆歪了也没什么', '点一下再来一局');
}

function drawPause() {
  ctx.fillStyle = 'rgba(6,9,16,.58)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '600 ' + Math.round(clamp(H * 0.034, 18, 28)) + 'px -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(240,246,255,.92)';
  ctx.fillText('暂停中', W / 2, H / 2);
  ctx.font = '500 ' + Math.round(clamp(H * 0.022, 13, 17)) + 'px -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(190,210,235,.75)';
  ctx.fillText('按 P 或点一下继续', W / 2, H / 2 + clamp(H * 0.04, 26, 36));
}

function render() {
  ctx.save();
  if (S.shake > 0) {
    var m = S.shake * S.shake * 6;
    ctx.translate(rnd(-m, m), rnd(-m, m));
  }
  drawBG();
  drawWell();
  if (S.phase !== 'title') {
    drawSettled();
    drawPiece();
    drawFX();
  }
  ctx.restore();

  if (S.flash > 0) {
    ctx.fillStyle = 'rgba(255,240,220,' + (S.flash * 0.28).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  if (S.phase === 'play') {
    drawHUD(); drawCtrl(); drawBanner();
    if (S.paused) drawPause();
  } else if (S.phase === 'title') {
    drawTitle();
  } else {
    drawHUD(); drawCtrl(); drawOver();
  }
}

// ---------------------------------------------------------------- 主循环
var last = performance.now();
function frame(now) {
  var dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

window.addEventListener('resize', layout);
layout();
reset();
S.phase = 'title';
requestAnimationFrame(frame);

// 调试钩子（无头烟雾测试用）
window.__G = S;
window.__grid = grid;
window.__start = primary;
window.__act = act;
window.__setRow = function (y, holes) {
  for (var x = 0; x < COLS; x++) grid[y][x] = (holes && holes.indexOf(x) >= 0) ? 0 : 1;
};
window.__lock = lockPiece;
window.__spawn = spawn;
})();
