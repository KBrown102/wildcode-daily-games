// 473 套印 · 无头内核测试（工艺操作链 / 计分 / noop / 存档 / auto）
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const ROOT=path.resolve(__dirname,'..'),FILE=path.join(ROOT,'games', '473-overprint','game.js');
const code=fs.readFileSync(FILE,'utf8');
let pass=0,fail=0;
function T(n,c,e){if(c){pass++;console.log('  ✓ '+n+(e?'  '+e:''));}else{fail++;console.log('  ✗ '+n+(e?' → '+e:''));}}
function stubCtx(){const noop=()=>{};return new Proxy({canvas:{},createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),measureText:()=>({width:10})},{get(t,k){return k in t?t[k]:noop;},set(){return true;}});}
function harness(search){
  const els={},store={};
  const el=id=>els[id]||(els[id]={id,style:{setProperty:()=>{}},textContent:'',innerHTML:'',disabled:false,classList:{add:()=>{},remove:()=>{},toggle:()=>{},contains:()=>false},addEventListener:()=>{},setAttribute:()=>{},appendChild:()=>{},getContext:()=>stubCtx(),getBoundingClientRect:()=>({left:0,top:0,width:720,height:1160}),setPointerCapture:()=>{},releasePointerCapture:()=>{},click:()=>{},toDataURL:()=>'data:image/png;base64,x'});
  const sb={console,Math,JSON,Date,Uint8Array,performance:{now:()=>Date.now()},setTimeout,clearTimeout,URLSearchParams,
    location:{search:search||''},localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=String(v)},
    document:{getElementById:el,createElement:()=>({style:{setProperty:()=>{}},classList:{add:()=>{}},addEventListener:()=>{},click:()=>{}}),querySelectorAll:()=>[{classList:{toggle:()=>{}}},{classList:{toggle:()=>{}}},{classList:{toggle:()=>{}}}],documentElement:{classList:{add:()=>{}},style:{setProperty:()=>{}}},addEventListener:()=>{}},
    window:null,addEventListener:()=>{},requestAnimationFrame:()=>0,devicePixelRatio:1,innerWidth:720,innerHeight:1160,navigator:{userActivation:{hasBeenActive:false}},AudioContext:undefined,webkitAudioContext:undefined};
  sb.window=sb;vm.createContext(sb);vm.runInContext(code,sb,{filename:'overprint.js'});return {S:sb.window.__print,sb,els};
}
const H=harness(''),S=H.S;
T('主脚本加载零异常',!!S);
T('共享 BGM 引入',fs.readFileSync(path.join(ROOT,'games', '473-overprint','index.html'),'utf8').includes('../_lib/bgm.js'));
T('五幅画谱',S.DESIGNS.length===5);
T('解锁阈值递增',S.DESIGNS.every((x,i)=>!i||x.need>S.DESIGNS[i-1].need));
T('每幅画≥3版',S.DESIGNS.every(d=>d.plates.length>=3));
T('每版有颜色与图元',S.DESIGNS.every(d=>d.plates.every(p=>p.color&&p.prims&&p.prims.length)));

console.log('\n[组1] noop 与状态');
S.resetSave();S.startRound();
for(let i=0;i<120*30;i++)S.step(S.C.DT);
let s=S.stats();
T('静置30秒墨量恒0',s.ink===0,'ink='+s.ink);
T('静置拓印恒0',s.rub===0);
T('静置未对位',s.aligned===false);
T('静置分数恒0',s.score===0);
T('墨不足不能覆纸',S.advance()===false&&S.stats().phase==='ink');
T('未对位对位分为0',S.alignScore()===0);

console.log('\n[组2] 刷墨/对位/拓印操作链');
S.resetSave();S.startRound();
// 用笔刷扫满整个宣纸（覆盖所有图元）
function sweep(pass){for(let gy=0;gy<24;gy++)for(let gx=0;gx<24;gx++){S.brushAt((gx+.5)/24,(gy+.5)/24);}}
// ink 阶段
sweep();s=S.stats();
T('刷墨覆盖率达可覆纸阈值',s.ink>0.3,'ink='+s.ink.toFixed(3));
T('覆纸进入对位',S.advance()===true&&S.stats().phase==='align');
// 对位：初始 off 为 0，但 aligned=false；拖一下再 setOffset 归零
S.moveAlign(0.02,-0.01);
S.setOffset(0,0);s=S.stats();
T('对位归零得满分',s.align>0.99,'align='+s.align.toFixed(3));
T('落刷进入拓印',S.advance()===true&&S.stats().phase==='rub');
sweep();s=S.stats();
T('拓印覆盖率达可揭纸阈值',s.rub>0.3,'rub='+s.rub.toFixed(3));
const pl0=S.stats().pl;
S.advance();s=S.stats();
const pt=s.scores[s.scores.length-1];
T('揭纸进入下一版',s.pl===pl0+1&&s.phase==='ink');
T('该版得分>0',pt>0,'pt='+pt);
T('已印层+1',s.printed===1);

console.log('\n[组3] 完成整幅画 / 结算 / 存档');
S.resetSave();S.startRound();
const npl=S.DESIGNS[0].plates.length;
for(let pl=0;pl<npl;pl++){
  sweep();S.advance();       // ink->align
  S.moveAlign(0.01,0.01);S.setOffset(0,0);
  S.advance();               // align->rub
  sweep();S.advance();       // rub->揭纸
}
s=S.stats();
T('全部版印完进入结算',s.phase==='result','phase='+s.phase);
T('结算有总分',s.score>0,'score='+s.score);
T('最佳分刷新',s.best===s.score);
T('累计分写入',s.total===s.score);
T('墨/对位/拓分项齐全',(()=>{const r=S.st.result;return r&&Number.isFinite(r.ink)&&Number.isFinite(r.align)&&Number.isFinite(r.rub);})());
T('满分套印接近满分',s.score>=90,'score='+s.score);

console.log('\n[组4] 错版惩罚 / 边界 / 图鉴');
S.resetSave();S.startRound();
sweep();S.advance();S.moveAlign(0.01,0);S.setOffset(0.2,0.15);S.advance();sweep();
S.advance();s=S.stats();
const bad=s.scores[s.scores.length-1];
T('错版得分明显低于对准',bad<pt,'bad='+bad+' vs对准='+pt);
T('对位分随偏移下降',S.alignScore()<0.3);
S.startRound();
T('重刷此版重置覆盖',(()=>{sweep();const before=S.inkCov();S.redoPlate();return before>0&&S.inkCov()===0;})());
T('越界刷墨不崩',(()=>{const n=S.stats().ink;S.brushAt(-1,-1);return S.stats().ink===n;})());
T('非有限偏移被拒',S.setOffset(NaN,0)===false);
T('累计分解锁梅谱',(()=>{S.setTotal(400);return S.selectDesign(1)===true;})());
T('未达阈值不能选牡丹',(()=>{S.setTotal(100);return S.selectDesign(4)===false;})());
for(let i=0;i<3000;i++)S.step(1/120);
T('长跑状态全有限',Number.isFinite(S.stats().ink)&&Number.isFinite(S.stats().rub));

console.log('\n[组5] auto 截图模式');
const A=harness('?auto=1').S;
T('auto 冻结',A.stats().autoFreeze===true);
T('auto 预置五版叠色画',A.stats().printed===5);
T('auto 有有效得分',A.stats().score>0);
console.log('\n========= 内核：'+pass+' 通过 / '+fail+' 失败 =========');process.exit(fail?1:0);
