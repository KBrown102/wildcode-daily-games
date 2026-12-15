/*
 * 340-marblestar · 主入口
 * 装配 game/render/audio/ui，跑 RAF 主循环；处理指针瞄准（拖拽发射）+ 事件分发 + 控制器。
 */
(function () {
  "use strict";

  var Game = window.Game, Render = window.Render, Audio2 = window.Audio2, UI = window.UI;
  var canvas = document.getElementById("game");
  var render = new Render(canvas);
  var audio = new Audio2();
  var game = new Game();

  var MAXDRAG = 240;          // 拖拽满力距离（逻辑像素）
  var aim = { active: false, angle: -Math.PI / 2, power: 0, preview: null };
  var ended = false;

  var ui = new UI({
    onRestart: function () { game.reset(); ended = false; ui.hide(); ui.flashHint("拖拽瞄准，松手发射"); },
    onNext: function () { game.next(); ended = false; ui.hide(); ui.flashHint("拖拽瞄准，松手发射"); },
    onOpenSelect: function () { ui.showSelect(game); },
    onCloseSelect: function () { ui.hide(); },
    onPick: function (i) { game.loadLevel(i); ended = false; ui.hide(); ui.flashHint("拖拽瞄准，松手发射"); },
    onToggleMute: function () { audio.resume(); ui.setMute(audio.toggle()); }
  });
  ui.setMute(audio.muted);

  function computeAim(lx, ly) {
    var L = Game.LAUNCHER;
    var dx = lx - L.x, dy = ly - L.y;
    var dist = Math.hypot(dx, dy);
    if (dist < 12) return null;
    var power = Math.min(1, dist / MAXDRAG);
    var angle = Math.atan2(dy, dx);
    return { angle: angle, power: power };
  }

  function updateAim(e) {
    var p = render.toLogical(e.clientX, e.clientY);
    var a = computeAim(p.x, p.y);
    if (a) { aim.angle = a.angle; aim.power = a.power; aim.preview = game.preview(a.angle, a.power); }
    else { aim.preview = null; }
  }

  function onDown(e) {
    audio.resume();
    if (game.status !== "aim") return;
    aim.active = true;
    updateAim(e);
    e.preventDefault();
  }
  function onMove(e) {
    if (!aim.active) return;
    updateAim(e);
    e.preventDefault();
  }
  function onUp(e) {
    if (!aim.active) return;
    aim.active = false;
    var p = render.toLogical(e.clientX, e.clientY);
    var a = computeAim(p.x, p.y);
    if (a && game.fire(a.angle, a.power)) audio.fire();
    aim.preview = null;
    e.preventDefault();
  }
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", function () { aim.active = false; aim.preview = null; });

  function consumeEvents() {
    for (var i = 0; i < game.events.length; i++) {
      var ev = game.events[i];
      if (ev.type === "collect") {
        audio.collect(ev.combo);
        render.spawnCollect(ev.x, ev.y, ev.combo);
      } else if (ev.type === "won") {
        audio.win();
        if (!ended) { ended = true; setTimeout(function () { ui.showWin(game); }, 650); }
      } else if (ev.type === "lost") {
        audio.lose();
        if (!ended) { ended = true; setTimeout(function () { ui.showLose(game); }, 500); }
      }
    }
    game.events.length = 0;
  }

  var last = performance.now();
  function loop(now) {
    var dt = (now - last) / 1000;
    last = now;
    if (dt > 1 / 30) dt = 1 / 30;     // 防穿墙/防卡顿后大步
    if (dt < 0) dt = 0;
    game.update(dt);
    consumeEvents();
    render.draw(game, aim, now / 1000, dt);
    ui.updateHUD(game);
    requestAnimationFrame(loop);
  }

  function fit() { render.resize(); }
  window.addEventListener("resize", fit);
  fit();
  requestAnimationFrame(loop);

  // 探针钩子（供无头冒烟读取真实运行态）
  window.__MB = { game: game, render: render, audio: audio, ui: ui, aim: aim };
})();
