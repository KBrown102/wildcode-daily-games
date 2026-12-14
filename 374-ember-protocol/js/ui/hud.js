/**
 * ui/hud.js —— HUD 数值同步（10Hz 节流，数值不变不写 DOM）
 * 命名空间：EK.hud
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};

  var el = {};
  var cache = {};
  var lastWeaponSig = '';
  var lastBuffSig = '';

  function $(id) { return g.document.getElementById(id); }

  function setText(key, node, text) {
    if (cache[key] === text) return;
    cache[key] = text;
    if (node) node.textContent = text;
  }
  function setBar(key, node, k) {
    k = Math.max(0, Math.min(1, k));
    var v = k.toFixed(3);
    if (cache[key] === v) return;
    cache[key] = v;
    if (node) node.style.transform = 'scaleX(' + v + ')';
  }

  EK.hud = {
    init: function () {
      el.time = $('hudTime');
      el.zone = $('hudZone');
      el.level = $('hudLevel');
      el.kills = $('hudKills');
      el.score = $('hudScore');
      el.best = $('hudBest');
      el.hp = $('hudHP');
      el.hpFill = $('hpFill');
      el.xp = $('hudXP');
      el.xpFill = $('xpFill');
      el.ult = $('hudUlt');
      el.ultFill = $('ultFill');
      el.shield = $('hudShield');
      el.weaponBar = $('weaponBar');
      el.mode = $('modeTag');
      el.dashCD = $('hudDash');
      el.buffs = $('hudBuffs');
      cache = {};
      lastWeaponSig = '';
      lastBuffSig = '';
    },

    show: function (v) {
      var hud = $('hud');
      if (hud) hud.style.display = v ? 'block' : 'none';
    },

    update: function (S) {
      if (!S) return;
      setText('time', el.time, EK.util.fmtTime(S.t));
      var z = EK.cfg.zoneInfo(S.zone);
      setText('zone', el.zone, z.name);
      setText('level', el.level, S.level);
      setText('kills', el.kills, S.kills);
      setText('score', el.score, EK.util.fmtNum(S.score));
      var best = (EK.save && EK.save.P && EK.save.P.best[S.mode]) ? EK.save.P.best[S.mode].score : 0;
      setText('best', el.best, '最佳 ' + EK.util.fmtNum(best));
      setText('mode', el.mode, S.modeDef ? S.modeDef.name : '');

      setText('hp', el.hp, Math.ceil(S.player.hp) + ' / ' + Math.ceil(S.player.maxHP));
      setBar('hpFill', el.hpFill, S.player.hp / S.player.maxHP);
      setText('xp', el.xp, Math.floor(S.xp) + ' / ' + S.xpNext);
      setBar('xpFill', el.xpFill, S.xp / S.xpNext);

      var ultPct = S.ult.active ? 1 : S.ult.charge / EK.cfg.ULT.need;
      setText('ult', el.ult, S.ult.active ? ('超载 ' + S.ult.t.toFixed(1) + 's') : Math.floor(ultPct * 100) + '%');
      setBar('ultFill', el.ultFill, ultPct);
      if (el.ultFill) el.ultFill.className = (S.ult.active ? 'active' : '');

      setText('shield', el.shield, S.player.shield > 0 ? ('护盾 ' + Math.ceil(S.player.shield)) : '');
      setText('dash', el.dashCD, S.player.dashCD > 0 ? S.player.dashCD.toFixed(1) : '就绪');

      /* 武器栏：只在变化时重建 */
      var sig = S.partner.id + (S.partner.evolved ? '*' : '') + '|';
      for (var i = 0; i < S.weapons.length; i++) sig += S.weapons[i].def.id + S.weapons[i].lvl + (S.weapons[i].evolved ? '*' : '') + ',';
      if (sig !== lastWeaponSig && el.weaponBar) {
        lastWeaponSig = sig;
        var html = '<span class="wbadge" style="--c:' + S.partner.def.color + '">' +
          S.partner.def.glyph + '<i>' + (S.partner.evolved ? 'EVO' : '伙伴') + '</i></span>';
        for (var k = 0; k < S.weapons.length; k++) {
          var w = S.weapons[k];
          html += '<span class="wbadge' + (w.evolved ? ' evo' : '') + '" style="--c:' + w.def.color + '">' +
            w.def.glyph + '<i>' + (w.evolved ? 'EVO' : ('Lv' + w.lvl)) + '</i></span>';
        }
        el.weaponBar.innerHTML = html;
      }

      /* 增益指示：仅在签名变化时重建 */
      var buffs = [];
      if (S.slowT > 0) buffs.push({ c: 'slow', g: '⏳', t: '减速' });
      if (S.leech > 0) buffs.push({ c: 'leech', g: '🩸', t: '噬烬 ' + Math.round(S.leech * 100) + '%' });
      if (S.echoN > 0) buffs.push({ c: 'echo', g: '✺', t: '共鸣 ×' + S.echoN });
      if (S.ult.active) buffs.push({ c: 'ult', g: '⚡', t: '超载' });
      if (S.player.shield > 0) buffs.push({ c: 'shield', g: '🛡', t: '护盾 ' + Math.ceil(S.player.shield) });
      if (S.reviveTokens > 0) buffs.push({ c: 'revive', g: '♻', t: '复生 ×' + S.reviveTokens });
      var bSig = buffs.map(function (b) { return b.c + b.t; }).join('|');
      if (bSig !== lastBuffSig && el.buffs) {
        lastBuffSig = bSig;
        var bh = '';
        for (var bi = 0; bi < buffs.length; bi++) {
          var fb = buffs[bi];
          bh += '<span class="buff ' + fb.c + '"><i>' + fb.g + '</i>' + fb.t + '</span>';
        }
        el.buffs.innerHTML = bh;
      }
    },

    reset: function () {
      cache = {};
      lastWeaponSig = '';
      lastBuffSig = '';
    }
  };
})(typeof window !== 'undefined' ? window : this);
