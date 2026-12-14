/* ==========================================================================
 * core/state.js —— 状态层
 * 全局可变游戏状态 + localStorage 持久化封装。
 * 不读 DOM、不调 Logic / Game / UI——纯数据持有者。
 *
 * 暴露：window.GT.State = { G, Store, resetLevel, persistUnlocked, persistNotes, persistStam }
 * ======================================================================== */
(function(){
  "use strict";
  if(!window.GT) window.GT = {};

  // —— 极简 KV 持久化（不可用时退化到内存）——
  const Store = {
    _mem: {},
    get(key, def){
      try {
        const v = localStorage.getItem(key);
        return v === null ? def : JSON.parse(v);
      } catch(e){
        return key in this._mem ? this._mem[key] : def;
      }
    },
    set(key, val){
      try { localStorage.setItem(key, JSON.stringify(val)); }
      catch(e){ this._mem[key] = val; }
    }
  };

  // —— 全局游戏状态（单一可变源）——
  const G = {
    screen: "menu",                  // 'menu' | 'hall' | 'battle'
    levelIndex: 0,
    isDaily: false,
    hearts: 3,
    maxHearts: 3,
    mode: "open",                    // 'open' = 开门  'clear' = 清除
    resolved: {},                    // { charId: 'open' | 'clear' }
    hintsShown: 0,
    sound: true,
    paper: true,
    unlocked: Store.get("gt365_unlocked", 1),   // 已解锁到的关卡序号（1 起）
    notes: Store.get("gt365_notes", ""),
    stam: Store.get("gt365_stam", 10),
    _curTestimonyCharId: null        // 证词弹窗里当前选中的角色（临时挂载）
  };

  // —— 重置某一局的战斗字段（不影响解锁/便签/设置等持久字段）——
  function resetLevel(levelIndex, isDaily){
    G.levelIndex = levelIndex;
    G.isDaily = isDaily;
    G.maxHearts = 3;   // 默认；具体由 Game.initLevelLife 用关卡数据覆写
    G.hearts = G.maxHearts;
    G.mode = "open";
    G.resolved = {};
    G.hintsShown = 0;
    G._curTestimonyCharId = null;
  }

  // 显式持久化（让调用方意图清晰，避免到处写 Store.set）
  function persistUnlocked(){ Store.set("gt365_unlocked", G.unlocked); }
  function persistNotes(){    Store.set("gt365_notes", G.notes); }
  function persistStam(){     Store.set("gt365_stam", G.stam); }

  GT.State = {
    G, Store,
    resetLevel,
    persistUnlocked, persistNotes, persistStam
  };
})();