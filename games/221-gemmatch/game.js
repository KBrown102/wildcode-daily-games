// 221-gemmatch · 纯逻辑层（无 DOM 依赖，可在 Node 中 require 测试）
// 负责：建盘、找匹配、交换、塌落补位、死局检测。
(function (global) {
  'use strict';

  const EMPTY = -1;

  function idx(r, c, cols) { return r * cols + c; }
  function randColor(colors) { return Math.floor(Math.random() * colors); }

  function gemAt(board, r, c) {
    const gems = board.gems;
    for (let i = 0; i < gems.length; i++) {
      if (gems[i].r === r && gems[i].c === c) return gems[i];
    }
    return null;
  }

  function byId(board, id) {
    const gems = board.gems;
    for (let i = 0; i < gems.length; i++) if (gems[i].id === id) return gems[i];
    return null;
  }

  function swapPositions(a, b) {
    const tr = a.r, tc = a.c;
    a.r = b.r; a.c = b.c;
    b.r = tr; b.c = tc;
  }

  function adjacent(a, b) {
    const dr = Math.abs(a.r - b.r), dc = Math.abs(a.c - b.c);
    return (dr + dc) === 1;
  }

  // 返回属于任意 >=3 连线的宝石 id 列表
  function findMatches(board) {
    const rows = board.rows, cols = board.cols;
    const grid = new Array(rows * cols).fill(EMPTY);
    for (const g of board.gems) grid[idx(g.r, g.c, cols)] = g.color;
    const matched = new Array(rows * cols).fill(false);

    // 横向
    for (let r = 0; r < rows; r++) {
      let run = 1;
      for (let c = 1; c <= cols; c++) {
        const cur = c < cols ? grid[idx(r, c, cols)] : EMPTY - 1;
        const prev = grid[idx(r, c - 1, cols)];
        if (c < cols && cur === prev && cur !== EMPTY) {
          run++;
        } else {
          if (run >= 3 && prev !== EMPTY) {
            for (let k = c - run; k < c; k++) matched[idx(r, k, cols)] = true;
          }
          run = 1;
        }
      }
    }
    // 纵向
    for (let c = 0; c < cols; c++) {
      let run = 1;
      for (let r = 1; r <= rows; r++) {
        const cur = r < rows ? grid[idx(r, c, cols)] : EMPTY - 1;
        const prev = grid[idx(r - 1, c, cols)];
        if (r < rows && cur === prev && cur !== EMPTY) {
          run++;
        } else {
          if (run >= 3 && prev !== EMPTY) {
            for (let k = r - run; k < r; k++) matched[idx(k, c, cols)] = true;
          }
          run = 1;
        }
      }
    }

    const ids = [];
    for (const g of board.gems) {
      if (matched[idx(g.r, g.c, cols)]) ids.push(g.id);
    }
    return ids;
  }

  // 是否存在任意一步可形成匹配
  function hasMove(board) {
    for (const g of board.gems) {
      const right = gemAt(board, g.r, g.c + 1);
      if (right) {
        swapPositions(g, right);
        const ok = findMatches(board).length > 0;
        swapPositions(g, right);
        if (ok) return true;
      }
      const down = gemAt(board, g.r + 1, g.c);
      if (down) {
        swapPositions(g, down);
        const ok = findMatches(board).length > 0;
        swapPositions(g, down);
        if (ok) return true;
      }
    }
    return false;
  }

  // 新建一个「无初始匹配 + 有可行步」的棋盘
  function newBoard(rows, cols, colors) {
    let attempt = 0;
    while (true) {
      attempt++;
      const board = { rows, cols, colors, nextId: 0, gems: [] };
      const grid = new Array(rows * cols).fill(EMPTY);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          let val, bad = true, guard = 0;
          while (bad && guard < 60) {
            guard++;
            val = randColor(colors);
            const l1 = c >= 1 ? grid[idx(r, c - 1, cols)] : EMPTY - 2;
            const l2 = c >= 2 ? grid[idx(r, c - 2, cols)] : EMPTY - 2;
            const u1 = r >= 1 ? grid[idx(r - 1, c, cols)] : EMPTY - 2;
            const u2 = r >= 2 ? grid[idx(r - 2, c, cols)] : EMPTY - 2;
            bad = (val === l1 && val === l2) || (val === u1 && val === u2);
          }
          grid[idx(r, c, cols)] = val;
        }
      }
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          board.gems.push({ id: board.nextId++, color: grid[idx(r, c, cols)], r, c });
        }
      }
      if (findMatches(board).length === 0 && hasMove(board)) return board;
      if (attempt > 400) return board; // 兜底
    }
  }

  // 塌落 + 顶部补新宝石（就地修改 board.gems）
  function collapse(board) {
    const rows = board.rows, cols = board.cols;
    for (let c = 0; c < cols; c++) {
      const colGems = [];
      for (let r = rows - 1; r >= 0; r--) {
        const g = gemAt(board, r, c);
        if (g) colGems.push(g);
      }
      for (let i = 0; i < colGems.length; i++) {
        colGems[i].r = rows - 1 - i;
        colGems[i].c = c;
      }
      const need = rows - colGems.length;
      for (let k = 0; k < need; k++) {
        board.gems.push({ id: board.nextId++, color: randColor(board.colors), r: k, c });
      }
    }
  }

  // 只塌落，不补新（用于测试塌落正确性）
  function collapseOnly(board, rand) {
    const rows = board.rows, cols = board.cols;
    for (let c = 0; c < cols; c++) {
      const colGems = [];
      for (let r = rows - 1; r >= 0; r--) {
        const g = gemAt(board, r, c);
        if (g) colGems.push(g);
      }
      for (let i = 0; i < colGems.length; i++) {
        colGems[i].r = rows - 1 - i;
        colGems[i].c = c;
      }
    }
  }

  const api = {
    EMPTY, idx, randColor, gemAt, byId, swapPositions, adjacent,
    findMatches, hasMove, newBoard, collapse, collapseOnly
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.MatchLogic = api;
  }
})(typeof window !== 'undefined' ? window : this);
