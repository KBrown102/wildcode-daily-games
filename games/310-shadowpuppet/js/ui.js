/* ui.js — 皮影·一窗戏 交互与主控（DOM HUD + 输入 + 主循环） */
(function () {
  "use strict";
  const G = window.G, R = window.R, A = window.A;
  const { CW, CH, OX, OY, PW, PH, LEVELS } = G;

  const cv = document.getElementById("cv");
  const ctx = cv.getContext("2d");
  const stage = document.getElementById("stage");
  const $ = id => document.getElementById(id);

  let st = G.makeState();
  let drag = null;     // {idx, offx, offy}
  let rotating = -1;  // idx being rotated
  let started = false;

  // —— 高分屏 backing，逻辑坐标恒为 960×660 ——
  function setupCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(CW * dpr); cv.height = Math.round(CH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function fit() {
    const pad = 8;
    const sc = Math.min((window.innerWidth - pad) / CW, (window.innerHeight - pad) / CH);
    const s = Math.max(0.3, Math.min(sc, 1.6));
    stage.style.setProperty("--sc", s);
    stage.style.setProperty("--inv", 1 / s);
  }
  window.addEventListener("resize", fit);

  function toPaper(e) {
    const r = cv.getBoundingClientRect();
    const lx = (e.clientX - r.left) / r.width * CW;
    const ly = (e.clientY - r.top) / r.height * CH;
    return { x: lx - OX, y: ly - OY };
  }

  // —— 输入：选择 / 拖动 / 旋转 ——
  function onDown(e) {
    A.init();
    if (!started) return;
    if ($("over").classList.contains("hide") === false) return;
    const p = toPaper(e);
    // 先看是否抓到选中件的旋转把手
    if (st.selected >= 0) {
      const h = G.rotateHandle(st, st.selected);
      if (Math.hypot(p.x - h.x, p.y - h.y) < 18) { rotating = st.selected; cv.setPointerCapture(e.pointerId); return; }
    }
    let idx = G.pieceAt(st, p.x, p.y);
    if (idx < 0) { st.selected = -1; return; }
    st.selected = idx;
    const pc = st.pieces[idx];
    drag = { idx, offx: p.x - pc.pos.x, offy: p.y - pc.pos.y };
    pc.snapped = false;
    cv.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function onMove(e) {
    if (!started) return;
    const p = toPaper(e);
    if (rotating >= 0) {
      const pc = st.pieces[rotating];
      pc.pos.rot = Math.atan2(p.y - pc.pos.y, p.x - pc.pos.x);
      pc.snapped = false; st.shadowDirty = true; return;
    }
    if (drag) {
      const pc = st.pieces[drag.idx];
      pc.pos.x = p.x - drag.offx; pc.pos.y = p.y - drag.offy;
      G.clampPos(st, drag.idx); st.shadowDirty = true;
    }
  }
  function onUp(e) {
    if (rotating >= 0) { G.trySnap(st, rotating); if (st.pieces[rotating].snapped) A.snap(rotating); rotating = -1; return; }
    if (drag) {
      const idx = drag.idx;
      if (G.trySnap(st, idx)) A.snap(idx);
      drag = null;
    }
  }
  cv.addEventListener("pointerdown", onDown);
  cv.addEventListener("pointermove", onMove);
  cv.addEventListener("pointerup", onUp);
  cv.addEventListener("pointercancel", onUp);

  // —— 键盘 ——
  window.addEventListener("keydown", e => {
    if (!started) return;
    const k = e.key.toLowerCase();
    if (st.selected < 0) { if (k === " ") { doPerform(); e.preventDefault(); } if (k === "r") resetLevel(); return; }
    const pc = st.pieces[st.selected];
    const step = 8;
    if (k === "arrowleft" || k === "a") { pc.pos.x -= step; G.clampPos(st, st.selected); st.shadowDirty = true; }
    else if (k === "arrowright" || k === "d") { pc.pos.x += step; G.clampPos(st, st.selected); st.shadowDirty = true; }
    else if (k === "arrowup" || k === "w") { pc.pos.y -= step; G.clampPos(st, st.selected); st.shadowDirty = true; }
    else if (k === "arrowdown" || k === "s") { pc.pos.y += step; G.clampPos(st, st.selected); st.shadowDirty = true; }
    else if (k === "q" || k === "[") { pc.pos.rot -= 0.12; pc.snapped = false; st.shadowDirty = true; A.rotate(); }
    else if (k === "e" || k === "]") { pc.pos.rot += 0.12; pc.snapped = false; st.shadowDirty = true; A.rotate(); }
    else if (k === " ") { doPerform(); e.preventDefault(); }
    else if (k === "r") { resetLevel(); }
    else if (k === "escape") { st.selected = -1; }
  });

  // —— 按钮 ——
  $("bRotL").onclick = () => { if (st.selected < 0) return; const pc = st.pieces[st.selected]; pc.pos.rot -= 0.12; pc.snapped = false; st.shadowDirty = true; A.rotate(); };
  $("bRotR").onclick = () => { if (st.selected < 0) return; const pc = st.pieces[st.selected]; pc.pos.rot += 0.12; pc.snapped = false; st.shadowDirty = true; A.rotate(); };
  $("bReset").onclick = resetLevel;
  $("bShow").onclick = doPerform;
  $("bMute").onclick = () => { const m = A.toggleMute(); $("bMute").textContent = m ? "🔇" : "🔊"; $("bMute").setAttribute("aria-pressed", m ? "1" : "0"); };

  function doPerform() {
    const s = G.perform(st);
    if (s.clear) A.clear(); else A.snap(0);
    showOver(s);
  }
  function resetLevel() { G.resetScatter(st); hideOver(); }

  // —— 选关 ——
  function buildLevels() {
    const box = $("levels"); box.innerHTML = "";
    LEVELS.forEach((lv, i) => {
      const b = document.createElement("button");
      b.className = "lvbtn"; b.dataset.i = i;
      b.innerHTML = "<span class='ln'>第" + (i + 1) + "幕</span>" + lv.name;
      b.onclick = () => startLevel(i);
      box.appendChild(b);
    });
  }
  function markLevels() {
    document.querySelectorAll(".lvbtn").forEach(b => {
      b.classList.toggle("cur", parseInt(b.dataset.i, 10) === st.lv);
    });
  }

  function startLevel(i) {
    A.init();
    G.genLevel(st, i);
    st.selected = -1; started = true;
    $("mask").classList.add("hide");
    hideOver();
    markLevels();
    updateHud();
  }

  // —— 面板 ——
  function showOver(s) {
    $("over").classList.remove("hide");
    $("oTitle").textContent = s.clear ? "这一幕成了" : "差一点，再调调";
    $("oSub").textContent = s.clear ? ("「" + LEVELS[st.lv].scene + "」——窗上活了一幕。") : ("还差些火候：盖住轮廓、别让影子溢出去。");
    $("oScore").textContent = s.score;
    $("oBest").textContent = st.best;
    $("oCov").textContent = Math.round(s.coverage * 100) + "%";
    $("oSp").textContent = Math.round(s.spill * 100) + "%";
    $("oStar").textContent = "★★★☆☆☆".slice(3 - s.stars, 6 - s.stars).padEnd(3, "☆").slice(0, 3);
    $("oStar").textContent = "☆☆☆★★★".substr(3 - s.stars, 3);
  }
  function hideOver() { $("over").classList.add("hide"); }

  $("btnStart").onclick = () => startLevel(0);
  $("btnAgain").onclick = () => { G.resetScatter(st); hideOver(); };
  $("btnNext").onclick = () => { const n = st.lv + 1; if (n < LEVELS.length) startLevel(n); else { started = false; $("mask").classList.remove("hide"); markLevels(); } };
  $("btnBack").onclick = () => { started = false; $("mask").classList.remove("hide"); markLevels(); };

  // —— HUD ——
  function updateHud() {
    $("lvName").textContent = "第" + (st.lv + 1) + "幕";
    $("sceneName").textContent = LEVELS[st.lv].scene;
    const s = st.stats;
    $("scoreN").textContent = started ? s.score : 0;
    $("covN").textContent = Math.round(s.coverage * 100) + "%";
    $("spN").textContent = Math.round(s.spill * 100) + "%";
    $("covBar").style.width = Math.min(100, s.coverage * 100) + "%";
    $("spBar").style.width = Math.min(100, s.spill * 100) + "%";
  }

  // —— 主循环 ——
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (st.shadowDirty) G.recompute(st);
    R.drawScene(ctx, st, now / 1000);
    updateHud();
    requestAnimationFrame(loop);
  }

  // —— 调试接口（供自动化探针/截图使用，不影响正常玩法）——
  window.__sp310 = { get state() { return st; }, solve() { G.placeSolution(st); }, level(i) { startLevel(i); } };

  // —— 启动 ——
  setupCanvas();
  fit();
  buildLevels();
  G.genLevel(st, 0);   // 预生成以便遮罩后直接开戏
  $("bMute").textContent = A.isMuted() ? "🔇" : "🔊";
  requestAnimationFrame(loop);
})();
