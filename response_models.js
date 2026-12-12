/* League Build Lab — Survive, then respond. Focused patch 26.21 experiment.
 * Post-burst response is a CONDITIONAL opportunity, not an outcome of a duel.
 * No enemy retaliation, crowd control, animation timing or kill probability.
 * A discrete auto sequence uses estimated attack rate; ability modes remain
 * independent single-hit counterfactuals, never added to the auto sequence. */
(function(root){
'use strict';
const E=root.LabEngine||(typeof require==='function'?require('./engine.js'):null);
const O=root.LabOffense||(typeof require==='function'?require('./offense_models.js'):null);
if(!E||!O)throw new Error('Load engine and offense_models before response_models');
const WINDOWS=Object.freeze([1,2,4]);
const BUFFERS=Object.freeze([0,100,300]);
const MODES=Object.freeze(['autos','q','r']);
function windowValue(x){const n=Number(x);return WINDOWS.includes(n)?n:2;}
function bufferValue(x){const n=Number(x);return BUFFERS.includes(n)?n:0;}
function modeValue(x){return MODES.includes(x)?x:'autos';}
function availableModes(s){
 const out=O.inspect(s,s.base);
 if(!out.ready)return ['autos'];
 return ['autos',...out.actions.filter(a=>a.id==='q'||a.id==='r').map(a=>a.id)];
}
function side(state,itemId,options){
 const incoming=E.simulate(state,itemId);
 const offense=O.inspect(state,itemId);
 if(!offense.ready)throw new Error(offense.reason);
 const passesSurvival=incoming.hp>0;
 const meetsBuffer=passesSurvival&&incoming.hp+1e-8>=options.buffer;
 const actionId=options.mode==='autos'?'auto':options.mode;
 const attack=offense.actions.find(a=>a.id===actionId);
 if(!attack)throw new Error('Selected action is not modeled: '+actionId);
 const rate=E.autoSample({...state,window:1},itemId).hitCount;
 const events=[];
 if(options.mode==='autos'){
  const maximum=Math.min(40,Math.max(0,Math.floor(options.seconds*rate+1e-9)));
  for(let i=1;i<=maximum;i++){
   events.push({id:'AUTO_'+i,label:'Basic attack '+i,seconds:i/rate,
    rawComponents:attack.parts.map(p=>({label:p.label,type:p.type,damage:p.damage,raw:p.raw})),
    damage:attack.total});
  }
 }else{
  events.push({id:actionId.toUpperCase(),label:attack.label,seconds:null,
   rawComponents:attack.parts.map(p=>({label:p.label,type:p.type,damage:p.damage,raw:p.raw})),
   damage:attack.total});
 }
 const potential=events.reduce((acc,e)=>acc+e.damage,0);
 return {
  itemId,itemName:E.ITEMS[itemId].name,incomingHp:incoming.hp,dead:incoming.dead,
  passesSurvival,meetsBuffer,buffer:options.buffer,damage:meetsBuffer?potential:0,
  theoreticalDamage:potential,attackRate:rate,events:meetsBuffer?events:[],plannedHits:events.length,
  perHit:attack.total,parts:attack.parts,baseStartHp:incoming.startHp,
  healthLabel:incoming.hp>0?'Survives opening':'Falls in opening',
  status:!passesSurvival?'Falls before response':!meetsBuffer?'Below chosen HP buffer':'Meets response conditions'
 };
}
function inspect(state,requested={}){
 const opts={seconds:windowValue(requested.seconds),buffer:bufferValue(requested.buffer),mode:modeValue(requested.mode)};
 const support=E.getSupport(state);
 if(!support.ready)return {ready:false,reason:support.reason,options:opts};
 const valid=availableModes(state);
 if(!valid.includes(opts.mode))opts.mode='autos';
 const currentO=O.inspect(state,state.base),testO=O.inspect(state,state.test);
 if(!currentO.ready||!testO.ready)return {ready:false,reason:currentO.reason||testO.reason,options:opts};
 const current=side(state,state.base,opts),alternative=side(state,state.test,opts);
 const variants=[current,alternative];
 let interpretation;
 if(!current.passesSurvival&&!alternative.passesSurvival)interpretation='Both builds fall before the response window. Neither gets an estimated follow-up in this selected sequence.';
 else if(!current.meetsBuffer&&alternative.meetsBuffer)interpretation=`Only ${alternative.itemName} meets your selected survival and HP-buffer condition. Its response estimate is conditional on being able to act afterward.`;
 else if(current.meetsBuffer&&!alternative.meetsBuffer)interpretation=`Only ${current.itemName} meets your selected survival and HP-buffer condition. Offensive potential alone would hide this difference.`;
 else if(!current.meetsBuffer&&!alternative.meetsBuffer)interpretation='Neither build meets the chosen HP safety buffer. A buffer is your filter, not a game rule preventing attacks.';
 else if(Math.abs(alternative.damage-current.damage)<1e-8)interpretation='Both builds meet the condition and have equal modeled response damage under this selected action.';
 else interpretation=`Both builds meet your condition. ${alternative.damage>current.damage?alternative.itemName:current.itemName} has the higher modeled response damage under this one-action assumption.`;
 return {ready:true,options:opts,validModes:valid,current,alternative,variants,
  deltaDamage:alternative.damage-current.damage,
  interpretation,player:E.player(state).name,opponent:E.encounter(state).name,
  caveat:'This is an opportunity after the selected incoming sequence, not a duel result. The target has base level-scaled armor/MR and no items, shields or passive defenses. A discrete basic-attack schedule assumes uninterrupted attacks, first hit after one attack interval, and no attack resets, travel, animation windup, Double Strike or proc chains. Q and R are separate isolated-hit alternatives, not cast-and-auto combos. Actual ability use can be blocked by crowd control, positioning or cooldowns. HP buffer is a user preference, not an ability lock.'};
}
const API={WINDOWS,BUFFERS,MODES,windowValue,bufferValue,modeValue,availableModes,inspect};
root.LabResponse=API;
if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
