/* 260-topracer · 核心逻辑（零 DOM 依赖、可被 Node 直接 require） */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.GameLib = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const W = 360, H = 640;
const ROAD_W = 300;
const LANE_W = ROAD_W / 3;
const ROAD_X = (W - ROAD_W) / 2;
const PLAYER_W = 60, PLAYER_H = 90;
const CAR_W = 56, CAR_H = 84;
const PLAYER_Y = H - 140;
const COLORS = ['#e74c3c', '#3498db', '#2ecc71', '#9b59b6', '#ff7849'];
const GOLD = '#f1c40f';

function laneCenterX(lane){
  return ROAD_X + LANE_W * lane + (LANE_W - PLAYER_W) / 2;
}
function carLaneX(lane){
  return ROAD_X + LANE_W * lane + (LANE_W - CAR_W) / 2;
}

function aabb(ax, ay, aw, ah, bx, by, bw, bh){
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function createStore(storage){
  let best = 0;
  if (storage && typeof storage.getItem === 'function'){
    const v = parseInt(storage.getItem('topracer_best') || '0', 10);
    best = (v >= 0 && v < 1e9) ? v : 0;
  }
  return {
    get best(){ return best; },
    save(v){
      best = v;
      if (storage && typeof storage.setItem === 'function'){
        try{ storage.setItem('topracer_best', String(v)); }catch(e){}
      }
    }
  };
}

function createAudio(audioCtx, opts){
  opts = opts || {};
  const muted = { v: false };
  const api = {
    get muted(){ return muted.v; },
    setMute(m){ muted.v = !!m; },
    ensure(){
      if (!audioCtx) return;
      if (audioCtx.state === 'suspended' && audioCtx.resume){
        try{ audioCtx.resume(); }catch(e){}
      }
    },
    beep(freq, dur, type, vol){
      if (muted.v || !audioCtx) return;
      type = type || 'sine'; vol = vol == null ? 0.12 : vol;
      try{
        const t = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g); g.connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      }catch(e){}
    },
    switchLane(){ this.beep(523.25 + Math.random()*200, 0.07, 'triangle', 0.08); },
    dodge(){ this.beep(880, 0.06, 'sine', 0.06); },
    milestone(){
      // 破百/破千·清脆叮：上行三连音，告诉玩家"你跑出新高度了"
      this.beep(1046.5, 0.08, 'sine', 0.10);
      setTimeout(()=>this.beep(1318.51, 0.08, 'sine', 0.10), 50);
      setTimeout(()=>this.beep(1568, 0.12, 'sine', 0.10), 110);
    },
    gold(){
      this.beep(1318.51, 0.18, 'sine', 0.15);
      setTimeout(()=>this.beep(1568, 0.14, 'sine', 0.12), 60);
    },
    crash(){
      if (muted.v || !audioCtx) return;
      try{
        const t = audioCtx.currentTime;
        const sr = audioCtx.sampleRate || 44100;
        const buf = audioCtx.createBuffer(1, Math.floor(sr * 0.3), sr);
        const d = buf.getChannelData(0);
        for (let i=0;i<d.length;i++) d[i] = (Math.random()*2-1) * (1 - i/d.length);
        const src = audioCtx.createBufferSource();
        src.buffer = buf;
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.2, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        const filt = audioCtx.createBiquadFilter();
        filt.type = 'lowpass'; filt.frequency.value = 600;
        src.connect(filt); filt.connect(g); g.connect(audioCtx.destination);
        src.start(t);
      }catch(e){}
      this.beep(220, 0.4, 'sawtooth', 0.1);
    }
  };
  return api;
}

function createGame(opts){
  opts = opts || {};
  const storage = opts.storage || null;
  const store = createStore(storage);
  const audio = createAudio(opts.audioCtx || null);

  // 状态
  let state = 'idle'; // idle | play | over
  let score = 0;
  let best = store.best;
  let lane = 1;
  let targetLane = 1;
  let playerX = laneCenterX(1);
  let cars = [];
  let particles = [];
  let spawnTimer = 0;
  let baseSpeed = 4;
  let speedMul = 1;
  let combo = 0;
  let maxCombo = 0;
  let lastMilestone = 0;
  let shakeT = 0;
  let flashT = 0;
  let roadOffset = 0;
  let listeners = { over: [], score: [] };

  function emitScore(){
    for (const fn of listeners.score){ try{ fn(score, best); }catch(e){} }
  }
  function emitOver(){
    for (const fn of listeners.over){ try{ fn({score, best, maxCombo}); }catch(e){} }
  }

  function reset(){
    score = 0;
    lane = 1;
    targetLane = 1;
    playerX = laneCenterX(1);
    cars = [];
    particles = [];
    spawnTimer = 0;
    lastMilestone = 0;
    baseSpeed = 4;
    speedMul = 1;
    combo = 0;
    maxCombo = 0;
    shakeT = 0;
    flashT = 0;
    roadOffset = 0;
    emitScore();
  }

  function start(){
    reset();
    state = 'play';
    audio.ensure();
  }

  function gameOver(){
    if (state !== 'play') return;
    state = 'over';
    shakeT = 18;
    flashT = 18;
    audio.crash();
    if (score > best){
      best = score;
      store.save(best);
    }
    emitScore();
    emitOver();
  }

  function trySwitch(dir){
    if (state !== 'play') return false;
    const nl = lane + dir;
    if (nl < 0 || nl > 2) return false;
    targetLane = nl;
    lane = nl;
    audio.switchLane();
    return true;
  }

  function spawnCar(){
    const lanes = [0,1,2];
    for (let i=lanes.length-1;i>0;i--){
      const j = Math.floor(Math.random()*(i+1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }
    const n = Math.random() < 0.8 ? 1 : 2;
    for (let i=0;i<n;i++){
      const ln = lanes[i];
      const gold = Math.random() < 0.08;
      cars.push({
        lane: ln,
        x: carLaneX(ln),
        y: -CAR_H - 10,
        color: gold ? GOLD : COLORS[Math.floor(Math.random()*COLORS.length)],
        gold,
        speed: gold ? baseSpeed * 0.95 : baseSpeed,
      });
    }
  }

  function update(/* dt */){
    if (state !== 'play') return;

    // 速度曲线：前 200 米匀速起手 → 之后线性加速 → 1000 米封顶 2.5x
    // 设计意图：让玩家先建立手感（≈7-10 秒平稳），再慢慢加压，封顶避免后期失控
    if (score < 200) speedMul = 1;
    else speedMul = Math.min(2.5, 1 + (score - 200) / 800 * 1.5);
    const speed = baseSpeed * speedMul;

    roadOffset = (roadOffset + speed * 2) % 40;

    score += Math.max(1, Math.round(speed * 0.5));
    emitScore();

    // 里程碑反馈：每破 100 米时给三连升调叮，告诉玩家"你跑出新高度了"
    const milestone = Math.floor(score / 100);
    if (milestone > lastMilestone){
      lastMilestone = milestone;
      audio.milestone();
    }

    const targetX = laneCenterX(targetLane);
    playerX += (targetX - playerX) * 0.25;

    spawnTimer++;
    // spawn 间隔：起手 60 帧（约 1s/辆），按分数缓慢压到 30 帧（约 0.5s/辆）
    // 配合速度曲线，让前 200 米几乎全是单车道空档、有足够反应窗口
    const spawnInterval = Math.max(30, 60 - score * 0.03);
    if (spawnTimer >= spawnInterval){
      spawnTimer = 0;
      spawnCar();
    }

    for (let i=cars.length-1;i>=0;i--){
      const c = cars[i];
      c.y += c.speed * speedMul * 1.6;
      if (c.y > H + 50){
        // 出屏：连躲 +1，金车额外 +8
        combo++;
        if (combo > maxCombo) maxCombo = combo;
        if (c.gold){
          score += 8;
          c.gold = false;
          audio.gold();
        } else {
          audio.dodge();
        }
        cars.splice(i, 1);
        emitScore();
      }
    }

    // 撞车判定
    const px = playerX, py = PLAYER_Y;
    for (const c of cars){
      if (aabb(px, py, PLAYER_W, PLAYER_H, c.x, c.y, CAR_W, CAR_H)){
        for (let i=0;i<24;i++){
          particles.push({
            x: c.x + CAR_W/2,
            y: c.y + CAR_H/2,
            vx: (Math.random()-0.5) * 8,
            vy: (Math.random()-0.5) * 8,
            life: 30 + Math.random()*15,
            color: c.gold ? GOLD : '#ff7849',
            size: 2 + Math.random()*3
          });
        }
        gameOver();
        return;
      }
    }

    for (let i=particles.length-1;i>=0;i--){
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.25;
      p.life--;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (shakeT > 0) shakeT--;
    if (flashT > 0) flashT--;
  }

  return {
    // 常量（测试用）
    W, H, ROAD_W, LANE_W, ROAD_X, PLAYER_W, PLAYER_H, CAR_W, CAR_H, PLAYER_Y, COLORS, GOLD,
    // 工具
    aabb, laneCenterX, carLaneX,
    // 状态操作
    start, gameOver, reset, trySwitch, spawnCar, update,
    setMute(m){ audio.setMute(m); },
    toggleMute(){ audio.setMute(!audio.muted); },
    // 状态读
    getState(){
      return {
        state, score, best, lane, targetLane, playerX,
        carCount: cars.length, combo, maxCombo,
        speedMul, spawnTimer, roadOffset, lastMilestone,
        shakeT, flashT, particles: particles.length,
      };
    },
    getCars(){ return cars.slice(); },
    getParticles(){ return particles.slice(); },
    // 注入测试钩子
    __test_forceSpawn(lane, gold){
      cars.push({
        lane: lane == null ? 0 : lane,
        x: carLaneX(lane == null ? 0 : lane),
        y: -CAR_H - 10,
        color: gold ? GOLD : '#e74c3c',
        gold: !!gold,
        speed: baseSpeed,
      });
    },
    __test_forceCrash(lane){
      // 把一辆车放到与玩家同位置
      cars.push({
        lane: lane == null ? 1 : lane,
        x: laneCenterX(lane == null ? 1 : lane),
        y: PLAYER_Y,
        color: '#e74c3c',
        gold: false,
        speed: 0,
      });
    },
    __test_setPlayerLane(l){
      lane = l; targetLane = l; playerX = laneCenterX(l);
    },
    __test_setScore(s){
      score = s; emitScore();
    },
    on(event, fn){
      if (listeners[event]) listeners[event].push(fn);
      return ()=>{ listeners[event] = listeners[event].filter(f=>f!==fn); };
    },
    audio,
  };
}

return {
  createGame,
  W, H, ROAD_W, LANE_W, ROAD_X, PLAYER_W, PLAYER_H, CAR_W, CAR_H, PLAYER_Y, COLORS, GOLD,
  aabb, laneCenterX, carLaneX,
};
});