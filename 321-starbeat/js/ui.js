/*
 * 321-starbeat UI 控制层：输入、主循环、HUD/覆盖层、探针钩子。
 * 世界由 Canvas 画，HUD/按钮由 DOM 排（混合架构）。
 */
(function (global) {
  "use strict";
  const G = global.Game321;
  const W = G.W, H = G.H;

  let st, canvas, ctx2;
  let dom = {};
  let auto = null;            // 探针注入策略
  let last = 0, started = false;
  let keys = { left: false, right: false };
  let pointerX = null;
  let prev = { score: 0, stars: 0, state: "aim", blasts: 0 };
  let muted = false;

  function $(id) { return document.getElementById(id); }

  function setup() {
    canvas = $("cv");
    global.Game321Render.init(canvas);
    global.Game321Render.resize();
    muted = global.Game321Audio.loadMute();
    st = G.createState((Date.now() & 0xffff) || 321);
    cacheDom();
    bindInput();
    layout();
    global.addEventListener("resize", layout);
    global.addEventListener("orientationchange", layout);
    wireButtons();
    showStart();
    requestAnimationFrame(loop);
  }

  function cacheDom() {
    ["hudScore", "hudLevel", "hudLives", "hudCombo", "hudEnergy", "hudStars",
     "ovStart", "ovClear", "ovWin", "ovClearTxt", "ovWinTxt", "ovStartTxt",
     "btnMute", "btnPulse", "hint", "stage"].forEach(function (id) { dom[id] = $(id); });
  }

  function layout() {
    const vw = global.innerWidth, vh = global.innerHeight;
    const sc = Math.min(vw / W, vh / H);
    dom.stage.style.transform = "scale(" + sc + ")";
    dom.stage.style.setProperty("--inv", (1 / sc).toFixed(3));
    global.Game321Render.resize(sc);
  }

  function bindInput() {
    global.addEventListener("keydown", function (e) {
      const k = e.key.toLowerCase();
      if (k === "arrowleft" || k === "a") { keys.left = true; e.preventDefault(); }
      else if (k === "arrowright" || k === "d") { keys.right = true; e.preventDefault(); }
      else if (k === " " || k === "spacebar") { onPrimary(); e.preventDefault(); }
      else if (k === "p") { st._pulseReq = true; e.preventDefault(); }
    });
    global.addEventListener("keyup", function (e) {
      const k = e.key.toLowerCase();
      if (k === "arrowleft" || k === "a") keys.left = false;
      else if (k === "arrowright" || k === "d") keys.right = false;
    });
    // 指针：移动即控制挡板；按下即发射
    const stage = dom.stage;
    function toLogicalX(clientX) {
      const r = canvas.getBoundingClientRect();
      return (clientX - r.left) / r.width * W;
    }
    stage.addEventListener("pointermove", function (e) { pointerX = toLogicalX(e.clientX); });
    stage.addEventListener("pointerdown", function (e) {
      global.Game321Audio.resume();
      pointerX = toLogicalX(e.clientX);
      if (st.state === "aim") onPrimary();
    });
  }

  function onPrimary() {
    global.Game321Audio.resume();
    if (st.state === "aim") st._launchReq = true;
    else if (st.state === "play") st._pulseReq = true;
    else if (st.state === "levelclear") nextLevel();
    else if (st.state === "win") restart();
  }

  function wireButtons() {
    dom.btnMute.addEventListener("click", function () {
      const m = global.Game321Audio.toggleMute();
      dom.btnMute.textContent = m ? "🔇" : "🔊";
      dom.btnMute.setAttribute("aria-pressed", m ? "true" : "false");
    });
    dom.btnMute.textContent = muted ? "🔇" : "🔊";
    dom.btnMute.setAttribute("aria-pressed", muted ? "true" : "false");
    dom.btnPulse.addEventListener("click", function () { st._pulseReq = true; global.Game321Audio.resume(); });
    dom.ovStart.addEventListener("click", function (e) {
      if (e.target === dom.ovStart) startGame();
    });
    const sb = $("btnStart"); if (sb) sb.addEventListener("click", startGame);
    const nb = $("btnNext"); if (nb) nb.addEventListener("click", nextLevel);
    const wb = $("btnAgain"); if (wb) wb.addEventListener("click", restart);
  }

  function startGame() { global.Game321Audio.resume(); hide(dom.ovStart); started = true; }
  function nextLevel() { G.nextLevel(st); hide(dom.ovClear); }
  function restart() { st = G.createState((Date.now() & 0xffff) || 321); hide(dom.ovWin); hide(dom.ovClear); prev = { score: 0, stars: 0, state: st.state, blasts: 0 }; }

  function showStart() { show(dom.ovStart); }
  function show(o) { o.classList.remove("hidden"); }
  function hide(o) { o.classList.add("hidden"); }

  function gatherInput() {
    const inp = {};
    if (auto && typeof auto === "function") {
      const r = auto(st) || {};
      if (typeof r.paddleX === "number") inp.paddleX = r.paddleX;
      if (r.paddleVX) inp.paddleVX = r.paddleVX;
      if (r.aimDelta) inp.aimDelta = r.aimDelta;
      if (r.launch) inp.launch = true;
      if (r.pulse) inp.pulse = true;
    } else {
      if (keys.left && !keys.right) inp.paddleVX = -520;
      else if (keys.right && !keys.left) inp.paddleVX = 520;
      if (pointerX != null) inp.paddleX = pointerX;
    }
    if (st._launchReq) { inp.launch = true; st._launchReq = false; }
    if (st._pulseReq) { inp.pulse = true; st._pulseReq = false; }
    return inp;
  }

  function audioReact() {
    const A = global.Game321Audio;
    if (st.score > prev.score) A.playBreak(st.combo);
    if (st.levelStars > prev.stars) A.playStar();
    if (prev.state === "aim" && st.state === "play") A.playLaunch();
    if (st.blasts.length > prev.blasts) A.playPulse();
    if (prev.state !== "levelclear" && st.state === "levelclear") A.playClear();
    if (prev.state !== "win" && st.state === "win") A.playWin();
  }

  function syncHud() {
    dom.hudScore.textContent = st.score;
    dom.hudLevel.textContent = (st.level + 1) + "/8";
    dom.hudLives.textContent = "●".repeat(Math.max(0, st.lives)) + "○".repeat(Math.max(0, G.LIVES - st.lives));
    dom.hudCombo.textContent = st.combo;
    dom.hudEnergy.style.width = (st.energy / G.ENERGY_MAX * 100).toFixed(0) + "%";
    dom.hudStars.textContent = st.totalStars;
    dom.btnPulse.classList.toggle("ready", st.charged);
  }

  function syncOverlays() {
    if (st.state === "levelclear" && !dom.ovClear.classList.contains("hidden") === false) {
      // 首次进入
    }
    if (st.state === "levelclear") {
      if (dom.ovClear.classList.contains("hidden")) {
        const stars = "★".repeat(st.rating) + "☆".repeat(3 - st.rating);
        dom.ovClearTxt.innerHTML = "第 " + (st.level + 1) + " 关清空！<br><span class='big'>" + stars +
          "</span><br>连击峰值 " + st.maxCombo + " · 接星 " + st.levelStars + "/" + st.starTotalThisLevel;
        show(dom.ovClear);
      }
    } else if (st.state === "win") {
      if (dom.ovWin.classList.contains("hidden")) {
        dom.ovWinTxt.innerHTML = "八关星河皆已点亮 ✦<br><span class='big'>" + st.totalStars + " 颗星</span><br>总分 " + st.score;
        show(dom.ovWin);
      }
    } else {
      hide(dom.ovClear); hide(dom.ovWin);
    }
  }

  function loop(ts) {
    if (!last) last = ts;
    let dt = (ts - last) / 1000;
    last = ts;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;

    if (started || auto) {
      const inp = gatherInput();
      G.step(st, dt, inp);
      audioReact();
    }
    global.Game321Render.draw(st);
    syncHud();
    syncOverlays();
    prev = { score: st.score, stars: st.levelStars, state: st.state, blasts: st.blasts.length };
    requestAnimationFrame(loop);
  }

  // —— 探针钩子 ——
  global.Game321UI = {
    setAuto: function (fn) { auto = fn; started = true; hide(dom.ovStart); },
    getState: function () { return st; },
    isReady: function () { return !!st; },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup);
  else setup();
})(typeof window !== "undefined" ? window : globalThis);
