/* 月圃 · 几何与光线追踪核心（浏览器 + Node 双端共用） */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else root.GEO = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const W = 800, H = 600;
  const MIRROR_LEN = 96;
  const SEED_LIT_R = 26;   // 光束照到种子的判定半径
  const MAX_BOUNCE = 9;
  const EPS = 0.5;

  function norm(v) {
    const l = Math.hypot(v.x, v.y) || 1;
    return { x: v.x / l, y: v.y / l };
  }
  // 方向 d 关于镜面方向 u 的反射：d' = 2(d·u)u - d
  function reflect(d, u) {
    const k = 2 * (d.x * u.x + d.y * u.y);
    return { x: k * u.x - d.x, y: k * u.y - d.y };
  }
  function mirrorEnds(m) {
    const rad = (m.a * Math.PI) / 180;
    const ux = Math.cos(rad), uy = Math.sin(rad);
    const h = MIRROR_LEN / 2;
    return {
      ax: m.x - ux * h, ay: m.y - uy * h,
      bx: m.x + ux * h, by: m.y + uy * h,
      ux, uy,
    };
  }
  // 射线 p + t*d 与线段 a-b 交点，返回 t 或 null
  function raySegment(px, py, dx, dy, ax, ay, bx, by) {
    const rx = bx - ax, ry = by - ay;
    const den = dx * ry - dy * rx;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((ax - px) * ry - (ay - py) * rx) / den;
    const s = ((ax - px) * dy - (ay - py) * dx) / den;
    if (t > EPS && s >= 0 && s <= 1) return t;
    return null;
  }
  // 射线与圆（圆心 cx,cy 半径 r），返回最近 t 或 null
  function rayCircle(px, py, dx, dy, cx, cy, r) {
    const ox = px - cx, oy = py - cy;
    const b = ox * dx + oy * dy;
    const c = ox * ox + oy * oy - r * r;
    const disc = b * b - c;
    if (disc < 0) return null;
    const sq = Math.sqrt(disc);
    const t1 = -b - sq, t2 = -b + sq;
    if (t1 > EPS) return t1;
    if (t2 > EPS) return t2;
    return null;
  }
  // 点到线段距离
  function distPointSeg(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay;
    const wx = px - ax, wy = py - ay;
    const len2 = vx * vx + vy * vy || 1;
    let t = (wx * vx + wy * vy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  }
  // 射线与画布边界（0..W / 0..H）最近交点 t
  function rayBounds(px, py, dx, dy) {
    let t = Infinity;
    if (dx > 1e-9) t = Math.min(t, (W - px) / dx);
    if (dx < -1e-9) t = Math.min(t, (0 - px) / dx);
    if (dy > 1e-9) t = Math.min(t, (H - py) / dy);
    if (dy < -1e-9) t = Math.min(t, (0 - py) / dy);
    return t === Infinity ? null : t;
  }

  /**
   * 追踪月光。level: {moon:{x,y,r}, dir, seeds:[{x,y}], rocks:[{x,y,r}]}
   * mirrors: [{x,y,a}]
   * 返回 { path:[{x,y}...], lit:Set(种子下标), bounces, hitMoon }
   */
  function traceBeam(level, mirrors) {
    const d0 = norm(level.dir);
    let px = level.moon.x + d0.x * (level.moon.r + 6);
    let py = level.moon.y + d0.y * (level.moon.r + 6);
    let dx = d0.x, dy = d0.y;
    const path = [{ x: px, y: py }];
    const lit = new Set();
    let bounces = 0, hitMoon = false, lastMirror = -1;

    for (let step = 0; step < MAX_BOUNCE; step++) {
      let bestT = rayBounds(px, py, dx, dy);
      let bestKind = "wall", bestIdx = -1;
      if (bestT === null) bestT = 2000;

      mirrors.forEach((m, i) => {
        if (i === lastMirror) return;
        const e = mirrorEnds(m);
        const t = raySegment(px, py, dx, dy, e.ax, e.ay, e.bx, e.by);
        if (t !== null && t < bestT) { bestT = t; bestKind = "mirror"; bestIdx = i; }
      });
      (level.rocks || []).forEach((r) => {
        const t = rayCircle(px, py, dx, dy, r.x, r.y, r.r);
        if (t !== null && t < bestT) { bestT = t; bestKind = "rock"; bestIdx = -1; }
      });
      // 反弹后才可能照回月亮
      if (bounces > 0) {
        const t = rayCircle(px, py, dx, dy, level.moon.x, level.moon.y, level.moon.r);
        if (t !== null && t < bestT) { bestT = t; bestKind = "moon"; bestIdx = -1; }
      }

      const qx = px + dx * bestT, qy = py + dy * bestT;
      // 本段光路照亮哪些种子（种子不挡光）
      level.seeds.forEach((s, i) => {
        if (distPointSeg(s.x, s.y, px, py, qx, qy) < SEED_LIT_R) lit.add(i);
      });
      path.push({ x: qx, y: qy });

      if (bestKind === "mirror") {
        const e = mirrorEnds(mirrors[bestIdx]);
        const nd = reflect({ x: dx, y: dy }, { x: e.ux, y: e.uy });
        dx = nd.x; dy = nd.y;
        px = qx; py = qy;
        bounces++; lastMirror = bestIdx;
        continue;
      }
      if (bestKind === "moon") hitMoon = true;
      break; // wall / rock / moon 都终止
    }
    return { path, lit, bounces, hitMoon };
  }

  return { W, H, MIRROR_LEN, SEED_LIT_R, norm, reflect, mirrorEnds, raySegment, rayCircle, distPointSeg, traceBeam };
});
