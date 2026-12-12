const assert=require('node:assert/strict');
const E=require('./engine.js');
let count=0;const ok=(v,m)=>{assert(v,m);count++};const close=(a,b,why)=>ok(Math.abs(a-b)<1e-6,why+': '+a+' vs '+b);
for(const ap of [0,1200,1201,2500,10000,1000000]){
 for(const opponent of ['veigar','annie']){
  const s={...E.DEFAULT,ap,opponent};
  const a=E.evaluate(s),r=E.explainDecision(s);
  ok(Number.isFinite(a.current.hp)&&Number.isFinite(a.test.hp),`finite HP, AP=${ap}, ${opponent}`);
  ok(Number.isFinite(a.deltaDamage),`finite auto sample, AP=${ap}, ${opponent}`);
  close(r.netHpChange,a.deltaHp,'evidence matches simulation');
  const threat=E.exploreThreatAP(s);
  ok(threat.maxAP>=ap,`AP coverage, ${ap}`);
  ok(threat.bands.at(-1).to===threat.maxAP,'covers full domain');
  ok(threat.bands.length>0,'nonempty threat bands');
  ok(threat.maxAP/threat.step<=455,'bounded AP sample count');
 }
}
const s={...E.DEFAULT,opponent:'annie',ap:0,rRank:2,qRank:5,wRank:3,modelOptions:{tibbersSec:0}};
const noAnniePen={...s,rRank:0,r:false};
const pen=.15; const mr=E.simulate(s,'none').stats.mr;
for(const [name,rank,base] of [['Q',5,260],['W',3,150],['R',2,275]]){
 const only={...s,q:name==='Q',w:name==='W',r:name==='R'};
 const ev=E.simulate(only,'none').events.at(-1);
 close(ev.raw,base,`${name} zero AP`);
 close(ev.mitigated,E.magic(base,mr*(1-pen)),`${name} Annie passive penetration`);
}
for(const ap of [100,345,3500]){
 const state={...s,ap,q:true,w:true,r:true};
 for(const [n,rank,base,ratio] of [['Q',5,260,.8],['W',3,150,.8],['R',2,275,.75]]){
  const ev=E.simulate(state,'none').events.find(x=>x.id===n);
  close(ev.raw,base+ratio*ap,n+' Annie scaling');
 }
}
const veigar={...E.DEFAULT,ap:610};
close(E.simulate(veigar,'wits').hp,E.simulate({...veigar,opponent:'veigar'},'wits').hp,'Veigar baseline unchanged');
for(const opponent of ['veigar','annie'])for(const ap of [900,2500,10000])for(const item of ['wits','maw','hex','kaenic']){
 const state={...E.DEFAULT,opponent,ap,base:item};
 const bp=E.breakpoint(state,item);
 ok(bp.needed!==null,`found MR breakpoint ${opponent} ${ap} ${item}`);
 if(bp.needed>0){
  ok(E.simulate(state,item,{extraMR:bp.needed}).hp>0,`MR breakpoint survives ${opponent} ${ap} ${item}`);
  if(bp.needed<=10000){
   for(let mr=0;mr<bp.needed;mr++){
    if(!E.simulate(state,item,{extraMR:mr}).dead)throw Error(`Earlier safe MR ${mr} for ${opponent} ${ap} ${item}`);
   }
   count++;
  }
 }
}
const nonMono={...E.DEFAULT,base:'hex',ap:2500};
ok(E.breakpoint(nonMono,'hex').needed===371,'first Lifeline survival pocket found, not later one');
const high={...E.DEFAULT,opponent:'veigar',ap:1000000};
ok(E.breakpoint(high,'wits').needed>1200,'MR search does not silently cap at 1200');
console.log(`PASS: ${count} AP, second-encounter, and breakpoint regression checks`);
