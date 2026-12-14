(function (global) {
  'use strict';

  // ===== 常量（逻辑坐标，固定不随缩放变化）=====
  var W = 480, H = 800;
  var PEG_R = 9, BALL_R = 7;
  var SUB = 5;                 // 每帧子步数，防穿透
  var G = 0.22;                // 每帧重力
  var G_SUB = G / SUB;
  var E_PEG = 0.74;            // 撞珠弹性
  var E_WALL = 0.80;           // 撞墙弹性
  var SPEED = 8.6;             // 发射初速（每帧）
  var BUCKET_W = 74;           // 底部小桶宽度
  var BUCKET_Y = H - 34;       // 小桶中心 y
  var BALLS_PER_LEVEL = 10;    // 每关球数
  var MAX_FLIGHT = 1500;       // 单球最长帧数保护

  // ===== 随机数（可注入种子，便于测试）=====
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeEnv() {
    return { W: W, H: H, G_SUB: G_SUB, SUB: SUB, E_PEG: E_PEG, E_WALL: E_WALL, BALL_R: BALL_R, PEG_R: PEG_R };
  }

  // ===== 生成棋盘 =====
  function createBoard(level, rng) {
    rng = rng || Math.random;
    var pegs = [];
    var top = 132, bottom = H - 170;
    var rows = Math.min(7 + level, 12);
    var rowGap = (bottom - top) / (rows - 1);
    var colGap = 46;
    for (var r = 0; r < rows; r++) {
      var y = top + r * rowGap;
      var offset = (r % 2) * (colGap / 2);
      var cols = Math.floor((W - 84) / colGap);
      for (var c = 0; c <= cols; c++) {
        var x = 42 + offset + c * colGap;
        if (x > W - 42) continue;
        pegs.push({ x: x, y: y, target: false, popped: false, pop: 0, pulse: rng() * Math.PI * 2 });
      }
    }
    // 标记目标珠（需清空）
    var T = Math.min(10 + level * 2, Math.floor(pegs.length * 0.5));
    var idx = pegs.map(function (_, i) { return i; });
    for (var i = idx.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = idx[i]; idx[i] = idx[j]; idx[j] = tmp;
    }
    for (var k = 0; k < T; k++) pegs[idx[k]].target = true;
    return pegs;
  }

  function countTargets(pegs) {
    var n = 0;
    for (var i = 0; i < pegs.length; i++) if (pegs[i].target && !pegs[i].popped) n++;
    return n;
  }

  // ===== 单子步物理积分 =====
  // b: {x,y,vx,vy}  vx/vy 为每帧速度；pegs: 棋盘；env: 环境；mutate: 是否真正消除珠
  // 返回本步新消除的珠数组（mutate=true 时）
  function integrate(b, pegs, env, mutate) {
    b.vy += env.G_SUB;
    b.x += b.vx / env.SUB;
    b.y += b.vy / env.SUB;
    // 墙
    if (b.x < env.BALL_R) { b.x = env.BALL_R; b.vx = Math.abs(b.vx) * env.E_WALL; }
    else if (b.x > env.W - env.BALL_R) { b.x = env.W - env.BALL_R; b.vx = -Math.abs(b.vx) * env.E_WALL; }
    if (b.y < env.BALL_R) { b.y = env.BALL_R; b.vy = Math.abs(b.vy) * env.E_WALL; }
    // 珠
    var popped = [];
    var rr = env.BALL_R + env.PEG_R;
    for (var i = 0; i < pegs.length; i++) {
      var p = pegs[i];
      if (p.popped) continue;
      var dx = b.x - p.x, dy = b.y - p.y;
      var d2 = dx * dx + dy * dy;
      if (d2 < rr * rr) {
        var d = Math.sqrt(d2) || 0.0001;
        var nx = dx / d, ny = dy / d;
        b.x = p.x + nx * rr;
        b.y = p.y + ny * rr;
        var vdot = b.vx * nx + b.vy * ny;
        b.vx = (b.vx - 2 * vdot * nx) * env.E_PEG;
        b.vy = (b.vy - 2 * vdot * ny) * env.E_PEG;
        if (mutate) { p.popped = true; popped.push(p); }
      }
    }
    return popped;
  }

  // ===== 轨迹预览（不消除珠）=====
  function simulatePath(lx, ly, angle, pegs, env, maxFrames) {
    var b = { x: lx, y: ly, vx: Math.cos(angle) * SPEED, vy: Math.sin(angle) * SPEED };
    var pts = [];
    var n = maxFrames || 90;
    for (var f = 0; f < n; f++) {
      for (var s = 0; s < env.SUB; s++) integrate(b, pegs, env, false);
      pts.push({ x: b.x, y: b.y });
      if (b.y > env.H - 8) break;
    }
    return pts;
  }

  var API = {
    W: W, H: H, PEG_R: PEG_R, BALL_R: BALL_R, SUB: SUB, G: G, G_SUB: G_SUB,
    E_PEG: E_PEG, E_WALL: E_WALL, SPEED: SPEED, BUCKET_W: BUCKET_W, BUCKET_Y: BUCKET_Y,
    BALLS_PER_LEVEL: BALLS_PER_LEVEL, MAX_FLIGHT: MAX_FLIGHT,
    mulberry32: mulberry32, makeEnv: makeEnv, createBoard: createBoard,
    countTargets: countTargets, integrate: integrate, simulatePath: simulatePath
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.Peggle = API;

  // ================= 浏览器游戏 =================
  if (typeof window === 'undefined') return;

  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d');
  var dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));

  function fit() {
    // 维持比例缩放铺满窗口
    var sw = window.innerWidth, sh = window.innerHeight;
    var scale = Math.min(sw / W, sh / H);
    canvas.style.width = (W * scale) + 'px';
    canvas.style.height = (H * scale) + 'px';
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', fit);
  fit();

  // ===== 音效（WebAudio 合成，零依赖）=====
  var actx = null, muted = false;
  function ensureAudio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } } }
  function blip(freq, dur, type, vol) {
    if (muted || !actx) return;
    var o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.value = 0.0001;
    o.connect(g); g.connect(actx.destination);
    var t = actx.currentTime;
    g.gain.exponentialRampToValueAtTime(vol || 0.18, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.12));
    o.start(t); o.stop(t + (dur || 0.12) + 0.02);
  }
  function sndPop(combo) { blip(440 + Math.min(combo, 12) * 28, 0.10, 'triangle', 0.16); }
  function sndFree() { blip(660, 0.10, 'sine', 0.2); setTimeout(function(){ blip(990, 0.14, 'sine', 0.2); }, 90); }
  function sndLevel() { [523,659,784,1046].forEach(function(f,i){ setTimeout(function(){ blip(f,0.16,'triangle',0.18); }, i*80); }); }
  function sndOver() { [523,392,330,262].forEach(function(f,i){ setTimeout(function(){ blip(f,0.22,'sine',0.18); }, i*120); }); }

  // ===== 游戏状态 =====
  var env = makeEnv();
  var G_state = {
    pegs: [], ball: null, trail: [],
    ballsLeft: BALLS_PER_LEVEL, score: 0, level: 1,
    best: parseInt(localStorage.getItem('peggle_best') || '0', 10) || 0,
    status: 'aim',            // aim | flight | over | clear
    lx: W / 2, ly: 44, aim: Math.PI / 2,
    combo: 0, shotFrames: 0,
    particles: [], floaters: [],
    banner: null, bannerT: 0,
    time: 0
  };

  function bucketX() { return W / 2 + Math.sin(G_state.time * 0.0009) * (W / 2 - 70); }

  function resetRun() {
    G_state.level = 1; G_state.score = 0;
    G_state.ballsLeft = BALLS_PER_LEVEL;
    newBoard();
    G_state.status = 'aim';
    G_state.ball = null; G_state.trail = [];
  }
  function newBoard() {
    G_state.pegs = createBoard(G_state.level);
    G_state.lx = W / 2; G_state.aim = Math.PI / 2;
    G_state.ball = null; G_state.trail = [];
  }

  function spawnParticles(x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
      G_state.particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: 1, color: color });
    }
    if (G_state.particles.length > 400) G_state.particles.splice(0, G_state.particles.length - 400);
  }
  function addFloater(x, y, text, color) {
    G_state.floaters.push({ x: x, y: y, text: text, color: color, life: 1 });
  }

  function fire() {
    if (G_state.status !== 'aim' || G_state.ball) return;
    G_state.ball = { x: G_state.lx, y: G_state.ly + 8, vx: Math.cos(G_state.aim) * SPEED, vy: Math.sin(G_state.aim) * SPEED };
    G_state.trail = [];
    G_state.combo = 0; G_state.shotFrames = 0;
    G_state.status = 'flight';
    ensureAudio();
  }

  function endShot(captured) {
    if (G_state.combo >= 4) addFloater(G_state.ball ? G_state.ball.x : W/2, BUCKET_Y - 60, '连击 ×' + G_state.combo, '#ffd54f');
    G_state.ball = null; G_state.trail = [];
    if (countTargets(G_state.pegs) === 0) {
      G_state.status = 'clear'; G_state.banner = '第 ' + G_state.level + ' 关 · 清光！'; G_state.bannerT = 110;
      sndLevel();
      return;
    }
    if (G_state.ballsLeft <= 0) {
      G_state.status = 'over';
      if (G_state.score > G_state.best) { G_state.best = G_state.score; localStorage.setItem('peggle_best', String(G_state.best)); }
      sndOver();
      showOver();
      return;
    }
    G_state.status = 'aim';
  }

  function showOver() {
    document.getElementById('overScore').textContent = '本局 ' + G_state.score;
    document.getElementById('overBest').textContent = '最佳 ' + G_state.best + ' · 到第 ' + G_state.level + ' 关';
    document.getElementById('over').classList.remove('hidden');
  }

  // ===== 更新 =====
  function update() {
    G_state.time++;
    // 粒子
    for (var i = G_state.particles.length - 1; i >= 0; i--) {
      var p = G_state.particles[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life -= 0.025;
      if (p.life <= 0) G_state.particles.splice(i, 1);
    }
    for (var j = G_state.floaters.length - 1; j >= 0; j--) {
      var f = G_state.floaters[j]; f.y -= 0.6; f.life -= 0.02;
      if (f.life <= 0) G_state.floaters.splice(j, 1);
    }
    // 珠的消除动画
    for (var k = 0; k < G_state.pegs.length; k++) {
      var pg = G_state.pegs[k];
      if (pg.popped && pg.pop < 1) pg.pop = Math.min(1, pg.pop + 0.12);
      pg.pulse += 0.05;
    }
    // 横幅计时
    if (G_state.bannerT > 0) {
      G_state.bannerT--;
      if (G_state.bannerT === 0 && G_state.status === 'clear') {
        G_state.level++; G_state.ballsLeft = BALLS_PER_LEVEL; newBoard(); G_state.status = 'aim';
      }
    }
    // 小球飞行
    if (G_state.status === 'flight' && G_state.ball) {
      G_state.shotFrames++;
      for (var s = 0; s < SUB; s++) {
        var popped = integrate(G_state.ball, G_state.pegs, env, true);
        for (var pi = 0; pi < popped.length; pi++) {
          var pp = popped[pi];
          G_state.combo = Math.min(12, G_state.combo + 1);
          var base = pp.target ? 50 : 10;
          var gain = base * G_state.combo;
          G_state.score += gain;
          spawnParticles(pp.x, pp.y, pp.target ? '#ffb24d' : '#7fe9ff', pp.target ? 10 : 6);
          addFloater(pp.x, pp.y - 6, '+' + gain, pp.target ? '#ffd07a' : '#aef2ff');
          sndPop(G_state.combo);
        }
      }
      G_state.trail.push({ x: G_state.ball.x, y: G_state.ball.y });
      if (G_state.trail.length > 14) G_state.trail.shift();
      // 落底判定
      var bx = G_state.ball.x;
      if (G_state.ball.y > H - 8) {
        if (Math.abs(bx - bucketX()) <= BUCKET_W / 2) {
          G_state.ballsLeft++; addFloater(bx, BUCKET_Y - 30, '免费球 +1', '#8effc1'); sndFree(); spawnParticles(bx, BUCKET_Y, '#8effc1', 12);
        }
        endShot();
      } else if (G_state.shotFrames > MAX_FLIGHT) {
        endShot();
      } else {
        var sp = Math.abs(G_state.ball.vx) + Math.abs(G_state.ball.vy);
        if (G_state.ball.y > H - 70 && sp < 0.7) endShot();
      }
    }
  }

  // ===== 渲染 =====
  function draw() {
    // 背景渐变
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1c1238'); g.addColorStop(0.55, '#2a1b46'); g.addColorStop(1, '#3a2350');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // 底部小桶
    var bx = bucketX();
    ctx.fillStyle = '#b9824e';
    ctx.beginPath();
    ctx.moveTo(bx - BUCKET_W / 2, BUCKET_Y - 14);
    ctx.lineTo(bx + BUCKET_W / 2, BUCKET_Y - 14);
    ctx.lineTo(bx + BUCKET_W / 2 - 8, BUCKET_Y + 14);
    ctx.lineTo(bx - BUCKET_W / 2 + 8, BUCKET_Y + 14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a5a32';
    ctx.fillRect(bx - BUCKET_W / 2, BUCKET_Y - 16, BUCKET_W, 5);

    // 珠
    for (var i = 0; i < G_state.pegs.length; i++) {
      var p = G_state.pegs[i];
      if (p.popped && p.pop >= 1) continue;
      var alpha = p.popped ? (1 - p.pop) : 1;
      if (p.target) {
        var pr = PEG_R + Math.sin(p.pulse) * 1.5;
        ctx.fillStyle = 'rgba(255,178,77,' + (0.25 * alpha) + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, pr + 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,178,255,0)' ;
        ctx.fillStyle = 'rgba(255,180,80,' + alpha + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, pr, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(127,233,255,' + (0.18 * alpha) + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, PEG_R + 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(170,242,255,' + alpha + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, PEG_R - 1, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 轨迹预览
    if (G_state.status === 'aim') {
      var pts = simulatePath(G_state.lx, G_state.ly + 8, G_state.aim, G_state.pegs, env, 90);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.setLineDash([4, 6]);
      ctx.beginPath();
      for (var t = 0; t < pts.length; t++) { if (t === 0) ctx.moveTo(pts[t].x, pts[t].y); else ctx.lineTo(pts[t].x, pts[t].y); }
      ctx.stroke(); ctx.setLineDash([]);
    }

    // 小球 + 拖尾
    if (G_state.ball) {
      for (var tr = 0; tr < G_state.trail.length; tr++) {
        var a = (tr / G_state.trail.length) * 0.5;
        ctx.fillStyle = 'rgba(255,217,138,' + a + ')';
        ctx.beginPath(); ctx.arc(G_state.trail[tr].x, G_state.trail[tr].y, BALL_R * (tr / G_state.trail.length), 0, Math.PI * 2); ctx.fill();
      }
      ctx.save();
      ctx.shadowColor = '#ffd98a'; ctx.shadowBlur = 14;
      ctx.fillStyle = '#fff4d6';
      ctx.beginPath(); ctx.arc(G_state.ball.x, G_state.ball.y, BALL_R, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 发射器
    ctx.save();
    ctx.translate(G_state.lx, G_state.ly);
    ctx.rotate(G_state.aim);
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(-7, -6); ctx.lineTo(7, -6); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(G_state.lx, G_state.ly, 5, 0, Math.PI * 2); ctx.fill();

    // 粒子
    for (var pk = 0; pk < G_state.particles.length; pk++) {
      var pa = G_state.particles[pk];
      ctx.globalAlpha = Math.max(0, pa.life);
      ctx.fillStyle = pa.color;
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 飘字
    ctx.textAlign = 'center';
    for (var fl = 0; fl < G_state.floaters.length; fl++) {
      var fo = G_state.floaters[fl];
      ctx.globalAlpha = Math.max(0, fo.life);
      ctx.fillStyle = fo.color; ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(fo.text, fo.x, fo.y);
    }
    ctx.globalAlpha = 1;

    // HUD
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('分数 ' + G_state.score, 14, 30);
    ctx.fillStyle = '#90a4ae'; ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('第 ' + G_state.level + ' 关 · 最佳 ' + G_state.best, 14, 50);

    // 剩余球数（点）
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd54f'; ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('球 ', W - 14 - BALLS_PER_LEVEL * 14 - 6, 28);
    for (var b2 = 0; b2 < G_state.ballsLeft; b2++) {
      ctx.beginPath(); ctx.arc(W - 18 - b2 * 14, 24, 5, 0, Math.PI * 2); ctx.fill();
    }
    // 剩余目标
    var rem = countTargets(G_state.pegs);
    ctx.fillStyle = '#ffb24d'; ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('目标珠剩 ' + rem, W - 14, 48);

    // 横幅
    if (G_state.bannerT > 0 && G_state.banner) {
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.min(1, G_state.bannerT / 30);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillText(G_state.banner, W / 2, H / 2);
      ctx.globalAlpha = 1;
    }
  }

  // ===== 主循环 =====
  function loop() { update(); draw(); requestAnimationFrame(loop); }

  // ===== 输入 =====
  function toLocal(e) {
    var rect = canvas.getBoundingClientRect();
    var cx = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    var cy = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
    return { x: cx * (W / rect.width), y: cy * (H / rect.height) };
  }
  function aimAt(lx, ly) {
    G_state.lx = Math.max(42, Math.min(W - 42, lx));
    var dx = lx - G_state.lx, dy = ly - 44;
    if (dy <= 4) dy = 4;
    var a = Math.atan2(dy, dx);
    a = Math.max(0.32, Math.min(Math.PI - 0.32, a));
    G_state.aim = a;
  }
  function onMove(e) { var p = toLocal(e); aimAt(p.x, p.y); }
  function onDown(e) { ensureAudio(); var p = toLocal(e); aimAt(p.x, p.y); }
  function onUp(e) { if (G_state.status === 'aim' && !G_state.ball) fire(); }

  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('touchmove', function (e) { e.preventDefault(); onMove(e); }, { passive: false });

  window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { G_state.lx = Math.max(42, G_state.lx - 8); }
    else if (e.key === 'ArrowRight') { G_state.lx = Math.min(W - 42, G_state.lx + 8); }
    else if (e.key === ' ') { e.preventDefault(); ensureAudio(); fire(); }
  });

  document.getElementById('mute').addEventListener('click', function () {
    muted = !muted; this.textContent = muted ? '声音 关' : '声音 开';
    this.classList.toggle('off', muted);
  });
  document.getElementById('startBtn').addEventListener('click', function () {
    ensureAudio();
    document.getElementById('start').classList.add('hidden');
    resetRun();
  });
  document.getElementById('againBtn').addEventListener('click', function () {
    document.getElementById('over').classList.add('hidden');
    resetRun();
  });

  resetRun();
  loop();
})(typeof window !== 'undefined' ? window : globalThis);
