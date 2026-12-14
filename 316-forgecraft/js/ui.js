/* ui.js — DOM 胶水层：输入 / 主循环 / 选关 / 存档 / 结算 / 探针钩子 */
(function () {
  'use strict';
  var G = window.SC316_GAME, A = window.SC316_AUDIO, R = window.SC316_RENDER;
  var SAVE = 'sc316v1';
  var st = null, auto = null, lastAuto = 0, resultShown = false;

  var cv = document.getElementById('cv');
  var elScore = document.getElementById('score');
  var elTarget = document.getElementById('target');
  var elBest = document.getElementById('best');
  var elFuel = document.getElementById('fuelBar');
  var elLvl = document.getElementById('lvlName');
  var elToast = document.getElementById('toast');
  var overlay = document.getElementById('overlay');
  var panel = document.getElementById('panel');
  var bMute = document.getElementById('bMute');
  var bRestart = document.getElementById('bRestart');
  var bLevels = document.getElementById('bLevels');
  var bMine = document.getElementById('bMine');
  var bFinish = document.getElementById('bFinish');

  function load() {
    try { return JSON.parse(localStorage.getItem(SAVE)) || { best: {}, unlocked: 1 }; }
    catch (e) { return { best: {}, unlocked: 1 }; }
  }
  function save(p) { try { localStorage.setItem(SAVE, JSON.stringify(p)); } catch (e) {} }
  var prog = load();

  var WHY = {
    nofuel: '燃料耗尽，点「交差」结算', full: '台面已满，先合成或交货',
    tier: '阶级不同，只能合成同阶', maxtier: '已是最高阶', forge: '炉台不能放料',
    empty: '那里没有矿料', over: '本关已结束', args: '选择无效'
  };
  function toast(m) {
    elToast.textContent = m; elToast.classList.remove('hidden');
    elToast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { elToast.classList.remove('show'); }, 1300);
  }

  function start(level) {
    st = G.createState(level, { seed: (Date.now() & 0x7fffffff) });
    R.setLevel(st);
    auto = null; resultShown = false;
    updateHud();
    hideOverlay();
  }

  function updateHud() {
    if (!st) return;
    elScore.textContent = st.score;
    elTarget.textContent = st.target;
    elLvl.textContent = '第 ' + (st.level + 1) + ' 关 · 佣金目标 ' + st.target;
    elBest.textContent = prog.best[st.level] || 0;
    var seg = Math.max(6, Math.min(40, st.fuelMax));
    var onN = Math.round(st.fuel / st.fuelMax * seg);
    if (onN < 0) onN = 0; if (onN > seg) onN = seg;
    var html = '';
    for (var i = 0; i < seg; i++) html += '<span class="seg' + (i < onN ? ' on' : '') + '"></span>';
    elFuel.innerHTML = html;
  }

  function tierColor(t) {
    var c = (R.TIER && R.TIER[t]) ? R.TIER[t].c : '#e9b949';
    return c;
  }

  // —— 输入 ——
  function handleCell(idx) {
    if (idx === st.forge) {
      if (st.sel >= 0) doDeliver(st.sel);
      else toast('先点选矿料，再点炉台交货');
      return;
    }
    var it = st.grid[idx];
    if (st.sel < 0) {
      if (it && !it.forge) { st.sel = idx; }
      else toast('台面空空，先「挖矿」');
      return;
    }
    if (st.sel === idx) { st.sel = -1; return; }
    var sel = st.grid[st.sel];
    if (!it || it.forge) { if (!it) st.sel = -1; return; }
    if (sel.tier === it.tier) doMerge(st.sel, idx);
    else { st.sel = idx; toast('阶级不同，先合成同阶'); }
  }

  function doMerge(a, b) {
    var r = G.merge(st, a, b);
    if (!r.ok) { toast(WHY[r.why] || '不能合成'); A.deny(); return; }
    R.popCell(b); A.merge(r.tier);
    st.sel = -1; updateHud();
  }
  function doDeliver(i) {
    var t = st.grid[i] ? st.grid[i].tier : 0;
    var r = G.deliver(st, i);
    if (!r.ok) { toast(WHY[r.why] || '不能交货'); A.deny(); return; }
    var c = R.cellCenter(i);
    R.burst(c.x, c.y, '+' + r.value, tierColor(t));
    A.deliver(r.tier); st.sel = -1; updateHud();
  }

  cv.addEventListener('pointerdown', function (e) {
    A.init();
    if (!st || st.over) return;
    var rect = cv.getBoundingClientRect();
    var px = e.clientX - rect.left, py = e.clientY - rect.top;
    var idx = R.cellAt(px, py);
    if (idx < 0) return;
    handleCell(idx);
  });

  bMine.addEventListener('click', function () {
    A.init(); if (!st || st.over) return;
    var r = G.mine(st);
    if (!r.ok) { toast(WHY[r.why] || '不能挖矿'); A.deny(); return; }
    A.mine(); st.sel = -1; updateHud();
  });
  bFinish.addEventListener('click', function () {
    A.init(); if (!st || st.over) return;
    G.finish(st); A.finish(st.win); showResult();
  });
  bRestart.addEventListener('click', function () { if (st) start(st.level); });
  bMute.addEventListener('click', function () {
    A.init(); var m = A.toggle();
    bMute.setAttribute('aria-pressed', m ? 'true' : 'false');
    bMute.textContent = m ? '🔇' : '♪';
  });
  bLevels.addEventListener('click', showLevels);

  // —— 结算 ——
  function showResult() {
    if (!st) return;
    resultShown = true;
    var isBest = false;
    if (st.score > (prog.best[st.level] || 0)) { prog.best[st.level] = st.score; isBest = true; }
    if (st.win && prog.unlocked < st.level + 2) prog.unlocked = st.level + 2;
    if (prog.unlocked > 8) prog.unlocked = 8;
    save(prog); updateHud();

    var starHtml = '';
    for (var i = 0; i < 3; i++) starHtml += '<span class="' + (i < st.stars ? 'on' : 'off') + '">★</span>';
    var hasNext = st.win && st.level + 1 < 8;
    panel.innerHTML =
      '<h2>' + (st.win ? '交货完成！' : '燃料用尽') + '</h2>' +
      '<div class="stars">' + starHtml + '</div>' +
      '<div class="big">' + st.score + '</div>' +
      '<p>佣金目标 ' + st.target + (isBest ? ' · <b style="color:#e9b949">新纪录！</b>' : '') + '</p>' +
      (st.win ? '' : '<p>差 ' + (st.target - st.score) + ' 佣金达标，多合成几阶再交。</p>') +
      '<div class="row">' +
      (hasNext ? '<button id="bBext">下一关 →</button>' : '') +
      '<button class="ghost" id="bRe">重玩</button>' +
      '<button class="ghost" id="bLv">选关</button>' +
      '</div>';
    overlay.classList.remove('hidden');
    var bBext = document.getElementById('bBext');
    if (bBext) bBext.onclick = function () { start(st.level + 1); };
    document.getElementById('bRe').onclick = function () { start(st.level); };
    document.getElementById('bLv').onclick = showLevels;
  }

  function showLevels() {
    var html = '<h2>选关</h2><p>已解锁 ' + Math.min(prog.unlocked, 8) + ' / 8 关</p><div class="lv-grid">';
    for (var i = 0; i < 8; i++) {
      var locked = i >= prog.unlocked;
      var s = prog.best[i] ? starStr(progBestStars(i)) : '';
      html += '<div class="lv' + (locked ? ' locked' : '') + '" data-lv="' + i + '">' +
        '<div class="n">' + (i + 1) + '</div><div class="s">' + (locked ? '' : (prog.best[i] ? prog.best[i] : '')) + '</div></div>';
    }
    html += '</div><div class="row"><button class="ghost" id="bClose">返回</button></div>';
    panel.innerHTML = html;
    overlay.classList.remove('hidden');
    Array.prototype.forEach.call(panel.querySelectorAll('.lv:not(.locked)'), function (el) {
      el.onclick = function () { start(parseInt(el.getAttribute('data-lv'), 10)); };
    });
    document.getElementById('bClose').onclick = function () {
      if (st && !st.over) hideOverlay(); else showIntro();
    };
  }
  function progBestStars(i) {
    var b = prog.best[i] || 0;
    var L = G.LEVELS[i];
    return b >= L.target3 ? 3 : b >= L.target2 ? 2 : b >= L.target ? 1 : 0;
  }
  function starStr(n) { var s = ''; for (var i = 0; i < 3; i++) s += i < n ? '★' : '☆'; return s; }

  function showIntro() {
    panel.innerHTML =
      '<h2>匠坊 · 一炉百器</h2>' +
      '<p>你是村口的铁匠。挖矿得<b>生矿</b>，把<b>同阶</b>矿料合成更高阶（铜→银→金→…），' +
      '再点<b>炉台</b>交货换佣金。</p>' +
      '<p>合成越深，一炉越值钱；但<b>燃料</b>与<b>台面</b>都有限——' +
      '这是一门「何时收手、何时再炼」的手艺。</p>' +
      '<p>达到<b>佣金目标</b>即过关，按超出多少评 1–3 星。</p>' +
      '<div class="row"><button id="bGo">开工 →</button>' +
      '<button class="ghost" id="bLv2">选关</button></div>';
    overlay.classList.remove('hidden');
    document.getElementById('bGo').onclick = function () { start(0); };
    document.getElementById('bLv2').onclick = showLevels;
  }

  function hideOverlay() { overlay.classList.add('hidden'); }

  // —— 主循环 ——
  function frame(now) {
    if (auto && st && !st.over) {
      if (now - lastAuto > 110) { auto(st); lastAuto = now; updateHud(); }
      if (st.over && !resultShown) showResult();
    }
    R.draw(now);
    requestAnimationFrame(frame);
  }

  // —— 探针 / 自动化钩子 ——
  window.SC316 = {
    get state() { return st; },
    GAME: G,
    start: start,
    mine: function () { return G.mine(st); },
    mergeAt: function (a, b) { return G.merge(st, a, b); },
    deliverAt: function (i) { return G.deliver(st, i); },
    finish: function () { if (st && !st.over) { G.finish(st); showResult(); } return st; },
    setAuto: function (fn) { auto = fn; lastAuto = 0; resultShown = false; },
    isOver: function () { return st && st.over; },
    runKind: function (kind, level, seed) {
      start(level || 0);
      if (seed != null) { st = G.createState(level || 0, { seed: seed }); R.setLevel(st); }
      G.runAI(st, kind, 4000); showResult(); return st;
    }
  };

  // boot
  R.setup(cv);
  function doResize() { R.resize(); }
  window.addEventListener('resize', doResize);
  doResize();
  if (A.isMuted()) { bMute.setAttribute('aria-pressed', 'true'); bMute.textContent = '🔇'; }
  // 首屏：有进度则从第一关开始并弹规则；否则简介
  showIntro();
  requestAnimationFrame(frame);
})();
