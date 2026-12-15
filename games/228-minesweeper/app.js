/* 228 扫雷 · 心里有数 —— 渲染 / 输入 / 声音层
 * 逻辑全在 game.js（全局 MS），这里只负责画出来、听得见、点得到。
 */
(function () {
  'use strict';

  var cv = document.getElementById('c');
  var ctx = cv.getContext('2d');
  var modeBtn = document.getElementById('modeBtn');
  var restartBtn = document.getElementById('restartBtn');
  var muteBtn = document.getElementById('muteBtn');

  var W = 0, H = 0, DPR = 1;
  var HUD = 58, PAD = 14, BOTTOM = 76;

  var g = MS.createGame({});
  var appState = 'title';       // title | run
  var mode = 'dig';             // dig | flag
  var muted = false;

  var an = null, dl = null, fa = null, mineShow = null;  // 每格动画
  var parts = [], floats = [];
  var shake = 0, flash = 0, winT = 0, hover = -1;
  var best = 0, bestLv = 1;

  try {
    best = parseInt(localStorage.getItem('ms_best') || '0', 10) || 0;
    bestLv = parseInt(localStorage.getItem('ms_bestlv') || '1', 10) || 1;
  } catch (e) { }

  function syncBoard() {
    var N = g.size * g.size;
    an = new Float32Array(N);
    dl = new Float32Array(N);
    fa = new Float32Array(N);
    mineShow = new Float32Array(N);
    parts.length = 0; floats.length = 0;
    winT = 0;
  }
  syncBoard();

  /* ---------- 声音 ---------- */
  var AC = null;
  var SCALE = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33];
  function ac() {
    if (!AC) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (C) { try { AC = new C(); } catch (e) { AC = null; } }
    }
    if (AC && AC.state === 'suspended' && AC.resume) { try { AC.resume(); } catch (e) { } }
    return AC;
  }
  function tone(freq, dur, type, vol, delay) {
    if (muted) return;
    var a = ac(); if (!a) return;
    try {
      var t0 = a.currentTime + (delay || 0);
      var o = a.createOscillator(), gn = a.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      gn.gain.setValueAtTime(0, t0);
      gn.gain.linearRampToValueAtTime(vol == null ? 0.14 : vol, t0 + 0.012);
      gn.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      o.connect(gn); gn.connect(a.destination);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) { }
  }
  function thud() {
    if (muted) return;
    var a = ac(); if (!a) return;
    try {
      var t0 = a.currentTime;
      var o = a.createOscillator(), gn = a.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(180, t0);
      o.frequency.exponentialRampToValueAtTime(42, t0 + 0.45);
      gn.gain.setValueAtTime(0.3, t0);
      gn.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.5);
      o.connect(gn); gn.connect(a.destination);
      o.start(t0); o.stop(t0 + 0.55);
    } catch (e) { }
  }

  /* ---------- 布局 ---------- */
  var view = { ox: 0, oy: 0, cs: 24 };
  function resize() {
    W = window.innerWidth || 360;
    H = window.innerHeight || 640;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    layout();
  }
  function layout() {
    var availW = W - PAD * 2;
    var availH = H - HUD - BOTTOM - PAD;
    var cs = Math.floor(Math.min(availW, availH) / g.size);
    cs = Math.max(14, cs);
    view.cs = cs;
    var bw = cs * g.size;
    view.ox = Math.round((W - bw) / 2);
    view.oy = Math.round(HUD + (availH - bw) / 2 + PAD * 0.2);
    if (view.oy < HUD) view.oy = HUD;
  }
  window.addEventListener('resize', resize);

  /* ---------- 事件消化 ---------- */
  function drain() {
    var evs = g.events, i, k;
    var maxD = 0, opened = 0;
    for (i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.t === 'reveal') {
        dl[e.i] = e.d * 0.028; an[e.i] = 0;
        if (e.d > maxD) maxD = e.d;
        opened++;
      } else if (e.t === 'flag') {
        fa[e.i] = 0.001;
        if (!e.auto) tone(SCALE[4], 0.08, 'square', 0.07);
      } else if (e.t === 'unflag') {
        fa[e.i] = 0;
        tone(SCALE[1], 0.07, 'square', 0.05);
      } else if (e.t === 'gain') {
        var cx = view.ox + (e.i % g.size + 0.5) * view.cs;
        var cy = view.oy + (((e.i / g.size) | 0) + 0.5) * view.cs;
        if (e.v > 0) floats.push({ x: cx, y: cy, t: 'plus' + e.v, life: 1 });
        var step = Math.min(6, Math.max(0, Math.round(Math.log(e.n + 1) / Math.log(2))));
        tone(SCALE[step], 0.16, 'sine', 0.12);
        if (e.n > 3) tone(SCALE[Math.min(6, step + 2)], 0.18, 'sine', 0.07, 0.09);
      } else if (e.t === 'shield') {
        fa[e.i] = 0.001;
        shake = Math.max(shake, 7);
        flash = 0.5;
        burst(e.i, '#8fd0ff', 26);
        floats.push({ x: view.ox + (e.i % g.size + 0.5) * view.cs, y: view.oy + (((e.i / g.size) | 0) + 0.5) * view.cs, t: 'shield', life: 1.4 });
        tone(196, 0.18, 'sawtooth', 0.12);
        tone(392, 0.3, 'sine', 0.12, 0.1);
      } else if (e.t === 'boom') {
        mineShow[e.i] = 0.001;
        shake = 16; flash = 1;
        burst(e.i, '#ff8a6b', 46);
        thud();
      } else if (e.t === 'showmine') {
        mineShow[e.i] = -0.06 * (1 + (i % 12));
      } else if (e.t === 'win') {
        winT = 0.001;
        for (k = 0; k < 5; k++) tone(SCALE[k], 0.34, 'sine', 0.11, k * 0.1);
        var cnt = 0;
        for (k = 0; k < g.mine.length; k++) if (g.mine[k] && cnt < 26) { burst(k, '#ffd79a', 6); cnt++; }
      }
    }
    evs.length = 0;
  }

  function burst(i, color, n) {
    var cx = view.ox + (i % g.size + 0.5) * view.cs;
    var cy = view.oy + (((i / g.size) | 0) + 0.5) * view.cs;
    for (var k = 0; k < n; k++) {
      var a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 150;
      parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: 0.5 + Math.random() * 0.6, c: color, r: 1 + Math.random() * 2.4 });
    }
  }

  /* ---------- 输入 ---------- */
  function cellAt(px, py) {
    var x = Math.floor((px - view.ox) / view.cs);
    var y = Math.floor((py - view.oy) / view.cs);
    if (x < 0 || y < 0 || x >= g.size || y >= g.size) return -1;
    return y * g.size + x;
  }
  function pos(ev) {
    var r = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { left: 0, top: 0 };
    return { x: (ev.clientX || 0) - r.left, y: (ev.clientY || 0) - r.top };
  }

  function act(i, forceFlag) {
    if (i < 0) return;
    var x = i % g.size, y = (i / g.size) | 0;
    MS.tap(g, x, y, forceFlag ? 'flag' : mode);
    drain();
    saveBest();
  }

  function saveBest() {
    if (g.score > best) { best = g.score; try { localStorage.setItem('ms_best', String(best)); } catch (e) { } }
    var reached = g.state === 'won' ? g.level + 1 : g.level;
    if (reached > bestLv) { bestLv = reached; try { localStorage.setItem('ms_bestlv', String(bestLv)); } catch (e) { } }
  }

  function beginRun() {
    appState = 'run';
    MS.restart(g);
    syncBoard(); layout();
    tone(SCALE[2], 0.16, 'sine', 0.1);
  }
  function advance() {
    MS.nextLevel(g);
    syncBoard(); layout();
    tone(SCALE[3], 0.18, 'sine', 0.1);
  }

  var press = null;
  var lpTimer = null;

  function clearLp() { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } }

  function onDown(ev) {
    ac();
    if (ev.preventDefault) ev.preventDefault();
    var p = pos(ev);

    if (appState === 'title') { beginRun(); return; }
    if (g.state === 'dead') { beginRun(); return; }
    if (g.state === 'won') { if (winT > 0.45) advance(); return; }

    var i = cellAt(p.x, p.y);
    var touch = ev.pointerType === 'touch' || ev.pointerType === 'pen';

    if (!touch) {
      if (ev.button === 2) act(i, true);
      else act(i, false);
      return;
    }
    press = { i: i, x: p.x, y: p.y, done: false };
    clearLp();
    lpTimer = setTimeout(function () {
      if (press && !press.done) {
        press.done = true;
        act(press.i, true);
      }
    }, 400);
  }

  function onMove(ev) {
    var p = pos(ev);
    hover = cellAt(p.x, p.y);
    if (press && !press.done) {
      if (Math.abs(p.x - press.x) > 14 || Math.abs(p.y - press.y) > 14) { press.done = true; clearLp(); }
    }
  }

  function onUp(ev) {
    clearLp();
    if (press && !press.done) { press.done = true; act(press.i, false); }
    press = null;
  }

  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  cv.addEventListener('contextmenu', function (e) { if (e.preventDefault) e.preventDefault(); });

  function setMode(m) {
    mode = m;
    if (modeBtn) modeBtn.textContent = mode === 'flag' ? '模式：插旗' : '模式：挖开';
  }
  if (modeBtn) modeBtn.addEventListener('click', function () { setMode(mode === 'dig' ? 'flag' : 'dig'); tone(SCALE[mode === 'flag' ? 4 : 1], 0.07, 'square', 0.06); });
  if (restartBtn) restartBtn.addEventListener('click', function () { beginRun(); });
  if (muteBtn) muteBtn.addEventListener('click', function () {
    muted = !muted;
    muteBtn.textContent = muted ? '声音 关' : '声音 开';
  });
  window.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase();
    if (k === 'r') beginRun();
    else if (k === 'm' && muteBtn) { muted = !muted; muteBtn.textContent = muted ? '声音 关' : '声音 开'; }
    else if (k === 'f') setMode(mode === 'dig' ? 'flag' : 'dig');
    else if (k === ' ' || k === 'enter') {
      if (appState === 'title' || g.state === 'dead') beginRun();
      else if (g.state === 'won' && winT > 0.45) advance();
    }
  });

  /* ---------- 绘制 ---------- */
  var NUMC = ['', '#7fb8ff', '#8ede9a', '#ff9c8a', '#c0a7ff', '#ffcf7a', '#7fe4dc', '#efe7db', '#bdb3a6'];

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawTileUp(x, y, s, lit) {
    var m = Math.max(1, s * 0.055);
    roundRect(x + m, y + m, s - m * 2, s - m * 2, Math.max(2, s * 0.16));
    ctx.fillStyle = lit ? '#54473a' : '#443a30';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + m * 1.6, y + m * 1.6);
    ctx.lineTo(x + s - m * 1.6, y + m * 1.6);
    ctx.lineTo(x + s - m * 2.6, y + m * 2.9);
    ctx.lineTo(x + m * 2.6, y + m * 2.9);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,.10)';
    ctx.fill();
  }

  function drawFlag(x, y, s, k) {
    var cx = x + s * 0.5, base = y + s * 0.76;
    var sc = 0.6 + 0.4 * Math.min(1, k) + (k < 1 ? Math.sin(Math.min(1, k) * Math.PI) * 0.22 : 0);
    ctx.save();
    ctx.translate(cx, base);
    ctx.scale(sc, sc);
    ctx.strokeStyle = '#d8cdbe';
    ctx.lineWidth = Math.max(1.2, s * 0.055);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, -s * 0.46);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.46);
    ctx.lineTo(-s * 0.30, -s * 0.34);
    ctx.lineTo(0, -s * 0.21);
    ctx.closePath();
    ctx.fillStyle = '#ff7d6b';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.17, s * 0.055, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fill();
    ctx.restore();
  }

  function drawMine(x, y, s, k) {
    var cx = x + s * 0.5, cy = y + s * 0.5, r = s * 0.24 * Math.min(1, Math.max(0, k));
    if (r <= 0.2) return;
    ctx.save();
    ctx.strokeStyle = '#f0e6d8';
    ctx.lineWidth = Math.max(1, s * 0.05);
    for (var a = 0; a < 8; a++) {
      var ang = a * Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r * 0.7, cy + Math.sin(ang) * r * 0.7);
      ctx.lineTo(cx + Math.cos(ang) * r * 1.6, cy + Math.sin(ang) * r * 1.6);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#241d18';
    ctx.fill();
    ctx.strokeStyle = '#ffb59a';
    ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - r * 0.3, cy - r * 0.32, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.fill();
    ctx.restore();
  }

  function txt(s, x, y, size, color, align) {
    ctx.font = '600 ' + size + 'px -apple-system,Segoe UI,Roboto,PingFang SC,Microsoft YaHei,sans-serif';
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }

  function drawHud() {
    var y = 26;
    txt('第 ' + g.level + ' 关', PAD, y, 17, '#f0e6d8');
    txt('分数 ' + g.score, PAD + 90, y, 15, '#cbbfae');
    var left = MS.minesLeft(g);
    txt('雷 ' + (left < 0 ? 0 : left), PAD, y + 22, 14, '#ff9c8a');
    txt('护盾 ' + g.shields, PAD + 74, y + 22, 14, '#8fd0ff');
    txt('最高 ' + best + ' · 到第 ' + bestLv + ' 关', W - PAD, y + 22, 13, '#8d8378', 'right');
    if (g.noGuess) txt('本盘可推，不用猜', W - PAD, y, 13, '#9fd6a8', 'right');
    else if (g.placed) txt('这盘可能要赌一下', W - PAD, y, 13, '#c9b78c', 'right');
  }

  function draw(dt) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#14110f';
    ctx.fillRect(0, 0, W, H);

    var sx = 0, sy = 0;
    if (shake > 0.2) {
      sx = (Math.random() * 2 - 1) * shake;
      sy = (Math.random() * 2 - 1) * shake;
      shake *= Math.pow(0.001, dt);
    } else shake = 0;
    ctx.save();
    ctx.translate(sx, sy);

    var n = g.size, cs = view.cs, ox = view.ox, oy = view.oy, i, k;

    roundRect(ox - 6, oy - 6, cs * n + 12, cs * n + 12, 10);
    ctx.fillStyle = '#1d1815';
    ctx.fill();

    for (i = 0; i < n * n; i++) {
      var cx = ox + (i % n) * cs, cy = oy + (((i / n) | 0)) * cs;
      var opened = g.revealed[i] && dl[i] <= 0;

      if (opened) {
        var a = an[i];
        roundRect(cx + 1, cy + 1, cs - 2, cs - 2, Math.max(2, cs * 0.1));
        ctx.fillStyle = '#241f1b';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        if (a < 1) {
          ctx.globalAlpha = (1 - a) * 0.5;
          roundRect(cx + 1, cy + 1, cs - 2, cs - 2, Math.max(2, cs * 0.1));
          ctx.fillStyle = '#7a6a58';
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        var v = g.num[i];
        if (v > 0) {
          var e = 1 - Math.pow(1 - Math.min(1, a), 3);
          ctx.save();
          ctx.translate(cx + cs / 2, cy + cs / 2);
          ctx.scale(0.5 + e * 0.5, 0.5 + e * 0.5);
          ctx.globalAlpha = e;
          txt(String(v), 0, 1, Math.round(cs * 0.56), NUMC[v], 'center');
          ctx.globalAlpha = 1;
          ctx.restore();
        }
      } else {
        drawTileUp(cx, cy, cs, hover === i && g.state === 'playing' && appState === 'run');
        if (g.flag[i] || fa[i] > 0) drawFlag(cx, cy, cs, fa[i] * 3);
      }

      if (g.mine[i] && mineShow[i] > 0) drawMine(cx, cy, cs, mineShow[i] * 4);

      if (winT > 0 && g.mine[i]) {
        var pw = 0.5 + 0.5 * Math.sin(winT * 4 + (i % n) * 0.4);
        ctx.beginPath();
        ctx.arc(cx + cs / 2, cy + cs / 2, cs * 0.36, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,215,154,' + (0.15 + pw * 0.4) + ')';
        ctx.lineWidth = Math.max(1, cs * 0.05);
        ctx.stroke();
      }
    }

    /* 粒子 */
    for (k = parts.length - 1; k >= 0; k--) {
      var p = parts[k];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(k, 1); continue; }
      p.vy += 300 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    /* 飘字 */
    for (k = floats.length - 1; k >= 0; k--) {
      var f = floats[k];
      f.life -= dt;
      if (f.life <= 0) { floats.splice(k, 1); continue; }
      f.y -= 34 * dt;
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      if (f.t === 'shield') txt('护盾挡住了', f.x, f.y, Math.max(13, cs * 0.4), '#8fd0ff', 'center');
      else txt('+' + f.t.slice(4), f.x, f.y, Math.max(12, cs * 0.42), '#ffe7bd', 'center');
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    drawHud();

    if (flash > 0) {
      ctx.fillStyle = 'rgba(255,92,64,' + (flash * 0.3) + ')';
      ctx.fillRect(0, 0, W, H);
      flash = Math.max(0, flash - dt * 2.2);
    }

    if (appState === 'title') drawTitle();
    else if (g.state === 'won') drawWon();
    else if (g.state === 'dead') drawDead();
    else drawHint();
  }

  function panel(h) {
    var w = Math.min(W - 40, 380);
    var x = (W - w) / 2, y = (H - h) / 2;
    ctx.fillStyle = 'rgba(10,8,7,.86)';
    roundRect(x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
    return { x: x, y: y, w: w, h: h };
  }

  function drawTitle() {
    var p = panel(268);
    var cx = W / 2, y = p.y + 40;
    txt('扫雷 · 心里有数', cx, y, 24, '#f4ebdd', 'center');
    y += 40;
    txt('点格子挖开。数字＝周围八格里雷的数量。', cx, y, 14, '#c9bdae', 'center'); y += 26;
    txt('确定是雷就插旗：右键，手机切下面的模式。', cx, y, 14, '#c9bdae', 'center'); y += 26;
    txt('数字上再点一下：旗数够了就自动挖开旁边。', cx, y, 14, '#c9bdae', 'center'); y += 26;
    txt('踩雷有护盾能挡一次，清完一关再补一个。', cx, y, 14, '#9fd6a8', 'center'); y += 34;
    txt('点一下开始', cx, y, 17, '#ffd79a', 'center');
  }

  function drawWon() {
    var p = panel(190);
    var cx = W / 2, y = p.y + 44;
    txt('第 ' + g.level + ' 关清完了', cx, y, 22, '#ffd79a', 'center'); y += 36;
    txt('分数 ' + g.score + '　护盾 ' + g.shields, cx, y, 15, '#e2d7c7', 'center'); y += 28;
    txt('下一关盘子更大，雷也更多', cx, y, 14, '#a99e91', 'center'); y += 34;
    txt(winT > 0.45 ? '点一下继续' : '　', cx, y, 17, '#f4ebdd', 'center');
  }

  function drawDead() {
    var p = panel(216);
    var cx = W / 2, y = p.y + 42;
    txt('踩到雷了', cx, y, 22, '#ff9c8a', 'center'); y += 36;
    txt('走到第 ' + g.level + ' 关，得分 ' + g.score, cx, y, 15, '#e2d7c7', 'center'); y += 26;
    txt('清完 ' + g.cleared + ' 关　最高 ' + best, cx, y, 14, '#a99e91', 'center'); y += 30;
    txt('雷的位置都亮出来了，看看差在哪一格', cx, y, 13, '#8d8378', 'center'); y += 32;
    txt('点一下再来一局', cx, y, 17, '#ffd79a', 'center');
  }

  function drawHint() {
    if (g.placed) return;
    txt('随便点一格开始，第一下不会踩雷', W / 2, H - BOTTOM + 18, 13, '#7e756a', 'center');
  }

  /* ---------- 主循环 ---------- */
  var last = 0;
  function frame(ts) {
    var t = ts || 0;
    var dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
    last = t;

    var N = g.size * g.size;
    for (var i = 0; i < N; i++) {
      if (dl[i] > 0) dl[i] -= dt;
      else if (g.revealed[i] && an[i] < 1) an[i] = Math.min(1, an[i] + dt * 5.5);
      if (g.flag[i] && fa[i] > 0 && fa[i] < 1) fa[i] = Math.min(1, fa[i] + dt * 3.2);
      if (mineShow[i] !== 0 && mineShow[i] < 1) mineShow[i] = Math.min(1, mineShow[i] + dt * 2.4);
    }
    if (winT > 0) winT += dt;
    if (appState === 'run' && g.state === 'playing' && g.placed) g.elapsed += dt;

    draw(dt);
    requestAnimationFrame(frame);
  }

  setMode('dig');
  resize();
  requestAnimationFrame(frame);
})();
