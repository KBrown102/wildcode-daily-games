/* Cloth Flick: deterministic tablecloth-trick physics kernel.
 * Real model: the cloth slides out from under dishes. Sliding friction gives each
 * dish an impulse a=mu*g acting only while the dish sits on moving cloth. Contact
 * time = dish base diameter / relative speed, so a FAST flick = short contact =
 * small impulse = dish stays; a SLOW flick = long contact = dishes dragged & tipped.
 * A paperweight ("snag") can catch the cloth if you pull toward it, collapsing speed.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ClothSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var W = 960, H = 620;          // logical stage
  var CW = 360, CH = 232;        // cloth half-extents (cloth covers table centre)
  var STEP = 1 / 120;            // fixed physics step (s)
  var G = 900;                   // effective gravity for friction (px/s^2)
  var BASE_TIP = 70;             // base tipping speed (px/s), scaled by stability
  var MAX_CHARMS = 2;            // "steady hand" safety net: rescues a partial spill

  // kind -> physical + scoring profile. stability: lower = tips more easily.
  var KINDS = {
    plate:  { r: 34, mu: 0.80, stability: 1.00, value: 100 },
    cup:    { r: 18, mu: 0.80, stability: 0.62, value: 150 },
    teapot: { r: 26, mu: 0.85, stability: 0.80, value: 200 },
    glass:  { r: 14, mu: 0.70, stability: 0.38, value: 250 },
    bottle: { r: 16, mu: 0.75, stability: 0.34, value: 300 }
  };
  var KIND_KEYS = Object.keys(KINDS);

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
  function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function create(seed) {
    var w = {
      seed: seed >>> 0,
      rnd: rng(seed),
      table: 0,
      score: 0,
      combo: 0,
      bestCombo: 0,
      perfectTables: 0,
      savedDishes: 0,
      charms: MAX_CHARMS,
      codex: {},
      phase: 'ready',           // ready | playing | cleared | over
      t: 0,
      dishes: [],
      blockerAngle: 0,
      cloth: { x: 0, y: 0, vx: 0, vy: 0, active: false, travel: 0 },
      lastResult: null,
      events: []
    };
    return w;
  }

  function poolFor(table) {
    var p = ['plate', 'plate', 'cup', 'cup'];
    if (table >= 1) p.push('teapot');
    if (table >= 2) p.push('glass', 'glass');
    if (table >= 4) p.push('bottle');
    return p;
  }

  // Lay out a fresh table: seeded dish positions + a paperweight blocker direction.
  function spawnTable(w) {
    w.rnd = rng((w.seed + w.table * 7919) >>> 0);
    var n = Math.min(3 + Math.floor(w.table * 0.7), 9);
    var pool = poolFor(w.table);
    w.blockerAngle = w.rnd() * Math.PI * 2;
    w.dishes = [];
    var marginX = CW * 0.66, marginY = CH * 0.58;
    for (var i = 0; i < n; i++) {
      var kind = pool[Math.floor(w.rnd() * pool.length)];
      var r = KINDS[kind].r;
      var x = 0, y = 0, ok = false, tries = 0;
      while (!ok && tries++ < 60) {
        x = (w.rnd() * 2 - 1) * (marginX - r);
        y = (w.rnd() * 2 - 1) * (marginY - r);
        ok = true;
        for (var j = 0; j < w.dishes.length; j++) {
          var d = w.dishes[j];
          var dx = x - d.x, dy = y - d.y;
          if (dx * dx + dy * dy < (r + d.r + 14) * (r + d.r + 14)) { ok = false; break; }
        }
      }
      w.dishes.push({
        id: i, kind: kind, r: r, mu: KINDS[kind].mu, stability: KINDS[kind].stability,
        x0: x, y0: y, x: x, y: y, vx: 0, vy: 0, peakV: 0,
        grip: 2 * r + 6,          // cloth travel needed to slide out from under this dish
        onTable: false,           // true once the cloth has slipped past -> on bare table
        state: 'ok', tilt: 0, tipDir: 0
      });
    }
    w.cloth = { x: 0, y: 0, vx: 0, vy: 0, active: false, travel: 0 };
    w.t = 0;
    w.phase = 'playing';
    w.events.push({ type: 'table', table: w.table, count: n });
    return w;
  }

  function start(w) {
    w.table = 0; w.score = 0; w.combo = 0; w.bestCombo = 0;
    w.perfectTables = 0; w.savedDishes = 0; w.charms = MAX_CHARMS; w.codex = {};
    w.lastResult = null; w.events.length = 0;
    spawnTable(w);
    return w;
  }

  // Player flicks the cloth: power in [0,1], angle in radians (pull direction).
  // Returns true if a valid flick was launched.
  function flick(w, power, angle) {
    if (w.phase !== 'playing' || w.cloth.active) return false;
    if (!(power >= 0.08)) return false;
    power = Math.max(0, Math.min(1, power));
    var v0 = 180 + power * 900;
    var diff = Math.abs(normAngle(angle - w.blockerAngle));
    if (diff < 0.55) {            // paperweight catches the cloth -> speed collapses
      v0 *= 0.32;
      w.events.push({ type: 'snag' });
    }
    w.cloth.vx = Math.cos(angle) * v0;
    w.cloth.vy = Math.sin(angle) * v0;
    w.cloth.active = true;
    w.cloth.travel = 0;
    w.events.push({ type: 'flick', power: power, angle: angle, v0: v0 });
    return true;
  }

  function settle(w) {
    var standing = 0;
    for (var i = 0; i < w.dishes.length; i++) {
      var d = w.dishes[i];
      if (d.state === 'ok') {
        standing++;
        w.codex[d.kind] = (w.codex[d.kind] || 0) + 1;
      }
    }
    var tipped = w.dishes.length - standing;
    var perfect = tipped === 0;
    var rescued = false;

    // Steady-hand charm: if the spill is partial (at least one dish survived) but
    // over half tipped, spend one charm to "catch" the table — survivors count,
    // no perfect bonus, combo resets, but the run continues. A total wipe still ends.
    if (!perfect && standing >= 1 && tipped >= Math.ceil(w.dishes.length / 2) && w.charms > 0) {
      w.charms--;
      rescued = true;
      w.events.push({ type: 'charm', charms: w.charms });
    }

    var base = 0;
    for (var k = 0; k < w.dishes.length; k++) {
      if (w.dishes[k].state === 'ok') base += KINDS[w.dishes[k].kind].value;
    }
    if (perfect) { base += 300; w.combo++; w.perfectTables++; }
    else w.combo = 0;
    if (w.combo > w.bestCombo) w.bestCombo = w.combo;
    var mult = 1 + Math.min(w.combo, 5) * 0.25;
    var gained = Math.round(base * mult);
    w.score += gained;
    w.savedDishes += standing;
    w.lastResult = { standing: standing, tipped: tipped, perfect: perfect, rescued: rescued, gained: gained, combo: w.combo, mult: mult };
    w.events.push({ type: 'settle', result: w.lastResult });
    if (standing === 0 || (!rescued && tipped >= Math.ceil(w.dishes.length / 2))) {
      w.phase = 'over';
      w.events.push({ type: 'over' });
    } else {
      w.phase = 'cleared';
    }
  }

  // cloth slip needed to slide out from under a dish = its base diameter + margin.
  // This is the key: fast flick covers this slip in LESS time -> smaller friction
  // impulse -> dish stays. Slow flick -> long contact -> dish dragged & tipped.
  function gripFor(d) { return 2 * d.r + 10; }

  function step(w, dt) {
    if (w.phase !== 'playing' && w.phase !== 'settling') return;
    w.t += dt;
    var c = w.cloth;
    var slip = 0, dirx = 0, diry = 0, cSpeed = 0;
    if (c.active) {
      cSpeed = Math.hypot(c.vx, c.vy);
      dirx = c.vx / cSpeed; diry = c.vy / cSpeed;
      slip = cSpeed * dt;                 // cloth surface distance travelled this step
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.travel += slip;
      var damp = Math.pow(0.5, dt);       // cloth velocity halves each second
      c.vx *= damp; c.vy *= damp;
      if (c.travel > 900 || cSpeed < 35) {
        c.active = false;
        w.phase = 'settling';
      }
    }
    for (var i = 0; i < w.dishes.length; i++) {
      var d = w.dishes[i];
      if (d.state === 'tipped') {
        d.tilt = Math.min(1.4, d.tilt + dt * 4.5);
        continue;
      }
      if (d.grip === undefined) d.grip = gripFor(d);
      if (c.active && d.grip > 0 && slip > 0) {
        // friction accelerates dish toward cloth travel direction; impulse time is
        // bounded by grip/slip, so faster cloth -> fewer steps -> lower peak speed
        var a = d.mu * G;
        d.vx += a * dirx * dt;
        d.vy += a * diry * dt;
        d.grip -= slip;                   // cloth slides out from under the base
      } else {
        // no longer on moving cloth (or cloth gone): tabletop friction stops it fast
        var decay = Math.pow(0.02, dt);
        d.vx *= decay; d.vy *= decay;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      var sp = Math.hypot(d.vx, d.vy);
      if (sp > d.peakV) d.peakV = sp;
      var vTip = d.stability * BASE_TIP;
      if (d.peakV > vTip) {
        d.state = 'tipped';
        d.tipDir = Math.atan2(d.vy || (d.y - d.y0), d.vx || (d.x - d.x0) || 1);
        d.tilt = 0.01;
        w.events.push({ type: 'tip', kind: d.kind, id: d.id, v: sp });
      }
    }
    if (w.phase === 'settling') {
      var moving = false;
      for (var m = 0; m < w.dishes.length; m++) {
        var dm = w.dishes[m];
        if (dm.state !== 'tipped' && Math.hypot(dm.vx, dm.vy) > 6) { moving = true; break; }
      }
      if (!moving || w.t > 2.4) settle(w);
    }
  }

  function advance(w){ w.table++; spawnTable(w); return w; }

  function speed(w){ return w.cloth.active ? Math.hypot(w.cloth.vx, w.cloth.vy) : 0; }
  function standingCount(w){ return w.dishes.filter(function(d){return d.state==='ok';}).length; }

  return {
    W: W, H: H, CW: CW, CH: CH, STEP: STEP, G: G, BASE_TIP: BASE_TIP,
    KINDS: KINDS, KIND_KEYS: KIND_KEYS, MAX_CHARMS: MAX_CHARMS,
    create: create, start: start, spawnTable: spawnTable, flick: flick,
    step: step, advance: advance, settle: settle, speed: speed,
    standingCount: standingCount, normAngle: normAngle
  };
});
