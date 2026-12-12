'use strict';
const assert=require('node:assert/strict');
const E=require('./engine.js'),T=require('./tradeoff_models.js');
// Every champion now has a model; remove one here to exercise the generic (unmodeled) path.
require('./engine.js').ABILITIES.MODELS.aatrox&&delete require('./engine.js').ABILITIES.MODELS.aatrox;
const withUnverifiedGrowth=(name,fn)=>{const S0=E.STATS,g=S0.get;S0.get=n=>{const r=g(n);return r&&S0.normalize(n)===S0.normalize(name)?{...r,adGrowth:null}:r;};try{return fn();}finally{S0.get=g;}};
const near=(a,b,eps=1e-7)=>assert(Math.abs(a-b)<eps,`${a} != ${b}`);
const s={...E.DEFAULT};
const initial=JSON.stringify(s);
const resultsBefore=JSON.stringify(E.evaluate(s));
const shortlist=T.inspect(s,0);
assert(shortlist.ready,shortlist.reason);
assert.equal(shortlist.examinedCount,E.legalAlternatives(s).length,'every legal catalog item, never the empty slot');
assert.equal(shortlist.eligibleCount,shortlist.rows.filter(r=>r.survives).length,'eligible = surviving rows');
assert(shortlist.eligibleCount>=3,'several 26.24 items survive the default burst');
assert(shortlist.rows.some(x=>x.id===s.base && x.isCurrent));
assert(shortlist.rows.some(x=>x.id===s.test && x.isTest));
// 26.24 catalog snapshot: Kaenic protects most, Shieldbow keeps most auto damage, Verdant Barrier's spell shield is the cheapest save.
assert.deepEqual(shortlist.picks.map(x=>[x.row.id,x.roles[0]]),[
 ['kaenic','Most protection'],['shieldbow','Most modeled offense'],['verdant','Lower item cost']]);
for(const row of shortlist.rows){
 const sim=E.simulate(s,row.id),auto=E.autoSample(s,row.id);
 near(row.hp,sim.hp);near(row.autoDamage,auto.damage);
 assert.equal(row.survives,sim.hp>0);
 assert.equal(row.marginMet,row.survives);
 assert(Number.isFinite(row.singleHit)&&row.singleHit>=0);
}
const more=T.inspect(s,300);
assert(more.ready);
assert.equal(more.eligibleCount,more.rows.filter(r=>r.survives&&r.hp>=300).length);
assert(!more.rows.find(x=>x.id==='maw').marginMet);
assert(more.rows.find(x=>x.id==='force').marginMet);
assert(!more.picks.some(x=>x.row.id==='maw'));
assert.equal(T.inspect(s,999).margin,0,'unsupported margin does not silently add arbitrary config');
const no=T.inspect({...s,ap:10000},0);
assert.equal(no.eligibleCount,0,'revive/stasis do not survive: held spells land afterwards');
assert.equal(no.picks.length,0,'never call a lethal option a survival recommendation');
assert.equal(no.nearest.length,3);
assert(no.nearest.every(x=>!x.survives));
const only=T.inspect({...s,ap:900},0);
assert(only.eligibleCount>=1);
assert(only.picks.length<=3&&only.picks.every(p=>p.row.survives),'de-duplicated picks, all survive');
assert.equal(only.picks.flatMap(p=>p.roles).length,3,'three priorities always assigned');
const garen=T.inspect({...s,player:'garen',opponent:'annie'},100);
assert(garen.ready);
assert(garen.eligibleCount>0);
const unmodeled=T.inspect({...s,opponent:'aatrox'});
assert.equal(unmodeled.ready,false);
const insufficient=withUnverifiedGrowth('Veigar',()=>T.inspect({...s,player:'veigar'}));
assert.equal(insufficient.ready,false,'unverified AD growth gates the offense lens');
const serialized=JSON.stringify(s);
assert.equal(serialized,initial,'no mutation of original user state');
assert.equal(JSON.stringify(E.evaluate(s)),resultsBefore,'calculations identical after inspection');
let count=0;
for(const player of ['yi','garen'])for(const opponent of ['veigar','annie','lux','ahri'])
 for(const level of [1,6,11,18])for(const ap of [0,610,1800,10000])for(const margin of T.MARGINS){
  const a={...s,player,opponent,level,ap};const result=T.inspect(a,margin);
  assert.equal(result.ready,true);
  assert.equal(result.examinedCount,E.legalAlternatives(a).length);
  assert.equal(result.rows.filter(x=>x.marginMet).length,result.eligibleCount);
  assert(result.rows.every(x=>Number.isFinite(x.hp)&&Number.isFinite(x.autoDamage)&&Number.isFinite(x.singleHit)));
  assert(result.picks.every(x=>x.row.marginMet));
  assert(result.nearest.every(x=>!x.marginMet));
  count++;
 }
console.log('PASS: trade-off model gating, three different default priorities, safety margin controls, no false survival recommendations, no mutations, '+count+' scenario sweeps');
