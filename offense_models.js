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
/* Duel: both champions fight on one clock for up to 30 seconds.
 * Each side opens with its verified combo, then recasts every ability as soon as its real cooldown
 * (Riot Data Dragon, at the rank the skill order gives at that level) is back, reduced by ability
 * haste from items. Basic attacks fill the gaps between casts at each side's attack speed.
 * The same verified simulations are used (the enemy's damage on you with your defenses, and your
 * damage on them with their defenses). Whoever reaches 0 HP first loses, and every hit they would
 * have landed after that moment is cancelled. Not yet included: crowd control and ability counters.
 * Abilities with charges, toggles or cooldowns under 2 seconds are cast once (their timing depends
 * on charges, stacks or energy that is not modeled). */
const CD=root.LabCooldowns||(typeof require==='function'?require('./data/ability_cooldowns.js'):null);
const DUEL_LIMIT=30;
// League Wiki: Sweeping Blade cannot hit the same target again for 10/9/8/7/6 s; Dark Matter is 8 s
// before Phenomenal Evil stacks (stacks are not modeled, so the 8 s base is used).
const CD_OVERRIDE={Yasuo:{E:[10,9,8,7,6]},Veigar:{W:[8,8,8,8,8]}};
// Steel Tempest / Mortal Steel: cooldown 4 s, 1% shorter per 1.67% bonus attack speed, 1.33 s at least (League Wiki).
const AS_SCALED_Q={Yasuo:true,Yone:true};
function cooldownOf(portrait,letter,rank,ah,bonusAsPct){
 const table=(CD_OVERRIDE[portrait]&&CD_OVERRIDE[portrait][letter])||(CD&&CD[portrait]&&CD[portrait][letter]);
 if(!table||!(rank>0))return null;
 let cd=Number(table[Math.min(rank,table.length)-1]);
 if(letter==='Q'&&AS_SCALED_Q[portrait])cd=Math.max(4/3,4*(1-Math.min(2/3,Math.max(0,bonusAsPct)/167)));
 else cd=cd*100/(100+Math.max(0,ah||0));
 return Number.isFinite(cd)&&cd>=(letter==='Q'&&AS_SCALED_Q[portrait]?1.3:2)?cd:null;
}
function extendFight(model,s,base,{ah,as,bonusAsPct,critAvg}){
 const portrait=model.portrait,out=[...base];
 if(!base.length||model.generic)return {events:base,recasts:0,autos:0};
 const groups={};for(const ev of base)(groups[ev.stateKey]=groups[ev.stateKey]||[]).push(ev);
 let recasts=0;
 for(const [key,evs] of Object.entries(groups)){
  if(key==='pSpell')continue;
  const letter=model.spellKeys&&model.spellKeys[key];if(!letter||!'QWER'.includes(letter))continue;
  const cd=cooldownOf(portrait,letter,Number(s[key+'Rank'])||0,ah,bonusAsPct);if(!cd)continue;
  const first=evs[0].time,span=evs[evs.length-1].time-first;
  if(letter==='Q'&&AS_SCALED_Q[portrait]){
   // Each Steel Tempest / Mortal Steel hit is its own cast: space them by the real cooldown.
   const n=evs.length;
   for(let k=0;k<n;k++){const i=out.indexOf(evs[k]);out[i]={...evs[k],time:first+k*cd};}
   for(let c=1;first+c*n*cd<DUEL_LIMIT;c++)for(let k=0;k<n;k++){const t=first+(c*n+k)*cd;if(t>=DUEL_LIMIT)break;out.push({...evs[k],id:evs[k].id+'#'+c,time:t,recast:true});recasts++;}
   continue;
  }
  const period=span+cd;
  for(let c=1;first+c*period<DUEL_LIMIT;c++){for(const ev of evs){const t=ev.time+c*period;if(t<DUEL_LIMIT)out.push({...ev,id:ev.id+'#'+c,time:t,recast:true});}recasts++;}
 }
 // Basic attacks between casts. An attack is skipped if it would land within 0.25 s of a cast.
 let autos=0;
 if(as>0){
  const casts=out.filter(e=>e.ability!==false&&!e.basicAttack).map(e=>e.time);
  const own=out.filter(e=>e.basicAttack).map(e=>e.time);
  for(let t=base[0].time;t<DUEL_LIMIT;t+=1/as){
   if(casts.some(c=>Math.abs(c-t)<.25)||own.some(c=>Math.abs(c-t)<.2))continue;
   out.push({id:'AUTO'+(++autos),stateKey:'q',time:+t.toFixed(3),title:'Basic attack',damageType:'physical',raw:(hp,maxHp,c)=>(Number(c&&c.totalAd)||0)*critAvg,ability:false,basicAttack:true,weave:true});
  }
 }
 return {events:out.sort((a,b)=>a.time-b.time),recasts,autos};
}
function withFight(make,fn){
 const orig=AB.getEvents;
 AB.getEvents=function(model,st,ap,ctx){const base=orig.call(AB,model,st,ap,ctx);return make(typeof model==='object'&&model?model:AB.get(model),st,base).events;};
 try{return fn();}finally{AB.getEvents=orig;}
}
function duel(s,itemId){
 const st=E.effectiveStats(s,itemId),hero=E.player(s),EI=E.enemyItemStats(s);
 const myAh=E.INVENTORY.installed(s,itemId,E.ITEMS).reduce((a,x)=>a+(Number(E.ITEMS[x]&&E.ITEMS[x].ah)||0),0);
 const foeAh=E.enemyItems(s).reduce((a,x)=>a+(Number(E.ITEMS[x]&&E.ITEMS[x].ah)||0),0);
 const myAs=Math.min(2.5,st.as||0),myBonusAs=hero.as?(myAs/hero.as-1)*100:0;
 const t=E.threatStats(E.encounter(s).id),lvl=E.enemyLevel(s),n=Math.max(0,Math.min(18,lvl)-1);
 const foeItemAs=E.enemyItems(s).reduce((a,x)=>a+(Number(E.ITEMS[x]&&E.ITEMS[x].as)||0),0);
 const foeBonusAs=t&&t.as?((t.asGrowth||0)*n*(0.7025+0.0175*n)+foeItemAs):0;
 const foeAs=t&&t.as?Math.min(2.5,t.as*(1+foeBonusAs/100)):0;
 const info={you:null,enemy:null};
 const mine=withFight((m,sp,base)=>info.you=extendFight(m,sp,base,{ah:myAh,as:myAs,bonusAsPct:myBonusAs,critAvg:1+(st.crit||0)/100*.75}),()=>combo(s,itemId));
 if(!mine.ready)return {ready:false,reason:mine.reason};
 let theirs;
 try{theirs=withFight((m,sp,base)=>info.enemy=extendFight(m,sp,base,{ah:foeAh,as:foeAs,bonusAsPct:foeBonusAs,critAvg:1}),()=>E.simulate(s,itemId));}catch(e){theirs=null;}
 if(!theirs||!Array.isArray(theirs.events))return {ready:false,reason:'The enemy has no modeled combo for this matchup.'};
 const inc=theirs.events.filter(e=>!e.skipped&&(e.time>0||(e.damage||0)>0)&&Number.isFinite(e.after));
 let youDie=Infinity;
 if(theirs.dead){const dead=inc.filter(e=>e.after<=0);if(dead.length)youDie=(theirs.revived?dead[dead.length-1]:dead[0]).time;}
 let hp=mine.startHp,foeDie=Infinity;
 const out=mine.hits.map(h=>{hp-=h.damage||0;return {...h,after:Math.max(0,hp)};});
 if(mine.coversTarget&&out.length)foeDie=out[out.length-1].time;
 const tie=youDie===foeDie&&Number.isFinite(youDie);
 const end=Math.min(youDie,foeDie);
 const youLanded=out.filter(h=>h.time<=end),theyLanded=inc.filter(e=>e.time<=end);
 const yourHp=theyLanded.length?Math.max(0,theyLanded[theyLanded.length-1].after):theirs.startHp;
 const foeHp=youLanded.length?youLanded[youLanded.length-1].after:mine.startHp;
 const winner=tie?'both':youDie<foeDie?'enemy':foeDie<youDie?'you':'none';
 const label=h=>(h.id&&/^AUTO\d/.test(h.id))||h.title==='Basic attack'?'Basic attack':h.title;
 const timeline=[...youLanded.map(h=>({side:'you',time:h.time,title:label(h),damage:h.damage,hpLeft:h.after,item:!!h.item,recast:/#\d/.test(h.id||'')})),
  ...theyLanded.filter(e=>(e.damage||0)>0).map(e=>({side:'enemy',time:e.time,title:label(e)||e.id,damage:e.damage,hpLeft:Math.max(0,e.after),recast:/#\d/.test(e.id||'')}))].sort((a,b)=>a.time-b.time);
 const autoCount=timeline.filter(x=>x.title==='Basic attack').length;
 return {ready:true,winner,time:Number.isFinite(end)?end:null,yourHp,yourMaxHp:theirs.maxHp,foeHp,foeMaxHp:mine.target.maxHp,timeline,
  cancelledYou:out.length-youLanded.length,cancelledThem:inc.filter(e=>(e.damage||0)>0).length-theyLanded.filter(e=>(e.damage||0)>0).length,autoCount,approx:!!mine.approx,
  haste:{you:myAh,enemy:foeAh},recasts:{you:info.you?info.you.recasts:0,enemy:info.enemy?info.enemy.recasts:0},limit:DUEL_LIMIT};
}
function duelCompare(s){const current=duel(s,s.base),alternative=duel(s,s.test);
 if(!current.ready)return {ready:false,reason:current.reason};return {ready:true,current,alternative:alternative.ready?alternative:null};}
const API={TARGETS,enemyStats,rankQ,rankR,inspect,compare,combo,comboCompare,duel,duelCompare};
root.LabOffense=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
