/* 星守 · 守住微光  —  渲染 / 输入 / 声音（依赖 game.js 的 StarfallCore） */
(function () {
  'use strict';
  var W = 480, H = 800;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var core = new StarfallCore({ w: W, h: H });

  // ---- 自适应缩放 ----
  var DPR = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  var scale = 1, offX = 0, offY = 0, cssW = 0, cssH = 0;
  function resize() {
    var rect = canvas.getBoundingClientRect();
    cssW = rect.width || window.innerWidth; cssH = rect.height || (window.innerHeight);
    canvas.width = Math.round(cssW * DPR);
    canvas.height = Math.round(cssH * DPR);
    scale = Math.min(cssW / W, cssH / H);
    offX = (cssW - W * scale) / 2;
    offY = (cssH - H * scale) / 2;
  }
  window.addEventListener('resize', resize);

  // ---- 声音 ----
  var AC = window.AudioContext || window.webkitAudioContext;
  var audio = null, muted = false;
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880.0]; // 五声音阶
  function ensureAudio() { if (!audio && AC) { try { audio = new AC(); } catch (e) { } } if (audio && audio.state === 'suspended') audio.resume(); }
  function tone(freq, dur, type, vol, when) {
    if (muted || !audio) return;
    var t = audio.currentTime + (when || 0);
    var o = audio.createOscillator(), g = audio.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(audio.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function playEvent(ev) {
    if (ev.t === 'pop') {
      var n = SCALE[Math.min(SCALE.length - 1, Math.floor(ev.combo / 3) % SCALE.length)];
      tone(n, 0.16, 'triangle', 0.10);
    } else if (ev.t === 'fire') {
      tone(880, 0.04, 'square', 0.025);
    } else if (ev.t === 'hit') {
      tone(150, 0.35, 'sawtooth', 0.14); tone(90, 0.4, 'sine', 0.12, 0.02);
    } else if (ev.t === 'power') {
      tone(659.25, 0.12, 'triangle', 0.10); tone(987.77, 0.16, 'triangle', 0.10, 0.08);
    } else if (ev.t === 'wave') {
      tone(523.25, 0.14, 'sine', 0.08); tone(659.25, 0.16, 'sine', 0.08, 0.1);
    } else if (ev.t === 'over') {
      tone(440, 0.3, 'sine', 0.10); tone(330, 0.35, 'sine', 0.10, 0.12); tone(247, 0.5, 'sine', 0.10, 0.26);
    }
  }
  function drainEvents() {
    for (var i = 0; i < core.events.length; i++) playEvent(core.events[i]);
    core.events.length = 0;
  }

  // ---- 输入 ----
  var muteBtn = { x: 0, y: 0, w: 40, h: 40 };
  function toLogical(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var x = (clientX - rect.left - offX) / scale;
    var y = (clientY - rect.top - offY) / scale;
    return { x: x, y: y };
  }
  function inMuteBtn(cx, cy) {
    var p = toLogical(cx, cy);
    return p.x >= muteBtn.x && p.x <= muteBtn.x + muteBtn.w && p.y >= muteBtn.y && p.y <= muteBtn.y + muteBtn.h;
  }
  function onPress(cx, cy) {
    ensureAudio();
    if (inMuteBtn(cx, cy)) { muted = !muted; return; }
    if (!core.started || core.over) { core.start(); return; }
  }
  function onMove(cx, cy) {
    if (!core.started || core.over) return;
    var p = toLogical(cx, cy);
    core.input.pointerX = p.x; core.input.usePointer = true;
  }
  canvas.addEventListener('pointerdown', function (e) { onPress(e.clientX, e.clientY); });
  canvas.addEventListener('pointermove', function (e) { onMove(e.clientX, e.clientY); });
  window.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { core.input.left = true; core.input.usePointer = false; }
    if (k === 'ArrowRight' || k === 'd' || k === 'D') { core.input.right = true; core.input.usePointer = false; }
    if (k === ' ' || k === 'Enter') { ensureAudio(); if (!core.started || core.over) core.start(); }
  });
  window.addEventListener('keyup', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') core.input.left = false;
    if (k === 'ArrowRight' || k === 'd' || k === 'D') core.input.right = false;
  });

  // 最佳分存档
  try { var saved = parseInt(localStorage.getItem('starguard_best') || '0', 10); if (saved > 0) core.setBest(saved); } catch (e) { }
  function saveBest() { try { localStorage.setItem('starguard_best', String(core.best)); } catch (e) { } }

  // ---- 渲染 ----
  function drawBackground() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a0e1f'); g.addColorStop(0.55, '#0d1330'); g.addColorStop(1, '#161a3a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 底部光界
    var lg = ctx.createLinearGradient(0, H - 60, 0, H);
    lg.addColorStop(0, 'rgba(120,180,255,0)'); lg.addColorStop(1, 'rgba(120,180,255,0.10)');
    ctx.fillStyle = lg; ctx.fillRect(0, H - 60, W, 60);
    ctx.strokeStyle = 'rgba(150,200,255,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, H - 26); ctx.lineTo(W, H - 26); ctx.stroke();
    // 星点
    for (var i = 0; i < core.stars.length; i++) {
      var s = core.stars[i];
      ctx.globalAlpha = 0.3 + s.z * 0.5;
      ctx.fillStyle = '#cfe0ff';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawEnemy(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    var grd = ctx.createRadialGradient(0, 0, 1, 0, 0, e.r);
    grd.addColorStop(0, e.heavy ? 'rgba(255,180,120,0.95)' : 'rgba(190,150,255,0.92)');
    grd.addColorStop(0.6, e.heavy ? 'rgba(150,90,60,0.7)' : 'rgba(110,80,170,0.6)');
    grd.addColorStop(1, 'rgba(20,15,40,0)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(0, 0, e.r, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(0, 0, e.r * 0.28, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  function drawShip() {
    if (core.invuln > 0 && Math.floor(core.invuln * 12) % 2 === 0) return; // 闪烁
    var s = core.ship;
    ctx.save(); ctx.translate(s.x, s.y);
    // 光晕
    var glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
    glow.addColorStop(0, 'rgba(140,220,255,0.5)'); glow.addColorStop(1, 'rgba(140,220,255,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 34, 0, 6.283); ctx.fill();
    // 船体（上尖下宽）
    ctx.fillStyle = '#dff3ff';
    ctx.beginPath();
    ctx.moveTo(0, -s.h / 2);
    ctx.lineTo(s.w / 2, s.h / 2);
    ctx.lineTo(s.w * 0.18, s.h * 0.34);
    ctx.lineTo(-s.w * 0.18, s.h * 0.34);
    ctx.lineTo(-s.w / 2, s.h / 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7fd3ff';
    ctx.beginPath(); ctx.arc(0, -2, 5, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  function drawBullet(b) {
    ctx.strokeStyle = 'rgba(180,240,255,0.9)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.012, b.y - b.vy * 0.012); ctx.stroke();
  }
  function drawPower(p) {
    var col = p.type === 'spread' ? '#ffd27a' : (p.type === 'rapid' ? '#9fe8ff' : '#ff9bb0');
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.spin);
    ctx.shadowColor = col; ctx.shadowBlur = 12; ctx.fillStyle = col;
    ctx.beginPath();
    for (var i = 0; i < 4; i++) {
      var a = i * Math.PI / 2;
      ctx.lineTo(Math.cos(a) * p.r, Math.sin(a) * p.r);
      ctx.lineTo(Math.cos(a + Math.PI / 4) * p.r * 0.45, Math.sin(a + Math.PI / 4) * p.r * 0.45);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function drawParticles() {
    for (var i = 0; i < core.particles.length; i++) {
      var p = core.particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawHUD() {
    ctx.fillStyle = '#dfe9ff'; ctx.textBaseline = 'top';
    ctx.font = '600 20px system-ui,sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('分数 ' + core.score, 14, 12);
    ctx.font = '500 13px system-ui,sans-serif'; ctx.fillStyle = 'rgba(200,215,255,0.7)';
    ctx.fillText('最佳 ' + core.best, 14, 38);
    ctx.textAlign = 'center'; ctx.fillStyle = '#cfe0ff'; ctx.font = '600 16px system-ui,sans-serif';
    ctx.fillText('第 ' + core.wave + ' 波', W / 2, 14);
    if (core.combo >= 2) {
      ctx.fillStyle = '#ffd27a'; ctx.font = '700 15px system-ui,sans-serif';
      ctx.fillText('连击 ×' + core.combo, W / 2, 36);
    }
    // 生命
    ctx.textAlign = 'right';
    for (var i = 0; i < 5; i++) {
      var x = W - 18 - i * 24, y = 24;
      ctx.fillStyle = i < core.lives ? '#ff8fa6' : 'rgba(255,255,255,0.15)';
      ctx.beginPath();
      ctx.moveTo(x, y - 7); ctx.bezierCurveTo(x + 8, y - 14, x + 14, y - 2, x, y + 8);
      ctx.bezierCurveTo(x - 14, y - 2, x - 8, y - 14, x, y - 7);
      ctx.fill();
    }
    // 静音按钮
    muteBtn.x = W - 44; muteBtn.y = 40;
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(muteBtn.x, muteBtn.y, muteBtn.w, muteBtn.h);
    ctx.fillStyle = '#dfe9ff'; ctx.font = '18px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(muted ? '✕' : '♪', muteBtn.x + muteBtn.w / 2, muteBtn.y + muteBtn.h / 2);
    ctx.textBaseline = 'top';
  }
  function drawBanner() {
    if (core.bannerTimer <= 0) return;
    var a = Math.min(1, core.bannerTimer / 0.4) * Math.min(1, (1.5 - core.bannerTimer) / 0.3 + 0.3);
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'center'; ctx.font = '700 34px system-ui,sans-serif';
    ctx.fillText(core.banner, W / 2, H / 2 - 60);
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }
  function drawOverlay() {
    if (core.started && !core.over) return;
    ctx.fillStyle = 'rgba(8,12,28,0.62)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    if (!core.started) {
      ctx.fillStyle = '#ffe9a8'; ctx.font = '800 40px system-ui,sans-serif';
      ctx.fillText('星守', W / 2, H / 2 - 120);
      ctx.fillStyle = '#dfe9ff'; ctx.font = '600 20px system-ui,sans-serif';
      ctx.fillText('守住那束微光', W / 2, H / 2 - 80);
      ctx.fillStyle = 'rgba(210,225,255,0.85)'; ctx.font = '500 15px system-ui,sans-serif';
      ctx.fillText('拖动 / ←→ 移动光舟，自动射出光弹', W / 2, H / 2 - 20);
      ctx.fillText('击碎下坠的暗絮，别让它们越过光界', W / 2, H / 2 + 6);
      ctx.fillStyle = '#ffd27a'; ctx.font = '700 22px system-ui,sans-serif';
      ctx.fillText('点按开始', W / 2, H / 2 + 70);
    } else if (core.over) {
      ctx.fillStyle = '#ff9bb0'; ctx.font = '800 36px system-ui,sans-serif';
      ctx.fillText('光界失守', W / 2, H / 2 - 110);
      ctx.fillStyle = '#dfe9ff'; ctx.font = '600 22px system-ui,sans-serif';
      ctx.fillText('本局分数 ' + core.score, W / 2, H / 2 - 50);
      ctx.fillStyle = core.best === core.score ? '#ffe9a8' : 'rgba(210,225,255,0.8)';
      ctx.font = '500 16px system-ui,sans-serif';
      ctx.fillText((core.best === core.score ? '新纪录！最佳 ' : '最佳 ') + core.best, W / 2, H / 2 - 18);
      ctx.fillStyle = '#ffd27a'; ctx.font = '700 22px system-ui,sans-serif';
      ctx.fillText('点按重来', W / 2, H / 2 + 50);
    }
    ctx.textAlign = 'left';
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05070f'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    var shx = 0, shy = 0;
    if (core.shake > 0) { shx = (Math.random() - 0.5) * core.shake; shy = (Math.random() - 0.5) * core.shake; }
    ctx.setTransform(DPR * scale, 0, 0, DPR * scale, DPR * (offX + shx), DPR * (offY + shy));
    drawBackground();
    for (var i = 0; i < core.enemies.length; i++) drawEnemy(core.enemies[i]);
    for (i = 0; i < core.powerups.length; i++) drawPower(core.powerups[i]);
    for (i = 0; i < core.bullets.length; i++) drawBullet(core.bullets[i]);
    drawShip();
    drawParticles();
    drawHUD();
    drawBanner();
    drawOverlay();
  }

  // ---- 主循环 ----
  var last = 0;
  function loop(ts) {
    if (!last) last = ts;
    var dt = (ts - last) / 1000; last = ts;
    if (dt > 0.05) dt = 0.05;
    core.update(dt); // 菜单/游戏中/结算 各自有对应处理
    drainEvents();
    if (core.over && core.events.length === 0) { /* over 事件已 draining */ }
    if (core.over) saveBest();
    render();
    requestAnimationFrame(loop);
  }

  resize();
  requestAnimationFrame(loop);
})();
