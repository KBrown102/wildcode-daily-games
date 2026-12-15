// app.js — 《拾物 · 一铺光》交互层：渲染 + 指针拖拽 + 提示 + 探针钩子
(function () {
  'use strict';
  var DATA = window.GAMEDATA;
  var GameCore = window.GameCore;
  var Audio = window.GameAudio;
  var core = new GameCore();

  var SAVE_KEY = 'cozyshop.save.v1';

  // —— DOM 引用 ——
  var stage = document.getElementById('stage');
  var palette = document.getElementById('palette');
  var codexGrid = document.getElementById('codexGrid');
  var pcount = document.getElementById('pcount');
  var reveal = document.getElementById('reveal');
  var ending = document.getElementById('ending');

  var TOKEN = 62; // 令牌边长(px)

  // —— 持久化 ——
  function loadSave() {
    try {
      var s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (s && Array.isArray(s.discovered)) {
        s.discovered.forEach(function (id) { if (DATA.byId[id]) core.discovered[id] = true; });
      }
      if (s && typeof s.best === 'number') core.best = s.best;
    } catch (e) {}
  }
  function persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ discovered: Object.keys(core.discovered), best: core.best }));
    } catch (e) {}
  }

  // —— 渲染：图鉴 ——
  function renderCodex() {
    codexGrid.innerHTML = '';
    DATA.elements.forEach(function (e) {
      var cell = document.createElement('div');
      cell.className = 'cx' + (core.isDiscovered(e.id) ? ' known' : '');
      if (e.id === '年') cell.className += ' finale';
      cell.dataset.id = e.id;
      if (core.isDiscovered(e.id)) {
        cell.innerHTML = '<span class="cxg">' + e.id + '</span><span class="cxn">' + e.id + '</span>';
      } else {
        cell.innerHTML = '<span class="cxg q">？</span>';
      }
      codexGrid.appendChild(cell);
    });
  }

  // —— 渲染：素材架（已发现元素，可拖出）——
  function renderPalette() {
    palette.innerHTML = '';
    var ids = DATA.allIds.filter(function (id) { return core.isDiscovered(id); });
    ids.forEach(function (id) {
      var p = document.createElement('div');
      p.className = 'pal';
      p.dataset.id = id;
      p.textContent = id;
      palette.appendChild(p);
    });
  }

  function updateProgress() {
    pcount.textContent = core.discoveredCount();
    document.getElementById('ptotal').textContent = DATA.total;
  }

  // —— 令牌 ——
  function makeToken(id, x, y) {
    var t = document.createElement('div');
    t.className = 'token';
    t.dataset.id = id;
    t.textContent = id;
    t.style.left = x + 'px';
    t.style.top = y + 'px';
    stage.appendChild(t);
    return t;
  }
  function clamp(v, min, max) { return v < min ? min : (v > max ? max : v); }

  // —— 拖拽 ——
  var drag = null;
  function stageRect() { return stage.getBoundingClientRect(); }

  function startDrag(id, fromTokenEl, clientX, clientY) {
    var rect = stageRect();
    var el;
    if (fromTokenEl) {
      el = fromTokenEl;
    } else {
      var x = clamp(clientX - rect.left - TOKEN / 2, 0, rect.width - TOKEN);
      var y = clamp(clientY - rect.top - TOKEN / 2, 0, rect.height - TOKEN);
      el = makeToken(id, x, y);
    }
    drag = { id: id, el: el, fromPalette: !fromTokenEl, offX: 0, offY: 0, moved: false };
    // 计算指针相对令牌左上角偏移
    var er = el.getBoundingClientRect();
    drag.offX = clientX - er.left;
    drag.offY = clientY - er.top;
    el.classList.add('dragging');
    el.style.pointerEvents = 'none'; // 落点时让 elementFromPoint 能穿透到下方令牌
    el.style.zIndex = 50;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function onMove(e) {
    if (!drag) return;
    e.preventDefault();
    var rect = stageRect();
    var x = clamp(e.clientX - rect.left - drag.offX, -TOKEN / 2, rect.width - TOKEN / 2);
    var y = clamp(e.clientY - rect.top - drag.offY, -TOKEN / 2, rect.height - TOKEN / 2);
    drag.el.style.left = x + 'px';
    drag.el.style.top = y + 'px';
    drag.moved = true;
  }

  function onUp(e) {
    if (!drag) return;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    var d = drag; drag = null;
    d.el.classList.remove('dragging');
    d.el.style.zIndex = '';

    // 落点命中检测
    var under = document.elementFromPoint(e.clientX, e.clientY);
    var target = null;
    while (under && under !== stage && under !== document.body) {
      if (under.classList && under.classList.contains('token') && under !== d.el) { target = under; break; }
      under = under.parentNode;
    }

    if (target) {
      var a = d.id, b = target.dataset.id;
      var child = DATA.combine(a, b);
      if (child) {
        var tr = target.getBoundingClientRect();
        var sr = stageRect();
        var cx = tr.left - sr.left, cy = tr.top - sr.top;
        d.el.remove();
        target.remove();
        var ct = makeToken(child, cx, cy);
        var res = core.applyCombine(a, b);
        if (res.isNew) onNewDiscovery(child, ct);
        else ct.classList.add('known-token');
        refreshUI();
        if (core.isWin()) showEnding();
        return;
      } else {
        // 无反应：轻柔分开，不惩罚
        Audio.nope();
        settle(d.el);
        return;
      }
    }

    // 没落在令牌上
    if (d.fromPalette) {
      var r2 = stageRect();
      if (e.clientY < r2.top || e.clientY > r2.bottom || e.clientX < r2.left || e.clientX > r2.right) {
        d.el.remove(); // 拖回架子外 = 取消生成
        return;
      }
    }
    settle(d.el);
  }

  function settle(el) {
    var rect = stageRect();
    var x = parseFloat(el.style.left), y = parseFloat(el.style.top);
    el.style.left = clamp(x, 0, rect.width - TOKEN) + 'px';
    el.style.top = clamp(y, 0, rect.height - TOKEN) + 'px';
    el.style.pointerEvents = '';
  }

  // —— 新发现 ——
  function onNewDiscovery(id, tokenEl) {
    tokenEl.classList.add('fresh');
    setTimeout(function () { if (tokenEl) tokenEl.classList.remove('fresh'); }, 1100);
    var e = DATA.byId[id];
    showReveal(e);
    Audio.discover(core.discoveredCount());
    // 若此物是「年」则单独高亮图鉴终格
  }

  function showReveal(e) {
    reveal.innerHTML = '<div class="rv-card' + (e.id === '年' ? ' finale' : '') + '">' +
      '<div class="rv-g">' + e.id + '</div>' +
      '<div class="rv-n">新物候 · ' + e.id + '</div>' +
      '<div class="rv-l">' + e.line + '</div></div>';
    reveal.classList.add('show');
    clearTimeout(showReveal._t);
    showReveal._t = setTimeout(function () { reveal.classList.remove('show'); }, 2600);
  }

  // —— 提示（试菜 / 充电宝：安全垫）——
  function giveHint() {
    // 找一个未发现的子，其双亲都已发现
    var cand = null;
    for (var i = 0; i < DATA.recipes.length; i++) {
      var r = DATA.recipes[i];
      if (!core.isDiscovered(r[2]) && core.isDiscovered(r[0]) && core.isDiscovered(r[1])) { cand = r; break; }
    }
    if (!cand) { showReveal({ id: '？', line: '图鉴已经齐了，这一年你拼得很稳。' }); return; }
    // 脉冲素材架中两个亲本
    Array.prototype.forEach.call(palette.children, function (p) {
      if (p.dataset.id === cand[0] || p.dataset.id === cand[1]) {
        p.classList.add('hint');
        setTimeout(function () { p.classList.remove('hint'); }, 2400);
      }
    });
    showReveal({ id: '？', line: '试试把「' + cand[0] + '」和「' + cand[1] + '」凑到一起？' });
  }

  // —— 通关 ——
  function showEnding() {
    Audio.win();
    var best = core.best == null ? core.combineCount : core.best;
    ending.innerHTML = '<div class="end-card">' +
      '<div class="end-g">年</div>' +
      '<div class="end-l">' + DATA.byId['年'].line + '</div>' +
      '<div class="end-s">本次用 ' + core.combineCount + ' 次合成集齐 · 历史最少 ' + best + ' 次</div>' +
      '<div class="end-btns"><button id="endAgain">再拼一次</button><button id="endKeep">继续把玩</button></div>' +
      '</div>';
    ending.classList.add('show');
    document.getElementById('endAgain').onclick = function () { resetProgress(); ending.classList.remove('show'); };
    document.getElementById('endKeep').onclick = function () { ending.classList.remove('show'); };
  }

  // —— UI 刷新 ——
  function refreshUI() {
    renderCodex();
    renderPalette();
    updateProgress();
    persist();
  }

  // —— 重置 / 清台 ——
  function clearBoard() {
    Array.prototype.forEach.call(stage.querySelectorAll('.token'), function (t) { t.remove(); });
  }
  function resetProgress() {
    core.resetProgress();
    clearBoard();
    refreshUI();
  }

  // —— 静音 ——
  function syncMute() {
    var b = document.getElementById('btnMute');
    b.textContent = Audio.isMuted() ? '🔇' : '♪';
    b.setAttribute('aria-pressed', Audio.isMuted() ? 'true' : 'false');
  }

  // —— 事件绑定 ——
  palette.addEventListener('pointerdown', function (e) {
    var p = e.target.closest('.pal'); if (!p) return;
    e.preventDefault();
    if (Audio.ctx()) { try { Audio.ctx().resume(); } catch (x) {} }
    startDrag(p.dataset.id, null, e.clientX, e.clientY);
  });
  stage.addEventListener('pointerdown', function (e) {
    var t = e.target.closest('.token'); if (!t) return;
    e.preventDefault();
    startDrag(t.dataset.id, t, e.clientX, e.clientY);
  });
  document.getElementById('btnHint').onclick = giveHint;
  document.getElementById('btnClear').onclick = clearBoard;
  document.getElementById('btnReset').onclick = function () {
    if (confirm('重拼会清空已集物候，从头再凑一遍？')) resetProgress();
  };
  document.getElementById('btnMute').onclick = function () { Audio.setMuted(!Audio.isMuted()); syncMute(); };

  // —— 启动 ——
  loadSave();
  renderCodex();
  renderPalette();
  updateProgress();
  syncMute();

  // —— 探针钩子（浏览器冒烟用）——
  window.__COZY = {
    ready: true,
    state: function () {
      return { discovered: core.discoveredCount(), total: DATA.total, win: core.isWin(), combineCount: core.combineCount, best: core.best };
    },
    // 程序化合成（不走令牌），用于自动化冒烟
    combine: function (a, b) {
      var child = DATA.combine(a, b);
      if (!child) return { child: null, isNew: false, win: core.isWin() };
      var res = core.applyCombine(a, b);
      refreshUI();
      if (core.isWin()) showEnding();
      return { child: res.child, isNew: res.isNew, win: core.isWin() };
    },
    discoverAll: function () {
      DATA.recipes.forEach(function (r) { window.__COZY.combine(r[0], r[1]); });
      return core.discoveredCount();
    },
    solveAll: function () { var n = core.solveAll(); refreshUI(); if (core.isWin()) showEnding(); return n; },
    reset: function () { resetProgress(); },
    hint: function () { return giveHint(); }
  };
})();
