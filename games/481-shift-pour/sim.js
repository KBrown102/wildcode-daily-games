/* Shift Pour: deterministic recipe, pouring, shaking and scoring kernel. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ShiftSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var STEP = 1 / 120;
  var CAPACITY = 280;
  var POUR_RATE = 92;
  var DURATION = 90;
  var INGREDIENTS = {
    gin:      { color: '#86d7cf', density: 1.00 },
    lime:     { color: '#b8dc72', density: 1.04 },
    soda:     { color: '#b9e8ee', density: 0.96 },
    rum:      { color: '#e7ad61', density: 0.98 },
    cola:     { color: '#8e5138', density: 1.06 },
    berry:    { color: '#d96587', density: 1.02 },
    orange:   { color: '#f2a04d', density: 1.03 },
    tonic:    { color: '#c5e8dc', density: 0.97 }
  };
  var RECIPES = [
    { id: 'sea',    parts: { gin: 45, lime: 20, soda: 95 }, ice: 2, min: 1.5 },
    { id: 'sunset', parts: { orange: 55, rum: 40, soda: 65 }, ice: 2, min: 1.6 },
    { id: 'berry',  parts: { gin: 40, berry: 35, soda: 85 }, ice: 1, min: 1.4 },
    { id: 'cola',   parts: { rum: 45, cola: 110, lime: 15 }, ice: 2, min: 1.3 },
    { id: 'tonic',  parts: { gin: 50, tonic: 120, lime: 20 }, ice: 1, min: 1.5 },
    { id: 'garden', parts: { berry: 50, orange: 35, soda: 90 }, ice: 0, min: 1.7 },
    { id: 'island', parts: { rum: 55, orange: 45, cola: 55 }, ice: 3, min: 1.4 },
    { id: 'night',  parts: { gin: 55, berry: 25, tonic: 95 }, ice: 2, min: 1.8 }
  ];
  function rng(seed) {
    var x = seed >>> 0;
    return function () {
      x += 0x6D2B79F5;
      var t = x;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function totalGlass(st) {
    return Object.keys(st.glass.ml).reduce(function (n, k) { return n + st.glass.ml[k]; }, 0);
  }
  function recipeTotal(r) {
    return Object.keys(r.parts).reduce(function (n, k) { return n + r.parts[k]; }, 0);
  }
  function create(seed) {
    var random = rng(seed || 1);
    var st = {
      seed: (seed || 1) >>> 0, random: random, time: DURATION, score: 0, served: 0,
      combo: 0, bestCombo: 0, perfect: 0, over: false, phase: 'play',
      order: null, orderIndex: 0, glass: null, pouring: null,
      shake: null, lastResult: null, codex: {}, history: []
    };
    st.order = RECIPES[Math.floor(random() * RECIPES.length)];
    st.glass = { ml: {}, ice: 0, shaken: false, mix: 0, overflow: 0 };
    return st;
  }
  function resetGlass(st) {
    st.glass = { ml: {}, ice: 0, shaken: false, mix: 0, overflow: 0 };
    st.pouring = null;
    st.shake = null;
    st.phase = 'play';
    st.lastResult = null;
  }
  function beginPour(st, key) {
    if (!st || st.over || !INGREDIENTS[key] || st.glass.shaken || st.shake) return false;
    if (totalGlass(st) >= CAPACITY) return false;
    st.pouring = key;
    st.glass.ml[key] = st.glass.ml[key] || 0;
    st.phase = 'pour';
    return true;
  }
  function stopPour(st) {
    if (!st) return;
    st.pouring = null;
    if (st.phase === 'pour') st.phase = 'play';
  }
  function addPour(st, dt) {
    if (!st.pouring || st.over) return 0;
    var key = st.pouring;
    var before = st.glass.ml[key] || 0;
    var add = Math.max(0, Math.min(dt, 0.1)) * POUR_RATE;
    var room = CAPACITY - totalGlass(st);
    add = Math.min(add, room);
    st.glass.ml[key] = before + add;
    if (room <= add + 0.0001) {
      st.glass.overflow++;
      stopPour(st);
    }
    return add;
  }
  function setIce(st, n) {
    if (!st || st.over || st.glass.shaken || st.shake) return false;
    st.glass.ice = Math.max(0, Math.min(3, n | 0));
    return true;
  }
  function startShake(st) {
    if (!st || st.over || st.glass.shaken || totalGlass(st) <= 0 || st.shake) return false;
    stopPour(st);
    st.shake = { t: 0, cursor: 0 };
    st.phase = 'shake';
    return true;
  }
  function shakeCursor(t) {
    var p = (t % 2.4) / 2.4;
    return p < 0.5 ? p * 2 : 2 - p * 2;
  }
  function updateShake(st, dt) {
    if (!st.shake || st.over) return;
    st.shake.t += Math.max(0, Math.min(dt, 0.1));
    st.shake.cursor = shakeCursor(st.shake.t);
    if (st.shake.t >= 4.8) releaseShake(st);
  }
  function releaseShake(st) {
    if (!st || !st.shake) return null;
    var c = st.shake.cursor;
    var distance = Math.abs(c - 0.55);
    var q = Math.max(0, 1 - distance / 0.55);
    q = Math.round(q * q * 100) / 100;
    st.glass.mix = q;
    st.glass.shaken = true;
    st.phase = 'ready';
    st.shake = null;
    return q;
  }
  function quality(st) {
    var r = st.order;
    var keys = Object.keys(r.parts);
    var ing = 0;
    keys.forEach(function (k) {
      var got = st.glass.ml[k] || 0;
      var d = Math.abs(got - r.parts[k]);
      ing += Math.max(0, 1 - d / 42);
    });
    ing /= keys.length;
    var extra = totalGlass(st) - recipeTotal(r);
    if (extra > 0) ing *= Math.max(0.25, 1 - extra / 120);
    if (totalGlass(st) === 0) ing = 0;
    var ice = st.glass.ice === r.ice ? 1 : Math.max(0, 0.5 - Math.abs(st.glass.ice - r.ice) * 0.2);
    var shake = st.glass.shaken ? st.glass.mix : 0;
    return Math.max(0, Math.min(1, ing * 0.55 + ice * 0.20 + shake * 0.25));
  }
  function serve(st) {
    if (!st || st.over || !st.glass.shaken || st.phase !== 'ready') return null;
    var q = quality(st);
    var speed = Math.max(0, 1 - (DURATION - st.time) / 150);
    var points = Math.round(q * 100 + speed * 10);
    if (q >= 0.74) st.combo++;
    else st.combo = 0;
    st.bestCombo = Math.max(st.bestCombo, st.combo);
    var multiplier = 1 + Math.min(4, Math.max(0, st.combo - 1)) * 0.25;
    var tip = Math.round(points * multiplier);
    st.score += tip;
    st.served++;
    if (q >= 0.90) st.perfect++;
    var prev = st.codex[st.order.id] || 0;
    st.codex[st.order.id] = Math.max(prev, q);
    st.history.push({ id: st.order.id, q: q, points: tip, combo: st.combo });
    if (st.history.length > 12) st.history.shift();
    var result = { q: q, points: tip, multiplier: multiplier, perfect: q >= 0.90, id: st.order.id };
    st.lastResult = result;
    st.orderIndex++;
    var recent = st.history.slice(-2).map(function (h) { return h.id; });
    var pool = RECIPES.filter(function (r) { return recent.indexOf(r.id) < 0; });
    st.order = pool[Math.floor(st.random() * pool.length)];
    resetGlass(st);
    return result;
  }
  function update(st, dt) {
    if (!st || st.over) return;
    dt = Math.max(0, Math.min(dt, 0.1));
    st.time = Math.max(0, st.time - dt);
    if (st.pouring) addPour(st, dt);
    if (st.shake) updateShake(st, dt);
    if (st.time <= 0) { st.over = true; st.phase = 'over'; stopPour(st); st.shake = null; }
  }
  function active(st) {
    return RECIPES.filter(function (r) {
      var best = st.codex[r.id];
      return best === undefined || best < 0.90;
    });
  }
  return {
    STEP: STEP, CAPACITY: CAPACITY, POUR_RATE: POUR_RATE, DURATION: DURATION,
    INGREDIENTS: INGREDIENTS, RECIPES: RECIPES, create: create,
    totalGlass: totalGlass, recipeTotal: recipeTotal, resetGlass: resetGlass,
    beginPour: beginPour, stopPour: stopPour, addPour: addPour, setIce: setIce,
    startShake: startShake, updateShake: updateShake, releaseShake: releaseShake,
    quality: quality, serve: serve, update: update, shakeCursor: shakeCursor,
    active: active
  };
});
