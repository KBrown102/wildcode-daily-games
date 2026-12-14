/* 逐格成王 · Checkers — 水墨跳棋：DOM 棋盘 + Canvas 竹影背景 + 共享 BGM
 * 分层：rules.js 纯规则 / 本文件 状态·AI·UI·存档 / index.html 结构 / style.css 样式
 */
(function () {
  'use strict';
  var R = window.CKRules;
  if (!R) { document.body.innerHTML = '<p style="padding:40px;font:18px serif">规则引擎未加载，请确认 rules.js 与 index.html 同目录。</p>'; return; }

  var $ = function (id) { return document.getElementById(id); };
  var cv = $('cv'), ctx = cv.getContext('2d');
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  /* ============ 存档 ============ */
  var SAVE_KEY = 'dg:checkers:v1';
  var ACH = [
    { id: 'first',  mk: '胜', name: '首胜',   note: '赢下第一局' },
    { id: 'king',   mk: '王', name: '封王',   note: '把一枚卒走上底线' },
    { id: 'triple', mk: '跃', name: '三连跃', note: '一子连吃三枚' },
    { id: 'clean',  mk: '净', name: '不悔',   note: '整局不悔棋而胜' },
    { id: 'streak3',mk: '势', name: '三连胜', note: '连续赢下三局' },
    { id: 'hard',   mk: '魁', name: '魁首',   note: '击败高手档' }
  ];
  function loadSave() {
    var base = { wins: 0, losses: 0, streak: 0, bestStreak: 0, diff: 0, unlocked: 0, mute: false, ach: {} };
    try {
      var v = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') || {};
      var s = {}; Object.keys(base).forEach(function (k) { s[k] = v[k] !== undefined ? v[k] : base[k]; });
      s.ach = v.ach || {};
      s.diff = clamp(s.diff | 0, 0, 2); s.unlocked = clamp(s.unlocked | 0, 0, 2);
      return s;
    } catch (_) { return base; }
  }
  var save = loadSave();
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {} }
  function unlock(id) { if (!save.ach[id]) { save.ach[id] = true; persist(); return true; } return false; }

  /* ============ 状态 ============ */
  var st = null;
  var rngState = 0x9e3779b9;
  function rnd() { rngState ^= rngState << 13; rngState ^= rngState >>> 17; rngState ^= rngState << 5; return (rngState >>> 0) / 4294967296; }
  function newState(diff) {
    return {
      board: R.createBoard(), turn: 1, diff: diff == null ? save.diff : diff,
      phase: 'play', sel: null, targets: [], history: [], comboLocked: false,
      moves: 0, capsMy: 0, capsAI: 0, undos: 0, startT: Date.now(), comboCaps: 0,
      phaseT: 0, aiTimer: null, result: null, hint: null, madeKing: false
    };
  }

  /* ============ 渲染棋盘 ============ */
  function buildBoard() {
    var bd = $('board'); bd.innerHTML = '';
    for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
      var cell = document.createElement('div');
      var dark = (r + c) % 2 === 1;
      cell.className = 'cell ' + (dark ? 'dark' : 'light') + (c === 0 ? (dark ? ' coord-d' : ' coord-l') : '');
      if (c === 0) cell.setAttribute('data-coord', String(8 - r));
      cell.dataset.r = r; cell.dataset.c = c;
      bd.appendChild(cell);
    }
  }
  function cellEl(r, c) { return $('board').children[r * 8 + c]; }
  function renderBoard() {
    if (!st) return;
    for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
      var el = cellEl(r, c), p = st.board[r][c];
      var isDark = (r + c) % 2 === 1;
      var isSel = st.sel && st.sel[0] === r && st.sel[1] === c;
      var tgt = st.targets.some(function (m) { return m.to[0] === r && m.to[1] === c; });
      var cap = tgt && st.targets.some(function (m) { return m.caps.length > 0; });
      var cls = 'cell ' + (isDark ? 'dark' : 'light') + (c === 0 ? (isDark ? ' coord-d' : ' coord-l') : '');
      if (tgt && p === 0) cls += ' target' + (cap ? ' capture' : '');
      if (isSel) cls += ' sel-ring';
      if (st.hint && ((st.hint.from[0] === r && st.hint.from[1] === c) || (st.hint.to[0] === r && st.hint.to[1] === c))) cls += ' sel-ring';
      el.className = cls;
      if (c === 0) el.setAttribute('data-coord', String(8 - r));
      var old = el.querySelector('.piece');
      if (old) old.remove();
      if (p) {
        var pc = document.createElement('div');
        pc.className = 'piece ' + (p > 0 ? 'mine' : 'theirs') + (R.isKing(p) ? ' king' : '') + (isSel ? ' sel' : '');
        el.appendChild(pc);
      }
    }
    $('mineCnt').textContent = R.countPieces(st.board, 1);
    $('theirCnt').textContent = R.countPieces(st.board, -1);
    $('undoN').textContent = st.undos;
    $('turnLabel').textContent = st.phase !== 'play' ? '终局' : (st.turn === 1 ? '轮到你' : '对手思考中…');
    $('turnLabel').style.color = st.turn === -1 && st.phase === 'play' ? 'var(--seal)' : '';
    var names = ['入门', '进阶', '高手'];
    $('diffLabel').textContent = names[st.diff];
  }
  function status(msg, hot) { var s = $('status'); s.textContent = msg; s.className = 'status' + (hot ? ' hot' : ''); }
  function toast(msg) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg; t.classList.add('on');
    clearTimeout(t._tm); t._tm = setTimeout(function () { t.classList.remove('on'); }, 1400);
  }
  /* toast 节点运行时补建（index 里没写死，避免遮挡） */
  function ensureToast() { if (!$('toast')) { var d = document.createElement('div'); d.id = 'toast'; d.className = 'toast'; $('view').appendChild(d); } }

  /* ============ 交互 ============ */
  function onCell(r, c) {
    if (!st || st.phase !== 'play' || st.turn !== 1) return;
    clearTimeout(st.aiTimer);
    var p = st.board[r][c];
    // 连跳中途：只允许点当前落点继续跳，不允许改选
    if (st.comboLocked) {
      var cvt = st.targets.filter(function (m) { return m.to[0] === r && m.to[1] === c; })[0];
      if (cvt) { doMove(cvt); return; }
      status('连跳未完 · 请点亮圈继续落子', true);
      return;
    }
    // 已选子：点合法落点则走
    if (st.sel) {
      var mv = st.targets.filter(function (m) { return m.to[0] === r && m.to[1] === c; })[0];
      if (mv) { st.hint = null; doMove(mv); return; }
      if (p > 0) { selectPiece(r, c); return; } // 改选
      st.sel = null; st.targets = []; renderBoard();
      status('已取消选中 · 点墨子重新走棋');
      return;
    }
    if (p > 0) selectPiece(r, c);
    else status('那是空位 · 先点一枚墨子');
  }
  // 把 genMoves 的完整连跳序列拆成「单步」——UI 逐步点击落子，每步只跳一个
  function firstStep(m) {
    if (!m.caps.length) return { from: m.from.slice(), to: m.to.slice(), caps: [] };
    var cap = m.caps[0];
    var to = [2 * cap[0] - m.from[0], 2 * cap[1] - m.from[1]];
    return { from: m.from.slice(), to: to, caps: [cap] };
  }
  function dedupSteps(steps) {
    var seen = {}, out = [];
    steps.forEach(function (s) {
      var k = s.to[0] + ',' + s.to[1];
      if (!seen[k]) { seen[k] = 1; out.push(s); }
    });
    return out;
  }
  function selectPiece(r, c) {
    var all = R.genMoves(st.board, 1);
    var mine = all.filter(function (m) { return m.from[0] === r && m.from[1] === c; });
    if (!mine.length) {
      var must = all.length && all[0].caps.length > 0;
      status(must ? '必须吃子 · 选一枚能跳的墨子' : '这枚墨子无处可走', must);
      return;
    }
    st.sel = [r, c]; st.targets = dedupSteps(mine.map(firstStep));
    var cap = mine[0].caps.length > 0;
    status(cap ? '可吃 · 点亮圈落子，连跳到底' : '可走 ' + st.targets.length + ' 处 · 点亮格落子');
    renderBoard();
  }
  function pushHistory() {
    st.history.push({ board: R.clone(st.board), turn: st.turn, moves: st.moves, capsMy: st.capsMy, capsAI: st.capsAI, madeKing: st.madeKing });
    if (st.history.length > 80) st.history.shift();
  }
  function doMove(m) {
    var wasKing = !R.isKing(st.board[m.from[0]][m.from[1]]);
    if (!st.comboLocked) { pushHistory(); st.comboCaps = 0; }   // 只有连跳第一手存历史、重置连跳计数
    st.board = R.applyMove(st.board, m, 1);
    st.moves++; st.capsMy += m.caps.length; st.comboCaps += m.caps.length;
    if (wasKing && (m.to[0] === 0)) { st.madeKing = true; if (unlock('king')) toast('棋谱解锁 · 封王'); }
    if (st.comboCaps >= 3 && unlock('triple')) toast('棋谱解锁 · 三连跃');
    st.sel = null; st.targets = [];
    // 连跳：落点若还能继续吃，锁住该子继续（同样拆成单步）
    var moreRaw = R.genCaptures(st.board, m.to[0], m.to[1]).filter(function (x) { return x.caps.length > 0; });
    if (moreRaw.length) {
      st.comboLocked = true;
      st.sel = [m.to[0], m.to[1]];
      st.targets = dedupSteps(moreRaw.map(function (x) { return firstStep({ from: [m.to[0], m.to[1]], to: x.to, caps: x.caps }); }));
      status('连跳！继续点亮圈落子', true);
      renderBoard(); return;
    }
    st.comboLocked = false;
    finishMyTurn();
  }
  function finishMyTurn() {
    if (checkEnd(-1)) return;
    st.turn = -1; renderBoard();
    status('对手正在落子…');
    st.aiTimer = setTimeout(aiTurn, 520);
  }
  function aiTurn() {
    if (!st || st.phase !== 'play') return;
    var m = R.chooseMove(st.board, -1, st.diff, rnd);
    if (!m) { checkEnd(-1); return; }
    st.board = R.applyMove(st.board, m, -1);
    st.moves++; st.capsAI += m.caps.length;
    if (m.caps.length >= 3) status('对手连吃 ' + m.caps.length + ' 枚');
    st.turn = 1; renderBoard();
    if (checkEnd(1)) return;
    var must = R.genMoves(st.board, 1);
    if (must.length && must[0].caps.length > 0) status('轮到你 · 对手留了口，你必须吃子', true);
    else status('轮到你 · 点墨子走棋');
  }
  function checkEnd(loserSide) {
    var alive = R.countPieces(st.board, loserSide) > 0 && R.hasMove(st.board, loserSide);
    if (alive) return false;
    endGame(loserSide === -1);
    return true;
  }
  function endGame(win) {
    clearTimeout(st.aiTimer);
    st.phase = 'over'; st.sel = null; st.targets = []; st.result = { win: win };
    var sec = Math.round((Date.now() - st.startT) / 1000);
    var mm = Math.floor(sec / 60), ss = sec % 60;
    $('resTime').textContent = mm + ':' + (ss < 10 ? '0' : '') + ss;
    $('resMoves').textContent = st.moves;
    $('resCaps').textContent = st.capsMy;
    var unlocked = '';
    if (win) {
      save.wins++; save.streak++; save.bestStreak = Math.max(save.bestStreak, save.streak);
      if (unlock('first')) unlocked += '初胜 · ';
      if (st.undos === 0 && unlock('clean')) unlocked += '不悔 · ';
      if (save.streak >= 3 && unlock('streak3')) unlocked += '三连胜 · ';
      if (st.diff === 2 && unlock('hard')) unlocked += '魁首 · ';
      if (save.unlocked < 2 && save.diff === 0 && save.unlocked === 0) { save.unlocked = 1; unlocked += '解锁进阶 · '; }
      else if (save.unlocked < 2 && save.diff === 1 && save.unlocked === 1) { save.unlocked = 2; unlocked += '解锁高手 · '; }
    } else { save.losses++; save.streak = 0; }
    persist();
    $('resEyebrow').textContent = win ? '胜局' : '此局已终';
    $('resTitle').textContent = win ? '胜' : '负';
    $('resDesc').textContent = win ? '你把卒走成了王。' : '棋盘还在，再来一局便是。';
    $('resUnlock').textContent = unlocked.replace(/ · $/, '');
    $('ovResult').querySelector('.result-sheet').classList.toggle('win', win);
    $('ovResult').style.display = 'flex';
    updateMeta(); updateLevels(); renderBoard();
  }
  function undo() {
    if (!st || st.phase !== 'play') return;
    clearTimeout(st.aiTimer);
    if (!st.history.length) { toast('还没有可悔的棋'); return; }
    var h = st.history.pop();
    st.board = h.board; st.turn = h.turn; st.moves = h.moves;
    st.capsMy = h.capsMy; st.capsAI = h.capsAI; st.madeKing = h.madeKing;
    st.sel = null; st.targets = []; st.hint = null; st.comboLocked = false; st.undos++;
    status('已悔一步 · 零惩罚');
    renderBoard();
  }
  function hint() {
    if (!st || st.phase !== 'play' || st.turn !== 1) return;
    var best = R.chooseMove(st.board, 1, 2, function () { return 0.5; });
    if (!best) return;
    st.hint = best;
    status('提示：' + R.cellName(best.from[0], best.from[1]) + ' → ' + R.cellName(best.to[0], best.to[1]), true);
    renderBoard();
  }
  function startGame(diff) {
    clearTimeout(st && st.aiTimer);
    if (diff == null) diff = save.diff;
    save.diff = diff; persist();
    st = newState(diff);
    $('ovStart').style.display = 'none';
    $('ovResult').style.display = 'none';
    $('ovAch').style.display = 'none';
    $('hud').classList.add('on');
    updateMeta(); updateLevels(); renderBoard();
    status('执墨先行 · 点一枚墨子走棋');
  }

  /* ============ 元数据 / 成就 ============ */
  function updateMeta() {
    $('streak').textContent = save.streak;
    $('wins').textContent = save.wins;
    $('losses').textContent = save.losses;
  }
  function updateLevels() {
    [0, 1, 2].forEach(function (d) {
      var b = document.querySelector('.lv[data-d="' + d + '"]');
      if (!b) return;
      var locked = d > save.unlocked;
      b.classList.toggle('locked', locked);
      b.classList.toggle('active', d === (st ? st.diff : save.diff));
      b.textContent = ['入门', '进阶', '高手'][d] + (locked ? ' 🔒' : '');
    });
  }
  function updateAch() {
    var g = $('achGrid'); g.innerHTML = '';
    ACH.forEach(function (a) {
      var on = !!save.ach[a.id];
      var d = document.createElement('div');
      d.className = 'ach' + (on ? ' on' : ' locked');
      d.innerHTML = '<div class="mk">' + (on ? a.mk : '·') + '</div><div class="tx"><b>' + a.name + '</b><small>' + a.note + '</small></div>';
      g.appendChild(d);
    });
  }

  /* ============ Canvas 竹影背景 ============ */
  var Dame = [];
  function seedBg() {
    Dame = [];
    for (var i = 0; i < 26; i++) Dame.push({ x: Math.random() * 720, y: Math.random() * 1160, r: 1.2 + Math.random() * 2.4, s: 8 + Math.random() * 18, ph: Math.random() * 6.28 });
  }
  function drawBg(t) {
    ctx.clearRect(0, 0, 720, 1160);
    var g = ctx.createLinearGradient(0, 0, 0, 1160);
    g.addColorStop(0, '#ece3cc'); g.addColorStop(1, '#ded2b6');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 720, 1160);
    // 远竹剪影
    ctx.save(); ctx.globalAlpha = 0.07; ctx.strokeStyle = '#3a4a2c';
    for (var i = 0; i < 7; i++) {
      var x = 30 + i * 108 + Math.sin(i) * 20;
      ctx.lineWidth = 8 + (i % 3) * 4;
      ctx.beginPath(); ctx.moveTo(x, 1160); ctx.quadraticCurveTo(x + 16, 700, x - 10, 120); ctx.stroke();
      for (var j = 0; j < 5; j++) {
        var ly = 180 + j * 190 + (i % 2) * 60;
        ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, ly); ctx.lineTo(x + (j % 2 ? 70 : -70), ly - 46); ctx.stroke();
      }
    }
    ctx.restore();
    // 漂浮微尘
    ctx.fillStyle = 'rgba(120,105,70,.18)';
    for (var k = 0; k < Dame.length; k++) {
      var d = Dame[k];
      var yy = (d.y - t * 0.012 * d.s) % 1160; if (yy < 0) yy += 1160;
      ctx.beginPath(); ctx.arc(d.x + Math.sin(t / 1400 + d.ph) * 10, yy, d.r, 0, 6.283); ctx.fill();
    }
  }

  /* ============ 主循环 ============ */
  var rafLast = 0;
  function frame(t) {
    var dt = Math.min(0.05, (t - rafLast) / 1000 || 0); rafLast = t;
    drawBg(t);
    requestAnimationFrame(frame);
  }

  /* ============ auto 截图态 ============ */
  function setupAuto() {
    document.documentElement.classList.add('autoshot');
    $('hud').classList.add('on');
    st = newState(2);
    // 摆一个残局：双方各剩数子，有一枚墨王，轮到玩家且有吃子高亮
    var b = Array.from({ length: 8 }, function () { return Array(8).fill(0); });
    b[0][4] = 2; b[1][3] = -1; b[2][5] = 1; b[3][4] = 1; b[3][6] = 1;
    b[4][3] = -1; b[4][5] = -1; b[5][2] = 1; b[5][6] = 1;
    b[6][1] = 1; b[6][5] = 1; b[7][0] = 1; b[2][1] = -2;
    st.board = b; st.phase = 'play'; st.turn = 1;
    var ms = R.genMoves(b, 1); if (ms.length) { st.sel = ms[0].from.slice(); st.targets = ms; }
    st.moves = 18; st.capsMy = 5; st.capsAI = 3;
    updateMeta(); updateLevels(); renderBoard();
  }

  /* ============ init ============ */
  function init() {
    buildBoard(); ensureToast(); seedBg();
    fit();
    $('btnMute').textContent = save.mute ? '✕' : '♪';
    if (window.BGM) BGM.setMuted(save.mute);
    updateMeta(); updateLevels(); updateAch();
    $('board').addEventListener('click', function (e) {
      var cell = e.target.closest('.cell'); if (!cell) return;
      onCell(+cell.dataset.r, +cell.dataset.c);
    });
    $('btnStart').addEventListener('click', function () { startGame(save.diff); });
    $('btnAgain').addEventListener('click', function () { startGame(st ? st.diff : save.diff); });
    $('btnUndo').addEventListener('click', undo);
    $('btnHint').addEventListener('click', hint);
    $('btnRestart').addEventListener('click', function () { startGame(st ? st.diff : save.diff); });
    $('btnMute').addEventListener('click', function () {
      save.mute = !save.mute; persist();
      $('btnMute').textContent = save.mute ? '✕' : '♪';
      if (window.BGM) BGM.setMuted(save.mute);
    });
    $('btnAch').addEventListener('click', function () { updateAch(); $('ovAch').style.display = 'flex'; });
    $('btnAchBack').addEventListener('click', function () { $('ovAch').style.display = 'none'; });
    $('btnResAch').addEventListener('click', function () { updateAch(); $('ovAch').style.display = 'flex'; });
    document.querySelectorAll('.lv').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = +b.dataset.d;
        if (d > save.unlocked) { toast('先赢下前一档才能解锁'); return; }
        startGame(d);
      });
    });
    window.addEventListener('resize', fit);
    if (new URLSearchParams(location.search).has('auto')) setupAuto();
    else { st = newState(save.diff); renderBoard(); }
    requestAnimationFrame(frame);
  }
  function fit() {
    var sc = Math.min(window.innerWidth / 720, window.innerHeight / 1160, 1);
    document.documentElement.style.setProperty('--sc', Math.max(0.4, sc));
  }

  /* ============ 测试钩子 ============ */
  window.__CK = {
    R: R,
    st: null,
    start: startGame,
    click: onCell,
    select: function (r, c) { selectPiece(r, c); },
    undo: undo,
    hint: hint,
    forceAI: aiTurn,
    setBoard: function (b) {
      clearTimeout(st && st.aiTimer);
      st.board = R.clone(b); st.turn = 1; st.sel = null; st.targets = [];
      st.comboLocked = false; st.comboCaps = 0; st.phase = 'play'; st.result = null; st.madeKing = false;
      $('ovResult').style.display = 'none'; $('ovAch').style.display = 'none';
      renderBoard();
    },
    state: function () {
      return {
        phase: st ? st.phase : null, turn: st ? st.turn : null, diff: st ? st.diff : null,
        mine: st ? R.countPieces(st.board, 1) : 0, theirs: st ? R.countPieces(st.board, -1) : 0,
        moves: st ? st.moves : 0, capsMy: st ? st.capsMy : 0, capsAI: st ? st.capsAI : 0,
        undos: st ? st.undos : 0, sel: st ? st.sel : null, targets: st ? st.targets.length : 0,
        history: st ? st.history.length : 0, madeKing: st ? st.madeKing : false,
        wins: save.wins, losses: save.losses, streak: save.streak, unlocked: save.unlocked, mute: save.mute,
        board: st ? R.clone(st.board) : null
      };
    },
    resetSave: function () {
      save = { wins: 0, losses: 0, streak: 0, bestStreak: 0, diff: 0, unlocked: 0, mute: save.mute, ach: {} };
      persist(); updateMeta(); updateLevels(); updateAch(); startGame(0);
    }
  };
  Object.defineProperty(window.__CK, 'st', { get: function () { return st; } });
  init();
})();
