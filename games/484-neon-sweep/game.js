/* Neon Sweep — DOM grid board + Canvas data-wall waveform. HUD console style. */
(function () {
  'use strict';
  var S = window.SweepSim;
  var $ = function (id) { return document.getElementById(id); };
  var board = $('board'), waveCv = $('wave'), wctx = waveCv.getContext('2d');
  var params = new URLSearchParams(location.search);

  var DICT = {
    zh: {
      title:'霓虹雷区', brand:'NEON SWEEP',
      subtitle:'读懂信号，标记地雷，用纯逻辑清空整片雷区。',
      mines:'剩余雷', time:'时间', bv:'3BV', eff:'效率', best:'最佳效率', score:'得分',
      beginner:'初级', intermediate:'中级', expert:'高级', daily:'每日',
      help:'?: 手册', flagMode:'🚩 插旗：关', hint:'⌖ 提示', restart:'↻ 新雷区',
      start:'开始扫雷', startHint:'鼠标 · 触摸 · 无需猜测',
      how1:'① 首击永远安全，且开出的雷区保证纯逻辑可解。',
      how2:'② 数字表示周围 8 格中的雷数。推理后揭开，或右键插旗。',
      how3:'③ 点已揭开的数字，当旗数吻合时可一次展开周围（连开）。',
      how4:'④ 点击越少效率越高。清空雷区才计分，3BV 为你的解法评级。',
      readyMsg:'⌖ 等待首次点击…', playMsg:'◈ 扫描中 · 用逻辑排除', flagTip:'右键 / 长按插旗',
      winEyebrow:'区域已清空', winTitle:'信号干净', newBest:'新个人最佳！',
      again:'换一片雷区', home:'首页', done:'完成', mute:'静音', unmute:'取消静音',
      helpBody:'左键揭开，右键 / 长按插旗。已揭数字周围旗数与数字吻合时，点击该数字即可连开。首击与所有雷区都保证可纯逻辑解开。效率 = 3BV ÷ 点击数；越快越省，越能刷新最佳。',
      toastFlag:'已插旗', toastUnflag:'已取消旗标', toastHint:'已标出一处安全格',
      toastWin:'雷区清空！', toastLose:'触雷——信号中断', toastNoHint:'暂时没有必然安全的格子',
      winMsg:'◈ 区域清空', loseMsg:'✕ 信号中断'
    },
    en: {
      title:'Neon Sweep', brand:'NEON SWEEP',
      subtitle:'Read the signals. Mark the mines. Clear the grid by pure logic.',
      mines:'MINES', time:'TIME', bv:'3BV', eff:'EFF', best:'BEST EFF', score:'SCORE',
      beginner:'BEGINNER', intermediate:'INTERMEDIATE', expert:'EXPERT', daily:'DAILY',
      help:'?: MANUAL', flagMode:'🚩 Flag: OFF', hint:'⌖ Hint', restart:'↻ New grid',
      start:'Sweep the grid', startHint:'Mouse · touch · no guesses needed',
      how1:'① Your first click is always safe, and opens a guaranteed logic-solvable grid.',
      how2:'② Each number counts mines in all 8 neighbours. Deduce, then reveal — or right-click to flag.',
      how3:'③ Click a revealed number when its flags match: chord to open neighbours at once.',
      how4:'④ Fewer clicks = higher efficiency. Clear the grid to score; 3BV rates your solution.',
      readyMsg:'⌖ AWAITING FIRST CLICK…', playMsg:'◈ SCANNING · deduce to proceed', flagTip:'Right-click / long-press to flag',
      winEyebrow:'GRID CLEARED', winTitle:'Signal clean', newBest:'New personal best!',
      again:'New grid', home:'Home', done:'Done', mute:'Mute', unmute:'Unmute',
      helpBody:'Left-click reveals; right-click or long-press flags. Click a revealed number to chord when its flags match. Your first click and all grids are guaranteed solvable by deduction. Efficiency = 3BV ÷ clicks; clear fast and clean to beat your best.',
      toastFlag:'Flagged', toastUnflag:'Flag removed', toastHint:'A safe cell marked',
      toastWin:'Grid cleared!', toastLose:'Mine hit — signal lost', toastNoHint:'No certain-safe cell yet',
      winMsg:'◈ GRID CLEAR', loseMsg:'✕ SIGNAL LOST'
    },
    es: {
      title:'Barrido Neón', brand:'NEON SWEEP',
      subtitle:'Lee las señales. Marca las minas. Despeja el tablero con pura lógica.',
      mines:'MINAS', time:'TIEMPO', bv:'3BV', eff:'EFIC.', best:'MEJOR EF.', score:'PUNTOS',
      beginner:'PRINCIPIANTE', intermediate:'INTERMEDIO', expert:'EXPERTO', daily:'DIARIO',
      help:'?: MANUAL', flagMode:'🚩 Bandera: OFF', hint:'⌖ Pista', restart:'↻ Nuevo tablero',
      start:'Barrer el tablero', startHint:'Ratón · táctil · sin adivinar',
      how1:'① Tu primer clic siempre es seguro y abre un tablero resoluble con lógica.',
      how2:'② Cada número cuenta las minas en sus 8 vecinos. Deduce y destapa, o clic derecho para marcar.',
      how3:'③ Clic en un número destapado cuando sus banderas coinciden: abre vecinos de golpe.',
      how4:'④ Menos clics = más eficacia. Despeja para puntuar; 3BV valora tu solución.',
      readyMsg:'⌖ ESPERANDO PRIMER CLIC…', playMsg:'◈ ESCANEANDO · deduce', flagTip:'Clic derecho / larga pulsación = bandera',
      winEyebrow:'TABLERO LIMPIO', winTitle:'Señal limpia', newBest:'¡Nuevo récord personal!',
      again:'Otro tablero', home:'Inicio', done:'Listo', mute:'Silenciar', unmute:'Activar sonido',
      helpBody:'Clic izquierdo destapa; clic derecho o pulsación larga marca. Clic en un número destapado para abrir vecinos cuando sus banderas coinciden. El primer clic y todos los tableros son resolubles por deducción. Eficacia = 3BV ÷ clics.',
      toastFlag:'Marcado', toastUnflag:'Marca quitada', toastHint:'Celda segura marcada',
      toastWin:'¡Tablero limpio!', toastLose:'Mina — señal perdida', toastNoHint:'Aún no hay celda segura cierta',
      winMsg:'◈ TABLERO LIMPIO', loseMsg:'✕ SEÑAL PERDIDA'
    },
    pt: {
      title:'Varredura Neon', brand:'NEON SWEEP',
      subtitle:'Leia os sinais. Marque as minas. Limpe o tabuleiro com pura lógica.',
      mines:'MINAS', time:'TEMPO', bv:'3BV', eff:'EFIC.', best:'MELHOR EF.', score:'PONTOS',
      beginner:'INICIANTE', intermediate:'INTERMEDIÁRIO', expert:'ESPERTO', daily:'DIÁRIO',
      help:'?: MANUAL', flagMode:'🚩 Bandeira: OFF', hint:'⌖ Dica', restart:'↻ Novo tabuleiro',
      start:'Varrer o tabuleiro', startHint:'Mouse · toque · sem adivinhar',
      how1:'① Seu primeiro clique é sempre seguro e abre um tabuleiro resolvível por lógica.',
      how2:'② Cada número conta as minas nos 8 vizinhos. Deduzia e revele, ou clique direito para marcar.',
      how3:'③ Clique num número revelado quando as bandeiras batem: abra os vizinhos de uma vez.',
      how4:'④ Menos cliques = mais eficiência. Limpe para pontuar; 3BV avalia sua solução.',
      readyMsg:'⌖ AGUARDANDO PRIMEIRO CLIQUE…', playMsg:'◈ VARRENDO · deduza', flagTip:'Clique direito / toque longo = bandeira',
      winEyebrow:'TABULEIRO LIMPO', winTitle:'Sinal limpo', newBest:'Novo recorde pessoal!',
      again:'Outro tabuleiro', home:'Início', done:'Concluir', mute:'Silenciar', unmute:'Ativar som',
      helpBody:'Clique esquerdo revela; clique direito ou toque longo marca. Clique num número revelado para abrir vizinhos quando as bandeiras batem. Primeiro clique e todos os tabuleiros são resolvíveis por dedução. Eficiência = 3BV ÷ cliques.',
      toastFlag:'Marcado', toastUnflag:'Marca removida', toastHint:'Célula segura marcada',
      toastWin:'Tabuleiro limpo!', toastLose:'Mina — sinal perdido', toastNoHint:'Ainda não há célula segura certa',
      winMsg:'◈ TABULEIRO LIMPO', loseMsg:'✕ SINAL PERDIDO'
    },
    ja: {
      title:'ネオン掃海', brand:'NEON SWEEP',
      subtitle:'信号を読み、地雷を印付け、純粋な論理で盤面をクリアしよう。',
      mines:'地雷', time:'時間', bv:'3BV', eff:'効率', best:'最高効率', score:'スコア',
      beginner:'初級', intermediate:'中級', expert:'上級', daily:'デイリー',
      help:'?: 説明', flagMode:'🚩 旗: OFF', hint:'⌖ ヒント', restart:'↻ 新しい盤面',
      start:'掃海を始める', startHint:'マウス · タッチ · 推測不要',
      how1:'① 最初のクリックは常に安全で、論理だけで解ける盤面が開きます。',
      how2:'② 数字は周囲8マスの地雷数。推論して開くか、右クリックで旗を立てる。',
      how3:'③ 旗が数字と一致したら、その数字をクリックして周囲を一気に開く（チェード）。',
      how4:'④ クリックが少ないほど効率UP。クリアで得点、3BV が解法を評価します。',
      readyMsg:'⌖ 最初のクリックを待機…', playMsg:'◈ スキャン中 · 論理で進める', flagTip:'右クリック / 長押しで旗',
      winEyebrow:'盤面クリア', winTitle:'信号クリーン', newBest:'自己ベスト更新！',
      again:'別の盤面', home:'ホーム', done:'完了', mute:'ミュート', unmute:'ミュート解除',
      helpBody:'左クリックで開き、右クリック・長押しで旗を立てます。旗が数字と一致した数字をクリックすると周囲を開けます。初回と全盤面は論理で解けます。効率 = 3BV ÷ クリック数。',
      toastFlag:'旗を立てた', toastUnflag:'旗を外した', toastHint:'安全なマスを表示',
      toastWin:'盤面クリア！', toastLose:'地雷 — 信号ロスト', toastNoHint:'確実に安全なマスはまだなし',
      winMsg:'◈ 盤面クリア', loseMsg:'✕ 信号ロスト'
    }
  };

  function localI18n(dict) {
    var langs = ['zh','en','es','pt','ja'], names = {zh:'中文',en:'English',es:'Español',pt:'Português',ja:'日本語'};
    var embedded = params.get('embedded') === '1', lang = params.get('lang');
    if (langs.indexOf(lang) < 0) { try { lang = localStorage.getItem('dg:lang'); } catch (_) {} }
    if (langs.indexOf(lang) < 0) lang = (navigator.language || 'en').toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en';
    var sel = null;
    function tr(k) { var r = dict[lang] || dict.zh; return r[k] === undefined ? (dict.zh[k] || k) : r[k]; }
    function apply() {
      document.documentElement.lang = {zh:'zh-CN',en:'en',es:'es',pt:'pt-BR',ja:'ja'}[lang] || lang;
      document.title = tr('title');
      document.querySelectorAll('[data-i18n]').forEach(function (e) { e.textContent = tr(e.getAttribute('data-i18n')); });
      document.querySelectorAll('[data-i18n-title]').forEach(function (e) { e.title = tr(e.getAttribute('data-i18n-title')); });
      document.querySelectorAll('[data-i18n-aria]').forEach(function (e) { e.setAttribute('aria-label', tr(e.getAttribute('data-i18n-aria'))); });
      if (sel) sel.value = lang;
    }
    var api = {
      get lang() { return lang; }, embedded: embedded, t: tr, apply: apply,
      setLang: function (l) { if (langs.indexOf(l) >= 0) { lang = l; try { localStorage.setItem('dg:lang', lang); } catch (_) {} apply(); if (api.onChange) api.onChange(l); } },
      mount: function (cb) {
        api.onChange = cb;
        if (!embedded) {
          sel = document.createElement('select'); sel.className = 'game-lang-select'; sel.setAttribute('aria-label', 'Language / 语言');
          langs.forEach(function (l) { var o = document.createElement('option'); o.value = l; o.textContent = names[l]; sel.appendChild(o); });
          sel.addEventListener('change', function () { api.setLang(sel.value); });
          var host = document.querySelector('.top-actions'); if (host) host.insertBefore(sel, host.firstChild); else document.body.appendChild(sel);
        }
        apply(); if (cb) cb(lang);
      }
    };
    return api;
  }
  var i18n = window.GameI18n ? window.GameI18n.create(DICT) : localI18n(DICT);
  var t = i18n.t;

  function todaySeed() { var d = new Date(); return (d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()) >>> 0; }
  var KEY = 'neon_sweep_v1';
  var save = { best: {}, diff: 'beginner', muted: false };
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) { var p = JSON.parse(raw); save.best = p.best || {}; save.diff = p.diff || 'beginner'; save.muted = !!p.muted; }
  } catch (_) {}
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (_) {} }

  var w = null, diff = save.diff, flagMode = false, cells = [], waveData = [], raf = 0, last = 0, toastTimer = 0;
  var muted = save.muted;
  if (window.BGM) BGM.setMuted(muted);
  var isAuto = params.get('auto') === '1';
  if (isAuto) document.documentElement.classList.add('autoshot');

  function setCellSize() {
    if (diff === 'expert') document.documentElement.style.setProperty('--cell', window.innerWidth < 560 ? '20px' : '24px');
    else if (diff === 'beginner') document.documentElement.style.setProperty('--cell', window.innerWidth < 560 ? '34px' : '44px');
    else document.documentElement.style.setProperty('--cell', window.innerWidth < 560 ? '24px' : '30px');
  }

  function newGame(d) {
    diff = d; save.diff = d; persist();
    setCellSize();
    var seed = d === 'daily' ? todaySeed() : ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
    w = S.create(seed, d);
    buildBoard(); updateHUD();
    document.querySelectorAll('.diff-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-diff') === d); });
    $('statusMsg').textContent = t('readyMsg');
    show('game');
  }

  function buildBoard() {
    board.innerHTML = ''; cells = [];
    board.style.setProperty('--cols', w.cols);
    for (var i = 0; i < w.board.length; i++) {
      var c = document.createElement('div');
      c.className = 'cell'; c.setAttribute('role', 'gridcell'); c.dataset.i = i;
      c.textContent = '';
      board.appendChild(c); cells.push(c);
    }
  }

  function renderBoard() {
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i], rv = w.revealed[i], fl = w.flagged[i], v = w.board[i];
      var cls = 'cell', txt = '';
      if (rv && v === -1) { cls += i === w.lastMine ? ' boom' : ' mine'; txt = '✹'; }
      else if (!rv && fl) { cls += ' flag'; txt = w.phase === 'lost' && v !== -1 ? '✕ wrong' : '⚑'; if (txt.indexOf('wrong') >= 0) { cls += ' wrong'; txt = '⚑'; } }
      else if (rv) {
        cls += ' open';
        if (v > 0) { cls += ' n' + v; txt = String(v); }
      }
      c.className = cls; c.textContent = txt;
    }
  }

  function updateHUD() {
    $('mineLeft').textContent = String(Math.max(0, w.mines - w.flags)).padStart(3, '0');
    $('timeVal').textContent = (w.timeMs / 1000).toFixed(1).padStart(5, '0');
    $('bvVal').textContent = w.clicks > 0 ? S.threeBV(w) : '—';
    $('effVal').textContent = w.clicks >= 3 ? Math.round(S.efficiency(w) * 100) + '%' : '···';
    var b = save.best[diff];
    $('bestEff').textContent = b && b.eff ? Math.round(b.eff * 100) + '%' : '—';
  }

  function toast(msg) {
    var el = $('toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1400);
  }

  function show(which) {
    $('ovStart').hidden = which !== 'start';
    $('ovResult').hidden = which !== 'result';
    $('ovHelp').hidden = which !== 'help';
  }

  function onReveal(i, isChord) {
    if (!w || w.phase === 'won' || w.phase === 'lost') return;
    var r;
    if (w.phase === 'ready') r = S.firstReveal(w, i);
    else if (isChord) r = S.chord(w, i);
    else r = S.reveal(w, i);
    if (!r || !r.ok) return;
    renderBoard(); updateHUD(); trackWave();
    if (r.hitMine) { w.lastMine = r.mine; renderBoard(); endGame(false); return; }
    $('statusMsg').textContent = t('playMsg');
    if (w.phase === 'won') endGame(true);
  }

  function onFlag(i) {
    if (!w || (w.phase !== 'playing' && w.phase !== 'ready')) return;
    var r = S.toggleFlag(w, i);
    if (!r.ok) return;
    renderBoard(); updateHUD(); trackWave();
    toast(t(r.flagged ? 'toastFlag' : 'toastUnflag'));
  }

  function endGame(won) {
    var eff = S.efficiency(w), bv = S.threeBV(w), sc = S.score(w);
    var isBest = won && (!save.best[diff] || eff > save.best[diff].eff);
    if (isBest) { save.best[diff] = { eff: eff, bv: bv, time: w.timeMs, score: sc }; persist(); }
    $('rEyebrow').textContent = t(won ? 'winEyebrow' : 'winEyebrow');
    $('rTitle').textContent = t(won ? 'winTitle' : 'loseMsg');
    $('rTime').textContent = (w.timeMs / 1000).toFixed(1);
    $('rBv').textContent = bv;
    $('rEff').textContent = Math.round(eff * 100) + '%';
    $('rScore').textContent = sc;
    $('rNewBest').textContent = isBest ? t('newBest') : '';
    $('rNewBest').classList.toggle('off', !isBest);
    $('rEyebrow').style.color = won ? '' : 'var(--red)';
    updateHUD();
    setTimeout(function () { show('result'); }, won ? 650 : 500);
    toast(t(won ? 'toastWin' : 'toastLose'));
  }

  function cellIndexFromEvent(e) {
    var el = e.target.closest ? e.target.closest('.cell') : null;
    return el ? +el.dataset.i : -1;
  }

  function bind() {
    board.addEventListener('click', function (e) {
      var i = cellIndexFromEvent(e); if (i < 0) return;
      if (flagMode) onFlag(i);
      else onReveal(i, false);
    });
    board.addEventListener('dblclick', function (e) {
      var i = cellIndexFromEvent(e); if (i < 0) return;
      if (!flagMode) onReveal(i, true);
    });
    board.addEventListener('contextmenu', function (e) {
      var i = cellIndexFromEvent(e); if (i < 0) return;
      e.preventDefault(); onFlag(i);
    });
    // long-press to flag on touch
    var lp = null;
    board.addEventListener('touchstart', function (e) {
      var i = cellIndexFromEvent(e); if (i < 0) return;
      clearTimeout(lp); lp = setTimeout(function () { onFlag(i); lp = -1; }, 420);
    }, { passive: true });
    board.addEventListener('touchend', function () { clearTimeout(lp); }, { passive: true });
    board.addEventListener('touchmove', function () { clearTimeout(lp); }, { passive: true });

    document.querySelectorAll('.diff-btn').forEach(function (b) {
      b.addEventListener('click', function () { newGame(b.getAttribute('data-diff')); });
    });
    $('btnStart').addEventListener('click', function () { newGame(diff); });
    $('btnAgain').addEventListener('click', function () { newGame(diff); });
    $('btnHome').addEventListener('click', function () { show('start'); });
    $('btnRestart').addEventListener('click', function () { newGame(diff); });
    $('btnHint').addEventListener('click', function () {
      if (!w || w.phase !== 'playing') return;
      var h = S.hint(w);
      if (h < 0) { toast(t('toastNoHint')); return; }
      cells[h].classList.add('hint'); toast(t('toastHint'));
    });
    $('btnFlag').addEventListener('click', function () {
      flagMode = !flagMode;
      $('btnFlag').classList.toggle('on', flagMode);
      $('btnFlag').textContent = t('flagMode').replace('OFF', flagMode ? 'ON' : 'OFF').replace('关', flagMode ? '开' : '关');
    });
    $('btnHelp').addEventListener('click', function () { show('help'); });
    $('btnHelpClose').addEventListener('click', function () { show(w ? 'game' : 'start'); });
    $('btnMute').addEventListener('click', function () {
      muted = !muted; save.muted = muted; persist();
      if (window.BGM) BGM.setMuted(muted);
      $('btnMute').textContent = muted ? '×' : '♪';
      $('btnMute').setAttribute('aria-label', t(muted ? 'unmute' : 'mute'));
    });
    window.addEventListener('resize', setCellSize);
    i18n.mount(function () {
      $('btnMute').textContent = muted ? '×' : '♪';
      $('btnMute').setAttribute('aria-label', t(muted ? 'unmute' : 'mute'));
      $('btnFlag').textContent = t('flagMode');
      if (w && w.phase === 'ready') $('statusMsg').textContent = t('readyMsg');
    });
  }

  function drawWave(now) {
    var W = waveCv.width, H = waveCv.height;
    wctx.clearRect(0, 0, W, H);
    if (!w) return;
    // real data: per-reveal efficiency trace; before play, flat baseline
    var dpr = 1;
    wctx.strokeStyle = 'rgba(74,222,128,.18)'; wctx.lineWidth = 1;
    for (var gx = 0; gx < W; gx += 48) { wctx.beginPath(); wctx.moveTo(gx, 0); wctx.lineTo(gx, H); wctx.stroke(); }
    var n = waveData.length;
    if (n < 2) return;
    wctx.strokeStyle = 'rgba(56,189,248,.85)'; wctx.lineWidth = 1.5;
    wctx.beginPath();
    for (var k = 0; k < n; k++) {
      var x = (k / (n - 1)) * W, y = H - 4 - waveData[k] * (H - 10);
      if (k === 0) wctx.moveTo(x, y); else wctx.lineTo(x, y);
    }
    wctx.stroke();
    // moving scan cursor driven by real time
    var phase = ((w.timeMs || 0) / 900) % 1;
    var sx = phase * W;
    wctx.strokeStyle = 'rgba(74,222,128,.55)';
    wctx.beginPath(); wctx.moveTo(sx, 0); wctx.lineTo(sx, H); wctx.stroke();
  }

  function frame(now) {
    if (last && w) { var dt = Math.min(80, now - last); S.tick(w, dt); }
    last = now;
    if (w && w.phase === 'playing') updateHUD();
    drawWave(now);
    raf = requestAnimationFrame(frame);
  }

  function trackWave() {
    if (!w) return;
    waveData.push(w.clicks > 0 ? Math.min(1, S.efficiency(w)) : 0);
    if (waveData.length > 90) waveData.shift();
  }

  function autoPreview() {
    newGame('intermediate');
    // reveal a few cells for a non-empty screenshot, keep game in progress
    var mid = Math.floor(w.cols * w.rows / 2);
    S.firstReveal(w, mid);
    for (var k = 0; k < 6 && w.phase === 'playing'; k++) S.autoStep(w);
    renderBoard(); updateHUD(); drawWave(0);
    document.querySelectorAll('.overlay').forEach(function (o) { o.hidden = true; });
  }

  bind();
  if (isAuto) autoPreview(); else { show('start'); drawWave(0); }
  raf = requestAnimationFrame(frame);

  window.__SWEEP = {
    state: function () { return w; },
    sim: S,
    newGame: newGame,
    reveal: function (i) { onReveal(i, false); },
    chord: function (i) { onReveal(i, true); },
    flag: function (i) { onFlag(i); },
    hint: function () { return S.hint(w); },
    solveStep: function () {
      if (!w || w.phase !== 'playing') return false;
      var before = w.clicks; S.autoStep(w);
      renderBoard(); updateHUD(); trackWave();
      if (w.phase === 'won') endGame(true);
      return w.clicks !== before;
    },
    solveAll: function () {
      var guard = 0;
      while (w && w.phase === 'playing' && guard++ < 500) {
        if (!S.autoStep(w)) break;
      }
      renderBoard(); updateHUD();
      if (w && w.phase === 'won') endGame(true);
      return w ? w.phase : null;
    },
    setLang: function (l) { i18n.setLang(l); },
    save: save,
    wave: function () { return waveData.slice(); }
  };
})();
