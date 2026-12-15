/**
 * main.js — 《踏汐·跃 · Tidal Leap》应用主控
 * ------------------------------------------------------------------
 * 串联 config / run / render / save / audio / ui / achievements。
 * 输入纪律：按住蓄力（计时毫秒）→ 松开按 distanceForHold 换算距离起跳。
 * ?auto=1 进自动演示（供截图/冒烟），并给 html.autoshot 藏 overlay。
 */
(function (root) {
  'use strict';
  var NS = root.TidalLeap;
  var C = NS.Config, Save = NS.Save, Audio = NS.Audio, Ach = NS.Achievements;
  var doc = root.document;

  var curMode = Save.mode() === C.MODES.ADVENTURE ? C.MODES.ADVENTURE : C.MODES.EASY;
  var curSkin = C.skinById(Save.skin());
  var run = new NS.Run({ seed: (Date.now() >>> 0), mode: curMode, dex: Save.dex() });
  var renderer, ui;
  var chargeStart = 0, charging = false, chargeMs = 0;
  var best = Save.best();
  var ach = Save.ach();
  var totalPerfect = 0;
  var auto = false, autoT = 0, lastTs = 0;
  var settled = false;   // 本局是否已结算（防 fail 重复触发）

  function el(id) { return doc.getElementById(id); }

  function boot() {
    renderer = new NS.Renderer(el('cv'), run);
    renderer.setSkin(curSkin);
    ui = new NS.UI(doc);
    Audio.setMuted(Save.muted());
    ui.setMute(Save.muted());
    ui.applySkin(curSkin);
    ui.setMode(curMode);
    bindEvents();
    ui.show('menu');
    if (root.location && root.location.search.indexOf('auto=1') >= 0) {
      doc.documentElement.classList.add('autoshot');
      auto = true;
      startRun();
    }
    root.requestAnimationFrame(frame);
  }

  function startRun() {
    run = new NS.Run({ seed: (Date.now() >>> 0), mode: curMode, dex: {} });
    // 继承存档图鉴（用于显示哪些已收录）
    var savedDex = Save.dex();
    for (var k in savedDex) if (savedDex[k]) run.dex[k] = true;
    renderer.run = run;
    charging = false; chargeMs = 0; settled = false;
    Audio.startBGM();
    ui.show('play');
    ui.updateHUD(run, best);
    if (!Save.onboarded() && !auto) {
      ui.showOnboard();
      Save.setOnboarded(true);
    }
    autoT = 0.7;
  }

  function finishRun() {
    if (settled) return;
    settled = true;
    Audio.stopCharge();
    Audio.stopBGM();
    var merged = Save.mergeDex(run.dex);
    var isNew = run.maxGen > best;
    if (isNew) { best = run.maxGen; Save.setBest(best); }
    var unlocked = Ach.evaluate(ach, {
      maxGen: run.maxGen, maxCombo: run.maxCombo,
      totalPerfect: totalPerfect, dexTotal: merged.total
    });
    Save.setAch(ach);
    if (unlocked.length) ui.toast('成就解锁 ×' + unlocked.length, 1.8);
    run.finish();
    ui.showOver(run, best, isNew, merged.total);
  }

  // —— 输入：蓄力 ——
  function beginCharge() {
    if (run.state !== 'ready' || ui.current !== 'play' || charging || auto) return;
    charging = true;
    chargeStart = root.performance ? performance.now() : Date.now();
    chargeMs = 0;
    Audio.startCharge();
  }
  function updateCharge(now) {
    if (!charging) return;
    chargeMs = Math.min(C.CHARGE.MAX_HOLD, now - chargeStart);
    Audio.updateCharge(chargeMs / C.CHARGE.MAX_HOLD);
    ui.updateCharge(chargeMs / C.CHARGE.MAX_HOLD, true);
  }
  function releaseCharge() {
    if (!charging) return;
    charging = false;
    updateCharge(root.performance ? performance.now() : Date.now());
    Audio.stopCharge();
    ui.updateCharge(0, false);
    if (run.state === 'ready') {
      run.jump(chargeMs);
      Audio.jump();
    }
    chargeMs = 0;
  }

  function onLand(result) {
    if (result.type === 'miss') { Audio.miss(); return; }
    if (result.type === 'perfect') { totalPerfect++; Audio.perfect(); }
    else Audio.land(run.combo);
    var pos = run.playerPos();
    // 完美落地：靶心金色爆裂 + 提示；普通落地：青色小溅
    renderer.burst(pos.x, pos.y - 6, result.type === 'perfect' ? 22 : 7,
      result.type === 'perfect' ? curSkin.warm : '#6fe3c4');
    if (result.type === 'perfect') ui.toast('靶心！ +' + result.gain, 1.1);
    if (run.newSpecies >= 0) {
      Audio.species();
      ui.toast('图鉴 +1 · ' + C.SPECIES[run.newSpecies][0], 1.6);
      var merged = Save.mergeDex(run.dex);
      if (merged.complete) ui.toast('海洋图鉴 · 全收录！', 2.2);
    }
    var ch = C.CHAPTERS[run.chapter];
    if (ch && run.maxGen === ch.from) { Audio.chapter(); ui.toast(ch.name, 2); }
    if (run.combo >= 2 && run.combo % 5 === 0) ui.toast('连踏 ' + run.combo, 1.0);
  }

  function bindEvents() {
    var cv = el('cv');
    cv.addEventListener('pointerdown', function (e) {
      if (ui.current !== 'play') return;
      e.preventDefault(); beginCharge();
    });
    root.addEventListener('pointerup', releaseCharge);
    cv.addEventListener('pointercancel', function () { charging = false; chargeMs = 0; Audio.stopCharge(); });
    root.addEventListener('keydown', function (e) {
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) beginCharge(); }
      if (e.code === 'Escape' && ui.current === 'play') finishRun();
    });
    root.addEventListener('keyup', function (e) {
      if (e.code === 'Space') { e.preventDefault(); releaseCharge(); }
    });
    root.addEventListener('resize', function () { renderer.resize(); });

    function on(id, fn) { var n = el(id); if (n) n.addEventListener('click', fn); }
    function pickMode(m) {
      curMode = m; Save.setMode(m); ui.setMode(m); Audio.ui();
    }
    on('modeEasy', function () { pickMode(C.MODES.EASY); });
    on('modeAdventure', function () { pickMode(C.MODES.ADVENTURE); });
    on('btnSkin', function () {
      var i = C.SKINS.indexOf(curSkin);
      curSkin = C.SKINS[(i + 1) % C.SKINS.length];
      Save.setSkin(curSkin.id);
      renderer.setSkin(curSkin); ui.applySkin(curSkin); Audio.ui();
    });
    on('btnPlay', function () { Audio.ui(); startRun(); });
    on('btnAgain', function () { Audio.ui(); startRun(); });
    on('btnCodex', function () { Audio.ui(); ui.buildCodex(Save.dex()); ui.show('codex'); });
    on('btnCloseCodex', function () { Audio.ui(); ui.show('play'); });
    on('btnAch', function () { Audio.ui(); ui.buildAch(ach); ui.show('ach'); });
    on('btnCloseAch', function () { Audio.ui(); ui.show('play'); });
    on('btnMenu', function () { Audio.ui(); Audio.stopBGM(); ui.show('menu'); });
    on('btnMenu2', function () { Audio.ui(); ui.show('menu'); });
    on('btnOnboardGo', function () { Audio.ui(); el('onboard').classList.add('hide'); });
    on('btnMute', function () {
      var m = !Save.muted();
      Save.setMuted(m); Audio.setMuted(m); ui.setMute(m);
      if (!m) Audio.ui();
    });
  }

  function frame(ts) {
    var dt = lastTs ? (ts - lastTs) / 1000 : 0;
    lastTs = ts;
    if (ui && ui.current === 'play') {
      updateCharge(ts);
      var prevState = run.state;
      run.update(dt);
      if (prevState === 'air' && run.state !== 'air' && run.lastResult) onLand(run.lastResult);
      // 失败机制：落水演出（fall→fail）结束后自动弹结算（水花音已在落水瞬间播过）
      if (run.state === 'fail' && !settled) finishRun();
      // 自动演示：瞄准下一台中心（考虑漂移台当前位置）
      if (auto && run.state === 'ready') {
        autoT -= dt;
        if (autoT <= 0) {
          var target = run.islands[run.gen + 1];
          if (target) {
            var need = C.CHARGE.holdForDistance(run.islandX(target) - run.currentX());
            run.jump(need);
            autoT = 0.55;
          } else finishRun();
        }
      }
      ui.updateHUD(run, best);
    }
    if (renderer) { renderer.step(dt); renderer.draw(chargeMs, charging); }
    root.requestAnimationFrame(frame);
  }

  // —— 测试钩子 ——
  NS.debug = {
    state: function () {
      return {
        screen: ui ? ui.current : 'boot', state: run.state, gen: run.gen, maxGen: run.maxGen,
        score: run.score, combo: run.combo, maxCombo: run.maxCombo, perfects: run.perfects,
        chapter: run.chapter, t: run.t, chargeMs: chargeMs, charging: charging, best: best,
        mode: curMode, runMode: run.mode, guide: run.guideEnabled(), skin: curSkin.id,
        standX: run.standX, landX: run.landX, settled: settled, bgm: Audio.isBGMOn()
      };
    },
    start: function (mode) { if (mode) { curMode = mode; Save.setMode(mode); } startRun(); },
    setSkin: function (id) {
      curSkin = C.skinById(id); Save.setSkin(curSkin.id);
      if (renderer) renderer.setSkin(curSkin); if (ui) ui.applySkin(curSkin);
      return curSkin.id;
    },
    setMode: function (m) { curMode = m; Save.setMode(m); if (ui) ui.setMode(m); return curMode; },
    finish: function () { finishRun(); },
    charge: function (ms) {
      chargeMs = ms; charging = ms > 0;
      // 同步 chargeStart，使主循环 updateCharge 不会把 chargeMs 覆盖掉（测试可稳定画指引线）
      var now = root.performance ? performance.now() : Date.now();
      chargeStart = now - ms;
    },
    jump: function (ms) { run.jump(ms); },
    tick: function (dt) { run.update(dt || 0.016); },
    predict: function (ms) { return run.predict(ms); },
    islandX: function (i) { return run.islandX(run.islands[i]); },
    islandHalf: function (i) { return run.islandHalf(run.islands[i]); },
    islands: function () { return run.islands.map(function (x) { return { id: x.id, x: x.x, size: x.size, sp: x.sp, drift: !!x.drift, pulse: !!x.pulse }; }); },
    render: function () { renderer.draw(chargeMs, charging); },
    config: C,
    run: function () { return run; }
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
