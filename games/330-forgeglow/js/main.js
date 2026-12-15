// main.js — 《锻光》装配层：输入 / 主循环 / HUD / 结算 / 探针钩子
(function () {
  "use strict";

  var canvas = document.getElementById("stage");
  var game = new ForgeGame({ bpm: 62 });
  var render = new ForgeRender(canvas);
  var audio = new ForgeAudio();

  var started = false, finished = false;
  var auto = false, lastStruckBeat = -1;
  var best = parseFloat(localStorage.getItem("forgeglow_best") || "0") || 0;

  var el = {
    prog: document.getElementById("progFill"),
    reso: document.getElementById("resoFill"),
    harm: document.getElementById("harmVal"),
    combo: document.getElementById("comboVal"),
    hint: document.getElementById("hint"),
    start: document.getElementById("start"),
    result: document.getElementById("result"),
    rHarm: document.getElementById("rHarm"),
    rBest: document.getElementById("rBest"),
    rText: document.getElementById("rText"),
    mute: document.getElementById("muteBtn"),
    restart: document.getElementById("restartBtn")
  };

  function now() { return performance.now() / 1000; }

  function resize() { render.resize(); }
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", resize);

  function startGame() {
    audio.init();
    if (!started) {
      started = true;
      el.start.classList.add("hidden");
      el.hint.classList.remove("hidden");
    }
  }

  function doStrike() {
    if (!started || finished) return;
    audio.init();
    var res = game.strike(now());
    if (res.grade !== "none") audio.strike(res.grade, res.tone, res.heavy, res.combo);
    if (res.forged) finishForge();
  }

  function finishForge() {
    finished = true;
    var h = game.harmony();
    if (h > best) { best = h; localStorage.setItem("forgeglow_best", String(best)); }
    el.rHarm.textContent = Math.round(h * 100) + "%";
    el.rBest.textContent = Math.round(best * 100) + "%";
    el.rText.textContent = pickText(h);
    el.result.classList.remove("hidden");
    el.hint.classList.add("hidden");
  }

  function pickText(h) {
    if (h >= 0.9) return "刃成。你的节奏，稳得像呼吸。";
    if (h >= 0.7) return "这把刃，带着你此刻的安宁。";
    if (h >= 0.5) return "成了。每一次落锤，都算数。";
    return "它成了——哪怕不那么准，也是你一锤一锤打出来的。";
  }

  function restart() {
    game.reset((Math.random() * 1e9) >>> 0);
    finished = false; lastStruckBeat = -1;
    el.result.classList.add("hidden");
    el.hint.classList.remove("hidden");
  }

  // 输入
  canvas.addEventListener("pointerdown", function (e) { e.preventDefault(); startGame(); doStrike(); });
  window.addEventListener("keydown", function (e) {
    if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); startGame(); doStrike(); }
  });
  el.start.addEventListener("pointerdown", function (e) { e.preventDefault(); startGame(); doStrike(); });
  el.restart.addEventListener("pointerdown", function (e) { e.preventDefault(); restart(); });
  el.mute.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    var m = audio.toggleMute();
    el.mute.textContent = m ? "♪̸" : "♪";
    el.mute.setAttribute("aria-pressed", m ? "true" : "false");
  });
  el.mute.textContent = audio.muted ? "♪̸" : "♪";
  el.mute.setAttribute("aria-pressed", audio.muted ? "true" : "false");

  var lastT = now();
  function loop() {
    var t = now();
    var dt = Math.min(0.05, t - lastT); lastT = t;

    if (started && !finished) {
      game.update(t);
      var evs = game.drainEvents();
      if (evs.length) render.consume(evs);
      // 探针自动演奏：每拍正中落锤
      if (auto) {
        var k = game.beatIndex();
        if (k > 0 && k !== lastStruckBeat && game.phase() < 0.12) { doStrike(); lastStruckBeat = k; }
      }
    }
    render.frame(game, dt);
    updateHUD();
    requestAnimationFrame(loop);
  }

  function updateHUD() {
    var s = game.getState();
    el.prog.style.width = (s.progress * 100).toFixed(1) + "%";
    el.reso.style.width = (s.resonance * 100).toFixed(1) + "%";
    el.harm.textContent = Math.round(s.harmony * 100) + "%";
    el.combo.textContent = s.combo > 1 ? ("连 " + s.combo) : "";
  }

  // 探针钩子（供浏览器自动化 / 调试）
  window.Game330UI = {
    isReady: function () { return true; },
    start: function () { startGame(); },
    strike: function () { doStrike(); },
    getState: function () { return game.getState(); },
    setAuto: function (v) { auto = !!v; lastStruckBeat = -1; },
    get auto() { return auto; }
  };

  resize();
  requestAnimationFrame(loop);
})();
