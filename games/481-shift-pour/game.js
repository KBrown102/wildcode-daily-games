/* Shift Pour — Canvas bar world + DOM service UI. */
(function () {
  'use strict';
  var S = window.ShiftSim;
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('game'), ctx = cv.getContext('2d'), stage = $('stage');
  var IKEYS = Object.keys(S.INGREDIENTS);
  var RKEYS = S.RECIPES.map(function (r) { return r.id; });
  var DICT = {
    zh: {
      title:'夜班调酒', brand:'夜班调酒', eyebrow:'一间小吧台的计时游戏', lead:'看单、稳手倒酒，在光圈里松手摇合。把这个夜晚调成刚刚好。', rule1:'① 按住酒瓶倒酒，配方标的是准确毫升数。', rule2:'② 选对冰块。按住摇合，在光圈最亮处松手。', rule3:'③ 90 秒打烊前出杯。好饮品会累积「顺流」倍率。', start:'开门营业', startHint:'鼠标 · 触摸 · 每班 90 秒', score:'小费', best:'最佳', shift:'班次', combo:'顺流', order:'点单', ice:'冰块', lastDrink:'上一杯', pourHint:'按住酒瓶开始倒酒', addIce:'加冰', reset:'倒掉', shake:'按住摇合', serve:'出杯', releaseZone:'在亮区松手', overEyebrow:'最后一杯', overTitle:'今晚打烊', served:'出杯', bestFlow:'最高顺流', again:'再开一班', home:'首页', book:'配方册', bookSub:'每杯酒都会留下一枚永久品质印章。', done:'完成', mute:'静音', unmute:'取消静音', newBest:'新纪录', perfect:'完美摇合', good:'顺利出杯', locked:'尚未调制', ml:'毫升', empty:'空杯', over:'打烊', needIce:'先加冰', needShake:'还没摇合', poured:'已倒', noDrink:'空杯不能摇', dumped:'已倒掉', langTitle:'夜班调酒',
      sea:'海风', sunset:'落日', berry:'莓夜', cola:'可乐岛', tonic:'通宁花园', garden:'庭院', island:'海岛', night:'深夜',
      gin:'金酒', lime:'青柠', soda:'苏打', rum:'朗姆', colaB:'可乐', berryB:'莓果', orange:'橙汁', tonicB:'通宁'
    },
    en: {
      title:'Shift Pour', brand:'SHIFT POUR', eyebrow:'A TINY BAR TIMING GAME', lead:'Read the order. Pour with a steady hand. Catch the glow, then serve the night.', rule1:'① Hold a bottle to pour. Each recipe lists exact millilitres.', rule2:'② Match the ice. Hold SHAKE, then release while the marker glows.', rule3:'③ Serve before the 90-second shift ends. Good drinks build FLOW.', start:'Open the bar', startHint:'Mouse · touch · 90 second shift', score:'TIPS', best:'BEST', shift:'SHIFT', combo:'FLOW', order:'ORDER', ice:'ICE', lastDrink:'LAST DRINK', pourHint:'HOLD A BOTTLE TO POUR', addIce:'ICE', reset:'DUMP', shake:'HOLD TO SHAKE', serve:'SERVE', releaseZone:'RELEASE IN THE GLOW', overEyebrow:'LAST CALL', overTitle:'Shift complete', served:'SERVED', bestFlow:'BEST FLOW', again:'Another shift', home:'Home', book:'Recipe book', bookSub:'Every drink you serve earns a permanent quality stamp.', done:'Done', mute:'Mute', unmute:'Unmute', newBest:'New best', perfect:'Perfect shake', good:'Served', locked:'Not mixed yet', ml:'ml', empty:'Empty glass', over:'Closed', needIce:'Add ice first', needShake:'Shake it first', poured:'Poured', noDrink:'Nothing to shake', dumped:'Dumped',
      sea:'Sea Breeze', sunset:'Sunset', berry:'Berry Night', cola:'Cola Island', tonic:'Tonic Garden', garden:'Garden Fizz', island:'Island Rum', night:'After Dark',
      gin:'Gin', lime:'Lime', soda:'Soda', rum:'Rum', colaB:'Cola', berryB:'Berry', orange:'Orange', tonicB:'Tonic'
    },
    es: {
      title:'Turno de Bar', brand:'TURNO DE BAR', eyebrow:'UN PEQUEÑO JUEGO DE PACIENCIA', lead:'Lee el pedido. Sirve con pulso firme. Atrapa el brillo y sirve la noche.', rule1:'① Mantén una botella para servir. La receta indica los mililitros.', rule2:'② Acierta el hielo. Mantén AGITAR y suelta en la zona brillante.', rule3:'③ Sirve antes de 90 segundos. Los buenos tragos crean RACHA.', start:'Abrir el bar', startHint:'Ratón · táctil · turno de 90 segundos', score:'PROPINAS', best:'RÉCORD', shift:'TURNO', combo:'RACHA', order:'PEDIDO', ice:'HIELO', lastDrink:'ÚLTIMO TRAGO', pourHint:'MANTÉN UNA BOTELLA PARA SERVIR', addIce:'HIELO', reset:'VACIAR', shake:'MANTÉN PARA AGITAR', serve:'SERVIR', releaseZone:'SUELTA EN EL BRILLO', overEyebrow:'ÚLTIMA RONDA', overTitle:'Turno terminado', served:'SERVIDOS', bestFlow:'MEJOR RACHA', again:'Otro turno', home:'Inicio', book:'Recetario', bookSub:'Cada trago deja una marca permanente de calidad.', done:'Listo', mute:'Silenciar', unmute:'Activar sonido', newBest:'¡Nuevo récord!', perfect:'Agitado perfecto', good:'Servido', locked:'Aún sin preparar', ml:'ml', empty:'Vaso vacío', over:'Cerrado', needIce:'Añade hielo', needShake:'Agítalo primero', poured:'Servido', noDrink:'No hay nada que agitar', dumped:'Vaciado',
      sea:'Brisa Marina', sunset:'Atardecer', berry:'Noche de Frutos Rojos', cola:'Isla de Cola', tonic:'Jardín Tónica', garden:'Jardín Burbuja', island:'Ron Isla', night:'Noche Oscura',
      gin:'Ginebra', lime:'Lima', soda:'Soda', rum:'Ron', colaB:'Cola', berryB:'Frutos rojos', orange:'Naranja', tonicB:'Tónica'
    },
    pt: {
      title:'Turno do Bar', brand:'TURNO DO BAR', eyebrow:'UM PEQUENO JOGO DE TEMPO', lead:'Leia o pedido. Sirva com mão firme. Pegue o brilho e sirva a noite.', rule1:'① Segure uma garrafa para servir. A receita mostra os mililitros.', rule2:'② Acerte o gelo. Segure MEXER e solte na zona brilhante.', rule3:'③ Sirva antes de 90 segundos. Bons drinks criam SEQUÊNCIA.', start:'Abrir o bar', startHint:'Rato · toque · turno de 90 segundos', score:'GORJETAS', best:'RECORDE', shift:'TURNO', combo:'SEQUÊNCIA', order:'PEDIDO', ice:'GELO', lastDrink:'ÚLTIMO DRINK', pourHint:'SEGURE UMA GARRAFA PARA SERVIR', addIce:'GELO', reset:'DESPEJAR', shake:'SEGURE PARA MEXER', serve:'SERVIR', releaseZone:'SOLTE NO BRILHO', overEyebrow:'ÚLTIMA RODADA', overTitle:'Turno encerrado', served:'SERVIDOS', bestFlow:'MELHOR SEQUÊNCIA', again:'Outro turno', home:'Início', book:'Livro de receitas', bookSub:'Cada drink deixa um selo permanente de qualidade.', done:'Concluir', mute:'Silenciar', unmute:'Ativar som', newBest:'Novo recorde!', perfect:'Mexido perfeito', good:'Servido', locked:'Ainda não preparado', ml:'ml', empty:'Copo vazio', over:'Fechado', needIce:'Adicione gelo', needShake:'Mexa primeiro', poured:'Servido', noDrink:'Nada para mexer', dumped:'Despejado',
      sea:'Brisa do Mar', sunset:'Pôr do Sol', berry:'Noite de Frutas', cola:'Ilha de Cola', tonic:'Jardim Tónica', garden:'Jardim Efervescente', island:'Rum da Ilha', night:'Noite Escura',
      gin:'Gin', lime:'Lima', soda:'Soda', rum:'Rum', colaB:'Cola', berryB:'Frutas', orange:'Laranja', tonicB:'Tónica'
    },
    ja: {
      title:'夜のバーテンダー', brand:'夜のバーテンダー', eyebrow:'小さなバーのタイミングゲーム', lead:'注文を読み、ゆっくり注ぐ。光る範囲で手を離して、夜を仕上げよう。', rule1:'① ボトルを押し続けて注ぐ。レシピには正確な ml が書かれています。', rule2:'② 氷を合わせる。シェイクを押し続け、光る範囲で離します。', rule3:'③ 90 秒の営業時間内に出杯。良いカクテルで FLOW が上がります。', start:'営業開始', startHint:'マウス · タッチ · 90 秒', score:'チップ', best:'ベスト', shift:'営業', combo:'フロー', order:'注文', ice:'氷', lastDrink:'前の一杯', pourHint:'ボトルを押し続けて注ぐ', addIce:'氷', reset:'捨てる', shake:'押してシェイク', serve:'出す', releaseZone:'光る範囲で離す', overEyebrow:'ラストオーダー', overTitle:'営業終了', served:'提供数', bestFlow:'最大フロー', again:'もう一度営業', home:'ホーム', book:'レシピ帳', bookSub:'提供したカクテルに品質のスタンプが残ります。', done:'完了', mute:'ミュート', unmute:'ミュート解除', newBest:'新記録', perfect:'完璧なシェイク', good:'提供しました', locked:'未作成', ml:'ml', empty:'空のグラス', over:'閉店', needIce:'氷を入れてください', needShake:'先にシェイク', poured:'注ぎました', noDrink:'シェイクするものなし', dumped:'捨てました',
      sea:'シーブリーズ', sunset:'サンセット', berry:'ベリーナイト', cola:'コーラアイランド', tonic:'トニックガーデン', garden:'ガーデンフィズ', island:'アイランドラム', night:'アフターダーク',
      gin:'ジン', lime:'ライム', soda:'ソーダ', rum:'ラム', colaB:'コーラ', berryB:'ベリー', orange:'オレンジ', tonicB:'トニック'
    }
  };
  var params = new URLSearchParams(location.search);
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
  var KEY = 'shift_pour_v1';
  var save = { best:0, codex:{}, muted:false };
  try { var raw = localStorage.getItem(KEY); if (raw) { var p = JSON.parse(raw); save.best = p.best || 0; save.codex = p.codex || {}; save.muted = !!p.muted; } } catch (_) {}
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (_) {} }
  var st = null, running = false, autoMode = false, raf = 0, last = 0, acc = 0;
  var muted = save.muted, toastUntil = 0, buttonShake = false, keyShake = false, lastPoints = 0;
  if (window.BGM) BGM.setMuted(muted);
  function fit() {
    var sc = Math.min((window.innerWidth || 720) / 720, (window.innerHeight || 1280) / 1280, 1);
    document.documentElement.style.setProperty('--sc', sc);
    document.documentElement.style.setProperty('--vw', '720px');
    var vw = stage.clientWidth || 720, vh = stage.clientHeight || 650;
    var cs = Math.min(vw / 720, vh / 650);
    cv.style.width = (720 * cs) + 'px'; cv.style.height = (650 * cs) + 'px';
  }
  function audio() {
    if (muted) return null;
    try { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; if (!audio.ctx) audio.ctx = new A(); if (audio.ctx.state === 'suspended') audio.ctx.resume(); return audio.ctx; } catch (_) { return null; }
  }
  function tone(freq, dur, type, vol) {
    var a = audio(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.035, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + (dur || 0.2));
    o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + (dur || 0.2));
  }
  function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); toastUntil = performance.now() + 950; }
  function buildControls() {
    $('bottles').innerHTML = IKEYS.map(function (k) {
      var c = S.INGREDIENTS[k].color;
      return '<button class="bottle" data-key="' + k + '" style="--c:' + c + '"><span class="bottle-icon"></span><span class="bname" data-bname="' + k + '">' + t(k) + '</span><span class="bml" data-bml="' + k + '">0 ml</span></button>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('.bottle'), function (b) {
      var key = b.getAttribute('data-key');
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); if (S.beginPour(st, key)) { b.classList.add('on'); tone(330, .08, 'sine', .02); if (b.setPointerCapture) try { b.setPointerCapture(e.pointerId); } catch (_) {} } });
      b.addEventListener('pointerup', function () { S.stopPour(st); b.classList.remove('on'); });
      b.addEventListener('pointercancel', function () { S.stopPour(st); b.classList.remove('on'); });
      b.addEventListener('touchstart', function (e) { e.preventDefault(); if (S.beginPour(st, key)) b.classList.add('on'); }, {passive:false});
      b.addEventListener('touchend', function (e) { e.preventDefault(); S.stopPour(st); b.classList.remove('on'); }, {passive:false});
    });
    $('iceChips').innerHTML = [0,1,2,3].map(function (n) { return '<button class="chip" data-ice="' + n + '">' + n + '</button>'; }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (b) {
      b.addEventListener('click', function () { if (S.setIce(st, +b.getAttribute('data-ice'))) { tone(620 + st.glass.ice * 60, .1); updateHUD(); } });
    });
  }
  var orderCache = '';
  function updateOrder() {
    if (!st) return;
    var r = st.order, sig = r.id + ':' + i18n.lang;
    if (sig !== orderCache) {
      orderCache = sig;
      $('drinkName').textContent = t(r.id);
      $('recipeList').innerHTML = Object.keys(r.parts).map(function (k) {
        return '<div class="recipe-row" data-rkey="' + k + '" style="color:' + S.INGREDIENTS[k].color + '"><i style="background:currentColor"></i><span>' + t(k) + '</span><b></b></div>';
      }).join('');
      IKEYS.forEach(function (k) { var e = document.querySelector('[data-bname="' + k + '"]'); if (e) e.textContent = t(k); });
    }
    $('orderNo').textContent = String(st.served + 1).padStart(2, '0');
    Object.keys(r.parts).forEach(function (k) {
      var row = document.querySelector('[data-rkey="' + k + '"]'); if (!row) return;
      var got = Math.round(st.glass.ml[k] || 0), target = r.parts[k];
      row.classList.toggle('ok', Math.abs(got - target) <= 8);
      row.querySelector('b').textContent = got + ' / ' + target + ' ml';
    });
    $('iceTarget').textContent = st.glass.ice + ' / ' + r.ice;
  }
  function updateHUD() {
    if (!st) return;
    $('score').textContent = st.score; $('best').textContent = save.best;
    $('time').textContent = Math.floor(st.time / 60) + ':' + String(Math.ceil(st.time % 60)).padStart(2, '0');
    $('combo').textContent = '×' + (1 + Math.min(4, Math.max(0, st.combo - 1)) * .25);
    $('fillText').textContent = Math.round(S.totalGlass(st)) + ' / ' + S.CAPACITY + ' ml';
    IKEYS.forEach(function (k) { var e = document.querySelector('[data-bml="' + k + '"]'); if (e) e.textContent = Math.round(st.glass.ml[k] || 0) + ' ml'; });
    Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (e) { e.classList.toggle('on', +e.getAttribute('data-ice') === st.glass.ice); });
    Array.prototype.forEach.call(document.querySelectorAll('.bottle'), function (e) {
      var k = e.getAttribute('data-key'), target = st.order.parts[k] || 80;
      e.style.setProperty('--pour', Math.min(100, (st.glass.ml[k] || 0) / target * 100) + '%');
    });
    $('btnServe').disabled = !st.glass.shaken;
    if (st.shake) $('meterCursor').style.left = (st.shake.cursor * 100) + '%';
    else $('meterCursor').style.left = '0%';
    $('btnShake').classList.toggle('on', !!st.shake);
    $('btnShake').querySelector('i').style.width = st.shake ? Math.min(100, st.shake.t / 4.8 * 100) + '%' : '0%';
    updateOrder();
  }
  function start() {
    st = S.create((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
    running = true; autoMode = false; acc = 0; last = performance.now(); lastPoints = st.score;
    $('ovStart').hidden = true; $('ovOver').hidden = true; $('ovBook').hidden = true;
    $('lastQuality').textContent = '—'; $('lastTip').textContent = '';
    updateHUD(); tone(523, .25); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function home() { running = false; cancelAnimationFrame(raf); st = null; $('ovOver').hidden = true; $('ovStart').hidden = false; }
  function finish() {
    if (!st || st.over) return;
    st.over = true; running = false;
    var isBest = st.score > save.best; if (isBest) { save.best = st.score; }
    Object.keys(st.codex).forEach(function (k) { save.codex[k] = Math.max(save.codex[k] || 0, st.codex[k]); });
    persist();
    $('rScore').textContent = st.score; $('rServed').textContent = st.served;
    $('rCombo').textContent = '×' + (1 + Math.min(4, Math.max(0, st.bestCombo - 1)) * .25);
    $('rBest').textContent = isBest ? t('newBest') : t('best') + ' ' + save.best;
    $('ovOver').hidden = false; tone(659, .55);
  }
  function serve() {
    var r = S.serve(st); if (!r) return;
    lastPoints = st.score;
    $('lastQuality').textContent = Math.round(r.q * 100) + '%';
    $('lastTip').textContent = '+' + r.points;
    toast(r.perfect ? t('perfect') : t('good'));
    tone(r.perfect ? 880 : 659, .35); updateHUD();
  }
  function dump() { if (!st) return; S.resetGlass(st); toast(t('dumped')); tone(220, .16); updateHUD(); }
  function showBook() {
    running = false; cancelAnimationFrame(raf);
    var counts = Object.assign({}, save.codex, st && st.codex || {});
    $('bookList').innerHTML = S.RECIPES.map(function (r) {
      var best = counts[r.id], c = S.INGREDIENTS[Object.keys(r.parts)[0]].color;
      return '<div class="book-row"><i style="--c:' + c + '"></i><span>' + t(r.id) + '</span><b>' + (best === undefined ? t('locked') : Math.round(best * 100) + '%') + '</b></div>';
    }).join('');
    $('ovBook').hidden = false;
  }
  function closeBook() { $('ovBook').hidden = true; if (st && !st.over) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) {
    if (!running || !st) return;
    var dt = Math.min(.05, (now - last) / 1000 || 0); last = now; acc += dt;
    while (acc >= S.STEP) {
      S.update(st, S.STEP);
      if (st.score > lastPoints) lastPoints = st.score;
      if (st.over) { finish(); break; }
      acc -= S.STEP;
    }
    updateHUD(); render(now / 1000);
    if (toastUntil && now > toastUntil) { $('toast').classList.remove('on'); toastUntil = 0; }
    if (running) raf = requestAnimationFrame(frame);
  }
  function rr(x,y,w,h,r) { ctx.beginPath(); ctx.roundRect(x,y,w,h,r); }
  function drawBackground(t) {
    var g = ctx.createLinearGradient(0,0,0,650); g.addColorStop(0,'#20162c'); g.addColorStop(.65,'#382039'); g.addColorStop(1,'#17131f');
    ctx.fillStyle = g; ctx.fillRect(0,0,720,650);
    ctx.fillStyle = '#130f1c'; ctx.fillRect(0,410,720,240);
    ctx.fillStyle = '#5a3548'; ctx.fillRect(0,398,720,15); ctx.fillStyle = '#aa6b65'; ctx.fillRect(0,398,720,3);
    for (var s = 0; s < 2; s++) {
      var y = 74 + s * 128; ctx.fillStyle = '#3c2639'; ctx.fillRect(0,y,720,10);
      for (var b = 0; b < 13; b++) {
        var x = 18 + b * 57, h = 44 + (b * 17 % 35), c = ['#7b4b57','#52766f','#b47b4e','#5e4975'][(b+s)%4];
        ctx.fillStyle = c; rr(x,y-h,30,h,6); ctx.fill(); ctx.fillStyle = '#ead8b966'; ctx.fillRect(x+6,y-h+12,18,5);
        ctx.fillStyle = '#17131f'; ctx.fillRect(x+9,y-h-10,12,11);
      }
    }
    for (var l = 0; l < 3; l++) {
      var lx = 120 + l * 240; ctx.strokeStyle = '#b98b69'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(lx,0); ctx.lineTo(lx,72); ctx.stroke();
      var lg = ctx.createRadialGradient(lx,95,3,lx,95,100); lg.addColorStop(0,'#ffd69555'); lg.addColorStop(1,'#ffd69500'); ctx.fillStyle = lg; ctx.fillRect(lx-100,30,200,160);
      ctx.fillStyle = '#4b3140'; ctx.beginPath(); ctx.moveTo(lx-30,72); ctx.lineTo(lx+30,72); ctx.lineTo(lx+42,104); ctx.lineTo(lx-42,104); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#f5cc89'; ctx.beginPath(); ctx.ellipse(lx,104,39,7,0,0,7); ctx.fill();
    }
    ctx.fillStyle = '#251b2d'; ctx.beginPath(); ctx.moveTo(600,650); ctx.lineTo(600,350); ctx.quadraticCurveTo(655,310,710,350); ctx.lineTo(710,650); ctx.fill();
    for (var p = 0; p < 7; p++) { ctx.strokeStyle = p%2?'#4b7564':'#315445'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(654,410); ctx.quadraticCurveTo(620+p*12,330-p*10,600+p*18,290+p*9); ctx.stroke(); }
    ctx.fillStyle = '#ffffff08'; for (var d = 0; d < 18; d++) { var dx = (d*97)%720, dy = 120+(d*53)%260+Math.sin(t*.5+d)*8; ctx.beginPath(); ctx.arc(dx,dy,1.5,0,7); ctx.fill(); }
    ctx.fillStyle = '#e6bd7d'; ctx.font = '700 14px Trebuchet MS'; ctx.textAlign = 'center'; ctx.globalAlpha = .5; ctx.fillText('NIGHT SHIFT · 90 SEC', 360, 372); ctx.globalAlpha = 1;
  }
  function glassPath() {
    ctx.beginPath(); ctx.moveTo(276,235); ctx.lineTo(292,516); ctx.quadraticCurveTo(296,548,328,548); ctx.lineTo(392,548); ctx.quadraticCurveTo(424,548,428,516); ctx.lineTo(444,235); ctx.closePath();
  }
  function drawGlass(t) {
    ctx.save();
    ctx.fillStyle = '#00000044'; ctx.beginPath(); ctx.ellipse(360,558,110,20,0,0,7); ctx.fill();
    glassPath(); ctx.fillStyle = '#d9f7f012'; ctx.fill(); ctx.save(); ctx.clip();
    var total = S.totalGlass(st), fill = Math.min(300, total / 220 * 300), y = 545 - fill;
    if (total > 0) {
      var keys = IKEYS.filter(function (k) { return (st.glass.ml[k] || 0) > 0; });
      var cy = 545;
      keys.forEach(function (k) {
        var h = st.glass.ml[k] / total * fill; cy -= h;
        var lg = ctx.createLinearGradient(0,cy,0,cy+h); lg.addColorStop(0,S.INGREDIENTS[k].color+'dd'); lg.addColorStop(1,S.INGREDIENTS[k].color+'99');
        ctx.fillStyle = lg; ctx.fillRect(270,cy,180,h+1);
      });
      ctx.fillStyle = '#ffffff35'; ctx.beginPath(); ctx.ellipse(360,y,82,8,0,0,7); ctx.fill();
      if (st.glass.shaken) { ctx.fillStyle = '#fff2d222'; for (var b = 0; b < 18; b++) { var bx=300+(b*47)%120, by=540-(b*31)%Math.max(10,fill); ctx.beginPath(); ctx.arc(bx,by,1.5+b%3,0,7); ctx.fill(); } }
    }
    for (var i = 0; i < st.glass.ice; i++) {
      var ix = 314 + (i % 2) * 54, iy = 486 - Math.floor(i / 2) * 39;
      ctx.save(); ctx.translate(ix,iy); ctx.rotate((i-1)*.18); ctx.fillStyle = '#dff8ff66'; ctx.strokeStyle = '#efffffaa'; ctx.lineWidth = 2; rr(-20,-18,40,36,7); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
    glassPath(); ctx.strokeStyle = '#e8f8ee99'; ctx.lineWidth = 4; ctx.stroke();
    ctx.strokeStyle = '#ffffff44'; ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(360,235,84,12,0,0,7); ctx.stroke();
    ctx.strokeStyle = '#ffffff70'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(300,270); ctx.lineTo(310,478); ctx.stroke();
    if (st.pouring) {
      var color = S.INGREDIENTS[st.pouring].color; ctx.strokeStyle = color; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(470,145); ctx.bezierCurveTo(440,180,392,205,362,235+Math.max(0,y-235)); ctx.stroke();
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(362,235+Math.max(0,y-235),7,0,7); ctx.fill();
    }
    if (st.glass.shaken) { ctx.strokeStyle = '#f5ce88'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(438,296); ctx.lineTo(486,397); ctx.stroke(); ctx.fillStyle = '#f2bd72'; ctx.beginPath(); ctx.arc(360,314,8,0,7); ctx.fill(); }
    ctx.restore();
  }
  function drawShaker(t) {
    var x = 360 + Math.sin(t*31)*7, y = 340 + Math.cos(t*27)*5;
    ctx.save(); ctx.translate(x,y); ctx.rotate(Math.sin(t*23)*.12);
    ctx.fillStyle = '#00000044'; ctx.beginPath(); ctx.ellipse(0,145,70,16,0,0,7); ctx.fill();
    var g = ctx.createLinearGradient(-60,0,60,0); g.addColorStop(0,'#7e8f96'); g.addColorStop(.3,'#edf5ed'); g.addColorStop(.65,'#9aaeb4'); g.addColorStop(1,'#536873');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-45,-125); ctx.lineTo(45,-125); ctx.lineTo(70,108); ctx.quadraticCurveTo(72,133,45,137); ctx.lineTo(-45,137); ctx.quadraticCurveTo(-72,133,-70,108); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#f3fff9aa'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#d5e2df'; rr(-50,-150,100,32,8); ctx.fill(); ctx.stroke();
    if (st.shake) { var c = st.shake.cursor; ctx.strokeStyle = c > .4 && c < .7 ? '#8bddc8' : '#e77c9b'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0,-10,90+Math.sin(t*15)*8,0,7); ctx.stroke(); }
    ctx.restore();
  }
  function render(t) { drawBackground(t); if (!st) return; if (st.shake) drawShaker(t); else drawGlass(t); }
  function autoPreview() {
    st = S.create(481); running = false; autoMode = true; $('ovStart').hidden = true; $('ovOver').hidden = true; $('ovBook').hidden = true;
    var r = st.order;
    Object.keys(r.parts).forEach(function (k) { S.beginPour(st,k); var left = r.parts[k]; while (left > 0.0001) { var d = Math.min(.1, left / S.POUR_RATE); S.addPour(st,d); left -= d * S.POUR_RATE; } S.stopPour(st); });
    S.setIce(st,r.ice); S.startShake(st); for (var tick = 0; tick < 14; tick++) S.updateShake(st,.05); S.releaseShake(st);
    st.time = 72; st.served = 3; st.score = 620; st.codex.sea = .94;
    updateHUD(); render(1);
  }
  $('btnStart').addEventListener('click', start); $('btnAgain').addEventListener('click', start); $('btnHome').addEventListener('click', home);
  $('btnBook').addEventListener('click', showBook); $('btnBookClose').addEventListener('click', closeBook); $('btnBookDone').addEventListener('click', closeBook);
  $('btnServe').addEventListener('click', serve); $('btnReset').addEventListener('click', dump);
  $('btnShake').addEventListener('pointerdown', function (e) { e.preventDefault(); buttonShake = true; if (S.startShake(st)) tone(240,.1,'triangle',.02); });
  window.addEventListener('pointerup', function () { if (buttonShake) { buttonShake = false; S.releaseShake(st); updateHUD(); } Array.prototype.forEach.call(document.querySelectorAll('.bottle.on'), function (b) { b.classList.remove('on'); }); S.stopPour(st); });
  window.addEventListener('pointercancel', function () { buttonShake = false; S.stopPour(st); });
  $('btnShake').addEventListener('touchstart', function (e) { e.preventDefault(); buttonShake = true; if (S.startShake(st)) tone(240,.1,'triangle',.02); }, {passive:false});
  $('btnShake').addEventListener('touchend', function (e) { e.preventDefault(); buttonShake = false; S.releaseShake(st); updateHUD(); }, {passive:false});
  window.addEventListener('keydown', function (e) { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); keyShake = true; S.startShake(st); } });
  window.addEventListener('keyup', function (e) { if (e.code === 'Space') { keyShake = false; S.releaseShake(st); updateHUD(); } });
  $('btnMute').addEventListener('click', function () { muted = !muted; save.muted = muted; persist(); if (window.BGM) BGM.setMuted(muted); $('btnMute').textContent = muted ? '×' : '♪'; $('btnMute').setAttribute('aria-label', t(muted ? 'unmute' : 'mute')); });
  window.addEventListener('resize', fit);
  buildControls(); fit(); i18n.mount(function () { IKEYS.forEach(function (k) { var e = document.querySelector('[data-bname="' + k + '"]'); if (e) e.textContent = t(k); }); updateHUD(); $('btnMute').setAttribute('aria-label', t(muted ? 'unmute' : 'mute')); });
  if (params.get('auto') === '1') { document.documentElement.classList.add('autoshot'); autoPreview(); }
  else render(0);
  window.__POUR = {
    get state() { return st; }, sim:S, save:save, start:start, serve:serve, dump:dump, finish:finish,
    beginPour:function(k){return S.beginPour(st,k);}, stopPour:function(){S.stopPour(st);updateHUD();},
    step:function(n){for(var i=0;i<n;i++)S.update(st,S.STEP);updateHUD();render(performance.now()/1000);},
    shake:function(dt){S.startShake(st);S.updateShake(st,dt);S.releaseShake(st);updateHUD();},
    render:render, t:t
  };
})();
