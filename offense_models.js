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
 const EI=E.enemyItemStats(s);
 const mr=E.lv(target.mr,target.mrGrowth,lvl)+(quest.bonuses.mr||0)+EI.mr;
 const playerBoot=E.QUESTS.status(s,'player').bonuses;
 const armor=E.lv(target.armor,target.armorGrowth,lvl)+(quest.bonuses.armor||0)+EI.armor;
 return {level:lvl,name:E.encounter(s).name,maxHp:E.lv(target.hp,target.hpGrowth,lvl)+EI.hp,itemHp:EI.hp,armor,mr,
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
/* ---------------- Your full combo (every champion) ----------------
 * Uses the SAME patch-verified ability formulas that the incoming side uses for that champion,
 * cast by you with your build's AP and AD, at your level, with the default skill order.
 * Mitigated by the target's level-based armor / MR after your penetration, applied in order so
 * missing-health effects see the target's lower health. Your on-hit item damage is added to
 * basic-attack hits. Not included: keystone and other rune damage, item actives and spell procs
 * (Luden's, Sheen and similar), crits, the target's items, shields, healing and dodging. */
const AB=root.LabAbilities||(typeof require==='function'?require('./ability_models.js'):null);
function combo(s,itemId){
 const hero=E.player(s),model=AB&&AB.get(hero.id),target=enemyStats(s);
 if(!model)return {ready:false,reason:`${hero.name}'s abilities are not modeled, so no combo damage is shown.`};
 if(!target)return {ready:false,reason:'Combo damage needs a modeled opponent as the target.'};
 const st=E.simulate(s,itemId).stats,level=E.clamp(Number(st.level)||Number(s.level)||1,1,18);
 if(!st.adGrowthKnown)return {ready:false,reason:`${hero.name}'s AD growth is not verified in this bundle, so no combo damage is shown.`};
 const sp={level,modelOptions:{},...AB.autoRanks(hero.id,level)};
 for(const sl of model.slots||[])sp[sl]=sl!=='pSpell'||!!model.pDefault;
 const ap=st.ap||0;
 const ctx0={level,ap,baseAd:st.baseAd,bonusAd:st.bonusAd,totalAd:st.ad,lethality:st.lethality||0,armorPenPct:st.armorPenPct||0,magicPenFlat:st.magicPenFlat||0,magicPenPct:st.magicPenPct||0,magicAmp:0,targetBonusHp:0,casterBonusHp:st.bonusHp||0,casterArmor:st.armor||0,casterMr:st.mr||0};
 const base=AB.getEvents(model,sp,ap,ctx0);
 // Jungle Smite (League Wiki): once your pet has evolved, Smite can hit champions for 80-160 true damage.
 // A fully evolved Scorchclaw also burns the target for 4% of their maximum health as true damage.
 {const J=s.jungle||{};const first=base.length?base[0].time:0;
  if(J.pet&&J.pet!=='none'&&J.stage>=1&&J.smite!==false)base.unshift({id:'SMITE',stateKey:'q',time:Math.max(0,first-.05),title:'Smite',damageType:'true',raw:()=>80+80*(level-1)/17,ability:false});
  if(J.pet==='scorch'&&J.stage===2&&base.length){const t=base[0].time+.02;base.push({id:'SCORCH',stateKey:'q',time:t+2,title:"Scorchclaw's Slash burn (4 s)",damageType:'true',raw:(hp,maxHp)=>.04*maxHp,ability:false});base.sort((a,b)=>a.time-b.time);}}
 // Your items' damage passives and actives (same rules as the enemy's items against you).
 const IP=root.LabItemPassives||(typeof require==='function'?require('./item_passives.js'):null);
 const ownIds=IP?IP.idsFor(E.INVENTORY.installed(s,itemId,E.ITEMS),E.ITEMS):new Set();
 const caster={ap,baseAd:st.baseAd,bonusAd:st.bonusAd,totalAd:st.ad,level,maxHp:st.maxHp,bonusHp:st.bonusHp,melee:hero.melee!==false,lethality:st.lethality||0,crit:st.crit||0};
 const queue=[...base,...(IP?IP.procEvents(ownIds,caster,base):[])].sort((a,b)=>a.time-b.time);
 const T=IP?IP.tracker(ownIds,caster):null;
 // The enemy's item defenses: spell shields, Lifeline shields, Kaenic, Warden's Mail, Jak'Sho, Guardian Angel.
 const EI=E.enemyItemStats(s),foe=E.threatStats(E.encounter(s).id)||{};
 const D=IP&&IP.defender?IP.defender(E.enemyItems(s),{level:target.level,maxHp:target.maxHp,bonusHp:EI.hp,bonusAd:EI.ad,mana:EI.mana,melee:foe.melee!==false},E.ITEMS,E.lifelineAmount):null;
 const ownAbyssal=E.INVENTORY.installed(s,itemId,E.ITEMS).includes('abyssal');
 const startPct=healthPct(s),maxHp=target.maxHp;let hp=maxHp*startPct/100;const startHp=hp;
 const t0=queue.length?queue[0].time:0;
 let priorRaw=0,priorAbilityHits=0,lastDealt=0,priorDealt=0,approx=false,executed=false,revivedHp=0;const hits=[];
 for(let qi=0;qi<queue.length;qi++){
  const ev=queue[qi];if(hp<=0)break;
  const ctx={...ctx0,priorRaw,priorAbilityHits,lastDealt,priorDealt,s:sp};
  let raw=Number(ev.raw(Math.max(0,hp),maxHp,ctx))||0;if(!(raw>0))raw=0;
  const rm=D?D.resistMult(ev.time,t0):1;
  if(D&&D.blocks(ev)){hits.push({id:ev.id,title:ev.title+' (blocked by their spell shield)',time:ev.time,type:ev.damageType||'magic',raw:0,damage:0,extras:[],approx:false,item:false});if(ev.ability!==false)priorAbilityHits++;continue;}
  const armor=E.armorAfterPen(target.armor+EI.armor*(rm-1),{reductionPct:T?T.armorCut():0,penPct:1-(1-(st.armorPenPct||0))*(1-(ev.armorPenPct||0)),lethality:st.lethality||0});
  const mrNow=Math.max(0,(target.mr+EI.mr*(rm-1))*(1-(T?T.mrCutPct():0))-(T?T.mrCutFlat(ev.time):0));
  const magicMR=E.QUESTS.magicPenetratedMR(mrNow,st.magicPenFlat||0,st.magicPenPct||0);
  const type=ev.damageType||'magic';
  let dealt=type==='true'?raw:type==='physical'?E.physical(raw,armor):E.magic(raw,magicMR);
  const extras=[];
  if(ev.basicAttack){
   if(st.onHitPhysical){const d=E.physical(st.onHitPhysical,armor);dealt+=d;extras.push('item on-hit');}
   if(st.onHit){const d=E.magic(st.onHit,magicMR);dealt+=d;extras.push('item magic on-hit');}
  }
  if(T){const m=T.amp(ev,ev.time,hp,maxHp,target.itemHp||0,t0);if(m!==1){dealt*=m;extras.push('+'+Math.round((m-1)*100)+'% from items');}}
  if(ownAbyssal&&type==='magic'){dealt*=1.12;extras.push('Abyssal Mask +12%');}
  if(D){const after=D.absorb(ev,dealt,ev.time,hp,t0);if(after<dealt)extras.push('−'+Math.round(dealt-after)+' by their items');dealt=after;}
  if(type!=='true')priorRaw+=raw;if(ev.ability!==false)priorAbilityHits++;
  lastDealt=dealt;priorDealt+=dealt;hp-=dealt;if(ev.approx)approx=true;
  if(D&&hp<=0){const back=D.revive(hp,target.maxHp-EI.hp);if(back!==null){hits.push({id:ev.id,title:ev.title,time:ev.time,type,raw,damage:dealt,extras,approx:!!ev.approx,item:!!ev.itemProc});hits.push({id:'GA',title:'Guardian Angel revives them ('+Math.round(back)+' HP)',time:ev.time,type:'true',raw:0,damage:0,extras:[],approx:false,item:true});revivedHp+=back;hp=back;continue;}}
  hits.push({id:ev.id,title:ev.title,time:ev.time,type,raw,damage:dealt,extras,approx:!!ev.approx,item:!!ev.itemProc});
  if(T){const r=T.after(ev,dealt,ev.time,hp,maxHp);
   if(r.execute){hits.push({id:'EXECUTE',title:'The Collector execute (below 5% health)',time:ev.time,type:'true',raw:hp,damage:hp,extras:[],approx:false,item:true});hp=0;executed=true;}
   if(r.extra.length){queue.push(...r.extra);const rest=queue.splice(qi+1).sort((a,b)=>a.time-b.time);queue.push(...rest);}}
 }
 const total=hits.reduce((a,h)=>a+h.damage,0);
 const by={physical:0,magic:0,true:0};for(const h of hits)by[h.type]=(by[h.type]||0)+h.damage;
 // Shown ranks count every skill point, including abilities that deal no modeled damage.
 const order=(model.skillOrder||'QWEQQRQWQWRWWEERER').slice(0,level),cap={Q:5,W:5,E:5,R:3};
 const ranks=['Q','W','E','R'].map(L=>L+' '+Math.min(cap[L],[...order].filter(x=>x===L).length)).join(' · ');
 return {ready:true,player:hero.name,item:(E.ITEMS[itemId]||E.ITEMS.none).name,target,level,ap,ad:st.ad,hits,total,byType:by,
  executed,revivedHp,defenseNotes:D?D.notes:[],itemHits:hits.filter(h=>h.item).length,startHp,targetPctLeft:Math.max(0,hp/maxHp*100),coversTarget:hp<=0,approx,ranks,notes:model.notes||'',
  scope:'Your ability combo with the same patch-verified formulas used when this champion is your enemy. Items: damage passives and actives are included (energized items start charged, actives are used once at the start). Not included: rune and keystone damage, crits, and the target\'s healing, Zhonya\'s timing or dodging. The enemy\'s defensive items (spell shields, Lifeline shields, Kaenic Rookern, Warden\'s Mail, Jak\'Sho, Guardian Angel) are included. The target\'s stats are its level-based stats plus the enemy items you set.'};
}
function comboCompare(s){
 const current=combo(s,s.base),alternative=combo(s,s.test);
 if(!current.ready||!alternative.ready)return {ready:false,reason:current.reason||alternative.reason};
 return {ready:true,current,alternative,change:alternative.total-current.total};
}
/* Duel: both champions start their full combo at the same moment, on one clock.
 * It reuses the two verified simulations (the enemy's burst on you, with your defenses, and your
 * combo on the enemy, with their defenses). Whoever reaches 0 HP first loses, and every hit they
 * would have landed after that moment is cancelled. Nothing else is invented: no extra basic
 * attacks after the combos, and crowd control does not delay the other side's casts. */
function duel(s,itemId){
 const mine=combo(s,itemId);
 if(!mine.ready)return {ready:false,reason:mine.reason};
 const theirs=E.simulate(s,itemId);
 if(!theirs||!Array.isArray(theirs.events))return {ready:false,reason:'The enemy has no modeled combo for this matchup.'};
 const inc=theirs.events.filter(e=>!e.skipped&&(e.time>0||(e.damage||0)>0)&&Number.isFinite(e.after));
 let youDie=Infinity;
 if(theirs.dead){const dead=inc.filter(e=>e.after<=0);if(dead.length)youDie=(theirs.revived?dead[dead.length-1]:dead[0]).time;}
 let hp=mine.startHp,foeDie=Infinity;
 const out=mine.hits.map(h=>{hp-=h.damage||0;return {...h,after:Math.max(0,hp)};});
 if(mine.coversTarget&&out.length)foeDie=out[out.length-1].time;
 // After both combos: basic attacks only, until someone falls (at most 30 seconds).
 const autoHits=[];
 if(!Number.isFinite(youDie)&&!Number.isFinite(foeDie)){
  const st=E.effectiveStats(s,itemId),lvl=E.enemyLevel(s),t=E.threatStats(E.encounter(s).id),off=E.enemyOffense(s);
  const sample=E.autoSample(s,itemId);
  const myAs=Math.min(2.5,st.as||0),myHit=sample&&sample.available!==false?sample.perHit:0;
  const n=Math.max(0,Math.min(18,lvl)-1),EI=E.enemyItemStats(s);
  const foeItemAs=E.enemyItems(s).reduce((a,x)=>a+(Number(E.ITEMS[x]&&E.ITEMS[x].as)||0),0);
  const foeAs=t&&t.as?Math.min(2.5,t.as*(1+((t.asGrowth||0)*n*(0.7025+0.0175*n)+foeItemAs)/100)):0;
  const myArmor=E.armorAfterPen(st.armor,{penPct:off.armorPenPct,lethality:off.lethality});
  const foeHit=Number.isFinite(off.totalAd)?E.physical(off.totalAd,myArmor):0;
  let mine2=out.length?out[out.length-1].after:mine.startHp,yours2=theirs.remaining;
  let tMe=(out.length?out[out.length-1].time:0)+(myAs?1/myAs:0),tFoe=(inc.length?inc[inc.length-1].time:0)+(foeAs?1/foeAs:0);
  const LIMIT=30;
  while((myHit>0||foeHit>0)&&Math.min(tMe,tFoe)<=LIMIT){
   if(myHit>0&&myAs>0&&tMe<=tFoe||!(foeHit>0&&foeAs>0)){mine2=Math.max(0,mine2-myHit);autoHits.push({side:'you',time:tMe,title:'Basic attack',damage:myHit,hpLeft:mine2});if(mine2<=0){foeDie=tMe;break;}tMe+=1/myAs;}
   else{yours2=Math.max(0,yours2-foeHit);autoHits.push({side:'enemy',time:tFoe,title:'Basic attack',damage:foeHit,hpLeft:yours2});if(yours2<=0){youDie=tFoe;break;}tFoe+=1/foeAs;}
  }
 }
 const tie=youDie===foeDie&&Number.isFinite(youDie);
 const end=Math.min(youDie,foeDie);
 const youLanded=out.filter(h=>h.time<=end||(tie&&h.time<=end)),theyLanded=inc.filter(e=>e.time<=end);
 let yourHp=theyLanded.length?Math.max(0,theyLanded[theyLanded.length-1].after):theirs.startHp;
 let foeHp=youLanded.length?youLanded[youLanded.length-1].after:mine.startHp;
 for(const a of autoHits){if(a.side==='you')foeHp=a.hpLeft;else yourHp=a.hpLeft;}
 const winner=tie?'both':youDie<foeDie?'enemy':foeDie<youDie?'you':'none';
 const timeline=[...youLanded.map(h=>({side:'you',time:h.time,title:h.title,damage:h.damage,hpLeft:h.after,item:!!h.item})),
  ...theyLanded.filter(e=>(e.damage||0)>0).map(e=>({side:'enemy',time:e.time,title:e.title||e.id,damage:e.damage,hpLeft:Math.max(0,e.after)})),...autoHits].sort((a,b)=>a.time-b.time);
 return {ready:true,winner,time:Number.isFinite(end)?end:null,yourHp,yourMaxHp:theirs.maxHp,foeHp,foeMaxHp:mine.target.maxHp,timeline,
  cancelledYou:out.length-youLanded.length,cancelledThem:inc.filter(e=>(e.damage||0)>0).length-theyLanded.filter(e=>(e.damage||0)>0).length,autoCount:autoHits.length,approx:!!mine.approx};
}
function duelCompare(s){const current=duel(s,s.base),alternative=duel(s,s.test);
 if(!current.ready)return {ready:false,reason:current.reason};return {ready:true,current,alternative:alternative.ready?alternative:null};}
const API={TARGETS,enemyStats,rankQ,rankR,inspect,compare,combo,comboCompare,duel,duelCompare};
root.LabOffense=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
