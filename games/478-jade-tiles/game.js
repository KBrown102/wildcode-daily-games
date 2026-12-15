/* 478 玉牌 · Jade Tiles — 界面 / 输入 / 渲染 / 存档（内核见 sim.js） */
(function () {
  'use strict';
  var S = window.JadeSim;
  var $ = function (id) { return document.getElementById(id); };
  var board = $('board'), stage = $('stage');

  var DICT = {
    zh: {
      title: '玉牌', brand: '玉牌', eyebrowStart: '麻将纸牌 · 清案',
      lead: '一副玉牌摊在案上。你要做的只有一件事：把它们成对请走。',
      rule1: '可点：顶层或侧边空着', rule2: '不可点：被压住或两边夹死', rule3: '同面两张通透牌 → 成对消去',
      intro: '点两张相同的「通透牌」即可成对消去——上面没有压牌，左右至少一侧无遮挡。',
      start: '开局', startHint: '鼠标 / 触摸均可',
      score: '得分', best: '最佳', time: '用时', combo: '连击', hint: '提示', shuffle: '重排', restart: '重来',
      levels: '牌谱', levelsTitle: '牌谱 · 选局', levelsIntro: '清空一局即翻开下一局；用时越短，星越多。',
      locked: '未解锁', levelN: '第 {n} 局', tilesN: '{n} 张', left: '余牌',
      tip: '先拆松动的顶层牌，才能腾出被压住的牌。连消不断，倍率越高。',
      toastBlocked: '这张牌还被压着', toastNoHint: '锦囊用尽 · 连击 5 次可再攒', toastNoShuffle: '重排用尽 · 连击 5 次可再攒',
      toastShuffled: '牌面已重排', toastAutoShuffle: '无牌可消 · 自动重排',
      toastGiftHint: '连击锦囊 +1 提示', toastGiftShuffle: '连击锦囊 +1 重排', toastSweep: '余牌无解 · 归匣收官',
      toastHintOn: '已点亮一对', eyebrowResult: '牌局已清', cleared: '清台', bestCombo: '最高连击', par: '三星线',
      next: '下一局', again: '再来一次', newBest: '新纪录',
      note3: '干净利落，这一局像一阵穿堂风。', note2: '稳稳拆完，再快一点就是三星。', note1: '慢工也出细活——牌都清完了，下一局再来追星。',
      close: '关闭', mute: '静音', unmute: '取消静音', board: '玉牌牌桌', levelChip: '第 {n} 局 · {t} 张'
    },
    en: {
      title: 'Jade Tiles', brand: 'JADE TILES', eyebrowStart: 'MAHJONG SOLITAIRE',
      lead: 'A spread of jade tiles lies on the table. One thing to do: send them away in pairs.',
      rule1: 'Open: on top, or one side clear', rule2: 'Blocked: covered or pinched', rule3: 'Same face + both open → clear',
      intro: 'Tap two identical "open" tiles to clear them — nothing resting on top, and at least one side uncovered.',
      start: 'Deal', startHint: 'Mouse / touch',
      score: 'SCORE', best: 'BEST', time: 'TIME', combo: 'COMBO', hint: 'Hint', shuffle: 'Reshuffle', restart: 'Restart',
      levels: 'Scrolls', levelsTitle: 'Scrolls', levelsIntro: 'Clear a table to open the next; faster clear earns more stars.',
      locked: 'Locked', levelN: 'Table {n}', tilesN: '{n} tiles', left: 'LEFT',
      tip: 'Peel the loose top tiles first to free the ones beneath. Keep the streak alive for a higher multiplier.',
      toastBlocked: 'That tile is still covered', toastNoHint: 'Out of hints · a 5-streak earns another', toastNoShuffle: 'Out of reshuffles · a 5-streak earns another',
      toastShuffled: 'Faces reshuffled', toastAutoShuffle: 'No moves left · auto reshuffle',
      toastGiftHint: 'Streak gift: +1 hint', toastGiftShuffle: 'Streak gift: +1 reshuffle', toastSweep: 'Dead layout · tiles swept to finish',
      toastHintOn: 'Pair highlighted', eyebrowResult: 'TABLE CLEARED', cleared: 'Table cleared', bestCombo: 'BEST STREAK', par: '3★ PAR',
      next: 'Next table', again: 'Play again', newBest: 'New best',
      note3: 'Clean and brisk — this table fell like a breeze.', note2: 'Cleared steady. A little faster and that is three stars.', note1: 'Slow and sure still clears the table — chase the stars next round.',
      close: 'Close', mute: 'Mute', unmute: 'Unmute', board: 'Jade tile table', levelChip: 'Table {n} · {t} tiles'
    },
    es: {
      title: 'Fichas de Jade', brand: 'FICHAS DE JADE', eyebrowStart: 'SOLITARIO DE MAHJONG',
      lead: 'Una mesa cubierta de fichas de jade. Solo hay que hacer una cosa: despedirlas por parejas.',
      rule1: 'Libre: arriba o un lado despejado', rule2: 'Bloqueada: tapada o pinzada', rule3: 'Misma cara + ambas libres → fuera',
      intro: 'Toca dos fichas iguales «abiertas» para quitarlas: sin nada encima y con al menos un lado libre.',
      start: 'Repartir', startHint: 'Ratón / táctil',
      score: 'PUNTOS', best: 'RÉCORD', time: 'TIEMPO', combo: 'RACHA', hint: 'Pista', shuffle: 'Barajar', restart: 'Reiniciar',
      levels: 'Colección', levelsTitle: 'Colección de mesas', levelsIntro: 'Despeja una mesa para abrir la siguiente; cuanto más rápido, más estrellas.',
      locked: 'Bloqueada', levelN: 'Mesa {n}', tilesN: '{n} fichas', left: 'QUEDAN',
      tip: 'Retira primero las fichas sueltas de arriba para liberar las de abajo. Mantén la racha para subir el multiplicador.',
      toastBlocked: 'Esa ficha sigue tapada', toastNoHint: 'Sin pistas · una racha de 5 te da otra', toastNoShuffle: 'Sin barajadas · una racha de 5 te da otra',
      toastShuffled: 'Caras barajadas', toastAutoShuffle: 'Sin jugadas · barajado automático',
      toastGiftHint: 'Regalo de racha: +1 pista', toastGiftShuffle: 'Regalo de racha: +1 barajada', toastSweep: 'Mesa sin salida · fichas recogidas',
      toastHintOn: 'Pareja iluminada', eyebrowResult: 'MESA DESPEJADA', cleared: 'Mesa despejada', bestCombo: 'MEJOR RACHA', par: 'OBJETIVO 3★',
      next: 'Siguiente mesa', again: 'Otra vez', newBest: '¡Nuevo récord!',
      note3: 'Limpio y ágil: esta mesa cayó como una brisa.', note2: 'Despejada con pulso. Un poco más rápido y son tres estrellas.', note1: 'Con calma también se limpia la mesa: a por las estrellas.',
      close: 'Cerrar', mute: 'Silenciar', unmute: 'Activar sonido', board: 'Mesa de fichas de jade', levelChip: 'Mesa {n} · {t} fichas'
    },
    pt: {
      title: 'Pedras de Jade', brand: 'PEDRAS DE JADE', eyebrowStart: 'SOLITÁRIO DE MAHJONG',
      lead: 'Uma mesa coberta de pedras de jade. Só há uma coisa a fazer: mandá-las embora aos pares.',
      rule1: 'Livre: no topo ou um lado aberto', rule2: 'Travada: coberta ou prensada', rule3: 'Mesma face + ambas livres → some',
      intro: 'Toque em duas pedras iguais «abertas» para removê-las: nada em cima e pelo menos um lado livre.',
      start: 'Dar as cartas', startHint: 'Rato / toque',
      score: 'PONTOS', best: 'RECORDE', time: 'TEMPO', combo: 'SEQUÊNCIA', hint: 'Dica', shuffle: 'Embaralhar', restart: 'Reiniciar',
      levels: 'Coleção', levelsTitle: 'Coleção de mesas', levelsIntro: 'Limpe uma mesa para abrir a próxima; quanto mais rápido, mais estrelas.',
      locked: 'Bloqueada', levelN: 'Mesa {n}', tilesN: '{n} pedras', left: 'RESTAM',
      tip: 'Solte primeiro as pedras de cima para liberar as de baixo. Mantenha a sequência para subir o multiplicador.',
      toastBlocked: 'Essa pedra ainda está coberta', toastNoHint: 'Dicas esgotadas · sequência de 5 dá outra', toastNoShuffle: 'Embaralhadas esgotadas · sequência de 5 dá outra',
      toastShuffled: 'Faces embaralhadas', toastAutoShuffle: 'Sem jogadas · embaralhando',
      toastGiftHint: 'Bônus de sequência: +1 dica', toastGiftShuffle: 'Bônus de sequência: +1 embaralhada', toastSweep: 'Mesa travada · pedras recolhidas',
      toastHintOn: 'Par iluminado', eyebrowResult: 'MESA LIMPA', cleared: 'Mesa limpa', bestCombo: 'MELHOR SEQUÊNCIA', par: 'META 3★',
      next: 'Próxima mesa', again: 'Jogar de novo', newBest: 'Novo recorde!',
      note3: 'Limpo e ágil — esta mesa caiu como uma brisa.', note2: 'Limpa no ritmo certo. Um pouco mais rápido são três estrelas.', note1: 'Com calma também se limpa a mesa — persiga as estrelas.',
      close: 'Fechar', mute: 'Silenciar', unmute: 'Ativar som', board: 'Mesa de pedras de jade', levelChip: 'Mesa {n} · {t} pedras'
    },
    ja: {
      title: '翡翠牌', brand: '翡翠牌', eyebrowStart: '麻雀ソリティア',
      lead: '卓の上に翡翠の牌が並びました。やることはひとつ——同じ牌をペアで送り出すだけ。',
      rule1: '解放：天面、または片側が空き', rule2: '不可：上に牌がある／両側ふさがり', rule3: '同じ柄＋両方解放 → 消去',
      intro: '同じ「解放された牌」を2枚タップで消去。上に牌が乗っておらず、左右どちらかが空いている牌が対象です。',
      start: '配牌開始', startHint: 'マウス / タッチ',
      score: 'スコア', best: 'ベスト', time: '時間', combo: '連撃', hint: 'ヒント', shuffle: 'シャッフル', restart: 'やり直し',
      levels: '牌譜', levelsTitle: '牌譜 · 局を選ぶ', levelsIntro: '1局クリアで次の局が開きます。早いほど星が増えます。',
      locked: '未解放', levelN: '第{n}局', tilesN: '{n}牌', left: '残り',
      tip: '緩い上層の牌から外すと、下に挟まった牌が解放されます。連撃を切らさず倍率アップ。',
      toastBlocked: 'この牌はまだ上に牌があります', toastNoHint: 'ヒント切れ · 5連撃でもう1回', toastNoShuffle: 'シャッフル切れ · 5連撃でもう1回',
      toastShuffled: '牌柄をシャッフルしました', toastAutoShuffle: '手詰まり · 自動シャッフル',
      toastGiftHint: '連撃報酬：ヒント +1', toastGiftShuffle: '連撃報酬：シャッフル +1', toastSweep: '配置が詰み · 残り牌を回収',
      toastHintOn: 'ペアを強調表示', eyebrowResult: '卓上、片付きました', cleared: '局クリア', bestCombo: '最大連撃', par: '3★ライン',
      next: '次の局', again: 'もう一度', newBest: '新記録',
      note3: '風が吹き抜けるような手さばきでした。', note2: '落ち着いて片付けました。あと少し速ければ3★。', note1: 'ゆっくりでも全部消えれば合格。次は星を狙ってみましょう。',
      close: '閉じる', mute: 'ミュート', unmute: 'ミュート解除', board: '翡翠牌の卓', levelChip: '第{n}局 · {t}牌'
    }
  };

  var params = new URLSearchParams(location.search);
  /* 语言层：优先用共享 _lib/game-i18n.js；若它没加载到（预览面板 / 只拷走本目录时兄弟目录 _lib 不在），
     启用同接口的兜底实现——保证任何打开方式下页面文本都能切换五语。 */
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
      get lang() { return lang; },
      embedded: embedded,
      t: t,
      apply: apply,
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
            var st = document.createElement('style');
            st.id = 'game-i18n-style';
            st.textContent = '.game-lang-select{font:inherit;font-size:12px;font-weight:700;color:inherit;background:rgba(255,255,255,.08);border:1px solid currentColor;border-radius:9px;padding:5px 7px;max-width:112px;opacity:.75}.game-lang-select:hover,.game-lang-select:focus{opacity:1}.game-lang-select option{color:#10262b;background:#f7faf0}';
            document.head.appendChild(st);
          }
          selector = document.createElement('select');
          selector.className = 'game-lang-select';
          selector.setAttribute('aria-label', 'Language / 语言');
          selector.title = 'Language / 语言';
          LANGS.forEach(function (code) {
            var op = document.createElement('option');
            op.value = code; op.textContent = NAMES[code];
            selector.appendChild(op);
          });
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

  var SAVE_KEY = 'jade_tiles_v1';
  function blankSave() { return { unlocked: 1, stars: {}, best: {}, muted: false, totalScore: 0, cleared: 0 }; }
  var save = blankSave();
  try {
    var raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && typeof raw === 'object') save = Object.assign(blankSave(), raw, { stars: Object.assign({}, raw.stars || {}), best: Object.assign({}, raw.best || {}) });
  } catch (_) {}
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {} }

  var META = S.levelMeta();
  var state = null, els = [], centers = [], autoMode = false, lastTs = 0, acc = 0;
  var hudCache = {}, lastBar = '', toastTimer = 0;

  /* ---------------- 音效（五声音阶；无手势时不创建 AudioContext） ---------------- */
  var ac = null;
  var PENTA = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
  function tone(freq, dur, type, gain, delay) {
    if (save.muted) return;
    try {
      if (!navigator.userActivation || !navigator.userActivation.hasBeenActive) return;
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      var t0 = ac.currentTime + (delay || 0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.06, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 0.2));
      o.connect(g); g.connect(ac.destination);
      o.start(t0); o.stop(t0 + (dur || 0.2) + 0.04);
    } catch (_) {}
  }
  function sfx(kind, n) {
    var i;
    if (kind === 'select') tone(PENTA[2], 0.08, 'triangle', 0.045);
    else if (kind === 'deselect') tone(PENTA[0], 0.07, 'sine', 0.03);
    else if (kind === 'blocked') tone(150, 0.09, 'sine', 0.045);
    else if (kind === 'mismatch') tone(196, 0.13, 'triangle', 0.04);
    else if (kind === 'match') {
      tone(PENTA[Math.min(PENTA.length - 1, ((n || 1) - 1) % PENTA.length)], 0.16, 'triangle', 0.07);
      if ((n || 1) >= 2) tone(PENTA[Math.min(PENTA.length - 1, ((n || 1) - 1) % PENTA.length) + 1] || 1046.5, 0.12, 'sine', 0.035, 0.05);
    } else if (kind === 'gift') { tone(PENTA[4], 0.12, 'sine', 0.06); tone(PENTA[6], 0.16, 'sine', 0.06, 0.08); }
    else if (kind === 'hint') { tone(PENTA[3], 0.14, 'sine', 0.05); tone(PENTA[5] || 784, 0.18, 'sine', 0.045, 0.09); }
    else if (kind === 'shuffle') { for (i = 0; i < 4; i++) tone(PENTA[5 - i] || 600, 0.07, 'triangle', 0.035, i * 0.045); }
    else if (kind === 'clear') { [0, 2, 4, 5, 7].forEach(function (k, j) { tone(PENTA[k], 0.28, 'triangle', 0.07, j * 0.09); }); }
  }

  /* ---------------- 牌面绘制（内联 SVG，程序化） ---------------- */
  var CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  var SERIF = "'Kaiti SC','STKaiti','KaiTi','Noto Serif CJK SC','Songti SC','SimSun',serif";
  var C_INK = '#223e39', C_BLUE = '#2a5b8e', C_GREEN = '#2b7a5e', C_RED = '#b8402e', C_GOLD = '#a8792a';
  var K = 100 / 2.4;
  var PIPS = {
    1: [[1.2, 1.2]],
    2: [[1.2, 0.72], [1.2, 1.68]],
    3: [[0.55, 0.55], [1.2, 1.2], [1.85, 1.85]],
    4: [[0.68, 0.68], [1.72, 0.68], [0.68, 1.72], [1.72, 1.72]],
    5: [[0.6, 0.6], [1.8, 0.6], [1.2, 1.2], [0.6, 1.8], [1.8, 1.8]],
    6: [[0.68, 0.5], [1.72, 0.5], [0.68, 1.2], [1.72, 1.2], [0.68, 1.9], [1.72, 1.9]],
    7: [[0.5, 0.42], [1.2, 0.62], [1.9, 0.42], [0.68, 1.36], [1.72, 1.36], [0.68, 1.98], [1.72, 1.98]],
    8: [[0.68, 0.34], [1.72, 0.34], [0.68, 0.94], [1.72, 0.94], [0.68, 1.54], [1.72, 1.54], [0.68, 2.14], [1.72, 2.14]],
    9: [[0.5, 0.5], [1.2, 0.5], [1.9, 0.5], [0.5, 1.2], [1.2, 1.2], [1.9, 1.2], [0.5, 1.9], [1.2, 1.9], [1.9, 1.9]]
  };
  function dotsFace(n) {
    if (n === 1) return '<circle cx="50" cy="50" r="21" fill="' + C_BLUE + '"/><circle cx="50" cy="50" r="12" fill="#f7efdc"/><circle cx="50" cy="50" r="5" fill="' + C_BLUE + '"/>';
    var r = n <= 3 ? 11.5 : 10.2, s = '';
    PIPS[n].forEach(function (p) {
      var x = (p[0] * K).toFixed(1), y = (p[1] * K).toFixed(1);
      s += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + C_BLUE + '"/><circle cx="' + x + '" cy="' + y + '" r="' + (r * 0.42).toFixed(1) + '" fill="#fbf6e7" opacity=".82"/>';
    });
    return s;
  }
  function barsFace(n) {
    if (n === 1) return '<rect x="41" y="24" width="18" height="54" rx="9" fill="' + C_GREEN + '"/><circle cx="50" cy="17" r="6.5" fill="' + C_RED + '"/><rect x="44" y="40" width="12" height="4" rx="2" fill="#fbf6e7" opacity=".55"/>';
    var w = n <= 3 ? 12 : 9.5, h = n <= 3 ? 22 : 17, s = '';
    PIPS[n].forEach(function (p) {
      var cx = p[0] * K, cy = p[1] * K;
      s += '<rect x="' + (cx - w / 2).toFixed(1) + '" y="' + (cy - h / 2).toFixed(1) + '" width="' + w + '" height="' + h + '" rx="' + (w / 2) + '" fill="' + C_GREEN + '"/><rect x="' + (cx - w / 4).toFixed(1) + '" y="' + (cy - h / 2 + 2).toFixed(1) + '" width="' + (w / 2).toFixed(1) + '" height="' + (h * 0.3).toFixed(1) + '" rx="2" fill="#ffffff" opacity=".3"/>';
    });
    return s;
  }
  function glyph(ch, color, size) {
    return '<text x="50" y="' + (size > 48 ? 73 : 71) + '" text-anchor="middle" font-family="' + SERIF + '" font-size="' + size + '" font-weight="700" fill="' + color + '">' + ch + '</text>';
  }
  var faceCache = {};
  function faceSVG(face) {
    if (faceCache[face]) return faceCache[face];
    var inner = '', s = String(face);
    if (s.indexOf('wan') === 0) {
      var n = +s.slice(3);
      inner = '<text x="50" y="47" text-anchor="middle" font-family="' + SERIF + '" font-size="40" font-weight="700" fill="' + C_INK + '">' + CN[n] + '</text>'
        + '<text x="50" y="87" text-anchor="middle" font-family="' + SERIF + '" font-size="36" font-weight="700" fill="' + C_RED + '">萬</text>';
    } else if (s.indexOf('tong') === 0) inner = dotsFace(+s.slice(4));
    else if (s.indexOf('tiao') === 0) inner = barsFace(+s.slice(4));
    else if (s === 'east') inner = glyph('東', C_BLUE, 52);
    else if (s === 'south') inner = glyph('南', C_BLUE, 52);
    else if (s === 'west') inner = glyph('西', C_BLUE, 52);
    else if (s === 'north') inner = glyph('北', C_BLUE, 52);
    else if (s === 'zhong') inner = glyph('中', C_RED, 54);
    else if (s === 'fa') inner = glyph('發', C_GREEN, 52);
    else if (s === 'bai') inner = '<rect x="21" y="21" width="58" height="58" rx="8" fill="none" stroke="' + C_BLUE + '" stroke-width="5"/><rect x="33" y="33" width="34" height="34" rx="4" fill="none" stroke="' + C_BLUE + '" stroke-width="2.5" opacity=".55"/>';
    else if (s === 'spring') inner = glyph('春', C_GREEN, 50);
    else if (s === 'summer') inner = glyph('夏', C_RED, 50);
    else if (s === 'autumn') inner = glyph('秋', C_GOLD, 50);
    else if (s === 'winter') inner = glyph('冬', C_BLUE, 50);
    else inner = glyph('?', C_INK, 44);
    var svg = '<svg class="face" viewBox="0 0 100 100" aria-hidden="true" focusable="false">' + inner + '</svg>';
    faceCache[face] = svg;
    return svg;
  }

  /* ---------------- 工具 ---------------- */
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function setText(id, v) {
    v = String(v);
    if (hudCache[id] === v) return;
    hudCache[id] = v;
    var el = $(id);
    if (el) el.textContent = v;
  }
  function toast(msg) {
    var el = $('toast'); if (!el) return;
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1500);
  }
  function flashBad(el) {
    if (!el) return;
    el.classList.remove('bad');
    void el.offsetWidth;
    el.classList.add('bad');
    setTimeout(function () { el.classList.remove('bad'); }, 330);
  }

  /* ---------------- 牌桌布局 ---------------- */
  function layoutBoard() {
    if (!state) return;
    var bw = board.clientWidth, bh = board.clientHeight;
    if (bw < 10 || bh < 10) return;
    var slots = state.slots, minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, maxZ = 0, i;
    for (i = 0; i < slots.length; i++) {
      var s = slots[i];
      if (s.x < minX) minX = s.x; if (s.x + 2 > maxX) maxX = s.x + 2;
      if (s.y < minY) minY = s.y; if (s.y + 2 > maxY) maxY = s.y + 2;
      if (s.z > maxZ) maxZ = s.z;
    }
    var lift = 0.34, pad = Math.max(6, Math.min(bw, bh) * 0.03);
    var spanX = (maxX - minX) + maxZ * lift, spanY = (maxY - minY) + maxZ * lift;
    var u = Math.min((bw - pad * 2) / spanX, (bh - pad * 2 - 8) / spanY);
    u = Math.max(6, Math.min(42, u));
    var ox = (bw - spanX * u) / 2, oy = (bh - spanY * u) / 2 + maxZ * lift * u + 4;
    board.style.setProperty('--u', u.toFixed(2) + 'px');
    var tw = u * 2;
    for (i = 0; i < els.length; i++) {
      var sl = slots[i], el = els[i];
      if (!el) continue;
      var x = ox + (sl.x - minX + sl.z * lift) * u;
      var y = oy + (sl.y - minY - sl.z * lift) * u;
      el.style.left = x.toFixed(1) + 'px';
      el.style.top = y.toFixed(1) + 'px';
      el.style.width = tw.toFixed(1) + 'px';
      el.style.height = tw.toFixed(1) + 'px';
      el.style.zIndex = String(10 + sl.z * 1000 + Math.round(sl.y - minY) * 4);
      centers[i] = { x: x + tw / 2, y: y + tw / 2 };
    }
  }

  function scheduleHide(el) {
    setTimeout(function () {
      if (el && el.classList.contains('gone')) el.style.visibility = 'hidden';
    }, 320);
  }

  function syncBoard() {
    if (!state) return;
    var free = S.freeOf(state);
    for (var i = 0; i < els.length; i++) {
      var el = els[i], tile = state.tiles[i];
      if (!el) continue;
      el.classList.toggle('free', tile.alive && free[i]);
      el.classList.toggle('sel', state.selected === i);
      el.classList.toggle('hint', !!state.hint && (state.hint[0] === i || state.hint[1] === i));
      if (!tile.alive && !el.classList.contains('gone')) {
        el.classList.add('gone');
        el.classList.remove('free', 'sel', 'hint');
        scheduleHide(el);
      }
    }
  }

  function refreshFaces() {
    if (!state) return;
    for (var i = 0; i < els.length; i++) {
      if (state.tiles[i].alive && els[i]) els[i].innerHTML = faceSVG(state.tiles[i].face);
    }
  }

  function buildBoard() {
    board.innerHTML = '';
    els = []; centers = [];
    if (!state) return;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < state.tiles.length; i++) {
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'tile';
      el.setAttribute('data-i', String(i));
      el.setAttribute('data-face', state.tiles[i].face);
      el.innerHTML = faceSVG(state.tiles[i].face);
      frag.appendChild(el);
      els.push(el);
    }
    board.appendChild(frag);
    layoutBoard();
    syncBoard();
  }

  function floatText(cx, cy, text, cls) {
    if (!(cx >= 0)) return;
    var el = document.createElement('div');
    el.className = 'float' + (cls ? ' ' + cls : '');
    el.textContent = text;
    el.style.left = cx.toFixed(1) + 'px';
    el.style.top = cy.toFixed(1) + 'px';
    board.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1000);
  }
  function burst(cx, cy) {
    if (!(cx >= 0)) return;
    for (var k = 0; k < 6; k++) {
      var sp = document.createElement('i');
      sp.className = 'sp';
      var ang = Math.random() * Math.PI * 2, dist = 18 + Math.random() * 34;
      sp.style.left = cx.toFixed(1) + 'px';
      sp.style.top = cy.toFixed(1) + 'px';
      sp.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      sp.style.setProperty('--dy', (Math.sin(ang) * dist - 10).toFixed(1) + 'px');
      board.appendChild(sp);
      (function (node) { setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 660); })(sp);
    }
  }

  /* ---------------- HUD ---------------- */
  function updateHUD() {
    if (!state) return;
    var lv = state.levelIndex, m = META[lv];
    setText('levelChip', t('levelChip').replace('{n}', lv + 1).replace('{t}', m.tiles));
    setText('score', state.score);
    setText('best', Math.max((save.best && save.best[lv]) || 0, state.score));
    setText('time', fmtTime(state.elapsed));
    var mult = S.comboMult(state.combo);
    setText('combo', '×' + (Math.round(mult * 100) / 100));
    $('combo').classList.toggle('hot', state.combo >= 2);
    setText('leftN', state.aliveCount);
    var w = (state.total ? (state.aliveCount / state.total * 100) : 0).toFixed(1) + '%';
    if (w !== lastBar) { lastBar = w; $('leftBar').style.width = w; }
    setText('hintN', state.hints); setText('shuffleN', state.shuffles);
    $('btnHint').classList.toggle('off', state.hints <= 0);
    $('btnShuffle').classList.toggle('off', state.shuffles <= 0);
  }

  /* ---------------- 流程 ---------------- */
  function hideOverlays() { $('ovStart').hidden = true; $('ovResult').hidden = true; $('ovLevels').hidden = true; }

  function startLevel(lv, seed) {
    lv = Math.max(0, Math.min(META.length - 1, lv | 0));
    if (seed == null) seed = (((Date.now() & 0x7fffffff) ^ ((lv + 1) * 2654435761)) >>> 0) || 1;
    state = S.createGame(lv, seed);
    state.clearedShown = false; state.clearedSaved = false; state.newBest = false;
    hideOverlays();
    acc = 0;
    buildBoard();
    updateHUD();
  }

  function onCleared(r) {
    if (!state || state.clearedSaved) return;
    state.clearedSaved = true;
    var lv = state.levelIndex, prev = (save.best && save.best[lv]) || 0;
    state.newBest = state.score > prev;
    save.stars[lv] = Math.max(save.stars[lv] || 0, r.stars || state.stars || 1);
    save.best[lv] = Math.max(prev, state.score);
    save.totalScore = (save.totalScore || 0) + state.score;
    save.cleared = (save.cleared || 0) + 1;
    save.unlocked = Math.max(save.unlocked || 1, Math.min(META.length, lv + 2));
    persist();
    var lvNow = lv;
    setTimeout(function () {
      if (!state || state.levelIndex !== lvNow || state.phase !== 'cleared' || state.clearedShown || autoMode) return;
      if (!$('ovStart').hidden || !$('ovLevels').hidden) return;
      showResult();
    }, 950);
  }

  function showResult() {
    if (!state) return;
    state.clearedShown = true;
    var lv = state.levelIndex, m = META[lv], stars = $('resStars').children, i;
    setText('resScore', state.score);
    setText('resTime', fmtTime(state.elapsed));
    setText('resCombo', state.maxCombo);
    setText('resPar', fmtTime(m.par));
    for (i = 0; i < 3; i++) stars[i].classList.toggle('on', i < state.stars);
    var note = t(state.stars === 3 ? 'note3' : state.stars === 2 ? 'note2' : 'note1');
    if (state.newBest) note = t('newBest') + ' · ' + note;
    setText('resNote', note);
    $('btnNext').hidden = lv >= META.length - 1;
    $('ovResult').hidden = false;
  }

  function handleTap(i) {
    if (!state || state.phase !== 'playing' || autoMode) return;
    var r = S.attempt(state, i);
    if (!r || r.type === 'ignore') return;
    if (r.type === 'select') sfx('select');
    else if (r.type === 'deselect') sfx('deselect');
    else if (r.type === 'blocked') { sfx('blocked'); flashBad(els[i]); toast(t('toastBlocked')); }
    else if (r.type === 'mismatch') { sfx('mismatch'); flashBad(els[r.a]); flashBad(els[r.b]); }
    else if (r.type === 'match') {
      sfx('match', r.combo);
      var ca = centers[r.a], cb = centers[r.b];
      if (ca) burst(ca.x, ca.y);
      if (cb) burst(cb.x, cb.y);
      var txt = '+' + r.gained;
      if (r.bonus > 0) txt += ' +' + r.bonus;
      floatText(cb ? cb.x : -1, cb ? cb.y - 6 : -1, txt, r.combo >= 3 ? 'big' : '');
      if (r.combo >= 2 && ca) floatText(ca.x, ca.y - 26, '×' + Math.round(r.mult * 100) / 100 + ' · ' + t('combo') + ' ' + r.combo, 'small');
      if (r.gift) { sfx('gift'); toast(t(r.gift === 'hint' ? 'toastGiftHint' : 'toastGiftShuffle')); }
      if (r.autoShuffle) { sfx('shuffle'); toast(t('toastAutoShuffle')); refreshFaces(); }
      if (r.swept) toast(t('toastSweep'));
      if (r.cleared) { sfx('clear'); onCleared(r); }
    }
    syncBoard();
    updateHUD();
  }

  function doHint() {
    if (!state || state.phase !== 'playing' || autoMode) return;
    var r = S.hint(state);
    if (!r || r.type === 'ignore') return;
    if (r.type === 'hint') { sfx('hint'); toast(t('toastHintOn')); }
    else if (r.type === 'noHint') { sfx('blocked'); toast(t('toastNoHint')); }
    else if (r.type === 'reshuffled') { sfx('shuffle'); toast(t('toastAutoShuffle')); refreshFaces(); }
    else if (r.type === 'sweep') { sfx('clear'); toast(t('toastSweep')); if (r.cleared) onCleared(r); }
    syncBoard(); updateHUD();
  }

  function doShuffle() {
    if (!state || state.phase !== 'playing' || autoMode) return;
    var r = S.shuffle(state);
    if (!r || r.type === 'ignore') return;
    if (r.type === 'noShuffle') { sfx('blocked'); toast(t('toastNoShuffle')); return; }
    sfx('shuffle');
    refreshFaces();
    toast(t('toastShuffled'));
    syncBoard(); updateHUD();
  }

  /* ---------------- 牌谱（选局） ---------------- */
  function drawSilhouette(cv, lvIdx, unlocked) {
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, i;
    g.clearRect(0, 0, W, H);
    var slots = S.slotsOf(S.LEVELS[lvIdx]).slice();
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, maxZ = 0;
    for (i = 0; i < slots.length; i++) {
      var s = slots[i];
      if (s.x < minX) minX = s.x; if (s.x + 2 > maxX) maxX = s.x + 2;
      if (s.y < minY) minY = s.y; if (s.y + 2 > maxY) maxY = s.y + 2;
      if (s.z > maxZ) maxZ = s.z;
    }
    var lift = 0.3, pad = 7;
    var spanX = (maxX - minX) + maxZ * lift, spanY = (maxY - minY) + maxZ * lift;
    var u = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
    var ox = (W - spanX * u) / 2, oy = (H - spanY * u) / 2 + maxZ * lift * u;
    slots.sort(function (a, b) { return (a.z - b.z) || (a.y - b.y) || (a.x - b.x); });
    var cols = ['rgba(47,125,104,.75)', 'rgba(143,224,194,.82)', 'rgba(243,232,206,.9)', 'rgba(255,224,150,.96)'];
    for (i = 0; i < slots.length; i++) {
      var sl = slots[i];
      var x = ox + (sl.x - minX + sl.z * lift) * u, y = oy + (sl.y - minY - sl.z * lift) * u;
      g.fillStyle = unlocked ? cols[Math.min(3, sl.z)] : 'rgba(233,226,207,.2)';
      g.beginPath();
      g.roundRect(x, y, Math.max(1.5, u * 2 - 1), Math.max(1.5, u * 2 - 1), Math.max(1, u * 0.35));
      g.fill();
    }
  }

  function renderLevels() {
    var list = $('levelList'); if (!list) return;
    list.innerHTML = '';
    META.forEach(function (m, i) {
      var unlocked = i < (save.unlocked || 1);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lv' + (unlocked ? '' : ' locked') + (state && state.levelIndex === i && unlocked ? ' cur' : '');
      btn.disabled = !unlocked;
      btn.setAttribute('data-lv', String(i));
      var cv = document.createElement('canvas'); cv.width = 132; cv.height = 60;
      drawSilhouette(cv, i, unlocked);
      var name = document.createElement('b'); name.textContent = t('levelN').replace('{n}', i + 1);
      var sub = document.createElement('small'); sub.textContent = unlocked ? t('tilesN').replace('{n}', m.tiles) : t('locked');
      var st = document.createElement('span'); st.className = 'st';
      var got = (save.stars && save.stars[i]) || 0;
      if (unlocked) st.innerHTML = '<i class="' + (got >= 1 ? 'on' : '') + '">★</i><i class="' + (got >= 2 ? 'on' : '') + '">★</i><i class="' + (got >= 3 ? 'on' : '') + '">★</i>';
      else st.innerHTML = '<i>✦</i>';
      btn.append(cv, name, sub, st);
      if (unlocked) btn.addEventListener('click', function () { $('ovLevels').hidden = true; startLevel(i); });
      list.appendChild(btn);
    });
  }

  function openLevels() { renderLevels(); $('ovLevels').hidden = false; }

  /* ---------------- 静音 ---------------- */
  function setMute(m) {
    save.muted = !!m; persist();
    var b = $('btnMute');
    b.textContent = save.muted ? '×' : '♪';
    b.classList.toggle('muted', save.muted);
    var key = save.muted ? 'unmute' : 'mute';
    b.setAttribute('aria-label', t(key));
    b.setAttribute('data-i18n-aria', key);
    if (window.BGM) BGM.setMuted(save.muted);
  }

  /* ---------------- 事件绑定 ---------------- */
  board.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('.tile') : null;
    if (!el) return;
    handleTap(+el.getAttribute('data-i'));
  });
  $('btnStart').addEventListener('click', function () {
    startLevel(Math.min(META.length - 1, Math.max(0, (save.unlocked || 1) - 1)));
  });
  $('btnAgain').addEventListener('click', function () { if (state) startLevel(state.levelIndex); });
  $('btnNext').addEventListener('click', function () { if (state) startLevel(Math.min(META.length - 1, state.levelIndex + 1)); });
  $('btnRestart').addEventListener('click', function () { if (state) startLevel(state.levelIndex); });
  $('btnHint').addEventListener('click', doHint);
  $('btnShuffle').addEventListener('click', doShuffle);
  $('btnMute').addEventListener('click', function () { setMute(!save.muted); });
  $('btnLevels').addEventListener('click', openLevels);
  $('btnBackLevels').addEventListener('click', function () { $('ovResult').hidden = true; openLevels(); });
  $('btnLevelsBack').addEventListener('click', function () { $('ovLevels').hidden = true; });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { $('ovLevels').hidden = true; return; }
    if (e.key === 'h' || e.key === 'H') doHint();
  });
  window.addEventListener('resize', layoutBoard);
  if (window.ResizeObserver) { try { new ResizeObserver(layoutBoard).observe(board); } catch (_) {} }

  /* ---------------- 主循环 ---------------- */
  function frame(now) {
    var dt = lastTs ? Math.min(0.05, (now - lastTs) / 1000) : 0;
    lastTs = now;
    if (state && state.phase === 'playing' && !autoMode && $('ovStart').hidden && $('ovResult').hidden && $('ovLevels').hidden) {
      acc += dt;
      while (acc >= 0.05) { S.step(state, 0.05); acc -= 0.05; }
      updateHUD();
    }
    requestAnimationFrame(frame);
  }

  function auto() {
    autoMode = true;
    document.documentElement.classList.add('autoshot');
    startLevel(4, 20261216);
    var guard = 0;
    while (state.phase === 'playing' && state.aliveCount > Math.floor(state.total * 0.58) && guard++ < 200) {
      var p = S.findPair(state, true);
      if (!p) break;
      S.attempt(state, p[0]); S.attempt(state, p[1]);
    }
    state.elapsed = 26.4;
    var q = S.findPair(state, false);
    if (q) { state.selected = q[0]; state.hint = null; }
    syncBoard(); updateHUD();
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    var previewLv = Math.min(META.length - 1, Math.max(0, (save.unlocked || 1) - 1));
    state = S.createGame(previewLv, 20478);
    buildBoard();
    setMute(save.muted);
    if (i18n) i18n.mount(function () {
      hudCache = {}; lastBar = '';
      updateHUD(); renderLevels();
      if (!state || !$('ovResult').hidden) {
        if (state) {
          var note = t(state.stars === 3 ? 'note3' : state.stars === 2 ? 'note2' : 'note1');
          if (state.newBest) note = t('newBest') + ' · ' + note;
          setText('resNote', note);
        }
      }
      $('btnMute').setAttribute('aria-label', t(save.muted ? 'unmute' : 'mute'));
    });
    updateHUD();
    window.__JADE = {
      get state() { return state; }, get save() { return save; }, sim: S, meta: META,
      start: startLevel, tap: handleTap, hint: doHint, shuffle: doShuffle,
      solveStep: function () { if (!state) return null; var p = S.findPair(state, true); if (!p) return null; handleTap(p[0]); handleTap(p[1]); return p; },
      openLevels: openLevels, showResult: showResult, auto: auto,
      step: function (sec) { if (state) S.step(state, sec); updateHUD(); }
    };
    if (params.get('auto') === '1') auto();
    requestAnimationFrame(frame);
  }

  boot();
})();
