/* 262-pokepals · 核心逻辑（纯逻辑、零 DOM 依赖、可被 Node 直接 require 冒烟测试）
 * 设计：4 列 × 3 行 = 12 个地洞。小怪从洞里钻出来，停留一小段时间（耐心环）。
 *       玩家唯一动作＝戳中洞里的小怪：
 *         - 普通怪(青)：+1 × 连击倍率
 *         - 金怪(金)：+3 × 连击倍率，更稀有、停留更短
 *         - 黑怪(带引信)：千万别戳！戳中 -2 分、连击清零、轻微震屏
 *       连击叠倍率（每 3 连击 +1，封顶 ×4）。分数越高等级越高，出怪更快更密。
 *       60 秒一轮，时间到结算，最佳分存 localStorage。戳空（点没怪的洞）无惩罚。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.GameLib = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const W = 360, H = 640;
const COLS = 4, ROWS = 3;
const MARGIN_X = 32;
const HOLE_R = 35;
const ROUND_FRAMES = 3600;       // 60 秒 @60fps
const STORAGE_KEY = 'pokepals_best';

// 小怪类型
const T_NORMAL = 'normal';
const T_GOLD = 'gold';
const T_BOMB = 'bomb';

const TYPE_COLOR = {
  normal: '#4dd0e1',
  gold:   '#ffd54f',
  bomb:   '#6b6b80'
};

// 地洞几何（逻辑坐标系内固定）
function computeHoles(){
  const holes = [];
  const stepX = (W - 2 * MARGIN_X) / (COLS - 1);
  const yStart = 200, yGap = 150;
  for (let r = 0; r < ROWS; r++){
    for (let c = 0; c < COLS; c++){
      holes.push({
        x: MARGIN_X + c * stepX,
        y: yStart + r * yGap,
        r: HOLE_R,
        idx: r * COLS + c
      });
    }
  }
  return holes;
}

function createGame(opts){
  opts = opts || {};
  const storage = opts.storage || null;
  const rng = opts.rng || Math.random;

  let best = 0;
  if (storage && typeof storage.getItem === 'function'){
    const v = parseInt(storage.getItem(STORAGE_KEY) || '0', 10);
    best = (v >= 0 && v < 1e9) ? v : 0;
  }

  const holes = computeHoles();

  const state = {
    phase: 'idle',          // 'idle' | 'play' | 'result'
    score: 0,
    best: best,
    combo: 0,
    maxCombo: 0,
    level: 1,
    timeLeft: ROUND_FRAMES,
    holes: holes,
    critters: [],           // {holeIdx, type, life, maxLife, popT}
    spawnTimer: 0,
    particles: [],
    flashTime: 0,
    shakeTime: 0,
    resultAt: 0,
    elapsed: 0,
    lastEvent: null,        // 给渲染/音效用的瞬时事件标记
    lastScoreDelta: 0
  };

  // 由分数推导难度参数
  function difficulty(){
    const level = 1 + Math.floor(state.score / 25);
    state.level = level;
    return {
      level: level,
      spawnInterval: Math.max(16, 42 - (level - 1) * 3),
      maxActive: Math.min(8, 3 + (level - 1)),
      goldProb: 0.12,
      bombProb: Math.min(0.20, 0.05 + (level - 1) * 0.02)
    };
  }

  function reset(){
    state.phase = 'idle';
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.level = 1;
    state.timeLeft = ROUND_FRAMES;
    state.critters = [];
    state.spawnTimer = 0;
    state.particles = [];
    state.flashTime = 0;
    state.shakeTime = 0;
    state.resultAt = 0;
    state.elapsed = 0;
    state.lastEvent = null;
    state.lastScoreDelta = 0;
  }

  function start(){
    reset();
    state.phase = 'play';
  }

  function freeHoles(){
    const taken = new Set(state.critters.map(c => c.holeIdx));
    const free = [];
    for (const h of state.holes) if (!taken.has(h.idx)) free.push(h);
    return free;
  }

  function spawnCritter(){
    const free = freeHoles();
    if (free.length === 0) return;
    if (state.critters.length >= difficulty().maxActive) return;
    const hole = free[Math.floor(rng() * free.length)];
    const d = difficulty();
    const roll = rng();
    let type = T_NORMAL;
    if (roll < d.goldProb) type = T_GOLD;
    else if (roll < d.goldProb + d.bombProb) type = T_BOMB;
    let life;
    if (type === T_GOLD) life = Math.max(38, 72 - (d.level - 1) * 3);
    else if (type === T_BOMB) life = Math.max(46, 82 - (d.level - 1) * 3);
    else life = Math.max(46, 96 - (d.level - 1) * 4);
    state.critters.push({
      holeIdx: hole.idx,
      type: type,
      life: life,
      maxLife: life,
      popT: 0
    });
  }

  function comboMult(){
    return Math.min(1 + Math.floor(state.combo / 3), 4);
  }

  function addParticles(x, y, color, n, spread){
    for (let i = 0; i < n; i++){
      const a = (i / n) * Math.PI * 2 + rng() * 0.5;
      const sp = (0.8 + rng() * spread);
      state.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.6,
        life: 26 + Math.floor(rng() * 10),
        color: color,
        size: 2.5 + rng() * 2
      });
    }
  }

  // 玩家唯一动作：戳某个洞
  function bonkHole(holeIdx){
    if (state.phase !== 'play') return false;
    const idx = state.critters.findIndex(c => c.holeIdx === holeIdx);
    if (idx < 0){
      // 戳空：无惩罚，只是轻轻晃一下
      return false;
    }
    const c = state.critters[idx];
    const hole = state.holes[c.holeIdx];
    if (c.type === T_BOMB){
      state.combo = 0;
      state.score = Math.max(0, state.score - 2);
      state.lastScoreDelta = -2;
      state.shakeTime = 10;
      state.lastEvent = 'bomb';
      addParticles(hole.x, hole.y - 6, '#ff5252', 14, 3.2);
      state.critters.splice(idx, 1);
      return true;
    }
    // 普通 / 金怪：得分 + 连击
    const mult = comboMult();
    const base = (c.type === T_GOLD) ? 3 : 1;
    const gain = base * mult;
    state.score += gain;
    state.combo++;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    state.lastScoreDelta = gain;
    state.lastEvent = (c.type === T_GOLD) ? 'gold' : 'poke';
    const col = TYPE_COLOR[c.type];
    addParticles(hole.x, hole.y - 6, col, c.type === T_GOLD ? 16 : 10, 2.6);
    state.critters.splice(idx, 1);
    return true;
  }

  function tick(){
    state.elapsed++;

    if (state.phase === 'play'){
      state.timeLeft--;
      difficulty(); // 同步 level

      // 出怪
      state.spawnTimer++;
      const d = difficulty();
      if (state.spawnTimer >= d.spawnInterval){
        state.spawnTimer = 0;
        spawnCritter();
      }

      // 小怪耐心递减
      for (const c of state.critters){
        c.popT = Math.min(8, c.popT + 1);
        c.life--;
      }
      // 处理寿命耗尽
      const stillAlive = [];
      for (const c of state.critters){
        if (c.life > 0){ stillAlive.push(c); continue; }
        // 寿命到：普通/金 = 漏掉（连击清零，灰色噗）；黑 = 安全离场（无惩罚）
        const hole = state.holes[c.holeIdx];
        if (c.type === T_BOMB){
          addParticles(hole.x, hole.y - 6, '#555', 8, 1.6);
        } else {
          state.combo = 0;
          state.lastEvent = 'miss';
          addParticles(hole.x, hole.y - 6, '#888', 7, 1.4);
        }
      }
      state.critters = stillAlive;

      if (state.timeLeft <= 0){
        endRound();
      }
    }

    // 衰减
    if (state.flashTime > 0) state.flashTime--;
    if (state.shakeTime > 0) state.shakeTime--;
    if (state.lastEvent && state.elapsed % 3 === 0) state.lastEvent = null;

    // 粒子
    for (const p of state.particles){
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.10;
      p.life--;
    }
    state.particles = state.particles.filter(p => p.life > 0);
  }

  function endRound(){
    state.phase = 'result';
    state.resultAt = state.elapsed;
    state.flashTime = 18;
    state.lastEvent = 'end';
    if (state.score > state.best){
      state.best = state.score;
      if (storage && typeof storage.setItem === 'function'){
        try{ storage.setItem(STORAGE_KEY, String(state.best)); }catch(e){}
      }
    }
  }

  return {
    state: state,
    holes: holes,
    W: W, H: H,
    COLS: COLS, ROWS: ROWS,
    T_NORMAL: T_NORMAL, T_GOLD: T_GOLD, T_BOMB: T_BOMB,
    TYPE_COLOR: TYPE_COLOR,
    ROUND_FRAMES: ROUND_FRAMES,
    STORAGE_KEY: STORAGE_KEY,
    comboMult: comboMult,
    start: start,
    bonkHole: bonkHole,
    tick: tick,
    isActive: function(){ return state.phase === 'play'; },
    reset: function(){ reset(); }
  };
}

return { createGame: createGame };
});
