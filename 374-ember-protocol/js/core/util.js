/**
 * core/util.js —— 数学 / 随机 / 格式化
 * 命名空间：EK.util
 * 零依赖（smoothing 可选：存在则复用其帧率无关逼近）
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};
  var U = EK.util = {};

  U.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  U.lerp = function (a, b, t) { return a + (b - a) * t; };
  U.rand = function (a, b) { return a + Math.random() * (b - a); };
  U.randInt = function (a, b) { return Math.floor(a + Math.random() * (b - a + 1)); };
  U.pick = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
  U.chance = function (p) { return Math.random() < p; };
  U.sign = function (v) { return v < 0 ? -1 : (v > 0 ? 1 : 0); };

  U.dist2 = function (ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
  U.dist = function (ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); };
  U.angle = function (dx, dy) { return Math.atan2(dy, dx); };

  /** 向量归一化（零向量返回 0,0） */
  U.norm = function (x, y) {
    var m = Math.sqrt(x * x + y * y);
    if (m < 1e-6) return { x: 0, y: 0 };
    return { x: x / m, y: y / m };
  };

  /** 秒 → 3:07 */
  U.fmtTime = function (sec) {
    sec = Math.max(0, sec || 0);
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  };
  /** 12340 → 12,340 */
  U.fmtNum = function (n) {
    n = Math.floor(n || 0);
    var s = String(n), out = '', c = 0;
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out;
      if (++c % 3 === 0 && i > 0) out = ',' + out;
    }
    return out;
  };

  /** 字符串哈希（FNV-1a 变体）→ uint32 */
  U.hashStr = function (str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul ? Math.imul(h, 16777619) >>> 0 : (h * 16777619) >>> 0;
    }
    return h >>> 0;
  };

  /** 确定性 RNG：同种子同序列（每日契约用） */
  U.mulberry32 = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul ? Math.imul(t ^ (t >>> 15), 1 | t) : t;
      t = (t + (Math.imul ? Math.imul(t ^ (t >>> 7), 61 | t) : t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /** 用给定 rng 洗牌（原地） */
  U.shuffle = function (arr, rng) {
    var r = rng || Math.random;
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };

  /** 按权重取 key：weights = {a:10,b:5} */
  U.weighted = function (weights, rng) {
    var r = rng || Math.random, total = 0, k;
    for (k in weights) if (Object.prototype.hasOwnProperty.call(weights, k)) total += weights[k];
    var x = r() * total;
    for (k in weights) {
      if (!Object.prototype.hasOwnProperty.call(weights, k)) continue;
      x -= weights[k];
      if (x <= 0) return k;
    }
    return k;
  };

  /** 帧率无关逼近（优先用 codex/smoothing） */
  U.approach = function (cur, target, rate, dt) {
    if (g.SM && g.SM.approach) return g.SM.approach(cur, target, rate, dt);
    if (!(dt > 0)) return cur;
    return cur + (target - cur) * (1 - Math.exp(-rate * dt));
  };

  /** 有限数兜底（防 NaN 扩散） */
  U.finite = function (v, d) { return (typeof v === 'number' && isFinite(v)) ? v : (d || 0); };

  /** 数组尾部截断（避免无限增长） */
  U.cap = function (arr, max) {
    while (arr.length > max) arr.shift();
    return arr;
  };

  /** 本地日期键 YYYY-MM-DD */
  U.dateKey = function (d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  };
})(typeof window !== 'undefined' ? window : this);
