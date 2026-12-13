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
