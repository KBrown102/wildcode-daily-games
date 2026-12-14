/**
 * config.js — 《踏汐·跃 · Tidal Leap》全局配置与数值常量
 * ------------------------------------------------------------------
 * 数值来源：微信小游戏《团子向前跳》逆向分析（distanceForHold / driftPosition）
 * 复刻核心手感 + 本作调校，全部集中于此，禁止在业务代码散落魔法数字。
 * v1.1：新增模式(mode)/皮肤(SKINS)/站立线(PLAYER_LIFT)/失败与靶心参数。
 * @module data/config
 */
(function (root) {
  'use strict';
  var NS = root.TidalLeap || (root.TidalLeap = {});

  /** 蓄力→距离映射（竞品公式：dist = BASE + SLOPE * holdMs，clamp 到 MAX_HOLD）
   *  竞品原值 44 + 0.205*t @ 1200ms。本作 log：满蓄 1200ms→290 逻辑单位。
   *  保留线性映射（肌肉记忆友好），仅把平台间距按本作场宽等比缩放。 */
  var CHARGE = Object.freeze({
    BASE: 44,          // 起跳基础距离（瞬按也能跳一小步，绝不原地掉落）
    SLOPE: 0.205,      // 每毫秒增加的像素距离
    MAX_HOLD: 1200,    // 满蓄时长（ms）——比原 422 的 760ms 慢 58%，落点更好控
    MIN_HOLD: 0,
    // 反向：距离→所需按住时长
    holdForDistance: function (dist) {
      return Math.max(0, Math.min(CHARGE.MAX_HOLD, (dist - CHARGE.BASE) / CHARGE.SLOPE));
    },
    distanceForHold: function (holdMs) {
      return CHARGE.BASE + CHARGE.SLOPE * Math.max(CHARGE.MIN_HOLD, Math.min(CHARGE.MAX_HOLD, holdMs));
    }
  });

  /** 逻辑坐标系（横版侧视，浮冰沿 x 轴向前铺） */
  var WORLD = Object.freeze({
    W: 960, H: 540,
    WATER_Y: 400,        // 水面基线（浮冰中心 y）
    PLAYER_LIFT: 30,     // 角色渲染基准上移量：触须末端落在冰面顶(Y-13)
    STAND_Y: 370,        // 角色站立基线 = WATER_Y - PLAYER_LIFT（冻结对象内直接写死）
    CAM_ANCHOR: 0.34,    // 主角固定在屏幕左侧 34% 处
    GRAVITY: 2200,       // px/s²（抛物线重力，与蓄力水平距离解耦）
    JUMP_VY: 720,        // 起跳竖直速度；滞空 = 2*vy/g ≈ 0.655s
    STEP_FIRST: 168,     // 第一块台间距（新手友好，竞品 148）
    STEP_BASE: 150,      // 后续基础间距
    STEP_GROW: 3.0,      // 每步增长系数
    STEP_GROW_CAP: 92,   // 间距增长上限
    SIZE_BASE: 96,       // 台面基础宽度（竞品首台 96）
    SIZE_SHRINK: 0.8,    // 每步收窄
    SIZE_MIN: 60,        // 台面最小宽度（竞品 zen 98 / journey min 58）
    PERFECT_R: 11,       // 靶心半径：落点距中心≤此值即完美（高分+专属音效）
    TAIL_KEEP: 2         // 身后保留台数（含当前）：站3号留1号，站4号才裁掉1号
  });

  /** 游戏模式：指引线显隐策略（失败机制两模式一致，区别在辅助强度）
   *  easy      简单模式：全程显示蓄力指引线（弧线+落点圈）
   *  adventure 冒险模式：仅前 GUIDE_STEPS 块台显示指引线，之后靠预判 */
  var MODES = Object.freeze({
    EASY: 'easy', ADVENTURE: 'adventure',
    GUIDE_STEPS: 3,      // 冒险模式保留指引线的台序号（gen 0/1/2）
    DEFAULT: 'easy',
    isGuide: function (mode, gen) {
      return mode !== MODES.ADVENTURE || gen < MODES.GUIDE_STEPS;
    }
  });

  /** 台子行为：规律位移（drift）与呼吸缩放（pulse）——替代原 422 的「明灭消失」
   *  设计纪律：位移是**可预测的三角波**；v1.2 起落上去不再冻结，台子继续原节奏运动，
   *  角色按落点相对位置随台漂/随台缩放（standRatio），保持"站在冰上"的真实感。
   *  竞品 wetland 参数：amplitude24/speed30/period3.2/delay0.45/chance0.35 */
  var PLATFORM = Object.freeze({
    DRIFT: Object.freeze({
      chance: 0.32,       // 生成漂移台的概率
      amplitude: 26,      // 沿前进轴的振幅（px）
      speed: 30,          // 三角波速度（px/s），amplitude/speed=半周期≈0.87s
      period: 3.4,        // 完整往复周期（s）
      delay: 0.45,        // 进入视野后延迟启动（s）
      minGen: 3           // 前 3 步不出现，给新手建立基础手感
    }),
    PULSE: Object.freeze({
      chance: 0.20,       // 呼吸缩放台概率
      minScale: 0.78,     // 最小缩放（竞品 0.72）
      maxScale: 1.0,
      period: 3.0,        // 缩放周期（s）
      bonus: 2,           // 完全展开时落地的连击共鸣奖励
      minGen: 6
    }),
    /** 三角波位置：near ↔ far 匀速往复；frozen 仅保留兼容，本作 v1.2 落上不冻结。
     *  @returns {number} 相对原位的偏移量（-amplitude..+amplitude） */
    driftOffset: function (elapsed, d) {
      if (!d || !d.active || d.frozen) return 0;
      var t = Math.max(0, elapsed - d.started) + d.phase;
      var p = ((t % d.period) + d.period) % d.period;
      var tri = p <= d.period / 2 ? p : d.period - p;  // 三角波 0→A→0
      return -d.amplitude + d.speed * tri;
    },
    /** 呼吸缩放：minScale ↔ maxScale 余弦往复 */
    pulseScale: function (elapsed, q) {
      if (!q || !q.active || q.frozen) return q ? q.scale : 1;
      var t = Math.max(0, elapsed - q.started);
      var k = (1 - Math.cos(2 * Math.PI * t / q.period)) / 2; // 0→1→0
      return q.minScale + (q.maxScale - q.minScale) * k;
    }
  });

  /** 三海域章节（视觉/音效渐变，纯氛围无数值惩罚）——skin.chapters 会覆盖配色 */
  var CHAPTERS = Object.freeze([
    { id: 'shore', name: '近岸 · 碎冰初融', from: 0, sky: ['#0e2c44', '#164a63'], glow: '#6fe3c4', star: 0.05 },
    { id: 'deep', name: '深海 · 微光成群', from: 15, sky: ['#0a1636', '#131a48'], glow: '#7ce8ff', star: 0.35 },
    { id: 'galaxy', name: '星河 · 踏浪而行', from: 45, sky: ['#0a0a22', '#1c0e3c'], glow: '#b06cf0', star: 0.85 }
  ]);

  /** 12 种海洋物种图鉴（长期收集钩子，踏上带微光的台即收录） */
  var SPECIES = Object.freeze([
    ['水母', '#7ce8ff'], ['灯笼鱼', '#ffd45e'], ['海马', '#ff9ec4'], ['海龟', '#8fe08a'],
    ['抹香鲸', '#9aa8ff'], ['珊瑚', '#ff7f9e'], ['章鱼', '#c69cff'], ['萤光乌贼', '#66f0d2'],
    ['海天使', '#e8f7ff'], ['翻车鱼', '#ffc27a'], ['儒艮', '#a8d8c0'], ['蓝鲸', '#5b9dff']
  ]);

  /** 存档键（统一前缀，便于迁移与清理） */
  var KEYS = Object.freeze({
    BEST: 'tidalleap_v1_best',
    DEX: 'tidalleap_v1_dex',
    MUTE: 'tidalleap_v1_mute',
    ACH: 'tidalleap_v1_ach',
    ONBOARD: 'tidalleap_v1_onboard',
    SKIN: 'tidalleap_v1_skin',     // 当前皮肤 id
    MODE: 'tidalleap_v1_mode'      // 上次选择的模式
  });

  /** 计分：完美落地高溢价（靶心高分）+ 专属音效，鼓励精准而非苟活 */
  var SCORE = Object.freeze({
    LAND: 10,           // 基础落地
    COMBO_STEP: 2,      // 每层连击加成分
    PERFECT: 22,        // 靶心完美落地（明显高溢价，v1.1 由 8 提到 22）
    SPECIES: 50,        // 新物种收录
    PULSE_BONUS: 6      // 呼吸台展开落地额外共鸣分
  });

  /** 新手引导：前 N 步锁定为静态大台，不漂移不缩放 */
  var ONBOARD = Object.freeze({ STEPS: 5, SIZE_MULT: 1.15 });

  /** 皮肤调色板（v1.1）：每套含三章节天空、极光带、浮冰三色、唯一暖点、CSS 变量
   *  纪律：一款同时只用一套色板；暖点永远只有一个角色用；AI 素材不参与。 */
  var SKINS = Object.freeze([
    {
      id: 'aurora', name: '极光夜', tag: '冷调 · 默认',
      chapters: [
        { sky: ['#0e2c44', '#164a63'], glow: '#6fe3c4', star: 0.05 },
        { sky: ['#0a1636', '#131a48'], glow: '#7ce8ff', star: 0.35 },
        { sky: ['#0a0a22', '#1c0e3c'], glow: '#b06cf0', star: 0.85 }
      ],
      aurora: ['rgba(111,227,196,', 'rgba(176,108,240,', 'rgba(124,232,255,'],
      ice: {
        normal: ['#dff6ff', '#9ad6e8', '#3e7f9c'],
        drift: ['#a8f0ff', '#5fb8d8', '#2e6c8c'],
        pulse: ['#e0c8ff', '#a88ce0', '#5a4a9c']
      },
      warm: '#ffd08a', star: '#dff2ff', water: ['rgba(9,40,66,.55)', 'rgba(3,10,24,.92)'],
      css: { aqua: '#6fe3c4', cyan: '#7ce8ff', violet: '#b06cf0', warm: '#ffd08a', ink: '#e8f4ff', ink2: '#8fa8c4', line: 'rgba(111,227,196,.22)' }
    },
    {
      id: 'sakura', name: '樱潮', tag: '粉紫 · 温柔',
      chapters: [
        { sky: ['#2a1436', '#4a2452'], glow: '#ff9ec4', star: 0.06 },
        { sky: ['#1e1038', '#301a48'], glow: '#e0a8ff', star: 0.32 },
        { sky: ['#160a2a', '#29123e'], glow: '#ff9ec4', star: 0.8 }
      ],
      aurora: ['rgba(255,158,196,', 'rgba(198,156,255,', 'rgba(255,196,224,'],
      ice: {
        normal: ['#ffe8f2', '#e8aecb', '#9c5e86'],
        drift: ['#ffd4e6', '#d888b2', '#7d446c'],
        pulse: ['#f0d8ff', '#c79ce0', '#7a529c']
      },
      warm: '#ffd98a', star: '#ffe0ee', water: ['rgba(50,20,58,.55)', 'rgba(20,6,30,.92)'],
      css: { aqua: '#ff9ec4', cyan: '#ffc2dd', violet: '#c69cff', warm: '#ffd98a', ink: '#fff0f7', ink2: '#c49ab4', line: 'rgba(255,158,196,.22)' }
    },
    {
      id: 'abyss', name: '深海青', tag: '蓝绿 · 静谧',
      chapters: [
        { sky: ['#062a38', '#0a4a55'], glow: '#66f0d2', star: 0.04 },
        { sky: ['#04222e', '#063845'], glow: '#5fd8ff', star: 0.3 },
        { sky: ['#031620', '#0a2630'], glow: '#8ff0e0', star: 0.78 }
      ],
      aurora: ['rgba(102,240,210,', 'rgba(95,216,255,', 'rgba(143,240,224,'],
      ice: {
        normal: ['#d6fff4', '#86dfc9', '#2f8777'],
        drift: ['#b0f5e4', '#5cc9ae', '#267063'],
        pulse: ['#c8f2ff', '#8ad0d8', '#3d7a82']
      },
      warm: '#ffcf7a', star: '#c8fff0', water: ['rgba(6,44,52,.55)', 'rgba(2,14,20,.92)'],
      css: { aqua: '#66f0d2', cyan: '#7ce8ff', violet: '#5cc9ae', warm: '#ffcf7a', ink: '#e2fff6', ink2: '#86b8ae', line: 'rgba(102,240,210,.22)' }
    },
    {
      id: 'amber', name: '琥珀', tag: '暖金 · 落日',
      chapters: [
        { sky: ['#3a2410', '#5c3a18'], glow: '#ffc27a', star: 0.04 },
        { sky: ['#2e1a10', '#452812'], glow: '#ff9e6e', star: 0.28 },
        { sky: ['#1e1208', '#301c0c'], glow: '#ffd08a', star: 0.72 }
      ],
      aurora: ['rgba(255,194,122,', 'rgba(255,140,90,', 'rgba(255,224,160,'],
      ice: {
        normal: ['#fff0d8', '#e8c898', '#a87c3e'],
        drift: ['#ffe4bb', '#d9b078', '#8e6432'],
        pulse: ['#ffe0c0', '#dca878', '#9c6a3c']
      },
      warm: '#fff0b8', star: '#ffeacc', water: ['rgba(60,36,12,.55)', 'rgba(20,12,4,.92)'],
      css: { aqua: '#ffc27a', cyan: '#ffdc9a', violet: '#ff9e6e', warm: '#fff0b8', ink: '#fff6e6', ink2: '#c4a882', line: 'rgba(255,194,122,.22)' }
    }
  ]);

  NS.Config = {
    CHARGE: CHARGE, WORLD: WORLD, MODES: MODES, PLATFORM: PLATFORM,
    CHAPTERS: CHAPTERS, SPECIES: SPECIES, KEYS: KEYS,
    SCORE: SCORE, ONBOARD: ONBOARD, SKINS: SKINS,
    VERSION: '1.1.0',
    skinById: function (id) {
      for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i];
      return SKINS[0];
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
