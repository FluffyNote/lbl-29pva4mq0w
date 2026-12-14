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
 const myOrder=AB.skillOrderFor?AB.skillOrderFor(hero.id,s.skillOrder):model.skillOrder;
 const sp={level,modelOptions:{},...AB.autoRanks(hero.id,level,s.skillOrder)};
 for(const sl of model.slots||[])sp[sl]=sl!=='pSpell'||!!model.pDefault;
 const ap=st.ap||0;
 const ctx0={level,ap,baseAd:st.baseAd,bonusAd:st.bonusAd,totalAd:st.ad,lethality:st.lethality||0,armorPenPct:st.armorPenPct||0,magicPenFlat:st.magicPenFlat||0,magicPenPct:st.magicPenPct||0,magicAmp:0,targetBonusHp:0,casterBonusHp:st.bonusHp||0,casterArmor:st.armor||0,casterMr:st.mr||0};
 const base=AB.getEvents(model,sp,ap,ctx0);
 // Jungle Smite (League Wiki): once your pet has evolved (Unleashed Smite), Smite can hit champions for 40 true damage.
 // A fully evolved Scorchclaw also burns the target for 4% of their maximum health as true damage.
 {const J=s.jungle||{};const first=base.length?base[0].time:0;
  if(J.pet&&J.pet!=='none'&&J.stage>=1&&J.smite!==false)base.unshift({id:'SMITE',stateKey:'q',time:Math.max(0,first-.05),title:'Smite',damageType:'true',raw:()=>40,ability:false});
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
 const foeShields=[];
 let priorRaw=0,priorAbilityHits=0,lastDealt=0,priorDealt=0,approx=false,executed=false,revivedHp=0;const hits=[];
 for(let qi=0;qi<queue.length;qi++){
  const ev=queue[qi];if(hp<=0)break;
  if(ev.targetHeal){const before=hp;hp=Math.min(maxHp,hp+ev.targetHeal);hits.push({id:ev.id,title:ev.title+' (+'+Math.round(hp-before)+' HP)',time:ev.time,type:'true',raw:0,damage:0,heal:hp-before,extras:[],approx:false,item:false,foeAction:true});continue;}
  if(ev.targetShield){foeShields.push({left:ev.targetShield,until:ev.time+(ev.shieldFor||2.5)});hits.push({id:ev.id,title:ev.title,time:ev.time,type:'true',raw:0,damage:0,extras:[],approx:false,item:false,foeAction:true});continue;}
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
  if(ev.runeAmp){const m=ev.runeAmp(hp,maxHp);if(m!==1){dealt*=m;extras.push('+'+Math.round((m-1)*100)+'% from runes');}}
  if(T){const m=T.amp(ev,ev.time,hp,maxHp,target.itemHp||0,t0);if(m!==1){dealt*=m;extras.push('+'+Math.round((m-1)*100)+'% from items');}}
  if(ownAbyssal&&type==='magic'){dealt*=1.12;extras.push('Abyssal Mask +12%');}
  if(D){const after=D.absorb(ev,dealt,ev.time,hp,t0);if(after<dealt)extras.push('−'+Math.round(dealt-after)+' by their items');dealt=after;}
  if(type!=='true')priorRaw+=raw;if(ev.ability!==false)priorAbilityHits++;
  if(ev.dmgMult){dealt*=ev.dmgMult;extras.push('Exhaust −'+Math.round((1-ev.dmgMult)*100)+'%');}
  for(const sh of foeShields){if(dealt<=0)break;if(ev.time>sh.until||sh.left<=0)continue;const take=Math.min(sh.left,dealt);sh.left-=take;dealt-=take;extras.push('−'+Math.round(take)+' by their Barrier');}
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
 const order=(myOrder||'QWEQQRQWQWRWWEERER').slice(0,level),cap={Q:5,W:5,E:5,R:3};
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
function extendFight(model,s,base,{ah,as,bonusAsPct,critAvg,keystone,melee}){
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
  // Lethal Tempo: +6% bonus attack speed per attack, up to 6 (ranged 4.8%). Hail of Blades: +90% (ranged 60%)
  // bonus attack speed for 2 attacks, above the cap, then 10 s cooldown (League Wiki rune data).
  const asBase=as/(1+Math.max(0,bonusAsPct)/100);let lt=0,hobLeft=0,hobReady=0;
  const rate=extra=>Math.min(2.5,asBase*(1+(bonusAsPct+extra)/100));
  for(let t=base[0].time;t<DUEL_LIMIT;){
   let step=1/as,flags={};
   if(keystone==='hailofblades'&&t>=hobReady&&hobLeft===0){hobLeft=2;}
   if(hobLeft>0){flags.hob=true;hobLeft--;step=1/(asBase*(1+(bonusAsPct+(melee?90:60))/100));if(hobLeft===0)hobReady=t+step+10;}
   else if(keystone==='lethaltempo'){flags.ltStacks=lt;step=1/rate(lt*(melee?6:4.8));}
   if(casts.some(c=>Math.abs(c-t)<.25)||own.some(c=>Math.abs(c-t)<.2)){t+=1/as;continue;}
   out.push({id:'AUTO'+(++autos),stateKey:'q',time:+t.toFixed(3),title:'Basic attack',damageType:'physical',raw:(hp,maxHp,c)=>(Number(c&&c.totalAd)||0)*critAvg,ability:false,basicAttack:true,weave:true,...flags});
   if(keystone==='lethaltempo')lt=Math.min(6,lt+1);
   t+=step;
  }
 }
 return {events:out.sort((a,b)=>a.time-b.time),recasts,autos};
}
/* Crowd control and counters (League Wiki ability data, data/ability_cc.js).
 * Stuns, knock-ups, suppression, charm, fear and sleep stop the target from casting and attacking:
 * a spell that would start during the effect waits until it ends (and its later casts move with it),
 * and basic attacks during it are lost. Silence, taunt and berserk stop spells only. Roots and grounding
 * stop dashes. Blind makes basic attacks miss. Mercury's Treads (30% tenacity) shortens everything except
 * knock-ups and suppression. Counters: Poppy W stops the first dash in her aura (the dash deals nothing,
 * the dasher is knocked up 0.5 s and grounded 2 s); Yasuo W and Samira W block projectiles. Crowd control
 * that needs terrain (wall stuns) is not used, and neither are effects the wiki gives no duration for. */
const CCD=root.LabCC||(typeof require==='function'?require('./data/ability_cc.js'):null);
const HARD=new Set(['stun','airborne','suppress','charm','fear','sleep','polymorph']),NOCAST=new Set(['silence','taunt','berserk']);
const NO_TENACITY=new Set(['airborne','suppress']);
const CC_WORD={stun:'stuns',airborne:'knocks up',suppress:'suppresses',charm:'charms',fear:'fears',sleep:'puts to sleep',polymorph:'polymorphs',silence:'silences',taunt:'taunts',berserk:'berserks',root:'roots',ground:'grounds',blind:'blinds'};
// Reactive counters: used when the other side does the thing they stop, if off cooldown.
const COUNTERS={Poppy:{W:{kind:'dashStop',dur:2,knock:.5,ground:2,name:'Steadfast Presence'}},Yasuo:{W:{kind:'wall',dur:4,name:'Wind Wall'}},Samira:{W:{kind:'wall',dur:.75,name:'Blade Whirl'}}};
// Steel Tempest / Mortal Steel: only the third cast knocks up.
const THIRD_ONLY={Yasuo:/tornado|third/i,Yone:/third|knock/i};
function resolveFight(sides){
 const names={you:sides.you.name,enemy:sides.enemy.name},notes=[];
 const S={};
 for(const k of ['you','enemy']){const d=sides[k],cc=(CCD&&CCD[d.model.portrait])||{};
  S[k]={...d,cc,hard:0,nocast:0,ground:0,blind:0,wallUntil:-1,counterReady:{},pending:d.events.map((ev,i)=>{
   const letter=ev.basicAttack&&ev.weave?'A':ev.ability===false&&!ev.basicAttack?'':(d.model.spellKeys&&d.model.spellKeys[ev.stateKey])||'';
   const recast=(String(ev.id).split('#')[1])||'0';
   const cast=letter==='Q'&&AS_SCALED_Q[d.model.portrait]?ev.id:letter+'#'+recast;
   return {ev,time:ev.time,letter,cast,i,blocked:false,done:false};})};
  // First event of each cast: that is when the cast happens.
  const firsts={};for(const p of S[k].pending)if(!firsts[p.cast]||p.time<firsts[p.cast].time)firsts[p.cast]=p;
  for(const p of S[k].pending)p.first=firsts[p.cast]===p;
 }
 const rankOf=(k,L)=>{const m=S[k].model,key=Object.keys(m.spellKeys||{}).find(x=>m.spellKeys[x]===L);if(key&&Number(S[k].ranks[key+'Rank'])>0)return Number(S[k].ranks[key+'Rank']);
  const lvl=Math.max(1,Math.min(18,Number(S[k].level)||1));return Math.min(L==='R'?3:5,[...(S[k].order||m.skillOrder||'QWEQQRQWQWRWWEERER').slice(0,lvl)].filter(x=>x===L).length);};
 // A counter's own hits (Poppy W damage, Samira W) happen only when the counter is used.
 for(const k of ['you','enemy']){const C=COUNTERS[S[k].model.portrait]||{};S[k].pool={};
  for(const CL of Object.keys(C)){S[k].pool[CL]=S[k].pending.filter(p=>p.letter===CL&&p.first).sort((a,b)=>a.time-b.time);
   for(const p of S[k].pending)if(p.letter===CL){p.done=true;p.blocked=true;}}}
 const useCounter=(k,CL,t)=>{const p=(S[k].pool[CL]||[]).shift();if(!p)return;for(const q of S[k].pending)if(q.cast===p.cast){q.blocked=false;q.time=t+(q.time-p.time);}};
 const shift=(k,from,delta,pred)=>{for(const p of S[k].pending)if(!p.done&&p.time>=from-1e-9&&pred(p))p.time+=delta;};
 let guard=0;
 while(guard++<2000){
  let next=null,side=null;
  for(const k of ['you','enemy'])for(const p of S[k].pending)if(!p.done&&(!next||p.time<next.time))next=p,side=k;
  if(!next||next.time>=DUEL_LIMIT)break;
  const X=S[side],o=side==='you'?'enemy':'you',Y=S[o],t=next.time,L=next.letter,isAuto=!!next.ev.basicAttack,isSpell='QWER'.includes(L)&&L!=='';
  if(isSpell||isAuto){
   if(t<X.hard-1e-9){if(isAuto){next.done=true;next.blocked=true;continue;}const d=X.hard-t;shift(side,t,d,p=>p.letter===L);continue;}
   if(isSpell&&t<X.nocast-1e-9){const d=X.nocast-t;shift(side,t,d,p=>p.letter===L);continue;}
   // Last Breath can only be cast on a knocked-up target: wait for the next own tornado, or skip it.
   if(X.model.portrait==='Yasuo'&&L==='R'&&next.first&&!(t<=(Y.air||0)+1e-9)){
    const nextUp=X.pending.filter(p=>!p.done&&p.letter==='Q'&&p.time>=t&&THIRD_ONLY.Yasuo.test(p.ev.title||'')).sort((a,b)=>a.time-b.time)[0];
    if(nextUp){shift(side,t,nextUp.time+.05-t,p=>p.letter==='R');continue;}
    for(const p of X.pending)if(p.cast===next.cast&&!p.done){p.done=true;p.blocked=true;}continue;}
   const dash=isSpell&&X.cc[L]&&X.cc[L].dash;
   if(dash&&next.first&&t<X.ground-1e-9){const d=X.ground-t;shift(side,t,d,p=>p.letter===L);continue;}
   // The other side's counters.
   const C=COUNTERS[Y.model.portrait];
   if(C){for(const [CL,c] of Object.entries(C)){
    const rank=rankOf(o,CL);if(!(rank>0)||t<(Y.counterReady[CL]||0)||t<Y.hard)continue;
    const cd=cooldownOf(Y.model.portrait,CL,rank,Y.ah,0)||20;
    if(c.kind==='dashStop'&&dash&&next.first){
     for(const p of X.pending)if(p.cast===next.cast&&!p.done){p.done=true;p.blocked=true;}
     Y.counterReady[CL]=t+cd;useCounter(o,CL,t);X.hard=Math.max(X.hard,t+c.knock);X.air=Math.max(X.air||0,t+c.knock);X.ground=Math.max(X.ground,t+c.ground);
     notes.push({side:o,time:t,title:`${c.name} stops ${names[side]}'s ${next.ev.title.split(/ [—·(]/)[0]}: knocked up ${c.knock} s, no dashes for ${c.ground} s`});
     break;}
    const proj=isAuto?!!X.ranged:isSpell&&X.cc[L]&&X.cc[L].projectile;
    if(c.kind==='wall'&&proj&&t>=Y.wallUntil){Y.wallUntil=t+c.dur;Y.counterReady[CL]=t+cd;Y.wallName=c.name;useCounter(o,CL,t);
     notes.push({side:o,time:t,title:`${c.name} raised (blocks projectiles for ${c.dur} s)`});}
   }}
   if(next.done)continue;
   const proj=isAuto?!!X.ranged:isSpell&&X.cc[L]&&X.cc[L].projectile;
   if(proj&&t<=Y.wallUntil+1e-9){next.done=true;next.blocked=true;
    notes.push({side,time:t,title:`${isAuto?'Basic attack':next.ev.title} blocked by ${Y.wallName}`});
    if(next.first)for(const p of X.pending)if(p.cast===next.cast&&!p.done){p.done=true;p.blocked=true;}
    continue;}
   if(isAuto&&t<X.blind-1e-9){next.done=true;next.blocked=true;notes.push({side,time:t,title:'Basic attack misses (blinded)'});continue;}
  }
  next.done=true;
  // Crowd control lands with the first hit of the cast.
  const data=isSpell&&X.cc[L]&&X.cc[L].cc;
  const counterOnly=COUNTERS[X.model.portrait]&&COUNTERS[X.model.portrait][L];
  const third=THIRD_ONLY[X.model.portrait];
  if(data&&data.length&&next.first&&!counterOnly&&(!(third&&L==='Q')||third.test(next.ev.title||''))){
   const rank=Math.max(1,rankOf(side,L)),words=[];
   for(const c of data){let d=Number(c.dur[Math.min(rank,c.dur.length)-1])||0;if(!(d>0))continue;
    if(Y.tenacity&&!NO_TENACITY.has(c.type))d*=1-Y.tenacity;
    if(!NO_TENACITY.has(c.type)&&t<(Y.cleanseUntil||-1))d*=.25; // Cleanse: 75% tenacity for 3 s
    if(Y.cleanse&&!Y.cleanseUsed&&!NO_TENACITY.has(c.type)&&(HARD.has(c.type)||NOCAST.has(c.type)||c.type==='root')&&d>=.5){Y.cleanseUsed=true;Y.cleanseUntil=t+3;
     notes.push({side:o,time:t,title:`${names[o]} uses Cleanse: removes the ${c.type} and gets 75% tenacity for 3 s`});continue;}
    if(c.type==='airborne')Y.air=Math.max(Y.air||0,t+d);
    if(HARD.has(c.type))Y.hard=Math.max(Y.hard,t+d);else if(NOCAST.has(c.type))Y.nocast=Math.max(Y.nocast,t+d);
    else if(c.type==='root'||c.type==='ground')Y.ground=Math.max(Y.ground,t+d);else if(c.type==='blind')Y.blind=Math.max(Y.blind,t+d);else continue;
    words.push(`${CC_WORD[c.type]||c.type} ${Math.round(d*100)/100} s`);}
   if(words.length)next.ccText=words.join(', ');
  }
 }
 const out={};
 for(const k of ['you','enemy'])out[k]=S[k].pending.filter(p=>!p.blocked&&p.time<DUEL_LIMIT).map(p=>({...p.ev,castKey:p.cast,castFirst:p.first,time:+p.time.toFixed(3),title:p.ccText?`${p.ev.title} · ${p.ccText}`:p.ev.title})).sort((a,b)=>a.time-b.time);
 return {events:out,notes:notes.sort((a,b)=>a.time-b.time)};
}
/* Damage runes in the duel (League Wiki rune data, patch 26.24). Numbers "a to b" by level grow evenly
 * from level 1 to 18. Adaptive damage is physical when bonus AD is higher than AP, otherwise magic.
 * Not counted: rune healing (Conqueror, Grasp, Fleet Footwork), Arcane Comet's longer-range bonus,
 * cooldown cuts from Comet hits, First Strike after its first use, and Summon Aery. */
const KEYSTONES={conqueror:'Conqueror',electrocute:'Electrocute',lethaltempo:'Lethal Tempo',presstheattack:'Press the Attack',hailofblades:'Hail of Blades',darkharvest:'Dark Harvest',firststrike:'First Strike',arcanecomet:'Arcane Comet',grasp:'Grasp of the Undying'};
const DAMAGE_RUNES={cutdown:'Cut Down',coupdegrace:'Coup de Grace',suddenimpact:'Sudden Impact',scorch:'Scorch'};
const byLvl=(a,b,l)=>a+(b-a)*(Math.max(1,Math.min(18,l))-1)/17;
/* Typical setup for a champion (used until you pick something else): the usual keystone for its class,
 * the damage rune that page usually carries, and the usual summoner spells for its assigned position.
 * This is a rule of thumb by class and position, not live popularity data. */
const POSITION_SPELLS={top:['flash','teleport'],jungle:['flash','smite'],mid:['flash','ignite'],bot:['flash','heal'],support:['flash','ignite']};
// Champions whose usual keystone differs from their class's.
const KEYSTONE_OVERRIDE={Garen:'conqueror',Vex:'electrocute',Fizz:'electrocute',Diana:'electrocute',Seraphine:'arcanecomet',Rumble:'arcanecomet',Gragas:'arcanecomet',Shaco:'hailofblades',Rengar:'electrocute',Kennen:'electrocute',Kindred:'presstheattack',Teemo:'presstheattack',Jayce:'firststrike'};
const AERY=new Set(['Janna','Lulu','Soraka','Nami','Sona','Yuumi','Milio','Karma','Renata','Ivern','Bard','Rakan']);
function typicalSetup(portrait,melee,role){
 if(AERY.has(portrait)){const r0=typeof role==='string'?role:'none';return {keystone:'none',damageRune:'none',spells:(POSITION_SPELLS[r0]||['flash','exhaust']).slice(),why:'enchanter (Summon Aery is not modeled)',position:POSITION_SPELLS[r0]?r0:'none'};}
 const F=root.LabItemFit||(typeof require==='function'?require('./item_fit.js'):null);
 const p=F?F.profile(portrait,melee):{tags:new Set(),dmg:'ad'};const tg=p.tags||new Set();
 let keystone,damageRune='none',why;
 if(tg.has('Marksman')){keystone='lethaltempo';damageRune='coupdegrace';why='marksman';}
 else if(p.crit){keystone='lethaltempo';damageRune='coupdegrace';why='crit fighter';}
 else if(tg.has('Support')&&!tg.has('Tank')&&p.dmg==='ap'&&!tg.has('Mage')){keystone='none';why='enchanter (Summon Aery is not modeled)';}
 else if(tg.has('Tank')&&p.def>=7||tg.has('Tank')&&!tg.has('Fighter')){keystone='grasp';why='tank';}
 else if(tg.has('Fighter')||p.tanky){keystone='conqueror';damageRune='coupdegrace';why='fighter';}
 else if(tg.has('Assassin')){keystone='electrocute';why='assassin';}
 else if(p.dmg==='ap'&&tg.has('Support')){keystone='arcanecomet';damageRune='scorch';why='support mage';}
 else if(p.dmg==='ap'){keystone=tg.has('Assassin')?'electrocute':'arcanecomet';damageRune=keystone==='arcanecomet'?'scorch':'none';why='mage';}
 else{keystone='conqueror';damageRune='coupdegrace';why='fighter';}
 if(KEYSTONE_OVERRIDE[portrait]){keystone=KEYSTONE_OVERRIDE[portrait];damageRune={conqueror:'coupdegrace',arcanecomet:'scorch',presstheattack:'coupdegrace',lethaltempo:'coupdegrace',firststrike:'none'}[keystone]||'none';why='usual for '+portrait;}
 const r=typeof role==='string'?role:'none';
 const spells=(POSITION_SPELLS[r]||(tg.has('Marksman')?['flash','heal']:['flash','ignite'])).slice();
 if(r==='support'&&keystone==='none')spells[1]='exhaust';
 return {keystone,damageRune,spells,why,position:POSITION_SPELLS[r]?r:'none'};}
function sideTypical(s,side){try{if(side==='you'){const c=E.player(s);return typicalSetup(c.portrait,(E.threatStats(c.id)||{}).melee,s.playerRole);}
 const id=E.encounter(s).id,c=(E.ROSTER_LIST||[]).find(x=>x.id===id)||{};return typicalSetup(c.portrait||id,(E.threatStats(id)||{}).melee,s.enemyRole);}catch(e){return {keystone:'none',damageRune:'none',spells:[],why:'',position:'none'};}}
const isAuto=v=>v===undefined||v===null||v==='auto';
function runeSetup(s,side){const r=s&&s.runes&&typeof s.runes==='object'?s.runes:{};const pre=side==='you'?'':'enemy';
 const key=k=>pre?pre+k[0].toUpperCase()+k.slice(1):k;
 const typ=(isAuto(r[key('keystone')])||isAuto(r[key('damageRune')]))?sideTypical(s,side):null;
 const ks=isAuto(r[key('keystone')])?typ.keystone:r[key('keystone')],dr=isAuto(r[key('damageRune')])?typ.damageRune:r[key('damageRune')];
 return {keystone:KEYSTONES[ks]?ks:'none',damageRune:DAMAGE_RUNES[dr]?dr:'none',souls:Math.max(0,Math.min(100,Number(r[key('harvestSouls')])||0))};}
function applyRunes(events,cfg,me,firstFoe){
 if(cfg.keystone==='none'&&cfg.damageRune==='none')return {events,procs:0};
 const L=me.level,adType=me.bonusAd>me.ap?'physical':'magic',varType=.1*me.bonusAd>.05*me.ap?'physical':'magic';
 const add=[],out=events.map(e=>({...e}));let procs=0;
 const dmg=e=>e.ability!==false||e.basicAttack;
 const casts=out.filter(e=>dmg(e)&&(e.basicAttack||e.castFirst!==false)).sort((a,b)=>a.time-b.time);
 const proc=(time,title,type,raw)=>{add.push({id:'RUNE'+(++procs),stateKey:'q',time:+time.toFixed(3),title,damageType:type,raw,ability:false,runeProc:true});};
 const ks=cfg.keystone,dr=cfg.damageRune;
 if(ks==='electrocute'){let ready=0,win=[];for(const e of casts){if(e.time<ready)continue;win=win.filter(x=>x>e.time-3);win.push(e.time);
  if(win.length>=3){proc(e.time+.25,'Electrocute',varType,(h,m,c)=>byLvl(70,240,L)+.1*(c.bonusAd||0)+.05*(c.ap||0));ready=e.time+20;win=[];}}}
 if(ks==='arcanecomet'){let ready=0;for(const e of casts){if(e.basicAttack||e.time<ready)continue;proc(e.time+.8,'Arcane Comet',varType,(h,m,c)=>byLvl(15,100,L)+.1*(c.bonusAd||0)+.05*(c.ap||0));ready=e.time+byLvl(20,8,L);}}
 if(ks==='presstheattack'){let n=0,ready=0;const autos=out.filter(e=>e.basicAttack).sort((a,b)=>a.time-b.time);
  for(const e of autos){if(e.time<ready)continue;if(++n===3){proc(e.time+.01,'Press the Attack',adType,()=>byLvl(40,160,L));if(me.ptaFrom===undefined)me.ptaFrom=e.time;n=0;ready=e.time+6;}}}
 if(ks==='hailofblades')for(const e of out)if(e.hob)proc(e.time+.01,'Hail of Blades','true',(h,m,c)=>byLvl(2,20,L)+.12*(c.bonusAd||0)+.1*(c.ap||0));
 if(ks==='lethaltempo')for(const e of out)if(e.basicAttack&&e.ltStacks>=6)proc(e.time+.01,'Lethal Tempo bolt',adType,()=>byLvl(9,30,L)*(me.melee?1:.667)*(1+Math.max(0,me.bonusAsPct)/100));
 if(ks==='grasp'){let next=(casts[0]?casts[0].time:0)+3;for(const e of out.filter(e=>e.basicAttack).sort((a,b)=>a.time-b.time))if(e.time>=next){proc(e.time+.01,'Grasp of the Undying','magic',()=>(me.melee?.035:.014)*me.maxHp);next=e.time+4;}}
 if(ks==='darkharvest'){const st={next:0,last:-1};for(const e of casts)proc(e.time+.005,'Dark Harvest',adType,(h,m,c)=>{const tt=e.time;if(tt<st.last){st.next=0;}st.last=tt;
   if(h<.5*m&&tt>=st.next){st.next=tt+35;return 30+11*cfg.souls+.1*(c.bonusAd||0)+.05*(c.ap||0);}return 0;});}
 if(ks==='conqueror'){let stacks=0,last=-9;const per=byLvl(1.8,4,L),useAd=me.bonusAd>=me.ap;
  for(const e of out.sort((a,b)=>a.time-b.time)){if(!dmg(e))continue;if(e.time-last>5)stacks=0;
   const sNow=stacks;if(sNow>=12)e.conqFull=true;if(sNow>0){const orig=e.raw;e.raw=(h,m,c)=>orig(h,m,useAd?{...c,bonusAd:(c.bonusAd||0)+.6*per*sNow,totalAd:(c.totalAd||0)+.6*per*sNow}:{...c,ap:(c.ap||0)+per*sNow});}
   if(e.basicAttack)stacks=Math.min(12,stacks+(me.melee?2:1));else if(e.castFirst!==false)stacks=Math.min(12,stacks+2);last=e.time;}}
 if(dr==='suddenimpact'){const dashes=new Set(me.dashLetters||[]);let armed=-1,ready=0;
  for(const e of out.filter(dmg).sort((a,b)=>a.time-b.time)){const letter=me.letterOf(e);if(dashes.has(letter)&&e.castFirst!==false&&e.time>=ready)armed=e.time;
   if(armed>=0&&e.time>=armed&&e.time<=armed+4){proc(e.time+.01,'Sudden Impact','true',()=>byLvl(20,80,L));ready=e.time+10;armed=-1;}}}
 if(dr==='scorch'){let ready=0;for(const e of casts){if(e.basicAttack||e.time<ready)continue;proc(e.time+1,'Scorch','magic',()=>byLvl(20,40,L));ready=e.time+10;}}
 // Damage multipliers (after resistances): Press the Attack +8% after its first burst, First Strike +7% for 3 s
 // if you hit first, Cut Down +8% above 60% health, Coup de Grace +8% below 40% health.
 const first=casts.length?casts[0].time:Infinity,fsUntil=ks==='firststrike'&&first<=firstFoe?first+3:-1;
 const all=[...out,...add].sort((a,b)=>a.time-b.time);
 if(ks==='presstheattack'||ks==='firststrike'||dr==='cutdown'||dr==='coupdegrace')for(const e of all){const tt=e.time;
  e.runeAmp=(h,m)=>{let k=1;if(me.ptaFrom!==undefined&&tt>me.ptaFrom)k*=1.08;if(tt>=first&&tt<=fsUntil)k*=1.07;
   if(dr==='cutdown'&&h>.6*m)k*=1.08;if(dr==='coupdegrace'&&h<.4*m)k*=1.08;return k;};}
 return {events:all,procs};
}
function withFight(make,fn){
 const orig=AB.getEvents;
 AB.getEvents=function(model,st,ap,ctx){const base=orig.call(AB,model,st,ap,ctx);return make(typeof model==='object'&&model?model:AB.get(model),st,base).events;};
 try{return fn();}finally{AB.getEvents=orig;}
}
/* Summoner spells in the duel (League Wiki summoner spell data, Summoner's Rift). Two per side.
 * When each side uses them: Ignite and Smite with their first hit, Exhaust when the other side starts
 * their first spell, Barrier and Heal when their health first drops below 40%, Cleanse on the first
 * stun, root, silence, charm, fear, taunt or sleep that would last 0.5 s or more. Flash, Ghost and
 * Teleport change position or movement, which a standing duel does not model, so they do nothing here. */
const SPELLS={flash:'Flash',ignite:'Ignite',exhaust:'Exhaust',barrier:'Barrier',heal:'Heal',cleanse:'Cleanse',ghost:'Ghost',smite:'Smite',teleport:'Teleport'};
const igniteTotal=L=>{L=Math.max(1,Math.min(18,L));return L<=5?70+20*(L-1):150+25*(L-5);}; // 70, +20 per level to 5, then +25 per level
function spellSetup(s,side){const r=s&&s.runes&&typeof s.runes==='object'?s.runes:{};const k=side==='you'?['spell1','spell2']:['enemySpell1','enemySpell2'];
 const v=resolveSpells(r,k,k.some(x=>isAuto(r[x]))?sideTypical(s,side).spells:[]);
 const out=[];for(const x of v)if(SPELLS[x]&&!out.includes(x))out.push(x);return out;}
// The two spell slots: a slot left on Typical never repeats the spell picked in the other slot; it takes
// the other typical spell instead (pick Ignite where Flash was typical, and the second slot shows Flash).
function resolveSpells(r,keys,typ){const pick=keys.map(k=>isAuto(r[k])?null:r[k]);const out=pick.slice();
 keys.forEach((k,i)=>{if(pick[i]!==null)return;let v=typ[i];const other=pick[1-i];if(other!==null&&v===other)v=typ[1-i]!==other?typ[1-i]:'flash'===other?'none':'flash';out[i]=v||'none';});return out;}
function addSpells(fight,sp,me,mode,lowAt){
 // me/foe: {level,name,first,firstSpell}; lowAt[k]: time a side first drops below 40% (from the first pass).
 const add={you:[],enemy:[]},notes=[];let n=0;
 for(const k of ['you','enemy']){const o=k==='you'?'enemy':'you',S=sp[k],M=me[k],F=me[o];
  if(mode==='offense'&&S.includes('ignite')&&Number.isFinite(M.first)){const per=igniteTotal(M.level)/5;for(let i=0;i<5;i++)add[k].push({id:'IGNITE'+i,stateKey:'q',time:+(M.first+.05+i*1.056).toFixed(3),title:'Ignite (burn '+(i+1)+' of 5)',damageType:'true',raw:()=>per,ability:false,spellProc:true});}
  if(mode==='offense'&&S.includes('smite')&&Number.isFinite(M.first))add[k].push({id:'SMITE_S',stateKey:'q',time:+(M.first+.02).toFixed(3),title:'Unleashed Smite',damageType:'true',raw:()=>40,ability:false,spellProc:true});
  if(mode==='offense'&&S.includes('exhaust')&&Number.isFinite(F.firstSpell)){const t0=F.firstSpell;for(const e of fight.events[o]||[])if(e.time>=t0-1e-9&&e.time<=t0+3)e.dmgMult=(e.dmgMult||1)*.65;
   notes.push({side:k,time:t0,title:`Exhaust on ${F.name}: 35% less damage for 3 s`});}
  const low=mode==='defense'?lowAt[k]:Infinity;
  for(const sp2 of ['barrier','heal'])if(S.includes(sp2)&&Number.isFinite(low)){const L=M.level,amt=sp2==='barrier'?100+360*(L-1)/17:80+238*(L-1)/17;
   M.defensive=M.defensive||{};M.defensive[sp2]={time:Math.max(0,low-.01),amount:amt};}
 }
 for(const k of ['you','enemy'])if(add[k].length&&fight.events[k])fight.events[k]=[...fight.events[k],...add[k]].sort((a,b)=>a.time-b.time);
 // The enemy's Barrier and Heal act on the target side of your combo.
 const D=me.enemy.defensive||{};
 if(D.barrier)fight.events.you=[...fight.events.you,{id:'FOE_BARRIER',stateKey:'q',time:D.barrier.time,title:`${me.enemy.name} uses Barrier (${Math.round(D.barrier.amount)} shield, 2.5 s)`,targetShield:D.barrier.amount,shieldFor:2.5,ability:false,damageType:'true',raw:()=>0}].sort((a,b)=>a.time-b.time);
 if(D.heal)fight.events.you=[...fight.events.you,{id:'FOE_HEAL',stateKey:'q',time:D.heal.time,title:`${me.enemy.name} uses Heal`,targetHeal:D.heal.amount,ability:false,damageType:'true',raw:()=>0}].sort((a,b)=>a.time-b.time);
 // Yours go to the burst simulation as timed summoner spells.
 const Y=me.you.defensive||{},summ={};
 if(Y.barrier)notes.push({side:'you',time:Y.barrier.time,title:`${me.you.name} uses Barrier (${Math.round(Y.barrier.amount)} shield, 2.5 s)`});
 if(Y.heal)notes.push({side:'you',time:Y.heal.time,title:`${me.you.name} uses Heal (up to ${Math.round(Y.heal.amount)} HP)`});if(Y.barrier)summ.barrierAt='t:'+Y.barrier.time.toFixed(3);if(Y.heal)summ.healAt='t:'+Y.heal.time.toFixed(3);
 return {notes,summoners:summ};
}
function duel(s0,itemId){
 const s={...s0,summoners:{}};
 const st=E.effectiveStats(s,itemId),hero=E.player(s),EI=E.enemyItemStats(s);
 const myAh=E.INVENTORY.installed(s,itemId,E.ITEMS).reduce((a,x)=>a+(Number(E.ITEMS[x]&&E.ITEMS[x].ah)||0),0);
 const foeAh=E.enemyItems(s).reduce((a,x)=>a+(Number(E.ITEMS[x]&&E.ITEMS[x].ah)||0),0);
 const myAs=Math.min(2.5,st.as||0),myBonusAs=hero.as?(myAs/hero.as-1)*100:0;
 const t=E.threatStats(E.encounter(s).id),lvl=E.enemyLevel(s),n=Math.max(0,Math.min(18,lvl)-1);
 const foeItemAs=E.enemyItems(s).reduce((a,x)=>a+(Number(E.ITEMS[x]&&E.ITEMS[x].as)||0),0);
 const foeBonusAs=t&&t.as?((t.asGrowth||0)*n*(0.7025+0.0175*n)+foeItemAs):0;
 const foeAs=t&&t.as?Math.min(2.5,t.as*(1+foeBonusAs/100)):0;
 const info={you:null,enemy:null},cap={you:null,enemy:null};
 const foeItems=E.enemyItems(s),mine0=E.INVENTORY.installed(s,itemId,E.ITEMS);
 const spells={you:spellSetup(s,'you'),enemy:spellSetup(s,'enemy')};
 const myRunes=runeSetup(s,'you'),foeRunes=runeSetup(s,'enemy'),off=E.enemyOffense(s),foeMelee=(E.threatStats(E.encounter(s).id)||{}).melee!==false;
 const myOpts={ah:myAh,as:myAs,bonusAsPct:myBonusAs,critAvg:1+(st.crit||0)/100*.75,keystone:myRunes.keystone,melee:hero.melee!==false},foeOpts={ah:foeAh,as:foeAs,bonusAsPct:foeBonusAs,critAvg:1,keystone:foeRunes.keystone,melee:foeMelee};
 // Pass 1: each side's full fight plan (recasts and basic attacks).
 const plan=(k,opts)=>(m,sp,base)=>{info[k]=extendFight(m,sp,base,opts);cap[k]={model:m,ranks:sp,events:info[k].events};return info[k];};
 const first=withFight(plan('you',myOpts),()=>combo(s,itemId));
 if(!first.ready)return {ready:false,reason:first.reason};
 let theirs1=null;try{theirs1=withFight(plan('enemy',foeOpts),()=>E.simulate(s,itemId));}catch(e){}
 // Pass 2: crowd control and counters move or cancel casts; both sims run again on the new timing.
 let fight={events:{you:cap.you&&cap.you.events,enemy:cap.enemy&&cap.enemy.events},notes:[]};
 if(cap.you&&cap.enemy&&CCD){
  const foeStats=E.threatStats(E.encounter(s).id)||{};
  fight=resolveFight({
   you:{...cap.you,order:AB.skillOrderFor?AB.skillOrderFor(hero.id,s.skillOrder):undefined,level:st.level||s.level,name:hero.name,ah:myAh,ranged:hero.melee===false,tenacity:mine0.includes('boot:mercs')?.3:0,cleanse:spells.you.includes('cleanse')},
   enemy:{...cap.enemy,level:E.enemyLevel(s),name:E.encounter(s).name,ah:foeAh,ranged:foeStats.melee===false,tenacity:foeItems.includes('boot:mercs')?.3:0,cleanse:spells.enemy.includes('cleanse')}});
 }
 // Runes add their hits and multipliers on the final timing.
 const castKeys=(k)=>{if(!fight.events[k])return;for(const e of fight.events[k])if(!e.castKey){e.castKey=e.stateKey+'#'+(String(e.id).split('#')[1]||'0');}};castKeys('you');castKeys('enemy');
 const firstOf=k=>{const ev=(fight.events[k]||[]).filter(e=>e.ability!==false||e.basicAttack);return ev.length?ev[0].time:Infinity;};
 const sideInfo=(k,m)=>{const cc=(CCD&&m&&CCD[m.portrait])||{};const keys=(m&&m.spellKeys)||{};return {dashLetters:Object.keys(cc).filter(L=>cc[L].dash),letterOf:e=>keys[e.stateKey]||''};};
 const runeCount={you:0,enemy:0};
 if(cap.you&&fight.events.you){const r=applyRunes(fight.events.you,myRunes,{level:st.level||s.level,bonusAd:st.bonusAd||0,ap:st.ap||0,melee:hero.melee!==false,maxHp:st.maxHp,bonusAsPct:myBonusAs,...sideInfo('you',cap.you.model)},firstOf('enemy'));fight.events.you=r.events;runeCount.you=r.procs;}
 if(cap.enemy&&fight.events.enemy){const r=applyRunes(fight.events.enemy,foeRunes,{level:E.enemyLevel(s),bonusAd:off.bonusAd||0,ap:off.ap||0,melee:foeMelee,maxHp:first.target.maxHp,bonusAsPct:foeBonusAs,...sideInfo('enemy',cap.enemy.model)},firstOf('you'));fight.events.enemy=r.events;runeCount.enemy=r.procs;}
 // Summoner spells, on the final timing: damage and Exhaust first, then Barrier and Heal
 // when each side's health first drops below 40% in that fight.
 let spellNotes=[],sState=s;const hasSpells=cap.you&&cap.enemy&&fight.events.you&&fight.events.enemy&&(spells.you.length||spells.enemy.length);
 const firstSpell=k=>{const ev=(fight.events[k]||[]).filter(e=>e.ability!==false&&!e.basicAttack);return ev.length?ev[0].time:Infinity;};
 const meInfo=()=>({you:{level:st.level||s.level,name:hero.name,first:firstOf('you'),firstSpell:firstSpell('you')},enemy:{level:E.enemyLevel(s),name:E.encounter(s).name,first:firstOf('enemy'),firstSpell:firstSpell('enemy')}});
 if(hasSpells)spellNotes=addSpells(fight,spells,meInfo(),'offense',{}).notes;
 const use=k=>()=>({events:fight.events[k]||[]});
 const runSims=()=>{const m=cap.you?withFight(use('you'),()=>combo(s,itemId)):first;let th=null;
  try{th=withFight(cap.enemy?use('enemy'):plan('enemy',foeOpts),()=>E.simulate(sState,itemId));}catch(e){th=null;}return [m,th];};
 let [mine,theirs]=runSims();
 if(!mine.ready)return {ready:false,reason:mine.reason};
 if(hasSpells&&theirs&&Array.isArray(theirs.events)&&['barrier','heal'].some(x=>spells.you.includes(x)||spells.enemy.includes(x))){
  let h=mine.startHp,foeLow=Infinity,foeEnd=Infinity;for(const x of mine.hits){h=Math.min(mine.target.maxHp,h-(x.damage||0)+(x.heal||0));if(h<.4*mine.target.maxHp&&!Number.isFinite(foeLow))foeLow=x.time;if(h<=0){foeEnd=x.time;break;}}
  const dead=theirs.events.find(e=>Number.isFinite(e.after)&&e.after<=0),endT=Math.min(foeEnd,dead?dead.time:Infinity);
  const e=theirs.events.find(e=>Number.isFinite(e.after)&&e.after<.4*theirs.maxHp);let youLow=e&&e.time<=endT?e.time:Infinity;if(foeLow>endT)foeLow=Infinity;
  const res=addSpells(fight,spells,meInfo(),'defense',{you:youLow,enemy:foeLow});spellNotes=[...spellNotes,...res.notes];
  if(Object.keys(res.summoners).length)sState={...s,summoners:res.summoners};
  [mine,theirs]=runSims();if(!mine.ready)return {ready:false,reason:mine.reason};
 }
 // Healing (League Wiki): life steal on basic attacks and omnivamp on all damage from items, Conqueror at
 // 12 stacks (8% of damage dealt, 5% ranged) and Grasp (1.3% of max health, 0.52% ranged). Each side's
 // heals come from the damage it really dealt, so both fights run again with them (twice, so heals that
 // make a fight longer also count the hits that follow).
 const ls=ids=>ids.reduce((a,x)=>a+(Number(E.ITEMS[x]&&E.ITEMS[x].lifesteal)||0),0)/100,ov=ids=>ids.reduce((a,x)=>a+(Number(E.ITEMS[x]&&E.ITEMS[x].omnivamp)||0),0)/100;
 const heal={you:{ls:ls(mine0),ov:ov(mine0),melee:hero.melee!==false,maxHp:null,total:0,parts:{}},enemy:{ls:ls(foeItems),ov:ov(foeItems),melee:foeMelee,maxHp:null,total:0,parts:{}}};
 const isAuto=h=>(h.id&&/^AUTO\d/.test(h.id))||h.title==='Basic attack';
 const HL=root.LabHeals||(typeof require==='function'?require('./data/ability_heals.js'):null);
 const foeT=E.threatStats(E.encounter(s).id)||{},foeRoster=(E.ROSTER_LIST||[]).find(x=>x.id===E.encounter(s).id)||{};
 const sideCtx={you:{portrait:hero.portrait,ranks:(cap.you&&cap.you.ranks)||s,level:st.level||s.level,ap:st.ap||0,ad:st.ad||0,baseAd:st.baseAd||0,bonusAd:st.bonusAd||0,bonusHp:st.bonusHp||0,items:mine0},
  enemy:{portrait:foeRoster.portrait||foeT.portrait||'',ranks:s,level:E.enemyLevel(s),ap:off.ap||0,ad:off.totalAd||0,baseAd:off.baseAd||0,bonusAd:off.bonusAd||0,bonusHp:(mine.target&&mine.target.itemHp)||0,items:foeItems}};
 sideCtx.you.id=hero.id;sideCtx.enemy.id=E.encounter(s).id;
 // Rank of an ability; one the duel does not cast (Aatrox's E passive) follows the usual skill order for the level.
 const rankOf=(C,L)=>{const r=Number(C.ranks&&C.ranks[{Q:'qRank',W:'wRank',E:'eSpellRank',R:'rRank'}[L]])||0;if(r)return r;
  const m=AB.get&&AB.get(C.id);if(m&&Object.values(m.spellKeys||{}).includes(L))return 0;
  const order=AB.skillOrderFor?String(AB.skillOrderFor(C.id,'auto')).slice(0,Math.max(1,Math.min(18,C.level))):'';return Math.min(L==='R'?3:5,order.split('').filter(x=>x===L).length);};
 // HP track of a side from the last run, to read missing health at any moment.
 const track=(k)=>{const pts=[];if(k==='you'){if(theirs&&Array.isArray(theirs.events))for(const e of theirs.events)if(Number.isFinite(e.after))pts.push([e.time,e.after]);return {start:theirs?theirs.startHp:0,max:theirs?theirs.maxHp:1,pts};}
  let hp=mine.startHp;for(const h of mine.hits){hp=Math.min(mine.target.maxHp,hp-(h.damage||0)+(h.heal||0));pts.push([h.time,hp]);}return {start:mine.startHp,max:mine.target.maxHp,pts};};
 const hpAt=(tr,time)=>{let v=tr.start;for(const [tt,h] of tr.pts){if(tt>time+1e-9)break;v=h;}return Math.max(0,v);};
 const healsFrom=(k,list,maxHp)=>{const H=heal[k],C=sideCtx[k],out=[],o=k==='you'?'enemy':'you';H.parts={};
  const evById=new Map((fight.events[k]||[]).map(e=>[e.id,e])),conq=new Set([...evById.values()].filter(e=>e.conqFull).map(e=>e.id));
  const add=(time,amt,why)=>{if(amt>0&&Number.isFinite(amt)){out.push({time,amount:amt});H.parts[why]=(H.parts[why]||0)+amt;}};
  const tr=track(k),foeMax=k==='you'?mine.target.maxHp:(theirs?theirs.maxHp:1),mrFactor=k==='you'?100/(100+Math.max(0,mine.target.mr||0)):100/(100+Math.max(0,st.mr||0));
  const specs=(HL&&HL.HEALS[C.portrait])||[],lsRe=HL&&HL.LIFESTEAL_ABILITIES[C.portrait];
  const ctx=(h,L)=>{const hpNow=hpAt(tr,h.time-1e-6),hp4=hpAt(tr,h.time-4);return {rank:L?rankOf(C,L):0,level:C.level,ap:C.ap,ad:C.ad,baseAd:C.baseAd,bonusAd:C.bonusAd,maxHp,bonusHp:C.bonusHp,hp:hpNow,missing:Math.max(0,maxHp-hpNow),missingPct:Math.max(0,1-hpNow/maxHp),hpPct:hpNow/maxHp,
   dealt:h.damage||0,raw:h.raw||0,foeMaxHp:foeMax,lost4:Math.max(0,(hp4-hpNow)/maxHp),title:h.title||'',melee:H.melee,ls:H.ls,mrFactor};};
  const casts=new Set(),windows=[],periodicNext={};
  const hits=list.filter(h=>!h.foeAction).sort((a,b)=>a.time-b.time);
  const amp=C.items.includes('visage')?1+HL.HEAL_AMP.visage:1;
  const add2=(time,amt,why)=>add(time,amt*amp,why);
  for(const h of hits){const d=h.damage||0,ev=evById.get(h.id)||{},auto=isAuto(h);
   if(d>0){const lsHit=auto&&h.type!=='magic'||(lsRe&&lsRe.test(h.title||''));if(H.ls&&lsHit)add2(h.time,d*H.ls,'Life steal');if(H.ov)add2(h.time,d*H.ov,'Omnivamp');if(conq.has(h.id))add2(h.time,d*(H.melee?.08:.05),'Conqueror');}
   if(h.title==='Grasp of the Undying')add2(h.time,(H.melee?.013:.0052)*maxHp,'Grasp of the Undying');
   for(const w of windows)if(h.time>=w.from&&h.time<=w.to&&d>0){const c=ctx(h,w.L);if(w.spec.ls&&auto)add2(h.time,d*w.spec.ls(c),w.spec.why);if(w.spec.share)add2(h.time,d*w.spec.share(c),w.spec.why);}
   for(const sp of specs){const hitMatch=(sp.auto&&auto)||sp.match.test(h.title||'');if(!hitMatch)continue;
    if(sp.letter&&!rankOf(C,sp.letter))continue;
    const c=ctx(h,sp.letter);
    if(sp.per==='hit'){if(d>0||sp.amt)add2(h.time+(sp.delay||0),sp.amt(c),sp.why);continue;}
    const castId=(ev.castKey||h.id||'')+'|'+sp.why;
    if(sp.per==='cast'){if(casts.has(castId))continue;casts.add(castId);const amt=sp.amt(c);if(sp.spread)for(const [dt,share] of sp.spread)add2(h.time+(sp.delay||0)+dt,amt*share,sp.why);else add2(h.time+(sp.delay||0),amt,sp.why);continue;}
    if(sp.per==='window'){if(casts.has(castId))continue;casts.add(castId);windows.push({from:h.time,to:h.time+sp.dur,spec:sp,L:sp.letter});continue;}
    if(sp.per==='periodic'){if(h.time<(periodicNext[sp.why]||0)||casts.has(castId))continue;casts.add(castId);periodicNext[sp.why]=h.time+sp.cd(c);add2(h.time,sp.amt(c),sp.why);}}}
  // Item heals.
  if(HL)for(const it of HL.ITEM_HEALS){if(!C.items.includes(it.id))continue;let next=-Infinity,afterSpell=false;
   for(const h of hits){const auto=isAuto(h),c=ctx(h,null);
    if(it.kind==='spellblade'){if(!auto&&h.title&&!/^RUNE|Ignite|Smite/.test(h.id||'')&&(evById.get(h.id)||{}).ability!==false)afterSpell=true;else if(auto&&afterSpell&&h.time>=next){add2(h.time,it.amt(c),it.name);afterSpell=false;next=h.time+it.cd;}}
    else if(it.kind==='firstAuto'){if(auto&&h.time>=next){add2(h.time,it.amt(c),it.name);next=h.time+it.cd;}}
    else if(it.kind==='every'){if(h.time>=next){add2(h.time,it.amt(c),it.name);next=h.time+it.cd;}}}}
  return out;};
 const anyHeal=true;
 if(anyHeal&&theirs&&Array.isArray(theirs.events)&&cap.you&&fight.events.you){
  const baseYou=fight.events.you;
  for(let pass=0;pass<2;pass++){
   const myH=healsFrom('you',mine.hits,theirs.maxHp),foeH=healsFrom('enemy',theirs.events.map(e=>({...e,type:e.damageType})),mine.target.maxHp);
   fight.events.you=[...baseYou,...foeH.map((h,i)=>({id:'FOEHEAL'+i,stateKey:'q',time:+h.time.toFixed(3),title:'Enemy healing',damageType:'true',raw:()=>0,ability:false,targetHeal:h.amount,foeAction:true,quiet:true}))].sort((a,b)=>a.time-b.time);
   sState={...sState,duelHeals:myH};
   [mine,theirs]=runSims();if(!mine.ready)return {ready:false,reason:mine.reason};if(!theirs||!Array.isArray(theirs.events))break;}
 }
 if(!theirs||!Array.isArray(theirs.events))return {ready:false,reason:'The enemy has no modeled combo for this matchup.'};
 const inc=theirs.events.filter(e=>!e.skipped&&(e.time>0||(e.damage||0)>0)&&Number.isFinite(e.after));
 let youDie=Infinity;
 if(theirs.dead){const dead=inc.filter(e=>e.after<=0);if(dead.length)youDie=(theirs.revived?dead[dead.length-1]:dead[0]).time;}
 let hp=mine.startHp,foeDie=Infinity;
 const out=mine.hits.map(h=>{hp=Math.min(mine.target.maxHp,hp-(h.damage||0)+(h.heal||0));return {...h,after:Math.max(0,hp)};});
 if(mine.coversTarget&&out.length)foeDie=out[out.length-1].time;
 const tie=youDie===foeDie&&Number.isFinite(youDie);
 const end=Math.min(youDie,foeDie);
 const youLanded=out.filter(h=>h.time<=end),theyLanded=inc.filter(e=>e.time<=end);
 const yourHp=theyLanded.length?Math.max(0,theyLanded[theyLanded.length-1].after):theirs.startHp;
 const foeHp=youLanded.length?youLanded[youLanded.length-1].after:mine.startHp;
 const winner=tie?'both':youDie<foeDie?'enemy':foeDie<youDie?'you':'none';
 const label=h=>(h.id&&/^AUTO\d/.test(h.id))||h.title==='Basic attack'?'Basic attack':h.title;
 const healed={you:theirs.duelHealed||0,enemy:youLanded.filter(h=>/^FOEHEAL/.test(h.id||'')).reduce((a,h)=>a+(h.heal||0),0),sources:{you:Object.keys(heal.you.parts),enemy:Object.keys(heal.enemy.parts)}};
 const timeline=[...youLanded.filter(h=>h.foeAction&&!/^FOEHEAL/.test(h.id||'')).map(h=>({side:'enemy',time:h.time,title:h.title,damage:0,hpLeft:null,note:true})),
  ...youLanded.filter(h=>!h.foeAction&&!(/^RUNE\d/.test(h.id||'')&&!(h.damage>0))).map(h=>({side:'you',time:h.time,title:label(h),damage:h.damage,hpLeft:h.after,item:!!h.item,recast:/#\d/.test(h.id||'')})),
  ...theyLanded.filter(e=>(e.damage||0)>0).map(e=>({side:'enemy',time:e.time,title:label(e)||e.id,damage:e.damage,hpLeft:Math.max(0,e.after),recast:/#\d/.test(e.id||'')}))].sort((a,b)=>a.time-b.time);
 for(const n of [...fight.notes,...spellNotes])if(n.time<=end+1e-9)timeline.push({side:n.side,time:n.time,title:n.title,damage:0,hpLeft:null,note:true});
 timeline.sort((a,b)=>a.time-b.time);
 const autoCount=timeline.filter(x=>x.title==='Basic attack').length;
 return {ready:true,winner,time:Number.isFinite(end)?end:null,yourHp,yourMaxHp:theirs.maxHp,foeHp,foeMaxHp:mine.target.maxHp,timeline,
  cancelledYou:out.length-youLanded.length,cancelledThem:inc.filter(e=>(e.damage||0)>0).length-theyLanded.filter(e=>(e.damage||0)>0).length,autoCount,approx:!!mine.approx,
  haste:{you:myAh,enemy:foeAh},runes:{you:myRunes,enemy:foeRunes,procs:runeCount},spells,healed,ccNotes:fight.notes.length,ccHits:timeline.filter(x=>/ · (stuns|knocks up|suppresses|charms|fears|puts to sleep|polymorphs|silences|taunts|berserks|roots|grounds|blinds) /.test(x.title)).length,recasts:{you:info.you?info.you.recasts:0,enemy:info.enemy?info.enemy.recasts:0},limit:DUEL_LIMIT};
}
function duelCompare(s){const current=duel(s,s.base),alternative=duel(s,s.test);
 if(!current.ready)return {ready:false,reason:current.reason};return {ready:true,current,alternative:alternative.ready?alternative:null};}
const API={SPELLS,igniteTotal,typicalSetup,sideTypical,runeSetup,spellSetup,resolveSpells,KEYSTONES,DAMAGE_RUNES,TARGETS,enemyStats,rankQ,rankR,inspect,compare,combo,comboCompare,duel,duelCompare};
root.LabOffense=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
