'use strict';
const assert=require('node:assert/strict');
const E=require('./engine.js');
const s={...E.DEFAULT};
const approx=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
assert.deepEqual(Object.keys(E.PLAYERS),['yi','garen']);
assert.deepEqual(Object.keys(E.ENCOUNTERS).slice(0,4),['veigar','annie','lux','ahri']);
assert.equal(E.player({player:'unknown'}).id,'yi');
assert.equal(E.encounter({opponent:'unknown'}).id,'veigar');
assert.equal(E.player(s).name,'Master Yi');
assert.equal(E.encounter(s).name,'Veigar');
// The original baseline must never change when we add champions.
const original=E.simulate(s,'wits');
approx(original.maxHp,E.lv(640,105,11));
approx(original.stats.mr,E.lv(32,2.05,11)+45);
approx(original.stats.ad,E.lv(65,2.5,11));
assert.deepEqual(original.events.slice(1).map(e=>e.id),['Q','W','R']);
assert.equal(E.simulate(s,'maw').dead,false);
// Garen uses a different base-stat profile; active abilities must NOT be borrowed from Yi.
const garen={...s,player:'garen'};
const g=E.simulate(garen,'wits');
approx(g.maxHp,E.lv(690,98,11));
approx(g.stats.mr,E.lv(32,1.55,11)+45);
approx(g.stats.armor,E.lv(38,4.2,11));
approx(g.stats.ad,E.lv(69,4.5,11));
approx(g.stats.as,.625*(1+E.lv(0,3.65,11)/100+.50));
assert.notEqual(g.startHp,original.startHp);
approx(E.simulate({...garen,meditate:'R'},'wits').hp,g.hp);
assert.notEqual(E.autoSample(garen,'wits').damage,E.autoSample(s,'wits').damage);
approx(E.autoSample({...garen,ult:false,e:false},'wits').damage,E.autoSample(garen,'wits').damage);
assert(E.suggestions(garen).every(x=>Number.isFinite(x.deltaHp)&&Number.isFinite(x.deltaDamage)));
// Lux's second *damage* slot is E; her non-damaging W is NOT misrepresented as magic damage.
const lux={...s,opponent:'lux'};
const l=E.simulate(lux,'wits');
assert.deepEqual(l.events.slice(1).map(e=>e.id),['Q','E','R']);
assert.deepEqual(l.events.slice(1).map(e=>e.stateKey),['q','w','r']);
for(const [i,raw] of [[0,240+.75*s.ap],[1,165+.80*s.ap],[2,400+1.20*s.ap]])approx(l.events[i+1].raw,raw);
const onlyQ=E.simulate({...lux,w:false,r:false},'wits');
assert.deepEqual(onlyQ.events.slice(1).map(e=>e.id),['Q']);
const noE=E.simulate({...lux,w:false},'wits');
assert.deepEqual(noE.events.slice(1).map(e=>e.id),['Q','R']);
const decision=E.explainDecision(lux);
assert.deepEqual(decision.missedSpells.map(x=>x.id),['Q','E','R']);
assert.deepEqual(decision.missedSpells.map(x=>x.stateKey),['q','w','r']);
const eMiss=decision.missedSpells.find(x=>x.id==='E');
approx(eMiss.currentHp,E.simulate({...lux,w:false},'wits').hp);
approx(eMiss.alternativeHp,E.simulate({...lux,w:false},'maw').hp);
assert(Number.isFinite(E.breakpoint(lux,'wits').needed));
// Both sets of champions supported by the very same experiment, across >1200 AP.
for(const player of ['yi','garen'])for(const opponent of ['veigar','annie','lux','ahri'])for(const ap of [0,610,2500]){
 const st={...s,player,opponent,ap};
 const r=E.evaluate(st);assert(Number.isFinite(r.deltaHp));
 assert(Number.isFinite(r.deltaDamage));
 assert(r.current.events.every(x=>Number.isFinite(x.after)&&Number.isFinite(x.damage)));
 assert(r.test.events.every(x=>Number.isFinite(x.after)&&Number.isFinite(x.damage)));
}
console.log('PASS: player and opponent selection, Garen baseline, Lux Q/E/R, decision evidence, high AP, 8 matchups');
