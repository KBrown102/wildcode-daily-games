/* SC306U — 纸鸢 · 一线  UI / 输入 / 主循环 */
(function (root) {
  'use strict';
  var G = root.SC306, R = root.SC306R, A = root.SC306A;
  var W = G.W, H = G.H;
  var KEY = 'sc306.save.v1';

  var cv, ctx, stage, el = {};
  var st = null, raf = 0, last = 0, running = false;
  var save = { best: {}, unlock: 1, mute: false };
  var aiHook = null;                       // 探针用：接管输入
  var autoFn = null;

  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (s && typeof s === 'object') {
        save.best = s.best || {}; save.unlock = s.unlock || 1; save.mute = !!s.mute;
      }
    } catch (e) { /* 首次 */ }
    save.unlock = clamp(save.unlock | 0, 1, G.LEVELS.length);
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } }

  // ── 缩放 ────────────────────────────────────────────────────────────
  function fit() {
    var vw = root.innerWidth, vh = root.innerHeight;
    var sc = Math.min(vw / W, vh / H);
    sc = Math.max(0.30, Math.min(sc, 1.6));
    stage.style.setProperty('--sc', sc);
    stage.style.setProperty('--inv', 1 / sc);
    document.documentElement.style.setProperty('--vh', vh + 'px');
    document.body.classList.toggle('compact', sc < 0.8);
    var dpr = root.devicePixelRatio || 1;
    var bw = Math.ceil(W * Math.min(dpr * sc, 2.6));
    if (cv.width !== bw) { cv.width = bw; cv.height = Math.ceil(bw * H / W); }
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    var g = ctx;
    g.setTransform(bw / W, 0, 0, bw / W, 0, 0);
  }

  // ── 输入 ────────────────────────────────────────────────────────────
  var keys = {};
  function keyOf(e) {
    var c = e.code || '', k = (e.key || '').toLowerCase();
    if (c === 'ArrowUp' || k === 'arrowup' || c === 'KeyW' || k === 'w') return 'inn';
    if (c === 'ArrowDown' || k === 'arrowdown' || c === 'KeyS' || k === 's') return 'out';
    if (c === 'ArrowLeft' || k === 'arrowleft' || c === 'KeyA' || k === 'a') return 'left';
    if (c === 'ArrowRight' || k === 'arrowright' || c === 'KeyD' || k === 'd') return 'right';
    if (c === 'Space' || k === ' ' || k === 'spacebar') return 'tug';
    return '';
  }
  function onKey(e, down) {
    var k = keyOf(e);
    if (k) { keys[k] = down; e.preventDefault(); if (down) A.init(); return; }
    if (!down) return;
    var kk = (e.key || '').toLowerCase();
    if (kk === 'r') { e.preventDefault(); restart(); }
    else if (kk === 'm') { e.preventDefault(); toggleMute(); }
  }

  function bindHold(node, key) {
    if (!node) return;
    var on = function (e) { e.preventDefault(); keys[key] = true; A.init(); };
    var off = function (e) { e.preventDefault(); keys[key] = false; };
    node.addEventListener('pointerdown', on);
    node.addEventListener('pointerup', off);
    node.addEventListener('pointercancel', off);
    node.addEventListener('pointerleave', off);
    node.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  // ── HUD ─────────────────────────────────────────────────────────────
  function hud() {
    if (!st) return;
    var lit = 0;
    for (var i = 0; i < st.lamps.length; i++) if (st.lamps[i].lit) lit++;
    el.lvName.textContent = (st.li + 1) + '· ' + st.lv.name;
    el.lamps.textContent = lit + ' / ' + st.lamps.length;
    el.time.textContent = Math.max(0, st.tLeft).toFixed(0) + 's';
    var ap = clamp(st.arm / st.lv.arm, 0, 1);
    el.armFill.style.width = (ap * 100).toFixed(1) + '%';
    el.armFill.classList.toggle('low', ap < 0.25 || st.exh);
    el.armTxt.textContent = st.exh ? '力竭' : Math.round(st.arm) + '';
    var sc = G.score(st);
    el.score.textContent = sc;
    // 线长
    el.lineTxt.textContent = Math.round(st.L) + ' / ' + st.lv.lmax;
    el.lineFill.style.width = (clamp((st.L - G.L_MIN) / (st.lv.lmax - G.L_MIN), 0, 1) * 100).toFixed(1) + '%';
    var near = st.nearIdx >= 0;
    el.tip.textContent = st.exh ? '臂力见底了 —— 放线，等风把你送回来'
      : near ? '含住它 —— 别走'
        : '把线放到那张字条那么长，走到位，等那阵风';
    el.tip.classList.toggle('hot', near);
  }

  // ── 结算 ────────────────────────────────────────────────────────────
  function finish() {
    running = false;
    var sc = st.score, star = G.starsOf(st.li, sc);
    var id = String(st.li);
    if (!save.best[id] || sc > save.best[id]) save.best[id] = sc;
    if (st.win && st.li + 2 > save.unlock) save.unlock = Math.min(G.LEVELS.length, st.li + 2);
    persist();
    var th = G.thresholds(st.li);
    el.rTitle.textContent = st.win ? '字都捎到了' : '风停了';
    el.rSub.textContent = st.win
      ? '你把线放对了一次又一次，剩下的事是风做的。'
      : '还有 ' + st.lamps.filter(function (l) { return !l.lit; }).length + ' 张字条没捎到 —— 再来一趟。';
    el.rStars.textContent = '★★★'.slice(0, star) + '☆☆☆'.slice(0, 3 - star);
    var lit = st.lamps.filter(function (l) { return l.lit; }).length;
    el.rRows.innerHTML = [
      row('捎到的字', lit + ' / ' + st.lamps.length + '　×120'),
      row('通关', st.win ? '+220' : '—'),
      row('余力', st.win ? '+' + Math.round(200 * clamp(st.arm / st.lv.arm, 0, 1)) : '—'),
      row('余时', st.win ? '+' + Math.round(170 * clamp(st.tLeft / st.lv.tmax, 0, 1)) : '—'),
      row('省抖', st.win ? '+' + Math.round(230 * clamp(1 - (st.tugs - lit) / (lit * 3 + 4), 0, 1)) + '　（抖了 ' + st.tugs + ' 次）' : '—'),
      row('合计', '<b>' + sc + '</b>'),
      row('下一档', star >= 3 ? '已是三星' : (th[star] + ' 分 → ' + (star + 1) + '★'))
    ].join('');
    var poem = st.lv.poem || '';
    var got = st.lamps.map(function (l) { return l.lit ? poem[l.i] || '·' : '　'; }).join('');
    el.rPoem.innerHTML = '<span class="poem-got">' + got.replace(/　/g, '<i>　</i>') + '</span>';
    el.rPoemFull.textContent = poem;
    el.result.classList.add('show');
    if (st.win) A.win(st.litOrder); else A.lose();
    renderLevels();
  }
  function row(k, v) { return '<div class="rrow"><span>' + k + '</span><span>' + v + '</span></div>'; }

  // ── 选关 ────────────────────────────────────────────────────────────
  function renderLevels() {
    if (!el.levels) return;
    var html = '';
    for (var i = 0; i < G.LEVELS.length; i++) {
      var lk = i < save.unlock;
      var b = save.best[String(i)] || 0;
      var s = lk && b ? G.starsOf(i, b) : 0;
      html += '<button class="lvbtn' + (lk ? '' : ' lock') + '" data-li="' + i + '"' + (lk ? '' : ' disabled') + '>' +
        '<b>' + (i + 1) + '</b><span>' + G.LEVELS[i].name + '</span>' +
        '<em>' + (lk ? (b ? b + ' 分' : '未玩') : '未解锁') + '</em>' +
        '<i>' + '★★★'.slice(0, s) + '</i></button>';
    }
    el.levels.innerHTML = html;
    Array.prototype.forEach.call(el.levels.querySelectorAll('.lvbtn'), function (b) {
      b.addEventListener('click', function () {
        var li = +b.getAttribute('data-li');
        A.init(); A.ui();
        el.menu.classList.remove('show');
        startLevel(li);
      });
    });
  }

  // ── 生命周期 ────────────────────────────────────────────────────────
  function startLevel(li) {
    st = G.start(li, ((Date.now() % 100000) / 7 | 0) + 1);
    if (!st) st = G.start(li, 1);
    R.resetFx();
    el.result.classList.remove('show');
    el.menu.classList.remove('show');
    running = true;
    last = 0;
    if (!raf) raf = requestAnimationFrame(frame);
    hud();
  }
  function restart() {
    if (!st) return;
    var li = st.li;
    startLevel(li);
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!st) return;
    if (!last) last = ts;
    var dt = (ts - last) / 1000; last = ts;
    if (!(dt > 0)) dt = 1 / 60;
    if (dt > 0.05) dt = 0.05;

    // 输入 → 状态
    st.in.inn = !!keys.inn; st.in.out = !!keys.out;
    st.in.left = !!keys.left; st.in.right = !!keys.right;
    st.in.tug = !!keys.tug;
    if (aiHook) aiHook(st, dt);
    if (autoFn) autoFn(st, dt);

    if (running) {
      var before = st.events.length;
      G.update(st, dt);
      if (st.events.length !== before) {
        for (var i = 0; i < st.events.length; i++) {
          var e = st.events[i];
          if (e.k === 'lit') A.lit(st.litOrder.length - 1);
          else if (e.k === 'tug') A.tug();
          else if (e.k === 'exh') A.exhaust();
          else if (e.k === 'rec') A.recover();
        }
      }
      R.consume(st);
      A.wind(st.wind);
      hud();
      if (st.over) finish();
    }
    R.draw(ctx, st, dt);
  }

  function toggleMute() {
    save.mute = !save.mute; A.setMuted(save.mute); persist();
    el.mute.textContent = save.mute ? '♪ 关' : '♪ 开';
    el.mute.classList.toggle('off', save.mute);
  }

  // ── 启动 ────────────────────────────────────────────────────────────
  function boot() {
    cv = $('cv'); ctx = cv.getContext('2d');
    stage = $('stage');
    el = {
      lvName: $('lvName'), lamps: $('lamps'), time: $('time'), armFill: $('armFill'),
      armTxt: $('armTxt'), score: $('score'), lineTxt: $('lineTxt'), lineFill: $('lineFill'),
      tip: $('tip'), result: $('result'), rTitle: $('rTitle'), rSub: $('rSub'),
      rStars: $('rStars'), rRows: $('rRows'), rPoem: $('rPoem'), rPoemFull: $('rPoemFull'),
      levels: $('levels'), menu: $('menu'), mute: $('bMute')
    };
    load();
    A.setMuted(save.mute);
    el.mute.textContent = save.mute ? '♪ 关' : '♪ 开';
    el.mute.classList.toggle('off', save.mute);

    fit();
    root.addEventListener('resize', fit);
    root.addEventListener('orientationchange', function () { setTimeout(fit, 160); });
    root.addEventListener('keydown', function (e) { onKey(e, true); });
    root.addEventListener('keyup', function (e) { onKey(e, false); });
    root.addEventListener('blur', function () { keys = {}; });

    bindHold($('bIn'), 'inn'); bindHold($('bOut'), 'out');
    bindHold($('bL'), 'left'); bindHold($('bR'), 'right'); bindHold($('bTug'), 'tug');
    $('bRestart').addEventListener('click', function () { A.ui(); restart(); });
    $('bMenu').addEventListener('click', function () { A.ui(); running = false; renderLevels(); el.menu.classList.add('show'); });
    $('bMute').addEventListener('click', function () { A.init(); toggleMute(); });
    $('bAgain').addEventListener('click', function () { A.ui(); restart(); });
    $('bNext').addEventListener('click', function () {
      A.ui();
      var n = Math.min(G.LEVELS.length - 1, st.li + 1);
      startLevel(n);
    });
    $('bClose').addEventListener('click', function () { A.ui(); el.menu.classList.remove('show'); if (st) running = !st.over; });
    $('bPlay').addEventListener('click', function () { A.init(); el.menu.classList.remove('show'); startLevel(0); });

    renderLevels();
    el.menu.classList.add('show');
    // 菜单背景也画一局，别白屏
    st = G.start(0, 1);
    raf = requestAnimationFrame(frame);
  }

  root.SC306U = {
    boot: boot,
    start: function (li) { startLevel(li); },
    restart: restart,
    setAI: function (fn) { aiHook = fn; keys = {}; },
    setAuto: function (fn) { autoFn = fn; },
    state: function () { return st; },
    keysObj: function () { return keys; },
    save: function () { return save; },
    G: G
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
