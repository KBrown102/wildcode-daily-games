/* 303 鲸落 · UI / 输入 / 主循环 */
(function (g) {
  'use strict';
  var G = g.SC303, R = g.SC303R, A = g.SC303A, K = G.K;
  var $ = function (id) { return document.getElementById(id); };
  var cv, stage, wrap;
  var st = null, lvl = 0, seed = 20260915;
  var inp = { hold: false, left: false, right: false };
  var touch = { hold: false, left: false, right: false };
  var running = false, lastT = 0, T = 0, raf = 0;
  var best = {}, unlocked = 1, muted = false;
  var dpr = 1, sc = 1;
  var landed = false, landT = 0;
  var autoFn = null;                // 测试用：接管输入（生产恒为 null）

  var SAVE = 'wb303_whalefall';

  function load() {
    try {
      var j = JSON.parse(localStorage.getItem(SAVE) || '{}');
      best = j.best || {}; unlocked = Math.max(1, j.unlocked || 1); muted = !!j.muted;
    } catch (e) { best = {}; unlocked = 1; muted = false; }
  }
  function save() {
    try { localStorage.setItem(SAVE, JSON.stringify({ best: best, unlocked: unlocked, muted: muted })); } catch (e) { }
  }
  function starsOf(i, sco) {
    var s = G.LEVELS[i].stars;
    return sco >= s[2] ? 3 : sco >= s[1] ? 2 : sco >= s[0] ? 1 : 0;
  }

  // ---------- 尺寸 ----------
  function fit() {
    var vw = window.innerWidth, vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    sc = Math.min(vw / K.W, vh / K.H);
    if (sc > 1) sc = Math.min(sc, 1.35);
    stage.style.setProperty('--sc', sc);
    document.documentElement.style.setProperty('--sc', sc);
    document.documentElement.style.setProperty('--inv', 1 / sc);
    document.body.classList.toggle('compact', sc < 0.80);
    // backing store 必须 ≥ CSS 尺寸，否则放大时糊
    dpr = window.devicePixelRatio || 1;
    var k = Math.min(dpr * sc, 2.6);
    var bw = Math.ceil(K.W * k), bh = Math.ceil(K.H * k);
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    var c = cv.getContext('2d');
    c.setTransform(bw / K.W, 0, 0, bh / K.H, 0, 0);
  }

  // ---------- 关卡 ----------
  function start(i) {
    lvl = i;
    st = G.create(i, seed + i * 31);
    landed = false; landT = 0;
    inp.hold = inp.left = inp.right = false;
    touch.hold = touch.left = touch.right = false;
    A.clearSeq();
    R.bake(st); R.resetFx();
    $('mask').classList.add('hide');
    $('over').classList.add('hide');
    $('tired').classList.remove('on');
    buildDepth();
    syncHud();
    running = true; lastT = 0;
    A.resume(); A.startPad();
  }

  function buildDepth() {
    var d = $('depth');
    var H0 = d.clientHeight || 480;
    var wh = st.lv.wh;
    var html = '<div class="dtrack"></div>';
    for (var b = 0; b < st.lv.bands; b++) {
      var y0 = (st.lv.bandTop + b * st.lv.bandH) / wh * H0;
      var h = st.lv.bandH / wh * H0;
      html += '<div class="dseg" style="top:' + y0 + 'px;height:' + h + 'px" data-b="' + b + '"><b style="left:-11px"></b></div>';
    }
    html += '<div class="dmark" id="dmark" style="top:0"></div><div class="dfloor"></div>';
    d.innerHTML = html;
    var names = G.BAND_NAME;
    var segs = d.querySelectorAll('.dseg');
    for (var i = 0; i < segs.length; i++) {
      var bi = +segs[i].getAttribute('data-b');
      segs[i].querySelector('b').textContent = names[bi];
    }
  }

  function syncHud() {
    var L = G.LEVELS[lvl];
    $('hLvl').innerHTML = L.name + '<small>第 ' + (lvl + 1) + ' 层 · ' + G.BAND_NAME.slice(0, st.lv.bands).join(' · ') + '</small>';
    var bp = Math.max(0, Math.min(100, st.breath / K.B_MAX * 100));
    $('vBreath').textContent = Math.round(st.breath);
    $('bBreath').style.width = bp + '%';
    $('bBreathC').classList.toggle('low', bp < 25);
    $('vGuest').innerHTML = st.attached + '<span> / ' + st.lv.target + '</span>';
    var html = '';
    for (var b = 0; b < st.lv.bands; b++) html += '<i class="' + (st.bandCnt[b] > 0 ? 'on' : '') + '"></i>';
    $('hBands').innerHTML = html;
    var p = Math.max(0, Math.min(1, st.wy / st.lv.wh));
    var m = $('dmark');
    if (m) {
      var H0 = $('depth').clientHeight || 480;
      m.style.transform = 'translateY(' + (p * H0) + 'px)';
    }
    $('tired').classList.toggle('on', st.tired && !st.over);
  }

  // ---------- 结算 ----------
  function finish() {
    running = false;
    var sco = st.finalScore;
    var n = starsOf(lvl, sco);
    if (!best[lvl] || sco > best[lvl]) best[lvl] = sco;
    var cleared = st.attached >= st.lv.target;
    if (cleared && lvl + 1 >= unlocked) unlocked = Math.min(8, lvl + 2);
    save();
    $('ovTtl').textContent = cleared ? '落 定' : '沉 底';
    $('ovSub').textContent = cleared
      ? '这一具身子，养活了 ' + st.attached + ' 个住客'
      : '还差 ' + (st.lv.target - st.attached) + ' 个住客，它才不算白沉一趟';
    $('ovStar').textContent = '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n);
    $('ovSco').textContent = sco;
    $('ovAtt').textContent = st.attached;
    $('ovRare').textContent = st.rareCnt;
    var list = [];
    for (var b = 0; b < st.lv.bands; b++) {
      if (st.bandCnt[b] > 0) list.push('<span>' + G.BAND_NAME[b] + '</span> ×' + st.bandCnt[b]);
    }
    $('ovList').innerHTML = list.length ? list.join('　') : '（这一趟，什么也没留住）';
    $('best').textContent = '本关最好 ' + best[lvl] + ' 分';
    $('bNext').style.display = (cleared && lvl + 1 < 8) ? 'inline-block' : 'none';
    $('over').classList.remove('hide');
    A.land(); setTimeout(function () { A.replay(); }, 420);
  }

  // ---------- 循环 ----------
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!lastT) lastT = ts;
    var dt = (ts - lastT) / 1000; lastT = ts;
    if (!(dt > 0)) dt = 0;
    if (dt > K.MAXDT) dt = K.MAXDT;
    T += dt;
    fitIfNeeded();
    if (running) {
      var ci = autoFn ? autoFn(st)
        : { hold: inp.hold || touch.hold, left: inp.left || touch.left, right: inp.right || touch.right };
      G.update(st, dt, ci);
      consumeEvents();
      syncHud();
      if (st.over) { running = false; landed = true; landT = 0; }
    } else if (landed) {
      landT += dt;
      if (landT > 1.1) { landed = false; finish(); }
    }
    if (st) R.draw(st, dt, T);
  }

  function consumeEvents() {
    for (var i = 0; i < st.ev.length; i++) {
      var e = st.ev[i];
      if (e.t === 'attach') {
        var l = null;
        for (var j = 0; j < st.larvae.length; j++) if (st.larvae[j].id === e.id) { l = st.larvae[j]; break; }
        if (l) {
          var col = e.rare ? R.RARE : R.WARM[e.band];
          R.popFloat(l.x, l.y - 18, l.name, col, e.rare);
          A.attach(e.band, e.rare, st.attached - 1);
          if (e.rare) R.popFloat(l.x, l.y - 36, '稀 客', R.RARE, false);
        }
      } else if (e.t === 'tired') {
        A.tired();
      }
    }
    st.ev.length = 0;
  }

  var lastW = 0, lastH = 0;
  function fitIfNeeded() {
    var vw = window.innerWidth, vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    if (vw !== lastW || vh !== lastH) { lastW = vw; lastH = vh; fit(); }
  }

  // ---------- 输入 ----------
  function keyOf(e) {
    var c = e.code || '', k = (e.key || '').toLowerCase();
    if (c === 'Space' || k === ' ' || k === 'spacebar') return 'hold';
    if (c === 'ArrowLeft' || c === 'KeyA' || k === 'arrowleft' || k === 'a') return 'left';
    if (c === 'ArrowRight' || c === 'KeyD' || k === 'arrowright' || k === 'd') return 'right';
    return null;
  }
  function onKey(down, e) {
    var k = keyOf(e);
    if (!k) return;
    inp[k] = down;
    e.preventDefault();
    if (down && !running && !$('mask').classList.contains('over')) { }
  }

  function bindTouch(el, prop) {
    if (!el) return;
    var on = function (e) { touch[prop] = true; el.classList.add('act'); e.preventDefault(); };
    var off = function (e) { touch[prop] = false; el.classList.remove('act'); e.preventDefault(); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  }

  function init() {
    wrap = $('wrap'); stage = $('stage'); cv = $('cv');
    R.init(cv, G);
    load();
    if (('ontouchstart' in window) || navigator.maxTouchPoints > 0) document.body.classList.add('touch');

    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);

    document.addEventListener('keydown', function (e) { onKey(true, e); });
    document.addEventListener('keyup', function (e) { onKey(false, e); });
    bindTouch($('pHold'), 'hold'); bindTouch($('pLeft'), 'left'); bindTouch($('pRight'), 'right');

    $('bStart').addEventListener('click', function () { A.resume(); start(Math.min(unlocked - 1, 7)); });
    $('bRetry').addEventListener('click', function () { start(lvl); });
    $('bNext').addEventListener('click', function () { start(Math.min(7, lvl + 1)); });
    $('bMenu').addEventListener('click', function () { $('over').classList.add('hide'); showMenu(); });
    $('bMute').addEventListener('click', function () {
      muted = !muted; A.setMuted(muted); save();
      $('bMute').textContent = muted ? '🔇' : '🔊';
    });
    $('bMute').textContent = muted ? '🔇' : '🔊';
    A.setMuted(muted);

    showMenu();
    st = G.create(0, seed); R.bake(st); buildDepth();
    lastW = window.innerWidth; lastH = window.innerHeight;
    raf = requestAnimationFrame(frame);
    g.SC303U = {
      start: start, state: function () { return st; }, best: function () { return best; },
      unlocked: function () { return unlocked; }, G: G,
      setAuto: function (fn) { autoFn = fn; },
      running: function () { return running; }
    };
  }

  function showMenu() {
    var row = $('lvRow'); row.innerHTML = '';
    for (var i = 0; i < 8; i++) {
      (function (i) {
        var b = document.createElement('button');
        var ok = i < unlocked;
        b.className = ok ? 'ok' : 'lock';
        b.innerHTML = (i + 1) + (best[i] ? '<i>' + starsOf(i, best[i]) + '★</i>' : '');
        if (ok) b.addEventListener('click', function () { A.resume(); start(i); });
        row.appendChild(b);
      })(i);
    }
    $('mask').classList.remove('hide');
    running = false;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof globalThis !== 'undefined' ? globalThis : this);
