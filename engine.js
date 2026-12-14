/* League Build Lab — deterministic burst-survival engine, patch 26.24.
 *
 * What this engine does: replays a selected enemy hit sequence against your champion, with your
 * level, items, role-quest rewards and the explicitly modeled item/boot/champion effects, and
 * reports HP after every hit. It is deterministic and transparent; it is not a duel simulator,
 * a win-rate predictor, or a guarantee of in-game outcomes. Everything it does NOT model is
 * listed on the item/threat/champion it belongs to and in the app's Method page.
 *
 * Damage pipeline per hit (order matters, and is the same for every champion):
 *   raw (threat model) → spell shield / stasis / revive untargetability
 *   → resistances after the threat's penetration (armor: % reduction, % pen, then lethality;
 *     MR: % pen then flat pen; never below 0 from penetration) → Abyssal curse (+12% magic)
 *   → Plated Steelcaps (−10% basic attacks) → Meditate / Courage reduction
 *   → Death's Dance delay → shields (type-specific first, then universal) → health.
 */
(function(root){
'use strict';
const req=(g,p)=>root[g]||(typeof require==='function'?require(p):null);
const rosterAPI=req('LabRoster','./roster.js');if(!rosterAPI)throw new Error('Missing full champion roster. Load roster.js before engine.js.');
const ROSTER=rosterAPI.ROSTER;
const SEQUENCE=req('LabSequence','./sequence_conditions.js');if(!SEQUENCE)throw new Error('Missing sequence conditions. Load sequence_conditions.js before engine.js.');
const QUESTS=req('LabRoleQuests','./role_quests.js');if(!QUESTS)throw new Error('Missing role quest model. Load role_quests.js before engine.js.');
const ABILITIES=req('LabAbilities','./ability_models.js');if(!ABILITIES)throw new Error('Missing ability models. Load ability_models.js before engine.js.');
req('LabPassives','./passive_models.js'); // champion passives and missing ultimates (extends the ability models)
const ITEM_PROCS=req('LabItemPassives','./item_passives.js'); // optional: enemy item damage passives
const INVENTORY=req('LabInventory','./inventory.js');if(!INVENTORY)throw new Error('Load inventory.js before engine.js.');
const STATS=req('LabChampionStats','./data/champion_stats.js');if(!STATS)throw new Error('Load data/champion_stats.js before engine.js.');
const ITEM_DATA=req('LabItemData','./data/items.js');if(!ITEM_DATA)throw new Error('Load data/items.js before engine.js.');
const PATCH=STATS.PATCH;
const ITEMS=ITEM_DATA.ITEMS;
// Items whose damage passive or active is simulated by item_passives.js count as at least "Partly modeled".
const PROC_IDS=new Set(ITEM_PROCS?ITEM_PROCS.modeledIds():[]);
function itemModel(id){const it=ITEMS[id];if(!it)return 'stats';const m=it.model||'stats';return m==='stats'&&PROC_IDS.has('i'+it.dd)?'partial':m;}
const RIOT_STATS=Object.create(null);
let riotSnapshot={version:null,received:0,changed:[]};
const SOURCES=[
 {label:'Patch 26.24 notes (Dec 8, 2026)',url:'https://www.leagueoflegends.com/en-gb/news/game-updates/league-of-legends-patch-26-24-notes'},
 {label:'Patch 26.23 notes',url:'https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-23-notes/'},
 {label:'Patch 26.22 notes',url:'https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-22-notes/'},
 {label:'Riot Data Dragon 16.24.1 champion data',url:'https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/champion.json'},
 {label:'Champion base statistics (wiki)',url:'https://wiki.leagueoflegends.com/en-us/List_of_champions/Base_statistics'},
 {label:'Armor penetration & lethality rules',url:'https://wiki.leagueoflegends.com/en-us/Armor_penetration'},
 {label:'Role quests and rewards (2026)',url:'https://wiki.leagueoflegends.com/en-us/Role_Quests'},
 {label:'Maw of Malmortius',url:'https://wiki.leagueoflegends.com/en-us/Maw_of_Malmortius'},
 {label:"Sterak's Gage",url:'https://wiki.leagueoflegends.com/en-us/Sterak%27s_Gage'},
 {label:"Death's Dance",url:'https://wiki.leagueoflegends.com/en-us/Death%27s_Dance'},
 {label:'Immortal Shieldbow',url:'https://wiki.leagueoflegends.com/en-us/Immortal_Shieldbow'},
 {label:'Kaenic Rookern',url:'https://wiki.leagueoflegends.com/en-us/Kaenic_Rookern'},
 {label:"Banshee's Veil (Annul)",url:'https://wiki.leagueoflegends.com/en-us/Banshee%27s_Veil'},
 {label:"Zhonya's Hourglass",url:'https://wiki.leagueoflegends.com/en-us/Zhonya%27s_Hourglass'},
 {label:'Guardian Angel',url:'https://wiki.leagueoflegends.com/en-us/Guardian_Angel'},
 {label:'Chainlaced Crushers',url:'https://wiki.leagueoflegends.com/en-us/Chainlaced_Crushers'},
 {label:'Armored Advance',url:'https://wiki.leagueoflegends.com/en-us/Armored_Advance'},
 {label:'Veigar',url:'https://wiki.leagueoflegends.com/en-us/Veigar'},
 {label:'Master Yi',url:'https://wiki.leagueoflegends.com/en-us/Master_Yi'},
 {label:'Garen',url:'https://wiki.leagueoflegends.com/en-us/Garen'}
];
/* ---------------- Champions ---------------- */
// Focused player models keep their ability-specific defensive tools (Meditate, Courage).
const PLAYERS={
 yi:{id:'yi',name:'Master Yi',portrait:'MasterYi',monogram:'YI',hp:640,hpGrowth:105,mr:32,mrGrowth:2.05,armor:33,armorGrowth:5,ad:65,adGrowth:2.5,as:.679,asGrowth:2.5,range:175,melee:true,statsAvailable:true,
     notes:'Base stats, Meditate on one chosen hit (70% reduction in its first 0.5 s), illustrative autos with Wuju Style and Highlander. Alpha Strike untargetability, Double Strike and healing are excluded.'},
 garen:{id:'garen',name:'Garen',portrait:'Garen',monogram:'G',hp:690,hpGrowth:98,mr:32,mrGrowth:1.55,armor:38,armorGrowth:4.2,ad:69,adGrowth:4.5,as:.625,asGrowth:3.65,range:175,melee:true,statsAvailable:true,
     notes:'Base stats and optional Courage (W): 25–41% damage reduction and a 0.75 s shield of 65–145 + 18% bonus HP, timed before a chosen hit. Perseverance regeneration and Courage resist stacks are excluded.'}
};
function bundled(entry){
 const st=STATS.get(entry.name);
 if(!st)return null;
 return {...entry,hp:st.hp,hpGrowth:st.hpGrowth,mr:st.mr,mrGrowth:st.mrGrowth,armor:st.armor,armorGrowth:st.armorGrowth,ad:st.ad,adGrowth:st.adGrowth,
  as:st.as,asGrowth:st.asGrowth,range:st.range,melee:st.melee,statsAvailable:true,source:'Riot Data Dragon '+STATS.DD_VERSION+(st.source==='dd+wiki'?' + League Wiki (AD growth)':st.source==='wiki'?' · League Wiki':''),
  notes:'Patch '+PATCH+' base stats. Champion abilities, passives and self-shields are not modeled for this champion; items, runes-free stats and role quests are.'};
}
function player(s){
 const id=s?.player||'yi';
 if(PLAYERS[id])return PLAYERS[id];
 const found=ROSTER[id];
 if(!found)return PLAYERS.yi; // old share codes without a player keep their legacy fallback
 if(RIOT_STATS[id])return RIOT_STATS[id];
 return bundled(found)||{...found,notes:'Base statistics are not in the offline bundle; load live Riot data to use this champion.',statsAvailable:false};
}
const ENCOUNTERS=ABILITIES.MODELS;
function encounter(s){
 const id=s?.opponent||'veigar';
 if(ENCOUNTERS[id])return ENCOUNTERS[id];
 const found=ROSTER[id];
 return found?ABILITIES.generic(found,threatStats(id)):ENCOUNTERS.veigar;
}
// Stats of the threat champion as a TARGET (for your outgoing estimates).
function threatStats(id){
 const entry=ROSTER[id];if(!entry)return null;
 if(PLAYERS[id])return PLAYERS[id];
 return RIOT_STATS[id]||bundled(entry);
}
function normalizeName(n){return String(n||'').toLowerCase().replace(/[^a-z0-9]/g,'');}
/* Live Data Dragon import. Accepts the exact bundled client version or any NEWER one, so the
 * app can follow future patches for base stats. Ability formulas stay versioned separately and
 * the UI warns when the live patch is newer than the verified ability/item models. */
function versionNumber(v){const p=String(v||'').split('.').map(Number);return (p[0]||0)*1e6+(p[1]||0)*1e3+(p[2]||0);}
function importRiotData(snapshot){
 const version=snapshot?.version||snapshot?.patch;
 if(!version||versionNumber(version)<versionNumber(rosterAPI.PATCH))throw new Error('Rejected champion data from a different patch: '+version);
 const data=snapshot?.data;
 if(!data||typeof data!=='object')throw new Error('Data Dragon champion data missing');
 const incoming=Object.values(data);
 const byName=Object.fromEntries(incoming.filter(x=>x?.name).map(x=>[normalizeName(x.name),x]));
 const byId=Object.fromEntries(incoming.filter(x=>x?.id).map(x=>[normalizeName(x.id),x]));
 let count=0;const changed=[];
 for(const entry of Object.values(ROSTER)){
  if(PLAYERS[entry.id])continue; // never override audited focused models
  const hit=byName[normalizeName(entry.name)]||byId[normalizeName(entry.portrait)];
  const st=hit?.stats;
  if(!st)continue;
  const numeric=['hp','hpperlevel','spellblock','spellblockperlevel','armor','armorperlevel','attackdamage','attackspeed','attackspeedperlevel'];
  if(!numeric.every(k=>Number.isFinite(Number(st[k]))&&Number(st[k])>=0))continue;
  const offline=bundled(entry);
  // Data Dragon exports attackdamageperlevel as 0 for every champion (export defect). Keep the
  // verified bundled AD growth; never accept a zero from Data Dragon.
  const ddAdGrowth=Number(st.attackdamageperlevel);
  const adGrowth=ddAdGrowth>0?ddAdGrowth:(offline?offline.adGrowth:null);
  const next={...entry,portrait:hit.id||entry.portrait,
   hp:Number(st.hp),hpGrowth:Number(st.hpperlevel),mr:Number(st.spellblock),mrGrowth:Number(st.spellblockperlevel),
   armor:Number(st.armor),armorGrowth:Number(st.armorperlevel),ad:Number(st.attackdamage),adGrowth,
   as:Number(st.attackspeed),asGrowth:Number(st.attackspeedperlevel),range:Number(st.attackrange)||offline?.range||175,statsAvailable:true,source:'Riot Data Dragon '+version,
   notes:'Official base stats for '+version+'. Abilities, passives and self-shields are not modeled for this champion.'};
  next.melee=next.range<=250;
  if(offline&&['hp','hpGrowth','mr','mrGrowth','armor','armorGrowth','ad','as'].some(k=>Math.abs((offline[k]||0)-(next[k]||0))>1e-9))changed.push(entry.name);
  RIOT_STATS[entry.id]=next;
  count++;
 }
 riotSnapshot={version,received:count,changed};
 return count;
}
function getRiotStatus(){return {...riotSnapshot,changed:[...(riotSnapshot.changed||[])]};}
function getSupport(s){
 const hero=player(s),threat=encounter(s);
 if(threat.generic){
  const o=k=>Number(s?.modelOptions?.[k])||0;
  const autos=threat.autosAvailable&&s.q&&(s?.modelOptions&&Object.hasOwn(s.modelOptions,'genericAutos')?o('genericAutos'):3)>0;
  const custom=(s.w&&o('customMagic')>0)||(s.r&&o('customPhysical')>0)||(s.eSpell&&o('customTrue')>0);
  if(!hero.statsAvailable)return {ready:false,kind:'stats-unavailable',reason:`${hero.name}'s base stats are not available.`};
  if(!autos&&!custom)return {ready:false,kind:'generic-empty',reason:`${threat.name}'s abilities are not modeled yet.${threat.autosAvailable?' Turn on basic attacks or':''} Enter ${threat.name}'s combo damage under Advanced assumptions (from their in-game tooltips) to test items against it.`};
  return {ready:true,kind:'generic',reason:`${threat.name}'s abilities are not modeled yet: this fight uses ${threat.autosAvailable?'their verified basic attacks and ':''}the combo damage you entered. ${hero.name}: patch ${PATCH} stats with your items.`};
 }
 if(!ENCOUNTERS[threat.id])return {ready:false,kind:'spells-unmodeled',reason:`${threat.name} is selectable, but their abilities have not been modeled yet. No survival verdict or item ranking is shown for this matchup, because a missing model would read as zero damage.`};
 if(!hero.statsAvailable)return {ready:false,kind:'stats-unavailable',reason:`${hero.name} is selectable, but their base stats are not in the offline bundle yet. Connect once so live Riot Data Dragon stats can load; the site will not substitute invented stats.`};
 const focused=!!PLAYERS[hero.id];
 return {ready:true,kind:focused?'focused':'riot-base-stats',reason:focused?'Focused model: base stats plus this champion’s modeled defensive ability.':`${hero.name}: patch ${PATCH} base stats with your items and role quest. ${hero.name}’s own abilities and passives are not modeled.`};
}
/* ---------------- State ---------------- */
function apValue(v,fallback=0){const n=Number(v);return Number.isFinite(n)&&n>=0?Math.floor(n):fallback;}
const DEFAULT={player:'yi',opponent:'veigar',level:11,veigarLevel:11,ap:610,hpPct:82,q:true,w:true,r:true,eSpell:true,pSpell:false,meditate:'none',base:'wits',test:'maw',qRank:5,wRank:3,rRank:2,eSpellRank:1,gold:3200,window:4,ult:true,e:true,enemyHpPct:100,activeEvent:'R',tab:'survive',shieldState:'prepared',physicalFollowUp:0,playerRole:'none',enemyRole:'none',playerQuest:false,enemyQuest:false,playerBoot:'none',enemyBoot:'none',playerTeleportShield:false,sharedItems:INVENTORY.EMPTY(),botBoot:'none',
 enemyBonusAd:0,enemyGear:[],modelOptions:{},garenW:'none',defUse:{},zhonyaAt:'none',locketAt:'none',runes:{},summoners:{},consumables:{},inCombat:false,forceStacks:0,enemyItems:[],skillOrder:'auto'};
function clamp(v,lo,hi){return Math.max(lo,Math.min(hi,Number(v)||0))}
function lv(base,growth,level){const n=clamp(level,1,20)-1;return base+growth*n*(0.7025+0.0175*n)}
function magic(raw,mr){return raw*(mr>=0?100/(100+mr):2-100/(100-mr))}
function physical(raw,armor){return magic(raw,armor)}
// Wiki order: flat reduction, % reduction, % penetration, flat penetration (lethality).
// Penetration never takes resistance below 0 and is ignored when resistance is already <= 0.
function armorAfterPen(armor,{reductionPct=0,penPct=0,lethality=0}={}){
 let a=armor;
 if(a>0)a*=1-reductionPct;
 if(a>0)a*=1-penPct;
 if(a>0)a=Math.max(0,a-lethality);
 return a;
}
function enemyLevel(s){const q=QUESTS.status(s,'enemy');return clamp(Number.isFinite(Number(s?.veigarLevel))?s.veigarLevel:s?.level,1,q.maxLevel);}
function byLevel(min,max,level){return min+(max-min)*(clamp(level,1,18)-1)/17;}
function gearList(s){const raw=Array.isArray(s?.enemyGear)?s.enemyGear:[];const seen=new Set();const out=[];
 for(const g of raw){const def=ITEM_DATA.ENEMY_GEAR[g];if(!def||seen.has(g))continue;
  if(def.group&&out.some(o=>ITEM_DATA.ENEMY_GEAR[o].group===def.group))continue;seen.add(g);out.push(g);}return out;}
// The enemy's own build: up to 6 items from the same patch catalog (plus one pair of boots).
// Their AP/AD/penetration add to what you entered; their HP/armor/MR make the enemy tougher.
const ENEMY_SLOTS=6;
function enemyItems(s){const raw=Array.isArray(s?.enemyItems)?s.enemyItems:[];const out=[];let boots=false;
 for(let i=0;i<ENEMY_SLOTS;i++){const k=raw[i];let v='none';
  if(typeof k==='string'&&k!=='none'){
   if(INVENTORY.isBoot(k)){if(!boots){boots=true;v=k;}}
   else if(ITEMS[k]&&!out.some(o=>INVENTORY.conflicts(k,o,ITEMS)))v=k;}
  out.push(v);}
 return out;}
function enemyItemStats(s){const sum={hp:0,mr:0,armor:0,ad:0,ap:0,mana:0,lethality:0,armorPenPct:0,magicPenFlat:0,magicPenPct:0,cost:0};
 for(const k of enemyItems(s)){if(k==='none')continue;
  const src=INVENTORY.isBoot(k)?QUESTS.BOOTS[INVENTORY.bootId(k)].base:ITEMS[k];
  for(const key of Object.keys(sum))if(key==='magicPenPct'||key==='armorPenPct'){const v=(Number(src[key])||0)/100;if(v)sum[key]=1-(1-sum[key])*(1-v);}else sum[key]+=Number(src[key])||0;}
 const ids=enemyItems(s);sum.ap=itemAp(sum.ap,ids,sum.hp,sum.mana);sum.rabadon=ids.includes('i3089');
 if(ids.includes('bloodmail'))sum.ad+=.025*sum.hp;if(ids.includes('i3004'))sum.ad+=.02*sum.mana;sum.steraks=ids.includes('steraks');
 sum.abyssal=ids.includes('abyssal');
 return sum;}
// Threat offensive profile: AP, AD and penetration actually used by its hits.
function enemyOffense(s){
 const enemy=encounter(s),quest=QUESTS.status(s,'enemy'),level=enemyLevel(s);
 const st=threatStats(enemy.id);
 const EI=enemyItemStats(s);
 const baseAd=st&&st.adGrowth!==null&&st.adGrowth!==undefined?lv(st.ad,st.adGrowth,level):NaN;
 const bonusAd=(apValue(s.enemyBonusAd)+EI.ad+(EI.steraks&&Number.isFinite(baseAd)?.5*baseAd:0))*quest.bonusADMultiplier;
 let magicPenFlat=(quest.bonuses.flatMagicPen||0)+EI.magicPenFlat,magicPenPct=1-(1-(typeof enemy.magicPen==='function'?enemy.magicPen(s):0))*(1-(quest.bonuses.percentMagicPen||0))*(1-EI.magicPenPct);
 let lethality=EI.lethality,armorPenPct=1-(1-(typeof enemy.armorPen==='function'?enemy.armorPen(s):0))*(1-EI.armorPenPct),magicAmp=0;
 const gear=gearList(s);
 if(EI.abyssal&&!gear.includes('abyssal'))magicAmp+=.12; // the enemy's Abyssal Mask curses you
 for(const g of gear){const d=ITEM_DATA.ENEMY_GEAR[g];
  if(d.group==='boots'&&quest.bootId!=='none')continue; // mid-quest boots already equipped
  magicPenFlat+=d.magicPenFlat||0;if(d.magicPenPct)magicPenPct=1-(1-magicPenPct)*(1-d.magicPenPct);
  lethality+=d.lethality||0;if(d.armorPenPct)armorPenPct=1-(1-armorPenPct)*(1-d.armorPenPct);magicAmp+=d.magicAmp||0;}
 // The enemy's own resistances and bonus health, for passives that scale with them (Rell, Tahm Kench).
 const ownArmor=st&&Number.isFinite(st.armor)?lv(st.armor,st.armorGrowth||0,level)+(EI.armor||0):0,ownMr=st&&Number.isFinite(st.mr)?lv(st.mr,st.mrGrowth||0,level)+(EI.mr||0):0;
 return {level,ap:(apValue(s.ap)+EI.ap)*quest.apMultiplier*(EI.rabadon?1.3:1),bonusAd,baseAd,totalAd:baseAd+bonusAd,magicPenFlat,magicPenPct,lethality,armorPenPct,magicAmp,gear,casterBonusHp:EI.hp||0,casterArmor:ownArmor,casterMr:ownMr};
}
// AP from item passives that convert other stats: Riftmaker (2% bonus health), Archangel's Staff (1% bonus mana),
// Seraph's Embrace (2% bonus mana). Rabadon's Deathcap (+30% AP) is applied by the caller after this.
function itemAp(ap,ids,bonusHp,bonusMana){let out=ap;const h=id=>ids.includes(id);
 if(h('i4633'))out+=.02*Math.max(0,bonusHp);if(h('i3003'))out+=.01*bonusMana;if(h('seraph'))out+=.02*bonusMana;return out;}
/* ---------------- Your stats ---------------- */
function rankAt(order,letter,level){return Math.min(letter==='R'?3:5,order.slice(0,clamp(level,1,18)).split('').filter(x=>x===letter).length);}
const GAREN_ORDER='QEWEEREQEQRQQWWRWW';
// Runes that change how much you can survive (League Wiki rune data, patch 26.24). Stored as strings in s.runes.
function runesOf(s){const r=s&&s.runes&&typeof s.runes==='object'&&!Array.isArray(s.runes)?s.runes:{};const str=k=>typeof r[k]==='string'?r[k]:'none';
 return {keystone:['aftershock','guardian'].includes(r.keystone)?r.keystone:'none',aftershockAt:str('aftershockAt'),bonePlating:r.bonePlating==='yes',nullifyingOrb:r.nullifyingOrb==='yes',
  conditioning:r.conditioning==='yes',revitalize:r.revitalize==='yes',secondWind:r.secondWind==='yes',stopwatchAt:str('stopwatchAt'),overgrowth:clamp(Number(r.overgrowth)||0,0,60),
  shardFlex:r.shardFlex==='hpScaling'?'hpScaling':'none',shardDefense:['hp65','hpScaling'].includes(r.shardDefense)?r.shardDefense:'none'};}
function effectiveStats(s,itemId){
 const item=ITEMS[itemId]||ITEMS.none, champion=player(s),quest=QUESTS.status(s,'player');
 const level=clamp(s.level,1,quest.maxLevel),boot=quest.bonuses;
 const inventory=INVENTORY.summary(s,itemId,ITEMS),sum={...inventory.stats};
 const ids=inventory.ids;
 const has=id=>ids.includes(id);
 const baseHp=lv(champion.hp,champion.hpGrowth,level),baseArmor=lv(champion.armor,champion.armorGrowth,level),baseMr=lv(champion.mr,champion.mrGrowth,level);
 const adGrowthKnown=champion.adGrowth!==null&&champion.adGrowth!==undefined;
 const baseAd=lv(champion.ad,adGrowthKnown?champion.adGrowth:0,level);
 let bonusHp=sum.hp;
 if(has('warmog'))bonusHp+=.12*sum.hp; // Warmog's Vitality: 12% of bonus health from items
 const RU=runesOf(s);
 bonusHp+=(RU.shardFlex==='hpScaling'?10*level:0)+(RU.shardDefense==='hp65'?65:RU.shardDefense==='hpScaling'?10*level:0)+3*RU.overgrowth; // stat shards, Overgrowth stacks
 if(RU.overgrowth>=15)bonusHp+=.035*(baseHp+bonusHp); // Overgrowth: +3.5% health at 15 stacks
 let bonusAd=sum.ad;
 if(has('steraks'))bonusAd+=.50*baseAd; // The Claws That Catch
 if(has('bloodmail'))bonusAd+=.025*bonusHp; // Tyranny
 if(has('i3004'))bonusAd+=.02*(sum.mana||0); // Manamune Awe: 2% of mana (item mana counted)
 bonusAd*=quest.bonusADMultiplier;
 let bonusArmor=sum.armor+(boot.armor||0),bonusMr=sum.mr+(boot.mr||0);
 const voidborn=has('jaksho')&&!!s.inCombat;
 if(voidborn){bonusArmor*=1.3;bonusMr*=1.3;}
 const CO=s.consumables&&typeof s.consumables==='object'?s.consumables:{};
 if(CO.elixirIron==='yes')bonusHp+=300; // Elixir of Iron: +300 bonus health for 3 minutes
 if(RU.conditioning){bonusArmor+=8;bonusMr+=8;bonusArmor+=.03*(baseArmor+bonusArmor);bonusMr+=.03*(baseMr+bonusMr);} // Conditioning (after 12 minutes)
 const asGrowthKnown=champion.asGrowth!==null&&champion.asGrowth!==undefined;
 const out={item,champion,level,quest,inventory,ids,onHit:sum.onHit,onHitPhysical:sum.onHitPhysical,
  baseHp,bonusHp,maxHp:baseHp+bonusHp,
  baseMr,bonusMr,mr:baseMr+bonusMr,baseArmor,bonusArmor,armor:baseArmor+bonusArmor,
  baseAd,ad:baseAd+bonusAd,bonusAd,adGrowthKnown,asGrowthKnown,
  ap:itemAp(sum.ap,ids,bonusHp,sum.mana||0)*quest.apMultiplier*(has('i3089')?1.3:1),crit:Math.min(100,sum.crit),lethality:sum.lethality,armorPenPct:sum.armorPenPct/100,
  magicPenFlat:sum.magicPenFlat+(boot.flatMagicPen||0),magicPenPct:1-(1-sum.magicPenPct/100)*(1-(boot.percentMagicPen||0)),
  as:champion.as*(1+lv(0,asGrowthKnown?champion.asGrowth:0,level)/100+sum.as/100+(boot.as||0)/100),voidborn};
 return out;
}
function lifelineItem(ids){return ids.find(id=>ITEMS[id]&&ITEMS[id].limit==='Lifeline'&&ITEMS[id].lifeline)||'none';}
function lifelineAmount(itemId,s,stats){
 const item=ITEMS[itemId];if(!item||!item.lifeline)return 0;
 const L=item.lifeline,melee=stats.champion.melee!==false,form=melee?L.melee:L.ranged;
 if(Number.isFinite(L.min))return L.min+(L.max-L.min)*(clamp(s.level,1,18)-1)/17;
 if(itemId==='maw')return form.base+form.bonusAd*stats.bonusAd;
 if(L.bonusHp)return L.bonusHp*stats.bonusHp;
 if(form&&Number.isFinite(form.min))return form.min+(form.max-form.min)*(clamp(s.level,1,18)-1)/17;
 return 0;
}
/* ---------------- Simulation ---------------- */
function simulate(s,itemId,options={}){
 const model=getSupport(s);if(!model.ready)throw new Error('Simulation unavailable: '+model.reason);
 const shieldsEnabled=options.shields===true?true:options.shields===false?false:SEQUENCE.shieldState(s.shieldState)==='prepared';
 const itemShieldsEnabled=shieldsEnabled&&options.itemShields!==false;
 const teleportShieldEnabled=shieldsEnabled&&options.teleportShield!==false;
 const stats=effectiveStats(s,itemId), item=stats.item;
 if(options.extraMR){stats.mr+=options.extraMR;stats.bonusMr+=options.extraMR;}
 if(options.extraArmor){stats.armor+=options.extraArmor;stats.bonusArmor+=options.extraArmor;}
 if(options.extraHP){stats.maxHp+=options.extraHP;stats.bonusHp+=options.extraHP;}
 const maxHp=stats.maxHp,ids=stats.ids,has=id=>ids.includes(id);
 const enemy=encounter(s),off=enemyOffense(s);
 const ap=off.ap;
 const hero=player(s);
 const RU=runesOf(s);
 const shieldMult=(has('visage')?1.25:1)*(RU.revitalize?1.05:1);
 let hp=maxHp*clamp(s.hpPct,5,100)/100;
 const startHp=hp;
 // Shields: {id,label,types:'all'|Set,initial,used,start,duration,decay}
 const shields=[];
 const addShield=(id,label,amount,types,time,duration=Infinity,decay=false)=>{if(amount>0)shields.push({id,label,types,initial:amount*shieldMult,used:0,start:time,duration,decay});};
 const available=(sh,t)=>{if(t>sh.start+sh.duration+1e-9||t<sh.start-1e-9)return 0;const cap=sh.decay?sh.initial*Math.max(0,1-(t-sh.start)/sh.duration):sh.initial;return Math.max(0,cap-sh.used);};
 const shieldTotal=t=>shields.reduce((a,sh)=>a+available(sh,t),0);
 if(itemShieldsEnabled&&has('kaenic'))addShield('kaenic','Kaenic Rookern',.15*maxHp,new Set(['magic']),0);
 if(teleportShieldEnabled&&stats.quest.teleportShield)addShield('teleport','Empowered Teleport',.35*maxHp,'all',0,10);
 // Spell shield (Annul): blocks the next enemy ability.
 const annul=ids.find(id=>ITEMS[id]&&ITEMS[id].limit==='Annul');
 let spellShield=itemShieldsEnabled&&annul?annul:null;
 const lifeId=lifelineItem(ids);
 const lifeAmount=lifelineAmount(lifeId,s,stats);
 let lifeline=false;
 // Boots (Plated Steelcaps / Armored Advance / Chainlaced Crushers).
 const bootKey=stats.inventory.equippedBoot!=='none'?stats.inventory.equippedBoot:'none';
 const bootDef=bootKey!=='none'?QUESTS.BOOTS[bootKey]:null;
 const tier3=stats.quest.upgraded&&stats.quest.bootId===bootKey;
 const plating=bootDef&&bootDef.plating?bootDef.plating:0;
 const bootShield=tier3&&bootDef&&bootDef.tier3Shield&&itemShieldsEnabled?bootDef.tier3Shield:null;
 let bootShieldUsed=false;
 // Force of Nature stacks.
 let steadfast=has('force')?clamp(s.forceStacks,0,8):0;
 // Death's Dance.
 const ignorePain=has('deathsdance')?(hero.melee===false?.10:.30):0;
 // Champion defensive tools.
 const garenRank=hero.id==='garen'?rankAt(GAREN_ORDER,'W',stats.level):0;
 const enemyEvents=ABILITIES.getEvents(enemy,s,ap,off);
 // The enemy's items: damage passives and actives (same rules as your items in My damage).
 const foeIds=ITEM_PROCS?ITEM_PROCS.idsFor(enemyItems(s),ITEMS):new Set();
 const foeCaster=(()=>{const st=threatStats(enemy.id)||{};const EI=enemyItemStats(s);return {ap,baseAd:Number.isFinite(off.baseAd)?off.baseAd:0,bonusAd:off.bonusAd||0,totalAd:Number.isFinite(off.totalAd)?off.totalAd:0,level:off.level,maxHp:(Number.isFinite(st.hp)?lv(st.hp,st.hpGrowth||0,off.level):0)+EI.hp,melee:st.melee!==false,lethality:off.lethality||0,crit:0,bonusHp:EI.hp};})();
 const foeProcs=ITEM_PROCS&&foeIds.size?ITEM_PROCS.procEvents(foeIds,foeCaster,enemyEvents):[];
 const foeT=ITEM_PROCS&&foeIds.size?ITEM_PROCS.tracker(foeIds,foeCaster):null;
 const allEvents=[...enemyEvents,...foeProcs,...SEQUENCE.additionalEvents(s)].sort((a,b)=>a.time-b.time);
 const firstTime=id=>{const e=allEvents.find(x=>x.id===id);return e?e.time-.01:null;};
 const courageAt=hero.id==='garen'&&garenRank>0&&s.garenW&&s.garenW!=='none'?firstTime(s.garenW):null;
 const zhonyaUsed=has('zhonya')&&s.zhonyaAt&&s.zhonyaAt!=='none'&&itemShieldsEnabled;
 const zhonyaStart=zhonyaUsed?firstTime(s.zhonyaAt):(RU.stopwatchAt!=='none'&&itemShieldsEnabled?firstTime(RU.stopwatchAt):null);
 const stasisName=zhonyaUsed?"Zhonya's stasis":'Stopwatch stasis (Perfect Timing)';
 let courageShieldAdded=false;
 const locketAt=has('i3190')&&s.locketAt&&s.locketAt!=='none'&&itemShieldsEnabled?firstTime(s.locketAt):null;
 if(locketAt!==null){const lv0=clamp(stats.level||s.level,1,18);addShield('i3190','Locket Devotion',lv0<=8?290:290+70*(lv0-9)/9,'all',locketAt,2.5,true);}
 // Your champion's own defensive kit (shields, damage reduction, heals, untargetable windows...).
 const defTools=ABILITIES.defensesFor?ABILITIES.defensesFor(hero.id):[];
 const defUse=s.defUse&&typeof s.defUse==='object'?s.defUse:{};
 const defActs=[];
 for(const tool of defTools){const use=Object.hasOwn(defUse,tool.key)?defUse[tool.key]:(tool.passive?'start':'none');if(!use||use==='none')continue;
  const at=use==='start'?(tool.firstHit&&allEvents.length?Math.max(0,allEvents[0].time-.01):0):firstTime(use);if(at===null)continue;defActs.push({tool,at,done:false});}
 const drWins=[],resWins=[],untWins=[],floorWins=[],hots=[],flats=[];let defSpell=null,defRevive=null,defReviveUsed=false,defHealed=0,itemHealed=0,summonerHealed=0,duelHealed=0,consumableHealed=0,defBlocked=0,lastHealT=0;const defLog=[],dmgLog=[];
 const dval=(f,c)=>ABILITIES.defenseValue(f,c);
 if(RU.keystone==='aftershock'&&RU.aftershockAt!=='none'){const t0=RU.aftershockAt==='start'?0:firstTime(RU.aftershockAt);if(t0!==null){const cap=byLevel(80,150,stats.level);resWins.push({start:t0,end:t0+2.5,armor:Math.min(cap,45+.75*stats.bonusArmor),mr:Math.min(cap,45+.75*stats.bonusMr),label:'Aftershock'});defLog.push({time:t0,label:'Aftershock'});}}
 // Summoner spells (League Wiki spell data, patch 26.24): Barrier, Heal, Exhaust on the enemy.
 const SU=s.summoners&&typeof s.summoners==='object'?s.summoners:{};const sumAt=k=>typeof SU[k]==='string'&&SU[k]!=='none'?(SU[k]==='start'?0:/^t:[0-9.]+$/.test(SU[k])?Number(SU[k].slice(2)):firstTime(SU[k])):null;const sLv=clamp(stats.level||s.level,1,18);
 // Jungle pet, fully evolved Mosstomper (League Wiki, Smite): a 75-330 shield that lasts until broken.
 {const J=s.jungle;if(J&&J.pet==='moss'&&J.stage===2)addShield('mosstomper',"Mosstomper's Courage",75+255*(sLv-1)/17,'all',0);}
 {const b=sumAt('barrierAt');if(b!==null)addShield('barrier','Barrier',100+360*(sLv-1)/17,'all',b,2.5);
  const h=sumAt('healAt');if(h!==null)hots.push({start:h,end:h+.01,rate:(80+238*(sLv-1)/17)/.01,summ:true});
  // Duel healing from your own damage (life steal, omnivamp, Conqueror, Grasp), worked out by the duel. Never revives.
  if(Array.isArray(s.duelHeals))for(const d of s.duelHeals)if(d&&d.amount>0&&Number.isFinite(d.time))hots.push({start:d.time,end:d.time+.01,rate:d.amount/.01,duel:true});
  const x=sumAt('exhaustAt');if(x!==null)drWins.push({start:x,end:x+3,pct:.35,types:'all',label:'Exhaust'});
  const CO=s.consumables&&typeof s.consumables==='object'?s.consumables:{};const coAt=k=>typeof CO[k]==='string'&&CO[k]!=='none'?(CO[k]==='start'?0:firstTime(CO[k])):null;
  const hp1=coAt('potionAt');if(hp1!==null)hots.push({start:hp1,end:hp1+15,rate:8,cons:true}); // Health Potion: 120 over 15 s
  const hp2=coAt('refillAt');if(hp2!==null)hots.push({start:hp2,end:hp2+12,rate:100/12,cons:true});} // Refillable Potion: 100 over 12 s
 let bone=RU.bonePlating?{state:'ready',until:0,left:0}:null,orbUsed=false,guardUsed=false,windUsed=false,runeHealed=0;const guardLog=[];
 const foe=(()=>{try{const st=threatStats(encounter(s).id),L=enemyLevel(s);if(!st||!Number.isFinite(st.hp))return null;const EI=enemyItemStats(s);return {maxHp:lv(st.hp,st.hpGrowth||0,L)+EI.hp,armor:lv(st.armor,st.armorGrowth||0,L)+(Number(s.enemyBonusArmor)||0)+EI.armor,mr:lv(st.mr,st.mrGrowth||0,L)+(Number(s.enemyBonusMr)||0)+EI.mr,bonusHp:(Number(s.enemyBonusHp)||0)+EI.hp};}catch(e){return null;}})();
 const activate=(act,time)=>{act.done=true;const tool=act.tool,c=ABILITIES.defenseContext(tool,stats,Math.max(0,hp),foe),lbl=tool.name+' ('+tool.key+')';
  for(const fx of tool.fx){
   if(fx.t==='shield')addShield('def_'+tool.key,lbl,dval(fx.amount,c),fx.types==='all'?'all':new Set([].concat(fx.types)),time,fx.dur,fx.decay);
   else if(fx.t==='dr')drWins.push({start:time,end:time+fx.dur,pct:Math.min(1,dval(fx.pct,c)),types:fx.types,label:lbl});
   else if(fx.t==='resist')resWins.push({start:time,end:time+fx.dur,armor:dval(fx.armor,c),mr:dval(fx.mr,c)});
   else if(fx.t==='heal'){const h=Math.max(0,Math.min(maxHp-hp,dval(fx.amount,c)));hp+=h;defHealed+=h;if(h>0)defLog.push(`${lbl} healed ${Math.round(h)}`);}
   else if(fx.t==='hot')hots.push({start:time,end:time+fx.dur,rate:dval(fx.amount,c)/fx.dur});
   else if(fx.t==='untargetable')untWins.push({start:time,end:time+fx.dur,label:lbl});
   else if(fx.t==='spellshield')defSpell={label:lbl,until:time+fx.dur};
   else if(fx.t==='floor')floorWins.push({start:time,end:time+fx.dur,amount:dval(fx.amount,c),label:lbl});
   else if(fx.t==='revive')defRevive={fx,tool,label:lbl};
   else if(fx.t==='grey'){const taken=dmgLog.filter(d=>d.time>=time-(fx.window||Infinity)).reduce((a,d)=>a+d.amount,0);const amt=Math.min(fx.cap?dval(fx.cap,c):Infinity,dval(fx.pct,c)*taken);
    if(fx.as==='heal'){const h=Math.max(0,Math.min(maxHp-hp,amt));hp+=h;defHealed+=h;if(h>0)defLog.push(`${lbl} healed ${Math.round(h)}`);}else addShield('def_'+tool.key,lbl,amt,'all',time,fx.dur||Infinity,!!fx.decay);}
   else if(fx.t==='flat')flats.push({amount:dval(fx.amount,c),types:fx.types,cap:fx.cap,label:lbl});
  }
  defLog.push(`${lbl} used at ${time.toFixed(2)} s`);};
 const healOverTime=time=>{for(const h of hots){const a=Math.max(h.start,lastHealT),b=Math.min(h.end,time);if(b>a){if(h.duel&&hp<=0)continue;const amt=Math.min(maxHp-hp,h.rate*(b-a));if(amt>0){hp+=amt;if(h.duel)duelHealed+=amt;else if(h.cons)consumableHealed+=amt;else if(h.summ)summonerHealed+=amt;else if(h.rune)runeHealed+=amt;else if(h.item)itemHealed+=amt;else defHealed+=amt;}}}lastHealT=Math.max(lastHealT,time);};
 for(const act of defActs)if(act.at<=0)activate(act,0);
 let reviveAt=null,revived=false;
 const guardian=has('guardian')&&itemShieldsEnabled;
 let total=0,shieldAbsorbed=0,magicAbsorbed=0,reduceAmount=0,delayedTotal=0,blockedBySpellShield=0;
 const events=[];
 events.push({id:'START',time:0,title:'Before the combo',before:hp,after:hp,damage:0,shield:shieldTotal(0),raw:0,detail:'Current HP and explicitly prepared shields.'});
 // Queue: ability events + delayed Death's Dance ticks.
 const queue=allEvents.map(e=>({...e,kind:'hit'}));
 const pushTick=(time,amount,label)=>{queue.push({id:'DD_'+queue.length,stateKey:'deathsdance',time,title:label,damageType:'true',raw:()=>amount,kind:'tick',ability:false,meditateEligible:false});queue.sort((a,b)=>a.time-b.time);};
 let priorRaw=0,priorAbilityHits=0,lastDealt=0,priorDealt=0;
 let armorReduction=0;
 for(let qi=0;qi<queue.length;qi++){
  const event=queue[qi];
  const {id,stateKey,time,title,damageType,hypothetical=false}=event;
  const before=hp;
  if(courageAt!==null&&!courageShieldAdded&&time>=courageAt){courageShieldAdded=true;addShield('courage','Courage (W)',[65,85,105,125,145][garenRank-1]+.18*stats.bonusHp,'all',courageAt,.75);}
  for(const act of defActs)if(!act.done&&time>=act.at)activate(act,act.at);
  if(hots.length)healOverTime(time);
  const base={id,stateKey,time,title,before:hp,damageType,hypothetical,kind:event.kind,approx:!!event.approx};
  // A hypothetical follow-up cannot hit a champion already at 0 HP.
  if(hypothetical&&hp<=0){
   events.push({...base,after:hp,damage:0,shield:shieldTotal(time),raw:event.raw(0,maxHp,{}),mitigated:0,blocked:0,skipped:true,meditate:false,triggered:false,
    detail:'Follow-up not applied: this build already fell earlier in the sequence.'});
   continue;
  }
  const ctx={...off,ap,level:off.level,priorRaw,priorAbilityHits,lastDealt,priorDealt,s,targetBonusHp:stats.bonusHp};
  const raw=event.raw(Math.max(0,hp),maxHp,ctx);
  // Untargetable / invulnerable windows and spell shields.
  const inStasis=zhonyaStart!==null&&time>=zhonyaStart&&time<=zhonyaStart+2.5;
  const inRevive=reviveAt!==null&&time>=reviveAt&&time<=reviveAt+4;
  const untWin=untWins.find(w=>time>=w.start&&time<=w.end);
  if(untWin&&!inStasis&&!inRevive){
   if(event.kind==='hit'&&!event.waited){
    queue.push({...event,id:event.id+'_HELD',title:event.title+' (held until you are targetable)',time:+(untWin.end+.05).toFixed(2),waited:true});queue.sort((a,b)=>a.time-b.time);
    events.push({...base,after:hp,damage:0,shield:shieldTotal(time),raw,mitigated:0,blocked:0,negated:'untargetable',detail:`${untWin.label}: you are untargetable, so the enemy holds this and casts it at ${(untWin.end+.05).toFixed(2)} s.`});
    continue;
   }
   events.push({...base,after:hp,damage:0,shield:shieldTotal(time),raw,mitigated:0,blocked:0,negated:'untargetable',detail:`${untWin.label}: ${Math.round(raw)} damage avoided.`});
   continue;
  }
  if(inStasis||inRevive){
   // Honest model: a player does not waste spells into stasis/untargetability. Ability hits are
   // held and land right after the window ends; only Death's Dance ticks keep their schedule.
   const windowEnd=inStasis?zhonyaStart+2.5:reviveAt+4;
   if(event.kind==='hit'&&!event.waited){
    queue.push({...event,id:event.id+'_HELD',title:event.title+' (held until you are targetable)',time:+(windowEnd+.05).toFixed(2),waited:true});queue.sort((a,b)=>a.time-b.time);
    events.push({...base,after:hp,damage:0,shield:shieldTotal(time),raw,mitigated:0,blocked:0,negated:inStasis?'stasis':'revive',
     detail:`${inStasis?stasisName:'Guardian Angel revive (untargetable)'}: the enemy holds this ability and casts it at ${(windowEnd+.05).toFixed(2)} s.`});
    continue;
   }
   events.push({...base,after:hp,damage:0,shield:shieldTotal(time),raw,mitigated:0,blocked:0,negated:inStasis?'stasis':'revive',
    detail:inStasis?`${stasisName}: ${Math.round(raw)} damage negated.`:`Guardian Angel revive (untargetable): ${Math.round(raw)} damage negated.`});
   continue;
  }
  if(event.kind==='hit'&&event.ability!==false&&!hypothetical&&defSpell&&time<=defSpell.until){
   const lbl=defSpell.label;defSpell=null;blockedBySpellShield+=raw;
   events.push({...base,after:hp,damage:0,shield:shieldTotal(time),raw,mitigated:0,blocked:0,negated:'spellshield',detail:`${lbl} blocked this ability (${Math.round(raw)} raw damage).`});
   continue;
  }
  if(event.kind==='hit'&&event.ability!==false&&!hypothetical&&spellShield){
   const blockedBy=ITEMS[spellShield].name;spellShield=null;blockedBySpellShield+=raw;
   events.push({...base,after:hp,damage:0,shield:shieldTotal(time),raw,mitigated:0,blocked:0,negated:'spellshield',
    detail:`${blockedBy} spell shield blocked this ability (${Math.round(raw)} raw damage).`});
   continue;
  }
  if(event.kind==='hit'&&!hypothetical&&damageType!=='true')priorRaw+=raw;
  if(event.kind==='hit'&&event.ability!==false)priorAbilityHits++;
  // Resistances after penetration.
  const resNow=resWins.filter(w=>time>=w.start&&time<=w.end),resA=resNow.reduce((a,w)=>a+w.armor,0),resM=resNow.reduce((a,w)=>a+w.mr,0);
  const foeMr=stats.mr+resM+(steadfast>=8?70:0);const effMr=QUESTS.magicPenetratedMR(foeT?Math.max(0,foeMr*(1-foeT.mrCutPct())-foeT.mrCutFlat(time)):foeMr,off.magicPenFlat,off.magicPenPct);
  const effArmor=armorAfterPen(stats.armor+resA,{reductionPct:foeT?1-(1-armorReduction)*(1-foeT.armorCut()):armorReduction,penPct:hypothetical?0:1-(1-(off.armorPenPct||0))*(1-(event.armorPenPct||0)),lethality:hypothetical?0:off.lethality});
  let rawIn=raw;const notes=[];
  for(const f of flats){if(event.kind==='hit'&&[].concat(f.types).includes(damageType)){const cut=Math.min(f.amount,f.cap*rawIn);rawIn-=cut;if(cut>0)notes.push(f.label+' −'+Math.round(cut)+' before resists');}}
  let mitigated=damageType==='true'?rawIn:damageType==='physical'?physical(rawIn,effArmor):magic(rawIn,effMr)*(1+off.magicAmp);
  if(foeT&&event.kind==='hit'){const m=foeT.amp(event,time,hp,maxHp,stats.bonusHp,allEvents.length?allEvents[0].time:0);if(m!==1){mitigated*=m;notes.push('Enemy items +'+Math.round((m-1)*100)+'%');}}
  if(event.dmgMult&&event.kind==='hit'){mitigated*=event.dmgMult;notes.push('Exhaust −'+Math.round((1-event.dmgMult)*100)+'%');}
  if(event.runeAmp&&event.kind==='hit'){const m=event.runeAmp(hp,maxHp);if(m!==1){mitigated*=m;notes.push('Enemy runes +'+Math.round((m-1)*100)+'%');}}
  if(plating&&event.basicAttack){mitigated*=1-plating;notes.push('Plating −10%');}
  if(has('i3082')&&event.basicAttack&&event.kind==='hit'){const cut=Math.min(15,.2*mitigated);mitigated-=cut;reduceAmount+=cut;notes.push("Warden's Mail −"+Math.round(cut));}
  const meditate=hero.id==='yi'&&s.meditate===String(stateKey||'').toUpperCase()&&event.meditateEligible!==false&&event.kind==='hit';
  if(meditate){const reduced=mitigated*.70;mitigated-=reduced;reduceAmount+=reduced;}
  // Courage reduces all incoming damage, true damage included, for 4 s.
  const courageActive=courageAt!==null&&time>=courageAt&&time<=courageAt+4;
  if(courageActive){const pct=[.25,.29,.33,.37,.41][garenRank-1];const reduced=mitigated*pct;mitigated-=reduced;reduceAmount+=reduced;notes.push('Courage −'+Math.round(pct*100)+'%');}
  for(const w of drWins){if(time>=w.start&&time<=w.end&&(w.types==='all'||(w.types==='basic'?!!event.basicAttack:[].concat(w.types).includes(damageType)))){const reduced=mitigated*w.pct;mitigated-=reduced;reduceAmount+=reduced;notes.push(w.label+' −'+Math.round(w.pct*100)+'%');}}
  if(bone&&bone.state==='active'&&event.kind==='hit'&&time<=bone.until&&bone.left>0){const cut=Math.min(byLevel(30,60,stats.level),mitigated);mitigated-=cut;reduceAmount+=cut;bone.left--;notes.push('Bone Plating −'+Math.round(cut));if(!bone.left)bone.state='used';}
  // Death's Dance: delay part of physical/magic damage as true damage over 3 seconds.
  let delayed=0;
  if(ignorePain&&event.kind==='hit'&&damageType!=='true'){delayed=mitigated*ignorePain;mitigated-=delayed;delayedTotal+=delayed;
   for(let k=1;k<=3;k++)pushTick(time+k,delayed/3,`Death's Dance delayed damage (${Math.round(delayed)} from ${id})`);}
  // Lifeline (one per build): checked against the damage this hit would deal before other shields.
  const magicHit=damageType==='magic';
  const L=lifeId!=='none'?ITEMS[lifeId].lifeline:null;
  const lifelineTrigger=itemShieldsEnabled&&event.kind==='hit'&&L&&!lifeline&&lifeAmount>0&&L.types.includes(damageType)&&hp-mitigated<.3*maxHp;
  if(lifelineTrigger){lifeline=true;addShield(lifeId,ITEMS[lifeId].name+' Lifeline',lifeAmount,L.types.length===3?'all':new Set(L.types),time,L.duration||3,!!L.decay);
   if(L.heal){const h=L.heal,amt=h.min+(h.max-h.min)*(clamp(s.level,1,18)-1)/17+(h.bonusArmor||0)*(stats.bonusArmor||0)+(h.bonusMr||0)*(stats.bonusMr||0);lastHealT=Math.max(lastHealT,0);hots.push({start:time,end:time+(L.duration||5),rate:amt/(L.duration||5),item:true});}}
  if(RU.nullifyingOrb&&!orbUsed&&itemShieldsEnabled&&event.kind==='hit'&&magicHit&&hp-mitigated<.3*maxHp){orbUsed=true;addShield('orb','Nullifying Orb',byLevel(35,110,stats.level)+.14*stats.bonusAd+.09*(stats.ap||0),new Set(['magic']),time,4);notes.push('Nullifying Orb shield');}
  if(RU.keystone==='guardian'&&!guardUsed&&event.kind==='hit'){const recent=guardLog.filter(g=>g.time>=time-2.5).reduce((a,g)=>a+g.amount,0);const lethal=hp-mitigated+shieldTotal(time)<=0;if(lethal||recent+mitigated>=byLevel(50,165,stats.level)){guardUsed=true;const amt=byLevel(40,150,stats.level)+.20*(stats.ap||0)+.06*stats.bonusHp;addShield('guardian','Guardian (rune)',amt,'all',lethal?time:time+.001,2);notes.push(lethal?'Guardian shield (lethal hit)':'Guardian shield ready for the next 2 s');}}
  // Absorb: type-specific shields first, then universal ones.
  let remaining=mitigated,blocked=0,magicBlocked=0;
  const order=shields.filter(sh=>sh.types!=='all').concat(shields.filter(sh=>sh.types==='all'));
  for(const sh of order){
   if(remaining<=0)break;
   if(sh.types!=='all'&&!sh.types.has(damageType))continue;
   if(damageType==='true'&&sh.types!=='all')continue;
   if(event.kind==='tick'&&sh.types!=='all')continue;
   const can=available(sh,time);if(can<=0)continue;
   const take=Math.min(can,remaining);sh.used+=take;remaining-=take;blocked+=take;if(sh.types!=='all')magicBlocked+=take;
  }
  shieldAbsorbed+=blocked;magicAbsorbed+=magicHit?magicBlocked:0;
  const damage=remaining;hp-=damage;total+=damage;if(damage>0)dmgLog.push({time,amount:damage});
  if(event.kind==='hit')guardLog.push({time,amount:mitigated});
  if(bone&&bone.state==='ready'&&event.kind==='hit'&&mitigated>0){bone.state='active';bone.until=time+1.5;bone.left=3;}
  if(RU.secondWind&&!windUsed&&event.kind==='hit'&&damage>0&&hp>0){windUsed=true;hots.push({start:time,end:time+10,rate:.04*(maxHp-hp)/10,rune:true});}
  lastDealt=mitigated+delayed;priorDealt+=lastDealt;
  // After-damage reactions.
  if(event.kind==='hit'&&magicHit&&steadfast<8&&has('force'))steadfast++;
  if(bootShield&&!bootShieldUsed&&event.kind==='hit'&&bootShield.types.includes(damageType)&&!hypothetical){
   bootShieldUsed=true;const amt=byLevel(bootShield.min,bootShield.max,stats.level)+bootShield.bonusHp*stats.bonusHp;
   addShield('boots',bootDef.upgrade,amt,new Set(bootShield.types),time+.001,bootShield.duration);notes.push(bootDef.upgrade+' shield ready for later hits');}
  if(event.appliesArmorReduction)armorReduction=Math.max(armorReduction,event.appliesArmorReduction);
  if(foeT&&event.kind==='hit'){const r=foeT.after(event,mitigated,time,hp,maxHp);
   if(r.extra.length){for(const x of r.extra)queue.push({...x,kind:'hit'});const rest=queue.splice(qi+1).sort((a,b)=>a.time-b.time);queue.push(...rest);}
   if(r.execute&&hp>0){notes.push('The Collector executed you below 5% health');hp=0;}}
  for(const w of floorWins){if(time>=w.start&&time<=w.end&&hp<w.amount&&before>=w.amount-1e-9){const saved=w.amount-hp;hp=w.amount;reduceAmount+=saved;defBlocked+=saved;notes.push(w.label+' kept you at '+Math.round(w.amount)+' HP');}}
  let revivedNow=false;
  if(hp<=0&&defRevive&&!defReviveUsed){defReviveUsed=true;const fx=defRevive.fx,c=ABILITIES.defenseContext(defRevive.tool,stats,0,foe);hp=Math.min(maxHp,dval(fx.hp,c));
   if(fx.hold){const hd=dval(fx.hold,c);untWins.push({start:time+.001,end:time+hd,label:defRevive.label})};
   if(fx.armor||fx.mr)resWins.push({start:time,end:time+(fx.resistDur||dval(fx.hold||0,c)||6),armor:dval(fx.armor||0,c),mr:dval(fx.mr||0,c)});
   notes.push(defRevive.label+' revived you at '+Math.round(hp)+' HP');}
  if(hp<=0&&guardian&&!revived){revived=true;revivedNow=true;reviveAt=time+.001;hp=.5*stats.baseHp;}
  const typeName=damageType;
  events.push({...base,after:hp,damage,shield:shieldTotal(time),raw,mitigated:mitigated+delayed,blocked,delayed,triggered:lifelineTrigger&&blocked>0,meditate,revived:revivedNow,
   detail:`${Math.round(raw)} raw ${typeName} → ${Math.round(mitigated+delayed)} after ${damageType==='true'?'true-damage rules':damageType==='physical'?'armor':'MR'}${meditate?' and Meditate':''}${notes.length?' ('+notes.join(', ')+')':''}${delayed?` → ${Math.round(delayed)} delayed by Death's Dance`:''}${blocked?` → ${Math.round(blocked)} shield absorbed`:''}.${revivedNow?' Guardian Angel revives you with 50% base health after 4 s.':''}`});
 }
 const hits=events.length-1;
 const dead=hp<=0;
 return {stats,item,hp,maxHp,startHp,remaining:Math.max(0,hp),dead,overkill:Math.max(0,-hp),events,total,absorbed:shieldAbsorbed,magicAbsorbed,mitigated:reduceAmount,hits,
  delayed:delayedTotal,spellShieldBlocked:blockedBySpellShield,revived,offense:off,kitHealed:defHealed,itemHealed,duelHealed,runeHealed,summonerHealed,consumableHealed,runes:RU,kitLog:defLog,kitTools:defTools.map(t=>t.key),
  endTime:events.length?events[events.length-1].time:0};
}
/* ---------------- Outgoing estimate ---------------- */
function autoSample(s,id){
 const model=getSupport(s);if(!model.ready)throw new Error('Attack estimate unavailable: '+model.reason);
 const stats=effectiveStats(s,id),enemy=encounter(s);
 const enemyQuest=QUESTS.status(s,'enemy');
 const level=enemyLevel(s);
 const t=threatStats(enemy.id);
 const EI=enemyItemStats(s);
 const targetArmor=lv(t.armor,t.armorGrowth,level)+(enemyQuest.bonuses.armor||0)+EI.armor;
 const targetMR=lv(t.mr,t.mrGrowth,level)+(enemyQuest.bonuses.mr||0)+EI.mr;
 const isYi=stats.champion.id==='yi';
 if(!PLAYERS[stats.champion.id]&&(!stats.adGrowthKnown||!stats.asGrowthKnown))
  return {damage:0,hitCount:0,perHit:0,approximate:true,available:false,reason:`${stats.champion.name}'s AD or attack-speed growth is not verified in this bundle, so no attack estimate is shown.`};
 const ultSpeed=s.level>=16?.65:s.level>=11?.45:s.level>=6?.25:0;
 const speed=Math.min(2.5,stats.as+(isYi&&s.ult?stats.champion.as*ultSpeed:0)); // attack speed cap 2.5
 const count=Math.max(0,s.window)*speed;
 const eRank=[2,8,10,12,13].filter(l=>s.level>=l).length;
 const eTrue=(isYi&&s.e&&eRank>0?[20,25,30,35,40][eRank-1]+.35*stats.bonusAd:0);
 const outgoingMagicMR=QUESTS.magicPenetratedMR(targetMR,stats.magicPenFlat,1-(1-stats.magicPenPct));
 const outArmor=armorAfterPen(targetArmor,{penPct:stats.armorPenPct,lethality:stats.lethality});
 const critAvg=1+(stats.crit/100)*.75; // average crit multiplier, 175% crit damage
 const per=physical(stats.ad*critAvg+(stats.onHitPhysical||0),outArmor)+magic(stats.onHit,outgoingMagicMR)+eTrue;
 return {damage:per*count,hitCount:count,perHit:per,approximate:true,available:true,averageCrit:stats.crit>0};
}
/* ---------------- Breakpoints & thresholds ---------------- */
function breakpointFor(s,id,kind='mr'){
 const opt=kind==='armor'?'extraArmor':kind==='hp'?'extraHP':'extraMR';
 const initial=simulate(s,id);if(!initial.dead)return {needed:0,reachable:true,kind};
 const simulated=extra=>simulate(s,id,{[opt]:extra});
 let lo=0,hi=64;
 while(simulated(hi).dead&&hi<1e15)hi*=2;
 if(simulated(hi).dead)return {needed:null,reachable:false,kind};
 for(let i=0;i<65;i++){const mid=(lo+hi)/2;if(mid===lo||mid===hi)break;if(simulated(mid).dead)lo=mid;else hi=mid;}
 // Lifeline/spell-shield effects can create non-monotonic pockets: scan whole points for the FIRST safe value.
 if(hi<=10000&&INVENTORY.installed(s,id,ITEMS).some(key=>ITEMS[key]&&(ITEMS[key].limit==='Lifeline'||key==='force'))){
  for(let extra=1;extra<=Math.ceil(hi);extra++){if(!simulated(extra).dead)return {needed:extra,reachable:true,kind};}
 }
 let needed=Math.ceil(hi);
 while(simulated(needed).dead)needed++;
 return {needed,reachable:true,kind};
}
function breakpoint(s,id){const r=breakpointFor(s,id,'mr');return {needed:r.needed,reachable:r.reachable};}
// Which resistance actually matters against this threat's selected hits.
function damageProfile(sim){
 const by={magic:0,physical:0,true:0};
 for(const ev of sim.events){if(ev.id==='START'||ev.negated)continue;by[ev.damageType||'magic']+=ev.raw||0;}
 const total=by.magic+by.physical+by.true;
 return {...by,total,dominant:by.physical>by.magic?'physical':'magic'};
}
// Lowest starting HP% (whole percent, 5–100) from which this build survives the sequence.
function survivalThreshold(s,id){
 if(simulate({...s,hpPct:100},id).dead)return {pct:null,reachable:false};
 let lowest=100;
 for(let p=99;p>=5;p--){if(simulate({...s,hpPct:p},id).dead)break;lowest=p;}
 return {pct:lowest,reachable:true};
}
function evaluate(s){const current=simulate(s,s.base),test=simulate(s,s.test), baseAuto=autoSample(s,s.base),testAuto=autoSample(s,s.test), bp=breakpoint(s,s.base);
 return {current,test,baseAuto,testAuto,bp,deltaHp:test.hp-current.hp,deltaDamage:testAuto.damage-baseAuto.damage,deltaGold:((ITEMS[s.test]||ITEMS.none).cost-(ITEMS[s.base]||ITEMS.none).cost)};
}
// Items that would be legal in the decision slot given the shared inventory.
function legalAlternatives(s){
 const shared=INVENTORY.normalized(s,ITEMS).shared.filter(x=>x!=='none');
 return Object.keys(ITEMS).filter(id=>id!=='none'&&!shared.some(o=>INVENTORY.conflicts(id,o,ITEMS)));
}
// Why a candidate differs from your current item, in plain words (largest effect first).
function explainCandidate(s,id,sim,cur){
 const reasons=[];
 const d=(k)=>sim.stats[k]-cur.stats[k];
 if(sim.spellShieldBlocked>0)reasons.push({w:sim.spellShieldBlocked,text:`Spell shield blocks ${Math.round(sim.spellShieldBlocked)} raw damage`});
 if(sim.revived)reasons.push({w:1e6,text:'Guardian Angel revives you'});
 if(sim.events.some(e=>e.negated==='stasis'))reasons.push({w:50,text:"Zhonya's stasis buys 2.5 s (held spells still land after)"});
 if(sim.absorbed-cur.absorbed>1)reasons.push({w:sim.absorbed-cur.absorbed,text:`Shields absorb ${Math.round(sim.absorbed)} damage`});
 if(sim.delayed>1)reasons.push({w:sim.delayed*.5,text:`Death's Dance delays ${Math.round(sim.delayed)} damage`});
 const prof=damageProfile(cur);
 if(Math.abs(d('mr'))>=1&&prof.magic>0)reasons.push({w:Math.abs(d('mr'))*prof.magic/100,text:`${d('mr')>0?'+':''}${Math.round(d('mr'))} MR`});
 if(Math.abs(d('armor'))>=1&&prof.physical>0)reasons.push({w:Math.abs(d('armor'))*prof.physical/100,text:`${d('armor')>0?'+':''}${Math.round(d('armor'))} armor`});
 if(Math.abs(d('maxHp'))>=1)reasons.push({w:Math.abs(d('maxHp')),text:`${d('maxHp')>0?'+':''}${Math.round(d('maxHp'))} HP`});
 const good=reasons.filter(r=>!/^-/.test(r.text)).sort((a,b)=>b.w-a.w);
 const bad=reasons.filter(r=>/^-/.test(r.text)).sort((a,b)=>b.w-a.w);
 const out=[...good.slice(0,2),...bad.slice(0,good.length?1:2)].map(r=>r.text);
 if(!out.length)out.push(`Little effect on this combo (${sim.hp-cur.hp>=0?'+':''}${Math.round(sim.hp-cur.hp)} HP)`);
 return out;
}
function suggestions(s){const cur=simulate(s,s.base),curAuto=autoSample(s,s.base).damage;const legal=new Set(legalAlternatives(s));
 return Object.keys(ITEMS).filter(id=>id!==s.base&&id!=='none'&&legal.has(id)).map(id=>{
  const sim=simulate(s,id),out=autoSample(s,id),delta=sim.hp-cur.hp,off=out.damage-curAuto;
  return {id,sim,deltaHp:delta,deltaDamage:off,cost:ITEMS[id].cost,flips:cur.dead&&!sim.dead,why:explainCandidate(s,id,sim,cur),model:ITEMS[id].model};
 }).sort((a,b)=>(a.sim.dead-b.sim.dead)||(b.deltaHp-a.deltaHp));}
/* Discovery: look for a non-obvious answer, e.g. a cheaper item that also saves you, or a
 * survival that depends entirely on a conditional effect. Returns plain-language findings. */
function discoveries(s){
 if(!getSupport(s).ready)return [];
 const list=suggestions(s),cur=simulate(s,s.base),out=[];
 const savers=list.filter(x=>!x.sim.dead);
 if(cur.dead&&savers.length){
  const cheapest=[...savers].sort((a,b)=>a.cost-b.cost)[0];
  out.push({kind:'cheapest-save',id:cheapest.id,text:`Cheapest modeled item that survives: ${ITEMS[cheapest.id].name} (${cheapest.cost} g).`});
  const conditional=savers.filter(x=>{const n=simulate(s,x.id,{itemShields:false});return n.dead;});
  if(conditional.length)out.push({kind:'conditional',id:conditional[0].id,text:`${conditional.map(x=>ITEMS[x.id].name).slice(0,3).join(', ')} only survive while their shield/active is ready.`});
 }
 if(cur.dead&&!savers.length)out.push({kind:'none',text:'No single modeled item saves this exact sequence. Try a different starting HP, a missed ability, or a full build.'});
 if(!cur.dead){const loses=list.filter(x=>x.sim.dead);if(loses.length)out.push({kind:'risk',text:`${loses.length} of ${list.length} legal alternatives would NOT survive this combo.`});}
 return out;
}
// Sample only enemy AP (or bonus AD for AD threats); everything else stays fixed.
// Preserve all outcome bands, including non-monotonic shield-trigger outcomes.
function exploreThreatAP(s,step=5){
 const stride=clamp(Math.round(step),1,50);
 const adThreat=(encounter(s).scales||['ap'])[0]==='bonusAd';
 const key=adThreat?'enemyBonusAd':'ap';
 const now=apValue(s[key]);
 const maxAP=adThreat?(now<=400?500:Math.ceil(now*1.5/50)*50):(now<=1000?1200:Math.ceil(Math.max(now*1.2,now+200)/200)*200);
 // Adaptive density keeps exploration responsive at arbitrarily high stacking AP.
 const sampleStep=Math.max(stride,Math.ceil(maxAP/(450*stride))*stride);
 const bands=[];
 const lastIndex=Math.ceil(maxAP/sampleStep);
 for(let i=0;i<=lastIndex;i++){
  const ap=i===lastIndex?maxAP:i*sampleStep;
  const snapshot={...s,[key]:ap},current=simulate(snapshot,s.base),test=simulate(snapshot,s.test);
  const kind=current.dead?(test.dead?'bothFall':'onlyTest'):(test.dead?'onlyBase':'bothSurvive');
  const prev=bands[bands.length-1];
  if(prev&&prev.kind===kind)prev.to=ap;
  else bands.push({kind,from:ap,to:ap});
 }
 const current=simulate(s,s.base),test=simulate(s,s.test);
 const nowKind=current.dead?(test.dead?'bothFall':'onlyTest'):(test.dead?'onlyBase':'bothSurvive');
 return {maxAP,step:sampleStep,bands,now:nowKind,key,onlyTest:bands.filter(b=>b.kind==='onlyTest'),onlyBase:bands.filter(b=>b.kind==='onlyBase')};
}
// Evidence-focused decision summary. All comparisons replay the SAME scenario.
function explainDecision(s){
 const a=evaluate(s),base=a.current,test=a.test;
 const eventPairs=base.events.filter(ev=>ev.id!=='START').map(ev=>{
  const alt=test.events.find(x=>x.id===ev.id)||{raw:0,mitigated:0,blocked:0,damage:0,after:test.hp};
  return {id:ev.id,stateKey:ev.stateKey,name:ev.title,
    current:{raw:ev.raw,afterResistance:ev.mitigated||0,shieldBlocked:ev.blocked||0,hpLost:ev.damage,hpAfter:ev.after,negated:ev.negated||null},
    alternative:{raw:alt.raw,afterResistance:alt.mitigated||0,shieldBlocked:alt.blocked||0,hpLost:alt.damage,hpAfter:alt.after,negated:alt.negated||null},
    savedOnHit:ev.damage-alt.damage};
 });
 for(const ev of test.events){if(ev.id!=='START'&&!base.events.some(x=>x.id===ev.id))eventPairs.push({id:ev.id,stateKey:ev.stateKey,name:ev.title,current:{raw:0,afterResistance:0,shieldBlocked:0,hpLost:0,hpAfter:base.hp},alternative:{raw:ev.raw,afterResistance:ev.mitigated||0,shieldBlocked:ev.blocked||0,hpLost:ev.damage,hpAfter:ev.after,negated:ev.negated||null},savedOnHit:-ev.damage});}
 const startHpChange=test.startHp-base.startHp;
 const avoidedDamage=eventPairs.reduce((sum,e)=>sum+e.savedOnHit,0);
 const shieldBenefit={};
 for(const [name,itemId,sim] of [['current',s.base,base],['alternative',s.test,test]]){
  const equipped=INVENTORY.installed(s,itemId,ITEMS);
  const life=lifelineItem(equipped);
  const shieldType=equipped.includes('kaenic')?'Prepared Kaenic shield':life!=='none'?'Lifeline shield':equipped.some(x=>ITEMS[x]&&ITEMS[x].limit==='Annul')?'Spell shield':equipped.includes('zhonya')?"Zhonya's stasis":equipped.includes('guardian')?'Guardian Angel revive':null;
  if(shieldType){
   const noShield=simulate(s,itemId,{itemShields:false});
   const absorbed=sim.magicAbsorbed+(life!=='none'&&ITEMS[life].lifeline.types.length===3?sim.absorbed-sim.magicAbsorbed:0)+sim.spellShieldBlocked;
   shieldBenefit[name]={type:shieldType,absorbed,active:absorbed>0||sim.revived||sim.events.some(e=>e.negated),
     withoutShieldHp:noShield.hp,withoutShieldDead:noShield.dead,withShieldHp:sim.hp,
     preventsDeath:!sim.dead&&noShield.dead,netHpChange:sim.hp-noShield.hp};
  }else shieldBenefit[name]=null;
 }
 const critical=eventPairs.length?[...eventPairs].sort((x,y)=>Math.abs(y.savedOnHit)-Math.abs(x.savedOnHit))[0]:null;
 const enemy=encounter(s);
 const slotKeys=(enemy.slots||['q','w','r']).filter(k=>k!=='pSpell');
 const missedSpells=eventPairs.filter((ev,i,all)=>slotKeys.includes(ev.stateKey)&&all.findIndex(x=>x.stateKey===ev.stateKey)===i).map(ev=>{
  const key=ev.stateKey,scenario={...s,[key]:false};
  const b=simulate(scenario,s.base),t=simulate(scenario,s.test);
  const label=(enemy.spellKeys&&enemy.spellKeys[key])||ev.id;
  return {id:label,stateKey:key,name:ev.name,currentHp:b.hp,alternativeHp:t.hp,currentSurvives:!b.dead,alternativeSurvives:!t.dead};
 });
 const noChange=Math.abs(a.deltaHp)<1e-8;
 const resultType=base.dead?(test.dead?'neither-survives':'alternative-saves'):(test.dead?'alternative-loses':'both-survive');
 return {resultType,comparedSameItem:s.base===s.test,noChange,
  currentName:ITEMS[s.base].name,alternativeName:ITEMS[s.test].name,
  currentHp:base.hp,alternativeHp:test.hp,currentDead:base.dead,alternativeDead:test.dead,
  startHpChange,avoidedDamage,netHpChange:a.deltaHp,
  spellEvents:eventPairs,criticalSpell:critical,shieldBenefit,missedSpells,
  estimatedAutoDamageChange:a.deltaDamage,itemGoldDifference:a.deltaGold,
  thresholds:{current:survivalThreshold(s,s.base),alternative:survivalThreshold(s,s.test)},
  scope:`Deterministic selected events against ${enemy.name}; modeled item effects only. Autos are an illustrative 4-second sample.`,};
}
const API={QUESTS,ABILITIES,SEQUENCE,INVENTORY,ITEMS,ITEM_DATA,STATS,PATCH,ROSTER,ROSTER_LIST:rosterAPI.CHAMPIONS,PLAYERS,player,threatStats,ENCOUNTERS,encounter,enemyOffense,enemyLevel,gearList,itemModel,enemyItems,enemyItemStats,ENEMY_SLOTS,apValue,DEFAULT,SOURCES,clamp,lv,magic,physical,armorAfterPen,effectiveStats,runesOf,lifelineAmount,
 simulate,evaluate,suggestions,discoveries,legalAlternatives,breakpoint,breakpointFor,survivalThreshold,damageProfile,autoSample,exploreThreatAP,explainDecision,importRiotData,getRiotStatus,getSupport,CHAMPION_URL:rosterAPI.CHAMPION_URL,DD_PATCH:rosterAPI.PATCH,versionNumber};
root.LabEngine=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
