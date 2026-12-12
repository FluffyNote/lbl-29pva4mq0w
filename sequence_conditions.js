/* League Build Lab — explicit conditions for the selected hit sequence.
   A follow-up packet is USER-SPECIFIED raw physical damage, not an enemy auto
   calculation; shields are only considered ready when expressly selected. */
(function(root){
'use strict';
const SHIELD_STATES=Object.freeze(['prepared','unavailable']);
const FOLLOWUP_PRESETS=Object.freeze([0,150,300,500]);
function shieldState(value){return SHIELD_STATES.includes(value)?value:'prepared';}
function followUpValue(value){const n=Number(value);return FOLLOWUP_PRESETS.includes(n)?n:0;}
function additionalEvents(s){
 const rawPhysical=followUpValue(s?.physicalFollowUp);
 return rawPhysical?[{id:'FOLLOW_UP',stateKey:'followUp',time:2.8,
  title:'Hypothetical follow-up hit',damageType:'physical',
  raw:()=>rawPhysical,meditateEligible:false,hypothetical:true}]:[];
}
const API={SHIELD_STATES,FOLLOWUP_PRESETS,shieldState,followUpValue,additionalEvents};
root.LabSequence=API;
if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
