/*
 * 灯阵 · Lumen Row — 纯逻辑层（零 DOM 依赖，UMD 双跑）
 * 只负责状态与规则：生成 / 换位(位移) / 同色连排共鸣(连接+揭示) / 合并升阶 / 微诗解锁 / 放流(撤销)。
 * 渲染与输入在 render.js / index.html。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.LUMENROW = root.LUMENROW || {}; root.LUMENROW.Game = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SHELF = 9;      // 灯架格数
  const TRAY = 7;       // 收纳托盘格数
  const NCOL = 5;       // 灯色数
  const MAXTIER = 5;    // 最高阶
  const COMBO_WINDOW = 4000; // 连击续接窗口(ms)

  // 微诗：和谐度攒满逐句浮出（拾得式内核）
  const POETRY = [
    '灯一盏盏摆到一处，光就连成了一条河。',
    '不必一次摆正，慢慢挪，光自己会靠过来。',
    '同色的挨着同色的，安静就亮了起来。',
    '摆乱了也不要紧，把手松开，灯都还在。',
    '夜很深，但架上的光，够你看清下一步。',
    '把光收进收纳的角落，明天还能再摆一次。',
    '你摆的不是灯，是一段不必赶路的夜。'
  ];

  function createState() {
    return {
      shelf: new Array(SHELF).fill(0),
      tray: new Array(TRAY).fill(0),
      score: 0,
      combo: 0,
      comboTimer: 0,
      harmony: 0,
      poemIndex: 0,
      reveal: null,        // {line, t}
      autoAccum: 0,
      bornLanterns: 0,
      events: []           // 本轮 resolve 产生的共鸣事件（供渲染取用）
    };
  }

  function rndColor() { return Math.floor(Math.random() * NCOL); }
  function mkLantern(c, t) { return { c: (c == null ? rndColor() : c), t: t || 1 }; }

  function start(s) {
    s.shelf.fill(0); s.tray.fill(0);
    s.score = 0; s.combo = 0; s.comboTimer = 0;
    s.harmony = 0; s.poemIndex = 0; s.reveal = null;
    s.autoAccum = 0; s.bornLanterns = 0; s.events = [];
    // 前 3 颗同色，保证开局就能摆出第一段共鸣（新手引导）
    const c0 = rndColor();
    for (let i = 0; i < 3; i++) s.tray[i] = mkLantern(c0);
    for (let i = 3; i < 6; i++) s.tray[i] = mkLantern();
    s.bornLanterns = 6;
    return s;
  }

  // ---- 位置寻址：loc = {z:'shelf'|'tray'|'release', i} ----
  function loc(z, i) { return { z: z, i: i }; }
  function at(s, l) {
    if (!l) return 0;
    const v = l.z === 'shelf' ? s.shelf[l.i] : (l.z === 'tray' ? s.tray[l.i] : 0);
    return v ? v : 0; // undefined / 0 一律视为空位
  }
  function set(s, l, v) {
    if (!l) return;
    if (l.z === 'shelf') s.shelf[l.i] = v;
    else if (l.z === 'tray') s.tray[l.i] = v;
  }
  function trayEmpty(s) { for (let i = 0; i < TRAY; i++) if (s.tray[i] === 0) return i; return -1; }
  function trayFull(s) { return trayEmpty(s) === -1; }

  function spawnTray(s, color) {
    const k = trayEmpty(s);
    if (k < 0) return -1;
    s.tray[k] = mkLantern(color);
    s.bornLanterns++;
    return k;
  }

  // 自动滴落（由 index 的 rAF 以 dt 毫秒驱动）
  function tick(s, dt) {
    s.autoAccum += dt;
    const interval = 2600;
    if (s.autoAccum >= interval) {
      s.autoAccum = 0;
      if (!trayFull(s)) return spawnTray(s, null);
    }
    return -1;
  }

  // 连击衰减
  function decayCombo(s) {
    if (s.combo > 0 && Date.now() - s.comboTimer > COMBO_WINDOW) s.combo = 0;
  }

  // 找 shelf 上最左一段同色连续 ≥3 的灯
  function findRun(shelf) {
    let i = 0;
    while (i < SHELF) {
      const v = shelf[i];
      if (v === 0) { i++; continue; }
      let j = i;
      while (j + 1 < SHELF && shelf[j + 1] !== 0 && shelf[j + 1].c === v.c) j++;
      const L = j - i + 1;
      if (L >= 3) return { start: i, end: j, L: L, color: v.c };
      i = j + 1;
    }
    return null;
  }

  // 共鸣结算：合并连段为更高阶单灯、计分、连击、和谐度、微诗解锁；支持连锁
  function resolve(s) {
    let count = 0;
    s.events = [];
    while (true) {
      const run = findRun(s.shelf);
      if (!run) break;
      const L = run.L;
      const center = Math.floor((run.start + run.end) / 2);
      for (let k = run.start; k <= run.end; k++) s.shelf[k] = 0;
      const tier = Math.min(MAXTIER, L);
      s.shelf[center] = mkLantern(run.color, tier);
      const gain = L * L * 10 * Math.max(1, s.combo);
      s.score += gain;
      s.combo = Math.min(5, s.combo + 1);
      s.comboTimer = Date.now();
      s.harmony += L * 5;
      const slots = [];
      for (let k = run.start; k <= run.end; k++) slots.push(k);
      s.events.push({ type: 'resonate', slots: slots, color: run.color, tier: tier, L: L, gain: gain, center: center });
      while (s.harmony >= 100) {
        s.harmony -= 100;
        if (s.poemIndex < POETRY.length) {
          s.reveal = { line: POETRY[s.poemIndex], t: Date.now() };
          s.poemIndex++;
        }
      }
      count++;
    }
    return { count: count, events: s.events };
  }

  // 移动 / 交换 / 放流
  function move(s, from, to) {
    if (!from || !to) return { type: 'none' };
    if (from.z === 'release' || from.z === to.z && from.i === to.i) return { type: 'none' };
    if (to.z === 'release') {
      set(s, from, 0);
      return { type: 'discard' };
    }
    const a = at(s, from);
    if (!a) return { type: 'none' };
    const b = at(s, to);
    if (b === 0) {
      set(s, to, a); set(s, from, 0);
    } else {
      set(s, to, a); set(s, from, b); // 交换位置，便于自由重排
    }
    const res = resolve(s);
    return { type: (b === 0 ? 'move' : 'swap'), resonances: res.count, events: res.events };
  }

  function poemCount(s) { return s.poemIndex; }
  function allPoems(s) { return s.poemIndex >= POETRY.length; }
  function hasRoom(s) { return trayEmpty(s) >= 0 || s.shelf.indexOf(0) >= 0; }

  function snapshot(s) {
    return {
      score: s.score, combo: s.combo, harmony: s.harmony,
      poemIndex: s.poemIndex, full: trayFull(s),
      shelf: s.shelf.map(function (v) { return v ? { c: v.c, t: v.t } : 0; }),
      tray: s.tray.map(function (v) { return v ? { c: v.c, t: v.t } : 0; })
    };
  }

  return {
    SHELF, TRAY, NCOL, MAXTIER, POETRY, COMBO_WINDOW,
    createState, start, loc, at, set, mkLantern,
    spawnTray, trayEmpty, trayFull, tick, decayCombo,
    findRun, resolve, move, poemCount, allPoems, hasRoom, snapshot
  };
});
