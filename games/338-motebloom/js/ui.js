/*
 * 338-motebloom · 拾光 · 一脉生 — UI 层
 * DOM HUD + 指针/触摸输入 + RAF 主循环，把 game/render/audio 串起来。
 * 初始化顺序：先取可变 state 赋值，再 buildDots/updateHUD（避免读 null）。
 */
(function () {
  'use strict';
  var W = 820, H = 560;
  var cv, ctx, scale = 1, dpr = 1;
  var state = null, running = false, lastT = 0;
  var bestKey = 'motebloom_best', muteKey = 'motebloom_muted';
  var els = {};

  function $(id) { return document.getElementById(id); }

  function loadBest() {
    var v = parseInt(localStorage.getItem(bestKey) || '0', 10);
    return isNaN(v) ? 0 : v;
  }
  function saveBest(v) { try { localStorage.setItem(bestKey, String(v)); } catch (e) {} }
  function loadMuted() {
    return localStorage.getItem(muteKey) === '1';
  }
  function saveMuted(m) { try { localStorage.setItem(muteKey, m ? '1' : '0'); } catch (e) {} }

  function resize() {
    var wrap = $('stage');
    var cw = wrap.clientWidth, ch = wrap.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2.6);
    scale = Math.min(cw / W, ch / H) || 1;
    cv.style.width = (W * scale) + 'px';
    cv.style.height = (H * scale) + 'px';
    cv.width = Math.round(W * scale * dpr);
    cv.height = Math.round(H * scale * dpr);
  }

  function toLogical(e) {
    var rect = cv.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / scale,
      y: (e.clientY - rect.top) / scale
    };
  }

  function onDown(e) {
    e.preventDefault();
    var p = toLogical(e);
    if (state) { state.input.x = p.x; state.input.y = p.y; state.input.active = true; }
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function onMove(e) {
    if (!state) return;
    var p = toLogical(e);
    state.input.x = p.x; state.input.y = p.y;
  }

  function updateHud() {
    if (!state) return;
    var pct = Math.max(0, Math.min(1, state.energy / state.finalEnergy));
    els.energyBar.style.width = (pct * 100).toFixed(1) + '%';
    els.score.textContent = '光尘 ' + state.caught + (state.goldCaught ? '（金 ' + state.goldCaught + '）' : '');
    // 阶段小点：已绽放 stage 个（共 6）
    for (var i = 0; i < 6; i++) {
      els.pips[i].classList.toggle('on', i < state.stage);
    }
  }

  function draw() {
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    Render338.draw(ctx, state);
  }

  function frame(ts) {
    if (!running) return;
    var dt = Math.min(0.05, (ts - lastT) / 1000 || 0);
    lastT = ts;
    Game338.step(state, dt, state.input);
    Render338.consume(state);
    Render338.update(dt);
    draw();
    updateHud();
    if (state.over) { running = false; showWin(); return; }
    requestAnimationFrame(frame);
  }

  function start() {
    Audio338.init();
    Audio338.resume();
    Audio338.setMuted(loadMuted());
    els.mute.textContent = Audio338.isMuted() ? '🔇' : '🔊';
    Render138_reset();
    state = Game338.create({ W: W, H: H, seed: (Date.now() & 0x7fffffff) || 1, best: loadBest() });
    resize();
    running = true;
    lastT = performance.now();
    $('start').classList.add('hidden');
    $('win').classList.add('hidden');
    requestAnimationFrame(frame);
  }

  function Render138_reset() { if (Render338 && Render338.reset) Render338.reset(); }

  function showWin() {
    var stars = state.stars;
    var starStr = '';
    for (var i = 0; i < 3; i++) starStr += (i < stars ? '★' : '☆');
    els.winStars.textContent = starStr;
    var best = loadBest();
    var isNew = best === 0 || state.caught < best;
    if (isNew) { best = state.caught; saveBest(best); }
    els.winInfo.innerHTML =
      '接住光尘 <b>' + state.caught + '</b> 颗（金尘 ' + state.goldCaught + '）<br>' +
      '最佳记录 <b>' + best + '</b> 颗' + (isNew ? ' · 新纪录！' : '') + '<br>' +
      '<span class="hint">夜本是空的，你接住的光，让它慢慢长成了自己的形状。</span>';
    els.best.textContent = '最佳 ' + best;
    $('win').classList.remove('hidden');
  }

  function bindMute() {
    els.mute.addEventListener('click', function () {
      var m = !Audio138_isMuted();
      Audio338.setMuted(m);
      saveMuted(m);
      els.mute.textContent = m ? '🔇' : '🔊';
    });
  }
  function Audio138_isMuted() { return Audio338.isMuted(); }

  function bindFxAudio() {
    // 把 game 的 fx 事件转成声音：每帧 drain 一次（在 frame 里 consume 前读）
    var _origConsume = Render338.consume;
    Render338.consume = function (s) {
      for (var i = 0; i < s.fx.length; i++) {
        var f = s.fx[i];
        if (f.type === 'catch') {
          if (f.gold) Audio338.goldNote(); else Audio338.catchNote(f.combo);
        } else if (f.type === 'evolve') {
          Audio338.evolveNote(f.stage);
        }
      }
      _origConsume(s);
    };
  }

  function init() {
    cv = $('game'); ctx = cv.getContext('2d');
    els.energyBar = $('energyBar');
    els.score = $('score');
    els.best = $('best');
    els.mute = $('mute');
    els.pips = [];
    for (var i = 0; i < 6; i++) els.pips.push($('pip' + i));
    els.winStars = $('winStars');
    els.winInfo = $('winInfo');

    resize();
    window.addEventListener('resize', resize);
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', function (e) { try { cv.releasePointerCapture(e.pointerId); } catch (err) {} });
    cv.addEventListener('pointercancel', function () {});
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    $('startBtn').addEventListener('click', start);
    $('againBtn').addEventListener('click', start);
    bindMute();
    bindFxAudio();

    // 先给一个静态预览态，避免空白
    state = Game338.create({ W: W, H: H, seed: 777, best: loadBest() });
    Render138_reset();
    state.input.active = false;
    draw();
    updateHud();
    els.best.textContent = '最佳 ' + loadBest();
    els.mute.textContent = loadMuted() ? '🔇' : '🔊';
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
