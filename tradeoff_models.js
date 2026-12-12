/* League Build Lab — decision trade-off lens, patch 26.24.
   Compares every LEGAL alternative for the decision slot (given your shared build) under the
   same scenario. Never predicts a full duel or an item purchase sequence. */
(function(root){
'use strict';
const E=root.LabEngine||(typeof require==='function'?require('./engine.js'):null);
const O=root.LabOffense||(typeof require==='function'?require('./offense_models.js'):null);
if(!E||!O)throw new Error('Load engine and offense models before tradeoff_models.js');
const MARGINS=Object.freeze([0,100,300]);
function marginValue(value){const x=Number(value);return MARGINS.includes(x)?x:0;}
const byHp=(a,b)=>b.hp-a.hp||b.autoDamage-a.autoDamage||a.cost-b.cost||a.name.localeCompare(b.name);
const byOffense=(a,b)=>b.autoDamage-a.autoDamage||b.hp-a.hp||a.cost-b.cost||a.name.localeCompare(b.name);
const byCost=(a,b)=>a.cost-b.cost||b.hp-a.hp||b.autoDamage-a.autoDamage||a.name.localeCompare(b.name);
function inspect(s, requestedMargin=0){
 const margin=marginValue(requestedMargin),support=E.getSupport(s);
 if(!support.ready)return {ready:false,reason:support.reason,margin};
 const probe=E.autoSample(s,s.base);
 if(!probe.available)return {ready:false,reason:probe.reason||'The offensive comparison is not available for this champion.',margin};
 const baseline=E.simulate(s,s.base), baselineAuto=probe.damage;
 const baselineHit=O.inspect(s,s.base);
 if(!baselineHit.ready)return {ready:false,reason:baselineHit.reason,margin};
 const baselineSingle=baselineHit.actions.find(x=>x.id==='auto').total;
 const legal=new Set(E.legalAlternatives(s));legal.add(s.base);
 const rows=Object.values(E.ITEMS).filter(it=>it.id!=='none'&&legal.has(it.id)).map(item=>{
  const sim=E.simulate(s,item.id),sample=E.autoSample(s,item.id),hit=O.inspect(s,item.id),single=hit.actions.find(x=>x.id==='auto').total;
  return {id:item.id,name:item.name,cost:item.cost,hp:sim.hp,remaining:sim.remaining,survives:!sim.dead,
   marginMet:!sim.dead&&(margin===0||sim.hp>=margin),autoDamage:sample.damage,singleHit:single,
   hpDifference:sim.hp-baseline.hp,autoDifference:sample.damage-baselineAuto,singleDifference:single-baselineSingle,
   isCurrent:item.id===s.base,isTest:item.id===s.test,
   limitations:item.desc};
 });
 const eligible=rows.filter(r=>r.marginMet);
 const leaders=eligible.length?[
  {role:'Most protection',explanation:'Highest remaining HP among options meeting your safety requirement.',row:[...eligible].sort(byHp)[0]},
  {role:'Most modeled offense',explanation:'Highest 4-second auto-attack estimate among options meeting your safety requirement.',row:[...eligible].sort(byOffense)[0]},
  {role:'Lower item cost',explanation:'Lowest listed item price among options meeting your safety requirement; not a gold-budget build planner.',row:[...eligible].sort(byCost)[0]}
 ]:[];
 const picks=[];
 for(const leader of leaders){
  const present=picks.find(x=>x.row.id===leader.row.id);
  if(present){present.roles.push(leader.role);present.explanations.push(leader.explanation);}
  else picks.push({row:leader.row,roles:[leader.role],explanations:[leader.explanation]});
 }
 // When nothing meets a safety condition, give useful evidence but NO recommendation.
 const nearest=eligible.length?[]:[...rows].sort(byHp).slice(0,3);
 return {ready:true,margin,rows,eligibleCount:eligible.length,examinedCount:rows.length,
  picks,nearest,baseline:{id:s.base,name:E.ITEMS[s.base].name,hp:baseline.hp,autoDamage:baselineAuto,singleHit:baselineSingle},
  opponent:E.encounter(s).name,player:E.player(s).name,
  limitations:'Single modeled item choice; the same selected incoming events and starting-health percentage. Conditional shields use the readiness setting chosen in Advanced assumptions. The optional physical hit is hypothetical, not a modeled enemy auto attack. Offense is an illustrative four-second basic-attack sample plus one isolated ordinary hit; not a real duel, full build, DPS guarantee, or universal item ranking.'};
}
const API={MARGINS,marginValue,inspect};
root.LabTradeoffs=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
