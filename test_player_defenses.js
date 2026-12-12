// Player-side defensive kits: every roster champion has an entry, every effect evaluates to a finite,
// non-negative value at levels 1-18, and using every tool at fight start or before a hit simulates cleanly
// and never makes the result worse than not using it (defenses only ever help).
const assert=require('assert');
const E=require('./engine.js');const A=E.ABILITIES;
const ids=Object.keys(E.ROSTER);
assert.deepEqual(ids.filter(id=>!Object.hasOwn(A.DEFENSES,id)),[],'every champion needs a DEFENSES entry (an empty list means no defensive tools)');
assert.deepEqual(Object.keys(A.DEFENSES).filter(id=>!E.ROSTER[id]),[],'DEFENSES ids must be roster ids');
const KINDS=new Set(['shield','dr','resist','heal','hot','untargetable','spellshield','floor','revive','flat','grey']);
let tools=0,sims=0;
for(const [id,list] of Object.entries(A.DEFENSES)){
 const keys=new Set();
 for(const tool of list){tools++;
  assert(!keys.has(tool.key),id+' duplicate tool key '+tool.key);keys.add(tool.key);
  assert(['P','Q','W','E','R'].includes(tool.slot),id+' slot');assert(tool.note&&tool.note.length>10,id+' '+tool.key+' needs a note');
  for(const fx of tool.fx){assert(KINDS.has(fx.t),id+' unknown effect '+fx.t);
   for(const lvl of [1,2,6,9,11,13,16,18])for(const st of [{ap:0,bonusAd:0},{ap:600,bonusAd:250}]){
    const stats={level:lvl,ap:st.ap,ad:100+st.bonusAd,bonusAd:st.bonusAd,baseAd:100,maxHp:3000,bonusHp:1200,baseHp:1800,armor:120,bonusArmor:60,mr:90,bonusMr:40};
    const c=A.defenseContext(tool,stats,1200,{maxHp:2500,armor:100,mr:60,bonusHp:0});
    for(const k of ['amount','pct','armor','mr','dur','hp','hold','cap','window'])if(fx[k]!==undefined){const v=A.defenseValue(fx[k],c);
     assert(Number.isFinite(v)||(k==='dur'&&v===Infinity)||(k==='armor'||k==='mr')&&v===Infinity===false,`${id} ${tool.key} ${fx.t}.${k} L${lvl} = ${v}`);
     assert(v===Infinity||(k==='armor'||k==='mr'?v>-100:v>=0),`${id} ${tool.key} ${fx.t}.${k} L${lvl} negative ${v}`);}
   }
  }
 }
}
// Simulate every champion with all its tools against a mage and a fighter threat.
for(const id of ids){const list=A.DEFENSES[id];if(!list.length)continue;
 for(const opp of ['veigar','darius'])for(const lvl of [6,11,18]){
  const base={...E.DEFAULT,player:id,opponent:opp,veigarLevel:lvl,level:lvl,pSpell:true,ap:300,enemyBonusAd:120};
  Object.assign(base,A.autoRanks?A.autoRanks(opp,lvl):{});
  const off=E.simulate({...base,defUse:Object.fromEntries(list.map(t=>[t.key,'none']))},'wits');
  for(const when of ['start','first']){
   const firstId=off.events.find(e=>e.kind==='hit'&&e.id!=='START')?.id;
   const defUse=Object.fromEntries(list.map(t=>[t.key,when==='start'?'start':(firstId||'start')]));
   const on=E.simulate({...base,defUse},'wits');sims++;
   assert(Number.isFinite(on.total)&&on.total>=0,`${id} vs ${opp} L${lvl} ${when} total`);
   assert(Number.isFinite(on.hpRemaining??on.remaining??0),`${id} hp finite`);
   for(const ev of on.events)assert(Number.isFinite(ev.damage)&&ev.damage>=0,`${id} ${ev.id} damage`);
   const hpOf=r=>r.dead?-(r.overkill||0):r.remaining;
   if(!list.some(t=>t.fx.some(f=>f.t==='grey'||f.t==='revive')))assert(hpOf(on)+1e-6>=hpOf(off),`${id} vs ${opp} L${lvl}: using defenses made it worse (${hpOf(on)} < ${hpOf(off)})`);
  }
 }
}
// Spot checks against hand-computed values.
const ctx=(id,key,lvl,extra={})=>{const t=A.DEFENSES[id].find(x=>x.key===key);return [t,A.defenseContext(t,{level:lvl,ap:0,ad:100,bonusAd:0,baseAd:100,maxHp:2000,bonusHp:0,baseHp:2000,armor:100,bonusArmor:0,mr:50,bonusMr:0,...extra},1000,{maxHp:2000,armor:100,mr:50})];};
{const [t,c]=ctx('kled','R',16,{bonusAd:100});assert.equal(A.defenseValue(t.fx[0].amount,c),400+300,'Kled R full charge');}
{const [t,c]=ctx('trundle','R',11);assert.equal(Math.round(A.defenseValue(t.fx[0].amount,c)),500,'Trundle R heals 25% of 2000');assert.equal(A.defenseValue(t.fx[1].armor,c),40);}
{const [t,c]=ctx('darius','Q',9);assert.equal(A.defenseValue(t.fx[0].amount,c),170,'Darius Q 17% of 1000 missing');}
{const [t,c]=ctx('zac','P',18);assert.equal(A.defenseValue(t.fx[0].hold,c),4);assert.equal(A.defenseValue(t.fx[0].hp,c),1000);}
console.log(`test_player_defenses: ok (${ids.length} champions, ${tools} tools, ${sims} simulations)`);
