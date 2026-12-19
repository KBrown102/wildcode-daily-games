/* Cloth Flick — Canvas tabletop world + DOM HUD. Warm hand-drawn style. */
(function () {
  'use strict';
  var S = window.ClothSim;
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('game'), ctx = cv.getContext('2d'), stage = $('stage');
  var W = S.W, H = S.H, CX = W / 2, CY = H / 2;
  var params = new URLSearchParams(location.search);

  var DICT = {
    zh: {
      title:'拂布 · Cloth Flick', brand:'拂布', subtitle:'桌布戏法——抽得快，杯盘纹丝不动。',
      table:'桌', score:'得分', best:'最佳', combo:'连击', charms:'稳手', power:'力度',
      book:'餐具图鉴', bookSub:'你保住过的餐具会永久盖章留在这里。', done:'完成',
      snagHint:'避开镇纸！', playHint:'按住桌布一角，朝远离镇纸的方向快速甩出',
      restart:'↻ 重开', start:'摆好桌子', startHint:'鼠标 · 触摸 · 无计时',
      how1:'① 桌上摆着餐具，镇纸压在布上。',
      how2:'② 按住桌布一角，朝远离镇纸的方向快速甩——越快越稳。',
      how3:'③ 抽太慢会把餐具拖倒；抽中镇纸则全盘皆倒。',
      how4:'④ 稳手护符能救回部分倾倒，让这一局继续。',
      overEyebrow:'布被抽走了', overTitle:'这一桌收了', tables:'桌数', perfect:'完美', newBest:'新纪录！',
      again:'再摆一桌', home:'首页', mute:'静音', unmute:'取消静音',
      plate:'瓷盘', cup:'茶杯', teapot:'茶壶', glass:'高脚杯', bottle:'细颈瓶',
      perfectMsg:'完美！纹丝不动', niceMsg:'稳住了', charmMsg:'稳手救场！', wipeMsg:'哗啦——全倒了', snagMsg:'勾到镇纸了！'
    },
    en: {
      title:'Cloth Flick', brand:'CLOTH FLICK', subtitle:'The tablecloth trick — pull it fast, leave everything standing.',
      table:'TABLE', score:'SCORE', best:'BEST', combo:'COMBO', charms:'STEADY HAND', power:'POWER',
      book:'Dish Collection', bookSub:'Dishes you have saved are stamped here forever.', done:'Done',
      snagHint:'Avoid the paperweight!', playHint:'Hold the cloth corner and flick FAST, away from the weight',
      restart:'↻ Restart', start:'Set the table', startHint:'Mouse · touch · no timer',
      how1:'① A table is set with dishes; a paperweight sits on the cloth.',
      how2:'② Hold a cloth corner and flick away from the weight — the faster, the safer.',
      how3:'③ Slow pulls drag dishes off; snag the weight and they all fall.',
      how4:'④ Steady-hand charms rescue a partial spill and keep the run going.',
      overEyebrow:'The cloth gave way', overTitle:'Table cleared', tables:'TABLES', perfect:'PERFECT', newBest:'New best!',
      again:'Set another table', home:'Home', mute:'Mute', unmute:'Unmute',
      plate:'Plate', cup:'Cup', teapot:'Teapot', glass:'Goblet', bottle:'Bottle',
      perfectMsg:'Perfect — not a wobble', niceMsg:'Steady!', charmMsg:'Steady hand saves it!', wipeMsg:'Crash — all down', snagMsg:'Caught the weight!'
    },
    es: {
      title:'Tirón de Mantel · Cloth Flick', brand:'TIRÓN DE MANTEL', subtitle:'El truco del mantel: tira rápido y deja todo en pie.',
      table:'MESA', score:'PUNTOS', best:'RÉCORD', combo:'COMBO', charms:'MANO FIRME', power:'FUERZA',
      book:'Colección de platos', bookSub:'Los platos que salvas quedan sellados aquí para siempre.', done:'Listo',
      snagHint:'¡Evita el pisapapeles!', playHint:'Agarra la esquina del mantel y tira RÁPIDO, lejos del peso',
      restart:'↻ Reiniciar', start:'Poner la mesa', startHint:'Ratón · táctil · sin tiempo',
      how1:'① La mesa tiene platos; un pisapapeles sujeta el mantel.',
      how2:'② Agarra una esquina y tira lejos del peso: más rápido = más seguro.',
      how3:'③ Tirar despacio arrastra los platos; enganchar el peso los tira todos.',
      how4:'④ Las manos firmes salvan derrames parciales y siguen la partida.',
      overEyebrow:'El mantel cedió', overTitle:'Mesa terminada', tables:'MESAS', perfect:'PERFECTO', newBest:'¡Récord!',
      again:'Otra mesa', home:'Inicio', mute:'Silenciar', unmute:'Activar sonido',
      plate:'Plato', cup:'Taza', teapot:'Tetera', glass:'Copa', bottle:'Botella',
      perfectMsg:'¡Perfecto, ni un vaivén!', niceMsg:'¡Firme!', charmMsg:'¡Mano firme al rescate!', wipeMsg:'¡Crash, todo abajo!', snagMsg:'¡Enganchaste el peso!'
    },
    pt: {
      title:'Puxão de Toalha · Cloth Flick', brand:'PUXÃO DE TOALHA', subtitle:'O truque da toalha: puxe rápido e deixe tudo de pé.',
      table:'MESA', score:'PONTOS', best:'RECORDE', combo:'COMBO', charms:'MÃO FIRME', power:'FORÇA',
      book:'Coleção de pratos', bookSub:'Os pratos que você salva ficam selados aqui para sempre.', done:'Concluir',
      snagHint:'Evite o peso de papel!', playHint:'Segure a ponta da toalha e puxe RÁPIDO, longe do peso',
      restart:'↻ Recomeçar', start:'Pôr a mesa', startHint:'Rato · toque · sem tempo',
      how1:'① A mesa tem pratos; um peso de papel prende a toalha.',
      how2:'② Segure uma ponta e puxe longe do peso: mais rápido = mais seguro.',
      how3:'③ Puxar devagar arrasta os pratos; prender no peso derruba tudo.',
      how4:'④ Mãos firmes salvam derrames parciais e mantêm a partida.',
      overEyebrow:'A toalha cedeu', overTitle:'Mesa concluída', tables:'MESAS', perfect:'PERFEITO', newBest:'Novo recorde!',
      again:'Outra mesa', home:'Início', mute:'Silenciar', unmute:'Ativar som',
      plate:'Prato', cup:'Xícara', teapot:'Bule', glass:'Taça', bottle:'Garrafa',
      perfectMsg:'Perfeito — sem tremer!', niceMsg:'Firme!', charmMsg:'Mão firme salva!', wipeMsg:'Crash — tudo caiu!', snagMsg:'Prendeu no peso!'
    },
    ja: {
      title:'テーブルクロス弾き · Cloth Flick', brand:'クロス弾き', subtitle:'テーブルクロスのトリック。素早く引いて、食器はそのまま。',
      table:'テーブル', score:'スコア', best:'ベスト', combo:'コンボ', charms:'手堅さ', power:'力',
      book:'食器コレクション', bookSub:'守った食器はここに永遠にスタンプされます。', done:'完了',
      snagHint:'文鎮を避けて！', playHint:'クロスの角を持ち、文鎮から離れて素早く弾く',
      restart:'↻ やり直す', start:'テーブルを整える', startHint:'マウス · タッチ · 時間制限なし',
      how1:'① テーブルには食器、クロスには文鎮。',
      how2:'② 角を持って文鎮から離れる方向へ素早く弾く。速いほど安全。',
      how3:'③ ゆっくり引くと食器が倒れ、文鎮に引っかかると全部落ちる。',
      how4:'④ 手堅さのお守りが部分的な転倒を救い、ゲームを続けます。',
      overEyebrow:'クロスが外れた', overTitle:'テーブル終了', tables:'テーブル数', perfect:'パーフェクト', newBest:'新記録！',
      again:'別のテーブル', home:'ホーム', mute:'ミュート', unmute:'ミュート解除',
      plate:'皿', cup:'カップ', teapot:'急須', glass:'グラス', bottle:'瓶',
      perfectMsg:'完璧、揺るぎなし！', niceMsg:'しっかり！', charmMsg:'お守りが救った！', wipeMsg:'ガラッ——全部倒れた', snagMsg:'文鎮に引っかかった！'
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

  var KEY = 'cloth_flick_v1';
  var save = { best:0, codex:{}, muted:false };
  try { var raw = localStorage.getItem(KEY); if (raw) { var p = JSON.parse(raw); save.best = p.best || 0; save.codex = p.codex || {}; save.muted = !!p.muted; } } catch (_) {}
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (_) {} }

  var st = null, raf = 0, last = 0, acc = 0, running = false;
  var muted = save.muted;
  if (window.BGM) BGM.setMuted(muted);
  var drag = null;
  var livePower = 0, snagUntil = 0, toastUntil = 0;
  var dishCol = { plate:'#E7C9A0', cup:'#EDE3D2', teapot:'#BBD3C4', glass:'#C7DCE8', bottle:'#C9B7D8' };
  var dishEdge = { plate:'#B98C5E', cup:'#B7A98E', teapot:'#5C8C74', glass:'#6E93A6', bottle:'#8A72A4' };

  function fit() {
    var sc = Math.min((window.innerWidth || 960) / 960, (window.innerHeight || 760) / 760, 1);
    document.documentElement.style.setProperty('--sc', sc);
    document.documentElement.style.setProperty('--vw', '960px');
    if (document.documentElement.classList.contains('autoshot')) {
      var acs = Math.min((window.innerWidth || 480) / W, (window.innerHeight || 270) / H);
      cv.style.width = (W * acs) + 'px'; cv.style.height = (H * acs) + 'px';
      return;
    }
    var maxW = stage.clientWidth || 960, maxH = Math.max(200, stage.clientHeight - 24);
    var cs = Math.min(maxW / W, maxH / H, 1.05);
    cv.style.width = (W * cs) + 'px'; cv.style.height = (H * cs) + 'px';
  }

  function audio() {
    if (muted) return null;
    try { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; if (!audio.ctx) audio.ctx = new A(); if (audio.ctx.state === 'suspended') audio.ctx.resume(); return audio.ctx; } catch (_) { return null; }
  }
  function tone(freq, dur, type, vol, delay) {
    var a = audio(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine'; o.frequency.value = freq;
    var stt = a.currentTime + (delay || 0);
    g.gain.setValueAtTime(vol || 0.035, stt); g.gain.exponentialRampToValueAtTime(0.0001, stt + (dur || 0.2));
    o.connect(g).connect(a.destination); o.start(stt); o.stop(stt + (dur || 0.2));
  }
  function chime(n) { var s = [392,440,523.25,587.33,659.25,783.99]; for (var i=0;i<n;i++) tone(s[i%s.length], .3, 'triangle', .03, i*.09); }
  function thud() { tone(90,.28,'sine',.06); }
  function toast(msg) { $('toast').textContent = msg; $('toast').classList.add('on'); toastUntil = performance.now() + 1100; }

  function show(which) {
    $('ovStart').hidden = which !== 'start';
    $('ovResult').hidden = which !== 'result';
    $('ovBook').hidden = which !== 'book';
  }
  function startGame() {
    st = S.start(S.create((Date.now() ^ (Math.random()*1e9)) >>> 0));
    running = true; drag = null; livePower = 0;
    $('ovStart').hidden = true; $('ovResult').hidden = true; $('ovBook').hidden = true;
    updateHUD();
    cancelAnimationFrame(raf); last = performance.now(); acc = 0; raf = requestAnimationFrame(frame);
  }
  function updateHUD() {
    if (!st) return;
    $('tableNo').textContent = st.table + 1;
    $('score').textContent = st.score;
    $('best').textContent = Math.max(save.best, st.score);
    $('combo').textContent = '×' + (1 + Math.min(st.combo,5)*0.25).toFixed(2).replace(/\.00$/,'');
    $('combo').classList.toggle('hot', st.combo > 0);
    $('charms').textContent = st.charms > 0 ? new Array(st.charms+1).join('◇') : '—';
  }
  function nextTable() { S.advance(st); drag = null; livePower = 0; updateHUD(); }
  function finish() {
    running = false; cancelAnimationFrame(raf);
    var isBest = st.score > save.best;
    if (isBest) { save.best = st.score; persist(); }
    $('rScore').textContent = st.score; $('rTables').textContent = st.table;
    $('rPerfect').textContent = st.perfectTables; $('rBest').textContent = save.best;
    $('rNewBest').classList.toggle('on', isBest);
    show('result');
  }
  function buildBook() {
    var glyph = {plate:'◍',cup:'▽',teapot:'◕',glass:'♢',bottle:'▮'};
    $('bookGrid').innerHTML = S.KIND_KEYS.map(function (k) {
      var cnt = save.codex[k] || 0;
      return '<div class="book-cell' + (cnt?'':' locked') + '"><span class="glyph" style="color:' + dishEdge[k] + '">' + (glyph[k]||'◌') + '</span>' +
             '<span class="nm">' + t(k) + '</span>' + (cnt?'<span class="cnt">×'+cnt+'</span>':'') + '</div>';
    }).join('');
  }

  function stepSim() {
    if (!st || (st.phase !== 'playing' && st.phase !== 'settling')) return;
    S.step(st, S.STEP);
    var evs = st.events.splice(0);
    for (var i=0;i<evs.length;i++) {
      var e = evs[i];
      if (e.type === 'snag') { $('snagHint').classList.add('on'); snagUntil = performance.now() + 900; toast(t('snagMsg')); thud(); }
      else if (e.type === 'charm') { toast(t('charmMsg')); chime(2); }
      else if (e.type === 'settle') {
        var r = e.result;
        if (r.perfect) { toast(t('perfectMsg')); chime(Math.min(4,st.dishes.length)); }
        else if (r.standing > 0) toast(t('niceMsg'));
        else toast(t('wipeMsg'));
        for (var k in st.codex) save.codex[k] = Math.max(save.codex[k]||0, st.codex[k]);
        persist();
      }
    }
    updateHUD();
  }

  // ---------- rendering ----------
  function drawTable() {
    var g = ctx.createLinearGradient(0,0,0,H);
    g.addColorStop(0,'#EAD8BB'); g.addColorStop(1,'#D6B992');
    ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
    ctx.strokeStyle='rgba(122,82,54,.13)'; ctx.lineWidth=2;
    for (var y=46;y<H;y+=70){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke(); }
    var rg = ctx.createRadialGradient(CX,CY,H*0.2,CX,CY,H*0.72);
    rg.addColorStop(0,'rgba(0,0,0,0)'); rg.addColorStop(1,'rgba(74,53,39,.2)');
    ctx.fillStyle=rg; ctx.fillRect(0,0,W,H);
  }
  function drawCloth(now) {
    if (!st) return;
    var c = st.cloth;
    ctx.save(); ctx.translate(CX + c.x, CY + c.y);
    // soft cloth shadow
    ctx.fillStyle='rgba(74,53,39,.14)';
    ctx.fillRect(-S.CW+7,-S.CH+9,S.CW*2,S.CH*2);
    // linen body
    ctx.fillStyle='#F0E3CA'; ctx.fillRect(-S.CW,-S.CH,S.CW*2,S.CH*2);
    // woven grid
    ctx.save(); ctx.globalAlpha=.28; ctx.strokeStyle='#CBAF8A'; ctx.lineWidth=1;
    for (var gx=-S.CW;gx<=S.CW;gx+=40){ ctx.beginPath(); ctx.moveTo(gx,-S.CH); ctx.lineTo(gx,S.CH); ctx.stroke(); }
    for (var gy=-S.CH;gy<=S.CH;gy+=40){ ctx.beginPath(); ctx.moveTo(-S.CW,gy); ctx.lineTo(S.CW,gy); ctx.stroke(); }
    ctx.restore();
    // dashed hem
    ctx.strokeStyle='#BEA07A'; ctx.lineWidth=3; ctx.setLineDash([9,6]);
    ctx.strokeRect(-S.CW+6,-S.CH+6,S.CW*2-12,S.CH*2-12); ctx.setLineDash([]);
    // graspable corner tab
    if (st.phase==='playing' && !c.active) {
      var px=-S.CW+6, py=S.CH-6;
      ctx.fillStyle='rgba(196,85,59,.92)';
      ctx.beginPath(); ctx.arc(px,py,12+Math.sin(now/300)*2,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#fff'; ctx.font='bold 14px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText('✥',px,py+1);
    }
    ctx.restore();
  }
  function drawPaperweight(now) {
    if (!st) return;
    var a = st.blockerAngle;
    var bx = CX + Math.cos(a)*(S.CW*0.6), by = CY + Math.sin(a)*(S.CH*0.6);
    ctx.save(); ctx.translate(bx,by);
    ctx.fillStyle='rgba(74,53,39,.18)'; ctx.beginPath(); ctx.ellipse(2,9,20,7,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#495663'; ctx.strokeStyle='#2E3A44'; ctx.lineWidth=2.5;
    ctx.beginPath(); ctx.moveTo(0,-18); ctx.lineTo(16,-4); ctx.lineTo(12,12); ctx.lineTo(-12,12); ctx.lineTo(-16,-4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,.22)'; ctx.beginPath(); ctx.arc(-5,-6,4,0,Math.PI*2); ctx.fill();
    var pulse=(now%1400)/1400;
    ctx.strokeStyle='rgba(196,85,59,'+(0.5*(1-pulse))+')'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(0,0,22+pulse*15,0,Math.PI*2); ctx.stroke();
    ctx.restore();
  }
  function drawDish(d) {
    var k=d.kind, r=d.r;
    ctx.save(); ctx.translate(CX+d.x, CY+d.y);
    if (d.state==='tipped') ctx.rotate(Math.sin(d.tipDir)*d.tilt*0.9);
    ctx.save(); ctx.globalAlpha=d.state==='tipped'?.1:.2; ctx.fillStyle='#4A3527';
    ctx.beginPath(); ctx.ellipse(2,r*0.5,r*0.95,r*0.32,0,0,Math.PI*2); ctx.fill(); ctx.restore();
    ctx.lineWidth=3; ctx.strokeStyle=dishEdge[k]; ctx.fillStyle=dishCol[k];
    if (k==='plate') {
      ctx.beginPath(); ctx.ellipse(0,0,r,r*0.44,0,0,Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0,0,r*0.6,r*0.25,0,0,Math.PI*2); ctx.stroke();
    } else if (k==='cup'||k==='teapot') {
      ctx.beginPath(); ctx.moveTo(-r*0.8,-r*0.6); ctx.lineTo(r*0.8,-r*0.6); ctx.lineTo(r*0.6,r*0.7); ctx.lineTo(-r*0.6,r*0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0,-r*0.6,r*0.8,r*0.26,0,0,Math.PI*2); ctx.stroke();
      if (k==='teapot'){ ctx.beginPath(); ctx.arc(r*0.95,-r*0.15,r*0.34,0,Math.PI*2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-r*0.8,-r*0.3); ctx.lineTo(-r*1.35,-r*0.6); ctx.stroke(); }
    } else if (k==='glass') {
      ctx.beginPath(); ctx.moveTo(-r*0.7,-r); ctx.lineTo(r*0.7,-r); ctx.lineTo(r*0.4,r*0.5); ctx.lineTo(-r*0.4,r*0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0,r*0.5); ctx.lineTo(0,r); ctx.moveTo(-r*0.5,r); ctx.lineTo(r*0.5,r); ctx.stroke();
    } else if (k==='bottle') {
      ctx.beginPath(); ctx.moveTo(-r*0.6,-r*0.2); ctx.lineTo(-r*0.6,r*0.9); ctx.lineTo(r*0.6,r*0.9); ctx.lineTo(r*0.6,-r*0.2); ctx.lineTo(r*0.25,-r*0.55); ctx.lineTo(r*0.25,-r); ctx.lineTo(-r*0.25,-r); ctx.lineTo(-r*0.25,-r*0.55); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  function render(now) {
    drawTable();
    if (!st) return;
    drawCloth(now);
    drawPaperweight(now);
    var order = st.dishes.slice().sort(function(a,b){return a.y-b.y;});
    for (var i=0;i<order.length;i++) drawDish(order[i]);
    if (drag && !st.cloth.active) {
      var dx=drag.x-drag.sx, dy=drag.y-drag.sy;
      ctx.save(); ctx.strokeStyle='rgba(196,85,59,.78)'; ctx.lineWidth=3; ctx.setLineDash([7,5]);
      ctx.beginPath(); ctx.moveTo(drag.sx,drag.sy); ctx.lineTo(drag.x,drag.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle='rgba(196,85,59,.9)'; ctx.beginPath(); ctx.arc(drag.x,drag.y,7,0,Math.PI*2); ctx.fill(); ctx.restore();
    }
  }

  function frame(now) {
    if (!running) return;
    var dt = Math.min(0.05,(now-last)/1000); if (dt<0) dt=0; last=now; acc+=dt;
    var guard=0;
    while (acc>=S.STEP && guard++<12) { stepSim(); acc-=S.STEP; if (!st||st.phase==='over') break; }
    if (st && st.phase==='cleared') nextTable();
    if (!st || st.phase==='over') { finish(); return; }
    if (now>snagUntil) $('snagHint').classList.remove('on');
    if (now>toastUntil) $('toast').classList.remove('on');
    $('powerBar').style.width=Math.round(livePower*100)+'%'; $('powerVal').textContent=Math.round(livePower*100)+'%';
    try { render(now); } catch (e) {}
    raf=requestAnimationFrame(frame);
  }

  // ---------- input ----------
  function pos(e){ var r=cv.getBoundingClientRect(); return {x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*H}; }
  function onDown(e){
    if (!st||st.phase!=='playing'||st.cloth.active) return;
    e.preventDefault();
    var p=pos(e);
    drag={sx:p.x,sy:p.y,x:p.x,y:p.y,lx:p.x,ly:p.y,lt:performance.now(),vx:0,vy:0};
    livePower=0;
    if (cv.setPointerCapture) try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  }
  function onMove(e){
    if (!drag) return;
    e.preventDefault();
    var p=pos(e), now=performance.now(), dt=(now-drag.lt)/1000;
    if (dt>0.004){ drag.vx=(p.x-drag.lx)/dt; drag.vy=(p.y-drag.ly)/dt; drag.lx=p.x; drag.ly=p.y; drag.lt=now; }
    drag.x=p.x; drag.y=p.y;
    livePower=Math.max(0,Math.min(1,(Math.hypot(drag.vx,drag.vy)-120)/1400));
  }
  function onUp(e){
    if (!drag) return;
    e.preventDefault();
    var dx=drag.x-drag.sx, dy=drag.y-drag.sy;
    var move=Math.hypot(dx,dy), power=livePower;
    if (move<8) power=0;
    var angle=Math.atan2(dy||drag.vy, dx||drag.vx||1);
    drag=null; livePower=0;
    $('powerBar').style.width='0%'; $('powerVal').textContent='0%';
    if (power>0 && st && st.phase==='playing'){ tone(200,.12,'triangle',.025); S.flick(st,power,angle); }
  }

  function bind(){
    $('btnStart').addEventListener('click',startGame);
    $('btnAgain').addEventListener('click',startGame);
    $('btnHome').addEventListener('click',function(){ running=false; cancelAnimationFrame(raf); st=null; show('start'); });
    $('btnRestart').addEventListener('click',function(){ if(st) startGame(); });
    $('btnBook').addEventListener('click',function(){ buildBook(); show('book'); });
    $('btnBookClose').addEventListener('click',function(){ show(st ? (st.phase==='over'?'result':'game') : 'start'); });
    $('btnMute').addEventListener('click',function(){
      muted=!muted; save.muted=muted; persist();
      if (window.BGM) BGM.setMuted(muted);
      $('btnMute').textContent=muted?'×':'♪';
      $('btnMute').setAttribute('aria-label',t(muted?'unmute':'mute'));
    });
    cv.addEventListener('pointerdown',onDown);
    cv.addEventListener('pointermove',onMove);
    cv.addEventListener('pointerup',onUp);
    cv.addEventListener('pointercancel',function(){drag=null;livePower=0;});
    // WebView touch fallback
    cv.addEventListener('touchstart',function(e){ if(drag) return; var tp=e.changedTouches[0]; if(tp) onDown({clientX:tp.clientX,clientY:tp.clientY,pointerId:1,preventDefault:function(){e.preventDefault();}}); },{passive:false});
    cv.addEventListener('touchmove',function(e){ var tp=e.changedTouches[0]; if(tp&&drag) onMove({clientX:tp.clientX,clientY:tp.clientY,preventDefault:function(){e.preventDefault();}}); },{passive:false});
    cv.addEventListener('touchend',function(e){ if(drag) onUp({preventDefault:function(){}}); },{passive:false});
    window.addEventListener('resize',fit);
    i18n.mount(function(){
      $('btnMute').textContent=muted?'×':'♪';
      $('btnMute').setAttribute('aria-label',t(muted?'unmute':'mute'));
      if(st) updateHUD();
    });
  }

  function autoPreview(){
    startGame();
    running=false; cancelAnimationFrame(raf);
    // mid-flick preview frame: cloth sliding, dishes still standing
    st.cloth.active=false;
    st.cloth.x=26; st.cloth.y=-8;
    render(performance.now());
  }

  var isAuto = params.get('auto') === '1';
  if (isAuto) document.documentElement.classList.add('autoshot');
  bind(); fit();
  $('btnMute').textContent=muted?'×':'♪';
  if (isAuto){ autoPreview(); }
  else render(performance.now());

  window.__CLOTH = {
    state:function(){return st;},
    start:startGame,
    flick:function(p,a){ return st?S.flick(st,p===undefined?1:p,a===undefined?st.blockerAngle+Math.PI:a):false; },
    safeFlick:function(p){ return st?S.flick(st,p===undefined?1:p,st.blockerAngle+Math.PI):false; },
    tick:function(n){ for(var i=0;i<(n||1);i++) stepSim(); },
    render:function(){ render(performance.now()); },
    advance:nextTable,
    standing:function(){ return st?S.standingCount(st):0; },
    save:save,
    canvas:cv,
    power:function(){return livePower;},
    sim:S
  };
})();
