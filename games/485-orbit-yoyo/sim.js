/* Orbit Yoyo: pendulum pumping + bind/return timing. Pure UMD, fixed-step friendly. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YoyoSim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var W = 960, H = 620, STEP = 1 / 120, LENGTH = 235, DURATION = 60;
  var GRAVITY = 9.8, PIVOT_Y = 170, HAND_MIN = 180, HAND_MAX = 780;
  var RING = 0.48;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function seed(n) {
    var a = n >>> 0;
    return function () { a += 0x6D2B79F5; var t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function create(rngSeed) {
    return {
      phase: 'ready', time: DURATION, score: 0, combo: 0, longest: 0, orbits: 0,
      handX: W / 2, handTarget: W / 2, handVel: 0, theta: 0.12, omega: 2.2,
      spin: 0.32, loop: 0, bound: false, loopDir: 1, loopSpeed: 0, catchFlash: 0, missFlash: 0,
      events: [], elapsed: 0, rng: seed(rngSeed || 1), sleeps: 0, perfects: 0,
      lastHandX: W / 2, cooldown: 0
    };
  }
  function start(st) {
    st.phase = 'playing';
    return st;
  }
  function hand(st, x) {
    if (st.phase !== 'playing') return;
    st.handTarget = clamp(Number(x) || W / 2, HAND_MIN, HAND_MAX);
  }
  function bind(st) {
    if (st.phase !== 'playing' || st.cooldown > 0) return false;
    if (st.bound) return false;
    var speed = Math.abs(st.omega);
    var near = Math.abs(Math.atan2(Math.sin(st.theta), Math.cos(st.theta))) < RING;
    if (st.loop >= Math.PI * 2 && near && speed > 0.5) {
      st.combo++;
      st.longest = Math.max(st.longest, st.combo);
      st.orbits++;
      st.perfects += (Math.abs(st.theta) < 0.22 ? 1 : 0);
      var mult = 1 + Math.min(st.combo - 1, 12) * 0.16;
      var gain = Math.round((70 + speed * 52) * mult);
      st.score += gain;
      st.spin = clamp(st.spin + 0.13, 0, 1);
      st.loop = 0;
      st.bound = true;
      st.loopDir = st.omega >= 0 ? 1 : -1;
      st.loopSpeed = Math.max(4.2, Math.abs(st.omega) * 1.1);
      st.catchFlash = 0.35;
      st.events.push({ type: 'bind', gain: gain, combo: st.combo, perfect: Math.abs(st.theta) < 0.22 });
      return true;
    }
    if (st.loop < Math.PI * 2 && near && speed > 1.0) {
      st.loop = 0;
      st.bound = true;
      st.loopDir = st.omega >= 0 ? 1 : -1;
      st.loopSpeed = Math.max(3.8, speed * 1.05);
      st.events.push({ type: 'throw', dir: st.loopDir });
      return true;
    }
    st.combo = 0;
    st.spin = Math.max(0.05, st.spin - 0.08);
    st.missFlash = 0.32;
    st.cooldown = 0.14;
    st.events.push({ type: 'miss' });
    return false;
  }
  function point(st) {
    return { x: st.handX + Math.sin(st.theta) * LENGTH, y: PIVOT_Y + Math.cos(st.theta) * LENGTH };
  }
  function step(st, dt) {
    if (!st || st.phase !== 'playing') return;
    dt = clamp(dt || STEP, 0, 0.04);
    st.elapsed += dt;
    st.time = Math.max(0, DURATION - st.elapsed);
    if (st.time < 0.001) st.time = 0;
    st.cooldown = Math.max(0, st.cooldown - dt);
    st.missFlash = Math.max(0, st.missFlash - dt);
    st.catchFlash = Math.max(0, st.catchFlash - dt);
    var oldX = st.handX;
    st.handX += (st.handTarget - st.handX) * Math.min(1, dt * 16);
    st.handVel = (st.handX - oldX) / dt;
    if (st.bound) {
      st.omega = st.loopDir * st.loopSpeed;
      st.theta += st.omega * dt;
      st.loop += Math.abs(st.omega) * dt;
      st.spin = Math.max(0.04, st.spin - dt * 0.035);
      if (st.loopSpeed < 4.2) st.loopSpeed += dt * 0.12;
      if (st.loop >= Math.PI * 2) {
        st.theta = Math.atan2(Math.sin(st.theta), Math.cos(st.theta));
        st.loop = Math.PI * 2;
        st.bound = false;
        st.omega *= 0.7;
      }
    } else {
      var acc = -(GRAVITY / (LENGTH / 100)) * Math.sin(st.theta) - 0.16 * st.omega - (st.handVel / LENGTH) * Math.cos(st.theta) * 0.24;
      st.omega += acc * dt;
      st.omega = clamp(st.omega, -9, 9);
      st.theta += st.omega * dt;
      st.spin = Math.max(0.03, st.spin - dt * 0.018);
      if (Math.abs(st.theta) > 1.35) { st.theta = Math.sign(st.theta) * 1.35; st.omega *= -0.36; }
    }
    var rpm = Math.round(Math.abs(st.omega) * 60 / (Math.PI * 2));
    if (rpm >= 78 && st.sleeps < 1) { st.sleeps = 1; st.events.push({ type: 'sleep', rpm: rpm }); }
    if (st.time <= 0) { st.phase = 'over'; st.events.push({ type: 'over' }); }
  }
  return { W: W, H: H, STEP: STEP, LENGTH: LENGTH, DURATION: DURATION, PIVOT_Y: PIVOT_Y, RING: RING, create: create, start: start, hand: hand, bind: bind, step: step, point: point };
});
