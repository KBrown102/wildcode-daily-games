/* 476 蜂阵 · Swarm Dive — 表现层 / 输入 / 五语
   世界由 sim.js 算（固定步长 1/120s），这里只负责画、听、点。 */
(function () {
  'use strict';
  var S = window.SwarmSim, W = S.W, H = S.H;
  var cv = document.getElementById('cv'), ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  var $ = function (id) { return document.getElementById(id); };

  /* ---------------- 五语词典 ---------------- */
  var DICT = {
    zh: {
      title: '蜂阵', subtitle: '编队俯冲 · 复古街机', score: '得分', best: '最高', wave: '波次', chain: '连击', bookShort: '谱',
      eyebrow: '复古街机 · 固定编队 476',
      startBody: '按住画面拖动，飞船跟着手指走，并自动开火。<br>打穿编队，提防俯冲——先落旗蜂，记得它身边的护卫。<br>三命，电池可挡一击；看看能顶到第几波。',
      start: '投币 · 开局', startHint: '按住画面拖动即可 · 桌面也可用 ← → 移动、空格开火', hintPlay: '按住画面拖动 · 移动即开火', restart: '重开一局',
      bookEyebrow: '战地记录', bookTitle: '蜂群图鉴', bookNote: '击落一次即入谱；累计击落数会一直记着。',
      locked: '未击落', killsLabel: '击落 ×{n}',
      resultEyebrow: '本局结束', resWave: '抵达波次', resKills: '击落', resChain: '最长连击', again: '再投一枚币', viewBook: '翻看蜂群图鉴',
      resNewBest: '新纪录！', resNoBest: '最高纪录 {n}', newCodex: '新入谱：{n}',
      waveWord: '第 {n} 波', shieldBreak: '护盾挡下', shieldGain: '+护盾', clear: '清波 +{n}', pts: '+{n}',
      n_drone: '工蜂', n_soldier: '雄蜂', n_escort: '护蜂', n_flagship: '旗蜂', n_queen: '女王蜂',
      x_drone: '编队里的多数派，负责填满阵型。偶尔俯冲，很少开火。',
      x_soldier: '阵型中排的主力，俯冲更勤，边俯冲边瞄准点射。',
      x_escort: '旗蜂的左右护卫。护卫还在时击落旗蜂，分数翻倍。',
      x_flagship: '三层甲。击落时护卫剩 2 只 ×3，剩 1 只 ×2，全没 ×1。',
      x_queen: '每三波现身的蜂后，三向扇形弹；击落掉两枚护盾电池。'
    },
    en: {
      title: 'Swarm Dive', subtitle: 'FORMATION ARCADE', score: 'SCORE', best: 'BEST', wave: 'WAVE', chain: 'CHAIN', bookShort: 'DEX',
      eyebrow: 'RETRO ARCADE · FORMATION 476',
      startBody: 'Hold and drag: the ship follows your finger and fires on its own.<br>Break the formation, watch the divers — and hit the flagship while its escorts live.<br>Three lives, a battery blocks one hit. See how many waves you last.',
      start: 'INSERT COIN', startHint: 'Hold & drag the screen · Desktop: ← → move, Space fire', hintPlay: 'Hold & drag to move and fire', restart: 'Restart',
      bookEyebrow: 'FIELD NOTES', bookTitle: 'Swarm Codex', bookNote: 'One kill logs an entry; lifetime kills are kept.',
      locked: 'Not yet shot down', killsLabel: 'Kills ×{n}',
      resultEyebrow: 'GAME OVER', resWave: 'WAVE', resKills: 'KILLS', resChain: 'BEST CHAIN', again: 'Insert another coin', viewBook: 'Open the codex',
      resNewBest: 'NEW RECORD!', resNoBest: 'Best {n}', newCodex: 'New in codex: {n}',
      waveWord: 'WAVE {n}', shieldBreak: 'Shield!', shieldGain: '+shield', clear: 'WAVE CLEAR +{n}', pts: '+{n}',
      n_drone: 'Drone', n_soldier: 'Soldier', n_escort: 'Escort', n_flagship: 'Flagship', n_queen: 'Queen',
      x_drone: 'The rank and file that fills the formation. Dives now and then, rarely fires.',
      x_soldier: 'The middle rows. Dives more often and snipes while swooping.',
      x_escort: 'Guards beside the flagship. Kill the flagship while they live to multiply the score.',
      x_flagship: 'Three hit points. Escorts alive: 2 → ×3, 1 → ×2, 0 → ×1.',
      x_queen: 'Appears every third wave. Fires a three-way fan; drops two shield batteries.'
    },
    es: {
      title: 'Enjambre', subtitle: 'ARCADE DE FORMACIÓN', score: 'PUNTOS', best: 'RÉCORD', wave: 'OLEADA', chain: 'COMBO', bookShort: 'Ficha',
      eyebrow: 'ARCADE RETRO · FORMACIÓN 476',
      startBody: 'Mantén y arrastra: la nave sigue tu dedo y dispara sola.<br>Rompe la formación, ojo a las picadas y abate el estandarte con sus escoltas vivas.<br>Tres vidas, una batería aguanta un golpe. Mira cuántas oleadas duras.',
      start: 'INSERTA MONEDA', startHint: 'Mantén y arrastra la pantalla · PC: ← → mover, Espacio disparar', hintPlay: 'Mantén y arrastra para mover y disparar', restart: 'Reiniciar',
      bookEyebrow: 'NOTAS DE CAMPO', bookTitle: 'Ficha del enjambre', bookNote: 'Un derribo abre la ficha; los derribos totales se guardan.',
      locked: 'Aún sin derribar', killsLabel: 'Derribos ×{n}',
      resultEyebrow: 'FIN DE LA PARTIDA', resWave: 'OLEADAS', resKills: 'DERRIBOS', resChain: 'MEJOR COMBO', again: 'Otra moneda', viewBook: 'Ver la ficha',
      resNewBest: '¡NUEVO RÉCORD!', resNoBest: 'Récord {n}', newCodex: 'Nuevo en la ficha: {n}',
      waveWord: 'OLEADA {n}', shieldBreak: '¡Escudo!', shieldGain: '+escudo', clear: 'OLEADA LIMPIA +{n}', pts: '+{n}',
      n_drone: 'Obrera', n_soldier: 'Soldado', n_escort: 'Escolta', n_flagship: 'Estandarte', n_queen: 'Reina',
      x_drone: 'La tropa que llena la formación. Se lanza de vez en cuando y casi no dispara.',
      x_soldier: 'Las filas medias. Se lanza más a menudo y dispara mientras baja.',
      x_escort: 'Guardia del estandarte. Si lo derribas con ellas vivas, la puntuación se multiplica.',
      x_flagship: 'Tres impactos. Escoltas vivas: 2 → ×3, 1 → ×2, 0 → ×1.',
      x_queen: 'Aparece cada tres oleadas. Dispara un abanico de tres; suelta dos baterías de escudo.'
    },
    pt: {
      title: 'Enxame', subtitle: 'ARCADE DE FORMAÇÃO', score: 'PONTOS', best: 'RECORDE', wave: 'ONDA', chain: 'COMBO', bookShort: 'Ficha',
      eyebrow: 'ARCADE RETRÔ · FORMAÇÃO 476',
      startBody: 'Segure e arraste: a nave segue o dedo e atira sozinha.<br>Fure a formação, cuidado com os mergulhos e abata o estandarte com as escoltas vivas.<br>Três vidas, uma bateria segura um golpe. Veja quantas ondas aguenta.',
      start: 'INSIRA A MOEDA', startHint: 'Segure e arraste a tela · PC: ← → mover, Espaço atirar', hintPlay: 'Segure e arraste para mover e atirar', restart: 'Reiniciar',
      bookEyebrow: 'NOTAS DE CAMPO', bookTitle: 'Ficha do enxame', bookNote: 'Um abate abre a ficha; os abates totais ficam guardados.',
      locked: 'Ainda não abatido', killsLabel: 'Abates ×{n}',
      resultEyebrow: 'FIM DE JOGO', resWave: 'ONDAS', resKills: 'ABATES', resChain: 'MELHOR COMBO', again: 'Outra moeda', viewBook: 'Ver a ficha',
      resNewBest: 'NOVO RECORDE!', resNoBest: 'Recorde {n}', newCodex: 'Novo na ficha: {n}',
      waveWord: 'ONDA {n}', shieldBreak: 'Escudo!', shieldGain: '+escudo', clear: 'ONDA LIMPA +{n}', pts: '+{n}',
      n_drone: 'Operária', n_soldier: 'Soldado', n_escort: 'Escolta', n_flagship: 'Estandarte', n_queen: 'Rainha',
      x_drone: 'A tropa que preenche a formação. Mergulha de vez em quando e quase não atira.',
      x_soldier: 'As fileiras do meio. Mergulha mais e atira enquanto desce.',
      x_escort: 'Guarda do estandarte. Abata-o com elas vivas para multiplicar os pontos.',
      x_flagship: 'Três acertos. Escoltas vivas: 2 → ×3, 1 → ×2, 0 → ×1.',
      x_queen: 'Surge a cada três ondas. Dispara leque de três; solta duas baterias de escudo.'
    },
    ja: {
      title: '蜂陣', subtitle: '編隊急降下 · レトロアーケード', score: '得点', best: '最高', wave: 'WAVE', chain: '連撃', bookShort: '図鑑',
      eyebrow: 'レトロアーケード · 固定編隊 476',
      startBody: '画面を押したままドラッグ。機体は指に追従し、自動で撃つ。<br>編隊を崩し、急降下に気をつけ、護衛が生きているうちに旗蜂を狙え。<br>残機三、電池は一発防ぐ。何波まで耐えられるか。',
      start: 'コイン投入', startHint: '画面をドラッグで操作 · PCは ← → とスペース射撃', hintPlay: '押してドラッグ · 動かせば撃つ', restart: 'やり直す',
      bookEyebrow: '戦地記録', bookTitle: '蜂群図鑑', bookNote: '一度倒せば図鑑に載る。累計撃墜数は保存される。',
      locked: '未撃墜', killsLabel: '撃墜 ×{n}',
      resultEyebrow: 'ゲームオーバー', resWave: '到達WAVE', resKills: '撃墜', resChain: '最大連撃', again: 'もう一枚投入', viewBook: '蜂群図鑑を見る',
      resNewBest: '新記録！', resNoBest: '最高 {n}', newCodex: '図鑑に追加：{n}',
      waveWord: '第 {n} 波', shieldBreak: '護盾！', shieldGain: '+護盾', clear: '一波クリア +{n}', pts: '+{n}',
      n_drone: '働き蜂', n_soldier: '兵蜂', n_escort: '護衛蜂', n_flagship: '旗蜂', n_queen: '女王蜂',
      x_drone: '編隊を埋める主力。ときどき急降下し、ほとんど撃たない。',
      x_soldier: '中段の主力。急降下が多く、降りながら狙い撃つ。',
      x_escort: '旗蜂の護衛。護衛が残っているうちに旗蜂を落とすと倍になる。',
      x_flagship: '装甲三。護衛が2で×3、1で×2、0で×1。',
      x_queen: '三波ごとに登場。三方向の扇弾を放ち、倒すと護盾電池を二枚落とす。'
    }
  };
  var lang = (navigator.language || 'zh').slice(0, 2);
  if (!DICT[lang]) lang = 'zh';
  try { var sl = localStorage.getItem('sd_lang'); if (DICT[sl]) lang = sl; } catch (e) {}
  function t(k, vars) {
    var s = (DICT[lang] && DICT[lang][k] != null) ? DICT[lang][k] : (DICT.zh[k] != null ? DICT.zh[k] : k);
    if (vars) Object.keys(vars).forEach(function (v) { s = s.replace('{' + v + '}', vars[v]); });
    return s;
  }
  function applyLang() {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
    document.title = t('title') + ' · Swarm Dive';
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.innerHTML = t(el.getAttribute('data-i18n')); });
    updateBook(); uiCache = {}; updateUI();
  }

  /* ---------------- 存档 ---------------- */
  var SAVE_KEY = 'sd_save';
  var SAVE = { best: 0, bestWave: 0, total: 0, muted: false, codex: {} };
  try {
    var raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      var o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        SAVE.best = +o.best || 0; SAVE.bestWave = +o.bestWave || 0; SAVE.total = +o.total || 0;
        SAVE.muted = !!o.muted;
        if (o.codex && typeof o.codex === 'object') Object.keys(o.codex).forEach(function (k) { SAVE.codex[k] = +o.codex[k] || 0; });
      }
    }
  } catch (e) {}
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) {} }

  /* ---------------- 像素精灵 ---------------- */
  var PAL = {
    player: { A: '#5fe3ff', B: '#e8fbff', F: '#ffffff', C: '#ffb347' },
    drone: { A: '#ffd24a', B: '#ff8a3d', C: '#2b1b00' },
    soldier: { A: '#ff5fa8', B: '#ffe0f0' },
    escort: { A: '#ff8a3d', B: '#ffe066' },
    flagship: { A: '#ffe066', B: '#ff8a3d', C: '#fff6c9' },
    queen: { A: '#c86bff', B: '#ffd24a', C: '#fff6c9' },
    pickup: { A: '#5fe3ff', B: '#eaffff' }
  };
  var MAP = {
    player: [
      '....B....',
      '....A....',
      '...AFA...',
      '..AAFAA..',
      '.AAABAAA.',
      'AAAABAAAA',
      '.AA.A.AA.',
      '..C...C..'
    ],
    drone: [
      '..A.A..',
      '...A...',
      '.AABAA.',
      'ABABABA',
      '..BBB..',
      '.A...A.'
    ],
    soldier: [
      'A.....A',
      '.A...A.',
      '.AABAA.',
      'ABABABA',
      '..AAA..',
      '..A.A..'
    ],
    escort: [
      '..A.A..',
      '.AABAA.',
      'AABABAA',
      '..ABA..',
      '.A...A.'
    ],
    flagship: [
      '.....A.....',
      '....AAA....',
      '...ABABA...',
      '..AABABAA..',
      '.AABACABAA.',
      '.AA.A.A.AA.',
      '..B.....B..'
    ],
    queen: [
      '..A.......A..',
      '...A.....A...',
      '....AAAAA....',
      '...ABABABA...',
      '..AABABABAA..',
      '.AAABACABAAA.',
      '..A..ABA..A..',
      '.A.A.....A.A.'
    ],
    pickup: [
      '..A..',
      '.AAA.',
      'AABAA',
      'AAAAA',
      'AAAAA',
      '.AAA.',
      '..A..'
    ]
  };
  function makeSprite(map, pal, cell) {
    var h = map.length, w = 0, r, i;
    for (r = 0; r < h; r++) if (map[r].length > w) w = map[r].length;
    var c = document.createElement('canvas');
    c.width = w * cell; c.height = h * cell;
    var g = c.getContext('2d');
    for (r = 0; r < h; r++) {
      for (i = 0; i < map[r].length; i++) {
        var ch = map[r][i];
        if (ch === '.') continue;
        g.fillStyle = pal[ch] || '#fff';
        g.fillRect(i * cell, r * cell, cell, cell);
      }
    }
    return c;
  }
  var SPR = {};
  (function () {
    var keys = ['player', 'drone', 'soldier', 'escort', 'flagship', 'queen', 'pickup'];
    for (var i = 0; i < keys.length; i++) SPR[keys[i]] = makeSprite(MAP[keys[i]], PAL[keys[i]], 3);
  })();
  function paintSprite(canvas, type) {
    var src = SPR[type]; if (!src) return;
    canvas.width = src.width; canvas.height = src.height;
    var g = canvas.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(src, 0, 0);
  }

  /* ---------------- 星空 ---------------- */
  var stars = [];
  (function () {
    var seed = 476, rr = function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed % 10000) / 10000; };
    for (var i = 0; i < 68; i++) {
      var z = 1 + Math.floor(rr() * 3);
      stars.push({ x: rr() * W, y: rr() * H, z: z, ph: rr() * 6.28, c: z === 1 ? '#33456f' : z === 2 ? '#6f8fd8' : '#cfe6ff' });
    }
  })();
  var bgGrad = null;
  function drawStars(dt, now) {
    if (!bgGrad) {
      bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#05040f'); bgGrad.addColorStop(0.55, '#0a0d26'); bgGrad.addColorStop(1, '#0d0a1f');
    }
    ctx.fillStyle = bgGrad; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      s.y += (6 + s.z * 9) * dt;
      if (s.y > H) { s.y = -2; s.x = (s.x * 7919 + 131) % W; }
      ctx.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(now * 1.6 + s.ph));
      ctx.fillStyle = s.c;
      var sz = s.z === 1 ? 1 : s.z === 2 ? 2 : 2;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------------- 音效 ---------------- */
  var AC = null;
  function actx() {
    try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
    return AC;
  }
  function tone(f, dur, type, vol, slide) {
    var a = actx(); if (!a) return;
    if (a.state === 'suspended') { try { a.resume(); } catch (e) {} }
    try {
      var o = a.createOscillator(), g = a.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(f, a.currentTime);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), a.currentTime + (dur || 0.1));
      g.gain.setValueAtTime(vol || 0.03, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + (dur || 0.1));
      o.connect(g); g.connect(a.destination);
      o.start(); o.stop(a.currentTime + (dur || 0.1));
    } catch (e) {}
  }
  function drainEvents() {
    var ev = world.events;
    while (ev.length) {
      var k = ev.shift();
      if (k === 'shoot') tone(900, 0.03, 'square', 0.01);
      else if (k === 'tick') tone(1300, 0.025, 'square', 0.012);
      else if (k === 'kill') tone(320, 0.07, 'square', 0.018, 120);
      else if (k === 'flag') { tone(200, 0.16, 'sawtooth', 0.028, 90); tone(660, 0.1, 'square', 0.014); }
      else if (k === 'queen') { tone(95, 0.42, 'sawtooth', 0.04, 40); setTimeout(function () { tone(1200, 0.22, 'square', 0.016, 500); }, 120); }
      else if (k === 'shield') { tone(720, 0.16, 'triangle', 0.035, 420); }
      else if (k === 'hit') { tone(120, 0.34, 'sawtooth', 0.045, 40); }
      else if (k === 'pick') { tone(660, 0.05, 'triangle', 0.026); setTimeout(function () { tone(990, 0.08, 'triangle', 0.026); }, 55); }
      else if (k === 'ram') tone(160, 0.18, 'square', 0.03, 80);
      else if (k === 'clear') {
        [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { tone(f, 0.14, 'square', 0.02); }, i * 70); });
      }
    }
  }

  /* ---------------- 游戏状态 ---------------- */
  var world, pointerDown = false, finishHandled = false, autoFreeze = false, overAt = -1e9;
  var uiCache = {};
  var BOOK = ['drone', 'soldier', 'escort', 'flagship', 'queen'];

  function setText(id, v) { if (uiCache[id] !== v) { uiCache[id] = v; $(id).textContent = v; } }
  function updateUI() {
    var w = world; if (!w) return;
    setText('score', String(w.score));
    setText('best', String(Math.max(SAVE.best, w.score)));
    setText('wave', String(w.wave || 1));
    setText('lives', w.lives > 0 ? new Array(w.lives + 1).join('♥') : '·');
    var sh = Math.max(0, Math.min(2, w.shields));
    setText('shields', new Array(sh + 1).join('◆') + new Array(2 - sh + 1).join('◇'));
    setText('chain', '×' + S.chainMult(w.chain).toFixed(1));
    var h = $('hint');
    var showHint = w.state === 'playing' && w.wave === 1 && w.t < 7;
    if (showHint) { if (!h.classList.contains('on')) { h.textContent = t('hintPlay'); h.classList.add('on'); } }
    else if (h.classList.contains('on')) h.classList.remove('on');
    var m = $('btnMute'); var mt = SAVE.muted ? '×' : '♪';
    if (m.textContent !== mt) m.textContent = mt;
  }
  function codexCount(k) {
    var base = SAVE.codex[k] || 0;
    if (!world || world.state === 'over') return base;
    return base + ((world.killsByType && world.killsByType[k]) || 0);
  }
  function updateBook() {
    var html = BOOK.map(function (k) {
      var n = codexCount(k);
      return '<div class="book-item' + (n > 0 ? '' : ' locked') + '"><canvas data-t="' + k + '"></canvas><div><b>' +
        (n > 0 ? t('n_' + k) : '???') + '</b><small>' + (n > 0 ? t('x_' + k) : t('locked')) + '</small></div><em>' +
        (n > 0 ? t('killsLabel', { n: n }) : '—') + '</em></div>';
    }).join('');
    $('bookList').innerHTML = html;
    var cs = document.querySelectorAll('#bookList canvas');
    for (var i = 0; i < cs.length; i++) paintSprite(cs[i], cs[i].getAttribute('data-t'));
  }

  function startGame() {
    world = S.createWorld(((Date.now() & 0x7fffffff) ^ 476) || 476);
    S.startRun(world);
    pointerDown = false; finishHandled = false; overAt = -1e9;
    $('ovStart').hidden = true; $('ovResult').hidden = true; $('ovBook').hidden = true;
    uiCache = {}; updateUI();
  }
  function finish() {
    if (finishHandled) return; finishHandled = true;
    overAt = performance.now();
    var w = world, before = {};
    BOOK.forEach(function (k) { before[k] = SAVE.codex[k] || 0; });
    var isNew = w.score > SAVE.best;
    SAVE.total += w.score;
    if (isNew) SAVE.best = w.score;
    if (w.wave > SAVE.bestWave) SAVE.bestWave = w.wave;
    Object.keys(w.killsByType).forEach(function (k) { SAVE.codex[k] = (SAVE.codex[k] || 0) + w.killsByType[k]; });
    save();
    $('resTitle').textContent = String(w.score);
    $('resWave').textContent = String(w.wave);
    $('resKills').textContent = String(w.stats.kills);
    $('resChain').textContent = String(w.stats.bestChain);
    $('resDesc').textContent = t(isNew ? 'resNewBest' : 'resNoBest', { n: SAVE.best });
    var newly = BOOK.filter(function (k) { return (w.killsByType[k] || 0) > 0 && !(before[k] > 0); });
    $('resUnlock').textContent = newly.length ? t('newCodex', { n: newly.map(function (k) { return t('n_' + k); }).join(' / ') }) : '';
    $('ovResult').hidden = false;
    uiCache = {}; updateUI();
    tone(330, 0.3, 'triangle', 0.035); setTimeout(function () { tone(220, 0.5, 'triangle', 0.03, 110); }, 220);
  }
  function setMuted(m) { SAVE.muted = !!m; save(); if (window.BGM) window.BGM.setMuted(!!m); uiCache = {}; updateUI(); }

  /* ---------------- 渲染 ---------------- */
  function blit(img, cx, cy) { ctx.drawImage(img, Math.round(cx - img.width / 2), Math.round(cy - img.height / 2)); }

  function drawBunkers() {
    for (var i = 0; i < world.bunkers.length; i++) {
      var b = world.bunkers[i];
      for (var r = 0; r < b.rows; r++) {
        for (var c = 0; c < b.cols; c++) {
          if (!b.cells[r * b.cols + c]) continue;
          var x = b.x + c * b.cell, y = b.y + r * b.cell;
          var top = r === 0 || !b.cells[(r - 1) * b.cols + c];
          ctx.fillStyle = top ? '#9df2be' : '#3fbf7a';
          ctx.fillRect(Math.round(x), Math.round(y), b.cell, b.cell);
          if (top) { ctx.fillStyle = '#2c8f5c'; ctx.fillRect(Math.round(x), Math.round(y) + b.cell - 2, b.cell, 2); }
        }
      }
    }
  }

  function drawEnemies() {
    var w = world;
    for (var i = 0; i < w.enemies.length; i++) {
      var e = w.enemies[i];
      if (!e.alive) continue;
      var img = SPR[e.type];
      blit(img, e.x, e.y);
      if (e.flash > 0) {
        ctx.globalAlpha = Math.min(0.85, e.flash * 9);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(e.x - img.width / 2), Math.round(e.y - img.height / 2), img.width, img.height);
        ctx.globalAlpha = 1;
      }
    }
    var q = w.queen;
    if (q && q.alive) {
      blit(SPR.queen, q.x, q.y);
      if (q.flash > 0) {
        ctx.globalAlpha = Math.min(0.85, q.flash * 9); ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(q.x - SPR.queen.width / 2), Math.round(q.y - SPR.queen.height / 2), SPR.queen.width, SPR.queen.height);
        ctx.globalAlpha = 1;
      }
      var bw = 46, bh = 4, bx = Math.round(q.x - bw / 2), by = Math.round(q.y - 26);
      ctx.fillStyle = '#251a3d'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = q.hp > q.maxHp * 0.4 ? '#ffd24a' : '#ff5fa8';
      ctx.fillRect(bx, by, Math.round(bw * Math.max(0, q.hp) / q.maxHp), bh);
    }
  }

  function drawBullets() {
    var w = world, i, b;
    for (i = 0; i < w.bullets.length; i++) {
      b = w.bullets[i];
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#5fe3ff';
      ctx.fillRect(Math.round(b.x - 3), Math.round(b.y - 7), 6, 14);
      ctx.globalAlpha = 1; ctx.fillStyle = '#eaffff';
      ctx.fillRect(Math.round(b.x - 1), Math.round(b.y - 6), 3, 11);
    }
    for (i = 0; i < w.ebullets.length; i++) {
      b = w.ebullets[i];
      var x = Math.round(b.x), y = Math.round(b.y);
      ctx.fillStyle = '#ff8a3d';
      ctx.fillRect(x - 2, y - 5, 4, 9);
      ctx.fillStyle = '#fff6c9';
      ctx.fillRect(x - 1, y - 3, 2, 5);
    }
    ctx.globalAlpha = 1;
  }

  function drawPickups(now) {
    var w = world;
    for (var i = 0; i < w.pickups.length; i++) {
      var k = w.pickups[i];
      var pulse = 0.5 + 0.5 * Math.sin(now * 7 + i);
      ctx.globalAlpha = 0.25 + 0.25 * pulse;
      ctx.fillStyle = '#5fe3ff';
      ctx.fillRect(Math.round(k.x - 11), Math.round(k.y - 13), 22, 26);
      ctx.globalAlpha = 1;
      blit(SPR.pickup, k.x, k.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlayer(now) {
    var w = world, p = w.player;
    if (w.state === 'over') return;
    if (p.invuln > 0 && Math.floor(w.t * 22) % 2 === 0) return;
    if (w.shields > 0) {
      ctx.globalAlpha = 0.35 + 0.2 * Math.sin(now * 6);
      ctx.strokeStyle = '#5fe3ff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 25, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    blit(SPR.player, p.x, p.y);
  }

  function drawFx() {
    var w = world, i;
    for (i = 0; i < w.particles.length; i++) {
      var p = w.particles[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.35));
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px "Courier New",ui-monospace,monospace';
    for (i = 0; i < w.floats.length; i++) {
      var f = w.floats[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.45));
      ctx.fillStyle = '#000a';
      var txt = t(f.k, f.vars);
      ctx.fillText(txt, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(txt, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawBanner() {
    var w = world;
    if (w.state !== 'playing' || w.waveTimer <= 0) return;
    var a = Math.min(1, w.waveTimer / 0.35);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.font = 'bold 42px "Courier New",ui-monospace,monospace';
    var txt = t('waveWord', { n: w.wave });
    ctx.fillStyle = '#04121f'; ctx.fillText(txt, W / 2 + 3, 323);
    ctx.fillStyle = '#5fe3ff'; ctx.fillText(txt, W / 2, 320);
    ctx.fillStyle = '#ffd24a';
    ctx.fillRect(W / 2 - 80, 334, 160, 3);
    ctx.restore();
  }

  function render(now, dt) {
    var w = world;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawStars(dt, now);
    ctx.save();
    if (w.shake > 0) ctx.translate((Math.random() * 2 - 1) * w.shake * 16, (Math.random() * 2 - 1) * w.shake * 16);
    drawBunkers();
    drawEnemies();
    drawPickups(now);
    drawBullets();
    drawPlayer(now);
    drawFx();
    drawBanner();
    ctx.restore();
  }

  /* ---------------- 输入 ---------------- */
  function point(e) {
    var r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  }
  cv.addEventListener('pointerdown', function (e) {
    if (world.state !== 'playing') return;
    pointerDown = true;
    world.input.targetX = point(e).x;
    world.input.left = false; world.input.right = false;
    world.input.firing = true;
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    if (e.cancelable) e.preventDefault();
  });
  cv.addEventListener('pointermove', function (e) {
    if (world.state !== 'playing') return;
    if (pointerDown || e.pointerType === 'mouse') world.input.targetX = point(e).x;
  });
  function releasePointer() {
    if (!pointerDown) return;
    pointerDown = false;
    if (world.state === 'playing') world.input.firing = false;
  }
  cv.addEventListener('pointerup', releasePointer);
  cv.addEventListener('pointercancel', releasePointer);
  window.addEventListener('blur', function () {
    pointerDown = false;
    if (world && world.input) { world.input.firing = false; world.input.left = false; world.input.right = false; }
  });
  window.addEventListener('keydown', function (e) {
    var k = e.key;
    if (world.state !== 'playing') {
      if ((k === ' ' || k === 'Enter') && !e.repeat && performance.now() - overAt > 900) { startGame(); e.preventDefault(); }
      return;
    }
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { world.input.left = true; world.input.targetX = null; e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { world.input.right = true; world.input.targetX = null; e.preventDefault(); }
    else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') { world.input.firing = true; e.preventDefault(); }
  });
  window.addEventListener('keyup', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') world.input.left = false;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') world.input.right = false;
    else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') { if (!pointerDown) world.input.firing = false; }
  });

  /* ---------------- 按钮 ---------------- */
  $('btnStart').addEventListener('click', function () { startGame(); tone(520, 0.08, 'square', 0.03); setTimeout(function () { tone(780, 0.12, 'square', 0.03); }, 70); });
  $('btnAgain').addEventListener('click', function () { startGame(); tone(520, 0.08, 'square', 0.03); });
  $('btnRestart').addEventListener('click', function () { if (world.state === 'playing' || world.state === 'over') startGame(); });
  $('btnBook').addEventListener('click', function () { updateBook(); $('ovBook').hidden = false; });
  $('btnResBook').addEventListener('click', function () { $('ovResult').hidden = true; updateBook(); $('ovBook').hidden = false; });
  $('btnBookBack').addEventListener('click', function () { $('ovBook').hidden = true; });
  $('btnMute').addEventListener('click', function () { setMuted(!SAVE.muted); });

  /* ---------------- 主循环 ---------------- */
  world = S.createWorld(476);
  S.startRun(world);
  world.state = 'ready';   // 开场：静态编队做背景
  applyLang();
  updateUI();

  var last = performance.now(), acc = 0;
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!autoFreeze) {
      acc += dt;
      var n = 0;
      while (acc >= S.STEP && n < 8) { S.step(world, S.STEP); acc -= S.STEP; n++; }
      if (acc > 0.25) acc = 0;
      drainEvents();
      if (world.state === 'over') finish();
      updateUI();
      render(now / 1000, dt);
    } else render(now / 1000, 0);
    requestAnimationFrame(frame);
  }

  /* ---------------- auto 截图（?auto=1） ---------------- */
  if (new URLSearchParams(location.search).get('auto') === '1') {
    document.documentElement.classList.add('autoshot');
    $('ovStart').hidden = true; $('ovResult').hidden = true; $('ovBook').hidden = true;
    world = S.createWorld(476);
    S.startRun(world);
    world.input.firing = true; world.input.targetX = 240;
    for (var i = 0; i < 1500; i++) {
      if (i % 10 === 0) {
        var best = null;
        for (var q = 0; q < world.enemies.length; q++) {
          var e = world.enemies[q];
          if (e.alive && (!best || e.y > best.y)) best = e;
        }
        world.input.targetX = best ? best.x : 240;
      }
      S.step(world, S.STEP);
      world.events.length = 0;
      if (i > 300) {
        var midDiver = false;
        for (var d = 0; d < world.enemies.length; d++) {
          var de = world.enemies[d];
          if (de.alive && de.state === 'dive' && de.y > 350 && de.y < 580) { midDiver = true; break; }
        }
        if (midDiver && world.wave === 1 && world.score > 0) break;
      }
    }
    autoFreeze = true;
    uiCache = {}; updateUI();
  }

  window.__SWARM = {
    get world() { return world; }, get save() { return SAVE; }, S: S,
    start: startGame, setMuted: setMuted, t: t,
    lang: function (l) { if (DICT[l]) { lang = l; try { localStorage.setItem('sd_lang', l); } catch (e) {} applyLang(); } }
  };

  requestAnimationFrame(frame);
})();
