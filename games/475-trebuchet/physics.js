/* 475 投石机 · 刚体物理内核（UMD，Node 可直测） */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TB = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var W = 720, H = 1160, GROUND = 910, G = 780;
  var PIVOT = { x: 145, y: 790 }, ARM = 130, START_THETA = 2.48;
  var SLING = 30, RELEASE_MIN = 0.80, RELEASE_MAX = 1.08, RELEASE_DEFAULT = 1.00;
  var AMMO = {
    stone: { r: 14, mass: 1, name: 'stone' },
    iron: { r: 12, mass: 2.3, name: 'iron' },
    fire: { r: 15, mass: 1.05, blast: 122, name: 'fire' }
  };
  var WINDS = [0, 16, -12, 22, -18];
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function cross(ax, ay, bx, by) { return ax * by - ay * bx; }
  function syncBox(b) {
    var co = Math.cos(b.a), si = Math.sin(b.a), hw = b.w / 2, hh = b.h / 2;
    var local = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
    b.pts = local.map(function (p) { return { x: b.x + p[0] * co - p[1] * si, y: b.y + p[0] * si + p[1] * co, px: 0, py: 0 }; });
  }
  function makeBox(x, y, w, h, index) {
    var b = { x: x, y: y, a: 0, vx: 0, vy: 0, omega: 0, w: w, h: h, mass: 1,
      invI: 12 / (w * w + h * h), index: index, x0: x, y0: y, scored: false, hit: 0, pts: [] };
    syncBox(b); return b;
  }
  function center(b) { return { x: b.x, y: b.y }; }
  function angleOf(b) { return b.a; }
  function velocityAt(b, x, y) { return { x: b.vx - b.omega * (y - b.y), y: b.vy + b.omega * (x - b.x) }; }
  function axesOf(b) {
    var co = Math.cos(b.a), si = Math.sin(b.a);
    return [{ x: co, y: si }, { x: -si, y: co }];
  }
  function projection(pts, ax, ay) {
    var min = pts[0].x * ax + pts[0].y * ay, max = min;
    for (var i = 1; i < pts.length; i++) { var d = pts[i].x * ax + pts[i].y * ay; if (d < min) min = d; if (d > max) max = d; }
    return { min: min, max: max };
  }
  function supportPoint(pts, ax, ay, highest) {
    var best = null, bd = highest ? -Infinity : Infinity;
    for (var i = 0; i < pts.length; i++) {
      var d = pts[i].x * ax + pts[i].y * ay;
      if ((highest && d > bd + .75) || (!highest && d < bd - .75)) { bd = d; best = { x: pts[i].x, y: pts[i].y, n: 1 }; }
      else if (Math.abs(d - bd) <= .75) { best.x = (best.x * best.n + pts[i].x) / (best.n + 1); best.y = (best.y * best.n + pts[i].y) / (best.n + 1); best.n++; }
    }
    return { x: best.x, y: best.y };
  }
  function collideBoxes(st) {
    var bs = st.boxes;
    for (var i = 0; i < bs.length; i++) for (var j = i + 1; j < bs.length; j++) {
      var a = bs[i], b = bs[j];
      if (Math.abs(a.x - b.x) > 150 || Math.abs(a.y - b.y) > 150) continue;
      var axes = axesOf(a).concat(axesOf(b)), overlap = Infinity, nx = 0, ny = 0;
      for (var k = 0; k < axes.length; k++) {
        var ax = axes[k], pa = projection(a.pts, ax.x, ax.y), pb = projection(b.pts, ax.x, ax.y);
        var ov = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
        if (ov <= 0) { overlap = 0; break; }
        if (ov < overlap) { overlap = ov; nx = ax.x; ny = ax.y; if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; } }
      }
      if (overlap <= 0) continue;
      var sa = supportPoint(a.pts, nx, ny, true), sb = supportPoint(b.pts, nx, ny, false);
      var cx = (sa.x + sb.x) / 2, cy = (sa.y + sb.y) / 2;
      var rax = cx - a.x, ray = cy - a.y, rbx = cx - b.x, rby = cy - b.y;
      var va = velocityAt(a, cx, cy), vb = velocityAt(b, cx, cy);
      var rvx = vb.x - va.x, rvy = vb.y - va.y, vn = rvx * nx + rvy * ny;
      var inv = 2 + cross(rax, ray, nx, ny) * cross(rax, ray, nx, ny) * a.invI + cross(rbx, rby, nx, ny) * cross(rbx, rby, nx, ny) * b.invI;
      if (vn < 0) {
        var jn = -(1.08 * vn) / inv, tx = -ny, ty = nx;
        var vt = rvx * tx + rvy * ty, jt = clamp(-vt / inv, -jn * .28, jn * .28);
        a.vx -= (nx * jn + tx * jt); a.vy -= (ny * jn + ty * jt);
        b.vx += (nx * jn + tx * jt); b.vy += (ny * jn + ty * jt);
        a.omega -= cross(rax, ray, nx * jn + tx * jt, ny * jn + ty * jt) * a.invI;
        b.omega += cross(rbx, rby, nx * jn + tx * jt, ny * jn + ty * jt) * b.invI;
      }
      var corr = Math.max(overlap - .25, 0) * .62;
      a.x -= nx * corr; a.y -= ny * corr; b.x += nx * corr; b.y += ny * corr;
      if (overlap > 2) { a.hit = Math.max(a.hit, .35); b.hit = Math.max(b.hit, .35); }
    }
  }
  function groundBox(b) {
    var pen = 0;
    for (var i = 0; i < b.pts.length; i++) pen = Math.max(pen, b.pts[i].y - (GROUND - 2));
    if (pen <= 0) return;
    b.y -= pen;
    if (b.vy > 0) b.vy *= -.10;
    b.vx *= .78; b.omega *= .82;
  }
  function stepBoxes(st, dt) {
    st.boxes.forEach(function (b) {
      b.vy += G * dt; b.vx *= Math.pow(.998, dt * 60); b.vy *= Math.pow(.999, dt * 60); b.omega *= Math.pow(.985, dt * 60);
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.omega * dt; b.hit *= .965; syncBox(b);
    });
    for (var it = 0; it < 5; it++) {
      collideBoxes(st);
      st.boxes.forEach(function (b) { groundBox(b); syncBox(b); });
    }
  }
  function updateBells(st) {
    st.bells.forEach(function (bell) {
      var b = st.boxes[bell.box], co = Math.cos(b.a), si = Math.sin(b.a);
      bell.x = b.x + bell.lx * co - bell.ly * si;
      bell.y = b.y + bell.lx * si + bell.ly * co;
    });
  }
  function explode(st, p) {
    p.exploded = true; p.dead = true;
    st.blast = { x: p.x, y: p.y, life: 0.55, max: 0.55 };
    st.boxes.forEach(function (b) {
      var dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (d > AMMO.fire.blast) return;
      var f = (1 - d / AMMO.fire.blast) * 520;
      b.vx += dx / d * f; b.vy += dy / d * f - 90;
      b.omega += clamp(cross(dx, dy, dx / d * f, dy / d * f) * b.invI, -9, 9);
      b.hit = 1;
    });
    st.awake = true; st.shake = 13;
  }
  function collideProjectileBox(st, b) {
    var p = st.projectile; if (!p) return;
    var co = Math.cos(b.a), si = Math.sin(b.a), dx = p.x - b.x, dy = p.y - b.y;
    var lx = dx * co + dy * si, ly = -dx * si + dy * co, hx = b.w / 2, hy = b.h / 2;
    var qx = clamp(lx, -hx, hx), qy = clamp(ly, -hy, hy), ddx = lx - qx, ddy = ly - qy, d2 = ddx * ddx + ddy * ddy;
    if (d2 > p.r * p.r) return;
    var nlx, nly, pen;
    if (d2 > .0001) {
      var d = Math.sqrt(d2); nlx = ddx / d; nly = ddy / d; pen = p.r - d;
    } else {
      var fx = hx - Math.abs(lx), fy = hy - Math.abs(ly);
      if (fx < fy) { nlx = lx < 0 ? -1 : 1; nly = 0; qx = nlx * hx; qy = ly; pen = p.r + fx; }
      else { nlx = 0; nly = ly < 0 ? -1 : 1; qx = lx; qy = nly * hy; pen = p.r + fy; }
    }
    var nx = nlx * co - nly * si, ny = nlx * si + nly * co;
    var wx = b.x + qx * co - qy * si, wy = b.y + qx * si + qy * co;
    p.x += nx * pen; p.y += ny * pen;
    var bv = velocityAt(b, wx, wy), rvx = p.vx - bv.x, rvy = p.vy - bv.y, vn = rvx * nx + rvy * ny;
    var rax = wx - b.x, ray = wy - b.y;
    var inv = 1 / p.mass + 1 + cross(rax, ray, nx, ny) * cross(rax, ray, nx, ny) * b.invI;
    if (vn < 0) {
      var rest = p.kind === 'iron' ? .10 : .28, jn = -(1 + rest) * vn / inv;
      p.vx += nx * jn / p.mass; p.vy += ny * jn / p.mass;
      b.vx -= nx * jn; b.vy -= ny * jn;
      b.omega -= cross(rax, ray, nx * jn, ny * jn) * b.invI;
      var tx = -ny, ty = nx, vt = rvx * tx + rvy * ty, jt = clamp(-vt / inv, -jn * .22, jn * .22);
      p.vx += tx * jt / p.mass; p.vy += ty * jt / p.mass;
      b.vx -= tx * jt; b.vy -= ty * jt;
      b.omega -= cross(rax, ray, tx * jt, ty * jt) * b.invI;
    }
    b.hit = 1; st.awake = true; st.impact = true; st.impactAt = { x: wx, y: wy };
    if (p.kind === 'fire' && !p.exploded) explode(st, p);
  }
  function updateScore(st) {
    st.boxes.forEach(function (b) {
      if (!b.scored && Math.hypot(b.x - b.x0, b.y - b.y0) > 18) { b.scored = true; st.score += 20; st.dust += 20; st.shake = Math.max(st.shake, 4); }
    });
    st.bells.forEach(function (bell) {
      if (bell.hit) return;
      var b = st.boxes[bell.box], moved = Math.hypot(b.x - b.x0, b.y - b.y0) > 30, p = st.projectile;
      if (moved || (p && dist(p, bell) < p.r + bell.r)) {
        bell.hit = true; st.score += 200; st.dust += 200; st.shake = Math.max(st.shake, 9);
        for (var n = 0; n < 18; n++) st.particles.push({ x: bell.x, y: bell.y, vx: (Math.random() - .5) * 240, vy: -Math.random() * 220 - 30, life: .8 + Math.random() * .5, color: '#ffd36a' });
      }
    });
  }
  function createWorld(seed) {
    var boxes = [];
    for (var col = 0; col < 3; col++) for (var row = 0; row < 4; row++) boxes.push(makeBox(440 + col * 70, 900 - row * 23, 64, 20, boxes.length));
    var bells = [0, 1, 2].map(function (col) { var b = boxes[col * 4 + 3]; return { x: b.x0, y: b.y0 - 27, r: 16, box: col * 4 + 3, lx: 0, ly: -27, hit: false }; });
    return {
      dt: 1 / 120, time: 0, phase: 'ready', theta: START_THETA, omega: 0,
      releaseAngle: RELEASE_DEFAULT, power: .8, accel: 9.5, armAccel: 0,
      projectile: null, boxes: boxes, bells: bells, particles: [], blast: null,
      score: 0, shotsLeft: 5, shot: 0, ammo: 'stone', settle: 0, flightTime: 0,
      impact: false, impactAt: null, shake: 0, wind: 0, seed: seed || 1, dust: 0, awake: false
    };
  }
  function tipAt(theta) { return { x: PIVOT.x + ARM * Math.cos(theta), y: PIVOT.y + ARM * Math.sin(theta) }; }
  function pouchAt(theta, releaseAngle) {
    var tip = tipAt(theta), u = clamp((START_THETA - theta) / Math.max(.01, START_THETA - releaseAngle), 0, 1), sa = Math.PI / 2 - u * 1.92;
    return { x: tip.x + Math.cos(sa) * SLING, y: tip.y + Math.sin(sa) * SLING, tipX: tip.x, tipY: tip.y, slingAngle: sa };
  }
  function armAccel(power) { return 6.0 + clamp(power, .45, 1) * 6.0; }
  function simulateRelease(st) {
    var th = START_THETA, om = -.25, a = armAccel(st.power), n = 0;
    while (th > st.releaseAngle && n++ < 600) { om -= a / 120; om *= .999; th += om / 120; }
    var pouch = pouchAt(th, st.releaseAngle);
    return { theta: th, omega: om, x: pouch.x, y: pouch.y, vx: -Math.sin(th) * ARM * om, vy: Math.cos(th) * ARM * om };
  }
  function trajectory(st) {
    var r = simulateRelease(st), pts = [], x = r.x, y = r.y, vx = r.vx, vy = r.vy, dt = .055;
    for (var i = 0; i < 34; i++) { vx += st.wind * dt; vy += G * dt; x += vx * dt; y += vy * dt; pts.push({ x: x, y: y }); if (y > GROUND || x > W + 40) break; }
    return pts;
  }
  function launch(st, angle, power, ammo) {
    if (st.phase !== 'ready' || st.shotsLeft <= 0) return false;
    st.releaseAngle = clamp(angle, RELEASE_MIN, RELEASE_MAX); st.power = clamp(power, .45, 1);
    st.ammo = AMMO[ammo] ? ammo : 'stone'; st.accel = armAccel(st.power);
    st.theta = START_THETA; st.omega = -.25; st.phase = 'swinging'; st.flightTime = 0; st.settle = 0;
    st.wind = WINDS[st.shot % WINDS.length]; st.shot++;
    st.projectile = null; st.impact = false; st.impactAt = null; return true;
  }
  function releaseStone(st) {
    var pouch = pouchAt(st.theta, st.releaseAngle), def = AMMO[st.ammo];
    st.projectile = { x: pouch.x, y: pouch.y, px: pouch.x, py: pouch.y,
      vx: -Math.sin(st.theta) * ARM * st.omega, vy: Math.cos(st.theta) * ARM * st.omega,
      r: def.r, mass: def.mass, kind: st.ammo, exploded: false, dead: false, trail: [] };
    st.phase = 'flight'; st.shotsLeft--; st.shake = Math.max(st.shake, 5);
  }
  function step(st, dt) {
    dt = Math.min(dt || st.dt, 1 / 30); st.dt = dt; st.time += dt; st.shake *= Math.pow(.02, dt);
    if (st.phase === 'swinging') {
      st.armAccel = -st.accel - st.omega * .8; st.omega += st.armAccel * dt; st.theta += st.omega * dt;
      if (st.theta <= st.releaseAngle) releaseStone(st);
    }
    var p = st.projectile;
    if (p && st.phase === 'flight') {
      st.flightTime += dt; p.trail.push({ x: p.x, y: p.y }); if (p.trail.length > 20) p.trail.shift();
      var speed = Math.hypot(p.vx, p.vy), sub = Math.max(1, Math.ceil(speed * dt / (p.r * .55))), sdt = dt / sub;
      for (var s = 0; s < sub && !p.dead; s++) {
        p.px = p.x; p.py = p.y; p.vx += st.wind * sdt; p.vy += G * sdt; p.x += p.vx * sdt; p.y += p.vy * sdt;
        st.boxes.forEach(function (b) { collideProjectileBox(st, b); });
        if (p.dead) break;
        if (p.y > GROUND - p.r) {
          p.y = GROUND - p.r; p.vy *= -.28; p.vx *= .74; if (p.x > 350 && p.x < 680) st.awake = true;
          st.impact = true; st.impactAt = { x: p.x, y: p.y }; if (p.kind === 'fire' && !p.exploded) explode(st, p);
        }
        st.bells.forEach(function (bell) { if (!bell.hit && dist(p, bell) < p.r + bell.r) { bell.hit = true; st.awake = true; st.score += 200; st.dust += 200; st.shake = 9; } });
      }
      if (p.dead || p.x < -80 || p.x > W + 100 || p.y > H + 100 || st.flightTime > 5) { st.projectile = null; st.phase = 'settling'; st.settle = 0; }
    }
    if (st.awake) { stepBoxes(st, dt); updateBells(st); updateScore(st); }
    if ((!p || st.phase !== 'flight') && st.phase === 'settling') {
      st.settle += dt;
      if (st.settle > (st.shotsLeft <= 0 ? 2.1 : .85)) { st.phase = st.shotsLeft <= 0 ? 'over' : 'ready'; st.projectile = null; }
    }
    st.particles.forEach(function (q) { q.life -= dt; q.vy += 320 * dt; q.x += q.vx * dt; q.y += q.vy * dt; });
    st.particles = st.particles.filter(function (q) { return q.life > 0; });
    if (st.blast) { st.blast.life -= dt; if (st.blast.life <= 0) st.blast = null; }
  }
  function stats(st) {
    return { score: st.score, fallen: st.boxes.filter(function (b) { return b.scored; }).length,
      bells: st.bells.filter(function (b) { return b.hit; }).length, shotsLeft: st.shotsLeft, phase: st.phase };
  }
  return { W: W, H: H, GROUND: GROUND, G: G, PIVOT: PIVOT, ARM: ARM, SLING: SLING, START_THETA: START_THETA,
    RELEASE_MIN: RELEASE_MIN, RELEASE_MAX: RELEASE_MAX, RELEASE_DEFAULT: RELEASE_DEFAULT,
    AMMO: AMMO, WINDS: WINDS, createWorld: createWorld, launch: launch, step: step, tipAt: tipAt, pouchAt: pouchAt,
    simulateRelease: simulateRelease, trajectory: trajectory, center: center, angleOf: angleOf, stats: stats };
});
