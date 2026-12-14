/* League Build Lab — full-build context, patch 26.24 item catalog.
 * One decision item (current/test) + up to five shared slots. Bot quest completion unlocks a
 * dedicated seventh, boots-only slot. Mid quest boots consume a normal slot, even when equipped
 * from the role-quest settings.
 *
 * Legality rules enforced here (Summoner's Rift):
 *  - six slots including boots; one pair of boots
 *  - legendary items are unique; components (REPEATABLE) may repeat
 *  - one starter item (Doran's / Dark Seal)
 *  - one item per unique-passive group: Lifeline, Annul, Stasis, Fatality, Immolate
 *  - a shared item may not duplicate or share a limit group with EITHER compared item, because
 *    both branches must be legal builds for the comparison to be fair.
 */
(function(root){
'use strict';
const Q=root.LabRoleQuests||(typeof require==='function'?require('./role_quests.js'):null);
if(!Q)throw Error('Load role_quests.js before inventory.js');
const DATA=root.LabItemData||(typeof require==='function'?require('./data/items.js'):null);
if(!DATA)throw Error('Load data/items.js before inventory.js');
const BOOT_PREFIX='boot:';
const STAT_KEYS=['hp','mr','armor','ad','ap','as','crit','lethality','armorPenPct','magicPenFlat','magicPenPct','ah','mana','onHit','onHitPhysical'];
const EMPTY=()=>Array(5).fill('none');
function isBoot(id){return typeof id==='string'&&id.startsWith(BOOT_PREFIX)&&Q.normalizeBoot(id.slice(5))===id.slice(5)&&id!=='boot:none';}
function bootId(id){return isBoot(id)?id.slice(5):'none';}
function canBotSlot(s){return Q.status(s,'player').role==='bot'&&Q.status(s,'player').completed;}
function midBoot(s){return Q.status(s,'player').role==='mid'?Q.status(s,'player').bootId:'none';}
function maxShared(s){return midBoot(s)==='none'?5:4;}
const repeatable=id=>DATA.REPEATABLE.has(id);
// Basic and epic components (Amplifying Tome, Sapphire Crystal, Kindlegem…) can be bought any number
// of times. Only legendary items, boots and starters are limited to one.
const canRepeat=(id,items)=>repeatable(id)||((items&&items[id])||DATA.ITEMS[id]||{}).kind==='component';
const limitOf=(id,items)=>(items&&items[id]&&items[id].limit)||null;
const isStarter=id=>DATA.STARTERS.has(id);
// Would adding `key` conflict with an already-selected item `other`?
function conflicts(key,other,items){
 if(key==='none'||other==='none'||!key||!other)return false;
 if(isBoot(key)||isBoot(other))return isBoot(key)&&isBoot(other);
 if(key===other)return !canRepeat(key,items);
 const a=limitOf(key,items),b=limitOf(other,items);
 if(a&&b&&a===b)return true;
 if(isStarter(key)&&isStarter(other))return true;
 return false;
}
function normalized(s,items){
 const allowed=items||{};
 const input=Array.isArray(s?.sharedItems)?s.sharedItems:EMPTY();
 const output=EMPTY();
 const branches=[s?.base,s?.test].filter(x=>typeof x==='string'&&x!=='none');
 for(let i=0;i<maxShared(s);i++){
  const raw=typeof input[i]==='string'?input[i]:'none';
  const key=isBoot(raw)?raw:(Object.hasOwn(allowed,raw)?raw:'none');
  if(key==='none')continue;
  if(isBoot(key)&&(midBoot(s)!=='none'||canBotSlot(s)))continue;
  if(branches.some(b=>conflicts(key,b,allowed)))continue;
  if(output.some(o=>conflicts(key,o,allowed)))continue;
  output[i]=key;
 }
 const dedicated=canBotSlot(s)?Q.normalizeBoot(s.botBoot):'none';
 return {shared:output,botBoot:dedicated,midBoot:midBoot(s),hasBotSlot:canBotSlot(s),maxShared:maxShared(s)};
}
function installed(s,branchId,items){
 const n=normalized(s,items);
 return [branchId,...n.shared.filter(x=>x!=='none')];
}
function summary(s,branchId,items){
 const n=normalized(s,items);
 const ids=installed(s,branchId,items);
 const raw=Object.fromEntries([...STAT_KEYS,'cost'].map(k=>[k,0]));
 const addBoot=b=>{for(const k of STAT_KEYS)raw[k]+=Number(b[k])||0;};
 for(const key of ids){
  if(isBoot(key)){addBoot(Q.BOOTS[bootId(key)].base);continue;}
  const item=items[key];if(!item)continue;
  for(const k of STAT_KEYS)raw[k]+=Number(item[k])||0;
  raw.cost+=Number(item.cost)||0;
 }
 if(n.hasBotSlot&&n.botBoot!=='none')addBoot(Q.BOOTS[n.botBoot].base);
 const sharedBoot=n.shared.find(isBoot);
 return {...n,ids,stats:raw,filled:ids.filter(x=>x!=='none').length+(n.midBoot!=='none'?1:0)+(n.hasBotSlot&&n.botBoot!=='none'?1:0),
  maxSlots:n.hasBotSlot?7:6,
  equippedBoot:n.midBoot!=='none'?n.midBoot:n.hasBotSlot?n.botBoot:(sharedBoot?bootId(sharedBoot):'none'),
  bootSource:n.midBoot!=='none'?'mid':n.hasBotSlot&&n.botBoot!=='none'?'bot':sharedBoot?'shared':'none'};
}
// Reason string when an item cannot go in a slot (null = allowed).
function selectionProblem(s,slot,id,items){
 if(!Number.isInteger(slot)||slot<0||slot>=5)return 'Unknown slot.';
 if(slot>=maxShared(s))return 'This slot holds your Mid quest boots.';
 if(id==='none')return null;
 if(!isBoot(id)&&!Object.hasOwn(items,id))return 'Unknown item.';
 if(isBoot(id)&&(midBoot(s)!=='none'||canBotSlot(s)))return 'Your boots are already in the role-quest slot.';
 for(const b of [s.base,s.test]){if(b&&b!=='none'&&conflicts(id,b,items))return conflictReason(id,b,items);}
 const shared=normalized(s,items).shared;
 for(let i=0;i<shared.length;i++){if(i!==slot&&conflicts(id,shared[i],items))return conflictReason(id,shared[i],items);}
 return null;
}
function conflictReason(a,b,items){
 const name=x=>isBoot(x)?Q.BOOTS[bootId(x)].name:(items[x]?.name||x);
 if(isBoot(a)&&isBoot(b))return 'Only one pair of boots.';
 if(a===b)return name(a)+' is unique.';
 const g=limitOf(a,items);if(g&&g===limitOf(b,items))return `Only one ${g} item: ${name(b)} already has it.`;
 if(isStarter(a)&&isStarter(b))return 'Only one starter item.';
 return 'Not allowed together.';
}
function validateSelection(s,slot,id,items){return selectionProblem(s,slot,id,items)===null;}
const API={EMPTY,STAT_KEYS,isBoot,bootId,canBotSlot,midBoot,maxShared,normalized,installed,summary,validateSelection,selectionProblem,conflicts,conflictReason,canRepeat};
root.LabInventory=API;
if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
