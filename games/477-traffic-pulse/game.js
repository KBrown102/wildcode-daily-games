/* 477 红绿灯调度 · 渲染 / 输入 / 存档 */
(function () {
  'use strict';
  const S = window.TrafficSim;
  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const DICT = {
    zh: { title:'绿灯调度', brand:'城市交通台', score:'输送分', best:'最佳', time:'剩余', queue:'路口车辆', district:'城区', flow:'连续通过', ew:'东西向', ns:'南北向', hintGreen:'东西向通行', hintRed:'路口清空中', tip:'切换方向会先清空路口；别让一边等太久。', lead:'你不是在开车，你在决定整座城市什么时候呼吸。', intro:'90 秒一班。按 Q / E 或点按钮切换红绿灯，清空路口后放行另一边。连续通过会叠倍率，车队越顺，得分越高。', start:'开始值班', startHint:'鼠标 / 触摸 / 键盘均可', shiftDone:'本班结束', delivered:'安全通过', bestCombo:'最高连流', efficiency:'通行率', switches:'切换次数', again:'再值一班', home:'回到台前', book:'图鉴', bookTitle:'城区图鉴', bookIntro:'分数会打开新的城区，也带来更密的早高峰。', oldtown:'旧城', market:'集市', night:'夜港', locked:'未解锁', unlockAt:'最佳 {n} 分解锁', ewSub:'横向车流', nsSub:'纵向车流', noteGreat:'路口像上了发条，车流一路顺到地平线。', noteGood:'节奏已经找到了，下一班还能更顺。', noteBusy:'车都在等，但城市记住了你的每一次判断。', redWait:'切换中 · 等待清空', greenEW:'东西向通行', greenNS:'南北向通行', waitStart:'等待首次放行', live:'实时 / 477', eyebrowStart:'交通信号模拟器', eyebrowResult:'本班结束', close:'关闭', mute:'静音', unmute:'取消静音', canvas:'十字路口交通调度画面' },
    en: { title:'Traffic Pulse', brand:'CITY TRAFFIC DESK', score:'FLOW SCORE', best:'BEST', time:'LEFT', queue:'IN NETWORK', district:'DISTRICT', flow:'FLOW STREAK', ew:'EAST–WEST', ns:'NORTH–SOUTH', hintGreen:'East–west moving', hintRed:'Clearing junction', tip:'Every switch clears the junction first. Do not leave one side waiting too long.', lead:'You are not driving. You decide when the whole city breathes.', intro:'Work one 90-second shift. Press Q / E or tap a button to switch the lights. Continuous traffic builds a multiplier.', start:'Clock in', startHint:'Mouse / touch / keyboard', shiftDone:'Shift complete', delivered:'CARS THROUGH', bestCombo:'BEST STREAK', efficiency:'CLEARANCE', switches:'SWITCHES', again:'Another shift', home:'Back to desk', book:'Districts', bookTitle:'District atlas', bookIntro:'Higher scores unlock new districts with denser rush hours.', oldtown:'Old Town', market:'Night Market', night:'Harbor Lights', locked:'Locked', unlockAt:'Unlock at {n} best score', ewSub:'Horizontal traffic', nsSub:'Vertical traffic', noteGreat:'The junction hums. Traffic rolls all the way to the horizon.', noteGood:'You found the rhythm. The next shift can flow even better.', noteBusy:'Cars are waiting, but the city remembers every call.', redWait:'Switching · clearing', greenEW:'East–west moving', greenNS:'North–south moving', waitStart:'Awaiting first release', live:'LIVE / 477', eyebrowStart:'TRAFFIC CONTROL SIMULATOR', eyebrowResult:'SHIFT COMPLETE', close:'Close', mute:'Mute', unmute:'Unmute', canvas:'Traffic control junction' },
    es: { title:'Pulso de Tráfico', brand:'CENTRO DE TRÁFICO', score:'PUNTOS', best:'RÉCORD', time:'TIEMPO', queue:'EN LA RED', district:'ZONA', flow:'RACHA', ew:'ESTE–OESTE', ns:'NORTE–SUR', hintGreen:'Este–oeste activo', hintRed:'Despejando cruce', tip:'Cada cambio despeja el cruce primero. No dejes esperar demasiado a un lado.', lead:'No conduces. Decides cuándo respira toda la ciudad.', intro:'Turno de 90 segundos. Pulsa Q / E o un botón para cambiar los semáforos. El flujo continuo sube el multiplicador.', start:'Empezar turno', startHint:'Ratón / táctil / teclado', shiftDone:'Turno terminado', delivered:'COCHES PASADOS', bestCombo:'MEJOR RACHA', efficiency:'CIRCULACIÓN', switches:'CAMBIOS', again:'Otro turno', home:'Volver', book:'Zonas', bookTitle:'Atlas de zonas', bookIntro:'Más puntos abren zonas nuevas con hora punta más densa.', oldtown:'Casco Antiguo', market:'Mercado Nocturno', night:'Puerto de Luces', locked:'Bloqueado', unlockAt:'Desbloquea con {n} puntos', ewSub:'Tráfico horizontal', nsSub:'Tráfico vertical', noteGreat:'El cruce zumba. Los coches llegan hasta el horizonte.', noteGood:'Ya encontraste el ritmo. El próximo turno puede ser mejor.', noteBusy:'Los coches esperan, pero la ciudad recuerda cada decisión.', redWait:'Cambiando · despejando', greenEW:'Este–oeste activo', greenNS:'Norte–sur activo', waitStart:'Esperando primera salida', live:'EN VIVO / 477', eyebrowStart:'SIMULADOR DE SEMÁFOROS', eyebrowResult:'TURNO TERMINADO', close:'Cerrar', mute:'Silenciar', unmute:'Activar sonido', canvas:'Cruce de control de tráfico' },
    pt: { title:'Pulso do Trânsito', brand:'CENTRAL DE TRÂNSITO', score:'PONTOS', best:'RECORDE', time:'TEMPO', queue:'NA REDE', district:'REGIÃO', flow:'SEQUÊNCIA', ew:'LESTE–OESTE', ns:'NORTE–SUL', hintGreen:'Leste–oeste ativo', hintRed:'Limpando o cruzamento', tip:'Cada troca limpa o cruzamento primeiro. Não deixe um lado esperar demais.', lead:'Você não dirige. Decide quando a cidade inteira respira.', intro:'Turno de 90 segundos. Pressione Q / E ou toque para trocar os sinais. O fluxo contínuo aumenta o multiplicador.', start:'Iniciar turno', startHint:'Mouse / toque / teclado', shiftDone:'Turno concluído', delivered:'CARROS PASSARAM', bestCombo:'MELOR SEQUÊNCIA', efficiency:'CIRCULAÇÃO', switches:'TROCAS', again:'Outro turno', home:'Voltar', book:'Regiões', bookTitle:'Atlas de regiões', bookIntro:'Pontuações maiores abrem regiões com trânsito mais intenso.', oldtown:'Centro Antigo', market:'Mercado Noturno', night:'Porto de Luzes', locked:'Bloqueado', unlockAt:'Desbloqueia com {n} pontos', ewSub:'Trânsito horizontal', nsSub:'Trânsito vertical', noteGreat:'O cruzamento canta. Os carros seguem até o horizonte.', noteGood:'Você achou o ritmo. O próximo turno pode fluir melhor.', noteBusy:'Os carros esperam, mas a cidade lembra cada decisão.', redWait:'Trocando · limpando', greenEW:'Leste–oeste ativo', greenNS:'Norte–sul ativo', waitStart:'Aguardando primeira liberação', live:'AO VIVO / 477', eyebrowStart:'SIMULADOR DE SEMÁFOROS', eyebrowResult:'TURNO CONCLUÍDO', close:'Fechar', mute:'Silenciar', unmute:'Ativar som', canvas:'Cruzamento de controle de trânsito' },
    ja: { title:'信号機リズム', brand:'都市交通指令室', score:'交通スコア', best:'ベスト', time:'残り時間', queue:'走行中', district:'地区', flow:'連続通行', ew:'東西', ns:'南北', hintGreen:'東西に通行', hintRed:'交差点を整理中', tip:'切替時はまず交差点を空にします。片側を待たせすぎないで。', lead:'運転するのではない。街が呼吸するタイミングを決める。', intro:'90秒の勤務。Q / E キーかボタンで信号を切替。連続通過で倍率が上がります。', start:'勤務開始', startHint:'マウス / タッチ / キー', shiftDone:'勤務終了', delivered:'通過台数', bestCombo:'最大連続', efficiency:'通行率', switches:'切替回数', again:'もう一勤務', home:'戻る', book:'地区', bookTitle:'地区図鑑', bookIntro:'スコアで新しい地区が開き、ラッシュも激しくなります。', oldtown:'旧市街', market:'夜市', night:'灯り港', locked:'未解放', unlockAt:'ベスト{n}点で解放', ewSub:'東西の車流', nsSub:'南北の車流', noteGreat:'交差点は快調。車は地平線まで流れていきます。', noteGood:'リズムをつかみました。次の勤務はもっと順調に。', noteBusy:'車は待っています。それでも街は判断を覚えています。', redWait:'切替中 · 整理中', greenEW:'東西に通行', greenNS:'南北に通行', waitStart:'初回の放行を待機中', live:'ライブ / 477', eyebrowStart:'交通信号シミュレーター', eyebrowResult:'勤務終了', close:'閉じる', mute:'ミュート', unmute:'ミュート解除', canvas:'交通整理の交差点' }
  };
  const params = new URLSearchParams(location.search);
  const i18n = window.GameI18n ? window.GameI18n.create(DICT) : null;
  const t = i18n ? i18n.t : key => (DICT.zh[key] || key);

  const SAVE_KEY = 'traffic_pulse_v1';
  const blankSave = () => ({ best:0, total:0, codex:{taxi:0,bus:0,van:0}, muted:false, district:0 });
  let save = blankSave();
  try { const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (raw && typeof raw === 'object') save = Object.assign(blankSave(), raw, { codex:Object.assign(blankSave().codex,raw.codex||{}) }); } catch (_) {}
  const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {} };
  let world = S.createWorld(477), acc = 0, last = performance.now(), particles = [];
  const themes = [
    { ground:'#d7dfcf', block:'#bccab5', block2:'#c7d2bd', road:'#70817e', line:'#e8e8cd', accent:'#2b8d6c', sky:'#e9eee0' },
    { ground:'#e4d5bd', block:'#cfb795', block2:'#d9c3a3', road:'#7e7b72', line:'#f5e5b8', accent:'#c66b45', sky:'#f1e2c7' },
    { ground:'#263c43', block:'#314b50', block2:'#294147', road:'#152c34', line:'#88aaa0', accent:'#e5ad57', sky:'#20363e' }
  ];
  function setText(id, v) { $(id).textContent = v; }
  function queueFor(axis) { return world.cars.filter(c => S.LANES[c.lane].axis === axis).length; }
  function multiplier() { return Math.min(3, 1 + Math.floor(Math.max(0, world.combo - 1) / 4) * .25); }
  function updateHUD() {
    setText('score', world.score); setText('best', Math.max(save.best, world.score));
    setText('time', Math.max(0, Math.ceil(S.ROUND_TIME - world.t)));
    setText('queue', world.cars.length); setText('combo', '×' + multiplier().toFixed(2).replace(/0$/, ''));
    setText('districtName', t(S.DISTRICTS[world.district].key));
    const ew = world.signal === 'ew', ns = world.signal === 'ns';
    $('lightEW').className = 'lamp ' + (ew ? 'green' : 'red');
    $('lightNS').className = 'lamp ' + (ns ? 'green' : 'red');
    $('btnEW').className = 'axis-btn ew' + (ew ? ' active' : '') + (world.pending === 'ew' ? ' pending' : '');
    $('btnNS').className = 'axis-btn ns' + (ns ? ' active' : '') + (world.pending === 'ns' ? ' pending' : '');
    setText('signalHint', world.pending ? t('redWait') : world.signal === 'clear' ? t('waitStart') : ew ? t('greenEW') : t('greenNS'));
    $('clearBar').style.width = world.pending ? (100 * (1 - world.clear / S.CLEAR_TIME)) + '%' : '0%';
  }
  function rounded(x,y,w,h,r,fill,stroke) {
    ctx.beginPath(); ctx.roundRect(x,y,w,h,r); ctx.fillStyle=fill; ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();}
  }
  function drawWorld() {
    const th = themes[world.district], night = world.district === 2;
    ctx.clearRect(0,0,720,720); ctx.fillStyle=th.ground; ctx.fillRect(0,0,720,720);
    // 四个城市街区：屋顶、庭院、树，全部程序化。
    const blocks = [[18,18,258,258],[444,18,258,258],[18,444,258,258],[444,444,258,258]];
    blocks.forEach((b,i)=>{
      rounded(b[0],b[1],b[2],b[2],16,th.block);
      rounded(b[0]+15,b[1]+15,b[2]-30,b[2]-30,11,th.block2);
      ctx.fillStyle=night?'#5c7770':'#91a789';
      for(let k=0;k<7;k++){const x=b[0]+30+(k*47)%190,y=b[1]+30+(k*71)%190;ctx.beginPath();ctx.arc(x,y,7+(k%3)*2,0,7);ctx.fill();}
      ctx.fillStyle=night?'#e9be6b':'#edf1df';
      for(let k=0;k<6;k++)ctx.fillRect(b[0]+26+(k*43)%190,b[1]+52+(k*29)%160,10,6);
      ctx.fillStyle=night?'#20363e':'#78916f';ctx.font='700 11px ui-monospace,monospace';ctx.fillText(['MARKET','OFFICE','PARK','STATION'][i],b[0]+22,b[1]+b[2]-22);
    });
    // 道路、斑马线、中心虚线。
    ctx.fillStyle=th.road; ctx.fillRect(276,0,168,720); ctx.fillRect(0,276,720,168);
    ctx.fillStyle=th.line;
    for(let i=0;i<720;i+=34){if(i<250||i>470){ctx.fillRect(357,i,6,18);ctx.fillRect(i,357,18,6);}}
    for(let i=0;i<6;i++){
      ctx.fillRect(292+i*24,260,13,10);ctx.fillRect(292+i*24,450,13,10);
      ctx.fillRect(260,292+i*24,10,13);ctx.fillRect(450,292+i*24,10,13);
    }
    ctx.strokeStyle=th.line;ctx.lineWidth=3;ctx.strokeRect(287,287,146,146);
    // 信号灯：随状态换灯。
    drawSignal(267,267,'ew');drawSignal(453,453,'ns');
    // 车辆按 s 排序绘制，后车压前车。
    world.cars.slice().sort((a,b)=>a.s-b.s).forEach(drawCar);
    // 通过粒子。
    particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill();});
    ctx.globalAlpha=1;
    // 夜间整体轻蓝调。
    if(night){ctx.fillStyle='#0c273522';ctx.fillRect(0,0,720,720);}
  }
  function drawSignal(x,y,axis){
    const on=world.signal===axis, clearing=!!world.pending;
    rounded(x-9,y-9,18,34,6,'#173238','#ffffff30');
    ctx.fillStyle=on?'#52d39c':clearing?'#e9bc58':'#e46c5a';ctx.beginPath();ctx.arc(x,y+2,4.5,0,7);ctx.fill();
    if(on){ctx.fillStyle='#52d39c18';ctx.beginPath();ctx.arc(x,y+2,12,0,7);ctx.fill();}
  }
  function drawCar(c){
    const th=themes[world.district], L=S.LANES[c.lane];
    const h=24;
    // 朝向由车道显式声明，避免南北向沿用水平车旋转规则而侧翻。
    ctx.save(); ctx.translate(c.x,c.y); ctx.rotate(L.angle);
    // 阴影
    ctx.fillStyle='#10262b25';ctx.beginPath();ctx.roundRect(-c.len/2+2,-h/2+4,c.len,h,6);ctx.fill();
    const colors={taxi:'#e8b64d',bus:'#4b8e85',van:'#c96e51'};
    rounded(-c.len/2,-h/2,c.len,h,6,colors[c.type],'#ffffff80');
    // 车窗与车头
    ctx.fillStyle='#203c48';ctx.fillRect(c.len/2-13,-h/2+4,7,h-8);ctx.fillRect(-c.len/2+5,-h/2+4,6,h-8);
    ctx.fillStyle='#f7f2c7';ctx.fillRect(c.len/2-3,-h/2+3,3,4);ctx.fillRect(c.len/2-3,h/2-7,3,4);
    if(c.speed<12){ctx.fillStyle='#ef6c56';ctx.fillRect(-c.len/2,-h/2+2,3,4);ctx.fillRect(-c.len/2,h/2-6,3,4);}
    ctx.restore();
  }
  function addParticles(car){
    const th=themes[world.district];
    for(let i=0;i<7;i++)particles.push({x:car.x,y:car.y,vx:(Math.random()-.5)*80,vy:(Math.random()-.5)*80,life:.7,r:2+Math.random()*2,color:i%2?th.accent:'#f3d074'});
  }
  function finish(){
    world.state='over';
    save.best=Math.max(save.best,world.score);save.total+=world.score;
    Object.keys(world.stats.deliveredByType).forEach(k=>save.codex[k]+=world.stats.deliveredByType[k]);
    let unlocked=save.district||0;S.DISTRICTS.forEach((d,i)=>{if(save.best>=d.threshold)unlocked=Math.max(unlocked,i);});save.district=unlocked;persist();
    setText('resScore',world.score);setText('resCars',world.delivered);setText('resCombo',world.bestCombo);setText('resEff',S.efficiency(world)+'%');setText('resSwitches',world.switches);
    setText('resNote',t(world.score>=2600?'noteGreat':world.score>=900?'noteGood':'noteBusy'));
    $('ovResult').hidden=false;updateBook();
  }
  function start(district){
    S.startRun(world,district===undefined?(save.district||0):district);acc=0;particles=[];$('ovStart').hidden=true;$('ovResult').hidden=true;$('ovBook').hidden=true;updateHUD();
  }
  function home(){world=S.createWorld(477);$('ovResult').hidden=true;$('ovStart').hidden=false;updateHUD();}
  function updateBook(){
    $('bookList').innerHTML='';
    S.DISTRICTS.forEach((d,i)=>{
      const unlocked=(save.district||0)>=i||save.best>=d.threshold;
      const el=document.createElement('div');el.className='book-item'+(unlocked?'':' locked');
      const thumb=document.createElement('div');thumb.className='book-thumb';thumb.style.background=themes[i].accent;
      const body=document.createElement('div');const h=document.createElement('h3');h.textContent=t(d.key);const p=document.createElement('p');p.textContent=unlocked?t('noteGood'):t('unlockAt').replace('{n}',d.threshold);body.append(h,p);el.append(thumb,body);$('bookList').append(el);
    });
  }
  function setMute(m){
    save.muted=m;persist();$('btnMute').textContent=m?'×':'♪';$('btnMute').classList.toggle('muted',m);$('btnMute').setAttribute('aria-label',t(m?'unmute':'mute'));if(window.BGM)BGM.setMuted(m);
  }
  function request(axis){S.requestAxis(world,axis);updateHUD();}
  $('btnStart').addEventListener('click',()=>start());
  $('btnAgain').addEventListener('click',()=>start());
  $('btnHome').addEventListener('click',home);
  $('btnEW').addEventListener('click',()=>request('ew'));
  $('btnNS').addEventListener('click',()=>request('ns'));
  $('btnMute').addEventListener('click',()=>setMute(!save.muted));
  $('btnBook').addEventListener('click',()=>{updateBook();$('ovBook').hidden=false;});
  $('btnBookBack').addEventListener('click',()=>{$('ovBook').hidden=true;});
  window.addEventListener('keydown',e=>{
    if(e.repeat)return;
    if(e.key.toLowerCase()==='q')request('ew');
    if(e.key.toLowerCase()==='e')request('ns');
    if(e.key==='Escape'){$('ovBook').hidden=true;}
  });
  function frame(now){
    const dt=Math.min(.05,(now-last)/1000||0);last=now;
    if(world.state==='playing'){
      acc+=dt;
      while(acc>=S.STEP){S.step(world,S.STEP);acc-=S.STEP;}
      for(const e of world.events){if(e.type==='deliver'){const c=world.cars.find(x=>x.lane&&x.delivered);addParticles(c||{x:360,y:360});}}
      world.events.length=0;
      if(world.state==='over')finish();
      updateHUD();
    }
    particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt*1.6;});particles=particles.filter(p=>p.life>0);
    drawWorld();requestAnimationFrame(frame);
  }
  function auto(){
    document.documentElement.classList.add('autoshot');start(0);
    for(let i=0;i<120*11;i++){
      if(i%180===0){const ew=queueFor('ew'),ns=queueFor('ns');if(world.pending===null&&Math.abs(ew-ns)>2)request(ew>ns?'ew':'ns');}
      S.step(world,S.STEP);for(const e of world.events)if(e.type==='deliver')addParticles({x:340+Math.random()*40,y:340+Math.random()*40});world.events.length=0;
    }
    updateHUD();
  }
  if(i18n)i18n.mount(()=>{
    updateHUD();updateBook();
    $('btnMute').setAttribute('aria-label',t(save.muted?'unmute':'mute'));
    if(!$('ovResult').hidden)setText('resNote',t(world.score>=2600?'noteGreat':world.score>=900?'noteGood':'noteBusy'));
  });
  setMute(save.muted);updateBook();updateHUD();drawWorld();
  window.__TRAFFIC={get world(){return world;},get save(){return save;},sim:S,start,request,updateHUD,step:n=>{for(let i=0;i<n;i++)S.step(world,S.STEP);updateHUD();},finish,auto};
  if(params.get('auto')==='1')auto();
  requestAnimationFrame(frame);
})();
