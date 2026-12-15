/*
 * smoothing.js — 帧率无关平滑（提炼自 gamedev-skills camera-systems/game-feel/input-systems）
 * 复用 codex/smoothing.js：凡是跟随、渐变、衰减都该走这里，别写 lerp(a,b,0.1)。
 * UMD：浏览器全局 SM，Node require 亦可。
 */
(function (global, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else global.SM = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // x += (target - x) * (1 - e^(-rate*dt))，dt 单位秒，rate≈每秒逼近比例
  function approach(x, target, rate, dt) {
    return x + (target - x) * (1 - Math.exp(-rate * dt));
  }
  // 角度逼近（最短弧，避免绕远路）
  function approachAngle(a, target, rate, dt) {
    var d = target - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * (1 - Math.exp(-rate * dt));
  }
  var ease = {
    linear: function (t) { return t; },
    cubicOut: function (t) { return 1 - Math.pow(1 - t, 3); },
    sineInOut: function (t) { return -(Math.cos(Math.PI * t) - 1) / 2; },
    backOut: function (t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    elasticOut: function (t) { if (t === 0) return 0; if (t === 1) return 1; var c4 = (2 * Math.PI) / 3; return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1; }
  };
  function Shake(o) { o = o || {}; this.maxOffset = o.maxOffset || 8; this.scale = o.scale || 0.7; this.t = 0; }
  Shake.prototype.add = function (v) { this.t = Math.min(1, this.t + v); };
  Shake.prototype.update = function (dt) { this.t = Math.max(0, this.t - dt * 2.2); };
  Shake.prototype.apply = function (ctx) { var o = this.t * this.t * this.maxOffset; ctx.translate((Math.random() * 2 - 1) * o, (Math.random() * 2 - 1) * o); };

  return { approach: approach, approachAngle: approachAngle, ease: ease, Shake: Shake };
});
