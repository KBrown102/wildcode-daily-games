/**
 * run.js — 《踏汐·跃》单局玩法状态机（纯逻辑，不碰 DOM/Canvas）
 * ------------------------------------------------------------------
 * 职责：台子生成 / 规律位移推进 / 蓄力跳跃 / 落地判定 / 计分 / 章节 / 图鉴
 * 纪律：
 *   - noop 恒 0：不蓄力不松手 → 距离/分数/连击全为 0
 *   - 位移用显式 active 标记驱动三角波（不靠区间推断）；v1.2 起落上不冻结
 *   - 所有随机数走种子 PRNG，保证 daily/回放可复现
 *   - v1.1：落地站真实落点 standX（不吸附中心）；角色渲染基准 STAND_Y；
 *           落水进入 fail 终态（由 main 弹结算）；模式只影响指引线显隐。
 *   - v1.2：动态台落上后继续原节奏运动；角色用 standRatio（落点相对台半宽的比例）
 *           随台漂移/缩放，保证"站在冰上"不悬空；渲染尾部多留一台。
 * @module game/run
 */
(function (root) {
  'use strict';
  var NS = root.TidalLeap || (root.TidalLeap = {});
  var C = NS.Config;

  /** mulberry32 种子随机 */
  function prng(seed) {
    var a = seed >>> 0;
    return function () {
      a += 0x6D2B79F5;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /**
   * @param {object} opts {seed, mode:'easy'|'adventure', dex:object}
   */
  function Run(opts) {
    opts = opts || {};
    this.mode = opts.mode === C.MODES.ADVENTURE ? C.MODES.ADVENTURE : C.MODES.EASY;
    this.seed = (opts.seed >>> 0) || (Date.now() >>> 0);
    this.rng = prng(this.seed);
    this.reset();
  }

  Run.prototype.reset = function () {
    var W = C.WORLD;
    this.state = 'ready';        // ready | air | fall | fail | over
    this.t = 0;                  // 本局运动时间（s），驱动三角波/缩放
    this.gen = 0;                // 当前所在台序号
    this.maxGen = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.perfects = 0;
    this.steps = 0;
    this.chapter = 0;
    this.airT = 0;
    this.startX = 0;             // 起跳那一刻的 x（真实落点）
    this.vx = 0;
    this.landX = 0;              // 预测/实际落点 x
    this.standX = 0;             // 当前站立真实 x（不吸附台中心）
    this.standRatio = 0;         // 落点相对当前台半宽的比例(-1..1)，随台缩放/漂移同步更新 standX
    this.fallT = 0;
    this.lastResult = null;      // {type:'land'|'perfect'|'miss', ...}
    this.newSpecies = -1;
    this.dex = {};               // 本局收录（外部存档合并）
    this.islands = [];
    // 起始台（静态大台）
    this.islands.push(this._makeIsland(0, 0, W.SIZE_BASE, { noDrift: true }));
    this._generate(7);
  };

  /** 生成一块台子（x,z 用 x/y 平面，z 即画面纵深固定 0——横版） */
  Run.prototype._makeIsland = function (id, x, size, flags) {
    flags = flags || {};
    var P = C.PLATFORM, O = C.ONBOARD;
    var isl = {
      id: id, x: x, y: 0, size: size, baseSize: size,
      gen: id, sp: -1, drift: null, pulse: null,
      frozen: false, scale: 1
    };
    // 新手保护：前几步静态大台
    if (!flags.noDrift && id >= O.STEPS) {
      isl.size *= (this.gen < O.STEPS ? O.SIZE_MULT : 1);
      // 漂移台
      if (id >= P.DRIFT.minGen && this.rng() < P.DRIFT.chance) {
        isl.drift = {
          active: false, frozen: false,
          amplitude: P.DRIFT.amplitude,
          speed: P.DRIFT.speed,
          period: P.DRIFT.period,
          delay: P.DRIFT.delay,
          started: 0,
          // 初相随机取半周期或 3/4 周期，让相邻台运动方向错开
          phase: this.rng() < 0.5 ? P.DRIFT.period / 4 : 3 * P.DRIFT.period / 4
        };
      }
      // 呼吸缩放台
      if (!isl.drift && id >= P.PULSE.minGen && this.rng() < P.PULSE.chance) {
        isl.pulse = {
          active: false, frozen: false,
          minScale: P.PULSE.minScale, maxScale: P.PULSE.maxScale,
          period: P.PULSE.period, started: 0, scale: P.PULSE.minScale
        };
      }
    }
    // 物种：每 6 步一个，确定性轮转
    if (id > 0 && (id - 1) % 6 === 0) isl.sp = ((id - 1) / 6) % C.SPECIES.length;
    return isl;
  };

  /** 向前补台：步长随距离递增（陪练），间距有上限保证可达 */
  Run.prototype._generate = function (ahead) {
    var W = C.WORLD;
    while (this.islands.length <= this.gen + (ahead || 6)) {
      var last = this.islands[this.islands.length - 1];
      var g = last.gen + 1;
      var step = (g === 1 ? W.STEP_FIRST : W.STEP_BASE + Math.min(W.STEP_GROW_CAP, g * W.STEP_GROW));
      var size = Math.max(W.SIZE_MIN, W.SIZE_BASE - g * W.SIZE_SHRINK);
      var x = last.x + step;
      this.islands.push(this._makeIsland(g, x, size));
    }
  };

  /** 台子当前实际 x（三角波位移 / 缩放不改变中心，只改变有效半宽） */
  Run.prototype.islandX = function (isl) {
    return isl.x + C.PLATFORM.driftOffset(this.t, isl.drift);
  };
  /** 台子当前有效半宽 */
  Run.prototype.islandHalf = function (isl) {
    var s = isl.pulse ? C.PLATFORM.pulseScale(this.t, isl.pulse) : 1;
    return isl.size * s / 2;
  };
  /** 台子此刻是否完全展开（呼吸台共鸣判定） */
  Run.prototype.isExpanded = function (isl) {
    if (!isl.pulse) return true;
    var q = isl.pulse;
    var s = C.PLATFORM.pulseScale(this.t, q);
    return s >= q.maxScale - 0.02;
  };

  /** 激活目标台：进入视野的台子启动位移/缩放；v1.2 起落上不冻结，台子持续原节奏 */
  Run.prototype._activateTarget = function () {
    var target = this.islands[this.gen + 1];
    if (!target) return;
    if (target.drift && !target.drift.active) {
      target.drift.active = true;
      target.drift.started = this.t + target.drift.delay;
    }
    if (target.pulse && !target.pulse.active) {
      target.pulse.active = true;
      target.pulse.started = this.t;
    }
  };

  /** 当前玩家站立 x（真实落点，不吸附台中心） */
  Run.prototype.currentX = function () {
    return this.standX;
  };

  /** 当前模式是否显示指引线（简单全程 / 冒险仅前三块） */
  Run.prototype.guideEnabled = function () {
    return C.MODES.isGuide(this.mode, this.gen);
  };

  /** 落地预测：给定按住毫秒，算出会落在哪块台、是否命中（供渲染落点圈） */
  Run.prototype.predict = function (holdMs) {
    var dist = C.CHARGE.distanceForHold(holdMs);
    var px = this.currentX() + dist;
    var target = this.islands[this.gen + 1];
    if (!target) return { x: px, hit: false, perfect: false, target: null, error: 0 };
    var cx = this.islandX(target), half = this.islandHalf(target);
    var error = Math.abs(px - cx);
    return {
      x: px, hit: error <= half - 3, perfect: error <= C.WORLD.PERFECT_R,
      target: target, error: error
    };
  };

  /** 起跳：holdMs → 水平速度；竖直用固定抛物线（与 422 手感一致） */
  Run.prototype.jump = function (holdMs) {
    if (this.state !== 'ready') return false;
    holdMs = clamp(holdMs, 0, C.CHARGE.MAX_HOLD);
    var dist = C.CHARGE.distanceForHold(holdMs);
    var T = 2 * C.WORLD.JUMP_VY / C.WORLD.GRAVITY;
    this.startX = this.currentX();
    this.vx = dist / T;
    this.airT = 0;
    this.landX = this.startX + dist;
    this.state = 'air';
    return true;
  };

  /** 玩家当前位置（供渲染）。y 基准为 STAND_Y（角色上移后的站立线） */
  Run.prototype.playerPos = function () {
    var W = C.WORLD;
    if (this.state === 'ready') return { x: this.standX, y: W.STAND_Y, squash: 1 };
    if (this.state === 'air') {
      var t = this.airT;
      return {
        x: this.startX + this.vx * t,
        y: W.STAND_Y - W.JUMP_VY * t + 0.5 * W.GRAVITY * t * t,
        squash: 1
      };
    }
    if (this.state === 'fall') {
      // 落水下沉演出（0.5s 后由 main 弹结算）
      return { x: this.landX, y: W.STAND_Y + this.fallT * 320, squash: 1 };
    }
    // fail / over：停在沉下去的位置
    return { x: this.landX, y: W.STAND_Y + Math.max(0, this.fallT) * 320, squash: 1 };
  };

  /** 落地结算（内部）：命中则前进 + 计分；失手则进入 fail（落水→结算） */
  Run.prototype._land = function () {
    var target = this.islands[this.gen + 1];
    var px = this.landX;
    var hit = false, perfect = false, expanded = false;
    if (target) {
      var cx = this.islandX(target), half = this.islandHalf(target);
      var error = Math.abs(px - cx);
      hit = error <= half - 3;
      perfect = error <= C.WORLD.PERFECT_R;
      expanded = this.isExpanded(target);
    }
    if (hit) {
      // v1.2：动态台落上后继续原节奏运动（不冻结）；记下落点相对台半宽的比例，
      // 之后每帧按此比例重算 standX，角色随台漂移/缩放，始终"站在冰上"不悬空。
      var halfNow = this.islandHalf(target);
      this.standRatio = halfNow > 0 ? clamp((px - this.islandX(target)) / halfNow, -1, 1) : 0;

      this.gen = target.gen;
      if (this.gen > this.maxGen) this.maxGen = this.gen;
      this.standX = px;            // 真实落点：站哪儿算哪儿，不吸附中心
      this.steps++;
      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      var gain = C.SCORE.LAND + this.combo * C.SCORE.COMBO_STEP;
      if (perfect) { gain += C.SCORE.PERFECT; this.perfects++; }
      if (target.pulse && expanded) gain += C.SCORE.PULSE_BONUS;
      this.score += gain;

      // 图鉴收录
      this.newSpecies = -1;
      if (target.sp >= 0 && !this.dex[target.sp]) {
        this.dex[target.sp] = true;
        this.newSpecies = target.sp;
        this.score += C.SCORE.SPECIES;
      }
      // 章节推进
      var chapters = C.CHAPTERS, ch = 0;
      for (var i = chapters.length - 1; i >= 0; i--) {
        if (this.maxGen >= chapters[i].from) { ch = i; break; }
      }
      this.chapter = ch;

      this.state = 'ready';
      this.airT = 0;
      this.lastResult = { type: perfect ? 'perfect' : 'land', error: Math.abs(px - this.islandX(target)), gain: gain };
      this._generate(7);
      this._activateTarget();
      return this.lastResult;
    } else {
      // 失败机制：落水下沉 → fail 终态 → main 弹结算（不再温柔托回）
      this.combo = 0;
      this.state = 'fall';
      this.fallT = 0;
      this.lastResult = { type: 'miss', error: target ? Math.abs(px - this.islandX(target)) : 999 };
      return this.lastResult;
    }
  };

  /** 主循环步进（纯逻辑；dt 秒） */
  Run.prototype.update = function (dt) {
    if (dt > 0.05) dt = 0.05;
    if (this.state === 'over' || this.state === 'fail') return;
    this.t += dt;
    this._activateTarget();
    // v1.2：站在动态台上时按落点比例同步跟随台子漂移/缩放，角色不悬空
    if (this.state === 'ready') {
      var cur = this.islands[this.gen];
      if (cur) this.standX = this.islandX(cur) + this.standRatio * this.islandHalf(cur);
    }

    if (this.state === 'air') {
      this.airT += dt;
      var T = 2 * C.WORLD.JUMP_VY / C.WORLD.GRAVITY;
      if (this.airT >= T) this._land();
    } else if (this.state === 'fall') {
      this.fallT += dt;
      if (this.fallT >= 0.5) this.state = 'fail';   // 落水演出结束 → 待结算
    }
  };

  Run.prototype.finish = function () { this.state = 'over'; };

  /** 测试钩子：直接把玩家放到某台（用于冒烟/回归） */
  Run.prototype.debugPlace = function (gen) {
    gen = clamp(gen, 0, this.islands.length - 1);
    this._generate(gen + 8 - this.islands.length + 8);
    this.gen = gen;
    this.maxGen = Math.max(this.maxGen, gen);
    this.standX = this.islandX(this.islands[gen]);
    this.standRatio = 0;         // debug 放到台中心
    this.state = 'ready';
    this._activateTarget();
  };

  NS.Run = Run;
  NS.prng = prng;
})(typeof window !== 'undefined' ? window : globalThis);
