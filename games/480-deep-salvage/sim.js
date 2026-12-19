/* Deep Salvage — deterministic pendulum + cargo simulation. No DOM dependencies. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SalvageSim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var W = 720, H = 960, WATER = 220, FLOOR = 872, STEP = 1 / 120;
  var TYPES = {
    scrap:   { weight: 1, value: 35,  color: '#e49a67', radius: 18 },
    gear:    { weight: 2, value: 85,  color: '#efc477', radius: 22 },
    relic:   { weight: 1, value: 180, color: '#80d7c4', radius: 18 },
    statue:  { weight: 3, value: 360, color: '#c4a7e8', radius: 25 }
  };
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function create(seed) {
    var random = rng(seed || 480), st = {
      time: 90, over: false, score: 0, delivered: 0, bestCombo: 1, combo: 1,
      shipX: 360, shipPrev: 360, shipV: 0, shipVPrev: 0, targetX: 360, angle: 0, omega: 0,
      length: 100, reel: false, cargo: [], capacity: 8, cargoWeight: 0,
      items: [], grabs: 0, lastGrab: -10, splash: 0, notice: '', noticeT: 0, elapsed: 0, codexCounts: { scrap: 0, gear: 0, relic: 0, statue: 0 }
    };
    st.magnet = { x: 360, y: WATER + 100 };
    for (var i = 0; i < 26; i++) st.items.push(makeItem(st, i, random));
    return st;
  }
  function makeItem(st, id, random) {
    var keys = ['scrap', 'scrap', 'scrap', 'gear', 'gear', 'relic', 'statue'];
    var type = keys[Math.floor(random() * keys.length)], t = TYPES[type];
    var item = { id: id, type: type, x: 70 + random() * 580, y: 390 + random() * 420, r: t.radius, held: false, delivered: false, spin: random() * 6.28 };
    if (st.items) st.items.push(item);
    return item;
  }
  function respawn(st, item, random) {
    var keys = ['scrap', 'scrap', 'gear', 'relic', 'statue'], type = keys[Math.floor(random() * keys.length)];
    item.type = type; item.r = TYPES[type].radius; item.x = 70 + random() * 580; item.y = 390 + random() * 420;
    item.held = false; item.delivered = false; item.spin = random() * 6.28;
  }
  function cargoWeight(st) { return st.cargo.reduce(function (n, it) { return n + TYPES[it.type].weight; }, 0); }
  function value(st) { return st.cargo.reduce(function (n, it) { return n + TYPES[it.type].value; }, 0); }
  function deposit(st, random) {
    if (!st.cargo.length) return 0;
    var base = value(st), gain = Math.round(base * st.combo);
    st.score += gain; st.delivered += st.cargo.length; st.bestCombo = Math.max(st.bestCombo, st.combo);
    st.cargo.forEach(function (it) { st.codexCounts[it.type]++; respawn(st, it, random); });
    st.cargo = []; st.cargoWeight = 0; st.combo = 1; st.notice = '+' + gain; st.noticeT = 1.5; st.splash = 1;
    return gain;
  }
  function update(st, input, dt, random) {
    random = random || Math.random;
    dt = Math.min(dt || STEP, 0.05);
    if (st.over) return;
    st.elapsed += dt; st.time = Math.max(0, st.time - dt); st.noticeT = Math.max(0, st.noticeT - dt); st.splash = Math.max(0, st.splash - dt * 2);
    if (st.time <= 0) { st.over = true; st.reel = false; return; }
    st.shipPrev = st.shipX; st.shipVPrev = st.shipV;
    if (input && typeof input.move === 'number') st.targetX = Math.max(55, Math.min(W - 55, input.move));
    var dx = st.targetX - st.shipX, desired = Math.max(-1, Math.min(1, dx / 28)) * 225;
    st.shipV += (desired - st.shipV) * Math.min(1, dt * 9);
    st.shipX = Math.max(55, Math.min(W - 55, st.shipX + st.shipV * dt));
    var shipA = (st.shipV - st.shipVPrev) / Math.max(dt, 0.001);
    st.reel = !!(input && input.reel);
    var speed = 215 - st.cargoWeight * 16;
    st.length += (input && input.reel === true ? 1 : input && input.reel === 'up' ? -1 : 0) * speed * dt;
    st.length = Math.max(95, Math.min(655, st.length));
    // Cable tension drives a real pendulum; moving the crane injects horizontal acceleration.
    var angularA = -9.8 / (st.length / 100) * Math.sin(st.angle) - st.omega * 0.55 - shipA * Math.cos(st.angle) / (st.length / 100) * 0.14;
    st.omega += angularA * dt; st.omega = Math.max(-2.5, Math.min(2.5, st.omega)); st.angle += st.omega * dt;
    st.angle = Math.max(-1.05, Math.min(1.05, st.angle));
    st.magnet.x = st.shipX + Math.sin(st.angle) * st.length;
    st.magnet.y = WATER + 34 + Math.cos(st.angle) * st.length;
    // Magnetic capture is proximity-based, never scripted. Heavy cargo slows the winch.
    if (!st.cargo.length || st.cargoWeight + TYPES[st.items[0].type].weight <= st.capacity) {
      for (var i = 0; i < st.items.length; i++) {
        var it = st.items[i];
        if (it.held || it.delivered) continue;
        var d = Math.hypot(it.x - st.magnet.x, it.y - st.magnet.y);
        if (st.length > 250 && d < it.r + 44) {
          if (st.cargoWeight + TYPES[it.type].weight > st.capacity) { st.notice = 'FULL'; st.noticeT = 1.2; continue; }
          it.held = true; st.cargo.push(it); st.cargoWeight = cargoWeight(st); st.grabs++;
          st.combo = st.elapsed - st.lastGrab < 6 ? Math.min(5, st.combo + 1) : 1; st.lastGrab = st.elapsed;
          st.notice = TYPES[it.type].value * st.combo; st.noticeT = 0.8; break;
        }
      }
    }
    st.cargo.forEach(function (it, n) { it.x = st.magnet.x + Math.cos(n * 2.4) * 24; it.y = st.magnet.y + 35 + n * 8; });
    if (input && input.reel === 'up' && st.length <= 98) deposit(st, random);
  }
  return { W: W, H: H, WATER: WATER, FLOOR: FLOOR, STEP: STEP, TYPES: TYPES, create: create, update: update, deposit: deposit, cargoWeight: cargoWeight, value: value };
});
