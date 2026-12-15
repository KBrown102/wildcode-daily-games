/* SC307U — 临帖 · 一笔  UI / 输入 / 主循环
 * 唯一的主动词 = 一支笔：在画面上按住拖动，笔就落下去；
 *   顺着朱柿引导笔迹走，在落点上停一停（含住），墨才落得实 —— 一扫而过不算。
 */
(function (root) {
  'use strict';
  var G = root.SC307, R = root.SC307R, A = root.SC307A;
  var W = G.W, H = G.H;
  var KEY = 'sc307.save.v1';

  var cv, ctx, stage, el = {};
  var st = null, raf = 0, last = 0, running = false;
  var save = { best: {}, unlock: 1, mute: false };
  var aiHook = null, autoFn = null;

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
    ctx.setTransform(bw / W, 0, 0, bw / W, 0, 0);
  }

  // ── 笔（指针拖拽）─────────────────────────────────────────────────
  function toLogical(e) {
    var r = cv.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width * W;
    var y = (e.clientY - r.top) / r.height * H;
    return { x: clamp(x, 0, W), y: clamp(y, 0, H) };
  }
  function onDown(e) {
    if (aiHook || autoFn) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (x) { }
    A.init();
    var p = toLogical(e); st.brush.x = p.x; st.brush.y = p.y; st.brush.down = true;
  }
  function onMove(e) {
    if (aiHook || autoFn || !st) return;
    var p = toLogical(e); st.brush.x = p.x; st.brush.y = p.y;
  }
  function onUp(e) { if (st) st.brush.down = false; }

  // ── HUD ────────────────────────────────────────────────────────────
  function hud() {
    if (!st) return;
    var done = 0; for (var i = 0; i < st.strokes.length; i++) if (st.strokes[i].done) done++;
    el.lvName.textContent = (st.li + 1) + '· ' + G.LEVELS[st.li].poem;
    el.brTxt.textContent = done + ' / ' + st.strokes.length;
    el.time.textContent = Math.max(0, st.tLeft).toFixed(0) + 's';
    el.score.textContent = G.score(st);
    var q = G.avgQ(st);
    el.inkFill.style.width = (clamp(q, 0, 1) * 100).toFixed(1) + '%';
    el.inkTxt.textContent = Math.round(clamp(q, 0, 1) * 100) + '%';
    var act = G.activeStroke(st);
    var near = act && st.brush.down;
    el.tip.textContent = act
      ? (st.brush.down ? '停一停，把这一笔落稳' : '按住，顺着朱柿的笔迹慢慢描')
      : '帖已临完';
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
    el.rTitle.textContent = st.win ? '帖临完了' : '墨干了';
    el.rSub.textContent = st.win
      ? '你把每一笔都落稳了，帖底浮出一句诗。'
      : '还有 ' + (st.strokes.length - st.strokes.filter(function (s) { return s.done; }).length) + ' 笔没临实 —— 再来一趟。';
    el.rStars.textContent = '★★★'.slice(0, star) + '☆☆☆'.slice(0, 3 - star);
    var done = st.strokes.filter(function (s) { return s.done; }).length;
    var tb = st.win ? Math.round(500 * clamp(st.tLeft / st.lv.tmax, 0, 1)) : 0;
    el.rRows.innerHTML = [
      row('临实的笔', done + ' / ' + st.strokes.length),
      row('墨色', Math.round(G.avgQ(st) * 100) + '%'),
      row('余时奖', st.win ? '+' + tb : '—'),
      row('合计', '<b>' + sc + '</b>'),
      row('下一档', star >= 3 ? '已是三星' : (th[star] + ' 分 → ' + (star + 1) + '★'))
    ].join('');
    el.rPoemFull.textContent = st.lv.poem;
    el.result.classList.add('show');
    if (st.win) A.win(st.strokes.map(function (s) { return s.si; })); else A.lose();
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
        '<b>' + (i + 1) + '</b><span>' + G.LEVELS[i].poem + '</span>' +
        '<em>' + (lk ? (b ? b + ' 分' : '未临') : '未解锁') + '</em>' +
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

  function startLevel(li) {
    st = G.start(li, ((Date.now() % 100000) / 7 | 0) + 1);
    if (!st) st = G.start(li, 1);
    R.resetFx();
    el.result.classList.remove('show');
    el.menu.classList.remove('show');
    running = true; last = 0;
    if (!raf) raf = requestAnimationFrame(frame);
    hud();
  }
  function restart() { if (!st) return; startLevel(st.li); }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!st) return;
    if (!last) last = ts;
    var dt = (ts - last) / 1000; last = ts;
    if (!(dt > 0)) dt = 1 / 60;
    if (dt > 0.05) dt = 0.05;

    if (aiHook) aiHook(st, dt);
    if (autoFn) autoFn(st, dt);

    if (running) {
      var before = st.events.length;
      G.update(st, dt);
      if (st.events.length !== before) {
        for (var i = 0; i < st.events.length; i++) {
          if (st.events[i].k === 'stroke') A.stroke(st.doneCount - 1);
        }
      }
      R.consume(st);
      A.scratch(st.brush.spd, st.brush.down);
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
      lvName: $('lvName'), brTxt: $('brTxt'), time: $('time'), score: $('score'),
      inkFill: $('inkFill'), inkTxt: $('inkTxt'), tip: $('tip'), result: $('result'), rTitle: $('rTitle'),
      rSub: $('rSub'), rStars: $('rStars'), rRows: $('rRows'), rPoemFull: $('rPoemFull'),
      levels: $('levels'), menu: $('menu'), mute: $('bMute')
    };
    load();
    A.setMuted(save.mute);
    el.mute.textContent = save.mute ? '♪ 关' : '♪ 开';
    el.mute.classList.toggle('off', save.mute);

    fit();
    root.addEventListener('resize', fit);
    root.addEventListener('orientationchange', function () { setTimeout(fit, 160); });

    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    $('bRestart').addEventListener('click', function () { A.ui(); restart(); });
    $('bMenu').addEventListener('click', function () { A.ui(); running = false; renderLevels(); el.menu.classList.add('show'); });
    $('bMute').addEventListener('click', function () { A.init(); toggleMute(); });
    $('bAgain').addEventListener('click', function () { A.ui(); restart(); });
    $('bNext').addEventListener('click', function () { A.ui(); var n = Math.min(G.LEVELS.length - 1, st.li + 1); startLevel(n); });
    $('bClose').addEventListener('click', function () { A.ui(); el.menu.classList.remove('show'); if (st) running = !st.over; });
    $('bPlay').addEventListener('click', function () { A.init(); el.menu.classList.remove('show'); startLevel(0); });

    renderLevels();
    el.menu.classList.add('show');
    st = G.start(0, 1);
    raf = requestAnimationFrame(frame);
  }

  root.SC307U = {
    boot: boot,
    start: function (li) { startLevel(li); },
    restart: restart,
    setAI: function (fn) { aiHook = fn; },
    setAuto: function (fn) { autoFn = fn; },
    state: function () { return st; },
    save: function () { return save; },
    G: G
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
