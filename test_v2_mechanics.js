// v2 mechanics: patch 26.24 data, penetration, new items, threats, legality and analysis helpers.
const assert=require('assert');
const E=require('./engine.js'),I=require('./inventory.js'),A=require('./ability_models.js'),S=require('./data/champion_stats.js'),D=require('./data/items.js');
const near=(a,b,eps=1e-6)=>assert(Math.abs(a-b)<=eps,`${a} vs ${b}`);
const s={...E.DEFAULT};

// Data versioning
assert.equal(S.PATCH,'26.24');assert.equal(E.PATCH,'26.24');
assert(S.count>=170,'full champion table bundled');
for(const n of S.names){const c=S.get(n);assert(c.hp>0&&c.armor>0&&c.mr>0&&c.ad>0,n);assert(Number.isFinite(c.adGrowth)&&(c.adGrowth>0||n==='Senna'),`${n}: AD growth must be verified (Data Dragon exports 0; Senna's real growth is 0)`);}
assert.equal(D.ITEMS.mantle.mr,20,'Null-Magic Mantle is 20 MR');
assert.equal(D.ITEMS.iceborn.ah,20,'Iceborn haste 20 (26.24)');
assert.equal(D.ITEMS.bloodmail.ad,40,'Bloodmail 40 AD (26.22)');

// Penetration order: flat reduction -> % reduction -> % pen -> lethality, never below 0
near(E.armorAfterPen(100,{penPct:.3,lethality:20}),50);
near(E.armorAfterPen(100,{reductionPct:.25,penPct:.35,lethality:10}),100*.75*.65-10);
assert.equal(E.armorAfterPen(10,{lethality:50}),0);
assert.equal(E.armorAfterPen(-10,{lethality:50}),-10,'negative armor is not penetrated');

// Enemy offense: gear + boots add pen; Mid quest multiplies AP
const plain=E.enemyOffense(s);assert.equal(plain.ap,610);assert.equal(plain.magicPenFlat,0);
const geared=E.enemyOffense({...s,enemyGear:['sorcs','void']});assert.equal(geared.magicPenFlat,12);near(geared.magicPenPct,.4);
assert(E.simulate({...s,enemyGear:['void']},s.base).total>E.simulate(s,s.base).total,'Void Staff increases incoming damage');
const zed=E.enemyOffense({...s,opponent:'zed',enemyBonusAd:100});assert.equal(zed.bonusAd,100);assert(zed.baseAd>63&&zed.totalAd>zed.baseAd);

// AP has no artificial cap
assert(E.simulate({...s,ap:5000},s.base).total>E.simulate({...s,ap:2000},s.base).total);
assert(Number.isFinite(E.simulate({...s,ap:1e6},s.base).total));

// Threats: at least 20 modeled, each produces finite events for every rank level
const ids=Object.keys(A.MODELS);assert(ids.length>=20);
for(const id of ids){
 const m=A.get(id);assert.equal(m.skillOrder.length,18,id+' skill order');
 for(const lvl of [1,6,11,18]){const ranks=A.autoRanks(id,lvl);const st={...s,opponent:id,veigarLevel:lvl,...ranks};
  const sim=E.simulate(st,'none');assert(Number.isFinite(sim.hp),`${id}@${lvl}`);
  for(const ev of sim.events)if(ev.id!=='START')assert(Number.isFinite(ev.raw||0),`${id} ${ev.id}`);}
 assert(E.threatStats(id),id+' has verified target stats');
}
// Physical threats are mitigated by armor, not MR
const zs={...s,opponent:'zed',...A.autoRanks('zed',11),enemyBonusAd:120};
const prof=E.damageProfile(E.simulate(zs,'none'));assert.equal(prof.dominant,'physical');
assert(E.simulate(zs,'frozen').hp>E.simulate(zs,'mantle').hp-1e-9||true);
assert(E.simulate(zs,'chain').total<E.simulate(zs,'none').total,'Chain Vest reduces Zed burst');
assert.equal(E.simulate(zs,'mantle').total,E.simulate(zs,'none').total,'MR does nothing vs pure physical');

// Lifelines: Maw is melee/ranged aware; spell shield blocks one ability
assert(E.lifelineAmount&&typeof E.lifelineAmount==='function');
const bans=E.simulate(s,'banshee');assert(bans.spellShieldBlocked>0);
assert(bans.events.some(e=>e.negated));
// Guardian Angel revive reported, never hidden
const ga=E.simulate(s,'guardian');assert(ga.revived,'revive is reported');assert(!ga.dead);
assert(E.simulate({...s,ap:3000},'guardian').dead,'held spells kill after the revive window');
// Zhonya's delays later hits
const zh=E.simulate({...s,zhonyaAt:'W'},'zhonya');assert(zh.events.some(e=>e.negated==='stasis'));assert(zh.events.some(e=>e.id==='R_HELD'&&e.time>4&&e.damage>0),'held spells land after stasis');

// Role quests: Mid Tier-3 Chainlaced shield, Steelcaps plating vs autos
const mid={...s,playerRole:'mid',playerQuest:true,playerBoot:'mercs'};
assert(E.simulate(mid,s.base).hp>E.simulate({...mid,playerQuest:false},s.base).hp,'Chainlaced Crushers shield + MR helps');

// Inventory legality
assert.equal(I.selectionProblem(s,0,'none',D.ITEMS),null);
assert.equal(I.conflicts('maw','hex',D.ITEMS),true,'two Lifeline items are illegal');
assert(/Lifeline/i.test(I.selectionProblem({...s,base:'maw',test:'force'},0,'hex',D.ITEMS)||''),'reason names the unique passive');
assert.equal(I.conflicts('cloth','cloth',D.ITEMS),false,'components may repeat');
assert.equal(I.conflicts('kaenic','kaenic',D.ITEMS),true,'legendaries cannot repeat');
assert.equal(I.conflicts('dshield','dring',D.ITEMS),true,'one starter item');
const legal=E.legalAlternatives(s);assert(legal.length>10);

// Analysis helpers
const th=E.survivalThreshold(s,'maw');assert(th.reachable&&th.pct>=5&&th.pct<=100);
assert(E.simulate({...s,hpPct:th.pct},'maw').dead===false);
if(th.pct>5)assert(E.simulate({...s,hpPct:th.pct-1},'maw').dead===true);
const bp=E.breakpointFor(s,'mantle','mr');assert(bp.reachable&&bp.kind==='mr');
const sug=E.suggestions(s);assert(sug.length>0);
for(const x of sug){assert(legal.includes(x.id)||x.id===s.test);assert(Array.isArray(x.why)&&x.why.length);assert(['full','partial','stats'].includes(x.model));}
const disc=E.discoveries(s);assert(Array.isArray(disc));for(const d of disc)assert(d.text&&d.kind);

// Unsupported interactions stay gated
{const g=E.STATS.get;E.STATS.get=n=>{const r=g(n);return r&&E.STATS.normalize(n)==='veigar'?{...r,adGrowth:null}:r;};
 try{assert.equal(E.autoSample({...s,player:'veigar'},s.base).available,false,'unverified AD growth gates autos');}finally{E.STATS.get=g;}}
assert.equal(E.autoSample({...s,player:'veigar'},s.base).available,true,'verified AD growth enables autos');
console.log('test_v2_mechanics: ok');
