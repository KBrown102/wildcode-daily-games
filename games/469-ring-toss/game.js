(function(){
'use strict';
const W=720,H=1160,DT=1/120,R=58,INNER=45,PEG_R=17,TUBE=13,START={x:360,y:966};
const PEGS=[
 {x:360,y:470,name:'金柱',points:500,color:'#c4553b'},
 {x:190,y:615,name:'青玉',points:180,color:'#477568'},
 {x:530,y:615,name:'青玉',points:180,color:'#477568'},
 {x:245,y:350,name:'铜铃',points:220,color:'#b78b45'},
 {x:475,y:350,name:'铜铃',points:220,color:'#b78b45'}
];
const $=id=>document.getElementById(id);let cv=$('cv'),ctx=cv.getContext('2d');
const KEY='ringtoss469';
let save={best:0,book:[],mute:false,throws:0};
try{const raw=localStorage.getItem(KEY);if(raw)save=Object.assign(save,JSON.parse(raw));}catch(e){}
function persist(){try{localStorage.setItem(KEY,JSON.stringify(save));}catch(e){}}
let st=null,particles=[],banners=[],last=0,acc=0,drag=null,toastTimer=0,audio=null;
function reset(){
 st={phase:'hand',rings:[],score:0,left:6,streak:0,hits:0,pegs:PEGS.map(p=>({...p,lit:false})),aim:null,elapsed:0,auto:!!new URLSearchParams(location.search).get('auto'),bestStart:save.best};
 particles=[];banners=[];updateUI();
}
function sound(freq,dur,type){
 if(save.mute||!navigator.userActivation.hasBeenActive)return;
 try{if(!audio)audio=new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();
 const o=audio.createOscillator(),g=audio.createGain();o.type=type||'sine';o.frequency.value=freq;g.gain.setValueAtTime(.0001,audio.currentTime);g.gain.exponentialRampToValueAtTime(.11,audio.currentTime+.008);g.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+dur);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+dur+.02);}catch(e){}
}
function burst(x,y,color,n){for(let i=0;i<(n||16);i++){const a=Math.random()*Math.PI*2,v=50+Math.random()*190;particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:.45+Math.random()*.6,max:1,color});}}
function toast(text){$('toast').textContent=text;$('toast').classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('on'),1000);}
function start(){reset();$('ovStart').style.display='none';$('hud').classList.add('on');sound(523,.14);}
function pull(x,y){
 if(st.phase!=='hand')return;
 let dx=x-START.x,dy=y-START.y;if(dy<0){dy=0;dx=0;}const d=Math.hypot(dx,dy),lim=165,k=d>lim?lim/d:1;
 drag={x:START.x+dx*k,y:START.y+dy*k};st.aim={dx:-dx*k,dy:-dy*k,d:Math.hypot(dx*k,dy*k)};
}
function launch(x,y){
 if(st.phase!=='hand')return;
 if(!drag){drag={...START};st.aim={dx:0,dy:0,d:0};}
 const d=st.aim.d;
 if(d<16){drag=null;st.aim=null;return;}
 const power=Math.min(1,d/150),speed=150+power*280;
 st.rings.push({x:START.x,y:START.y,vx:st.aim.dx/d*speed,vy:st.aim.dy/d*speed,spin:(st.aim.dx/d*6+2.5)*(0.7+power*.5),angle:0,age:0,rest:0,hit:new Set(),dead:false});
 st.phase='flight';st.left--;save.throws++;persist();drag=null;st.aim=null;sound(330,.12,'triangle');updateUI();
}
function scorePeg(r,p){
 if(r.hit.has(p.name))return;
 const dx=r.x-p.x,dy=r.y-p.y,dist=Math.hypot(dx,dy);
 if(dist>INNER-PEG_R)return;
 r.hit.add(p.name);st.hits++;
 let pts=p.points,perfect=dist<13;
 if(perfect){pts+=100;toast('正中！ +'+pts);sound(880,.25,'sine');setTimeout(()=>sound(1175,.3,'sine'),90);}else{toast(p.name+' +'+pts);sound(660,.2,'sine');}
 if(st.streak>=2){pts=Math.round(pts*(1+Math.min(st.streak,5)*.15));}
 st.score+=pts;st.streak++;
 if(!p.lit){p.lit=true;if(save.book.indexOf(p.name)===-1){save.book.push(p.name);persist();}}
 burst(p.x,p.y,p.color,28);banners.push({x:p.x,y:p.y-55,text:'+'+pts,life:1});
 updateUI();
}
function physics(dt){
 if(st.phase==='over')return;
 st.elapsed+=dt;
 for(const r of st.rings){
  if(r.dead)continue;r.age+=dt;
  const f=Math.pow(.42,dt);r.vx*=f;r.vy*=f;r.x+=r.vx*dt;r.y+=r.vy*dt;r.angle+=r.spin*dt;r.spin*=Math.pow(.55,dt);
  if(r.x<R+8){r.x=R+8;r.vx=Math.abs(r.vx)*.48;}if(r.x>W-R-8){r.x=W-R-8;r.vx=-Math.abs(r.vx)*.48;}
  if(r.y<R+8){r.y=R+8;r.vy=Math.abs(r.vy)*.48;}
  for(const p of st.pegs){
   if(r.hit.has(p.name))continue;
   const dx=r.x-p.x,dy=r.y-p.y,dist=Math.hypot(dx,dy)||.001;
   scorePeg(r,p);if(r.hit.has(p.name))continue;
   const qx=r.x-dx/dist*R,qy=r.y-dy/dist*R;
   const ex=qx-p.x,ey=qy-p.y,ed=Math.hypot(ex,ey)||.001;
   // 圈口正对柱体且正在接近时，圈沿从柱顶翻套进去，不被侧缘提前弹开。
   if(Math.abs(dx)<INNER-PEG_R && dist<125 && dx*r.vx+dy*r.vy<0)continue;
   if(ed<PEG_R+TUBE){
    let nx=ex/ed,ny=ey/ed;if(ed<.01){nx=dx/dist;ny=dy/dist;}
    const overlap=PEG_R+TUBE-ed;r.x+=nx*overlap;r.y+=ny*overlap;
    const surf=[-ny*r.spin*R*.12,nx*r.spin*R*.12],rvx=r.vx+surf[0],rvy=r.vy+surf[1],vn=rvx*nx+rvy*ny;
    if(vn<0){r.vx-=1.52*vn*nx;r.vy-=1.52*vn*ny;r.vx*=.88;r.vy*=.88;r.spin*=.86;if(Math.abs(vn)>45)sound(240+Math.random()*90,.06,'triangle');}
   }
  }
  if(r.y>H+R+40||r.age>14){r.dead=true;continue;}
  if(Math.hypot(r.vx,r.vy)<9)r.rest+=dt;else r.rest=0;
  if(r.rest>.18)r.dead=true;
 }
 if(st.phase==='flight'&&st.rings.every(r=>r.dead)){
  if(st.left<=0){finish();}else{st.phase='hand';if(st.streak===0)updateUI();}
 }
 for(const p of particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.97;p.vy*=.97;}
 particles=particles.filter(p=>p.life>0);
 for(const b of banners){b.life-=dt;b.y-=30*dt;}banners=banners.filter(b=>b.life>0);
}
function finish(){
 st.phase='over';if(st.score>save.best){save.best=st.score;persist();}
 const all=st.pegs.every(p=>p.lit),title=all?'五柱通吃，今夜摊主！':st.score>0?'这套圈，有模有样':'差一点，也是手艺';
 $('resultTitle').textContent=title;$('resultScore').textContent=st.score;
 $('resultText').textContent='套住 '+st.hits+' / 5 柱 · 历史最佳 '+save.best+(all?' · 五柱图鉴已集齐':'');
 $('ovResult').style.display='flex';updateUI();sound(523,.25);setTimeout(()=>sound(659,.25),130);setTimeout(()=>sound(784,.4),260);
}
function updateUI(){
 $('score').textContent=st.score;$('best').textContent=Math.max(save.best,st.score);$('left').textContent=st.left;
 $('streak').textContent=st.streak>1?'×'+(1+Math.min(st.streak,5)*.15).toFixed(2):'';
 $('btnMute').textContent=save.mute?'×':'♪';$('hint').style.opacity=st.phase==='hand'?1:0;
}
function openBook(){
 $('pegGrid').innerHTML=st.pegs.map(p=>'<div class="pegCard '+(p.lit?'on':'')+'"><i>⌂</i>'+p.name+'<br>'+p.points+'</div>').join('');
 $('ovBook').style.display='flex';sound(440,.1);
}
function fit(){
 const sc=Math.min(innerWidth/W,innerHeight/H);document.documentElement.style.setProperty('--sc',sc);
 cv.width=W;cv.height=H;
}
function circle(x,y,r,fill,stroke,lw){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw||1;ctx.stroke();}}
function bg(){
 const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#183932');g.addColorStop(.48,'#315b4d');g.addColorStop(1,'#172f2c');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 ctx.save();ctx.globalAlpha=.13;ctx.strokeStyle='#e7d6a5';ctx.lineWidth=2;
 for(let y=70;y<H;y+=95){ctx.beginPath();ctx.moveTo(0,y);ctx.bezierCurveTo(220,y-13,480,y+14,W,y);ctx.stroke();}
 for(let i=0;i<14;i++){let x=(i*137)%W;ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x-16,300,x+19,750,x-4,H);ctx.stroke();}ctx.restore();
 // hanging night-market lamps
 for(const [x,y] of [[70,108],[650,108]]){ctx.strokeStyle='#c9b57a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,y-28);ctx.stroke();const rg=ctx.createRadialGradient(x,y,2,x,y,85);rg.addColorStop(0,'#ffdc8d55');rg.addColorStop(1,'#ffdc8d00');ctx.fillStyle=rg;ctx.fillRect(x-85,y-85,170,170);circle(x,y,23,'#c4553b','#e5bd77',2);ctx.fillStyle='#f5d792';ctx.fillRect(x-14,y-3,28,3);}
 // counter edge
 ctx.fillStyle='#102824';ctx.fillRect(0,1004,W,156);ctx.fillStyle='#c3a76b';ctx.fillRect(0,1003,W,5);
 ctx.globalAlpha=.16;for(let i=0;i<10;i++){ctx.fillStyle=i%2?'#e4c585':'#0b1c1a';ctx.fillRect(i*80-20,1020,45,150);}ctx.globalAlpha=1;
}
function drawPeg(p){
 ctx.save();ctx.translate(p.x,p.y);
 ctx.fillStyle='#071b1866';ctx.beginPath();ctx.ellipse(8,25,40,13,0,0,Math.PI*2);ctx.fill();
 if(p.lit){const rg=ctx.createRadialGradient(0,0,3,0,0,90);rg.addColorStop(0,'#ffe6a055');rg.addColorStop(1,'#ffe6a000');ctx.fillStyle=rg;ctx.fillRect(-90,-90,180,180);}
 ctx.fillStyle='#d5c496';ctx.fillRect(-6,-45,12,50);circle(0,-47,7,'#f5dfaa');
 ctx.fillStyle=p.lit?'#e6b95e':'#a8c2ae';ctx.beginPath();ctx.roundRect(-23,-18,46,52,10);ctx.fill();ctx.strokeStyle=p.lit?'#ffe6a0':'#557c69';ctx.lineWidth=3;ctx.stroke();
 ctx.fillStyle=p.lit?'#9c392c':'#477568';ctx.beginPath();ctx.roundRect(-16,-11,32,30,7);ctx.fill();
 if(p.lit){circle(0,3,9,'#ffe6a0');}else{circle(0,3,5,'#c4553b');}
 ctx.fillStyle=p.lit?'#ffe6a0':'#a6bfae';ctx.font='16px sans-serif';ctx.textAlign='center';ctx.fillText(p.name,0,62);ctx.restore();
}
function drawRing(r,ghost){
 ctx.save();ctx.translate(r.x,r.y);ctx.rotate(r.angle||0);
 ctx.lineWidth=TUBE;ctx.strokeStyle=ghost?'#f4dcab55':'#d9b96f';ctx.beginPath();ctx.arc(0,0,R,0,Math.PI*2);ctx.stroke();
 ctx.lineWidth=5;ctx.strokeStyle=ghost?'#fff0c522':'#fff0c5';ctx.beginPath();ctx.arc(0,0,R-3,Math.PI*1.05,Math.PI*1.72);ctx.stroke();
 ctx.lineWidth=3;ctx.strokeStyle=ghost?'#fff0c511':'#8e5f35';ctx.beginPath();ctx.arc(0,0,R+5,0,Math.PI*2);ctx.stroke();ctx.restore();
}
function drawAim(){
 if(!st.aim||st.aim.d<10)return;const d=st.aim.d,speed=150+Math.min(1,d/150)*280,vx=st.aim.dx/d*speed,vy=st.aim.dy/d*speed;
 ctx.save();for(let i=1;i<17;i++){let t=i*.095,x=START.x+vx*(1-Math.pow(.42,t))/0.8675,y=START.y+vy*(1-Math.pow(.42,t))/0.8675;if(y<100)break;circle(x,y,Math.max(1.5,4-i*.15),'#ffe6a0'+Math.round(180-i*8).toString(16).padStart(2,'0'));}ctx.restore();
}
function render(){
 bg();st.pegs.forEach(drawPeg);drawAim();
 for(const r of st.rings)drawRing(r,false);
 if(drag&&st.phase==='hand')drawRing(drag,false);
 else if(st.phase==='hand'){const pulse=1+Math.sin(st.elapsed*3)*.025;ctx.save();ctx.translate(START.x,START.y);ctx.scale(pulse,pulse);drawRing({x:0,y:0,angle:0},true);ctx.restore();
  ctx.fillStyle='#d8c48e';ctx.font='15px sans-serif';ctx.textAlign='center';ctx.fillText('从这里向下拉',START.x,START.y+100);}
 for(const p of particles){ctx.globalAlpha=Math.min(1,p.life*2);circle(p.x,p.y,3,p.color);}ctx.globalAlpha=1;
 for(const b of banners){ctx.globalAlpha=Math.min(1,b.life*2);ctx.fillStyle='#ffe6a0';ctx.font='bold 28px sans-serif';ctx.textAlign='center';ctx.fillText(b.text,b.x,b.y);}ctx.globalAlpha=1;
}
function frame(t){const dt=Math.min(.05,(t-last)/1000||0);last=t;acc+=dt;while(acc>=DT){physics(DT);acc-=DT;}render();requestAnimationFrame(frame);}
function pos(e){const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};}
cv.addEventListener('pointerdown',e=>{if(st.phase!=='hand')return;const p=pos(e);if(Math.hypot(p.x-START.x,p.y-START.y)<115){cv.setPointerCapture(e.pointerId);pull(p.x,p.y);e.preventDefault();}});
cv.addEventListener('pointermove',e=>{if(!drag)return;const p=pos(e);pull(p.x,p.y);e.preventDefault();});
cv.addEventListener('pointerup',e=>{if(!drag)return;const p=pos(e);launch(p.x,p.y);e.preventDefault();});
cv.addEventListener('pointercancel',()=>{drag=null;st.aim=null;});
addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();if(st.phase==='hand'){st.aim={dx:0,dy:-150,d:150};launch(START.x,START.y-150);}}});
$('btnStart').onclick=start;$('btnRetry').onclick=()=>{$('ovResult').style.display='none';start();};
$('btnFinish').onclick=()=>{if(st.phase!=='over')finish();};$('btnBook').onclick=openBook;$('btnBookBack').onclick=()=>{$('ovBook').style.display='none';};
$('btnMute').onclick=()=>{save.mute=!save.mute;persist();if(window.BGM)BGM.setMuted(save.mute);updateUI();};
if(save.mute&&window.BGM)BGM.setMuted(true);
addEventListener('resize',fit);fit();reset();
if(st.auto){document.documentElement.classList.add('autoshot');$('ovStart').style.display='none';$('hud').classList.add('on');st.phase='flight';st.left=5;st.score=500;st.pegs[0].lit=true;st.rings.push({x:310,y:610,vx:85,vy:-42,spin:3,angle:.5,age:0,rest:0,hit:new Set(['金柱']),dead:false});}
window.__ring={get st(){return st;},get save(){return save;},CONST:{W,H,DT,R,INNER,PEG_R,TUBE,START,PEGS},reset,start,pull,launch,physics,finish,scorePeg,updateUI,render,setMute:m=>{save.mute=m;if(window.BGM)BGM.setMuted(m);persist();updateUI();}};
requestAnimationFrame(frame);
})();
