'use strict';
const assert=require('node:assert/strict');
const E=require('./engine.js'), O=require('./offense_models.js');
// Every champion now has a model; remove one here to exercise the generic (unmodeled) path.
require('./engine.js').ABILITIES.MODELS.aatrox&&delete require('./engine.js').ABILITIES.MODELS.aatrox;
const withUnverifiedGrowth=(name,fn)=>{const S0=E.STATS,g=S0.get;S0.get=n=>{const r=g(n);return r&&S0.normalize(n)===S0.normalize(name)?{...r,adGrowth:null}:r;};try{return fn();}finally{S0.get=g;}};
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,`Expected ${b}, got ${a}`);
let checks=0;
const base={...E.DEFAULT,player:'yi',opponent:'veigar',level:11,veigarLevel:11,enemyHpPct:100,base:'wits',test:'maw'};
assert.equal(O.rankQ(1),1);assert.equal(O.rankQ(2),1);assert.equal(O.rankQ(9),5);
assert.equal(O.rankR(5),0);assert.equal(O.rankR(6),1);assert.equal(O.rankR(11),2);assert.equal(O.rankR(16),3);
const yi=O.inspect(base,'wits'),yst=E.simulate(base,'wits').stats,def=O.enemyStats(base);
assert.equal(yi.ready,true);assert.deepEqual(yi.actions.map(a=>a.id),['auto','q']);
close(yi.actions[0].parts.find(p=>p.type==='magic').damage,E.magic(45,def.mr));
close(yi.actions[1].parts[0].raw,100+.6*yst.ad); // 26.23: Alpha Strike 60% AD
close(yi.actions[1].parts.find(p=>p.type==='magic').raw,45*.75);
assert(yi.actions[1].parts.some(p=>p.type==='true'),'Yi E on-hit must be a typed true component');
const yiNoE=O.inspect({...base,e:false},'wits');assert(!yiNoE.actions[1].parts.some(p=>p.type==='true'));
const gState={...base,player:'garen'},g=O.inspect(gState,'maw'),gst=E.simulate(gState,'maw').stats;
assert.deepEqual(g.actions.map(a=>a.id),['auto','q','r']);
close(g.actions[1].total,E.magic(gst.ad+150+.5*gst.ad,def.armor));
close(g.actions[2].total,200);
const wounded=O.inspect({...gState,enemyHpPct:25},'maw');
close(wounded.actions[2].total,200+.30*def.maxHp*.75);
assert(wounded.actions[2].total>g.actions[2].total);
assert(!O.inspect({...gState,level:5},'maw').actions.some(a=>a.id==='r'));
const garenWits=O.inspect(gState,'wits');
assert(garenWits.actions[1].parts.some(p=>p.label.includes('Wit')),'Garen Q should apply full item on-hit');
const zedOut=O.compare({...base,player:'zed'});assert.equal(zedOut.ready,true);assert.deepEqual(zedOut.rows.map(r=>r.id),['auto'],'non-focused players get one basic attack only, never invented abilities');
assert.equal(withUnverifiedGrowth('Veigar',()=>O.compare({...base,player:'veigar'}).ready),false,'unverified AD growth gates even basic attacks');
assert.equal(O.compare({...base,player:'veigar'}).ready,true,'Veigar AD growth is now verified (wiki), so basic attacks are estimated');
assert.equal(O.compare({...base,opponent:'aatrox'}).ready,false,'unsupported opponent should not invent target stats');
const sourceJson=JSON.stringify(E.simulate(E.DEFAULT,'maw'));
O.compare(base);O.compare(gState);assert.equal(JSON.stringify(E.simulate(E.DEFAULT,'maw')),sourceJson,'Inspector must never mutate survival simulator');
for(const player of ['yi','garen'])for(const opponent of ['veigar','annie','lux','ahri'])
 for(const level of [1,5,11,18])for(const hp of [25,50,100])for(const item of Object.keys(E.ITEMS)){
  const s={...base,player,opponent,level,enemyHpPct:hp};const result=O.inspect(s,item);
  assert.equal(result.ready,true);
  assert(result.actions.every(a=>Number.isFinite(a.total)&&a.total>=0));
  assert(result.actions.every(a=>a.parts.every(p=>Number.isFinite(p.raw)&&p.raw>=0&&Number.isFinite(p.damage)&&p.damage>=0)));
  checks++;
 }
console.log('PASS: outgoing hit models, type-specific mitigation, true-damage R, rank gates, non-mutation and '+checks+' player/target/HP/item cases');
