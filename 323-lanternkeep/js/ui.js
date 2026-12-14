// ui.js — 《守巷》主控制器（状态机 / 输入 / HUD / 存档 / 自动演示）
(function (global) {
  'use strict';
  var SC = global.SC323, R = global.SCRender323, AU = global.SCAudio323;
  var COLS = SC.COLS, ROWS = SC.ROWS, CS = SC.CS, TIER = SC.TIER, MAXTIER = SC.MAXTIER;

  var cv, ctx, app, hud, stageWrap, stage, hint, menu, over, levelGrid;
  var hLevel, hOil, hScore, hCombo, hWave, hLeak, hBest;
  var overTitle, overStars, overScore, overDetail, bNext;
  var st = null, view = { sel: null, t: 0, portrait: false };
  var mode = 'menu';
  var sc = 1, orientation = 'land';
  var autoFn = null, autoAcc = 0;
  var lastT = 0;
  var SAVE_KEY = 'sc323v1';
  var save = loadSave();

  function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || { best: {} }; } catch (e) { return { best: {} }; } }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

  function setSc() {
    // 竖屏（手机）把棋盘旋转 90° 竖放，填满屏幕，触点更大
    var portrait = window.innerHeight > window.innerWidth * 1.08;
    orientation = portrait ? 'port' : 'land';
    view.portrait = portrait;
    var bw = COLS * CS, bh = ROWS * CS; // 832 x 448
    var availW = Math.min(window.innerWidth * 0.96, 880);
    var availH = window.innerHeight * 0.80;
    sc = portrait ? Math.min(availW / bh, availH / bw) : Math.min(availW / bw, availH / bh);
    sc = Math.max(0.2, Math.min(sc, 1.5));
    document.documentElement.style.setProperty('--sc', sc);
    stage.style.transformOrigin = '0 0';
    if (portrait) {
      stage.style.transform = 'translate(' + (bh * sc) + 'px,0) rotate(90deg) scale(' + sc + ')';
      stageWrap.style.width = (bh * sc) + 'px';
      stageWrap.style.height = (bw * sc) + 'px';
    } else {
      stage.style.transform = 'scale(' + sc + ')';
      stageWrap.style.width = (bw * sc) + 'px';
      stageWrap.style.height = (bh * sc) + 'px';
    }
  }

  function toLogical(ev) {
    var rect = cv.getBoundingClientRect();
    var sx = ev.clientX - rect.left, sy = ev.clientY - rect.top;
    var ex, ey;
    if (orientation === 'port') { ex = sy / sc; ey = (ROWS * CS) - sx / sc; }
    else { ex = sx / sc; ey = sy / sc; }
    ex = Math.max(0, Math.min(COLS * CS - 1, ex));
    ey = Math.max(0, Math.min(ROWS * CS - 1, ey));
    return { x: ex, y: ey, cx: Math.floor(ex / CS), cy: Math.floor(ey / CS) };
  }

  // 触点就近吸附：点到不可建的地方，自动找最近的可行格（手机友好）
  function resolveCell(ex, ey) {
    var cx = Math.floor(ex / CS), cy = Math.floor(ey / CS);
    if (cellBuildable(cx, cy)) return { cx: cx, cy: cy };
    var best = null, bd = (1.7 * CS) * (1.7 * CS);
    for (var i = 0; i < st.cells.length; i++) {
      var c = st.cells[i];
      var d = (c.x * CS - ex) * (c.x * CS - ex) + (c.y * CS - ey) * (c.y * CS - ey);
      if (d < bd) { bd = d; best = c; }
    }
    return best ? { cx: best.cx, cy: best.cy } : null;
  }

  function cellBuildable(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return false;
    return !!st.cellMap[cx + ',' + cy];
  }

  function onMove(ev) {
    if (mode !== 'play') { view.sel = null; return; }
    var p = toLogical(ev);
    var c = resolveCell(p.x, p.y); // 就近吸附到最近可建格
    if (c) view.sel = { cx: c.cx, cy: c.cy, x: c.cx + 0.5, y: c.cy + 0.5 };
    else view.sel = null;
    updateHint();
  }

  function onTap(ev) {
    if (mode !== 'play') return;
    AU.init();
    var p = toLogical(ev);
    var c = resolveCell(p.x, p.y); // 就近吸附，移动端点不准也好用
    if (!c) return;
    var cx = c.cx, cy = c.cy;
    var tw = SC.towerAt(st, cx, cy);
    if (tw) {
      if (tw.tier < MAXTIER) {
        if (SC.tryUpgrade(st, cx, cy)) { AU.upgrade(tw.tier); }
      }
    } else {
      if (SC.tryBuild(st, cx, cy)) { AU.build(); }
    }
    view.sel = { cx: cx, cy: cy, x: cx + 0.5, y: cy + 0.5 };
    updateHint();
    updateHud();
  }

  function updateHint() {
    if (mode !== 'play' || !view.sel) { hint.textContent = '点格子布灯 · 点已有灯升阶（合成更亮的灯）'; return; }
    var sel = view.sel, tw = SC.towerAt(st, sel.cx, sel.cy);
    if (tw) {
      if (tw.tier < MAXTIER) hint.textContent = TIER[tw.tier].name + ' → ' + TIER[tw.tier + 1].name + '（合成，耗灯油 ' + TIER[tw.tier + 1].inc + '）';
      else hint.textContent = TIER[tw.tier].name + '（已满阶）';
    } else {
      hint.textContent = '在此布一灯（耗灯油 ' + TIER[1].inc + '）';
    }
  }

  function updateHud() {
    if (!st) return;
    hLevel.textContent = '第 ' + (st.level + 1) + ' 巷';
    hOil.textContent = '灯油 ' + Math.round(st.oil);
    hScore.textContent = '分数 ' + Math.round(st.score);
    hCombo.textContent = st.combo >= 2 ? ('连击 ×' + st.combo) : '';
    hWave.textContent = '暗影 ' + st.killed + '/' + st.total;
    hLeak.textContent = '漏过 ' + st.leaked;
    var b = save.best[st.level];
    hBest.textContent = b ? ('最佳 ' + b.score + ' ' + '★'.repeat(b.stars)) : '';
  }

  function loop(ts) {
    if (!lastT) lastT = ts;
    var dt = Math.min(0.05, (ts - lastT) / 1000); lastT = ts;
    if (mode === 'play' && st) {
      SC.update(st, dt);
      if (autoFn) { autoAcc -= dt; if (autoAcc <= 0) { autoFn(st); autoAcc = 0.35; } }
      view.t += dt;
      R.draw(ctx, st, view);
      updateHud();
      if (st.over) finishLevel();
    }
    requestAnimationFrame(loop);
  }

  function startLevel(i) {
    AU.init();
    R.resetBg();
    st = SC.newGame(i, 20260925);
    view = { sel: null, t: 0 };
    autoFn = null; autoAcc = 0; mode = 'play';
    menu.classList.add('hide'); over.classList.add('hide');
    setSc(); updateHud(); updateHint();
  }

  function finishLevel() {
    mode = 'over';
    var stars = SC.starsFor(st.score, st.estMax);
    var b = save.best[st.level];
    if (!b || st.score > b.score) save.best[st.level] = { score: Math.round(st.score), stars: stars };
    else if (stars > b.stars) save.best[st.level].stars = stars;
    persist();
    AU.win();
    overTitle.textContent = '第 ' + (st.level + 1) + ' 巷 · 守住了';
    overStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    overScore.textContent = '本关分数 ' + Math.round(st.score);
    overDetail.textContent = '照亮 ' + st.killed + ' / ' + st.total + ' 暗影 · 漏过 ' + st.leaked + ' · 余灯油 ' + Math.round(st.oil) + ' · 最高连击 ×' + st.maxCombo;
    bNext.style.display = (st.level < 7) ? '' : 'none';
    over.classList.remove('hide');
  }

  // —— 菜单 ——
  function buildMenu() {
    levelGrid.innerHTML = '';
    for (var i = 0; i < 8; i++) {
      (function (i) {
        var b = save.best[i];
        var btn = document.createElement('button');
        btn.className = 'lvl';
        btn.innerHTML = '<span class="n">' + (i + 1) + '</span>' +
          '<span class="t">第 ' + (i + 1) + ' 巷</span>' +
          '<span class="s">' + (b ? ('★'.repeat(b.stars) + '☆'.repeat(3 - b.stars) + '<br>' + b.score) : '未通关') + '</span>';
        btn.onclick = function () { startLevel(i); };
        levelGrid.appendChild(btn);
      })(i);
    }
  }

  function toMenu() { mode = 'menu'; buildMenu(); menu.classList.remove('hide'); over.classList.add('hide'); }

  // —— 暴露给探针 ——
  global.SC323UI = {
    isReady: function () { return !!cv; },
    start: function (i) { startLevel(i); },
    setAuto: function (fn) { autoFn = (typeof fn === 'function') ? fn : (fn ? SC.aiStrong : null); autoAcc = 0; },
    getState: function () { if (!st) return null; return { score: Math.round(st.score), over: st.over, win: st.win, killed: st.killed, leaked: st.leaked, oil: Math.round(st.oil), towers: st.towers.length, level: st.level, combo: st.combo, spawned: st.spawned, total: st.total, enemies: st.enemies.length }; },
    buildAt: function (cx, cy) { return SC.tryBuild(st, cx, cy); },
    upgradeAt: function (cx, cy) { return SC.tryUpgrade(st, cx, cy); },
    restart: function () { if (st) startLevel(st.level); },
    toMenu: toMenu
  };

  function init() {
    cv = document.getElementById('cv'); ctx = cv.getContext('2d');
    app = document.getElementById('app');
    hud = document.getElementById('hud');
    stageWrap = document.getElementById('stageWrap'); stage = document.getElementById('stage');
    hint = document.getElementById('hint'); menu = document.getElementById('menu'); over = document.getElementById('over');
    levelGrid = document.getElementById('levelGrid');
    hLevel = document.getElementById('hLevel'); hOil = document.getElementById('hOil'); hScore = document.getElementById('hScore');
    hCombo = document.getElementById('hCombo'); hWave = document.getElementById('hWave'); hLeak = document.getElementById('hLeak'); hBest = document.getElementById('hBest');
    overTitle = document.getElementById('overTitle'); overStars = document.getElementById('overStars'); overScore = document.getElementById('overScore');
    overDetail = document.getElementById('overDetail'); bNext = document.getElementById('bNext');
    var W = COLS * CS, H = ROWS * CS;
    var dpr = Math.min(global.devicePixelRatio || 1, 2.6);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    document.getElementById('bMenu').onclick = toMenu;
    document.getElementById('bRestart').onclick = function () { if (st) startLevel(st.level); };
    document.getElementById('bDemo').onclick = function () { autoFn = autoFn ? null : SC.aiStrong; autoAcc = 0; };
    var bMute = document.getElementById('bMute');
    AU.setMuted(!!save.muted); bMute.setAttribute('aria-pressed', save.muted ? 'true' : 'false'); bMute.textContent = save.muted ? '🔇' : '🔊';
    bMute.onclick = function () { save.muted = !save.muted; AU.setMuted(save.muted); bMute.setAttribute('aria-pressed', save.muted ? 'true' : 'false'); bMute.textContent = save.muted ? '🔇' : '🔊'; persist(); };

    document.getElementById('bReplay').onclick = function () { startLevel(st.level); };
    document.getElementById('bNext').onclick = function () { startLevel(Math.min(7, st.level + 1)); };
    document.getElementById('bOverMenu').onclick = toMenu;

    // 指针事件（桌面 + 移动统一）
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerdown', function (e) { onTap(e); });
    cv.addEventListener('pointerleave', function () { view.sel = null; updateHint(); });

    window.addEventListener('resize', setSc);
    setSc(); buildMenu(); menu.classList.remove('hide');
    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
