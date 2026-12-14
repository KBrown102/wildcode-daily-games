/*
 * main.js — 串联逻辑/渲染/音频/UI，处理输入、主循环、通关与存档。
 */
(function () {
  'use strict';
  var Game = window.Game339, Renderer = window.SpinflowRenderer, Audio = window.GameAudio339, UI = window.GameUI339;

  var QUOTES = [
    '水不急，路自连。',
    '把每一处缺口转正，光就到了。',
    '留白处，刚好够一阵风经过。',
    '你不必追上所有浪，只须稳住这一桨。',
    '慢一点的连通，也是连通。',
    '星不喧哗，却把夜接住了。',
    '一切都归位时，安静也有了形状。',
    '顺着流走，弯也不算绕路。',
    '你转过的每一格，都成了别人的去向。',
    '不必全亮，只要那一条到了。',
    '深蓝里也有暖，只是藏得深。',
    '一脉通了，整片水域都轻轻醒了。'
  ];
  var STORE_KEY = 'spinflow_best_v1';

  var canvas = document.getElementById('stage');
  var renderer = new Renderer(canvas);
  var audio = new Audio();
  var state = { level: 0, game: null, best: loadBest() };

  var ui = new UI({
    onMute: function () {
      audio.ensure();
      var m = !audio.muted; audio.setMuted(m); ui.setMute(m); saveMute(m);
    },
    onHint: function () { doHint(); },
    onRestart: function () { restart(); },
    onNext: function () { ui.hideWin(); loadLevel(state.level + 1); },
    onRetry: function () { ui.hideWin(); restart(); }
  });
  ui.bindLevelPick(function (idx) { ui.closeLevels(); loadLevel(idx); });

  function loadBest() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (e) { return {}; }
  }
  function saveBest() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state.best)); } catch (e) {} }
  function loadMute() { return localStorage.getItem('spinflow_mute') === '1'; }
  function saveMute(m) { try { localStorage.setItem('spinflow_mute', m ? '1' : '0'); } catch (e) {} }

  ui.setMute(loadMute());
  audio.setMuted(loadMute());

  function bestText(idx) {
    var b = state.best[idx];
    return b ? (b.moves + ' 步 · ' + '★'.repeat(b.stars)) : '—';
  }

  function loadLevel(idx) {
    idx = Math.max(0, Math.min(Game.LEVELS.length - 1, idx));
    state.level = idx;
    state.game = Game.createGame(idx, (Date.now() & 0x7fffffff) ^ (idx * 2654435761));
    // 保证可解（强 AI 应可解）
    renderer.setGame(state.game);
    ui.setLevel(idx, '旋流');
    state.game._bestText = bestText(idx);
    ui.setHUD(state.game);
    ui.hideWin();
  }

  function restart() {
    if (!state.game) return;
    state.game.reset();
    renderer.setGame(state.game);
    state.game._bestText = bestText(state.level);
    ui.setHUD(state.game);
    ui.hideWin();
  }

  function doRotate(r, c) {
    if (!state.game || state.game.won) return;
    audio.ensure();
    var ok = state.game.rotate(r, c);
    if (!ok) return;
    renderer.onRotate(r, c);
    audio.click();
    var p = state.game.powered();
    audio.tick(p.count);
    state.game._bestText = bestText(state.level);
    ui.setHUD(state.game);
    if (state.game.won) onWin();
  }

  function doHint() {
    if (!state.game || state.game.won) return;
    audio.ensure();
    var before = state.game.hintsLeft;
    var ok = state.game.hint();
    if (!ok) return;
    // 找到被修正的格并让其视觉角度归位
    var lv = state.game.level;
    for (var r = 0; r < lv.R; r++) for (var c = 0; c < lv.C; c++) {
      var t = lv.tiles[r][c];
      if (!t.isSource && !t.isSink && t.rot === 0) {
        // 仅动画地归位（hint 已把 rot 置 0）
        renderer.va[r][c] = 0; renderer.vaTarget[r][c] = 0;
      }
    }
    audio.click();
    state.game._bestText = bestText(state.level);
    ui.setHUD(state.game);
    if (state.game.won) onWin();
  }

  function onWin() {
    audio.win();
    var g = state.game, idx = state.level;
    var stars = g.stars();
    var prev = state.best[idx];
    var improved = !prev || g.moves < prev.moves;
    if (improved) { state.best[idx] = { moves: g.moves, stars: stars }; saveBest(); }
    state.game._bestText = bestText(idx);
    ui.setHUD(state.game);
    var hasNext = idx < Game.LEVELS.length - 1;
    ui.showWin({
      stars: stars, quote: QUOTES[idx % QUOTES.length],
      moves: g.moves, par: g.par, bestText: bestText(idx), hasNext: hasNext
    });
  }

  // —— 输入：点击/触摸旋转对应格 ——
  function pointerToCell(px, py) {
    var rect = canvas.getBoundingClientRect();
    var x = px - rect.left, y = py - rect.top;
    var geo = renderer.geo; if (!geo) return null;
    var c = Math.floor((x - geo.ox) / geo.size);
    var r = Math.floor((y - geo.oy) / geo.size);
    if (r < 0 || r >= state.game.level.R || c < 0 || c >= state.game.level.C) return null;
    return { r: r, c: c };
  }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    audio.ensure();
    var cell = pointerToCell(e.clientX, e.clientY);
    if (cell) doRotate(cell.r, cell.c);
  });

  // —— 尺寸适配 ——
  function resize() {
    var wrap = canvas.parentElement;
    var W = wrap.clientWidth, H = wrap.clientHeight;
    var dpr = Math.min(2.6, window.devicePixelRatio || 1);
    renderer.resize(W, H, dpr);
  }
  window.addEventListener('resize', resize);

  // —— 主循环 ——
  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    var time = now / 1000;
    renderer.update(dt, state.game);
    renderer.draw(state.game, time);
    requestAnimationFrame(loop);
  }

  // —— 启动 ——
  resize();
  ui.buildLevels(Game.LEVELS.length, state.best, state.level);
  loadLevel(0);
  requestAnimationFrame(loop);

  // 探针钩子
  window.__SPIN = {
    load: loadLevel, restart: restart, rotate: doRotate, hint: doHint,
    state: state, renderer: renderer, audio: audio, ui: ui,
    game: function () { return state.game; },
    solveStrong: function () { return Game.solveWithStrong(state.game); },
    winUI: onWin,
    win: function () { return state.game ? state.game.won : false; }
  };
})();
