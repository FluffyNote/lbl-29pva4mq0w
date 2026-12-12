const assert = require('node:assert/strict');
const E = require('./engine.js');
const close = (a,b,msg)=>assert(Math.abs(a-b)<1e-7,`${msg}: ${a} vs ${b}`);
let checks=0;
const check=(condition,msg)=>{assert(condition,msg);checks++;};
const states=[
 {...E.DEFAULT},
 {...E.DEFAULT,ap:900},
 {...E.DEFAULT,ap:900,w:false},
 {...E.DEFAULT,test:'kaenic'},
 {...E.DEFAULT,test:'hex'},
 {...E.DEFAULT,base:'maw',test:'hex',hpPct:42},
 {...E.DEFAULT,base:'maw',test:'wits',ap:1000},
 {...E.DEFAULT,base:'kaenic',test:'force',q:false},
 {...E.DEFAULT,base:'wits',test:'wits'},
 {...E.DEFAULT,q:false,w:false,r:false},
 {...E.DEFAULT,meditate:'R',test:'maw'},
 {...E.DEFAULT,level:18,veigarLevel:18,ap:1400,qRank:5,wRank:5,rRank:3}
];
for(const s of states){
 const original=E.evaluate(s),r=E.explainDecision(s),after=E.evaluate(s);
 assert.deepEqual(original,after,'Evidence analysis must not mutate the original calculation');checks++;
 check(r.comparedSameItem===(s.base===s.test),'Same-item detection');
 close(r.startHpChange+r.avoidedDamage,r.netHpChange,'HP difference decomposition');checks++;
 close(r.currentHp,original.current.hp,'Current result identical');checks++;
 close(r.alternativeHp,original.test.hp,'Alt result identical');checks++;
 close(r.spellEvents.reduce((total,e)=>total+e.savedOnHit,0),r.avoidedDamage,'Sum of per-event changes');checks++;
 for(const ev of r.spellEvents){
  check(Number.isFinite(ev.current.hpLost)&&Number.isFinite(ev.alternative.hpLost),'Valid HP loss');
  check(ev.current.shieldBlocked>=0&&ev.alternative.shieldBlocked>=0,'Valid shields');
 }
 for(const ev of r.missedSpells){
  const altered={...s,[ev.id.toLowerCase()]:false};
  close(E.simulate(altered,s.base).hp,ev.currentHp,'Current spell removal replay');checks++;
  close(E.simulate(altered,s.test).hp,ev.alternativeHp,'Test spell removal replay');checks++;
 }
 for(const [side,id] of [['current',s.base],['alternative',s.test]]){
  const sh=r.shieldBenefit[side];
  if(sh){
   const muted=E.simulate(s,id,{shields:false});
   close(sh.withoutShieldHp,muted.hp,'No-shield replay');checks++;
   check(sh.preventsDeath===(!E.simulate(s,id).dead&&muted.dead),'Decisive classification');
  }
 }
}
const d=E.explainDecision(E.DEFAULT);
check(d.resultType==='alternative-saves','Baseline survival flip');
check(d.shieldBenefit.alternative.preventsDeath,'Maw shield is actually decisive in baseline');
check(d.criticalSpell.id==='R','Most different hit in baseline is R');
const before=E.simulate(E.DEFAULT,'maw'),after=E.simulate(E.DEFAULT,'maw',{});
assert.deepEqual(before,after,'Optional shield control must preserve baseline behavior');checks++;
const n=E.explainDecision({...E.DEFAULT,q:false,w:false,r:false});
check(n.spellEvents.length===0&&n.missedSpells.length===0,'No-ability configuration is handled');
console.log(`PASS: ${checks} decision-evidence assertions across ${states.length} scenarios`);
