/* League Build Lab — champion passives and missing ultimate damage, patch 26.24.
 * Numbers are from the League Wiki ability data (Template:Data_<Champion>/<Ability>) for patch 26.24.
 * Each entry adds the passive's damage to that champion's combo, in BOTH directions (when the
 * champion is your enemy, and in My damage when you play it). Values the wiki gives as "A to B"
 * over levels 1 to 18 are interpolated by level and flagged as estimates.
 * Passives that only matter with allies, stealth, movement, crits, other targets or long fights
 * are not added; each champion's notes say what is and isn't counted.
 */
(function(root){
'use strict';
const A=root.LabAbilities||(typeof require==='function'?require('./ability_models.js'):null);
if(!A)throw new Error('Load ability_models.js before passive_models.js');
const LV=c=>Math.max(1,Math.min(18,Number(c&&c.level)||11));
const by=(a,b,c)=>a+(b-a)*(LV(c)-1)/17;
const AP=c=>c&&Number.isFinite(c.ap)?c.ap:0,BAD=c=>c&&Number.isFinite(c.bonusAd)?c.bonusAd:0,TAD=c=>c&&Number.isFinite(c.totalAd)?c.totalAd:0;
const P=(id,time,title,type,raw,approx=true)=>({id,stateKey:'pSpell',time:+time.toFixed(3),title,damageType:type,raw,ability:false,approx,passive:true});
const abil=ev=>ev.filter(e=>e.ability!==false&&!e.basicAttack);
const autos=ev=>ev.filter(e=>e.basicAttack);
// nth damaging hit (1-based) in time order, every `every` hits.
const everyNth=(ev,n,fn)=>{const out=[];ev.forEach((e,i)=>{if((i+1)%n===0)out.push(fn(e,i));});return out;};
const PASSIVES={
 aurora:{name:'Spirit Abjuration',add:(ev)=>everyNth(ev,3,(e,i)=>P('P'+i,e.time+.01,'Spirit Abjuration (3rd hit)','magic',(hp,maxHp,c)=>(.01+.027*AP(c)/100)*maxHp,false))},
 hwei:{name:'Signature of the Visionary',add:(ev)=>everyNth(abil(ev),2,(e,i)=>P('P'+i,e.time+.85,'Signature of the Visionary explosion','magic',(hp,maxHp,c)=>by(40,285,c)+.35*AP(c)))},
 irelia:{name:'Ionian Fervor',add:(ev)=>{const a=abil(ev);if(a.length<4)return [];const t=a[3].time;return autos(ev).filter(e=>e.time>t).map((e,i)=>P('P'+i,e.time+.01,'Ionian Fervor (max stacks) on-hit','magic',(hp,maxHp,c)=>by(10,61,c)+.20*BAD(c)));}},
 jarvaniv:{name:'Martial Cadence',add:(ev)=>{const f=autos(ev)[0];return f?[P('P0',f.time+.01,'Martial Cadence','physical',hp=>Math.max(20,.08*Math.max(0,hp)),false)]:[];}},
 ksante:{name:'Dauntless Instinct',add:(ev)=>{const a=abil(ev);if(!a.length)return [];const f=autos(ev).find(e=>e.time>a[0].time);return f?[P('P0',f.time+.01,'Dauntless Instinct (mark consumed)','physical',(hp,maxHp,c)=>12+by(.01,.02,c)*maxHp)]:[];}},
 lux:{name:'Illumination',add:(ev)=>{const out=[];let marked=false;for(const e of ev){
   if((e.stateKey==='r'||e.basicAttack)&&marked){out.push(P('P'+out.length,e.time+.01,'Illumination (mark consumed)','magic',(hp,maxHp,c)=>by(30,200,c)+.35*AP(c)));marked=false;}
   if(e.ability!==false&&!e.basicAttack)marked=true;}
  return out;}},
 poppy:{name:'Iron Ambassador',add:(ev)=>{const f=autos(ev)[0];return f?[P('P0',f.time+.01,'Iron Ambassador buckler','magic',(hp,maxHp,c)=>by(20,180,c))]:[];}},
 qiyana:{name:'Royal Privilege',add:(ev)=>ev.length?[P('P0',ev[0].time+.01,'Royal Privilege','physical',(hp,maxHp,c)=>by(15,83,c)+.25*BAD(c)+.30*AP(c))]:[]},
 sejuani:{name:'Fury of the North (Icebreaker)',add:(ev)=>{const r=ev.find(e=>e.stateKey==='r');if(!r)return [];const nxt=ev.find(e=>e.time>r.time);return [P('P0',(nxt?nxt.time:r.time+.5)+.01,'Icebreaker (frozen target)','magic',(hp,maxHp)=>.10*maxHp,false)];}},
 skarner:{name:'Threads of Vibration',add:(ev)=>{if(ev.length<3)return [];const t=ev[2].time;const out=[];for(let k=1;k<=4;k++)out.push(P('P'+k,t+k,'Threads of Vibration (Quaking)','magic',(hp,maxHp,c)=>by(.05,.09,c)*maxHp/4));return out;}},
 taric:{name:'Bravado',add:(ev)=>{const a=abil(ev);if(!a.length)return [];return autos(ev).filter(e=>e.time>a[0].time&&e.time<=a[0].time+5).slice(0,2).map((e,i)=>P('P'+i,e.time+.01,'Bravado empowered attack','magic',(hp,maxHp,c)=>25+(93-25)/17*(LV(c)-1),false));}},
 volibear:{name:'The Relentless Storm',add:(ev)=>{if(ev.length<5)return [];const t=ev[4].time;
  const claw=c=>{const L=Math.min(20,LV(c));let v=10;for(let l=1;l<=L;l++)v+=l<=3?1:l<=6?2:l<=13?3:4;return v;};
  return autos(ev).filter(e=>e.time>t).map((e,i)=>P('P'+i,e.time+.01,'Lightning Claws on-hit','magic',(hp,maxHp,c)=>claw(c)+.20*BAD(c)+.45*AP(c),false));}},
 sett:{name:'Pit Grit (Right Punch)',add:(ev)=>autos(ev).filter((e,i)=>i%2===1).map((e,i)=>P('P'+i,e.time+.01,'Right Punch','physical',(hp,maxHp,c)=>5+(90-5)/17*(LV(c)-1)+.55*BAD(c),false))},
 galio:{name:'Colossal Smash',add:(ev,s)=>{const f=autos(ev)[0];const mr=Number(s&&s.modelOptions&&s.modelOptions.galioMr!==undefined?s.modelOptions.galioMr:50)||0;return f?[P('P0',f.time+.01,'Colossal Smash','magic',(hp,maxHp,c)=>by(15,115,c)+TAD(c)+.40*AP(c)+.60*mr)]:[];}},
 orianna:{name:'Clockwork Windup',add:(ev)=>autos(ev).map((e,i)=>P('P'+i,e.time+.01,'Clockwork Windup on-hit','magic',(hp,maxHp,c)=>(by(10,50,c)+.15*AP(c))*(1+.15*Math.min(2,i))))}
};
// Ultimates that deal damage but were missing.
const ULTS={
 varus:{name:'Chain of Corruption',add:(ev,s)=>[{id:'R',stateKey:'r',time:Math.max(0,...ev.map(e=>e.time),0)+.4,title:'Chain of Corruption','damageType':'magic',raw:(hp,maxHp,c)=>[150,250,350][Math.max(1,Math.min(3,Number(s.rRank)||1))-1]+AP(c),ability:true}]},
 ksante:{name:'All Out',add:(ev,s)=>[{id:'R',stateKey:'r',time:Math.max(0,...ev.map(e=>e.time),0)+.4,title:'All Out','damageType':'physical',raw:()=>[80,115,150][Math.max(1,Math.min(3,Number(s.rRank)||1))-1],ability:true}]},
 belveth:{name:'Endless Banquet',add:(ev,s)=>{const r=Math.max(1,Math.min(3,Number(s.rRank)||1));return autos(ev).map((e,i)=>({id:'R'+(i?i:''),stateKey:'r',time:e.time+.01,title:'Endless Banquet true damage (hit '+(i+1)+')','damageType':'true',raw:(hp,maxHp,c)=>(i+1)*([2,4,6][r-1]+.03*BAD(c)),ability:false}));}}
};
const touched=[];
// Same rule as getEvents: the hit's toggle is on and its ability has a rank.
const live=(m,s,e)=>Boolean(s[e.stateKey])&&(m.noRanks||e.stateKey==='pSpell'||Number(s[e.stateKey+'Rank'])>0);
function ensureSlot(m,slot,key,name,label){
 m.slots=m.slots||[];if(!m.slots.includes(slot))m.slots=[...m.slots,slot];
 m.spellKeys={...(m.spellKeys||{}),[slot]:key};m.spellNames={...(m.spellNames||{}),[key]:(m.spellNames&&m.spellNames[key])||name};m.slotLabels={...(m.slotLabels||{}),[slot]:(m.slotLabels&&m.slotLabels[slot])||label};
}
for(const [id,def] of Object.entries(PASSIVES)){const m=A.MODELS[id];if(!m)continue;
 const probe=m.events({qRank:5,wRank:5,eSpellRank:5,rRank:3,q:1,w:1,eSpell:1,r:1,pSpell:1,modelOptions:{}},100,{level:11,ap:100,bonusAd:50,totalAd:150,baseAd:100});
 if(probe.some(e=>e.stateKey==='pSpell'))continue; // already has a passive
 const orig=m.events;m.events=(s,ap,ctx)=>{const base=orig(s,ap,ctx);const extra=def.add([...base].filter(e=>live(m,s,e)).sort((a,b)=>a.time-b.time),s,ap,ctx);return base.concat(extra);};
 ensureSlot(m,'pSpell','P',def.name,'Passive');m.pDefault=true;
 m.notes=(m.notes||'')+` Update: the ${def.name} passive is now included.`;touched.push(id);}
for(const [id,def] of Object.entries(ULTS)){const m=A.MODELS[id];if(!m)continue;
 const orig=m.events;m.events=(s,ap,ctx)=>{const base=orig(s,ap,ctx);return base.concat(def.add([...base].filter(e=>live(m,s,e)).sort((a,b)=>a.time-b.time),s,ap,ctx));};
 ensureSlot(m,'r','R',def.name,'Ult');m.notes=(m.notes||'')+` Update: ${def.name} damage is now included.`;touched.push(id+':R');}
// Passives that deal damage but are not added: the wiki does not give exact values at every level.
const NOT_ADDED={akshan:'Dirty Fighting',briar:'Crimson Curse',tahmkench:'An Acquired Taste',xinzhao:'Determination',rell:'Break the Mold',renataglasc:'Leverage',kayle:'Divine Ascent',mel:'Searing Brilliance'};
for(const [id,name] of Object.entries(NOT_ADDED)){const m=A.MODELS[id];if(m)m.notes=(m.notes||'')+` The ${name} passive is not included: the wiki does not give exact values at every level.`;}
const API={PASSIVES,ULTS,touched,NOT_ADDED};
root.LabPassives=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
