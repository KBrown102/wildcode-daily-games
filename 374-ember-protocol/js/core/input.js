/**
 * core/input.js —— 键盘 / 触摸摇杆 / 动作按钮（边沿触发）
 * 命名空间：EK.input
 *
 * 约定：动作名 dash / ult / pause。
 * 触摸摇杆只认左半屏（避免与右下角按钮抢触摸）。
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};
  var U = EK.util;

  var keys = {};
  var edge = { dash: false, ult: false, pause: false };
  var joy = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0, mag: 0 };
  var btn = { dash: false, ult: false, pause: false };
  var leftLimit = 0.55;

  function onKey(e, down) {
    var k = (e.key || '').toLowerCase();
    if (k === ' ' || k === 'spacebar') k = ' ';
    keys[k] = down;
    if (!down) return;
    if (k === ' ' || k === 'shift') edge.dash = true;
    if (k === 'r') edge.ult = true;
    if (k === 'escape' || k === 'p') edge.pause = true;
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].indexOf(k) >= 0 && e.preventDefault) e.preventDefault();
  }

  function inLeftHalf(clientX) {
    var w = g.innerWidth || 800;
    return clientX < w * leftLimit;
  }

  var Input = EK.input = {
    init: function (canvas) {
      if (!canvas || !canvas.addEventListener) return;

      g.addEventListener('keydown', function (e) { onKey(e, true); });
      g.addEventListener('keyup', function (e) { onKey(e, false); });
      g.addEventListener('blur', function () { keys = {}; joy.active = false; });

      canvas.addEventListener('touchstart', function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          if (!joy.active && inLeftHalf(t.clientX)) {
            joy.active = true; joy.id = t.identifier;
            joy.ox = t.clientX; joy.oy = t.clientY; joy.dx = 0; joy.dy = 0; joy.mag = 0;
            if (e.preventDefault) e.preventDefault();
            break;
          }
        }
      }, { passive: false });

      canvas.addEventListener('touchmove', function (e) {
        if (!joy.active) return;
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          if (t.identifier === joy.id) {
            joy.dx = t.clientX - joy.ox;
            joy.dy = t.clientY - joy.oy;
            joy.mag = Math.sqrt(joy.dx * joy.dx + joy.dy * joy.dy);
            if (e.preventDefault) e.preventDefault();
          }
        }
      }, { passive: false });

      function endTouch(e) {
        if (!joy.active) return;
        for (var i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === joy.id) {
            joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0; joy.mag = 0;
          }
        }
      }
      canvas.addEventListener('touchend', endTouch, { passive: false });
      canvas.addEventListener('touchcancel', endTouch, { passive: false });
    },

    /** 绑定移动端按钮：按住即置位（冲刺/终极用按下沿） */
    bindButton: function (el, action) {
      if (!el) return;
      function press(e) {
        if (e && e.preventDefault) e.preventDefault();
        if (e && e.stopPropagation) e.stopPropagation();
        btn[action] = true;
        if (action === 'dash') edge.dash = true;
        if (action === 'ult') edge.ult = true;
        if (action === 'pause') edge.pause = true;
      }
      function release(e) {
        if (e && e.preventDefault) e.preventDefault();
        if (e && e.stopPropagation) e.stopPropagation();
        btn[action] = false;
      }
      if (el.addEventListener) {
        el.addEventListener('touchstart', press, { passive: false });
        el.addEventListener('touchend', release, { passive: false });
        el.addEventListener('touchcancel', release, { passive: false });
        el.addEventListener('mousedown', press);
        el.addEventListener('mouseup', release);
        el.addEventListener('mouseleave', release);
      }
    },

    dir: function () {
      if (joy.active && joy.mag > 6) {
        var m = Math.min(1, (joy.mag - 6) / 36);
        var n = U.norm(joy.dx, joy.dy);
        return { x: n.x * m, y: n.y * m };
      }
      var x = 0, y = 0;
      if (keys['a'] || keys['arrowleft']) x -= 1;
      if (keys['d'] || keys['arrowright']) x += 1;
      if (keys['w'] || keys['arrowup']) y -= 1;
      if (keys['s'] || keys['arrowdown']) y += 1;
      var len = Math.sqrt(x * x + y * y);
      if (len > 1) { x /= len; y /= len; }
      return { x: x, y: y };
    },

    peek: function (action) { return !!edge[action]; },
    consume: function (action) { edge[action] = false; },
    endFrame: function () { edge.dash = edge.ult = edge.pause = false; },
    joystick: function () { return joy; },
    clear: function () { keys = {}; joy.active = false; edge.dash = edge.ult = edge.pause = false; }
  };
})(typeof window !== 'undefined' ? window : this);
