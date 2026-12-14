/* 推箱子 · 各归各位 — 渲染 / 输入 / 音频（依赖 game.js 的纯逻辑）
   桌面：方向键/WASD、点击相邻格；移动端：滑动、屏幕方向键。零外部依赖。*/
(function () {
  'use strict';
  var G = window.SokobanGame;

  // ---------- DOM ----------
  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d');
  var elLevel = document.getElementById('lv');
  var elMoves = document.getElementById('mv');
  var elPlaced = document.getElementById('pl');
  var elBest = document.getElementById('bt');
  var btnUndo = document.getElementById('undo');
  var btnReset = document.getElementById('reset');
  var btnMute = document.getElementById('mute');
  var pad = document.getElementById('pad');
  var toast = document.getElementById('toast');

  var DPR = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  var CSSW = 0, CSSH = 0;

  // ---------- 音频（WebAudio 五声音阶） ----------
  var AC = null, muted = false;
  try { muted = localStorage.getItem('sokoban_mute') === '1'; } catch (e) {}
  var SCALE = [0, 2, 4, 7, 9]; // 五声
  function actx() {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
    if (AC && AC.state === 'suspended') AC.resume();
    return AC;
  }
  function beep(semi, dur, type, vol) {
    if (muted) return;
    var a = actx(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.value = 440 * Math.pow(2, semi / 12);
    var t = a.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.16, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.16));
    o.connect(g); g.connect(a.destination);
    o.start(t); o.stop(t + (dur || 0.16) + 0.02);
  }
  function noteStep() { beep(SCALE[0] + 12, 0.09, 'triangle', 0.06); }
  function notePush() { beep(SCALE[1] + 7, 0.12, 'sine', 0.10); }
  function noteLock(idx) { beep(SCALE[idx % 5] + 24, 0.20, 'sine', 0.16); }
  function noteWin() {
    var seq = [SCALE[0] + 12, SCALE[2] + 12, SCALE[4] + 12, SCALE[0] + 24, SCALE[2] + 24];
    seq.forEach(function (s, i) { setTimeout(function () { beep(s, 0.28, 'sine', 0.15); }, i * 95); });
  }
  function noteUndo() { beep(SCALE[0], 0.10, 'sine', 0.06); }

  // ---------- 状态 ----------
  var st = null;
  var view = { ox: 0, oy: 0, cell: 40 };        // 棋盘绘制原点与格子像素
  var anim = { pr: 0, pc: 0, box: null, t: 1 };  // 玩家/箱子的平滑插值
  var particles = [];
  var winFx = { on: false, t: 0 };
  var busy = false;                              // 动画锁（防连点竞态）
  var bestKey = '';

  function bestOf(i) { try { return parseInt(localStorage.getItem('sokoban_best_' + i) || '0', 10) || 0; } catch (e) { return 0; } }
  function setBest(i, v) { try { localStorage.setItem('sokoban_best_' + i, String(v)); } catch (e) {} }

  function loadLevel(i) {
    st = G.createState(i);
    anim.pr = st.player.r; anim.pc = st.player.c; anim.t = 1; anim.box = null;
    particles.length = 0; winFx.on = false; winFx.t = 0; busy = false;
    layout();
    updateHUD();
    showToast('第 ' + (i + 1) + ' 关 · ' + st.name);
  }

  function updateHUD() {
    elLevel.textContent = (st.levelIndex + 1) + ' / ' + G.LEVELS.length;
    elMoves.textContent = st.moves;
    elPlaced.textContent = G.placedCount(st) + ' / ' + G.targetCount(st);
    var b = bestOf(st.levelIndex);
    elBest.textContent = b > 0 ? (b + ' 步') : '—';
  }

  // ---------- 布局：整块棋盘居中缩放 ----------
  function resize() {
    var wrap = document.getElementById('stage');
    CSSW = wrap.clientWidth; CSSH = wrap.clientHeight;
    canvas.width = Math.round(CSSW * DPR);
    canvas.height = Math.round(CSSH * DPR);
    canvas.style.width = CSSW + 'px';
    canvas.style.height = CSSH + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (st) layout();
  }
  function layout() {
    var pad = 18;
    var availW = CSSW - pad * 2, availH = CSSH - pad * 2;
    var cell = Math.floor(Math.min(availW / st.w, availH / st.h));
    cell = Math.max(18, cell);
    view.cell = cell;
    view.ox = Math.round((CSSW - cell * st.w) / 2);
    view.oy = Math.round((CSSH - cell * st.h) / 2);
  }

  // ---------- 输入 ----------
  function attemptMove(dr, dc) {
    if (busy || !st) return;
    if (winFx.on) return;
    var before = G.placedCount(st);
    var res = G.tryMove(st, dr, dc);
    if (!res.moved) return;
    // 启动插值动画
    anim.pr = st.player.r - dr; anim.pc = st.player.c - dc; anim.t = 0;
    if (res.pushed) {
      anim.box = { r: st.player.r + dr, c: st.player.c + dc, fr: st.player.r, fc: st.player.c };
      notePush();
    } else {
      anim.box = null; noteStep();
    }
    busy = true;
    updateHUD();
    // 放好一个新箱子 → 迸光 + 升调
    var after = G.placedCount(st);
    if (after > before) {
      var bk = (st.player.r + dr) + ',' + (st.player.c + dc);
      spawnLock(st.player.r + dr, st.player.c + dc);
      noteLock(after - 1);
    }
    // 胜利判定
    if (G.isWin(st)) {
      onWin();
    }
  }

  function onWin() {
    winFx.on = true; winFx.t = 0;
    var mv = st.moves;
    var prev = bestOf(st.levelIndex);
    var rec = false;
    if (prev === 0 || mv < prev) { setBest(st.levelIndex, mv); rec = true; }
    updateHUD();
    setTimeout(noteWin, 120);
    // 满屏迸光
    for (var i = 0; i < 40; i++) {
      var a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
      particles.push({ x: CSSW / 2, y: CSSH / 2, vx: Math.cos(a) * sp * 2.4, vy: Math.sin(a) * sp * 2.4, life: 1, hue: 40 + Math.random() * 30, r: 2 + Math.random() * 3 });
    }
    showToast((rec ? '新纪录！' : '过关！') + ' ' + mv + ' 步', true);
    setTimeout(function () {
      var next = st.levelIndex + 1;
      if (next >= G.LEVELS.length) {
        showToast('全部通关！从头再来 →', true);
        setTimeout(function () { loadLevel(0); }, 1400);
      } else {
        loadLevel(next);
      }
    }, 1600);
  }

  function spawnLock(r, c) {
    var x = view.ox + c * view.cell + view.cell / 2;
    var y = view.oy + r * view.cell + view.cell / 2;
    for (var i = 0; i < 14; i++) {
      var a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 2.6;
      particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, hue: 45 + Math.random() * 20, r: 1.5 + Math.random() * 2.5 });
    }
  }

  // 键盘
  window.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') { attemptMove(-1, 0); e.preventDefault(); }
    else if (k === 'ArrowDown' || k === 's' || k === 'S') { attemptMove(1, 0); e.preventDefault(); }
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') { attemptMove(0, -1); e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { attemptMove(0, 1); e.preventDefault(); }
    else if (k === 'z' || k === 'Z' || k === 'Backspace') { doUndo(); e.preventDefault(); }
    else if (k === 'r' || k === 'R') { doReset(); }
    else if (k === 'm' || k === 'M') { toggleMute(); }
  });

  // 点击/点按相邻格移动一步
  function cellFromEvent(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var x = clientX - rect.left, y = clientY - rect.top;
    var c = Math.floor((x - view.ox) / view.cell);
    var r = Math.floor((y - view.oy) / view.cell);
    return { r: r, c: c };
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (busy) return;
    var cell = cellFromEvent(e.clientX, e.clientY);
    var dr = cell.r - st.player.r, dc = cell.c - st.player.c;
    if (dr === 0 && dc === 0) return;
    // 只在同一行或同一列的相邻方向上走一步（点哪边往哪走一格）
    if (Math.abs(dr) >= Math.abs(dc)) { attemptMove(dr > 0 ? 1 : -1, 0); }
    else { attemptMove(0, dc > 0 ? 1 : -1); }
  });

  // 滑动手势（移动端）
  var touchStart = null;
  canvas.addEventListener('touchstart', function (e) {
    if (e.touches.length === 1) { touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }; }
  }, { passive: true });
  canvas.addEventListener('touchend', function (e) {
    if (!touchStart) return;
    var t = e.changedTouches[0];
    var dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
    var adx = Math.abs(dx), ady = Math.abs(dy);
    if (adx < 24 && ady < 24) { touchStart = null; return; } // 视作点按，交给 pointerdown
    if (adx > ady) attemptMove(0, dx > 0 ? 1 : -1);
    else attemptMove(dy > 0 ? 1 : -1, 0);
    touchStart = null;
  }, { passive: true });

  // 屏幕方向键
  pad.addEventListener('click', function (e) {
    var d = e.target.getAttribute && e.target.getAttribute('data-dir');
    if (!d) return;
    if (d === 'up') attemptMove(-1, 0);
    else if (d === 'down') attemptMove(1, 0);
    else if (d === 'left') attemptMove(0, -1);
    else if (d === 'right') attemptMove(0, 1);
  });

  function doUndo() {
    if (busy || !st || winFx.on) return;
    if (G.undo(st)) { anim.t = 1; anim.box = null; noteUndo(); updateHUD(); }
  }
  function doReset() {
    if (winFx.on) return;
    G.reset(st); anim.pr = st.player.r; anim.pc = st.player.c; anim.t = 1; anim.box = null; busy = false;
    particles.length = 0; updateHUD(); showToast('重置本关');
  }
  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem('sokoban_mute', muted ? '1' : '0'); } catch (e) {}
    btnMute.textContent = muted ? '🔇' : '🔊';
    if (!muted) noteStep();
  }
  btnUndo.addEventListener('click', doUndo);
  btnReset.addEventListener('click', doReset);
  btnMute.addEventListener('click', toggleMute);
  btnMute.textContent = muted ? '🔇' : '🔊';

  var toastTimer = null;
  function showToast(txt, big) {
    toast.textContent = txt;
    toast.className = 'show' + (big ? ' big' : '');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.className = ''; }, big ? 1400 : 1100);
  }

  // ---------- 绘制 ----------
  function drawRoundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function render(dt) {
    // 背景
    var g = ctx.createLinearGradient(0, 0, 0, CSSH);
    g.addColorStop(0, '#141326'); g.addColorStop(1, '#0c0b18');
    ctx.fillStyle = g; ctx.fillRect(0, 0, CSSW, CSSH);
    if (!st) return;

    // 插值推进
    if (anim.t < 1) { anim.t = Math.min(1, anim.t + dt / 0.13); if (anim.t >= 1) busy = false; }
    var ease = anim.t < 1 ? (1 - Math.pow(1 - anim.t, 3)) : 1;

    var cell = view.cell, ox = view.ox, oy = view.oy;

    // 地板 / 墙 / 目标
    for (var r = 0; r < st.h; r++) {
      for (var c = 0; c < st.w; c++) {
        var x = ox + c * cell, y = oy + r * cell;
        var k = r + ',' + c;
        if (st.walls[k]) {
          ctx.fillStyle = '#2b2a45';
          drawRoundRect(x + 1, y + 1, cell - 2, cell - 2, Math.max(3, cell * 0.14)); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.05)';
          drawRoundRect(x + 3, y + 3, cell - 6, (cell - 6) * 0.42, 3); ctx.fill();
        } else {
          // 地板
          ctx.fillStyle = ((r + c) % 2 === 0) ? '#191830' : '#171628';
          ctx.fillRect(x, y, cell, cell);
          if (st.targets[k]) {
            // 目标：柔光圈
            var placed = st.boxes[k];
            ctx.save();
            ctx.translate(x + cell / 2, y + cell / 2);
            var pr = cell * 0.20 * (1 + 0.10 * Math.sin(Date.now() / 380 + r + c));
            ctx.beginPath(); ctx.arc(0, 0, pr, 0, Math.PI * 2);
            ctx.fillStyle = placed ? 'rgba(255,205,120,0.0)' : 'rgba(120,220,200,0.30)';
            ctx.fill();
            ctx.lineWidth = Math.max(1.5, cell * 0.05);
            ctx.strokeStyle = placed ? 'rgba(255,205,120,0.55)' : 'rgba(120,220,200,0.75)';
            ctx.beginPath(); ctx.arc(0, 0, cell * 0.22, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
          }
        }
      }
    }

    // 箱子（除正在滑动的那个用插值位置）
    for (var bk in st.boxes) {
      if (!st.boxes.hasOwnProperty(bk)) continue;
      var parts = bk.split(','); var brow = +parts[0], bcol = +parts[1];
      var bx, by;
      if (anim.box && anim.box.r === brow && anim.box.c === bcol && anim.t < 1) {
        var fx = ox + anim.box.fc * cell, fy = oy + anim.box.fr * cell;
        var tx = ox + bcol * cell, ty = oy + brow * cell;
        bx = fx + (tx - fx) * ease; by = fy + (ty - fy) * ease;
      } else {
        bx = ox + bcol * cell; by = oy + brow * cell;
      }
      var onT = !!st.targets[bk];
      drawBox(bx, by, cell, onT);
    }

    // 玩家
    var px, py;
    if (anim.t < 1) {
      var sfx = ox + anim.pc * cell, sfy = oy + anim.pr * cell;
      var stx = ox + st.player.c * cell, sty = oy + st.player.r * cell;
      px = sfx + (stx - sfx) * ease; py = sfy + (sty - sfy) * ease;
    } else { px = ox + st.player.c * cell; py = oy + st.player.r * cell; }
    drawPlayer(px, py, cell);

    // 粒子
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.life -= dt * 1.6;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = 'hsl(' + p.hue + ',90%,65%)';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 通关光幕
    if (winFx.on) {
      winFx.t += dt;
      ctx.fillStyle = 'rgba(255,210,130,' + (0.12 * Math.min(1, winFx.t * 2)) + ')';
      ctx.fillRect(0, 0, CSSW, CSSH);
    }
  }

  function drawBox(x, y, cell, onTarget) {
    var m = cell * 0.12, s = cell - m * 2;
    ctx.save();
    if (onTarget) {
      ctx.shadowColor = 'rgba(255,190,90,0.9)'; ctx.shadowBlur = cell * 0.5;
    }
    var grad = ctx.createLinearGradient(x + m, y + m, x + m, y + m + s);
    if (onTarget) { grad.addColorStop(0, '#ffd27a'); grad.addColorStop(1, '#f0a84e'); }
    else { grad.addColorStop(0, '#c69a6b'); grad.addColorStop(1, '#a97c4e'); }
    ctx.fillStyle = grad;
    drawRoundRect(x + m, y + m, s, s, Math.max(3, cell * 0.13)); ctx.fill();
    ctx.shadowBlur = 0;
    // 木箱十字纹
    ctx.strokeStyle = onTarget ? 'rgba(120,70,20,0.5)' : 'rgba(60,40,20,0.45)';
    ctx.lineWidth = Math.max(1.5, cell * 0.05);
    ctx.beginPath();
    ctx.moveTo(x + m + s * 0.16, y + m + s * 0.16); ctx.lineTo(x + m + s * 0.84, y + m + s * 0.84);
    ctx.moveTo(x + m + s * 0.84, y + m + s * 0.16); ctx.lineTo(x + m + s * 0.16, y + m + s * 0.84);
    ctx.stroke();
    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    drawRoundRect(x + m + 2, y + m + 2, s - 4, s * 0.28, 3); ctx.fill();
    ctx.restore();
  }

  function drawPlayer(x, y, cell) {
    var cx = x + cell / 2, cy = y + cell / 2, R = cell * 0.34;
    ctx.save();
    ctx.shadowColor = 'rgba(150,200,255,0.8)'; ctx.shadowBlur = cell * 0.5;
    var grad = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.2, cx, cy, R);
    grad.addColorStop(0, '#eaf4ff'); grad.addColorStop(0.6, '#8fc0ff'); grad.addColorStop(1, '#5a8fe0');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    // 眼睛（憨态，纯装饰）
    ctx.fillStyle = 'rgba(30,50,90,0.85)';
    ctx.beginPath(); ctx.arc(cx - R * 0.32, cy - R * 0.1, R * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + R * 0.32, cy - R * 0.1, R * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ---------- 主循环 ----------
  var last = 0;
  function frame(ts) {
    if (!last) last = ts;
    var dt = Math.min(0.05, (ts - last) / 1000); last = ts;
    render(dt);
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  // 启动
  resize();
  loadLevel(0);
  requestAnimationFrame(frame);

  // 供烟测读取
  window.__sokoban = { get st() { return st; }, attemptMove: attemptMove, doUndo: doUndo, doReset: doReset, toggleMute: toggleMute };
})();
