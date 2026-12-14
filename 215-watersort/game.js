// 倒倒 · 一管一色 (Water Sort) — 纯逻辑模块
// 同时供浏览器(window.WaterSort)与 Node(module.exports)使用，便于自动化生成有解性测试。
(function (global) {
  const CAP = 4;

  // 柔和不刺眼的调色板（最多 9 色）
  const COLORS = [
    '#e07a5f', // 赤陶
    '#3d8bb0', // 青蓝
    '#81b29a', // 苔绿
    '#e9c46a', // 沙黄
    '#9b5de5', // 紫
    '#f15bb5', // 粉
    '#43aa8b', // 碧
    '#ee964b', // 橙
    '#577590', // 石蓝
  ];

  function topColor(t) { return t.length ? t[t.length - 1] : -1; }
  function topRun(t) {
    if (!t.length) return 0;
    const c = t[t.length - 1];
    let n = 0;
    for (let i = t.length - 1; i >= 0; i--) { if (t[i] === c) n++; else break; }
    return n;
  }
  function isUniform(t) { return t.length > 0 && t.every((x) => x === t[0]); }
  function isComplete(t) { return t.length === CAP && isUniform(t); }
  function isSolved(tubes) { return tubes.every((t) => t.length === 0 || isComplete(t)); }
  function clone(tubes) { return tubes.map((t) => t.slice()); }
  function key(tubes) { return tubes.map((t) => t.join(',')).join('|'); }

  // 从 i 倒到 j 可移动的段数（0 = 不可倒）
  function legalAmount(tubes, i, j) {
    if (i === j) return 0;
    const s = tubes[i], d = tubes[j];
    if (!s.length) return 0;
    const c = topColor(s);
    if (d.length >= CAP) return 0;
    if (d.length && topColor(d) !== c) return 0;
    if (isComplete(s)) return 0; // 整管已归位，不必动
    return Math.min(topRun(s), CAP - d.length);
  }

  // 求解器：DFS + 失败态记忆，用作『生成即有解』的保证
  function solve(tubes, seen, depth) {
    if (isSolved(tubes)) return true;
    if (depth > 4000) return false;
    const k = key(tubes);
    if (seen.has(k)) return false;
    seen.add(k);
    const moves = [];
    for (let i = 0; i < tubes.length; i++) {
      if (!tubes[i].length) continue;
      if (isComplete(tubes[i])) continue;
      const c = topColor(tubes[i]);
      for (let j = 0; j < tubes.length; j++) {
        if (i === j) continue;
        const d = tubes[j];
        if (d.length >= CAP) continue;
        if (d.length && topColor(d) !== c) continue;
        const amt = Math.min(topRun(tubes[i]), CAP - d.length);
        if (amt <= 0) continue;
        // 启发式剪枝：不要把已整管同色且满的管倒进空管（只是平移，无意义）
        if (d.length === 0 && isUniform(tubes[i]) && tubes[i].length === CAP) continue;
        moves.push({ i, j, amt });
      }
    }
    // 优先倒进非空同色管（更易收口），其次倒得更多
    moves.sort((a, b) => {
      const da = tubes[b.j].length > 0 ? 1 : 0;
      const db = tubes[a.j].length > 0 ? 1 : 0;
      if (da !== db) return da - db;
      return b.amt - a.amt;
    });
    for (const m of moves) {
      const nt = clone(tubes);
      for (let x = 0; x < m.amt; x++) nt[m.j].push(nt[m.i].pop());
      if (solve(nt, seen, depth + 1)) return true;
    }
    return false;
  }

  // 生成保证有解、且非平凡（开局未解）的关卡
  function generate(colors) {
    const tubesCount = colors + 2; // 颜色管 + 2 空管
    for (let attempt = 0; attempt < 600; attempt++) {
      const pool = [];
      for (let c = 0; c < colors; c++) for (let k = 0; k < CAP; k++) pool.push(c);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
      const tubes = [];
      for (let t = 0; t < colors; t++) tubes.push(pool.splice(0, CAP));
      for (let e = 0; e < tubesCount - colors; e++) tubes.push([]);
      if (isSolved(tubes)) continue; // 太简单，重来
      const seen = new Set();
      if (solve(tubes, seen, 0)) return tubes;
    }
    // 兜底（几乎不会触发）：直接返回已解状态
    const fb = [];
    for (let c = 0; c < colors; c++) fb.push(Array(CAP).fill(c));
    fb.push([]); fb.push([]);
    return fb;
  }

  const api = { CAP, COLORS, generate, legalAmount, isSolved, isComplete, topColor, topRun, solve, clone, key };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.WaterSort = api;
})(typeof window !== 'undefined' ? window : globalThis);
