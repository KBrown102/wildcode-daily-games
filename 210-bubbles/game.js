/* 泡泡 · 轻轻一碰 — 泡泡龙式消除（普适可玩性优先）
 * 环境无关：纯逻辑函数在 Node 下可被 _smoke.cjs 直接测试；
 * 浏览器入口由文件尾部的 typeof window 守卫触发。
 */
(function (global) {
  'use strict';

  // ===== 常量 / 布局（逻辑坐标系，固定不变；渲染时整体缩放）=====
  const COLS = 11;
  const R = 18;                       // 泡泡半径
  const RH = R * Math.sqrt(3);        // 行高（六边形错位）
  const W = (COLS + 1) * 2 * R;       // 432
  const H = 720;
  const GRID_TOP = 44;                // 顶部 HUD 区
  const SHOOTER_Y = H - 64;           // 发射器 y
  const DANGER_Y = SHOOTER_Y - 78;    // 警戒线（越过即结算）
  const ROWS = 18;
  const PALETTE = ['#E57373', '#FBC02D', '#81C784', '#64B5F6', '#BA68C8'];
  const SHOTS_PER_ROW = 6;            // 每发 N 枪顶部补一行
  const SPEED = 620;                  // 飞行速度 px/s
  const MAX_LEVEL_ROWS = 9;

  // ===== 纯函数（无 DOM 依赖，可单测）=====
  function cellCenter(r, c) {
    const x = (r % 2 === 0 ? R : 2 * R) + c * 2 * R;
    const y = GRID_TOP + R + r * RH;
    return { x, y };
  }

  function neighbors(r, c) {
    const even = (r % 2 === 0);
    const list = [[r, c - 1], [r, c + 1]];
    if (even) {
      list.push([r - 1, c - 1], [r - 1, c], [r + 1, c - 1], [r + 1, c]);
    } else {
      list.push([r - 1, c], [r - 1, c + 1], [r + 1, c], [r + 1, c + 1]);
    }
    return list.filter(([rr, cc]) => rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS);
  }

  function makeGrid() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function floodMatch(grid, r, c) {
    const color = grid[r][c];
    if (!color) return [];
    const seen = new Set();
    const stack = [[r, c]];
    const out = [];
    seen.add(r + ',' + c);
    while (stack.length) {
      const [cr, cc] = stack.pop();
      out.push([cr, cc]);
      for (const [nr, nc] of neighbors(cr, cc)) {
        const key = nr + ',' + nc;
        if (!seen.has(key) && grid[nr][nc] === color) {
          seen.add(key);
          stack.push([nr, nc]);
        }
      }
    }
    return out;
  }

  function findFloating(grid) {
    const visited = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
    const stack = [];
    for (let c = 0; c < COLS; c++) {
      if (grid[0][c]) { stack.push([0, c]); visited[0][c] = true; }
    }
    while (stack.length) {
      const [cr, cc] = stack.pop();
      for (const [nr, nc] of neighbors(cr, cc)) {
        if (!visited[nr][nc] && grid[nr][nc]) { visited[nr][nc] = true; stack.push([nr, nc]); }
      }
    }
    const floating = [];
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        if (grid[r][c] && !visited[r][c]) floating.push([r, c]);
    return floating;
  }

  function snapCell(grid, x, y) {
    let ref = null, refD = Infinity;
    const approxRow = Math.round((y - GRID_TOP - R) / RH);
    for (let r = Math.max(0, approxRow - 3); r <= Math.min(ROWS - 1, approxRow + 3); r++) {
      for (let c = 0; c < COLS; c++) {
        const cc = cellCenter(r, c);
        const d = (cc.x - x) ** 2 + (cc.y - y) ** 2;
        if (d < refD) { refD = d; ref = { r, c }; }
      }
    }
    if (ref && !grid[ref.r][ref.c]) return ref;
    const cand = ref ? neighbors(ref.r, ref.c).concat([[ref.r, ref.c]]) : [];
    let best = null, bestD = Infinity;
    for (const [r, c] of cand) {
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) continue;
      if (grid[r][c]) continue;
      const cc = cellCenter(r, c);
      const d = (cc.x - x) ** 2 + (cc.y - y) ** 2;
      if (d < bestD) { bestD = d; best = { r, c }; }
    }
    return best;
  }

  const API = {
    COLS, R, RH, W, H, GRID_TOP, SHOOTER_Y, DANGER_Y, ROWS, PALETTE, SHOTS_PER_ROW, SPEED, MAX_LEVEL_ROWS,
    cellCenter, neighbors, makeGrid, floodMatch, findFloating, snapCell, createGame
  };

  // ===== 浏览器游戏 =====
  function createGame(canvas) {
    const ctx = canvas.getContext('2d');
    let dpr = 1, scale = 1;

    let grid = makeGrid();
    let ball = null;                  // 飞行中的泡泡
    let currentColor = PALETTE[0];
    let nextColor = PALETTE[1];
    let score = 0, best = 0, level = 1, combo = 0, shotsSinceRow = 0;
    let state = 'ready';              // 'ready' | 'over'
    let aim = { x: 0, y: -1 };
    let particles = [];
    let flashText = '', flashT = 0;
    let soundOn = true;
    let aiming = false;
    const muteBtn = { x: W - 38, y: 10, w: 26, h: 26 };
    let restartBtn = { x: 0, y: 0, w: 0, h: 0 };

    // ---- 工具 ----
    function hexToRgb(h) {
      h = h.replace('#', '');
      return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
    }
    function lighten(h, amt) {
      const [r, g, b] = hexToRgb(h);
      const m = v => Math.round(v + (255 - v) * amt);
      return `rgb(${m(r)},${m(g)},${m(b)})`;
    }
    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
    function inRect(p, b) {
      return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
    }

    // ---- 声音 ----
    let actx = null;
    function audio() {
      if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } }
      return actx;
    }
    function blip(freq, dur, type, vol) {
      if (!soundOn) return;
      const a = audio(); if (!a) return;
      try {
        const o = a.createOscillator(), g = a.createGain();
        o.type = type || 'sine'; o.frequency.value = freq;
        g.gain.value = vol || 0.08;
        o.connect(g); g.connect(a.destination);
        const t = a.currentTime;
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.start(t); o.stop(t + dur + 0.02);
      } catch (e) { }
    }
    const PENTA = [523, 587, 659, 784, 880];
    function playShoot() { blip(420, 0.08, 'triangle', 0.05); }
    function playPop(n) { blip(PENTA[Math.min(PENTA.length - 1, (n || 1) - 1)], 0.13, 'sine', 0.09); }
    function playDrop() { blip(988, 0.12, 'sine', 0.06); }

    // ---- 颜色 ----
    function randomPalette() { return PALETTE[(Math.random() * PALETTE.length) | 0]; }
    function randomBoardColor() {
      const set = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++)
        if (grid[r][c] && set.indexOf(grid[r][c]) < 0) set.push(grid[r][c]);
      if (!set.length) return randomPalette();
      return set[(Math.random() * set.length) | 0];
    }

    // ---- 局内状态 ----
    function loadBest() {
      try { const v = parseInt(localStorage.getItem('bubbles_best') || '0', 10); return isNaN(v) ? 0 : v; }
      catch (e) { return 0; }
    }
    function saveBest() { try { localStorage.setItem('bubbles_best', String(best)); } catch (e) { } }

    function fillInitial(lv) {
      const rows = Math.min(MAX_LEVEL_ROWS, 5 + (lv - 1));
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < COLS; c++)
          grid[r][c] = randomPalette();
    }

    function resetGame() {
      grid = makeGrid();
      ball = null;
      score = 0; level = 1; combo = 0; shotsSinceRow = 0;
      best = loadBest();
      particles = [];
      flashT = 0;
      state = 'ready';
      fillInitial(level);
      currentColor = randomBoardColor();
      nextColor = randomBoardColor();
    }

    function bubblesBelowDanger() {
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++)
        if (grid[r][c]) { const cc = cellCenter(r, c); if (cc.y > DANGER_Y) return true; }
      return false;
    }
    function boardEmpty() {
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++)
        if (grid[r][c]) return false;
      return true;
    }

    function spawnPop(center, color) {
      particles.push({ type: 'pop', x: center.x, y: center.y, color, t: 0, life: 0.4 });
    }
    function spawnDrop(center, color) {
      particles.push({
        type: 'drop', x: center.x, y: center.y, color,
        vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 40, t: 0, life: 1.2
      });
      playDrop();
    }

    function addTopRow() {
      for (let r = ROWS - 1; r >= 1; r--)
        for (let c = 0; c < COLS; c++) grid[r][c] = grid[r - 1][c];
      for (let c = 0; c < COLS; c++) grid[0][c] = randomPalette();
    }

    function levelClear() {
      level++;
      score += 100 * level;
      if (score > best) { best = score; saveBest(); }
      combo = 0; shotsSinceRow = 0;
      fillInitial(level);
      currentColor = randomBoardColor();
      nextColor = randomBoardColor();
      flashText = '第 ' + level + ' 关';
      flashT = 1.2;
    }

    function gameOver() {
      state = 'over';
      if (score > best) { best = score; saveBest(); }
    }

    function resolvePlacement(placed) {
      const cluster = floodMatch(grid, placed.r, placed.c);
      if (cluster.length >= 3) {
        for (const [r, c] of cluster) { spawnPop(cellCenter(r, c), grid[r][c]); grid[r][c] = null; }
        combo++;
        score += Math.round(10 * cluster.length * (1 + 0.5 * (combo - 1)));
        playPop(cluster.length);
        const floating = findFloating(grid);
        if (floating.length) {
          for (const [r, c] of floating) { spawnDrop(cellCenter(r, c), grid[r][c]); grid[r][c] = null; }
          score += 20 * floating.length;
        }
        if (score > best) { best = score; saveBest(); }
      } else {
        combo = 0;
      }

      if (boardEmpty()) { levelClear(); return; }

      if (shotsSinceRow >= SHOTS_PER_ROW) {
        shotsSinceRow = 0;
        addTopRow();
        if (bubblesBelowDanger()) { gameOver(); return; }
      }
    }

    function placeBall() {
      const cell = snapCell(grid, ball.x, ball.y);
      const color = ball.color;
      ball = null;
      if (!cell || grid[cell.r][cell.c]) { return; }
      grid[cell.r][cell.c] = color;
      resolvePlacement({ r: cell.r, c: cell.c });
    }

    function stepBall(dt) {
      const steps = Math.max(1, Math.ceil((SPEED * dt) / (R * 0.5)));
      const sdt = dt / steps;
      for (let i = 0; i < steps; i++) {
        ball.x += ball.vx * sdt;
        ball.y += ball.vy * sdt;
        if (ball.x < R) { ball.x = R; ball.vx = Math.abs(ball.vx); }
        if (ball.x > W - R) { ball.x = W - R; ball.vx = -Math.abs(ball.vx); }
        if (ball.y - R <= GRID_TOP) { placeBall(); return; }
        let hit = false;
        for (let r = 0; r < ROWS && !hit; r++) {
          for (let c = 0; c < COLS; c++) {
            if (!grid[r][c]) continue;
            const cc = cellCenter(r, c);
            const dx = ball.x - cc.x, dy = ball.y - cc.y;
            if (dx * dx + dy * dy <= (2 * R - 0.5) * (2 * R - 0.5)) { hit = true; break; }
          }
        }
        if (hit) { placeBall(); return; }
      }
    }

    function shoot() {
      if (ball) return;
      ball = { x: W / 2, y: SHOOTER_Y - R - 2, vx: aim.x * SPEED, vy: aim.y * SPEED, color: currentColor };
      currentColor = nextColor;
      nextColor = randomBoardColor();
      shotsSinceRow++;
      playShoot();
    }

    // ---- 输入 ----
    function toLogical(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) / rect.width * W,
        y: (e.clientY - rect.top) / rect.height * H
      };
    }
    function setAimTo(px, py) {
      let dx = px - W / 2, dy = py - SHOOTER_Y;
      if (dy > -10) dy = -10;
      const len = Math.hypot(dx, dy) || 1;
      aim.x = dx / len; aim.y = dy / len;
    }
    function rotateAim(a) {
      const cs = Math.cos(a), sn = Math.sin(a);
      const nx = aim.x * cs - aim.y * sn;
      const ny = aim.x * sn + aim.y * cs;
      if (ny > -0.12) return; // 不允许朝下
      aim.x = nx; aim.y = ny;
    }

    function onDown(e) {
      const p = toLogical(e);
      if (state === 'over') { if (inRect(p, restartBtn)) resetGame(); return; }
      if (inRect(p, muteBtn)) { soundOn = !soundOn; return; }
      aiming = true;
      setAimTo(p.x, p.y);
      if (e.cancelable) e.preventDefault();
    }
    function onMove(e) {
      const p = toLogical(e);
      if (e.pointerType === 'mouse' && !aiming) { setAimTo(p.x, p.y); return; }
      if (aiming) setAimTo(p.x, p.y);
    }
    function onUp(e) {
      const p = toLogical(e);
      if (state === 'over') { if (inRect(p, restartBtn)) resetGame(); return; }
      if (inRect(p, muteBtn)) { soundOn = !soundOn; return; }
      aiming = false;
      if (ball) return;
      shoot();
    }

    function onKey(e) {
      if (e.key === 'ArrowLeft') rotateAim(-0.08);
      else if (e.key === 'ArrowRight') rotateAim(0.08);
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (state === 'over') resetGame();
        else if (!ball) shoot();
      }
    }

    // ---- 渲染 ----
    function drawBackground() {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#eef3fb'); g.addColorStop(1, '#dde6f6');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const rg = ctx.createRadialGradient(W / 2, 0, 10, W / 2, 0, 280);
      rg.addColorStop(0, 'rgba(255,255,255,0.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, 220);
      ctx.fillStyle = 'rgba(229,115,115,0.06)'; ctx.fillRect(0, DANGER_Y, W, H - DANGER_Y);
    }
    function drawBubble(x, y, color, r) {
      const R0 = r || R;
      const g = ctx.createRadialGradient(x - R0 * 0.35, y - R0 * 0.35, R0 * 0.1, x, y, R0);
      g.addColorStop(0, lighten(color, 0.55));
      g.addColorStop(1, color);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, R0 - 1, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,0.10)'; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath(); ctx.arc(x - R0 * 0.3, y - R0 * 0.34, R0 * 0.18, 0, Math.PI * 2); ctx.fill();
    }
    function aimGuide() {
      let x = W / 2, y = SHOOTER_Y - R - 2, dx = aim.x, dy = aim.y;
      const pts = [{ x, y }];
      const step = 8; let bounces = 0;
      for (let i = 0; i < 220; i++) {
        x += dx * step; y += dy * step;
        if (x < R) { x = R; dx = Math.abs(dx); bounces++; }
        if (x > W - R) { x = W - R; dx = -Math.abs(dx); bounces++; }
        if (y - R <= GRID_TOP) { pts.push({ x, y }); break; }
        let hit = false;
        for (let r = 0; r < ROWS && !hit; r++) {
          for (let c = 0; c < COLS; c++) {
            if (!grid[r][c]) continue;
            const cc = cellCenter(r, c);
            const ddx = x - cc.x, ddy = y - cc.y;
            if (ddx * ddx + ddy * ddy <= (2 * R) * (2 * R)) { hit = true; break; }
          }
        }
        if (hit) { pts.push({ x, y }); break; }
        if (bounces > 4) break;
      }
      pts.push({ x, y });
      return pts;
    }
    function drawAim() {
      const pts = aimGuide();
      ctx.save();
      ctx.strokeStyle = 'rgba(80,90,120,0.5)';
      ctx.lineWidth = 2; ctx.setLineDash([4, 8]);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    function drawShooter() {
      ctx.fillStyle = 'rgba(90,100,130,0.18)';
      ctx.fillStyle = 'rgba(90,100,130,0.16)';
      ctx.beginPath();
      ctx.ellipse(W / 2, SHOOTER_Y + R * 1.4, R * 1.8, R * 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!ball) drawBubble(W / 2, SHOOTER_Y - R - 2, currentColor);
      // 下一颗预览
      drawBubble(W / 2 + R * 2.8, SHOOTER_Y - R * 0.4, nextColor, R * 0.66);
      ctx.fillStyle = 'rgba(40,48,72,0.55)';
      ctx.font = '500 12px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('下一颗', W / 2 + R * 2.8, SHOOTER_Y + R * 1.0);
    }
    function drawHUD() {
      ctx.fillStyle = 'rgba(40,48,72,0.92)';
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText('分数 ' + score, 12, GRID_TOP / 2);
      ctx.textAlign = 'center';
      ctx.fillText('第 ' + level + ' 关', W / 2, GRID_TOP / 2);
      ctx.textAlign = 'right';
      ctx.fillText('最佳 ' + best, W - 50, GRID_TOP / 2);
    }
    function drawMute() {
      const b = muteBtn;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      roundRect(b.x, b.y, b.w, b.h, 6); ctx.fill();
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      ctx.strokeStyle = 'rgba(40,48,72,0.85)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy - 3); ctx.lineTo(cx - 1, cy - 3); ctx.lineTo(cx + 3, cy - 7);
      ctx.lineTo(cx + 3, cy + 7); ctx.lineTo(cx - 1, cy + 3); ctx.lineTo(cx - 5, cy + 3);
      ctx.closePath(); ctx.stroke();
      if (!soundOn) { ctx.beginPath(); ctx.moveTo(cx + 5, cy - 5); ctx.lineTo(cx + 10, cy + 5); ctx.stroke(); }
    }
    function drawParticles() {
      for (const p of particles) {
        if (p.type === 'pop') {
          const k = p.t / p.life, a = 1 - k;
          drawBubble(p.x, p.y, p.color, R * (1 + 0.5 * k));
          ctx.globalAlpha = a * 0.9;
          drawBubble(p.x, p.y, '#ffffff', R * 0.4 * (1 + k));
          ctx.globalAlpha = 1;
        } else {
          const a = p.t > p.life - 0.4 ? Math.max(0, (p.life - p.t) / 0.4) : 1;
          ctx.globalAlpha = a;
          drawBubble(p.x, p.y, p.color);
          ctx.globalAlpha = 1;
        }
      }
    }
    function drawOver() {
      const pw = W * 0.8, ph = 224, px = (W - pw) / 2, py = (H - ph) / 2;
      ctx.fillStyle = 'rgba(20,24,40,0.82)';
      roundRect(px, py, pw, ph, 18); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 30px system-ui, sans-serif';
      ctx.fillText('结束', W / 2, py + 44);
      ctx.font = '500 20px system-ui, sans-serif';
      ctx.fillText('本局 ' + score + ' 分', W / 2, py + 86);
      ctx.fillText('最佳 ' + best + ' 分', W / 2, py + 116);
      const bw = 160, bh = 46, bx = (W - bw) / 2, by = py + ph - 66;
      ctx.fillStyle = '#64B5F6';
      roundRect(bx, by, bw, bh, 12); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '600 19px system-ui, sans-serif';
      ctx.fillText('再来一局', W / 2, by + bh / 2);
      restartBtn = { x: bx, y: by, w: bw, h: bh };
    }

    function render() {
      ctx.clearRect(0, 0, W, H);
      drawBackground();
      // 警戒线
      ctx.strokeStyle = 'rgba(229,115,115,0.5)';
      ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(0, DANGER_Y); ctx.lineTo(W, DANGER_Y); ctx.stroke();
      ctx.setLineDash([]);
      // 泡泡墙
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++)
          if (grid[r][c]) { const cc = cellCenter(r, c); drawBubble(cc.x, cc.y, grid[r][c]); }
      // 瞄准线
      if (state === 'ready' && !ball) drawAim();
      // 飞行球
      if (ball) drawBubble(ball.x, ball.y, ball.color);
      drawParticles();
      drawShooter();
      drawHUD();
      drawMute();
      if (state === 'over') drawOver();
      if (flashT > 0) {
        ctx.globalAlpha = Math.max(0, flashT / 1.2);
        ctx.fillStyle = '#2a3350'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '700 42px system-ui, sans-serif';
        ctx.fillText(flashText, W / 2, H / 2);
        ctx.globalAlpha = 1;
      }
    }

    function update(dt) {
      if (ball) stepBall(dt);
      // 粒子
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.t += dt;
        if (p.type === 'drop') { p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
        if (p.t >= p.life || (p.type === 'drop' && p.y > H + 40)) particles.splice(i, 1);
      }
      if (flashT > 0) flashT -= dt;
    }

    // ---- 缩放 ----
    function resize() {
      dpr = window.devicePixelRatio || 1;
      const maxW = Math.min(window.innerWidth - 16, 520);
      const maxH = window.innerHeight - 16;
      scale = Math.min(maxW / W, maxH / H);
      canvas.style.width = (W * scale) + 'px';
      canvas.style.height = (H * scale) + 'px';
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    let last = 0;
    function frame(now) {
      if (!last) last = now;
      let dt = (now - last) / 1000; last = now;
      if (dt > 1 / 30) dt = 1 / 30;
      update(dt);
      render();
      requestAnimationFrame(frame);
    }

    function start() {
      resize();
      resetGame();
      window.addEventListener('resize', resize);
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('keydown', onKey);
      canvas.style.touchAction = 'none';
      requestAnimationFrame(frame);
    }

    return { start, reset: resetGame };
  }

  // ---- 导出 / 自启动 ----
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  } else if (typeof window !== 'undefined') {
    window.Bubbles = API;
    if (typeof document !== 'undefined') {
      const boot = () => {
        const canvas = document.getElementById('game');
        if (canvas && API.createGame) { API.createGame(canvas).start(); }
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
      else boot();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
