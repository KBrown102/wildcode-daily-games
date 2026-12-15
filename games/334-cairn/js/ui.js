/*
 * 334-cairn · ui.js
 * 粘合层：画布缩放(inverse-scale) + 输入 + 固定步长主循环 + HUD + 探针钩子。
 * 初始化顺序铁律：先建 game 状态，再接任何读可变 state 的 UI/渲染。
 */
(function (root) {
  'use strict';
  const G = root.CairnGame, R = root.CairnRender, A = root.CairnAudio;
  const W = G.W, H = G.H;

  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const elLayers = document.getElementById('layers');
  const elCombo = document.getElementById('combo');
  const elBest = document.getElementById('best');
  const elHint = document.getElementById('hint');
  const elToast = document.getElementById('toast');
  const elOver = document.getElementById('over');
  const elOverLayers = document.getElementById('over-layers');
  const elOverBest = document.getElementById('over-best');
  const elOverLine = document.getElementById('over-line');
  const btnUndo = document.getElementById('btn-undo');
  const btnReset = document.getElementById('btn-reset');
  const btnMute = document.getElementById('btn-mute');
  const btnAgain = document.getElementById('btn-again');

  let game = G.createGame((Date.now() & 0xffffff) || 7);
  let dpr = 1, sc = 1;
  let prevStatus = 'play';
  let lastTs = 0, acc = 0;
  const STEP = 1 / 120;
  let autoFn = null;

  function setSc() {
    dpr = Math.min(2.6, root.devicePixelRatio || 1);
    const vw = root.innerWidth, vh = root.innerHeight;
    sc = Math.min(vw / W, vh / H) * 0.98;
    sc = Math.min(sc, 1.35);
    // 把 sc 烘焙进 backing：逻辑→backing 用 dpr*sc，保证任意缩放下采样密度恒为 dpr
    cv.width = Math.round(W * dpr * sc); cv.height = Math.round(H * dpr * sc);
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
    stage.style.transform = 'translate(-50%,-50%) scale(' + sc + ')';
  }

  function updateHUD() {
    const st = game.getState();
    elLayers.textContent = st.layers;
    elCombo.textContent = st.combo > 0 ? ('连击 ' + st.combo) : '';
    elBest.textContent = st.best;
    elHint.style.display = (st.status === 'play' && st.layers === 0) ? 'block' : 'none';
  }

  const LINES = {
    low: '念头散了一地，也挺好。',
    mid: '一块一块，慢慢就稳了。',
    high: '你把它，稳稳地叠起来了。',
  };
  function pickLine(layers) {
    if (layers >= 18) return LINES.high;
    if (layers >= 8) return LINES.mid;
    return LINES.low;
  }

  function showOver() {
    const st = game.getState();
    elOverLayers.textContent = st.layers;
    elOverBest.textContent = st.best;
    elOverLine.textContent = pickLine(st.layers);
    elOver.classList.add('show');
  }
  function hideOver() { elOver.classList.remove('show'); }

  function setToast(txt) {
    if (!txt) { elToast.classList.remove('show'); return; }
    elToast.textContent = txt; elToast.classList.add('show');
  }

  function doDrop() {
    A.ensure();
    game.drop();
  }
  function doReset() { game.reset(); hideOver(); setToast(null); prevStatus = 'play'; updateHUD(); }
  function doUndo() { game.undo(); updateHUD(); }
  function doMute() {
    const m = !A.isMuted();
    A.setMuted(m);
    btnMute.textContent = m ? '🔇' : '🔊';
    btnMute.setAttribute('aria-pressed', m ? 'true' : 'false');
  }

  // —— 事件接线 ——
  stage.addEventListener('pointerdown', function (e) { e.preventDefault(); doDrop(); });
  root.addEventListener('keydown', function (e) {
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowDown') { e.preventDefault(); doDrop(); }
    else if (e.code === 'KeyU') { doUndo(); }
    else if (e.code === 'KeyR') { doReset(); }
    else if (e.code === 'KeyM') { doMute(); }
  });
  btnUndo.addEventListener('click', doUndo);
  btnReset.addEventListener('click', doReset);
  btnMute.addEventListener('click', doMute);
  btnAgain.addEventListener('click', doReset);
  root.addEventListener('resize', setSc);

  // 静音双态恢复（可见 icon + 语义 aria-pressed 同步）
  btnMute.textContent = A.isMuted() ? '🔇' : '🔊';
  btnMute.setAttribute('aria-pressed', A.isMuted() ? 'true' : 'false');

  function handleEvents() {
    const evs = game.drainEvents();
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      if (e.type === 'perfect') A.perfect(e.combo);
      else if (e.type === 'land') A.land();
      else if (e.type === 'miss') A.miss();
      else if (e.type === 'undo') A.undo();
    }
  }

  function step(dt) {
    if (autoFn && game.getState().status === 'play') autoFn(game.getState());
    game.update(dt);
    handleEvents();
    const st = game.getState();
    if (st.status === 'over' && prevStatus !== 'over') { showOver(); }
    prevStatus = st.status;
    if (st.toastT > 0) setToast(st.toast); else setToast(null);
  }

  function frame(ts) {
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000; lastTs = ts;
    if (dt > 0.1) dt = 0.1;
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard < 600) { step(STEP); acc -= STEP; guard++; }
    R.draw(ctx, game.getState());
    updateHUD();
    root.requestAnimationFrame(frame);
  }

  setSc();
  updateHUD();
  root.requestAnimationFrame(frame);

  // —— 探针钩子（供浏览器自动化断言）——
  root.__CAIRN = {
    version: 1,
    isReady: true,
    getState: function () { return game.getState(); },
    drop: doDrop,
    undo: doUndo,
    reset: doReset,
    setAuto: function (fn) { autoFn = fn; },
    clearAuto: function () { autoFn = null; },
    setMuted: doMute,
  };
})(typeof self !== 'undefined' ? self : this);
