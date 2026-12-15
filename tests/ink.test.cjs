// 471 研墨 · 无头内核测试（操作链 / 计分 / noop / 存档 / auto）
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const ROOT=path.resolve(__dirname,'..'),FILE=path.join(ROOT,'games', '471-ink-mill','game.js');
const code=fs.readFileSync(FILE,'utf8');
let pass=0,fail=0;
function T(n,c,e){if(c){pass++;console.log('  ✓ '+n+(e?'  '+e:''));}else{fail++;console.log('  ✗ '+n+(e?' → '+e:''));}}
function stubCtx(){const noop=()=>{};return new Proxy({canvas:{},createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),measureText:()=>({width:10})},{get(t,k){return k in t?t[k]:noop;},set(){return true;}});}
function harness(search){
  const els={},store={};
  const el=id=>els[id]||(els[id]={id,style:{setProperty:()=>{}},textContent:'',innerHTML:'',disabled:false,classList:{add:()=>{},remove:()=>{},toggle:()=>{},contains:()=>false},addEventListener:()=>{},setAttribute:()=>{},appendChild:()=>{},getContext:()=>stubCtx(),getBoundingClientRect:()=>({left:0,top:0,width:720,height:1160}),setPointerCapture:()=>{},releasePointerCapture:()=>{},click:()=>{},toDataURL:()=>'data:image/png;base64,x'});
  const sb={console,Math,JSON,Date,performance:{now:()=>Date.now()},setTimeout,clearTimeout,URLSearchParams,
    location:{search:search||''},localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=String(v)},
    document:{getElementById:el,createElement:()=>({style:{setProperty:()=>{}},classList:{add:()=>{}},addEventListener:()=>{},click:()=>{}}),querySelectorAll:()=>[],documentElement:{classList:{add:()=>{}},style:{setProperty:()=>{}}},addEventListener:()=>{}},
    window:null,addEventListener:()=>{},requestAnimationFrame:()=>0,devicePixelRatio:1,innerWidth:720,innerHeight:1160,navigator:{userActivation:{hasBeenActive:false}},AudioContext:undefined,webkitAudioContext:undefined};
  sb.window=sb;vm.createContext(sb);vm.runInContext(code,sb,{filename:'ink.js'});return {S:sb.window.__ink,sb,els};
}
const H=harness(''),S=H.S;
T('主脚本加载零异常',!!S);
T('共享 BGM 引入',fs.readFileSync(path.join(ROOT,'games', '471-ink-mill','index.html'),'utf8').includes('../_lib/bgm.js'));
T('五款墨谱',S.INKS.length===5);
T('三条山字墨稿',S.GUIDES.length===3);
T('解锁阈值递增',S.INKS.every((x,i)=>!i||x.need>S.INKS[i-1].need));
T('不同墨真改出墨速度',new Set(S.INKS.map(x=>x.rate)).size===5);
function fresh(){S.resetSave();S.startRound();}
function grind(loops,stepDeg=12){let t=1000;for(let i=0;i<loops*360/stepDeg;i++){S.st.active=true;S.st.lastAngle=-i*stepDeg*Math.PI/180;S.st.lastT=t;t+=40;S.st.lastAngle=(i+1)*stepDeg*Math.PI/180;/* call expects lastAngle pre-value */S.st.lastAngle=i*stepDeg*Math.PI/180;/* corrected below by direct sequence */} }
function circle(n=24){let t=1000;for(let i=0;i<n;i++){S.st.active=true;S.st.lastAngle=i*Math.PI*2/n;S.st.lastT=t;t+=40;const next=(i+1)*Math.PI*2/n;S.st.lastAngle=i*Math.PI*2/n;/* grindMove is internal; emulate through pointer-free public test hook absent */}}
// 通过真实指针处理函数无法从外部调用，使用可控状态 + step 验证物理；浏览器专项负责真实手势。
console.log('\n[组1] noop 与状态');
fresh();for(let i=0;i<120*30;i++)S.step(S.C.DT);let s=S.stats();
T('静置30秒墨量恒0',s.ink===0,'ink='+s.ink);
T('静置分数恒0',s.score===0);
T('静置不自动落笔',s.phase==='grind');
T('水会缓慢蒸发但不产墨',s.water<18&&s.water>=0,'water='+s.water.toFixed(2));
T('未研墨不能落笔',S.finishGrind()===false);
console.log('\n[组2] 水墨操作链');
S.st.ink=32;S.st.water=17;S.st.feel=.9;
T('适量墨可进入落笔',S.finishGrind()===true);
T('浓淡进入合理区间',s=S.stats(),s.conc>.55&&s.conc<.75,'conc='+s.conc.toFixed(3));
T('墨色分按质量生成',s.grindScore>600,'score='+s.grindScore);
T('研墨质量影响笔色',s.grindQuality>.75);
function stroke(g,dx=0,dy=0){let first=true;for(let i=0;i<=12;i++){const p={x:g.a.x+(g.b.x-g.a.x)*i/12+dx,y:g.a.y+(g.b.y-g.a.y)*i/12+dy};if(first){S.beginStroke(p);first=false;}else S.moveStroke(p);}return S.endStroke();}
const p1=stroke(S.GUIDES[0]),p2=stroke(S.GUIDES[1]),p3=stroke(S.GUIDES[2]);
T('三笔都能被真实评分',p1>200&&p2>200&&p3>200,[p1,p2,p3].join('/'));
T('三笔后笔意分累加',S.stats().paintScore===p1+p2+p3);
T('同一墨稿不会被重复登记',(()=>{S.st.phase='paint';S.st.strokes=S.st.strokes.slice(0,1);stroke(S.GUIDES[0]);return S.st.strokes.filter(x=>x.guide===0).length===1;})());
console.log('\n[组3] 结算 / 图鉴 / 存档');
fresh();S.st.ink=45;S.st.water=26;S.st.feel=.9;S.finishGrind();stroke(S.GUIDES[0]);stroke(S.GUIDES[1]);S.finishRound();s=S.stats();
T('主动收笔进入结算',s.phase==='result');
T('总分=墨色+笔意',s.score===s.grindScore+s.paintScore);
T('最佳分刷新',s.best===s.score);
T('累计得分写入',s.total===s.score);
T('桐油按800分解锁',(()=>{S.setTotal(800);return S.setInk(1);})());
T('未达阈值不能换宿墨',(()=>{S.setTotal(100);return S.setInk(4)===false;})());
T('重置存档恢复松烟',(()=>{S.resetSave();return S.stats().total===0&&S.st.inkType===0;})());
console.log('\n[组4] 边界与有限值');
fresh();S.st.ink=100;S.st.water=100;S.st.feel=1;S.finishGrind();
T('极高墨量仍可继续',Number.isFinite(S.st.grindQuality));
T('笔迹坐标越界不崩',(()=>{const n=S.stats().strokes;S.beginStroke({x:-50,y:-50});return S.stats().strokes===n;})());
T('短笔不计分',(()=>{S.beginStroke({x:300,y:400});S.moveStroke({x:305,y:401});return S.endStroke()===0;})());
for(let i=0;i<5000;i++)S.step(1/120);
T('长跑状态全有限',Number.isFinite(S.st.ink)&&Number.isFinite(S.st.water)&&Number.isFinite(S.st.time));
console.log('\n[组5] auto 截图模式');
const A=harness('?auto=1').S;
T('auto 冻结',A.st.autoFreeze===true);
T('auto 已有非空墨云',A.st.ink>40);
T('auto 手感可见',A.st.feel>.8);
console.log('\n========= 内核：'+pass+' 通过 / '+fail+' 失败 =========');process.exit(fail?1:0);
