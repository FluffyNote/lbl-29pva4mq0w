/* League Build Lab — conditional shield reliability comparison.
   Does not assume shield cooldown length, trigger chance or enemy behavior. */
(function(root){
'use strict';
const E=root.LabEngine||(typeof require==='function'?require('./engine.js'):null);
const S=root.LabSequence||(typeof require==='function'?require('./sequence_conditions.js'):null);
if(!E||!S)throw new Error('Missing engine or sequence conditions');
function inspect(state){
 const support=E.getSupport(state);
 if(!support.ready)return {ready:false,reason:support.reason};
 const selected=['base','test'].map(side=>{
  const id=state[side],item=E.ITEMS[id];
  const prepared=E.simulate(state,id,{shields:true});
  const unavailable=E.simulate(state,id,{shields:false});
  const swing=prepared.hp-unavailable.hp;
  return {side,itemId:id,itemName:item.name,hasShield:['maw','hex','kaenic'].includes(id),
   prepared:{hp:prepared.hp,dead:prepared.dead,absorbed:prepared.absorbed,events:prepared.events},
   unavailable:{hp:unavailable.hp,dead:unavailable.dead,absorbed:unavailable.absorbed},
   shieldHpBenefit:swing,preventsDeath:!prepared.dead&&unavailable.dead,
   currentMode:S.shieldState(state.shieldState)};
 });
 const physicalRaw=S.followUpValue(state.physicalFollowUp);
 return {ready:true,selected,physicalRaw,shieldState:S.shieldState(state.shieldState),
  allReadySurvivors:selected.filter(x=>!x.prepared.dead).length,
  allDownSurvivors:selected.filter(x=>!x.unavailable.dead).length,
  caveat:'A deterministic replay of the same selected sequence. Prepared and unavailable mean a conditional magic shield can or cannot be used. This does not model cooldown duration, Kaenic recharge timing, spell dodging, enemy auto timing, or a full duel. The optional physical follow-up is hypothetical raw damage set by you, then reduced by armor.'};
}
const API={inspect};
root.LabReliability=API;
if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
