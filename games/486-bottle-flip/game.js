/* 翻瓶 · Bottle Flip —— Canvas 世界 + DOM UI。离线、指针/触摸/键盘。 */
(function () {
  'use strict';
  var S = window.BottleSim, $ = function (id) { return document.getElementById(id); };
  var cv = $('game'), ctx = cv.getContext('2d'), params = new URLSearchParams(location.search);
  var W = S.W, H = S.H, BW = S.BW, BH = S.BH;

  var DICT = {
    zh:{title:'翻瓶 · Bottle Flip',brand:'翻瓶',subtitle:'一甩、一旋、一次稳稳落地——连击能接多久？',score:'得分',best:'最佳',combo:'连击',left:'余瓶',charm:'稳手',book:'瓶子图鉴',bookSub:'翻瓶路上的小小收藏。',done:'完成',playHint:'按住画面蓄力，松手抛出。让瓶子稳稳立在桌面的垫子上。',restart:'↻ 重开',power:'力度',start:'开始翻瓶',startHint:'鼠标 · 触摸 · 空格',how1:'① 按住画面任意处，力度条来回摆动；松手即抛出。',how2:'② 虚线预示落点。算好松手时机，让瓶子转够圈、竖直落下。',how3:'③ 每立稳一次，垫子收窄、风也更强——跟住节奏。',how4:'④ 一局 15 瓶。每三次完美落地得一枚稳手护符，可救一次失手。',overEyebrow:'本局结束',overTitle:'翻得漂亮',bestStreak:'最长连击',perfect:'完美',newBest:'新纪录！',again:'再翻一局',home:'首页',mute:'静音',unmute:'取消静音',perfectMsg:'完美落地 +',standMsg:'立稳 +',tipMsg:'歪了，再来',missMsg:'没落到垫子上',saveMsg:'稳手救场 +',toastPerfect:'PERFECT',stand:'立稳',tip:'倾倒',miss:'落空',save:'救场',windL:'← 风',windR:'风 →',calm:'无风',bt0:'初瓶',bt1:'汽水瓶',bt2:'玻璃瓶',bt3:'牛奶瓶',bt4:'香槟瓶',bt5:'火箭瓶',bk0:'第一次立稳',bk1:'五次连击',bk2:'十次连击',bk3:'单局完美 5 次',bk4:'得分 2000',bk5:'单局 15 连击'},
    en:{title:'Bottle Flip',brand:'BOTTLE FLIP',subtitle:'One flick, one spin, one perfect landing — can you keep the streak alive?',score:'SCORE',best:'BEST',combo:'STREAK',left:'BOTTLES',charm:'STEADY',book:'Bottle Gallery',bookSub:'Little trophies from your flipping sessions.',done:'Done',playHint:'Hold anywhere to charge the throw, release to flip. Land the bottle upright on the mat.',restart:'↻ Restart',power:'POWER',start:'Start flipping',startHint:'Mouse · touch · Space',how1:'① Hold anywhere; the power meter swings. Release to toss the bottle.',how2:'② The ghost arc shows where it will land. Time the release so it lands upright.',how3:'③ Every clean landing tightens the mat and stirs the wind — stay with it.',how4:'④ 15 bottles. Three perfect landings earn a Steady charm that saves one slip.',overEyebrow:'ROUND OVER',overTitle:'Nicely landed',bestStreak:'BEST STREAK',perfect:'PERFECT',newBest:'New record!',again:'Flip again',home:'Home',mute:'Mute',unmute:'Unmute',perfectMsg:'Perfect landing +',standMsg:'Upright +',tipMsg:'Tipped over',missMsg:'Missed the mat',saveMsg:'Steady save +',toastPerfect:'PERFECT',stand:'UPRIGHT',tip:'TIPPED',miss:'MISSED',save:'SAVED',windL:'← wind',windR:'wind →',calm:'calm',bt0:'First bottle',bt1:'Soda bottle',bt2:'Glass bottle',bt3:'Milk bottle',bt4:'Champagne',bt5:'Rocket bottle',bk0:'First upright landing',bk1:'Five-streak',bk2:'Ten-streak',bk3:'Five perfects in a round',bk4:'Score 2,000',bk5:'A 15-streak in one round'},
    es:{title:'Giro de Botella · Bottle Flip',brand:'GIRO BOTELLA',subtitle:'Un golpe, un giro y un aterrizaje perfecto: ¿cuánto dura tu racha?',score:'PUNTOS',best:'RÉCORD',combo:'RACHA',left:'BOTELLAS',charm:'FIRME',book:'Galería de botellas',bookSub:'Pequeños trofeos de tus sesiones.',done:'Listo',playHint:'Mantén pulsado para cargar y suelta para lanzar. Haz que caiga derecha sobre la esterilla.',restart:'↻ Reiniciar',power:'POTENCIA',start:'Empezar',startHint:'Ratón · táctil · Espacio',how1:'① Mantén pulsado; la barra oscila. Suelta para lanzar.',how2:'② La curva punteada muestra dónde caerá. Cronometra para que aterrice derecha.',how3:'③ Cada aterrizaje estrecha la esterilla y aumenta el viento.',how4:'④ 15 botellas. Tres aterrizajes perfectos dan un amuleto firme que salva un fallo.',overEyebrow:'FINAL',overTitle:'Bien jugado',bestStreak:'MEJOR RACHA',perfect:'PERFECTO',newBest:'¡Récord!',again:'Otra ronda',home:'Inicio',mute:'Silenciar',unmute:'Activar sonido',perfectMsg:'Aterrizaje perfecto +',standMsg:'Derecha +',tipMsg:'Se cayó',missMsg:'Fallaste la esterilla',saveMsg:'Salvada firme +',toastPerfect:'PERFECTO',stand:'DERECHA',tip:'CAÍDA',miss:'FALLO',save:'SALVADA',windL:'← viento',windR:'viento →',calm:'sin viento',bt0:'Primera botella',bt1:'Refresco',bt2:'Botella de cristal',bt3:'Botella de leche',bt4:'Champán',bt5:'Botella cohete',bk0:'Primer aterrizaje',bk1:'Racha de cinco',bk2:'Racha de diez',bk3:'Cinco perfectos',bk4:'2000 puntos',bk5:'Racha de 15'},
    pt:{title:'Giro de Garrafa · Bottle Flip',brand:'GIRO GARRAFA',subtitle:'Um giro, uma queda perfeita — quanto tempo dura sua sequência?',score:'PONTOS',best:'RECORDE',combo:'SEQUÊNCIA',left:'GARRAFAS',charm:'FIRME',book:'Galeria de garrafas',bookSub:'Pequenos troféus das suas sessões.',done:'Concluir',playHint:'Segure para carregar e solte para lançar. Aterre em pé sobre o tapete.',restart:'↻ Recomeçar',power:'POTÊNCIA',start:'Começar',startHint:'Rato · toque · Espaço',how1:'① Segure; a barra oscila. Solte para lançar.',how2:'② A curva tracejada mostra onde vai cair. Cronometre para aterrar em pé.',how3:'③ Cada aterragem estreita o tapete e aumenta o vento.',how4:'④ 15 garrafas. Três aterragens perfeitas dão um amulete firme que salva um erro.',overEyebrow:'FIM',overTitle:'Bem jogado',bestStreak:'MELHOR SEQUÊNCIA',perfect:'PERFEITO',newBest:'Novo recorde!',again:'Outra rodada',home:'Início',mute:'Silenciar',unmute:'Ativar som',perfectMsg:'Aterragem perfeita +',standMsg:'Em pé +',tipMsg:'Caiu',missMsg:'Errou o tapete',saveMsg:'Salva firme +',toastPerfect:'PERFEITO',stand:'EM PÉ',tip:'CAÍDA',miss:'ERRO',save:'SALVA',windL:'← vento',windR:'vento →',calm:'sem vento',bt0:'Primeira garrafa',bt1:'Refrigerante',bt2:'Garrafa de vidro',bt3:'Garrafa de leite',bt4:'Champanhe',bt5:'Garrafa-foguete',bk0:'Primeira aterragem',bk1:'Sequência de cinco',bk2:'Sequência de dez',bk3:'Cinco perfeitas',bk4:'2000 pontos',bk5:'Sequência de 15'},
    ja:{title:'ペットボトルフリップ · Bottle Flip',brand:'フリップ',subtitle:'ひと投げ、ひと回転、完璧な着地——連続は何回続く？',score:'スコア',best:'ベスト',combo:'連続',left:'ボトル',charm:'安定',book:'ボトル図鑑',bookSub:'フリップの小さな勲章。',done:'完了',playHint:'画面を押して力を溜め、離して投げる。マットに直立させて着地させよう。',restart:'↻ やり直す',power:'パワー',start:'フリップ開始',startHint:'マウス · タッチ · スペース',how1:'① 画面を押すとゲージが揺れます。離すとボトルを投げます。',how2:'② 破線が着地点を示します。タイミングを合わせて直立着地を。',how3:'③ 立つたびにマットが狭くなり風も強まります。',how4:'④ 1 局 15 本。パーフェクト 3 回でピンチを救う安定チャーム獲得。',overEyebrow:'ラウンド終了',overTitle:'いい着地でした',bestStreak:'最長連続',perfect:'パーフェクト',newBest:'新記録！',again:'もう一回',home:'ホーム',mute:'ミュート',unmute:'ミュート解除',perfectMsg:'完璧な着地 +',standMsg:'直立 +',tipMsg:'倒れた',missMsg:'マットを外した',saveMsg:'安定救済 +',toastPerfect:'PERFECT',stand:'直立',tip:'転倒',miss:'外し',save:'救済',windL:'← 風',windR:'風 →',calm:'無風',bt0:'最初のボトル',bt1:'ソーダ',bt2:'ガラス瓶',bt3:'牛乳瓶',bt4:'シャンパン',bt5:'ロケット瓶',bk0:'初めての着地',bk1:'五連続',bk2:'十連続',bk3:'一回でパーフェクト5回',bk4:'2000点',bk5:'一回で15連続'}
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

  var KEY='bottle_flip_v1',save={best:0,codex:{},muted:false};
  try{var raw=localStorage.getItem(KEY);if(raw){var p=JSON.parse(raw);save.best=p.best||0;save.codex=p.codex||{};save.muted=!!p.muted}}catch(_){}
  function persist(){try{localStorage.setItem(KEY,JSON.stringify(save))}catch(_){}}

  var st=null,raf=0,last=0,acc=0,running=false,muted=save.muted,toastUntil=0,particles=[],trail=[],landFx=0;
  if(window.BGM)BGM.setMuted(muted);

  function fit(){
    var sc=Math.min((innerWidth||960)/960,(innerHeight||760)/760,1);
    document.documentElement.style.setProperty('--sc',sc);
    document.documentElement.style.setProperty('--vw','960px');
    if(document.documentElement.classList.contains('autoshot')){var a=Math.min((innerWidth||480)/W,(innerHeight||270)/H);cv.style.width=W*a+'px';cv.style.height=H*a+'px';return}
    var mw=$('stage').clientWidth||960,mh=Math.max(200,$('stage').clientHeight-28),cs=Math.min(mw/W,mh/H,1.05);
    cv.style.width=W*cs+'px';cv.style.height=H*cs+'px';
  }
  function audio(){if(muted)return null;try{var A=window.AudioContext||window.webkitAudioContext;if(!A)return null;if(!audio.ctx)audio.ctx=new A();if(audio.ctx.state==='suspended')audio.ctx.resume();return audio.ctx}catch(_){return null}}
  function tone(f,d,type,v,delay){var a=audio();if(!a)return;var o=a.createOscillator(),g=a.createGain(),s=a.currentTime+(delay||0);o.type=type||'sine';o.frequency.value=f;g.gain.setValueAtTime(v||.03,s);g.gain.exponentialRampToValueAtTime(.0001,s+(d||.2));o.connect(g).connect(a.destination);o.start(s);o.stop(s+(d||.2))}
  function chime(n){var ss=[392,440,523.25,587.33,659.25];for(var i=0;i<n;i++)tone(ss[i%ss.length],.25,'triangle',.028,i*.07)}
  function toast(msg){$('toast').textContent=msg;$('toast').classList.add('on');toastUntil=performance.now()+950}
  function show(which){$('ovStart').hidden=which!=='start';$('ovResult').hidden=which!=='result';$('ovBook').hidden=which!=='book'}

  function updateHUD(){
    if(!st)return;
    $('score').textContent=st.score;$('best').textContent=Math.max(save.best,st.score);
    $('combo').textContent='×'+st.combo;$('combo').classList.toggle('hot',st.combo>1);
    $('left').textContent=st.throwsLeft;
    $('charm').textContent=st.charms;$('charm').classList.toggle('on',st.charms>0);
    $('powerBar').style.width=Math.round(st.power*100)+'%';$('powerVal').textContent=Math.round(st.power*100)+'%';
  }
  function milestones(){return{first:(save.codex.first||0)>0,streak5:(save.mCode||0)>=5,streak10:(save.mCode||0)>=10,perfect5:(save.mPerfect||0)>=5,score2k:save.best>=2000,streak15:(save.mCode||0)>=15}}
  function recordRound(){
    if(!st)return;
    var m={first:st.bestCombo>=1,streak5:st.bestCombo>=5,streak10:st.bestCombo>=10,perfect5:st.perfects>=5,score2k:st.score>=2000,streak15:st.bestCombo>=15};
    Object.keys(m).forEach(function(k){if(m[k])save.codex[k]=(save.codex[k]||0)+1});
    save.mCode=Math.max(save.mCode||0,st.bestCombo);save.mPerfect=Math.max(save.mPerfect||0,st.perfects);
    persist();
  }
  function startGame(){
    st=S.start(S.create((Date.now()^(Math.random()*1e9))>>>0));
    particles=[];trail=[];landFx=0;running=true;show('none');updateHUD();
    cancelAnimationFrame(raf);last=performance.now();acc=0;raf=requestAnimationFrame(frame);
  }
  function finish(){
    running=false;cancelAnimationFrame(raf);recordRound();
    var isBest=st.score>save.best;if(isBest){save.best=st.score;persist()}
    $('rScore').textContent=st.score;$('rStreak').textContent=st.bestCombo;$('rPerfect').textContent=st.perfects;$('rBest').textContent=save.best;
    $('rNewBest').classList.toggle('on',isBest);show('result');
  }
  function burst(x,y,n,color){for(var i=0;i<n;i++){var a=Math.random()*Math.PI*2,sp=60+Math.random()*220;particles.push({x:x,y:y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-80,life:.5+Math.random()*.5,max:1,color:color||'#c4553b',sz:3+Math.random()*4})}}
  function processEvents(){
    if(!st)return;var ev=st.events.splice(0);
    ev.forEach(function(e){
      if(e.type==='throw'){tone(300,.12,'triangle',.03)}
      else if(e.type==='land-ok'){
        toast((e.perfect?t('perfectMsg'):t('standMsg'))+e.gain);chime(Math.min(5,e.perfect?5:2+e.combo));
        var b=st.bottle;burst(b.x,S.GROUND_Y-8,e.perfect?26:12,e.perfect?'#e0a25b':'#4e8d6a');landFx=.4;
      } else if(e.type==='save'){toast(t('saveMsg')+e.gain);chime(3);burst(st.bottle.x,S.GROUND_Y-8,14,'#4e8d6a')}
      else if(e.type==='land-fail'){
        toast(e.reason==='miss'?t('missMsg'):t('tipMsg'));tone(150,.2,'sine',.035);
        if(e.reason==='tip')burst(st.bottle.x,S.GROUND_Y-10,8,'#9a6b48');
      } else if(e.type==='over'){finish()}
    });
  }
  function frame(now){
    if(!running)return;
    var dt=Math.min(.05,(now-last)/1000||0);last=now;acc+=dt;
    while(acc>=S.STEP){S.step(st,S.STEP);acc-=S.STEP;processEvents()}
    var b=st.bottle;
    if(b.inFlight){trail.push({x:b.x,y:b.y,theta:b.theta});if(trail.length>16)trail.shift()}
    for(var i=particles.length-1;i>=0;i--){var p=particles[i];p.life-=.016;p.vy+=420*.016;p.x+=p.vx*.016;p.y+=p.vy*.016;if(p.life<=0)particles.splice(i,1)}
    landFx=Math.max(0,landFx-.016);
    updateHUD();render(now);
    if(running)raf=requestAnimationFrame(frame);
  }

  function roundRect(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r)}
  function drawBottle(x,y,theta,skin,alpha){
    ctx.save();ctx.translate(x,y);ctx.rotate(theta);ctx.globalAlpha=alpha===undefined?1:alpha;
    var cols=['#e7d7bd','#e9b24a','#7fb8a0','#f2efe6','#c9a24a','#c4553b'];
    var body=cols[skin%cols.length],cap=skin===5?'#c4553b':'#5a4636';
    // 影子已在外部绘制；这里画瓶身（质心在瓶身中部）
    ctx.fillStyle='rgba(61,43,32,.10)';ctx.beginPath();ctx.ellipse(0,BH2()*0.95,BW*0.62,7,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=body;ctx.strokeStyle='#6f513a';ctx.lineWidth=2.5;
    roundRect(-BW/2,-BH2(),BW,BH,8);ctx.fill();ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,.35)';roundRect(-BW/2+4,-BH2()+4,7,BH-14,4);ctx.fill();
    ctx.fillStyle=cap;roundRect(-11,-BH2()-13,22,15,4);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.5)';ctx.fillRect(-7,-BH2()-9,4,7);
    ctx.strokeStyle='#6f513a';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-BW/2+2,-BH2()+26);ctx.lineTo(BW/2-2,-BH2()+26);ctx.stroke();
    ctx.restore();
  }
  function BH2(){return S.BH/2}

  function render(now){
    ctx.clearRect(0,0,W,H);
    // 暖色厨房台面背景
    var g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#fff6e6');g.addColorStop(.55,'#f7e4c7');g.addColorStop(1,'#e8c99c');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.globalAlpha=.12;ctx.strokeStyle='#b3764a';ctx.lineWidth=1;
    for(var x=0;x<W;x+=64){ctx.beginPath();ctx.moveTo(x,S.GROUND_Y);ctx.lineTo(x,H);ctx.stroke()}
    ctx.globalAlpha=1;
    // 桌面
    ctx.fillStyle='#c99a6b';ctx.fillRect(0,S.GROUND_Y,W,H-S.GROUND_Y);
    ctx.fillStyle='#b07d4f';ctx.fillRect(0,S.GROUND_Y,W,10);
    ctx.fillStyle='rgba(255,255,255,.10)';ctx.fillRect(0,S.GROUND_Y+10,W,4);
    if(!st){renderIdle();return}
    // 风向旗
    var wx=W-92,wy=64;ctx.fillStyle='#7a5b42';ctx.font='700 13px Trebuchet MS';ctx.textAlign='right';
    ctx.fillText(st.windOn?(st.wind<0?t('windL'):t('windR')):t('calm'),wx-30,wy);
    if(st.windOn){ctx.save();ctx.translate(wx,wy-4);ctx.strokeStyle='#c4553b';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-16,0);ctx.lineTo(16,0);ctx.stroke();ctx.beginPath();var d=st.wind<0?-1:1;ctx.moveTo(d*16,0);ctx.lineTo(d*8,-6);ctx.lineTo(d*8,6);ctx.closePath();ctx.fillStyle='#c4553b';ctx.fill();ctx.restore()}
    // 目标垫
    var pad=st.pad,px=pad.x-pad.w/2;
    ctx.fillStyle='rgba(78,141,106,.18)';roundRect(px-4,S.GROUND_Y-6,pad.w+8,22,8);ctx.fill();
    ctx.fillStyle='#4e8d6a';roundRect(px,S.GROUND_Y-9,pad.w,12,5);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.35)';ctx.fillRect(px+3,S.GROUND_Y-8,pad.w-6,3);
    // 甜点区（力度51%–55%对应的落点带，仅提示题材手感，不直接判成败）
    ctx.strokeStyle='rgba(196,85,59,.55)';ctx.lineWidth=2;ctx.setLineDash([5,5]);ctx.beginPath();
    ctx.moveTo(st.pad.x-6,S.GROUND_Y-14);ctx.lineTo(st.pad.x+6,S.GROUND_Y-14);ctx.stroke();ctx.setLineDash([]);
    // 起抛台
    ctx.fillStyle='#8a5f3c';roundRect(S.LAUNCH_X-46,S.GROUND_Y-14,92,14,4);ctx.fill();
    // 预测弧线（蓄力中）
    if(st.charging&&!st.bottle.inFlight){
      var pr=S.predict(st,st.power);
      ctx.strokeStyle='rgba(122,91,66,.5)';ctx.lineWidth=2;ctx.setLineDash([7,7]);ctx.beginPath();
      ctx.moveTo(S.LAUNCH_X,S.LAUNCH_Y);pr.pts.forEach(function(p){ctx.lineTo(p.x,p.y)});ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle=pr.ok?'rgba(78,141,106,.9)':'rgba(196,85,59,.75)';ctx.beginPath();ctx.arc(pr.landX,S.GROUND_Y-4,7,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(pr.landX,S.GROUND_Y-4,11,0,Math.PI*2);ctx.stroke();
    }
    // 拖尾
    trail.forEach(function(p,i){ctx.globalAlpha=i/trail.length*.3;ctx.fillStyle='#c4553b';ctx.beginPath();ctx.arc(p.x,p.y,3+i/trail.length*3,0,Math.PI*2);ctx.fill()});ctx.globalAlpha=1;
    // 瓶子
    var b=st.bottle,skin=0;
    var landY=b.landed?(S.GROUND_Y-BH2()-(b.outcome==='stand'||b.outcome==='save'?0:8)):b.y;
    var drawTheta=b.landed&&(b.outcome==='stand'||b.outcome==='save')?0:b.theta;
    drawBottle(b.x,landY,drawTheta,skin,1);
    // 粒子
    particles.forEach(function(p){ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.sz,0,Math.PI*2);ctx.fill()});ctx.globalAlpha=1;
    // 落地冲击环
    if(landFx>0){ctx.globalAlpha=landFx/.4;ctx.strokeStyle='#e0a25b';ctx.lineWidth=4;ctx.beginPath();ctx.arc(b.x,S.GROUND_Y-8,(1-landFx/.4)*60+10,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1}
    // 立稳计数牌
    ctx.textAlign='center';ctx.fillStyle='#7a5b42';ctx.font='700 13px Trebuchet MS';
    var st2=b.inFlight?'IN FLIGHT':(b.outcome?t(b.outcome):t('power'));
    ctx.fillText(st2,W/2,H-26);
    // toast
    if(toastUntil>now){ctx.fillStyle='#3d2b22';ctx.globalAlpha=.88;roundRect(W/2-160,H-70,320,34,17);ctx.fill();ctx.globalAlpha=1;ctx.fillStyle='#fff5e6';ctx.font='700 14px Trebuchet MS';ctx.fillText($('toast').textContent,W/2,H-48)}
  }
  function renderIdle(){
    ctx.fillStyle='#c99a6b';ctx.fillRect(0,S.GROUND_Y,W,H-S.GROUND_Y);
    ctx.fillStyle='#8a5f3c';roundRect(S.LAUNCH_X-46,S.GROUND_Y-14,92,14,4);ctx.fill();
    ctx.fillStyle='#4e8d6a';roundRect(S.PAD_BASE_X-100,S.GROUND_Y-9,200,12,5);ctx.fill();
    drawBottle(S.LAUNCH_X,S.LAUNCH_Y,0,0,1);
  }
  function pos(e){var r=cv.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height}}
  function down(e){if(!running||!st||st.phase!=='playing')return;if(e.cancelable)e.preventDefault();S.beginCharge(st)}
  function up(e){if(!running||!st)return;S.release(st)}
  cv.addEventListener('pointerdown',function(e){try{cv.setPointerCapture(e.pointerId)}catch(_){}down(e)});
  cv.addEventListener('pointerup',up);
  cv.addEventListener('pointercancel',function(){if(st)st.charging=false});
  cv.addEventListener('touchstart',function(e){e.preventDefault()},{passive:false});
  window.addEventListener('keydown',function(e){if(e.code==='Space'){if(running&&st){if(st.charging)S.release(st);else S.beginCharge(st)}else if($('ovStart').hidden===false||$('ovResult').hidden===false)startGame();e.preventDefault()}});
  window.addEventListener('keyup',function(e){if(e.code==='Space'&&running&&st&&st.charging)S.release(st)});
  $('btnStart').onclick=startGame;$('btnAgain').onclick=startGame;$('btnRestart').onclick=startGame;
  $('btnHome').onclick=function(){running=false;cancelAnimationFrame(raf);st=null;show('start');render(performance.now())};
  $('btnBook').onclick=function(){var names=['first','streak5','streak10','perfect5','score2k','streak15'],glyphs=['◈','✦','✷','★','◆','✺'],m=milestones();$('bookGrid').innerHTML=names.map(function(k,i){var got=m[k],c=save.codex[k]||0;return'<div class="book-cell'+(got?'':' locked')+'"><span class="glyph">'+glyphs[i]+'</span><span class="nm">'+t(k)+'</span><span class="cnt">'+(c?'×'+c:t('bk'+i))+'</span></div>'}).join('');show('book')};
  $('btnBookClose').onclick=function(){show(st&&st.phase==='playing'?'none':'start')};
  $('btnMute').onclick=function(){muted=!muted;save.muted=muted;persist();if(window.BGM)BGM.setMuted(muted);$('btnMute').textContent=muted?'×':'♪';$('btnMute').setAttribute('aria-label',t(muted?'unmute':'mute'))};
  i18n.mount(function(){updateHUD();$('btnMute').textContent=muted?'×':'♪'});
  addEventListener('resize',fit);fit();render(performance.now());

  window.__FLIP={
    state:function(){return st},start:startGame,beginCharge:function(){if(st)return S.beginCharge(st)},
    release:function(){if(st)return S.release(st)},launchAt:function(p){if(st)return S.launchAt(st,p)},
    predict:function(p){return st?S.predict(st,p):null},step:function(dt){if(st)S.step(st,dt)},
    render:render,muted:function(){return muted},get save(){return save}
  };
  if(params.get('auto')==='1'){
    document.documentElement.classList.add('autoshot');startGame();
    // 抛出一个正在飞行、接近立稳的瓶子，推进一两秒，供缩略图截到真实画面
    S.launchAt(st,0.53);
    for(var i=0;i<34;i++)S.step(st,S.STEP);
    st.charging=false;updateHUD();render(performance.now());
  }
})();
