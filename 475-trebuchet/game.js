/* 475 投石机 · 表现层 / 输入 / 五语 */
(function () {
  'use strict';
  var T = window.TB, cv = document.getElementById('cv'), ctx = cv.getContext('2d');
  var $ = function (id) { return document.getElementById(id); };
  var DICT = {
    zh: {
      title: '投石机', subtitle: '配重一起，石头飞', score: '得分', best: '最佳', shots: '余石', wind: '风',
      stone: '青石', iron: '铁核', fire: '火罐', restart: '重开一局', eyebrow: '黄昏试射场 · 物理实验 475',
      startBody: '拖住画面调整角度与力度，松手放石。<br>配重带动长臂，石子沿真实抛物线飞出。<br>五发之内，放倒木塔、敲响金铃。',
      start: '推上配重 · 开局', startHint: '向上拖更高，向下拖更远 · 也可用方向键与空格',
      ready: '拖住画面瞄准，松手放石', drag: '松手！让配重干活', flying: '石头飞着呢——看木塔接不接得住',
      settle: '烟尘落定，准备下一发', over: '五发放完，收工看账', bookEyebrow: '试射记录', bookTitle: '弹药谱',
      bookNote: '累计得分解锁新弹药；每颗都改变重量、碰撞与战术。', stoneDesc: '轻巧均衡，最容易找落点。',
      ironDesc: '更重更狠，撞穿木塔不弹开。', fireDesc: '落地炸开，把周围木梁一起掀翻。',
      locked: '累计 {n} 分解锁', resultEyebrow: '本场试射结束', fallen: '倒木', bells: '金铃', total: '累计',
      again: '再射五发', viewBook: '翻看弹药谱', unlock: '新弹药入谱：{n}', noUnlock: '换颗石头，换个打法。',
      resultGood: '木塔倒了，金铃也响了。', resultGreat: '漂亮！这一场能写进试射簿。', resultLow: '差一点。下一发把角度再交给直觉。'
    },
    en: {
      title: 'Trebuchet Bench', subtitle: 'Weight down, stone flying', score: 'SCORE', best: 'BEST', shots: 'STONES', wind: 'WIND',
      stone: 'Stone', iron: 'Iron', fire: 'Firepot', restart: 'Restart', eyebrow: 'DUSK PROVING GROUND · PHYSICS 475',
      startBody: 'Drag to set angle and power, release to launch.<br>A real counterweight swings the arm.<br>Five stones: topple the tower and ring the bells.',
      start: 'Load the weight', startHint: 'Drag up for height, down for distance · Arrow keys + Space work too',
      ready: 'Drag to aim, release to launch', drag: 'Release! Let the weight work', flying: 'Stone away — can the tower take it?',
      settle: 'Dust settles. Load the next stone.', over: 'Five stones spent. Time to count.', bookEyebrow: 'FIELD NOTES', bookTitle: 'Ammo Book',
      bookNote: 'Lifetime score unlocks new ammo. Each one changes weight, impact and tactics.', stoneDesc: 'Light, balanced, easiest to place.',
      ironDesc: 'Heavy hit. Punches through instead of bouncing.', fireDesc: 'Bursts on impact and throws nearby beams aside.',
      locked: 'Unlock at {n} lifetime points', resultEyebrow: 'VOLLEY COMPLETE', fallen: 'BEAMS', bells: 'BELLS', total: 'LIFETIME',
      again: 'Fire five more', viewBook: 'Open ammo book', unlock: 'New ammo: {n}', noUnlock: 'New stone, new approach.',
      resultGood: 'Tower down, bells ringing.', resultGreat: 'Beautiful volley. This one goes in the notebook.', resultLow: 'So close. Trust your angle on the next one.'
    },
    es: {
      title: 'Fundíbulo', subtitle: 'Peso abajo, piedra al cielo', score: 'PUNTOS', best: 'RÉCORD', shots: 'PIEDRAS', wind: 'VIENTO',
      stone: 'Piedra', iron: 'Hierro', fire: 'Fuego', restart: 'Reiniciar', eyebrow: 'CAMPO DEL OCASO · FÍSICA 475',
      startBody: 'Arrastra para ajustar ángulo y fuerza; suelta para lanzar.<br>Un contrapeso real mueve el brazo.<br>Cinco piedras: derriba la torre y toca las campanas.',
      start: 'Cargar el peso', startHint: 'Arriba para altura, abajo para distancia · También flechas y espacio',
      ready: 'Arrastra para apuntar y suelta', drag: '¡Suelta! Que actúe el contrapeso', flying: 'Piedra en vuelo — ¿resistirá la torre?',
      settle: 'Se asienta el polvo. Carga otra.', over: 'Cinco piedras. Hora de contar.', bookEyebrow: 'NOTAS DE CAMPO', bookTitle: 'Libro de munición',
      bookNote: 'Los puntos acumulados desbloquean munición nueva.', stoneDesc: 'Ligera y equilibrada, fácil de colocar.',
      ironDesc: 'Más pesada: atraviesa en vez de rebotar.', fireDesc: 'Explota al impactar y lanza las vigas cercanas.',
      locked: 'Se desbloquea con {n} puntos', resultEyebrow: 'SALVA COMPLETA', fallen: 'VIGAS', bells: 'CAMPANAS', total: 'TOTAL',
      again: 'Otras cinco', viewBook: 'Ver munición', unlock: 'Nueva munición: {n}', noUnlock: 'Otra piedra, otra idea.',
      resultGood: 'Torre caída, campanas sonando.', resultGreat: 'Buena salva. Merece entrar en el cuaderno.', resultLow: 'Casi. La próxima angledá mejor.'
    },
    pt: {
      title: 'Trabuco', subtitle: 'Peso desce, pedra voa', score: 'PONTOS', best: 'RECORDE', shots: 'PEDRAS', wind: 'VENTO',
      stone: 'Pedra', iron: 'Ferro', fire: 'Fogo', restart: 'Reiniciar', eyebrow: 'CAMPO DO CREPÚSCULO · FÍSICA 475',
      startBody: 'Arraste para ajustar ângulo e força; solte para lançar.<br>Um contrapeso real move o braço.<br>Cinco pedras: derrube a torre e toque os sinos.',
      start: 'Carregar o peso', startHint: 'Cima para altura, baixo para distância · Setas e espaço também',
      ready: 'Arraste para mirar e solte', drag: 'Solte! Deixe o peso agir', flying: 'Pedra no ar — será que a torre aguenta?',
      settle: 'A poeira baixa. Prepare a próxima.', over: 'Cinco pedras. Hora de contar.', bookEyebrow: 'NOTAS DE CAMPO', bookTitle: 'Livro de munição',
      bookNote: 'Pontos acumulados desbloqueiam novas munições.', stoneDesc: 'Leve e equilibrada, fácil de acertar.',
      ironDesc: 'Mais pesada: atravessa em vez de quicar.', fireDesc: 'Explode no impacto e arremessa vigas próximas.',
      locked: 'Desbloqueia com {n} pontos', resultEyebrow: 'SALVA CONCLUÍDA', fallen: 'VIGAS', bells: 'SINOS', total: 'TOTAL',
      again: 'Mais cinco', viewBook: 'Ver munição', unlock: 'Nova munição: {n}', noUnlock: 'Outra pedra, outra ideia.',
      resultGood: 'Torre caída, sinos tocando.', resultGreat: 'Bela salva. Entra para o caderno.', resultLow: 'Quase. Confie no ângulo na próxima.'
    },
    ja: {
      title: '投石機', subtitle: '錘が下がり、石が飛ぶ', score: '得点', best: '最高', shots: '残り', wind: '風',
      stone: '青石', iron: '鉄弾', fire: '火薬', restart: 'やり直す', eyebrowrow: '', eyebrow: '夕暮れの試射場 · 物理実験 475',
      startBody: 'ドラッグで角度と力を決め、離して発射。<br>実際のカウンターウェイトが腕を振ります。<br>五発で木塔を倒し、金の鈴を鳴らせ。',
      start: '錘をセット', startHint: '上へで高く、下へで遠く · 矢印キーとスペースも使えます',
      ready: 'ドラッグで狙い、離して発射', drag: '離せ！ 錘に働かせよう', flying: '石が飛んだ — 塔は耐えられるか',
      settle: '煙が晴れたら、次の石を。', over: '五発終了。結果を見よう。', bookEyebrow: '試射記録', bookTitle: '弾薬図鑑',
      bookNote: '累計得点で新しい弾薬が解放されます。', stoneDesc: '軽くて安定。狙いを決めやすい。',
      ironDesc: '重い一撃。跳ねずに木を貫く。', fireDesc: '着弾で爆発し、近くの梁を吹き飛ばす。',
      locked: '累計 {n} 点で解放', resultEyebrow: '試射終了', fallen: '倒木', bells: '金鈴', total: '累計',
      again: 'もう五発', viewBook: '弾薬図鑑を見る', unlock: '新しい弾薬：{n}', noUnlock: '石を変え、狙いを変えよう。',
      resultGood: '塔は倒れ、鈴が鳴った。', resultGreat: '見事。試射帳に残る一発だ。', resultLow: 'あと少し。次は直感にまかせよう。'
    }
  };
  var lang = (navigator.language || 'zh').slice(0, 2);
  if (!DICT[lang]) lang = 'zh';
  try { var savedLang = localStorage.getItem('tb_lang'); if (DICT[savedLang]) lang = savedLang; } catch (e) {}
  function t(k, vars) { var s = DICT[lang][k] || DICT.zh[k] || k; if (vars) Object.keys(vars).forEach(function (v) { s = s.replace('{' + v + '}', vars[v]); }); return s; }
  function applyLang() {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
    document.title = t('title') + ' · Trebuchet Bench';
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var k = el.getAttribute('data-i18n');
      if (k === 'startBody') el.innerHTML = t(k); else el.textContent = t(k);
    });
    $('title').textContent = t('title'); $('subtitle').textContent = t('subtitle');
  }
  applyLang();

  var SAVE = { best: 0, total: 0, muted: false };
  try { SAVE = Object.assign(SAVE, JSON.parse(localStorage.getItem('tb_save') || '{}')); } catch (e) {}
  function save() { try { localStorage.setItem('tb_save', JSON.stringify(SAVE)); } catch (e) {} }
  var AMMO_ORDER = ['stone', 'iron', 'fire'], UNLOCK = { stone: 0, iron: 300, fire: 700 };
  var world = T.createWorld(475), selected = 'stone', dragging = false, dragStart = null, autoFreeze = false, finishHandled = false;
  var bg = document.createElement('canvas'); bg.width = T.W; bg.height = T.H;
  function buildBackground() {
    var c = bg.getContext('2d'), w = T.W, h = T.H;
    var sky = c.createLinearGradient(0, 0, 0, 920);
    sky.addColorStop(0, '#263646'); sky.addColorStop(.32, '#866657'); sky.addColorStop(.62, '#e9a35f'); sky.addColorStop(1, '#f4ce8b');
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    var sun = c.createRadialGradient(565, 315, 10, 565, 315, 180);
    sun.addColorStop(0, '#fff3c9ee'); sun.addColorStop(.24, '#ffd98daa'); sun.addColorStop(1, '#ffbe7000');
    c.fillStyle = sun; c.fillRect(360, 110, 410, 410);
    c.fillStyle = '#ffe8ad'; c.beginPath(); c.arc(565, 315, 48, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff16';
    for (var i = 0; i < 9; i++) { var x = (i * 173 + 40) % 720, y = 160 + (i * 97) % 350; c.beginPath(); c.ellipse(x, y, 100 + i * 6, 12, 0, 0, Math.PI * 2); c.fill(); }
    function mountain(base, amp, color, step) {
      c.fillStyle = color; c.beginPath(); c.moveTo(0, base);
      for (var x = 0; x <= w + step; x += step) { var y = base - Math.abs(Math.sin(x * .006 + step)) * amp - Math.sin(x * .017) * amp * .16; c.lineTo(x, y); }
      c.lineTo(w, 920); c.lineTo(0, 920); c.closePath(); c.fill();
    }
    mountain(665, 160, '#705f5b', 36); mountain(740, 130, '#4b5552', 28); mountain(825, 105, '#334642', 22);
    c.fillStyle = '#263d36'; c.fillRect(0, 900, w, 260);
    var gr = c.createLinearGradient(0, 900, 0, 1160); gr.addColorStop(0, '#405444'); gr.addColorStop(1, '#172a28');
    c.fillStyle = gr; c.fillRect(0, 910, w, 250);
    c.fillStyle = '#84906a'; c.fillRect(0, 908, w, 6);
    for (i = 0; i < 150; i++) { var gx = (i * 83) % 720, gy = 925 + (i * 47) % 220; c.fillStyle = i % 3 ? '#9ba47722' : '#0c1c1a44'; c.fillRect(gx, gy, 3 + i % 5, 2); }
    c.strokeStyle = '#23332f'; c.lineWidth = 5;
    [[70, 910, 54, 860], [665, 910, 690, 840], [625, 910, 610, 875]].forEach(function (a) { c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(a[2], a[3]); c.stroke(); });
    c.fillStyle = '#e5c07b'; c.font = '700 16px ui-monospace,monospace'; c.fillText('RANGE  /  475', 36, 1040);
    c.fillStyle = '#e5c07b77'; c.font = '13px ui-monospace,monospace'; c.fillText('COUNTERWEIGHT TEST FIELD', 36, 1064);
  }
  buildBackground();

  function line(x1, y1, x2, y2, width, color) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function drawBox(b) {
    var c = T.center(b), a = T.angleOf(b);
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(a);
    ctx.shadowColor = '#0005'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 6;
    var g = ctx.createLinearGradient(0, -10, 0, 10); g.addColorStop(0, '#c18a50'); g.addColorStop(.45, '#9b623a'); g.addColorStop(1, '#70442d');
    ctx.fillStyle = g; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = '#5b3525'; ctx.lineWidth = 2; ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.strokeStyle = '#e0ad6b55'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-b.w / 2 + 6, -3); ctx.lineTo(b.w / 2 - 6, -3); ctx.moveTo(-b.w / 2 + 12, 4); ctx.lineTo(b.w / 2 - 14, 4); ctx.stroke();
    ctx.fillStyle = '#3c2c26'; ctx.beginPath(); ctx.arc(-b.w / 2 + 6, 0, 2, 0, 7); ctx.arc(b.w / 2 - 6, 0, 2, 0, 7); ctx.fill();
    if (b.hit > .05) { ctx.strokeStyle = 'rgba(255,211,106,' + b.hit + ')'; ctx.lineWidth = 3; ctx.strokeRect(-b.w / 2 - 2, -b.h / 2 - 2, b.w + 4, b.h + 4); }
    ctx.restore();
  }
  function drawBell(b) {
    ctx.save(); ctx.translate(b.x, b.y);
    ctx.strokeStyle = '#6f4b2a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(0, -17); ctx.stroke();
    var g = ctx.createRadialGradient(-5, -6, 2, 0, 0, 20); g.addColorStop(0, b.hit ? '#fff7c9' : '#ffe59a'); g.addColorStop(.55, b.hit ? '#ffd36a' : '#d99b3d'); g.addColorStop(1, '#8b5628');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-8, -14); ctx.quadraticCurveTo(-16, 7, -20, 12); ctx.quadraticCurveTo(0, 20, 20, 12); ctx.quadraticCurveTo(16, 7, 8, -14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6e4225'; ctx.beginPath(); ctx.arc(0, 15, 3.5, 0, 7); ctx.fill();
    if (b.hit) { ctx.strokeStyle = '#ffd36a88'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 25 + Math.sin(world.time * 8) * 3, 0, 7); ctx.stroke(); }
    ctx.restore();
  }
  function drawTrebuchet() {
    var p = T.PIVOT, th = world.theta, tip = T.tipAt(th), back = { x: p.x - 62 * Math.cos(th), y: p.y - 62 * Math.sin(th) };
    ctx.save();
    ctx.fillStyle = '#0003'; ctx.beginPath(); ctx.ellipse(150, 912, 125, 18, 0, 0, 7); ctx.fill();
    line(72, 908, 145, 790, 17, '#4c3025'); line(220, 908, 145, 790, 17, '#4c3025'); line(95, 865, 197, 865, 12, '#6a422b');
    line(72, 908, 145, 790, 5, '#b57a43'); line(220, 908, 145, 790, 5, '#b57a43');
    ctx.fillStyle = '#2e3333'; ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, 7); ctx.fill(); ctx.fillStyle = '#d6aa61'; ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 7); ctx.fill();
    var cwSwing = Math.max(-.55, Math.min(.55, -world.armAccel * .028 + world.omega * .025));
    var cw = { x: back.x + Math.sin(cwSwing) * 62, y: back.y + Math.cos(cwSwing) * 62 };
    line(back.x, back.y, cw.x, cw.y, 4, '#d9c38b');
    ctx.save(); ctx.translate(cw.x, cw.y); ctx.rotate(cwSwing);
    var cg = ctx.createLinearGradient(-28, -30, 28, 30); cg.addColorStop(0, '#89918b'); cg.addColorStop(1, '#414b4b'); ctx.fillStyle = cg;
    ctx.fillRect(-29, -25, 58, 50); ctx.strokeStyle = '#293334'; ctx.lineWidth = 4; ctx.strokeRect(-29, -25, 58, 50); ctx.restore();
    line(back.x, back.y, tip.x, tip.y, 13, '#5b3826'); line(back.x, back.y, tip.x, tip.y, 5, '#c38a4c');
    if (!world.projectile && world.phase !== 'over') {
      var pouch = T.pouchAt(world.theta, world.releaseAngle);
      line(pouch.tipX, pouch.tipY, pouch.x, pouch.y, 2.5, '#e3cf98');
      var def = T.AMMO[selected]; ctx.fillStyle = selected === 'iron' ? '#7b8c96' : selected === 'fire' ? '#d86435' : '#647b7c';
      ctx.beginPath(); ctx.arc(pouch.x, pouch.y, def.r * .72, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  function drawProjectile() {
    var p = world.projectile; if (!p) return;
    for (var i = 0; i < p.trail.length; i++) { var q = p.trail[i]; ctx.fillStyle = 'rgba(255,225,164,' + (i / p.trail.length * .24) + ')'; ctx.beginPath(); ctx.arc(q.x, q.y, p.r * (i / p.trail.length) * .8, 0, 7); ctx.fill(); }
    var g = ctx.createRadialGradient(p.x - 5, p.y - 6, 2, p.x, p.y, p.r + 3);
    g.addColorStop(0, p.kind === 'fire' ? '#ffd36a' : '#d8e1dc'); g.addColorStop(.5, p.kind === 'iron' ? '#687b86' : p.kind === 'fire' ? '#db5b31' : '#718889'); g.addColorStop(1, '#26373b');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  function drawAim() {
    if (world.phase !== 'ready') return;
    var pts = T.trajectory(world), prevWind = world.wind; world.wind = T.WINDS[world.shot % T.WINDS.length]; pts = T.trajectory(world); world.wind = prevWind;
    for (var i = 0; i < pts.length; i += 2) { ctx.fillStyle = 'rgba(255,239,195,' + (.72 - i / pts.length * .45) + ')'; ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, 3.2, 0, 7); ctx.fill(); }
    var s = T.simulateRelease(world), tip = T.tipAt(world.releaseAngle);
    ctx.strokeStyle = '#ffd36a88'; ctx.lineWidth = 2; ctx.setLineDash([7, 7]); ctx.beginPath(); ctx.arc(tip.x, tip.y, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * world.power); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#fff0c9'; ctx.font = '700 17px ui-monospace,monospace'; ctx.fillText(Math.round(world.power * 100) + '%', s.x + 18, s.y - 16);
  }
  function render() {
    ctx.save();
    var sh = world.shake; if (sh > .2) ctx.translate((Math.random() - .5) * sh, (Math.random() - .5) * sh);
    ctx.drawImage(bg, 0, 0);
    ctx.strokeStyle = '#ffe3a52b'; ctx.lineWidth = 2;
    for (var i = 0; i < 7; i++) { var x = (i * 131 + world.time * world.wind * 2) % 820 - 50, y = 360 + i * 57; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 45 + Math.abs(world.wind), y - 4); ctx.stroke(); }
    world.boxes.forEach(drawBox); world.bells.forEach(drawBell); drawTrebuchet(); drawAim(); drawProjectile();
    world.particles.forEach(function (q) { ctx.globalAlpha = Math.min(1, q.life * 1.5); ctx.fillStyle = q.color; ctx.fillRect(q.x - 3, q.y - 3, 6, 6); }); ctx.globalAlpha = 1;
    if (world.blast) { var b = world.blast, r = (1 - b.life / b.max) * 125; var g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r + 1); g.addColorStop(0, 'rgba(255,241,170,' + b.life / b.max + ')'); g.addColorStop(.4, 'rgba(238,105,44,' + b.life / b.max * .8 + ')'); g.addColorStop(1, 'rgba(238,105,44,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, r + 1, 0, 7); ctx.fill(); }
    ctx.restore();
  }

  function tone(freq, dur, type, vol) {
    if (SAVE.muted || !navigator.userActivation || !navigator.userActivation.hasBeenActive) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      var ac = tone.ac || (tone.ac = new AC()), o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = freq; g.gain.setValueAtTime(vol || .035, ac.currentTime); g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + (dur || .12));
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + (dur || .12));
    } catch (e) {}
  }
  function unlocked(kind) { return SAVE.total >= UNLOCK[kind]; }
  function updateUI() {
    $('score').textContent = world.score; $('best').textContent = SAVE.best; $('shots').textContent = world.shotsLeft;
    var nextWind = T.WINDS[world.shot % T.WINDS.length];
    $('wind').textContent = Math.abs(nextWind) + ' m/s'; $('windArrow').textContent = nextWind < 0 ? '←' : nextWind > 0 ? '→' : '—';
    $('hint').textContent = t(world.phase === 'ready' ? (dragging ? 'drag' : 'ready') : world.phase === 'swinging' || world.phase === 'flight' ? 'flying' : world.phase === 'over' ? 'over' : 'settle');
    document.querySelectorAll('.ammo').forEach(function (el) { var k = el.getAttribute('data-ammo'); el.classList.toggle('active', k === selected); el.classList.toggle('locked', !unlocked(k)); });
    $('btnMute').textContent = SAVE.muted ? '×' : '♪';
  }
  function updateBook() {
    $('bookList').innerHTML = AMMO_ORDER.map(function (k) {
      var open = unlocked(k), cls = k === 'stone' ? 'stone' : k === 'iron' ? 'iron' : 'fire';
      return '<div class="book-item ' + (open ? '' : 'locked') + '"><i class="' + cls + '"></i><div><b>' + t(k) + '</b><small>' + t(k + 'Desc') + '</small></div><em>' + (open ? '✓' : UNLOCK[k]) + '</em></div>';
    }).join('');
  }
  function startGame() {
    world = T.createWorld(475); selected = unlocked(selected) ? selected : 'stone'; dragging = false; finishHandled = false;
    $('ovStart').hidden = true; $('ovResult').hidden = true; $('ovBook').hidden = true; updateUI();
  }
  function finish() {
    if (finishHandled) return; finishHandled = true;
    var before = SAVE.total; SAVE.total += world.score; SAVE.best = Math.max(SAVE.best, world.score); save();
    var st = T.stats(world);
    $('resTitle').textContent = world.score; $('resFallen').textContent = st.fallen; $('resBells').textContent = st.bells; $('resTotal').textContent = SAVE.total;
    $('resDesc').textContent = t(world.score >= 600 ? 'resultGreat' : world.score >= 250 ? 'resultGood' : 'resultLow');
    var newly = AMMO_ORDER.filter(function (k) { return before < UNLOCK[k] && SAVE.total >= UNLOCK[k]; });
    $('resUnlock').textContent = newly.length ? t('unlock', { n: newly.map(function (k) { return t(k); }).join(' / ') }) : t('noUnlock');
    $('ovResult').hidden = false; tone(392, .4); setTimeout(function () { tone(523, .5); }, 120);
  }
  function setMuted(m) { SAVE.muted = m; save(); if (window.BGM) window.BGM.setMuted(m); updateUI(); }
  function doLaunch() {
    if (world.phase !== 'ready' || !unlocked(selected)) return;
    if (T.launch(world, world.releaseAngle, world.power, selected)) { dragging = false; tone(150, .22, 'sawtooth', .025); updateUI(); }
  }
  function point(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * T.W / r.width, y: (e.clientY - r.top) * T.H / r.height }; }
  cv.addEventListener('pointerdown', function (e) {
    if (world.phase !== 'ready' || autoFreeze) return; dragging = true; dragStart = point(e); cv.setPointerCapture(e.pointerId); updateUI();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!dragging || !dragStart) return; var p = point(e), dx = p.x - dragStart.x, dy = p.y - dragStart.y;
    world.releaseAngle = Math.max(T.RELEASE_MIN, Math.min(T.RELEASE_MAX, T.RELEASE_DEFAULT + dy / 260));
    world.power = Math.max(.45, Math.min(1, Math.hypot(dx, dy) / 180)); updateUI();
  });
  cv.addEventListener('pointerup', function (e) {
    if (!dragging) return; dragging = false;
    var p = point(e), moved = dragStart && Math.hypot(p.x - dragStart.x, p.y - dragStart.y);
    if (moved >= 18) doLaunch(); else updateUI();
  });
  cv.addEventListener('pointercancel', function () { dragging = false; updateUI(); });
  window.addEventListener('keydown', function (e) {
    if (world.phase !== 'ready') return;
    if (e.key === 'ArrowUp') world.releaseAngle = Math.max(T.RELEASE_MIN, world.releaseAngle - .04);
    else if (e.key === 'ArrowDown') world.releaseAngle = Math.min(T.RELEASE_MAX, world.releaseAngle + .04);
    else if (e.key === 'ArrowRight') world.power = Math.min(1, world.power + .04);
    else if (e.key === 'ArrowLeft') world.power = Math.max(.45, world.power - .04);
    else if (e.key === ' ') { doLaunch(); e.preventDefault(); return; }
    else return; e.preventDefault(); updateUI();
  });
  $('btnStart').addEventListener('click', function () { startGame(); tone(220, .15); });
  $('btnAgain').addEventListener('click', startGame);
  $('btnRestart').addEventListener('click', startGame);
  $('btnBook').addEventListener('click', function () { updateBook(); $('ovBook').hidden = false; });
  $('btnResBook').addEventListener('click', function () { $('ovResult').hidden = true; updateBook(); $('ovBook').hidden = false; });
  $('btnBookBack').addEventListener('click', function () { $('ovBook').hidden = true; });
  $('btnMute').addEventListener('click', function () { setMuted(!SAVE.muted); });
  document.querySelectorAll('.ammo').forEach(function (el) { el.addEventListener('click', function () { var k = el.getAttribute('data-ammo'); if (unlocked(k)) { selected = k; tone(330 + AMMO_ORDER.indexOf(k) * 110, .1); updateUI(); } }); });

  var last = performance.now(), acc = 0, prevScore = 0, prevBells = 0;
  function frame(now) {
    var dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!autoFreeze) {
      acc += dt; while (acc >= 1 / 120) { T.step(world, 1 / 120); acc -= 1 / 120; }
      if (world.score > prevScore) { tone(440 + Math.min(600, world.score), .08, 'triangle', .018); prevScore = world.score; }
      var bells = world.bells.filter(function (b) { return b.hit; }).length;
      if (bells > prevBells) { tone(784, .35, 'sine', .04); setTimeout(function () { tone(1046, .4); }, 90); } prevBells = bells;
      if (world.phase === 'over') finish();
      updateUI();
    }
    render(); requestAnimationFrame(frame);
  }
  if (new URLSearchParams(location.search).get('auto') === '1') {
    document.documentElement.classList.add('autoshot'); $('ovStart').hidden = true;
    world.releaseAngle = T.RELEASE_DEFAULT; world.power = .86; T.launch(world, T.RELEASE_DEFAULT, .86, 'stone');
    for (var i = 0; i < 600; i++) { T.step(world, 1 / 120); if (world.projectile && world.projectile.x > 385) break; }
    autoFreeze = true; updateUI();
  } else updateUI();
  window.__TREB = { get world() { return world; }, get save() { return SAVE; }, T: T, start: startGame, launch: doLaunch, setMuted: setMuted, t: t, lang: function (l) { if (DICT[l]) { lang = l; try { localStorage.setItem('tb_lang', l); } catch (e) {} applyLang(); updateBook(); updateUI(); } } };
  requestAnimationFrame(frame);
})();
