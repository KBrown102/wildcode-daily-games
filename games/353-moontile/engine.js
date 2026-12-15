/*
 * 夜拼 · 一圆月 — 纯逻辑引擎（无 DOM，可在 Node 与浏览器共用）
 * 玩法：经典滑块拼图（15-puzzle 家族）。把打乱的夜景滑动还原成完整一幅画。
 * 生成保证可解：从已还原态出发做若干次合法随机移动（仅移动空格），逆操作即解。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MoonTile = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---- 确定性随机 ----
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 关卡配置：12 关递进（尺寸 3→5，打乱步数递增）
  const LEVELS = [
    { size: 3, shuffle: 28 },
    { size: 3, shuffle: 48 },
    { size: 3, shuffle: 80 },
    { size: 4, shuffle: 60 },
    { size: 4, shuffle: 110 },
    { size: 4, shuffle: 170 },
    { size: 4, shuffle: 240 },
    { size: 5, shuffle: 120 },
    { size: 5, shuffle: 200 },
    { size: 5, shuffle: 300 },
    { size: 5, shuffle: 420 },
    { size: 5, shuffle: 560 },
  ];

  function rc(size, idx) { return [Math.floor(idx / size), idx % size]; }
  function idxOf(size, r, c) { return r * size + c; }

  // 空格的四邻（棋盘内）
  function neighbors(size, blank) {
    const [r, c] = rc(size, blank);
    const out = [];
    if (r > 0) out.push(idxOf(size, r - 1, c));
    if (r < size - 1) out.push(idxOf(size, r + 1, c));
    if (c > 0) out.push(idxOf(size, r, c - 1));
    if (c < size - 1) out.push(idxOf(size, r, c + 1));
    return out;
  }

  // 生成一关：返回 { size, tiles, blank }
  // 取值：编号块 1..n-1，空格=0；还原态 tiles[i] === (i+1)%n 即 [1,2,...,n-1,0]
  // blank = 空格(值0)所在格的索引
  function genBoard(size, shuffle, seed) {
    const n = size * size;
    const tiles = new Array(n);
    for (let i = 0; i < n; i++) tiles[i] = (i + 1) % n; // 还原态：1..n-1,0
    let blank = n - 1;
    const path = [blank]; // 记录空格走过的轨迹，用于构造性可解证明
    const rng = mulberry32((seed >>> 0) || 1);
    let last = -1;
    let guard = 0;
    while (shuffle > 0 && guard < shuffle * 40 + 200) {
      guard++;
      const nb = neighbors(size, blank);
      // 避免立刻走回头路（让打乱更充分）
      let pick = nb[(rng() * nb.length) | 0];
      if (nb.length > 1) {
        let g2 = 0;
        while (pick === last && g2++ < 8) pick = nb[(rng() * nb.length) | 0];
      }
      last = blank;
      // 把 pick 与 blank 交换（空格移动）
      tiles[blank] = tiles[pick];
      tiles[pick] = 0;
      blank = pick;
      path.push(blank);
      shuffle--;
    }
    // 极小概率打乱后恰好还原 → 再补几步
    if (isSolved(tiles)) {
      const nb = neighbors(size, blank);
      const pick = nb[(rng() * nb.length) | 0];
      tiles[blank] = tiles[pick];
      tiles[pick] = 0;
      blank = pick;
      path.push(blank);
    }
    return { size: size, tiles: tiles, blank: blank, path: path };
  }

  // 构造性可解证明：把生成时空格的轨迹反向走一遍，应当回到还原态。
  // 因为关卡就是「从还原态做 N 次合法移动」得到的，逆操作一定可解。
  function constructivelySolvable(board) {
    const t = board.tiles.slice();
    let cur = board.blank;
    for (let k = board.path.length - 1; k >= 1; k--) {
      const prev = board.path[k - 1];
      t[cur] = t[prev];
      t[prev] = 0;
      cur = prev;
    }
    return isSolved(t);
  }

  function isSolved(tiles) {
    for (let i = 0; i < tiles.length; i++) if (tiles[i] !== (i + 1) % tiles.length) return false;
    return true;
  }

  // 已归位的格子数（进度反馈）：tiles[i] === (i+1)%n
  function inPlace(tiles) {
    let c = 0;
    for (let i = 0; i < tiles.length; i++) if (tiles[i] === (i + 1) % tiles.length) c++;
    return c;
  }

  // 滑块合法性：与空格同行或同列即可整行/整列滑动
  function canLineSlide(size, blank, idx) {
    if (idx === blank) return false;
    const [rb, cb] = rc(size, blank);
    const [ri, ci] = rc(size, idx);
    return rb === ri || ci === cb;
  }

  // 整行/整列滑动：把 blank 与 idx 之间（含 idx）的方块朝 blank 推一格
  // 返回 { ok, tiles, blank, moves:[{from,to}], dir } —— moves 用于动画
  function lineSlide(size, tiles, blank, idx) {
    if (!canLineSlide(size, blank, idx)) return { ok: false };
    const [rb, cb] = rc(size, blank);
    const [ri, ci] = rc(size, idx);
    const nt = tiles.slice();
    const moves = [];
    if (rb === ri) {
      const step = ci > cb ? 1 : -1;
      for (let c = ci; c !== cb; c -= step) {
        const from = idxOf(size, rb, c);
        const to = idxOf(size, rb, c - step);
      nt[to] = tiles[from];
      moves.push({ from: from, to: to });
      }
      nt[idx] = 0;
      return { ok: true, tiles: nt, blank: idx, moves: moves, dir: 'h', step: step };
    } else {
      const step = ri > rb ? 1 : -1;
      for (let r = ri; r !== rb; r -= step) {
        const from = idxOf(size, r, ci);
        const to = idxOf(size, r - step, ci);
      nt[to] = tiles[from];
      moves.push({ from: from, to: to });
      }
      nt[idx] = 0;
      return { ok: true, tiles: nt, blank: idx, moves: moves, dir: 'v', step: step };
    }
  }

  // 键盘单次滑动：把空格某一邻格的方块推入空格（dir 为方块相对空格的方向）
  // dir: 'up'|'down'|'left'|'right' 表示「哪个方向的方块被推入空格」
  function keySlide(size, tiles, blank, dir) {
    const [r, c] = rc(size, blank);
    let fr, fc;
    if (dir === 'up') { fr = r + 1; fc = c; }
    else if (dir === 'down') { fr = r - 1; fc = c; }
    else if (dir === 'left') { fr = r; fc = c + 1; }
    else if (dir === 'right') { fr = r; fc = c - 1; }
    else return { ok: false };
    if (fr < 0 || fc < 0 || fr >= size || fc >= size) return { ok: false };
    const from = idxOf(size, fr, fc);
    const nt = tiles.slice();
    nt[blank] = tiles[from];
    nt[from] = 0;
    return { ok: true, tiles: nt, blank: from, moves: [{ from: from, to: blank }], dir: 'k' };
  }

  // 奇偶性可解性判定（通用，用于自检断言）
  function isSolvable(tiles, size) {
    const n = tiles.length;
    const arr = tiles.filter((v) => v !== 0);
    let inv = 0;
    for (let i = 0; i < arr.length; i++)
      for (let j = i + 1; j < arr.length; j++)
        if (arr[i] > arr[j]) inv++;
    if (size % 2 === 1) return inv % 2 === 0;
    const blankRowFromBottom = size - Math.floor(tiles.indexOf(0) / size);
    return (inv + blankRowFromBottom) % 2 === 0;
  }

  // 星级：moves 越少越高；par 为打乱步数（参考值）
  function starsFor(moves, par) {
    if (moves <= Math.ceil(par * 1.4)) return 3;
    if (moves <= Math.ceil(par * 2.2)) return 2;
    return 1;
  }

  return {
    LEVELS: LEVELS,
    mulberry32: mulberry32,
    neighbors: neighbors,
    genBoard: genBoard,
    isSolved: isSolved,
    inPlace: inPlace,
    canLineSlide: canLineSlide,
    lineSlide: lineSlide,
    keySlide: keySlide,
    isSolvable: isSolvable,
    constructivelySolvable: constructivelySolvable,
    starsFor: starsFor,
    rc: rc,
    idxOf: idxOf,
  };
});
