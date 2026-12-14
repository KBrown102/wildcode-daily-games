/**
 * save.js — 存档层（localStorage 封装，带降级内存兜底）
 * ------------------------------------------------------------------
 * 所有键走 Config.KEYS，统一前缀。file:// 下 localStorage 可能受限，静默降级。
 * @module core/save
 */
(function (root) {
  'use strict';
  var NS = root.TidalLeap || (root.TidalLeap = {});
  var K = NS.Config.KEYS;
  var mem = {};
  var hasLS = (function () {
    try { root.localStorage.setItem('__t_probe', '1'); root.localStorage.removeItem('__t_probe'); return true; }
    catch (e) { return false; }
  })();

  function get(key, fallback) {
    try {
      var v = hasLS ? root.localStorage.getItem(key) : mem[key];
      return v == null ? fallback : v;
    } catch (e) { return mem[key] == null ? fallback : mem[key]; }
  }
  function set(key, value) {
    mem[key] = String(value);
    if (!hasLS) return false;
    try { root.localStorage.setItem(key, String(value)); return true; } catch (e) { return false; }
  }
  function getJSON(key, fallback) {
    var raw = get(key, null);
    if (raw == null) return fallback;
    try { return JSON.parse(raw); } catch (e) { return fallback; }
  }
  function setJSON(key, obj) { return set(key, JSON.stringify(obj)); }

  NS.Save = {
    available: hasLS,
    best: function () { return parseInt(get(K.BEST, '0'), 10) || 0; },
    setBest: function (n) { return set(K.BEST, n); },
    dex: function () { return getJSON(K.DEX, {}); },
    setDex: function (d) { return setJSON(K.DEX, d); },
    muted: function () { return get(K.MUTE, '0') === '1'; },
    setMuted: function (m) { return set(K.MUTE, m ? '1' : '0'); },
    ach: function () { return getJSON(K.ACH, {}); },
    setAch: function (a) { return setJSON(K.ACH, a); },
    onboarded: function () { return get(K.ONBOARD, '0') === '1'; },
    setOnboarded: function (v) { return set(K.ONBOARD, v ? '1' : '0'); },
    skin: function () { return get(K.SKIN, 'aurora'); },
    setSkin: function (id) { return set(K.SKIN, id); },
    mode: function () { return get(K.MODE, NS.Config.MODES.DEFAULT); },
    setMode: function (m) { return set(K.MODE, m); },
    /** 合并本局新收录物种到存档，返回是否为全收集 */
    mergeDex: function (runDex) {
      var d = this.dex(), added = 0;
      for (var k in runDex) if (runDex[k] && !d[k]) { d[k] = true; added++; }
      if (added) this.setDex(d);
      var total = 0;
      for (var k2 in d) if (d[k2]) total++;
      return { added: added, total: total, complete: total >= NS.Config.SPECIES.length };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
