/*
 * 334-cairn · 叠石 · 一痕稳
 * 纯逻辑层（UMD）：可在浏览器(window.CairnGame)与 Node(module.exports)下运行。
 * 不依赖任何 DOM / Canvas / 音频 —— 仅状态机 + 物理 + 计分，便于无头冒烟。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CairnGame = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // —— 常量（逻辑像素，竖屏舞台）——
  const W = 480;
  const H = 820;
  const SH = 34;                // 单块厚度
  const BASE_W = 150;           // 起始石块宽
  const ACTIVE_SCREEN_Y = 560;  // 当前塔顶（顶面）对应的屏幕 y
  const HOVER_GAP = 2.4 * SH;   // 滑石块悬停在塔顶上方的世界高度
  const LEFT = 40, RIGHT = W - 40;
  const PERFECT_TOL = 9;        // 完美对齐容差(px)
  const MIN_OVERLAP = 4;        // 小于此视为落空
  const G = 2200;               // 下落重力(px/s^2)
  const SPEED_BASE = 125, SPEED_RAMP = 5, SPEED_CAP = 330;
  const GP = 900;               // 碎石粒子重力

  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      return ((s >>> 0) / 4294967296);
    };
  }

  function createGame(seed) {
    let st = null;

    function topSlab() { return st.tower[st.tower.length - 1]; }

    function loadBest() {
      try { return (root.localStorage && +root.localStorage.getItem('cairn_best')) || 0; }
      catch (e) { return 0; }
    }
    function saveBest(v) {
      try { if (root.localStorage) root.localStorage.setItem('cairn_best', String(v)); } catch (e) {}
    }

    function spawnMoving() {
      const t = topSlab();
      st.moving = { x: LEFT, w: t.w, dir: 1 };
      st.phase = 'idle';
    }

    function reset() {
      st = {
        tower: [{ x: W / 2, w: BASE_W, perfect: false, glow: 0 }],
        moving: { x: LEFT, w: BASE_W, dir: 1 },
        falling: null, missSlab: null,
        phase: 'idle',
        camBase: SH,                 // 当前活动塔顶的 worldBottom
        score: 0, layers: 0, combo: 0, perfectCount: 0,
        best: loadBest(),
        status: 'play',
        particles: [], motes: [],
        toast: null, toastT: 0,
        time: 0,
        events: [],
        rng: makeRng(seed || 12345),
      };
      // 背景飘落微粒（HIROSTOPTIME 的「飘落」基因）
      for (let i = 0; i < 10; i++) {
        st.motes.push({ x: st.rng() * W, y: st.rng() * H, vy: 6 + st.rng() * 14, r: 1 + st.rng() * 2, a: 0.05 + st.rng() * 0.08 });
      }
      spawnMoving();
      return st;
    }

    function speed() { return Math.min(SPEED_CAP, SPEED_BASE + st.layers * SPEED_RAMP); }
    function hoverWorldBottom() { return st.camBase + HOVER_GAP; }

    function drop() {
      if (st.phase !== 'idle' || st.status !== 'play') return false;
      st.falling = { x: st.moving.x, w: st.moving.w, wb: hoverWorldBottom(), vy: 0 };
      st.phase = 'falling';
      return true;
    }

    // 充电宝：撤销上一步落石，恢复塔宽与连击/分数
    function undo() {
      if (st.phase !== 'idle' || st.status !== 'play') return false;
      if (st.tower.length <= 1) return false;
      const removed = st.tower.pop();
      st.layers = st.tower.length - 1;
      if (removed.perfect) st.perfectCount = Math.max(0, st.perfectCount - 1);
      st.combo = 0;
      st.score = st.layers + st.perfectCount;
      st.camBase = st.tower.length * SH;
      spawnMoving();
      st.events.push({ type: 'undo' });
      return true;
    }

    function spawnCut(f, left, right) {
      const fl = f.x - f.w / 2, fr = f.x + f.w / 2;
      const segs = [];
      if (fl < left - 0.5) segs.push([fl, left]);
      if (fr > right + 0.5) segs.push([right, fr]);
      segs.forEach(function (seg) {
        const a = seg[0], b = seg[1], cx = (a + b) / 2, cw = Math.max(2, b - a);
        const n = Math.max(3, Math.round(cw / 6));
        for (let i = 0; i < n; i++) {
          st.particles.push({
            x: cx + (st.rng() - 0.5) * cw, wy: st.camBase,
            vx: (st.rng() - 0.5) * 150, vy: 70 + st.rng() * 160,
            w: 3 + st.rng() * 4, h: 3 + st.rng() * 5, life: 1, rot: (st.rng() - 0.5) * 4,
          });
        }
      });
    }

    function resolveLand() {
      const f = st.falling, t = topSlab();
      const left = Math.max(f.x - f.w / 2, t.x - t.w / 2);
      const right = Math.min(f.x + f.w / 2, t.x + t.w / 2);
      const overlap = right - left;

      if (overlap <= MIN_OVERLAP) {
        st.missSlab = { x: f.x, w: f.w, wb: f.wb, vy: f.vy };
        st.phase = 'over'; st.status = 'over'; st.falling = null;
        st.events.push({ type: 'miss' });
        if (st.layers > st.best) { st.best = st.layers; saveBest(st.best); }
        return;
      }

      const dx = f.x - t.x;
      const perfect = Math.abs(dx) <= PERFECT_TOL;
      let newW, newX;
      if (perfect) {
        newW = t.w; newX = t.x; st.combo++; st.perfectCount++;
        st.events.push({ type: 'perfect', combo: st.combo });
        if (st.combo > 0 && st.combo % 10 === 0) { st.toast = '稳了 · ' + st.combo + ' 连'; st.toastT = 1.6; }
      } else {
        newW = overlap; newX = (left + right) / 2; st.combo = 0;
        spawnCut(f, left, right);
        st.events.push({ type: 'land' });
      }

      const slab = { x: newX, w: newW, perfect: perfect, glow: perfect ? 1 : 0 };
      st.tower.push(slab);
      st.layers = st.tower.length - 1;
      st.score = st.layers + st.perfectCount;
      if (st.layers > st.best) { st.best = st.layers; saveBest(st.best); }
      st.camBase = st.tower.length * SH;
      st.falling = null;
      spawnMoving();
    }

    function updateParticles(dt) {
      for (let i = st.particles.length - 1; i >= 0; i--) {
        const p = st.particles[i];
        p.wy += p.vy * dt; p.vy -= GP * dt; p.x += p.vx * dt;
        p.rot += dt * 3; p.life -= dt * 0.85;
        if (p.life <= 0) st.particles.splice(i, 1);
      }
    }

    function updateMotes(dt) {
      for (let i = 0; i < st.motes.length; i++) {
        const m = st.motes[i];
        m.y += m.vy * dt;
        if (m.y > H + 10) { m.y = -10; m.x = st.rng() * W; }
      }
    }

    function update(dt) {
      dt = Math.min(dt, 1 / 30);
      if (st.status === 'over') {
        if (st.missSlab) {
          st.missSlab.wb -= st.missSlab.vy * dt; st.missSlab.vy += G * dt;
          if (st.missSlab.wb < st.camBase - 420) st.missSlab = null;
        }
        updateParticles(dt); updateMotes(dt);
        return;
      }
      st.time += dt;
      if (st.phase === 'idle') {
        const sp = speed();
        st.moving.x += st.moving.dir * sp * dt;
        if (st.moving.x <= LEFT) { st.moving.x = LEFT; st.moving.dir = 1; }
        else if (st.moving.x >= RIGHT) { st.moving.x = RIGHT; st.moving.dir = -1; }
      } else if (st.phase === 'falling') {
        st.falling.vy += G * dt;
        st.falling.wb -= st.falling.vy * dt;
        if (st.falling.wb <= st.camBase) { st.falling.wb = st.camBase; resolveLand(); }
      }
      const target = st.tower.length * SH;
      st.camBase += (target - st.camBase) * Math.min(1, dt * 6);
      st.tower.forEach(function (s) { if (s.glow > 0) s.glow = Math.max(0, s.glow - dt * 1.2); });
      if (st.toastT > 0) st.toastT -= dt;
      updateParticles(dt); updateMotes(dt);
    }

    function drainEvents() { const e = st.events; st.events = []; return e; }
    function getState() { return st; }
    function getTopX() { return topSlab().x; }

    reset();
    return {
      reset: reset, update: update, drop: drop, undo: undo,
      getState: getState, getTopX: getTopX, drainEvents: drainEvents,
      // 常量导出（供 render / smoke 复用）
      W: W, H: H, SH: SH, ACTIVE_SCREEN_Y: ACTIVE_SCREEN_Y, HOVER_GAP: HOVER_GAP,
      LEFT: LEFT, RIGHT: RIGHT, PERFECT_TOL: PERFECT_TOL, MIN_OVERLAP: MIN_OVERLAP,
      version: 1,
    };
  }

  return { createGame: createGame, SH: SH, W: W, H: H, ACTIVE_SCREEN_Y: ACTIVE_SCREEN_Y, HOVER_GAP: HOVER_GAP, PERFECT_TOL: PERFECT_TOL, MIN_OVERLAP: MIN_OVERLAP };
}));
