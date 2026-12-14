/* =============================================================================
 * ChargeControl —— 拖动蓄力通用件（single source of truth）
 * -----------------------------------------------------------------------------
 * 解决「拖动蓄力类游戏」三大经典坑：
 *   1. 满蓄力距离写死像素      → 小屏拉不满、大屏太灵敏、跨设备手感漂移
 *   2. 拖动只绑 canvas 元素    → 指针拖出画面就断，蓄力卡在半路（"拖不到最高"）
 *   3. 锚点死钉角落 / 发射点   → 往角落方向拖被屏幕裁短，永远拉不满
 *
 * 三条修正（所有拖动蓄力游戏统一遵循）：
 *   A. 满蓄力距离归一化：maxPull = min(视口宽, 视口高) * 0.34
 *      —— 相对屏幕、不写死 px；任何设备拉满所需绝对距离都合理
 *   B. move / up / cancel 全绑 window（不只 canvas），拖出画面也持续更新、松手也生效
 *   C. 锚点优先用「按下点」（虚拟摇杆式，任意位置按下都能 360° 拉满）；
 *      球类游戏发射点是物理对象（球）时，至少保证 A+B，让任何方向都能拉满
 *
 * ⚠️ daily-games 游戏必须「单文件 / 零依赖 / 文件夹自包含」，
 *    请勿让游戏 import 本文件！请把下方 create() 工厂（或核心逻辑）直接复制进
 *    对应游戏的 <script> 内联。本文件只作 source of truth + 可独立验证的 demo。
 * ============================================================================= */
window.ChargeControl = (function () {
  function defaultScreenOf(e) {
    const t = e.touches && e.touches[0];
    return { x: t ? t.clientX : e.clientX, y: t ? t.clientY : e.clientY };
  }

  // opts:
  //   canvas        画布元素
  //   toLocal(e)    把事件转成游戏本地坐标 {x,y}（世界/虚拟坐标）
  //   getAnchor(e)  返回锚点本地坐标 {x,y}；默认 = 按下点的本地坐标（动态锚点）
  //   screenOf(e)   返回屏幕坐标（默认兼容 mouse/touch）
  //   onAim(dir,power)   蓄力中回调，dir={x,y} 单位向量，power∈[0,1]
  //   onRelease(dir,power) 松手回调（已判定 power>=minPower 才触发发射）
  //   onStart(e)    按下开始回调（如播放音效 / 切换状态）
  //   minPower      最小有效力度（默认 0.06，低于则视为取消）
  //   maxPullRatio  满蓄力占视口短边比例（默认 0.34）
  //   reverse       弹弓模式：发射方向 = 拖动方向取反（默认 false）
  function create(opts) {
    const cv = opts.canvas;
    const toLocal = opts.toLocal;
    const getAnchor = opts.getAnchor || ((e) => toLocal(e));
    const screenOf = opts.screenOf || defaultScreenOf;
    const onAim = opts.onAim || function () {};
    const onRelease = opts.onRelease || function () {};
    const onStart = opts.onStart || function () {};
    const minPower = opts.minPower != null ? opts.minPower : 0.06;
    const ratio = opts.maxPullRatio != null ? opts.maxPullRatio : 0.34;
    const reverse = !!opts.reverse;

    let aiming = false, downScreen = null, anchorLocal = null;
    let dir = { x: 1, y: 0 }, power = 0;

    function maxPull() {
      const r = cv.getBoundingClientRect();
      return Math.min(r.width, r.height) * ratio;
    }
    function compute(e) {
      const p = toLocal(e);
      const a = anchorLocal;
      let dx = p.x - a.x, dy = p.y - a.y;
      if (reverse) { dx = -dx; dy = -dy; }
      const len = Math.hypot(dx, dy) || 1;
      dir = { x: dx / len, y: dy / len };
      const spd = Math.hypot(screenOf(e).x - downScreen.x, screenOf(e).y - downScreen.y);
      power = Math.max(0, Math.min(1, spd / maxPull()));
      onAim(dir, power);
    }
    function onDown(e) {
      aiming = true;
      downScreen = screenOf(e);
      anchorLocal = getAnchor(e);
      try { onStart(e); } catch (_) {}
      compute(e);
    }
    function onMove(e) {
      if (!aiming) return;
      if (e.cancelable) e.preventDefault();
      compute(e);
    }
    function onUp(e) {
      if (!aiming) return;
      aiming = false;
      if (power >= minPower) onRelease(dir, power);
    }

    // B. 事件绑定：down 绑 canvas（只在画布上起手），move/up/cancel 绑 window
    cv.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', () => { aiming = false; });
    // 老浏览器 / 触屏回退（统一 pointer 事件即可，这两行可选）
    cv.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    cv.addEventListener('touchstart', onDown, { passive: false });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);

    return {
      get aiming() { return aiming; },
      get power() { return power; },
      get dir() { return dir; },
      maxPull,
      setRatio(r) { /* 预留 */ }
    };
  }

  return { create };
})();

/* ----------------------------- 迁移示例 -----------------------------
 * 把下面「游戏内联写法」粘进你的游戏即可（不要 import 本文件）：
 *
 *   // [ChargeControl] 满蓄力归一化 + move 绑 window + 动态锚点
 *   let downScreen = null, curScreen = null;
 *   function screenOf(e){ return { x:(e.touches?e.touches[0].clientX:e.clientX),
 *                                 y:(e.touches?e.touches[0].clientY:e.clientY) }; }
 *   function aimPowerFromScreen(){
 *     const r = cv.getBoundingClientRect();
 *     return Math.max(0, Math.min(1,
 *       Math.hypot(curScreen.x-downScreen.x, curScreen.y-downScreen.y)
 *       / (Math.min(r.width, r.height) * 0.34)));
 *   }
 *   // move/up 绑 window（不只 canvas）；方向仍用世界坐标，power 用屏幕像素距离
 * ----------------------------------------------------------------------
 */
