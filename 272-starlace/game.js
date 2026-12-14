/*
 * 星络 · 连星成座  —  game.js
 * 纯逻辑层（零 DOM 依赖，可在 Node 里 require 跑测试）。
 * 视觉/输入/音频在 render.js 与 index.html。
 */
(function (global) {
  'use strict';

  var CONSTELLATIONS = [
    { name: '北斗七星', poem: '勺柄舀起整条银河，舀不动的，是归途。',
      stars: [[0.18,0.40],[0.30,0.47],[0.42,0.50],[0.54,0.45],[0.64,0.36],[0.76,0.27],[0.86,0.18]] },
    { name: '仙后座', poem: '王座倒映在湖里，她学会了低头看自己。',
      stars: [[0.16,0.52],[0.32,0.34],[0.48,0.54],[0.64,0.34],[0.80,0.52]] },
    { name: '猎户座', poem: '腰带三颗不言语，却替人间守了千年夜。',
      stars: [[0.30,0.26],[0.64,0.28],[0.40,0.50],[0.48,0.52],[0.56,0.54],[0.34,0.76],[0.64,0.74]] },
    { name: '天琴座', poem: '一根弦绷了很久，风一拨，就响了。',
      stars: [[0.50,0.20],[0.40,0.42],[0.60,0.44],[0.50,0.64]] },
    { name: '南十字', poem: '四个方向都走遍，才懂十字是落点不是路口。',
      stars: [[0.50,0.18],[0.50,0.82],[0.30,0.50],[0.70,0.50]] },
    { name: '天蝎座', poem: '尾钩弯回来，刺向的是自己不肯放的执。',
      stars: [[0.22,0.30],[0.34,0.40],[0.50,0.46],[0.64,0.50],[0.72,0.62],[0.66,0.76]] },
    { name: '飞马座', poem: '四角撑起一方天，马却早就飞走了。',
      stars: [[0.28,0.30],[0.72,0.32],[0.74,0.66],[0.30,0.64]] },
    { name: '双子座', poem: '两个人站得很近，各自望向不同的星。',
      stars: [[0.32,0.26],[0.32,0.56],[0.60,0.24],[0.62,0.54],[0.30,0.78],[0.64,0.78]] }
  ];

  var CLOSING_POEM = '你连起了八座星。古人也这样仰着头，把零散的光点连成故事——原来我们一直共享同一片夜空。';

  function loadBest(S) {
    try {
      if (global.localStorage) {
        var b = parseInt(global.localStorage.getItem('starlace_best') || '0', 10);
        var c = parseInt(global.localStorage.getItem('starlace_bestcol') || '0', 10);
        if (!isNaN(b)) S.best = b;
        if (!isNaN(c)) S.bestCollected = c;
      }
    } catch (e) {}
  }

  function saveBest(S) {
    try {
      if (global.localStorage) {
        if (S.score > S.best) S.best = S.score;
        if (S.collectedCount > S.bestCollected) S.bestCollected = S.collectedCount;
        global.localStorage.setItem('starlace_best', String(S.best));
        global.localStorage.setItem('starlace_bestcol', String(S.bestCollected));
      }
    } catch (e) {}
  }

  function shuffleSeq(n) {
    var a = [];
    for (var i = 0; i < n; i++) a.push(i);
    for (var k = n - 1; k > 0; k--) {
      var j = Math.floor(Math.random() * (k + 1));
      var t = a[k]; a[k] = a[j]; a[j] = t;
    }
    return a;
  }

  function createGame() {
    var S = {
      phase: 'menu',          // menu | play | reveal | done
      score: 0,
      best: 0,
      combo: 0,
      maxCombo: 0,
      mistakes: 0,
      levelMistakes: 0,
      collectedCount: 0,
      total: CONSTELLATIONS.length,
      levelIndex: 0,
      seq: [],
      order: [],              // [{order,x,y,connected,shake}]
      expected: 1,
      maxOrder: 0,
      revealedName: '',
      revealedPoem: '',
      bestCollected: 0,
      pending: null
    };

    function startLevel(i) {
      var c = CONSTELLATIONS[i];
      S.order = c.stars.map(function (p, idx) {
        return { order: idx + 1, x: p[0], y: p[1], connected: false, shake: 0 };
      });
      S.maxOrder = S.order.length;
      S.expected = 1;
      S.levelMistakes = 0;
      S.revealedName = '';
      S.revealedPoem = '';
      S.phase = 'play';
    }

    function start() {
      S.score = 0; S.combo = 0; S.maxCombo = 0; S.mistakes = 0;
      S.collectedCount = 0; S.levelIndex = 0;
      loadBest(S);
      S.seq = shuffleSeq(S.total);
      startLevel(S.seq[0]);
      return { phase: S.phase };
    }

    function clickStar(order) {
      if (S.phase !== 'play') return { ok: false };
      var star = null;
      for (var i = 0; i < S.order.length; i++) if (S.order[i].order === order) { star = S.order[i]; break; }
      if (!star) return { ok: false };
      if (star.connected) return { ok: false, type: 'already' };
      if (order === S.expected) {
        star.connected = true;
        S.combo++;
        if (S.combo > S.maxCombo) S.maxCombo = S.combo;
        var gain = 10 + (S.combo - 1) * 2;
        S.score += gain;
        S.expected++;
        if (S.expected > S.maxOrder) {
          S.collectedCount++;
          var c = CONSTELLATIONS[S.seq[S.levelIndex]];
          S.revealedName = c.name;
          S.revealedPoem = c.poem;
          var bonus = 50;
          if (S.levelMistakes === 0) bonus += 30;
          S.score += bonus;
          saveBest(S);
          S.phase = 'reveal';
          S.pending = { type: 'complete', gain: gain + bonus, name: c.name };
          return { ok: true, complete: true, event: 'complete', gain: gain + bonus, name: c.name };
        }
        S.pending = { type: 'connect', order: order };
        return { ok: true, complete: false, event: 'connect', order: order };
      }
      // wrong order
      S.mistakes++;
      S.levelMistakes++;
      S.combo = 0;
      star.shake = 1;
      S.pending = { type: 'wrong', order: order };
      return { ok: false, complete: false, event: 'wrong', order: order };
    }

    function nextLevel() {
      if (S.phase !== 'reveal') return { done: false };
      S.levelIndex++;
      if (S.levelIndex >= S.total) {
        S.phase = 'done';
        saveBest(S);
        S.pending = { type: 'done' };
        return { done: true };
      }
      startLevel(S.seq[S.levelIndex]);
      return { done: false };
    }

    function restart() { return start(); }

    function tick(dt) {
      for (var i = 0; i < S.order.length; i++) {
        var s = S.order[i];
        if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 3);
      }
    }

    function snapshot() {
      return {
        phase: S.phase, score: S.score, best: S.best, combo: S.combo, maxCombo: S.maxCombo,
        mistakes: S.mistakes, collectedCount: S.collectedCount, total: S.total,
        expected: S.expected, maxOrder: S.maxOrder,
        revealedName: S.revealedName, revealedPoem: S.revealedPoem,
        bestCollected: S.bestCollected,
        stars: S.order.map(function (s) {
          return { order: s.order, x: s.x, y: s.y, connected: s.connected, shake: s.shake };
        })
      };
    }

    loadBest(S);

    return {
      state: S,
      start: start, startLevel: startLevel, clickStar: clickStar,
      nextLevel: nextLevel, restart: restart, tick: tick, snapshot: snapshot
    };
  }

  var mod = { createGame: createGame, CONSTELLATIONS: CONSTELLATIONS, CLOSING_POEM: CLOSING_POEM };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = mod;
  } else {
    global.StarLaceGame = mod;
  }
})(typeof window !== 'undefined' ? window : globalThis);
