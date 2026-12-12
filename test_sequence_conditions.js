'use strict';
const assert=require('node:assert/strict');
const S=require('./sequence_conditions.js');
const E=require('./engine.js');
// Every champion now has a model; remove one here to exercise the generic (unmodeled) path.
require('./engine.js').ABILITIES.MODELS.aatrox&&delete require('./engine.js').ABILITIES.MODELS.aatrox;
const R=require('./reliability_models.js');
const approx=(a,b,eps=1e-6)=>assert(Math.abs(a-b)<eps,`${a} differs from ${b}`);
const state={...E.DEFAULT};
assert.deepEqual(S.SHIELD_STATES,['prepared','unavailable']);
assert.deepEqual(S.FOLLOWUP_PRESETS,[0,150,300,500]);
assert.equal(S.shieldState('corrupt'),'prepared');
assert.equal(S.followUpValue(999),0);
assert.equal(S.followUpValue('300'),300);
const original=JSON.stringify(E.evaluate(state));
const noExtra=E.simulate(state,'maw');
assert.deepEqual(noExtra.events.map(x=>x.id),['START','Q','W','R']);
assert.equal(E.simulate({...state,shieldState:'unavailable'},'maw').hp,E.simulate(state,'maw',{shields:false}).hp);
assert(E.simulate(state,'maw').hp>E.simulate(state,'maw',{shields:false}).hp);
assert.equal(E.simulate({...state,shieldState:'unavailable'},'maw',{shields:true}).hp,E.simulate(state,'maw').hp);
const baselineR=R.inspect(state);
assert(baselineR.ready);
assert.equal(baselineR.selected.length,2);
assert(baselineR.selected.find(x=>x.itemId==='maw').preventsDeath,'default Maw must depend on Lifeline');
assert(baselineR.selected.find(x=>x.itemId==='wits').shieldHpBenefit===0);
for(const id of ['none','wits','force','helm','negatron','ruby','longsword']){
 approx(E.simulate(state,id,{shields:true}).hp,E.simulate(state,id,{shields:false}).hp);
}
for(const dmg of [150,300,500]){
 const withHit={...state,physicalFollowUp:dmg};
 // Universal Lifelines (Sterak's, Shieldbow) may absorb a physical hit; checked separately below.
 for(const id of Object.keys(E.ITEMS).filter(id=>!(E.ITEMS[id].lifeline&&E.ITEMS[id].lifeline.types.includes('physical'))&&!E.ITEMS[id].effects.some(x=>['ignorePain','revive'].includes(x)))){
  const before=E.simulate(state,id),after=E.simulate(withHit,id);
  const end=after.events.at(-1);
  assert.equal(end.id,'FOLLOW_UP');
  assert.equal(end.damageType,'physical');
  assert.equal(end.hypothetical,true);
  approx(end.raw,dmg);
  if(before.hp<=0){
   assert.equal(end.skipped,true);assert.equal(end.damage,0);approx(after.hp,before.hp);
  }else{
   approx(end.mitigated,E.magic(dmg,after.stats.armor));
   approx(end.damage,end.mitigated);
   approx(after.hp,before.hp-end.damage,1e-5);
  }
  approx(after.absorbed,before.absorbed,1e-5);
 }
}
// Physical-only sequences never trigger magic-only Lifeline or Kaenic consumption.
const physicalOnly={...state,q:false,w:false,r:false,physicalFollowUp:500};
for(const id of ['maw','hex','kaenic']){
 const r=E.simulate(physicalOnly,id);assert.equal(r.absorbed,0);
 assert.equal(r.events.length,2);
 approx(r.hp,E.simulate(physicalOnly,id,{shields:false}).hp);
}
assert.equal(E.explainDecision({...state,physicalFollowUp:150}).missedSpells.length,3,'one invented follow-up may not add a missing-spell trial');
assert.equal(E.simulate({...state,opponent:'ahri',physicalFollowUp:300},'kaenic').events.filter(x=>x.id==='Q_RETURN').length,1);
assert.equal(R.inspect({...state,opponent:'aatrox',modelOptions:{genericAutos:0}}).ready,false);
let total=0;
for(const player of ['yi','garen'])for(const opponent of ['veigar','annie','lux','ahri'])
for(const ap of [0,610,2500,10000])for(const dmg of S.FOLLOWUP_PRESETS)
for(const shieldState of S.SHIELD_STATES){
 const s={...state,player,opponent,ap,physicalFollowUp:dmg,shieldState};
 const report=R.inspect(s);
 assert(report.ready);
 for(const row of report.selected){
  assert(Number.isFinite(row.prepared.hp)&&Number.isFinite(row.unavailable.hp));
  assert(row.prepared.hp>=row.unavailable.hp-1e-6);
 }
 const comparison=E.evaluate(s);
 assert(Number.isFinite(comparison.deltaHp));
 assert(Number.isFinite(comparison.deltaDamage));
 assert(comparison.current.events.every(e=>Number.isFinite(e.damage)&&e.damage>=0));
 total++;
}
assert.equal(JSON.stringify(E.evaluate(state)),original,'legacy default unchanged');
console.log(`PASS: default stability, conditional shields, hypothetical physical packet, mixed damage, unsupported gating and ${total} sequence sweeps`);
