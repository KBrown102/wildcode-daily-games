// game.js — 叠叠乐 StackTower 纯逻辑（浏览器与 Node 共用）
// 只负责玩法系统：移动 / 落块 / 切边 / 判定，不含任何 DOM 与渲染。
(function (root) {
  'use strict';

  // —— 可调参数 ——
  const BASE_SIZE = 4;        // 基座方块边长（世界单位），半宽 = 2
  const TRAVEL_RATIO = 2.0;   // 移动块左右游走到 ±half*ratio，极端处恰好会 miss
  const PERFECT_RATIO = 0.90; // 对齐重叠 >= 0.9*满宽 视为 Perfect（不收窄、闪光）
  const BASE_SPEED = 3.6;     // 第 1 层摆动速度（世界单位/秒）
  const SPEED_STEP = 0.14;    // 每升一层加速
  const MAX_SPEED = 9.5;
  const PERFECT_BONUS = 2;    // Perfect 额外分

  function makeBlock(x0, x1, z0, z1, hue) {
    return { x0, x1, z0, z1, hue, perfect: false };
  }

  function recomputeCur(cur) {
    const h = cur.half;
    if (cur.axis === 'x') {
      cur.x0 = cur.c - h; cur.x1 = cur.c + h;
      cur.z0 = cur.fixed[0]; cur.z1 = cur.fixed[1];
    } else {
      cur.z0 = cur.c - h; cur.z1 = cur.c + h;
      cur.x0 = cur.fixed[0]; cur.x1 = cur.fixed[1];
    }
  }

  function spawnNext(state) {
    const blocks = state.blocks;
    const below = blocks[blocks.length - 1];
    const layer = blocks.length;                 // 新块层号（基座=0）
    const axis = (layer % 2 === 1) ? 'x' : 'z';  // 奇层沿 x、偶层沿 z 交替
    const full = (axis === 'x') ? (below.x1 - below.x0) : (below.z1 - below.z0);
    const half = full / 2;
    const center = (axis === 'x') ? (below.x0 + below.x1) / 2 : (below.z0 + below.z1) / 2;
    const travel = half * TRAVEL_RATIO;
    const fixed = (axis === 'x') ? [below.z0, below.z1] : [below.x0, below.x1];
    const hue = (layer * 16) % 360;
    const speed = Math.min(MAX_SPEED, BASE_SPEED + layer * SPEED_STEP);
    const cur = {
      axis, half, full, center, travel, fixed, dir: -1, speed,
      c: center + travel, hue,
      x0: 0, x1: 0, z0: 0, z1: 0
    };
    recomputeCur(cur);
    state.current = cur;
    return cur;
  }

  function newGame() {
    const state = {
      blocks: [makeBlock(-BASE_SIZE / 2, BASE_SIZE / 2, -BASE_SIZE / 2, BASE_SIZE / 2, 0)],
      current: null,
      score: 0,
      height: 1,
      perfectStreak: 0,
      gameOver: false,
      debris: []
    };
    spawnNext(state);
    return state;
  }

  function stepLogic(state, dt) {
    if (state.gameOver) return;
    const cur = state.current;
    if (!cur) return;
    cur.c += cur.dir * cur.speed * dt;
    if (cur.c > cur.center + cur.travel) { cur.c = cur.center + cur.travel; cur.dir = -1; }
    else if (cur.c < cur.center - cur.travel) { cur.c = cur.center - cur.travel; cur.dir = 1; }
    recomputeCur(cur);
  }

  function computeOverlap(state) {
    const cur = state.current;
    const below = state.blocks[state.blocks.length - 1];
    let oMin, oMax;
    if (cur.axis === 'x') {
      oMin = Math.max(below.x0, cur.x0); oMax = Math.min(below.x1, cur.x1);
    } else {
      oMin = Math.max(below.z0, cur.z0); oMax = Math.min(below.z1, cur.z1);
    }
    return { oMin, oMax, overlap: oMax - oMin };
  }

  function dropBlock(state) {
    if (state.gameOver || !state.current) return { result: 'none' };
    const cur = state.current;
    const below = state.blocks[state.blocks.length - 1];
    const { oMin, oMax, overlap } = computeOverlap(state);
    if (overlap <= 0) {
      state.gameOver = true;
      return { result: 'miss' };
    }
    const perfect = overlap >= cur.full * PERFECT_RATIO;
    const layerY = state.blocks.length; // 新块层号
    let ne0, ne1;
    if (perfect) {
      // 吸附到下方块真实范围：零浮点漂移，宽度精确守恒
      const be = (cur.axis === 'x') ? [below.x0, below.x1] : [below.z0, below.z1];
      ne0 = be[0]; ne1 = be[1];
    } else {
      ne0 = oMin; ne1 = oMax;
    }
    let nb;
    if (cur.axis === 'x') {
      nb = makeBlock(ne0, ne1, cur.fixed[0], cur.fixed[1], cur.hue);
    } else {
      nb = makeBlock(cur.fixed[0], cur.fixed[1], ne0, ne1, cur.hue);
    }
    nb.perfect = perfect;
    state.blocks.push(nb);

    if (!perfect) {
      if (cur.axis === 'x') {
        if (cur.x0 < oMin) state.debris.push({ x0: cur.x0, x1: oMin, z0: cur.fixed[0], z1: cur.fixed[1], vy: 0, hue: cur.hue, y: layerY, alpha: 1 });
        if (cur.x1 > oMax) state.debris.push({ x0: oMax, x1: cur.x1, z0: cur.fixed[0], z1: cur.fixed[1], vy: 0, hue: cur.hue, y: layerY, alpha: 1 });
      } else {
        if (cur.z0 < oMin) state.debris.push({ x0: cur.fixed[0], x1: cur.fixed[1], z0: cur.z0, z1: oMin, vy: 0, hue: cur.hue, y: layerY, alpha: 1 });
        if (cur.z1 > oMax) state.debris.push({ x0: cur.fixed[0], x1: cur.fixed[1], z0: oMax, z1: cur.z1, vy: 0, hue: cur.hue, y: layerY, alpha: 1 });
      }
    }

    state.score += 1 + (perfect ? PERFECT_BONUS : 0);
    state.perfectStreak = perfect ? state.perfectStreak + 1 : 0;
    state.height = state.blocks.length;
    spawnNext(state);
    return { result: perfect ? 'perfect' : 'place', overlap };
  }

  // 仅用于测试：把当前块中心设到指定位置并刷新范围
  function setCur(state, c) {
    const cur = state.current;
    if (!cur) return;
    cur.c = c;
    recomputeCur(cur);
  }

  const api = {
    newGame, stepLogic, dropBlock, computeOverlap, spawnNext, setCur, makeBlock,
    consts: { BASE_SIZE, TRAVEL_RATIO, PERFECT_RATIO, BASE_SPEED, SPEED_STEP, MAX_SPEED, PERFECT_BONUS }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.StackGame = api;
})(this);
