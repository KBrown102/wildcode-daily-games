/*
 * 飞刀扎靶 · Knife Hit 式核心逻辑（纯逻辑，可在浏览器与 Node 双跑）
 * - 浏览器：挂到 window.KnifeGame，由 index.html 负责渲染/输入/声音
 * - Node：module.exports = KnifeGame，供 _smoke.cjs 做逻辑断言
 * 逻辑层不触碰 canvas / audio，只通过 onSound(name) 回调通知宿主播放音效。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.KnifeGame = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TAU = Math.PI * 2;
  var BOTTOM = Math.PI / 2; // 屏幕坐标(y向下)下，圆最底部的世界角 = PI/2
  var TOL = 0.16;           // 撞刀判定容差(弧度) ~9°
  var APPLE_TOL = 0.20;     // 命中苹果容差
  var STICK_POINTS = 1;
  var APPLE_BONUS = 5;
  var BEST_KEY = 'kh_best';
  var MUTE_KEY = 'kh_muted';

  function norm(a) { a = a % TAU; if (a < 0) a += TAU; return a; }
  function angDiff(a, b) { var d = Math.abs(norm(a) - norm(b)); return Math.min(d, TAU - d); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  // 内存兜底存储（Node 测试用），浏览器里由宿主 setStorage 覆盖
  var _mem = {};
  var storage = {
    get: function (k) { return (k in _mem) ? _mem[k] : null; },
    set: function (k, v) { _mem[k] = v; }
  };

  var S = null;

  function newState() {
    return {
      mode: 'menu',          // menu | playing | over
      score: 0,
      best: 0,
      level: 1,
      req: 6,                // 本关需扎满把数
      stuck: 0,              // 本关已扎把数
      knives: [],            // 已扎刀的本地角(随靶旋转)
      apples: [],            // {a:本地角, taken:bool}
      targetAngle: 0,        // 当前靶旋转角
      dir: 1,                // 旋转方向
      speed: 1.1,            // 旋转角速度(rad/s)
      shake: 0,              // 屏幕震动(0~1) 仅视觉
      flash: 0,              // 过关闪光(0~1) 仅视觉
      combo: 0,              // 连续成功扎入计数(仅用于音高)
      muted: false,
      last: null             // 最近一次投掷结果，供视觉反馈
    };
  }

  function setupLevel(L) {
    S.req = 5 + L;                       // 6,7,8...
    S.speed = 1.05 + 0.16 * (L - 1);     // 逐关提速
    S.dir = Math.random() < 0.5 ? 1 : -1;
    S.apples = [];
    if (Math.random() < 0.55) {          // 一半关卡放一颗苹果
      S.apples.push({ a: Math.random() * TAU, taken: false });
    }
  }

  var API = {
    setStorage: function (s) { if (s && typeof s.get === 'function') storage = s; },
    onSound: function () {},  // 宿主覆盖：playSound(name)
    setSoundHandler: function (fn) { if (typeof fn === 'function') API.onSound = fn; },

    boot: function () {
      S = newState();
      S.best = parseInt(storage.get(BEST_KEY) || '0', 10) || 0;
      S.muted = storage.get(MUTE_KEY) === '1';
      return API.getState();
    },

    // 从菜单/结算开新局
    start: function () {
      if (!S) API.boot();
      S.mode = 'playing';
      S.score = 0;
      S.level = 1;
      S.stuck = 0;
      S.knives = [];
      S.apples = [];
      S.combo = 0;
      S.shake = 0;
      S.flash = 0;
      S.targetAngle = Math.random() * TAU;
      setupLevel(1);
      return API.getState();
    },

    throwKnife: function () {
      if (!S || S.mode !== 'playing') return { ignored: true };
      var contact = norm(BOTTOM - S.targetAngle); // 当前正对下方的本地角
      // 撞刀判定
      for (var i = 0; i < S.knives.length; i++) {
        if (angDiff(S.knives[i], contact) < TOL) {
          S.mode = 'over';
          S.shake = 1;
          S.combo = 0;
          S.last = { collision: true, apple: false, contact: contact };
          if (S.score > S.best) { S.best = S.score; storage.set(BEST_KEY, String(S.best)); }
          API.onSound('crack');
          return { collision: true, score: S.score, best: S.best };
        }
      }
      // 安全扎入
      var appleHit = false;
      for (var j = 0; j < S.apples.length; j++) {
        if (!S.apples[j].taken && angDiff(S.apples[j].a, contact) < APPLE_TOL) {
          S.apples[j].taken = true;
          appleHit = true;
          S.score += APPLE_BONUS;
          break;
        }
      }
      S.knives.push(contact);
      S.score += STICK_POINTS;
      S.stuck += 1;
      S.combo += 1;
      S.last = { collision: false, apple: appleHit, contact: contact };
      API.onSound(appleHit ? 'apple' : 'stick');
      // 过关
      if (S.stuck >= S.req) {
        S.level += 1;
        S.stuck = 0;
        S.flash = 1;
        setupLevel(S.level);
        API.onSound('level');
      }
      return { collision: false, apple: appleHit, score: S.score, level: S.level, stuck: S.stuck };
    },

    step: function (dt) {
      if (!S) return;
      if (S.mode === 'playing') {
        S.targetAngle = norm(S.targetAngle + S.dir * S.speed * dt);
      }
      if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 2.2);
      if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 1.6);
    },

    setMute: function (b) {
      if (!S) API.boot();
      S.muted = !!b;
      storage.set(MUTE_KEY, S.muted ? '1' : '0');
      return S.muted;
    },
    toggleMute: function () { return API.setMute(!(S && S.muted)); },

    // ---- 测试辅助钩子 ----
    forceAngle: function (a) { if (S) S.targetAngle = norm(a); },
    setDir: function (d) { if (S) S.dir = d; },
    setSpeed: function (v) { if (S) S.speed = v; },
    debugAddKnife: function (a) { if (S) S.knives.push(norm(a)); },
    debugAddApple: function (a) { if (S) S.apples.push({ a: norm(a), taken: false }); },
    debugClearApples: function () { if (S) S.apples = []; },
    debugSetReq: function (n) { if (S) S.req = n; },

    // 渲染快照：返回原始数组供宿主绘制（不暴露修改方法）
    _snap: function () {
      if (!S) API.boot();
      return { knives: S.knives, apples: S.apples };
    },

    getState: function () {
      if (!S) API.boot();
      return {
        mode: S.mode, score: S.score, best: S.best, level: S.level,
        req: S.req, stuck: S.stuck, knives: S.knives.length,
        apples: S.apples.filter(function (x) { return !x.taken; }).length,
        targetAngle: S.targetAngle, dir: S.dir, speed: S.speed,
        shake: S.shake, flash: S.flash, combo: S.combo, muted: S.muted,
        total: S.knives.length
      };
    }
  };

  return API;
});
