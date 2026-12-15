/**
 * core/save.js —— 多存档槽（3 槽）+ 跨槽元数据
 * 命名空间：EK.save
 *
 * 每个槽独立 localStorage key：ek374_slot_{i}_v1（i=0,1,2）
 * 跨槽元数据（上次选择）：ek374_meta_v1
 * localStorage 不可用（隐私模式 / file:// 限制）时自动降级为内存档，游戏仍可玩。
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};
  var U = EK.util;

  var SLOT_PREFIX = 'ek374_slot_';
  var META_KEY = 'ek374_meta_v1';
  var SLOT_COUNT = 3;
  var mem = {};          // localStorage 不可用时的兜底
  var lsOK = true;
  try { g.localStorage.setItem('__ek374_t', '1'); g.localStorage.removeItem('__ek374_t'); }
  catch (e) { lsOK = false; }

  function rawGet(k) {
    try { return lsOK ? g.localStorage.getItem(k) : (mem[k] || null); } catch (e) { return mem[k] || null; }
  }
  function rawSet(k, v) {
    try { if (lsOK) g.localStorage.setItem(k, v); else mem[k] = v; } catch (e) { mem[k] = v; }
  }
  function slotKey(i) { return SLOT_PREFIX + i + '_v1'; }

  function blankBest() { return { score: 0, time: 0, kills: 0, level: 0, won: false }; }

  function defaultProfile(name) {
    return {
      v: 1,
      name: name || '存档 1',
      ec: 0,
      lab: {},
      best: { classic: blankBest(), endless: blankBest(), daily: blankBest() },
      daily: { key: '', seed: 0, score: 0, time: 0, attempts: 0 },
      codex: { partners: {}, weapons: {}, enemies: {}, items: {} },
      settings: { mute: false, shake: true },
      total: { runs: 0, kills: 0, time: 0, wins: 0 }
    };
  }

  /** 补全缺失字段（老档迁移） */
  function repair(p, name) {
    var d = defaultProfile(name), k, kk;
    if (!p || typeof p !== 'object') return d;
    if (typeof p.ec !== 'number' || !isFinite(p.ec)) p.ec = 0;
    if (!p.lab || typeof p.lab !== 'object') p.lab = {};
    if (!p.best || typeof p.best !== 'object') p.best = d.best;
    for (k in d.best) {
      if (!p.best[k] || typeof p.best[k] !== 'object') p.best[k] = blankBest();
      for (kk in d.best[k]) if (typeof p.best[k][kk] === 'undefined') p.best[k][kk] = d.best[k][kk];
    }
    if (!p.daily || typeof p.daily !== 'object') p.daily = d.daily;
    if (!p.codex || typeof p.codex !== 'object') p.codex = d.codex;
    for (k in d.codex) if (!p.codex[k] || typeof p.codex[k] !== 'object') p.codex[k] = {};
    if (!p.settings || typeof p.settings !== 'object') p.settings = d.settings;
    if (!p.total || typeof p.total !== 'object') p.total = d.total;
    if (!p.name) p.name = d.name;
    p.v = 1;
    return p;
  }

  /* 元数据 */
  function loadMeta() {
    var m = null;
    try { m = JSON.parse(rawGet(META_KEY) || 'null'); } catch (e) { m = null; }
    if (!m || typeof m !== 'object') m = {};
    if (typeof m.lastSlot !== 'number') m.lastSlot = 0;
    return m;
  }
  function persistMeta() { try { rawSet(META_KEY, JSON.stringify(meta)); } catch (e) {} }

  var meta = loadMeta();
  var activeSlot = meta.lastSlot || 0;
  if (activeSlot < 0 || activeSlot >= SLOT_COUNT) activeSlot = 0;

  var Save = EK.save = {
    SLOT_COUNT: SLOT_COUNT,
    P: null,

    defaultProfile: defaultProfile,

    /* 三槽摘要（供选择存档页展示） */
    slots: function () {
      var out = [];
      for (var i = 0; i < SLOT_COUNT; i++) {
        var raw = rawGet(slotKey(i));
        var p = null;
        try { p = JSON.parse(raw || 'null'); } catch (e) { p = null; }
        if (p) {
          p = repair(p);
          out.push({
            i: i, empty: false, name: p.name,
            ec: p.ec, bestScore: (p.best && p.best.classic) ? p.best.classic.score : 0,
            runs: (p.total && p.total.runs) || 0,
            last: (p.total && p.total.runs) ? '已玩 ' + p.total.runs + ' 局' : '新建'
          });
        } else {
          out.push({ i: i, empty: true, name: '存档 ' + (i + 1), ec: 0, bestScore: 0, runs: 0, last: '空' });
        }
      }
      return out;
    },

    activeSlot: function () { return activeSlot; },

    use: function (i) {
      if (i < 0 || i >= SLOT_COUNT) i = 0;
      activeSlot = i;
      meta.lastSlot = i; persistMeta();
      Save.load();
      return Save.P;
    },

    newSlot: function (i, name) {
      if (i < 0 || i >= SLOT_COUNT) i = 0;
      var p = defaultProfile(name || ('存档 ' + (i + 1)));
      rawSet(slotKey(i), JSON.stringify(p));
      return Save.use(i);
    },

    deleteSlot: function (i) {
      if (i < 0 || i >= SLOT_COUNT) return;
      try { if (lsOK) g.localStorage.removeItem(slotKey(i)); else delete mem[slotKey(i)]; } catch (e) { delete mem[slotKey(i)]; }
      if (i === activeSlot) Save.use(0);
      else Save.load();
    },

    renameSlot: function (i, name) {
      var raw = rawGet(slotKey(i));
      var p = null;
      try { p = JSON.parse(raw || 'null'); } catch (e) { p = null; }
      if (!p) p = defaultProfile(name);
      p.name = name || p.name;
      rawSet(slotKey(i), JSON.stringify(repair(p)));
      if (i === activeSlot) Save.P = p;
      return p;
    },

    load: function () {
      var p = null;
      try { p = JSON.parse(rawGet(slotKey(activeSlot)) || 'null'); } catch (e) { p = null; }
      Save.P = repair(p);
      if (EK.audio) EK.audio.setMute(Save.P.settings.mute);
      return Save.P;
    },

    persist: function () {
      if (!Save.P) return;
      try { rawSet(slotKey(activeSlot), JSON.stringify(Save.P)); } catch (e) {}
    },

    resetAll: function () {
      Save.P = defaultProfile(Save.P ? Save.P.name : ('存档 ' + (activeSlot + 1)));
      Save.persist();
      if (EK.audio) EK.audio.setMute(false);
      return Save.P;
    },

    setSetting: function (k, v) {
      if (!Save.P) Save.load();
      Save.P.settings[k] = v;
      Save.persist();
      if (k === 'mute' && EK.audio) EK.audio.setMute(v);
    },

    addEC: function (n) {
      if (!Save.P) Save.load();
      n = Math.max(0, Math.floor(n || 0));
      if (!n) return 0;
      Save.P.ec += n;
      Save.persist();
      return n;
    },

    hasLab: function (id) { return !!(Save.P && Save.P.lab[id]); },

    branchLv: function (branch) {
      var n = 0, L = (EK.data && EK.data.lab) || [];
      for (var i = 0; i < L.length; i++) if (L[i].branch === branch && Save.hasLab(L[i].id)) n++;
      return n;
    },

    buyLab: function (id) {
      if (!Save.P) Save.load();
      var def = null, L = (EK.data && EK.data.lab) || [];
      for (var i = 0; i < L.length; i++) if (L[i].id === id) { def = L[i]; break; }
      if (!def) return { ok: false, reason: '未知节点' };
      if (Save.hasLab(id)) return { ok: false, reason: '已解锁' };
      for (var r = 0; r < (def.req || []).length; r++) {
        if (!Save.hasLab(def.req[r])) return { ok: false, reason: '需先解锁前置节点' };
      }
      if (Save.P.ec < def.cost) return { ok: false, reason: '余烬晶不足' };
      Save.P.ec -= def.cost;
      Save.P.lab[id] = true;
      Save.persist();
      return { ok: true, def: def };
    },

    recordRun: function (mode, res) {
      if (!Save.P) Save.load();
      var key = (mode === 'endless') ? 'endless' : (mode === 'daily' ? 'daily' : 'classic');
      var b = Save.P.best[key];
      var isBest = res.score > b.score;
      if (isBest) {
        Save.P.best[key] = {
          score: res.score, time: res.time, kills: res.kills,
          level: res.level, won: !!res.won
        };
      } else if (res.won && !b.won) {
        b.won = true;
      }
      Save.P.total.runs += 1;
      Save.P.total.kills += res.kills || 0;
      Save.P.total.time += res.time || 0;
      if (res.won) Save.P.total.wins += 1;

      if (key === 'daily') {
        var d = Save.P.daily, today = U.dateKey();
        if (d.key !== today) { d.key = today; d.seed = 0; d.score = 0; d.time = 0; d.attempts = 0; }
        d.attempts += 1;
        if (res.score > d.score) { d.score = res.score; d.time = res.time; }
      }
      Save.persist();
      return { isBest: isBest, best: Save.P.best[key] };
    },

    markSeen: function (kind, id) {
      if (!Save.P) Save.load();
      var box = Save.P.codex[kind];
      if (!box) return;
      if (!box[id]) { box[id] = 1; Save.persist(); }
    },

    seen: function (kind, id) {
      return !!(Save.P && Save.P.codex[kind] && Save.P.codex[kind][id]);
    },

    /** 每日契约：日期 → 固定种子 + 3 条词条（同一天永远一致） */
    dailyInfo: function (now) {
      var key = U.dateKey(now);
      var seed = U.hashStr('ember-protocol|' + key);
      var rng = U.mulberry32(seed);
      var all = ((EK.data && EK.data.contracts) || []).slice();
      var picked = [], guard = 0;
      while (picked.length < 3 && guard++ < 200 && all.length) {
        var i = Math.floor(rng() * all.length);
        picked.push(all.splice(i, 1)[0]);
      }
      return { key: key, seed: seed, contracts: picked };
    },

    /* 跨槽元数据：上次选择 */
    last: function () { return meta.last || null; },
    setLast: function (obj) { meta.last = obj; persistMeta(); }
  };

  Save.KEY = slotKey(activeSlot);
})(typeof window !== 'undefined' ? window : this);
