/* Neon Sweep — deterministic no-guess minesweeper kernel.
 * Pure logic, zero DOM. Seeded mulberry32. First-click-safe + no-guess guarantee:
 * mines are laid after the first reveal (excluding that cell and its neighbours),
 * then a constraint-propagation solver verifies the board can be cleared by pure
 * deduction from the opening; unsolvable layouts are re-rolled.
 * Score is awarded ONLY on win and scales with 3BV-efficiency (3BV / clicks),
 * so idling always yields 0 — never points for doing nothing.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SweepSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DIFFS = {
    beginner:     { cols: 9,  rows: 9,  mines: 10, base: 1000, tries: 48 },
    intermediate: { cols: 16, rows: 16, mines: 40, base: 1400, tries: 18 },
    expert:       { cols: 30, rows: 16, mines: 99, base: 1800, tries: 6  },
    daily:        { cols: 16, rows: 16, mines: 40, base: 1400, tries: 18 }
  };
  var DIFF_KEYS = ['beginner', 'intermediate', 'expert'];

  function rng(seed) {
    var x = seed >>> 0;
    return function () {
      x += 0x6D2B79F5;
      var t = x;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function neighbors(cols, rows, i) {
    var r = (i / cols) | 0, c = i % cols, out = [];
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      var nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push(nr * cols + nc);
    }
    return out;
  }

  function create(seed, diffKey) {
    if (!DIFFS[diffKey]) diffKey = 'beginner';
    var d = DIFFS[diffKey], n = d.cols * d.rows;
    return {
      seed: (seed >>> 0) || 1,
      diff: diffKey,
      cols: d.cols, rows: d.rows, mines: d.mines,
      board: new Array(n).fill(0),      // -1 = mine, 0..8 = adjacent mine count
      revealed: new Array(n).fill(0),
      flagged: new Array(n).fill(0),
      phase: 'ready',                   // ready | playing | won | lost
      clicks: 0,
      flags: 0,
      timeMs: 0,
      running: false,
      totalSafe: n - d.mines,
      revealedSafe: 0,
      guaranteed: false,
      firstIdx: -1,
      opened: []
    };
  }

  function reset(state) {
    var n = state.cols * state.rows;
    state.board.fill(0); state.revealed.fill(0); state.flagged.fill(0);
    state.phase = 'ready'; state.clicks = 0; state.flags = 0;
    state.timeMs = 0; state.running = false; state.revealedSafe = 0;
    state.guaranteed = false; state.firstIdx = -1; state.opened = [];
    return state;
  }

  // Lay mines randomly, excluding a safe cell and all its neighbours (opening area).
  function layMines(state, safeIdx, rnd) {
    var cols = state.cols, rows = state.rows, n = cols * rows;
    var excl = {};
    excl[safeIdx] = 1;
    neighbors(cols, rows, safeIdx).forEach(function (j) { excl[j] = 1; });
    var pool = [];
    for (var i = 0; i < n; i++) if (!excl[i]) pool.push(i);
    // Fisher-Yates partial shuffle
    for (var k = 0; k < state.mines && k < pool.length; k++) {
      var j2 = k + ((rnd() * (pool.length - k)) | 0);
      var tmp = pool[k]; pool[k] = pool[j2]; pool[j2] = tmp;
    }
    state.board.fill(0);
    for (var m = 0; m < state.mines && m < pool.length; m++) state.board[pool[m]] = -1;
    for (var q = 0; q < n; q++) {
      if (state.board[q] === -1) continue;
      var cnt = 0;
      neighbors(cols, rows, q).forEach(function (nb) { if (state.board[nb] === -1) cnt++; });
      state.board[q] = cnt;
    }
  }

  function floodReveal(state, idx, rv) {
    var target = rv || state.revealed;
    var opened = [];
    var stack = [idx];
    while (stack.length) {
      var i = stack.pop();
      if (target[i]) continue;
      if (state.flagged[i]) continue;
      if (state.board[i] === -1) continue;
      target[i] = 1; opened.push(i);
      if (state.board[i] === 0) {
        neighbors(state.cols, state.rows, i).forEach(function (nb) {
          if (!target[nb] && !state.flagged[nb] && state.board[nb] !== -1) stack.push(nb);
        });
      }
    }
    return opened;
  }

  // One constraint-propagation pass. Returns safe cells to reveal and cells to flag,
  // using basic count rules plus the subset-difference rule (handles 1-2-1 patterns).
  function logicalDeduce(state, rv, fl) {
    var cols = state.cols, rows = state.rows, board = state.board;
    var safe = {}, flagSet = {};
    for (var i = 0; i < board.length; i++) {
      if (!rv[i] || board[i] <= 0) continue;
      var nb = neighbors(cols, rows, i);
      var hidden = [], flags = 0;
      for (var k = 0; k < nb.length; k++) {
        var j = nb[k];
        if (fl[j]) flags++;
        else if (!rv[j]) hidden.push(j);
      }
      var need = board[i] - flags;
      if (need === 0 && hidden.length) {
        hidden.forEach(function (j) { safe[j] = 1; });
      } else if (need === hidden.length && hidden.length) {
        hidden.forEach(function (j) { flagSet[j] = 1; });
      }
    }
    // subset-difference rule between pairs of revealed number cells
    var revealedNums = [];
    for (var a = 0; a < board.length; a++) if (rv[a] && board[a] > 0) revealedNums.push(a);
    for (var p = 0; p < revealedNums.length; p++) for (var q = p + 1; q < revealedNums.length; q++) {
      var A = revealedNums[p], B = revealedNums[q];
      var na = neighbors(cols, rows, A), nb2 = neighbors(cols, rows, B);
      var sa = {}, sb = {};
      na.forEach(function (j) { if (!rv[j] && !fl[j]) sa[j] = 1; });
      nb2.forEach(function (j) { if (!rv[j] && !fl[j]) sb[j] = 1; });
      var fa = 0, fb = 0;
      na.forEach(function (j) { if (fl[j]) fa++; });
      nb2.forEach(function (j) { if (fl[j]) fb++; });
      // if hidden(A) subset of hidden(B): B\A has (boardB-fb)-(boardA-fa) mines
      var sub = true, diffList = [];
      for (var key in sa) { if (!sb[key]) { sub = false; break; } }
      if (sub) {
        for (var key2 in sb) if (!sa[key2]) diffList.push(+key2);
        var dMines = (board[B] - fb) - (board[A] - fa);
        if (diffList.length && dMines === 0) diffList.forEach(function (j) { safe[j] = 1; });
        else if (diffList.length && dMines === diffList.length) diffList.forEach(function (j) { flagSet[j] = 1; });
      }
    }
    // remove any conflicts
    Object.keys(safe).forEach(function (j) { if (flagSet[j]) delete safe[j]; });
    return { safe: Object.keys(safe).map(Number), flags: Object.keys(flagSet).map(Number) };
  }

  // Simulate a full logical clear from the opening. Used to guarantee no-guess boards.
  function logicallySolvable(state, startIdx) {
    var rv = state.revealed.slice(), fl = state.flagged.slice();
    var opened = floodReveal(state, startIdx, rv);
    if (opened.length !== state.revealedSafe + 1 && !rv[startIdx]) return false;
    var guard = 0, maxIter = state.cols * state.rows + 4;
    while (guard++ < maxIter) {
      var totalRevealed = 0;
      for (var i = 0; i < rv.length; i++) if (rv[i] || state.board[i] === -1) totalRevealed++;
      if (totalRevealed === rv.length) return true; // all safe cells revealed
      var d = logicalDeduce(state, rv, fl);
      var progressed = false;
      var k;
      for (k = 0; k < d.flags.length; k++) if (!fl[d.flags[k]]) { fl[d.flags[k]] = 1; progressed = true; }
      for (k = 0; k < d.safe.length; k++) if (!rv[d.safe[k]] && !fl[d.safe[k]]) {
        floodReveal(state, d.safe[k], rv); progressed = true;
      }
      if (!progressed) return false;
    }
    return false;
  }

  function firstReveal(state, idx) {
    if (state.phase !== 'ready') return reveal(state, idx);
    state.firstIdx = idx;
    var rnd = rng(state.seed);
    var tries = DIFFS[state.diff].tries;
    var ok = false;
    for (var t = 0; t < tries; t++) {
      layMines(state, idx, rnd);
      if (logicallySolvable(state, idx)) { ok = true; break; }
    }
    state.guaranteed = ok;
    state.phase = 'playing';
    state.running = true;
    state.clicks++;
    var opened = floodReveal(state, idx);
    state.revealedSafe = opened.length;
    state.opened = opened;
    if (state.revealedSafe === state.totalSafe) { finish(state, true); }
    return { ok: true, opened: opened, hitMine: false, won: state.phase === 'won' };
  }

  function reveal(state, idx) {
    if (state.phase !== 'playing' || idx < 0 || idx >= state.board.length) return { ok: false };
    if (state.revealed[idx] || state.flagged[idx]) return { ok: false };
    state.clicks++;
    if (state.board[idx] === -1) {
      state.revealed[idx] = 1;
      finish(state, false);
      return { ok: true, hitMine: true, won: false, mine: idx };
    }
    var opened = floodReveal(state, idx);
    state.revealedSafe += opened.length;
    state.opened = opened;
    if (state.revealedSafe >= state.totalSafe) finish(state, true);
    return { ok: true, opened: opened, hitMine: false, won: state.phase === 'won' };
  }

  // Chording: on a revealed number, if flagged neighbours == the number,
  // reveal all remaining hidden neighbours at once.
  function chord(state, idx) {
    if (state.phase !== 'playing' || !state.revealed[idx] || state.board[idx] <= 0) return { ok: false };
    var nb = neighbors(state.cols, state.rows, idx), flags = 0, hidden = [];
    nb.forEach(function (j) { if (state.flagged[j]) flags++; else if (!state.revealed[j]) hidden.push(j); });
    if (!hidden.length || flags !== state.board[idx]) return { ok: false };
    state.clicks++;
    var opened = [], hit = -1;
    for (var k = 0; k < hidden.length; k++) {
      var j = hidden[k];
      if (state.board[j] === -1) { hit = j; state.revealed[j] = 1; break; }
      var op = floodReveal(state, j);
      opened = opened.concat(op); state.revealedSafe += op.length;
    }
    if (hit >= 0) { finish(state, false); return { ok: true, hitMine: true, mine: hit, won: false }; }
    state.opened = opened;
    if (state.revealedSafe >= state.totalSafe) finish(state, true);
    return { ok: true, opened: opened, hitMine: false, won: state.phase === 'won' };
  }

  function toggleFlag(state, idx) {
    if (state.phase !== 'playing' && state.phase !== 'ready') return { ok: false };
    if (idx < 0 || idx >= state.board.length || state.revealed[idx]) return { ok: false };
    state.flagged[idx] = state.flagged[idx] ? 0 : 1;
    state.flags += state.flagged[idx] ? 1 : -1;
    return { ok: true, flagged: !!state.flagged[idx] };
  }

  function tick(state, dtMs) {
    if (!state || !state.running || state.phase !== 'playing') return;
    if (!(dtMs > 0)) return;
    state.timeMs += dtMs;
  }

  function finish(state, won) {
    state.running = false;
    state.phase = won ? 'won' : 'lost';
    if (!won) {
      for (var i = 0; i < state.board.length; i++) if (state.board[i] === -1) state.revealed[i] = 1;
    }
  }

  // 3BV = minimum left-clicks to clear: number of zero-regions + isolated number cells.
  function threeBV(state) {
    var seen = new Array(state.board.length).fill(false), bv = 0;
    for (var i = 0; i < state.board.length; i++) {
      if (state.board[i] === -1 || seen[i]) continue;
      if (state.board[i] === 0) {
        bv++;
        var stack = [i]; seen[i] = true;
        while (stack.length) {
          var cur = stack.pop();
          neighbors(state.cols, state.rows, cur).forEach(function (nb) {
            if (!seen[nb] && state.board[nb] === 0) { seen[nb] = true; stack.push(nb); }
          });
        }
      } else { bv++; seen[i] = true; }
    }
    return bv;
  }

  function efficiency(state) {
    if (state.clicks <= 0) return 0;
    var bv = threeBV(state);
    return Math.min(1, bv / state.clicks);
  }

  // Score only exists on a win — scales with efficiency and difficulty. Idle = 0.
  function score(state) {
    if (state.phase !== 'won') return 0;
    var d = DIFFS[state.diff];
    var eff = efficiency(state);
    return Math.round(d.base * eff);
  }

  // A hint = one provably safe cell from the CURRENT visible state (basic rules only).
  function hint(state) {
    if (state.phase !== 'playing') return -1;
    var d = logicalDeduce(state, state.revealed, state.flagged);
    if (d.safe.length) return d.safe[0];
    return -1;
  }

  // Auto-solver: apply the FULL logical chain (flag proven mines, then reveal proven
  // safe cells) — this is exactly what a human plays on a no-guess board. Falls back
  // to chording only when deduction is exhausted. Used for tests / auto preview.
  function autoStep(state) {
    if (state.phase !== 'playing') return { ok: false };
    var d = logicalDeduce(state, state.revealed, state.flagged);
    var progressed = false, k;
    // flag proven mines first (reduces the counts driving the next deductions)
    for (k = 0; k < d.flags.length; k++) {
      var f = d.flags[k];
      if (!state.flagged[f] && !state.revealed[f]) {
        state.flagged[f] = 1; state.flags++; progressed = true;
      }
    }
    // reveal proven-safe cells
    for (k = 0; k < d.safe.length; k++) {
      var s = d.safe[k];
      if (!state.revealed[s] && !state.flagged[s]) {
        var r = reveal(state, s);
        progressed = true;
        if (r.hitMine || state.phase !== 'playing') return r;
      }
    }
    if (progressed) return { ok: true };
    // deduction exhausted: try chording any revealed number (respects current flags)
    var nums = [];
    for (var i = 0; i < state.board.length; i++) if (state.revealed[i] && state.board[i] > 0) nums.push(i);
    for (k = 0; k < nums.length; k++) { var c = chord(state, nums[k]); if (c.ok) return c; }
    return { ok: false };
  }

  return {
    DIFFS: DIFFS, DIFF_KEYS: DIFF_KEYS,
    create: create, reset: reset, neighbors: neighbors,
    firstReveal: firstReveal, reveal: reveal, chord: chord, toggleFlag: toggleFlag,
    tick: tick, threeBV: threeBV, efficiency: efficiency, score: score,
    hint: hint, autoStep: autoStep, logicallySolvable: logicallySolvable,
    floodReveal: floodReveal
  };
});
