'use strict';
const assert=require('node:assert/strict');
const E=require('./engine');
// Every champion now has a model; remove one here to exercise the generic (unmodeled) path.
delete E.ABILITIES.MODELS.aatrox;
const A=require('./ability_models');
const legacy=require('./fixtures/legacy_combat_26.21.json');
const eq=(a,b,msg)=>assert(Math.abs(a-b)<=Math.max(1e-7,Math.abs(a)*1e-12),`${msg}: expected ${b}, got ${a}`);
let checks=0;
for(const f of legacy){
 const s={...E.DEFAULT,eSpell:false,player:f.player,opponent:f.opponent,ap:f.ap,hpPct:f.hpPct,modelOptions:{tibbersSec:0}}; // Tibbers' attacks were added after these 26.21 fixtures
 const out=E.simulate(s,f.item);
 eq(out.hp,f.hp,'legacy HP');eq(out.maxHp,f.maxHp,'legacy maxHp');eq(out.absorbed,f.absorbed,'legacy shields');
 assert.deepEqual(out.events.slice(1).map(x=>x.id),f.events.map(x=>x.id));
 for(let i=0;i<f.events.length;i++){const a=out.events[i+1],b=f.events[i];
  eq(a.raw,b.raw,'legacy raw '+a.id);eq(a.damage,b.damage,'legacy damage '+a.id);eq(a.after,b.after,'legacy after '+a.id);}
 checks++;
}
assert.deepEqual(Object.keys(A.MODELS).slice(0,4),['veigar','annie','lux','ahri']);
assert(Object.keys(A.MODELS).length>=20,'expanded threat roster');
let s={...E.DEFAULT,eSpell:false,opponent:'ahri',ap:500,qRank:5,wRank:3,rRank:2};
assert.equal(E.getSupport(s).ready,true);
const noItems=E.simulate(s,'none');
assert.deepEqual(noItems.events.slice(1).map(x=>x.id),['Q','Q_RETURN','W','R']);
assert.deepEqual(noItems.events.slice(1).map(x=>x.damageType),['magic','true','magic','magic']);
const qRaw=135+0.5*500;
const outgoing=noItems.events.find(e=>e.id==='Q');const back=noItems.events.find(e=>e.id==='Q_RETURN');
eq(outgoing.raw,qRaw,'Ahri outgoing Q');eq(back.raw,qRaw,'Ahri return Q');eq(back.damage,qRaw,'true bypasses MR');
eq(noItems.events.find(e=>e.id==='W').raw,(80+.4*500)*1.8,'Ahri 3-fire W');
eq(noItems.events.find(e=>e.id==='R').raw,125+.35*500,'Ahri single R');
const kaenic=E.simulate(s,'kaenic');
assert(kaenic.events.find(e=>e.id==='Q').blocked>0,'magic shields should absorb magic Q');
assert.equal(kaenic.events.find(e=>e.id==='Q_RETURN').blocked,0,'magic-only shield must not absorb true');
const during=kaenic.events.find(e=>e.id==='Q_RETURN');
assert.equal(during.shield,kaenic.events.find(e=>e.id==='Q').shield,'true damage should not consume a magic-only shield');
const wits=E.simulate(s,'wits');
eq(wits.events.find(e=>e.id==='Q_RETURN').damage,qRaw,'true unaffected by MR item');
const onlyQ=E.simulate({...s,w:false,r:false},'wits');
assert.deepEqual(onlyQ.events.slice(1).map(e=>e.id),['Q','Q_RETURN']);
const noQ=E.simulate({...s,q:false},'wits');
assert.deepEqual(noQ.events.slice(1).map(e=>e.id),['W','R']);
const report=E.explainDecision(s);
assert.deepEqual(report.missedSpells.map(e=>e.stateKey),['q','w','r'],'Q return must not generate duplicate skip-Q controls');
assert(report.spellEvents.some(ev=>ev.id==='Q_RETURN'));
for(const player of ['yi','garen'])for(const ap of [0,610,2500,10000,1000000])for(const item of Object.keys(E.ITEMS)){
 const st={...s,player,ap,base:item,test:'maw'};const result=E.evaluate(st);
 assert(Number.isFinite(result.current.hp)&&Number.isFinite(result.test.hp),'finite high-AP outcomes');
 assert(result.current.events.every(ev=>Number.isFinite(ev.after)&&Number.isFinite(ev.damage)));
 checks++;
}
// v2.1: unmodeled champions fall back to verified basic attacks + user-entered combo damage.
assert.equal(E.getSupport({...s,opponent:'aatrox'}).kind,'generic');
assert.equal(E.getSupport({...s,opponent:'aatrox',modelOptions:{genericAutos:0}}).ready,false,'nothing to simulate -> no verdict');
console.log('PASS: '+legacy.length+' exact legacy case snapshots; four modular profiles; Ahri mixed magic/true, shield behavior, missing spells, '+checks+' combined combat checks');
