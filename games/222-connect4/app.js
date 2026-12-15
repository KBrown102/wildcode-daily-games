/* 222-connect4 · 视图/交互/音频层。依赖 game.js 暴露的 window.Connect4Logic。
   纯 Canvas2D，零外部依赖、零 CDN，桌面点选列 + 移动端触摸点列，60fps。 */
'use strict';
(function () {
  var G = window.Connect4Logic;
  if (!G) { console.error('Connect4Logic 未加载'); return; }

  var CELL = 86, MARGIN_X = 26, MARGIN_TOP = 96, MARGIN_BOTTOM = 26;
  var BOARD_W = G.COLS * CELL, BOARD_H = G.ROWS * CELL;
  var W = BOARD_W + MARGIN_X * 2;
  var H = BOARD_H + MARGIN_TOP + MARGIN_BOTTOM;
  var R = CELL * 0.40;

  var COL_P1 = '#ff6b6b', COL_P2 = '#4dd0e1', COL_GHOST = 'rgba(255,107,107,0.35)';
  var COL_GOLD = '#ffd166';
  var COL_BG0 = '#1b3a5b', COL_BG1 = '#0e1d33', COL_FRAME = '#10233d', COL_HOLE = '#0a1626';

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var board = G.createBoard();
  var current = 1;          // 1=玩家 2=AI
  var level = 2;
  var anim = null;          // 下落动画
  var aiThinking = false;
  var gameOver = false;
  var winner = 0;           // 0 无 / 1 玩家 / 2 AI / 3 平
  var winCells = null;
  var hoverCol = -1;
  var lastLanding = null;   // {row,col,t0}
  var winT0 = 0;
  var muted = false;

  var KEY_STREAK = 'c4_streak', KEY_BEST = 'c4_best', KEY_MUTE = 'c4_mute';
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  var streak = parseInt(lsGet(KEY_STREAK, '0'), 10) || 0;
  var bestStreak = parseInt(lsGet(KEY_BEST, '0'), 10) || 0;
  muted = lsGet(KEY_MUTE, '0') === '1';

  /* ---------- 音频（五声音阶） ---------- */
  var actx = null, masterGain = null;
  function ensureAudio() {
    if (actx) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
      masterGain = actx.createGain();
      masterGain.gain.value = muted ? 0 : 0.5;
      masterGain.connect(actx.destination);
    } catch (e) { actx = null; }
  }
  function tone(freq, dur, type, vol, when) {
    if (!actx || muted) return;
    try {
      var t = (when || actx.currentTime);
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(masterGain);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  }
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.00];
  function dropSound() { ensureAudio(); tone(330, 0.12, 'sine', 0.18); }
  function plopSound() { ensureAudio(); tone(196, 0.16, 'sine', 0.28); }
  function winSound() {
    ensureAudio();
    if (!actx) return;
    var base = Math.min(streak, 5);
    for (var i = 0; i < 4; i++) tone(PENTA[(base + i) % 5] || PENTA[i], 0.32, 'triangle', 0.3, actx.currentTime + i * 0.10);
  }
  function loseSound() { ensureAudio(); tone(160, 0.4, 'sine', 0.25); tone(120, 0.5, 'sine', 0.2, (actx ? actx.currentTime + 0.08 : 0)); }
  function drawSound() { ensureAudio(); tone(440, 0.3, 'sine', 0.2); tone(330, 0.4, 'sine', 0.16, (actx ? actx.currentTime + 0.1 : 0)); }
  function tickSound() { ensureAudio(); tone(660, 0.05, 'square', 0.08); }

  /* ---------- 几何/坐标 ---------- */
  function cellCenter(r, c) {
    return { x: MARGIN_X + c * CELL + CELL / 2, y: MARGIN_TOP + r * CELL + CELL / 2 };
  }
  function colFromX(x) {
    if (x < MARGIN_X || x > MARGIN_X + BOARD_W) return -1;
    var c = Math.floor((x - MARGIN_X) / CELL);
    return (c < 0 || c >= G.COLS) ? -1 : c;
  }
  function pointerToLogical(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    return { x: (clientX - rect.left) / rect.width * W, y: (clientY - rect.top) / rect.height * H };
  }

  /* ---------- 流程 ---------- */
  function startDrop(player, row, col) {
    var y1 = cellCenter(row, col).y;
    var y0 = MARGIN_TOP - CELL * 0.55;
    anim = { player: player, row: row, col: col, y0: y0, y1: y1, t0: now(), dur: 240 + row * 16, y: y0, onLand: function () { resolveMove(player, row, col); } };
    dropSound();
  }

  function resolveMove(player, row, col) {
    plopSound();
    lastLanding = { row: row, col: col, t0: now() };
    if (G.checkWin(board, row, col, player)) { endGame(player, row, col); return; }
    if (G.isFull(board)) { endGame(0, row, col); return; }
    if (player === 1) {
      current = 2; aiThinking = true;
      setTimeout(aiTurn, 430);
    } else {
      current = 1; aiThinking = false;
    }
  }

  function aiTurn() {
    if (gameOver) return;
    var col = G.chooseMove(board, 2, level);
    if (col < 0) { endGame(0); return; }
    var res = G.applyMove(board, col, 2);
    if (!res) { endGame(0); return; }
    board = res.board;
    startDrop(2, res.row, res.col);
  }

  function playerDrop(col) {
    ensureAudio();
    if (gameOver || current !== 1 || anim || col < 0) return;
    if (G.validCols(board).indexOf(col) === -1) return;
    var res = G.applyMove(board, col, 1);
    if (!res) return;
    board = res.board;
    startDrop(1, res.row, res.col);
  }

  function endGame(winnerPlayer, row, col) {
    gameOver = true; aiThinking = false;
    if (winnerPlayer === 1) {
      winner = 1; winCells = (row != null) ? G.winningCells(board, row, col, 1) : null;
      streak += 1; if (streak > bestStreak) { bestStreak = streak; lsSet(KEY_BEST, String(bestStreak)); }
      lsSet(KEY_STREAK, String(streak)); winSound(); winT0 = now();
    } else if (winnerPlayer === 2) {
      winner = 2; winCells = (row != null) ? G.winningCells(board, row, col, 2) : null;
      streak = 0; lsSet(KEY_STREAK, '0'); loseSound();
    } else {
      winner = 3; winCells = null; drawSound();
    }
    updateHUD();
  }

  function restartGame() {
    board = G.createBoard();
    current = 1; anim = null; aiThinking = false; gameOver = false;
    winner = 0; winCells = null; lastLanding = null; hoverCol = -1;
    updateHUD();
  }

  function setLevel(lv) {
    level = lv;
    var btns = document.querySelectorAll('.diff');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', parseInt(btns[i].getAttribute('data-level'), 10) === lv);
    }
    restartGame();
  }

  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  /* ---------- HUD ---------- */
  function updateHUD() {
    var s = document.getElementById('streak');
    var b = document.getElementById('best');
    if (s) s.textContent = streak;
    if (b) b.textContent = bestStreak;
  }

  /* ---------- 绘制 ---------- */
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawDisc(x, y, player, scale) {
    scale = scale || 1;
    var rr = R * scale;
    var grad = ctx.createRadialGradient(x - rr * 0.3, y - rr * 0.3, rr * 0.2, x, y, rr);
    if (player === 1) { grad.addColorStop(0, '#ff9a9a'); grad.addColorStop(1, COL_P1); }
    else { grad.addColorStop(0, '#9be7f0'); grad.addColorStop(1, COL_P2); }
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2; ctx.stroke();
    // 可辨识标记
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    if (player === 1) {
      ctx.beginPath(); ctx.arc(x, y, rr * 0.30, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.lineWidth = Math.max(2, rr * 0.16);
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath(); ctx.arc(x, y, rr * 0.42, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function draw(t) {
    // 背景
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, COL_BG0); bg.addColorStop(1, COL_BG1);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // 悬停列高亮
    if (!gameOver && current === 1 && !anim && hoverCol >= 0 && G.validCols(board).indexOf(hoverCol) !== -1) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      roundRect(MARGIN_X + hoverCol * CELL, MARGIN_TOP, CELL, BOARD_H, 10); ctx.fill();
      // 顶部幽灵棋子
      ctx.globalAlpha = 0.8;
      drawDisc(MARGIN_X + hoverCol * CELL + CELL / 2, MARGIN_TOP - CELL * 0.42, 1, 1);
      ctx.globalAlpha = 1;
    }

    // 棋盘外框
    ctx.fillStyle = COL_FRAME;
    roundRect(MARGIN_X - 10, MARGIN_TOP - 10, BOARD_W + 20, BOARD_H + 20, 18); ctx.fill();

    // 孔位
    for (var r = 0; r < G.ROWS; r++) {
      for (var c = 0; c < G.COLS; c++) {
        var p = cellCenter(r, c);
        ctx.fillStyle = COL_HOLE;
        ctx.beginPath(); ctx.arc(p.x, p.y, R + 4, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 棋子（动画中的那颗画在 anim.y）
    for (var rr = 0; rr < G.ROWS; rr++) {
      for (var cc = 0; cc < G.COLS; cc++) {
        var v = board[rr][cc];
        if (!v) continue;
        var ctr = cellCenter(rr, cc);
        if (anim && anim.row === rr && anim.col === cc) {
          drawDisc(ctr.x, anim.y, v, 1);
        } else {
          var sc = 1;
          if (lastLanding && lastLanding.row === rr && lastLanding.col === cc) {
            var el = t - lastLanding.t0;
            if (el < 260) sc = 1 + 0.22 * Math.exp(-el / 90);
          }
          drawDisc(ctr.x, ctr.y, v, sc);
        }
      }
    }

    // 胜利连线
    if (winCells && winCells.length >= 2) {
      var pulse = 0.5 + 0.5 * Math.sin(t / 180);
      var a = cellCenter(winCells[0][0], winCells[0][1]);
      var b2 = cellCenter(winCells[winCells.length - 1][0], winCells[winCells.length - 1][1]);
      ctx.save();
      ctx.strokeStyle = COL_GOLD; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.shadowColor = COL_GOLD; ctx.shadowBlur = 18 + pulse * 12;
      ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
      ctx.restore();
    }

    // AI 思考提示
    if (aiThinking && !gameOver) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '600 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('AI 思考中…', W / 2, MARGIN_TOP - CELL * 0.42);
    }

    // 结算遮罩
    if (gameOver) drawOverlay(t);
  }

  function drawOverlay(t) {
    ctx.fillStyle = 'rgba(8,16,30,0.78)';
    ctx.fillRect(0, 0, W, H);
    var title, sub, col;
    if (winner === 1) { title = '你赢了！'; sub = '连胜 ' + streak + ' · 最佳 ' + bestStreak; col = COL_P1; }
    else if (winner === 2) { title = 'AI 赢了'; sub = '连胜归零 · 最佳 ' + bestStreak; col = COL_P2; }
    else { title = '平局'; sub = '棋盘满了'; col = COL_GOLD; }

    ctx.textAlign = 'center';
    ctx.fillStyle = col;
    ctx.font = '800 46px system-ui, sans-serif';
    ctx.fillText(title, W / 2, H / 2 - 30);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '500 22px system-ui, sans-serif';
    ctx.fillText(sub, W / 2, H / 2 + 14);

    // 再来一局按钮
    var bw = 220, bh = 54, bx = W / 2 - bw / 2, by = H / 2 + 46;
    ctx.fillStyle = col;
    roundRect(bx, by, bw, bh, 14); ctx.fill();
    ctx.fillStyle = '#0e1d33';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('再来一局（R）', W / 2, by + bh / 2 + 8);
    overlayBtn = { x: bx, y: by, w: bw, h: bh };
  }
  var overlayBtn = null;

  /* ---------- 主循环 ---------- */
  function update(t) {
    if (anim) {
      var p = (t - anim.t0) / anim.dur;
      if (p >= 1) { anim.y = anim.y1; var a = anim; anim = null; if (a.onLand) a.onLand(); }
      else { var e = 1 - Math.pow(1 - p, 3); anim.y = anim.y0 + (anim.y1 - anim.y0) * e; }
    }
  }
  function frame(t) {
    try { update(t); draw(t); } catch (e) { if (window.__c4err) window.__c4err(e); }
    requestAnimationFrame(frame);
  }

  /* ---------- 输入 ---------- */
  function handlePoint(clientX, clientY) {
    if (!gameOver) {
      var lp = pointerToLogical(clientX, clientY);
      var c = colFromX(lp.x);
      playerDrop(c);
      return;
    }
    // 结算态：点按钮或任意处重开
    var lp2 = pointerToLogical(clientX, clientY);
    if (overlayBtn) {
      if (lp2.x >= overlayBtn.x && lp2.x <= overlayBtn.x + overlayBtn.w &&
          lp2.y >= overlayBtn.y && lp2.y <= overlayBtn.y + overlayBtn.h) {
        restartGame(); return;
      }
    }
    restartGame();
  }

  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    handlePoint(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', function (e) {
    var lp = pointerToLogical(e.clientX, e.clientY);
    hoverCol = colFromX(lp.x);
  });
  canvas.addEventListener('pointerleave', function () { hoverCol = -1; });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'r' || e.key === 'R' || e.key === ' ' || e.key === 'Enter') {
      if (gameOver) { e.preventDefault(); restartGame(); }
    }
  });

  // 难度按钮
  var diffBtns = document.querySelectorAll('.diff');
  for (var i = 0; i < diffBtns.length; i++) {
    (function (btn) {
      btn.addEventListener('click', function () { ensureAudio(); setLevel(parseInt(btn.getAttribute('data-level'), 10)); });
    })(diffBtns[i]);
  }
  // 静音
  var muteBtn = document.getElementById('mute');
  function syncMute() {
    if (muteBtn) muteBtn.textContent = muted ? '🔇 静音' : '🔊 音效';
    if (masterGain) masterGain.gain.value = muted ? 0 : 0.5;
  }
  if (muteBtn) {
    muteBtn.addEventListener('click', function () {
      ensureAudio(); muted = !muted; lsSet(KEY_MUTE, muted ? '1' : '0'); syncMute();
    });
  }
  // 重开
  var restartBtn = document.getElementById('restart');
  if (restartBtn) restartBtn.addEventListener('click', function () { ensureAudio(); restartGame(); });

  /* ---------- 自适应尺寸（CSS 缩放画布，逻辑坐标固定） ---------- */
  function resize() {
    var dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    var availW = Math.min(window.innerWidth - 24, 560);
    var availH = window.innerHeight - 150;
    var scale = Math.min(availW / W, availH / H);
    scale = Math.max(0.3, Math.min(scale, 1.4));
    canvas.style.width = Math.round(W * scale) + 'px';
    canvas.style.height = Math.round(H * scale) + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);

  /* ---------- 启动 ---------- */
  setLevel(level);
  syncMute();
  updateHUD();
  resize();
  requestAnimationFrame(frame);

  // 测试钩子
  window.C4 = {
    drop: playerDrop,
    restart: restartGame,
    setLevel: setLevel,
    getState: function () {
      return {
        current: current, gameOver: gameOver, winner: winner, level: level,
        streak: streak, bestStreak: bestStreak, anim: !!anim, aiThinking: aiThinking,
        board: G.cloneBoard(board), validCols: G.validCols(board)
      };
    }
  };
})();
