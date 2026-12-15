/* 澄鸣 · Clear Chime —— 纯逻辑内核（零 DOM，浏览器 + Node 双端）
 * 循环：试菜（投放调优→凑单交付）+ 充电宝（合成攒能量→清辉安全垫）
 * 铁律：noop 恒 0；能量只在合成时增长、触发即清零；先交付→算分→再冻结。
 */
(function (global) {
  'use strict';

  var SEATS = 5;
  var TONES = [
    { name: '宫', note: 'C', color: '#e88a70', glow: '#ffc0a8', freq: 261.63 }, // 唯一暖朱红点
    { name: '商', note: 'D', color: '#e6c169', glow: '#ffe6a0', freq: 293.66 },
    { name: '角', note: 'E', color: '#8fc9a8', glow: '#c4f0d6', freq: 329.63 },
    { name: '徵', note: 'G', color: '#7fb8d6', glow: '#bfe4f5', freq: 392.00 },
    { name: '羽', note: 'A', color: '#a99ad4', glow: '#d8cff5', freq: 440.00 }
  ];
  // 手工保证可解；par = 订单所需 1 阶符总数 = Σ 2^(tier-1)
  var LEVELS = [
    { order: [{ tone: 0, tier: 1 }], par: 1 },
    { order: [{ tone: 2, tier: 1 }], par: 1 },
    { order: [{ tone: 0, tier: 2 }], par: 2 },
    { order: [{ tone: 3, tier: 1 }, { tone: 4, tier: 1 }], par: 2 },
    { order: [{ tone: 1, tier: 2 }], par: 2 },
    { order: [{ tone: 0, tier: 1 }, { tone: 2, tier: 2 }], par: 3 },
    { order: [{ tone: 3, tier: 2 }, { tone: 4, tier: 2 }], par: 4 },
    { order: [{ tone: 0, tier: 3 }], par: 4 },
    { order: [{ tone: 1, tier: 2 }, { tone: 2, tier: 2 }, { tone: 4, tier: 1 }], par: 5 },
    { order: [{ tone: 0, tier: 2 }, { tone: 3, tier: 3 }], par: 6 },
    { order: [{ tone: 2, tier: 3 }, { tone: 4, tier: 2 }], par: 6 },
    { order: [{ tone: 0, tier: 3 }, { tone: 1, tier: 2 }, { tone: 3, tier: 2 }], par: 8 }
  ];

  function key(tone, tier) { return tone + '_' + tier; }
  function multiset(list) {
    var m = {};
    for (var i = 0; i < list.length; i++) {
      var s = list[i]; if (!s) continue;
      var k = key(s.tone, s.tier);
      m[k] = (m[k] || 0) + 1;
    }
    return m;
  }

  function create(opts) {
    opts = opts || {};
    var lv = Math.max(0, Math.min(LEVELS.length - 1, opts.level || 0));
    var def = LEVELS[lv];
    return {
      seats: [null, null, null, null, null],
      energy: 0,
      score: 0,
      level: lv,
      levelDef: def,
      order: def.order.slice(),
      drops: 0,
      dropsLevel: 0,
      merges: 0,
      stars: [],
      collection: [false, false, false, false, false],
      levelDone: false,
      settled: false
    };
  }

  // 投放一个 1 阶符到空座；随后自动连锁合并所有「同色同阶」对
  function drop(st, tone, seat) {
    if (st.settled || st.levelDone) return { ok: false, reason: 'settled' };
    if (tone < 0 || tone >= TONES.length) return { ok: false, reason: 'tone' };
    if (seat < 0 || seat >= SEATS || st.seats[seat] != null) return { ok: false, reason: 'seat' };
    st.seats[seat] = { tone: tone, tier: 1 };
    st.drops++; st.dropsLevel++;
    var events = [{ type: 'drop', seat: seat, tone: tone, tier: 1 }];
    var again = true;
    while (again) {
      again = false;
      var groups = {};
      for (var i = 0; i < SEATS; i++) {
        var s = st.seats[i]; if (!s) continue;
        var k = key(s.tone, s.tier);
        (groups[k] || (groups[k] = [])).push(i);
      }
      for (var gk in groups) {
        var arr = groups[gk];
        if (arr.length >= 2) {
          var keep = arr.indexOf(seat) >= 0 ? seat : arr[1];
          var kill = keep === arr[0] ? arr[1] : arr[0];
          st.seats[keep].tier++;
          st.seats[kill] = null;
          st.merges++;
          st.energy = Math.min(3, st.energy + 1);
          var gain = 10 * st.seats[keep].tier;
          st.score += gain;
          events.push({ type: 'merge', seat: keep, from: kill, tone: st.seats[keep].tone, tier: st.seats[keep].tier, gain: gain });
          again = true;
          break;
        }
      }
    }
    return { ok: true, events: events };
  }

  function canDeliver(st) {
    if (st.levelDone || st.settled) return false;
    var have = multiset(st.seats);
    var need = multiset(st.order);
    for (var k in need) if ((have[k] || 0) < need[k]) return false;
    return true;
  }

  // 先交付→算分→（末关）再冻结
  function deliver(st) {
    if (!canDeliver(st)) return { ok: false };
    var need = multiset(st.order);
    for (var i = 0; i < SEATS; i++) {
      var s = st.seats[i]; if (!s) continue;
      var k = key(s.tone, s.tier);
      if (need[k] > 0) { st.seats[i] = null; need[k]--; st.collection[s.tone] = true; }
    }
    var stars = st.dropsLevel <= st.levelDef.par + 1 ? 3 : (st.dropsLevel <= st.levelDef.par + 3 ? 2 : 1);
    st.stars.push(stars);
    var gain = 100 + st.level * 25 + stars * 20;
    st.score += gain;
    st.levelDone = true;
    if (st.level >= LEVELS.length - 1) st.settled = true;
    return { ok: true, gain: gain, stars: stars };
  }

  function nextLevel(st) {
    if (!st.levelDone || st.settled) return false;
    st.level++;
    st.dropsLevel = 0;
    st.levelDone = false;
    st.levelDef = LEVELS[st.level];
    st.order = st.levelDef.order.slice();
    return true;
  }

  // 充电宝：能量满 3 点时清掉所有 1 阶符；触发即清零（防棘轮）
  function clearResonance(st) {
    if (st.energy < 3 || st.settled) return { ok: false };
    var n = 0;
    for (var i = 0; i < SEATS; i++) {
      if (st.seats[i] && st.seats[i].tier === 1) { st.seats[i] = null; n++; }
    }
    st.energy = 0;
    return { ok: true, cleared: n };
  }

  // 试菜安全垫：倾泻清空全部，零惩罚、零收益（只会让你重投，消耗步数→星级更低）
  function dump(st) {
    if (st.settled) return { ok: false };
    var n = 0;
    for (var i = 0; i < SEATS; i++) { if (st.seats[i]) { st.seats[i] = null; n++; } }
    return { ok: true, cleared: n };
  }

  function stats(st) {
    var total = 0;
    for (var i = 0; i < st.stars.length; i++) total += st.stars[i];
    var got = 0;
    for (var j = 0; j < st.collection.length; j++) if (st.collection[j]) got++;
    return { score: st.score, level: st.level, levelDone: st.levelDone, settled: st.settled, stars: total, collection: got, merges: st.merges, drops: st.drops, energy: st.energy };
  }

  var api = {
    SEATS: SEATS, TONES: TONES, LEVELS: LEVELS,
    create: create, drop: drop, canDeliver: canDeliver, deliver: deliver,
    nextLevel: nextLevel, clearResonance: clearResonance, dump: dump, stats: stats
  };
  global.ClearChime = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
