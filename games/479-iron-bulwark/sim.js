/* 铁壁 · Iron Bulwark — 纯逻辑内核（UMD，Node 直测 / 浏览器 window.IronSim）
 * 俯视坦克保卫战：真实直线弹道 + 砖墙可破 + 钢墙阻挡 + 波次陪练 + 连击。
 * 反刷分铁律：分数只来自击毁（killEnemy），noop 恒 0。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IronSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var W = 720, H = 960, DT = 1 / 120;
  var BASE = { x: 360, y: 882, r: 26 };
  var PLAYER_R = 15;
  var PLAYER_SPEED = 196;
  var PLAYER_FIRE_CD = 0.16;
  var BULLET_SPEED = 500;
  var ENEMY_BULLET_SPEED = 250;
  var COMBO_WINDOW = 2.2;
  var INVUL = 0.72;
  var SIGHT = 155; // 索敌半径：离开它只打基地，不追着玩家咬

  var ETYPES = {
    scout:  { hp: 1, speed: 68, r: 13, score: 100, fire: 2.5, color: '#7fd1c1' },
    gunner: { hp: 2, speed: 52, r: 16, score: 180, fire: 2.05, color: '#e0a458' },
    heavy:  { hp: 3, speed: 40, r: 19, score: 320, fire: 1.7, color: '#d9605b' }
  };
  var SKIN_UNLOCKS = [0, 30, 80, 160, 280]; // 累计击杀解锁五款涂装

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function dist2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }

  // 静态掩体：中央通道 + 两侧砖墙（砖可破、钢不可破）
  function buildWalls() {
    var ws = [];
    function brick(x, y, w, h) { ws.push({ x: x, y: y, w: w, h: h, hp: 2, steel: false }); }
    function steel(x, y, w, h) { ws.push({ x: x, y: y, w: w, h: h, hp: Infinity, steel: true }); }
    // 上层两翼砖阵
    brick(70, 250, 120, 22); brick(190, 250, 22, 80); brick(530, 250, 22, 80); brick(552, 250, 120, 22);
    // 中层掩体，留中央通道 x≈300..420
    brick(120, 430, 22, 96); brick(142, 500, 120, 22);
    brick(578, 430, 22, 96); brick(458, 500, 120, 22);
    steel(246, 636, 58, 22); steel(416, 636, 58, 22);
    // 基地前护墙（可被敌军清掉，noop 仍能打到基地）
    brick(250, 806, 90, 20); brick(380, 806, 90, 20);
    return ws;
  }

  function create(seed) {
    var st = {
      seed: (seed >>> 0) || 1, rnd: null, uid: 0,
      phase: 'ready', t: 0, wave: 0, score: 0, kills: 0,
      combo: 0, comboT: 0, bestCombo: 0, waveFlash: 0,
      moveX: 0, moveY: 0, firing: false, aimAngle: null,
      player: null, base: null,
      enemies: [], bullets: [], walls: [], drops: [], fx: [],
      spawnQueue: [], spawnCd: 0, gapT: 0, shake: 0,
      totalKills: 0, hitStop: 0, killsByType: null
    };
    reset(st, st.seed);
    return st;
  }

  function reset(st, seed) {
    if (seed !== undefined) st.seed = (seed >>> 0) || 1;
    st.rnd = mulberry32(st.seed);
    st.uid = 0;
    st.phase = 'ready'; st.t = 0; st.wave = 0; st.score = 0; st.kills = 0;
    st.combo = 0; st.comboT = 0; st.bestCombo = 0; st.waveFlash = 0;
    st.moveX = 0; st.moveY = 0; st.firing = false;
    st.player = { x: BASE.x, y: 792, angle: -Math.PI / 2, hp: 3, maxHp: 5, shield: 0, fireCd: 0, invul: 0, skin: 0 };
    st.aimAngle = null;
    st.base = { x: BASE.x, y: BASE.y, hp: 100, maxHp: 100, hitFlash: 0 };
    st.enemies = []; st.bullets = []; st.walls = buildWalls(); st.drops = []; st.fx = [];
    st.spawnQueue = []; st.spawnCd = 0; st.gapT = 0; st.shake = 0; st.hitStop = 0;
    st.killsByType = { scout: 0, gunner: 0, heavy: 0 };
    // totalKills 跨 reset 保留（图鉴累计），由外部存档注入
  }

  function start(st) {
    if (st.phase === 'play') return;
    if (st.phase === 'over') reset(st, st.seed + 1);
    st.phase = 'play';
    nextWave(st);
  }

  function waveTypes(wave) {
    var q = [];
    var n = 2 + Math.ceil(wave * 1.5); // 放缓密度增长：1波5→5波10→10波17（原 5/13/23）
    for (var i = 0; i < n; i++) {
      var r = st_rndHash(wave, i);
      var t;
      if (wave <= 1) t = r < 0.78 ? 'scout' : 'gunner';
      else if (wave <= 3) t = r < 0.45 ? 'scout' : (r < 0.85 ? 'gunner' : 'heavy');
      else t = r < 0.30 ? 'scout' : (r < 0.68 ? 'gunner' : 'heavy');
      q.push(t);
    }
    return q;
  }
  // 用固定哈希代替消耗 rnd，保证波次构成只随 seed+wave 变（确定性、可复盘）
  function st_rndHash(wave, i) {
    var x = (st_hashSeed ^ Math.imul(wave + 1, 2654435761) ^ Math.imul(i + 1, 40503)) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 2246822507) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 3266489909) >>> 0;
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  }
  var st_hashSeed = 1;

  function nextWave(st) {
    if (st.wave > 0) {
      // 清波奖励回一点基地（守住有回报），但 noop 清不了波故白嫖不到
      st.base.hp = Math.min(st.base.maxHp, st.base.hp + 10);
    }
    st.wave += 1;
    st_hashSeed = st.seed;
    st.spawnQueue = waveTypes(st.wave);
    st.spawnCd = 0.5;
    st.waveFlash = 1.6;
    // 低惩罚：每波玩家回 1 心（上限 5），不击杀不推进波次故不白嫖
    st.player.hp = Math.min(st.player.maxHp, st.player.hp + (st.wave > 1 ? 1 : 0));
  }

  function spawnEnemy(st, type, x, y) {
    var d = ETYPES[type];
    var e = {
      id: ++st.uid, type: type, x: x, y: y, angle: Math.PI / 2,
      hp: d.hp, maxHp: d.hp, r: d.r, speed: d.speed,
      fireCd: 1.0 + st.rnd() * 1.0, hitFlash: 0, slow: 0
    };
    st.enemies.push(e);
    return e;
  }

  function setMove(st, dx, dy) {
    var m = Math.hypot(dx, dy);
    if (m > 0.01) { st.moveX = dx / m; st.moveY = dy / m; }
    else { st.moveX = 0; st.moveY = 0; }
  }
  function setFire(st, on) { st.firing = !!on; }
  // 独立瞄准角（优先于移动朝向）：键盘玩法移动即转向，指针玩法可独立瞄准
  function setAim(st, angle) { st.aimAngle = (isFinite(angle) ? angle : null); }

  function hitWall(st, x, y, r) {
    for (var i = 0; i < st.walls.length; i++) {
      var w = st.walls[i];
      if (x + r > w.x && x - r < w.x + w.w && y + r > w.y && y - r < w.y + w.h) return w;
    }
    return null;
  }

  function moveCircle(st, obj, dx, dy, r) {
    var nx = clamp(obj.x + dx, r + 6, W - r - 6);
    var ny = clamp(obj.y + dy, r + 6, H - r - 6);
    var wall = hitWall(st, nx, ny, r);
    if (!wall) { obj.x = nx; obj.y = ny; return null; }
    // 分轴滑行：先试 x，再试 y
    if (!hitWall(st, nx, obj.y, r)) obj.x = nx;
    if (!hitWall(st, obj.x, ny, r)) obj.y = ny;
    return wall;
  }

  function fireBullet(st, x, y, angle, owner, speed, dmg) {
    st.bullets.push({
      id: ++st.uid, x: x, y: y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      owner: owner, r: 4, dmg: dmg, life: 2.6
    });
  }

  function killEnemy(st, e) {
    var d = ETYPES[e.type];
    st.combo += 1;
    st.comboT = COMBO_WINDOW;
    if (st.combo > st.bestCombo) st.bestCombo = st.combo;
    var mult = 1 + Math.min(st.combo - 1, 10) * 0.15; // 连击倍率封顶 ×2.5
    st.score += Math.round(d.score * mult);
    st.kills += 1;
    st.totalKills += 1;
    st.killsByType[e.type] = (st.killsByType[e.type] || 0) + 1;
    st.fx.push({ x: e.x, y: e.y, t: 0.42, max: 0.42, kind: 'boom', color: d.color });
    st.shake = Math.min(1, st.shake + 0.28);
    st.hitStop = 0.035;
    // 道具掉落（shield / repair）——充当前进的安全垫
    if (st.rnd() < 0.16) {
      st.drops.push({ x: e.x, y: e.y, type: st.rnd() < 0.5 ? 'shield' : 'repair', t: 0, born: st.t });
    }
    var idx = st.enemies.indexOf(e);
    if (idx >= 0) st.enemies.splice(idx, 1);
  }

  function hurtBase(st) {
    st.base.hp = Math.max(0, st.base.hp - 6);
    st.base.hitFlash = 0.3;
    st.shake = Math.min(1, st.shake + 0.2);
    st.fx.push({ x: st.base.x, y: st.base.y, t: 0.3, max: 0.3, kind: 'spark', color: '#ff8a5b' });
  }

  function step(st) {
    if (st.phase !== 'play') return;
    if (st.hitStop > 0) { st.hitStop -= DT; }
    var dt = DT;
    st.t += dt;
    if (st.waveFlash > 0) st.waveFlash -= dt;
    if (st.shake > 0) st.shake = Math.max(0, st.shake - dt * 2.6);
    if (st.base.hitFlash > 0) st.base.hitFlash -= dt;
    if (st.comboT > 0) { st.comboT -= dt; if (st.comboT <= 0) st.combo = 0; }

    // ---- 玩家 ----
    var p = st.player;
    if (p.invul > 0) p.invul -= dt;
    if (p.fireCd > 0) p.fireCd -= dt;
    if (st.moveX !== 0 || st.moveY !== 0) {
      if (st.aimAngle === null) p.angle = Math.atan2(st.moveY, st.moveX);
      moveCircle(st, p, st.moveX * PLAYER_SPEED * dt, st.moveY * PLAYER_SPEED * dt, PLAYER_R);
    }
    if (st.aimAngle !== null) p.angle = st.aimAngle;
    if (st.firing && p.fireCd <= 0) {
      var bx = p.x + Math.cos(p.angle) * (PLAYER_R + 6);
      var by = p.y + Math.sin(p.angle) * (PLAYER_R + 6);
      fireBullet(st, bx, by, p.angle, 'p', BULLET_SPEED, 1);
      p.fireCd = PLAYER_FIRE_CD;
    }

    // ---- 波次生成 / 推进 ----
    if (st.spawnQueue.length > 0) {
      st.spawnCd -= dt;
      if (st.spawnCd <= 0) {
        var lane = [150, 360, 570][Math.floor(st.rnd() * 3)];
        var jx = (st.rnd() - 0.5) * 70;
        spawnEnemy(st, st.spawnQueue.shift(), clamp(lane + jx, 40, W - 40), -20);
        st.spawnCd = Math.max(0.26, 0.5 - st.wave * 0.015);
      }
    } else if (st.enemies.length === 0) {
      st.gapT += dt;
      if (st.gapT >= 1.4) { st.gapT = 0; nextWave(st); }
    }

    // ---- 敌军 AI ----
    for (var i = 0; i < st.enemies.length; i++) {
      var e = st.enemies[i];
      if (!e || e.hp <= 0) continue;
      if (e.hitFlash > 0) e.hitFlash -= dt;
      var d = ETYPES[e.type];
      // 目标：玩家近则打玩家，否则打基地
      var tx = st.base.x, ty = st.base.y;
      if (dist2(e.x, e.y, p.x, p.y) < SIGHT * SIGHT) { tx = p.x; ty = p.y; }
      var ang = Math.atan2(ty - e.y, tx - e.x);
      e.angle = ang;
      var spd = d.speed * (e.slow > 0 ? 0.55 : 1);
      if (e.slow > 0) e.slow -= dt;
      var blocked = moveCircle(st, e, Math.cos(ang) * spd * dt, Math.sin(ang) * spd * dt, e.r);
      e.fireCd -= dt;
      if (e.fireCd <= 0) {
        // 前方有砖墙则打墙清路；否则朝目标射击
        fireBullet(st, e.x + Math.cos(ang) * (e.r + 4), e.y + Math.sin(ang) * (e.r + 4), ang, 'e', ENEMY_BULLET_SPEED, 1);
        e.fireCd = d.fire * (0.82 + st.rnd() * 0.36);
      }
      void blocked;
    }

    // ---- 子弹 ----
    for (var b = st.bullets.length - 1; b >= 0; b--) {
      var bu = st.bullets[b];
      bu.x += bu.vx * dt; bu.y += bu.vy * dt; bu.life -= dt;
      var dead = bu.life <= 0 || bu.x < -10 || bu.x > W + 10 || bu.y < -10 || bu.y > H + 10;
      if (!dead) {
        // 撞墙
        for (var wi = 0; wi < st.walls.length; wi++) {
          var w = st.walls[wi];
          if (bu.x + bu.r > w.x && bu.x - bu.r < w.x + w.w && bu.y + bu.r > w.y && bu.y - bu.r < w.y + w.h) {
            if (!w.steel) {
              w.hp -= bu.dmg;
              if (w.hp <= 0) {
                st.fx.push({ x: bu.x, y: bu.y, t: 0.3, max: 0.3, kind: 'spark', color: '#cbb08a' });
                st.walls.splice(wi, 1);
              }
            }
            dead = true;
            break;
          }
        }
      }
      if (!dead && bu.owner === 'p') {
        for (var ei = 0; ei < st.enemies.length; ei++) {
          var en = st.enemies[ei];
          if (dist2(bu.x, bu.y, en.x, en.y) < (bu.r + en.r) * (bu.r + en.r)) {
            en.hp -= bu.dmg; en.hitFlash = 0.12; en.slow = 0.18;
            st.fx.push({ x: bu.x, y: bu.y, t: 0.18, max: 0.18, kind: 'spark', color: '#fff1c9' });
            dead = true;
            if (en.hp <= 0) killEnemy(st, en);
            break;
          }
        }
      } else if (!dead && bu.owner === 'e') {
        if (dist2(bu.x, bu.y, p.x, p.y) < (bu.r + PLAYER_R) * (bu.r + PLAYER_R) && p.invul <= 0) {
          if (p.shield > 0) {
            p.shield -= 1; p.invul = INVUL;
            st.fx.push({ x: p.x, y: p.y, t: 0.3, max: 0.3, kind: 'shield', color: '#7fd1ff' });
          } else {
            p.hp -= 1; p.invul = INVUL; st.shake = Math.min(1, st.shake + 0.4);
            st.fx.push({ x: p.x, y: p.y, t: 0.35, max: 0.35, kind: 'boom', color: '#ff8a5b' });
          }
          dead = true;
        }
        if (!dead && dist2(bu.x, bu.y, st.base.x, st.base.y) < (bu.r + BASE.r) * (bu.r + BASE.r)) {
          hurtBase(st); dead = true;
        }
      }
      if (dead) st.bullets.splice(b, 1);
    }

    // ---- 道具拾取 ----
    for (var dI = st.drops.length - 1; dI >= 0; dI--) {
      var dr = st.drops[dI];
      dr.t += dt;
      if (dist2(dr.x, dr.y, p.x, p.y) < (PLAYER_R + 18) * (PLAYER_R + 18)) {
        if (dr.type === 'shield') p.shield = Math.min(3, p.shield + 1);
        else st.base.hp = Math.min(st.base.maxHp, st.base.hp + 22);
        st.fx.push({ x: dr.x, y: dr.y, t: 0.4, max: 0.4, kind: 'pickup', color: '#ffe08a' });
        st.drops.splice(dI, 1);
      } else if (dr.t > 16) {
        st.drops.splice(dI, 1);
      }
    }

    // ---- 特效衰减 ----
    for (var f = st.fx.length - 1; f >= 0; f--) {
      st.fx[f].t -= dt;
      if (st.fx[f].t <= 0) st.fx.splice(f, 1);
    }

    // ---- 非有限守卫（防御性）----
    if (!isFinite(p.x) || !isFinite(p.y) || !isFinite(p.angle)) { p.x = BASE.x; p.y = 792; p.angle = -Math.PI / 2; }
    if (!isFinite(st.base.hp)) st.base.hp = 0;

    // ---- 结束判定 ----
    if (st.base.hp <= 0 || p.hp <= 0) {
      st.phase = 'over';
      st.moveX = 0; st.moveY = 0; st.firing = false;
    }
  }

  function update(st, dtMs) {
    if (dtMs < 0) dtMs = 0;
    st._acc = (st._acc || 0) + Math.min(dtMs, 250) / 1000;
    var guard = 0;
    while (st._acc >= DT && guard < 40) { step(st); st._acc -= DT; guard++; }
  }

  function skinUnlocked(totalKills, idx) { return totalKills >= SKIN_UNLOCKS[idx]; }

  var api = {
    W: W, H: H, DT: DT, BASE: BASE, PLAYER_R: PLAYER_R,
    ETYPES: ETYPES, SKIN_UNLOCKS: SKIN_UNLOCKS,
    create: create, reset: reset, start: start, step: step, update: update,
    setMove: setMove, setFire: setFire, setAim: setAim, spawnEnemy: spawnEnemy,
    skinUnlocked: skinUnlocked,
    // 测试钩子
    _hashSeed: function (s) { st_hashSeed = s >>> 0; },
    _forceState: function (st, patch) { for (var k in patch) if (patch.hasOwnProperty(k)) st[k] = patch[k]; }
  };
  return api;
});
