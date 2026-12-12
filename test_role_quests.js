'use strict';
const assert=require('node:assert/strict');
const E=require('./engine.js'), Q=E.QUESTS, O=require('./offense_models.js'), B=require('./response_models.js');
const base={...E.DEFAULT};
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
assert.equal(Q.ROLES.top.points,1200);
assert.equal(Q.ROLES.mid.points,1350);
assert.equal(Q.ROLES.bot.points,1350);
assert.equal(Q.ROLES.support.points,800);
assert.equal(Q.ROLES.jungle.points,35);
assert(Object.keys(Q.BOOTS).length>=8);
assert.equal(Q.status(base,'player').maxLevel,18);
assert(!Q.status({...base,playerRole:'top',playerQuest:false}).completed);
assert.equal(E.evaluate(base).current.hp,E.evaluate({...base,playerRole:'top',playerQuest:false}).current.hp,'pending role quest cannot grant buffs');
// Top XP perk is not converted into an arbitrary level; the cap lets the user input 19–20.
const top={...base,playerRole:'top',playerQuest:true,level:20};
const topStats=E.simulate(top,'none').stats;
near(topStats.maxHp,E.lv(E.PLAYERS.yi.hp,E.PLAYERS.yi.hpGrowth,20));
assert(topStats.maxHp>E.simulate({...top,level:18},'none').stats.maxHp);
assert.equal(E.simulate({...top,playerQuest:false},'none').stats.level,18,'top level 20 requires completed quest');
assert.equal(Q.status(top).maxLevel,20);
const noSpells={...top,q:false,w:false,r:false,physicalFollowUp:500,hpPct:100,level:11,playerTeleportShield:true};
const sh=E.simulate(noSpells,'none'),unsh=E.simulate({...noSpells,playerTeleportShield:false},'none');
assert(sh.hp>unsh.hp,'Top Teleport shield must block hypothetical physical hit');
assert(sh.events.find(e=>e.id==='FOLLOW_UP').blocked>0,'Top shield must apply against physical too');
assert(Q.status({...top,playerTeleportShield:false}).summary.includes('Teleport'));
// Player mid gives 8% of BONUS AD only, never baseline AD.
const mid={...base,playerRole:'mid',playerQuest:true};
const m=E.simulate(mid,'maw').stats,baseline=E.simulate(base,'maw').stats;
near(m.bonusAd,baseline.bonusAd*1.08);
near(m.ad,baseline.ad+baseline.bonusAd*.08);
near(E.simulate({...mid,playerQuest:false},'maw').stats.ad,baseline.ad);
// Enemy mid AP input is before quest bonus; no cap for stacking champs.
for(const rawAP of [0,610,2500,10000]){
 const original=E.simulate({...base,ap:rawAP,enemyRole:'mid',enemyQuest:false},'none');
 const powered=E.simulate({...base,ap:rawAP,enemyRole:'mid',enemyQuest:true},'none');
 if(rawAP>0)assert(powered.hp<original.hp,`enemy mid AP multiplier should increase damage at ${rawAP}`);
 assert.equal(Q.status({...base,ap:rawAP,enemyRole:'mid',enemyQuest:true},'enemy').apMultiplier,1.08);
}
// Tier 2 boots are independently equipped; completed mid quests upgrade them for free.
const bootsBefore={...mid,playerQuest:false,playerBoot:'mercs'},bootsAfter={...mid,playerBoot:'mercs'};
near(E.simulate(bootsAfter,'none').stats.mr-E.simulate(bootsBefore,'none').stats.mr,5);
assert.equal(Q.status(bootsAfter).boot.upgrade,'Chainlaced Crushers');
near(E.simulate({...mid,playerBoot:'steelcaps'},'none').stats.armor-E.simulate({...mid,playerQuest:false,playerBoot:'steelcaps'},'none').stats.armor,10);
assert(E.autoSample({...mid,playerBoot:'berserkers'},'none').damage>E.autoSample({...mid,playerQuest:false,playerBoot:'berserkers'},'none').damage);
const sorcsOff={...base,enemyBoot:'sorcs',enemyRole:'mid',enemyQuest:false},sorcsOn={...sorcsOff,enemyQuest:true};
assert(E.simulate(sorcsOn,'none').hp<E.simulate(sorcsOff,'none').hp,'Tier 3 Spellslingers must penetrate more MR than Sorcerers');
near(Q.magicPenetratedMR(100,20,.08),72);
near(Q.magicPenetratedMR(10,20,.08),0);
const target=O.enemyStats({...base,enemyBoot:'mercs',enemyRole:'mid',enemyQuest:true});
assert(target.mr>O.enemyStats(base).mr);
assert(B.inspect(mid).ready,'response inspector compatible with quest stats');
// Non-combat role quest rewards are displayed without inventing combat stat gains.
for(const role of ['jungle','bot','support']){
 const s={...base,playerRole:role,playerQuest:true};
 near(E.simulate(s,'none').stats.maxHp,E.simulate(base,'none').stats.maxHp);
 assert(Q.status(s).summary.length>60);
}
// No state mutation during core calculations.
const before=JSON.stringify(base);E.evaluate(base);assert.equal(JSON.stringify(base),before);
console.log('PASS: role quest cap, TP shield, mid AP/bonus AD, tier-2/3 boots, magic pen, all five role rewards, no regression/mutation');
