/*
 * main.js — 引导：画布缩放、输入、循环、UI 接线、探针。
 */
(function (root) {
  "use strict";
  const DS = root.DropSettle;
  const UI = root.GameUI;
  const Audio = root.GameAudio;
  const W = DS.W, H = DS.H;

  const canvas = document.getElementById("game");
  const renderer = new root.GameRenderer(canvas);
  let game = null;
  let levelIndex = 0;
  let playing = false;
  let winShown = false;
  let hintOn = false;
  let last = 0;

  // —— 画布缩放适配 ——
  function resize() {
    const dpr = Math.min(2.6, root.devicePixelRatio || 1);
    const vw = root.innerWidth, vh = root.innerHeight;
    const margin = 12;
    const scale = Math.min((vw - margin * 2) / W, (vh - margin * 2) / H);
    const dw = Math.round(W * scale), dh = Math.round(H * scale);
    canvas.style.width = dw + "px";
    canvas.style.height = dh + "px";
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  root.addEventListener("resize", resize);
  resize();

  // —— 关卡控制 ——
  function loadLevel(idx) {
    levelIndex = idx;
    game = new DS.Game(idx, 7);
    winShown = false;
    playing = true;
    UI.startLevel(idx, game);
  }
  function startLevel(idx) { Audio.ensure(); loadLevel(idx); }

  // —— UI 回调 ——
  UI.init({
    start: function () { startLevel(0); },
    resume: function () { playing = !!(game && game.status === "playing"); },
    reset: function () { if (game) { game = new DS.Game(levelIndex, 7); winShown = false; playing = true; UI.startLevel(levelIndex, game); } },
    next: function () { if (levelIndex < DS.LEVELS.length - 1) loadLevel(levelIndex + 1); else { UI.showMenu(); playing = false; } },
    selectLevel: function (idx) { startLevel(idx); },
    toggleHint: function () { hintOn = !hintOn; return hintOn; },
    setMuted: function (m) { Audio.muted = m; },
  });
  Audio.muted = UI.isMuted();

  // —— 输入 ——
  function toLogical(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return { x: (clientX - r.left) / r.width * W, y: (clientY - r.top) / r.height * H };
  }
  function aimAt(clientX, clientY) { if (game) game.setAim(toLogical(clientX, clientY).x); }
  function doDrop() {
    if (!playing || !game || game.status !== "playing") return;
    Audio.ensure();
    const b = game.drop();
    if (b) { const step = Math.floor(game.progress() * 12); Audio.pluck(step); }
  }
  canvas.addEventListener("mousemove", e => aimAt(e.clientX, e.clientY));
  canvas.addEventListener("mousedown", e => { aimAt(e.clientX, e.clientY); doDrop(); });
  canvas.addEventListener("touchmove", e => { e.preventDefault(); const t = e.touches[0]; aimAt(t.clientX, t.clientY); }, { passive: false });
  canvas.addEventListener("touchstart", e => { e.preventDefault(); const t = e.touches[0]; aimAt(t.clientX, t.clientY); doDrop(); }, { passive: false });
  root.addEventListener("keydown", e => {
    if (!playing || !game) return;
    if (e.key === "ArrowLeft") { game.setAim(game.aimX - 24); }
    else if (e.key === "ArrowRight") { game.setAim(game.aimX + 24); }
    else if (e.key === " " || e.key === "ArrowDown") { e.preventDefault(); doDrop(); }
    else if (e.key === "r" || e.key === "R") { UI.cb.reset(); }
    else if (e.key === "h" || e.key === "H") { hintOn = !hintOn; document.getElementById("btnHint").classList.toggle("active", hintOn); }
    else if (e.key === "m" || e.key === "M") { document.getElementById("btnMute").click(); }
  });

  // —— 循环 ——
  function frame(ts) {
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 1 / 60;
    last = ts;
    if (playing && game) {
      game.step(dt);
      if (game.status === "won" && !winShown) {
        winShown = true; playing = false;
        UI.recordWin(game); Audio.chord(); UI.showWin(game);
      }
      UI.update(game);
      renderer.draw(game, { hint: hintOn });
    }
    root.requestAnimationFrame(frame);
  }
  root.requestAnimationFrame(frame);

  // —— 探针（供冒烟/截图测试）——
  root.__DS = {
    core: DS,
    get game() { return game; },
    api: {
      start: function (idx) { startLevel(idx || 0); },
      selectLevel: function (idx) { startLevel(idx); },
      drop: function () { doDrop(); },
      setAim: function (x) { if (game) game.setAim(x); },
      step: function (n) { for (let i = 0; i < (n || 1); i++) if (game) game.step(1 / 60); },
      reset: function () { if (game) { game = new DS.Game(levelIndex, 7); winShown = false; playing = true; UI.startLevel(levelIndex, game); } },
      state: function () {
        if (!game) return { active: false };
        return {
          active: true, level: game.levelIndex, drops: game.drops,
          blobs: game.blobs.length, status: game.status,
          progress: game.progress(), won: game.status === "won",
          stars: game.finalStars, inside: game.countInside(), needed: game.level.needed,
        };
      },
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
