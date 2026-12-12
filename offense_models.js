/* League Build Lab — outgoing-hit inspector, patch 26.24.
   Independent of incoming survival simulation and not a combo / DPS predictor.
   Master Yi (basic attack, Alpha Strike primary hit) and Garen (basic attack, Q, R) have ability
   models; every other champion gets one basic attack only, and only when its AD growth is
   verified. Targets are any modeled threat, using bundled patch 26.24 base stats. */
(function(root){
'use strict';
const E=root.LabEngine||(typeof require==='function'?require('./engine.js'):null);
if(!E)throw new Error('Load engine.js before offense_models.js');
// Same enemy armor/MR inputs as the existing 4-second auto sample. Health is
// the target's unmodified champion health with no item/shield additions.
const TARGETS=new Proxy({},{get:(t,id)=>E.ENCOUNTERS[id]?E.threatStats(id):undefined,has:(t,id)=>!!E.ENCOUNTERS[id],ownKeys:()=>Object.keys(E.ENCOUNTERS),getOwnPropertyDescriptor:(t,id)=>E.ENCOUNTERS[id]?{enumerable:true,configurable:true,value:E.threatStats(id)}:undefined});
function enemyStats(s){
 const target=TARGETS[s.opponent||'veigar'];
 if(!target)return null;
 const quest=E.QUESTS.status(s,'enemy');
 const lvl=E.clamp(s.veigarLevel||s.level||11,1,quest.maxLevel);
 const mr=E.lv(target.mr,target.mrGrowth,lvl)+(quest.bonuses.mr||0);
 const playerBoot=E.QUESTS.status(s,'player').bonuses;
 const armor=E.lv(target.armor,target.armorGrowth,lvl)+(quest.bonuses.armor||0);
 return {level:lvl,name:E.encounter(s).name,maxHp:E.lv(target.hp,target.hpGrowth,lvl),armor,mr,
  magicMR:E.QUESTS.magicPenetratedMR(mr,playerBoot.flatMagicPen||0,playerBoot.percentMagicPen||0),
  physicalArmor:armor};
}
function healthPct(s){const v=Number(s.enemyHpPct);return Number.isFinite(v)?E.clamp(v,1,100):100;}
function rankQ(level){return Math.min(5,Math.ceil(E.clamp(level,1,18)/2));} // Q-first illustrative rank plan
function rankR(level){return level>=16?3:level>=11?2:level>=6?1:0;}
function wujuHit(s,st){
 const rank=[2,8,10,12,13].filter(l=>Number(s.level)>=l).length;
 return s.e&&rank>0?[20,25,30,35,40][rank-1]+.35*st.bonusAd:0;
}
function part(label,type,raw,target,description=''){
 const adjusted=type==='true'?raw:type==='magic'?E.magic(raw,target.magicMR??target.mr):E.magic(raw,target.armor);
 return {label,type,raw,damage:adjusted,description};
}
function action(id,label,parts,note){return {id,label,parts,total:parts.reduce((sum,p)=>sum+p.damage,0),note};}
// These previews do not consume enemy HP, and actions do not chain into a combo.
function inspect(s,itemId){
 const hero=E.player(s).id,target=enemyStats(s),focused=hero==='yi'||hero==='garen';
 if(!target||!E.getSupport(s).ready)return {ready:false,reason:'Outgoing preview needs a modeled threat as the target.'};
 const champ=E.player(s);
 if(!focused&&(champ.adGrowth===null||champ.adGrowth===undefined))return {ready:false,reason:`${champ.name}'s AD growth is not verified in this bundle, so even a basic attack estimate is not shown.`};
 if(!focused){
  const st0=E.simulate(s,itemId).stats,onhit0=st0.onHit||0;
  const physArmor=E.armorAfterPen(target.armor,{penPct:st0.armorPenPct,lethality:st0.lethality});
  const parts=[{label:'Basic attack (AD)',type:'physical',raw:st0.ad,damage:E.magic(st0.ad,physArmor),description:''}];
  if(st0.onHitPhysical)parts.push({label:'Recurve Bow on-hit',type:'physical',raw:st0.onHitPhysical,damage:E.magic(st0.onHitPhysical,physArmor),description:''});
  if(onhit0)parts.push({label:"Wit's End on-hit",type:'magic',raw:onhit0,damage:E.magic(onhit0,E.QUESTS.magicPenetratedMR(target.mr,st0.magicPenFlat,st0.magicPenPct)),description:''});
  return {ready:true,player:champ.name,item:E.ITEMS[itemId].name,target,enemyHpPct:healthPct(s),rankAssumption:`${champ.name}'s abilities are not modeled; only one basic attack is shown.`,
   actions:[action('auto','One basic attack',parts,'One ordinary hit; no crits, abilities, or item procs beyond the listed on-hit effects.')],scope:'One basic attack only. Not a combo or kill prediction.'};
 }
 const st=E.simulate(s,itemId).stats,level=Number(s.level),q=rankQ(level),r=rankR(level),pct=healthPct(s);
 const details=[];
 const make=(id,label,parts,note)=>details.push(action(id,label,parts,note));
 const onhit=st.onHit||0;
 const standard=[part('Basic attack (AD)','physical',st.ad,target),...(onhit?[part("Wit's End on-hit",'magic',onhit,target)]:[])];
 if(hero==='yi'){
  const e=wujuHit(s,st);
  if(e)standard.push(part('Wuju Style E on-hit','true',e,target));
  make('auto','One basic attack',standard,'One ordinary hit; no Double Strike, crits, attack animation, or proc chains.');
  const qparts=[part(`Alpha Strike rank ${q} · first target mark`,'physical',20*q+.60*st.ad,target)]; // 26.23: 70% → 60% AD
  if(onhit)qparts.push(part("Wit's End at 75% on-hit",'magic',.75*onhit,target));
  if(e)qparts.push(part('Wuju Style at 75% on-hit','true',.75*e,target));
  make('q',`Q · Alpha Strike (primary hit)`,qparts,'One primary Q mark only. No extra bounces, repeated-target marks, critical hits, or enemy-specific avoidance. Illustrative Q-first rank plan.');
 }else{
  make('auto','One basic attack',standard,'One ordinary hit; no crits, attack animations or item-effect chains.');
  make('q','Q · Decisive Strike (empowered auto)',[
   part('Empowered basic attack (AD)','physical',st.ad,target),
   part(`Q rank ${q} bonus physical`,'physical',30*q+.50*st.ad,target),
   ...(onhit?[part("Wit's End on-hit",'magic',onhit,target)]:[])
  ],'Q includes the basic attack and bonus damage once. Silence, attack reset, crit, and movement effects are excluded. Illustrative Q-first rank plan.');
  if(r){
   const raw=[125,200,275][r-1]+[.25,.30,.35][r-1]*target.maxHp*(1-pct/100);
   make('r',`R · Demacian Justice (rank ${r})`,[
    part('True damage from target missing HP','true',raw,target)
   ],`Enemy starts at ${pct}% of unmodified champion max HP. This is a separate R hit, not damage after Q. Spell shields and other defenses excluded.`);
  }
 }
 return {ready:true,player:E.player(s).name,item:E.ITEMS[itemId].name,target,enemyHpPct:pct,
   rankAssumption:'Basic Q assumed prioritized, using the highest legal rank for your level. Garen R is learned at 6/11/16.',
   actions:details,scope:'Individual hits, not a 4-second rotation or kill prediction. Target uses level-based armor/MR/HP with only selected quest-boot base stats; other enemy items, runes, shields and passives are excluded.'};
}
function compare(s){
 const current=inspect(s,s.base),alternative=inspect(s,s.test);
 if(!current.ready||!alternative.ready)return {ready:false,reason:current.reason||alternative.reason};
 return {ready:true,current,alternative,rows:current.actions.map(cur=>{
  const alt=alternative.actions.find(x=>x.id===cur.id);
  return {id:cur.id,label:cur.label,current:cur,alternative:alt,change:alt.total-cur.total};
 })};
}
const API={TARGETS,enemyStats,rankQ,rankR,inspect,compare};
root.LabOffense=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
