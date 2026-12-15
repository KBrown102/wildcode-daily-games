/* 飞镖 · 一套一个准 — 投掷飞镖（普适可玩性优先）
 * 环境无关：纯逻辑函数在 Node 下可被 _smoke.cjs 直接测试；
 * 浏览器入口由文件尾部的 typeof window 守卫触发。
 */
(function (global) {
  'use strict';

  // ===== 常量 / 布局（逻辑坐标系，固定不变；渲染时整体缩放）=====
  const W = 420;
  const H = 680;
  const BOARD = { cx: 210, cy: 205, R: 150 };   // 靶盘
  const START = { x: 210, y: 632 };             // 出手点
  const G = 520;                                 // 重力 px/s^2
  const POWER = 4.3;                             // 拖拽向量 -> 速度 系数
  const MAXDRAG = 175;                           // 最大有效拖拽长度
  const MAXSPEED = POWER * MAXDRAG;
  const DARTS_PER_GAME = 10;                     // 每局镖数
  // 命中环带（红心半径随等级收缩，其余固定）
  const RING_R = [46, 82, 118, 150];
  const RING_PTS = [30, 20, 10, 5];
  const BULL_PTS = 50;

  // ===== 纯函数（无 DOM 依赖，可单测）=====
  // 由出手点按给定初速度（vx,vy）、重力 g、横向风 wind（加速度）飞行，
  // 当轨迹从下往上穿过靶盘的纵向平面 y=BOARD.cy 时记录命中点。
  // 返回 {hit, x, d, t} 或 {hit:false, miss:'fell'|'timeout', t}
  function simulate(vx, vy, opts) {
    opts = opts || {};
    const g = opts.g != null ? opts.g : G;
    const wind = opts.wind || 0;
    const board = opts.board || BOARD;
    const start = opts.start || START;
    const dt = 1 / 120;
    let x = start.x, y = start.y, t = 0;
    let px = x, py = y;
    while (t < 4) {
      px = x; py = y;
      vy += g * dt;
      vx += wind * dt;
      x += vx * dt;
      y += vy * dt;
      t += dt;
      if (py > board.cy && y <= board.cy) {
        const f = (py - board.cy) / (py - y);
        const hx = px + (x - px) * f;
        const d = Math.abs(hx - board.cx);
        return { hit: d <= board.R, x: hx, d: d, t: t };
      }
      if (y > start.y + 6) return { hit: false, miss: 'fell', t: t };
    }
    return { hit: false, miss: 'timeout', t: t };
  }

  // 由命中点距靶心水平距离 d 计算得分与环名（bullR 为当前红心半径）
  function zoneFor(d, bullR) {
    if (d <= bullR) return { pts: BULL_PTS, name: '红心' };
    if (d <= RING_R[0]) return { pts: RING_PTS[0], name: '内环' };
    if (d <= RING_R[1]) return { pts: RING_PTS[1], name: '中环' };
    if (d <= RING_R[2]) return { pts: RING_PTS[2], name: '外环' };
    if (d <= RING_R[3]) return { pts: RING_PTS[3], name: '边环' };
    return { pts: 0, name: '脱靶' };
  }

  // 由角度(自正上方起，正=右)与力度(0..1)得到初速度
  function aimToVel(angle, power) {
    const speed = power * MAXSPEED;
    return { vx: speed * Math.sin(angle), vy: -speed * Math.cos(angle) };
  }

  // 当前等级下的红心半径（越往后越小）
  function bullRadiusForLevel(level) {
    return Math.max(9, 18 - (level - 1) * 1.5);
  }

  // ===== 仅浏览器部分 =====
  if (typeof window === 'undefined') {
    global.__dart = { simulate, zoneFor, aimToVel, bullRadiusForLevel,
      constants: { W, H, BOARD, START, G, POWER, MAXDRAG, MAXSPEED, DARTS_PER_GAME, RING_R, RING_PTS, BULL_PTS } };
    return;
  }

  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  let DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  let viewScale = 1;

  function resize() {
    DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const maxW = Math.min(window.innerWidth, 520);
    const maxH = window.innerHeight;
    viewScale = Math.min(maxW / W, maxH / H);
    const cssW = Math.round(W * viewScale);
    const cssH = Math.round(H * viewScale);
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
  }
  window.addEventListener('resize', resize);

  // ===== 音频（WebAudio 合成，五声音阶）=====
  let actx = null, muted = false;
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880.00]; // C D E G A
  function ensureAudio() {
    if (!actx) {
      try { actx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) { actx = null; }
    }
    if (actx && actx.state === 'suspended') actx.resume();
  }
  function tone(freq, dur, type, vol) {
    if (muted || !actx) return;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    const v = vol == null ? 0.18 : vol;
    g.gain.setValueAtTime(0.0001, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(v, actx.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(); o.stop(actx.currentTime + dur + 0.02);
  }
  function soundHit(zoneIdx) { // zoneIdx 0(红心)..4(边环)
    const f = PENTA[Math.min(4, zoneIdx)] * (zoneIdx === 0 ? 2 : 1);
    tone(f, 0.35, 'triangle', 0.2);
    if (zoneIdx === 0) tone(f * 1.5, 0.5, 'sine', 0.16);
  }
  function soundMiss() { tone(160, 0.3, 'sine', 0.14); }
  function soundThrow() { tone(330, 0.12, 'sine', 0.1); }
  function soundCombo() { tone(987.77, 0.25, 'triangle', 0.16); }

  // ===== 游戏状态 =====
  const game = {
    phase: 'ready',            // ready | aim | fly | settle | over
    score: 0,
    best: 0,
    level: 1,
    dartsLeft: DARTS_PER_GAME,
    combo: 0,
    aim: { angle: 0, power: 0.72 },
    wind: 0,                   // 当前风（加速度，px/s^2），每次出手前刷新
    dart: null,                // 飞行中的镖
    trail: [],
    settleT: 0,
    popup: null,               // {text, x, y, t, color}
    bullR: 18,
    dragging: false,
    dragStart: null,
    dragCur: null,
  };

  try { game.best = parseInt(localStorage.getItem('dartboard_best') || '0', 10) || 0; } catch (e) {}

  function newWind() {
    const mag = Math.min(60, 8 + (game.level - 1) * 7);
    const sign = Math.random() < 0.5 ? -1 : 1;
    game.wind = sign * mag * (0.5 + Math.random() * 0.5);
  }

  function startGame() {
    game.phase = 'aim';
    game.score = 0;
    game.level = 1;
    game.dartsLeft = DARTS_PER_GAME;
    game.combo = 0;
    game.bullR = bullRadiusForLevel(1);
    game.dart = null;
    game.trail = [];
    game.popup = null;
    newWind();
    hideOverlays();
    ensureAudio();
  }

  function nextDart() {
    game.dartsLeft--;
    if (game.dartsLeft <= 0) {
      game.phase = 'over';
      if (game.score > game.best) {
        game.best = game.score;
        try { localStorage.setItem('dartboard_best', String(game.best)); } catch (e) {}
      }
      showOver();
      return;
    }
    game.level = 1 + Math.floor(game.score / 120);
    game.bullR = bullRadiusForLevel(game.level);
    newWind();
    game.dart = null;
    game.trail = [];
    game.phase = 'aim';
  }

  function launch() {
    if (game.phase !== 'aim') return;
    const v = aimToVel(game.aim.angle, game.aim.power);
    game.dart = { x: START.x, y: START.y, vx: v.vx, vy: v.vy, wind: game.wind };
    game.trail = [];
    game.phase = 'fly';
    game.dragging = false;
    soundThrow();
  }

  function resolveThrow(hitX, d, hit) {
    let pts = 0, name = '脱靶', zoneIdx = 4;
    if (hit) {
      const z = zoneFor(d, game.bullR);
      pts = z.pts; name = z.name;
      zoneIdx = d <= game.bullR ? 0 : (RING_R.indexOf(Math.min(RING_R.filter(r => d <= r)[0], RING_R[3])) >= 0 ? RING_R.indexOf(RING_R.filter(r => d <= r)[0]) + 1 : 4);
    }
    if (pts >= 20) {
      game.combo++;
      const mult = 1 + Math.min(game.combo, 5) * 0.2;
      pts = Math.round(pts * mult);
      if (game.combo >= 2) soundCombo();
    } else {
      game.combo = 0;
    }
    game.score += pts;
    // 反馈
    const mx = hit ? hitX : (hitX != null ? hitX : START.x);
    if (hit && pts > 0) {
      game.popup = { text: '+' + pts + (name === '红心' ? ' 红心!' : ' ' + name), x: mx, y: BOARD.cy, t: 1.1, color: name === '红心' ? '#FFD54F' : '#FFF' };
      soundHit(zoneIdx);
    } else {
      game.popup = { text: '脱靶', x: START.x, y: START.y - 30, t: 0.9, color: '#90A4AE' };
      soundMiss();
    }
    game.phase = 'settle';
    game.settleT = 0.55;
  }

  // ===== 主循环 =====
  let lastT = 0;
  function frame(ts) {
    const dt = Math.min(0.05, lastT ? (ts - lastT) / 1000 : 0.016);
    lastT = ts;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  function update(dt) {
    if (game.popup) {
      game.popup.t -= dt;
      if (game.popup.t <= 0) game.popup = null;
    }
    if (game.phase === 'fly' && game.dart) {
      const dart = game.dart;
      const g = G, wind = dart.wind;
      // 子步进防穿透
      const steps = 4;
      const sdt = dt / steps;
      for (let i = 0; i < steps; i++) {
        const py = dart.y;
        dart.vy += g * sdt;
        dart.vx += wind * sdt;
        dart.x += dart.vx * sdt;
        dart.y += dart.vy * sdt;
        if (py > BOARD.cy && dart.y <= BOARD.cy) {
          const f = (py - BOARD.cy) / (py - dart.y);
          const hx = dart.x - dart.vx * sdt + (dart.vx * sdt) * f;
          const d = Math.abs(hx - BOARD.cx);
          game.dart = null;
          resolveThrow(hx, d, d <= BOARD.R);
          return;
        }
        if (dart.y > START.y + 6) {
          game.dart = null;
          resolveThrow(null, 9999, false);
          return;
        }
      }
      game.trail.push({ x: dart.x, y: dart.y });
      if (game.trail.length > 14) game.trail.shift();
    } else if (game.phase === 'settle') {
      game.settleT -= dt;
      if (game.settleT <= 0) nextDart();
    }
  }

  // ===== 渲染 =====
  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // 背景：夜蓝渐变
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1b2a4a');
    bg.addColorStop(1, '#0e1626');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    drawBoard();
    drawThrower();
    if (game.phase === 'aim') drawAim();
    drawDartTrail();
    drawDart();
    drawHUD();
    drawPopup();
  }

  function drawBoard() {
    const { cx, cy, R } = BOARD;
    // 外圈底
    ctx.save();
    ctx.translate(cx, cy);
    // 靶盘底色
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fillStyle = '#2b3b5e'; ctx.fill();
    // 环带（交替色）
    const ringColors = ['#3a4f7a', '#e8eef7', '#3a4f7a', '#e8eef7'];
    let rOuter = R;
    for (let i = 0; i < RING_R.length; i++) {
      const rInner = i === 0 ? game.bullR : RING_R[i - 1];
      ctx.beginPath();
      ctx.arc(0, 0, (rOuter + rInner) / 2, 0, Math.PI * 2);
      ctx.lineWidth = rOuter - rInner;
      ctx.strokeStyle = ringColors[i];
      ctx.stroke();
      rOuter = RING_R[i];
    }
    // 红心
    ctx.beginPath(); ctx.arc(0, 0, game.bullR, 0, Math.PI * 2);
    ctx.fillStyle = '#e2574c'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#ffd2cc'; ctx.stroke();
    // 细十字准线
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-R, 0); ctx.lineTo(R, 0); ctx.moveTo(0, -R); ctx.lineTo(0, R); ctx.stroke();
    // 悬挂绳
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.moveTo(0, -R); ctx.lineTo(0, -R - 40); ctx.stroke();
    ctx.restore();
  }

  function drawThrower() {
    // 出手台
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, START.y + 14, W, H - START.y - 14);
    // 出手点
    ctx.beginPath(); ctx.arc(START.x, START.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#FFD54F'; ctx.fill();
  }

  function drawAim() {
    const v = aimToVel(game.aim.angle, game.aim.power);
    const sim = simulate(v.vx, v.vy, { wind: game.wind, board: BOARD, start: START });
    // 虚线预测轨迹
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = sim.hit ? 'rgba(255,213,79,0.85)' : 'rgba(144,164,174,0.7)';
    ctx.lineWidth = 2;
    // 用模拟步进取点
    let x = START.x, y = START.y, vx = v.vx, vy = v.vy;
    const dt = 1 / 60; let px, py;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let i = 0; i < 240; i++) {
      px = x; py = y;
      vy += G * dt; vx += game.wind * dt;
      x += vx * dt; y += vy * dt;
      if (py > BOARD.cy && y <= BOARD.cy) { ctx.lineTo(x, y); break; }
      if (y > START.y + 6) { ctx.lineTo(x, y); break; }
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    // 落点标记
    if (sim.hit) {
      ctx.beginPath(); ctx.arc(sim.x, BOARD.cy, 7, 0, Math.PI * 2);
      ctx.strokeStyle = '#FFD54F'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
    // 力度指示（出手点旁小弧）
    ctx.save();
    ctx.translate(START.x, START.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 16, -Math.PI / 2, -Math.PI / 2 + game.aim.power * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    drawWindArrow();
  }

  function drawWindArrow() {
    if (Math.abs(game.wind) < 1) return;
    const y = 60, x0 = W / 2, len = 14 + Math.abs(game.wind) * 0.9;
    const dir = game.wind > 0 ? 1 : -1;
    ctx.save();
    ctx.strokeStyle = 'rgba(129,212,250,0.9)';
    ctx.fillStyle = 'rgba(129,212,250,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x0 - len / 2 * dir, y); ctx.lineTo(x0 + len / 2 * dir, y); ctx.stroke();
    const ax = x0 + len / 2 * dir;
    ctx.beginPath();
    ctx.moveTo(ax, y); ctx.lineTo(ax - 6 * dir, y - 4); ctx.lineTo(ax - 6 * dir, y + 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(129,212,250,0.8)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('风', x0, y - 10);
    ctx.restore();
  }

  function drawDartTrail() {
    for (let i = 0; i < game.trail.length; i++) {
      const p = game.trail[i];
      const a = (i + 1) / game.trail.length * 0.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,213,79,' + a + ')';
      ctx.fill();
    }
  }

  function drawDart() {
    let d = game.dart;
    let x, y, ang;
    if (d) { x = d.x; y = d.y; ang = Math.atan2(d.vy, d.vx); }
    else if (game.phase === 'aim') { x = START.x; y = START.y; ang = game.aim.angle - Math.PI / 2; }
    else return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang + Math.PI / 2);
    // 镖身
    ctx.fillStyle = '#FFD54F';
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(3, 6); ctx.lineTo(-3, 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#cfd8e3';
    ctx.fillRect(-1.5, 4, 3, 7);
    ctx.restore();
  }

  function drawHUD() {
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('得分 ' + game.score, 14, 26);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText('最佳 ' + game.best, 14, 42);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('第 ' + game.level + ' 关', W - 14, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('剩 ' + game.dartsLeft + ' 镖', W - 14, 40);

    if (game.combo >= 2) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFD54F';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText('连击 ×' + game.combo, W / 2, 26);
    }
    ctx.restore();
  }

  function drawPopup() {
    if (!game.popup) return;
    const p = game.popup;
    ctx.save();
    ctx.globalAlpha = Math.min(1, p.t);
    ctx.fillStyle = p.color;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.text, p.x, p.y - (1.1 - p.t) * 30);
    ctx.restore();
  }

  // ===== 输入 =====
  function toLocal(e) {
    const rect = canvas.getBoundingClientRect();
    const cx = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    const cy = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
    return { x: cx / viewScale, y: cy / viewScale };
  }

  function onDown(e) {
    if (game.phase !== 'aim') return;
    ensureAudio();
    const p = toLocal(e);
    game.dragging = true;
    game.dragStart = p;
    game.dragCur = p;
    e.preventDefault();
  }
  function onMove(e) {
    if (!game.dragging) return;
    const p = toLocal(e);
    game.dragCur = p;
    let dx = p.x - game.dragStart.x;
    let dy = p.y - game.dragStart.y;
    let vx0 = -dx, vy0 = -dy;                 // 弹弓：发射方向与拖拽相反
    let mag = Math.hypot(vx0, vy0);
    // [ChargeControl] 满蓄力 = 屏幕短边*0.34（换算到局部坐标），不再写死 175
    const MAXDRAG = Math.min(canvas.clientWidth, canvas.clientHeight) * 0.34 / viewScale;
    if (mag > MAXDRAG) { vx0 = vx0 / mag * MAXDRAG; vy0 = vy0 / mag * MAXDRAG; mag = MAXDRAG; }
    game.aim.angle = Math.atan2(vx0, -vy0);
    game.aim.power = Math.max(0.12, mag / MAXDRAG);
    e.preventDefault();
  }
  function onUp(e) {
    if (!game.dragging) return;
    game.dragging = false;
    const dx = game.dragCur.x - game.dragStart.x;
    const dy = game.dragCur.y - game.dragStart.y;
    if (Math.hypot(dx, dy) > 6) launch();
    e.preventDefault();
  }

  canvas.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  canvas.addEventListener('touchstart', onDown, { passive: false });
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onUp, { passive: false });

  window.addEventListener('keydown', function (e) {
    if (game.phase === 'ready' || game.phase === 'over') {
      if (e.key === 'Enter' || e.key === ' ') { startGame(); e.preventDefault(); }
      return;
    }
    if (game.phase === 'aim') {
      if (e.key === 'ArrowLeft') { game.aim.angle -= 0.05; e.preventDefault(); }
      else if (e.key === 'ArrowRight') { game.aim.angle += 0.05; e.preventDefault(); }
      else if (e.key === 'ArrowUp') { game.aim.power = Math.min(1, game.aim.power + 0.04); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { game.aim.power = Math.max(0.12, game.aim.power - 0.04); e.preventDefault(); }
      else if (e.key === ' ') { launch(); e.preventDefault(); }
    }
  });

  // ===== HTML 覆盖层 =====
  const elStart = document.getElementById('start');
  const elOver = document.getElementById('over');
  const elOverScore = document.getElementById('overScore');
  const elOverBest = document.getElementById('overBest');
  const elMute = document.getElementById('mute');
  function hideOverlays() { elStart.classList.add('hidden'); elOver.classList.add('hidden'); }
  function showOver() {
    elOverScore.textContent = '本局 ' + game.score;
    elOverBest.textContent = '最佳 ' + game.best;
    elOver.classList.remove('hidden');
  }
  document.getElementById('startBtn').addEventListener('click', startGame);
  document.getElementById('againBtn').addEventListener('click', startGame);
  elMute.addEventListener('click', function () {
    muted = !muted;
    elMute.textContent = muted ? '声音 关' : '声音 开';
    elMute.classList.toggle('off', muted);
  });

  resize();
  requestAnimationFrame(frame);

})(typeof window !== 'undefined' ? window : globalThis);
