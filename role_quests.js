/* League Build Lab — 2026 role quests, verified against the wiki for patch 26.24 (no role-quest
 * changes in 26.22–26.24; last changes: Top Teleport 26.19, Support points 26.16).
 * Quest completion is a user-selected fact, not inferred from champion/level.
 * XP, gold, and unmodeled boots effects remain informative only;
 * Bot inventory capacity is handled in inventory.js; never silently converted into extra combat damage or a free item. */
(function(root){
'use strict';
const ROLES=Object.freeze({
 none:{name:'Not specified',points:null,summary:'No role reward is assumed.'},
 top:{name:'Top lane',points:1200,summary:'Level cap 20; 600 XP immediately; +11% future XP and +80 XP per champion takedown; Unleashed Teleport (390s) or empowered Teleport with a 35% max-HP shield for 10s after arrival.'},
 jungle:{name:'Jungle',points:35,summary:'35 jungle pet treats; Primal Smite; +10 gold and XP per large monster; +4% movement speed in jungle/river (+8% when out of combat).'},
 mid:{name:'Mid lane',points:1350,summary:'+8% bonus attack damage and +8% ability power; free Tier 2 to Tier 3 boot upgrade.'},
 bot:{name:'Bot lane',points:1350,summary:'+300 gold, +2 gold per minion, +40 gold per champion takedown, and a separate boots slot (up to seven items counting boots).'},
 support:{name:'Support',points:800,summary:'Support-item evolution, dedicated Control Ward storage (up to 2), and 40-gold Control Wards.'}
});
const BOOTS=Object.freeze({
 none:{name:'No equipped boots',upgrade:'No upgrade',base:{},tier3:{}},
 basic:{name:'Boots (tier 1)',upgrade:'',base:{},tier3:{},details:'Tier 1 Boots only give movement speed, which does not change damage taken.'},
 mercs:{name:"Mercury's Treads",upgrade:'Chainlaced Crushers',base:{mr:20},tier3:{mr:25},tier3Shield:{types:['magic'],min:100,max:200,bonusHp:.08,duration:5},details:'Chainlaced Crushers: after you take magic damage, a 100–200 (by level, interpolated) + 8% bonus HP magic shield for 5 s is modeled. Tenacity is not simulated.'},
 steelcaps:{name:'Plated Steelcaps',upgrade:'Armored Advance',base:{armor:25},tier3:{armor:35},plating:.10,tier3Shield:{types:['physical'],min:100,max:200,bonusHp:.08,duration:5},details:'Plating (−10% basic attack damage) applies to modeled enemy basic attacks. Armored Advance: after you take physical damage, a 100–200 (by level, interpolated) + 8% bonus HP physical shield for 5 s is modeled.'},
 sorcs:{name:"Sorcerer's Shoes",upgrade:"Spellslinger's Shoes",base:{flatMagicPen:12},tier3:{flatMagicPen:20,percentMagicPen:.08},details:'Flat and percentage magic penetration apply to modeled magic events only.'},
 berserkers:{name:"Berserker's Greaves",upgrade:'Gunmetal Greaves',base:{as:30},tier3:{as:45},details:'Gunmetal Greaves 5% life steal is excluded (healing is not simulated).'},
 lucidity:{name:'Ionian Boots of Lucidity',upgrade:'Crimson Lucidity',base:{},tier3:{},details:'Ability haste and other conditional effects not part of this timed combat model.'},
 swiftness:{name:'Boots of Swiftness',upgrade:'Swiftmarch',base:{},tier3:{},details:'Movement speed, slow resist and adaptive force are not included in combat estimates.'},
 gluttonous:{name:'Gluttonous Greaves',upgrade:'Immortal Path',base:{},tier3:{},details:'Omnivamp, stacking healing, and conditional damage are not yet modeled.'}
});
const normalizeRole=r=>Object.hasOwn(ROLES,r)?r:'none';
const normalizeBoot=b=>Object.hasOwn(BOOTS,b)?b:'none';
function status(s,side='player'){
 const player=side==='player',role=normalizeRole(s?.[player?'playerRole':'enemyRole']);
 const completed=!!s?.[player?'playerQuest':'enemyQuest']&&role!=='none';
 // Boot selection here models Mid's quest-linked Tier 2 → Tier 3 transition only.
 // Other roles' equipment belongs in the future inventory model, not this quest form.
 const bootId=role==='mid'?normalizeBoot(s?.[player?'playerBoot':'enemyBoot']):'none';
 const boot=BOOTS[bootId],upgraded=role==='mid'&&completed&&bootId!=='none';
 const bonuses=upgraded?boot.tier3:boot.base;
 return {role,completed,bootId,boot,upgraded,bonuses,roleName:ROLES[role].name,quest:ROLES[role],
  maxLevel:role==='top'&&completed?20:18,
  bonusADMultiplier:role==='mid'&&completed?1.08:1,
  apMultiplier:role==='mid'&&completed?1.08:1,
  teleportShield:player&&role==='top'&&completed&&!!s.playerTeleportShield,
  summary:completed?ROLES[role].summary:role==='none'?ROLES.none.summary:'Quest not completed — no role reward applied.'};
}
function magicPenetratedMR(resistance,flat=0,percent=0){
 // Percentage penetration applies before flat penetration; flat penetration
 // does not further reduce already-negative MR in this scoped formula.
 return resistance>0?Math.max(0,resistance*(1-percent)-flat):resistance;
}
const API={ROLES,BOOTS,normalizeRole,normalizeBoot,status,magicPenetratedMR};
root.LabRoleQuests=API;
if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
