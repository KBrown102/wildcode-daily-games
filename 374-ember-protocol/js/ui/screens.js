/**
 * ui/screens.js —— 全壳层页面（首页/选存档/选角色/选关卡/暂停/系统）
 * 命名空间：EK.ui
 *
 * 页面：home | slots | character | stage | battle | level | pause | settings | codex | lab | stats | result
 * 战斗态（battle/level/pause）保留 HUD 与画布；其余页面用覆盖层。
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};
  var U = EK.util;

  function $(id) { return g.document.getElementById(id); }
  function el(tag, cls, html) {
    var n = g.document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }
  function on(node, ev, fn) { if (node) node.addEventListener(ev, fn); }

  var PAGE_OV = {
    home: 'ovHome', slots: 'ovSlots', character: 'ovChar', stage: 'ovStage',
    level: 'ovLevel', pause: 'ovPause', settings: 'ovSettings',
    codex: 'ovCodex', lab: 'ovLab', stats: 'ovStats', result: 'ovResult'
  };
  var INGAME = { battle: 1, level: 1, pause: 1 };

  var C = {};                 // 回调（main 注入，可为空，screens 自行驱动）
  var sel = { partnerId: 'moss', stageId: 'tide', mode: 'classic', contracts: [] };
  var lastDaily = null;
  var current = 'home';
  var prev = 'home';

  function hideAllOv() {
    for (var k in PAGE_OV) { var n = $(PAGE_OV[k]); if (n) n.classList.remove('show'); }
  }

  function show(name) {
    prev = current;
    current = name;
    hideAllOv();
    var ov = PAGE_OV[name];
    if (ov) { var n = $(ov); if (n) n.classList.add('show'); }

    var inGame = !!INGAME[name];
    g.document.body.classList.toggle('in-game', inGame);
    g.document.body.classList.toggle('out-game', !inGame);
    if (EK.hud) EK.hud.show(inGame);

    if (name === 'home') buildHome();
    else if (name === 'slots') buildSlots();
    else if (name === 'character') buildCharacter();
    else if (name === 'stage') buildStage();
    else if (name === 'settings') buildSettings();
    else if (name === 'codex') buildCodex();
    else if (name === 'lab') buildLab();
    else if (name === 'stats') buildStats();
    else if (name === 'pause') buildPause();
    /* level / result 由 showLevelUp / showResults 填充 */
  }

  function toast(msg) {
    var box = $('toastBox');
    if (!box) return;
    var t = el('div', 'toast', msg);
    box.appendChild(t);
    setTimeout(function () { t.classList.add('show'); }, 10);
    setTimeout(function () {
      t.classList.remove('show');
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300);
    }, 1600);
  }

  /* ---------------- 首页 ---------------- */
  function buildHome() {
    var ov = $('ovHome'); if (!ov) return; clear(ov);
    var inner = el('div', 'menu-inner');
    inner.appendChild(el('div', 'brand',
      '<h1>烬守<span>·协议</span></h1><p>光不会被潮水冲走，只是需要你一直走。</p>'));
    var acts = el('div', 'menu-actions big');
    var bStart = el('button', 'primary', '开始游戏');
    on(bStart, 'click', function () { show('slots'); });
    acts.appendChild(bStart);

    var last = (EK.save && EK.save.last && EK.save.last());
    if (last && last.partnerId && last.stageId) {
      var bCont = el('button', 'primary ghost2', '继续上次');
      on(bCont, 'click', function () {
        sel.partnerId = last.partnerId; sel.stageId = last.stageId; sel.mode = last.mode || 'classic';
        startRun();
      });
      acts.appendChild(bCont);
    }
    inner.appendChild(acts);

    var sys = el('div', 'menu-actions');
    var bCodex = el('button', 'ghost', '图鉴'); on(bCodex, 'click', function () { show('codex'); });
    var bLab = el('button', 'ghost', '实验室'); on(bLab, 'click', function () { show('lab'); });
    var bStats = el('button', 'ghost', '统计'); on(bStats, 'click', function () { show('stats'); });
    var bSet = el('button', 'ghost', '设置'); on(bSet, 'click', function () { show('settings'); });
    sys.appendChild(bCodex); sys.appendChild(bLab); sys.appendChild(bStats); sys.appendChild(bSet);
    inner.appendChild(sys);

    var P = EK.save && EK.save.P;
    var total = P && P.total;
    var footer = el('div', 'menu-total', P ? (
      '余烬晶 <b>' + (P.ec || 0) + '</b> · 累计 ' + (total ? total.runs : 0) + ' 局 / ' +
      (total ? total.kills : 0) + ' 杀 / 胜 ' + (total ? total.wins : 0) + ' · 经典最佳 ' +
      fmtNum((P.best && P.best.classic) ? P.best.classic.score : 0)
    ) : '');
    inner.appendChild(footer);
    ov.appendChild(inner);
  }

  /* ---------------- 选择存档 ---------------- */
  function buildSlots() {
    var ov = $('ovSlots'); if (!ov) return; clear(ov);
    var inner = el('div', 'menu-inner');
    inner.appendChild(el('div', 'brand sm', '<h2>选择存档</h2><p>三个存档互不影响：余烬晶、实验室、记录、图鉴各自独立。</p>'));
    var list = el('div', 'slots');
    var slots = EK.save.slots();
    slots.forEach(function (s) {
      var card = el('div', 'slot-card' + (s.empty ? ' empty' : ''));
      card.appendChild(el('div', 'slot-name', s.name));
      card.appendChild(el('div', 'slot-meta', s.empty ? '空存档' :
        '余烬晶 ' + s.ec + ' · 经典最佳 ' + fmtNum(s.bestScore) + '<br>' + s.last));
      var row = el('div', 'row');
      if (s.empty) {
        var bNew = el('button', 'primary sm', '新建并选择');
        on(bNew, 'click', function () { EK.save.newSlot(s.i); toast('已新建 ' + s.name); show('character'); });
        row.appendChild(bNew);
      } else {
        var bUse = el('button', 'primary sm', '选择此档');
        on(bUse, 'click', function () { EK.save.use(s.i); toast('已载入 ' + s.name); show('character'); });
        row.appendChild(bUse);
        if (s.i !== EK.save.activeSlot()) {
          var bDel = el('button', 'ghost sm danger', '删除');
          on(bDel, 'click', function () { confirmDlg('确定删除「' + s.name + '」？此操作不可恢复。', function () { EK.save.deleteSlot(s.i); buildSlots(); }); });
          row.appendChild(bDel);
        }
      }
      card.appendChild(row);
      list.appendChild(card);
    });
    inner.appendChild(list);
    var back = el('button', 'ghost back', '返回首页'); on(back, 'click', function () { show('home'); });
    inner.appendChild(back);
    ov.appendChild(inner);
  }

  /* ---------------- 选择角色 ---------------- */
  function buildCharacter() {
    var ov = $('ovChar'); if (!ov) return; clear(ov);
    var inner = el('div', 'menu-inner');
    inner.appendChild(el('div', 'brand sm', '<h2>选择角色</h2><p>三位伙伴决定你的初始攻击几何，不是数值三档。</p>'));
    var cards = el('div', 'pcards');
    EK.data.partners.forEach(function (p) {
      var card = el('div', 'pcard' + (sel.partnerId === p.id ? ' sel' : ''));
      card.appendChild(el('div', 'p-glyph', '<span style="color:' + p.color + '">' + p.glyph + '</span>'));
      card.appendChild(el('div', 'p-name', p.name + ' <i>' + p.role + '</i>'));
      card.appendChild(el('div', 'p-tag', p.tag));
      card.appendChild(el('div', 'p-desc', p.desc));
      card.appendChild(el('div', 'p-evo', '进化(' + (p.evolve ? p.evolve.glyph : '—') + ')：' + (p.evolve ? p.evolve.name + ' · ' + p.evolve.desc : '—')));
      on(card, 'click', function () { sel.partnerId = p.id; buildCharacter(); });
      cards.appendChild(card);
    });
    inner.appendChild(cards);
    var row = el('div', 'row');
    var back = el('button', 'ghost', '返回'); on(back, 'click', function () { show('slots'); });
    var next = el('button', 'primary', '下一步 · 选关卡'); on(next, 'click', function () { show('stage'); });
    row.appendChild(back); row.appendChild(next);
    inner.appendChild(row);
    ov.appendChild(inner);
  }

  /* ---------------- 选择关卡 ---------------- */
  function buildStage() {
    var ov = $('ovStage'); if (!ov) return; clear(ov);
    var inner = el('div', 'menu-inner');
    inner.appendChild(el('div', 'brand sm', '<h2>选择关卡</h2><p>不同主题即不同场景：配色、出怪、Boss 轮换、难度各异。</p>'));

    /* 模式切换 */
    var modeRow = el('div', 'mode-row');
    [['classic', '经典'], ['endless', '无尽夜'], ['daily', '每日契约']].forEach(function (m) {
      var b = el('button', 'chip' + (sel.mode === m[0] ? ' on' : ''), m[1]);
      on(b, 'click', function () { sel.mode = m[0]; buildStage(); });
      modeRow.appendChild(b);
    });
    inner.appendChild(modeRow);

    if (sel.mode === 'daily') {
      if (!lastDaily) lastDaily = EK.save.dailyInfo();
      var dp = el('div', 'daily-preview');
      dp.appendChild(el('div', 'dp-title', '今日词条（固定种子 · 公平比拼）'));
      var dw = el('div', 'dp-words');
      lastDaily.contracts.forEach(function (c) { dw.appendChild(el('span', 'word', c.name + ' ×' + c.mul)); });
      dp.appendChild(dw);
      inner.appendChild(dp);
    }

    /* 主题关卡卡片 */
    var cards = el('div', 'scards');
    EK.cfg.stages.forEach(function (st) {
      var card = el('div', 'scard' + (sel.stageId === st.id && sel.mode !== 'daily' ? ' sel' : ''));
      var sw = el('div', 's-swatch'); sw.style.background = 'linear-gradient(135deg,' + st.theme.bg1 + ',' + st.theme.tint + ')';
      card.appendChild(sw);
      var info = el('div', 's-info');
      info.appendChild(el('div', 's-name', st.glyph + ' ' + st.name + ' <i>' + st.tagline + '</i>'));
      info.appendChild(el('div', 's-desc', st.desc));
      info.appendChild(el('div', 's-foot', diffStars(st.diff) + ' · ' + st.lengthTag + ' · Boss：' + bossNames(st)));
      card.appendChild(info);
      if (sel.mode !== 'daily') on(card, 'click', function () { sel.stageId = st.id; buildStage(); });
      cards.appendChild(card);
    });
    inner.appendChild(cards);

    /* 血契（仅经典） */
    if (sel.mode === 'classic') {
      var blood = el('div', 'blood');
      blood.appendChild(el('div', 'bl-title', '血契（可选，最多 3 条，叠加分数倍率）'));
      var chips = el('div', 'bl-chips');
      EK.data.contracts.forEach(function (c) {
        var on_ = sel.contracts.indexOf(c.id) >= 0;
        var chip = el('button', 'chip' + (on_ ? ' on' : ''), c.name + ' ×' + c.mul);
        on(chip, 'click', function () { toggleContract(c.id); buildStage(); });
        chips.appendChild(chip);
      });
      blood.appendChild(chips);
      blood.appendChild(el('div', 'bl-mul', '当前倍率 ×' + contractMul().toFixed(2)));
      inner.appendChild(blood);
    }

    var row = el('div', 'row');
    var back = el('button', 'ghost', '返回'); on(back, 'click', function () { show('character'); });
    var go = el('button', 'primary', '开始挑战'); on(go, 'click', function () { startRun(); });
    row.appendChild(back); row.appendChild(go);
    inner.appendChild(row);
    ov.appendChild(inner);
  }

  function bossNames(st) { return (st.bossRot || []).map(function (id) { return (EK.data.bossById(id) || {}).name || id; }).join(' → '); }
  function diffStars(n) { var s = ''; for (var i = 0; i < 5; i++) s += (i < n ? '★' : '☆'); return s; }
  function toggleContract(id) {
    var i = sel.contracts.indexOf(id);
    if (i >= 0) sel.contracts.splice(i, 1);
    else if (sel.contracts.length < 3) sel.contracts.push(id);
  }
  function contractMul() {
    var m = 1; sel.contracts.forEach(function (id) { var c = EK.data.contractById(id); if (c) m *= c.mul; }); return m;
  }

  function startRun() {
    var opts = { mode: sel.mode, partnerId: sel.partnerId, stageId: sel.stageId, contracts: [] };
    if (sel.mode === 'daily') {
      if (!lastDaily) lastDaily = EK.save.dailyInfo();
      opts.seed = lastDaily.seed;
      opts.contracts = lastDaily.contracts.slice();
    } else if (sel.mode === 'classic') {
      opts.contracts = sel.contracts.map(function (id) { return EK.data.contractById(id); }).filter(Boolean);
    }
    EK.save.setLast({ partnerId: sel.partnerId, stageId: sel.stageId, mode: sel.mode });
    if (EK.run) EK.run.start(opts);
    if (EK.hud) EK.hud.reset();
    /* 若开局即有选卡（实验室 G2），start 已切到 level，勿覆盖 */
    if (!(EK.run.S && EK.run.S.state === 'levelup')) show('battle');
  }

  /* ---------------- 暂停 ---------------- */
  function buildPause() {
    var ov = $('ovPause'); if (!ov) return; clear(ov);
    var inner = el('div', 'panel narrow');
    inner.appendChild(el('div', 'ptitle', '暂停'));
    inner.appendChild(el('div', 'psub', '潮水等你一会儿。'));
    var col = el('div', 'col');
    var bRes = el('button', 'primary', '继续'); on(bRes, 'click', function () { resume(); });
    var bSet = el('button', 'ghost', '设置'); on(bSet, 'click', function () { show('settings'); });
    var bRes2 = el('button', 'ghost', '重新开始'); on(bRes2, 'click', function () { restart(); });
    var bQuit = el('button', 'ghost', '退出到选关'); on(bQuit, 'click', function () { quitToStage(); });
    col.appendChild(bRes); col.appendChild(bSet); col.appendChild(bRes2); col.appendChild(bQuit);
    inner.appendChild(col);
    ov.appendChild(inner);
  }

  function openPause() {
    if (EK.run && EK.run.S && EK.run.S.state === 'play') { EK.run.pause(); show('pause'); }
  }
  function resume() {
    if (EK.run && EK.run.S) EK.run.resume();
    show('battle');
  }
  function restart() {
    if (EK.run && EK.run.S) { var o = EK.run.S._opts; if (o) EK.run.start(o); }
    if (EK.hud) EK.hud.reset();
    show('battle');
  }
  function quitToStage() {
    if (EK.run) EK.run.quit();
    show('stage');
  }

  /* ---------------- 设置 ---------------- */
  function buildSettings() {
    var ov = $('ovSettings'); if (!ov) return; clear(ov);
    var inner = el('div', 'menu-inner');
    inner.appendChild(el('div', 'brand sm', '<h2>设置</h2>'));
    var P = EK.save.P || {};
    var set = P.settings || {};
    var body = el('div', 'set-body');

    body.appendChild(toggleRow('静音', set.mute, function (v) { EK.save.setSetting('mute', v); }));
    body.appendChild(toggleRow('震屏特效', set.shake, function (v) { EK.save.setSetting('shake', v); }));

    var resetBtn = el('button', 'ghost danger', '重置当前存档');
    on(resetBtn, 'click', function () {
      confirmDlg('确定清空当前存档（余烬晶/实验室/记录/图鉴）？跨档不受影响。', function () {
        EK.save.resetAll(); toast('当前存档已重置'); buildSettings();
      });
    });
    body.appendChild(resetBtn);

    body.appendChild(el('div', 'about', '《烬守 · 协议》v2 · 大场景幸存者<br>健康游戏忠告：抵制不良游戏，拒绝盗版游戏。适度游戏益脑，沉迷游戏伤身，合理安排时间，享受健康生活。'));
    inner.appendChild(body);

    var back = el('button', 'ghost back', '返回');
    on(back, 'click', function () {
      if (prev === 'pause') buildPause(), show('pause');
      else show('home');
    });
    inner.appendChild(back);
    ov.appendChild(inner);
  }

  function toggleRow(label, val, cb) {
    var row = el('div', 'set-row');
    row.appendChild(el('span', null, label));
    var b = el('button', 'switch' + (val ? ' on' : ''), val ? '开' : '关');
    on(b, 'click', function () {
      var nv = !b.classList.contains('on');
      b.classList.toggle('on', nv); b.textContent = nv ? '开' : '关';
      cb(nv);
    });
    row.appendChild(b);
    return row;
  }

  /* ---------------- 图鉴 ---------------- */
  function buildCodex() {
    var ov = $('ovCodex'); if (!ov) return; clear(ov);
    var inner = el('div', 'panel wide');
    inner.appendChild(el('div', 'ptitle', '图鉴'));
    var body = el('div', 'codex-body');
    body.appendChild(codexSection('伙伴', EK.data.partners, function (d) { return d.glyph + ' ' + d.name; }, true));
    body.appendChild(codexSection('武器', EK.data.weapons, function (d) { return d.glyph + ' ' + d.name; }, false));
    body.appendChild(codexSection('敌人', EK.data.enemies, function (d) { return (d.glyph || '●') + ' ' + d.name; }, false));
    body.appendChild(codexSection('物品', EK.data.items, function (d) { return (d.glyph || '◈') + ' ' + d.name; }, false));
    inner.appendChild(body);
    var back = el('button', 'ghost back', '返回'); on(back, 'click', function () { show('home'); });
    inner.appendChild(back);
    ov.appendChild(inner);
  }
  function codexSection(title, list, nameFn, isPartner) {
    var sec = el('div', 'cx-sec');
    sec.appendChild(el('div', 'cx-h', title));
    var grid = el('div', 'cx-grid');
    var kindKey = isPartner ? 'partners' : (title === '武器' ? 'weapons' : (title === '敌人' ? 'enemies' : 'items'));
    var arr = (list && list.length) ? list : Object.keys(list || {}).map(function (k) { return list[k]; });
    arr.forEach(function (d) {
      var seen = EK.save.seen(kindKey, d.id);
      var cell = el('div', 'cx-cell' + (seen ? '' : ' unseen'));
      if (seen) cell.appendChild(codexIcon(d, title));
      else cell.appendChild(el('div', 'cx-glyph', '？'));
      cell.appendChild(el('div', 'cx-name', seen ? nameFn(d).slice(nameFn(d).indexOf(' ') + 1) : '未解锁'));
      grid.appendChild(cell);
    });
    sec.appendChild(grid);
    return sec;
  }

  /* 图鉴小图：敌人/物品用真实矢量造型，其余用彩色圆盘 + 字形 */
  function codexIcon(d, title) {
    var cv = g.document.createElement('canvas');
    cv.width = 44; cv.height = 44; cv.className = 'cx-canvas';
    var ctx = cv.getContext('2d');
    if (!ctx) return el('div', 'cx-glyph', (d.glyph || '●'));
    ctx.translate(22, 22);
    try {
      if (title === '敌人' && d.art && EK.render && EK.render.drawMonster) {
        EK.render.drawMonster(ctx, { art: d.art, color: d.color || '#FF7A3C', id: 1 }, 0, 0, 14, 0, 0);
      } else if (title === '物品' && d.art && EK.render && EK.render.drawItemIcon) {
        EK.render.drawItemIcon(ctx, d.art, 0);
      } else {
        ctx.fillStyle = d.color || '#FF7A3C';
        ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '17px "PingFang SC", system-ui, sans-serif';
        ctx.fillText((d.glyph || '●').replace(/\s/g, '').slice(0, 1), 0, 1);
      }
    } catch (e) { /* 兜底：绘制失败时留空，不影响其余 UI */ }
    return cv;
  }

  /* ---------------- 实验室 ---------------- */
  function buildLab() {
    var ov = $('ovLab'); if (!ov) return; clear(ov);
    var inner = el('div', 'panel wide');
    inner.appendChild(el('div', 'ptitle', '实验室 <span class="ec">余烬晶 <b id="labEC">' + ((EK.save.P && EK.save.P.ec) || 0) + '</b></span>'));
    var body = el('div', 'lab-body');
    var branches = ['S', 'F', 'G'];
    var names = { S: '生存', F: '火力', G: '成长' };
    branches.forEach(function (br) {
      var sec = el('div', 'lab-sec');
      sec.appendChild(el('div', 'lab-h', names[br] + ' 分支 · ' + EK.save.branchLv(br) + ' 节点'));
      var nodes = EK.data.lab.filter(function (n) { return n.branch === br; });
      nodes.forEach(function (n) {
        var owned = EK.save.hasLab(n.id);
        var reqOk = n.req.every(function (r) { return EK.save.hasLab(r); });
        var card = el('div', 'lab-node' + (owned ? ' owned' : '') + (reqOk ? '' : ' locked'));
        card.appendChild(el('div', 'ln-name', n.name));
        card.appendChild(el('div', 'ln-desc', n.desc));
        var foot = el('div', 'ln-foot');
        if (owned) foot.appendChild(el('span', 'ln-ok', '已点亮'));
        else {
          foot.appendChild(el('span', 'ln-cost', '花费 ' + n.cost));
          var b = el('button', 'primary sm', '点亮');
          if (!reqOk || (EK.save.P.ec < n.cost)) b.disabled = true;
          on(b, 'click', function () {
            var r = EK.save.buyLab(n.id);
            if (r.ok) { toast('点亮：' + n.name); buildLab(); }
            else toast(r.reason);
          });
          foot.appendChild(b);
        }
        card.appendChild(foot);
        sec.appendChild(card);
      });
      body.appendChild(sec);
    });
    inner.appendChild(body);
    var back = el('button', 'ghost back', '返回');
    on(back, 'click', function () { show('home'); });
    inner.appendChild(back);
    ov.appendChild(inner);
  }

  /* ---------------- 统计 ---------------- */
  function buildStats() {
    var ov = $('ovStats'); if (!ov) return; clear(ov);
    var inner = el('div', 'menu-inner');
    inner.appendChild(el('div', 'brand sm', '<h2>统计</h2>'));
    var P = EK.save.P || {};
    var t = P.total || { runs: 0, kills: 0, time: 0, wins: 0 };
    var b = P.best || {};
    var body = el('div', 'stat-body');
    var rows = [
      ['当前存档', P.name || '—'],
      ['累计局数', t.runs], ['累计击杀', t.kills],
      ['累计时长', fmtTime(t.time)], ['通关次数', t.wins],
      ['余烬晶', P.ec || 0],
      ['经典最佳', fmtNum((b.classic || {}).score || 0) + ' / ' + fmtTime((b.classic || {}).time || 0)],
      ['无尽最佳', fmtNum((b.endless || {}).score || 0) + ' / ' + fmtTime((b.endless || {}).time || 0)],
      ['每日最佳', fmtNum((b.daily || {}).score || 0) + ' / ' + fmtTime((b.daily || {}).time || 0)],
      ['实验室点亮', Object.keys(P.lab || {}).length + ' / ' + ((EK.data && EK.data.lab) ? EK.data.lab.length : 0)],
      ['图鉴完成', codexCount() + ' / ' + totalCodex()]
    ];
    rows.forEach(function (r) { body.appendChild(el('div', 'stat-row', '<span>' + r[0] + '</span><b>' + r[1] + '</b>')); });
    inner.appendChild(body);
    var back = el('button', 'ghost back', '返回'); on(back, 'click', function () { show('home'); });
    inner.appendChild(back);
    ov.appendChild(inner);
  }
  function codexCount() {
    var P = EK.save.P || {}, c = 0;
    ['partners', 'weapons', 'enemies', 'items'].forEach(function (k) {
      var box = P.codex && P.codex[k]; for (var id in box) if (box[id]) c++;
    });
    return c;
  }
  function totalCodex() {
    return (EK.data.partners ? EK.data.partners.length : 0) + (EK.data.weapons ? EK.data.weapons.length : 0) +
      (EK.data.enemies ? Object.keys(EK.data.enemies).length : 0) + (EK.data.items ? EK.data.items.length : 0);
  }

  /* ---------------- 升级三选一 ---------------- */
  function showLevelUp(cards, opt) {
    var ov = $('ovLevel'); if (!ov) return; clear(ov);
    var inner = el('div', 'panel');
    inner.appendChild(el('div', 'ptitle', (opt && opt.title) || '余光升腾 · 三选一'));
    inner.appendChild(el('div', 'psub', '选择一项，继续守住这一点光。'));
    var wrap = el('div', 'lv-cards');
    var kindLabel = { weapon: '武器', evolve: '进化', partner: '伙伴进化', passive: '被动', heal: '急救', pact: '契约' };
    cards.forEach(function (c, i) {
      var card = el('div', 'lcard' + (c.cls ? ' ' + c.cls : ''));
      card.style.setProperty('--c', c.color || '#FF7A3C');
      card.appendChild(el('div', 'lv-bar'));
      var top = el('div', 'lv-top');
      top.appendChild(el('div', 'lv-glyph', c.glyph || '✦'));
      var meta = el('div', 'lv-meta');
      meta.appendChild(el('div', 'lv-tag', c.tag || ''));
      meta.appendChild(el('div', 'lv-kind', kindLabel[c.kind] || ''));
      top.appendChild(meta);
      card.appendChild(top);
      card.appendChild(el('div', 'lv-title', c.title));
      card.appendChild(el('div', 'lv-desc', c.desc));
      var foot = el('div', 'lv-foot');
      var ftext = '点击选择';
      if (c.kind === 'passive' && c.maxLv) ftext = '等级 ' + (c.curLv + 1) + ' / ' + c.maxLv;
      else if (c.kind === 'pact') ftext = '以代价换力量';
      else if (c.kind === 'evolve' || c.kind === 'partner') ftext = '★ 质变强化';
      foot.appendChild(el('span', 'lv-lv', ftext));
      card.appendChild(foot);
      on(card, 'click', function () { if (EK.run) EK.run.chooseCard(i); });
      wrap.appendChild(card);
    });
    inner.appendChild(wrap);
    if (opt && opt.rerolls > 0) {
      var rr = el('button', 'ghost back', '重抽 (' + opt.rerolls + ')');
      on(rr, 'click', function () { if (EK.run) EK.run.reroll(); });
      inner.appendChild(rr);
    }
    ov.appendChild(inner);
    show('level');
  }
  function hideLevelUp() {
    var ov = $('ovLevel'); if (ov) ov.classList.remove('show');
    show('battle');
  }

  /* ---------------- 结算 ---------------- */
  function showResults(res) {
    var ov = $('ovResult'); if (!ov) return; clear(ov);
    var inner = el('div', 'panel');
    inner.appendChild(el('div', 'ptitle', res.won ? '烬母已灭 · 通关' : '余烬散尽'));
    var body = el('div', 'result-body');
    body.appendChild(el('div', 'r-grade', res.grade));
    var rows = [
      ['分数', fmtNum(res.score)], ['评级', res.grade], ['时长', fmtTime(res.time)],
      ['击杀', res.kills], ['等级', res.level], ['Boss', res.bossKills], ['道具', res.items],
      ['获得余烬晶', '+' + res.ec]
    ];
    rows.forEach(function (r) { body.appendChild(el('div', 'r-row', '<span>' + r[0] + '</span><b>' + r[1] + '</b>')); });
    if (res.isBest) body.appendChild(el('div', 'r-best', '★ 新纪录！'));
    inner.appendChild(body);
    var row = el('div', 'row');
    var again = el('button', 'primary', '再来一局'); on(again, 'click', function () { restart(); });
    var lab = el('button', 'ghost', '实验室'); on(lab, 'click', function () { if (EK.run) EK.run.quit(); show('lab'); });
    var menu = el('button', 'ghost', '主菜单'); on(menu, 'click', function () { if (EK.run) EK.run.quit(); show('home'); });
    row.appendChild(again); row.appendChild(lab); row.appendChild(menu);
    inner.appendChild(row);
    ov.appendChild(inner);
    show('result');
  }

  /* ---------------- 通用确认框 ---------------- */
  function confirmDlg(msg, onYes) {
    var ov = $('ovConfirm'); if (!ov) { if (onYes) onYes(); return; }
    clear(ov);
    var inner = el('div', 'panel narrow');
    inner.appendChild(el('div', 'ptitle', '请确认'));
    inner.appendChild(el('div', 'psub', msg));
    var row = el('div', 'row');
    var no = el('button', 'ghost', '取消'); on(no, 'click', function () { ov.classList.remove('show'); });
    var yes = el('button', 'primary danger', '确定'); on(yes, 'click', function () { ov.classList.remove('show'); if (onYes) onYes(); });
    row.appendChild(no); row.appendChild(yes);
    inner.appendChild(row);
    ov.appendChild(inner);
    ov.classList.add('show');
  }

  function fmtNum(n) { return (typeof n === 'number') ? Math.round(n).toLocaleString('en-US') : (n || 0); }
  function fmtTime(s) {
    s = Math.floor(s || 0); var m = Math.floor(s / 60), ss = s % 60;
    return m + ':' + (ss < 10 ? '0' : '') + ss;
  }

  EK.ui = {
    init: function (cb) { C = cb || {}; },
    show: show,
    hideAllOv: hideAllOv,
    toast: toast,
    showLevelUp: showLevelUp,
    hideLevelUp: hideLevelUp,
    showResults: showResults,
    openPause: openPause,
    resume: resume,
    confirmDlg: confirmDlg,
    sel: sel
  };
})(typeof window !== 'undefined' ? window : this);
