// main.js — 入口：状态机 / 输入 / 主循环 / 落地 localStorage
(function () {
  "use strict";
  const BB = window.BloomBeat;
  const BBA = window.BBAudio;
  const BBR = window.BBRender;
  const BBUI = window.BBUI;

  const BEST_KEY = "bloombeat.best.v1";
  const MUTE_KEY = "bloombeat.muted.v1";

  let bestMap = {};
  try { bestMap = JSON.parse(localStorage.getItem(BEST_KEY) || "{}"); } catch (e) { bestMap = {}; }
  let muted = localStorage.getItem(MUTE_KEY) === "1";
  BBA.setMuted(muted);

  const $ = function (id) { return document.getElementById(id); };
  const menuEl = $("menu"), gameEl = $("game"), resultEl = $("result");
  const cv = $("cv"), ctx = cv.getContext("2d");
  const scoreEl = $("score"), levelEl = $("level"), comboEl = $("combo");
  const progFill = $("progress-fill"), countdownEl = $("countdown");
  const muteBtn = $("mute-btn"), pauseBtn = $("pause-btn"), pauseOv = $("pause-overlay");
  const lvlGrid = $("lvl-grid");

  let state = "menu"; // menu | playing | paused | result
  let game = null, view = null;
  let lastTs = 0, lastBeat = -1, prevMiss = 0, paused = false;
  let rafId = 0;

  // —— 视图尺寸 ——
  function computeView() {
    const rect = cv.getBoundingClientRect();
    const cssW = Math.max(320, rect.width), cssH = Math.max(360, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.6);
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const lanes = game ? game.level.lanes : 1;
    view = {
      W: cssW, H: cssH, dpr: dpr, lanes: lanes,
      laneW: cssW / lanes,
      hitLineY: cssH * 0.82,
      spawnY: -40,
      noteR: Math.min((cssW / lanes) * 0.32, 34),
    };
  }

  // —— 屏幕切换 ——
  function show(which) {
    menuEl.classList.toggle("hidden", which !== "menu");
    gameEl.classList.toggle("hidden", which !== "game");
    resultEl.classList.toggle("hidden", which !== "result");
  }

  // —— 选关页 ——
  function buildMenu() {
    BBUI.buildLevelGrid(lvlGrid, BB.LEVEL_COUNT, bestMap, startLevel);
  }

  // —— 开始一关 ——
  function startLevel(id) {
    BBA.init(); BBA.resume();
    game = BB.createGame(id);
    BBR.reset();
    lastBeat = -1; prevMiss = 0; paused = false;
    pauseOv.classList.add("hidden");
    show("game");          // 先显示再量尺寸：隐藏时 getBoundingClientRect 返回 0 会被拉伸
    computeView();
    levelEl.textContent = "第 " + id + " 单";
    scoreEl.textContent = "0";
    comboEl.textContent = "";
    progFill.style.width = "0%";
    countdownEl.textContent = "♪ 跟着节拍，把配料点进碗里";
    countdownEl.classList.remove("fade");
    state = "playing";
    show("game");
    lastTs = performance.now();
    if (!rafId) loop(lastTs);
  }

  // —— 输入 ——
  function laneFromX(x) {
    const rect = cv.getBoundingClientRect();
    const lx = x - rect.left;
    return Math.max(0, Math.min(view.lanes - 1, Math.floor(lx / view.laneW)));
  }
  function doTap(lane) {
    if (state !== "playing" || paused || !game || game.finished) return;
    const res = BB.tap(game, lane);
    if (res.result) {
      if (res.result === "perfect") BBA.perfect();
      else if (res.result === "good") BBA.good();
      BBR.spawnHit(view, lane, res.result);
    }
  }
  cv.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    doTap(laneFromX(e.clientX));
  });
  const KEYMAP = { 1: { Space: 0 }, 2: { KeyF: 0, KeyJ: 1 }, 3: { KeyD: 0, KeyF: 1, KeyJ: 2 } };
  window.addEventListener("keydown", function (e) {
    if (state === "playing" && !paused && game) {
      const map = KEYMAP[view.lanes] || KEYMAP[1];
      if (e.code in map) { e.preventDefault(); doTap(map[e.code]); return; }
      if (e.code === "KeyM") { toggleMute(); return; }
      if (e.code === "KeyP" || e.code === "Escape") { togglePause(); return; }
    } else if (state === "paused" && (e.code === "KeyP" || e.code === "Escape")) {
      togglePause();
    }
  });
  muteBtn.addEventListener("click", toggleMute);
  function toggleMute() {
    muted = !muted; BBA.setMuted(muted);
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    muteBtn.textContent = muted ? "🔇" : "🔊";
  }
  muteBtn.textContent = muted ? "🔇" : "🔊";
  pauseBtn.addEventListener("click", togglePause);
  function togglePause() {
    if (state !== "playing" && state !== "paused") return;
    paused = !paused;
    pauseOv.classList.toggle("hidden", !paused);
    if (!paused) lastTs = performance.now();
  }
  $("resume-btn").addEventListener("click", togglePause);

  // —— 主循环 ——
  function loop(ts) {
    rafId = requestAnimationFrame(loop);
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.1) dt = 0.1; if (dt < 0) dt = 0;

    if (state === "playing" && !paused && game) {
      if (window.__BLOOMBEAT && window.__BLOOMBEAT.perfectAuto) BB.autoPerfect(game);
      BB.update(game, dt);
      // 旋律
      const bi = Math.floor(game.now / game.level.beatDur);
      if (bi !== lastBeat && bi >= 0) { lastBeat = bi; BBA.beat(bi); }
      // 自动 Miss 音效
      if (game.miss > prevMiss) { BBA.miss(); prevMiss = game.miss; }
      // HUD
      scoreEl.textContent = String(game.score);
      comboEl.textContent = game.combo >= 3 ? (game.combo + " 连") : "";
      const prog = Math.max(0, Math.min(1, game.now / game.durationSec));
      progFill.style.width = (prog * 100).toFixed(1) + "%";
      if (countdownEl && !countdownEl.classList.contains("fade") && game.now > 2.2) {
        countdownEl.classList.add("fade");
      }
      if (game.finished) { endLevel(); }
    }
    if (view) BBR.draw(ctx, game, view, dt);
  }

  // —— 结算 ——
  function endLevel() {
    const id = game.level.id;
    const acc = BB.accuracy(game);
    const stars = BB.stars(game);
    const sc = game.score, mc = game.maxCombo;
    const prev = bestMap[id] || { stars: 0, best: 0 };
    const newBest = sc > prev.best;
    bestMap[id] = { stars: Math.max(prev.stars, stars), best: Math.max(prev.best, sc) };
    try { localStorage.setItem(BEST_KEY, JSON.stringify(bestMap)); } catch (e) {}
    state = "result";
    show("result");        // 先显示再构建：花田 canvas 需要真实 clientWidth
    BBUI.buildResult(resultEl, {
      id: id, score: sc, acc: acc, maxCombo: mc, stars: stars, lanes: game.level.lanes,
      garden: game.garden, best: bestMap[id].best, bestStars: bestMap[id].stars, newBest: newBest,
      hasNext: id < BB.LEVEL_COUNT,
    }, {
      replay: function () { startLevel(id); },
      next: function () { startLevel(id + 1); },
      back: function () { state = "menu"; buildMenu(); show("menu"); },
    });
    window.__BLOOMBEAT && (window.__BLOOMBEAT.lastResult = { id: id, score: sc, acc: acc, stars: stars, maxCombo: mc, garden: game.garden });
    show("result");
  }

  // —— resize ——
  window.addEventListener("resize", function () { if (state === "playing" || state === "paused") computeView(); });

  // —— 启动 ——
  buildMenu();
  show("menu");
  window.__BLOOMBEAT = {
    BloomBeat: BB, getGame: function () { return game; }, startLevel: startLevel,
    tap: doTap, perfectAuto: false, view: function () { return view; },
    state: function () { return state; }, lastResult: null, best: function () { return bestMap; },
    frames: 0,
  };
  (function tickFrames() { if (window.__BLOOMBEAT) window.__BLOOMBEAT.frames++; requestAnimationFrame(tickFrames); })();
})();
