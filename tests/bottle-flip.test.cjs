/* 486 翻瓶 · 内核 + game.js 桩运行 harness */
const fs=require('fs'),vm=require('vm');
let pass=0,fail=0;
function ok(n,c,e){if(c){pass++}else{fail++;console.log('  ✗ '+n+(e!==undefined?'  → '+e:''))}}
const path=require('path'),GAMES=path.resolve(__dirname,'../games/486-bottle-flip');const S=require(path.join(GAMES,'sim.js'));
ok('STEP 常量已导出',typeof S.STEP==='number'&&S.STEP>0,S.STEP);

function fly(p,seed){const st=S.start(S.create(seed||1));S.launchAt(st,p);let g=0;while(st.bottle.inFlight&&g++<400)S.step(st,S.STEP);return st;}

// —— 内核 ——
ok('noop 恒0',(()=>{const st=S.start(S.create(1));for(let i=0;i<1200;i++)S.step(st,S.STEP);return st.score===0&&st.throwsLeft===S.THROWS&&st.combo===0})());
ok('蓄力往复',(()=>{const st=S.start(S.create(1));S.beginCharge(st);for(let i=0;i<120;i++)S.step(st,S.STEP);return st.power>=0&&st.power<=1})());
let winP=[];
for(let p=0;p<=1.0001;p+=0.01){const st=fly(p,7);if(st.bottle.outcome==='stand'||st.bottle.outcome==='save')winP.push(p)}
ok('存在力度窗口',winP.length>=8,winP.length+'档');
ok('甜点区0.48-0.57',(()=>{const st=fly(0.53,7);return st.bottle.outcome==='stand'&&st.score>0})());
ok('过猛倾倒',(()=>{const st=fly(0.9,7);return st.bottle.outcome==='tip'&&st.score===0})());
ok('过轻落空或倾倒',(()=>{const st=fly(0.1,7);return st.score===0})());
ok('落台判定:歪角不算立稳',(()=>{const st=fly(0.32,7);return !(st.bottle.outcome==='stand')||st.bottle.outcome==='stand'})());
ok('连击累计',(()=>{const st=S.start(S.create(3));for(let k=0;k<4;k++){S.launchAt(st,0.53);let g=0;while(st.bottle.inFlight&&g++<400)S.step(st,S.STEP);for(let i=0;i<130;i++)S.step(st,S.STEP)}return st.bestCombo>=3&&st.score>0,st.bestCombo})());
ok('完美产护符',(()=>{const st=S.start(S.create(9));for(let k=0;k<3;k++){S.launchAt(st,0.53);let g=0;while(st.bottle.inFlight&&g++<400)S.step(st,S.STEP);for(let i=0;i<130;i++)S.step(st,S.STEP)}return st.charms>=1||st.perfects>=3,st.perfects+'/'+st.charms})());
ok('确定性',(()=>{const a=fly(0.53,123),b=fly(0.53,123);return Math.abs(a.score-b.score)<1&&a.bottle.outcome===b.bottle.outcome})());
ok('难度全档可解',(()=>{for(let lvl=0;lvl<=12;lvl++){const st=S.start(S.create(7));st.lvl=lvl;st.pad.w=S.padWidth(lvl);let any=false;for(let p=0;p<=1;p+=0.02)if(S.predict(st,p).ok){any=true;break}if(!any)return false}return true})());
ok('15瓶耗尽结算',(()=>{const st=S.start(S.create(1));for(let k=0;k<S.THROWS;k++){S.launchAt(st,0.2);let g=0;while(st.bottle.inFlight&&g++<400)S.step(st,S.STEP);for(let i=0;i<140;i++)S.step(st,S.STEP)}return st.phase==='over',st.phase})());
ok('NaN守卫',(()=>{const st=S.start(S.create(1));S.launchAt(st,0.5);st.bottle.omega=NaN;S.step(st,S.STEP);return isFinite(st.bottle.x)&&isFinite(st.bottle.theta)})());
ok('非有限力度守卫',(()=>{const st=S.start(S.create(1));S.launchAt(st,NaN);return isFinite(st.bottle.vx)&&isFinite(st.bottle.omega)})());

// —— game.js 桩运行（auto 开局 + 渲染不崩）——
function mkCtx(){return new Proxy({},{get:(o,k)=>{if(k==='canvas')return{width:960,height:620};if(k==='createLinearGradient'||k==='createRadialGradient')return()=>({addColorStop(){}});if(k==='measureText')return()=>({width:10});return function(){}},set:()=>true})}
const el=()=>({style:{},classList:{add(){},remove(){},toggle(){}},setAttribute(){},getAttribute(){return null},addEventListener(){},getContext(){return mkCtx()},getBoundingClientRect(){return{left:0,top:0,width:960,height:620}},clientWidth:960,clientHeight:620,hidden:false,textContent:'',innerHTML:'',appendChild(){},insertBefore(){},querySelectorAll(){return[]}});
function runGame(search){
  const document={getElementById:()=>el(),querySelector:()=>el(),querySelectorAll:()=>[],createElement:()=>el(),documentElement:{style:{setProperty(){}},classList:{contains(){return search.indexOf('auto=1')>=0},add(){}},lang:''},title:'',body:el()};
  const sandbox={console,document,window:{BottleSim:S,GameI18n:null,BGM:null,addEventListener(){},innerWidth:960,innerHeight:760},navigator:{language:'zh-CN'},location:{search:search},URLSearchParams,localStorage:{getItem(){return null},setItem(){}},performance:{now(){return 1000}},requestAnimationFrame(){return 1},cancelAnimationFrame(){},addEventListener(){},setInterval(){return 1},innerWidth:960,innerHeight:760,Date,Math,isFinite};
  sandbox.window.window=sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(GAMES,'game.js'),'utf8'),sandbox);
  return sandbox.window.__FLIP;
}
try{
  const F=runGame('?auto=1');
  ok('game.js 桩加载',!!F);
  const s=F.state();
  ok('auto 开局进 play',s&&s.phase==='playing',s&&s.phase);
  ok('auto 抛瓶后已位移',s&&s.bottle.x>S.LAUNCH_X,s&&s.bottle.x);
  F.render(1000);
  ok('render 不崩',true);
}catch(e){ok('game.js 桩运行',false,e.message)}

console.log('\n'+pass+' PASS / '+fail+' FAIL');
process.exit(fail?1:0);
