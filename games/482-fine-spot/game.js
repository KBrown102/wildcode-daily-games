/* Fine Spot — two hand-drawn postcards side by side, tap the differences. */
(function () {
  'use strict';
  var S = window.FineSim;
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('game'), ctx = cv.getContext('2d');
  var W = 880, H = 440, PANEW = 440, GAP = 8;
  var params = new URLSearchParams(location.search);
  var DICT = {
    zh: { title:'辨微', brand:'辨微 · FINE SPOT', eyebrow:'安静的观察小游戏', lead:'两张几乎一样的小明信片。仔细看，有些东西变了——在右边那张上点出来。', rule1:'① 对照左边原画与右边的图画。', rule2:'② 在右图点出每一处不同，点错只损失一点点时间。', rule3:'③ 全部找出即收下这张明信片，继续下一趟旅程。', start:'开始寻找', startHint:'鼠标 · 触摸 · 不限时', level:'明信片', score:'得分', found:'已找到', best:'最佳', original:'原画', spot:'找出不同', hintLine:'在右边的图画上点出不同之处', hint:'提示', restart:'重画', progress:'已收集明信片', book:'明信片册', bookSub:'每完成一张，它都会留在你的册子里。', done:'完成', mute:'静音', unmute:'取消静音', clearEyebrow:'找到明信片', clearTitle:'好眼力', next:'下一张明信片', overEyebrow:'整本相册', overTitle:'每张都找到了', foundTotal:'不同之处', again:'再找一遍', home:'首页', newBest:'新纪录', nice:'找到了', miss:'再看看', hintUsed:'提示', sun:'太阳', cloud:'云', hill:'山丘', tree:'树', house:'小屋', boat:'小船', flower:'花', bird:'小鸟', balloon:'气球', fish:'小鱼', p1:'湖畔清晨', p2:'午后小镇', p3:'花园一角', p4:'海边黄昏', p5:'星夜归航', locked:'尚未收集', langTitle:'辨微' },
    en: { title:'Fine Spot', brand:'FINE SPOT', eyebrow:'A QUIET OBSERVATION GAME', lead:'Two little postcards, almost the same. Look closely — something changed. Tap it on the right picture.', rule1:'① Compare the left original with the right picture.', rule2:'② Tap every difference on the right. Wrong taps only cost a little time.', rule3:'③ Find them all to collect the postcard and travel on.', start:'Start looking', startHint:'Mouse · touch · no time limit', level:'POSTCARD', score:'SCORE', found:'FOUND', best:'BEST', original:'ORIGINAL', spot:'FIND THE DIFFERENCES', hintLine:'TAP THE DIFFERENCES ON THE RIGHT PICTURE', hint:'HINT', restart:'RESTART', progress:'POSTCARDS COLLECTED', book:'Postcard album', bookSub:'Every postcard you complete stays in your album.', done:'Done', mute:'Mute', unmute:'Unmute', clearEyebrow:'POSTCARD FOUND', clearTitle:'Well spotted', next:'Next postcard', overEyebrow:'THE WHOLE ALBUM', overTitle:'Every postcard found', foundTotal:'DIFFERENCES', again:'Look again', home:'Home', newBest:'New best', nice:'Found it', miss:'Look again', hintUsed:'Hint', sun:'sun', cloud:'cloud', hill:'hill', tree:'tree', house:'house', boat:'boat', flower:'flower', bird:'bird', balloon:'balloon', fish:'fish', p1:'Lakeside Dawn', p2:'Afternoon Town', p3:'Garden Corner', p4:'Seaside Dusk', p5:'Starlit Return', locked:'Not collected', langTitle:'Fine Spot' },
    es: { title:'Mirada Fina', brand:'MIRADA FINA', eyebrow:'UN JUEGO TRANQUILO DE OBSERVACIÓN', lead:'Dos postales casi iguales. Mira bien: algo cambió. Tócalo en la imagen de la derecha.', rule1:'① Compara la original de la izquierda con la imagen derecha.', rule2:'② Toca cada diferencia a la derecha. Fallar solo cuesta un poco de tiempo.', rule3:'③ Encuentra todas para guardar la postal y seguir el viaje.', start:'Empezar a mirar', startHint:'Ratón · táctil · sin límite de tiempo', level:'POSTAL', score:'PUNTOS', found:'ENCONTRADO', best:'RÉCORD', original:'ORIGINAL', spot:'BUSCA LAS DIFERENCIAS', hintLine:'TOCA LAS DIFERENCIAS EN LA IMAGEN DERECHA', hint:'PISTA', restart:'REINICIAR', progress:'POSTALES RECOGIDAS', book:'Álbum de postales', bookSub:'Cada postal que completas se queda en tu álbum.', done:'Listo', mute:'Silenciar', unmute:'Activar sonido', clearEyebrow:'POSTAL ENCONTRADA', clearTitle:'Buen ojo', next:'Siguiente postal', overEyebrow:'EL ÁLBUM COMPLETO', overTitle:'Todas las postales', foundTotal:'DIFERENCIAS', again:'Mirar de nuevo', home:'Inicio', newBest:'¡Nuevo récord!', nice:'Encontrado', miss:'Mira otra vez', hintUsed:'Pista', sun:'sol', cloud:'nube', hill:'colina', tree:'árbol', house:'casa', boat:'barco', flower:'flor', bird:'pájaro', balloon:'globito', fish:'pez', p1:'Amanecer junto al lago', p2:'Pueblo de tarde', p3:'Rincón del jardín', p4:'Atardecer en la playa', p5:'Regreso estrellado', locked:'Sin recoger', langTitle:'Mirada Fina' },
    pt: { title:'Olhar Fino', brand:'OLHAR FINO', eyebrow:'UM JOGO CALMO DE OBSERVAÇÃO', lead:'Dois cartões quase iguais. Olhe com atenção — algo mudou. Toque na imagem da direita.', rule1:'① Compare o original à esquerda com a imagem à direita.', rule2:'② Toque cada diferença à direita. Errar só custa um pouco de tempo.', rule3:'③ Encontre todas para guardar o cartão e seguir viagem.', start:'Começar a olhar', startHint:'Rato · toque · sem limite de tempo', level:'CARTÃO', score:'PONTOS', found:'ENCONTRADO', best:'RECORDE', original:'ORIGINAL', spot:'ENCONTRE AS DIFERENÇAS', hintLine:'TOQUE NAS DIFERENÇAS NA IMAGEM DIREITA', hint:'DICA', restart:'RECOMEÇAR', progress:'CARTÕES RECOLHIDOS', book:'Álbum de cartões', bookSub:'Cada cartão que completa fica no seu álbum.', done:'Concluir', mute:'Silenciar', unmute:'Ativar som', clearEyebrow:'CARTÃO ENCONTRADO', clearTitle:'Bom olho', next:'Próximo cartão', overEyebrow:'O ÁLBUM INTEIRO', overTitle:'Todos os cartões', foundTotal:'DIFERENÇAS', again:'Olhar de novo', home:'Início', newBest:'Novo recorde!', nice:'Encontrou', miss:'Olhe outra vez', hintUsed:'Dica', sun:'sol', cloud:'nuvem', hill:'morro', tree:'árvore', house:'casa', boat:'barco', flower:'flor', bird:'pássaro', balloon:'balão', fish:'peixe', p1:'Amanhã à beira do lago', p2:'Vila da tarde', p3:'Canto do jardim', p4:'Entardecer na praia', p5:'Regreso estrelado', locked:'Não recolhido', langTitle:'Olhar Fino' },
    ja: { title:'見つけのひととき', brand:'見つけのひととき', eyebrow:'静かな観察ゲーム', lead:'ほとんど同じ二枚の絵はがき。よく見ると、何かが違います。右の絵でタップしてください。', rule1:'① 左のオリジナルと右の絵を見比べましょう。', rule2:'② 右の絵ですべての違いをタップ。外しても少し時間が減るだけです。', rule3:'③ すべて見つけると絵はがきを集めて次へ進みます。', start:'探し始める', startHint:'マウス · タッチ · 時間制限なし', level:'絵はがき', score:'スコア', found:'発見', best:'ベスト', original:'オリジナル', spot:'違いを探す', hintLine:'右の絵の違いをタップしてください', hint:'ヒント', restart:'やり直す', progress:'集めた絵はがき', book:'絵はがき帖', bookSub:'完成した絵はがきはすべてアルバムに残ります。', done:'完了', mute:'ミュート', unmute:'ミュート解除', clearEyebrow:'絵はがきを発見', clearTitle:'いい眼です', next:'次の絵はがき', overEyebrow:'アルバム完成', overTitle:'すべて見つけました', foundTotal:'違いの数', again:'もう一度探す', home:'ホーム', newBest:'新記録', nice:'見つけた', miss:'もう一度', hintUsed:'ヒント', sun:'太陽', cloud:'雲', hill:'丘', tree:'木', house:'家', boat:'ボート', flower:'花', bird:'鳥', balloon:'風船', fish:'魚', p1:'湖畔の夜明け', p2:'午後の町', p3:'庭の片隅', p4:'海辺の夕暮れ', p5:'星降る帰り道', locked:'未収集', langTitle:'見つけのひととき' }
  };
  function localI18n(dict) {
    var langs = ['zh','en','es','pt','ja'], names = {zh:'中文',en:'English',es:'Español',pt:'Português',ja:'日本語'};
    var embedded = params.get('embedded') === '1', lang = params.get('lang');
    if (langs.indexOf(lang) < 0) { try { lang = localStorage.getItem('dg:lang'); } catch (_) {} }
    if (langs.indexOf(lang) < 0) lang = (navigator.language || 'en').toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en';
    var sel = null;
    function t(k) { var r = dict[lang] || dict.zh; return r[k] === undefined ? (dict.zh[k] || k) : r[k]; }
    function apply() {
      document.documentElement.lang = {zh:'zh-CN',en:'en',es:'es',pt:'pt-BR',ja:'ja'}[lang] || lang;
      document.title = t('title');
      document.querySelectorAll('[data-i18n]').forEach(function (e) { e.textContent = t(e.getAttribute('data-i18n')); });
      document.querySelectorAll('[data-i18n-title]').forEach(function (e) { e.title = t(e.getAttribute('data-i18n-title')); });
      document.querySelectorAll('[data-i18n-aria]').forEach(function (e) { e.setAttribute('aria-label', t(e.getAttribute('data-i18n-aria'))); });
      if (sel) sel.value = lang;
    }
    var api = {
      get lang() { return lang; }, embedded: embedded, t: t, apply: apply,
      setLang: function (l) { if (langs.indexOf(l) >= 0) { lang = l; try { localStorage.setItem('dg:lang', lang); } catch (_) {} apply(); if (api.onChange) api.onChange(l); } },
      mount: function (cb) {
        api.onChange = cb;
        if (!embedded) {
          sel = document.createElement('select'); sel.className = 'game-lang-select'; sel.setAttribute('aria-label','Language / 语言');
          langs.forEach(function (l) { var o = document.createElement('option'); o.value = l; o.textContent = names[l]; sel.appendChild(o); });
          sel.addEventListener('change', function () { api.setLang(sel.value); });
          var host = document.querySelector('.top-actions'); if (host) host.insertBefore(sel, host.firstChild); else document.body.appendChild(sel);
        }
        apply(); if (cb) cb(lang);
      }
    };
    return api;
  }
  var i18n = window.GameI18n ? GameI18n.create(DICT) : localI18n(DICT);
  var t = i18n.t;
  var KEY = 'fine_spot_v1';
  var save = { best: 0, album: {}, muted: false };
  try { var raw = localStorage.getItem(KEY); if (raw) { var p = JSON.parse(raw); save.best = p.best || 0; save.album = p.album || {}; save.muted = !!p.muted; } } catch (_) {}
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (_) {} }
  var st = null, running = false, autoMode = false, raf = 0, last = 0, toastUntil = 0, hintPulse = null;
  var muted = save.muted;
  if (window.BGM) BGM.setMuted(muted);
  var POSTCARDS = ['p1','p2','p3','p4','p5'];

  function fit() {
    var sc = Math.min((window.innerWidth || 880) / 880, (window.innerHeight || 900) / 900, 1);
    document.documentElement.style.setProperty('--sc', sc);
    document.documentElement.style.setProperty('--vw', '880px');
  }
  function audio() {
    if (muted) return null;
    try { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; if (!audio.ctx) audio.ctx = new A(); if (audio.ctx.state === 'suspended') audio.ctx.resume(); return audio.ctx; } catch (_) { return null; }
  }
  function tone(freq, dur, type, vol) {
    var a = audio(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.04, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + (dur || 0.2));
    o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + (dur || 0.2));
  }
  function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); toastUntil = performance.now() + 850; }
  function updateHUD() {
    if (!st) return;
    $('levelNo').textContent = (st.level + 1) + ' / ' + S.LEVELS.length;
    $('score').textContent = st.score;
    $('found').textContent = st.found + ' / ' + st.state.diffs.length;
    $('best').textContent = Math.max(save.best, st.score);
    $('hintCount').textContent = st.hintsLeft;
    $('btnHint').disabled = st.hintsLeft <= 0 || st.complete;
    var sec = Math.floor(st.elapsed);
    $('timer').textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
    var pips = '';
    for (var i = 0; i < S.LEVELS.length; i++) pips += '<span class="pip ' + (i <= st.level ? 'on' : '') + '"></span>';
    $('pips').innerHTML = pips;
  }
  function buildBook() {
    var html = POSTCARDS.map(function (id, i) {
      var got = save.album[id];
      var c = got ? 'var(--accent)' : '#cbb994';
      return '<div class="book-row"><i style="background:linear-gradient(150deg,#efe6d2,' + c + ')"></i><span>' + (got ? t(id) : t('locked')) + '</span><b>' + (got ? ('★'.repeat(got)) : '—') + '</b></div>';
    }).join('');
    $('bookList').innerHTML = html;
  }
  function start() {
    st = S.create((Date.now() % 100000) + 1);
    save.best = Math.max(save.best, 0);
    running = true; autoMode = false; last = performance.now(); hintPulse = null;
    $('ovStart').hidden = true; $('ovClear').hidden = true; $('ovOver').hidden = true; $('ovBook').hidden = true;
    updateHUD(); render();
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function home() { running = false; cancelAnimationFrame(raf); raf = 0; st = null; $('ovOver').hidden = true; $('ovClear').hidden = true; $('ovStart').hidden = false; }
  function next() {
    if (!S.nextLevel(st)) { finish(); return; }
    hintPulse = null; $('ovClear').hidden = true;
    running = true; last = performance.now(); updateHUD(); render();
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function finish() {
    running = false; cancelAnimationFrame(raf); raf = 0;
    var isBest = st.score > save.best;
    if (isBest) save.best = st.score;
    persist();
    $('rScore').textContent = st.score; $('rFound').textContent = st.totalFound; $('rBest').textContent = save.best;
    $('rBest2').textContent = isBest ? t('newBest') : '';
    $('ovOver').hidden = false;
  }
  function onClear() {
    running = false;
    var stars = S.stars(st);
    save.album[POSTCARDS[st.level]] = Math.max(save.album[POSTCARDS[st.level]] || 0, stars);
    save.best = Math.max(save.best, st.score); persist();
    $('clearStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('clearLine').textContent = t(POSTCARDS[st.level]) + ' · ' + st.score;
    $('btnNext').textContent = (st.level >= S.LEVELS.length - 1) ? t('home') : t('next');
    $('ovClear').hidden = false;
    [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { tone(f, 0.22); }, i * 90); });
  }
  function pointerPos(e) {
    var rect = cv.getBoundingClientRect();
    var cx = (e.clientX - rect.left) / rect.width * W;
    var cy = (e.clientY - rect.top) / rect.height * H;
    // 只在右图区域判定
    if (cx < PANEW + GAP) return null;
    var lx = (cx - PANEW - GAP) / PANEW;
    var ly = cy / H;
    return { x: lx, y: ly };
  }
  function handleTap(e) {
    if (!st || !running || st.complete) return;
    e.preventDefault();
    var p = pointerPos(e);
    if (!p) return;
    var res = S.hit(st, p.x, p.y, 0.072);
    if (res.hit) {
      tone(440 + st.found * 70, 0.14);
      toast(t('nice') + ' +' + 100);
      if (st.complete) { updateHUD(); render(); setTimeout(onClear, 420); }
    } else {
      tone(180, 0.09, 'triangle', 0.025);
      if (res.dist < 0.15) toast(t('miss'));
    }
    updateHUD(); render();
  }
  function useHint() {
    if (!st || !running || st.complete) return;
    var d = S.useHint(st);
    if (d) { hintPulse = { x: d.x, y: d.y, until: performance.now() + 1600 }; tone(330, 0.16); toast(t('hintUsed')); updateHUD(); render(); }
  }
  function frame(now) {
    if (!running) { raf = 0; return; }
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!autoMode) S.update(st, dt);
    if (hintPulse && now > hintPulse.until) hintPulse = null;
    if (toastUntil && now > toastUntil) { $('toast').classList.remove('on'); toastUntil = 0; }
    render();
    raf = requestAnimationFrame(frame);
  }
  window.__FINE = {
    state: function () { return st; }, start: start, next: next, home: home,
    tap: function (x, y) { if (!st) return null; return S.hit(st, x, y, 0.072); },
    level: function (n) { if (!st) return; st.level = n; st.state = S.buildLevel(n, st.seed); st.found = 0; st.mistakes = 0; st.hintsLeft = S.LEVELS[n].hint; st.elapsed = 0; st.complete = false; updateHUD(); render(); },
    hint: useHint, stars: function () { return S.stars(st); }, sim: S, render: render,
    auto: function () { autoPreview(); }
  };
  function autoPreview() {
    st = S.create(482); st.level = 2; st.state = S.buildLevel(2, 482);
    // 自动找两处，定格一个"进行中"的漂亮画面
    st.state.diffs[0].found = true; st.found = 1; st.score = 135;
    st.state.diffs[1].found = true; st.found = 2; st.score = 270;
    st.elapsed = 8.4; st.complete = false;
    running = false; autoMode = true;
    document.documentElement.classList.add('autoshot');
    $('ovStart').hidden = true; $('ovClear').hidden = true; $('ovOver').hidden = true; $('ovBook').hidden = true;
    render();
  }

  // ===================== 程序化明信片绘制 =====================
  var C = S.PALETTE;
  function hex2rgba(hex, a) {
    var h = hex.replace('#','');
    var r = parseInt(h.substring(0,2),16), g = parseInt(h.substring(2,4),16), b = parseInt(h.substring(4,6),16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  function sceneBackground(g, theme, w, h) {
    var grad = g.createLinearGradient(0, 0, 0, h);
    var skies = [
      ['#f6d9a0','#f3ead7'], ['#f3e2c0','#ead9b8'], ['#d9e4d0','#eef0dd'], ['#f4c98f','#e8b98f'], ['#5a6a8c','#2f3a5c']
    ];
    var sk = skies[theme % skies.length];
    grad.addColorStop(0, sk[0]); grad.addColorStop(1, sk[1]);
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    // 远山
    g.fillStyle = hex2rgba(C[theme % C.length], 0.20);
    g.beginPath(); g.moveTo(0, h * 0.62);
    for (var i = 0; i <= 6; i++) {
      var x = i / 6 * w, y = h * (0.48 + 0.10 * Math.abs(Math.sin(i * 1.7 + theme)));
      g.lineTo(x, y);
    }
    g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
    // 地面/水面
    g.fillStyle = hex2rgba(C[(theme + 3) % C.length], 0.16);
    g.fillRect(0, h * 0.72, w, h * 0.28);
  }
  function drawObject(g, o, w, h, theme) {
    var x = o.x * w, y = o.y * h, s = o.s * (Math.min(w, h) / 440) * 34;
    var col = C[o.c % C.length];
    g.save();
    g.translate(x, y);
    if (o.flip) g.scale(-1, 1);
    // 手绘描边风格
    g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = 2.4; g.strokeStyle = 'rgba(58,50,38,0.72)';
    switch (o.kind) {
      case 'sun':
        g.fillStyle = col; g.beginPath(); g.arc(0, 0, s * 0.42, 0, Math.PI * 2); g.fill(); g.stroke();
        g.strokeStyle = hex2rgba(col, 0.55); g.lineWidth = 2;
        for (var a = 0; a < 8; a++) { var an = a / 8 * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(an) * s * 0.55, Math.sin(an) * s * 0.55); g.lineTo(Math.cos(an) * s * 0.78, Math.sin(an) * s * 0.78); g.stroke(); }
        break;
      case 'cloud':
        g.fillStyle = '#ffffff'; g.beginPath();
        g.arc(-s * 0.34, s * 0.05, s * 0.28, 0, Math.PI * 2);
        g.arc(0, -s * 0.12, s * 0.38, 0, Math.PI * 2);
        g.arc(s * 0.36, s * 0.06, s * 0.26, 0, Math.PI * 2);
        g.fill(); g.stroke();
        break;
      case 'hill':
        g.fillStyle = hex2rgba(col, 0.85); g.beginPath();
        g.moveTo(-s, s * 0.3); g.quadraticCurveTo(0, -s * 0.5, s, s * 0.3); g.closePath(); g.fill(); g.stroke();
        break;
      case 'tree':
        g.fillStyle = '#8a6b4a'; g.fillRect(-s * 0.09, s * 0.05, s * 0.18, s * 0.5); g.strokeRect(-s * 0.09, s * 0.05, s * 0.18, s * 0.5);
        g.fillStyle = col; g.beginPath(); g.arc(0, -s * 0.12, s * 0.42, 0, Math.PI * 2); g.fill(); g.stroke();
        break;
      case 'house':
        g.fillStyle = '#f0e2c4'; g.fillRect(-s * 0.36, -s * 0.05, s * 0.72, s * 0.55); g.strokeRect(-s * 0.36, -s * 0.05, s * 0.72, s * 0.55);
        g.fillStyle = col; g.beginPath(); g.moveTo(-s * 0.45, -s * 0.05); g.lineTo(0, -s * 0.5); g.lineTo(s * 0.45, -s * 0.05); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#8a6b4a'; g.fillRect(-s * 0.09, s * 0.16, s * 0.18, s * 0.34);
        break;
      case 'boat':
        g.fillStyle = col; g.beginPath(); g.moveTo(-s * 0.46, s * 0.12); g.lineTo(s * 0.46, s * 0.12); g.lineTo(s * 0.3, s * 0.4); g.lineTo(-s * 0.3, s * 0.4); g.closePath(); g.fill(); g.stroke();
        g.strokeStyle = 'rgba(58,50,38,0.72)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, s * 0.1); g.lineTo(0, -s * 0.55); g.stroke();
        g.fillStyle = '#f7f0df'; g.beginPath(); g.moveTo(s * 0.02, -s * 0.5); g.lineTo(s * 0.36, -s * 0.12); g.lineTo(s * 0.02, -s * 0.12); g.closePath(); g.fill(); g.stroke();
        break;
      case 'flower':
        g.strokeStyle = '#5c7a4a'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, s * 0.1); g.lineTo(0, s * 0.5); g.stroke();
        g.fillStyle = col;
        for (var p = 0; p < 5; p++) { var pa = p / 5 * Math.PI * 2; g.beginPath(); g.arc(Math.cos(pa) * s * 0.18, -s * 0.1 + Math.sin(pa) * s * 0.18, s * 0.15, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = '#f2c356'; g.beginPath(); g.arc(0, -s * 0.1, s * 0.12, 0, Math.PI * 2); g.fill(); g.stroke();
        break;
      case 'bird':
        g.fillStyle = col; g.beginPath();
        g.moveTo(-s * 0.4, 0); g.quadraticCurveTo(-s * 0.15, -s * 0.34, 0, 0); g.quadraticCurveTo(s * 0.15, -s * 0.34, s * 0.4, 0);
        g.quadraticCurveTo(0, s * 0.22, -s * 0.4, 0); g.fill(); g.stroke();
        break;
      case 'balloon':
        g.strokeStyle = 'rgba(58,50,38,0.5)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, s * 0.3); g.quadraticCurveTo(s * 0.1, s * 0.55, 0, s * 0.8); g.stroke();
        g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, s * 0.3, s * 0.38, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        break;
      case 'fish':
        g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, s * 0.4, s * 0.24, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(s * 0.36, 0); g.lineTo(s * 0.62, -s * 0.22); g.lineTo(s * 0.62, s * 0.22); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#2b2419'; g.beginPath(); g.arc(-s * 0.2, -s * 0.04, s * 0.04, 0, Math.PI * 2); g.fill();
        break;
    }
    g.restore();
  }
  function drawScene(g, objs, ox, theme, diffs, side) {
    g.save();
    g.beginPath(); g.rect(ox, 0, PANEW, H); g.clip();
    g.translate(ox, 0);
    sceneBackground(g, theme, PANEW, H);
    // 按 y 排序让遮挡自然
    var sorted = objs.slice().sort(function (a, b) { return a.y - b.y; });
    sorted.forEach(function (o) { drawObject(g, o, PANEW, H, theme); });
    // 已找到的差异点圈出（只画在右图）
    if (side === 'B' && diffs) {
      diffs.forEach(function (d) {
        if (!d.found) return;
        g.save();
        g.strokeStyle = 'rgba(196,85,59,0.92)'; g.lineWidth = 3;
        g.beginPath(); g.arc(d.x * PANEW, d.y * H, 26, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.5;
        g.beginPath(); g.arc(d.x * PANEW, d.y * H, 26, 0, Math.PI * 2); g.stroke();
        g.restore();
      });
    }
    if (side === 'B' && hintPulse) {
      var pulse = 22 + 8 * Math.sin(performance.now() / 140);
      g.save(); g.strokeStyle = 'rgba(78,141,124,0.9)'; g.lineWidth = 3; g.setLineDash([6, 6]);
      g.beginPath(); g.arc(hintPulse.x * PANEW, hintPulse.y * H, pulse, 0, Math.PI * 2); g.stroke(); g.restore();
    }
    g.restore();
  }
  function render() {
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#efe6d2'; ctx.fillRect(0, 0, W, H);
    if (st) {
      var theme = st.level;
      drawScene(ctx, st.state.sceneA, 0, theme, null, 'A');
      drawScene(ctx, st.state.sceneB, PANEW + GAP, theme, st.state.diffs, 'B');
      // 中缝
      ctx.fillStyle = '#d8c9a6'; ctx.fillRect(PANEW, 0, GAP, H);
    }
    ctx.restore();
  }

  $('btnStart').addEventListener('click', start);
  $('btnAgain').addEventListener('click', start);
  $('btnNext').addEventListener('click', function () { if (st && st.level >= S.LEVELS.length - 1) home(); else next(); });
  $('btnHome').addEventListener('click', home);
  $('btnReset').addEventListener('click', function () { if (st) { S.nextLevel; st.state = S.buildLevel(st.level, st.seed + Math.floor(Math.random()*9999)); st.found = 0; st.mistakes = 0; st.complete = false; st.elapsed = 0; st.hintsLeft = S.LEVELS[st.level].hint; hintPulse = null; updateHUD(); render(); } });
  $('btnHint').addEventListener('click', useHint);
  $('btnBook').addEventListener('click', function () { buildBook(); $('ovBook').hidden = false; });
  $('btnBookClose').addEventListener('click', function () { $('ovBook').hidden = true; });
  $('btnBookDone').addEventListener('click', function () { $('ovBook').hidden = true; });
  $('btnMute').addEventListener('click', function () { muted = !muted; save.muted = muted; persist(); if (window.BGM) BGM.setMuted(muted); $('btnMute').textContent = muted ? '×' : '♪'; $('btnMute').setAttribute('aria-label', t(muted ? 'unmute' : 'mute')); });
  cv.addEventListener('pointerdown', handleTap);
  cv.addEventListener('touchstart', function (e) { var tp = e.changedTouches[0]; if (tp) handleTap({ clientX: tp.clientX, clientY: tp.clientY, preventDefault: function () { e.preventDefault(); } }); }, { passive: false });
  window.addEventListener('resize', fit);
  i18n.mount(function () {
    $('btnMute').textContent = muted ? '×' : '♪';
    updateHUD(); render();
  });
  fit();
  if (params.get('auto') === '1') autoPreview();
  else render();
})();
