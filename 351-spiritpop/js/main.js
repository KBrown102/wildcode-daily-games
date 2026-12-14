/* 351-spiritpop · 主控制器（输入 / 主循环 / 事件分发 / 探针） */
(function (root) {
  "use strict";
  const G = root.Game351, Audio = root.GameAudio, Render = root.GameRender, UI = root.GameUI;
  const W = G.W, H = G.H, LAUNCHER = G.LAUNCHER;
  const MAX_PULL = 240;
  const MIN_LAUNCH = 0.07;

  let canvas, game = null, last = 0, time = 0, raf = 0;

  function logicalFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    const cx = (e.touches ? e.touches[0].clientX : e.clientX);
    const cy = (e.touches ? e.touches[0].clientY : e.clientY);
    return { x: (cx - r.left) / r.width * W, y: (cy - r.top) / r.height * H };
  }

  function updateAimFromPointer(p) {
    const dx = p.x - LAUNCHER.x, dy = p.y - LAUNCHER.y;
    const dist = Math.hypot(dx, dy);
    const angle = Math.atan2(dx, -dy);              // 自正上方起，右为正 → 指向指针方向发射
    const power = Math.max(0.05, Math.min(1, dist / MAX_PULL));
    game.setAim(angle, power);
  }

  function doLaunch() {
    if (!game) return;
    const s = game.st;
    if (s.phase !== "playing" || s.projectile || s.ammo <= 0) return;
    if (s.aim.power < MIN_LAUNCH) return;
    game.launch();
    Audio.launch();
    Render.spawnLaunch(LAUNCHER.x, LAUNCHER.y);
    s.aim.active = false;
  }

  // —— 指针输入 ——
  function onDown(e) {
    if (!game || game.st.phase !== "playing") return;
    e.preventDefault();
    const p = logicalFromEvent(e);
    game.st.aim.active = true;
    updateAimFromPointer(p);
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
  }
  function onMove(e) {
    if (!game || !game.st.aim.active) return;
    e.preventDefault();
    updateAimFromPointer(logicalFromEvent(e));
  }
  function onUp(e) {
    if (!game || !game.st.aim.active) return;
    e.preventDefault();
    game.st.aim.active = false;
    doLaunch();
  }

  // —— 键盘 ——
  function onKey(e) {
    if (!game) return;
    const s = game.st;
    if (s.phase !== "playing") return;
    const k = e.key;
    if (k === "ArrowLeft") { game.setAim(s.aim.angle - 0.05, s.aim.power); s.aim.active = true; e.preventDefault(); }
    else if (k === "ArrowRight") { game.setAim(s.aim.angle + 0.05, s.aim.power); s.aim.active = true; e.preventDefault(); }
    else if (k === "ArrowUp") { game.setAim(s.aim.angle, Math.min(1, s.aim.power + 0.04)); s.aim.active = true; e.preventDefault(); }
    else if (k === "ArrowDown") { game.setAim(s.aim.angle, Math.max(0.05, s.aim.power - 0.04)); s.aim.active = true; e.preventDefault(); }
    else if (k === " " || k === "Spacebar") { doLaunch(); e.preventDefault(); }
    else if (k === "m" || k === "M") { toggleMute(); }
    else if (k === "r" || k === "R") { startGame(); }
  }

  function toggleMute() {
    const m = Audio.toggle();
    UI.syncMute(m);
  }

  // —— 事件分发 ——
  function dispatch() {
    const evs = game.drainEvents();
    for (const ev of evs) {
      if (ev.type === "launch") { /* 已处理 */ }
      else if (ev.type === "hit") {
        Audio.hit(ev.combo);
        Render.spawnHit(ev.x, ev.y, ev.color, ev.glow, ev.combo >= 5);
        const txt = "+" + ev.gained + (ev.combo > 1 ? (" ×" + ev.combo) : "");
        Render.spawnText(ev.x, ev.y - 10, txt, ev.glow);
        if (ev.unlocked) { Audio.unlock(); UI.addCodex(ev.species); }
      }
      else if (ev.type === "miss") { Audio.miss(); }
      else if (ev.type === "wave") { UI.showWaveBanner(ev.wave, ev.total); Audio.wave(); }
      else if (ev.type === "over") {
        Audio.over();
        UI.saveBest(ev.result.best);
        UI.showResults(game, startGame);
      }
    }
  }

  // —— 主循环 ——
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (!last) last = now;
    let dt = (now - last) / 1000; last = now;
    dt = Math.min(dt, 1 / 20);
    time += dt;
    if (game) {
      if (game.st.phase === "playing" && !game.st.projectile) game.st.aim.active = true;
      game.step(dt);
      dispatch();
      Render.update(dt);
      Render.draw(game, time);
      UI.updateHud(game);
    }
  }

  function startGame() {
    Audio.init(); Audio.resume();
    UI.hideStart(); UI.hideResults(); UI.showHud();
    const best = UI.loadBest();
    game = new G.Game({ seed: (Date.now() >>> 0), best });
    game.start();
    game.setAim(0, 0.6);
    UI.showWaveBanner(1, game.st.maxWave);
    last = 0;
  }

  function boot() {
    canvas = document.getElementById("game");
    Render.init(canvas);
    UI.loadCodex(); UI.loadBest();
    UI.syncMute(false);
    document.getElementById("startBtn").addEventListener("click", startGame);
    document.getElementById("muteBtn").addEventListener("click", toggleMute);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey);
    UI.showStart();
    raf = requestAnimationFrame(loop);
  }

  // —— 探针（供 headless 验证） ——
  root.__SPIRIT = {
    isReady: () => !!game,
    state: () => (game ? game.st : null),
    start: startGame,
    launchAngle: (a, p) => { if (game) { game.setAim(a, p); game.launch(); } },
    // 用强策略自动跑完整局，返回结算；用于无头验收
    autoPlay: function (seed) {
      const g = new G.Game({ seed: seed >>> 0, best: 0 });
      g.start();
      let guard = 0;
      while (g.st.phase !== "over" && guard < 500000) {
        if (g.st.phase === "playing" && !g.st.projectile && g.st.ammo > 0) g.aiStrongLaunch();
        g.step(1 / 120); g.drainEvents(); guard++;
      }
      return g.st.result;
    },
    game: () => game,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(typeof self !== "undefined" ? self : this);
