/* 477 红绿灯调度 · 纯逻辑内核（Node / Browser 共用） */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TrafficSim = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const STEP = 1 / 120;
  const ROUND_TIME = 90;
  const CLEAR_TIME = 1.15;
  const STOP_S = 320;
  const EXIT_S = 1020;
  const LANES = {
    // 靠右行驶：面向行车方向时，右手侧就是本车道。
    E: { axis: 'ew', y: 395, vertical: false, sign: 1, angle: 0 },
    W: { axis: 'ew', y: 325, vertical: false, sign: -1, angle: Math.PI },
    S: { axis: 'ns', x: 325, vertical: true, sign: 1, angle: Math.PI / 2 },
    N: { axis: 'ns', x: 395, vertical: true, sign: -1, angle: -Math.PI / 2 }
  };
  const TYPES = {
    taxi: { len: 40, speed: 150, accel: 105, score: 100 },
    bus: { len: 66, speed: 116, accel: 72, score: 170 },
    van: { len: 48, speed: 132, accel: 88, score: 130 }
  };
  const DISTRICTS = [
    { key: 'oldtown', threshold: 0, interval: 1.48, label: 'oldtown' },
    { key: 'market', threshold: 2400, interval: 1.22, label: 'market' },
    { key: 'night', threshold: 5200, interval: 1.02, label: 'night' }
  ];

  function createWorld(seed) {
    let a = (seed | 0) || 477;
    return {
      state: 'ready', t: 0, score: 0, delivered: 0, missed: 0,
      bestCombo: 0, combo: 0, comboTimer: 0, switches: 0, badSwitches: 0,
      signal: 'clear', pending: null, clear: 0, spawnTimer: 0.6,
      cars: [], nextId: 1, events: [], district: 0, seedState: a,
      stats: { maxQueue: 0, waited: 0, deliveredByType: { taxi: 0, bus: 0, van: 0 } }
    };
  }
  function rng(w) {
    let x = w.seedState | 0;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    w.seedState = x >>> 0;
    return (w.seedState >>> 0) / 4294967296;
  }
  function laneCars(w, lane) {
    return w.cars.filter(c => c.lane === lane).sort((a, b) => b.s - a.s);
  }
  function spawnCar(w, lane, type) {
    const cfg = TYPES[type];
    const car = {
      id: w.nextId++, lane, type, s: -cfg.len - 8,
      speed: cfg.speed * 0.55, len: cfg.len, desired: cfg.speed,
      accel: cfg.accel, wait: 0, delivered: false, passed: false,
      x: 0, y: 0
    };
    const list = laneCars(w, lane);
    if (list.length && list[list.length - 1].s < car.s + 54) return false;
    w.cars.push(car); place(car);
    return true;
  }
  function place(c) {
    const L = LANES[c.lane];
    // 车道键表示行进方向；s 始终是离入口的行驶距离，不能统一映射成屏幕 x/y 增大。
    // E 西→东、W 东→西、S 北→南、N 南→北。
    if (L.vertical) { c.x = L.x; c.y = L.sign > 0 ? c.s - 60 : 780 - c.s; }
    else { c.x = L.sign > 0 ? c.s - 60 : 780 - c.s; c.y = L.y; }
  }
  function requestAxis(w, axis) {
    if (w.state !== 'playing' || (axis !== 'ew' && axis !== 'ns')) return false;
    if (axis === w.signal && !w.pending) return false;
    if (w.pending === axis) return false;
    w.pending = axis; w.clear = CLEAR_TIME; w.switches++;
    w.events.push({ type: 'switch', axis });
    return true;
  }
  function updateSignal(w, dt) {
    if (!w.pending) return;
    w.clear -= dt;
    if (w.clear <= 0) {
      if (w.pending !== w.signal) {
        w.signal = w.pending;
        w.events.push({ type: 'green', axis: w.signal });
      }
      w.pending = null; w.clear = 0;
    }
  }
  function chooseLane(w) {
    // 每 11 秒换一次主流向，制造“这一波该放哪边”的判断，而不是均匀噪声。
    const phase = Math.floor(w.t / 11) % 4;
    const main = ['E', 'S', 'W', 'N'][phase];
    return rng(w) < 0.52 ? main : ['E', 'W', 'S', 'N'][Math.floor(rng(w) * 4)];
  }
  function updateSpawn(w, dt) {
    const d = DISTRICTS[w.district];
    const ramp = 1 - Math.min(0.26, w.t / ROUND_TIME * 0.26);
    w.spawnTimer -= dt;
    if (w.spawnTimer > 0) return;
    w.spawnTimer = d.interval * ramp * (0.78 + rng(w) * 0.48);
    const lane = chooseLane(w);
    const r = rng(w);
    const type = r < 0.62 ? 'taxi' : r < 0.84 ? 'van' : 'bus';
    spawnCar(w, lane, type);
    if (w.t > 42 && rng(w) < 0.2) spawnCar(w, lane, 'taxi');
  }
  function updateCars(w, dt) {
    const laneMap = {};
    Object.keys(LANES).forEach(k => laneMap[k] = laneCars(w, k));
    for (const lane of Object.keys(LANES)) {
      const list = laneMap[lane];
      let leader = null;
      for (const c of list) {
        const L = LANES[lane];
        const red = w.signal !== L.axis;
        // 停止线前：红灯约束；已越线车辆必须清空路口。
        let target = c.desired;
        let hardStop = Infinity;
        if (red && c.s < STOP_S) hardStop = STOP_S - c.len / 2 - 7;
        if (leader) hardStop = Math.min(hardStop, leader.s - leader.len / 2 - c.len / 2 - 13);
        if (hardStop < Infinity) {
          const gap = hardStop - (c.s + c.len / 2);
          if (gap < 92) target = Math.min(target, Math.max(0, gap * 1.55));
        }
        const dv = target - c.speed;
        c.speed += Math.max(-190 * dt, Math.min(c.accel * dt, dv));
        c.speed = Math.max(0, c.speed);
        c.s += c.speed * dt;
        if (c.speed < 12) c.wait += dt;
        if (c.s > STOP_S + c.len / 2) c.passed = true;
        place(c);
        leader = c;
      }
    }
    const done = [];
    for (const c of w.cars) {
      if (c.s > EXIT_S + c.len / 2) {
        c.delivered = true;
        w.delivered++;
        w.stats.deliveredByType[c.type]++;
        w.combo = w.comboTimer > 0 ? w.combo + 1 : 1;
        w.comboTimer = 2.8;
        w.bestCombo = Math.max(w.bestCombo, w.combo);
        const streakMult = Math.min(3, 1 + Math.floor((w.combo - 1) / 4) * 0.25);
        // 配时效率：平均每次放行能送走更多车，才值得拿高分；乱切灯只拿 0.25 倍。
        const timingMult = Math.max(0.25, Math.min(2.5, w.delivered / (w.switches + 3) * 0.38));
        const mult = streakMult * timingMult;
        w.score += Math.round(TYPES[c.type].score * mult);
        w.events.push({ type: 'deliver', car: c.type, combo: w.combo, mult, timingMult });
        done.push(c);
      }
    }
    if (done.length) w.cars = w.cars.filter(c => !c.delivered);
    w.comboTimer = Math.max(0, w.comboTimer - dt);
    if (w.comboTimer <= 0) w.combo = 0;
    w.stats.maxQueue = Math.max(w.stats.maxQueue, w.cars.length);
    w.stats.waited = w.cars.reduce((n, c) => n + c.wait, 0);
  }
  function step(w, dt) {
    dt = Math.min(0.05, Math.max(0, dt || STEP));
    if (w.state !== 'playing') return;
    w.t += dt;
    updateSignal(w, dt);
    updateSpawn(w, dt);
    updateCars(w, dt);
    if (w.t >= ROUND_TIME) {
      w.t = ROUND_TIME; w.state = 'over';
      w.events.push({ type: 'over' });
    }
  }
  function startRun(w, district) {
    const fresh = createWorld(w.seedState || 477);
    Object.keys(fresh).forEach(k => w[k] = fresh[k]);
    w.state = 'playing';
    w.district = Math.max(0, Math.min(DISTRICTS.length - 1, district || 0));
  }
  function efficiency(w) {
    if (!w.t) return 0;
    const arrived = w.delivered + w.cars.length;
    return arrived ? Math.round(w.delivered / arrived * 100) : 0;
  }
  return { STEP, ROUND_TIME, CLEAR_TIME, STOP_S, EXIT_S, LANES, TYPES, DISTRICTS,
    createWorld, startRun, step, requestAxis, spawnCar, laneCars, efficiency, rng };
});
