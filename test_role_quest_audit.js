'use strict';
const assert=require('node:assert/strict');
const E=require('./engine.js');
const Q=E.QUESTS, O=require('./offense_models.js'), B=require('./response_models.js');
const near=(x,y,tol=1e-6)=>assert(Math.abs(x-y)<=tol,`${x} != ${y}`);
const base={...E.DEFAULT};
let checked=0;
for(const role of Object.keys(Q.ROLES))for(const completed of [false,true])for(const boot of Object.keys(Q.BOOTS)){
 for(const side of ['player','enemy']){
  const state={...base,[side+'Role']:role,[side+'Quest']:completed,[side+'Boot']:boot};
  const st=Q.status(state,side);
  if(role!=='mid'){
   assert.equal(st.bootId,'none',`${role} shouldn't activate Mid-only boots`);
   assert.equal(st.upgraded,false);
   assert.deepEqual(st.bonuses,{});
  }else{
   assert.equal(st.bootId,boot);
   assert.equal(st.upgraded,completed&&boot!=='none');
  }
  checked++;
 }
}
// This used to leak Sorcerer's magic-penetration into Top and other roles.
for(const role of ['none','top','jungle','bot','support']){
 const roleState={...base,playerRole:role,playerQuest:true,playerBoot:'sorcs'};
 near(E.autoSample(roleState,'wits').damage,E.autoSample({...roleState,playerBoot:'none'},'wits').damage);
 near(O.inspect(roleState,'wits').actions.find(a=>a.id==='auto').total,O.inspect({...roleState,playerBoot:'none'},'wits').actions.find(a=>a.id==='auto').total);
}
// Mid boots must apply Tier 2 before completion and Tier 3 after completion.
const mid={...base,playerRole:'mid',playerBoot:'sorcs',playerQuest:false,ap:0,hpPct:100};
const noBoot={...mid,playerBoot:'none'};
const upgraded={...mid,playerQuest:true};
const low=O.inspect(mid,'wits'),high=O.inspect(upgraded,'wits');
assert(E.autoSample(mid,'wits').damage>E.autoSample(noBoot,'wits').damage);
assert(E.autoSample(upgraded,'wits').damage>E.autoSample(mid,'wits').damage);
const typeTotal=(model,type)=>model.actions.find(a=>a.id==='auto').parts.filter(p=>p.type===type).reduce((n,p)=>n+p.damage,0);
assert(typeTotal(high,'magic')>typeTotal(low,'magic'),'Mid upgraded penetration affects outgoing on-hit');
near(typeTotal(high,'physical'),typeTotal(low,'physical'));
assert(O.inspect(upgraded,'wits').actions.find(a=>a.id==='q').parts.find(p=>p.type==='magic').damage > O.inspect(mid,'wits').actions.find(a=>a.id==='q').parts.find(p=>p.type==='magic').damage);
const reply=B.inspect({...upgraded,base:'wits',test:'wits'},{seconds:4});
assert(reply.ready);
assert(reply.current.perHit> B.inspect({...mid,base:'wits',test:'wits'},{seconds:4}).current.perHit);
// No change to other damage types or the unconfigured default.
const original=E.evaluate(base);
near(original.current.hp,-125.61588946854204,1e-3);
assert.equal(Q.status({...base,playerRole:'top',playerQuest:true,playerBoot:'mercs'}).maxLevel,20);
console.log(`PASS: ${checked} role/quest/boots/side combinations; boots only Mid; outgoing magic penetration in 4s, Q and Response; default unchanged`);
