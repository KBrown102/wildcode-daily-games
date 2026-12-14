// 217-hopcross · 纯逻辑层（供 Node 烟测）
// 9 列网格，玩家从底部草地起跳，朝四方向跳一格；道路车流横驶、铁轨列车飞扫。
(function (global) {
  'use strict';

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const COLS = 9;
  const GRASS = 0, ROAD = 1, RAIL = 2;
  const HIT_PAD = 0.05;          // 碰撞判定冗余
  const INVULN = 1.3;            // 受击后无敌秒数

  function createGame(opts) {
    opts = opts || {};
    const seed = ((opts.seed != null ? opts.seed : (Date.now() >>> 0)) >>> 0);
    const rng = mulberry32(seed);
    const rand = (a, b) => a + (b - a) * rng();
    const randInt = (a, b) => Math.floor(rand(a, b + 1));

    const state = {
      cols: COLS,
      seed: seed,
      status: 'ready',                 // ready | play | over
      player: { col: 4, row: 0 },
      rows: [],
      generatedTo: -1,
      maxRow: 0,
      score: 0,
      hearts: 3,
      invuln: 0,
      elapsed: 0,
      best: opts.best || 0,
      diff: 1,
    };

    function consecutiveDanger(idx) {
      let run = 0;
      for (let i = idx - 1; i >= 0; i--) {
        const t = state.rows[i].type;
        if (t === ROAD || t === RAIL) run++; else break;
      }
      return run;
    }

    function genRow(rowIndex) {
      let type;
      if (rowIndex <= 1) {
        type = GRASS;
      } else {
        const dangerRun = consecutiveDanger(rowIndex);
        if (dangerRun >= 3) type = GRASS;
        else {
          const r = rng();
          if (r < 0.42) type = GRASS;
          else if (r < 0.86) type = ROAD;
          else type = RAIL;
        }
      }
      const lane = { type: type, rowIndex: rowIndex };
      if (type === GRASS) {
        lane.blocked = new Array(COLS).fill(false);
        const n = randInt(0, 3);
        let placed = 0, guard = 0;
        while (placed < n && guard++ < 40) {
          const c = randInt(0, COLS - 1);
          if (!lane.blocked[c]) { lane.blocked[c] = true; placed++; }
        }
        if (rowIndex === 0) lane.blocked[4] = false;
      } else if (type === ROAD) {
        const sp = (rand(1.6, 2.6) + state.diff * 0.18);
        lane.dir = rng() < 0.5 ? 1 : -1;
        lane.speed = sp;
        lane.cars = [];
        lane.spawnTimer = rand(0.2, 0.9);
        lane.spawnGap = Math.max(0.95, rand(1.7, 2.5) - state.diff * 0.05);
        lane.len = rng() < 0.25 ? 2 : 1;
      } else { // RAIL
        lane.dir = rng() < 0.5 ? 1 : -1;
        lane.speed = 7 + state.diff * 0.6;
        lane.train = null;
        lane.trainTimer = rand(1.6, 3.4);
        lane.len = 0;
      }
      return lane;
    }

    function ensureRows(upTo) {
      while (state.generatedTo < upTo) {
        const ni = state.generatedTo + 1;
        state.rows[ni] = genRow(ni);
        state.generatedTo = ni;
      }
    }

    ensureRows(16);

    function laneAt(rowIndex) {
      ensureRows(rowIndex + 4);
      return state.rows[rowIndex];
    }

    function canStand(col, rowIndex) {
      if (col < 0 || col >= COLS || rowIndex < 0) return false;
      const lane = laneAt(rowIndex);
      if (!lane) return false;
      if (lane.type === GRASS && lane.blocked[col]) return false;
      return true;
    }

    function start() {
      if (state.status === 'ready') state.status = 'play';
    }

    function hop(dir) {
      if (state.status !== 'play') return false;
      const p = state.player;
      let nc = p.col, nr = p.row;
      if (dir === 'up') nr++;
      else if (dir === 'down') nr = Math.max(0, nr - 1);
      else if (dir === 'left') nc--;
      else if (dir === 'right') nc++;
      else return false;
      if (!canStand(nc, nr)) return false;
      p.col = nc; p.row = nr;
      if (nr > state.maxRow) {
        state.maxRow = nr;
        state.score = nr;
        state.diff = 1 + nr * 0.02;
      }
      return true;
    }

    function hit() {
      state.hearts--;
      state.invuln = INVULN;
      if (state.hearts <= 0) {
        state.hearts = 0;
        state.status = 'over';
        if (state.score > state.best) state.best = state.score;
      }
    }

    function update(dt) {
      if (state.status !== 'play') return;
      if (dt > 0.05) dt = 0.05;
      state.elapsed += dt;
      if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);

      ensureRows(state.player.row + 16);

      const pRow = state.player.row;
      for (let r = Math.max(0, pRow - 1); r <= pRow + 1; r++) {
        const lane = state.rows[r];
        if (!lane) continue;
        if (lane.type === ROAD) {
          lane.spawnTimer -= dt;
          if (lane.spawnTimer <= 0) {
            lane.spawnTimer += lane.spawnGap;
            const fromLeft = lane.dir > 0;
            const sx = fromLeft ? -lane.len / 2 - 0.5 : COLS + lane.len / 2 + 0.5;
            lane.cars.push({ x: sx, len: lane.len, dir: lane.dir, speed: lane.speed });
          }
          for (let i = lane.cars.length - 1; i >= 0; i--) {
            const c = lane.cars[i];
            c.x += c.dir * c.speed * dt;
            if (c.x - c.len / 2 > COLS + 1 || c.x + c.len / 2 < -1) lane.cars.splice(i, 1);
          }
        } else if (lane.type === RAIL) {
          if (lane.train) {
            lane.train.x += lane.train.dir * lane.train.speed * dt;
            if (lane.train.x - lane.train.len / 2 > COLS + 1 || lane.train.x + lane.train.len / 2 < -1) {
              lane.train = null;
              lane.trainTimer = rand(1.8, 3.6);
            }
          } else {
            lane.trainTimer -= dt;
            if (lane.trainTimer <= 0) {
              const fromLeft = lane.dir > 0;
              const len = randInt(4, 6);
              const sx = fromLeft ? -len / 2 - 0.5 : COLS + len / 2 + 0.5;
              lane.train = { x: sx, len: len, dir: lane.dir, speed: lane.speed };
              lane.len = len;
            }
          }
        }
      }

      if (state.invuln <= 0) {
        const lane = state.rows[pRow];
        if (lane && lane.type === ROAD) {
          for (const c of lane.cars) {
            if (Math.abs(c.x - state.player.col) < c.len / 2 + 0.5 - HIT_PAD) { hit(); break; }
          }
        } else if (lane && lane.type === RAIL && lane.train) {
          const t = lane.train;
          if (Math.abs(t.x - state.player.col) < t.len / 2 + 0.5 - HIT_PAD) hit();
        }
      }
    }

    return {
      state: state,
      start: start,
      hop: hop,
      update: update,
      canStand: canStand,
      laneAt: laneAt,
      COLS: COLS,
      GRASS: GRASS, ROAD: ROAD, RAIL: RAIL,
    };
  }

  const api = { createGame: createGame, COLS: COLS, GRASS: GRASS, ROAD: ROAD, RAIL: RAIL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.HopGame = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
