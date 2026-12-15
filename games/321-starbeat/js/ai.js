/*
 * 321-starbeat AI 策略（浏览器内，供探针 setAuto 调用）
 * 与 _smoke321.cjs 验证逻辑一致：strong 锯齿扫场清全场，random 乱打接不到球。
 */
(function (global) {
  "use strict";
  function strong(st) {
    if (st.state === "aim") return { launch: true, aimDelta: 0.3 };
    const o = st.orb, p = st.paddle;
    let tb = null, by = -1;
    for (const b of st.bricks) { if (b.alive && b.y + b.h > by) { by = b.y + b.h; tb = b; } }
    const tx = tb ? tb.x + tb.w / 2 : o.x;
    const dx = tx - o.x;
    const ramp = (st.time * 0.13) % 1;
    let sweep = ramp * 0.9 - 0.45;
    let offset = sweep * (p.w / 2);
    if (Math.abs(dx) > 30) offset += -Math.sign(dx) * (p.w / 2) * 0.2;
    offset = Math.max(-p.w / 2 * 0.92, Math.min(p.w / 2 * 0.92, offset));
    return { paddleX: o.x + offset, pulse: st.charged };
  }
  function random(st) {
    // 探针用不到，保留接口
    if (st.state === "aim") return { launch: Math.random() < 0.2 };
    return { paddleX: Math.random() * global.Game321.W };
  }
  global.Game321AI = { strong: strong, random: random };
})(typeof window !== "undefined" ? window : globalThis);
