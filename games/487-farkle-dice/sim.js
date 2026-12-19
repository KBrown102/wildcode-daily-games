/* 掷彩 · Farkle Dice —— 纯 UMD 概率博弈内核（无 DOM、seeded 确定性）
 * 真规则：六骰掷出后先「判型」选出计分骰（单1=100/单5=50/三条=面值×100/
 * 三条1=1000/四条×2/五条×3/六条×4/顺子=1500/三对=1500）；锁走计分骰，
 * 剩余骰继续掷；全六骰计分触发 hot dice 重掷六骰。核心张力＝存钱罐：
 * 每一掷后选择「落袋 bank」（把本回合暂存分存进总分）或「冒险再掷」——
 * 若某掷无任何计分骰即 farkle，本回合暂存分全部清零（已落袋的分安全）。
 * noop 恒 0：不掷骰、不锁骰、不落袋，总分与暂存分都不动。
 * 充电宝安全垫：连续两次 farkle 得 1 枚「护符」，可在下一次 farkle 时救回暂存分。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiceSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DICE_MAX = 6;
  var GOAL = 10000;            // 目标总分
  var START_BANK = 500;        // 首次落袋需 ≥500（避免零星碎分开局）
  var STEP = 1 / 120;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function finite(v, fb) { return typeof v === 'number' && isFinite(v) ? v : fb; }
  function seed(s) { var a = (s || 1) >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // —— 判型：把一组骰面拆成最高分的「计分组合」——
  // 返回 {used:[索引], score, groups:[{type,face,n,score}]}。这是全库唯一智力内核。
  // 策略：枚举 5 类计分方式（单1/单5/三条+/顺子/三对），对「剩余骰」递归取最优，
  // 得到全局最高分。骰数 ≤6，枚举空间极小。
  function classify(vals) {
    var n = vals.length;
    if (!n) return { used: [], score: 0, groups: [] };
    var counts = [0, 0, 0, 0, 0, 0, 0];
    for (var i = 0; i < n; i++) counts[vals[i]]++;

    var best = { score: -1, used: [], groups: [] };
    function take(pick, groupScore, type, face) {
      var used = pick.slice().sort(function (a, b) { return a - b; });
      var rest = [];
      for (var k = 0; k < n; k++) if (used.indexOf(k) < 0) rest.push(vals[k]);
      var sub = classify(rest);
      var total = groupScore + sub.score;
      if (total > best.score + 1e-9) {
        var groups = [{ type: type, face: face, n: pick.length, score: groupScore }].concat(sub.groups);
        best = { score: total, used: used, groups: groups };
      }
    }
    // 三条及以上（同一面值 count≥3）
    for (var f = 1; f <= 6; f++) {
      if (counts[f] >= 3) {
        var pick = [];
        for (var j = 0; j < n; j++) if (vals[j] === f) pick.push(j);
        var base = f === 1 ? 1000 : f * 100;
        var mult = pick.length === 3 ? 1 : pick.length === 4 ? 2 : pick.length === 5 ? 3 : 4;
        take(pick, base * mult, pick.length >= 6 ? 'six' : pick.length === 5 ? 'five' : pick.length === 4 ? 'four' : 'triple', f);
      }
    }
    // 顺子 1-2-3-4-5-6
    if (n === 6) {
      var straight = true;
      for (var d = 1; d <= 6; d++) if (counts[d] !== 1) { straight = false; break; }
      if (straight) take([0, 1, 2, 3, 4, 5], 1500, 'straight', 0);
    }
    // 三对
    if (n === 6) {
      var pairs = 0, ok = true;
      for (var p = 1; p <= 6; p++) { if (counts[p] === 2) pairs++; else if (counts[p] !== 0) { ok = false; break; } }
      if (ok && pairs === 3) {
        var pk = [];
        for (var q = 0; q < n; q++) pk.push(q);
        take(pk, 1500, 'threePairs', 0);
      }
    }
    // 单 1 / 单 5
    if (counts[1] > 0) { var i1 = vals.indexOf(1); take([i1], 100, 'single', 1); }
    if (counts[5] > 0) { var i5 = vals.indexOf(5); take([i5], 50, 'single', 5); }
    if (best.score < 0) best = { score: 0, used: [], groups: [] };
    return best;
  }

  function create(rngSeed) {
    return {
      phase: 'ready',           // ready | rolling | pick | over
      total: 0,                 // 已落袋总分
      pending: 0,               // 本回合暂存分（未落袋）
      dice: [],                 // [{v, held, id}] held=已锁走计分
      rolled: false,            // 本回合是否已至少掷过一次
      charms: 0,                // 护符（充电宝安全垫）
      farkleStreak: 0,          // 连续 farkle 次数
      streak: 0,                // 连续成功落袋回合（连击）
      bestStreak: 0,
      hotDice: 0,               // 本局触发 hot dice 次数
      rolls: 0,
      score: 0,                 // 展示分＝总分（noop 恒 0）
      events: [], elapsed: 0,
      rng: seed(rngSeed || 1),
      lastGroups: [], lastGain: 0, lastFarkle: false,
      settleTimer: 0
    };
  }

  function rollDice(st) {
    var vals = [];
    for (var i = 0; i < st.dice.length; i++) {
      if (!st.dice[i].held) st.dice[i].v = 1 + Math.floor(st.rng() * 6);
      vals.push(st.dice[i].v);
    }
    return vals;
  }

  function freshTurn(st) {
    st.dice = [];
    for (var i = 0; i < DICE_MAX; i++) st.dice.push({ v: 1 + Math.floor(st.rng() * 6), held: false, id: i });
    st.pending = 0; st.rolled = false; st.lastGroups = []; st.lastGain = 0; st.lastFarkle = false;
  }

  function start(st) {
    if (!st) return st;
    st.phase = 'rolling'; freshTurn(st);
    var vals = rollDice(st); st.rolled = true; st.rolls++;
    st.events.push({ type: 'roll', values: vals.slice() });
    return st;
  }

  // 判型当前未锁骰：若无任何计分方式 → farkle。单独抽出供测试精确喂骰面。
  function evaluateRoll(st) {
    var activeVals = [];
    for (var i = 0; i < st.dice.length; i++) if (!st.dice[i].held) activeVals.push(st.dice[i].v);
    var res = classify(activeVals);
    if (res.score === 0) farkle(st);
    return res;
  }

  // 掷剩余骰。返回是否真的掷了。
  function roll(st) {
    if (!st || st.phase !== 'rolling') return false;
    var vals = rollDice(st); st.rolled = true; st.rolls++;
    st.events.push({ type: 'roll', values: vals.slice() });
    evaluateRoll(st);
    return true;
  }

  // 测试钩子：设置当前未锁骰的骰面（供测试/auto 精确制造场景）
  function setUnheldDice(st, vals) {
    if (!st) return;
    var k = 0;
    for (var i = 0; i < st.dice.length && k < vals.length; i++) {
      if (!st.dice[i].held) st.dice[i].v = vals[k++];
    }
  }

  // 锁走若干计分骰（索引数组）。要求：这些骰面自身构成一个合法计分组合。
  function lockDice(st, indices) {
    if (!st || st.phase !== 'rolling' || !st.rolled) return false;
    indices = (indices || []).slice().sort(function (a, b) { return a - b; });
    if (!indices.length) return false;
    for (var k = 0; k < indices.length; k++) {
      var idx = indices[k];
      if (idx < 0 || idx >= st.dice.length || st.dice[idx].held) return false;
    }
    var vals = indices.map(function (i) { return st.dice[i].v; });
    var res = classify(vals);
    // 必须「所选骰恰好全部计分」——避免把不计分的骰混进锁走
    if (res.score === 0 || res.used.length !== indices.length) return false;
    for (var m = 0; m < indices.length; m++) st.dice[indices[m]].held = true;
    st.pending += res.score;
    st.lastGroups = res.groups; st.lastGain = res.score;
    st.events.push({ type: 'lock', gain: res.score, groups: res.groups.slice() });
    // 全六骰计分 → hot dice：解锁全部、重掷、pending 保留
    var allHeld = st.dice.every(function (d) { return d.held; });
    if (allHeld) {
      st.hotDice++;
      for (var h = 0; h < st.dice.length; h++) st.dice[h].held = false;
      rollDice(st); st.rolls++;
      st.events.push({ type: 'hot', hotDice: st.hotDice });
    }
    return true;
  }

  function farkle(st) {
    st.events.push({ type: 'farkle', lost: st.pending });
    st.pending = 0; st.farkleStreak++;
    // 充电宝：连续两次不同回合的 farkle 得 1 枚护符（上限 2）
    if (st.farkleStreak >= 2) {
      st.farkleStreak = 0;
      if (st.charms < 2) { st.charms++; st.events.push({ type: 'charm', charms: st.charms }); }
    }
    st.streak = 0;
    freshTurn(st);
    st.lastFarkle = true;   // freshTurn 会重置此标记，必须在它之后设置
    st.rolled = true;   // freshTurn 已给新骰面，视为本回合已掷
  }

  // 护符救场：在 farkle 后、下一次 roll 前调用，救回「刚损失的那次暂存分」
  function useCharm(st) {
    if (!st || st.charms <= 0 || !st.lastFarkle) return false;
    st.charms--;
    st.lastFarkle = false;
    // 找回刚才那次损失：farkle 事件里记录的 lost
    var lost = 0;
    for (var i = st.events.length - 1; i >= 0; i--) if (st.events[i].type === 'farkle') { lost = st.events[i].lost; break; }
    st.pending = lost;
    st.events.push({ type: 'save', gain: lost, charms: st.charms });
    return true;
  }

  // 落袋：把 pending 存进 total。首次落袋需 ≥START_BANK；达到 GOAL 判胜。
  function bank(st) {
    if (!st || st.phase !== 'rolling' || !st.rolled) return false;
    if (st.pending <= 0) return false;
    if (st.total === 0 && st.pending < START_BANK) {
      st.events.push({ type: 'tooSmall', need: START_BANK });
      return false;
    }
    var gain = st.pending;
    st.total += gain; st.score = st.total;
    st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak);
    st.farkleStreak = 0; st.lastFarkle = false;
    st.events.push({ type: 'bank', gain: gain, total: st.total, streak: st.streak });
    if (st.total >= GOAL) { st.phase = 'over'; st.events.push({ type: 'win', total: st.total }); }
    else freshTurn(st);
    return true;
  }

  function step(st, dt) {
    if (!st) return;
    st.elapsed += finite(dt, 0);
  }

  // 供 UI/测试：当前未锁骰的判型结果（提示「能拿多少」）
  function peek(st) {
    if (!st) return { score: 0, used: [], groups: [] };
    var vals = [];
    for (var i = 0; i < st.dice.length; i++) if (!st.dice[i].held) vals.push(st.dice[i].v);
    return classify(vals);
  }

  return {
    DICE_MAX: DICE_MAX, GOAL: GOAL, START_BANK: START_BANK, STEP: STEP,
    create: create, start: start, roll: roll, lockDice: lockDice,
    farkle: farkle, useCharm: useCharm, bank: bank, step: step,
    classify: classify, peek: peek, evaluateRoll: evaluateRoll,
    setUnheldDice: setUnheldDice, seed: seed
  };
});
