/* 铁壁 · Iron Bulwark — 表现层（Canvas 世界 + DOM HUD + 五语 + 存档 + auto + 测试钩子） */
(function () {
  'use strict';
  var S = window.IronSim;
  var W = S.W, H = S.H;
  var cv = document.getElementById('game');
  var ctx = cv.getContext('2d');
  var view = document.getElementById('view');
  var saveKey = 'iron_bulwark_v1';

  // ---------- 五语文案 ----------
  var DICT = {
    zh: {
      title: '铁壁', brand: '铁壁 · IRON BULWARK', eyebrow: '塔防 · 街机射击',
      lead: '一辆坦克，一座信标。守住防线，挡住来袭的钢铁洪流。',
      rule1: '拖动 / WASD 驾驶，炮塔随车头转动', rule2: '随时开火（有冷却），连击垒起分数倍率', rule3: '守住信标——它被攻破即告终',
      start: '出击', startHint: '鼠标 / 触摸 / 键盘', score: '得分', best: '最佳', wave: '波次', combo: '连击',
      kills: '击毁', base: '基地', armor: '装甲', book: '战地图鉴', bookSub: '击毁敌军以收录，收录数解锁坦克涂装。',
      skins: '坦克涂装', done: '完成', hint: '按住屏幕持续开火 · 方向键移动，空格射击',
      lgScout: '侦察', lgGunner: '炮手', lgHeavy: '重甲',
      overEyebrow: '本局结束', overTitle: '信标失守', again: '再来一局', home: '返回',
      newBest: '★ 新纪录！', toastLock: '已收录：', toastSkin: '解锁涂装：', toastBreach: '基地告急！', toastRepair: '基地抢修 +22', toastShield: '护盾 +1',
      scout: '侦察车 · 轻快脆弱', gunner: '炮手 · 稳健连射', heavy: '重甲 · 厚血高价值',
      skinNames: ['橄榄绿 · 标准型', '沙漠黄 · 雪豹', '深海蓝 · 海盾', '猩红 · 赤焰', '霓虹青 · 幻影'],
      lockedAt: '累计击毁 {n}'
    },
    en: {
      title: 'Iron Bulwark', brand: 'IRON BULWARK', eyebrow: 'TOWER DEFENSE · ARCADE',
      lead: 'One tank. One beacon. Hold the line against the oncoming swarm.',
      rule1: 'Drag / WASD to drive — the turret follows', rule2: 'Fire anytime (with cooldown) — chains build a multiplier', rule3: 'Keep the beacon lit — a breach ends the run',
      start: 'Roll out', startHint: 'Mouse / touch / keyboard', score: 'SCORE', best: 'BEST', wave: 'WAVE', combo: 'COMBO',
      kills: 'KILLS', base: 'BASE', armor: 'ARMOR', book: 'Field Guide', bookSub: 'Destroy foes to log them. Logged counts unlock tank paints.',
      skins: 'TANK PAINTS', done: 'Done', hint: 'Hold to fire continuously · keys to move, Space to shoot',
      lgScout: 'Scout', lgGunner: 'Gunner', lgHeavy: 'Heavy',
      overEyebrow: 'RUN COMPLETE', overTitle: 'Beacon down', again: 'Roll again', home: 'Home',
      newBest: '★ New record!', toastLock: 'Logged: ', toastSkin: 'Unlocked paint: ', toastBreach: 'Base breach!', toastRepair: 'Base repaired +22', toastShield: 'Shield +1',
      scout: 'Scout · fast & frail', gunner: 'Gunner · steady fire', heavy: 'Heavy · armored, high value',
      skinNames: ['Olive · Standard', 'Sand · Lynx', 'Navy · Aegis', 'Crimson · Ember', 'Neon · Phantom'],
      lockedAt: '{n} total kills'
    },
    es: {
      title: 'Baluarte de Hierro', brand: 'BALUARTE DE HIERRO', eyebrow: 'DEFENSA · ARCADE',
      lead: 'Un tanque. Una baliza. Mantén la línea ante la marea de acero.',
      rule1: 'Arrastra / WASD para conducir — la torreta sigue', rule2: 'Dispara cuando quieras (con enfriamiento) — las rachas suben el multiplicador', rule3: 'Mantén la baliza encendida — una brecha termina la partida',
      start: 'Avanzar', startHint: 'Ratón / táctil / teclado', score: 'PUNTOS', best: 'MEJOR', wave: 'OLEADA', combo: 'COMBO',
      kills: 'BAJAS', base: 'BASE', armor: 'BLINDAJE', book: 'Guía de campo', bookSub: 'Destruye enemigos para registrarlos. Los registros desbloquean pinturas.',
      skins: 'PINTURAS', done: 'Listo', hint: 'Mantén pulsado para disparar · flechas mover, Espacio disparar',
      lgScout: 'Explorador', lgGunner: 'Artillero', lgHeavy: 'Pesado',
      overEyebrow: 'PARTIDA TERMINADA', overTitle: 'Baliza caída', again: 'Otra vez', home: 'Inicio',
      newBest: '★ ¡Nuevo récord!', toastLock: 'Registrado: ', toastSkin: 'Pintura desbloqueada: ', toastBreach: '¡Base en peligro!', toastRepair: 'Base reparada +22', toastShield: 'Escudo +1',
      scout: 'Explorador · rápido y frágil', gunner: 'Artillero · fuego steady', heavy: 'Pesado · blindado, valioso',
      skinNames: ['Oliva · Estándar', 'Arena · Lince', 'Azul marino · Égida', 'Carmesí · Brasa', 'Neón · Fantasma'],
      lockedAt: '{n} bajas totales'
    },
    pt: {
      title: 'Báluarte de Ferro', brand: 'BÁLUARTE DE FERRO', eyebrow: 'DEFESA · ARCADE',
      lead: 'Um tanque. Um farol. Segure a linha contra a enxurrada de aço.',
      rule1: 'Arraste / WASD para dirigir — a torre segue', rule2: 'Atire quando quiser (com recarga) — combos elevam o multiplicador', rule3: 'Mantenha o farol aceso — uma brecha encerra a partida',
      start: 'Avançar', startHint: 'Mouse / toque / teclado', score: 'PONTOS', best: 'MELHOR', wave: 'ONDA', combo: 'COMBO',
      kills: 'ABATES', base: 'BASE', armor: 'BLINDAGEM', book: 'Guia de campo', bookSub: 'Destrua inimigos para registrá-los. Registros desbloqueiam pinturas.',
      skins: 'PINTURAS', done: 'Pronto', hint: 'Segure para atirar continuamente · setas mover, Espaço atirar',
      lgScout: 'Batedor', lgGunner: 'Atirador', lgHeavy: 'Pesado',
      overEyebrow: 'PARTIDA ENCERRADA', overTitle: 'Farol caiu', again: 'De novo', home: 'Início',
      newBest: '★ Novo recorde!', toastLock: 'Registrado: ', toastSkin: 'Pintura desbloqueada: ', toastBreach: 'Base em risco!', toastRepair: 'Base reparada +22', toastShield: 'Escudo +1',
      scout: 'Batedor · rápido e frágil', gunner: 'Atirador · fogo firme', heavy: 'Pesado · blindado, valioso',
      skinNames: ['Oliva · Padrão', 'Areia · Lince', 'Marinho · Égide', 'Carmesim · Brasa', 'Neon · Fantasma'],
      lockedAt: '{n} abates totais'
    },
    ja: {
      title: '鉄壁', brand: '鉄壁 · IRON BULWARK', eyebrow: 'タワーディフェンス · アーケード',
      lead: '一台の戦車、一つの灯台。鋼の津波から防線を守れ。',
      rule1: 'ドラッグ / WASD で走行 — 砲塔は車体に追従', rule2: 'いつでも射撃（クールダウンあり）— 連撃で倍率アップ', rule3: '灯台を灯し続けろ — 陥落で終了',
      start: '出撃', startHint: 'マウス / タッチ / キーボード', score: 'スコア', best: 'ベスト', wave: 'ウェーブ', combo: 'コンボ',
      kills: '撃破', base: '基地', armor: '装甲', book: '戦地図鑑', bookSub: '敵を撃破して記録。記録数で戦車の塗装が解放される。',
      skins: '戦車の塗装', done: '完了', hint: '画面を押し続けて連射 · 矢印で移動、Space で射撃',
      lgScout: '斥候', lgGunner: '砲手', lgHeavy: '重甲',
      overEyebrow: 'ゲーム終了', overTitle: '灯台陥落', again: '再挑戦', home: 'ホーム',
      newBest: '★ 新記録！', toastLock: '記録：', toastSkin: '塗装解放：', toastBreach: '基地危うし！', toastRepair: '基地修理 +22', toastShield: 'シールド +1',
      scout: '斥候 · 軽快で脆い', gunner: '砲手 · 安定射撃', heavy: '重甲 · 厚い装甲で高得点',
      skinNames: ['オリーブ · 標準', '砂色 · リンクス', '紺色 · アイギス', '深紅 · 業火', 'ネオン · ファントム'],
      lockedAt: '累計撃破 {n}'
    }
  };

  // 语言层：优先用共享 _lib/game-i18n.js；预览面板/只拷单目录时它 404，启用同接口兜底
  var params = new URLSearchParams(location.search);
  function localI18n(dict) {
    var LANGS = ['zh', 'en', 'es', 'pt', 'ja'];
    var NAMES = { zh: '中文', en: 'English', es: 'Español', pt: 'Português', ja: '日本語' };
    var HTML_LANG = { zh: 'zh-CN', en: 'en', es: 'es', pt: 'pt-BR', ja: 'ja' };
    var embedded = params.get('embedded') === '1';
    var lang = (function () {
      var fromUrl = params.get('lang');
      if (LANGS.indexOf(fromUrl) >= 0) return fromUrl;
      try { var saved = localStorage.getItem('dg:lang'); if (LANGS.indexOf(saved) >= 0) return saved; } catch (_) {}
      try { if ((navigator.language || '').toLowerCase().indexOf('zh') === 0) return 'zh'; } catch (_) {}
      return 'en';
    })();
    var selector = null;
    function t(key) {
      var row = dict[lang] || dict.zh || {};
      return row[key] !== undefined && row[key] !== '' ? row[key] : (dict.zh[key] || key);
    }
    function apply() {
      document.documentElement.lang = HTML_LANG[lang] || lang;
      document.title = t('title');
      document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
      document.querySelectorAll('[data-i18n-title]').forEach(function (el) { el.title = t(el.getAttribute('data-i18n-title')); });
      document.querySelectorAll('[data-i18n-aria]').forEach(function (el) { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'))); });
      if (selector) selector.value = lang;
    }
    var api = {
      get lang() { return lang; }, embedded: embedded, t: t, apply: apply,
      setLang: function (next) {
        if (LANGS.indexOf(next) < 0) return;
        lang = next;
        try { localStorage.setItem('dg:lang', lang); } catch (_) {}
        apply();
        if (typeof api.onChange === 'function') api.onChange(lang);
      },
      mount: function (onChange) {
        api.onChange = onChange;
        if (!embedded) {
          if (!document.getElementById('game-i18n-style')) {
            var s = document.createElement('style'); s.id = 'game-i18n-style';
            s.textContent = '.game-lang-select{font:inherit;font-size:12px;font-weight:700;color:inherit;background:rgba(255,255,255,.08);border:1px solid currentColor;border-radius:9px;padding:5px 7px;max-width:112px;opacity:.75}.game-lang-select option{color:#10262b;background:#f7faf0}';
            document.head.appendChild(s);
          }
          selector = document.createElement('select');
          selector.className = 'game-lang-select';
          selector.setAttribute('aria-label', 'Language / 语言');
          selector.title = 'Language / 语言';
          LANGS.forEach(function (code) { var op = document.createElement('option'); op.value = code; op.textContent = NAMES[code]; selector.appendChild(op); });
          selector.addEventListener('change', function () { api.setLang(selector.value); });
          var host = document.querySelector('.top-actions');
          if (host) host.insertBefore(selector, host.firstChild);
          else { selector.style.cssText = 'position:fixed;right:12px;top:12px;z-index:9999'; document.body.appendChild(selector); }
        }
        apply();
        if (typeof onChange === 'function') onChange(lang);
      }
    };
    return api;
  }
  var i18n = window.GameI18n ? window.GameI18n.create(DICT) : localI18n(DICT);
  var t = i18n.t;

  // ---------- 存档 ----------
  var save = { best: 0, bestWave: 1, codex: { scout: 0, gunner: 0, heavy: 0 }, totalKills: 0, skin: 0, muted: false };
  try {
    var raw = localStorage.getItem(saveKey);
    if (raw) { var o = JSON.parse(raw); for (var k in save) if (o[k] !== undefined) save[k] = o[k]; }
  } catch (e) {}
  function persist() { try { localStorage.setItem(saveKey, JSON.stringify(save)); } catch (e) {} }

  // ---------- DOM ----------
  var el = {};
  ['score', 'best', 'wave', 'combo', 'baseBar', 'hearts', 'shieldN', 'waveBanner', 'toast', 'hurtVig',
    'ovStart', 'ovOver', 'ovBook', 'btnStart', 'btnAgain', 'btnHome', 'btnBook', 'btnBookClose', 'btnBookDone',
    'btnMute', 'rScore', 'rWave', 'rKills', 'rCombo', 'rBest', 'bookList', 'skinList'].forEach(function (id) {
    el[id] = document.getElementById(id);
  });

  var st = S.create(1);
  var running = false, raf = 0, lastT = 0;
  var pointer = { active: false, ax: 0, ay: 0, x: 0, y: 0, dx: 0, dy: 0 };
  var keys = {};
  var toastTimer = 0;

  // 缩放：UI 舞台逻辑 720×1280，世界画布 720×960 嵌入 stage 中部
  function fit() {
    var iw = window.innerWidth, ih = window.innerHeight;
    if (!iw || !ih) return;
    // 整个 #app（720×1280 逻辑）等比缩放进视口，留一点点边
    var sc = Math.min(iw / 720, ih / 1280);
    sc = Math.max(0.3, Math.min(sc, 1.2));
    document.documentElement.style.setProperty('--sc', sc);
    document.documentElement.style.setProperty('--vw', '720px');
    cv.style.width = Math.round(W * sc) + 'px';
    cv.style.height = Math.round(H * sc) + 'px';
    cv.width = W; cv.height = H; // backing 固定逻辑尺寸
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  function setOverlay(which) {
    el.ovStart.hidden = which !== 'start';
    el.ovOver.hidden = which !== 'over';
    el.ovBook.hidden = which !== 'book';
  }

  function fmtCombo() { return '×' + (1 + Math.min(Math.max(st.combo - 1, 0), 10) * 0.15).toFixed(2).replace(/0$/, ''); }
  function updateHUD() {
    el.score.textContent = st.score;
    el.best.textContent = Math.max(save.best, st.score);
    el.wave.textContent = st.wave;
    el.combo.textContent = '×' + Math.max(1, st.combo);
    el.baseBar.style.width = Math.max(0, (st.base.hp / st.base.maxHp) * 100) + '%';
    var h = '';
    for (var i = 0; i < st.player.maxHp; i++) h += '<b class="' + (i < st.player.hp ? '' : 'empty') + '">♥</b>';
    el.hearts.innerHTML = h;
    el.shieldN.textContent = st.player.shield > 0 ? '🛡' + st.player.shield : '';
    if (t('combo') !== undefined) { /* 动态文案已本地化在菜单/HUD 静态节点 */ }
  }

  function toast(msg, ms) {
    el.toast.textContent = msg; el.toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('on'); }, ms || 1600);
  }

  // ---------- 绘图 ----------
  function fillRect(x, y, w, h) { ctx.fillRect(x, y, w, h); }
  function drawGround() {
    ctx.fillStyle = '#0e1a1f'; fillRect(0, 0, W, H);
    // 网格（军事沙盘）
    ctx.fillStyle = '#15252b';
    for (var gx = 0; gx < W; gx += 48) fillRect(gx, 0, 1, H);
    for (var gy = 0; gy < H; gy += 48) fillRect(0, gy, W, 1);
    // 中线虚线通道
    ctx.fillStyle = '#1b3038';
    for (var y = 0; y < H; y += 36) { fillRect(300, y, 120, 16); }
    // 顶部生成区警示带
    ctx.fillStyle = 'rgba(217,96,91,.10)'; fillRect(0, 0, W, 44);
    ctx.fillStyle = 'rgba(217,96,91,.35)';
    for (var tx = 0; tx < W; tx += 24) fillRect(tx, 42, 12, 2);
  }

  function drawWalls() {
    for (var i = 0; i < st.walls.length; i++) {
      var w = st.walls[i];
      if (w.steel) {
        ctx.fillStyle = '#3c4c52'; fillRect(w.x, w.y, w.w, w.h);
        ctx.fillStyle = '#5a6e74'; fillRect(w.x, w.y, w.w, 4);
        ctx.fillStyle = '#26343a'; fillRect(w.x, w.y + w.h - 4, w.w, 4);
      } else {
        var dmg = w.hp < 2;
        ctx.fillStyle = dmg ? '#7a6a55' : '#9a8467'; fillRect(w.x, w.y, w.w, w.h);
        ctx.fillStyle = '#5b4d3d';
        for (var bx = w.x + 4; bx < w.x + w.w - 2; bx += 20) fillRect(bx, w.y, 2, w.h);
        ctx.fillStyle = '#b8a181'; fillRect(w.x, w.y, w.w, 3);
        if (dmg) { ctx.fillStyle = '#3a3025'; fillRect(w.x + w.w / 2 - 6, w.y + 4, 12, 3); }
      }
    }
  }

  function drawBase() {
    var b = st.base;
    var beacon = b.hitFlash > 0 ? '#ffb183' : '#ff8a5b';
    // 底座
    ctx.fillStyle = '#24343a'; ctx.fillRect(b.x - 34, b.y - 30, 68, 60);
    ctx.fillStyle = '#31464d'; ctx.fillRect(b.x - 30, b.y - 26, 60, 52);
    // 生命光环
    var pulse = 0.55 + 0.25 * Math.sin(st.t * 3);
    ctx.fillStyle = 'rgba(255,138,91,' + (pulse * (b.hp / b.maxHp)).toFixed(3) + ')';
    ctx.fillRect(b.x - 40, b.y - 36, 80, 72);
    // 信标
    ctx.fillStyle = beacon; ctx.fillRect(b.x - 10, b.y - 12, 20, 26);
    ctx.fillStyle = '#ffd9c4'; ctx.fillRect(b.x - 4, b.y - 20, 8, 10);
    ctx.fillStyle = 'rgba(255,217,196,.5)'; ctx.fillRect(b.x - 2, b.y - 30, 4, 12);
  }

  // 坦克涂装色（按解锁）
  var SKINS = [
    { body: '#6f8f5a', dark: '#4a633c', light: '#9db984' },
    { body: '#c8a44e', dark: '#8a7130', light: '#e6cd7e' },
    { body: '#4a7fa8', dark: '#2f5673', light: '#7fb0d4' },
    { body: '#b5483f', dark: '#7c2f2a', light: '#e07b70' },
    { body: '#3fb9b0', dark: '#24756f', light: '#83e6df' }
  ];
  function tank(x, y, angle, color, r, dead) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle + Math.PI / 2); // 车头朝 -y 为基准
    ctx.globalAlpha = dead ? 0.55 : 1;
    // 履带
    ctx.fillStyle = color.dark;
    ctx.fillRect(-r - 3, -r - 4, 6, r * 2 + 8);
    ctx.fillRect(r - 3, -r - 4, 6, r * 2 + 8);
    // 车体
    ctx.fillStyle = color.body; ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.fillStyle = color.light; ctx.fillRect(-r, -r, r * 2, 4);
    // 炮塔
    ctx.fillStyle = color.dark;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.fill();
    // 炮管（朝 -y）
    ctx.fillStyle = color.body; ctx.fillRect(-2.5, -r - 8, 5, r + 8);
    ctx.restore();
  }

  function drawEnemies() {
    for (var i = 0; i < st.enemies.length; i++) {
      var e = st.enemies[i];
      var col = ETYPE_COLOR[e.type];
      tank(e.x, e.y, e.angle, e.hitFlash > 0 ? { body: '#fff', dark: '#ffd9c4', light: '#fff' } : col, e.r, false);
      if (e.hp > 1 && e.maxHp > 1) {
        ctx.fillStyle = '#0a1114'; ctx.fillRect(e.x - 14, e.y - e.r - 10, 28, 4);
        ctx.fillStyle = '#d9605b'; ctx.fillRect(e.x - 14, e.y - e.r - 10, 28 * (e.hp / e.maxHp), 4);
      }
    }
  }
  var ETYPE_COLOR = {
    scout: { body: '#5fae9f', dark: '#3c7469', light: '#9fe0d4' },
    gunner: { body: '#c89242', dark: '#8a6329', light: '#edc47c' },
    heavy: { body: '#b24a45', dark: '#7a2f2c', light: '#e08782' }
  };

  function drawPlayer() {
    var p = st.player;
    var sk = SKINS[save.skin] || SKINS[0];
    if (p.invul > 0 && Math.floor(st.t * 18) % 2 === 0) return; // 无敌闪烁
    tank(p.x, p.y, p.angle, sk, S.PLAYER_R, false);
    if (p.shield > 0) {
      ctx.strokeStyle = 'rgba(127,209,255,.75)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, S.PLAYER_R + 8, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function drawBullets() {
    for (var i = 0; i < st.bullets.length; i++) {
      var b = st.bullets[i];
      ctx.fillStyle = b.owner === 'p' ? '#ffe08a' : '#ff7a5b';
      fillRect(b.x - 3, b.y - 3, 6, 6);
      ctx.fillStyle = b.owner === 'p' ? 'rgba(255,224,138,.35)' : 'rgba(255,122,91,.3)';
      fillRect(b.x - b.vx * 0.012 - 2, b.y - b.vy * 0.012 - 2, 4, 4);
    }
  }
  function drawDrops() {
    for (var i = 0; i < st.drops.length; i++) {
      var d = st.drops[i];
      var col = d.type === 'shield' ? '#7fd1ff' : '#7fd18a';
      ctx.fillStyle = col; ctx.fillRect(d.x - 9, d.y - 9, 18, 18);
      ctx.fillStyle = '#0e1a1f';
      if (d.type === 'shield') { ctx.fillRect(d.x - 5, d.y - 5, 10, 3); ctx.fillRect(d.x - 2, d.y - 2, 4, 8); }
      else { ctx.fillRect(d.x - 5, d.y - 2, 10, 4); ctx.fillRect(d.x - 2, d.y - 5, 4, 10); }
    }
  }
  function drawFx() {
    for (var i = 0; i < st.fx.length; i++) {
      var f = st.fx[i], a = Math.max(0, f.t / f.max);
      ctx.globalAlpha = a;
      ctx.fillStyle = f.color;
      var rr = f.kind === 'boom' ? 6 + (1 - a) * 16 : 4 + (1 - a) * 8;
      ctx.beginPath(); ctx.arc(f.x, f.y, rr, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var sx = 0, sy = 0;
    if (st.shake > 0) { sx = (Math.random() - 0.5) * st.shake * 10; sy = (Math.random() - 0.5) * st.shake * 10; }
    ctx.save(); ctx.translate(sx, sy);
    drawGround(); drawWalls(); drawBase(); drawDrops(); drawEnemies(); drawBullets(); drawPlayer(); drawFx();
    ctx.restore();
  }

  // ---------- 输入 ----------
  function canvasPoint(clientX, clientY) {
    var r = cv.getBoundingClientRect();
    return { x: (clientX - r.left) / r.width * W, y: (clientY - r.top) / r.height * H };
  }
  function applyInput() {
    // 开火与移动完全解耦（参考坦克大战：随时可开火，只受 fireCd 限制）
    var wantFire = false;
    if (pointer.active) {
      // 拖拽/触摸：按下点为锚，拖动决定朝向+移动；位移小则原地，但照样开火
      var dx = pointer.x - pointer.ax, dy = pointer.y - pointer.ay;
      var m = Math.hypot(dx, dy);
      if (m > 8) {
        S.setMove(st, dx, dy);
        S.setAim(st, Math.atan2(dy, dx));
      } else {
        S.setMove(st, 0, 0); // 原地不平移，但保留当前炮塔朝向
      }
      wantFire = true; // 按住屏幕即持续射击（内核 fireCd 控节奏），与是否移动无关
    } else if (keys.up || keys.down || keys.left || keys.right) {
      var kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      var ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      S.setMove(st, kx, ky);
      S.setAim(st, null); // 键盘：车头即炮塔
      wantFire = !!keys.fire;
    } else {
      S.setMove(st, 0, 0);
      wantFire = !!keys.fire; // 静止也能开火（修掉"只按空格不开火"的 bug）
    }
    S.setFire(st, wantFire);
  }

  cv.addEventListener('pointerdown', function (e) {
    if (!running) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    var p = canvasPoint(e.clientX, e.clientY);
    pointer.active = true; pointer.ax = p.x; pointer.ay = p.y; pointer.x = p.x; pointer.y = p.y;
  });
  cv.addEventListener('pointermove', function (e) {
    if (!pointer.active) return;
    var p = canvasPoint(e.clientX, e.clientY);
    pointer.x = p.x; pointer.y = p.y;
  });
  function endPointer(e) {
    if (!pointer.active) return;
    pointer.active = false;
    try { cv.releasePointerCapture(e.pointerId); } catch (err) {}
  }
  cv.addEventListener('pointerup', endPointer);
  cv.addEventListener('pointercancel', endPointer);
  window.addEventListener('pointerup', endPointer);

  // 触摸兜底：部分 WebView touch 不派发 pointer 事件，显式补一套
  function touchPoint(t) { return canvasPoint(t.clientX, t.clientY); }
  cv.addEventListener('touchstart', function (e) {
    if (!running || !e.touches.length) return;
    e.preventDefault();
    var p = touchPoint(e.touches[0]);
    pointer.active = true; pointer.ax = p.x; pointer.ay = p.y; pointer.x = p.x; pointer.y = p.y;
  }, { passive: false });
  cv.addEventListener('touchmove', function (e) {
    if (!pointer.active || !e.touches.length) return;
    e.preventDefault();
    var p = touchPoint(e.touches[0]);
    pointer.x = p.x; pointer.y = p.y;
  }, { passive: false });
  function endTouch(e) { if (pointer.active) { e.preventDefault(); pointer.active = false; } }
  cv.addEventListener('touchend', endTouch, { passive: false });
  cv.addEventListener('touchcancel', endTouch, { passive: false });

  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') keys.up = true;
    else if (k === 'arrowdown' || k === 's') keys.down = true;
    else if (k === 'arrowleft' || k === 'a') keys.left = true;
    else if (k === 'arrowright' || k === 'd') keys.right = true;
    else if (k === ' ' || k === 'j' || k === 'k') keys.fire = true;
    else return;
    e.preventDefault();
  });
  window.addEventListener('keyup', function (e) {
    var k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') keys.up = false;
    else if (k === 'arrowdown' || k === 's') keys.down = false;
    else if (k === 'arrowleft' || k === 'a') keys.left = false;
    else if (k === 'arrowright' || k === 'd') keys.right = false;
    else if (k === ' ' || k === 'j' || k === 'k') keys.fire = false;
  });

  // ---------- 主循环 ----------
  function loop(now) {
    if (!running) return;
    var dt = lastT ? (now - lastT) : 16;
    lastT = now;
    applyInput();
    S.update(st, dt);
    // 事件检测（图鉴 / 解锁 / 基地告急）
    handleEvents();
    render();
    updateHUD();
    if (st.phase === 'over') { finish(); return; }
    raf = requestAnimationFrame(loop);
  }

  var seenKills = 0, warnedBreach = false;
  function handleEvents() {
    if (st.kills > seenKills) seenKills = st.kills;
    if (st.base.hp <= 24 && !warnedBreach) { warnedBreach = true; toast(t('toastBreach'), 1400); el.hurtVig.classList.add('on'); setTimeout(function () { el.hurtVig.classList.remove('on'); }, 400); }
    if (st.base.hp > 30 && warnedBreach) warnedBreach = false;
  }

  function finish() {
    running = false;
    cancelAnimationFrame(raf);
    var isBest = st.score > save.best;
    if (isBest) save.best = st.score;
    if (st.wave > save.bestWave) save.bestWave = st.wave;
    save.totalKills = st.totalKills;
    // 图鉴：合并本局击毁的类型到已收录
    var newLog = null;
    ['scout', 'gunner', 'heavy'].forEach(function (ty) {
      if (st.killsByType[ty] > 0 && !save.codex[ty]) { save.codex[ty] = 1; newLog = ty; }
    });
    // 皮肤解锁：按累计击杀
    var newSkins = [];
    var prevSkinCount = 0;
    S.SKIN_UNLOCKS.forEach(function (need, idx) { if (save.totalKills - st.kills >= need) prevSkinCount = idx + 1; });
    S.SKIN_UNLOCKS.forEach(function (need, idx) {
      if (save.totalKills >= need && idx + 1 > prevSkinCount && need > 0) newSkins.push(DICT[i18n.lang].skinNames[idx]);
    });
    persist();
    if (newLog) toast(t('toastLock') + t(newLog), 2000);
    el.rScore.textContent = st.score;
    el.rWave.textContent = st.wave;
    el.rKills.textContent = st.kills;
    el.rCombo.textContent = '×' + Math.max(1, st.bestCombo);
    el.rBest.textContent = isBest ? t('newBest') : (t('best') + ' ' + save.best);
    setOverlay('over');
    if (newSkins.length && newSkins[0]) toast(t('toastSkin') + newSkins[0], 2400);
  }

  function beginGame(seed) {
    st = S.create(seed || (Date.now() & 0xffffff));
    st.totalKills = save.totalKills;
    st.player.skin = save.skin;
    seenKills = 0; warnedBreach = false;
    S.start(st);
    setOverlay(null);
    fit();
    running = true; lastT = 0;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  // ---------- 图鉴 / 皮肤 ----------
  function buildBook() {
    el.bookList.innerHTML = '';
    var order = ['scout', 'gunner', 'heavy'];
    order.forEach(function (ty) {
      var info = S.ETYPES[ty];
      // 局内合并：本局刚击毁的类型也要立即显示为已收录（476 同款教训）
      var cnt = save.codex[ty] || 0;
      var live = st.killsByType && st.killsByType[ty] > 0;
      var row = document.createElement('div');
      row.className = 'book-row' + ((cnt > 0 || live) ? '' : ' locked');
      row.innerHTML = '<span class="badge" style="background:' + info.color + '"></span>' +
        '<span class="nm">' + ((cnt > 0 || live) ? t(ty) : '???') + '</span>' +
        '<span class="ct">' + cnt + '</span>';
      el.bookList.appendChild(row);
    });
    el.skinList.innerHTML = '';
    S.SKIN_UNLOCKS.forEach(function (need, idx) {
      var unlocked = save.totalKills >= need;
      var d = document.createElement('div');
      d.className = 'skin' + (unlocked ? '' : ' locked') + (save.skin === idx ? ' sel' : '');
      d.title = DICT[i18n.lang].skinNames[idx];
      var c = document.createElement('canvas'); c.width = 40; c.height = 40;
      var cx = c.getContext('2d');
      var sk = SKINS[idx];
      cx.fillStyle = sk.body; cx.fillRect(8, 8, 24, 24);
      cx.fillStyle = sk.dark; cx.fillRect(6, 10, 4, 20); cx.fillRect(30, 10, 4, 20);
      cx.fillStyle = sk.light; cx.fillRect(8, 8, 24, 4);
      d.appendChild(c);
      if (!unlocked) { var lk = document.createElement('span'); lk.className = 'lk'; lk.textContent = DICT[i18n.lang].lockedAt.replace('{n}', need); d.appendChild(lk); }
      else d.addEventListener('click', function () { save.skin = idx; persist(); buildBook(); });
      el.skinList.appendChild(d);
    });
  }

  // ---------- 按钮 ----------
  el.btnStart.addEventListener('click', function () { beginGame(); });
  el.btnAgain.addEventListener('click', function () { beginGame(); });
  el.btnHome.addEventListener('click', function () { running = false; cancelAnimationFrame(raf); setOverlay('start'); });
  el.btnBook.addEventListener('click', function () { buildBook(); setOverlay('book'); });
  el.btnBookClose.addEventListener('click', function () { setOverlay(running ? null : 'start'); });
  el.btnBookDone.addEventListener('click', function () { setOverlay(running ? null : 'start'); });
  el.btnMute.addEventListener('click', function () {
    save.muted = !save.muted; persist();
    if (window.BGM) BGM.setMuted(save.muted);
    el.btnMute.textContent = save.muted ? '🔇' : '♪';
  });

  if (window.BGM) BGM.setMuted(save.muted);
  el.btnMute.textContent = save.muted ? '🔇' : '♪';
  el.best.textContent = save.best;

  // ---------- i18n 挂载 ----------
  if (i18n) {
    i18n.mount(function () { updateHUD(); });
  }
  // 静态兜底刷新（无共享库时）
  function applyStaticI18n() {
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-i18n');
      if (t(key) !== undefined && t(key) !== key) nodes[i].textContent = t(key);
    }
  }
  if (!i18n) applyStaticI18n();

  window.addEventListener('resize', fit);
  fit();
  setOverlay('start');
  render();

  // ---------- auto 截图模式 ----------
  var auto = false;
  try { auto = new URLSearchParams(location.search).get('auto') === '1'; } catch (e) {}
  if (auto) {
    document.documentElement.classList.add('autoshot');
    beginGame(20261216);
    running = false; cancelAnimationFrame(raf); // 冻结 rAF，避免预推进画面持续变化
    // 预推进：瞄准敌军开火，制造非空战场（含子弹/敌军/击毁特效）
    for (var i = 0; i < 120 * 9; i++) {
      var p = st.player;
      if (st.enemies.length) {
        var e = st.enemies[0];
        S.setAim(st, Math.atan2(e.y - p.y, e.x - p.x));
        S.setMove(st, 0, 0);
        S.setFire(st, true);
      }
      S.step(st);
      if (st.phase === 'over') break;
    }
    S.setFire(st, false);
    render(); updateHUD();
  }

  // ---------- 测试钩子 ----------
  window.__IRON = {
    start: function (seed) { beginGame(seed || 1); },
    state: function () { return st; },
    step: function (n) { for (var i = 0; i < (n || 1); i++) S.step(st); render(); updateHUD(); },
    setMove: function (x, y) { S.setMove(st, x, y); },
    setAim: function (a) { S.setAim(st, a); },
    setFire: function (o) { S.setFire(st, o); },
    getSave: function () { return JSON.parse(JSON.stringify(save)); },
    render: render,
    phase: function () { return st.phase; }
  };
})();
