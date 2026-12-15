/* 262-fruitslash · 核心逻辑（零 DOM 依赖、可被 Node 直接 require 冒烟测试）
 * 设计：从屏幕底部不断弹起水果（含偶尔的炸弹与稀有金果），玩家滑动/拖动出刀，
 *       刀线划过水果即剖成两半、迸出果汁、+分；一刀连切多颗触发 Combo 递增加分。
 *       切到炸弹 -1 命、漏掉整果落地 -1 命，三命耗尽结算；localStorage 存最佳分。
 *       重置无读条无惩罚，点一下立刻再来。难度随分数缓升并封顶。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.GameLib = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const W = 360, H = 640;
const GRAVITY = 0.30;
const BLADE_W = 14;          // 刀线命中容差
const LIVES = 3;
const STORAGE_KEY = 'fruitslash_best';

// 水果种类（颜色 / 暗部 / 半径 / 分值）
const KINDS = [
  { name: 'apple',  color: '#ff5d5d', dark: '#c0392b', r: 26, points: 1 },
  { name: 'lime',   color: '#7ed957', dark: '#3f9b35', r: 24, points: 1 },
  { name: 'orange', color: '#ffa62b', dark: '#df7a00', r: 25, points: 1 },
  { name: 'berry',  color: '#5b8def', dark: '#3a5fb0', r: 22, points: 1 },
  { name: 'plum',   color: '#b06fe0', dark: '#7d3fb0', r: 23, points: 1 }
];
const GOLD = { name: 'gold', color: '#ffd54a', dark: '#caa11f', r: 24, points: 5 };
const BOMB = { name: 'bomb', color: '#2b2b30', dark: '#000000', r: 24 };

function createGame(opts) {
  opts = opts || {};
  const storage = opts.storage || null;
  const rng = opts.rng || Math.random;

  let best = 0;
  if (storage && typeof storage.getItem === 'function') {
    const v = parseInt(storage.getItem(STORAGE_KEY) || '0', 10);
    best = (v >= 0 && v < 1e9) ? v : 0;
  }

  const state = {
    phase: 'idle',          // 'idle' | 'play' | 'dead'
    score: 0,
    best: best,
    lives: LIVES,
    maxCombo: 0,
    fruits: [],             // 活跃的水果 / 炸弹
    halves: [],             // 剖开的两半（纯视觉）
    particles: [],          // 果汁 / 火花
    floats: [],             // 飘字 +N
    blade: [],              // 刀痕轨迹点 {x,y,t}
    spawnTimer: 0,
    elapsed: 0,
    shake: 0,
    flashTime: 0,
    deadAt: 0,
    comboPopup: null,       // {text, t}
    swipeSlices: 0
  };

  function reset() {
    state.phase = 'idle';
    state.score = 0;
    state.lives = LIVES;
    state.maxCombo = 0;
    state.fruits = [];
    state.halves = [];
    state.particles = [];
    state.floats = [];
    state.blade = [];
    state.spawnTimer = 0;
    state.elapsed = 0;
    state.shake = 0;
    state.flashTime = 0;
    state.deadAt = 0;
    state.comboPopup = null;
    state.swipeSlices = 0;
  }

  function start() {
    reset();
    state.phase = 'play';
  }

  function spawnOne() {
    const x = 40 + rng() * (W - 80);
    const vy0 = -(13 + rng() * 5);
    const vx = (W / 2 - x) * 0.015 + (rng() - 0.5) * 2.2;
    const bombChance = Math.min(0.20, 0.05 + state.score * 0.0015);
    const goldChance = 0.03;

    let kind;
    if (rng() < bombChance) kind = BOMB;
    else if (rng() < goldChance) kind = GOLD;
    else kind = KINDS[Math.floor(rng() * KINDS.length)];

    const isBomb = (kind === BOMB);
    state.fruits.push({
      x: x, y: H + 30,
      vx: vx, vy: vy0,
      isBomb: isBomb,
      sliced: false,
      color: kind.color, dark: kind.dark, r: kind.r,
      points: kind.points || 1,
      gold: (kind === GOLD),
      name: kind.name,
      rot: rng() * 6.28,
      rotV: (rng() - 0.5) * 0.2
    });
  }

  // 玩家出刀：处理一条刀线段（prev -> cur），返回本刀结果
  function sliceSegment(x1, y1, x2, y2) {
    if (state.phase !== 'play') return { sliced: 0, bomb: false, combo: state.swipeSlices };
    let slicedCount = 0, bombHit = false;
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    for (const f of state.fruits) {
      if (f.sliced) continue;
      let t = len2 > 0 ? ((f.x - x1) * dx + (f.y - y1) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const px = x1 + dx * t, py = y1 + dy * t;
      const dist = Math.hypot(f.x - px, f.y - py);
      if (dist <= f.r + BLADE_W) {
        if (f.isBomb) { bombHit = true; explodeBomb(f); }
        else { sliceFruit(f); slicedCount++; }
      }
    }
    if (slicedCount > 0) {
      state.swipeSlices += slicedCount;
      if (state.swipeSlices > state.maxCombo) state.maxCombo = state.swipeSlices;
      if (state.swipeSlices >= 3) {
        state.score += state.swipeSlices;        // 连切递增加分
        state.comboPopup = { text: 'COMBO ×' + state.swipeSlices, t: 42 };
      }
    }
    return { sliced: slicedCount, bomb: bombHit, combo: state.swipeSlices };
  }

  function endSwipe() {
    state.swipeSlices = 0;
  }

  function sliceFruit(f) {
    f.sliced = true;
    state.score += f.points;
    // 剖开两半：沿刀线垂直方向分开
    const nx = -f.vy, ny = f.vx;
    const nlen = Math.hypot(nx, ny) || 1;
    const ux = nx / nlen, uy = ny / nlen;
    state.halves.push(makeHalf(f, +1, ux, uy));
    state.halves.push(makeHalf(f, -1, ux, uy));
    // 果汁粒子
    for (let i = 0; i < 11; i++) {
      const a = rng() * 6.28;
      const sp = 1.5 + rng() * 3;
      state.particles.push({
        x: f.x, y: f.y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
        life: 30, color: f.color, size: 2 + rng() * 2.5
      });
    }
    state.floats.push({ x: f.x, y: f.y - 12, text: '+' + f.points, t: 32, vy: -0.8, color: f.gold ? '#ffd54a' : '#fff' });
  }

  function makeHalf(f, side, ux, uy) {
    return {
      x: f.x, y: f.y,
      vx: f.vx + ux * side * 2.2,
      vy: f.vy * 0.6 + uy * side * 2.2 - 1,
      rot: f.rot,
      rotV: side * 0.16,
      color: f.color, dark: f.dark, r: f.r,
      cut: Math.atan2(uy, ux),
      side: side,
      life: 64
    };
  }

  function explodeBomb(f) {
    f.sliced = true;
    state.lives--;
    state.shake = 16;
    state.flashTime = 10;
    for (let i = 0; i < 26; i++) {
      const a = rng() * 6.28;
      const sp = 2 + rng() * 5;
      state.particles.push({
        x: f.x, y: f.y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 36, color: i % 2 ? '#ff8a3d' : '#ffd24a', size: 2 + rng() * 3
      });
    }
    if (state.lives <= 0) die();
  }

  function die() {
    state.phase = 'dead';
    state.deadAt = state.elapsed;
    if (state.score > state.best) {
      state.best = state.score;
      if (storage && typeof storage.setItem === 'function') {
        try { storage.setItem(STORAGE_KEY, String(state.best)); } catch (e) {}
      }
    }
  }

  function tick() {
    state.elapsed++;

    if (state.phase === 'play') {
      // 物理推进
      for (const f of state.fruits) {
        f.x += f.vx;
        f.y += f.vy;
        f.vy += GRAVITY;
        f.rot += f.rotV;
      }
      // 出屏处理
      for (const f of state.fruits) {
        if (!f._dead && f.y > H + 60) {
          f._dead = true;
          if (!f.sliced && !f.isBomb) {
            state.lives--;
            if (state.lives <= 0) die();
          }
        }
      }
      state.fruits = state.fruits.filter(f => !f._dead && f.y <= H + 60);

      // 生成
      state.spawnTimer++;
      const interval = Math.max(20, 58 - state.score * 0.35);
      if (state.spawnTimer >= interval) {
        state.spawnTimer = 0;
        let count = 1;
        if (rng() < 0.35) count++;
        if (rng() < 0.12) count++;
        for (let i = 0; i < count; i++) spawnOne();
      }
    }

    // 两半物理
    for (const h of state.halves) {
      h.x += h.vx; h.y += h.vy; h.vy += GRAVITY; h.rot += h.rotV; h.life--;
    }
    state.halves = state.halves.filter(h => h.life > 0 && h.y < H + 80);

    // 粒子
    for (const p of state.particles) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life--;
    }
    state.particles = state.particles.filter(p => p.life > 0);

    // 飘字
    for (const fl of state.floats) { fl.y += fl.vy; fl.t--; }
    state.floats = state.floats.filter(fl => fl.t > 0);

    // 刀痕老化
    state.blade = state.blade.filter(b => state.elapsed - b.t < 12);

    // 衰减
    if (state.shake > 0) state.shake--;
    if (state.flashTime > 0) state.flashTime--;
    if (state.comboPopup) { state.comboPopup.t--; if (state.comboPopup.t <= 0) state.comboPopup = null; }
  }

  function addBlade(x, y) {
    state.blade.push({ x: x, y: y, t: state.elapsed });
  }

  return {
    state: state,
    W: W, H: H,
    LIVES: LIVES,
    BLADE_W: BLADE_W,
    STORAGE_KEY: STORAGE_KEY,
    start: start,
    tick: tick,
    sliceSegment: sliceSegment,
    endSwipe: endSwipe,
    addBlade: addBlade,
    isActive: function () { return state.phase === 'play'; },
    reset: function () { reset(); }
  };
}

return { createGame: createGame };
});
