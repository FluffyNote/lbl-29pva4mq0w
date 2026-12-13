/* League Build Lab — damage passives and actives of items, patch 26.24.
 * Numbers are from the League Wiki item data (Module:ItemData) for patch 26.24.
 * Used in BOTH directions: for your combo against the enemy (My damage) and for the enemy's
 * combo against you (their items). The same function runs for whoever owns the items.
 *
 * Assumptions, shown to the user:
 *  - Energized items (Statikk Shiv, Rapid Firecannon, Stormrazor, Voltaic Cyclosword) start the
 *    fight fully charged.
 *  - Item actives that deal damage (Hydras, Stridebreaker, Gunblade, Rocketbelt) are used once
 *    at the start of the combo.
 *  - Spellblade procs on the first basic attack after an ability, then every 1.5 seconds.
 *  - Effects that need range, stealth or other targets (Horizon Focus, Umbral Glaive, Runaan's,
 *    cleave on other enemies) do nothing in a one-on-one fight and are left out.
 */
(function(root){
'use strict';
const rd=(melee,a,b)=>melee?a:b;
const byLv=(a,b,lv)=>a+(b-a)*(Math.max(1,Math.min(18,lv))-1)/17;
const krakenBase=lv=>lv<9?150:150+5*(Math.min(20,lv)-8);
// Spellblade items share one limit; the strongest owned one is used.
const SPELLBLADE={
 i3078:{name:'Trinity Force',type:'physical',raw:c=>2*c.baseAd},
 i3100:{name:'Lich Bane',type:'magic',raw:c=>.75*c.baseAd+.45*c.ap},
 i6662:{name:'Iceborn Gauntlet',type:'physical',raw:c=>1.5*c.baseAd},
 i3508:{name:'Essence Reaver',type:'physical',raw:c=>1.25*c.baseAd+50*Math.min(1,(c.crit||0)/100)},
 i3877:{name:'Bloodsong',type:'physical',raw:c=>c.baseAd,expose:true},
 i2510:{name:'Dusk and Dawn',type:'magic',raw:c=>.75*c.baseAd+.10*c.ap},
 i3057:{name:'Sheen',type:'physical',raw:c=>c.baseAd}
};
// Every basic attack.
const ONHIT={
 i3115:{name:"Nashor's Tooth",type:'magic',raw:c=>15+.15*c.ap},
 i3124:{name:"Guinsoo's Rageblade",type:'magic',raw:()=>30},
 i3302:{name:'Terminus',type:'magic',raw:c=>30+.10*c.bonusAd+.10*c.ap},
 i3153:{name:'Blade of the Ruined King',type:'physical',raw:(c,hp)=>rd(c.melee,.09,.06)*Math.max(0,hp)},
 i3748:{name:'Titanic Hydra',type:'physical',raw:c=>rd(c.melee,.01,.005)*c.maxHp}
};
// The first basic attack (fully Energized at fight start).
const ENERGIZED={
 i3087:{name:'Statikk Shiv',type:'magic',raw:()=>60},
 i3094:{name:'Rapid Firecannon',type:'magic',raw:()=>40},
 i3095:{name:'Stormrazor',type:'magic',raw:()=>100},
 i6699:{name:'Voltaic Cyclosword',type:'physical',raw:(c,hp)=>rd(c.melee,.08,.06)*Math.max(0,hp),abilityToo:true}
};
// Once, at the first ability that deals damage.
const ABILITY_ONCE={
 i6655:{name:"Luden's Echo",type:'magic',delay:0,raw:c=>150+.10*c.ap,note:'all 6 Echo stacks on one target'},
 i3871:{name:"Zaz'Zak's Realmspike",type:'magic',delay:.5,raw:(c,hp,maxHp)=>10+.15*c.ap+.03*maxHp},
 i2520:{name:'Bastionbreaker',type:'true',delay:0,raw:c=>rd(c.melee,40,20)+rd(c.melee,1.5,.75)*(c.lethality||0)}
};
// Once, at the first damage of any kind.
const FIRST_DAMAGE={
 i3145:{name:'Hextech Alternator',type:'magic',raw:()=>65}
};
// Actives used once at the start.
const ACTIVES={
 i3077:{name:'Tiamat (Crescent)',type:'physical',raw:c=>.75*c.totalAd},
 i3074:{name:'Ravenous Hydra (Ravenous Crescent)',type:'physical',raw:c=>.80*c.totalAd},
 i6698:{name:'Profane Hydra (Heretical Cleave)',type:'physical',raw:c=>.80*c.totalAd},
 i6631:{name:'Stridebreaker (Breaking Shockwave)',type:'physical',raw:c=>.80*c.totalAd},
 i3146:{name:'Hextech Gunblade (Lightning Bolt)',type:'magic',raw:c=>byLv(175,253,c.level)+.30*c.ap},
 i3152:{name:'Hextech Rocketbelt (Supersonic)',type:'magic',raw:c=>135+.15*c.ap}
};
// Immolate auras: a tick every second while you deal or take damage (lasts 3 s after the last hit).
const IMMOLATE={
 i3068:{name:'Sunfire Aegis (Immolate)',raw:c=>20+.015*(c.bonusHp||0)},
 i6664:{name:'Hollow Radiance (Immolate)',raw:c=>15+.01*(c.bonusHp||0)},
 i6660:{name:"Bami's Cinder (Immolate)",raw:()=>15}
};
// The first basic attack, with the effect assumed fully charged before the fight.
const CHARGED={
 i3084:{name:'Heartsteel (Colossal Consumption)',type:'physical',raw:c=>70+.06*c.maxHp},
 i3742:{name:"Dead Man's Plate (Shipwrecker)",type:'physical',raw:c=>40+c.baseAd}
};
// Burns: applied by ability damage, 3 seconds, refreshed by later abilities.
const BURNS={
 i6653:{name:"Liandry's Torment burn",type:'magic',every:.5,raw:(c,hp,maxHp)=>.01*maxHp},
 i2503:{name:'Blackfire Torch burn',type:'magic',every:.5,raw:c=>10+.01*c.ap},
 i2508:{name:'Fated Ashes burn',type:'magic',every:.5,raw:()=>2.5}
};
// Map catalog keys (which may be friendly names) onto wiki ids by item name.
function idsFor(keys,items){
 const byName={};for(const [k,v] of Object.entries(items||{}))if(v&&v.name)byName[k]=v;
 const out=new Set();
 for(const k of keys){if(!k||k==='none')continue;const it=byName[k];
  if(/^i\d+$/.test(k))out.add(k);
  if(it&&it.dd)out.add('i'+it.dd);
}
 return out;
}
const NAME_TO_ID={"Liandry's Torment":'i6653',"Riftmaker":'i4633',"Haunting Guise":'i3147',"Lord Dominik's Regards":'i3036',"Shadowflame":'i4645',"Black Cleaver":'i3071',"Bloodletter's Curse":'i8010',"Malignance":'i3118',"The Collector":'i6676',"Eclipse":'i6692',"Stormsurge":'i4646',"Spear of Shojin":'i3161',"Kraken Slayer":'i6672',"Hullbreaker":'i3181'};
function has(ids,name){return ids.has(NAME_TO_ID[name]);}

// Extra hits the items add to a combo. events: the champion's own hits, sorted by time.
// c: caster {ap,baseAd,bonusAd,totalAd,level,maxHp,melee,lethality,crit}
function procEvents(ids,c,events){
 const out=[];let n=0;
 const mk=(time,title,type,raw,extra={})=>({id:'ITEM'+(n++)+'_'+title.replace(/[^A-Za-z]/g,'').slice(0,12),stateKey:'item',time:+time.toFixed(3),title,damageType:type,raw,ability:false,itemProc:true,meditateEligible:false,...extra});
 const autos=events.filter(e=>e.basicAttack),abil=events.filter(e=>e.ability!==false&&!e.basicAttack);
 const t0=events.length?events[0].time:0;
 // Actives at the start.
 for(const [id,a] of Object.entries(ACTIVES))if(ids.has(id))out.push(mk(Math.max(0,t0-.02),a.name,a.type,(hp,maxHp)=>a.raw(c,hp,maxHp)));
 // Spellblade: first owned in priority order.
 const sbId=Object.keys(SPELLBLADE).find(id=>ids.has(id));
 if(sbId){const sb=SPELLBLADE[sbId];let ready=0,lastSpell=-1,usedSpell=-1;
  for(const e of events){
   if(e.ability!==false&&!e.basicAttack)lastSpell=e.time;
   if(e.basicAttack&&lastSpell>=0&&lastSpell>usedSpell&&e.time>=ready){usedSpell=lastSpell;ready=e.time+1.5;
    out.push(mk(e.time+.001,sb.name+' (Spellblade)',sb.type,(hp,maxHp)=>sb.raw(c,hp,maxHp),{exposeFor:sb.expose?4:0}));}}}
 // On-hit on every basic attack.
 for(const e of autos)for(const [id,o] of Object.entries(ONHIT))if(ids.has(id))out.push(mk(e.time+.002,o.name+' on-hit',o.type,(hp,maxHp)=>o.raw(c,hp,maxHp)));
 // Kraken Slayer: every third attack. Bonus grows with the target's missing health (up to +75%).
 if(has(ids,'Kraken Slayer'))autos.forEach((e,i)=>{if(i%3===2)out.push(mk(e.time+.003,'Kraken Slayer (Bring It Down)','physical',(hp,maxHp)=>rd(c.melee,1,.8)*krakenBase(c.level)*(1+.75*Math.min(1,Math.max(0,1-hp/maxHp)))));});
 // Hullbreaker: the fifth attack on a champion.
 if(has(ids,'Hullbreaker')&&autos[4])out.push(mk(autos[4].time+.003,'Hullbreaker (Skipper)','physical',()=>rd(c.melee,1.2,.84)*c.baseAd+rd(c.melee,.05,.035)*c.maxHp));
 // Energized: first attack (Voltaic also on the first ability).
 for(const [id,o] of Object.entries(ENERGIZED))if(ids.has(id)){const first=(o.abilityToo?events:autos)[0];if(first)out.push(mk(first.time+.004,o.name+' (Energized)',o.type,(hp,maxHp)=>o.raw(c,hp,maxHp)));}
 // Once at the first ability.
 if(abil.length)for(const [id,o] of Object.entries(ABILITY_ONCE))if(ids.has(id))out.push(mk(abil[0].time+o.delay+.005,o.name,o.type,(hp,maxHp)=>o.raw(c,hp,maxHp)));
 if(events.length)for(const [id,o] of Object.entries(FIRST_DAMAGE))if(ids.has(id))out.push(mk(events[0].time+.006,o.name,o.type,(hp,maxHp)=>o.raw(c,hp,maxHp)));
 // Burns, refreshed by each ability.
 for(const [id,b] of Object.entries(BURNS))if(ids.has(id)&&abil.length){
  const apps=abil.map(e=>e.time);const end=apps[apps.length-1]+3;
  for(let t=apps[0]+b.every;t<=end+1e-9;t+=b.every){if(apps.some(a=>a<t-1e-9&&t<=a+3+1e-9))out.push(mk(t,b.name,b.type,(hp,maxHp)=>b.raw(c,hp,maxHp),{tick:true}));}
 }
 // Immolate auras.
 if(events.length){const tEnd=events[events.length-1].time+3;for(const [id,o] of Object.entries(IMMOLATE))if(ids.has(id))for(let t=t0+1;t<=tEnd+1e-9;t+=1)out.push(mk(t,o.name,'magic',()=>o.raw(c),{tick:true}));}
 // Unending Despair: every 4 seconds in combat.
 if(ids.has('i2502')&&events.length){const tEnd=events[events.length-1].time+3;for(let t=t0+4;t<=tEnd+1e-9;t+=4)out.push(mk(t,'Unending Despair (Anguish)','magic',()=>.03*(c.bonusHp||0),{tick:true}));}
 // Zeke's Convergence: a 5-second storm after the ultimate.
 if(ids.has('i3050')){const r=events.find(e=>e.stateKey==='r');if(r)for(let k=1;k<=20;k++)out.push(mk(r.time+.25*k,"Zeke's Convergence (Frostfire Tempest)",'magic',()=>7.5,{tick:true}));}
 // Charged first attack.
 if(autos.length)for(const [id,o] of Object.entries(CHARGED))if(ids.has(id))out.push(mk(autos[0].time+.004,o.name,o.type,(hp,maxHp)=>o.raw(c,hp,maxHp)));
 // Malignance: the first ultimate hit leaves a zone, 3 seconds of ticks, and −10 MR.
 if(has(ids,'Malignance')){const r=events.find(e=>e.stateKey==='r');if(r)for(let k=1;k<=12;k++)out.push(mk(r.time+.25*k,'Malignance (Hatefog)','magic',()=>15+.0125*c.ap,{tick:true,mrFlatCut:10,mrCutFrom:r.time,mrCutTo:r.time+3}));}
 return out;
}

// Per-fight state for the effects that depend on what has happened so far.
function tracker(ids,c){
 const st={physStacks:0,magicStacks:0,abilityHits:0,exposeUntil:-1,mrCutUntil:-1,eclipseReady:0,eclipseLast:null,storm:false,dealt:[]};
 const T={
  // Multiplier on damage after resistances.
  amp(ev,time,targetHp,targetMaxHp,targetBonusHp,startTime){
   let m=1;const inCombat=Math.max(0,time-(startTime||0));
   if(has(ids,"Liandry's Torment"))m*=1+Math.min(.06,.02*Math.floor(inCombat));
   if(has(ids,'Haunting Guise'))m*=1+Math.min(.06,.02*Math.floor(inCombat));
   if(has(ids,'Riftmaker'))m*=1+Math.min(.08,.02*Math.floor(inCombat));
   if(has(ids,"Lord Dominik's Regards"))m*=1+Math.min(.15,.01*Math.max(0,targetBonusHp||0)/100);
   if(has(ids,'Spear of Shojin')&&ev.ability!==false&&!ev.basicAttack&&!ev.itemProc)m*=1+.03*Math.min(4,st.abilityHits);
   if(time<=st.exposeUntil)m*=1+rd(c.melee,.08,.05);
   if(has(ids,'Shadowflame')&&(ev.damageType==='magic'||ev.damageType==='true')&&targetHp<.4*targetMaxHp)m*=1.2;
   return m;
  },
  armorCut(){return has(ids,'Black Cleaver')?.06*Math.min(5,st.physStacks):0;},
  mrCutPct(){return has(ids,"Bloodletter's Curse")?.075*Math.min(4,st.magicStacks):0;},
  mrCutFlat(time){return time<=st.mrCutUntil?10:0;},
  // After a hit lands: update stacks, and return follow-up hits.
  after(ev,dealt,time,hpAfter,maxHp){
   const extra=[];
   if(ev.damageType==='physical'&&dealt>0)st.physStacks++;
   if(ev.damageType==='magic'&&ev.ability!==false&&!ev.itemProc&&!ev.basicAttack&&dealt>0)st.magicStacks++;
   if(ev.ability!==false&&!ev.basicAttack&&!ev.itemProc)st.abilityHits++;
   if(ev.exposeFor)st.exposeUntil=time+ev.exposeFor;
   if(ev.mrFlatCut)st.mrCutUntil=Math.max(st.mrCutUntil,ev.mrCutTo||time+3);
   if(dealt>0)st.dealt.push({time,amount:dealt});
   // Eclipse: two separate hits within 2 seconds.
   if(has(ids,'Eclipse')&&dealt>0&&!ev.tick&&!/Eclipse/.test(ev.title||'')){
    if(st.eclipseLast!==null&&time-st.eclipseLast<=2&&time>=st.eclipseReady){st.eclipseReady=time+6;st.eclipseLast=null;
     extra.push({id:'ITEM_ECLIPSE_'+time.toFixed(2),stateKey:'item',time:time+.001,title:'Eclipse (Ever Rising Moon)',damageType:'physical',raw:(hp,mh)=>rd(c.melee,.08,.05)*mh,ability:false,itemProc:true,meditateEligible:false});}
    else st.eclipseLast=time;}
   // Stormsurge: 25% of max health within 2.5 seconds, strike 2 seconds later.
   if(has(ids,'Stormsurge')&&!st.storm){const recent=st.dealt.filter(d=>d.time>=time-2.5).reduce((a,d)=>a+d.amount,0);
    if(recent>=.25*maxHp){st.storm=true;extra.push({id:'ITEM_STORMSURGE',stateKey:'item',time:time+2,title:'Stormsurge (Squall)',damageType:'magic',raw:()=>125+.10*c.ap,ability:false,itemProc:true,meditateEligible:false});}}
   const execute=has(ids,'The Collector')&&hpAfter>0&&hpAfter<.05*maxHp;
   return {extra,execute};
  }
 };
 return T;
}
const ALL={...SPELLBLADE,...ONHIT,...ENERGIZED,...ABILITY_ONCE,...FIRST_DAMAGE,...ACTIVES,...BURNS,...IMMOLATE,...CHARGED,i2502:1,i3050:1};
const SPECIAL=Object.values(NAME_TO_ID);
function modeledIds(){return [...new Set([...Object.keys(ALL),...SPECIAL])];}
// The defending champion's item defenses against a combo (used for the enemy in My damage).
// keys: item catalog keys the defender holds; d: {level, maxHp, bonusHp, bonusAd, mana, melee}; items: catalog.
function defender(keys,d,items,lifelineAmount){
 const has=k=>keys.includes(k);const st={shields:[],annul:keys.some(k=>items[k]&&items[k].limit==='Annul'),lifeUsed:false,revived:false};
 if(has('kaenic'))st.shields.push({label:'Kaenic Rookern shield',types:['magic'],left:.15*d.maxHp,until:Infinity});
 const lifeKey=keys.find(k=>items[k]&&items[k].limit==='Lifeline'&&items[k].lifeline);
 const D={
  notes:[],
  // A spell shield blocks the first ability.
  blocks(ev){if(st.annul&&ev.ability!==false&&!ev.basicAttack&&!ev.itemProc&&!ev.tick){st.annul=false;D.notes.push('Spell shield blocked '+ev.title);return true;}return false;},
  // Damage after the defender's shields and reductions.
  absorb(ev,dealt,time,hp,start){
   let x=dealt;
   if(has('i3082')&&ev.basicAttack){const cut=Math.min(15,.2*x);x-=cut;}
   if(!st.lifeUsed&&lifeKey&&hp-x<.3*d.maxHp){const L=items[lifeKey].lifeline;st.lifeUsed=true;
    const amt=lifelineAmount?lifelineAmount(lifeKey,{level:d.level},{champion:{melee:d.melee},bonusAd:d.bonusAd,bonusHp:d.bonusHp}):0;
    if(amt>0){st.shields.push({label:items[lifeKey].name+' Lifeline',types:L.types,left:amt,until:time+(L.duration||3)});D.notes.push(items[lifeKey].name+' Lifeline shield '+Math.round(amt));}}
   if(!st.lifeUsed&&has('seraph')&&hp-x<.3*d.maxHp){st.lifeUsed=true;const amt=.18*(d.mana||0);st.shields.push({label:"Seraph's Embrace Lifeline",types:['magic','physical','true'],left:amt,until:time+3});D.notes.push("Seraph's Embrace Lifeline shield "+Math.round(amt));}
   for(const sh of st.shields){if(x<=0)break;if(time>sh.until||sh.left<=0||!sh.types.includes(ev.damageType||'magic'))continue;const take=Math.min(sh.left,x);sh.left-=take;x-=take;}
   return x;
  },
  // Guardian Angel: once, back to 50% of base health.
  revive(hp,baseHp){if(hp<=0&&has('guardian')&&!st.revived){st.revived=true;D.notes.push('Guardian Angel revived them');return .5*baseHp;}return null;},
  resistMult(time,start){return has('jaksho')&&time>=start+5?1.3:1;}
 };
 return D;
}
const API={idsFor,procEvents,tracker,defender,modeledIds,NAME_TO_ID};
root.LabItemPassives=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
