// 349-strata · 主入口（启动 + RAF 循环）
(function () {
  'use strict';
  function boot() {
    var canvas = document.getElementById('cv');
    var render = new window.STRATARender(canvas);
    var audio = new window.STRATAudio();
    var ui = new window.STRATAUI({ render: render, audio: audio, levels: window.LEVELS });
    ui.bind();
    ui.hook();
    ui.show('start');
    var t0 = performance.now();
    function loop(now) {
      var t = (now - t0) / 1000;
      if (ui.game && ui.screen === 'play') render.draw(t);
      ui.checkWin();
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    window.__STRATA_UI = ui;
    window.__STRATA_RENDER = render;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
