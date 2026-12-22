// 房主穩定度：隊友亂傳資料、中途加入離開，任何模式都不能當掉或算出 NaN
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'js');
for (const f of ['race_tracks.js', 'race_arenas.js']) eval.call(global, fs.readFileSync(path.join(dir, f), 'utf8').replace(/^const (RACE_\w+)/m, 'global.$1'));
const W = require(path.join(dir, 'sim.js'));
const J=[undefined,null,NaN,Infinity,-Infinity,1e308,-1,'x','',{},[],[NaN],true,1e9,'__proto__',{x:NaN}];const R=Math.random,pk=a=>a[R()*a.length|0];
const errs={};function T(n,f){try{return f()}catch(e){const k=n+' '+e.message+' '+(e.stack.split('\n')[1]||'').trim().slice(0,90);errs[k]=(errs[k]||0)+1}}
function bad(o,path,d,out,seen){if(d>5||out.length>3)return;if(typeof o==='number'){if(o!==o)out.push(path);return}if(o&&typeof o==='object'){if(seen.has(o))return;seen.add(o);for(const k in o)bad(o[k],path+'.'+k,d+1,out,seen)}}
const nan={};
for(const mode of ['coop','hunt','td','br','escape','relic','race'])for(let run=0;run<2;run++){
 const S=new W.Sim();S.mode=mode;S.map=(run*3)%W.MAPS.length;if(run%2)S.pvp=true;const ids=['h','a','b','c'];ids.forEach(i=>T('add',()=>S.addPlayer(i,'n'+i,{c:R()*8|0,eq:[1,3]})));T('start '+mode,()=>S.startDay(1+run*2));
 for(let t=0;t<900;t++){const id=pk(ids);const g=()=>R()<0.35?pk(J):R()*60;
  switch(R()*14|0){case 0:T('input',()=>S.setInput(id,R()<0.3?(pk(J)||{}):{x:g(),z:g(),y:g(),yaw:g(),r:g(),jp:R()<.3?pk(J):0,sk:R()<.2,sm:R()<.2,e:R()<.3,tt:g(),run:pk(J),id:g()}));break;case 1:T('look',()=>S.updateLook(id,pk(J)));break;case 2:T('atk',()=>S.attack(id,g()));break;case 3:case 4:T('gun',()=>S.shoot(id,g()));break;case 5:T('tower',()=>S.buildTower(id));break;case 6:T('bomb',()=>S.bomb(id,g()));break;case 7:T('reload',()=>S.reloadGun(id));break;case 8:T('sw',()=>S.switchGun(id));break;case 9:T('air',()=>S.airStrike(id,g(),g()));break;case 10:T('eq',()=>S.setEquip(id,pk(J)));break;
   case 11:if(R()<.05&&ids.length>2){const q=ids.pop();T('rm',()=>S.removePlayer(q))}break;case 12:if(R()<.05){const q='n'+t;ids.push(q);T('join',()=>S.addPlayer(q,'zz',pk(J)||{}))}break;}
  T('step '+mode,()=>S.step(0.05));T('snap',()=>JSON.stringify(S.snapshot()));T('ev',()=>{S.events.splice(0)});
  if(t%100===99){const o=[];bad({p:S.players,m:S.monsters,time:S.time,money:S.money},mode,0,o,new Set());o.forEach(x=>{const k=x.replace(/\.\d+/g,'.#');nan[k]=(nan[k]||0)+1})}
  if(S.phase!=='play'){T('next',()=>S.startDay(1))}
 }}
require('assert').deepStrictEqual([errs, nan], [{}, {}]); console.log('fuzz ok');
