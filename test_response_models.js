'use strict';
const assert=require('node:assert/strict');
const E=require('./engine.js'),O=require('./offense_models.js'),B=require('./response_models.js');
// Every champion now has a model; remove one here to exercise the generic (unmodeled) path.
require('./engine.js').ABILITIES.MODELS.aatrox&&delete require('./engine.js').ABILITIES.MODELS.aatrox;
const withUnverifiedGrowth=(name,fn)=>{const S0=E.STATS,g=S0.get;S0.get=n=>{const r=g(n);return r&&S0.normalize(n)===S0.normalize(name)?{...r,adGrowth:null}:r;};try{return fn();}finally{S0.get=g;}};
const close=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const s={...E.DEFAULT};
const original=JSON.stringify(s);
const current=JSON.stringify(E.evaluate(s));
const r=B.inspect(s);
assert(r.ready,r.reason);
assert.equal(r.options.seconds,2);
assert.equal(r.options.mode,'autos');
assert.equal(r.current.dead,true);
assert.equal(r.current.damage,0);
assert.equal(r.current.events.length,0);
assert.equal(r.alternative.meetsBuffer,true);
assert.equal(r.alternative.events.length,2);
close(r.alternative.damage,r.alternative.perHit*2);
assert(r.interpretation.includes('Only Maw'));
for(const ev of r.alternative.events){
 close(ev.damage,ev.rawComponents.reduce((total,p)=>total+p.damage,0));
 assert(ev.seconds>0&&ev.seconds<=2);
}
assert(r.alternative.events[1].seconds>r.alternative.events[0].seconds);
const shieldDown=B.inspect({...s,shieldState:'unavailable'});
assert(!shieldDown.current.meetsBuffer&&!shieldDown.alternative.meetsBuffer);
assert.equal(shieldDown.alternative.damage,0);
const ap900=B.inspect({...s,ap:900});
assert(!ap900.current.meetsBuffer&&!ap900.alternative.meetsBuffer);
const miss=B.inspect({...s,ap:900,w:false});
assert(miss.current.meetsBuffer&&miss.alternative.meetsBuffer);
const long=B.inspect({...s,ap:900,w:false},{seconds:4});
assert(long.current.events.length>long.alternative.events.length,'Wit\'s End AS can schedule more discrete attacks');
assert(long.current.damage>long.alternative.damage,'conditional survival unlocks Wit\'s End attack opportunity');
const q=B.inspect(s,{mode:'q'});
assert.equal(q.options.mode,'q');
assert.equal(q.alternative.events.length,1);
close(q.alternative.damage,O.inspect(s,s.test).actions.find(a=>a.id==='q').total);
assert(q.alternative.events[0].rawComponents.some(p=>p.type==='physical'));
assert(q.alternative.events[0].rawComponents.some(p=>p.type==='true'));
const notRank=B.inspect({...s,player:'garen',level:1,ap:0},{mode:'r'});
assert.equal(notRank.options.mode,'autos','do not offer ultimate before it is learned');
const garen=B.inspect({...s,player:'garen',level:11,ap:0,hpPct:100,opponent:'lux'},{mode:'r'});
assert.equal(garen.options.mode,'r');
assert(garen.alternative.events.every(x=>x.rawComponents.every(p=>p.type==='true')));
const hp300=B.inspect(s,{buffer:300});
assert(!hp300.alternative.meetsBuffer&&hp300.alternative.passesSurvival);
assert.equal(hp300.alternative.damage,0,'chosen safety filter is an explicit gate');
assert(hp300.alternative.theoreticalDamage>0);
const kaenic=B.inspect({...s,test:'kaenic'});
assert(kaenic.alternative.meetsBuffer);
const extreme=B.inspect({...s,ap:1000000},{seconds:4});
assert(extreme.ready && extreme.variants.every(row=>Number.isFinite(row.incomingHp)));
assert(extreme.variants.every(row=>row.damage===0));
assert.equal(B.inspect({...s,opponent:'aatrox'}).ready,false);
assert.equal(withUnverifiedGrowth('Veigar',()=>B.inspect({...s,player:'veigar'}).ready),false,'unverified growth stays gated');
assert.equal(B.windowValue('bad'),2);
assert.equal(B.bufferValue(5),0);
assert.equal(B.modeValue('invented'),'autos');
assert.equal(JSON.stringify(s),original,'does not modify incoming state');
assert.equal(JSON.stringify(E.evaluate(s)),current,'does not change existing combat calculations');
let count=0;
for(const player of ['yi','garen'])for(const opponent of ['veigar','annie','lux','ahri'])
 for(const ap of [0,610,2500,10000])for(const item of ['wits','maw','kaenic','hex','force'])
 for(const seconds of B.WINDOWS)for(const buffer of B.BUFFERS){
  const state={...s,player,opponent,ap,test:item};
  const out=B.inspect(state,{seconds,buffer});
  assert(out.ready);
  for(const row of out.variants){
   assert(Number.isFinite(row.incomingHp)&&Number.isFinite(row.damage));
   assert(row.damage>=0);
   assert(row.meetsBuffer ? row.passesSurvival : row.damage===0);
   assert.equal(row.events.length,row.meetsBuffer?row.plannedHits:0);
   for(let i=0;i<row.events.length;i++){
    const hit=row.events[i];
    assert(Number.isFinite(hit.damage)&&hit.damage>=0);
    if(i>0)assert(hit.seconds>row.events[i-1].seconds);
   }
  }
  count++;
 }
console.log('PASS: conditional post-burst response, discrete attacks, separate Q/R, damage parts, shield readiness, AP extremes, immutability and '+count+' scenario sweeps');
