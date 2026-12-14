/* League Build Lab — Summoner's Rift item catalog, patch 26.24.
 *
 * Stats and passive numbers were checked against the League of Legends Wiki item pages and
 * Riot Data Dragon 16.24.1 (components) on 12 Dec 2026. Patch changes since 26.21 that touch this
 * catalog: Iceborn Gauntlet ability haste 15 → 20 (26.24), Overlord's Bloodmail AD 30 → 40 and
 * Retribution 12% → 10% (26.22). Null-Magic Mantle is 20 MR in 16.24.1 (the old prototype used 25).
 *
 * `model` tells the user how much of the item the engine actually simulates:
 *   'full'    every combat-relevant effect for a short burst is modeled
 *   'partial' stats plus the listed effect(s); other passives are excluded and named in `excluded`
 *   'stats'   stats only; the passive does not change a burst survival check or is not modeled
 * Effects are implemented in engine.js (search for the effect type). Nothing here is inferred
 * from an item description at runtime.
 */
(function(root){
'use strict';
const PATCH='26.24';
// Base stat keys. All flat unless noted. as/crit/armorPenPct/magicPenPct/ms are percentages.
const S=(o)=>Object.assign({hp:0,mr:0,armor:0,ad:0,ap:0,as:0,crit:0,lethality:0,armorPenPct:0,magicPenFlat:0,magicPenPct:0,ah:0,mana:0,onHit:0,onHitPhysical:0},o);
const I=(id,name,cost,dd,kind,stats,extra={})=>Object.freeze({id,name,cost,dd,kind,...S(stats),model:'stats',effects:[],excluded:'',desc:'',limit:null,...extra});
const ITEMS=[
 I('none','No item',0,null,'neutral',{},{model:'full',desc:'Empty comparison slot. No item bonuses.'}),
 /* Original twelve (ids kept for saved experiments and share codes) */
 I('wits',"Wit's End",2800,3091,'hybrid',{mr:45,as:50,onHit:45},{model:'full',effects:['onHitMagic'],desc:'45 MR, 50% AS, 20% tenacity. Fray: 45 magic damage on-hit.',excluded:'Tenacity (no crowd control is simulated).'}),
 I('maw','Maw of Malmortius',3100,3156,'hybrid',{ad:60,mr:40,ah:15},{model:'partial',effects:['lifeline'],limit:'Lifeline',lifeline:{types:['magic'],melee:{base:200,bonusAd:1.5},ranged:{base:150,bonusAd:1.125},duration:3},desc:'Lifeline: magic shield of 200 (+150% bonus AD) — ranged 150 (+112.5%) — when magic damage would drop you below 30% HP.',excluded:'10% omnivamp after Lifeline (healing is not simulated).'}),
 I('kaenic','Kaenic Rookern',2900,2504,'defense',{hp:400,mr:80},{model:'full',effects:['magebane'],desc:'Magebane: 15% max HP magic-only shield after 15 s without taking magic damage.'}),
 I('force','Force of Nature',2800,4401,'defense',{hp:400,mr:55},{model:'full',effects:['steadfast'],desc:'Steadfast: each magic damage instance from champions grants a stack; at 8 stacks gain +70 MR.',excluded:'Movement speed.'}),
 I('helm',"Doran's Helm",450,1120,'starter',{hp:150,mr:8,armor:8},{model:'stats',desc:'Health and dual resistances. Minion damage passive excluded.'}),
 I('hex','Hexdrinker',1300,3155,'hybrid',{ad:25,mr:25},{model:'full',effects:['lifeline'],limit:'Lifeline',lifeline:{types:['magic'],melee:{min:110,max:280},ranged:{min:82.5,max:210},duration:2.5},desc:'Lifeline: 110–280 (by level) magic shield — ranged 82.5–210 — below 30% HP.'}),
 I('negatron','Negatron Cloak',850,1057,'component',{mr:45},{model:'full',desc:'45 magic resistance component.'}),
 I('mantle','Null-Magic Mantle',400,1033,'component',{mr:20},{model:'full',desc:'20 magic resistance (patch 26.24).'}),
 I('ruby','Ruby Crystal',400,1028,'component',{hp:150},{model:'full',desc:'150 health component.'}),
 I('longsword','Long Sword',350,1036,'damage',{ad:10},{model:'full',desc:'10 attack damage component.'}),
 I('dagger','Dagger',250,1042,'damage',{as:10},{model:'full',desc:'10% attack speed component.'}),
 /* Magic resistance & anti-burst */
 I('banshee',"Banshee's Veil",3000,3102,'defense',{ap:105,mr:40},{model:'full',effects:['spellShield'],limit:'Annul',desc:'Annul: a spell shield blocks the next enemy ability (40 s cooldown).'}),
 I('verdant','Verdant Barrier',1600,4632,'component',{ap:40,mr:25},{model:'full',effects:['spellShield'],limit:'Annul',desc:'Annul: blocks the next enemy ability (60 s cooldown).'}),
 I('edge','Edge of Night',3000,3814,'damage',{ad:50,lethality:15,hp:250},{model:'full',effects:['spellShield'],limit:'Annul',desc:'15 lethality. Annul: blocks the next enemy ability (40 s cooldown).'}),
 I('visage','Spirit Visage',2700,3065,'defense',{hp:400,mr:50,ah:10},{model:'partial',effects:['boundless'],desc:'Boundless Vitality: +25% healing and shielding received (applied to every modeled shield).',excluded:'Healing and regeneration (not simulated).'}),
 I('abyssal','Abyssal Mask',2650,8020,'defense',{hp:350,mr:45,ah:15},{model:'stats',desc:'Unmake curses ENEMIES (they take 12% more magic damage). It does not protect you, so only its stats count here.'}),
 I('mercurial','Mercurial Scimitar',3200,3139,'damage',{ad:50,mr:35},{model:'stats',desc:'Quicksilver removes crowd control; this experiment has no crowd control, so only stats count.',excluded:'10% life steal, Quicksilver active.'}),
 I('hollow','Hollow Radiance',2800,6664,'defense',{hp:400,mr:40,ah:10},{model:'stats',limit:'Immolate',desc:'Immolate/Desolate deal damage to enemies; only stats affect your survival here.'}),
 I('jaksho',"Jak'Sho, The Protean",3200,6665,'defense',{hp:350,armor:45,mr:45},{model:'full',effects:['voidborn'],desc:'Voidborn Resilience: after 5 s in combat, +30% bonus armor and MR. Active only if “Already in combat 5 s+” is on.'}),
 I('i2525','Protoplasm Harness',2600,2525,'defense',{hp:600,ah:20},{model:'full',effects:['lifeline'],limit:'Lifeline',lifeline:{types:['magic','physical','true'],min:100,max:300,duration:5,heal:{min:100,max:400,bonusArmor:1.75,bonusMr:1.75}},desc:'Lifeline: below 30% HP you gain 100–300 bonus health by level (counted as a 5-second shield) and heal 100–400 + 175% bonus armor + 175% bonus MR over 5 seconds.'}),
 I('i3190','Locket of the Iron Solari',2200,3190,'defense',{hp:200,armor:30,mr:30,ah:10},{model:'full',effects:['devotion'],desc:'Devotion: an active shield of 290–360 by level that decays over 2.5 seconds. Choose when you press it in Advanced assumptions.'}),
 I('i3119',"Winter's Approach",2400,3119,'defense',{hp:625,mana:500,ah:15},{model:'partial',desc:'Awe: health equal to 15% of bonus mana (+75 from the item’s own 500 mana, included in its 625 health).',excluded:'Manaflow mana stacks (up to +54 health more) and the Fimbulwinter upgrade are not assumed.'}),
 I('i6657','Rod of Ages',2600,6657,'mage',{ap:45,hp:350,mana:500},{model:'partial',desc:'Stats at purchase.',excluded:'Timeless stacks (up to +100 health and +30 AP over 10 minutes) are not assumed; Eternity heals from mana spent, which is not modeled.'}),
 /* Armor & health */
 I('thornmail','Thornmail',2450,3075,'defense',{armor:75,hp:150},{model:'stats',desc:'Thorns punishes basic attackers; it does not reduce damage taken.'}),
 I('randuin',"Randuin's Omen",2700,3143,'defense',{armor:75,hp:350},{model:'stats',desc:'Reduces critical strike damage by 30%; no modeled threat crits.',excluded:'Humility active slow.'}),
 I('frozen','Frozen Heart',2500,3110,'defense',{armor:75,ah:20,mana:400},{model:'stats',desc:'Winter’s Caress slows enemy attack speed; it does not change modeled ability damage.'}),
 I('deadman',"Dead Man's Plate",2900,3742,'defense',{hp:350,armor:55},{model:'stats',desc:'Momentum is a movement/attack effect; only stats count here.'}),
 I('sunfire','Sunfire Aegis',2800,3068,'defense',{hp:350,armor:50,ah:10},{model:'stats',limit:'Immolate',desc:'Immolate deals damage to enemies; only stats affect survival.'}),
 I('despair','Unending Despair',2800,2502,'defense',{hp:400,armor:50,ah:15},{model:'stats',desc:'Anguish heals over longer fights; not part of a short burst.'}),
 I('iceborn','Iceborn Gauntlet',2900,6662,'defense',{hp:300,armor:50,ah:20},{model:'stats',desc:'Spellblade is outgoing damage (26.24: 20 ability haste).'}),
 I('zhonya',"Zhonya's Hourglass",3250,3157,'defense',{ap:105,armor:50},{model:'full',effects:['stasis'],limit:'Stasis',desc:'Time Stop: 2.5 s of stasis. Choose when you press it in Advanced assumptions.'}),
 I('guardian','Guardian Angel',3200,3026,'defense',{ad:55,armor:45},{model:'full',effects:['revive'],desc:'Rebirth: on lethal damage, 4 s stasis, then revive with 50% base health.'}),
 I('heartsteel','Heartsteel',3000,3084,'defense',{hp:900},{model:'stats',desc:'900 health. Stacking health from Colossal Consumption is not assumed.'}),
 I('warmog',"Warmog's Armor",3100,3083,'defense',{hp:1000},{model:'partial',effects:['vitality'],desc:'Warmog’s Vitality: +12% of bonus health from items.',excluded:'Out-of-combat regeneration.'}),
 I('bloodmail',"Overlord's Bloodmail",3300,2501,'hybrid',{ad:40,hp:550},{model:'partial',effects:['tyranny'],desc:'Tyranny: bonus AD equal to 2.5% bonus health (26.22: 40 base AD).',excluded:'Retribution (missing-health AD).'}),
 I('steraks',"Sterak's Gage",3200,3053,'hybrid',{hp:400},{model:'full',effects:['claws','lifeline'],limit:'Lifeline',lifeline:{types:['magic','physical','true'],bonusHp:.60,duration:4.5,decay:true},desc:'+50% base AD. Lifeline: shield of 60% bonus health that decays over 4.5 s, below 30% HP. Any damage type.'}),
 I('deathsdance',"Death's Dance",3300,6333,'hybrid',{ad:60,armor:50,ah:15},{model:'partial',effects:['ignorePain'],desc:'Ignore Pain: 30% (ranged 10%) of physical and magic damage is delayed as true damage over 3 s.',excluded:'Defy (requires a takedown).'}),
 I('shieldbow','Immortal Shieldbow',3000,6673,'damage',{ad:55,crit:25},{model:'full',effects:['lifeline'],limit:'Lifeline',lifeline:{types:['magic','physical','true'],melee:{min:400,max:700},ranged:{min:320,max:560},duration:3},desc:'Lifeline: 400–700 (ranged 320–560, by level) shield against any damage below 30% HP.'}),
 I('seraph',"Seraph's Embrace",2900,3040,'mage',{ap:70,ah:25,mana:1000},{model:'stats',limit:'Lifeline',desc:'Lifeline shield is 18% of max mana; champion mana is not modeled, so the shield is excluded.',excluded:'Lifeline (mana-based) and Awe.'}),
 /* Components and starters */
 I('belt',"Giant's Belt",900,1011,'component',{hp:350},{model:'full'}),
 I('cloth','Cloth Armor',300,1029,'component',{armor:15},{model:'full'}),
 I('chain','Chain Vest',800,1031,'component',{armor:40},{model:'full'}),
 I('pickaxe','Pickaxe',875,1037,'damage',{ad:25},{model:'full'}),
 I('bfsword','B. F. Sword',1300,1038,'damage',{ad:40},{model:'full'}),
 I('recurve','Recurve Bow',700,1043,'damage',{as:15,onHitPhysical:15},{model:'full',desc:'15% AS. Sting: 15 physical damage on-hit.'}),
 I('cloak','Cloak of Agility',600,1018,'damage',{crit:15},{model:'full',desc:'15% critical strike chance (outgoing estimate uses average crit).'}),
 I('tome','Amplifying Tome',400,1052,'mage',{ap:20},{model:'full'}),
 I('wand','Blasting Wand',850,1026,'mage',{ap:45},{model:'full'}),
 I('rod','Needlessly Large Rod',1200,1058,'mage',{ap:65},{model:'full'}),
 I('dshield',"Doran's Shield",450,1054,'starter',{hp:110},{model:'stats',excluded:'Health regeneration.'}),
 I('dblade',"Doran's Blade",450,1055,'starter',{ad:10,hp:80},{model:'stats',excluded:'2.5% omnivamp.'}),
 I('dring',"Doran's Ring",400,1056,'starter',{ap:18,hp:90},{model:'stats'}),
 I('seal','Dark Seal',350,1082,'starter',{ap:15,hp:50},{model:'stats',excluded:'Glory stacks.'}),
 /* Offense (mainly to test what you give up) */
 I('ldr',"Lord Dominik's Regards",3300,3036,'damage',{ad:35,armorPenPct:35,crit:25},{model:'partial',limit:'Fatality',desc:'35% armor penetration.',excluded:'Giant Slayer bonus damage.'}),
 I('serylda',"Serylda's Grudge",3000,6694,'damage',{ad:45,armorPenPct:35,ah:15},{model:'partial',limit:'Fatality',desc:'35% armor penetration.',excluded:'Bitter Cold slow.'}),
 I('void','Void Staff',3000,3135,'mage',{ap:95,magicPenPct:40},{model:'full',desc:'40% magic penetration.'}),
 I('cryptbloom','Cryptbloom',3000,3137,'mage',{ap:75,ah:20,magicPenPct:30},{model:'partial',desc:'30% magic penetration.',excluded:'Life From Death heal.'}),
 I('shadowflame','Shadowflame',3200,4645,'mage',{ap:110,magicPenFlat:15},{model:'partial',desc:'15 magic penetration.',excluded:'Cinderbloom crits below 40% HP.'})
];
// Full Summoner's Rift legendary catalog (auto-generated from Data Dragon, stats only).
// Hand-verified entries above always win; catalog entries are matched to them by icon id.
const CATALOG=(typeof module!=='undefined'&&typeof require==='function')?require('./items_catalog.js'):root.LabItemCatalog;
if(CATALOG&&Array.isArray(CATALOG.ITEMS)){const have=new Set(ITEMS.map(i=>i.dd).filter(Boolean));
 // Life steal and omnivamp come from the catalog for hand-verified items too (used for duel healing).
 {const byDd=new Map(CATALOG.ITEMS.map(c=>[c.dd,c]));ITEMS.forEach((it,i)=>{const c=byDd.get(it.dd);if(!c||!c.stats)return;const add={};for(const k of ['lifesteal','omnivamp'])if(c.stats[k]&&!it[k])add[k]=c.stats[k];if(Object.keys(add).length)ITEMS[i]=Object.freeze({...it,...add});});}
 for(const c of CATALOG.ITEMS){if(have.has(c.dd))continue;
  const st={...c.stats};ITEMS.push(I(c.id,c.name,c.cost,c.dd,c.kind,st,{model:'stats',limit:c.limit||null,desc:c.desc,excluded:'Passive and active effects are not simulated.',catalog:true}));}}
const BY_ID=Object.freeze(Object.fromEntries(ITEMS.map(i=>[i.id,i])));
// Items that can be stacked in several slots (components/starters are not unique).
const REPEATABLE=new Set(['negatron','mantle','ruby','longsword','dagger','belt','cloth','chain','pickaxe','bfsword','recurve','cloak','tome','wand','rod']);
// Starters: one per build.
const STARTERS=new Set(['helm','dshield','dblade','dring','seal']);
// Enemy-side penetration / amplification presets for the threat (Advanced assumptions).
const ENEMY_GEAR=Object.freeze({
 sorcs:{name:"Sorcerer's Shoes",magicPenFlat:12,group:'boots'},
 void:{name:'Void Staff',magicPenPct:.40},
 cryptbloom:{name:'Cryptbloom',magicPenPct:.30},
 shadowflame:{name:'Shadowflame',magicPenFlat:15},
 abyssal:{name:'Abyssal Mask (you are cursed)',magicAmp:.12},
 edge:{name:'Edge of Night',lethality:15},
 serylda:{name:"Serylda's Grudge",armorPenPct:.35,group:'fatality'},
 ldr:{name:"Lord Dominik's Regards",armorPenPct:.35,group:'fatality'}
});
const API={PATCH,ITEMS:BY_ID,LIST:ITEMS,REPEATABLE,STARTERS,ENEMY_GEAR};
root.LabItemData=API;
if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
