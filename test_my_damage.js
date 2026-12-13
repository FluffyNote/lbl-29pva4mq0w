// Your own combo damage: every champion, every opponent, three levels. Uses the same verified
// ability formulas as the incoming side; never NaN, never negative, and items that add power raise it.
const assert=require('assert');
const E=require('./engine.js');const O=require('./offense_models.js');
const ids=Object.keys(E.ROSTER);let n=0,shown=0;
for(const p of ids)for(const o of ['veigar','garen','malphite','ahri',ids[(ids.indexOf(p)+7)%ids.length]])for(const level of [3,11,18]){
 const s={...E.DEFAULT,player:p,opponent:o,level,veigarLevel:level};
 const r=O.comboCompare(s);n++;
 if(!r.ready){assert(typeof r.reason==='string'&&r.reason.length>10,p+' reason');continue;}
 shown++;
 for(const c of [r.current,r.alternative]){
  assert(Number.isFinite(c.total)&&c.total>=0,`${p} vs ${o} L${level} total ${c.total}`);
  for(const h of c.hits)assert(Number.isFinite(h.damage)&&h.damage>=0,`${p} ${h.id} ${h.damage}`);
  assert(c.targetPctLeft>=0&&c.targetPctLeft<=100);
 }
}
assert(shown/n>0.95,`combo shown for ${shown}/${n}`);
// More AP raises an AP champion's combo; more AD raises an AD champion's combo.
const base={...E.DEFAULT,opponent:'garen',level:11,veigarLevel:11};
const ahriNone=O.combo({...base,player:'ahri'},'none').total,ahriAp=O.combo({...base,player:'ahri'},'rabadon'in E.ITEMS?'rabadon':Object.keys(E.ITEMS).find(k=>(E.ITEMS[k].ap||0)>=100)).total;
assert(ahriAp>ahriNone,`AP item raises Ahri combo ${ahriNone} -> ${ahriAp}`);
const zedNone=O.combo({...base,player:'zed'},'none').total,zedAd=O.combo({...base,player:'zed'},'maw').total;
assert(zedAd>zedNone,`AD item raises Zed combo ${zedNone} -> ${zedAd}`);
// Missing-health effects see the target's lower starting health.
const v100=O.combo({...base,player:'veigar',enemyHpPct:100},'none'),v40=O.combo({...base,player:'veigar',enemyHpPct:40},'none');
assert(v40.hits.find(h=>h.id==='R').damage>v100.hits.find(h=>h.id==='R').damage,'Veigar R scales with missing health');
console.log(`test_my_damage: ok (${shown}/${n} combos)`);
// Enemy items count both ways: tougher target for your combo, harder hits on you.
{const st={...E.DEFAULT,player:'ahri',opponent:'garen',base:'none',test:'none'};
 const tank=Object.values(E.ITEMS).find(x=>x.mr>=50&&x.hp>=300).id;
 const a=O.combo(st,'none'),b=O.combo({...st,enemyItems:[tank]},'none');
 assert(b.target.mr>a.target.mr&&b.target.maxHp>a.target.maxHp&&b.total<a.total,'enemy MR/HP items reduce your combo');
 const v={...E.DEFAULT,player:'garen',opponent:'veigar',ap:0,base:'none',test:'none'};
 assert(E.simulate({...v,enemyItems:['void','shadowflame']},'none').hp<E.simulate(v,'none').hp,'enemy AP/pen items hit you harder');
 assert.deepEqual(E.enemyItems({enemyItems:['banshee','banshee','boot:mercs','boot:steelcaps','nope']}),['banshee','none','boot:mercs','none','none','none'],'enemy slots: no repeats, one pair of boots');
 console.log('test_my_damage enemy items: ok');}
// Item damage passives: every modeled item, both directions, no NaN; key items add damage.
{const IP=require('./item_passives.js');const keyOf=d=>Object.keys(E.ITEMS).find(k=>E.ITEMS[k].dd===d);
 const ids=IP.modeledIds().map(i=>keyOf(Number(i.slice(1))));
 assert(ids.every(Boolean),'every modeled item is in the catalog');
 for(const p of ['yi','ahri','jinx','garen','veigar','zed'])for(const k of ids){
  const st={...E.DEFAULT,player:p,opponent:'malphite',level:13,veigarLevel:13,base:'none',test:k};
  const r=O.comboCompare(st);if(r.ready){assert(Number.isFinite(r.alternative.total)&&r.alternative.total>=0,p+' '+k);for(const h of r.alternative.hits)assert(Number.isFinite(h.damage),p+' '+k+' '+h.title);}
  const inc=E.simulate({...E.DEFAULT,player:'garen',opponent:p,level:13,veigarLevel:13,base:'none',test:'none',enemyItems:[k]},'none');
  assert(Number.isFinite(inc.hp),'incoming '+p+' '+k);
 }
 const yi={...E.DEFAULT,player:'yi',opponent:'garen',level:11,veigarLevel:11,base:'none',test:'none'};
 const tri=O.combo(yi,keyOf(3078));assert(tri.hits.some(h=>/Spellblade/.test(h.title)),'Trinity Force Spellblade procs after Alpha Strike');
 const v={...E.DEFAULT,player:'veigar',opponent:'garen',level:11,veigarLevel:11,base:'none',test:'none'};
 assert(O.combo(v,keyOf(6653)).hits.filter(h=>/Liandry/.test(h.title)).length>=6,'Liandry burn ticks');
 const plain=E.simulate({...E.DEFAULT,player:'garen',opponent:'veigar',ap:0,level:11,veigarLevel:11,base:'none',test:'none'},'none');
 const lia=E.simulate({...E.DEFAULT,player:'garen',opponent:'veigar',ap:0,level:11,veigarLevel:11,base:'none',test:'none',enemyItems:[keyOf(6653)]},'none');
 assert(lia.events.some(e=>/Liandry/.test(e.title||''))&&lia.hp<plain.hp,'enemy Liandry burns you');
 console.log('test_my_damage item passives: ok');}
// Batch 2: stat passives, holder auras, and the enemy's defensive items.
{const b={...E.DEFAULT,player:'ahri',opponent:'garen',level:11,veigarLevel:11,base:'none',test:'none'};
 assert(Math.abs(E.effectiveStats({...b,sharedItems:['i3089','none','none','none','none']},'void').ap-1.3*(E.ITEMS.i3089.ap+E.ITEMS.void.ap))<1e-6,"Rabadon's +30% AP");
 assert(E.enemyOffense({...b,opponent:'veigar',ap:0,enemyItems:['i3089']}).ap>E.ITEMS.i3089.ap,"enemy Rabadon's");
 const sun=O.combo({...E.DEFAULT,player:'garen',opponent:'ahri',level:11,veigarLevel:11,base:'none',test:'none'},'sunfire');
 assert(sun.hits.filter(h=>/Sunfire/.test(h.title)).length>=3,'Sunfire Immolate ticks');
 const plain=O.combo(b,'none'),veil=O.combo({...b,enemyItems:['banshee']},'none');
 assert(veil.hits.some(h=>/blocked by their spell shield/.test(h.title))&&veil.total<plain.total,"enemy Banshee's Veil blocks your first ability");
 const big={...E.DEFAULT,player:'veigar',opponent:'yi',level:18,veigarLevel:3,base:'i3089',test:'none',sharedItems:['void','shadowflame','none','none','none']};
 const ga=O.combo({...big,enemyItems:['guardian']},'i3089');
 const big2={...big,sharedItems:['void','shadowflame','i3089','none','none']};
 assert(O.combo(big2,'none').coversTarget,'big Veigar combo takes Yi down');
 assert(O.combo({...big2,enemyItems:['guardian']},'none').hits.some(h=>/Guardian Angel revives/.test(h.title)),'enemy Guardian Angel revives');
 const war=E.simulate({...E.DEFAULT,player:'garen',opponent:'yi',level:11,veigarLevel:11,base:'none',test:'none',enemyBonusAd:100,pSpell:true},'i3082');
 assert(war.events.some(e=>/Warden/.test(e.detail||'')),"your Warden's Mail cuts basic attacks");
 console.log('test_my_damage batch 2: ok');}
// Batch 3: champion passives and missing ultimates, no double counting.
{const P=require('./passive_models.js');
 for(const id of P.touched.map(x=>x.split(':')[0])){for(const lv of [1,6,11,18]){const st={...E.DEFAULT,player:id,opponent:'garen',level:lv,veigarLevel:lv,base:'none',test:'none'};const r=O.combo(st,'none');if(r.ready)for(const h of r.hits)assert(Number.isFinite(h.damage)&&h.damage>=0,id+' '+h.title);
  const inc=E.simulate({...E.DEFAULT,player:'garen',opponent:id,level:lv,veigarLevel:lv,pSpell:true,base:'none',test:'none'},'none');assert(Number.isFinite(inc.hp),id);}}
 const lux=O.combo({...E.DEFAULT,player:'lux',opponent:'garen',level:11,veigarLevel:11,base:'none',test:'none'},'none');
 assert(lux.hits.some(h=>/Illumination/.test(h.title)),'Lux Illumination consumed by Final Spark');
 const vk=O.combo({...E.DEFAULT,player:'velkoz',opponent:'garen',level:11,veigarLevel:11,base:'none',test:'none'},'none');
 assert(vk.hits.filter(h=>/Deconstruction/.test(h.title)).length===1,"Vel'Koz passive counted once");
 const varus=O.combo({...E.DEFAULT,player:'varus',opponent:'garen',level:11,veigarLevel:11,base:'none',test:'none'},'none');
 assert(varus.hits.some(h=>/Chain of Corruption/.test(h.title)),'Varus R');
 console.log('test_my_damage batch 3: ok');}
