/*
 * 连连看 · 一一对应 —— 纯逻辑层（可在 Node 直接 require 做测试）
 * 规则：棋盘铺满若干对同符号方块；点选两个同符号方块，若它们之间能由一条
 *       「最多两次转弯（三段直线）」且只穿过空格（含棋盘外一圈）的路径相连，
 *       则两者消除。清空全盘即过关。
 */
(function (global) {
  'use strict';

  function shuffle(arr, rnd) {
    rnd = rnd || Math.random;
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  // 生成棋盘：cols*rows 须为偶数，且 (cols*rows/2) 能被 types 整除（保证每类数量为偶）
  function generate(cols, rows, types, rnd) {
    rnd = rnd || Math.random;
    const total = cols * rows;
    if (total % 2 !== 0) throw new Error('cols*rows must be even');
    const numPairs = total / 2;
    if (numPairs % types !== 0) throw new Error('numPairs not divisible by types');
    const list = [];
    for (let i = 0; i < numPairs; i++) {
      const sym = i % types;
      list.push(sym, sym);
    }
    shuffle(list, rnd);
    const grid = [];
    let k = 0;
    for (let y = 0; y < rows; y++) {
      const row = [];
      for (let x = 0; x < cols; x++) row.push(list[k++]);
      grid.push(row);
    }
    return grid;
  }

  // 是否可走：终点 b 永远可走；棋盘外「恰好一圈」可绕行；空格可走；否则不可
  function passable(grid, x, y, b) {
    if (x === b.x && y === b.y) return true;
    const cols = grid[0].length, rows = grid.length;
    const outside = (x < 0 || y < 0 || x >= cols || y >= rows);
    if (outside) {
      // 仅允许恰好一圈外沿（x∈[-1,cols] 且 y∈[-1,rows]），避免走入无限负坐标
      return (x >= -1 && x <= cols && y >= -1 && y <= rows);
    }
    return grid[y][x] === -1;
  }

  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  // 核心：判断 a、b 能否以 ≤2 次转弯相连，返回 {ok, path:[{x,y}...]}
  function canLink(grid, a, b) {
    if (!grid[a.y] || grid[a.y][a.x] === undefined) return { ok: false };
    if (!grid[b.y] || grid[b.y][b.x] === undefined) return { ok: false };
    if (grid[a.y][a.x] !== grid[b.y][b.x]) return { ok: false };
    if (a.x === b.x && a.y === b.y) return { ok: false };

    const key = (x, y, d) => x + ',' + y + ',' + d;
    const visited = new Map();   // key -> 最小转弯数
    const parent = new Map();    // key -> 前驱 {x,y,dir}
    const q = [];
    let head = 0;

    for (let d = 0; d < 4; d++) {
      const nx = a.x + DIRS[d][0], ny = a.y + DIRS[d][1];
      if (passable(grid, nx, ny, b)) {
        const k0 = key(nx, ny, d);
        visited.set(k0, 0);
        parent.set(k0, { x: a.x, y: a.y, dir: -1 });
        q.push({ x: nx, y: ny, dir: d, t: 0 });
      }
    }

    while (head < q.length) {
      const s = q[head++];
      if (s.x === b.x && s.y === b.y) {
        const cells = [{ x: b.x, y: b.y }];
        let cur = { x: s.x, y: s.y, dir: s.dir };
        while (true) {
          const p = parent.get(key(cur.x, cur.y, cur.dir));
          if (!p) break;
          cells.push({ x: p.x, y: p.y });
          if (p.dir === -1) break;
          cur = p;
        }
        cells.reverse();
        return { ok: true, path: cells };
      }
      // 直行
      const sx = s.x + DIRS[s.dir][0], sy = s.y + DIRS[s.dir][1];
      if (passable(grid, sx, sy, b)) {
        const k2 = key(sx, sy, s.dir);
        if (!visited.has(k2) || visited.get(k2) > s.t) {
          visited.set(k2, s.t);
          parent.set(k2, { x: s.x, y: s.y, dir: s.dir });
          q.push({ x: sx, y: sy, dir: s.dir, t: s.t });
        }
      }
      // 转弯
      for (let nd = 0; nd < 4; nd++) {
        if (nd === s.dir) continue;
        if (s.t + 1 > 2) continue;
        const tx = s.x + DIRS[nd][0], ty = s.y + DIRS[nd][1];
        if (passable(grid, tx, ty, b)) {
          const k3 = key(tx, ty, nd);
          if (!visited.has(k3) || visited.get(k3) > s.t + 1) {
            visited.set(k3, s.t + 1);
            parent.set(k3, { x: s.x, y: s.y, dir: s.dir });
            q.push({ x: tx, y: ty, dir: nd, t: s.t + 1 });
          }
        }
      }
    }
    return { ok: false };
  }

  // 找一个可消的对子（用于提示 / 死局检测）
  function findMove(grid) {
    const cells = [];
    for (let y = 0; y < grid.length; y++)
      for (let x = 0; x < grid[0].length; x++)
        if (grid[y][x] !== -1) cells.push({ x, y, sym: grid[y][x] });
    for (let i = 0; i < cells.length; i++)
      for (let j = i + 1; j < cells.length; j++) {
        if (cells[i].sym === cells[j].sym) {
          const r = canLink(grid, cells[i], cells[j]);
          if (r.ok) return { a: cells[i], b: cells[j], path: r.path };
        }
      }
    return null;
  }

  function hasMove(grid) { return findMove(grid) !== null; }

  // 重排：保留剩余位置，打乱剩余符号；尽量给出「有可消对」的局面
  function shuffleBoard(grid, rnd) {
    rnd = rnd || Math.random;
    const syms = [], pos = [];
    for (let y = 0; y < grid.length; y++)
      for (let x = 0; x < grid[0].length; x++)
        if (grid[y][x] !== -1) { syms.push(grid[y][x]); pos.push({ x, y }); }
    if (syms.length === 0) return grid.map(r => r.slice());
    let best = null;
    for (let attempt = 0; attempt < 60; attempt++) {
      shuffle(syms, rnd);
      const g2 = grid.map(r => r.slice());
      for (let i = 0; i < pos.length; i++) g2[pos[i].y][pos[i].x] = syms[i];
      if (findMove(g2)) return g2;
      if (!best) best = g2;
    }
    return best || grid.map(r => r.slice());
  }

  function removePair(grid, a, b) {
    grid[a.y][a.x] = -1;
    grid[b.y][b.x] = -1;
  }

  function isCleared(grid) {
    for (let y = 0; y < grid.length; y++)
      for (let x = 0; x < grid[0].length; x++)
        if (grid[y][x] !== -1) return false;
    return true;
  }

  function countTiles(grid) {
    let n = 0;
    for (let y = 0; y < grid.length; y++)
      for (let x = 0; x < grid[0].length; x++)
        if (grid[y][x] !== -1) n++;
    return n;
  }

  const API = {
    generate, canLink, findMove, hasMove, shuffleBoard,
    removePair, isCleared, countTiles, shuffle,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.LLGame = API;
})(typeof window !== 'undefined' ? window : globalThis);
