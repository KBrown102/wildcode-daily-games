/* 312 《织锦 · 一经一纬》—— UI / 输入 / 主循环 */
(function () {
  'use strict';
  var G = window.SC312, R = window.SC312R, A = window.SC312A;
  var W = G.W, H = G.H;
  var cv = document.getElementById('cv'), x = cv.getContext('2d');
  var stage = document.getElementById('stage');
  var $ = function (id) { return document.getElementById(id); };

  var st = null, lv = 0, seed = 1, raf = 0, last = 0, running = false;
  var save = { best: {}, unlocked: 0, muted: false };
  var auto = null;

  try {
    var raw = localStorage.getItem('sc312v1');
    if (raw) { var p = JSON.parse(raw); if (p && typeof p === 'object') save = p; }
  } catch (e) { }

  function persist() { try { localStorage.setItem('sc312v1', JSON.stringify(save)); } catch (e) { } }

  function resize() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var sc = Math.max(0.28, Math.min(vw / W, vh / H));
    var compact = sc < 0.88;
    var band = 0;
    if (compact) {
      // 小屏：按钮要保持 40px 物理触摸目标（40*inv*sc ≡ 40），其在舞台里的占位随 inv 膨胀，
      // 两行按钮塞不进画布下方的空档 → 把 #stage 加高一条操作带，让按钮整体落到画布之外。
      var s = sc;
      for (var it = 0; it < 4; it++) {
        var b = Math.ceil(94 * (1 / s));
        var s2 = Math.max(0.28, Math.min(vw / W, vh / (H + b)));
        var settled = Math.abs(s2 - s) < 0.002;
        s = s2; band = b;
        if (settled) break;
      }
      sc = s;
    }
    var inv = 1 / sc;
    stage.style.setProperty('--sc', sc);
    stage.style.setProperty('--inv', inv);
    // HUD/提示文字用封顶后的 --invh，避免小屏时膨胀到压住画面（--inv 仍留给按钮）
    stage.style.setProperty('--invh', Math.min(inv, 1.7));
    stage.style.setProperty('--band', band + 'px');
    stage.classList.toggle('compact', compact);
    var dpr = window.devicePixelRatio || 1;
    var k = Math.min(dpr * sc, 2.6);
    cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    x.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  }
  window.addEventListener('resize', resize);

  function knownCount() {
    var n = 0;
    for (var i = 0; i < st.cols; i++) if (st.known[i] >= 0) n++;
    return n;
  }

  function hud() {
    if (!st) return;
    $('hLv').textContent = (st.lv + 1) + ' · ' + st.name;
    $('hProg').textContent = G.okRows(st) + ' / ' + st.rows + ' 行';
    $('hScore').textContent = st.score;
    $('hTog').textContent = '提综 ' + st.toggles;
    var tip, tipC;
    if (st.over) { tip = '这一匹织完了'; tipC = '织完了'; }
    else if (st.woven.length === 0 && knownCount() < st.cols) { tip = '按 <b>1</b> 单独提一片综，看它管着哪几根经线'; tipC = '提综认经线'; }
    else if (st.woven.length >= st.rows) { tip = '有织错的行，按 <b>Z</b> 拆掉重织'; tipC = '拆掉错行'; }
    else { tip = '让预览和纹样这一行对上，再按 <b>空格</b> 投梭'; tipC = '对齐后投梭'; }
    $('tip').innerHTML = stage.classList.contains('compact') ? tipC : tip;
  }

  function buildPad() {
    var box = $('padShaft'); box.innerHTML = '';
    for (var k = 0; k < st.K; k++) {
      (function (k) {
        var b = document.createElement('button');
        b.className = 'btn shaft'; b.textContent = String(k + 1);
        b.style.borderColor = R.SHAFT_COL[k % R.SHAFT_COL.length];
        b.dataset.k = String(k);
        b.addEventListener('click', function () { A.resume(); G.toggle(st, k); hud(); });
        box.appendChild(b);
      })(k);
    }
  }
  function syncPad() {
    var bs = $('padShaft').children;
    for (var i = 0; i < bs.length; i++) {
      var k = +bs[i].dataset.k;
      bs[i].classList.toggle('on', !!st.up[k]);
    }
  }

  function drain() {
    var ev = st.events;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.t === 'toggle') A.shaft(!!e.on);
      else if (e.t === 'learn') A.learn();
      else if (e.t === 'weft') A.weft(e.k);
      else if (e.t === 'shoot') { A.shuttle(); A.beat(); if (e.ok) A.rowOk(e.row); else A.rowBad(); }
      else if (e.t === 'unweave') A.unweave();
      else if (e.t === 'win') { A.win(st.rows); onEnd(); }
      else if (e.t === 'over') { onEnd(); }
    }
    ev.length = 0;
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    var dt = (ts - last) / 1000; last = ts;
    if (!(dt > 0) || dt > 0.25) dt = 1 / 60;
    if (!running) return;
    if (auto) auto(st);
    G.update(st, dt);
    drain();
    R.draw(x, st, ts / 1000);
    syncPad(); hud();
  }

  function onEnd() {
    running = false;
    var sc = st.finalScore || st.score;
    var win = st.win;
    if (win) {
      if (!save.best[lv] || save.best[lv] < sc) save.best[lv] = sc;
      if (save.unlocked < lv + 1 && lv + 1 < G.LEVELS.length) save.unlocked = lv + 1;
      persist();
    }
    $('ovT').textContent = win ? '织成了' : '线用完了';
    var th = G.starThresholds(st);
    var n = win ? (sc >= th[2] ? 3 : (sc >= th[1] ? 2 : 1)) : 0;
    $('ovStars').textContent = '★'.repeat(Math.max(0, n)) + '☆'.repeat(3 - Math.max(0, n));
    $('ovScore').textContent = sc;
    $('ovPoem').textContent = win ? st.poem : '拆掉错的那几行，线还够。';
    $('bNext').style.display = (win && lv + 1 < G.LEVELS.length) ? '' : 'none';
    $('over').classList.add('show');
  }

  function start(l) {
    lv = l; seed = 1;
    st = G.newState(lv, seed);
    buildPad();
    $('panel').classList.remove('show');
    $('over').classList.remove('show');
    running = true; last = performance.now();
    A.resume(); hud();
  }

  function keyOf(e) {
    var c = e.code || '', k = e.key || '';
    if (c === 'ArrowLeft' || k === 'ArrowLeft' || k === 'a' || k === 'A') return 'left';
    if (c === 'ArrowRight' || k === 'ArrowRight' || k === 'd' || k === 'D') return 'right';
    if (c === 'Space' || k === ' ') return 'shoot';
    return '';
  }
  function cyc(d) {
    if (d < 0) G.setWeft(st, st.weftSel > 1 ? st.weftSel - 1 : st.weftN);
    else G.setWeft(st, st.weftSel < st.weftN ? st.weftSel + 1 : 1);
  }
  document.addEventListener('keydown', function (e) {
    if (!st || !running) return;
    var k = e.key;
    A.resume();
    if (k >= '1' && k <= '9') { var j = +k - 1; if (j < st.K) { G.toggle(st, j); e.preventDefault(); } return; }
    if (k === 'q' || k === 'Q') { cyc(-1); return; }
    if (k === 'e' || k === 'E') { cyc(1); return; }
    if (keyOf(e) === 'shoot') { G.shoot(st); e.preventDefault(); return; }
    if (k === 'z' || k === 'Z') { G.unweave(st); return; }
    if (keyOf(e) === 'left') { cyc(-1); return; }
    if (keyOf(e) === 'right') { cyc(1); return; }
  });

  function toLogic(ev) {
    var r = cv.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H };
  }
  cv.addEventListener('pointerdown', function (ev) {
    if (!st || !running) return;
    A.resume();
    var p = toLogic(ev);
    var s = R.hit(st, p.x, p.y);
    if (s && s.t === 'shaft') G.toggle(st, s.k);
    else if (s && s.t === 'spool') G.setWeft(st, s.k);
    else if (s && s.t === 'weave') G.shoot(st);
    ev.preventDefault();
  });

  $('bWeft').addEventListener('click', function () { A.resume(); if (st) cyc(1); });
  $('bShoot').addEventListener('click', function () { A.resume(); if (st) G.shoot(st); });
  $('bUn').addEventListener('click', function () { A.resume(); if (st) G.unweave(st); });
  $('bRe').addEventListener('click', function () { A.resume(); start(lv); });
  $('bStart').addEventListener('click', function () { A.resume(); start(lv); });
  $('bAgain').addEventListener('click', function () { A.resume(); start(lv); });
  $('bNext').addEventListener('click', function () { A.resume(); start(Math.min(G.LEVELS.length - 1, lv + 1)); });

  function syncMute() {
    var m = A.isMuted();
    $('bMute').textContent = m ? '✕' : '♪';
    $('bMute').setAttribute('aria-pressed', m ? 'true' : 'false');
    save.muted = m; persist();
  }
  $('bMute').addEventListener('click', function () { A.resume(); A.toggleMute(); syncMute(); });

  function buildLv() {
    var row = $('lvRow'); row.innerHTML = '';
    for (var i = 0; i < G.LEVELS.length; i++) {
      (function (i) {
        var b = document.createElement('button');
        var locked = i > save.unlocked;
        b.textContent = (locked ? '· ' : (i + 1) + ' ') + G.LEVELS[i].name;
        if (locked) b.className = 'lock';
        else if (i === lv) b.className = 'cur';
        b.addEventListener('click', function () { if (!locked) { lv = i; buildLv(); } });
        row.appendChild(b);
      })(i);
    }
  }

  resize();
  buildLv();
  A.setMuted(!!save.muted);
  syncMute();
  st = G.newState(0, 1);
  buildPad();
  $('panel').classList.add('show');
  last = performance.now();
  raf = requestAnimationFrame(frame);

  window.SC312UI = {
    start: start,
    state: function () { return st; },
    getState: function () {
      return {
        lv: st.lv, rows: st.rows, cols: st.cols, K: st.K, weftN: st.weftN,
        woven: st.woven.length, ok: G.okRows(st), score: st.score, win: st.win, over: st.over,
        toggles: st.toggles, shots: st.shots, beat: st.beat, weftSel: st.weftSel,
        known: Array.from(st.known), up: Array.from(st.up),
        sc: parseFloat(stage.style.getPropertyValue('--sc')) || 1,
        bw: cv.width, cw: cv.clientWidth, dpr: window.devicePixelRatio || 1,
        panel: document.getElementById('panel').classList.contains('show'),
        overBox: document.getElementById('over').classList.contains('show')
      };
    },
    setAuto: function (fn) { auto = fn; },
    mute: syncMute,
    lv: function () { return lv; },
    save: function () { return save; }
  };
})();
