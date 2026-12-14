/**
 * screens.js — UI 层：HUD 更新 + 屏幕（菜单/结算/图鉴/成就）管理
 * ------------------------------------------------------------------
 * 界面是排出来的用 DOM。所有屏幕切换走统一 show('menu'|'play'|'over'|'codex'|'ach')，
 * 避免 373.1 式「只 remove 单个 class 导致 HUD 永久消失」的坑。
 * @module ui/screens
 */
(function (root) {
  'use strict';
  var NS = root.TidalLeap || (root.TidalLeap = {});
  var C = NS.Config;

  function UI(doc) {
    this.doc = doc;
    this.el = {};
    var self = this;
    ['hud', 'dist', 'best', 'combo', 'comboWrap', 'chargeBar', 'chargeFill',
      'chapter', 'toast', 'btnMute', 'screens', 'menu', 'over', 'codex', 'ach',
      'oDist', 'oCombo', 'oPerfect', 'oDex', 'newBest', 'oBestTag', 'codexGrid', 'achGrid',
      'btnPlay', 'btnAgain', 'btnCodex', 'btnAch', 'btnMute', 'btnCloseCodex',
      'btnCloseAch', 'btnMenu', 'btnMenu2', 'btnSkin', 'skinName',
      'modeEasy', 'modeAdventure', 'onboard', 'btnOnboardGo'
    ].forEach(function (id) { self.el[id] = doc.getElementById(id); });
    this.current = 'menu';
  }

  /** 统一屏幕切换：同时管 HUD 显隐与 body 状态 */
  UI.prototype.show = function (name) {
    this.current = name;
    var self = this;
    ['menu', 'over', 'codex', 'ach'].forEach(function (k) {
      var node = self.el[k];
      if (node) node.classList.toggle('hide', k !== name);
    });
    var playing = name === 'play';
    if (this.el.hud) this.el.hud.classList.toggle('hide', !playing);
    if (this.doc.body) this.doc.body.classList.toggle('out-game', !playing);
    if (this.el.onboard) this.el.onboard.classList.add('hide');
  };

  UI.prototype.showOnboard = function () {
    if (this.el.onboard) this.el.onboard.classList.remove('hide');
  };

  UI.prototype.toast = function (msg, dur) {
    var t = this.el.toast;
    if (!t) return;
    t.textContent = msg;
    t.style.opacity = '1';
    var self = this;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function () { t.style.opacity = '0'; }, (dur || 1.5) * 1000);
  };

  /** 应用皮肤：把色板的 CSS 变量写到 :root，Canvas 侧由 renderer.setSkin 同步 */
  UI.prototype.applySkin = function (skin) {
    if (!skin || !skin.css || !this.doc.documentElement) return;
    var st = this.doc.documentElement.style;
    st.setProperty('--aqua', skin.css.aqua);
    st.setProperty('--cyan', skin.css.cyan);
    st.setProperty('--violet', skin.css.violet);
    st.setProperty('--warm', skin.css.warm);
    st.setProperty('--ink', skin.css.ink);
    st.setProperty('--ink2', skin.css.ink2);
    st.setProperty('--line', skin.css.line);
    if (this.el.skinName) this.el.skinName.textContent = skin.name;
  };

  /** 菜单模式卡选中态 */
  UI.prototype.setMode = function (mode) {
    var adv = mode === C.MODES.ADVENTURE;
    if (this.el.modeEasy) this.el.modeEasy.classList.toggle('sel', !adv);
    if (this.el.modeAdventure) this.el.modeAdventure.classList.toggle('sel', adv);
  };

  UI.prototype.setMute = function (muted) {
    var b = this.el.btnMute;
    if (!b) return;
    b.textContent = muted ? '🔇' : '♪';       // 可见态
    b.setAttribute('aria-pressed', muted ? 'true' : 'false');  // 语义态一起恢复（319 坑）
    b.setAttribute('aria-label', muted ? '开启声音' : '静音切换');
  };

  UI.prototype.updateHUD = function (run, best) {
    var e = this.el;
    if (e.dist) e.dist.innerHTML = run.maxGen + '<small>步 · 踏汐</small>';
    if (e.best) e.best.textContent = '最佳 ' + Math.max(best || 0, run.maxGen);
    if (e.comboWrap) e.comboWrap.style.opacity = run.combo >= 2 ? '1' : '0';
    if (e.combo) e.combo.innerHTML = run.combo + '<small>连踏</small>';
    if (e.chapter) {
      var ch = C.CHAPTERS[run.chapter];
      e.chapter.textContent = ch ? ch.name : '';
    }
  };

  UI.prototype.updateCharge = function (ratio, show) {
    var e = this.el;
    if (e.chargeBar) e.chargeBar.style.opacity = show ? '1' : '0';
    if (e.chargeFill) e.chargeFill.style.width = Math.round(ratio * 100) + '%';
  };

  UI.prototype.showOver = function (run, best, isNewBest, dexTotal) {
    var e = this.el;
    if (e.oDist) e.oDist.textContent = run.maxGen;
    if (e.oCombo) e.oCombo.textContent = run.maxCombo;
    if (e.oPerfect) e.oPerfect.textContent = run.perfects;
    if (e.oDex) e.oDex.textContent = dexTotal + '/' + C.SPECIES.length;
    // 最佳成绩特殊徽章：破纪录时皇冠闪光条；追平/历史最佳时步数后挂标
    if (e.newBest) e.newBest.style.display = isNewBest ? 'block' : 'none';
    if (e.oBestTag) {
      if (isNewBest) e.oBestTag.textContent = '♛ 新纪录';
      else if (run.maxGen > 0 && run.maxGen === best) e.oBestTag.textContent = '= 历史最佳';
      else e.oBestTag.textContent = '';
    }
    this.show('over');
  };

  UI.prototype.buildCodex = function (dex) {
    var grid = this.el.codexGrid;
    if (!grid) return;
    grid.innerHTML = '';
    var self = this;
    C.SPECIES.forEach(function (sp, i) {
      var got = !!dex[i];
      var cell = self.doc.createElement('div');
      cell.className = 'dex-cell' + (got ? ' got' : '');
      var dot = self.doc.createElement('div');
      dot.className = 'dex-dot';
      dot.style.background = got ? sp[1] : '#243b5c';
      var name = self.doc.createElement('div');
      name.textContent = got ? sp[0] : '？？';
      cell.appendChild(dot); cell.appendChild(name);
      grid.appendChild(cell);
    });
  };

  UI.prototype.buildAch = function (ach) {
    var grid = this.el.achGrid;
    if (!grid) return;
    grid.innerHTML = '';
    var defs = [
      ['first', '第一步', '踏出第一块浮冰'],
      ['combo10', '连踏十步', '单次连击达到 10'],
      ['combo25', '踏浪而行', '单次连击达到 25'],
      ['perfect10', '稳如磐石', '累计 10 次完美落地'],
      ['dex6', '海洋博物', '图鉴收录 6 种'],
      ['step50', '远行者', '单局踏过 50 步']
    ];
    var self = this;
    defs.forEach(function (d) {
      var cell = self.doc.createElement('div');
      cell.className = 'ach-cell' + (ach[d[0]] ? ' got' : '');
      var t = self.doc.createElement('div'); t.className = 'ach-t'; t.textContent = d[1];
      var s = self.doc.createElement('div'); s.className = 'ach-s';
      s.textContent = ach[d[0]] ? '✓ 已解锁' : d[2];
      cell.appendChild(t); cell.appendChild(s);
      grid.appendChild(cell);
    });
  };

  NS.UI = UI;
})(typeof window !== 'undefined' ? window : globalThis);
