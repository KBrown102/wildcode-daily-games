/* 夜拼 · 一圆月 — 表现层（Canvas2D 画板 + DOM 玻璃 HUD + 输入 + 音频 + 关卡进度）
 * 依赖同目录 engine.js（window.MoonTile）。零外部依赖、离线可用。 */
(function () {
  'use strict';
  var E = window.MoonTile;
  var LS_KEY = 'moontile_v1';

  // ---------- 持久化 ----------
  function load() { try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch (e) { return {}; } }
  function save(d) { try { localStorage.setItem(LS_KEY, JSON.stringify(d)); } catch (e) {} }
  var prog = load();
  if (!prog.best) prog.best = {};
  if (typeof prog.mute !== 'boolean') prog.mute = false;

  // ---------- DOM ----------
  function $(s) { return document.querySelector(s); }
  var canvas = $('#board');
  var ctx = canvas.getContext('2d');
  var topbarEl = $('#topbar'), menuEl = $('#menu'), winEl = $('#win');
  var hudLevel = $('#hudLevel'), hudMoves = $('#hudMoves'), hudBest = $('#hudBest'), hudProg = $('#hudProg');
  var btnUndo = $('#btnUndo'), btnRestart = $('#btnRestart'), btnMenu = $('#btnMenu'), btnMute = $('#btnMute');

  // ---------- 音频（五声音阶柔和合成） ----------
  var AC = null;
  function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') { AC.resume(); } return AC; }
  var PENTA = [0, 2, 4, 7, 9];
  function tone(semi) { var base = 246.94; return base * Math.pow(2, (PENTA[((semi % 5) + 5) % 5] + 12 * Math.floor(semi / 5)) / 12); }
  function note(freq, dur, type, gain) {
    if (prog.mute) return; var a = ac(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.value = freq; o.connect(g); g.connect(a.destination);
    var t = a.currentTime; g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain || 0.07, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o.stop(t + dur + 0.03);
  }
  function sClick(semi) { note(tone(semi), 0.16, 'triangle', 0.05); }
  function sSnap() { note(tone(7), 0.22, 'sine', 0.06); }
  function sWin() { var seq = [0, 2, 4, 7, 9, 12]; seq.forEach(function (s, i) { setTimeout(function () { note(tone(s), 0.45, 'sine', 0.07); }, i * 95); }); }

  // ---------- 画面（程序化夜景，按关卡变化） ----------
  function makePicture(size, li) {
    var TS = 120, px = size * TS;
    var cv = document.createElement('canvas'); cv.width = px; cv.height = px;
    var c = cv.getContext('2d');
    var rng = E.mulberry32((li * 977 + 17) >>> 0);
    var g = c.createLinearGradient(0, 0, 0, px);
    g.addColorStop(0, '#11141f'); g.addColorStop(0.6, '#0a0c15'); g.addColorStop(1, '#05060c');
    c.fillStyle = g; c.fillRect(0, 0, px, px);
    var motif = li % 6;
    var warm = '#C4553B';
    if (motif === 0 || motif === 1) { // 月 + 星 / 月 + 山
      // 星
      c.save();
      for (var i = 0; i < 60; i++) {
        var sx = rng() * px, sy = rng() * px * 0.8, sr = rng() * 1.4 + 0.3;
        c.globalAlpha = 0.3 + rng() * 0.5; c.fillStyle = '#cfd6e6';
        c.beginPath(); c.arc(sx, sy, sr, 0, 7); c.fill();
      }
      c.restore();
      // 月
      var mx = px * (0.66 + rng() * 0.14), my = px * 0.26, mr = px * 0.12;
      var gg = c.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 2.4);
      gg.addColorStop(0, 'rgba(245,238,214,0.95)'); gg.addColorStop(0.4, 'rgba(220,210,180,0.35)'); gg.addColorStop(1, 'rgba(220,210,180,0)');
      c.fillStyle = gg; c.beginPath(); c.arc(mx, my, mr * 2.4, 0, 7); c.fill();
      c.fillStyle = '#f3eccf'; c.beginPath(); c.arc(mx, my, mr, 0, 7); c.fill();
      if (motif === 1) {
        var cols = ['#1a2138', '#141a2c', '#0e1320'];
        for (var k = 0; k < 3; k++) {
          c.fillStyle = cols[k]; var base = px * (0.78 + k * 0.07);
          c.beginPath(); c.moveTo(0, px);
          var steps = 5; for (var s = 0; s <= steps; s++) {
            var xx = px * s / steps; var hh = base - Math.abs(Math.sin(s * 1.7 + k) ) * px * 0.22 - rng() * px * 0.03;
            c.lineTo(xx, hh);
          }
          c.lineTo(px, px); c.closePath(); c.fill();
        }
      }
    } else if (motif === 2) { // 波纹
      for (var b = 0; b < 7; b++) {
        c.strokeStyle = 'rgba(120,150,190,' + (0.10 + b * 0.03) + ')'; c.lineWidth = px * 0.012;
        c.beginPath();
        for (var x = 0; x <= px; x += 6) {
          var y = px * (0.2 + b * 0.1) + Math.sin(x / px * 6.28 * 2 + b) * px * 0.03;
          if (x === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.stroke();
      }
      c.fillStyle = warm; c.globalAlpha = 0.5; c.beginPath(); c.arc(px * 0.5, px * 0.5, px * 0.03, 0, 7); c.fill(); c.globalAlpha = 1;
    } else if (motif === 3) { // 林
      for (var t = 0; t < 9; t++) {
        var tx = px * (0.06 + t * 0.1 + (rng() - 0.5) * 0.02);
        c.strokeStyle = '#2a2336'; c.lineWidth = px * 0.018; c.beginPath(); c.moveTo(tx, px); c.lineTo(tx, px * 0.55); c.stroke();
        c.fillStyle = ['#27414a', '#2c3a3a', '#22323c'][t % 3]; c.globalAlpha = 0.9;
        c.beginPath(); c.arc(tx, px * 0.5, px * (0.07 + rng() * 0.03), 0, 7); c.fill(); c.globalAlpha = 1;
      }
      c.fillStyle = warm; c.globalAlpha = 0.45; c.beginPath(); c.arc(px * 0.82, px * 0.2, px * 0.025, 0, 7); c.fill(); c.globalAlpha = 1;
    } else if (motif === 4) { // 灯
      c.fillStyle = 'rgba(200,210,230,0.15)'; c.fillRect(0, px * 0.5, px, px * 0.5);
      for (var l = 0; l < 6; l++) {
        var lx = px * (0.12 + l * 0.15), ly = px * (0.4 + (l % 2) * 0.12);
        var lg = c.createRadialGradient(lx, ly, 1, lx, ly, px * 0.06);
        lg.addColorStop(0, 'rgba(196,85,59,0.9)'); lg.addColorStop(1, 'rgba(196,85,59,0)');
        c.fillStyle = lg; c.beginPath(); c.arc(lx, ly, px * 0.06, 0, 7); c.fill();
        c.fillStyle = '#e8a07c'; c.beginPath(); c.ellipse(lx, ly, px * 0.018, px * 0.028, 0, 0, 7); c.fill();
      }
    } else { // 城
      var w = px / 9;
      for (var b2 = 0; b2 < 9; b2++) {
        var bh = px * (0.2 + rng() * 0.5);
        c.fillStyle = '#161b2b'; c.fillRect(b2 * w + w * 0.1, px - bh, w * 0.8, bh);
        c.fillStyle = 'rgba(196,85,59,0.55)';
        for (var wy = px - bh + 6; wy < px - 6; wy += 14) for (var wx = b2 * w + w * 0.2; wx < b2 * w + w * 0.8; wx += 12) {
          if (rng() > 0.5) c.fillRect(wx, wy, 4, 6);
        }
      }
    }
    return cv;
  }

  // ---------- 布局 ----------
  var dpr = Math.min(2.6, window.devicePixelRatio || 1);
  var cssW = 0, cssH = 0, ts = 0, ox = 0, oy = 0;
  function resize() {
    var wrap = canvas.parentNode;
    cssW = wrap.clientWidth; cssH = wrap.clientHeight;
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (S) computeLayout();
  }
  function computeLayout() {
    var pad = 0.94;
    ts = Math.floor(Math.min(cssW, cssH) * pad / S.size);
    var bp = ts * S.size;
    ox = Math.floor((cssW - bp) / 2); oy = Math.floor((cssH - bp) / 2);
  }

  // ---------- 游戏状态 ----------
  var S = null;
  function startLevel(i) {
    var cfg = E.LEVELS[i];
    var b = E.genBoard(cfg.size, cfg.shuffle, i * 7919 + 1);
    S = { i: i, size: cfg.size, tiles: b.tiles.slice(), blank: b.blank, par: cfg.shuffle, moves: 0, history: [], anim: null, won: false, pic: null, glow: 0 };
    S.pic = makePicture(cfg.size, i);
    topbarEl.classList.remove('hidden'); menuEl.classList.add('hidden'); winEl.classList.add('hidden');
    resize();
    updateHud();
  }
  function updateHud() {
    if (!S) return;
    hudLevel.textContent = ('第 ' + (S.i + 1) + ' 关 · ' + S.size + '×' + S.size);
    hudMoves.textContent = '步数 ' + S.moves;
    hudProg.textContent = '归位 ' + E.inPlace(S.tiles) + '/' + (S.size * S.size);
    var best = prog.best[S.i];
    hudBest.textContent = best ? ('最佳 ' + best.moves + '步 ' + starStr(best.stars)) : '最佳 —';
    btnUndo.disabled = S.history.length === 0;
    btnMute.textContent = prog.mute ? '🔇' : '🔊';
  }
  function starStr(n) { return '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n); }

  // ---------- 移动 ----------
  function applySlide(res) {
    if (!res || !res.ok) return;
    var before = E.inPlace(S.tiles);
    S.history.push({ tiles: S.tiles.slice(), blank: S.blank, moves: S.moves });
    S.tiles = res.tiles; S.blank = res.blank; S.moves++;
    S.anim = { moves: res.moves, t0: performance.now(), dur: 120 };
    var after = E.inPlace(S.tiles);
    if (after > before) sSnap(); else sClick(Math.min(5, S.moves % 5));
    updateHud();
    if (E.isSolved(S.tiles)) { S.won = true; sWin(); }
  }
  function doCell(idx) {
    if (!S || S.won) return;
    if (E.canLineSlide(S.size, S.blank, idx)) applySlide(E.lineSlide(S.size, S.tiles, S.blank, idx));
  }
  function doKey(dir) {
    if (!S || S.won) return;
    applySlide(E.keySlide(S.size, S.tiles, S.blank, dir));
  }
  function undo() {
    if (!S || S.history.length === 0) return;
    var h = S.history.pop();
    S.tiles = h.tiles; S.blank = h.blank; S.moves = h.moves; S.anim = null; S.won = false;
    updateHud();
  }

  // ---------- 渲染 ----------
  function rc(i) { return [Math.floor(i / S.size), i % S.size]; }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function drawTile(r, c, v, correct) {
    var x = ox + c * ts, y = oy + r * ts, g = 2;
    ctx.save();
    roundRect(x + 2, y + 2, ts - 4, ts - 4, Math.max(4, ts * 0.08)); ctx.clip();
    var sp = v - 1, sr = Math.floor(sp / S.size), sc = sp % S.size;
    ctx.drawImage(S.pic, sc * 120, sr * 120, 120, 120, x + 2, y + 2, ts - 4, ts - 4);
    // 暗化叠层，未归位略暗
    if (!correct) { ctx.fillStyle = 'rgba(8,10,18,0.32)'; ctx.fillRect(x + 2, y + 2, ts - 4, ts - 4); }
    ctx.restore();
    // 边框
    ctx.lineWidth = correct ? 2 : 1;
    ctx.strokeStyle = correct ? 'rgba(196,85,59,0.9)' : 'rgba(180,190,210,0.18)';
    roundRect(x + 2, y + 2, ts - 4, ts - 4, Math.max(4, ts * 0.08)); ctx.stroke();
    if (correct) { ctx.save(); ctx.shadowColor = 'rgba(196,85,59,0.7)'; ctx.shadowBlur = 10; ctx.stroke(); ctx.restore(); }
    // 角标数字
    ctx.fillStyle = correct ? 'rgba(255,220,200,0.85)' : 'rgba(220,228,240,0.45)';
    ctx.font = Math.round(ts * 0.2) + 'px system-ui, sans-serif';
    ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    ctx.fillText(String(v), x + ts * 0.12, y + ts * 0.08);
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function render(now) {
    requestAnimationFrame(render);
    ctx.clearRect(0, 0, cssW, cssH);
    if (!S) return;
    // 背景
    var bg = ctx.createLinearGradient(0, 0, 0, cssH);
    bg.addColorStop(0, '#0c0e18'); bg.addColorStop(1, '#05060c');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cssW, cssH);
    if (S.won) { S.glow = Math.min(1, S.glow + 0.04); }
    // 动画进度
    var e = 1, animating = false;
    if (S.anim) {
      var p = (now - S.anim.t0) / S.anim.dur;
      if (p >= 1) { S.anim = null; } else { e = ease(p); animating = true; }
    }
    var movingTo = {};
    if (S.anim) for (var m = 0; m < S.anim.moves.length; m++) movingTo[S.anim.moves[m].to] = S.anim.moves[m];
    // 静态层
    for (var idx = 0; idx < S.tiles.length; idx++) {
      var v = S.tiles[idx]; if (v === 0) continue;
      if (animating && movingTo[idx]) continue;
      var rr = rc(idx); var correct = v === (idx + 1) % S.tiles.length;
      drawTile(rr[0], rr[1], v, correct);
    }
    // 动画层（滑动的块）
    if (animating) {
      for (var k = 0; k < S.anim.moves.length; k++) {
        var mv = S.anim.moves[k];
        var f = rc(mv.from), t = rc(mv.to);
        var cr = f[0] + (t[0] - f[0]) * e, cc = f[1] + (t[1] - f[1]) * e;
        var val = S.tiles[mv.to];
        var correct2 = val === (mv.to + 1) % S.tiles.length;
        drawTile(cr, cc, val, correct2);
      }
    }
    // 通关暖光
    if (S.glow > 0) {
      ctx.fillStyle = 'rgba(196,85,59,' + (0.10 * S.glow) + ')';
      ctx.fillRect(ox, oy, ts * S.size, ts * S.size);
    }
    // 通关后弹出结算（动画结束后）
    if (S.won && S.anim === null && !winShown) { showWin(); }
  }
  var winShown = false;

  // ---------- 结算 ----------
  function showWin() {
    if (winShown) return; winShown = true;
    var stars = E.starsFor(S.moves, S.par);
    var prev = prog.best[S.i];
    if (!prev || S.moves < prev.moves) prog.best[S.i] = { moves: S.moves, stars: Math.max(stars, prev ? prev.stars : 0) };
    else if (prev && stars > prev.stars) prog.best[S.i].stars = stars;
    save(prog);
    $('#winStars').textContent = starStr(stars);
    $('#winMoves').textContent = '用了 ' + S.moves + ' 步（参考 ' + S.par + '）';
    var nb = prog.best[S.i];
    $('#winBest').textContent = '最佳 ' + nb.moves + ' 步 ' + starStr(nb.stars);
    $('#winNext').style.display = (S.i < E.LEVELS.length - 1) ? '' : 'none';
    winEl.classList.remove('hidden');
    updateHud();
  }

  // ---------- 菜单 ----------
  function buildMenu() {
    var grid = $('#levelGrid'); grid.innerHTML = '';
    for (var i = 0; i < E.LEVELS.length; i++) {
      (function (i) {
        var cfg = E.LEVELS[i];
        var unlocked = (i === 0) || !!prog.best[i - 1];
        var cell = document.createElement('button');
        cell.className = 'lvl' + (unlocked ? '' : ' locked');
        var best = prog.best[i];
        cell.innerHTML = '<div class="ln">' + (i + 1) + '</div><div class="ls">' + cfg.size + '×' + cfg.size + '</div>' +
          '<div class="lb">' + (best ? starStr(best.stars) : (unlocked ? '—' : '🔒')) + '</div>';
        if (unlocked) cell.addEventListener('click', function () { winShown = false; startLevel(i); });
        grid.appendChild(cell);
      })(i);
    }
  }
  function showMenu() { winShown = false; S = null; buildMenu(); topbarEl.classList.add('hidden'); winEl.classList.add('hidden'); menuEl.classList.remove('hidden'); }

  // ---------- 输入 ----------
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault(); ac();
    if (!S || S.won) return;
    var rect = canvas.getBoundingClientRect();
    var x = e.clientX - rect.left, y = e.clientY - rect.top;
    var c = Math.floor((x - ox) / ts), r = Math.floor((y - oy) / ts);
    if (r < 0 || c < 0 || r >= S.size || c >= S.size) return;
    doCell(r * S.size + c);
  });
  window.addEventListener('keydown', function (e) {
    if (!menuEl.classList.contains('hidden')) return;
    if (e.key === 'ArrowUp') { doKey('down'); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { doKey('up'); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { doKey('right'); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { doKey('left'); e.preventDefault(); }
    else if (e.key === 'z' || e.key === 'Z') undo();
    else if (e.key === 'r' || e.key === 'R') { winShown = false; startLevel(S.i); }
    else if (e.key === 'Escape') showMenu();
  });
  btnUndo.addEventListener('click', undo);
  btnRestart.addEventListener('click', function () { winShown = false; startLevel(S.i); });
  btnMenu.addEventListener('click', showMenu);
  btnMute.addEventListener('click', function () { prog.mute = !prog.mute; save(prog); ac(); if (!prog.mute) sClick(0); updateHud(); });
  $('#winNext').addEventListener('click', function () { winShown = false; if (S.i < E.LEVELS.length - 1) startLevel(S.i + 1); });
  $('#winReplay').addEventListener('click', function () { winShown = false; startLevel(S.i); });
  $('#winMenu').addEventListener('click', showMenu);

  window.addEventListener('resize', resize);
  // 探针（供自动化验证）
  window.__MOON = { engine: E, getState: function () { return S; }, startLevel: startLevel, doCell: doCell, doKey: doKey, undo: undo, showMenu: showMenu, isSolved: function () { return S && E.isSolved(S.tiles); } };

  requestAnimationFrame(render);
  showMenu();
})();
