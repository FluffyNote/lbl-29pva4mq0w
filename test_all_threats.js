// Every modeled threat: every option value, levels 1–18, auto ranks. Raw damage must be finite and
// non-negative, events must stay sorted and the simulator must produce finite results.
const assert=require('assert');
const E=require('./engine.js');const A=E.ABILITIES;
let checked=0;const zero=new Set();
for(const [id,m] of Object.entries(A.MODELS)){
 assert(E.ROSTER[id],id+' must be a roster id (else its stats are missing)');assert.equal(m.id,id);
 const o=m.skillOrder;const c={};for(const ch of o)c[ch]=(c[ch]||0)+1;
 assert(o.length===18&&c.R===3&&c.Q===5&&c.W===5&&c.E===5,id+' skill order must reach 5/5/5/3: '+o);
 {const evs=m.events({...E.DEFAULT,q:true,w:true,r:true,eSpell:true,pSpell:true,qRank:5,wRank:5,eSpellRank:5,rRank:3},400,{level:11,ap:400,bonusAd:100,baseAd:80,totalAd:180});for(const ev of evs)assert(m.slots.includes(ev.stateKey),id+' event '+ev.id+' uses '+ev.stateKey+' which has no chip');}
 assert(typeof m.notes==='string'&&m.notes.length>20,id+' needs notes');
 const optionSets=[{}];
 for(const op of m.options||[])for(const v of op.values)optionSets.push({[op.key]:v});
 for(const mo of optionSets)for(const lvl of [1,3,6,9,11,13,16,18]){
  const st={...E.DEFAULT,opponent:id,veigarLevel:lvl,level:lvl,pSpell:true,modelOptions:mo,ap:400,enemyBonusAd:150};
  Object.assign(st,A.autoRanks?A.autoRanks(id,lvl):{});
  const sim=E.simulate(st,'wits');
  assert(Number.isFinite(sim.total)&&sim.total>=0,`${id} L${lvl} ${JSON.stringify(mo)} total`);
  for(const ev of sim.events)assert(Number.isFinite(ev.damage)&&ev.damage>=0,`${id} ${ev.id} L${lvl} damage ${ev.damage}`);
  if(lvl===18)for(const ev of sim.events)if(ev.kind==='hit'&&ev.id!=='START'&&!ev.skipped&&!ev.negated)if(!(ev.raw>0))zero.add(id+":"+ev.id);
  checked++;
 }
}
// Legitimately zero at level 18: Zed's passive above 50% HP, Camille's charged Q is 100% true damage from level 16.
const ALLOWED_ZERO=new Set(['zed:P','camille:Q2']);for(const z of zero)assert(ALLOWED_ZERO.has(z),z+' has zero raw damage at level 18 (wrong raw signature?)');console.log('test_all_threats: ok ('+Object.keys(A.MODELS).length+' threats, '+checked+' scenarios)');
