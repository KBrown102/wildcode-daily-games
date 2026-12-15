/**
 * main.js —— 启动 / 尺寸 / 主循环 / 测试钩子
 */
(function (g) {
  'use strict';
  var EK = g.EK;
  var cv, ctx;
  var W = 0, H = 0, DPR = 1;
  var last = 0;

  function resize() {
    DPR = Math.min(EK.cfg.VIS.dprMax, g.devicePixelRatio || 1);
    W = g.innerWidth || 900;
    H = g.innerHeight || 600;
    cv.width = Math.floor(W * DPR);
    cv.height = Math.floor(H * DPR);
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    EK.render.resize(W, H, DPR);
    /* 玩家在世界坐标系内，夹取交给 run 处理，这里无需按屏幕夹取 */
  }

  function frame(ts) {
    var dt = last ? (ts - last) / 1000 : 0;
    last = ts;
    dt = EK.util.clamp(dt, 0, 0.05);
    var S = EK.run.S;
    if (S) EK.run.update(dt);
    EK.render.draw(ctx, S, (ts || 0) / 1000, dt);
    EK.input.endFrame();
    g.requestAnimationFrame(frame);
  }

  function boot() {
    cv = g.document.getElementById('game');
    ctx = cv.getContext('2d');

    EK.save.use(EK.save.activeSlot ? EK.save.activeSlot() : 0);
    EK.audio.setMute(EK.save.P.settings.mute);
    EK.input.init(cv);
    EK.hud.init();
    EK.ui.init();

    EK.input.bindButton(g.document.getElementById('btnDash'), 'dash');
    EK.input.bindButton(g.document.getElementById('btnUlt'), 'ult');

    var btnPause = g.document.getElementById('btnPause');
    if (btnPause) btnPause.addEventListener('click', function () { EK.ui.openPause(); });

    resize();
    g.addEventListener('resize', resize);

    EK.ui.show('home');

    g.document.addEventListener('visibilitychange', function () {
      if (g.document.hidden) {
        var S = EK.run.S;
        if (S && S.state === 'play') EK.ui.openPause();
      }
    });

    g.document.addEventListener('keydown', function (e) {
      var k = (e.key || '').toLowerCase();
      if (k !== 'escape' && k !== 'p') return;
      var S = EK.run.S;
      if (!S) return;
      if (S.state === 'play') EK.ui.openPause();
      else if (S.state === 'pause') EK.ui.resume();
    });

    g.requestAnimationFrame(frame);
  }

  /* 测试钩子（无头 harness / CDP 断言用） */
  g.__EK374 = {
    get S() { return EK.run.S; },
    start: function (opts) {
      opts = opts || { mode: 'classic', partnerId: 'moss', stageId: 'tide' };
      EK.run.start(opts);
      EK.hud.reset();
      EK.ui.show('battle');
      return EK.run.S;
    },
    update: function (dt) { EK.run.update(dt); },
    draw: function () { EK.render.draw(ctx, EK.run.S, 0, 0.016); },
    choose: function (i) { return EK.run.chooseCard(i); },
    reroll: function () { return EK.run.reroll(); },
    ult: function () { return EK.run.activateUlt(); },
    hurt: function (n) { EK.run.hurtPlayer(EK.run.S, n); },
    spawn: function (id, x, y) { return EK.run.spawnEnemy(id || 'mote', x, y); },
    levelUp: function (n) {
      for (var i = 0; i < (n || 1); i++) EK.run.S.pendingLevels += 1;
      EK.run.openCards();
    },
    ui: EK.ui,
    hud: EK.hud,
    run: EK.run,
    combat: EK.combat,
    loot: EK.loot,
    save: EK.save,
    cfg: EK.cfg,
    data: EK.data,
    input: EK.input,
    audio: EK.audio,
    show: function (n) { EK.ui.show(n); }
  };

  if (g.document.readyState === 'loading') {
    g.document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : this);
