/* 掷彩 · Farkle Dice —— Canvas 骰子世界 + DOM UI。存钱罐博弈：锁骰/再掷/落袋。 */
(function () {
  'use strict';
  var S = window.DiceSim, $ = function (id) { return document.getElementById(id); };
  var cv = $('game'), ctx = cv.getContext('2d'), params = new URLSearchParams(location.search);
  var W = cv.width, H = cv.height;

  var DICT = {
    zh: { title:'掷彩 · Farkle Dice', brand:'掷彩 FARKLE', subtitle:'六颗骰子，赌一把手气——还是见好就收、稳稳落袋？', score:'总分', best:'最佳', pending:'本回合', streak:'连胜', charm:'护符', book:'组合谱', bookSub:'掷出的每一种计分组合，都记在这里。', done:'完成', playHint:'点亮计分骰→锁走，再掷或落袋。落袋才安全，掷空则本回合归零。', roll:'↻ 掷骰', lock:'锁走所选', bank:'落袋 ▸', restart:'↻ 重开', combHint:'当前组合', start:'掷骰开局', startHint:'鼠标 · 触摸 · 空格', how1:'① 掷六骰。计分骰会发光：单个1=100、单个5=50，还有三条、顺子、三对。', how2:'② 点亮要留的计分骰→锁走，再掷其余；或落袋，把本回合分数存进总分。', how3:'③ 掷出无计分骰即「掷空」，本回合分数全失；连续两次掷空得一枚护符，可救一次。', how4:'④ 六骰全部计分触发「热骰」重掷。先到 10000 分获胜。', overEyebrow:'获胜', overTitle:'掷得漂亮', bestStreak:'最长连胜', rolls:'掷骰次数', newBest:'新纪录！', again:'再来一局', home:'首页', mute:'静音', unmute:'取消静音', gRoll:'掷骰中…', gReady:'选择计分骰', gFarkle:'掷空！本回合归零', gHot:'热骰！重掷六骰', gSave:'护符救回', gBank:'落袋', gCharm:'获得护符', gTooSmall:'至少 500 分才能落袋', gWin:'达成 10000 分！', cSingle:'单张', cTriple:'三条', cFour:'四条', cFive:'五条', cSix:'六条', cStraight:'顺子', cThreePairs:'三对', cNone:'—', toastLock:'锁走 +', toastFarkle:'掷空！', toastBank:'落袋 +', toastHot:'热骰！', toastSave:'护符救回 +', toastSmall:'需 ≥500', tips:'提示', bk0:'首次落袋', bk1:'顺子 1-6', bk2:'三对', bk3:'四条及以上', bk4:'热骰', bk5:'连胜 5 回合'},
    en: { title:'Farkle Dice', brand:'FARKLE DICE', subtitle:'Six dice. Push your luck — or bank it before the roll turns cold.', score:'SCORE', best:'BEST', pending:'THIS TURN', streak:'STREAK', charm:'CHARM', book:'Combos', bookSub:'Every scoring hand you have landed, in one place.', done:'Done', playHint:'Tap scoring dice to keep them, then Lock · or Roll again to risk more · Bank to save.', roll:'↻ Roll', lock:'Lock dice', bank:'Bank ▸', restart:'↻ Restart', combHint:'COMBO', start:'Roll the dice', startHint:'Mouse · touch · Space', how1:'Roll six dice. Scoring faces glow: single 1s (100) and 5s (50), three-of-a-kind, straights and three pairs.', how2:'Tap the glowing dice to lock them in, then Roll the rest — or Bank your turn points to keep them safe.', how3:'A roll with no scoring dice is a Farkle: you lose this turn\'s unbanked points. Two Farkles earn a Charm that saves one.', how4:'Use all six dice for a Hot Dice re-roll. First reach 10,000 to win.', overEyebrow:'YOU WIN', overTitle:'Nicely played', bestStreak:'BEST STREAK', rolls:'ROLLS', newBest:'New record!', again:'Play again', home:'Home', mute:'Mute', unmute:'Unmute', gRoll:'Rolling…', gReady:'Pick scoring dice', gFarkle:'Farkle! Turn lost', gHot:'Hot Dice! Roll again', gSave:'Charm saved it', gBank:'Banked', gCharm:'Charm earned', gTooSmall:'Need 500 to bank', gWin:'Reached 10,000!', cSingle:'Single', cTriple:'Three of a kind', cFour:'Four of a kind', cFive:'Five of a kind', cSix:'Six of a kind', cStraight:'Straight', cThreePairs:'Three pairs', cNone:'—', toastLock:'Locked +', toastFarkle:'Farkle!', toastBank:'Banked +', toastHot:'Hot Dice!', toastSave:'Saved +', toastSmall:'Need ≥500', tips:'TIP', bk0:'First bank', bk1:'Straight 1-6', bk2:'Three pairs', bk3:'Four of a kind+', bk4:'Hot Dice', bk5:'Five-turn streak'},
    es: { title:'Dados Farkle · Farkle Dice', brand:'DADOS FARKLE', subtitle:'Seis dados. ¿Arriesgas tu suerte o aseguras lo ganado?', score:'PUNTOS', best:'RÉCORD', pending:'ESTE TURNO', streak:'RACHA', charm:'AMULETO', book:'Combinaciones', bookSub:'Cada combinación que has conseguido, en un lugar.', done:'Listo', playHint:'Toca los dados que puntúan para guardarlos, luego Bloquea · o tira otra vez · o Asegura.', roll:'↻ Tirar', lock:'Bloquear', bank:'Asegurar ▸', restart:'↻ Reiniciar', combHint:'COMBINACIÓN', start:'Tirar los dados', startHint:'Ratón · táctil · Espacio', how1:'Tira seis dados. Brillan los que puntúan: 1 (=100) y 5 (=50), triples, escaleras y tres pares.', how2:'Toca los dados brillantes para bloquearlos y tira el resto, o asegura tus puntos del turno.', how3:'Si no hay dados que puntúan, es Farkle: pierdes los puntos del turno. Dos Farkles dan un amuleto que salva uno.', how4:'Usa los seis dados para un Hot Dice y vuelve a tirar. Llega primero a 10.000.', overEyebrow:'GANASTE', overTitle:'Bien jugado', bestStreak:'MEJOR RACHA', rolls:'TIROS', newBest:'¡Récord!', again:'Otra partida', home:'Inicio', mute:'Silenciar', unmute:'Activar sonido', gRoll:'Tirando…', gReady:'Elige los dados', gFarkle:'¡Farkle! Turno perdido', gHot:'¡Hot Dice! Otra vez', gSave:'Amuleto salvó', gBank:'Asegurado', gCharm:'Amuleto ganado', gTooSmall:'Necesitas 500', gWin:'¡10.000 alcanzados!', cSingle:'Simple', cTriple:'Trío', cFour:'Cuádruple', cFive:'Quíntuple', cSix:'Sextuple', cStraight:'Escalera', cThreePairs:'Tres pares', cNone:'—', toastLock:'Bloqueado +', toastFarkle:'¡Farkle!', toastBank:'Asegurado +', toastHot:'¡Hot Dice!', toastSave:'Salvado +', toastSmall:'Necesitas ≥500', tips:'PISTA', bk0:'Primer asegure', bk1:'Escalera 1-6', bk2:'Tres pares', bk3:'Cuádruple+', bk4:'Hot Dice', bk5:'Racha de 5'},
    pt: { title:'Dados Farkle · Farkle Dice', brand:'DADOS FARKLE', subtitle:'Seis dados. Arrisca a sorte ou garante o que ganhou?', score:'PONTOS', best:'RECORDE', pending:'ESTA RODADA', streak:'SEQUÊNCIA', charm:'AMULETO', book:'Combinações', bookSub:'Cada combinação que conseguiu, num só lugar.', done:'Concluir', playHint:'Toque nos dados que pontuam para guardá-los, depois Bloqueie · ou lance de novo · ou Garanta.', roll:'↻ Lançar', lock:'Bloquear', bank:'Garantir ▸', restart:'↻ Recomeçar', combHint:'COMBINAÇÃO', start:'Lançar os dados', startHint:'Rato · toque · Espaço', how1:'Lance seis dados. Brilham os que pontuam: 1 (=100) e 5 (=50), trios, sequências e três pares.', how2:'Toque nos dados brilhantes para bloqueá-los e lance o resto, ou garanta os pontos da rodada.', how3:'Se nenhum dado pontuar, é Farkle: perde os pontos da rodada. Dois Farkles dão um amuleto que salva um.', how4:'Use os seis dados para um Hot Dice e lance de novo. Chegue primeiro a 10.000.', overEyebrow:'VENCEU', overTitle:'Bem jogado', bestStreak:'MELHOR SEQUÊNCIA', rolls:'LANÇOS', newBest:'Novo recorde!', again:'Outra partida', home:'Início', mute:'Silenciar', unmute:'Ativar som', gRoll:'Lançando…', gReady:'Escolha os dados', gFarkle:'Farkle! Rodada perdida', gHot:'Hot Dice! De novo', gSave:'Amuleto salvou', gBank:'Garantido', gCharm:'Amuleto ganho', gTooSmall:'Precisa de 500', gWin:'10.000 alcançados!', cSingle:'Simples', cTriple:'Trio', cFour:'Quádruplo', cFive:'Quíntuplo', cSix:'Sêxtuplo', cStraight:'Sequência', cThreePairs:'Três pares', cNone:'—', toastLock:'Bloqueado +', toastFarkle:'Farkle!', toastBank:'Garantido +', toastHot:'Hot Dice!', toastSave:'Salvo +', toastSmall:'Precisa ≥500', tips:'DICA', bk0:'Primeiro garantido', bk1:'Sequência 1-6', bk2:'Três pares', bk3:'Quádruplo+', bk4:'Hot Dice', bk5:'Sequência de 5'},
    ja: { title:'ファークルダイス · Farkle Dice', brand:'ファークル', subtitle:' six dice — 運を賭けるか、得た点を守るか。', score:'スコア', best:'ベスト', pending:'このターン', streak:'連勝', charm:'お守り', book:'役一覧', bookSub:'これまでに出た役をすべてここに。', done:'完了', playHint:'役になるサイコロをタップして残し、ロック→再度振る／あるいは確定。', roll:'↻ 振る', lock:'ロック', bank:'確定 ▸', restart:'↻ やり直す', combHint:'現在の役', start:'サイコロを振る', startHint:'マウス · タッチ · スペース', how1:'6個振る。役になる目が光る：1（100点）と5（50点）、三つ揃い、順子、三対。', how2:'光ったサイコロをタップして残し、残りを振るか、このターンの点を確定する。', how3:'役が目がなければファークル：このターンの未確定点が消える。2回連続でお守りを得て1回救える。', how4:'6個すべて役にするとホットダイスで振り直し。先に10000点で勝利。', overEyebrow:'勝利', overTitle:'いい投げでした', bestStreak:'最長連勝', rolls:'振った回数', newBest:'新記録！', again:'もう一回', home:'ホーム', mute:'ミュート', unmute:'ミュート解除', gRoll:'振っています…', gReady:'役を選ぶ', gFarkle:'ファークル！', gHot:'ホットダイス！', gSave:'お守りで救済', gBank:'確定', gCharm:'お守り獲得', gTooSmall:'500点必要', gWin:'10000点達成！', cSingle:'単体', cTriple:'三つ揃い', cFour:'四つ揃い', cFive:'五つ揃い', cSix:'六つ揃い', cStraight:'順子', cThreePairs:'三対', cNone:'—', toastLock:'ロック +', toastFarkle:'ファークル！', toastBank:'確定 +', toastHot:'ホットダイス！', toastSave:'救済 +', toastSmall:'500点以上', tips:'ヒント', bk0:'初確定', bk1:'順子 1-6', bk2:'三対', bk3:'四つ揃い以上', bk4:'ホットダイス', bk5:'5連勝'}
  };
  function localI18n(dict) {
    var langs=['zh','en','es','pt','ja'],names={zh:'中文',en:'English',es:'Español',pt:'Português',ja:'日本語'},embedded=params.get('embedded')==='1',lang=params.get('lang');
    if(langs.indexOf(lang)<0){try{lang=localStorage.getItem('dg:lang')}catch(_){}}
    if(langs.indexOf(lang)<0)lang=(navigator.language||'en').toLowerCase().indexOf('zh')===0?'zh':'en';
    var sel=null,api={};
    function tr(k){var r=dict[lang]||dict.zh;return r[k]===undefined?(dict.zh[k]||k):r[k]}
    function apply(){document.documentElement.lang={zh:'zh-CN',en:'en',es:'es',pt:'pt-BR',ja:'ja'}[lang];document.title=tr('title');document.querySelectorAll('[data-i18n]').forEach(function(e){e.textContent=tr(e.getAttribute('data-i18n'))});document.querySelectorAll('[data-i18n-title]').forEach(function(e){e.title=tr(e.getAttribute('data-i18n-title'))});document.querySelectorAll('[data-i18n-aria]').forEach(function(e){e.setAttribute('aria-label',tr(e.getAttribute('data-i18n-aria')))});if(sel)sel.value=lang}
    api={get lang(){return lang},embedded:embedded,t:tr,apply:apply,setLang:function(l){if(langs.indexOf(l)>=0){lang=l;try{localStorage.setItem('dg:lang',l)}catch(_){}apply();if(api.onChange)api.onChange(l)}},mount:function(cb){api.onChange=cb;if(!embedded){sel=document.createElement('select');sel.className='game-lang-select';sel.setAttribute('aria-label','Language / 语言');langs.forEach(function(l){var o=document.createElement('option');o.value=l;o.textContent=names[l];sel.appendChild(o)});sel.onchange=function(){api.setLang(sel.value)};var host=document.querySelector('.top-actions');if(host)host.insertBefore(sel,host.firstChild);else document.body.appendChild(sel)}apply();if(cb)cb(lang)}};
    return api;
  }
  var i18n=window.GameI18n?window.GameI18n.create(DICT):localI18n(DICT),t=i18n.t;

  var KEY='farkle_dice_v1',save={best:0,codex:{},muted:false};
  try{var raw=localStorage.getItem(KEY);if(raw){var p=JSON.parse(raw);save.best=p.best||0;save.codex=p.codex||{};save.muted=!!p.muted}}catch(_){}
  function persist(){try{localStorage.setItem(KEY,JSON.stringify(save))}catch(_){}}

  var st=null,raf=0,last=0,running=false,muted=save.muted,toastUntil=0;
  var selected={},rolling=0,rollSpin=[],particles=[],msg=t('gReady'),msgKind='';
  if(window.BGM)BGM.setMuted(muted);

  function fit(){
    var sc=Math.min((innerWidth||760)/760,(innerHeight||820)/820,1);
    document.documentElement.style.setProperty('--sc',sc);
    document.documentElement.style.setProperty('--vw','760px');
    if(document.documentElement.classList.contains('autoshot')){var a=Math.min((innerWidth||480)/W,(innerHeight||300)/H);cv.style.width=W*a+'px';cv.style.height=H*a+'px';return}
    var mw=$('stage').clientWidth||760,mh=Math.max(200,$('stage').clientHeight-28),cs=Math.min(mw/W,mh/H,1.05);
    cv.style.width=W*cs+'px';cv.style.height=H*cs+'px';
  }
  function audio(){if(muted)return null;try{var A=window.AudioContext||window.webkitAudioContext;if(!A)return null;if(!audio.ctx)audio.ctx=new A();if(audio.ctx.state==='suspended')audio.ctx.resume();return audio.ctx}catch(_){return null}}
  function tone(f,d,type,v,delay){var a=audio();if(!a)return;var o=a.createOscillator(),g=a.createGain(),s=a.currentTime+(delay||0);o.type=type||'sine';o.frequency.value=f;g.gain.setValueAtTime(v||.03,s);g.gain.exponentialRampToValueAtTime(.0001,s+(d||.2));o.connect(g).connect(a.destination);o.start(s);o.stop(s+(d||.2))}
  function penta(n){var ss=[392,440,523.25,587.33,659.25];for(var i=0;i<n;i++)tone(ss[i%ss.length],.22,'triangle',.028,i*.06)}
  function toast(text,kind){$('toast').textContent=text;$('toast').className='toast on'+(kind?' '+kind:'');toastUntil=performance.now()+1000}
  function show(which){$('ovStart').hidden=which!=='start';$('ovResult').hidden=which!=='result';$('ovBook').hidden=which!=='book'}

  function setMsg(m,kind){msg=m;msgKind=kind||''}

  function autoSelect(){
    selected={};if(!st||rolling>0)return;
    var res=S.peek(st);
    if(res.score>0)res.used.forEach(function(i){selected[i]=true});
  }

  function updateHUD(){
    if(!st)return;
    $('score').textContent=st.total;$('best').textContent=Math.max(save.best,st.total);
    $('pending').textContent=st.pending;$('streak').textContent='×'+st.streak;$('streak').classList.toggle('hot',st.streak>1);
    $('charm').textContent=st.charms;$('charm').classList.toggle('on',st.charms>0);
    // 组合文案
    var selIdx=Object.keys(selected).filter(function(k){return selected[k]}).map(Number);
    var txt=t('cNone');
    if(selIdx.length){var vals=selIdx.map(function(i){return st.dice[i].v});var res=S.classify(vals);if(res.groups.length)txt=describeGroups(res.groups);}
    else if(st.lastGroups.length)txt=describeGroups(st.lastGroups);
    $('comboText').textContent=txt;
    // 按钮可用性
    var canAct=running&&st&&st.phase==='rolling'&&rolling<=0;
    $('btnRoll').disabled=!canAct;
    $('btnLock').disabled=!(canAct&&selIdx.length>0);
    $('btnBank').disabled=!(canAct&&st.pending>0);
  }
  function describeGroups(groups){
    return groups.map(function(g){
      var k=g.type==='single'?'cSingle':g.type==='triple'?'cTriple':g.type==='four'?'cFour':g.type==='five'?'cFive':g.type==='six'?'cSix':g.type==='straight'?'cStraight':'cThreePairs';
      return t(k)+(g.type==='single'?' '+g.face:'');
    }).join(' + ');
  }

  function startGame(){
    st=S.start(S.create((Date.now()^(Math.random()*1e9))>>>0));
    particles=[];selected={};rolling=0;msg=t('gRoll');setMsg(t('gRoll'));running=true;show('none');
    beginRollAnim();
    updateHUD();cancelAnimationFrame(raf);last=performance.now();raf=requestAnimationFrame(frame);
  }
  function beginRollAnim(){
    rolling=0.42;rollSpin=st.dice.map(function(){return Math.random()*6.28});
    tone(240,.1,'triangle',.02);
  }
  function finish(){
    running=false;cancelAnimationFrame(raf);
    var isBest=st.total>save.best;if(isBest){save.best=st.total;persist()}
    $('rScore').textContent=st.total;$('rStreak').textContent=st.bestStreak;$('rRolls').textContent=st.rolls;$('rBest').textContent=save.best;
    $('rNewBest').classList.toggle('on',isBest);show('result');pentaSafe(5);
  }
  function pentaSafe(n){try{penta(n)}catch(_){}}

  function processEvents(){
    if(!st)return;var ev=st.events.splice(0);
    ev.forEach(function(e){
      if(e.type==='roll'){tone(200+Math.random()*80,.08,'square',.015)}
      else if(e.type==='lock'){
        toast(t('toastLock')+e.gain,'good');pentaSafe(2);
        burstAtDice();
      }
      else if(e.type==='farkle'){
        toast(t('toastFarkle'),'bad');setMsg(t('gFarkle'),'bad');tone(120,.3,'sine',.04);
        selected={};rolling=0.42;rollSpin=st.dice.map(function(){return Math.random()*6.28});
      }
      else if(e.type==='hot'){toast(t('toastHot'),'good');setMsg(t('gHot'),'good');pentaSafe(4);rolling=0.42;rollSpin=st.dice.map(function(){return Math.random()*6.28})}
      else if(e.type==='charm'){toast(t('gCharm'),'good')}
      else if(e.type==='save'){toast(t('toastSave')+e.gain,'good');setMsg(t('gSave'),'good');pentaSafe(3)}
      else if(e.type==='bank'){
        toast(t('toastBank')+e.gain,'good');setMsg(t('gBank'),'good');pentaSafe(3);
        save.codex.bank=(save.codex.bank||0)+1;persist();
      }
      else if(e.type==='tooSmall'){toast(t('toastSmall'),'bad')}
      else if(e.type==='win'){setMsg(t('gWin'),'good');finish()}
    });
  }

  function frame(now){
    if(!running)return;
    var dt=Math.min(.05,(now-last)/1000||0);last=now;
    if(rolling>0){rolling=Math.max(0,rolling-dt);if(rolling===0){autoSelect();if(st&&st.phase==='rolling'&&!msgIsEvent())setMsg(t('gReady'))}}
    for(var i=particles.length-1;i>=0;i--){var p=particles[i];p.life-=.016;p.x+=p.vx*.016;p.y+=p.vy*.016;p.vy+=180*.016;if(p.life<=0)particles.splice(i,1)}
    updateHUD();render(now);
    if(now>toastUntil)$('toast').className='toast';
    if(running)raf=requestAnimationFrame(frame);
  }
  function msgIsEvent(){return msgKind==='bad'||msgKind==='good'}

  // 骰子布局：两排各3颗
  function dieLayout(){
    var cx=W/2, gy=150, gx=W/2-190, size=104, gap=124;
    var pos=[];
    for(var i=0;i<6;i++){var row=Math.floor(i/3),col=i%3;pos.push({x:gx+col*gap,y:gy+row*(gap+8),s:size})}
    return pos;
  }
  function burstAtDice(){
    var pos=dieLayout();
    st.dice.forEach(function(d,i){if(d.held){var p=pos[i];for(var k=0;k<7;k++){var a=Math.random()*6.28,sp=40+Math.random()*140;particles.push({x:p.x,y:p.y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-60,life:.4+Math.random()*.4,color:'#c4553b',sz:2+Math.random()*3})}}});
  }

  var PIP=[[[.5,.5]],[[.28,.28],[.72,.72]],[[.28,.28],[.5,.5],[.72,.72]],[[.28,.28],[.72,.28],[.28,.72],[.72,.72]],[[.28,.28],[.72,.28],[.5,.5],[.28,.72],[.72,.72]],[[.28,.28],[.72,.28],[.28,.5],[.72,.5],[.28,.72],[.72,.72]]];
  function drawDie(x,y,s,val,opts){
    opts=opts||{};var r=s*0.18;
    ctx.save();ctx.translate(x,y);
    if(opts.spin)ctx.rotate(Math.sin(opts.spin)*0.12);
    // 阴影
    ctx.fillStyle='rgba(36,58,51,.10)';roundRect(-s/2+3,-s/2+7,s,s,r);ctx.fill();
    // 骰体：青瓷釉
    var g=ctx.createLinearGradient(-s/2,-s/2,s/2,s/2);
    if(opts.held){g.addColorStop(0,'#b9cdc2');g.addColorStop(1,'#8fae9f')}
    else if(opts.sel){g.addColorStop(0,'#fbfaf2');g.addColorStop(1,'#e4efe7')}
    else{g.addColorStop(0,'#f4f7f1');g.addColorStop(1,'#d6e3d9')}
    ctx.fillStyle=g;ctx.strokeStyle=opts.sel?'#c4553b':(opts.held?'#5c8a7a':'#7a9c8c');ctx.lineWidth=opts.sel?4:2.5;
    roundRect(-s/2,-s/2,s,s,r);ctx.fill();ctx.stroke();
    // 釉面高光
    ctx.fillStyle='rgba(255,255,255,.35)';roundRect(-s/2+6,-s/2+6,s*0.34,s*0.2,6);ctx.fill();
    // 点数：朱柿唯一暖点
    var v=opts.face||val;var pips=PIP[v-1]||[];
    ctx.fillStyle=(opts.held?'#7a9c8c':'#c4553b');
    pips.forEach(function(p){ctx.beginPath();ctx.arc((p[0]-.5)*s,(p[1]-.5)*s,opts.held?s*0.055:s*0.07,0,6.28);ctx.fill()});
    if(opts.held){ctx.fillStyle='rgba(36,58,51,.35)';roundRect(-s/2,-s/2,s,s,r);ctx.fill()}
    ctx.restore();
  }
  function roundRect(x,y,w,h,r){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else{ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}}

  function render(now){
    ctx.clearRect(0,0,W,H);
    var g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#f2f0e6');g.addColorStop(.6,'#dfe8e0');g.addColorStop(1,'#c4d5c9');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    // 目标分进度拱线
    ctx.strokeStyle='rgba(92,138,122,.35)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(W/2,H-60,180,Math.PI*1.08,Math.PI*1.92);ctx.stroke();
    if(!st||st.phase==='ready'){renderIdle();return}
    var pos=dieLayout();
    st.dice.forEach(function(d,i){
      var p=pos[i];var face=rolling>0?(1+Math.floor(Math.random()*6)):d.v;
      drawDie(p.x,p.y,p.s,face,{sel:!!selected[i]&&!d.held,held:d.held,spin:rolling>0?rollSpin[i]:0});
      // 索引序号（小字）
      ctx.fillStyle='rgba(36,58,51,.4)';ctx.font='700 11px Trebuchet MS';ctx.textAlign='center';ctx.fillText(String(i+1),p.x,p.y+p.s/2+16);
    });
    // 进度文字
    ctx.textAlign='center';ctx.fillStyle='#3f6459';ctx.font='700 15px Trebuchet MS';
    ctx.fillText(msg,W/2,66);
    ctx.fillStyle='#5f7a6e';ctx.font='700 12px Trebuchet MS';
    ctx.fillText(Math.min(st.total,S.GOAL)+' / '+S.GOAL,W/2,H-30);
    // 粒子
    particles.forEach(function(p){ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.sz,0,6.28);ctx.fill()});ctx.globalAlpha=1;
  }
  function renderIdle(){
    var pos=dieLayout();
    [1,5,3,6,2,4].forEach(function(v,i){drawDie(pos[i].x,pos[i].y,pos[i].s,v,{})});
    ctx.textAlign='center';ctx.fillStyle='#3f6459';ctx.font='700 16px Trebuchet MS';ctx.fillText(t('start'),W/2,66);
  }

  function dieAt(px,py){
    var pos=dieLayout();
    for(var i=0;i<6;i++){var p=pos[i];if(Math.abs(px-p.x)<=p.s/2&&Math.abs(py-p.y)<=p.s/2)return i}
    return -1;
  }
  function pointerPos(e){var r=cv.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height}}

  function onDieTap(e){
    if(!running||!st||st.phase!=='rolling'||rolling>0)return;
    if(e.cancelable)e.preventDefault();
    var p=pointerPos(e),i=dieAt(p.x,p.y);
    if(i<0)return;
    if(st.dice[i].held)return;   // 已锁走的不可再选
    if(selected[i])delete selected[i];else selected[i]=true;
    tone(420,.06,'sine',.02);
    updateHUD();
  }
  cv.addEventListener('pointerdown',function(e){try{cv.setPointerCapture(e.pointerId)}catch(_){}onDieTap(e)});
  cv.addEventListener('touchstart',function(e){e.preventDefault()},{passive:false});

  function doRoll(){
    if(!running||!st||st.phase!=='rolling'||rolling>0)return;
    selected={};setMsg(t('gRoll'));S.roll(st);rolling=0.42;rollSpin=st.dice.map(function(){return Math.random()*6.28});processEvents();updateHUD();
  }
  function doLock(){
    if(!running||!st||st.phase!=='rolling'||rolling>0)return;
    var idx=Object.keys(selected).filter(function(k){return selected[k]}).map(Number);
    if(!idx.length)return;
    var ok=S.lockDice(st,idx);
    if(ok){selected={};processEvents();updateHUD()}else{tone(140,.12,'sine',.03)}
  }
  function doBank(){
    if(!running||!st||st.phase!=='rolling'||rolling>0)return;
    // 护符救场：若上次掷空且本回合还没救，优先问是否用护符？简化：落袋前自动用护符救回
    var ok=S.bank(st);
    processEvents();updateHUD();
    if(!ok&&st.pending===0&&st.charms>0&&st.lastFarkle){if(S.useCharm(st)){processEvents();updateHUD()}}
  }
  function doCharm(){
    if(!st)return;if(S.useCharm(st)){processEvents();updateHUD()}
  }

  window.addEventListener('keydown',function(e){
    if(e.code==='Space'){
      e.preventDefault();
      if(running&&st&&st.phase==='rolling')doRoll();
      else if(!$('ovStart').hidden||!$('ovResult').hidden)startGame();
    } else if(e.code==='Enter'){if(running&&st&&st.phase==='rolling')doBank()}
  });
  $('btnStart').onclick=startGame;$('btnAgain').onclick=startGame;$('btnRestart').onclick=startGame;
  $('btnHome').onclick=function(){running=false;cancelAnimationFrame(raf);st=null;show('start');render(performance.now())};
  $('btnRoll').onclick=doRoll;$('btnLock').onclick=doLock;$('btnBank').onclick=doBank;
  $('btnBook').onclick=function(){
    var names=['bank','straight','threePairs','fourPlus','hot','streak5'],glyphs=['◈','↗','≋','▦','✷','★'];
    $('bookGrid').innerHTML=names.map(function(k,i){var c=save.codex[k]||0;var got=c>0;var desc=t('bk'+i);return'<div class="book-cell'+(got?'':' locked')+'"><span class="glyph">'+glyphs[i]+'</span><span class="nm">'+t(k==='bank'?'bk0':k==='straight'?'cStraight':k==='threePairs'?'cThreePairs':k==='fourPlus'?'cFour':k==='hot'?'cHot'||'bk4':'bk5')+'</span><span class="cnt">'+(c?'×'+c:desc)+'</span></div>'}).join('');
    show('book');
  };
  $('btnBookClose').onclick=function(){show(st&&st.phase==='rolling'?'none':'start')};
  $('btnMute').onclick=function(){muted=!muted;save.muted=muted;persist();if(window.BGM)BGM.setMuted(muted);$('btnMute').textContent=muted?'×':'♪';$('btnMute').setAttribute('aria-label',t(muted?'unmute':'mute'))};
  i18n.mount(function(){updateHUD();$('btnMute').textContent=muted?'×':'♪';if(!msgKind)msg=t('gReady')});

  addEventListener('resize',fit);fit();render(performance.now());

  window.__FARKLE={
    state:function(){return st},start:startGame,roll:doRoll,lock:doLock,bank:doBank,charm:doCharm,
    setDice:function(vals){if(st)S.setUnheldDice(st,vals)},evaluate:function(){if(st)return S.evaluateRoll(st)},
    select:function(i,on){if(!st)return;if(on===false)delete selected[i];else selected[i]=true;updateHUD()},
    autoSelect:autoSelect,classify:function(vals){return S.classify(vals)},
    step:function(dt){if(st)S.step(st,dt)},render:render,muted:function(){return muted},settle:function(){rolling=0;selected={}},get save(){return save},
    tipTap:function(i){var p=dieLayout()[i];onDieTap({clientX:p.x*(cv.getBoundingClientRect().width/W)+cv.getBoundingClientRect().left,clientY:p.y*(cv.getBoundingClientRect().height/H)+cv.getBoundingClientRect().top,cancelable:true})}
  };
  if(params.get('auto')==='1'){
    document.documentElement.classList.add('autoshot');startGame();
    rolling=0;autoSelect();
    // 锁一次计分骰，展示已锁+待锁状态，供缩略图截到真实画面
    var idx=Object.keys(selected).map(Number);if(idx.length)S.lockDice(st,idx);
    selected={};autoSelect();setMsg(t('gReady'));updateHUD();render(performance.now());
  }
})();
