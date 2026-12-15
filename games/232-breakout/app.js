/* 232-breakout · app.js — 渲染 / 输入 / 音频 / 主循环
 * 依赖 game.js 暴露的 window.Breakout。零外部依赖、零 CDN。
 */
(function () {
  'use strict';

  var W = Breakout.W, H = Breakout.H;
  var BALL_R = 7, PADDLE_W0 = 76;

  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d');

  var dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  var game = new Breakout({ best: loadBest() });
  var muted = false;
  var lastT = 0;

  // 自适应 CSS 尺寸（保持逻辑比例）
  function fit() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var scale = Math.min(vw / W, vh / H);
    canvas.style.width = Math.floor(W * scale) + 'px';
    canvas.style.height = Math.floor(H * scale) + 'px';
  }
  window.addEventListener('resize', fit);
  fit();

  // ---------- 音频（WebAudio 五声音阶） ----------
  var actx = null;
  function audio() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
    return actx;
  }
  function tone(freq, dur, type, gain) {
    if (muted) return;
    var a = audio(); if (!a) return;
    if (a.state === 'suspended') a.resume();
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.value = 0.0001;
    o.connect(g); g.connect(a.destination);
    var t = a.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.18, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function arp(notes, step) {
    if (muted) return;
    for (var i = 0; i < notes.length; i++) (function (n, k) {
      setTimeout(function () { tone(n, 0.18, 'triangle', 0.16); }, k * (step || 70));
    })(notes[i], i);
  }

  // ---------- 输入 ----------
  var keys = {};
  function logicX(clientX) {
    var r = canvas.getBoundingClientRect();
    return (clientX - r.left) / r.width * W;
  }

  function pointerMove(e) {
    var x = (e.touches ? e.touches[0].clientX : e.clientX);
    game.setPaddle(logicX(x));
  }
  function pointerDown(e) {
    audio() && actx.state === 'suspended' && actx.resume();
    if (game.state === 'ready') { game.launch(); return; }
    if (game.state === 'gameover') { game.reset(); game.best = loadBest(); return; }
    var x = (e.touches ? e.touches[0].clientX : e.clientX);
    game.setPaddle(logicX(x));
  }

  canvas.addEventListener('mousemove', pointerMove);
  canvas.addEventListener('mousedown', pointerDown);
  canvas.addEventListener('touchmove', function (e) { e.preventDefault(); pointerMove(e); }, { passive: false });
  canvas.addEventListener('touchstart', function (e) { e.preventDefault(); pointerDown(e); }, { passive: false });

  window.addEventListener('keydown', function (e) {
    keys[e.key] = true;
    if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); if (game.state === 'ready') game.launch(); else if (game.state === 'gameover') { game.reset(); game.best = loadBest(); } }
    if (e.key === 'm' || e.key === 'M') muted = !muted;
    if (e.key === 'r' || e.key === 'R') { game.reset(); game.best = loadBest(); }
  });
  window.addEventListener('keyup', function (e) { keys[e.key] = false; });

  // 右上角按钮（静音 / 重开）——在 canvas 空间点击判定
  var btnMute = { x: W - 34, y: 14, r: 13 };
  var btnReset = { x: W - 70, y: 14, r: 13 };
  canvas.addEventListener('mousedown', function (e) {
    var lx = logicX(e.clientX), ly = (e.clientY - canvas.getBoundingClientRect().top) / canvas.getBoundingClientRect().height * H;
    if (dist(lx, ly, btnMute.x, btnMute.y) < btnMute.r + 4) { muted = !muted; }
    else if (dist(lx, ly, btnReset.x, btnReset.y) < btnReset.r + 4) { game.reset(); game.best = loadBest(); }
  });
  function dist(x1, y1, x2, y2) { return Math.hypot(x1 - x2, y1 - y2); }

  // 事件钩子：砖碎/触板/掉命 —— 用于音效与提示
  var prevScore = 0, prevLives = game.lives, prevState = game.state, prevCombo = 0;
  function handleAudio() {
    if (game.score > prevScore) {
      if (game.combo !== prevCombo) tone(game.toneForCombo(), 0.14, 'triangle', 0.16);
    }
    if (game.lives < prevLives) { arp([392, 329.63, 261.63], 90); }
    if (game.state === 'levelclear' && prevState !== 'levelclear') { arp([523.25, 659.25, 783.99], 80); }
    if (game.state === 'gameover' && prevState !== 'gameover') { arp([440, 349.23, 261.63, 196], 110); }
    prevScore = game.score; prevLives = game.lives; prevState = game.state; prevCombo = game.combo;
  }

  // ---------- 主循环 ----------
  function frame(t) {
    var dt = lastT ? (t - lastT) / 1000 : 1 / 60;
    lastT = t;
    // 键盘挡板移动
    if (keys['ArrowLeft'] || keys['a'] || keys['A']) game.movePaddle(-360 * dt);
    if (keys['ArrowRight'] || keys['d'] || keys['D']) game.movePaddle(360 * dt);

    game.update(dt);
    handleAudio();
    render();
    requestAnimationFrame(frame);
  }

  // ---------- 渲染 ----------
  function render() {
    ctx.save();
    // 抖动
    if (game.shake > 0) { ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake); }

    // 背景
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#161a2e');
    bg.addColorStop(1, '#0c0e1a');
    ctx.fillStyle = bg; ctx.fillRect(-20, -20, W + 40, H + 40);

    // 顶部信息条底色
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(0, 0, W, 44);

    // 砖块
    for (var i = 0; i < game.bricks.length; i++) {
      var br = game.bricks[i];
      if (br.hp <= 0) continue;
      roundRect(br.x, br.y, br.w, br.h, 4);
      if (br.maxhp > 1 && br.hp < br.maxhp) {
        ctx.fillStyle = '#3a3f55'; ctx.fill();
        roundRect(br.x + 2, br.y + 2, br.w - 4, br.h - 4, 3);
        ctx.fillStyle = br.color; ctx.fill();
      } else {
        ctx.fillStyle = br.color; ctx.fill();
        // 高光
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        roundRect(br.x + 2, br.y + 2, br.w - 4, 4, 2); ctx.fill();
      }
    }

    // 粒子
    for (var p = 0; p < game.particles.length; p++) {
      var pt = game.particles[p];
      ctx.globalAlpha = clamp(pt.life * 2, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // 道具
    for (var q = 0; q < game.powerups.length; q++) {
      var pu = game.powerups[q];
      drawPowerup(pu);
    }

    // 挡板
    var pad = game.paddle;
    ctx.save();
    ctx.shadowColor = 'rgba(120,200,255,0.7)'; ctx.shadowBlur = 14;
    roundRect(pad.x - pad.w / 2, pad.y, pad.w, pad.h, 7);
    var pg = ctx.createLinearGradient(pad.x - pad.w / 2, 0, pad.x + pad.w / 2, 0);
    pg.addColorStop(0, '#7ad0ff'); pg.addColorStop(1, '#4a8aff');
    ctx.fillStyle = pg; ctx.fill();
    ctx.restore();

    // 球 + 拖尾
    for (var b = 0; b < game.balls.length; b++) {
      var ball = game.balls[b];
      ctx.save();
      ctx.shadowColor = 'rgba(255,240,180,0.9)'; ctx.shadowBlur = 12;
      ctx.fillStyle = '#fff7d6';
      ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 过关闪屏
    if (game.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + (game.flash * 0.25) + ')';
      ctx.fillRect(-20, -20, W + 40, H + 40);
    }

    // HUD
    drawHUD();

    // 状态覆盖层
    if (game.state === 'ready') drawReady();
    else if (game.state === 'gameover') drawGameOver();

    ctx.restore();
  }

  function drawPowerup(pu) {
    var map = { expand: ['#7ed957', '宽'], multi: ['#ffd24a', '×'], slow: ['#4ad0c0', '慢'], life: ['#ff7a8a', '♥'] };
    var info = map[pu.type];
    ctx.save();
    ctx.shadowColor = info[0]; ctx.shadowBlur = 10;
    roundRect(pu.x - 11, pu.y - 9, 22, 18, 6);
    ctx.fillStyle = info[0]; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#10131f';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(info[1], pu.x, pu.y + 1);
    ctx.restore();
  }

  function drawHUD() {
    ctx.fillStyle = '#e8ecff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('分 ' + game.score, 12, 22);
    ctx.fillStyle = '#9aa6d6';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('最佳 ' + Math.max(game.best, game.score), 12, 36);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8ecff'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('第 ' + game.level + ' 关', W / 2, 22);

    // 生命（心）
    ctx.textAlign = 'right';
    var s = '';
    for (var i = 0; i < game.lives; i++) s += '♥';
    ctx.fillStyle = '#ff7a8a'; ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(s || '·', W / 2 + 70, 22);

    // 按钮
    drawIconBtn(btnReset, '#9aa6d6', '↻');
    drawIconBtn(btnMute, muted ? '#ff9a4a' : '#9aa6d6', muted ? '×' : '♪');
  }

  function drawIconBtn(btn, color, label) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(btn.x, btn.y, btn.r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = color; ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, btn.x, btn.y + 1);
    ctx.restore();
  }

  function drawReady() {
    dim();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('打砖块', W / 2, H / 2 - 60);
    ctx.fillStyle = '#b9c2ea'; ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('移动挡板接住小球，把砖块全打掉', W / 2, H / 2 - 26);
    ctx.fillText('鼠标 / 触摸拖动挡板，松手即发射', W / 2, H / 2 - 6);
    ctx.fillText('道具：宽 × 慢 ♥ 多球', W / 2, H / 2 + 14);
    pulse('点击 / 按空格 开始', H / 2 + 56);
  }

  function drawGameOver() {
    dim();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('本局结束', W / 2, H / 2 - 50);
    ctx.fillStyle = '#b9c2ea'; ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('得分 ' + game.score + '　第 ' + game.level + ' 关', W / 2, H / 2 - 14);
    ctx.fillStyle = '#ffd24a'; ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('最佳 ' + game.best, W / 2, H / 2 + 10);
    pulse('点击 / 按空格 再来一局', H / 2 + 52);
  }

  function dim() { ctx.fillStyle = 'rgba(8,10,20,0.62)'; ctx.fillRect(0, 0, W, H); }
  function pulse(text, y) {
    var a = 0.55 + 0.45 * Math.sin(Date.now() / 300);
    ctx.fillStyle = 'rgba(255,255,255,' + a + ')';
    ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, W / 2, y);
  }

  // 工具
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function loadBest() {
    try { return parseInt(localStorage.getItem('breakout_best') || '0', 10) || 0; } catch (e) { return 0; }
  }
  function saveBest(v) { try { localStorage.setItem('breakout_best', String(v)); } catch (e) {} }

  // 每帧把最佳分回写
  var saveTick = 0;
  var _frame = frame;
  frame = function (t) {
    _frame(t);
    if (++saveTick % 30 === 0) saveBest(Math.max(game.best, game.score));
  };

  requestAnimationFrame(frame);
  window.__GAME = game; // 烟雾测试钩子
})();
