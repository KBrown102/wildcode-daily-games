// ui.js — DOM/输入/主循环 装配层（世界用 Canvas，界面用 DOM）
(function () {
  'use strict';
  var Game = window.VineGame, Render = window.VineRender, Audio = window.VineAudio;
  var S = Game.consts;
  var game = Game.createGame();
  var render = Render.createRender();
  var audio = Audio.createAudio();

  var canvas = document.getElementById('stage');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(2.6, window.devicePixelRatio || 1);
  var sc = 1;

  function resize() {
    var rect = canvas.getBoundingClientRect();
    var cssW = rect.width || 900, cssH = rect.height || 600;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    sc = (cssW * dpr) / S.W;
    ctx.setTransform(sc, 0, 0, sc, 0, 0);
  }
  window.addEventListener('resize', resize);

  // —— 存储 ——
  var best = {};
  try { best = JSON.parse(localStorage.getItem('vinebloom.best') || '{}'); } catch (e) { best = {}; }
  var muted = false;
  try { muted = localStorage.getItem('vinebloom.muted') === '1'; } catch (e) {}
  audio.setMuted(muted);

  // —— 输入（画线）——
  var drawing = null, isDrawing = false;
  function toLogical(ev) {
    var rect = canvas.getBoundingClientRect();
    var cx = (ev.touches ? ev.touches[0].clientX : ev.clientX);
    var cy = (ev.touches ? ev.touches[0].clientY : ev.clientY);
    return { x: (cx - rect.left) / rect.width * S.W, y: (cy - rect.top) / rect.height * S.H };
  }
  function previewLen() { var s = 0; for (var i = 1; i < drawing.length; i++) s += Math.hypot(drawing[i].x - drawing[i - 1].x, drawing[i].y - drawing[i - 1].y); return s; }

  function down(ev) {
    audio.resume();
    if (game.phase !== 'draw') return;
    if (game.inkLeft() <= 2) return;
    ev.preventDefault();
    isDrawing = true; drawing = [toLogical(ev)];
  }
  function move(ev) {
    if (!isDrawing || !drawing) return;
    ev.preventDefault();
    var p = toLogical(ev);
    var last = drawing[drawing.length - 1];
    var d = Math.hypot(p.x - last.x, p.y - last.y);
    if (d < 6) return;
    if (game.inkUsed + previewLen() + d > game.inkMax + 0.5) return; // 墨不够则截断
    drawing.push(p);
  }
  function up(ev) {
    if (!isDrawing) return;
    isDrawing = false;
    if (drawing && drawing.length >= 2) game.addStroke(drawing);
    drawing = null;
  }
  canvas.addEventListener('mousedown', down); canvas.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
  canvas.addEventListener('touchstart', down, { passive: false });
  canvas.addEventListener('touchmove', move, { passive: false });
  window.addEventListener('touchend', up);

  // —— 按钮 ——
  var goBtn = document.getElementById('goBtn');
  var clearBtn = document.getElementById('clearBtn');
  var nextBtn = document.getElementById('nextBtn');
  var muteBtn = document.getElementById('muteBtn');
  var panel = document.getElementById('winPanel');
  var panelStars = document.getElementById('panelStars');
  var panelText = document.getElementById('panelText');

  goBtn.addEventListener('click', function () { audio.resume(); if (game.launch()) audio.playLaunch(); });
  clearBtn.addEventListener('click', function () { game.clearStrokes(); });
  nextBtn.addEventListener('click', function () {
    panel.classList.add('hidden');
    var ni = game.levelIndex + 1;
    if (ni >= game.levels.length) ni = 0;
    loadLevel(ni);
  });
  muteBtn.addEventListener('click', function () {
    muted = !muted; audio.setMuted(muted);
    muteBtn.textContent = muted ? '♪ 静音' : '♪ 有声';
    muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    try { localStorage.setItem('vinebloom.muted', muted ? '1' : '0'); } catch (e) {}
  });
  muteBtn.textContent = muted ? '♪ 静音' : '♪ 有声';
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');

  function loadLevel(i) {
    game.loadLevel(i); render.reset();
    document.getElementById('levelName').textContent = '第 ' + (i + 1) + ' 关 · ' + game.levels[i].name;
    panel.classList.add('hidden');
  }

  // —— 事件消费 ——
  function drainEvents() {
    var evs = game.events; if (!evs.length) return;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'bloom') audio.playBloom(e.combo);
      else if (e.type === 'win') {
        audio.playWin();
        var st = e.stars;
        var key = 'L' + game.levelIndex;
        if (!best[key] || st > best[key]) { best[key] = st; try { localStorage.setItem('vinebloom.best', JSON.stringify(best)); } catch (x) {} }
        panelStars.textContent = '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st);
        panelText.textContent = st === 3 ? '一笔春风，满园皆醒。' : (st === 2 ? '藤蔓舒展，花已半开。' : '抽藤生花，下次更省些墨。');
        panel.classList.remove('hidden');
      }
    }
    game.events = [];
  }

  // —— HUD ——
  function updateHud() {
    var pct = game.inkMax ? (game.inkLeft() / game.inkMax) : 0;
    document.getElementById('inkFill').style.width = (pct * 100).toFixed(1) + '%';
    document.getElementById('inkNum').textContent = Math.round(game.inkLeft());
    document.getElementById('budNum').textContent = game.bloomCount() + ' / ' + game.bloomTotal;
    goBtn.disabled = (game.phase !== 'draw');
    clearBtn.disabled = (game.phase !== 'draw' || game.strokes.length === 0);
  }

  // —— 主循环 ——
  var last = 0, tSec = 0;
  function frame(ts) {
    if (!last) last = ts;
    var dt = (ts - last) / 1000; last = ts; tSec += dt;
    if (dt > 0.05) dt = 0.05;
    game.update(dt);
    drainEvents();
    ctx.clearRect(0, 0, S.W, S.H);
    render.draw(game, ctx, S.W, S.H, tSec, isDrawing ? drawing : null);
    updateHud();
    requestAnimationFrame(frame);
  }

  // —— 探针接口（浏览器自动化用）——
  window.__VINE = {
    isReady: true, game: game, W: S.W, H: S.H,
    loadLevel: loadLevel,
    addSolution: function (i) {
      if (i !== undefined) loadLevel(i);
      var sol = Game.solutionSmooth(game.levels[game.levelIndex]);
      return game.addStroke(sol);
    },
    launch: function () { return game.launch(); },
    reset: function () { game.reset(); },
    clear: function () { game.clearStrokes(); },
    autoSolve: function (i) { if (i !== undefined) loadLevel(i); Game.solutionSmooth(game.levels[game.levelIndex]); var sol = Game.solutionSmooth(game.levels[game.levelIndex]); game.addStroke(sol); return game.launch(); },
    state: function () {
      return { phase: game.phase, blooms: game.bloomCount(), total: game.bloomTotal, level: game.levelIndex, inkUsed: Math.round(game.inkUsed), inkPar: Math.round(game.inkPar), stars: (game.phase === 'win' ? game.stars() : 0) };
    }
  };

  resize();
  loadLevel(0);
  requestAnimationFrame(frame);
})();
