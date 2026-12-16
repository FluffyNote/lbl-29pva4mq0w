(function(){
'use strict';
const E=window.LabEngine;
const Q=E.QUESTS,I=E.INVENTORY;
const O=window.LabOffense;
if(!O)throw new Error('Missing outgoing ability models: offense_models.js');
const T=window.LabTradeoffs;
if(!T)throw new Error('Missing trade-off models: tradeoff_models.js');
const S=window.LabSequence,R=window.LabReliability,B=window.LabResponse;
if(!S||!R||!B)throw new Error('Missing sequence, reliability or response models.');
const $=id=>document.getElementById(id);
const fmt=n=>Math.round(n).toLocaleString('en-US');
const signed=n=>(n>0?'+':'')+fmt(n);
const safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// A fresh visit starts blank: level 1 for both champions, base stats only, no items, no quests,
// no enemy AP/AD. Saved experiments, share links and your last session still open as they were.
const FRESH=(()=>{const f={...E.DEFAULT,playerPicked:false,opponentPicked:false,enemyItems:[],level:1,veigarLevel:1,ap:0,enemyBonusAd:0,hpPct:100,base:'none',test:'none',gold:0,sharedItems:E.INVENTORY.EMPTY(),build:Array(6).fill('none'),swapSlot:0,jungle:{pet:'none',stage:0,smite:true},enemyGear:[],modelOptions:{},runes:{},summoners:{},consumables:{},defUse:{}};
 const m=E.ABILITIES.get(f.opponent);Object.assign(f,E.ABILITIES.autoRanks(f.opponent,1));if(m)for(const sl of m.slots||[])f[sl]=sl!=='pSpell'||!!m.pDefault;return f;})();
let s={...FRESH};let view='lab';
const A=E.ABILITIES;
const DD='https://ddragon.leagueoflegends.com/cdn/'+E.DD_PATCH;
// Bundled patch artwork (assets/), inlined as data URIs in the standalone build; Riot CDN as last resort.
function img(kind,id){const k=kind+'/'+id;return (window.LAB_IMAGES&&window.LAB_IMAGES[k])||('assets/'+k+'.webp');}
function imgFallback(el,kind,id){if(!el.dataset.cdn){el.dataset.cdn='1';el.src=`${DD}/img/${kind}/${id}.png`;}else el.style.display='none';}
window.__labImgFallback=imgFallback;
function autoRanks(){return A.autoRanks(E.encounter(s).id,E.enemyLevel(s));}
function rankCap(letter,lv){return letter==='R'?(lv>=16?3:lv>=11?2:lv>=6?1:0):Math.min(5,Math.ceil(lv/2));}
function rankedSlots(enemy){return enemy.noRanks?[]:(enemy.slots||['q','w','r']).filter(x=>x!=='pSpell');}
function adThreat(enemy=E.encounter(s)){return (enemy.scales||['ap'])[0]==='bonusAd';}
function powerKey(){return adThreat()?'enemyBonusAd':'ap';}
function modelOptions(enemy=E.encounter(s)){return enemy.options||(A.get(enemy.id)||{}).options||[];}
function validRanks(state){const enemy=E.encounter(state),lv=E.enemyLevel(state);let sum=0;
 for(const slot of rankedSlots(enemy)){const r=Number(state[slot+'Rank'])||0;if(r<0||r>rankCap(enemy.spellKeys[slot],lv))return false;sum+=r;}
 return sum<=lv;}
let modalTarget=null;let toastTimer=null;let result=null;let tradeoffMargin=0;
let responseSeconds=2,responseBuffer=0,responseMode='autos',responseSide='test',responseHitIndex=0;
const icons={wits:'⚔',maw:'◆',kaenic:'◈',force:'❖',helm:'⬡',hex:'✦',negatron:'◉',mantle:'◇',ruby:'♥',longsword:'⌁',dagger:'⚔',none:'+'};
const KIND_GLYPH={support:'✚',defense:'◈',damage:'⚔',mage:'✦',starter:'⬡',component:'◇',hybrid:'◆',neutral:'+'};
const MODEL_BADGE={full:['Modeled','Every combat effect of this item that matters here is simulated.'],partial:['Partly modeled','Stats plus the listed effect; some passives are not simulated.'],stats:['Stats only','Only the item statistics are simulated; its passive is not.']};
function badge(id){const mk=E.itemModel(id),m=MODEL_BADGE[mk];return `<span class="model-badge ${safe(mk)}" title="${safe(m[1])}">${safe(m[0])}</span>`;}
function itemVisual(id){const item=E.ITEMS[id]||E.ITEMS.none;return `<div class="item-symbol ${item.kind}"><span>${icons[id]||KIND_GLYPH[item.kind]||'✦'}</span>${item.dd?`<img src="${img('item',item.dd)}" loading="lazy" alt="" onerror="window.__labImgFallback(this,'item','${item.dd}')">`:''}</div>`;}
function toast(msg){let el=$('toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3000)}
const STATE_KEYS=['autoSig','autoInfo','playerPicked','opponentPicked','enemyItems','build','swapSlot','jungle','player','opponent','level','veigarLevel','enemyLevelLinked','ap','enemyBonusAd','hpPct','q','w','r','eSpell','pSpell','meditate','base','test','qRank','wRank','rRank','eSpellRank','gold','window','ult','e','enemyHpPct','tab','enemyGear','modelOptions','garenW','defUse','zhonyaAt','locketAt','runes','summoners','consumables','inCombat','forceStacks','skillOrder'];
function modelState(){const out={patch:E.PATCH};for(const k of STATE_KEYS)out[k]=s[k];
 return {...out,shieldState:S.shieldState(s.shieldState),physicalFollowUp:S.followUpValue(s.physicalFollowUp),playerRole:Q.normalizeRole(s.playerRole),enemyRole:Q.normalizeRole(s.enemyRole),playerQuest:!!s.playerQuest,enemyQuest:!!s.enemyQuest,playerBoot:Q.normalizeBoot(s.playerBoot),enemyBoot:Q.normalizeBoot(s.enemyBoot),playerTeleportShield:!!s.playerTeleportShield,sharedItems:[...I.normalized(s,E.ITEMS).shared],botBoot:I.normalized(s,E.ITEMS).botBoot};}
// Normalises any saved/shared/imported state, including v1 (patch 26.21) codes.
function fixState(raw){
 const legacy=raw&&typeof raw==='object'&&!Object.hasOwn(raw,'eSpell');
 if(legacy)s.eSpell=false; // v1 codes never included Ahri E; keep their result unchanged.
 s.opponent=E.encounter(s).id;s.player=E.player(s).id;if(s.player!=='yi')s.meditate='none';
 s.ap=E.apValue(s.ap,E.DEFAULT.ap);s.enemyBonusAd=E.apValue(s.enemyBonusAd,0);
 s.shieldState=S.shieldState(s.shieldState);s.physicalFollowUp=S.followUpValue(s.physicalFollowUp);
 if(!E.ITEMS[s.base])s.base='wits';if(!E.ITEMS[s.test])s.test='maw';
 {const g=E.gearList(s);if(g.length){const it=Array.isArray(s.enemyItems)?[...s.enemyItems]:[];for(const k of g){const id=k==='sorcs'?'boot:sorcs':k;if(it.includes(id))continue;const free=it.indexOf('none');if(free>=0)it[free]=id;else if(it.length<E.ENEMY_SLOTS)it.push(id);}s.enemyItems=it;}}
 s.enemyGear=[];s.enemyItems=E.enemyItems(s);s.modelOptions=s.modelOptions&&typeof s.modelOptions==='object'&&!Array.isArray(s.modelOptions)?{...s.modelOptions}:{};
 if(!Array.isArray(s.sharedItems))s.sharedItems=I.EMPTY();
 // Your own six items. Older saves and links kept the compared item in slot 1 and the rest after it.
 if(!Array.isArray(s.build))s.build=[s.base||'none',...s.sharedItems];
 s.build=Array.from({length:6},(_,i)=>{const x=s.build[i];return typeof x==='string'&&(I.isBoot(x)||Object.hasOwn(E.ITEMS,x))?x:'none';});
 s.swapSlot=Number.isInteger(s.swapSlot)&&s.swapSlot>=0&&s.swapSlot<6?s.swapSlot:0;
 {const J=s.jungle&&typeof s.jungle==='object'?s.jungle:{};s.jungle={pet:['scorch','moss','gust'].includes(J.pet)?J.pet:'none',stage:[0,1,2].includes(J.stage)?J.stage:0,smite:J.smite!==false};
  // Jungle pets belong to junglers only: an older link with a pet and no position becomes Jungle; any other position drops the pet.
  if(s.jungle.pet!=='none'){const r=Q.normalizeRole(s.playerRole);if(r==='none')s.playerRole='jungle';else if(r!=='jungle'){s.build=s.build.map(x=>['i1101','i1102','i1103','i1105','i1106','i1107'].includes(x)?'none':x);s.jungle={pet:'none',stage:0,smite:true};}}}
 s.forceStacks=E.clamp(s.forceStacks,0,8);s.inCombat=!!s.inCombat;s.enemyLevelLinked=s.enemyLevelLinked!==false;
 for(const k of ['zhonyaAt','locketAt','garenW'])if(typeof s[k]!=='string')s[k]='none';
 if(!s.consumables||typeof s.consumables!=='object'||Array.isArray(s.consumables))s.consumables={};else for(const [k,v] of Object.entries(s.consumables))if(typeof v!=='string')delete s.consumables[k];
 if(!s.summoners||typeof s.summoners!=='object'||Array.isArray(s.summoners))s.summoners={};else for(const [k,v] of Object.entries(s.summoners))if(typeof v!=='string')delete s.summoners[k];
 if(!s.runes||typeof s.runes!=='object'||Array.isArray(s.runes))s.runes={};else for(const [k,v] of Object.entries(s.runes))if(typeof v!=='string')s.runes[k]=String(v);
 if(!s.defUse||typeof s.defUse!=='object'||Array.isArray(s.defUse))s.defUse={};else for(const [k,v] of Object.entries(s.defUse))if(typeof v!=='string')delete s.defUse[k];
 if(!validRanks(s))Object.assign(s,autoRanks());
}
function adopt(data){s={...E.DEFAULT,sharedItems:I.EMPTY()};for(const k of Object.keys(E.DEFAULT))if(Object.hasOwn(data,k))s[k]=data[k];for(const k of ['playerPicked','opponentPicked'])if(Object.hasOwn(data,k))s[k]=data[k]!==false;for(const k of ['build','swapSlot','jungle'])if(Object.hasOwn(data,k))s[k]=data[k];fixState(data);}
function encodeState(a){return btoa(unescape(encodeURIComponent(JSON.stringify(a)))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');}
function decodeState(st){try{return JSON.parse(decodeURIComponent(escape(atob(st.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-st.length%4)%4)))))}catch{return null}}
function restoreState(){try{let hash=location.hash;let v=hash.startsWith('#experiment=')?decodeState(hash.slice(12)):null;if(!v){v=JSON.parse(localStorage.getItem('lbl:last')||'null');if(v&&typeof v==='object'&&!Object.hasOwn(v,'playerPicked'))v=null;}if(v&&typeof v==='object'){adopt(v);if(hash.startsWith('#experiment='))s.autoSig=autoSigNow();}}catch{}}
// Your build never changes when you compare: the compared slot's item is "current", the
// experiment replaces only that slot, and the other slots count for both results.
function midReserved(slot){return I.midBoot(s)!=='none'&&slot===5;}
function syncBuild(t=s){
 if(!Array.isArray(t.build)||t.build.length!==6)t.build=Array.from({length:6},(_,i)=>(t.build||[])[i]||'none');
 if(midReserved(t.swapSlot)||I.isBoot(t.build[t.swapSlot])){const free=t.build.findIndex((x,i)=>!I.isBoot(x)&&!midReserved(i));t.swapSlot=free<0?0:free;}
 const cur=t.build[t.swapSlot];t.base=cur&&!I.isBoot(cur)&&E.ITEMS[cur]?cur:'none';
 const rest=t.build.filter((_,i)=>i!==t.swapSlot&&!midReserved(i));
 t.sharedItems=Array.from({length:5},(_,i)=>rest[i]||'none');
 return t;
}
function buildProblem(slot,id){
 if(id==='none')return null;
 if(midReserved(slot))return 'This slot holds your Mid quest boots';
 if(I.isBoot(id)){if(slot===s.swapSlot)return 'Boots can\'t be the compared slot';if(I.midBoot(s)!=='none'||I.canBotSlot(s))return 'Your boots are in the role-quest slot';}
 else if(!E.ITEMS[id])return 'Unknown item';
 const others=s.build.map((x,i)=>i===slot?'none':x);if(slot!==s.swapSlot&&s.test!=='none')others.push(s.test);
 for(const o of others)if(I.conflicts(id,o,E.ITEMS))return I.conflictReason(id,o,E.ITEMS).replace(/\.$/,'');
 return null;
}
function sanitizeQuestState(){
 syncBuild();
 for(const side of ['player','enemy']){
  const roleKey=side+'Role',questKey=side+'Quest',bootKey=side+'Boot';
  s[roleKey]=Q.normalizeRole(s[roleKey]);
  s[questKey]=s[roleKey]!=='none'&&!!s[questKey];
  s[bootKey]=s[roleKey]==='mid'?Q.normalizeBoot(s[bootKey]):'none';
 }
 if(s.playerRole!=='top'||!s.playerQuest)s.playerTeleportShield=false;
 const normalized=I.normalized(s,E.ITEMS);s.sharedItems=normalized.shared;s.botBoot=normalized.botBoot;
 if(s.level>Q.status(s,'player').maxLevel)s.level=18;
}
function persist(){try{localStorage.setItem('lbl:last',JSON.stringify(modelState()))}catch{}}
function eventLabel(id,title){id=String(id);if(/^ITEM\d+_/.test(id)){const t=String(title||'Item').replace(/\s*\(.*$/,'');return t.length>16?t.slice(0,15)+'…':t;}if(id==='FOLLOW_UP')return 'Hit';if(id==='AA')return 'Auto';const held=id.endsWith('_HELD');id=id.replace('_HELD','');return id.replace('_RETURN','↩').replace(/_(T?)(\d)$/,'·$2').replace(/_[A-Z]+$/,'+')+(held?'↻':'');}
function installedAny(id){return [s.base,s.test].includes(id)||I.installed(s,s.base,E.ITEMS).includes(id)||I.installed(s,s.test,E.ITEMS).includes(id);}
function renderSpellChips(enemy){
 const row=document.querySelector('.spell-row');const sig=enemy.id;
 if(row.dataset.sig!==sig){
  row.innerHTML=(enemy.slots||['q','w','r']).map(slot=>`<button class="spell-chip" data-action="spell" data-spell="${safe(slot)}" aria-pressed="false" aria-label="${safe(enemy.name+' '+enemy.spellKeys[slot]+' '+(enemy.spellNames[enemy.spellKeys[slot]]||''))}"><span>${safe(enemy.spellKeys[slot])}</span><small>${safe((enemy.slotLabels||{})[slot]||'')}</small></button>`).join('');
  row.dataset.sig=sig;row.classList.toggle('compact',(enemy.slots||[]).length>3);row.style.gridTemplateColumns=`repeat(${(enemy.slots||[1,2,3]).length},minmax(0,1fr))`;
 }
 row.querySelectorAll('.spell-chip').forEach(b=>{const active=!!s[b.dataset.spell];b.classList.toggle('selected',active);b.setAttribute('aria-pressed',active?'true':'false')});
}
function renderRankFields(enemy){
 const lv=E.enemyLevel(s);const root=$('rankFields');
 const levels=Array.from({length:Q.status(s,'enemy').maxLevel},(_,i)=>i+1);
 const levelSel=`<label for="enemyLevelSel">${safe(enemy.name)} level</label><select id="enemyLevelSel" data-adv="enemyLevel"><option value="linked" ${s.enemyLevelLinked!==false?'selected':''}>Same as you (${lv})</option>${levels.map(l=>`<option value="${l}" ${s.enemyLevelLinked===false&&lv===l?'selected':''}>Level ${l}</option>`).join('')}</select>`;
 root.innerHTML=levelSel+rankedSlots(enemy).map(slot=>{const letter=enemy.spellKeys[slot],cap=rankCap(letter,lv);const val=Number(s[slot+'Rank'])||0;
  return `<label for="rank_${slot}">${safe(enemy.name)} ${safe(letter)} rank</label><select id="rank_${slot}" data-rank="${safe(slot)}">${Array.from({length:(letter==='R'?3:5)+1},(_,r)=>`<option value="${r}" ${r===val?'selected':''} ${r>cap?'disabled':''}>${r}${r>cap?' (needs a higher level)':''}</option>`).join('')}</select>`;}).join('');
}
// Consumables that change survival. Wards, trinkets, Elixir of Sorcery/Wrath and Cappa Juice do not.
function consumablesHtml(enemy){const c=s.consumables||{};const timing=[['none','Not used'],['start','At fight start'],...(enemy.slots||[]).map(sl=>[enemy.spellKeys[sl],'Just before '+enemy.spellKeys[sl]+' lands'])];
 const sel=(key,label,opts,note)=>`<label for="con_${key}">${label}</label><select id="con_${key}" data-adv="consumables" data-key="${key}">${opts.map(([v,t])=>`<option value="${safe(v)}" ${(c[key]||'none')===v?'selected':''}>${safe(t)}</option>`).join('')}</select><div class="small-note">${note}</div>`;
 return `<div class="adv-group"><div class="adv-title">Your consumables</div>${sel('potionAt','Health Potion',timing,'Restores 120 health over 15 s (only the part before the last hit counts).')}${sel('refillAt','Refillable Potion',timing,'Restores 100 health over 12 s.')}${sel('elixirIron','Elixir of Iron',[['none','Not active'],['yes','Active (+300 health)']],'Level 9+. Lasts 3 minutes.')}<div class="small-note">Elixir of Sorcery and Elixir of Wrath only add damage you deal; wards and trinkets do nothing in a fight.</div></div>`;}
// Summoner spells that change survival (Flash and Ghost dodge, which this test does not model).
function summonersHtml(enemy){const u=s.summoners||{};const timing=[['none','Not used'],['start','At fight start'],...(enemy.slots||[]).map(sl=>[enemy.spellKeys[sl],'Just before '+enemy.spellKeys[sl]+' lands'])];
 const sel=(key,label,note)=>`<label for="sum_${key}">${label}</label><select id="sum_${key}" data-adv="summoners" data-key="${key}">${timing.map(([v,t])=>`<option value="${safe(v)}" ${(u[key]||'none')===v?'selected':''}>${safe(t)}</option>`).join('')}</select><div class="small-note">${note}</div>`;
 return `<div class="adv-group"><div class="adv-title">Your summoner spells</div>${sel('barrierAt','Barrier','Shield of 100–460 by level for 2.5 s.')}${sel('healAt','Heal','Heals 80–318 by level.')}${sel('exhaustAt','Exhaust (on the enemy)','The enemy deals 35% less damage for 3 s.')}<div class="small-note">Flash and Ghost help you dodge, which a damage test cannot model.</div></div>`;}
// Runes that change survival. Values are strings so share codes stay simple.
function runesHtml(enemy){const r=s.runes||{};const cur=(k,d='none')=>typeof r[k]==='string'?r[k]:d;
 const sel=(key,label,opts,note='')=>`<label for="rune_${key}">${label}</label><select id="rune_${key}" data-adv="runes" data-key="${key}">${opts.map(([v,t])=>`<option value="${safe(v)}" ${cur(key)===v?'selected':''}>${safe(t)}</option>`).join('')}</select>${note?`<div class="small-note">${note}</div>`:''}`;
 const yn=(key,label,note)=>sel(key,label,[['none','Not taken'],['yes','Taken']],note);
 const timing=[['none','Not used'],['start','At fight start'],...(enemy.slots||[]).map(sl=>[enemy.spellKeys[sl],'Just before '+enemy.spellKeys[sl]+' lands'])];
 let h=sel('keystone','Keystone',[['none','Other / none'],['aftershock','Aftershock'],['guardian','Guardian'],...Object.entries((window.LabOffense&&window.LabOffense.KEYSTONES)||{})],'Aftershock and Guardian change how much you survive. Damage keystones count in Duel.');
 if(cur('keystone')==='aftershock')h+=sel('aftershockAt','When you immobilize the enemy (Aftershock)',timing,'+45 (+75% bonus) armor and MR for 2.5 s, each capped at 80–150 by level.');
 if(cur('keystone')==='guardian')h+=`<div class="small-note">Guardian: after taking 50–165 damage in 2.5 s (or a lethal hit), a 40–150 (+20% AP, +6% bonus health) shield for 2 s.</div>`;
 h+=yn('bonePlating','Bone Plating','After the first hit, the next 3 hits within 1.5 s deal 30–60 less damage.');
 h+=yn('secondWind','Second Wind','After the first hit, regenerate 4% of missing health over 10 s.');
 h+=yn('conditioning','Conditioning (after 12 minutes)','+8 armor and MR, then +3% total armor and MR.');
 h+=yn('revitalize','Revitalize','+5% shield strength (the extra 10% below 40% health is not counted).');
 h+=sel('overgrowth','Overgrowth stacks',[['0','None'],['5','5 (+15 health)'],['10','10 (+30 health)'],['15','15 (+45 health, +3.5% health)'],['20','20'],['30','30']]);
 h+=yn('nullifyingOrb','Nullifying Orb','Below 30% health from magic damage, a 35–110 (+14% bonus AD, +9% AP) magic shield for 4 s.');
 h+=sel('stopwatchAt','Perfect Timing Stopwatch',timing,'2.5 s of stasis, like Zhonya\u2019s. Pick when you press it (you get it after 14 minutes).');
 h+=sel('shardFlex','Flex shard',[['none','Adaptive / movement speed'],['hpScaling','Health scaling (10–180)']]);
 h+=sel('shardDefense','Defense shard',[['none','Tenacity'],['hp65','65 health'],['hpScaling','Health scaling (10–180)']]);
 return `<div class="adv-group"><div class="adv-title">Your runes</div>${h}<div class="small-note">Only runes that change survival are listed. Rune damage you deal, Grasp healing and Triumph are not part of a defensive test.</div></div>`;}
function renderAdvancedExtra(enemy,hero){


 const opts=modelOptions(enemy).map(o=>{const v=Object.hasOwn(s.modelOptions||{},o.key)?s.modelOptions[o.key]:o.default;
  if(o.type==='number')return `<label for="opt_${safe(o.key)}">${safe(o.label)}</label><input id="opt_${safe(o.key)}" class="adv-number" type="number" inputmode="numeric" min="0" max="${Number(o.max)||50000}" step="1" value="${Number(v)||0}" data-adv="optnum" data-key="${safe(o.key)}">${o.hint?`<div class="small-note">${safe(o.hint)}</div>`:''}`;
  return `<label for="opt_${safe(o.key)}">${safe(o.label)}</label><select id="opt_${safe(o.key)}" data-adv="option" data-key="${safe(o.key)}">${o.values.map(x=>`<option value="${safe(x)}" ${String(x)===String(v)?'selected':''}>${safe(x===true?'Yes':x===false?'No':x)}</option>`).join('')}</select>${o.hint?`<div class="small-note">${safe(o.hint)}</div>`:''}`;}).join('');
 const slots=(enemy.slots||[]).filter(x=>x!=='pSpell').map(x=>enemy.spellKeys[x]);
 const timing=(key,label)=>`<label for="${key}Sel">${label}</label><select id="${key}Sel" data-adv="${key}"><option value="none">Not used</option>${(enemy.slots||[]).map(sl=>`<option value="${safe(enemy.spellKeys[sl])}" ${s[key]===enemy.spellKeys[sl]?'selected':''}>Just before ${safe(enemy.spellKeys[sl])} lands</option>`).join('')}</select>`;
 let html='';
 if(opts)html+=`<div class="adv-group"><div class="adv-title">${safe(enemy.name)} assumptions</div>${opts}</div>`;
 const extras=[];
 if(installedAny('zhonya'))extras.push(timing('zhonyaAt',"Zhonya's Hourglass activation"));
 if(installedAny('i3190'))extras.push(timing('locketAt','Locket of the Iron Solari shield (Devotion)'));
 if(hero.id==='garen')extras.push(timing('garenW','Garen Courage (W) activation'));
 const kit=E.ABILITIES.defensesFor?E.ABILITIES.defensesFor(hero.id):[];
 const kitHtml=kit.map(tool=>{const cur=(s.defUse||{})[tool.key]??(tool.passive?'start':'none');const id='def_'+tool.key.replace(/[^A-Za-z0-9]/g,'');
  return `<label for="${id}">${safe(hero.name)} ${safe(tool.name)} (${safe(tool.key)})</label><select id="${id}" data-adv="defUse" data-key="${safe(tool.key)}"><option value="none" ${cur==='none'?'selected':''}>Not used</option><option value="start" ${cur==='start'?'selected':''}>${tool.passive?'Ready at fight start':'At fight start'}</option>${(enemy.slots||[]).map(sl=>`<option value="${safe(enemy.spellKeys[sl])}" ${cur===enemy.spellKeys[sl]?'selected':''}>Just before ${safe(enemy.spellKeys[sl])} lands</option>`).join('')}</select>${tool.note?`<div class="small-note">${safe(tool.note)}</div>`:''}`;}).join('');
 if(installedAny('force'))extras.push(`<label for="forceStacksSel">Force of Nature Steadfast stacks at fight start</label><select id="forceStacksSel" data-adv="forceStacks">${Array.from({length:9},(_,i)=>`<option value="${i}" ${Number(s.forceStacks)===i?'selected':''}>${i}${i===8?' (full: +70 MR)':''}</option>`).join('')}</select>`);
 if(installedAny('jaksho'))extras.push(`<label class="gear-check"><input type="checkbox" data-adv="inCombat" ${s.inCombat?'checked':''}> Already in combat for 5+ seconds (Jak'Sho Voidborn Resilience)</label>`);
 if(kitHtml)html+=`<div class="adv-group"><div class="adv-title">${safe(hero.name)}'s defenses</div>${kitHtml}<div class="small-note">Ranks follow your level. Pick when you use each one; untargetable moves make the enemy hold their spells.</div></div>`;
 if(extras.length)html+=`<div class="adv-group"><div class="adv-title">Your timing</div>${extras.join('')}</div>`;
 {const so=skillOrderSelect('id="skillOrderSel" data-skill-order');if(so)html+=`<div class="adv-group"><div class="adv-title">${safe(hero.name)}'s skill order</div><label for="skillOrderSel">Which ability you max first and second (R at 6, 11 and 16)</label>${so}<div class="small-note">Changes your ability ranks in My damage and Duel.</div></div>`;}
 html+=summonersHtml(enemy);
 html+=consumablesHtml(enemy);
 html+=runesHtml(enemy);
 $('advancedExtra').innerHTML=html;
}
function setInputs(){
 const enemy=E.encounter(s),hero=E.player(s),isYi=hero.id==='yi',ad=adThreat(enemy);
 const heroTop=document.querySelector('.person:not(.opponent)');
 heroTop.querySelector('strong').textContent=hero.name;
 heroTop.querySelector('.minor').textContent='YOU ARE PLAYING  ⌄';
 const heroImage=heroTop.querySelector('img');
 if(heroImage.dataset.who!==hero.portrait){heroImage.dataset.who=hero.portrait;delete heroImage.dataset.cdn;heroImage.onerror=()=>imgFallback(heroImage,'champion',hero.portrait);heroImage.src=img('champion',hero.portrait);heroImage.style.display='';}
 heroImage.alt=hero.name+' portrait';
 heroTop.querySelector('.monogram').textContent=hero.monogram;
 if(s.playerPicked===false){heroTop.querySelector('strong').textContent='Choose your champion';heroImage.style.display='none';heroImage.dataset.who='';heroTop.querySelector('.monogram').textContent='?';}
 const defensive=$('meditate');
 document.querySelector('label[for="meditate"]').textContent=isYi?'Yi Meditate on hit':hero.id==='garen'?'Garen Courage (W): set timing below':'Champion defensive spell';
 if(defensive.dataset.hero!==hero.id+':'+enemy.id){
  defensive.innerHTML=isYi?'<option value="none">No Meditate</option>'+(enemy.slots||[]).map(sl=>`<option value="${safe(enemy.spellKeys[sl])}">Block ${safe(enemy.spellKeys[sl])} (first 0.5s)</option>`).join(''):`<option value="none">${hero.id==='garen'?'Garen Courage: set its timing below':'Not modeled for this champion'}</option>`;
  defensive.dataset.hero=hero.id+':'+enemy.id;
 }
 document.querySelector('.metric-grid .metric:last-child span').textContent=isYi?'4-SECOND AUTO SAMPLE*':'4-SECOND BASIC AUTOS*';
 const top=document.querySelector('.person.opponent');
 top.querySelector('strong').textContent=enemy.name;
 top.querySelector('.minor').textContent='THE THREAT  ⌄';
 const portrait=top.querySelector('img');
 if(portrait.dataset.who!==enemy.portrait){portrait.dataset.who=enemy.portrait;delete portrait.dataset.cdn;portrait.onerror=()=>imgFallback(portrait,'champion',enemy.portrait);portrait.src=img('champion',enemy.portrait);portrait.style.display='';}
 portrait.alt=enemy.name+' portrait';
 top.querySelector('.monogram').textContent=enemy.monogram;
 if(s.opponentPicked===false){top.querySelector('strong').textContent='Choose the enemy';portrait.style.display='none';portrait.dataset.who='';top.querySelector('.monogram').textContent='?';}
 const midEnemy=Q.status(s,'enemy').role==='mid'&&Q.status(s,'enemy').completed;
 const unit=ad?'AD':'AP';const power=Number(s[powerKey()])||0;
 document.querySelector('label[for="apInput"]').textContent=enemy.name+(ad?(midEnemy?' extra AD before quest':' extra bonus AD'):(midEnemy?' extra AP before quest':' extra AP'));
 {const h=$('apHint');if(h){const EI=E.enemyItemStats(s),fromItems=ad?EI.ad:EI.ap;h.textContent=`Added on top of ${enemy.name}'s items${fromItems?` (items give ${fmt(fromItems)} ${ad?'AD':'AP'})`:''}. Use it for runes, stacks and buffs.`;}}
 $('apInput').setAttribute('aria-label',enemy.name+(ad?' bonus attack damage':' ability power'));
 $('apInput').nextElementSibling.textContent=unit;
 renderSpellChips(enemy);
 const rf=$('rankFields');if(rf.dataset.sig!==enemy.id+':'+E.enemyLevel(s)+':'+rankedSlots(enemy).map(x=>s[x+'Rank']).join(',')+':'+Q.status(s,'enemy').maxLevel+':'+s.enemyLevelLinked){renderRankFields(enemy);rf.dataset.sig=enemy.id+':'+E.enemyLevel(s)+':'+rankedSlots(enemy).map(x=>s[x+'Rank']).join(',')+':'+Q.status(s,'enemy').maxLevel+':'+s.enemyLevelLinked;}
 renderAdvancedExtra(enemy,hero);
 const heroCaveat=isYi?'Yi Meditate reduces one chosen hit; healing excluded.':hero.id==='garen'?'Garen Courage is modeled when you set its timing; passive regeneration is not.':(E.ABILITIES.defensesFor(hero.id).length?`${hero.name}'s defenses (${E.ABILITIES.defensesFor(hero.id).map(t=>t.name).join(', ')}) count when you set when to use them under Advanced → ${hero.name}'s defenses; damage-based healing such as life steal is not counted.`:'Your champion uses patch '+E.PATCH+' base stats with your items; their own abilities are not modeled.');
 const REV=(window.LabAbilityReview&&window.LabAbilityReview.changed)||{};const revWarn=[enemy,hero].filter((c,i,a)=>c&&REV[c.id]&&a.findIndex(x=>x&&x.id===c.id)===i).map(c=>`⚠ ${c.name}'s ability numbers changed on the League Wiki (${REV[c.id].join(', ')}) and have not been re-checked yet, so treat ${c.name}'s numbers as possibly out of date. `).join('');
 $('rankNote').textContent=revWarn+(enemy.generic?`${enemy.notes||''} ${heroCaveat}`:`${enemy.notes||''} Ranks follow ${enemy.name}'s usual skill order for the selected level; change them above. ${heroCaveat}`);
 {const pill=$('patchPill'),txt=$('patchText');if(pill&&txt&&!pill.classList.contains('stale')){if(revWarn){pill.classList.add('review');txt.textContent=`PATCH ${E.PATCH} · RE-CHECK PENDING`;pill.title=revWarn;}else if(pill.classList.contains('review')){pill.classList.remove('review');txt.textContent=`PATCH ${E.PATCH} · VERIFIED MODEL`;pill.title='Model data version';}}}
 const range=$('apRange');
 const dynamicMax=ad?(power<=500?500:Math.ceil(power*1.2/50)*50):(power<=1200?1200:Math.ceil(Math.max(power*1.2,power+200)/200)*200);
 range.max=dynamicMax;range.step=1;
 range.parentElement.querySelector('.range-ends span:first-child').textContent='0 '+unit;
 range.parentElement.querySelector('.range-ends span:last-child').textContent=fmt(dynamicMax)+' '+unit;
 const maxLevel=Q.status(s,'player').maxLevel;const levelEl=$('yiLevel');levelEl.max=maxLevel;levelEl.parentElement.querySelector('.range-ends span:last-child').textContent='LVL '+maxLevel;levelEl.value=s.level;$('yiLevelOut').textContent=s.level;
 $('roleQuestStatus').textContent=questStatusLabel();
 const inventory=I.summary(s,s.base,E.ITEMS);$('inventoryStatus').textContent=`Your build · ${s.build.filter(x=>x!=='none').length+(inventory.midBoot!=='none'?1:0)+(inventory.hasBotSlot&&inventory.botBoot!=='none'?1:0)}/${inventory.maxSlots} items`;
 {const pl=$('patchNotesLink');if(pl&&window.LabPatchNotes)pl.textContent=`Version ${window.LabPatchNotes.current} · League ${E.PATCH} · Patch notes`;}
 {const n=E.enemyItems(s).filter(x=>x!=='none').length;const el=$('enemyItemsStatus');if(el)el.textContent=`${E.encounter(s).name}'s items · ${n?n+'/'+E.ENEMY_SLOTS:'None'}`;}
 if(document.activeElement!==$('apInput'))$('apInput').value=power;$('apInput').style.width=Math.max(55,Math.min(135,18+String(power).length*8))+'px';$('apInput').title=fmt(power)+' '+unit;$('apRange').value=power;
 $('hpRange').value=s.hpPct;$('hpValue').textContent=s.hpPct+'%';
 $('shieldReady').value=S.shieldState(s.shieldState);$('physicalFollowUp').value=S.followUpValue(s.physicalFollowUp);
 $('meditate').value=isYi?s.meditate:'none';
 document.querySelectorAll('.intent-tab').forEach(b=>{const active=b.dataset.tab===s.tab;b.classList.toggle('active',active);b.setAttribute('aria-selected',active)});
}
function questStatusLabel(){
 const p=Q.status(s,'player'),e=Q.status(s,'enemy');
 const label=x=>x.role==='none'?'Not set':x.roleName+(x.completed?' ✓':' · pending');
 return `Role quests · You: ${label(p)} · Enemy: ${label(e)}`;
}
function viewRoleQuests(){
 const you=Q.status(s,'player'),threat=Q.status(s,'enemy');
 const roles=Object.entries(Q.ROLES).map(([k,v])=>`<option value="${safe(k)}">${safe(v.name)}</option>`).join('');
 const boots=Object.entries(Q.BOOTS).map(([k,v])=>`<option value="${safe(k)}">${safe(v.name)}${k==='none'||!v.upgrade?'':' → '+safe(v.upgrade)}</option>`).join('');
 const panel=(side,title,x)=>`<section class="quest-side"><h3>${safe(title)}</h3>
 <label for="${side}Role">Assigned position</label><select id="${side}Role" data-quest-side="${side}" data-quest-field="role">${roles}</select>
 ${x.role!=='none'?`<label class="quest-check"><input type="checkbox" id="${side}Quest" data-quest-side="${side}" data-quest-field="quest" ${x.completed?'checked':''}> Quest completed</label>`:'<p class="disc-caveat">Choose an assigned position to see its quest reward.</p>'}
 ${x.role==='mid'?`<label for="${side}Boot">Tier 2 boots (Mid quest only)</label><select id="${side}Boot" data-quest-side="${side}" data-quest-field="boot">${boots}</select><p class="disc-caveat">Selected boots contribute modeled Tier 2 stats before quest completion and Tier 3 stats afterward. Leave as None if you have no Tier 2 boots equipped.</p>`:''}
 ${side==='player'&&x.role==='top'&&x.completed?`<label class="quest-check"><input type="checkbox" id="playerTeleportShield" data-quest-field="tp" ${s.playerTeleportShield?'checked':''}> Teleport arrival shield active (10 seconds)</label>`:''}
 <div class="quest-reward"><strong>${x.completed?'Reward active':'Quest pending — rewards OFF'}</strong><p>${safe(x.completed?x.summary:(x.role==='none'?x.summary:'On completion: '+x.quest.summary))}</p>${x.upgraded?`<p><strong>Boot upgrade:</strong> ${safe(x.boot.name)} → ${safe(x.boot.upgrade)} (free)</p>`:''}${x.role==='mid'&&x.completed&&x.bootId==='none'?'<p class="disc-caveat">No Tier 2 boots selected: no Tier 3 boot statistics are assumed.</p>':''}${x.role==='mid'&&x.bootId!=='none'?`<p class="disc-caveat">${safe(x.boot.details||'')}</p>`:''}</div>
 </section>`;
 const body=`<p class="disc-lead">Role rewards depend on your <strong>assigned position</strong> and whether the quest is finished—not the champion you picked. Change either side and the original timeline recalculates.</p>
 <div class="quest-layout">${panel('player','Your champion',you)}${panel('enemy','Enemy champion',threat)}</div>
 <p class="disc-caveat">${threat.role==='mid'&&threat.completed?`Enemy AP: ${fmt(s.ap)} before quest → ${fmt(s.ap*1.08)} after the +8% reward. `:''}Mid: the enemy AP (or bonus AD) field is treated as the value before the 8% quest multiplier. Completed Mid quests also upgrade Tier 2 boots: Chainlaced Crushers and Armored Advance shields, Steelcaps/Armored Advance basic-attack reduction and Spellslinger's penetration are simulated. Only Mid asks about Tier 2 boots here; other roles select ordinary boots in Build inventory. Bot’s extra boots slot is supported in Build inventory when its quest is completed. XP, free gold, Smite, movement, healing and unmodeled boot passives are not simulated. The Top Teleport shield is an explicitly enabled, all-damage shield; the model does not track Teleport casts or its cooldown. Role quest progress and reward activation must be set manually.</p>`;
 popup('Role quests — 2026',body,'Role quest rules verified for patch '+E.PATCH);
 for(const side of ['player','enemy']){
  const prefix=side==='player'?'player':'enemy';
  $(side+'Role').value=s[prefix+'Role'];
  if($(side+'Boot'))$(side+'Boot').value=s[prefix+'Boot'];
 }
}
function inventoryItemLabel(id){
 if(I.isBoot(id))return Q.BOOTS[I.bootId(id)].name;
 return E.ITEMS[id]?.name||'Empty slot';
}
// Search box inside Your build and the enemy's items: type a name or nickname, tap a result to put it
// in the first empty slot.
function quickAddBox(side){return `<div class="quick-add"><input id="quickAddInput" data-side="${side}" class="modal-search" placeholder="Find an item: name or nickname, like GA, BotRK or brute" autocomplete="off" aria-label="Find an item to add"><div id="quickAddResults" class="quick-add-results"></div></div>`;}
function renderQuickAdd(){const input=$('quickAddInput'),out=$('quickAddResults');if(!input||!out)return;const q=input.value.trim();
 if(!q||!window.LabSearch){out.innerHTML='';return}
 const side=input.dataset.side,cur=side==='enemy'?E.enemyItems(s):s.build;
 const list=window.LabSearch.rankItems(q,Object.values(E.ITEMS).filter(i=>i.id!=='none'&&!HIDDEN_ITEMS.has(i.id))).slice(0,8);
 out.innerHTML=list.map(it=>{const why=side==='enemy'?(cur.some(x=>I.conflicts(it.id,x,E.ITEMS))?'Already has one':null):quickAddProblem(it.id);
  return `<button type="button" class="quick-add-item" data-action="quick-add" data-item="${safe(it.id)}" ${why?`disabled title="${safe(why)}"`:''}>${itemVisual(it.id)}<span>${safe(it.name)}${why?` <small>· ${safe(why)}</small>`:''}</span></button>`;}).join('')||'<p class="disc-caveat">No item matches.</p>';}
function quickAddSlot(){for(let i=0;i<6;i++)if(s.build[i]==='none'&&!midReserved(i)&&i!==s.swapSlot)return i;return s.build[s.swapSlot]==='none'?s.swapSlot:-1;}
function quickAddProblem(id){const slot=quickAddSlot();if(slot<0)return 'All slots are full';return buildProblem(slot,id);}
// Jungle pets (League Wiki, Smite). The pet item takes a slot until it is fully evolved; then it is
// consumed and its buff stays.
const PETS={scorch:{item:'i1101',name:'Scorchclaw Pup (red)',buff:"Scorchclaw's Slash: your first hit burns the enemy for 4% of their max health as true damage."},
 moss:{item:'i1103',name:'Mosstomper Seedling (green)',buff:"Mosstomper's Courage: a shield of 75 to 330 (by level) that lasts until broken, plus 20% tenacity."},
 gust:{item:'i1102',name:'Gustwalker Hatchling (blue)',buff:"Gustwalker's Gait: up to 60% movement speed in brush. Movement is not part of the fight numbers."}};
const PET_ITEMS=new Set(['i1101','i1102','i1103','i1105','i1106','i1107']);
const HIDDEN_ITEMS=new Set(['i1105','i1106','i1107']); // duplicate pet entries in the catalog
function setPet(pet,stage){
 s.build=s.build.map(x=>PET_ITEMS.has(x)?'none':x);
 s.jungle={...s.jungle,pet,stage};
 if(pet!=='none'&&stage<2){const free=s.build.findIndex((x,i)=>x==='none'&&!midReserved(i)&&i!==s.swapSlot);const slot=free>=0?free:(s.build[s.swapSlot]==='none'?s.swapSlot:-1);
  if(slot<0){toast('Your 6 slots are full. The pet item needs a slot until it is fully evolved.');s.jungle={...s.jungle,pet:'none',stage:0};return;}
  s.build[slot]=PETS[pet].item;}
}
function jungleBox(){if(Q.normalizeRole(s.playerRole)!=='jungle')return '';const J=s.jungle;const stages=['Not evolved','Evolved once (Smite hits champions)','Fully evolved (item consumed, buff kept)'];
 return `<div class="jungle-box"><b>Jungle pet</b><div class="jungle-row"><select id="petSelect" data-jungle="pet" aria-label="Jungle pet"><option value="none">No jungle pet</option>${Object.entries(PETS).map(([k,p])=>`<option value="${k}" ${J.pet===k?'selected':''}>${safe(p.name)}</option>`).join('')}</select>
 ${J.pet==='none'?'':`<select id="petStage" data-jungle="stage" aria-label="Pet evolution">${stages.map((t,i)=>`<option value="${i}" ${J.stage===i?'selected':''}>${safe(t)}</option>`).join('')}</select>`}</div>
 ${J.pet==='none'?'<small>Jungling? Pick your pet. Once it evolves, Smite can hit the enemy, and the full evolution adds its buff.</small>':`<small>${J.stage>=1?'Unleashed Smite on the enemy: 40 true damage and a short slow, used at the start of your combo. ':''}${J.stage===2?safe(PETS[J.pet].buff):'The pet item takes one of your slots until it is fully evolved.'}</small>`}</div>`;}
function viewInventory(){
 const snap=I.summary(s,s.base,E.ITEMS),comparison=I.summary(s,s.test,E.ITEMS);
 const bootOptions=Object.entries(Q.BOOTS).filter(([id])=>id!=='none').map(([id,b])=>({id:'boot:'+id,name:b.name}));
 const options=[{id:'none',name:'Empty slot'},...Object.values(E.ITEMS).filter(x=>x.id!=='none'&&!HIDDEN_ITEMS.has(x.id)).map(x=>({id:x.id,name:x.name})),...bootOptions];
 const row=(slot)=>{
  if(midReserved(slot))return `<div class="inventory-slot inventory-reserved"><strong>Slot ${slot+1}</strong><span>Mid quest boots (set in Role quests)</span></div>`;
  const selected=s.build[slot],isSwap=slot===s.swapSlot;
  const available=options.filter(o=>!I.isBoot(o.id)||snap.midBoot==='none'&&!snap.hasBotSlot);
  const swapBtn=isSwap?`<span class="swap-tag">Compared slot</span>`:I.isBoot(selected)?'':`<button class="swap-btn" type="button" data-action="swap-slot" data-slot="${slot}">Compare this slot</button>`;
  return `<div class="inventory-slot ${isSwap?'inventory-decision':''}"><strong>Slot ${slot+1}${isSwap?(s.test==='none'?' · compared':' · swapped for '+safe(E.ITEMS[s.test].name)):''}</strong><select data-inventory-slot="${slot}" aria-label="Build slot ${slot+1}">${available.map(o=>{const why=o.id===selected?null:buildProblem(slot,o.id);return `<option value="${safe(o.id)}" ${o.id===selected?'selected':''} ${why?'disabled':''}>${safe(o.name)}${why?' — '+safe(why):''}</option>`}).join('')}</select>${swapBtn}</div>`;
 };
 const bot=snap.hasBotSlot?`<label class="inventory-slot"><strong>Bonus slot 7 · Boots only</strong><select id="botBootSelect" data-inventory-boot aria-label="Bot quest bonus boots slot">${Object.entries(Q.BOOTS).map(([id,b])=>`<option value="${safe(id)}" ${snap.botBoot===id?'selected':''}>${safe(b.name)}</option>`).join('')}</select></label>`:'';
 const stats=(sum)=>`+${fmt(sum.stats.hp)} HP · +${fmt(sum.stats.mr)} MR · +${fmt(sum.stats.armor)} Armor · +${fmt(sum.stats.ad)} AD · +${fmt(sum.stats.ap||0)} AP · +${fmt(sum.stats.as)}% AS`;
 const cur=s.build[s.swapSlot],curName=cur==='none'?'an empty slot':E.ITEMS[cur].name;
 const body=`<p class="disc-lead">These are <strong>your items</strong>. Comparing never changes them. ${s.test==='none'?`The experiment will swap <strong>${safe(curName)}</strong> in slot ${s.swapSlot+1} once you pick an experiment item.`:`The experiment swaps <strong>${safe(curName)}</strong> in slot ${s.swapSlot+1} for <strong>${safe(E.ITEMS[s.test].name)}</strong>.`} Pick “Compare this slot” on any other slot to swap that one instead. An empty compared slot tests the experiment as an extra item.</p>
 ${quickAddBox('build')}
 ${jungleBox()}
 <div class="inventory-list">${Array.from({length:6},(_,i)=>row(i)).join('')}${bot}</div>
 <div class="inventory-totals"><div><b>Your build</b><span>${stats(snap)}</span><small>Modeled item gold: ${fmt(snap.stats.cost)}</small></div><div><b>With the experiment</b><span>${stats(comparison)}</span><small>Modeled item gold: ${fmt(comparison.stats.cost)}</small></div></div>
 <p class="disc-caveat">Stats come from the patch ${E.PATCH} item catalog (${Object.keys(E.ITEMS).length-1} items). Items marked “Stats only” in the item picker contribute their statistics but not their passive. Illegal combinations (two Lifeline items, two starters, a repeated legendary, two pairs of boots) are greyed out with the reason. An ordinary build has six slots <strong>including boots</strong>. Mid quest boots occupy a normal slot, and are configured under Role quests; Bot gets a seventh boots-only slot only after quest completion.</p>`;
 popup('Your build',body,'Your items · patch '+E.PATCH);
}
function viewPatchNotes(){
 const PN=window.LabPatchNotes;if(!PN)return;
 const body=`<p class="disc-lead">Site version <strong>${safe(PN.current)}</strong> · game data from League patch <strong>${safe(E.PATCH)}</strong>.</p>`+PN.NOTES.map(n=>`<div class="pn-entry"><h3>Version ${safe(n.version)} · ${safe(n.title)}</h3><small>${safe(n.date)}</small><ul>${n.notes.map(x=>`<li>${safe(x)}</li>`).join('')}</ul></div>`).join('');
 popup('Patch notes',body,'League Build Lab '+PN.current+' · League patch '+E.PATCH);
}
// Typical enemy build for a game minute (rule of thumb by class, see item_fit.js). It only fills the
// slots and levels once; everything stays editable afterwards.
let typicalMinute=15;
function typicalBuildBox(name){const F=window.LabItemFit;if(!F||!F.typicalBuild)return '';
 return `<div class="typical-box"><b>Fill in a typical build</b><div class="jungle-row"><select id="typicalMinute" data-typical-minute aria-label="Game minute">${[5,10,15,20,25,30,35].map(m=>`<option value="${m}" ${typicalMinute===m?'selected':''}>Minute ${m} (level ${F.levelAt(m)})</option>`).join('')}</select><button class="button-secondary" data-action="enemy-typical">Fill in</button></div>
 <small>Usual items for ${safe(name)}'s class, bought in order with about ${fmt(F.GOLD_PER_MIN)} gold a minute (plus ${fmt(F.GOLD_START)} to start). Both champions get the usual level for that minute. A rough estimate: change any slot or level afterwards.</small></div>`;}
function fillTypicalEnemy(){const F=window.LabItemFit;if(!F)return;const id=E.encounter(s).id,c=E.ROSTER_LIST.find(x=>x.id===id)||{};
 const b=F.typicalBuild(c.portrait||id,(E.threatStats(id)||{}).melee,typicalMinute,E.ITEMS);
 const slots=[...b.items,...(b.boots?['boot:'+b.boots]:[])];while(slots.length<E.ENEMY_SLOTS)slots.push('none');
 s.enemyItems=slots.slice(0,E.ENEMY_SLOTS);s.enemyItems=E.enemyItems(s);
 const L=Math.min(b.level,Q.status(s,'enemy').maxLevel);
 if(s.enemyLevelLinked!==false){s.level=L;s.veigarLevel=L;}else s.veigarLevel=L;
 Object.assign(s,autoRanks());
 toast(`Filled in ${b.items.length} item${b.items.length===1?'':'s'}${b.boots?' and boots':''} and level ${L} for minute ${typicalMinute}. Change anything you like.`);}
function viewEnemyItems(){
 const cur=E.enemyItems(s),sum=E.enemyItemStats(s),name=E.encounter(s).name;
 const bootOptions=Object.entries(Q.BOOTS).filter(([id])=>id!=='none').map(([id,b])=>({id:'boot:'+id,name:b.name}));
 const options=[{id:'none',name:'Empty slot'},...Object.values(E.ITEMS).filter(x=>x.id!=='none'&&!HIDDEN_ITEMS.has(x.id)).map(x=>({id:x.id,name:x.name})).sort((a,b)=>a.name.localeCompare(b.name)),...bootOptions];
 const row=i=>`<label class="inventory-slot"><strong>Slot ${i+1}</strong><select data-enemy-slot="${i}" aria-label="${safe(name)} item slot ${i+1}">${options.map(o=>{const taken=o.id!=='none'&&o.id!==cur[i]&&cur.some((x,j)=>j!==i&&I.conflicts(o.id,x,E.ITEMS));return `<option value="${safe(o.id)}" ${o.id===cur[i]?'selected':''} ${taken?'disabled':''}>${safe(o.name)}</option>`;}).join('')}</select></label>`;
 const pct=v=>Math.round(v*100);
 const body=`<p class="disc-lead">Give <strong>${safe(name)}</strong> their build. Their items count in <strong>both directions</strong>: their health, armor and magic resist make them harder for you to damage (My damage), and their AP, AD and penetration make their combo hit you harder.</p>
 ${typicalBuildBox(name)}
 ${quickAddBox('enemy')}
 <div class="inventory-list">${Array.from({length:E.ENEMY_SLOTS},(_,i)=>row(i)).join('')}</div>
 <div class="inventory-totals"><div><b>${safe(name)}'s items add</b><span>+${fmt(sum.hp)} HP · +${fmt(sum.armor)} Armor · +${fmt(sum.mr)} MR · +${fmt(sum.ap)} AP · +${fmt(sum.ad)} AD</span><small>Penetration: ${fmt(sum.lethality)} lethality · ${pct(sum.armorPenPct)}% armor pen · ${fmt(sum.magicPenFlat)} flat / ${pct(sum.magicPenPct)}% magic pen · item gold ${fmt(sum.cost)}</small></div></div>
 <p class="disc-caveat">Item AP and AD are added on top of the AP or AD you entered for ${safe(name)}. Item stats are from the patch ${E.PATCH} catalog. Their damage passives and defensive effects (shields, Guardian Angel, spell shields) are simulated where the item picker marks them. Penetration ticks under Advanced assumptions are separate, so don't tick an item there that you also put here.</p>
 <div class="disc-buttons"><button class="button-secondary" data-action="enemy-items-clear">Empty all slots</button></div>`;
 popup(`${name}'s items`,body,'Enemy build · patch '+E.PATCH);
}
function insight(a){
 if(s.test==='none'||s.test===s.base){const st=a.current.dead?'You fall to this burst':'You survive this burst';return `${st} with your build. Pick an item under <b>The experiment</b> to see what swapping slot ${s.swapSlot+1} would change.`;}
 if(a.current.dead&&!a.test.dead)return `A real breakpoint: <b>${safe(E.ITEMS[s.test].name)}</b> keeps you alive in the selected sequence, where your current choice doesn't.`;
 if(!a.current.dead&&a.test.dead)return `Careful: the alternative crosses the wrong breakpoint. Your current choice survives; the experiment doesn't.`;
 if(a.current.dead&&a.test.dead)return `Neither version survives this configured burst. The alternative ${a.deltaHp>0?'buys you '+fmt(a.deltaHp)+' more effective HP':'does not improve your surviving HP'}.`;
 return `Both choices survive the configured burst. The experimental item ${a.deltaHp>=0?'preserves '+fmt(a.deltaHp)+' more HP':'trades '+fmt(-a.deltaHp)+' remaining HP for other stats'}.`;
}
function outcome(el,sim,side){const status=sim.dead?'FALLS':'SURVIVES';el.querySelector('.outcome-value').textContent=status;el.querySelector('.outcome-value').className='outcome-value '+(sim.dead?'danger':'positive');$(side+'Health').textContent=sim.dead?'−'+fmt(sim.overkill)+' HP':'+'+fmt(sim.remaining)+' HP';$(side+'Sub').textContent=sim.dead?'estimated overkill':'health remaining';}
function threatNames(){return Object.keys(A.MODELS).map(id=>A.get(id).name);}
function showModelCoverage(){
 const m=E.getSupport(s),hero=E.player(s),enemy=E.encounter(s);
 const detail=`<p>${safe(m.reason)}</p><p>All ${E.ROSTER_LIST.length} champions can be selected and saved, and all of them can be <b>your</b> champion using patch ${E.PATCH} base stats. Threats with modeled abilities (${threatNames().length}): ${safe(threatNames().join(', '))}.</p>`;
 popup('Model coverage — '+hero.name+' vs '+enemy.name,detail+'<p class="disc-caveat">Unmodeled abilities and passives never appear as a false 0-damage fight.</p>',m.ready?'Supported scenario':'Selected, not simulated');
}
function emptyOutcome(id,label){const el=$(id+'Outcome');el.querySelector('.outcome-value').textContent='NOT MODELED';el.querySelector('.outcome-value').className='outcome-value';$(id+'Health').textContent='—';$(id+'Sub').textContent=label;}
function resistKind(sim){const p=E.damageProfile(sim);if(p.total<=0)return 'mr';if(p.true/p.total>.6)return 'hp';return p.dominant==='physical'?'armor':'mr';}
const KIND_LABEL={mr:'MR',armor:'Armor',hp:'HP'};
/* Simple view: pick, see the verdict and the duel on one screen. The full lab is one tap away. */
function viewMode(){let m=null;try{m=localStorage.getItem('lbl:mode');}catch{}
 if(m!=='simple'&&m!=='full'){let had=false;try{had=!!localStorage.getItem('lbl:last');}catch{}m=had||navigator.webdriver?'full':'simple';try{localStorage.setItem('lbl:mode',m);}catch{}}return m;}
function applyMode(m){document.body.classList.toggle('simple',m==='simple');const b=$('modeToggle');if(b)b.innerHTML=m==='simple'?'Full lab <span>↗</span>':'Simple view <span>↙</span>';}
let simpleTimer=null;
function scheduleSimple(){if(!document.body.classList.contains('simple'))return;clearTimeout(simpleTimer);simpleTimer=setTimeout(renderSimple,60);}
// Simple view: only the two champions are needed. Items, levels and roles fill in for the chosen game
// minute from high-rank builds (or the class rule of thumb), once per change of champion, position or
// minute; "Customize everything" opens the full editor with all of it still editable.
function simplePrefs(){return loadJson('lbl:simple',{minute:15,role:'',auto:true});}
function guessRole(id){const DR=window.LabDraft;if(!DR)return 'mid';const d=(window.LabDraftData||{})[(E.ROSTER_LIST.find(c=>c.id===id)||{}).portrait];const m={Top:'top',Jungle:'jungle',Middle:'mid',Bottom:'bot',Support:'support'};return d&&m[d.pos[0]]||'mid';}
// A shared link or favorite keeps its own items and levels: mark it as already filled in.
function autoSigNow(){const p=simplePrefs();return [s.player,s.opponent,p.minute,p.role||guessRole(s.player)].join('|');}
function maybeAutoFill(){if(!document.body.classList.contains('simple'))return;if(s.playerPicked===false||s.opponentPicked===false)return;
 const p=simplePrefs();if(!p.auto)return;const DR=window.LabDraft;if(!DR||!DR.buildAt)return;
 const role=p.role||guessRole(s.player),sig=autoSigNow();if(s.autoSig===sig)return;
 const a=DR.buildAt(s.player,role,p.minute),b=DR.buildAt(s.opponent,role,p.minute);if(!a||!b)return;
 const build=[...a.items,...(a.boots?['boot:'+a.boots]:[])];while(build.length<6)build.push('none');
 s.base=build[0];s.sharedItems=build.slice(1);s.build=build.slice(0,6);s.swapSlot=0;
 const foe=[...b.items,...(b.boots?['boot:'+b.boots]:[])];while(foe.length<E.ENEMY_SLOTS)foe.push('none');s.enemyItems=foe.slice(0,E.ENEMY_SLOTS);
 const L=Math.min(a.level,Q.status(s,'player').maxLevel||18);s.level=L;s.veigarLevel=L;s.enemyLevelLinked=true;s.playerRole=role;s.enemyRole=role;
 s.runes={...(s.runes||{}),keystone:'auto'};s.summoners={};
 Object.assign(s,autoRanks());s.autoSig=sig;s.autoInfo={minute:p.minute,role,you:a.source,foe:b.source,games:a.games||0,patch:a.patch||b.patch||''};}
function renderSimple(){const box=$('simplePanel');if(!box||!document.body.classList.contains('simple'))return;
 if(s.playerPicked===false||s.opponentPicked===false){box.innerHTML='';return;}
 const you=E.player(s).name,foe=E.encounter(s).name;let burst='',duel=null;
 try{const a=E.getSupport(s).ready?E.evaluate(s):null;if(a)burst=a.current.dead?`You fall to ${foe}'s full burst.`:`You survive ${foe}'s full burst with ${fmt(Math.max(0,a.current.hp))} HP.`;}catch{}
 try{duel=O.duelCompare(s);}catch{duel=null;}
 const v=duel&&duel.ready?duelVerdict(duel.current):null;
 const sp=simplePrefs(),RN={top:'Top',jungle:'Jungle',mid:'Mid',bot:'Bot',support:'Support'},role=sp.role||guessRole(s.player),info=s.autoInfo;
 const setup=`<div class="simple-setup"><label>Position <select data-simple="role" aria-label="Your position"><option value="">Auto (${RN[guessRole(s.player)]})</option>${Object.entries(RN).map(([k,v])=>`<option value="${k}" ${sp.role===k?'selected':''}>${v}</option>`).join('')}</select></label>
  <label>Game minute <select data-simple="minute" aria-label="Game minute">${[5,8,10,12,15,20,25,30,35].map(m=>`<option value="${m}" ${Number(sp.minute)===m?'selected':''}>Minute ${m}</option>`).join('')}</select></label>
  <label class="simple-auto"><input type="checkbox" data-simple="auto" ${sp.auto?'checked':''}> Fill in items and levels for me</label></div>
  ${sp.auto&&info?`<p class="simple-note">Filled in for minute ${info.minute} (level ${s.level}, ${RN[info.role]}): ${safe(you)} with ${info.you==='meta'?`the high-rank build (patch ${safe(info.patch)})`:'the usual build for its class'}, ${safe(foe)} with ${info.foe==='meta'?'the high-rank build':'the usual build for its class'}. Change any of it under Your items and Enemy items.</p>`:''}`;
 box.innerHTML=setup+`<div class="section-label">THE VERDICT</div>
 <h2 class="simple-title">${safe(you)} vs ${safe(foe)} <small>level ${s.level}${E.enemyLevel(s)!==s.level?' vs '+E.enemyLevel(s):''}</small></h2>
 ${v?`<div class="duel-card simple-card"><small>1 v 1 DUEL · YOUR BUILD</small><strong class="${v.cls}">${safe(v.head)}</strong><span>${safe(v.line)}</span></div>`:`<p class="disc-lead">${safe((duel&&duel.reason)||'A duel is not available for this matchup yet.')}</p>`}
 ${burst?`<p class="simple-burst">${safe(burst)}</p>`:''}
 <div class="simple-actions"><button class="button-primary" data-action="duel">See the fight hit by hit</button><button class="button-secondary" data-action="share-image">Share as image</button><button class="button-secondary" data-action="fav-save">★ Save matchup</button><button class="button-secondary" data-action="inventory">Your items</button><button class="button-secondary" data-action="enemy-items">Enemy items</button></div>
 <div id="simpleLevels"></div>
 <button class="simple-more" data-action="toggle-mode">Customize everything: items, runes, levels, compare items →</button>`;
 setTimeout(()=>{const l=$('simpleLevels');if(l&&document.body.classList.contains('simple'))l.innerHTML=levelChartHtml();},0);}
function update(){
 maybeAutoFill();sanitizeQuestState();persist();setInputs();
 {const ready=s.playerPicked!==false&&s.opponentPicked!==false;
  $('pickFirst').hidden=ready;document.querySelector('.lab-grid').hidden=!ready;document.querySelector('.intent').hidden=!ready;{const bb=document.querySelector('.bottom-band');if(bb)bb.hidden=!ready;}
  const pb=$('pickPlayerBtn'),ob=$('pickOpponentBtn');
  pb.textContent=s.playerPicked===false?'Choose your champion':'✓ '+E.player(s).name+' (change)';pb.classList.toggle('done',s.playerPicked!==false);
  ob.textContent=s.opponentPicked===false?'Choose the enemy':'✓ '+E.encounter(s).name+' (change)';ob.classList.toggle('done',s.opponentPicked!==false);
  if(!ready){result=null;scheduleSimple();return;}syncIdeas();scheduleSimple();if(window.LabTour)window.LabTour.maybeAutoStart();}$('baseButton').innerHTML=(s.base==='none'?'Empty slot':safe(E.ITEMS[s.base].name))+' <span>⌄</span>';{const bl=$('baseLabel');if(bl)bl.innerHTML=`YOUR SLOT ${s.swapSlot+1} <button type="button" class="slot-link" data-action="inventory">change</button>`;}$('testButton').innerHTML=safe(E.ITEMS[s.test].name)+' <span>⌄</span>';
 const m=E.getSupport(s);
 const chip=document.querySelector('.model-chip');chip.innerHTML=m.ready?`<span></span> ${m.kind==='generic'?'AUTOS + YOUR NUMBERS':m.kind==='focused'?'FOCUSED SIMULATION':'BASE STATS + ITEMS'}`:'MODEL PENDING';
 chip.title=m.reason;
 if(!m.ready){
  result=null;emptyOutcome('base','awaiting verified model');emptyOutcome('test','no false verdict');
  $('resultHeading').textContent='This matchup needs a model.';
  $('insightText').textContent=m.reason;
  $('currentStart').textContent='—';$('survivalChange').textContent='—';$('damageChange').textContent='—';
  $('breakpointNumber').textContent='NOT MODELED';$('breakpointExplain').textContent='Open model coverage to see which mechanics are missing.';
  $('thresholdLine').innerHTML='';$('discoveries').innerHTML='';
  $('timeline').innerHTML='<text x="340" y="88" font-size="14" fill="#bbc5d0" text-anchor="middle">No verified damage timeline for this matchup</text>';
  $('eventTabs').innerHTML='';$('eventDetail').innerHTML='<span class="detail-icon">◇</span><div>Pick one of the modeled threats to unlock the damage timeline. Open model coverage for the list.</div>';
  $('suggestions').innerHTML='<p class="disc-caveat" style="padding:12px">Item rankings are paused until the required champion mechanics are available.</p>';
  $('discoverSubtitle').textContent='Model coverage comes before recommendations.';$('discoveryCount').textContent=`${E.ROSTER_LIST.length} selectable · ${threatNames().length} threats modeled`;
  return;
 }
 result=E.evaluate(s);const a=result;
 outcome($('baseOutcome'),a.current,'base');outcome($('testOutcome'),a.test,'test');
 $('resultHeading').textContent=a.current.dead!==a.test.dead?'One item changes the ending.':a.deltaHp>=0?'Protection, measured.':'Every choice has a cost.';
 $('insightText').innerHTML=(m.kind==='generic'?`<b>${safe(E.encounter(s).name)}'s abilities aren't modeled yet:</b> this uses their basic attacks and the combo numbers you enter in Advanced assumptions. `:'')+insight(a);
 $('currentStart').textContent=fmt(a.current.startHp);
 $('survivalChange').textContent=signed(a.deltaHp)+' HP';$('survivalChange').className=a.deltaHp>=0?'positive':'danger';
 const autoOk=a.baseAuto.available!==false&&a.testAuto.available!==false;
 $('damageChange').textContent=autoOk?signed(a.deltaDamage):'NOT MODELED';$('damageChange').className=autoOk?(a.deltaDamage>=0?'positive':'danger'):'';
 $('damageChange').title=autoOk?'':'This champion’s attack-damage growth is not verified for patch '+E.PATCH+', so no damage estimate is shown.';
 const kind=resistKind(a.current);const bp=kind==='mr'?a.bp:E.breakpointFor(s,s.base,kind);result.bpKind=kind;result.bpView=bp;
 $('breakpointNumber').textContent=bp.needed===0?'ALREADY SAFE':bp.needed===null||bp.reachable===false?'NOT FOUND':`+${fmt(bp.needed)} ${KIND_LABEL[kind]}`;
 $('breakpointExplain').textContent=bp.needed===0?'Your current build survives this exact spell sequence.':bp.needed===null||bp.reachable===false?`Even extreme extra ${KIND_LABEL[kind]} does not prevent death at this starting health.`:`Minimum extra ${KIND_LABEL[kind]} your current choice needs to finish the selected ${kind==='armor'?'physical ':kind==='hp'?'true-damage ':''}burst above 0 HP.`;
 const tb=E.survivalThreshold(s,s.base),tt=E.survivalThreshold(s,s.test);const pct=x=>x.reachable?x.pct+'%':'never';
 $('thresholdLine').innerHTML=`<span>Lowest starting HP that survives</span><b class="current">${pct(tb)}</b><i>→</i><b class="test">${pct(tt)}</b>`;
 $('thresholdLine').title='Current item → alternative. Same spells, same conditions, whole-percent search.';
 makeTimeline();if(!$('ideasBox')||!$('ideasBox').hidden){makeSuggestions();makeDiscoveries();}
}
function pathFor(sim,xOf,yOf,tmax){let path=`M ${xOf(0)} ${yOf(sim.startHp)}`;
 for(let i=1;i<sim.events.length;i++){const p=sim.events[i];path+=` L ${xOf(p.time)} ${yOf(p.before)} L ${xOf(p.time)} ${yOf(Math.max(0,p.after))}`}
 path+=` L ${xOf(tmax)} ${yOf(Math.max(0,sim.hp))}`;return path;}
function makeTimeline(){const a=result;const svg=$('timeline');
 const all=[...a.current.events.slice(1),...a.test.events.slice(1)];
 const tmax=Math.max(3,Math.ceil((Math.max(0,...all.map(e=>e.time))+.4)*2)/2);
 const max=Math.max(a.current.maxHp,a.test.maxHp)*1.06;const left=44,right=651,top=18,bottom=157;
 const x=t=>left+(right-left)*t/tmax;const y=hp=>bottom-(Math.min(max,Math.max(0,hp))/max)*(bottom-top);
 let parts=[`<defs><linearGradient id="goldline" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#e5c89a"/><stop offset="1" stop-color="#a28567"/></linearGradient><linearGradient id="tealline" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#5f9d9a"/><stop offset="1" stop-color="#9cdec2"/></linearGradient></defs>`];
 for(let t=0;t<=4;t++){const yy=top+(bottom-top)*t/4;parts.push(`<line x1="${left}" y1="${yy}" x2="${right}" y2="${yy}" stroke="#263343" stroke-width="1" stroke-dasharray="3 7"/>`)}
 parts.push(`<line x1="${left}" y1="${bottom}" x2="${right}" y2="${bottom}" stroke="#8d5257" stroke-width="1.5" stroke-dasharray="4 5"/><text x="9" y="${bottom+4}" font-size="10" fill="#bb7d86">0</text>`);
 parts.push(`<text x="9" y="${top+6}" font-size="10" fill="#8595ad">HP</text>`);
 parts.push(`<path d="${pathFor(a.current,x,y,tmax)}" stroke="url(#goldline)" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`);
 parts.push(`<path d="${pathFor(a.test,x,y,tmax)}" stroke="url(#tealline)" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`);
 const times=[...new Set(all.map(e=>e.time.toFixed(2)))].map(Number).sort((p,q)=>p-q);let lastLabel=-99;
 for(const tm of times){const xx=x(tm);parts.push(`<line x1="${xx}" y1="${top-1}" x2="${xx}" y2="${bottom}" stroke="#56616d" stroke-width="1" stroke-dasharray="3 4"/>`);if(xx-lastLabel>26){parts.push(`<text x="${xx}" y="188" font-size="10" fill="#9aaabd" text-anchor="middle">${tm.toFixed(1)}s</text>`);lastLabel=xx;}}
 const dot=(e,fill)=>{const r=s.activeEvent===e.id?6:4.5;return e.negated?`<circle cx="${x(e.time)}" cy="${y(Math.max(0,e.after))}" r="${r}" fill="none" stroke="${fill}" stroke-width="2"/>`:`<circle cx="${x(e.time)}" cy="${y(Math.max(0,e.after))}" r="${r}" fill="${fill}" stroke="#111b28" stroke-width="2"/>`;};
 for(const e of a.current.events.slice(1))parts.push(dot(e,'#d6b48b'));
 for(const e of a.test.events.slice(1))parts.push(dot(e,'#84cebd'));
 svg.innerHTML=parts.join('');
 const tabs=[];const seen=new Set();for(const ev of [...a.current.events.slice(1),...a.test.events.slice(1)].sort((p,q)=>p.time-q.time)){if(seen.has(ev.id)||ev.kind==='tick')continue;seen.add(ev.id);tabs.push(ev);}
 const ticks=a.current.events.some(e=>e.kind==='tick')||a.test.events.some(e=>e.kind==='tick');
 $('eventTabs').innerHTML=tabs.map(ev=>{const c=a.current.events.find(z=>z.id===ev.id);return `<button class="event-tab ${s.activeEvent===ev.id?'active':''} ${ev.approx?'approx':''}" data-action="event" data-event="${safe(ev.id)}" title="${safe(ev.title)}${ev.approx?' (approximate model)':''}">${safe(eventLabel(ev.id,ev.title))}${ev.approx?'*':''} <span style="opacity:.6;font-weight:400">${c?fmt(c.damage):'—'}</span></button>`}).join('')+(ticks?'<span class="tick-note">+ delayed Death’s Dance ticks</span>':'')||'<span style="font-size:11px;color:#8998aa">No abilities selected. Toggle a spell above.</span>';
 const active=tabs.find(ev=>ev.id===s.activeEvent)||tabs[tabs.length-1];
 if(!active){$('eventDetail').innerHTML=`<span class="detail-icon">✧</span><div>Select an ability to inspect its damage calculation.</div>`;return;}
 const cur=a.current.events.find(ev=>ev.id===active.id),alt=a.test.events.find(ev=>ev.id===active.id);
 const side=(label,e)=>e?`<div class="detail-side"><b>${label}:</b> ${safe(e.detail||'')} <b>${fmt(e.damage)}</b> HP damage.</div>`:`<div class="detail-side"><b>${label}:</b> this hit did not happen in this build.</div>`;
 $('eventDetail').innerHTML=`<span class="detail-icon">${active.itemProc?"◆":safe(eventLabel(active.id,active.title))}</span><div><b>${safe(active.title)}</b>${active.approx?' <span class="approx-tag" title="This hit uses a documented simplification; see Method.">approximate</span>':''} · ${safe(active.damageType||'magic')} damage.${side('Current',cur)}${side('Alternative',alt)}${active.damageType==='true'?'<div class="detail-side">True damage bypasses MR, armor and type-specific (magic or physical) shields.</div>':''}${active.hypothetical?'<div class="detail-side">This is a user-specified physical hit, reduced by armor; magic-only shields do not block it. It is not a calculated enemy attack.</div>':''}</div>`;
}
// Plain-language reasons to build an item in this fight.
const isFinished=id=>{const it=E.ITEMS[id];return !!it&&!['component','starter'].includes(it.kind)&&!I.canRepeat(id,E.ITEMS)&&it.cost>=1000;};
function whyLines(p,ctx){
 const it=E.ITEMS[p.id],out=[],foe=ctx.foe,pr=ctx.profile;
 const phys=pr.total?Math.round(pr.physical/pr.total*100):0,mag=pr.total?Math.round(pr.magic/pr.total*100):0;
 if(p.flips)out.push(`Turns a loss into a survival against ${foe}'s burst`);
 for(const w of p.why||[])if(/revive|Spell shield|stasis|Shields absorb|delays/.test(w))out.push(w);
 if(it.armor>0&&phys>=35)out.push(`${foe}'s burst is ${phys}% physical: +${fmt(it.armor)} armor cuts it`);
 if(it.mr>0&&mag>=35)out.push(`${foe}'s burst is ${mag}% magic: +${fmt(it.mr)} MR cuts it`);
 if(p.deltaDamage>0)out.push(`+${fmt(p.deltaDamage)} damage to ${foe} from your combo and attacks`);
 if(p.deltaHp>0&&!out.length)out.push(`+${fmt(p.deltaHp)} HP left after ${foe}'s burst`);
 if(p.lean>0)out.push('Matches what your build already goes for');
 return out.slice(0,3);
}
function candidateList(){
 const all=E.suggestions(s),F=window.LabItemFit,champ=E.player(s);
 const prof=F?F.profile(champ.portrait,(E.threatStats(champ.id)||{}).melee):null;
 const buildItems=(s.build||[]).filter(x=>x!=='none'&&!I.isBoot(x)).map(x=>E.ITEMS[x]).filter(Boolean);
 let opts=F?all.filter(o=>!F.misfit(prof,E.ITEMS[o.id],s.level,buildItems)&&!HIDDEN_ITEMS.has(o.id)):all;const fitted=!!F&&opts.length>0;if(!opts.length)opts=all;
 const base=O&&O.combo?O.combo(s,s.base):null,autoOk=E.autoSample(s,s.base).available!==false;
 for(const o of opts){o.lean=F?F.leaning(E.ITEMS[o.id],buildItems):0;
  if(base&&base.ready){const c=O.combo(s,o.id);o.deltaDamage=(c.ready?c.total-base.total:0)+(autoOk?o.deltaDamage:0);}else if(!autoOk)o.deltaDamage=0;}
 return {opts,fitted,champ,foe:E.encounter(s).name,profile:E.damageProfile(E.simulate(s,s.base))};
}
function makeSuggestions(){const ctx=candidateList();let {opts}=ctx;const {fitted,champ,foe}=ctx;
 const surv=opts.filter(o=>!o.sim.dead);let picks=[],intro;
 const who=fitted?`Items ${champ.name} builds`:'Items';
 if(s.tab==='survive'){
  picks=[...opts].sort((a,b)=>(a.sim.dead-b.sim.dead)||(b.sim.hp-a.sim.hp)||(b.lean-a.lean)).slice(0,3);
  intro=`${who}, ranked by HP left after ${foe}’s burst.`;
 }else if(s.tab==='damage'){
  picks=[...opts].sort((a,b)=>(a.sim.dead-b.sim.dead)||(b.deltaDamage-a.deltaDamage)||(b.lean-a.lean)).slice(0,3);
  intro=`${who}, ranked by the extra damage you deal to ${foe} after their armor and magic resist. Items that keep you alive come first.`;
 }else{
  // Spend smarter: finished items only, ranked by what they do for this fight per 1,000 gold.
  const full=opts.filter(o=>isFinished(o.id));
  // HP you keep and damage you deal are both health points, so they add up fairly.
  for(const o of full){o.benefit=Math.max(0,o.deltaHp)+Math.max(0,o.deltaDamage)+(o.flips?2000:0);o.value=o.benefit/(E.ITEMS[o.id].cost/1000);}
  const best=[...full].sort((a,b)=>b.benefit-a.benefit)[0];
  picks=full.filter(o=>o.benefit>0&&(!best||E.ITEMS[o.id].cost<E.ITEMS[best.id].cost||o===best)).sort((a,b)=>(a.sim.dead-b.sim.dead)||(b.value-a.value)).slice(0,3);
  for(const p of picks)if(best&&p!==best&&best.benefit>0)p.versus=`About ${Math.round(p.benefit/best.benefit*100)}% of what ${E.ITEMS[best.id].name} does here, for ${fmt(E.ITEMS[best.id].cost-E.ITEMS[p.id].cost)} g less`;
  intro=`Finished items ${champ.name} builds, ranked by what they do against ${foe} per 1,000 gold. Good when you are behind on gold.`;
 }
 $('discoverSubtitle').textContent=intro;$('discoveryCount').textContent=`${opts.length} items fit ${champ.name} · ${surv.length} survive`;
 $('suggestions').innerHTML=picks.map((p,n)=>{
  const item=E.ITEMS[p.id];const primary=s.tab==='damage'?signed(p.deltaDamage)+' dmg':s.tab==='budget'?fmt(item.cost)+' g':signed(p.deltaHp)+' HP';
  const status=p.flips?'Flips survival':p.sim.dead?'Still falls':'Survives';
  const why=[...(p.versus?[p.versus]:[]),...whyLines(p,ctx)].slice(0,3);
  return `<button class="suggestion ${s.test===p.id?'selected':''}" data-action="test-item" data-item="${safe(p.id)}"><span class="suggestion-rank">${n+1}</span>${itemVisual(p.id)}<span class="suggestion-body"><strong>${safe(item.name)}</strong><small>${status}${s.tab==='budget'?'':' · '+fmt(item.cost)+' g'}</small>${why.length?`<span class="suggestion-why">${why.map(w=>`<i>${safe(w)}</i>`).join('')}</span>`:''}</span><span class="suggestion-side"><strong>${primary}</strong><small>${s.tab==='budget'?signed(p.deltaHp)+' HP':''}</small></span></button>`}).join('')||'<p class="disc-caveat" style="padding:12px">No item your champion builds helps here.</p>';
}
// Next items: fills your empty slots one at a time with the item that helps most for your goal,
// given everything you already have. Not a full build guide: only the next few slots.
function nextItems(){
 const F=window.LabItemFit,champ=E.player(s),prof=F?F.profile(champ.portrait,(E.threatStats(champ.id)||{}).melee):null;
 const build=[...s.build],steps=[];
 const empty=()=>build.findIndex((x,i)=>x==='none'&&!midReserved(i));
 const evalBuild=b=>{const t=syncBuild({...s,build:[...b],sharedItems:[...s.sharedItems]});const n=I.normalized(t,E.ITEMS);t.sharedItems=n.shared;
  const sim=E.simulate(t,t.base),c=O&&O.combo?O.combo(t,t.base):null;let a=0;try{const x=E.autoSample(t,t.base);a=x.available!==false?x.damage:0}catch{}return {dead:sim.dead,hp:sim.hp,dmg:(c&&c.ready?c.total:0)+a};};
 let cur=evalBuild(build);
 for(let step=0;step<3;step++){const slot=empty();if(slot<0)break;
  const items=(b=>b.map(x=>E.ITEMS[x]).filter(Boolean))(build.filter(x=>x!=='none'&&!I.isBoot(x)));
  const cands=Object.values(E.ITEMS).filter(it=>it.id!=='none'&&!HIDDEN_ITEMS.has(it.id)&&isFinished(it.id)&&(!F||!F.misfit(prof,it,18,items))&&!build.some(x=>I.conflicts(it.id,x,E.ITEMS)));
  let best=null;
  for(const it of cands){const b=[...build];b[slot]=it.id;const r=evalBuild(b);const dHp=r.hp-cur.hp,dDmg=r.dmg-cur.dmg;
   const score=(r.dead?0:5000)+(s.tab==='damage'?dDmg+.3*dHp:s.tab==='budget'?(dHp+dDmg)/(it.cost/1000):dHp+.3*dDmg);
   if(!best||score>best.score)best={it,score,dHp,dDmg,r,slot};}
  if(!best)break;build[best.slot]=best.it.id;
  const why=[];if(cur.dead&&!best.r.dead)why.push('You survive the burst with it');
  if(best.dHp>0)why.push(`+${fmt(best.dHp)} HP left after the burst`);if(best.dDmg>0)why.push(`+${fmt(best.dDmg)} damage to ${E.encounter(s).name}`);
  steps.push({slot:best.slot,id:best.it.id,why});cur=best.r;}
 return steps;
}
function viewNextItems(){
 // The first item depends on your plan for the game, so it comes from you; the next ones build on it.
 if(!s.build.some(x=>x!=='none'&&!I.isBoot(x)&&isFinished(x))){popup('Your next items','<p class="disc-lead">Pick your first item first. Your next items depend on what you start with (for example, a second crit item only makes sense after the first one).</p><div class="disc-buttons"><button class="button-primary" data-action="inventory">Pick my first item</button></div>','Next items · patch '+E.PATCH);window.__nextSteps=[];return;}
 const steps=nextItems(),goal=s.tab==='damage'?'your damage':s.tab==='budget'?'value for your gold':'surviving the burst';
 const body=steps.length?`<p class="disc-lead">Your next items, one slot at a time, for <strong>${goal}</strong> against ${safe(E.encounter(s).name)}. Each pick counts the items before it.</p>
 <div class="next-list">${steps.map((st,n)=>`<div class="next-row"><span class="suggestion-rank">${n+1}</span>${itemVisual(st.id)}<div><strong>Slot ${st.slot+1}: ${safe(E.ITEMS[st.id].name)}</strong><small>${fmt(E.ITEMS[st.id].cost)} g${st.why.length?' · '+safe(st.why.join(' · ')):''}</small></div></div>`).join('')}</div>
 <div class="disc-buttons"><button class="button-primary" data-action="next-items-add">Add these to my build</button></div>
 <p class="disc-caveat">Only finished items your champion builds. Change the goal at the top (survive, damage or spend smarter) to get a different order. This is not a full build guide.</p>`
 :'<p class="disc-lead">Your build has no empty slots. Empty a slot in Your build to get a suggestion for it.</p>';
 popup('Your next items',body,'Next items · patch '+E.PATCH);window.__nextSteps=steps;
}
function makeDiscoveries(){const list=E.discoveries(s);
 $('discoveries').innerHTML=list.length?`<div class="disc-title">Discoveries</div>`+list.map(d=>`<button class="discovery-line" ${d.id?`data-action="test-item" data-item="${safe(d.id)}"`:'disabled'}><span>✧</span>${safe(d.text)}</button>`).join(''):'';
}
function showModal(target){modalTarget=target;let root=$('modalRoot');root.hidden=false;root.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><div class="modal-head"><div><div class="section-label">CHOOSE YOUR PATH</div><h2 id="modalTitle">${target==='base'?'Change your current item':'Test an alternative item'}</h2></div><button data-action="close-modal" aria-label="Close item picker">✕</button></div><input id="itemSearch" class="modal-search" placeholder="Search an item, like Maw, Zhonya or armor…" autocomplete="off" aria-label="Search item"><div class="modal-list" id="modalList"></div><div class="modal-bottom">${Object.keys(E.ITEMS).length-1} items · Summoner's Rift · patch ${E.PATCH}. Badges show how much of each item is simulated.</div></div>`;
 $('itemSearch').addEventListener('input',renderModalList);renderModalList();$('itemSearch').focus();}
const KIND_GROUPS=[['defense','Defense'],['hybrid','Fighter & lifelines'],['damage','Attack damage'],['mage','Ability power'],['support','Support'],['component','Components'],['starter','Starters'],['neutral','Other']];
function itemProblem(id){if(id==='none')return null;const other=modalTarget==='base'?s.test:s.base;const shared=I.normalized(s,E.ITEMS).shared;
 for(const k of shared){if(k&&k!=='none'&&I.conflicts(id,k,E.ITEMS))return `Conflicts with ${inventoryItemLabel(k)} in your build`;}
 return null;}
function renderModalList(){const q=$('itemSearch').value.trim();const S=window.LabSearch;
 const row=item=>{const why=itemProblem(item.id);return `<button class="modal-item ${why?'blocked':''} ${s[modalTarget]===item.id?'current':''}" data-action="pick-item" data-item="${item.id}" ${why?`aria-disabled="true" title="${safe(why)}"`:''}>${itemVisual(item.id)}<span class="mi-text"><strong>${safe(item.name)} ${badge(item.id)}</strong><small>${safe(why||item.desc||'')}</small></span><span class="mi-price">${fmt(item.cost)} g</span></button>`;};
 const all=Object.values(E.ITEMS).filter(i=>!HIDDEN_ITEMS.has(i.id));let html;
 if(q&&S){
  // Best matches first: nicknames (GA, BotRK), word starts (brute, angel), initials, then the item type.
  let ranked=S.rankItems(q,all.filter(i=>i.id!=='none'));
  if(!ranked.length){const ql=q.toLowerCase();ranked=all.filter(i=>i.id!=='none'&&(i.kind.includes(ql)||(i.desc||'').toLowerCase().includes(ql)));}
  html=ranked.length?`<div class="modal-group">Best matches</div>`+ranked.map(row).join(''):'';
 }else{const ql=q.toLowerCase();const arr=all.filter(item=>!ql||item.name.toLowerCase().includes(ql));
  html=KIND_GROUPS.map(([kind,label])=>{const items=arr.filter(i=>i.kind===kind).sort((a,b)=>a.cost-b.cost);if(!items.length)return '';return `<div class="modal-group">${safe(label)}</div>`+items.map(row).join('');}).join('');}
 $('modalList').innerHTML=html||'<div style="padding:25px;color:#aab8c9">No item matches this search.</div>';}
function closeModal(){if($('modalRoot').querySelector('.whats-new'))markWhatsNew();$('modalRoot').hidden=true;$('modalRoot').innerHTML='';modalTarget=null;}
function saveExperiment(){let notes=[];try{notes=JSON.parse(localStorage.getItem('lbl:notes')||'[]')}catch{};const entry={id:Date.now().toString(36)+Math.random().toString(36).slice(2,5),state:modelState(),date:new Date().toLocaleDateString('en-GB'),name:`${E.player(s).name} vs ${E.encounter(s).name} · ${E.ITEMS[s.base].name} → ${E.ITEMS[s.test].name}`,desc:`${adThreat()?fmt(s.enemyBonusAd)+' bonus AD':fmt(s.ap)+' AP'} · ${s.hpPct}% HP · Level ${s.level}`};notes.unshift(entry);notes=notes.slice(0,30);try{localStorage.setItem('lbl:notes',JSON.stringify(notes))}catch{};toast('Experiment added to your notebook.');}
function getNotes(){try{return JSON.parse(localStorage.getItem('lbl:notes')||'[]')}catch{return []}}
// Draft helper: which champion fits this draft best (draft.js). Saved on this device.
const DRAFT_KEY='lbl:draft';let draftResult=null;
function loadDraft(){let d={};try{d=JSON.parse(localStorage.getItem(DRAFT_KEY)||'{}')||{};}catch{}const ids=new Set(E.ROSTER_LIST.map(c=>c.id));const fix=(a,n)=>Array.from({length:n},(_,i)=>ids.has(a&&a[i])?a[i]:'');
 return {role:['top','jungle','mid','bot','support'].includes(d.role)?d.role:'mid',allies:fix(d.allies,4),enemies:fix(d.enemies,5),lane:ids.has(d.lane)?d.lane:''};}
function saveDraft(d){try{localStorage.setItem(DRAFT_KEY,JSON.stringify(d));}catch{}}
const DRAFT_MODES={quick:'Quick pick',draft:'Full draft',enemy:'Enemy team',shop:'What to buy',duo:'Bot lane 2v2',games:'My games',alerts:'Patch alerts'};
function draftMode(){try{const m=localStorage.getItem('lbl:draftMode');return DRAFT_MODES[m]?m:m===null?'quick':'draft';}catch{return 'draft';}}
function draftTabs(){const m=draftMode();return `<div class="draft-tabs" role="tablist">${Object.entries(DRAFT_MODES).map(([k,v])=>`<button role="tab" aria-selected="${m===k}" class="draft-role ${m===k?'active':''}" data-action="draft-mode" data-mode="${k}">${v}</button>`).join('')}</div>`;}
const champOptions=(cur,label)=>`<option value="">${safe(label)}</option>${[...E.ROSTER_LIST].sort((a,b)=>a.name.localeCompare(b.name)).map(c=>`<option value="${safe(c.id)}" ${cur===c.id?'selected':''}>${safe(c.name)}</option>`).join('')}`;
function loadJson(k,def){try{return {...def,...(JSON.parse(localStorage.getItem(k)||'{}')||{})};}catch{return def;}}
function saveJson(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch{}}
let muResult=null,duoResult=null;
// ---- Quick pick: your position and the enemy, one clear answer. ----
let quickResult=null;
function quickView(P){const q=loadJson('lbl:quick',{role:'mid',foe:''}),RN=POOL_ROLES;
 P.innerHTML=`<div class="section-label">DRAFT HELPER / QUICK PICK</div>${draftTabs()}<h1>What should I pick<br><em>against them?</em></h1>
 <p class="disc-lead">Two choices: your position and the enemy you'll face. You get one pick with its runes and items. Everything else is one tap away under "More".</p>
 <div class="draft-form"><div class="draft-col"><b>Your position</b><div class="draft-roles">${Object.entries(RN).map(([k,v])=>`<button class="draft-role ${q.role===k?'active':''}" data-action="quick-role" data-role="${k}">${v}</button>`).join('')}</div>
 <b>The enemy</b><select data-quick="foe" aria-label="The enemy champion">${champOptions(q.foe,'Enemy champion')}</select></div></div>
 <div class="disc-buttons"><button class="button-primary" data-action="quick-run" ${q.foe?'':'disabled'}>Show my pick</button></div><div id="draftResults">${quickResult?quickHtml(quickResult):''}</div>`;}
function runQuick(){const q=loadJson('lbl:quick',{role:'mid',foe:''}),DR=window.LabDraft;if(!DR||!q.foe)return;const box=$('draftResults');if(box)box.innerHTML='<p class="disc-lead">Checking every champion for this position…</p>';
 setTimeout(()=>{try{quickResult=DR.rank({role:q.role,allies:[],enemies:[q.foe],lane:q.foe,limit:3,pool:poolFor(q.role)});quickResult.foe=q.foe;}catch(e){quickResult={picks:[],foe:q.foe};}if($('draftResults'))$('draftResults').innerHTML=quickHtml(quickResult);},30);}
function quickHtml(r){if(!r.picks.length)return '<p class="disc-caveat">No pick could be scored against this champion in this position.</p>';const C={};for(const c of E.ROSTER_LIST)C[c.id]=c;
 const p=r.picks[0],items=(p.plan&&p.plan.slots||[]).map(x=>safe(x.name)).join(' → '),ks=p.runes?p.runes.pages[0].keystone.name:(window.LabOffense.KEYSTONES[p.setup.keystone]||'');
 draftResult=r;
 return `<div class="quick-card"><img class="roster-face" src="${img('champion',p.portrait)}" alt=""><div><small>YOUR PICK</small><strong>${safe(p.name)}</strong><span>${safe(p.reasons[0]||'')}</span></div></div>
 <p class="draft-setup"><b>Runes:</b> ${safe(ks)} · ${safe(p.setup.spells.map(x=>window.LabOffense.SPELLS[x]).join(' + '))}<br><b>Items:</b> ${items}</p>
 ${r.picks.length>1?`<p class="draft-setup"><b>Also good:</b> ${r.picks.slice(1).map(x=>safe(x.name)).join(', ')}</p>`:''}
 <div class="disc-buttons"><button class="button-secondary" data-action="draft-open" data-id="${safe(p.id)}">Open in the lab vs ${safe(C[r.foe].name)}</button><button class="button-secondary" data-action="champ-open" data-id="${safe(p.id)}">${safe(p.name)}'s page</button></div>
 <details class="quick-more"><summary>More: why, scores, items and runes in detail</summary>${draftResultsHtml(r)}</details>`;}


// ---- Build paths: the parts of an item, cheapest first (Riot's recipes and prices for this patch). ----
function pathHtml(ref){const DR=window.LabDraft;if(!DR||!DR.buildPath||!ref)return '';let p=null;try{p=DR.buildPath(ref);}catch{p=null;}if(!p||p.steps.length<2)return '';
 return `<details class="build-path"><summary>Build path: cheap parts first</summary><ol>${p.steps.map(x=>`<li>${x.kind==='combine'?`Combine into <b>${safe(x.name)}</b> <em>+${fmt(x.cost)} g</em>`:`${safe(x.name)} <em>${fmt(x.cost)} g</em>`}</li>`).join('')}</ol></details>`;}
// ---- What to buy next: your gold and items in, the next buy out. ----
let shopResult=null;
const SHOP_DEF={me:'',role:'',foe:'',gold:0,have:[]};
function loadShop(){const d=loadJson('lbl:shop',SHOP_DEF);if(!Array.isArray(d.have))d.have=[];if(!d.me&&s.playerPicked!==false&&s.player)d.me=s.player;if(!d.foe&&s.opponentPicked!==false&&s.opponent)d.foe=s.opponent;return d;}
function shopItemName(ref){const DR=window.LabDraft,K=window.LabItemCatalog||{};if(E.ITEMS[ref])return E.ITEMS[ref].name;const b=(K.BOOTS||{})[ref]||(K.PARTS||{})[ref];return b?b.name:String(ref);}
function shopOptions(){const K=window.LabItemCatalog||{},all=Object.values(E.ITEMS).filter(i=>i.id!=='none'&&!HIDDEN_ITEMS.has(i.id)&&i.dd);
 const groups=[['component','Parts'],['defense','Defense'],['hybrid','Fighter'],['damage','Attack damage'],['mage','Ability power'],['support','Support'],['starter','Starters']];
 const boots=Object.entries(K.BOOTS||{}).sort((a,b)=>a[1].cost-b[1].cost);
 return `<option value="">Add an item you have…</option><optgroup label="Boots">${boots.map(([d,b])=>`<option value="${d}">${safe(b.name)} (${fmt(b.cost)} g)</option>`).join('')}</optgroup>`+groups.map(([k,l])=>{const it=all.filter(i=>i.kind===k).sort((a,b)=>a.cost-b.cost||a.name.localeCompare(b.name));return it.length?`<optgroup label="${l}">${it.map(i=>`<option value="${safe(i.id)}">${safe(i.name)} (${fmt(i.cost)} g)</option>`).join('')}</optgroup>`:'';}).join('');}
function shopView(P){const d=loadShop(),role=d.role||(d.me?guessRole(d.me):'mid'),RN=POOL_ROLES;
 P.innerHTML=`<div class="section-label">DRAFT HELPER / WHAT TO BUY</div>${draftTabs()}<h1>What should I<br><em>buy next?</em></h1>
 <p class="disc-lead">Enter your champion, your gold and the items you already have. You get the next item of your build and the parts your gold covers right now.</p>
 <div class="draft-form"><div class="draft-col"><b>Your champion</b><select data-shop="me" aria-label="Your champion">${champOptions(d.me,'Your champion')}</select>
  <b>Your position</b><div class="draft-roles">${Object.entries(RN).map(([k,v])=>`<button class="draft-role ${role===k?'active':''}" data-action="shop-role" data-role="${k}">${v}</button>`).join('')}</div>
  <b>Your lane opponent (optional)</b><select data-shop="foe" aria-label="Your lane opponent">${champOptions(d.foe,'Lane opponent')}</select></div>
  <div class="draft-col"><b>Your gold</b><input class="shop-gold" data-shop="gold" type="number" inputmode="numeric" min="0" max="20000" step="50" value="${Number(d.gold)||0}" aria-label="Your gold">
  <b>Items you have</b><select data-shop="add" aria-label="Add an item you have">${shopOptions()}</select>
  <div class="shop-have">${d.have.length?d.have.map((r,i)=>`<button class="chip" data-action="shop-remove" data-i="${i}" aria-label="Remove ${safe(shopItemName(r))}">${safe(shopItemName(r))} ✕</button>`).join(''):'<small>None yet</small>'}</div></div></div>
 <div class="disc-buttons"><button class="button-primary" data-action="shop-run" ${d.me?'':'disabled'}>What should I buy?</button></div><div id="draftResults">${shopResult?shopHtml(shopResult):''}</div>`;}
function runShop(){const d=loadShop(),DR=window.LabDraft;if(!DR||!d.me)return;const role=d.role||guessRole(d.me);
 try{shopResult=DR.nextBuy({me:d.me,role,foes:d.foe?[d.foe]:[],have:d.have,gold:Number(d.gold)||0});}catch(e){shopResult=null;}
 const box=$('draftResults');if(box)box.innerHTML=shopResult?shopHtml(shopResult):'<p class="disc-caveat">Could not work out a build for this champion.</p>';}
function shopHtml(r){if(r.finished)return `<p class="draft-sum"><b>Your build is complete.</b> You have every item of the usual build. Spend extra gold on potions, wards or an Elixir.</p>`;
 if(!r.target)return '';if(!r.steps)return `<p class="draft-sum">Next item: <b>${safe(r.target.name)}</b>.</p>`;
 const head=r.complete?`<b>Buy ${safe(r.target.name)} now.</b> You have enough gold${r.left?`, with ${fmt(r.left)} g left over`:''}.`
  :r.spend?`<b>Buy the parts marked "now".</b> They cost ${fmt(r.spend)} g. You need ${fmt(r.stillNeed)} g more to finish ${safe(r.target.name)}.`
  :`<b>Not enough gold for a part yet.</b> The cheapest part of ${safe(r.target.name)} costs ${fmt(Math.min(...r.steps.filter(x=>x.kind==='part').map(x=>x.cost).concat([r.stillNeed])))} g.`;
 const mark=x=>x.kind==='have'?'<i class="shop-tag have">have</i>':x.buy?'<i class="shop-tag now">now</i>':'<i class="shop-tag later">later</i>';
 return `<div class="quick-card shop-card"><div><small>NEXT ITEM</small><strong>${safe(r.target.name)}</strong><span>${safe(r.target.why||'')}</span></div></div>
 <p class="draft-sum">${head}</p>
 <ol class="shop-steps">${r.steps.map(x=>`<li class="${x.kind}">${mark(x)}${x.kind==='combine'?`Combine into <b>${safe(x.name)}</b>`:safe(x.name)} <em>${x.kind==='have'?'':(x.kind==='combine'?'+':'')+fmt(x.cost)+' g'}</em></li>`).join('')}</ol>
 ${r.spend?`<div class="disc-buttons"><button class="button-secondary" data-action="shop-bought">I bought these</button></div>`:''}
 <p class="draft-setup"><b>Your build:</b> ${r.plan.map(x=>x.done?`<s>${safe(x.name)}</s>`:safe(x.name)).join(' → ')}</p>
 <p class="disc-caveat">${r.source==='meta'?'The build is what high-rank players buy with this champion in this position, with swaps for your lane opponent.':'The build is the rule of thumb for this champion\'s class, with swaps for your lane opponent.'} Prices and recipes are Riot's for patch ${safe(E.PATCH)}. Parts are listed cheapest first; you can buy them in any order.</p>`;}
function shopBought(){const d=loadShop(),r=shopResult;if(!r||!r.steps)return;const K=window.LabItemCatalog||{};
 const byDd={};for(const it of Object.values(E.ITEMS))if(it&&it.dd&&!byDd[it.dd])byDd[it.dd]=it.id;const refOf=dd=>byDd[dd]||String(dd);
 const DR=window.LabDraft;let arr=d.have.slice();const take=dd=>{const i=arr.findIndex(x=>{const n=E.ITEMS[x]?E.ITEMS[x].dd:Number(x);return n===dd;});if(i>=0)arr.splice(i,1);};
 const own=[];r.steps.forEach(x=>{if(!x.buy)return;if(x.kind==='combine'){for(const k of x.kids)take(r.steps[k].dd);}arr.push(refOf(x.dd));});
 d.have=arr;d.gold=r.left;saveJson('lbl:shop',d);shopResult=null;draftView();runShop();toast('Updated your items and gold.');}
// ---- The enemy team in short. ----
let enemyResult=null;const LANES5=['top','jungle','mid','bot','support'];
function loadEnemy(){const d=loadJson('lbl:enemyTeam',{enemies:[],you:[],live:null});let e=Array.isArray(d.enemies)?d.enemies:[];if(!e.some(Boolean))e=loadDraft().enemies;const y=Array.isArray(d.you)?d.you:[];const ids=new Set(E.ROSTER_LIST.map(c=>c.id));const fix=a=>Array.from({length:5},(_,i)=>ids.has(a[i])?a[i]:'');const live=d.live&&typeof d.live==='object'?d.live:null;return {enemies:fix(e),you:fix(y),live};}
function enemyView(P){const d=loadEnemy();
 P.innerHTML=`<div class="section-label">DRAFT HELPER / ENEMY TEAM</div>${draftTabs()}<h1>What is their<br><em>team about?</em></h1>
 <p class="disc-lead">In a game? Type in the champions from the loading screen. Their team alone gives their damage type, who to watch out for, when they get strong and what helps. Add your team too for every lane matchup with a tip.</p>
 ${liveBoxHtml()}${liveRosterHtml(d)}
 <div class="draft-form"><div class="draft-col"><b>Their team</b>${d.enemies.map((x,i)=>`<select data-enemyteam="${i}" aria-label="Their ${POOL_ROLES[LANES5[i]]}">${champOptions(x,'Their '+POOL_ROLES[LANES5[i]])}</select>`).join('')}</div>
 <div class="draft-col"><b>Your team (optional)</b>${d.you.map((x,i)=>`<select data-yourteam="${i}" aria-label="Your ${POOL_ROLES[LANES5[i]]}">${champOptions(x,'Your '+POOL_ROLES[LANES5[i]])}</select>`).join('')}</div></div>
 <div class="disc-buttons"><button class="button-primary" data-action="enemy-run" ${d.enemies.some(Boolean)?'':'disabled'}>Sum up their team</button></div><div id="draftResults">${enemyResult?enemyHtml(enemyResult):''}</div>`;}
function runEnemy(){const d=loadEnemy(),DR=window.LabDraft;if(!DR)return;const box=$('draftResults');if(box)box.innerHTML='<p class="disc-lead">Sizing up their team…</p>';
 setTimeout(()=>{try{const roles={};d.enemies.forEach((x,i)=>{if(x)roles[x]=LANES5[i]});enemyResult=DR.enemyTeam(d.enemies.filter(Boolean),{roles});if(enemyResult&&DR.gameOverview&&d.you.some(Boolean))enemyResult.lanes=DR.gameOverview(d.you,d.enemies).rows;
  if(enemyResult&&d.live){enemyResult.players=d.live.players||{};const i=d.live.youIdx;const role=LANES5[i],foe=d.enemies[i];
   if(role&&foe){try{const q=DR.rank({role,allies:d.you.filter((x,n)=>x&&n!==i),enemies:d.enemies.filter(Boolean),lane:foe,limit:4,pool:poolFor(role),exclude:[d.you[i]]});enemyResult.counter={role,foe,you:d.you[i],picks:q.picks.filter(p=>p.id!==d.you[i]).slice(0,3)};}catch(e){}}}}catch(e){enemyResult=null;}if($('draftResults'))$('draftResults').innerHTML=enemyResult?enemyHtml(enemyResult):'<p class="disc-caveat">Could not sum up this team.</p>';},30);}
function enemyHtml(r){const RN=POOL_ROLES;
 return `<div class="enemy-sum">${whoAmIHtml(r)}<p class="draft-sum"><b>${safe(r.damage)}.</b> ${safe(r.when)}</p>
 ${r.watch.length?`<h3>Watch out for</h3><ul>${r.watch.map(w=>`<li><b>${safe(w.name)}</b>: ${safe(w.why)}</li>`).join('')}</ul>`:''}
 ${r.spikes.length?`<h3>When they get strong</h3><ol class="enemy-spikes">${r.spikes.map(x=>`<li><b>Minute ${x.minute}</b> ${safe(x.name)}: ${safe(x.why.join(', '))}</li>`).join('')}</ol>`:''}
 ${r.tips.length?`<h3>What helps</h3><ul>${r.tips.map(x=>`<li>${safe(x)}</li>`).join('')}</ul>`:''}
 ${r.lanes&&r.lanes.length?`<h3>Lane by lane</h3><div class="lane-rows">${r.lanes.map(l=>`<div class="lane-row"><div class="lane-pair"><img class="roster-face" src="${img('champion',l.youPortrait)}" alt=""><b>${safe(l.youName)}</b><span>vs</span><b>${safe(l.foeName)}</b><img class="roster-face" src="${img('champion',l.foePortrait)}" alt=""><small>${RN[l.role]}</small></div><p>${safe(l.verdict)}.${l.meta?` High-rank games: you win ${l.meta.winRate}% of ${l.meta.games}.`:''}</p>${l.core?`<p class="lane-tip"><b>Items:</b> ${safe(l.core)}${l.alt?`, and ${safe(l.alt)} against ${safe(l.foeName)}`:''}.</p>`:''}<div class="disc-buttons"><button class="button-secondary" data-action="lane-compare" data-me="${safe(l.you)}" data-foe="${safe(l.foe)}" data-role="${l.role}">Compare items</button></div></div>`).join('')}</div>`:''}
 ${r.counter&&r.counter.picks.length?`<h3>Counter picks for your lane</h3><p class="disc-lead">Best ${POOL_ROLES[r.counter.role]} picks against ${safe(nameOf(r.counter.foe))} with these teams, for the next time you face them.</p><div class="team-rows">${r.counter.picks.map(p=>`<div class="team-row"><img class="roster-face" src="${img('champion',p.portrait)}" alt=""><div class="team-main"><strong>${safe(p.name)}</strong><span>${safe(p.reasons[0]||'')}</span></div><button class="button-secondary" data-action="lane-compare" data-me="${safe(p.id)}" data-foe="${safe(r.counter.foe)}" data-role="${r.counter.role}">Compare</button></div>`).join('')}</div>`:''}
 <h3>Their champions</h3><div class="team-rows">${r.foes.map(f=>`<div class="team-row"><img class="roster-face" src="${img('champion',f.portrait)}" alt=""><div class="team-main"><strong>${safe(f.name)} <small>${RN[f.role]||''} · ${f.damage} damage</small></strong><span>${safe(f.labels.join(' · ')||'Not enough duels to judge')}</span>${playerLine(r.players&&r.players[f.id])}</div><button class="button-secondary" data-action="champ-open" data-id="${safe(f.id)}">Page</button></div>`).join('')}</div>
 <div class="disc-buttons">${r.lanes&&r.lanes.length?'<button class="button-primary" data-action="team-share">Share this plan with my team</button>':''}<button class="button-secondary" data-action="enemy-draft">Pick against this team</button></div>
 <p class="disc-caveat">Strength and power spikes come from this site's 1v1 duels against champions in the same position, with typical builds by minute. They leave out teamfights, crowd control between several players and positioning, so treat them as a guide.</p></div>`;}
// ---- Smart search history: your recent searches on this device, one tap to run again. ----
const HIST_KEY='lbl:smartHist';
function smartHist(){try{const h=JSON.parse(localStorage.getItem(HIST_KEY)||'[]');return Array.isArray(h)?h.filter(x=>typeof x==='string').slice(0,8):[];}catch{return [];}}
function smartRemember(text){const t=String(text||'').trim().replace(/\s+/g,' ');if(t.length<3)return;let h=smartHist();const low=t.toLowerCase();
 h=h.filter(x=>x.toLowerCase()!==low&&!low.startsWith(x.toLowerCase()));h.unshift(t);try{localStorage.setItem(HIST_KEY,JSON.stringify(h.slice(0,8)));}catch{}}
function smartHistHtml(boxId){const h=smartHist();if(!h.length)return '';
 return `<div class="smart-hist"><span>Recent</span>${h.map(x=>`<button class="chip" data-action="smart-hist" data-box="${boxId}" data-q="${safe(x)}">${safe(x)}</button>`).join('')}<button class="link-btn" data-action="smart-hist-clear" data-box="${boxId}">Clear</button></div>`;}
let smartSaveTimer=null;

// ---- Autocomplete for the smart search: suggestions narrow with each letter; arrows, Enter and tap pick one. ----
const acState={};
function acRender(el){const boxId=el.dataset.smart,ul=$(boxId+'Ac'),SS=window.LabSmartSearch;if(!ul||!SS||!SS.suggest)return;
 const v=el.value;let list=[];if(v.trim()){const low=v.trim().toLowerCase();
  const recent=smartHist().filter(h=>h.toLowerCase().startsWith(low)&&h.toLowerCase()!==low).slice(0,2).map(h=>({text:h,kind:'recent'}));
  let sug=[];try{sug=SS.suggest(v,7);}catch{sug=[];}const seen=new Set(recent.map(x=>x.text.toLowerCase()));
  list=[...recent,...sug.filter(x=>x.text.toLowerCase()!==low&&!seen.has(x.text.toLowerCase()))].slice(0,7);}
 acState[boxId]={list,active:-1};
 if(!list.length||document.activeElement!==el){acClose(boxId);return;}
 const C={};for(const c of E.ROSTER_LIST)C[c.id]=c;const tag={recent:'Recent',role:'Position',word:'',matchup:'Matchup',champion:''};
 ul.innerHTML=list.map((x,i)=>`<li role="option" id="${boxId}Ac${i}" class="smart-ac-item" data-ac="${boxId}" data-i="${i}" aria-selected="false">${x.id&&C[x.id]?`<img src="${img('champion',C[x.id].portrait)}" alt="">`:`<span class="ac-dot">${x.kind==='recent'?'↺':'›'}</span>`}<span class="ac-text">${safe(x.text)}</span>${tag[x.kind]?`<small>${tag[x.kind]}</small>`:''}</li>`).join('');
 ul.hidden=false;el.setAttribute('aria-expanded','true');el.removeAttribute('aria-activedescendant');}
function acClose(boxId){const ul=$(boxId+'Ac'),el=$(boxId+'Input');if(ul){ul.hidden=true;ul.innerHTML='';}if(el){el.setAttribute('aria-expanded','false');el.removeAttribute('aria-activedescendant');}if(acState[boxId])acState[boxId].active=-1;}
function acMove(boxId,step){const st=acState[boxId],ul=$(boxId+'Ac'),el=$(boxId+'Input');if(!st||!st.list.length||!ul||ul.hidden)return false;
 {const n=st.list.length+1;st.active=((st.active+1+step)%n+n)%n-1;}
 [...ul.children].forEach((li,i)=>li.setAttribute('aria-selected',String(i===st.active)));
 if(st.active>=0){el.setAttribute('aria-activedescendant',`${boxId}Ac${st.active}`);ul.children[st.active].scrollIntoView({block:'nearest'});}else el.removeAttribute('aria-activedescendant');return true;}
function acPick(boxId,i){const st=acState[boxId],el=$(boxId+'Input');if(!st||!st.list[i]||!el)return;const x=st.list[i];
 if(x.kind==='role'||x.kind==='word'){el.value=x.text+' ';el.focus();acRender(el);smartInput(el);return;}
 el.value=x.text;acClose(boxId);clearTimeout(smartTimer);smartRun(boxId,x.text,true);}

// ---- Share links that open straight to a comparison: #vs=ahri.zed.mid ----
function vsLink(me,foe,role){return location.href.split('#')[0]+'#vs='+[me,foe,role].filter(Boolean).join('.');}
function parseVs(hash){const m=/^#vs=([a-z0-9]+)\.([a-z0-9]+)(?:\.(top|jungle|mid|bot|support))?$/.exec(String(hash||''));if(!m)return null;const ids=new Set(E.ROSTER_LIST.map(c=>c.id));
 if(!ids.has(m[1])||!ids.has(m[2])||m[1]===m[2])return null;return {me:m[1],foe:m[2],role:m[3]||''};}
function openVs(v){if(!v)return false;const C={};for(const c of E.ROSTER_LIST)C[c.id]=c;navigate('lab');
 const text=`${C[v.me].name}${v.role?' '+v.role:''} vs ${C[v.foe].name}`;const inp=$('smartLabInput');if(!inp)return false;inp.value=text;smartRun('smartLab',text,false);
 const box=$('smartLab');if(box)box.scrollIntoView({block:'start'});return true;}


const nameOf=id=>{const c=E.ROSTER_LIST.find(x=>x.id===id);return c?c.name:id;};
const TIER_NAME={IRON:'Iron',BRONZE:'Bronze',SILVER:'Silver',GOLD:'Gold',PLATINUM:'Platinum',EMERALD:'Emerald',DIAMOND:'Diamond',MASTER:'Master',GRANDMASTER:'Grandmaster',CHALLENGER:'Challenger'};
function playerLine(p){if(!p)return '';const parts=[];const r=p.rank;
 if(r&&r.tier==='UNRANKED')parts.push('Unranked in solo queue');
 else if(r&&TIER_NAME[r.tier]){const apex=['MASTER','GRANDMASTER','CHALLENGER'].includes(r.tier);const g=(r.wins||0)+(r.losses||0);
  parts.push(`${TIER_NAME[r.tier]}${apex?'':' '+safe(r.division)} ${r.lp} LP${g?` · ${r.wins}W ${r.losses}L (${Math.round(r.wins/g*100)}%)`:''}`);}
 if(p.mastery&&p.mastery.length)parts.push('Top mastery: '+p.mastery.map(m=>safe(nameOf(m.id))).join(', '));
 return parts.length?`<small class="player-line">${parts.join(' · ')}</small>`:'';}
// Their players from the last "Find my game": rank and top mastery right under the box, so they are seen first.
function liveRosterHtml(d){const pl=d&&d.live&&d.live.players;if(!pl||!liveUrl())return '';const ids=d.enemies.filter(x=>x&&pl[x]);if(!ids.length)return '';
 const C=Object.fromEntries(E.ROSTER_LIST.map(c=>[c.id,c]));const RN=POOL_ROLES;
 const missing=ids.every(x=>!pl[x].rank);
 return `<div class="live-roster"><b>Their players</b>${ids.map(x=>{const i=d.enemies.indexOf(x);return `<div class="live-player"><img class="roster-face" src="${img('champion',C[x].portrait)}" alt=""><div><strong>${safe(C[x].name)} <small>${RN[LANES5[i]]||''}</small></strong>${playerLine(pl[x])||'<small class="player-line">No rank or mastery came back for this player.</small>'}</div></div>`;}).join('')}${missing?'<p class="disc-caveat">Ranks did not come back this time. Press Find again in a minute.</p>':''}</div>`;}
// ---- Find my game: a Riot ID in, both teams filled in from the live game (through the site's small server). ----
const LIVE_REGIONS=[['euw1','EUW'],['eun1','EUNE'],['tr1','TR'],['na1','NA'],['kr','KR'],['br1','BR'],['la1','LAN'],['la2','LAS'],['oc1','OCE'],['jp1','JP'],['ru','RU'],['me1','ME'],['sg2','SEA'],['tw2','TW'],['vn2','VN']];
function liveUrl(){const c=window.LabLiveConfig||{};return /^https:\/\/[a-z0-9.-]+\/?$/i.test(c.url||'')?c.url.replace(/\/$/,''):'';}
function liveBoxHtml(){if(!liveUrl())return '';const l=loadJson('lbl:live',{id:'',region:'euw1'});
 return `<div class="live-box"><b>Find my game</b><small>Type your Riot ID while you are in a game (from the loading screen on). Both teams fill in by themselves.</small><small class="companion-get">No typing on Windows: the free <a href="https://github.com/FluffyNote/lbl-29pva4mq0w/releases/latest" target="_blank" rel="noopener noreferrer">League Build Lab desktop app</a> fills this in, follows champ select and gives live tips.</small>
 <div class="live-row"><input class="live-id" data-live="id" type="text" autocomplete="off" spellcheck="false" maxlength="22" placeholder="Name#TAG" aria-label="Riot ID" value="${safe(l.id)}"><select data-live="region" aria-label="Region">${LIVE_REGIONS.map(([k,v])=>`<option value="${k}" ${l.region===k?'selected':''}>${v}</option>`).join('')}</select><button class="button-primary" data-action="live-find">Find</button></div>${liveSavedHtml(l)}<p class="live-msg" id="liveMsg" aria-live="polite"></p></div>`;}
function liveSavedHtml(l){return `<small class="live-saved" id="liveSaved" ${l&&l.id?'':'hidden'}>Your Riot ID is remembered on this device only, so you don't have to type it again. <button type="button" class="link-btn" data-action="live-forget">Forget it</button></small>`;}
function liveForget(){const l=loadJson('lbl:live',{id:'',region:'euw1'});l.id='';saveJson('lbl:live',l);const inp=document.querySelector('[data-live="id"]');if(inp)inp.value='';const sv=$('liveSaved');if(sv)sv.hidden=true;if($('liveMsg'))$('liveMsg').textContent='Your Riot ID was forgotten on this device.';}
const LIVE_ERR={player:'No player with that Riot ID in this region. Check the name, the tag after # and the region.',key:'Game lookup is paused right now. Please try again later.',busy:'Too many lookups right now. Try again in a minute.',input:'Type your Riot ID as Name#TAG.',origin:'Game lookup only works on the website.'};
async function liveFind(){const l=loadJson('lbl:live',{id:'',region:'euw1'}),msg=$('liveMsg'),base=liveUrl();if(!base||!msg)return;
 const inp=document.querySelector('[data-live="id"]');if(inp){l.id=inp.value.trim();saveJson('lbl:live',l);if($('liveSaved'))$('liveSaved').hidden=!l.id;}
 if(!/^.{3,16}#[A-Za-z0-9]{2,5}$/.test(l.id)){msg.textContent=LIVE_ERR.input;return;}
 msg.textContent='Looking for your game…';let body=null;
 try{const r=await fetch(`${base}/game?id=${encodeURIComponent(l.id)}&region=${encodeURIComponent(l.region)}`,{credentials:'omit'});body=await r.json();}catch(e){body={error:'net'};}
 if(!$('liveMsg'))return;
 if(body&&body.error){$('liveMsg').textContent=LIVE_ERR[body.error]||'Could not reach Riot right now. Try again in a minute.';return;}
 if(!body||!body.inGame){$('liveMsg').textContent='You are not in a game right now. Try again once the loading screen is up.';return;}
 const K=window.LabChampKeys||{},byPortrait={};for(const c of E.ROSTER_LIST)byPortrait[c.portrait]=c.id;
 const idOf=k=>byPortrait[K[String(k)]]||'';
 const conv=list=>(list||[]).map(p=>({id:idOf(p.championId),smite:!!p.smite,you:!!p.you,rank:p.rank&&typeof p.rank==='object'?p.rank:null,mastery:Array.isArray(p.mastery)?p.mastery.map(m=>({id:idOf(m.championId),level:Number(m.level)||0,points:Number(m.points)||0})).filter(m=>m.id):null}));
 const mine=body.team==='red'?'red':'blue',theirs=mine==='red'?'blue':'red';const you=conv(body.teams[mine]),foe=conv(body.teams[theirs]);
 const H=laneHints(),place=(arr,h)=>placeHinted(arr.map(x=>x.id).filter(Boolean),h,arr.filter(x=>x.smite).map(x=>x.id));
 const d=loadEnemy();d.you=place(you,H.you);d.enemies=place(foe,H.them);
 // Rank and top mastery for each enemy, by champion; and which position is yours (for counter picks).
 const players={};for(const x of foe)if(x.id)players[x.id]={rank:x.rank,mastery:x.mastery};const me=you.find(x=>x.you);
 d.live={players,youIdx:me&&me.id?d.you.indexOf(me.id):-1};saveJson('lbl:enemyTeam',d);enemyResult=null;draftView();
 const unknown=[...you,...foe].filter(x=>!x.id).length;
 if($('liveMsg'))$('liveMsg').textContent=`Found your game (minute ${body.minutes}). Positions are a guess from each champion's usual role and Smite; change any of them below.${unknown?` ${unknown} champion${unknown>1?'s are':' is'} too new for this site.`:''}`;
 runEnemy();}
// ---- My games: your last 5 games from Riot, with what most likely cost each loss (review.js). ----
let gamesData=null;
function gamesView(P){const l=loadJson('lbl:live',{id:'',region:'euw1'}),RV=window.LabReview;
 P.innerHTML=`<div class="section-label">DRAFT HELPER / MY GAMES</div>${draftTabs()}<h1>Why did I<br><em>lose that one?</em></h1>
 <p class="disc-lead">Your last 5 games, straight from Riot. For each loss you get the clearest signs in the numbers: deaths, gold and farm against your lane opponent, damage, defense items, vision and objectives. These are clues from the game data, not the whole story.</p>
 ${liveUrl()&&RV?`<div class="live-box"><b>Your Riot ID</b><div class="live-row"><input class="live-id" data-live="id" type="text" autocomplete="off" spellcheck="false" maxlength="22" placeholder="Name#TAG" aria-label="Riot ID" value="${safe(l.id)}"><select data-live="region" aria-label="Region">${LIVE_REGIONS.map(([k,v])=>`<option value="${k}" ${l.region===k?'selected':''}>${v}</option>`).join('')}</select><button class="button-primary" data-action="games-find">Review my games</button></div>${liveSavedHtml(l)}<p class="live-msg" id="liveMsg" aria-live="polite"></p></div>
 <div id="gamesOut">${gamesData?gamesHtml(gamesData):''}</div>`:'<p class="disc-caveat">The game lookup server is not set up yet, so your games cannot be read.</p>'}`;}
const champName=key=>{const K=window.LabChampKeys||{},p=K[String(key)];const c=p&&E.ROSTER_LIST.find(x=>x.portrait===p);return c?c.name:(p||'Unknown champion');};
const champFace=key=>{const K=window.LabChampKeys||{},p=K[String(key)];return p?img('champion',p):'';};
function gamesHtml(data){const RV=window.LabReview,opts={name:champName,catalog:window.LabItemCatalog};const games=data.games||[];
 if(!games.length)return '<p class="disc-caveat">No recent games came back for this Riot ID.</p>';
 const sm=RV.summary(games,opts);const POSN={TOP:'Top',JUNGLE:'Jungle',MIDDLE:'Mid',BOTTOM:'Bot',UTILITY:'Support'};
 const head=sm.games?`<div class="games-sum"><strong>${sm.wins}W ${sm.losses}L</strong> in your last ${sm.games} Summoner's Rift game${sm.games>1?'s':''} · ${sm.deaths.toFixed(1)} deaths a game · KDA ${sm.kda.toFixed(1)}${sm.pattern?`<p>${safe(sm.pattern.text)}</p>`:''}</div>`:'';
 return head+`<div class="games-list">${games.map(g=>{const me=g.me,rift=RV.isRift(g);const reasons=RV.lossReasons(g,opts).slice(0,4),good=RV.goodSigns(g).slice(0,3);
  const res=g.remake?'Remake':g.win?'Win':'Loss';
  return `<div class="game-card ${g.remake?'remake':g.win?'win':'loss'}"><div class="game-head"><img class="roster-face" src="${champFace(me.championId)}" alt=""><div><strong>${res} · ${safe(champName(me.championId))}${POSN[me.position]?' '+POSN[me.position]:''}</strong><small>${safe(RV.queueName(g.queue))} · ${g.minutes} min · ${me.k}/${me.d}/${me.a} · ${me.cs} CS${g.opp?` · vs ${safe(champName(g.opp.championId))}`:''}</small></div></div>
  ${!rift&&!g.remake?'<p class="game-note">Reasons are only worked out for Summoner\'s Rift games.</p>':''}
  ${reasons.length?`<b class="game-sub">What most likely cost this game</b><ul class="game-reasons">${reasons.map(r=>`<li>${safe(r.text)}</li>`).join('')}</ul>`:(!g.win&&rift&&!g.remake?'<p class="game-note">Nothing in your own numbers crosses the lines this review uses, so the loss is not clear from the stats alone.</p>':'')}
  ${good.length?`<b class="game-sub">What went well</b><ul class="game-good">${good.map(t=>`<li>${safe(t)}</li>`).join('')}</ul>`:''}</div>`;}).join('')}</div>
 <p class="disc-caveat">Only your own numbers and team totals are read. No other player's name is shown or kept.</p>`;}
async function gamesFind(){const l=loadJson('lbl:live',{id:'',region:'euw1'}),base=liveUrl();if(!base||!$('liveMsg'))return;
 const inp=document.querySelector('[data-live="id"]');if(inp){l.id=inp.value.trim();saveJson('lbl:live',l);if($('liveSaved'))$('liveSaved').hidden=!l.id;}
 if(!/^.{3,16}#[A-Za-z0-9]{2,5}$/.test(l.id)){$('liveMsg').textContent=LIVE_ERR.input;return;}
 $('liveMsg').textContent='Reading your last 5 games…';let body=null;
 try{const r=await fetch(`${base}/history?id=${encodeURIComponent(l.id)}&region=${encodeURIComponent(l.region)}`,{credentials:'omit'});body=await r.json();}catch(e){body={error:'net'};}
 if(!$('liveMsg'))return;
 if(!body||body.error||!Array.isArray(body.games)){$('liveMsg').textContent=LIVE_ERR[body&&body.error]||'Could not reach Riot right now. Try again in a minute.';return;}
 gamesData=body;$('liveMsg').textContent='';if($('gamesOut'))$('gamesOut').innerHTML=gamesHtml(gamesData);}
// ---- Smart search: plain phrases, nicknames and typos; matchups show the two items to compare right away. ----
const smartState={};
function renderSmart(boxId){const box=$(boxId);if(!box||!window.LabSmartSearch)return;if(box.dataset.ready)return;box.dataset.ready='1';
 box.innerHTML=`<label class="smart-label" for="${boxId}Input">Ask in your own words</label><div class="smart-row"><input id="${boxId}Input" class="smart-input" data-smart="${boxId}" type="search" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${boxId}Ac" placeholder="Try: Ahri mid vs Zed · I'm Garen, he's Darius · counter Yasuo"><ul class="smart-ac" id="${boxId}Ac" role="listbox" aria-label="Suggestions" hidden></ul></div><div class="smart-out" id="${boxId}Out" aria-live="polite">${smartHistHtml(boxId)}</div>`;}
let smartTimer=null;
function smartInput(el){clearTimeout(smartTimer);smartTimer=setTimeout(()=>smartRun(el.dataset.smart,el.value),250);}
function smartRun(boxId,text,save){const out=$(boxId+'Out');if(!out)return;const t=String(text||'').trim();clearTimeout(smartSaveTimer);if(!t){out.innerHTML=smartHistHtml(boxId);return;}
 const SS=window.LabSmartSearch,DR=window.LabDraft,C={};for(const c of E.ROSTER_LIST)C[c.id]=c;const r=SS.parse(t);smartState[boxId]=r;
 const RN=POOL_ROLES,role=r.role||r.foeRole||(r.me?guessRole(r.me):r.foe?guessRole(r.foe):'mid');
 const typo=r.typos.length?`<p class="smart-note">Read ${r.typos.map(x=>`"${safe(x.word)}" as ${safe(C[x.id].name)}`).join(', ')}.</p>`:'';
 const unk=r.unknown.length&&r.intent!=='matchup'?`<p class="smart-note">Didn't recognise ${r.unknown.slice(0,2).map(u=>`"${safe(u.word)}" (closest: ${u.closest.map(c=>`<button class="link-btn" data-action="smart-fix" data-box="${boxId}" data-word="${safe(u.word)}" data-id="${safe(c.id)}">${safe(c.name)}</button>`).join(', ')})`).join('; ')}.</p>`:'';
 if(r.intent!=='none'){if(save)smartRemember(t);else smartSaveTimer=setTimeout(()=>smartRemember(t),1500);}
 if(r.intent==='none'){out.innerHTML=typo+(unk||'<p class="smart-note">Name a champion, for example "Jinx bot vs Caitlyn".</p>');return;}
 if(r.intent==='champion'){out.innerHTML=typo+unk+`<div class="smart-card"><img class="roster-face" src="${img('champion',C[r.me].portrait)}" alt=""><div><strong>${safe(C[r.me].name)}</strong><span>Add who you're facing for a matchup, like "${safe(C[r.me].name)} vs ${r.me==='zed'?'Ahri':'Zed'}".</span></div></div><div class="disc-buttons"><button class="button-secondary" data-action="champ-open" data-id="${safe(r.me)}">${safe(C[r.me].name)}'s page</button></div>`;return;}
 if(r.intent==='enemyteam'){out.innerHTML=typo+`<p class="smart-note">Their team: ${r.team.map(id=>safe(C[id].name)).join(', ')}.</p><div class="disc-buttons"><button class="button-primary" data-action="smart-enemyteam" data-team="${safe(r.team.join(','))}">Sum up their team</button></div>`;return;}
 if(r.intent==='counter'){out.innerHTML=typo+unk+'<p class="smart-note">Finding picks against '+safe(C[r.foe].name)+'…</p>';
  setTimeout(()=>{let q;try{q=DR.rank({role,allies:[],enemies:[r.foe],lane:r.foe,limit:3,pool:poolFor(role)});}catch(e){q=null;}
   out.innerHTML=typo+unk+(q&&q.picks.length?`<p class="smart-head">Best ${RN[role]} picks against <b>${safe(C[r.foe].name)}</b></p><div class="team-rows">${q.picks.map(p=>`<div class="team-row"><img class="roster-face" src="${img('champion',p.portrait)}" alt=""><div class="team-main"><strong>${safe(p.name)}</strong><span>${safe(p.reasons[0]||'')}</span></div></div>`).join('')}</div>
    <div class="disc-buttons"><button class="button-secondary" data-action="smart-quick" data-role="${role}" data-foe="${safe(r.foe)}">Open in Quick pick</button></div>`:'<p class="smart-note">No pick could be scored here.</p>');},20);return;}
 // Matchup: the two items to compare, decided by the engine where the fight is modeled.
 out.innerHTML=typo+'<p class="smart-note">Comparing items…</p>';
 setTimeout(()=>{out.innerHTML=typo+smartMatchupHtml(r.me,r.foe,role);},20);}
function compareInEngine(me,foe,role,a,b,minute){const DR=window.LabDraft;const ba=DR.buildAt(me,role,minute),bb=DR.buildAt(foe,role,minute);
 const rest=[...ba.items.filter(x=>x!==a&&x!==b),...(ba.boots?['boot:'+ba.boots]:[])];const build=[a,...rest];while(build.length<6)build.push('none');
 const foeItems=[...bb.items,...(bb.boots?['boot:'+bb.boots]:[])];while(foeItems.length<E.ENEMY_SLOTS)foeItems.push('none');
 const st={...s,player:me,opponent:foe,playerPicked:true,opponentPicked:true,level:ba.level,veigarLevel:ba.level,enemyLevelLinked:true,playerRole:role,enemyRole:role,base:a,test:b,build:build.slice(0,6),sharedItems:build.slice(1,6),swapSlot:0,enemyItems:foeItems.slice(0,E.ENEMY_SLOTS),hpPct:100,enemyHpPct:100,runes:{keystone:'auto'},summoners:{},enemyGear:[],modelOptions:{},defUse:{},zhonyaAt:'none',locketAt:'none',garenW:'none',autoSig:'x'};
 Object.assign(st,A.autoRanks(foe,ba.level));
 let burst=null,duel=null;try{if(E.getSupport(st).ready){const ev=E.evaluate(st);burst={a:ev.current,b:ev.test};}}catch(e){burst=null;}
 try{const d=O.duelCompare(st);if(d&&d.ready)duel={a:d.current,b:d.alternative};}catch(e){duel=null;}
 return {st,burst,duel,level:ba.level};}
function smartMatchupHtml(me,foe,role){const DR=window.LabDraft,C={};for(const c of E.ROSTER_LIST)C[c.id]=c;const RN=POOL_ROLES;
 const mi=DR.matchupItems(me,foe,role);if(!mi)return '<p class="smart-note">No items could be suggested for this matchup.</p>';
 const minute=15,head=`<p class="smart-head"><b>${safe(C[me].name)}</b> (${RN[role]}) vs <b>${safe(C[foe].name)}</b>: compare these two items at minute ${minute}</p>`;
 if(!mi.alt)return head+`<p class="smart-note">${safe(mi.core.name)} is the clear first item here: ${safe(mi.core.why)}.</p>`;
 const res=compareInEngine(me,foe,role,mi.core.id,mi.alt.id,minute);smartState.last={me,foe,role,a:mi.core.id,b:mi.alt.id,st:res.st};
 const verdict=(d,b)=>{const out=[];if(d)out.push(d.winner==='you'?`wins the 1v1 (${Math.round(d.yourHp/d.yourMaxHp*100)}% health left)`:d.winner==='enemy'?`loses the 1v1 (${safe(C[foe].name)} keeps ${Math.round(d.foeHp/d.foeMaxHp*100)}%)`:'the 1v1 is even');
  if(b)out.push(b.dead?`dies to ${safe(C[foe].name)}'s full burst`:`survives the full burst with ${fmt(Math.max(0,b.hp))} HP`);return out.length?out.join(', '):'not modeled for this pair';};
 const card=(x,d,b,tag)=>`<div class="smart-item">${itemVisual(x.id)}<div><small>${tag}</small><strong>${safe(x.name)}</strong><span>${safe(x.why)}</span><em>With it: ${verdict(d,b)}.</em></div></div>`;
 return head+`<div class="smart-items">${card(mi.core,res.duel&&res.duel.a,res.burst&&res.burst.a,'USUAL FIRST ITEM')}${card(mi.alt,res.duel&&res.duel.b,res.burst&&res.burst.b,'AGAINST '+C[foe].name.toUpperCase())}</div>
 <p class="smart-note">Both at level ${res.level} with the rest of the usual build for minute ${minute}. Results come from this site's duel and burst models; "not modeled" means that part isn't simulated for this pair.</p>
 <div class="disc-buttons"><button class="button-primary" data-action="smart-lab">Open this comparison in the lab</button><button class="button-secondary" data-action="smart-quick" data-role="${role}" data-foe="${safe(foe)}">Quick pick vs ${safe(C[foe].name)}</button><button class="button-secondary" data-action="champ-open" data-id="${safe(me)}">${safe(C[me].name)}'s page</button><button class="button-secondary" data-action="vs-share" data-me="${safe(me)}" data-foe="${safe(foe)}" data-role="${role}">Share this comparison</button></div><div class="share-slot"></div>`;}

// ---- Champion pages: build, runes, power, counters and matchups for one champion. ----
let champSpike=null;
// ---- Tier lists: per position, from high-rank win rates and this site's duels. ----
const tierCache={};
function tierView(P){const q=loadJson('lbl:tier',{role:'mid'}),RN=POOL_ROLES;
 P.innerHTML=`<div class="section-label">CHAMPIONS / TIER LIST</div>${champTabs('tier')}<h1>Tier list<br><em>by position.</em></h1>
 <div class="draft-roles tier-roles">${Object.entries(RN).map(([k,v])=>`<button class="draft-role ${q.role===k?'active':''}" data-action="tier-role" data-role="${k}">${v}</button>`).join('')}</div><div id="tierBody"></div>`;
 runTier(q.role);}
function runTier(role){const box=$('tierBody'),DR=window.LabDraft;if(!box||!DR||!DR.tierList)return;
 if(tierCache[role]){box.innerHTML=tierHtml(tierCache[role]);return;}
 box.innerHTML='<p class="disc-lead">Ranking every champion in this position…</p>';
 setTimeout(()=>{let r=null;try{r=DR.tierList(role);}catch(e){r=null;}if(r)tierCache[role]=r;if($('tierBody')&&loadJson('lbl:tier',{role:'mid'}).role===role)$('tierBody').innerHTML=r?tierHtml(r):'<p class="disc-caveat">Could not build this tier list.</p>';},30);}
function tierHtml(r){const RN=POOL_ROLES;
 const row=x=>`<button class="tier-row" data-action="champ-open" data-id="${safe(x.id)}" data-role="${r.role}"><img class="roster-face" src="${img('champion',x.portrait)}" alt=""><span class="tier-main"><strong>${safe(x.name)}</strong><small>${x.winRate!=null?`Wins ${x.winRate}% of ${x.games} high-rank games`:x.games?`Only ${x.games} high-rank games this patch`:'No high-rank games this patch'}${x.duels?` · wins ${x.duelWins} of ${x.duels} lane duels`:''}</small></span></button>`;
 return `${r.tiers.filter(g=>g.rows.length).map(g=>`<div class="tier-group"><div class="tier-badge tier-${g.tier}">${g.tier}</div><div class="tier-rows">${g.rows.map(row).join('')}</div></div>`).join('')}
 <p class="disc-caveat">${r.count} champions played ${RN[r.role]==='Support'?'as support':'in the '+RN[r.role].toLowerCase()+' position'}. Each is scored on its high-rank win rate on patch ${safe(r.patch||'?')} (Challenger and Grandmaster games from Riot's match data; with few games it counts as close to 50%) and on this site's 1v1 duels at minutes 10 and 20 against the five champions played most here (${safe(r.opponents.join(', '))}). Tiers go by rank: the top 10% are S, then 20% A, 40% B, 20% C and the last 10% D. Tap a champion for its page.</p>`;}
function champTabs(cur){return `<div class="draft-tabs" role="tablist"><button role="tab" aria-selected="${cur==='look'}" class="draft-role ${cur==='look'?'active':''}" data-action="champ-tab" data-tab="look">Look up</button><button role="tab" aria-selected="${cur==='tier'}" class="draft-role ${cur==='tier'?'active':''}" data-action="champ-tab" data-tab="tier">Tier list</button></div>`;}
function champView(){const P=$('champPanel');if(!P)return;const c=loadJson('lbl:champ',{id:'',role:''}),DR=window.LabDraft,C={};for(const x of E.ROSTER_LIST)C[x.id]=x;
 if(loadJson('lbl:champTab',{tab:'look'}).tab==='tier')return tierView(P);
 P.innerHTML=`<div class="section-label">CHAMPIONS</div>${champTabs('look')}<h1>Look up<br><em>any champion.</em></h1><section class="smart-search panel" id="smartChamp"></section>
 <div class="draft-form"><div class="draft-col"><b>Champion</b><select data-champ="id" aria-label="Champion">${champOptions(c.id,'Choose a champion')}</select></div></div><div id="champBody"></div>`;
 renderSmart('smartChamp');if(c.id&&C[c.id])champBody(c.id,c.role);}
function champBody(id,roleIn){const DR=window.LabDraft,C={};for(const x of E.ROSTER_LIST)C[x.id]=x;const ch=C[id],RN=POOL_ROLES,box=$('champBody');if(!box||!ch)return;
 const d=(window.LabDraftData||{})[ch.portrait]||{pos:[]},map={Top:'top',Jungle:'jungle',Middle:'mid',Bottom:'bot',Support:'support'};
 const roles=[...new Set([...d.pos.map(p=>map[p]).filter(Boolean)])];const role=roles.includes(roleIn)?roleIn:roles[0]||'mid';
 box.innerHTML=`<div class="champ-head"><img class="roster-face" src="${img('champion',ch.portrait)}" alt=""><div><h2>${safe(ch.name)}</h2><div class="draft-roles">${roles.map(r=>`<button class="draft-role ${r===role?'active':''}" data-action="champ-role" data-id="${safe(id)}" data-role="${r}">${RN[r]}</button>`).join('')}</div><div class="champ-labels" id="champLabels"><span class="chip">Working out its strengths…</span></div></div></div>
 <div id="champMain"><p class="disc-lead">Loading ${safe(ch.name)}…</p></div>`;
 setTimeout(()=>{let sp=null,ct=null,plan=null,runes=null;try{sp=DR.powerSpikes(id,role);}catch(e){}try{ct=DR.counters(id,role);}catch(e){}try{plan=DR.itemPlan(id,role,[],[]);runes=DR.runePages(id,role);}catch(e){}
  const ms=DR.metaStrength(id,role,'');const labels=DR.plainLabels(sp);if(ms&&ms.games>=DR.META_MIN_GAMES)labels.push(`High-rank win rate ${ms.winRate}% (${ms.games} games)`);
  const lb=$('champLabels');if(lb)lb.innerHTML=labels.map(l=>`<span class="chip">${safe(l)}</span>`).join('')||'<span class="chip">Not enough data yet</span>';
  const row=(x)=>`<div class="team-row"><img class="roster-face" src="${img('champion',x.portrait)}" alt=""><div class="team-main"><strong>${safe(x.name)}</strong>${x.why.slice(0,2).map(w=>`<span>${safe(w)}</span>`).join('')}</div><button class="button-secondary small" data-action="champ-vs" data-id="${safe(id)}" data-foe="${safe(x.id)}" data-role="${role}">Compare</button></div>`;
  const p={name:ch.name,plan,runes,setup:{}};
  $('champMain').innerHTML=`${plan?`<details class="draft-items" open><summary>Build (${plan.source==='meta'?'high-rank':'usual for its class'})</summary><ol>${plan.slots.map(x=>`<li>${x.id?itemVisual(x.id):'<div class="item-symbol boots"><span>👢</span></div>'}<div><b>${x.slot}. ${safe(x.name)}</b>${x.what?`<small>${safe(x.what)}</small>`:''}<span>${safe(x.why)}</span>${pathHtml(x.id||(x.boots?'boot:'+x.boots:''))}</div></li>`).join('')}</ol></details>`:''}
  ${runes?runeBox({...p,runes}):''}
  <h3 class="champ-h">Who gives ${safe(ch.name)} trouble</h3>${ct&&ct.trouble.length?`<div class="team-rows">${ct.trouble.map(row).join('')}</div>`:'<p class="disc-caveat">No clear counter found in this position.</p>'}
  <h3 class="champ-h">Good matchups</h3>${ct&&ct.easy.length?`<div class="team-rows">${ct.easy.map(row).join('')}</div>`:'<p class="disc-caveat">No clearly easy matchup found.</p>'}
  <h3 class="champ-h">Matchup lookup</h3><div class="draft-form"><div class="draft-col"><select data-champ="vs" data-id="${safe(id)}" data-role="${role}" aria-label="Compare against">${champOptions('','Pick an enemy to compare')}</select></div></div><div id="champVs"></div>
  <h3 class="champ-h">Power through the game</h3>${sp?spikesHtml(sp):'<p class="disc-caveat">Not modeled.</p>'}
  <div class="disc-buttons"><button class="button-secondary" data-action="champ-pool" data-id="${safe(id)}" data-role="${role}">Add to my ${RN[role]} pool</button><button class="button-secondary" data-action="nav" data-view="method">How the numbers work</button></div>`;},30);}
function champVs(id,foe,role){const box=$('champVs');if(!box)return;box.innerHTML='<p class="smart-note">Comparing…</p>';
 setTimeout(()=>{let m=null;try{m=window.LabDraft.matchup(id,foe,role);}catch(e){}box.innerHTML=(m?matchupHtml(m).replace('data-action="mu-open"',`data-action="champ-lab" data-id="${safe(id)}" data-foe="${safe(foe)}" data-role="${role}"`):'')+smartMatchupHtml(id,foe,role);},20);}

// My champion pool: the champions you play in each position; draft suggestions can stick to them.
const POOL_ROLES={top:'Top',jungle:'Jungle',mid:'Mid',bot:'Bot',support:'Support'};
function loadPool(){const ids=new Set(E.ROSTER_LIST.map(c=>c.id)),d=loadJson('lbl:pool',{});const out={use:d.use!==false};
 for(const r of Object.keys(POOL_ROLES))out[r]=Array.isArray(d[r])?[...new Set(d[r].filter(x=>ids.has(x)))].slice(0,15):[];return out;}
function poolFor(role){const p=loadPool();return p.use&&p[role].length?p[role]:null;}
function poolBox(){const p=loadPool(),C={};for(const c of E.ROSTER_LIST)C[c.id]=c;const n=Object.keys(POOL_ROLES).reduce((a,r)=>a+p[r].length,0);
 return `<details class="draft-items draft-pool" ${n?'':''}><summary>My champion pool${n?` (${n})`:''}</summary>
 <p class="disc-caveat">Add the champions you play in each position. With the box below ticked, "Find my best pick", "Suggest my whole team" and "Suggest bans" only suggest from your pool for positions where you have one.</p>
 <label class="pool-use"><input type="checkbox" data-pool-use ${p.use?'checked':''}> Only suggest champions from my pool</label>
 ${Object.entries(POOL_ROLES).map(([r,label])=>`<div class="pool-row"><b>${label}</b><div class="pool-chips">${p[r].map(id=>`<button class="pool-chip" data-action="pool-remove" data-role="${r}" data-id="${safe(id)}" aria-label="Remove ${safe(C[id].name)} from ${label}">${safe(C[id].name)} ×</button>`).join('')}
  <select data-pool-add="${r}" aria-label="Add a ${label} champion">${champOptions('','+ Add')}</select></div></div>`).join('')}</details>`;}
function spikesView(P){const m=loadJson('lbl:spikes',{id:'',role:'mid'}),roles=Object.entries(POOL_ROLES);
 P.innerHTML=`<div class="section-label">DRAFT HELPER / POWER SPIKES</div>${draftTabs()}<h1>When is this champion<br><em>strongest?</em></h1>
 <p class="disc-lead">Pick a champion and a position. You get how it does in 1v1 duels through the game against the champions most played in that position, where it spikes and why, and how often it wins short and long high-rank games.</p>
 <div class="draft-form"><div class="draft-col"><b>Position</b><div class="draft-roles">${roles.map(([k,v])=>`<button class="draft-role ${m.role===k?'active':''}" data-action="spk-role" data-role="${k}">${v}</button>`).join('')}</div>
 <b>Champion</b><select data-spk="id" aria-label="Champion">${champOptions(m.id,'Champion')}</select></div></div>
 <div class="disc-buttons"><button class="button-primary" data-action="spk-run" ${m.id?'':'disabled'}>Show power spikes</button></div><div id="draftResults">${spikeResult?spikesHtml(spikeResult):''}</div>`;}
let spikeResult=null;
function spikeChart(r){const W=640,H=220,L=36,Rt=12,T=14,B=30,x=i=>L+(W-L-Rt)*i/(r.points.length-1),y=v=>T+(H-T-B)*(1-v/100);
 const path=r.points.map((p,i)=>`${i?'L':'M'}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join('');
 return `<svg class="spike-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Duel strength by game minute for ${safe(r.name)}">
  ${[0,25,50,75,100].map(v=>`<line x1="${L}" x2="${W-Rt}" y1="${y(v)}" y2="${y(v)}" class="${v===50?'mid':'grid'}"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`).join('')}
  <text x="${W-Rt}" y="${y(50)-5}" text-anchor="end" class="lbl">even</text>
  ${r.points.map((p,i)=>`<text x="${x(i)}" y="${H-10}" text-anchor="middle">${p.minute}m</text>`).join('')}
  <path d="${path}" class="line"/>
  ${r.points.map((p,i)=>`<g class="pt"><circle cx="${x(i)}" cy="${y(p.score)}" r="12" class="hit"/><circle cx="${x(i)}" cy="${y(p.score)}" r="5" class="dot"/><title>Minute ${p.minute}, level ${p.level}: ${p.score} (wins ${p.wins} of ${p.of} duels)</title></g>`).join('')}</svg>`;}
function spikesHtml(r){if(!r||!r.points.length)return '<p class="disc-caveat">This champion\'s duels are not modeled in this position.</p>';
 const BL={early:'Under 25 minutes',mid:'25 to 32 minutes',late:'Over 32 minutes'};
 return `<p class="draft-sum"><b>${safe(r.name)}</b> is strongest around <b>minute ${r.best.minute}</b> (level ${r.best.level}) in this site's duels.</p>
 ${spikeChart(r)}
 <p class="disc-caveat">Duel strength: 50 is even, above 50 wins on average. Each point is the average 1v1 result against ${r.opponents.map(safe).join(', ')}, everyone with the typical build and level for that minute.</p>
 ${r.spikes.length?`<ul class="draft-why">${r.spikes.map(s=>`<li>Spike from minute ${s.from} to ${s.to} (+${s.jump}): ${safe(s.why.join(', '))}</li>`).join('')}</ul>`:'<p class="disc-caveat">No sharp spike: it grows (or fades) steadily.</p>'}
 ${r.byLength?`<p class="draft-setup"><b>High-rank win rate by game length</b> (patch ${safe(r.patch)}):</p><div class="duo-left">${r.byLength.map(b=>`<div class="draft-bar"><span>${BL[b.bucket]}</span><i><em style="width:${Math.max(2,b.winRate)}%"></em></i><b>${b.winRate}%</b></div><small class="bar-note">${b.games} games</small>`).join('')}</div>`:`<p class="disc-caveat">High-rank win rates by game length show once at least 20 games of ${safe(r.name)} in this position are counted (from the next daily update on).</p>`}`;}
function alertsView(P){const DR=window.LabDraft;const a=DR?DR.patchAlerts():null;const RN=POOL_ROLES;
 P.innerHTML=`<div class="section-label">DRAFT HELPER / PATCH ALERTS</div>${draftTabs()}<h1>What changed<br><em>this patch?</em></h1>
 ${!a?'<p>Patch alerts could not load.</p>':`${a.ready?`<p class="disc-lead">Changes in high-rank games from patch ${safe(a.prevPatch)} to ${safe(a.patch)}, biggest first.</p>
 ${a.alerts.length?`<div class="team-rows">${a.alerts.slice(0,40).map(x=>`<div class="team-row"><img class="roster-face" src="${img('champion',x.portrait)}" alt=""><div class="team-main"><strong>${safe(x.name)} <small>${RN[x.role]}</small></strong>${x.notes.map(n=>`<span>${safe(n)}</span>`).join('')}</div></div>`).join('')}</div>`:'<p class="disc-caveat">No big changes yet. Alerts need at least 15 games this patch, so check back after a few daily updates.</p>'}`
 :`<p class="disc-lead">Patch ${safe(a.patch||'—')} is the first patch with high-rank data here. When the next patch arrives, this page compares the two: win rates, most built items, keystones and how often each champion is played.</p>`}
 ${a.wiki.length?`<p class="draft-setup"><b>Ability numbers changed on the League Wiki</b> since this site last checked them. Duels with these champions show a warning until they are re-checked:</p><ul class="draft-why">${a.wiki.map(w=>`<li><b>${safe(w.name)}</b>: ${w.abilities.map(safe).join(', ')}</li>`).join('')}</ul>`:''}`}`;}

function matchupView(P){const m=loadJson('lbl:matchup',{a:'',b:'',role:'top'}),roles=Object.entries({top:'Top',jungle:'Jungle',mid:'Mid',bot:'Bot',support:'Support'});
 P.innerHTML=`<div class="section-label">DRAFT HELPER / MATCHUP</div>${draftTabs()}<h1>How does this<br><em>matchup go?</em></h1>
 <p class="disc-lead">Pick two champions and the position. You get the high-rank win rate between them this patch (from Riot's match data) and this site's own 1v1 duel at four points in the game.</p>
 <div class="draft-form"><div class="draft-col"><b>Position</b><div class="draft-roles">${roles.map(([k,v])=>`<button class="draft-role ${m.role===k?'active':''}" data-action="mu-role" data-role="${k}">${v}</button>`).join('')}</div>
  <b>Your champion</b><select data-mu="a" aria-label="Your champion">${champOptions(m.a,'Your champion')}</select><b>Their champion</b><select data-mu="b" aria-label="Their champion">${champOptions(m.b,'Their champion')}</select></div></div>
 <div class="disc-buttons"><button class="button-primary" data-action="mu-run" ${m.a&&m.b&&m.a!==m.b?'':'disabled'}>Show the matchup</button></div><div id="draftResults">${muResult?matchupHtml(muResult):''}</div>`;}
function matchupHtml(r){if(!r)return '<p class="disc-caveat">This matchup could not be looked up.</p>';const C={};for(const c of E.ROSTER_LIST)C[c.id]=c;const A=C[r.a].name,B=C[r.b].name;
 const meta=r.meta?`<p class="draft-sum"><b>${safe(A)}</b> wins <b>${r.meta.winRate}%</b> of ${r.meta.games} high-rank games against ${safe(B)} in this position (patch ${safe(r.meta.patch)}).${r.meta.games<30?' That is a small sample, so treat it as a hint.':''}</p>`:`<p class="draft-sum">${r.metaGames?`No high-rank games of ${safe(A)} against ${safe(B)} in this position yet.`:'High-rank match data is not collected yet.'}</p>`;
 const ov=(x,o)=>o?`<li>${safe(x)} overall in this position: ${o.winRate}% of ${o.games} high-rank games</li>`:'';
 return meta+`<ul class="draft-why">${ov(A,r.aOverall)}${ov(B,r.bOverall)}</ul>`+(r.duels.length?`<p class="draft-setup"><b>This site's 1v1 duel</b> (typical builds and levels for each minute):</p><div class="draft-lane">${r.duels.map(x=>`<span class="${x.margin>0?'win':'loss'}">Min ${x.minute} · L${x.level}: ${x.margin>0?A+' ahead':B+' ahead'}</span>`).join('')}</div>`:'<p class="disc-caveat">The duel for this pair is not modeled.</p>')+
 `<div class="disc-buttons"><button class="button-secondary" data-action="mu-open">Open in the lab</button></div>`;}
function duoView(P){const d=loadJson('lbl:duo',{you:['',''],foe:['',''],minute:10});
 P.innerHTML=`<div class="section-label">DRAFT HELPER / BOT LANE 2V2</div>${draftTabs()}<h1>Who wins the<br><em>bot lane 2v2?</em></h1>
 <p class="disc-lead">Pick both duos and a game minute. Everyone gets the typical build and level for that minute.</p>
 <div class="draft-form"><div class="draft-col"><b>Your duo</b><select data-duo="you" data-i="0" aria-label="Your bot laner">${champOptions(d.you[0],'Your bot laner')}</select><select data-duo="you" data-i="1" aria-label="Your support">${champOptions(d.you[1],'Your support')}</select></div>
  <div class="draft-col"><b>Their duo</b><select data-duo="foe" data-i="0" aria-label="Their bot laner">${champOptions(d.foe[0],'Their bot laner')}</select><select data-duo="foe" data-i="1" aria-label="Their support">${champOptions(d.foe[1],'Their support')}</select>
  <b>Game minute</b><select data-duo="minute" aria-label="Game minute">${[3,5,8,10,12,15,20,25].map(m=>`<option value="${m}" ${Number(d.minute)===m?'selected':''}>Minute ${m}</option>`).join('')}</select></div></div>
 <div class="disc-buttons"><button class="button-primary" data-action="duo-run" ${[...d.you,...d.foe].every(Boolean)&&new Set([...d.you,...d.foe]).size===4?'':'disabled'}>Run the 2v2</button></div><div id="draftResults">${duoResult?duoHtml(duoResult):''}</div>`;}
function duoHtml(r){if(!r.ready)return `<p class="disc-caveat">${safe(r.reason)}</p>`;
 const head=r.winner==='you'?'Your duo wins':r.winner==='enemy'?'Their duo wins':'No one wins within 30 seconds';
 return `<p class="draft-sum"><b>${head}</b> at minute ${r.minute} (level ${r.level}), after ${r.time} s. <em>Estimate.</em></p>
 <ol class="duo-events">${r.events.map(e=>`<li class="${e.side==='you'?'loss':'win'}">${e.t} s: ${safe(e.name)} dies</li>`).join('')}</ol>
 <div class="duo-left">${r.left.map(x=>`<div class="draft-bar"><span>${safe(x.name)}${x.side==='you'?'':' (them)'}</span><i><em style="width:${Math.max(0,x.hpPct)}%"></em></i><b>${x.hpPct}%</b></div>`).join('')}</div>
 <p class="disc-caveat">How this works: it runs the four 1v1 duels between the duos (the same duel as the Duel screen) to get how fast each champion takes health off each enemy, after healing. Then both sides focus whichever enemy they can kill fastest. It does not model crowd control between the four, peel, shields or heals on an ally, or positioning, so a support's real value is usually higher than shown.</p>`;}
function draftView(){if(draftMode()==='quick')return quickView($('draftPanel'));if(draftMode()==='shop')return shopView($('draftPanel'));if(draftMode()==='enemy')return enemyView($('draftPanel'));if(draftMode()==='alerts')return alertsView($('draftPanel'));if(draftMode()==='duo')return duoView($('draftPanel'));if(draftMode()==='games')return gamesView($('draftPanel'));
 const d=loadDraft(),DR=window.LabDraft;const P=$('draftPanel');if(!DR){P.innerHTML='<p>The draft helper could not load.</p>';return;}
 const champs=[...E.ROSTER_LIST].sort((a,b)=>a.name.localeCompare(b.name));
 const sel=(attr,i,cur,label)=>`<select data-draft="${attr}" data-i="${i}" aria-label="${safe(label)}"><option value="">${safe(label)}</option>${champs.map(c=>`<option value="${safe(c.id)}" ${cur===c.id?'selected':''}>${safe(c.name)}</option>`).join('')}</select>`;
 const roles=Object.entries({top:'Top',jungle:'Jungle',mid:'Mid',bot:'Bot',support:'Support'});
 const chosen=d.enemies.filter(Boolean),anyone=chosen.length+d.allies.filter(Boolean).length;
 P.innerHTML=`<div class="section-label">DRAFT HELPER / BETA</div>${draftTabs()}<h1>Which champion fits<br><em>this draft?</em></h1>
 <p class="disc-lead">Enter your position, then your team, the enemy team, or both. Every champion that plays your position is scored on your lane duel, what your team is missing, and how it fights each enemy.</p>
 <div class="draft-form">
  <div class="draft-col"><b>Your position</b><div class="draft-roles">${roles.map(([k,v])=>`<button class="draft-role ${d.role===k?'active':''}" data-action="draft-role" data-role="${k}">${v}</button>`).join('')}</div>
   <b>Your team</b>${d.allies.map((x,i)=>sel('ally',i,x,'Teammate '+(i+1))).join('')}</div>
  <div class="draft-col"><b>Enemy team (optional)</b>${d.enemies.map((x,i)=>sel('enemy',i,x,'Enemy '+(i+1))).join('')}
   <b>Your lane opponent</b><select data-draft="lane" aria-label="Your lane opponent"><option value="">Guess from positions</option>${chosen.map(id=>`<option value="${safe(id)}" ${d.lane===id?'selected':''}>${safe(E.ROSTER_LIST.find(c=>c.id===id).name)}</option>`).join('')}</select></div>
 </div>
 ${poolBox()}<div class="disc-buttons"><button class="button-primary" data-action="draft-run" ${anyone?'':'disabled'}>Find my best pick</button><button class="button-secondary" data-action="draft-team">Suggest my whole team</button><button class="button-secondary" data-action="draft-bans">Suggest bans</button><button class="button-secondary" data-action="draft-clear">Clear</button></div>
 <div id="draftResults">${draftResult?draftResultsHtml(draftResult):anyone?'':'<p class="disc-caveat">Add at least one teammate or enemy to start.</p>'}</div>
 <p class="disc-caveat">How the score works: the whole game counts more than the lane, so a pick that wins lane but fits badly or loses to their team does not come out on top. Lane 25% (the 1v1 duel against your lane opponent at minutes 5, 10, 15 and 25, both with the typical build, level, runes and spells for that minute), your team 25% (AD and AP balance, a frontline and crowd control, from the League Wiki's champion ratings), the enemy team 20% (the 1v1 duel at minute 15 against each of the other four enemies), and the teamfight 20% (how the pick fits the 5 v 5 by champion class: engage beats poke, poke beats peel, peel and disengage beat dive and engage, sustained damage beats tanks, burst punishes a squishy team, and someone should start fights for others to follow up; a rule of thumb, not a simulated fight). With only your team entered, the score is your team part alone; with only enemies, it is the lane and enemy parts. Once high-rank games are collected, a small meta part (10%) adds each champion's win rate this patch from Riot's match data. A standing duel leaves out dodging, range and teamfights. Positions come from the League Wiki.</p>`;}
function draftResultsHtml(r){const O2=window.LabOffense,C={};for(const c of E.ROSTER_LIST)C[c.id]=c;
 if(!r.picks.length)return '<p class="disc-caveat">No champion for this position could be scored against this draft.</p>';
 const bar=(label,v)=>`<div class="draft-bar"><span>${label}</span><i><em style="width:${Math.max(2,Math.min(100,v)).toFixed(0)}%"></em></i><b>${Math.round(v)}</b></div>`;
 return `<p class="draft-sum">Best ${safe({top:'top',jungle:'jungle',mid:'mid',bot:'bot',support:'support'}[r.role])} picks${r.lane?` against <b>${safe(C[r.lane].name)}</b>`:''}${!r.lane&&r.teamOnly?' for your team':''}${r.fromPool?' from your pool':''} out of ${r.considered} champions.</p>`+r.picks.map((p,n)=>`<div class="draft-pick">
  <div class="draft-head"><span class="suggestion-rank">${n+1}</span><img class="roster-face" src="${img('champion',p.portrait)}" alt=""><div><strong>${safe(p.name)}</strong><small>Score ${Math.round(p.score)} of 100</small></div></div>
  ${p.lane!=null?bar('Lane',p.lane):''}${p.team!=null?bar('Your team',p.team):''}${p.vsTeam!=null?bar('Enemy team',p.vsTeam):''}${p.fight!=null?bar('Teamfight',p.fight):''}${p.meta!=null?bar('Meta',p.meta):''}
  <ul class="draft-why">${p.reasons.map(x=>`<li>${safe(x)}</li>`).join('')}</ul>
  ${p.laneRows.length?`<div class="draft-lane">${p.laneRows.map(x=>`<span class="${x.margin>0?'win':'loss'}">Min ${x.minute} · L${x.level}: ${x.margin>0?'ahead':'behind'}</span>`).join('')}</div>`:''}
  <p class="draft-setup"><b>Typical setup:</b> ${safe(p.runes?p.runes.pages[0].keystone.name:p.setup.keystone==='none'?'Keystone not modeled':O2.KEYSTONES[p.setup.keystone])} · ${safe(p.setup.spells.map(x=>O2.SPELLS[x]).join(' + '))}</p>
  ${p.plan&&p.plan.slots.length?`<details class="draft-items" ${n===0?'open':''}><summary>Items for this draft${p.plan.basedOnEnemies?'':' (add enemies to tailor them)'}</summary><ol>${p.plan.slots.map(x=>`<li class="${/^Counter:/.test(x.why)?'counter':''}">${x.id?itemVisual(x.id):'<div class="item-symbol boots"><span>👢</span></div>'}<div><b>${x.slot}. ${safe(x.name)}${/^Counter:/.test(x.why)?' <em class="draft-tag">counter</em>':''}</b>${x.what?`<small>${safe(x.what)}</small>`:''}<span>${safe(x.why)}</span>${pathHtml(x.id||(x.boots?'boot:'+x.boots:''))}</div></li>`).join('')}</ol><p class="disc-caveat">${p.plan.source==='meta'?`Base build: what high-rank players ended ${safe(p.name)} games with on patch ${safe(p.plan.meta.patch)} (${p.plan.meta.games} Challenger and Grandmaster games from Riot's match data, updated ${safe(p.plan.meta.updated||'')}). Items marked counter replace a meta item for this draft. ${p.plan.ordered?'Items are in the order high-rank players usually buy them (from match timelines).':'Order is by how often each item is built, not buy order (buy order shows once enough match timelines are counted).'}`:`Rules of thumb from the champion's class and this draft. Real high-rank builds replace these once enough games for this champion and position are collected.`} Buy slot 1 first; boots usually come after it.</p></details>`:''}
  ${p.runes?runeBox(p):''}
  <div class="disc-buttons"><button class="button-secondary" data-action="draft-open" data-id="${safe(p.id)}">Open in the lab${r.lane?' vs '+safe(C[r.lane].name):''}</button></div></div>`).join('');}
function runeBox(p){const ic=x=>`<img class="rune-ic" src="https://ddragon.leagueoflegends.com/cdn/img/${safe(x.icon)}" alt="" loading="lazy" onerror="this.style.display='none'">`;
 const page=(pg,i)=>`<div class="rune-page"><div class="rune-head">${ic(pg.keystone)}<div><b>${i===0?'':'Or: '}${safe(pg.keystone.name)}</b><small>${pg.pct}% of ${p.runes.games} high-rank games</small></div></div>
  <div class="rune-tree"><span>${ic(pg.primary.style)}${safe(pg.primary.style.name)}:</span> ${pg.primary.runes.map(r=>safe(r.name)).join(', ')}</div>
  <div class="rune-tree"><span>${ic(pg.secondary.style)}${safe(pg.secondary.style.name)}:</span> ${pg.secondary.runes.map(r=>safe(r.name)).join(', ')}</div>
  <div class="rune-tree"><span>Shards:</span> ${pg.shards.map(safe).join(', ')}</div></div>`;
 return `<details class="draft-items draft-runes" ${p===draftResult?.picks?.[0]?'open':''}><summary>Rune page (high-rank)</summary>${p.runes.pages.map(page).join('')}<p class="disc-caveat">The pages high-rank players used most with ${safe(p.name)} in this position on patch ${safe(p.runes.patch)}, from Riot's match data.</p></details>`;}
function teamResultsHtml(t){const C={};for(const c of E.ROSTER_LIST)C[c.id]=c;const RN={top:'Top',jungle:'Jungle',mid:'Mid',bot:'Bot',support:'Support'};
 const known=t.enemies.length?`against ${t.enemies.map(e=>safe(C[e].name)).join(', ')}`:'with no enemy picks yet';
 return `<p class="draft-sum">Suggested team ${known}.</p><div class="team-rows">${t.rows.map(r=>!r.pick?`<div class="team-row"><b>${RN[r.role]}</b><span>No champion could be scored here.</span></div>`:`<div class="team-row ${r.fixed?'fixed':''}">
  <b class="team-role">${RN[r.role]}</b><img class="roster-face" src="${img('champion',r.pick.portrait)}" alt=""><div class="team-main"><strong>${safe(r.pick.name)}</strong>${r.fixed?'<small>Your pick</small>':`<small>Score ${Math.round(r.pick.score)}${r.lane?` · against ${safe(C[r.lane].name)}`:''}</small><span>${safe(r.pick.reasons[0]||'')}</span>${r.alternates.length?`<span class="team-alt">Or: ${r.alternates.map(a=>safe(a.name)).join(', ')}</span>`:''}`}</div></div>`).join('')}</div>
 <p class="disc-caveat">Picks are made one position at a time (bot, support, jungle, mid, top), so each one also fits the picks before it. Each known enemy is treated as the lane opponent of the first open position it plays. ${t.metaGames?`Meta strength comes from ${t.metaGames} Challenger and Grandmaster games on patch ${safe(t.metaPatch)} (Riot match data).`:'Meta strength will join once the high-rank games are collected.'} Pick a position above and press "Find my best pick" for the full reasons and items for any one spot.</p>`;}
function bansHtml(b){const C={};for(const c of E.ROSTER_LIST)C[c.id]=c;if(!b.bans.length)return '<p class="disc-caveat">No clear ban stands out for this draft.</p>';
 return `<p class="draft-sum">Suggested bans for your team${b.mine.length?`, with ${b.mine.map(m=>safe(C[m].name)).join(', ')} as your likely picks`:''}.</p><div class="team-rows">${b.bans.map((x,i)=>`<div class="team-row"><b class="team-role">Ban ${i+1}</b><img class="roster-face" src="${img('champion',x.portrait)}" alt=""><div class="team-main"><strong>${safe(x.name)}</strong>${x.reasons.map(r=>`<span>${safe(r)}</span>`).join('')}</div></div>`).join('')}</div>
 <p class="disc-caveat">A ban scores higher when the champion beats your teammates 1v1 in their positions (this site's duel at minute 15, plus high-rank results when there are 10 or more games), beats your best picks for your position, or wins a lot of high-rank games this patch.</p>`;}
function runBans(){const d=loadDraft(),DR=window.LabDraft;if(!DR)return;const box=$('draftResults');if(box)box.innerHTML='<p class="disc-lead">Checking which champions beat your team…</p>';
 setTimeout(()=>{let b;try{b=DR.suggestBans({role:d.role,allies:d.allies,enemies:d.enemies,limit:5,pool:poolFor(d.role)});}catch(e){b=null;}draftResult=null;if($('draftResults'))$('draftResults').innerHTML=b?bansHtml(b):'<p class="disc-caveat">Bans could not be suggested for this draft.</p>';},30);}
function runTeam(){const d=loadDraft(),DR=window.LabDraft;if(!DR)return;const box=$('draftResults');if(box)box.innerHTML='<p class="disc-lead">Building a team, one position at a time…</p>';
 setTimeout(()=>{let t;try{t=DR.suggestTeam({allies:d.allies,enemies:d.enemies,pool:Object.fromEntries(Object.keys(POOL_ROLES).map(r=>[r,poolFor(r)]))});}catch(e){t=null;}draftResult=null;if($('draftResults'))$('draftResults').innerHTML=t?teamResultsHtml(t):'<p class="disc-caveat">The team could not be built for this draft.</p>';},30);}
function runDraft(){const d=loadDraft(),DR=window.LabDraft;if(!DR)return;const box=$('draftResults');if(box)box.innerHTML='<p class="disc-lead">Running duels for every champion in this position…</p>';
 setTimeout(()=>{try{draftResult=DR.rank({role:d.role,allies:d.allies,enemies:d.enemies,lane:d.lane,limit:5,pool:poolFor(d.role)});}catch(e){draftResult={picks:[],considered:0,role:d.role,lane:''};}if($('draftResults'))$('draftResults').innerHTML=draftResultsHtml(draftResult);},30);}
function noteView(){const notes=getNotes();$('notebookPanel').innerHTML=`<div class="section-label">YOUR EXPERIMENT JOURNAL / LOCAL</div><h1>Keep the discoveries<br><em>worth revisiting.</em></h1><p class="lead">Every experiment records its patch, champion levels, spell choices and build branch. Saves stay in this browser—no account needed.</p>${notes.length?`<div class="notebook-list">${notes.map((n,i)=>`<article class="note-card"><div class="note-index">EXPERIMENT ${String(i+1).padStart(2,'0')} <span style="float:right;color:#7d8ba0">${safe(n.date)}</span></div><h3>${safe(n.name)}</h3><p>${safe(n.desc)} · Patch ${safe(n.state&&n.state.patch||'26.21')}</p><div class="note-actions"><button data-action="load-note" data-id="${safe(n.id)}">Load experiment →</button><button data-action="delete-note" data-id="${safe(n.id)}">Remove</button></div></article>`).join('')}</div>`:`<div class="empty-note"><div style="font-size:42px;color:#cab37b">✧</div><h3>Your notebook is ready.</h3><p>When you find a build change that interests you, save it from the Lab.</p><button class="button-primary" data-action="nav" data-view="lab">Start experimenting →</button></div>`}`;}
function methodView(){const enemy=E.encounter(s),hero=E.player(s);const support=E.getSupport(s);
 const links=E.SOURCES.map(src=>`<a href="${safe(src.url)}" target="_blank" rel="noopener noreferrer">${safe(src.label)} ↗</a>`).join('');
 const threats=Object.keys(A.MODELS).map(id=>{const m=A.get(id);return `<li><b>${safe(m.name)}</b> — ${safe(m.notes||'')}</li>`;}).join('');
 const counts={full:0,partial:0,stats:0};for(const it of Object.values(E.ITEMS))if(it.id!=='none')counts[E.itemModel(it.id)]++;
 $('methodPanel').innerHTML=`<div class="section-label">THE MODEL / PATCH ${safe(E.PATCH)} · WHAT'S REAL AND WHAT ISN'T</div><h1>Trust the numbers.<br><em>Know their limits.</em></h1><p class="lead">${!(s.playerPicked&&s.opponentPicked)?'Pick two champions in the Lab and this page explains exactly how their fight is worked out.':support.ready?`This experiment simulates ${safe(hero.name)} taking ${safe(enemy.name)}'s selected abilities.`:safe(support.reason)} It is a deterministic, transparent combat experiment, not a full duel simulator. Every number can be traced to a formula below.</p><div class="method-layout">
 <div class="method-card"><div class="section-label">01 / IMPLEMENTED</div><h3>Modeled in this experiment</h3><ul>
 <li>Champion stats for all ${E.ROSTER_LIST.length} champions at patch ${safe(E.PATCH)}, using the official level-growth curve. Attack-damage growth is checked separately because Riot's public data file reports it as 0; unverified growth switches damage estimates off.</li>
 <li>${Object.keys(A.MODELS).length} threats with ability formulas checked against patch ${safe(E.PATCH)}, each with its own skill order and ranks by level.</li>
 <li>Physical, magic and true damage. Armor: % reduction → % penetration → lethality. Magic: % penetration → flat penetration. Penetration never takes resistances below 0.</li>
 <li>${Object.keys(E.ITEMS).length-1} items: ${counts.full} fully modeled, ${counts.partial} partly modeled, ${counts.stats} stats only. Legal builds: one Lifeline, one starter, unique legendaries, one pair of boots.</li>
 <li>Lifelines (Maw, Hexdrinker, Sterak's, Shieldbow) with melee/ranged values, Kaenic and Teleport shields, Banshee's/Verdant/Edge of Night spell shields, Zhonya's stasis and Guardian Angel revive (the enemy holds abilities until you are targetable again), Death's Dance delayed damage, Force of Nature stacks, Jak'Sho in-combat resistances, Spirit Visage shield power.</li>
 <li>Role quests: Top level 20 and Teleport shield, Mid +8% AP/bonus AD and free Tier 3 boots (Chainlaced and Armored Advance shields, plating, Spellslinger penetration), Bot seventh boots-only slot.</li>
 <li>Enemy items: penetration (Sorcerer's, Void Staff, Cryptbloom, Shadowflame, Edge of Night, Lord Dominik's / Serylda's) and Abyssal Mask amplification.</li>
 <li>Survival breakpoint in MR, armor or HP depending on the damage type; lowest starting HP that survives; legal-only suggestions with reasons; discoveries.</li>
 <li>${hero.id==='yi'?'Master Yi Meditate on one chosen hit.':hero.id==='garen'?'Garen Courage (damage reduction and shield) at a chosen time.':'Your champion: base stats plus items; their own abilities are excluded.'}</li></ul></div>
 <div class="method-card"><div class="section-label">02 / NOT MODELED</div><h3>Don't confuse this with a full duel</h3><ul><li>Dodging, positioning, cast timing, crowd control, movement, healing and kill probabilities.</li><li>Only runes that change your survival are simulated (Aftershock, Guardian, Bone Plating, Second Wind, Conditioning, Revitalize, Overgrowth, Nullifying Orb, Perfect Timing and health shards), and only when you pick them under Advanced assumptions. Damage runes and the enemy's runes are not counted. Items marked “Stats only” contribute their stats but not their passive.</li><li>Item cooldowns between fights and shield recharge timers; shields are either prepared or unavailable, as you choose.</li><li>Attack sample uses estimated continuous autos over 4 seconds, not real animations, and is switched off when a champion's growth is not verified.</li><li>Approximations are marked with * on the timeline and listed per threat below.</li></ul></div>
 <div class="method-card"><div class="section-label">03 / THREAT MODELS</div><h3>What each threat does here</h3><ul class="threat-list">${threats}</ul></div>
 <div class="method-card"><div class="section-label">04 / INTERPRET RESULTS</div><h3>What the outcome actually says</h3><p>“Survives” means ${safe(hero.name)} finishes the selected, deterministic sequence above 0 HP under the entered assumptions. It does <strong>not</strong> mean you win the fight. If a matchup is not modeled, no verdict is shown at all.</p></div>
 <div class="method-card"><div class="section-label">05 / SOURCES & VERSION</div><h3>Model ledger — patch ${safe(E.PATCH)}</h3><p>Data is versioned: champion stats ${safe(E.STATS.PATCH)} (Data Dragon ${safe(E.STATS.DD_VERSION)}), abilities verified for ${safe(A.VERIFIED)}. When Riot publishes a newer patch, the app tells you instead of silently mixing versions.</p><div class="source-list">${links}</div></div></div>`;}
function navigate(v){view=v;document.querySelectorAll('.rail-link').forEach(b=>b.classList.toggle('active',b.dataset.view===v));$('labPanel').hidden=v!=='lab';$('notebookPanel').hidden=v!=='notebook';if($('draftPanel'))$('draftPanel').hidden=v!=='draft';if($('champPanel'))$('champPanel').hidden=v!=='champions';$('methodPanel').hidden=v!=='method';$('breadcrumb').textContent=v==='lab'?'/ THE EXPERIMENT':v==='notebook'?'/ NOTEBOOK':v==='draft'?'/ DRAFT':v==='champions'?'/ CHAMPIONS':'/ MODEL LEDGER';if(v==='notebook')noteView();if(v==='draft')draftView();if(v==='champions')champView();if(v==='lab')renderSmart('smartLab');if(window.LabTour&&window.LabTour.maybeAutoStartPage)window.LabTour.maybeAutoStartPage();if(v==='method')methodView();window.scrollTo({top:0,behavior:'smooth'});}

// The original lab is intentionally unchanged. Deep explanations live in popups.
function chooseChampion(side){
 const heroSide=side==='player',label=heroSide?'your champion':'the threat';
 const picks=E.ROSTER_LIST;
 popup('Choose '+label,`<p class="disc-lead">Search all ${picks.length} champions.${side==='player'?' Your champion uses patch '+E.PATCH+' stats with your items; its own abilities (shields, damage reduction) are only modeled where marked.':' Every enemy has its abilities modeled, with toggles for things like stacks and charge time.'}</p>
 <input id="championRosterSearch" class="modal-search" style="width:100%;margin:0 0 12px" placeholder="Search 173 champions..." aria-label="Search champions" autocomplete="off" />
 <div class="roster-rows" id="championRosterRows" role="list"></div>
 <p class="disc-caveat">Patch ${E.PATCH} roster with bundled base stats for every champion. Threat ability models: ${threatNames().length}. Where a champion's attack-damage growth is not verified, damage estimates are switched off instead of guessed.</p>`,`${picks.length} selectable · focused models clearly marked`);
 const input=$('championRosterSearch');input.dataset.side=side;
 input.addEventListener('input',()=>renderChampionRoster(side));
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){const first=document.querySelector('#championRosterRows .roster-choice');if(first){e.preventDefault();first.click();}}});
 // Phones: don't pop the keyboard over the list until the user taps the search box.
 renderChampionRoster(side);if(!window.matchMedia||window.matchMedia('(pointer:fine)').matches)input.focus();
}
function championEntryStatus(ch,side){
 if(side==='player'){
  if(E.PLAYERS[ch.id])return 'Focused player model';
  const kit=E.ABILITIES.defensesFor?E.ABILITIES.defensesFor(ch.id):[];
  if(kit.length&&E.player({player:ch.id}).statsAvailable)return 'Defenses modeled: '+kit.map(t=>t.name).join(', ');
  if(E.player({player:ch.id}).statsAvailable)return 'Patch '+E.PATCH+' base stats · abilities excluded';
  return 'Base stats pending';
 }
 return E.ENCOUNTERS[ch.id]?'Modeled abilities ✓':'Basic attacks + your combo numbers';
}
function renderChampionRoster(side){
 const q=($('championRosterSearch')?.value||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const nm=ch=>ch.name.toLowerCase().replace(/[^a-z0-9]/g,'');
 // Names that start with the search come first ("kali" → Kalista before Akali).
 const raw=($('championRosterSearch')?.value||'').trim();
 const rows=raw&&window.LabSearch?window.LabSearch.rankChampions(raw,E.ROSTER_LIST):E.ROSTER_LIST.filter(ch=>nm(ch).includes(q)).sort((a,b)=>(q&&nm(b).startsWith(q))-(q&&nm(a).startsWith(q)));
 const action=side==='player'?'pick-player':'pick-opponent';
 const key=side==='player'?'player':'opponent';
 const root=$('championRosterRows');if(!root)return;
 root.innerHTML=rows.map(ch=>`<button class="roster-choice" role="listitem" data-action="${action}" data-${key}="${safe(ch.id)}" aria-label="Select ${safe(ch.name)}"><img class="roster-face" src="${img('champion',ch.portrait)}" alt="" loading="lazy" onerror="window.__labImgFallback(this,'champion','${safe(ch.portrait)}')"><span class="roster-choice-name">${safe(ch.name)} ${s[key]===ch.id?'<em>· SELECTED</em>':''}</span><small>${safe(championEntryStatus(ch,side))}</small></button>`).join('')||'<div class="disc-caveat">No champion matches that search.</div>';
}
function choosePlayer(){chooseChampion('player');}
function chooseOpponent(){chooseChampion('opponent');}
function popup(title,body,footer){
 if(footer===undefined)footer='Focused simulation · '+E.player(s).name+' vs '+E.encounter(s).name+' · patch '+E.PATCH;
 modalTarget=null;
 $('modalRoot').hidden=false;
 $('modalRoot').innerHTML=`<div class="modal discovery-modal" role="dialog" aria-modal="true" aria-labelledby="discoveryTitle"><div class="modal-head"><div><div class="section-label">LEAGUE BUILD LAB / GO DEEPER</div><h2 id="discoveryTitle">${safe(title)}</h2></div><button data-action="close-modal" aria-label="Close">✕</button></div><div class="discovery-scroll">${body}</div><div class="modal-bottom">${safe(footer)}</div></div>`;
 const close=$('modalRoot').querySelector('[data-action="close-modal"]');if(close)close.focus();
}
function shieldNote(id,sim){
 const absorbed=fmt(sim.absorbed),equipped=I.installed(s,id,E.ITEMS);
 if(equipped.includes('maw')||equipped.includes('hex'))return sim.absorbed>0?`Lifeline shield absorbed <strong>${absorbed} magic damage</strong> in this sequence.`:'Lifeline did not absorb any damage in this sequence; a shield is conditional, not guaranteed.';
 if(equipped.includes('kaenic'))return sim.absorbed>0?`A prepared Kaenic shield absorbed <strong>${absorbed} magic damage</strong>.`:'Kaenic begins with a prepared shield in this model, but it did not absorb damage here.';
 if(equipped.includes('force'))return 'Force of Nature is evaluated with zero Steadfast stacks; stack-based MR is excluded.';
 return 'No additional magic shield is modeled for this item.';
}
function viewDecision(){if(!E.getSupport(s).ready)return showModelCoverage();
 const a=result,report=E.explainDecision(s),ci=E.ITEMS[s.base],ti=E.ITEMS[s.test];
 const describeHp=n=>n>0?`+${fmt(n)} HP`:n<0?`${fmt(-n)} HP overkill`:'0 HP';
 const lead={
  'alternative-saves':`<strong>${safe(ti.name)}</strong> changes the selected burst from lethal to survivable.`,
  'alternative-loses':`<strong>${safe(ti.name)}</strong> is lethal in this setup, while ${safe(ci.name)} survives.`,
  'both-survive':'Both items survive these selected spell hits. The choice is about your remaining margin and tradeoffs.',
  'neither-survives':'Neither item survives these selected spell hits. More modeled HP does not automatically mean survival.'
 }[report.resultType];
 const headline=report.comparedSameItem?'You are comparing an item with itself. Select a different alternative to find a meaningful tradeoff.':lead;
 const dominant=report.criticalSpell;
 const biggest=dominant&&Math.abs(dominant.savedOnHit)>0.01?
  `<strong>${safe(dominant.id)} — ${safe(dominant.name)}</strong> has the largest difference in HP lost between these builds: <strong>${signed(dominant.savedOnHit)} HP avoided</strong> by the alternative. It includes changes to R damage caused by prior missing HP; it is not the isolated value of one passive.`:
  'None of the selected spells has a measurable damage difference between these two builds.';
 const shieldCards=Object.entries(report.shieldBenefit).filter(([,sh])=>sh).map(([side,sh])=>{
  const name=side==='current'?ci.name:ti.name;
  const reading=!sh.active?'Its shield does not absorb damage in this selected sequence.':sh.preventsDeath?'Remove that shield and this build falls. Here, the shield is decisive.':`The shield absorbs ${fmt(sh.absorbed)} damage, but does not independently flip this build’s survival outcome.`;
  return `<div class="evidence-card"><div class="evidence-eyebrow">${safe(name)} · ${safe(sh.type)}</div><strong>${safe(reading)}</strong><p>Replayed without the shield: ${describeHp(sh.withoutShieldHp)} (${sh.withoutShieldDead?'falls':'survives'}). With the shield: ${describeHp(sh.withShieldHp)} (${sh.withShieldHp<=0?'falls':'survives'}).</p><p class="disc-caveat">The net HP difference may exceed direct shield absorption ${E.encounter(s).id==='veigar'?'because Veigar R scales with missing health.':'when later modeled effects depend on previous hits.'}</p></div>`;
 }).join('');
 const eventRows=report.spellEvents.length?report.spellEvents.map(ev=>
  `<tr><td>${safe(ev.id)} · ${safe(ev.name)}</td><td>${fmt(ev.current.hpLost)} <small>(${fmt(ev.current.shieldBlocked)} shield)</small></td><td>${fmt(ev.alternative.hpLost)} <small>(${fmt(ev.alternative.shieldBlocked)} shield)</small></td><td class="${ev.savedOnHit>0?'positive':ev.savedOnHit<0?'danger':''}">${signed(ev.savedOnHit)} saved</td></tr>`).join(''):
  '<tr><td colspan="4">No selected spells land. No incoming spell damage is modeled.</td></tr>';
 const missRows=report.missedSpells.map(ev=>{
  const aResult=ev.currentSurvives?'Survives':'Falls',bResult=ev.alternativeSurvives?'Survives':'Falls';
  const toggled=ev.currentSurvives===ev.alternativeSurvives?'Same outcome for both':ev.alternativeSurvives?'Only alternative survives':'Only current survives';
  return `<button class="evidence-trial" data-action="try-miss-spell" data-spell="${ev.stateKey}" aria-label="Try scenario where ${safe(E.encounter(s).name)} ${ev.id} misses"><span><b>If ${ev.id} misses</b><small>${safe(toggled)}</small></span><span class="evidence-trial-value">${safe(aResult)} → ${safe(bResult)}</span><span class="evidence-trial-arrow">↗</span></button>`;
 }).join('');
 const anatomy=`<div class="evidence-equation"><div><span>Starting HP difference</span><b>${signed(report.startHpChange)} HP</b></div><div><span>Less HP lost across selected hits</span><b>${signed(report.avoidedDamage)} HP</b></div><div class="evidence-equation-total"><span>Final HP difference</span><b>${signed(report.netHpChange)} HP</b></div></div>`;
 const body=`<p class="disc-lead">${headline}</p>
 <div class="disc-buttons disc-topactions"><button class="button-primary" data-action="view-tradeoffs">Compare my trade-offs →</button><button class="button-secondary" data-action="view-offense">Inspect my counterattack</button><button class="button-secondary" data-action="view-response">Survive, then respond →</button></div>
 <div class="disc-stats"><div><small>${safe(ci.name)} · RESULT</small><strong>${describeHp(report.currentHp)}</strong></div><div><small>${safe(ti.name)} · RESULT</small><strong>${describeHp(report.alternativeHp)}</strong></div><div><small>STARTING HP</small><strong>${fmt(a.current.startHp)} <span>→</span> ${fmt(a.test.startHp)}</strong></div><div><small>MAGIC RESISTANCE</small><strong>${fmt(a.current.stats.mr)} <span>→</span> ${fmt(a.test.stats.mr)}</strong></div></div>
 <h3>What actually moved the result?</h3><p>${biggest}</p>${anatomy}
 <p class="disc-caveat">The incoming-damage figure includes resistances and shields${E.encounter(s).id==='veigar'?', and changing Veigar R missing-HP scaling':E.encounter(s).id==='annie'?', and Annie R magic penetration':''}. These are not separately additive item-stat bonuses.</p>
 <h3>Did a shield actually save you?</h3><p class="disc-caveat">Shields are currently ${s.shieldState==='unavailable'?'unavailable / on cooldown':'prepared at the start'}. You can test that assumption instead of trusting a passive to always be ready.</p>${shieldCards||'<p>Neither selected item has a modeled conditional magic shield.</p>'}<div class="disc-buttons"><button class="button-secondary" data-action="view-reliability">Check shield reliability →</button></div>
 <h3>Inspect each incoming hit</h3><p class="disc-caveat">${S.followUpValue(s.physicalFollowUp)?'This sequence includes a hypothetical '+fmt(s.physicalFollowUp)+' raw physical follow-up hit at 2.8 seconds, not an estimated enemy attack.':'No physical follow-up hit selected (see Advanced assumptions).'} Magic shields do not block physical damage.</p><div class="disc-table-wrap"><table class="disc-table"><thead><tr><th>Event</th><th>Current HP lost</th><th>Test HP lost</th><th>Alternative</th></tr></thead><tbody>${eventRows}</tbody></table></div>
 <h3>What if a spell misses?</h3><p>These are controlled replays: same items and conditions, but one ${E.encounter(s).name} spell is removed. Click to run one in the main timeline.</p><div class="evidence-trials">${missRows||'<p class="disc-caveat">Enable one of the displayed spells to see a missing-spell experiment.</p>'}</div>
 <h3>How to interpret the choice</h3><p>${report.resultType==='alternative-saves'?'The alternate item survives <strong>this modeled burst</strong>. Compare its survival margin against the offensive estimate below; it is not automatically the best item against every enemy.':report.resultType==='alternative-loses'?'Your current item is the only one that survives this modeled burst. The alternative may offer other benefits, but this experiment does not establish them.':report.resultType==='neither-survives'?'The alternative does not make this configured burst survivable. More remaining HP or less overkill is not the same as staying alive.':'Both items survive these spell hits. The experiment cannot declare a universally better choice from survival alone.'}</p>
 <h3>What do you give up?</h3><p class="disc-caveat">The next view tests individual outgoing Q / R hits; it does not add their damage to the autos sample.</p><div class="disc-stats"><div><small>ESTIMATED 4-SECOND AUTOS</small><strong>${signed(report.estimatedAutoDamageChange)} damage</strong></div><div><small>ITEM COST DIFFERENCE</small><strong>${signed(report.itemGoldDifference)} gold</strong></div></div>
 <p class="disc-caveat">The auto estimate is potential damage regardless of whether you survive. Use the next experiment to check if a response is available after the selected burst. Champion abilities, attack resets and item proc chains are excluded; gold is context only.</p>

 <div class="disc-buttons"><button class="button-primary" data-action="view-threat">Explore AP turning points →</button><button class="button-secondary" data-action="openBreakpoint">Explain MR breakpoint</button><button class="button-secondary" data-action="save">Save discovery</button></div>
 <p class="disc-caveat">All statements describe only this focused ${E.player(s).name} vs ${E.encounter(s).name} scenario. This is not a ranked build, actual kill probability or guarantee of a real-match outcome.</p>`;
 popup('What changed this fight?',body);
}

function viewReliability(){
 const report=R.inspect(s);
 if(!report.ready)return showModelCoverage();
 const fmtHp=hp=>hp>0?'+'+fmt(hp)+' HP':hp===0?'0 HP':'−'+fmt(-hp)+' HP';
 const cards=report.selected.map(row=>{
  const isDecisive=row.preventsDeath;
  const status=row.hasShield?(isDecisive?'Shield is decisive here':row.shieldHpBenefit>0?'Shield improves the result, but does not flip survival':'Shield makes no difference in this sequence'):'No conditional magic shield modeled for this item';
  return `<div class="evidence-card"><div class="evidence-eyebrow">${row.side==='base'?'YOUR CURRENT ITEM':'THE ALTERNATIVE'} · ${safe(row.itemName)}</div><strong>${safe(status)}</strong><div class="disc-stats"><div><small>SHIELD PREPARED</small><strong class="${row.prepared.dead?'danger':'positive'}">${fmtHp(row.prepared.hp)}</strong><small>${row.prepared.dead?'Falls':'Survives'}</small></div><div><small>SHIELD UNAVAILABLE</small><strong class="${row.unavailable.dead?'danger':'positive'}">${fmtHp(row.unavailable.hp)}</strong><small>${row.unavailable.dead?'Falls':'Survives'}</small></div><div><small>NET SHIELD VALUE</small><strong>${signed(row.shieldHpBenefit)} HP</strong><small>${fmt(row.prepared.absorbed)} absorbed</small></div></div></div>`;
 }).join('');
 const controls=`<div class="disc-buttons"><button class="${report.shieldState==='prepared'?'button-primary':'button-secondary'}" data-action="reliability-apply" data-mode="prepared">Test shields ready</button><button class="${report.shieldState==='unavailable'?'button-primary':'button-secondary'}" data-action="reliability-apply" data-mode="unavailable">Test shields unavailable</button></div>`;
 const physical=report.physicalRaw?`The timeline also includes your hypothetical ${fmt(report.physicalRaw)} raw physical follow-up, which neither magic-only shield absorbs.`:'No additional physical follow-up is selected.';
 popup('Will that shield be ready?',`<p class="disc-lead">Conditional shields can decide an experiment. Here is the <strong>same fight</strong> with shields prepared versus unavailable, for both items.</p>${cards}<p class="disc-caveat">${safe(physical)}</p>${controls}<p class="disc-caveat">${safe(report.caveat)}</p><div class="disc-buttons"><button class="button-secondary" data-action="view-decision">← Back to item explanation</button></div>`,'Condition stress test · same fight · no cooldown timer modeled');
}
function viewTradeoffs(){
 const report=T.inspect(s,tradeoffMargin);
 if(!report.ready)return popup('Trade-off comparison pending',`<p class="disc-lead">${safe(report.reason)}</p><div class="disc-buttons"><button class="button-secondary" data-action="view-decision">Back to item explanation</button></div>`,'Only supported offensive models may be compared');
 const options=[[0,'Just survive'],[100,'Keep 100 HP'],[300,'Keep 300 HP']].map(([n,label])=>`<button class="intent-tab ${report.margin===n?'active':''}" data-action="tradeoff-margin" data-margin="${n}" aria-pressed="${report.margin===n}">${label}</button>`).join('');
 const numbers=row=>`<div class="tradeoff-metrics"><span><small>HP after burst</small><b class="${row.survives?'positive':'danger'}">${row.survives?'+'+fmt(row.remaining):'−'+fmt(-row.hp)}</b></span><span><small>One auto*</small><b>${fmt(row.singleHit)}</b></span><span><small>Item price</small><b>${fmt(row.cost)} g</b></span></div>`;
 const card=(row,roles,why)=>`<article class="tradeoff-choice"><div class="tradeoff-top"><div class="tradeoff-tags">${roles.map(role=>`<span>${safe(role)}</span>`).join('')}</div><strong>${safe(row.name)}</strong></div><p>${safe(why)}</p>${numbers(row)}<div class="tradeoff-foot"><span>Vs ${safe(report.baseline.name)}: ${signed(row.hpDifference)} HP</span><button data-action="tradeoff-test" data-item="${safe(row.id)}" aria-label="Test ${safe(row.name)} against your current item">${row.isTest?'Re-test item':'Test this item'} →</button></div></article>`;
 const lead=report.eligibleCount?`${report.eligibleCount} of ${report.examinedCount} legal items ${report.margin===0?'survive this burst':`survive with at least ${fmt(report.margin)} HP`}. Different priorities may point to the same item.`:`None of these ${report.examinedCount} legal items meet the ${report.margin===0?'survival requirement':fmt(report.margin)+' HP safety margin'}. The closest options below are <strong>not</strong> recommendations to survive.`;
 const choices=report.eligibleCount?report.picks.map(x=>card(x.row,x.roles,x.explanations.join(' '))).join(''):
 report.nearest.map(row=>card(row,[row.survives?'Below requested margin':'Still falls'],row.survives?'This item survives, but does not meet the requested extra safety buffer.':'This item leaves the least modeled overkill, but does not save you.')).join('');
 const body=`<p class="disc-lead">${lead}</p><p class="disc-caveat">Compare alternatives under the <strong>same</strong> ${safe(report.player)} vs ${safe(report.opponent)} experiment. These are individual item choices—not full inventories or live-game recommendations.</p>
 <h3>How safe do you want to be?</h3><div class="intent-options tradeoff-margins" role="group" aria-label="Minimum remaining health">${options}</div>
 <div class="tradeoff-summary"><span>YOUR CURRENT ITEM</span><strong>${safe(report.baseline.name)}</strong><small>${report.baseline.hp>0?'+'+fmt(report.baseline.hp)+' HP after burst':fmt(-report.baseline.hp)+' HP overkill'}</small></div>
 <h3>${report.eligibleCount?'The strongest trade-offs':'Closest options, none meet your target'}</h3><div class="tradeoff-results">${choices}</div>
 <p class="disc-caveat">*${safe(report.limitations)} One auto is a single basic attack with crits averaged. For a full fight with cooldowns and basic attacks, open Duel. Item prices are shown only for context.</p>
 <div class="disc-buttons"><button class="button-primary" data-action="view-decision">← Back to item explanation</button><button class="button-secondary" data-action="view-offense">Inspect individual abilities</button><button class="button-secondary" data-action="view-response">Can I respond after the burst?</button></div>`;
 popup('Find your trade-off',body,'Focused '+E.PATCH+' mechanics snapshot · no full-build or win prediction');
}
function buildLine(){
 const inv=E.INVENTORY.normalized(s,E.ITEMS).shared.filter(x=>x!=='none').map(k=>(E.ITEMS[k]||{}).name).filter(Boolean);
 const q=E.QUESTS.status(s,'player');
 return `Counted in these numbers: ${inv.length?'your other items ('+inv.join(', ')+')':'no other items yet'}, the item being compared in each column, and ${q.completed?'your completed '+q.roleName+' quest reward':'no role quest reward'}.`;
}
function comboHtml(){
 const c=O.comboCompare?O.comboCompare(s):{ready:false,reason:'Combo model not loaded.'};
 if(!c.ready)return `<h3>Your full combo</h3><p class="disc-caveat">${safe(c.reason)}</p>`;
 const a=c.current,b=c.alternative;
 const keyOf=h=>h.title+'|'+h.type+'|'+h.time.toFixed(2);const amap=new Map(),bmap=new Map();
 const add=(m,h)=>{const k=keyOf(h);const v=m.get(k);m.set(k,v?{...v,damage:v.damage+h.damage}:{...h});};
 a.hits.forEach(h=>add(amap,h));b.hits.forEach(h=>add(bmap,h));
 const order=[...amap.values()];for(const h of bmap.values())if(!amap.has(keyOf(h)))order.push(h);order.sort((x,y)=>x.time-y.time);
 const rows=order.map(h=>{const k=keyOf(h),x=amap.get(k),y=bmap.get(k),src=x||y;return `<tr><td>${src.item?'◆ ':''}${safe(src.title)}${src.approx?' *':''}${src.extras&&src.extras.length?' <small>+ '+safe(src.extras.join(', '))+'</small>':''}</td><td>${safe(src.type)}</td><td>${x?fmt(x.damage):'—'}</td><td>${y?fmt(y.damage):'—'}</td></tr>`;}).join('');
 const left=x=>x.coversTarget?'enough for the target\'s full health (base stats only)':`${fmt(x.targetPctLeft)}% of the target's health left`;
 return `<h3>Your full combo on ${safe(a.target.name)}</h3>
 <p>Every ability you have at level ${a.level} (${safe(a.ranks)}), using the same patch-verified formulas as when ${safe(a.player)} is the enemy, with your items' AP ${fmt(a.ap)} and AD ${fmt(a.ad)}.</p>
 <div class="disc-stats"><div><small>${safe(a.item)}</small><strong>${fmt(a.total)}</strong><small>${safe(left(a))}</small></div><div><small>${safe(b.item)}</small><strong>${fmt(b.total)}</strong><small>${safe(left(b))}</small></div><div><small>ITEM SWITCH CHANGE</small><strong class="${c.change>=0?'positive':'danger'}">${signed(c.change)}</strong></div></div>
 <div class="disc-table-wrap"><table class="disc-table"><thead><tr><th>Hit</th><th>Type</th><th>${safe(a.item)}</th><th>${safe(b.item)}</th></tr></thead><tbody>${rows}</tbody></table></div>
 <p>${safe(buildLine())}</p><div class="disc-buttons"><button class="button-secondary" data-action="inventory">Change my items</button><button class="button-secondary" data-action="role-quests">Change my role quest</button></div>
 <p class="disc-caveat">◆ = item effect. ${a.executed||b.executed?'The Collector executes below 5% health. ':''}${safe(a.scope)}${a.approx?' * Some by-level values are estimates between the level 1 and 18 numbers.':''}</p>`;
}
// Item ideas stay folded away until you ask for them, so the site never pushes items on you.
function syncIdeas(){const box=$('ideasBox'),btn=$('ideasToggle');if(!box||!btn)return;let open=false;try{open=localStorage.getItem('lbl:ideas')==='1'}catch{}
 box.hidden=!open;btn.setAttribute('aria-expanded',String(open));btn.textContent=open?'Hide item ideas':'Show item ideas';}
function duelVerdict(d){
 const you=E.player(s).name,foe=E.encounter(s).name,t=d.time!==null?d.time.toFixed(1)+' s':'';
 if(d.winner==='you')return {cls:'positive',head:'You win',line:`${foe} falls after ${t}. You have ${fmt(d.yourHp)} HP left (${Math.round(d.yourHp/d.yourMaxHp*100)}%).`};
 if(d.winner==='enemy')return {cls:'danger',head:'You lose',line:`You fall after ${t}. ${foe} has ${fmt(d.foeHp)} HP left (${Math.round(d.foeHp/d.foeMaxHp*100)}%).`};
 if(d.winner==='both')return {cls:'',head:'You trade kills',line:`Both fall at ${t}.`};
 return {cls:'',head:'Nobody falls in 30 s',line:`You have ${fmt(d.yourHp)} HP left, ${foe} has ${fmt(d.foeHp)} HP left.`};
}
function skillOrderSelect(attr){const hero=E.player(s);if(!A.canChooseOrder||!A.canChooseOrder(hero.id))return '';
 const usual=A.maxOrderOf(A.skillOrderFor(hero.id,'auto'));const cur=/^[QWE]{2}$/.test(s.skillOrder||'')?s.skillOrder:'auto';
 const opts=[['auto',`Usual (${usual.split('').join(' > ')})`],...['QW','QE','WQ','WE','EQ','EW'].map(o=>[o,`Max ${o[0]}, then ${o[1]}`])];
 return `<select ${attr}>${opts.map(([v,t])=>`<option value="${v}" ${cur===v?'selected':''}>${safe(t)}</option>`).join('')}</select>`;}
function duelRunesHtml(you,foe){const r=s.runes||{},O2=window.LabOffense;if(!O2||!O2.KEYSTONES)return '';
 // Every choice starts on "Typical": the usual keystone for the champion's class and the usual spells for its position.
 const opt=(map,cur,typ,none)=>[['auto',`Typical: ${typ==='none'?none:map[typ]}`],['none',none],...Object.entries(map)].map(([v,t])=>`<option value="${safe(v)}" ${cur===v?'selected':''}>${safe(t)}</option>`).join('');
 const val=v=>typeof v==='string'&&v?v:'auto';
 const side=(pre,name)=>{const k=x=>pre?pre+x[0].toUpperCase()+x.slice(1):x;const typ=O2.sideTypical(s,pre?'enemy':'you');
  const cur=val(r[k('keystone')]),eff=cur==='auto'?typ.keystone:cur,dr=val(r[k('damageRune')]);
  const spKeys=pre?['enemySpell1','enemySpell2']:['spell1','spell2'],spTyp=O2.resolveSpells?O2.resolveSpells(r,spKeys,typ.spells):typ.spells;
  const sp=i=>{const key=spKeys[i-1];return `<select data-duel-rune="${key}" aria-label="${safe(name)} summoner spell ${i}">${opt(O2.SPELLS,val(r[key]),spTyp[i-1]||'none','None')}</select>`;};
  return `<div class="duel-rune-side"><b>${safe(name)}</b><small class="rune-typical">Typical for a ${safe(typ.why)}${typ.position!=='none'?' in '+safe(typ.position):''}. Change anything you know.</small>
  <label><span>Keystone</span><select data-duel-rune="${k('keystone')}">${opt(O2.KEYSTONES,cur,typ.keystone,'None / other')}</select></label>
  <label><span>Summoner spells</span><span class="spell-pair">${sp(1)}${sp(2)}</span></label>
  ${eff==='darkharvest'?`<label><span>Souls</span><select data-duel-rune="${k('harvestSouls')}">${[0,5,10,15,20,30,40,50].map(n=>`<option value="${n}" ${Number(r[k('harvestSouls')]||0)===n?'selected':''}>${n}</option>`).join('')}</select></label>`:''}
  <details class="rune-more" ${dr!=='auto'?'open':''}><summary>Optional: damage rune</summary><label><span>Damage rune</span><select data-duel-rune="${k('damageRune')}">${opt(O2.DAMAGE_RUNES,dr,typ.damageRune,'None')}</select></label></details>
  ${!pre&&skillOrderSelect('data-skill-order')?`<label><span>Skill order</span>${skillOrderSelect('data-skill-order')}</label>`:''}</div>`;};
 return `<div class="duel-runes">${side('',you)}${side('enemy',foe)}</div><p class="disc-caveat rune-note">Typical picks follow the champion's class and assigned position (set in Role quests), not live popularity data. Flash, Ghost and Teleport do nothing in a standing duel.</p>`;}
// Duel at every level, both champions at the same level, with your current items and runes.
function duelByLevel(){const out=[],enemyId=E.encounter(s).id;
 for(let L=1;L<=18;L++){const t={...s,level:L,veigarLevel:L,enemyLevelLinked:true,...E.ABILITIES.autoRanks(enemyId,L)};
  let d=null;try{d=O.duel(t,s.base);}catch(e){d=null;}
  if(!d||!d.ready){out.push({L,none:true});continue;}
  const yp=d.yourHp/d.yourMaxHp*100,fp=d.foeHp/d.foeMaxHp*100;
  out.push({L,winner:d.winner,margin:d.winner==='you'?yp:d.winner==='enemy'?-fp:yp-fp,yp,fp,time:d.time});}
 return out;}
function levelChartHtml(){const rows=duelByLevel(),you=E.player(s).name,foe=E.encounter(s).name;if(rows.every(r=>r.none))return '';
 const H=46,cur=E.clamp(s.level,1,18);
 const word=r=>r.none?'not available':r.winner==='you'?`you win with ${Math.round(r.yp)}% HP left`:r.winner==='enemy'?`you lose, ${foe} keeps ${Math.round(r.fp)}% HP`:r.winner==='both'?'you trade kills':`nobody falls in 30 s (you ${Math.round(r.yp)}%, ${foe} ${Math.round(r.fp)}%)`;
 const cols=rows.map(r=>{const h=r.none?0:Math.max(3,Math.abs(r.margin)/100*H),up=!r.none&&r.margin>=0;
  const cls=r.none?'na':r.winner==='you'?'win':r.winner==='enemy'?'lose':'even';
  return `<div class="lvl-col ${r.L===cur?'cur':''}" tabindex="0" data-tip="Level ${r.L}: ${safe(word(r))}" aria-label="Level ${r.L}: ${safe(word(r))}"><div class="lvl-half up">${up?`<i class="${cls}" style="height:${h.toFixed(1)}px"></i>`:''}</div><div class="lvl-half down">${!up&&!r.none?`<i class="${cls}" style="height:${h.toFixed(1)}px"></i>`:''}</div><span>${r.L}</span></div>`;}).join('');
 const ranges=w=>{const ls=rows.filter(r=>r.winner===w).map(r=>r.L),parts=[];for(let i=0;i<ls.length;i++){let j=i;while(j+1<ls.length&&ls[j+1]===ls[j]+1)j++;parts.push(i===j?`${ls[i]}`:`${ls[i]}–${ls[j]}`);i=j;}return parts;};
 const wins=ranges('you'),losses=ranges('enemy');
 const summary=[wins.length?`You win at level${wins.length>1||wins[0].includes('–')?'s':''} ${wins.join(', ')}.`:'You do not win at any level.',losses.length?`${foe} wins at level${losses.length>1||losses[0].includes('–')?'s':''} ${losses.join(', ')}.`:''].join(' ');
 return `<h3 class="duel-h">Every level</h3><p class="duel-lvl-sum">${safe(summary)}</p>
 <div class="lvl-chart" role="img" aria-label="${safe(summary)}"><div class="lvl-axis-top">${safe(you)} ahead</div>${cols}<div class="lvl-axis-bottom">${safe(foe)} ahead</div></div>
 <p class="disc-caveat">Both champions at the same level, with your current items and runes. Bar height is the winner's health left. Your current level is highlighted. Tap or hover a bar for details.</p>`;}
/* Share a result as an image: a 1200×630 card with both champions, the duel verdict, the
 * every-level strip and both builds. Drawn on a canvas from the site's own images only. */
function loadImg(src){return new Promise(res=>{if(!src||(location.protocol==='file:'&&!String(src).startsWith('data:'))){res(null);return;}const i=new Image();i.onload=()=>res(i);i.onerror=()=>res(null);i.src=src;});}
async function shareCard(){
 const W=1200,H=630,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
 const hero=E.player(s),foe=E.encounter(s);let d=null;try{const r=O.duelCompare(s);d=r.ready?r.current:null;}catch{}
 const v=d?duelVerdict(d):{head:'No duel for this matchup',line:'',cls:''};
 const font=(w,px)=>`${w} ${px}px 'Space Grotesk','DM Sans',system-ui,sans-serif`;
 const bg=g.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#141a28');bg.addColorStop(1,'#0b0e17');g.fillStyle=bg;g.fillRect(0,0,W,H);
 g.strokeStyle='#aa8757';g.lineWidth=3;g.strokeRect(12,12,W-24,H-24);
 g.fillStyle='#ddbb85';g.font=font(800,22);g.textBaseline='top';g.fillText('LEAGUE BUILD LAB',48,44);
 g.fillStyle='#8f9bae';g.font=font(500,18);g.textAlign='right';g.fillText(`League patch ${E.PATCH} · Build Lab ${window.LabPatchNotes?window.LabPatchNotes.current:''}`,W-48,46);g.textAlign='left';
 const [pa,pb]=await Promise.all([loadImg(img('champion',hero.portrait)),loadImg(img('champion',foe.portrait))]);
 const face=(im,x,name,lvl,mono)=>{g.save();g.beginPath();g.roundRect(x,104,150,150,18);g.clip();g.fillStyle='#212b3b';g.fillRect(x,104,150,150);if(im)g.drawImage(im,x,104,150,150);else{g.fillStyle='#e9d9af';g.font=font(600,56);g.textAlign='center';g.fillText(mono||name[0],x+75,150);g.textAlign='left';}g.restore();
  g.strokeStyle='#8f734b';g.lineWidth=2;g.beginPath();g.roundRect(x,104,150,150,18);g.stroke();
  g.fillStyle='#eff0f0';g.font=font(700,28);g.textAlign='center';g.fillText(name,x+75,268);g.fillStyle='#8f9bae';g.font=font(500,18);g.fillText('Level '+lvl,x+75,302);g.textAlign='left';};
 face(pa,60,hero.name,s.level,hero.monogram);face(pb,W-210,foe.name,E.enemyLevel(s),foe.monogram);
 g.textAlign='center';g.fillStyle=v.cls==='positive'?'#7fd6b9':v.cls==='danger'?'#ef8a7f':'#eff0f0';g.font=font(700,64);g.fillText(v.head,W/2,130);
 g.fillStyle='#bbc5d0';g.font=font(500,22);
 const words=(v.line||'').split(' ');let line='',y=214;for(const w of words){const t2=line?line+' '+w:w;if(g.measureText(t2).width>560){g.fillText(line,W/2,y);y+=30;line=w;}else line=t2;}if(line)g.fillText(line,W/2,y);
 g.fillStyle='#8f9bae';g.font=font(600,16);g.fillText('1 V 1 DUEL · REAL COOLDOWNS, CROWD CONTROL AND RUNES',W/2,96);g.textAlign='left';
 // Every level strip
 const rows=duelByLevel(),x0=330,bw=26,gap=6,mid=420;g.fillStyle='#8f9bae';g.font=font(600,15);g.fillText('WHO WINS AT EVERY LEVEL',x0,340);
 g.strokeStyle='#3a4558';g.lineWidth=1;g.beginPath();g.moveTo(x0,mid);g.lineTo(x0+18*(bw+gap),mid);g.stroke();
 rows.forEach((r,i)=>{const x=x0+i*(bw+gap);if(!r.none){const h=Math.max(3,Math.abs(r.margin)/100*48),up=r.margin>=0;g.fillStyle=r.winner==='you'?'#3fb68f':r.winner==='enemy'?'#e4685c':'#7d8798';g.beginPath();up?g.roundRect(x,mid-h,bw,h,[4,4,0,0]):g.roundRect(x,mid,bw,h,[0,0,4,4]);g.fill();}
  g.fillStyle=r.L===E.clamp(s.level,1,18)?'#ddbb85':'#8f9bae';g.font=font(r.L===s.level?800:500,13);g.textAlign='center';g.fillText(String(r.L),x+bw/2,mid+56);g.textAlign='left';});
 g.fillStyle='#8f9bae';g.font=font(500,13);g.fillText(hero.name+' ahead ↑',x0+18*(bw+gap)+10,mid-30);g.fillText(foe.name+' ahead ↓',x0+18*(bw+gap)+10,mid+18);
 // Builds
 const icons=async(ids,x,label)=>{g.fillStyle='#8f9bae';g.font=font(600,15);g.fillText(label,x,520);let k=0;
  for(const id of ids){if(!id||id==='none')continue;const it=E.ITEMS[id];if(!it)continue;const im=it.dd?await loadImg(img('item',it.dd)):null;const xx=x+k*54;
   g.fillStyle='#252d3c';g.beginPath();g.roundRect(xx,544,46,46,8);g.fill();if(im){g.save();g.beginPath();g.roundRect(xx,544,46,46,8);g.clip();g.drawImage(im,xx,544,46,46);g.restore();}else{g.fillStyle='#e4c691';g.font=font(700,14);g.textAlign='center';g.fillText((it.name||'?').slice(0,3),xx+23,558);g.textAlign='left';}k++;}
  if(!k){g.fillStyle='#69798f';g.font=font(500,16);g.fillText('No items',x,556);}};
 await icons((s.build||[]).filter(x=>!I.isBoot(x)),60,'YOUR BUILD');await icons(E.enemyItems(s).filter(x=>!I.isBoot(x)),W-60-6*54+8,foe.name.toUpperCase()+"'S ITEMS");
 g.fillStyle='#69798f';g.font=font(500,15);g.textAlign='center';g.fillText(location.host?location.host+location.pathname.replace(/index\.html$/,''):'League Build Lab',W/2,596);g.textAlign='left';
 return new Promise(res=>c.toBlob(b=>res(b),'image/png'));}
async function shareImage(){toast('Making your image…');let blob=null;try{blob=await shareCard();}catch{blob=null;}
 if(!blob){toast('The image could not be made on this browser.');return;}
 const name=`${E.player(s).name}-vs-${E.encounter(s).name}.png`.replace(/[^A-Za-z0-9.-]+/g,'-');const file=new File([blob],name,{type:'image/png'});
 if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:'League Build Lab'});return;}catch(e){if(e&&e.name==='AbortError')return;}}
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);toast('Image saved: '+name);}
function healLine(d){const h=d&&d.healed;if(!h||(!(h.you>=1)&&!(h.enemy>=1)))return '';const foe=E.encounter(s).name,you=E.player(s).name;
 const part=(n,v,src)=>v>=1?`${safe(n)} +${fmt(v)} HP (${safe(src.join(', '))})`:'';
 return `<p class="duel-heal">Healing counted: ${[part(you,h.you,h.sources.you),part(foe,h.enemy,h.sources.enemy)].filter(Boolean).join(' · ')}</p>`;}
function hasteLine(d){const h=d&&d.haste;if(!h)return '';const foe=E.encounter(s).name;
 return `<p class="duel-haste">Ability haste: you ${fmt(h.you)} · ${safe(foe)} ${fmt(h.enemy)}. Cast again: you ${d.recasts.you}× · ${safe(foe)} ${d.recasts.enemy}×.</p>`;}
function viewDuel(){
 const r=O&&O.duelCompare?O.duelCompare(s):{ready:false,reason:'Duel is not available.'};
 if(!r.ready){popup('Duel',`<p class="disc-lead">${safe(r.reason||'This matchup cannot be simulated as a duel yet.')}</p>`,'Duel · patch '+E.PATCH);return}
 const you=E.player(s).name,foe=E.encounter(s).name;
 const card=(d,label)=>{const v=duelVerdict(d);return `<div class="duel-card"><small>${safe(label)}</small><strong class="${v.cls}">${safe(v.head)}</strong><span>${safe(v.line)}</span></div>`;};
 const same=s.test==='none'||s.test===s.base||!r.alternative;
 const cur=s.base==='none'?'Your build':`Your build (${E.ITEMS[s.base].name})`;
 const cards=card(r.current,cur)+(same?'':card(r.alternative,`With ${E.ITEMS[s.test].name}`));
 const rows=r.current.timeline.map(h=>h.note?`<div class="duel-row ${h.side} duel-note"><span class="duel-t">${h.time.toFixed(1)} s</span><span class="duel-who">${h.side==='you'?safe(you):safe(foe)}</span><span class="duel-hit">${safe(h.title)}</span><span class="duel-dmg">—</span><span class="duel-hp"></span></div>`:`<div class="duel-row ${h.side}"><span class="duel-t">${h.time.toFixed(1)} s</span><span class="duel-who">${h.side==='you'?safe(you):safe(foe)}</span><span class="duel-hit">${safe(h.title)}${h.item?' ◆':''}${h.recast?' <small class="duel-again">again</small>':''}</span><span class="duel-dmg">${fmt(h.damage)}</span><span class="duel-hp">${h.side==='you'?safe(foe):'You'}: ${fmt(h.hpLeft)}</span></div>`).join('');
 const body=`${duelRunesHtml(you,foe)}<p class="disc-lead">Both champions start their combo at the same moment. Each ability is cast again as soon as its real cooldown is back (ability haste from items counts), with basic attacks in between, until one falls (up to 30 seconds). Stuns, knock-ups, silences and roots delay the other side, Poppy W stops dashes, and Yasuo and Samira W block projectiles.</p>${hasteLine(r.current)}${healLine(r.current)}
 <div class="duel-cards">${cards}</div>
 <div class="duel-share"><button class="button-secondary" data-action="share-image">Share as image</button><button class="button-secondary" data-action="fav-save">★ Save matchup</button></div>${levelChartHtml()}<h3 class="duel-h">Hit by hit${same?'':' · your build'}</h3><div class="duel-list">${rows||'<p>No hits.</p>'}</div>
 <p class="disc-caveat">Uses the same numbers as the rest of the site: your combo with your items and passives against the enemy's defenses, and the enemy's combo (the spells you set to land) against your defenses. When one champion falls, their later hits are cancelled. Crowd control durations come from the League Wiki ability data; wall stuns and effects without a listed duration are left out. Runes: the keystone and damage rune you pick for each side above (Summon Aery and Arcane Comet's long-range bonus are not counted). Healing counts self-heals from abilities (Vladimir, Aatrox, Darius, Warwick, Fiora and 26 more), life steal and omnivamp, Dusk and Dawn, Sundered Sky, Unending Despair, Spirit Visage's +25%, Conqueror and Grasp. ${safe(window.LabHeals?'Not counted yet: '+window.LabHeals.NOT_COUNTED.join(', ')+'.':'')} Not counted yet: dodging, movement and range, and slows. Abilities with charges or cooldowns under 2 seconds are cast once. ◆ marks an item effect.</p>`;
 popup('Duel: '+you+' vs '+foe,body,'Duel · patch '+E.PATCH+' · an estimate, not a full game');
}
function viewOffense(){
 if(!E.getSupport(s).ready)return showModelCoverage();
 const report=O.compare(s);
 if(!report.ready)return popup('Counterattack model pending',`<p class="disc-lead">${safe(report.reason)}</p><div class="disc-buttons"><button class="button-secondary" data-action="view-decision">Back to item explanation</button></div>`,'No invented outgoing champion ability damage');
 const b=report.current,t=report.alternative,one=report.rows;
 const status=report.rows.some(row=>Math.abs(row.change)>0.01)?'Different items change some of these individual hits.':'These items deal the same damage for the modeled individual hits.';
 const controls=[100,50,25].map(pct=>`<button class="intent-tab ${b.enemyHpPct===pct?'active':''}" data-action="offense-health" data-pct="${pct}" aria-pressed="${b.enemyHpPct===pct}">${pct}% HP</button>`).join('');
 const details=one.map(row=>{
  const pieces=row.current.parts.map((piece,i)=>{
   const other=row.alternative.parts.find(p=>p.label===piece.label);
   return `<tr><td>${safe(piece.label)}</td><td>${fmt(piece.damage)}</td><td>${other?fmt(other.damage):'—'}</td></tr>`;
  });
  for(const piece of row.alternative.parts){if(!row.current.parts.some(x=>x.label===piece.label))pieces.push(`<tr><td>${safe(piece.label)}</td><td>—</td><td>${fmt(piece.damage)}</td></tr>`);}
  return `<div class="evidence-card"><div class="evidence-eyebrow">${safe(row.label)}</div><div class="disc-stats"><div><small>${safe(b.item)}</small><strong>${fmt(row.current.total)}</strong></div><div><small>${safe(t.item)}</small><strong>${fmt(row.alternative.total)}</strong></div><div><small>ITEM SWITCH CHANGE</small><strong class="${row.change>=0?'positive':'danger'}">${signed(row.change)}</strong></div></div><div class="disc-table-wrap"><table class="disc-table"><thead><tr><th>Damage component</th><th>Current</th><th>Alternative</th></tr></thead><tbody>${pieces.join('')}</tbody></table></div><p class="disc-caveat">${safe(row.current.note)}</p></div>`;
 }).join('');
 const body=`<p class="disc-lead">What you deal to ${safe(b.target.name)} (level ${b.target.level}) with your current item and the item you are testing.</p>
 <div class="disc-stats"><div><small>TARGET ARMOR</small><strong>${fmt(b.target.armor)}</strong></div><div><small>TARGET MAGIC RESIST</small><strong>${fmt(b.target.mr)}</strong></div><div><small>TARGET MAX HP · BASE STATS</small><strong>${fmt(b.target.maxHp)}</strong></div></div>
 ${s.player==='garen'?`<h3>How healthy is ${safe(b.target.name)} before Garen R?</h3><p>Only the isolated R estimate changes; enemy health does not affect the incoming survival timeline.</p><div class="intent-options" aria-label="Enemy pre-ultimate health">${controls}</div>`:''}
 ${comboHtml()}
 <h3>Single hits, item by item</h3><p>${safe(status)} Each is one hit on its own, not added into a combo.</p>${details}
 <p class="disc-caveat">${safe(b.rankAssumption)} ${safe(b.scope)} No enemy bonus health, item resists, shields, special passives, crits, attack resets, rune effects, knockups, or cast hit probabilities are included. We do not sum these attacks into a full combo.</p>
 <div class="disc-buttons"><button class="button-primary" data-action="view-decision">← Back to why this item</button><button class="button-secondary" data-action="view-response">Survive, then respond →</button></div>`;
 popup('Your damage',body,'Your damage · patch '+E.PATCH+' · not a full fight or kill estimate');
}
function viewResponse(){
 const report=B.inspect(s,{seconds:responseSeconds,buffer:responseBuffer,mode:responseMode});
 if(!report.ready)return popup('Response model pending',`<p class="disc-lead">${safe(report.reason)}</p><div class="disc-buttons"><button class="button-secondary" data-action="view-decision">← Back to explanation</button></div>`,'No invented champion attacks');
 const modes=[['autos','Basic attacks'],['q','One Q'],['r','One R']].filter(([id])=>report.validModes.includes(id));
 const selectedMode=report.options.mode;
 const controls=modes.map(([id,name])=>`<button class="intent-tab ${selectedMode===id?'active':''}" data-action="response-mode" data-mode="${id}" aria-pressed="${selectedMode===id}">${name}</button>`).join('');
 const timeControls=B.WINDOWS.map(n=>`<button class="intent-tab ${report.options.seconds===n?'active':''}" data-action="response-seconds" data-seconds="${n}" aria-pressed="${report.options.seconds===n}">${n} sec</button>`).join('');
 const bufferControls=B.BUFFERS.map(n=>`<button class="intent-tab ${report.options.buffer===n?'active':''}" data-action="response-buffer" data-buffer="${n}" aria-pressed="${report.options.buffer===n}">${n?'Keep '+n+' HP':'Any HP above 0'}</button>`).join('');
 const health=n=>n>0?'+'+fmt(n)+' HP':n<0?'−'+fmt(-n)+' HP':'0 HP';
 const cards=report.variants.map((row,i)=>{
  const which=i?'test':'base';
  const good=row.meetsBuffer;
  const explanation=!row.passesSurvival?'This build falls during the modeled opening; no follow-up is counted.':!good?'It survives, but is below your chosen safety buffer. The buffer is a planning filter, not a game restriction.':selectedMode==='autos'?`Estimated ${row.plannedHits} discrete basic attacks in ${report.options.seconds} seconds, assuming uninterrupted uptime.`:'One isolated modeled ability hit, with no cast timing or extra autos added.';
  return `<article class="response-card ${good?'ready':'not-ready'}"><div class="response-card-title"><small>${i?'ALTERNATIVE':'CURRENT'} · ${safe(row.itemName)}</small><span class="${good?'positive':'danger'}">${safe(row.status)}</span></div><div class="response-card-stat"><strong>${good?'≈'+fmt(row.damage):'—'}</strong><span>${good?'modeled response damage':'no response counted'}</span></div><div class="response-meta"><span>After opening: <b class="${row.dead?'danger':'positive'}">${health(row.incomingHp)}</b></span><span>Scheduled hits: <b>${good?row.events.length:0}</b></span></div><p>${safe(explanation)}</p></article>`;
 }).join('');
 const side=responseSide==='base'?'current':'alternative';
 let inspected=report[side];
 if(!inspected.meetsBuffer){inspected=report.current.meetsBuffer?report.current:report.alternative;}
 const any=inspected.meetsBuffer;
 const displaySide=inspected===report.current?'base':'test';
 const active=any?inspected.events[Math.min(responseHitIndex,inspected.events.length-1)]:null;
 const sideSwitch=report.current.meetsBuffer&&report.alternative.meetsBuffer?`<div class="intent-options response-controls" role="group" aria-label="Inspect item reply"><button class="intent-tab ${displaySide==='base'?'active':''}" data-action="response-side" data-side="base" aria-pressed="${displaySide==='base'}">${safe(report.current.itemName)}</button><button class="intent-tab ${displaySide==='test'?'active':''}" data-action="response-side" data-side="test" aria-pressed="${displaySide==='test'}">${safe(report.alternative.itemName)}</button></div>`:'';
 const tabs=any?inspected.events.map((event,i)=>`<button class="response-event ${active===event?'selected':''}" data-action="response-event" data-side="${displaySide}" data-index="${i}" aria-pressed="${active===event}">${report.options.mode==='autos'?'Hit '+(i+1):safe(event.id)}</button>`).join(''):'';
 const parts=active?active.rawComponents.map(part=>`<tr><td>${safe(part.label)} <small>${safe(part.type)} damage</small></td><td>${fmt(part.damage)}</td></tr>`).join(''):'';
 const inspection=any?`<h3>Inspect ${safe(inspected.itemName)}'s reply</h3><p class="disc-caveat">${selectedMode==='autos'?`Click a modeled attack event to inspect each damage component. Scheduled time starts after the incoming burst, not from the beginning of the fight.`:'This is one independent ability hit; it is not added to the basic-attack sample.'}</p>${sideSwitch}<div class="response-events" aria-label="Modeled reply events">${tabs}</div><div class="evidence-card"><div class="evidence-eyebrow">${safe(active.label)} ${active.seconds===null?'· timing excluded':'· about '+active.seconds.toFixed(2)+'s after the burst'}</div><div class="disc-table-wrap"><table class="disc-table"><thead><tr><th>Damage component</th><th>After resistance</th></tr></thead><tbody>${parts}</tbody></table></div></div>`:'<p class="disc-caveat">No build meets the chosen survival rule. Lower the HP buffer, reduce the threat, or try a different item to reveal a response sequence.</p>';
 const modeNote=selectedMode==='autos'?'These are separate auto events based on estimated attack rate, not the previous continuous four-second damage approximation. The first attack is scheduled one estimated attack interval after the opening.':'Only the selected isolated ability hit is counted. No autos or other abilities are combined with it.';
 const body=`<p class="disc-lead">${safe(report.interpretation)}</p><p class="disc-caveat">First survive ${safe(report.opponent)}'s selected opening. Then compare your <strong>opportunity</strong> to deal damage back. Surviving never guarantees you can actually act.</p>
 <h3>What is your response?</h3><div class="intent-options response-controls" role="group" aria-label="Reply action">${controls}</div>
 ${selectedMode==='autos'?`<h3>How long could you attack?</h3><div class="intent-options response-controls" role="group" aria-label="Uninterrupted attack window">${timeControls}</div>`:''}
 <h3>Your safety preference</h3><div class="intent-options response-controls" role="group" aria-label="Minimum HP after opening">${bufferControls}</div>
 <div class="response-card-grid">${cards}</div>
 ${inspection}<p class="disc-caveat">${safe(modeNote)} ${safe(report.caveat)}</p>
 <div class="disc-buttons"><button class="button-primary" data-action="view-decision">← Back to item explanation</button><button class="button-secondary" data-action="view-tradeoffs">Compare other items</button></div>`;
 popup('Survive, then respond',body,'Focused patch '+E.PATCH+' · conditional response, not a duel or kill prediction');
}
function viewThreat(){if(!E.getSupport(s).ready)return showModelCoverage();
 const map=E.exploreThreatAP(s);const n={bothSurvive:'Both survive',onlyTest:'Only alternative survives',onlyBase:'Only current survives',bothFall:'Both fall'};
 const bandText=map.bands.map(b=>`${fmt(b.from)}–${fmt(b.to)} AP: ${n[b.kind]}`).join(' · ');
 const totalPoints=Math.floor(map.maxAP/map.step)+1;
 const bars=map.bands.map(b=>{
  const count=Math.round((b.to-b.from)/map.step)+1;
  const mid=Math.round((b.from+b.to)/2);
  const label=`${n[b.kind]} near ${fmt(b.from)} to ${fmt(b.to)} AP. Test ${fmt(mid)} AP.`;
  return `<button type="button" class="disc-band zone-${b.kind}" style="width:${(count/totalPoints*100).toFixed(4)}%" data-action="ap-sample" data-ap="${mid}" title="${safe(label)}" aria-label="${safe(label)}"></button>`;
 }).join('');
 const flip=map.onlyTest.length?map.onlyTest:map.onlyBase;
 const first=flip[0],flipLabel=map.onlyTest.length?'alternative':'current';
 const intro=map.onlyTest.length?`There are AP ranges where <strong>${safe(E.ITEMS[s.test].name)}</strong> survives but ${safe(E.ITEMS[s.base].name)} falls.`:map.onlyBase.length?`There are AP ranges where <strong>${safe(E.ITEMS[s.base].name)}</strong> survives but ${safe(E.ITEMS[s.test].name)} falls.`:'No item-only survival flip was found in the sampled AP range.';
 const legend=Object.keys(n).map(k=>`<span><i class="zone-${k}"></i>${n[k]}</span>`).join('');
 const body=`<p class="disc-lead">${intro}</p><p class="disc-caveat">Same level, starting HP, selected spells and item mechanics. Only ${E.encounter(s).name}’s AP changes.</p>
 <div class="disc-ruler"><span>0 AP</span><span>${fmt(map.maxAP)} AP</span></div>
 <div class="disc-track" role="group" aria-label="Survival outcomes across ${E.encounter(s).name} AP">${bars}<div class="disc-pin" style="left:${(E.clamp(s.ap,0,map.maxAP)/map.maxAP*100).toFixed(2)}%" aria-hidden="true"></div></div>
 <div class="disc-now">CURRENT: ${fmt(s.ap)} AP · ${n[map.now].toUpperCase()}</div>
 <div class="disc-legend">${legend}</div>
 <h3>Survival windows</h3><div class="disc-range-list">${map.bands.map(b=>`<button data-action="ap-sample" data-ap="${Math.round((b.from+b.to)/2)}"><i class="zone-${b.kind}"></i><span>${fmt(b.from)}–${fmt(b.to)} AP</span><strong>${n[b.kind]}</strong><em>Test →</em></button>`).join('')}</div>
 <div class="disc-buttons">${first?`<button class="button-primary" data-action="ap-sample" data-ap="${Math.round((first.from+first.to)/2)}">Try a ${flipLabel}-only survival window →</button>`:''}<button class="button-secondary" data-action="view-decision">Why these items behave differently</button></div>
 <p class="disc-caveat">Sampled every ${map.step} AP, so boundaries are approximate, not exact thresholds. A click chooses that range’s midpoint. Multiple separated bands may occur because Lifeline shielding is conditional. This is not a win probability.</p>`;
 popup('The Threat Window',body,'Only the focused model is sampled · not a full matchup forecast');
}

function whyBreakpoint(){if(!E.getSupport(s).ready)return showModelCoverage();const a=result;const kind=a.bpKind||'mr',bp=a.bpView||a.bp,L=KIND_LABEL[kind];
 const message=bp.needed===0?`This build already survives the configured sequence. No extra ${L} is required.`:(bp.needed===null||bp.reachable===false)?`Even large additional ${L} cannot make this starting HP survive the modeled sequence. Try a shield, health, or a missed ability.`:`I repeatedly simulate ${E.encounter(s).name}'s selected sequence with extra flat ${L}, keeping every shield, penetration and missing-health effect. The smallest whole number that leaves you above 0 HP is +${fmt(bp.needed)} ${L}. ${kind==='armor'?'This threat deals mostly physical damage, so armor is the stat that matters.':kind==='hp'?'Most of this damage is true damage, so only health (or shields) helps.':''} This is not an item recommendation by itself.`;
 const power=adThreat()?'bonus AD':'AP';
 $('modalRoot').hidden=false;$('modalRoot').innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="bpTitle"><div class="modal-head"><h2 id="bpTitle">The breakpoint, explained</h2><button data-action="close-modal" aria-label="Close">✕</button></div><div style="padding:24px;color:#c5d0df;font-size:13px;line-height:1.8">${safe(message)}<br><br>All numbers update with your level, ${safe(E.encounter(s).name)}'s ${power}, items and penetration, starting HP, landed spells and your item choice. <strong>Only this exact scenario is modeled.</strong><div class="disc-buttons"><button class="button-primary" data-action="view-threat">Explore ${power} threat window →</button><button class="button-secondary" data-action="view-decision">Compare what changed</button></div></div><div class="modal-bottom">Open Method for the complete assumptions and source ledger.</div></div>`;}
function handleAction(b){const action=b.dataset.action;
 if(action==='nav')return navigate(b.dataset.view);
 if(action==='role-quests'){viewRoleQuests();return}
 if(action==='inventory'){viewInventory();return}
 if(action==='swap-slot'){const n=Number(b.dataset.slot);if(n>=0&&n<6&&!I.isBoot(s.build[n])&&!midReserved(n)){s.swapSlot=n;update();viewInventory();}return}
 if(action==='enemy-items'){viewEnemyItems();return}
 if(action==='patch-notes'){viewPatchNotes();return}
 if(action==='wn-ok'){markWhatsNew();closeModal();return}
 if(action==='wn-more'){markWhatsNew();viewPatchNotes();return}
 if(action==='quick-add'){const id=b.dataset.item,side=$('quickAddInput')?.dataset.side;
  if(side==='enemy'){const cur=E.enemyItems(s);const i=cur.indexOf('none');if(i<0){toast('All 6 slots are full. Empty one first.');return}cur[i]=id;s.enemyItems=cur;update();viewEnemyItems();}
  else{const slot=quickAddSlot();if(slot<0){toast('All 6 slots are full. Empty one first.');return}const why=buildProblem(slot,id);if(why){toast(why+'.');return}s.build[slot]=id;update();viewInventory();}
  toast(E.ITEMS[id].name+' added.');setTimeout(()=>$('quickAddInput')?.focus(),30);return}
 if(action==='next-items'){viewNextItems();return}
 if(action==='next-items-add'){for(const st of window.__nextSteps||[])if(s.build[st.slot]==='none'&&!buildProblem(st.slot,st.id))s.build[st.slot]=st.id;closeModal();update();toast('Added to your build.');return}
 if(action==='enemy-typical'){fillTypicalEnemy();update();viewEnemyItems();return}
 if(action==='enemy-items-clear'){s.enemyItems=[];update();viewEnemyItems();return}
 if(action==='share-image'){shareImage();return}
 if(action==='favs'){viewFavs();return}
 if(action==='draft-role'){const d=loadDraft();d.role=b.dataset.role;saveDraft(d);draftResult=null;draftView();return}
 if(action==='draft-run'){runDraft();return}
 if(action==='draft-team'){runTeam();return}
 if(action==='draft-bans'){runBans();return}
 if(action==='quick-role'){const q=loadJson('lbl:quick',{role:'mid',foe:''});q.role=b.dataset.role;saveJson('lbl:quick',q);quickResult=null;draftView();return}
 if(action==='quick-run'){runQuick();return}
 if(action==='champ-open'){saveJson('lbl:champTab',{tab:'look'});const c=loadJson('lbl:champ',{id:'',role:''});c.id=b.dataset.id;c.role=b.dataset.role||'';saveJson('lbl:champ',c);navigate('champions');return}
 if(action==='champ-role'){saveJson('lbl:champ',{id:b.dataset.id,role:b.dataset.role});champBody(b.dataset.id,b.dataset.role);return}
 if(action==='champ-vs'){const sel=document.querySelector('select[data-champ="vs"]');if(sel)sel.value=b.dataset.foe;champVs(b.dataset.id,b.dataset.foe,b.dataset.role);const v=$('champVs');if(v)v.scrollIntoView({behavior:'smooth',block:'start'});return}
 if(action==='champ-pool'){const p=loadPool();if(!p[b.dataset.role].includes(b.dataset.id))p[b.dataset.role].push(b.dataset.id);saveJson('lbl:pool',p);toast('Added to your '+POOL_ROLES[b.dataset.role]+' pool.');return}
 if(action==='champ-lab'||action==='smart-lab'){const L=smartState.last;const me=action==='champ-lab'?b.dataset.id:L&&L.me,foe=action==='champ-lab'?b.dataset.foe:L&&L.foe,role=action==='champ-lab'?b.dataset.role:L&&L.role;if(!me||!foe)return;
  s.playerRole=role;s.enemyRole=role;handleAction({dataset:{action:'pick-opponent',opponent:foe}});handleAction({dataset:{action:'pick-player',player:me}});
  // The lab gets the exact setup the card was worked out with (items, levels, ranks, runes, health), so its numbers match the card.
  if(action==='smart-lab'&&L&&L.st){let keep=null;try{keep=JSON.parse(JSON.stringify(L.st));}catch(e){keep=null;}if(keep)Object.assign(s,keep);s.autoSig=[me,foe,simplePrefs().minute,role].join('|');
   applyMode('full');}
  update();navigate('lab');return}
 if(action==='smart-enemyteam'){const ids=String(b.dataset.team||'').split(',').filter(id=>E.ROSTER[id]).slice(0,5);if(!ids.length)return;const DR=window.LabDraft,d=loadEnemy();
  d.enemies=DR&&DR.assignPositions?DR.assignPositions(ids,[]):[...ids,'','','',''].slice(0,5);d.live=null;saveJson('lbl:enemyTeam',d);enemyResult=null;
  try{localStorage.setItem('lbl:draftMode','enemy');}catch{}navigate('draft');runEnemy();return}
 if(action==='smart-quick'){saveJson('lbl:quick',{role:b.dataset.role,foe:b.dataset.foe});try{localStorage.setItem('lbl:draftMode','quick');}catch{}navigate('draft');runQuick();return}
 if(action==='smart-fix'){const inp=$(b.dataset.box+'Input');if(inp){const C=E.ROSTER_LIST.find(c=>c.id===b.dataset.id);inp.value=inp.value.replace(new RegExp(b.dataset.word.replace(/[^a-z0-9]/gi,''),'i'),C.name);smartRun(b.dataset.box,inp.value);}return}
 if(action==='pool-remove'){const p=loadPool();p[b.dataset.role]=p[b.dataset.role].filter(x=>x!==b.dataset.id);saveJson('lbl:pool',p);draftResult=null;draftView();const d=document.querySelector('.draft-pool');if(d)d.open=true;return}
 if(action==='spk-role'){const m=loadJson('lbl:spikes',{id:'',role:'mid'});m.role=b.dataset.role;saveJson('lbl:spikes',m);spikeResult=null;draftView();return}
 if(action==='spk-run'){const m=loadJson('lbl:spikes',{id:'',role:'mid'});const box=$('draftResults');if(box)box.innerHTML='<p class="disc-lead">Running duels through the game…</p>';setTimeout(()=>{try{spikeResult=window.LabDraft.powerSpikes(m.id,m.role);}catch(e){spikeResult=null;}if($('draftResults'))$('draftResults').innerHTML=spikesHtml(spikeResult);},30);return}
 if(action==='champ-tab'){saveJson('lbl:champTab',{tab:b.dataset.tab});champView();if(window.LabTour&&window.LabTour.maybeAutoStartPage)window.LabTour.maybeAutoStartPage();return}
 if(action==='tier-role'){saveJson('lbl:tier',{role:b.dataset.role});document.querySelectorAll('.tier-roles .draft-role').forEach(x=>x.classList.toggle('active',x.dataset.role===b.dataset.role));runTier(b.dataset.role);return}
 if(action==='vs-share'){const link=vsLink(b.dataset.me,b.dataset.foe,b.dataset.role);const slot=b.closest('.disc-buttons')&&b.closest('.disc-buttons').nextElementSibling;
  if(slot&&slot.classList.contains('share-slot'))slot.innerHTML=`<div class="share-row"><input readonly aria-label="Comparison link" value="${safe(link)}" onclick="this.select()"><button class="button-secondary" data-action="vs-copy">Copy</button></div>${location.protocol==='file:'?'<p class="small-note">You opened a saved copy of the site, so this link only works on this computer.</p>':''}`;
  copyText(link,'Comparison link copied.');return}
 if(action==='live-find'){liveFind();return}
 if(action==='live-forget'){liveForget();return}
 if(action==='games-find'){gamesFind();return}
 if(action==='lane-compare'){openVs({me:b.dataset.me,foe:b.dataset.foe,role:b.dataset.role});return}
 if(action==='vs-copy'){const i=b.parentElement.querySelector('input');if(i)copyText(i.value,'Comparison link copied.');return}
 if(action==='shop-role'){const d=loadShop();d.role=b.dataset.role;saveJson('lbl:shop',d);shopResult=null;draftView();return}
 if(action==='shop-run'){runShop();return}
 if(action==='shop-remove'){const d=loadShop();d.have.splice(Number(b.dataset.i),1);saveJson('lbl:shop',d);shopResult=null;draftView();return}
 if(action==='shop-bought'){shopBought();return}
 if(action==='enemy-run'){runEnemy();return}
 if(action==='team-share'){teamShare();return}
 if(action==='team-me'){const d=loadEnemy();if(d.live){d.live.youIdx=Number(b.dataset.i);saveJson('lbl:enemyTeam',d);runEnemy();}return}
 if(action==='enemy-draft'){const e=loadEnemy(),d=loadDraft();d.enemies=e.enemies.slice();if(d.lane&&!d.enemies.includes(d.lane))d.lane='';saveDraft(d);draftResult=null;try{localStorage.setItem('lbl:draftMode','draft');}catch{}draftView();return}
 if(action==='smart-hist'){const inp=$(b.dataset.box+'Input');if(inp){inp.value=b.dataset.q;smartRun(b.dataset.box,b.dataset.q,true);}return}
 if(action==='smart-hist-clear'){try{localStorage.removeItem(HIST_KEY);}catch{}const o=$(b.dataset.box+'Out');if(o)o.innerHTML='';return}
 if(action==='draft-mode'){try{localStorage.setItem('lbl:draftMode',b.dataset.mode);}catch{}draftView();return}
 if(action==='mu-role'){const m=loadJson('lbl:matchup',{a:'',b:'',role:'top'});m.role=b.dataset.role;saveJson('lbl:matchup',m);muResult=null;draftView();return}
 if(action==='mu-run'){const m=loadJson('lbl:matchup',{a:'',b:'',role:'top'});const box=$('draftResults');if(box)box.innerHTML='<p class="disc-lead">Running the duels…</p>';setTimeout(()=>{try{muResult=window.LabDraft.matchup(m.a,m.b,m.role);}catch(e){muResult=null;}if($('draftResults'))$('draftResults').innerHTML=matchupHtml(muResult);},30);return}
 if(action==='mu-open'){const m=loadJson('lbl:matchup',{a:'',b:'',role:'top'});s.playerRole=m.role;s.enemyRole=m.role;handleAction({dataset:{action:'pick-opponent',opponent:m.b}});handleAction({dataset:{action:'pick-player',player:m.a}});navigate('lab');return}
 if(action==='duo-run'){const d=loadJson('lbl:duo',{you:['',''],foe:['',''],minute:10});const box=$('draftResults');if(box)box.innerHTML='<p class="disc-lead">Running four duels…</p>';setTimeout(()=>{try{duoResult=window.LabDraft.botDuo({you:d.you,foe:d.foe,minute:Number(d.minute)||10});}catch(e){duoResult={ready:false,reason:'The 2v2 could not be run for these four.'};}if($('draftResults'))$('draftResults').innerHTML=duoHtml(duoResult);},30);return}
 if(action==='draft-clear'){saveDraft({});draftResult=null;draftView();return}
 if(action==='draft-open'){const d=loadDraft(),r=draftResult;const lane=r&&r.lane;s.playerRole=d.role;if(lane){s.enemyRole=d.role;handleAction({dataset:{action:'pick-opponent',opponent:lane}});}handleAction({dataset:{action:'pick-player',player:b.dataset.id}});navigate('lab');if(lane)toast('Opened '+E.player(s).name+' vs '+E.encounter(s).name+'. Use Duel or Fill in a typical build to go deeper.');return}
 if(action==='fav-save'){saveFav();if($('modalRoot')&&!$('modalRoot').hidden&&document.querySelector('.fav-list'))viewFavs();return}
 if(action==='fav-open'){const f=loadFavs()[Number(b.dataset.fav)];if(f&&openShared(f.code)){closeModal();toast('Opened '+f.name+'.');}return}
 if(action==='fav-remove'){const list=loadFavs();list.splice(Number(b.dataset.fav),1);storeFavs(list);renderFavCount();viewFavs();return}
 if(action==='toggle-mode'){const m=document.body.classList.contains('simple')?'full':'simple';try{localStorage.setItem('lbl:mode',m);}catch{}applyMode(m);if(m==='simple')renderSimple();else update();window.scrollTo({top:0});return}
 if(action==='focus'){document.body.classList.toggle('focus');$('focusBtn').innerHTML=document.body.classList.contains('focus')?'Expand view <span>↗</span>':'Focus view <span>↗</span>';return}
 if(action==='tab'){s.tab=b.dataset.tab;return update()}
 if(action==='spell'){const k=b.dataset.spell;if(!(E.encounter(s).slots||[]).includes(k))return;s[k]=!s[k];s.activeEvent=E.encounter(s).spellKeys[k];return update()}
 if(action==='reset'){s={...FRESH,sharedItems:I.EMPTY(),enemyGear:[],enemyItems:[],modelOptions:{}};update();toast('Cleared: level 1, base stats, no items.');return}
 if(action==='event'){s.activeEvent=b.dataset.event;if(result)makeTimeline();return}
 if(action==='choose'){showModal(b.dataset.target);return}
 if(action==='test-item'){s.test=b.dataset.item;update();return}
 if(action==='pick-item'){const why=itemProblem(b.dataset.item);if(why){toast(why+'.');return}s[modalTarget]=b.dataset.item;if(modalTarget==='base')s.build[s.swapSlot]=b.dataset.item;closeModal();update();return}
 if(action==='close-modal'){closeModal();return}
 if(action==='save'){saveExperiment();return}
 if(action==='copy-link'){copyText($('shareLink').textContent,'Experiment link copied.');return}
 if(action==='openBreakpoint'){whyBreakpoint();return}
 if(action==='view-threat'){viewThreat();return}
 if(action==='view-decision'){viewDecision();return}
 if(action==='view-offense'){viewOffense();return}
 if(action==='duel'){viewDuel();return}
 if(action==='toggle-ideas'){const open=$('ideasBox').hidden;try{localStorage.setItem('lbl:ideas',open?'1':'0')}catch{}syncIdeas();if(open)update();return}
 if(action==='view-tradeoffs'){viewTradeoffs();return}
 if(action==='view-reliability'){viewReliability();return}
 if(action==='view-response'){viewResponse();return}
 if(action==='response-mode'){responseMode=B.modeValue(b.dataset.mode);responseHitIndex=0;viewResponse();return}
 if(action==='response-seconds'){responseSeconds=B.windowValue(b.dataset.seconds);responseHitIndex=0;viewResponse();return}
 if(action==='response-buffer'){responseBuffer=B.bufferValue(b.dataset.buffer);responseHitIndex=0;viewResponse();return}
 if(action==='response-side'){responseSide=b.dataset.side==='base'?'base':'test';responseHitIndex=0;viewResponse();return}
 if(action==='response-event'){responseSide=b.dataset.side==='base'?'base':'test';responseHitIndex=Math.max(0,Math.min(39,Number(b.dataset.index)||0));viewResponse();return}
 if(action==='reliability-apply'){s.shieldState=S.shieldState(b.dataset.mode);closeModal();update();toast('Conditional shields now '+(s.shieldState==='prepared'?'prepared':'unavailable')+' in the experiment.');return}
 if(action==='tradeoff-margin'){tradeoffMargin=T.marginValue(b.dataset.margin);viewTradeoffs();return}
 if(action==='tradeoff-test'){if(!T.inspect(s,tradeoffMargin).rows.some(x=>x.id===b.dataset.item))return;s.test=b.dataset.item;closeModal();update();toast('Comparing '+E.ITEMS[s.test].name+' under the same fight conditions.');return}
 if(action==='offense-health'){s.enemyHpPct=E.clamp(Number(b.dataset.pct),1,100);persist();viewOffense();return}
 if(action==='try-miss-spell'){const key=String(b.dataset.spell||'');const enemy=E.encounter(s);const slot=(enemy.slots||[]).find(x=>x===key||x===key.toLowerCase()||enemy.spellKeys[x]===key.toUpperCase());if(slot){s[slot]=false;s.activeEvent=enemy.spellKeys[slot];closeModal();update();toast('Testing the same fight with '+enemy.name+' '+enemy.spellKeys[slot]+' missing.');}return}
 if(action==='ap-sample'){s[powerKey()]=E.apValue(b.dataset.ap,s[powerKey()]);closeModal();update();return}
 if(action==='pick-opponent'){
  if(!E.ROSTER[b.dataset.opponent])return;
  s.opponent=b.dataset.opponent;s.opponentPicked=true;
  const nm=A.get(s.opponent);
  if(nm){Object.assign(s,autoRanks());for(const sl of nm.slots)s[sl]=sl!=='pSpell'||!!nm.pDefault;s.modelOptions={};s.enemyGear=[];s.enemyItems=[];s.zhonyaAt='none';s.locketAt='none';s.garenW='none';s.defUse={};if(s.runes){s.runes={...s.runes,aftershockAt:'none',stopwatchAt:'none'};}s.summoners={};if(s.consumables)s.consumables={elixirIron:s.consumables.elixirIron||'none'};
   if(nm.scales[0]==='bonusAd'&&!s.enemyBonusAd&&s.ap!==0)s.enemyBonusAd=nm.defaultBonusAd||100;if(nm.scales[0]==='ap'&&s.ap===E.DEFAULT.ap&&nm.defaultAp)s.ap=nm.defaultAp;
   if(!(nm.slots||[]).some(sl=>s.meditate===nm.spellKeys[sl]))s.meditate='none';}
  s.activeEvent='R';closeModal();update();toast(s.playerPicked===false?'Enemy: '+E.encounter(s).name+'. Now choose your champion.':'Now testing '+E.player(s).name+' vs '+E.encounter(s).name+'.');return;
 }
 if(action==='pick-start'){if(b.dataset.side==='player')choosePlayer();else chooseOpponent();return}
 if(action==='pick-player'){
  if(!E.ROSTER[b.dataset.player])return;
  s.player=b.dataset.player;s.playerPicked=true;s.meditate='none';s.defUse={};
  closeModal();update();toast(s.opponentPicked===false?'You: '+E.player(s).name+'. Now choose the enemy.':'Now playing '+E.player(s).name+'.');return;
 }
 if(action==='share'){shareExperiment();return}
 if(action==='tour'){closeModal();if(window.LabTour)window.LabTour.start();return}
 if(action==='feedback'){viewFeedback();return}
 if(action==='feedback-copy'||action==='feedback-github'){const text=feedbackText();if(!$('feedbackText').value.trim()){toast('Write a few words first.');return}
  if(action==='feedback-copy'){const done=()=>toast('Copied. Paste it in your chat with the site owner.');
   if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(done,()=>{fallbackCopy(text);done();});else{fallbackCopy(text);done();}return}
  const title='Feedback: '+$('feedbackText').value.trim().split('\n')[0].slice(0,70);
  window.open(FEEDBACK_URL+'?title='+encodeURIComponent(title)+'&body='+encodeURIComponent(text),'_blank','noopener');return}
 if(action==='load-note'){let n=getNotes().find(x=>x.id===b.dataset.id);if(n){adopt(n.state||{});update();navigate('lab');toast('Loaded saved experiment.')}return}
 if(action==='delete-note'){const notes=getNotes().filter(x=>x.id!==b.dataset.id);localStorage.setItem('lbl:notes',JSON.stringify(notes));noteView();toast('Removed from notebook.');return}
}
function copyText(v,success){if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(v).then(()=>toast(success)).catch(()=>fallbackCopy(v));}else fallbackCopy(v)}
const FEEDBACK_URL='https://github.com/FluffyNote/lbl-29pva4mq0w/issues/new';
function fallbackCopy(text){const t=document.createElement('textarea');t.value=text;t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();try{document.execCommand('copy')}catch{}t.remove();}
function feedbackText(){
 const msg=($('feedbackText')?.value||'').trim();if(!$('feedbackSetup')?.checked)return msg;
 const PN=window.LabPatchNotes,names=ids=>ids.filter(x=>x&&x!=='none').map(x=>I.isBoot(x)?Q.BOOTS[I.bootId(x)].name:(E.ITEMS[x]?.name||x)).join(', ')||'none';
 const picked=s.playerPicked!==false&&s.opponentPicked!==false;
 const setup=picked?[`${E.player(s).name} (level ${s.level}) vs ${E.encounter(s).name} (level ${E.enemyLevel?E.enemyLevel(s):s.veigarLevel})`,`My build: ${names(s.build||[])}`,`Comparing slot ${s.swapSlot+1}: ${E.ITEMS[s.base]?.name||'empty'} vs ${E.ITEMS[s.test]?.name||'no item'}`,`Enemy items: ${names(E.enemyItems(s))}`,`Open this setup: ${location.href.split('#')[0]}#experiment=${encodeState(modelState())}`]:['No champions picked yet.'];
 return `${msg}\n\n---\nSite version ${PN?PN.current:'?'} · League patch ${E.PATCH} · ${innerWidth<=700?'phone':'computer'}\n${setup.join('\n')}`;
}
function viewFeedback(){
 const body=`<p class="disc-lead">Found a bug, a wrong number, or have an idea? Write it here.</p>
 <textarea id="feedbackText" class="feedback-text" rows="6" maxlength="2000" placeholder="What happened, or what would make the site better?"></textarea>
 <label class="feedback-check"><input type="checkbox" id="feedbackSetup" checked> Include my current setup (champions, levels and items), so the problem can be reproduced</label>
 <div class="disc-buttons"><button class="button-primary" data-action="feedback-copy">Copy to send in chat</button><button class="button-secondary" data-action="feedback-github">Post it on GitHub</button></div>
 <p class="disc-caveat">“Copy” puts your message on the clipboard, so you can paste it to the site owner in your usual chat. “Post it on GitHub” opens a public form and needs a GitHub account. Nothing is sent until you do one of these.</p>`;
 popup('Send feedback',body,'League Build Lab '+(window.LabPatchNotes?window.LabPatchNotes.current:''));
 setTimeout(()=>$('feedbackText')?.focus(),50);
}
// Favorite matchups: saved on this device only (browser storage), each with its full setup.
const FAV_KEY='lbl:favs',FAV_MAX=30;
function loadFavs(){try{const v=JSON.parse(localStorage.getItem(FAV_KEY)||'[]');return Array.isArray(v)?v.filter(f=>f&&typeof f.code==='string'&&typeof f.name==='string'):[];}catch{return [];}}
function storeFavs(list){try{localStorage.setItem(FAV_KEY,JSON.stringify(list.slice(0,FAV_MAX)));return true;}catch{return false;}}
function favKey(){return E.player(s).id+'|'+E.encounter(s).id;}
function saveFav(){if(!s.playerPicked||!s.opponentPicked){toast('Pick both champions first.');return;}
 const items=(s.build||[]).filter(x=>x&&x!=='none').length,foeItems=E.enemyItems(s).filter(x=>x!=='none').length;
 const fav={key:favKey(),name:`${E.player(s).name} vs ${E.encounter(s).name}`,sub:`Level ${s.level} vs ${E.enemyLevel(s)} · your items ${items} · theirs ${foeItems}`,code:encodeState(modelState()),at:Date.now()};
 const list=loadFavs().filter(f=>f.key!==fav.key);list.unshift(fav);
 if(storeFavs(list)){toast(`Saved ${fav.name} to your favorites.`);renderFavCount();}else toast('Could not save here: this browser blocks storage.');}
function renderFavCount(){const b=$('favBtn');if(b){const n=loadFavs().length;b.querySelector('span').textContent=n?String(n):'';}}
function viewFavs(){const list=loadFavs();
 const rows=list.map((f,i)=>`<div class="fav-row"><button class="fav-open" data-action="fav-open" data-fav="${i}"><strong>${safe(f.name)}</strong><small>${safe(f.sub||'')}</small></button><button class="fav-remove" data-action="fav-remove" data-fav="${i}" aria-label="Remove ${safe(f.name)}">✕</button></div>`).join('');
 const can=s.playerPicked&&s.opponentPicked;
 popup('Favorite matchups',`<p class="disc-lead">Your saved matchups, with levels, items, runes and spells. Saved on this device only.</p>
 ${can?`<div class="disc-buttons"><button class="button-primary" data-action="fav-save">Save ${safe(E.player(s).name)} vs ${safe(E.encounter(s).name)}</button></div>`:''}
 <div class="fav-list">${rows||'<p class="disc-caveat">No favorites yet. Pick two champions and press Save.</p>'}</div>
 <p class="disc-caveat">Saving the same two champions again replaces the old one. Up to ${FAV_MAX} matchups.</p>`,'Favorites');}
function openShared(code){const data=decodeState(code);if(!data||typeof data!=='object')return false;adopt(data);s.autoSig=autoSigNow();update();navigate('lab');return true;}
function shareExperiment(){
 const link=location.href.split('#')[0]+'#experiment='+encodeState(modelState());
 const local=location.protocol==='file:';
 $('modalRoot').hidden=false;
 $('modalRoot').innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="shareTitle"><div class="modal-head"><div><div class="section-label">TAKE THE EXPERIMENT WITH YOU</div><h2 id="shareTitle">Share this discovery</h2></div><button data-action="close-modal" aria-label="Close">✕</button></div><div style="padding:22px 24px;color:#afbdcf;font-size:12px;line-height:1.8"><p style="margin-top:0">This link opens the site with your exact setup: champions, levels, abilities, health and items.</p><button class="button-primary" data-action="copy-link" style="width:100%;margin:7px 0 14px">↗ Copy link</button>${local?'<div class="small-note">You opened a saved copy of the site, so this link only works on this computer. Open the website to share with friends.</div>':''}<input class="share-link" readonly aria-label="Experiment link" onclick="this.select()" value="${safe(link)}"><div style="display:none" id="shareLink">${safe(link)}</div></div></div>`;
}
function fallbackCopy(text){let t=document.createElement('textarea');t.value=text;t.style.position='fixed';t.style.top='-10000px';document.body.append(t);t.select();let ok=false;try{ok=document.execCommand('copy')}catch{}t.remove();toast(ok?'Copied.':'Copy is blocked here: select the link in the box and copy it yourself.');}
function wire(){
 document.addEventListener('input',e=>{if(e.target&&e.target.dataset&&e.target.dataset.shop==='gold'){const d=loadShop();d.gold=Math.max(0,Math.min(20000,Math.floor(Number(e.target.value)||0)));saveJson('lbl:shop',d);}if(e.target&&e.target.id==='quickAddInput')renderQuickAdd();if(e.target&&e.target.dataset&&e.target.dataset.smart){smartInput(e.target);acRender(e.target);}});
 document.addEventListener('keydown',e=>{const el=e.target;if(!el||!el.dataset||!el.dataset.smart)return;const id=el.dataset.smart,st=acState[id];
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(!st||!st.list.length){acRender(el);}if(acMove(id,e.key==='ArrowDown'?1:-1))e.preventDefault();return;}
  if(e.key==='Escape'){if($(id+'Ac')&&!$(id+'Ac').hidden){e.preventDefault();e.stopPropagation();acClose(id);}return;}
  if(e.key==='Tab'&&st&&st.active>=0&&!$(id+'Ac').hidden){e.preventDefault();acPick(id,st.active);return;}
  if(e.key==='Enter'){e.preventDefault();if(st&&st.active>=0&&!$(id+'Ac').hidden){acPick(id,st.active);return;}acClose(id);clearTimeout(smartTimer);smartRun(id,el.value,true);}});
 document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.dataset&&e.target.dataset.live==='id'){e.preventDefault();liveFind();}});
 // Tap or click a suggestion (pointerdown keeps the keyboard open on phones).
 document.addEventListener('pointerdown',e=>{const li=e.target.closest&&e.target.closest('[data-ac]');if(li){e.preventDefault();acPick(li.dataset.ac,Number(li.dataset.i));}});
 document.addEventListener('focusout',e=>{const el=e.target;if(el&&el.dataset&&el.dataset.smart)setTimeout(()=>{if(document.activeElement!==el)acClose(el.dataset.smart);},150);});
 document.addEventListener('focusin',e=>{const el=e.target;if(el&&el.dataset&&el.dataset.smart&&el.value.trim())acRender(el);});
 document.addEventListener('change',e=>{
  const el=e.target;
  if(el?.dataset?.jungle){if(el.dataset.jungle==='pet')setPet(el.value,s.jungle.pet==='none'?0:s.jungle.stage);else setPet(s.jungle.pet,Number(el.value));update();viewInventory();return;}
  if(el?.hasAttribute?.('data-skill-order')){s.skillOrder=/^[QWE]{2}$/.test(el.value)?el.value:'auto';update();if(document.querySelector('.duel-runes'))viewDuel();return;}
  if(el?.dataset?.duelRune){s.runes={...(s.runes||{}),[el.dataset.duelRune]:el.value};update();viewDuel();return;}
  if(el?.dataset?.shop){const d=loadShop(),k=el.dataset.shop;if(k==='gold'){d.gold=Math.max(0,Math.min(20000,Math.floor(Number(el.value)||0)));saveJson('lbl:shop',d);if(shopResult)runShop();return;}
   if(k==='add'){if(el.value&&d.have.length<12)d.have.push(el.value);}else{d[k]=el.value;if(k==='me')d.role='';}saveJson('lbl:shop',d);shopResult=null;draftView();return;}
  if(el?.dataset?.live){const l=loadJson('lbl:live',{id:'',region:'euw1'});l[el.dataset.live]=el.value.trim();saveJson('lbl:live',l);return;}
  if(el?.dataset?.yourteam!=null){const d=loadEnemy();d.you[Number(el.dataset.yourteam)]=el.value;saveJson('lbl:enemyTeam',d);enemyResult=null;draftView();return;}
  if(el?.dataset?.enemyteam!=null){const d=loadEnemy();d.enemies[Number(el.dataset.enemyteam)]=el.value;saveJson('lbl:enemyTeam',d);enemyResult=null;draftView();return;}
  if(el?.dataset?.quick){const q=loadJson('lbl:quick',{role:'mid',foe:''});q[el.dataset.quick]=el.value;saveJson('lbl:quick',q);quickResult=null;draftView();return;}
  if(el?.dataset?.champ==='id'){saveJson('lbl:champ',{id:el.value,role:''});champBody(el.value,'');return;}
  if(el?.dataset?.champ==='vs'){if(el.value)champVs(el.dataset.id,el.value,el.dataset.role);return;}
  if(el?.dataset?.simple){const p=simplePrefs();const k=el.dataset.simple;p[k]=k==='auto'?el.checked:k==='minute'?Number(el.value):el.value;saveJson('lbl:simple',p);s.autoSig='';update();renderSimple();return;}
  if(el&&el.dataset&&'poolAdd' in el.dataset){const p=loadPool(),r=el.dataset.poolAdd;if(el.value&&!p[r].includes(el.value))p[r].push(el.value);saveJson('lbl:pool',p);draftResult=null;draftView();const d=document.querySelector('.draft-pool');if(d)d.open=true;return;}
  if(el&&el.dataset&&'poolUse' in el.dataset){const p=loadPool();p.use=el.checked;saveJson('lbl:pool',p);draftResult=null;draftView();const d=document.querySelector('.draft-pool');if(d)d.open=true;return;}
  if(el?.dataset?.spk){const m=loadJson('lbl:spikes',{id:'',role:'mid'});m[el.dataset.spk]=el.value;saveJson('lbl:spikes',m);spikeResult=null;draftView();return;}
  if(el?.dataset?.mu){const m=loadJson('lbl:matchup',{a:'',b:'',role:'top'});m[el.dataset.mu]=el.value;saveJson('lbl:matchup',m);muResult=null;draftView();return;}
  if(el?.dataset?.duo){const d=loadJson('lbl:duo',{you:['',''],foe:['',''],minute:10});if(el.dataset.duo==='minute')d.minute=Number(el.value);else d[el.dataset.duo][Number(el.dataset.i)]=el.value;saveJson('lbl:duo',d);duoResult=null;draftView();return;}
  if(el?.dataset?.draft){const d=loadDraft(),i=Number(el.dataset.i);if(el.dataset.draft==='ally')d.allies[i]=el.value;else if(el.dataset.draft==='enemy'){d.enemies[i]=el.value;if(d.lane&&!d.enemies.includes(d.lane))d.lane='';}else d.lane=el.value;saveDraft(d);draftResult=null;draftView();return;}
  if(el?.hasAttribute?.('data-typical-minute')){typicalMinute=Number(el.value)||15;return;}
  if(el?.hasAttribute?.('data-enemy-slot')){
   const cur=E.enemyItems(s);cur[Number(el.dataset.enemySlot)]=el.value;s.enemyItems=cur;s.enemyItems=E.enemyItems(s);update();viewEnemyItems();return;
  }
  if(el?.hasAttribute?.('data-inventory-slot')){
   const slot=Number(el.dataset.inventorySlot),id=el.value;
   const why=buildProblem(slot,id);if(why){toast(why+'.');viewInventory();return;}
   s.build[slot]=id;
   update();viewInventory();return;
  }
  if(el?.hasAttribute?.('data-inventory-boot')){
   if(!I.canBotSlot(s))return;
   s.botBoot=Q.normalizeBoot(el.value);update();viewInventory();return;
  }
 });
 document.addEventListener('change',e=>{
  const el=e.target;
  if(el?.dataset?.rank){const key=el.dataset.rank+'Rank',prev=s[key];s[key]=E.clamp(el.value,0,5);if(!validRanks(s)){s[key]=prev;el.value=prev;toast('That spell rank is not possible at this level.');return;}update();return;}
  const adv=el?.dataset?.adv;if(!adv)return;
  if(adv==='enemyLevel'){if(el.value==='linked'){s.enemyLevelLinked=true;s.veigarLevel=s.level;}else{s.enemyLevelLinked=false;s.veigarLevel=E.clamp(el.value,1,20);}Object.assign(s,autoRanks());}

  else if(adv==='option'){const o=modelOptions().find(x=>x.key===el.dataset.key);if(o){const v=o.values.find(x=>String(x)===el.value);s.modelOptions={...s.modelOptions,[o.key]:v===undefined?o.default:v};}}
  else if(adv==='optnum'){const o=modelOptions().find(x=>x.key===el.dataset.key);if(o){const n=Math.max(0,Math.min(Number(o.max)||50000,Math.round(Number(el.value)||0)));s.modelOptions={...s.modelOptions,[o.key]:n};}}
  else if(adv==='zhonyaAt'||adv==='locketAt'||adv==='garenW')s[adv]=el.value;
  else if(adv==='consumables'){s.consumables={...(s.consumables||{}),[el.dataset.key]:el.value};}
  else if(adv==='summoners'){s.summoners={...(s.summoners||{}),[el.dataset.key]:el.value};}
  else if(adv==='runes'){s.runes={...(s.runes||{}),[el.dataset.key]:el.value};}
  else if(adv==='defUse'){s.defUse={...(s.defUse||{}),[el.dataset.key]:el.value};}
  else if(adv==='forceStacks')s.forceStacks=E.clamp(el.value,0,8);
  else if(adv==='inCombat')s.inCombat=!!el.checked;
  update();
 });
 document.addEventListener('change',e=>{
  const el=e.target;
  if(!el?.dataset?.questField)return;
  const side=el.dataset.questSide,field=el.dataset.questField;
  const prefix=side==='player'?'player':'enemy';
  if(field==='role'){
   const nextRole=Q.normalizeRole(el.value);
   if(nextRole!==s[prefix+'Role']){
    s[prefix+'Role']=nextRole;s[prefix+'Quest']=false;s[prefix+'Boot']='none';
    if(side==='player'){s.playerTeleportShield=false;if(nextRole!=='jungle'&&s.jungle&&s.jungle.pet!=='none')setPet('none',0);}
   }
  }
  else if(field==='quest'){
   s[prefix+'Quest']=s[prefix+'Role']!=='none'&&!!el.checked;
   if(side==='player'&&!s.playerQuest)s.playerTeleportShield=false;
  }
  else if(field==='boot'&&s[prefix+'Role']==='mid')s[prefix+'Boot']=Q.normalizeBoot(el.value);
  else if(field==='tp')s.playerTeleportShield=!!el.checked;
  const scroll=$('modalRoot').querySelector('.discovery-scroll');
  const scrollTop=scroll?scroll.scrollTop:0,activeId=el.id;
  update();viewRoleQuests();
  const newScroll=$('modalRoot').querySelector('.discovery-scroll');
  if(newScroll)newScroll.scrollTop=scrollTop;
  if($(activeId))$(activeId).focus({preventScroll:true});
 });
 const playerButton=document.querySelector('.person:not(.opponent)');
 playerButton.setAttribute('role','button');playerButton.setAttribute('tabindex','0');
 playerButton.setAttribute('aria-label','Change your champion');
 playerButton.title='Click to change your champion';playerButton.style.cursor='pointer';
 playerButton.addEventListener('click',choosePlayer);
 playerButton.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choosePlayer()}});
 const opponentButton=document.querySelector('.person.opponent');
 opponentButton.setAttribute('role','button');opponentButton.setAttribute('tabindex','0');
 opponentButton.setAttribute('aria-label','Change opponent champion');
 opponentButton.title='Click to change the enemy champion';
 opponentButton.style.cursor='pointer';
 opponentButton.addEventListener('click',chooseOpponent);
 opponentButton.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseOpponent()}});
 const insightBanner=document.querySelector('.insight-line');
 if(insightBanner){
  insightBanner.setAttribute('role','button');insightBanner.setAttribute('tabindex','0');
  insightBanner.setAttribute('aria-label','Inspect why this item changes the selected fight');
  insightBanner.title='Click to see why the items behave differently';
  insightBanner.addEventListener('click',()=>viewDecision());
  insightBanner.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();viewDecision();}});
 }
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b)handleAction(b);if(e.target===$('modalRoot'))closeModal()});
 [['yiLevel','level',1,20],['apRange','ap',0,null],['apInput','ap',0,null],['hpRange','hpPct',5,100],['meditate','meditate'],['shieldReady','shieldState'],['physicalFollowUp','physicalFollowUp']].forEach(([id,key,min,max])=>{$(id).addEventListener(id==='meditate'||id==='shieldReady'||id==='physicalFollowUp'||id.endsWith('Rank')?'change':'input',e=>{const previous=s[key];if(key==='meditate'&&E.player(s).id!=='yi')return;if(key==='ap'){const entered=Number(e.target.value);if(!e.target.value.trim()||!Number.isFinite(entered)||entered<0){return;}s[powerKey()]=E.apValue(entered,s[powerKey()]);}else s[key]=min!==undefined?E.clamp(e.target.value,min,max):e.target.value;if(key==='shieldState')s.shieldState=S.shieldState(s.shieldState);if(key==='physicalFollowUp')s.physicalFollowUp=S.followUpValue(s.physicalFollowUp);if(key==='level'){if(s.enemyLevelLinked!==false)s.veigarLevel=s.level;Object.assign(s,autoRanks());}update();});});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modalRoot').hidden)closeModal();if(e.key==='/'&&!e.ctrlKey&&document.activeElement?.tagName!=='INPUT'&&!modalTarget){e.preventDefault();showModal('test');}});
 window.addEventListener('hashchange',()=>{if(openFromCompanion())return;if(location.hash.startsWith('#experiment=')&&openShared(location.hash.slice(12)))toast('Opened shared experiment.');else if(location.hash.startsWith('#vs='))openVs(parseVs(location.hash));});
}
// Embedded (the hosted artifact page) has no sw.js beside it and blocks outside requests; the weekly update job keeps that copy current.
const LAB_FRAMED=(()=>{try{return window.top!==window.self}catch{return true}})();
if('serviceWorker' in navigator && location.protocol!=='file:' && !LAB_FRAMED){
 // When a new version is published, its worker takes over and the page reloads once onto it,
 // so nobody is left on a mix of old and new files.
 const hadController=!!navigator.serviceWorker.controller;let reloaded=false;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(hadController&&!reloaded){reloaded=true;location.reload();}});
 window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{}));
}

// ---- What's new: once per version, for people who used the site before. First visits get the tutorial instead. ----
const WN_KEY='lbl:whatsnew';
const vnum=v=>String(v||'0').split('.').map(Number).reduce((a,x)=>a*1000+(x||0),0);
function whatsNewEntries(){const PN=window.LabPatchNotes;if(!PN)return [];let seen=null;try{seen=localStorage.getItem(WN_KEY);}catch{}
 if(seen&&vnum(seen)>=vnum(PN.current))return [];return PN.NOTES.filter(n=>!n.quiet&&(seen?vnum(n.version)>vnum(seen):n===PN.NOTES.find(x=>!x.quiet))).slice(0,2);}
function markWhatsNew(){const PN=window.LabPatchNotes;if(PN)try{localStorage.setItem(WN_KEY,PN.current);}catch{}}
// Read before this visit saves anything, so a first visit is not mistaken for a returning one.
const WN_RETURNING=(()=>{try{return !!(localStorage.getItem(WN_KEY)||localStorage.getItem('lbl:tour')||localStorage.getItem('lbl:last')||localStorage.getItem('lbl:notes'));}catch{return false;}})();
function maybeWhatsNew(){const PN=window.LabPatchNotes;if(!PN)return;const returning=WN_RETURNING;
 if(!returning){markWhatsNew();return;}
 if(navigator.webdriver&&!localStorage.getItem('lbl:whatsnewTest'))return;
 const list=whatsNewEntries();if(!list.length)return;
 if((window.LabTour&&window.LabTour.active())||!$('modalRoot').hidden){setTimeout(maybeWhatsNew,1500);return;}
 const short=n=>(n.brief&&n.brief.length?n.brief:n.notes.map(x=>x.replace(/\.\s[\s\S]*$/,'.')));
 $('modalRoot').hidden=false;
 $('modalRoot').innerHTML=`<div class="modal whats-new" role="dialog" aria-modal="true" aria-labelledby="wnTitle"><div class="modal-head"><div><div class="section-label">WHAT'S NEW</div><h2 id="wnTitle">Version ${safe(list[0].version)}</h2></div><button data-action="wn-ok" aria-label="Close">✕</button></div>
 <div class="wn-body">${list.map(n=>`<h3>${safe(n.title)}</h3><ul>${short(n).map(x=>`<li>${safe(x)}</li>`).join('')}</ul>`).join('')}</div>
 <div class="wn-buttons"><button class="button-secondary" data-action="wn-more">Read more</button><button class="button-primary" data-action="wn-ok">Got it</button></div></div>`;
 const ok=$('modalRoot').querySelector('.button-primary');if(ok)ok.focus({preventScroll:true});}
// ---- Desktop companion: it reads the League client on the player's PC and opens #me=Name%23TAG&region=euw1&open=game|games,
// so nobody types their Riot ID. The ID is kept like a typed one (this device only), the hash is cleared, and the lookup runs.
// In champ select it opens #pick=1&role=mid&allies=103,64&enemies=238,122 (Riot champion ids): Full draft, filled in and run.
function openPickFromCompanion(h){let p;try{p=new URLSearchParams(h.slice(1));}catch{return false;}
 try{history.replaceState(null,'',location.pathname+location.search);}catch{}
 const K=window.LabChampKeys||{},byPortrait={};for(const c of E.ROSTER_LIST)byPortrait[c.portrait]=c.id;
 const ids=(k,n)=>String(p.get(k)||'').split(',').map(x=>byPortrait[K[x.trim()]]||'').filter(Boolean).slice(0,n);
 const d=loadDraft(),role=String(p.get('role')||'');if(POOL_ROLES[role])d.role=role;
 const al=ids('allies',4),en=ids('enemies',5);d.allies=[...al,...Array(4-al.length).fill('')];d.enemies=[...en,...Array(5-en.length).fill('')];d.lane='';
 saveDraft(d);draftResult=null;try{localStorage.setItem('lbl:draftMode','draft');}catch{}
 navigate('draft');if(al.length||en.length)runDraft();return true;}
// Once the app has opened this site, the tab listens to it on this PC (long-poll to 127.0.0.1), so a new game or
// champ select updates this tab instead of opening another one. Nothing is sent: the app only hands over the link.
let companionOn=false,tipsHidden='';
// Live tips from the desktop app during a game (from the game's own data: levels, items, who is dead).
function companionTips(list){let box=document.getElementById('companionTips');const top=list[0]?list[0].text:'';
 if(!list.length||top===tipsHidden){if(box)box.remove();return;}
 if(!box){box=document.createElement('aside');box.id='companionTips';box.className='companion-tips';box.setAttribute('aria-live','polite');document.body.appendChild(box);}
 const clock=t=>`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`;
 box.innerHTML=`<div class="ct-head"><b>Live tips</b><button type="button" aria-label="Hide tips" data-ct="hide">✕</button></div>${list.slice(0,4).map(t=>`<p class="ct ${/^(danger|chance)$/.test(t.kind)?t.kind:''}"><span>${clock(Number(t.at)||0)}</span>${safe(t.text)}</p>`).join('')}`;
 box.querySelector('[data-ct="hide"]').onclick=()=>{tipsHidden=top;box.remove();};}
async function companionListen(){if(companionOn||LAB_FRAMED)return;if(location.protocol!=='https:'&&!window.__LAB_COMPANION_TEST__)return;
 let on=false;try{on=localStorage.getItem('lbl:companion')==='1';}catch{}if(!on)return;companionOn=true;
 let after=0,fails=0;
 for(;;){try{const r=await fetch(`http://127.0.0.1:47811/wait?after=${after}`,{cache:'no-store',credentials:'omit',targetAddressSpace:'loopback'});const b=await r.json();fails=0;
   const seq=Number(b&&b.seq)||0;if(after&&seq>after&&typeof b.hash==='string'&&/^#(me|pick|team|lanes)=/.test(b.hash))location.hash=b.hash;
   if(Array.isArray(b.tips))companionTips(b.tips);
   if(after&&seq>after&&b.plan&&b.req){let out=null;try{out=companionPlan(b.plan);}catch{}fetch(`http://127.0.0.1:47811/plan?req=${encodeURIComponent(b.req)}`,{method:'POST',body:JSON.stringify(out||{}),credentials:'omit',targetAddressSpace:'loopback'}).catch(()=>{});}
   if(seq)after=seq;}
  catch{fails++;await new Promise(res=>setTimeout(res,Math.min(60000,2000*fails)));}}}
// Lanes from the desktop app: your team's real positions from champ select, then both teams' positions from the
// game's own live data. They come first; only champions without one are placed by guessing (usual roles and Smite).
function laneHints(){const h=loadJson('lbl:laneHints',{you:{},them:{},at:0});return Date.now()-(h.at||0)<75*60e3?{you:h.you||{},them:h.them||{}}:{you:{},them:{}};}
function parseLanes(str){const K=window.LabChampKeys||{},byP={};for(const c of E.ROSTER_LIST)byP[c.portrait.toLowerCase()]=c.id;const out={};
 for(const x of String(str||'').split(',')){const [lane,k]=x.split(':');if(!LANES5.includes(lane)||!k)continue;const id=byP[String(/^\d+$/.test(k)?K[k]||'':k).toLowerCase()];if(id)out[id]=lane;}return out;}
function placeHinted(ids,hint,smite){const out=['','','','',''],rest=[];hint=hint||{};smite=smite||[];
 for(const id of ids){const i=LANES5.indexOf(hint[id]);if(i>=0&&!out[i])out[i]=id;else rest.push(id);}
 if(!rest.length)return out;const DR=window.LabDraft,guess=DR?DR.assignPositions(rest,smite):[],open=LANES5.map((l,i)=>i).filter(i=>!out[i]);
 const fit=(id,i)=>(smite.includes(id)?(i===1?6:-3):0)+(DR&&DR.plays(id,LANES5[i])?2:0)+(guess[i]===id?1:0);
 let best=null;const perm=(a,k)=>{if(k===a.length){let sc=0;a.forEach((id,n)=>{if(n<open.length&&id)sc+=fit(id,open[n]);});if(!best||sc>best.s)best={s:sc,a:a.slice()};return;}for(let i=k;i<a.length;i++){[a[k],a[i]]=[a[i],a[k]];perm(a,k+1);[a[k],a[i]]=[a[i],a[k]];}};
 const arr=rest.slice(0,open.length);while(arr.length<open.length)arr.push('');perm(arr,0);best.a.forEach((id,n)=>{if(id)out[open[n]]=id;});return out;}
// #lanes=1&you=mid:Yone,bot:Tristana&them=bot:Mel,top:Ezreal: the live game's positions; re-place both teams now.
function openLanesFromCompanion(h){let p;try{p=new URLSearchParams(h.slice(1));}catch{return false;}try{history.replaceState(null,'',location.pathname+location.search);}catch{}
 // The app sends both whole teams from the game itself: replace (never mix with an earlier game's lanes).
 const you=parseLanes(p.get('you')),them=parseLanes(p.get('them'));saveJson('lbl:laneHints',{you,them,at:Date.now()});
 const d=loadEnemy();if(!d.you.some(Boolean)&&!d.enemies.some(Boolean))return true;
 const me=d.live&&d.live.youIdx>=0?d.you[d.live.youIdx]:'';d.you=placeHinted(d.you.filter(Boolean),you,[]);d.enemies=placeHinted(d.enemies.filter(Boolean),them,Object.keys(them).filter(k=>them[k]==='jungle'));
 if(d.live)d.live.youIdx=me?d.you.indexOf(me):-1;saveJson('lbl:enemyTeam',d);enemyResult=null;
 if(draftMode()==='enemy'&&view==='draft'){draftView();if($('liveMsg'))$('liveMsg').textContent='Lanes set from your live game.';runEnemy();}return true;}
// When you lock in, the app asks an open tab for this draft's plan and imports it into the League client: the items
// from this site's build logic for your team and theirs (Riot item ids, in order), and the rune page high-rank
// players use most with that champion in that position (any position if none).
function companionPlan(q){const K=window.LabChampKeys||{},byPortrait={};for(const c of E.ROSTER_LIST)byPortrait[c.portrait]=c.id;
 const idOf=k=>byPortrait[K[String(k)]]||'',id=idOf(q&&q.champion);if(!id)return null;const C=E.ROSTER_LIST.find(c=>c.id===id),DR=window.LabDraft;
 const role=POOL_ROLES[q.role]?q.role:guessRole(id),allies=(q.allies||[]).map(idOf).filter(Boolean),enemies=(q.enemies||[]).map(idOf).filter(Boolean);
 let plan=null;try{plan=DR.itemPlan(id,role,allies,enemies);}catch{}
 const BOOT={steelcaps:3047,mercs:3111,sorcs:3020,berserkers:3006,lucidity:3158,swiftness:3009},slots=(plan&&plan.slots)||[];
 const items=slots.map(x=>x.boots?BOOT[x.boots]:(E.ITEMS[x.id]||{}).dd).map(Number).filter(n=>n>0);
 const M=window.LabMeta||{builds:{}},key=Object.keys(M.builds||{}).find(k=>k.toLowerCase()===String(C.portrait).toLowerCase()),rows=key?M.builds[key]:{};
 const row=rows[role]&&rows[role].runes&&rows[role].runes.length?rows[role]:Object.values(rows).filter(r=>r&&r.runes&&r.runes.length).sort((a,b)=>b.games-a.games)[0];
 let runes=null;const m=row&&/^(\d+):([\d,]+)\|(\d+):([\d,]+)\|([\d,]+)$/.exec(row.runes[0][0]);
 if(m){const perks=[...m[2].split(','),...m[4].split(','),...m[5].split(',')].map(Number);if(perks.length===9)runes={primary:+m[1],sub:+m[3],perks};}
 const sr=rows[role]&&rows[role].spells&&rows[role].spells[0],spells=sr?String(sr[0]).split(',').map(Number).filter(n=>n>0):[];
 return {champion:Number(q.champion),name:C.name,role,items,why:slots.map(x=>`${x.name}: ${x.why}`),runes,spells:spells.length===2?spells:[],basedOnEnemies:!!(plan&&plan.basedOnEnemies)};}
// After you lock in: #team=1&role=top&me=86&allies=mid:103,jungle:64&enemies=122,238 opens Enemy team with your
// team in its positions and theirs as far as it is known (positions guessed), and runs it: threats and each lane's plan.
// ---- Shared team plan: one link with both teams by lane, for premade friends (no account, no server). ----
function teamShareUrl(){const d=loadEnemy(),K=window.LabChampKeys||{},keyOf={};for(const [k,v] of Object.entries(K))keyOf[v]=k;
 const portrait=id=>(E.ROSTER_LIST.find(c=>c.id===id)||{}).portrait;const enc=a=>a.map(id=>id&&keyOf[portrait(id)]||'0').join('.');
 return location.origin+location.pathname+'#flex=1&you='+enc(d.you)+'&them='+enc(d.enemies);}
async function teamShare(){const url=teamShareUrl(),text='Our game plan, lane by lane';
 if(navigator.share){try{await navigator.share({title:'League Build Lab',text,url});return;}catch(e){if(e&&e.name==='AbortError')return;}}
 copyText(url,'Link copied: send it to your team');}
function whoAmIHtml(r){if(!r.lanes||!r.lanes.length)return '';const d=loadEnemy();if(!d.live||!d.live.shared)return '';
 const i=d.live.youIdx;return `<div class="who-am-i"><b>${i>=0?'You play '+safe(nameOf(d.you[i]))+'.':'Which one are you?'}</b> <span>${i>=0?'Tap another champion to change.':'Tap your champion to get counter picks for your lane.'}</span><div class="who-row">${d.you.map((id,n)=>id?`<button class="${n===i?'on':''}" data-action="team-me" data-i="${n}" aria-label="${safe(nameOf(id))}"><img class="roster-face" src="${img('champion',(E.ROSTER_LIST.find(c=>c.id===id)||{}).portrait)}" alt=""></button>`:'').join('')}</div></div>`;}
function openFlexShared(h){let p;try{p=new URLSearchParams(h.slice(1));}catch{return false;}
 try{history.replaceState(null,'',location.pathname+location.search);}catch{}
 const K=window.LabChampKeys||{},byPortrait={};for(const c of E.ROSTER_LIST)byPortrait[c.portrait]=c.id;const idOf=k=>byPortrait[K[String(k).trim()]]||'';
 const lane=v=>{const a=String(v||'').split('.').slice(0,5).map(k=>idOf(k)||byPortrait[String(k).trim()]||'');while(a.length<5)a.push('');return a;};
 const d=loadEnemy();d.you=lane(p.get('you'));d.enemies=lane(p.get('them'));if(!d.enemies.some(Boolean))return false;
 const me=Number(p.get('me'));d.live={players:{},youIdx:me>=0&&me<5&&d.you[me]&&p.has('me')?me:-1,shared:true};
 saveJson('lbl:enemyTeam',d);enemyResult=null;try{localStorage.setItem('lbl:draftMode','enemy');}catch{}navigate('draft');runEnemy();return true;}
function openTeamFromCompanion(h){let p;try{p=new URLSearchParams(h.slice(1));}catch{return false;}
 try{history.replaceState(null,'',location.pathname+location.search);}catch{}
 const K=window.LabChampKeys||{},byPortrait={};for(const c of E.ROSTER_LIST)byPortrait[c.portrait]=c.id;const idOf=k=>byPortrait[K[String(k).trim()]]||'';
 const you=['','','','',''],role=String(p.get('role')||''),me=idOf(p.get('me')||'');
 if(me&&LANES5.includes(role))you[LANES5.indexOf(role)]=me;
 const loose=[];for(const x of String(p.get('allies')||'').split(',')){const [r,k]=x.includes(':')?x.split(':'):['',x];const id=idOf(k);if(!id)continue;const i=LANES5.indexOf(r);if(i>=0&&!you[i])you[i]=id;else loose.push(id);}
 if(me&&!you.includes(me))loose.unshift(me);for(const id of loose){const i=you.indexOf('');if(i>=0)you[i]=id;}
 const foes=String(p.get('enemies')||'').split(',').map(idOf).filter(Boolean).slice(0,5);
 const d=loadEnemy();d.you=you;d.enemies=window.LabDraft?window.LabDraft.assignPositions(foes,[]):[...foes,...Array(5-foes.length).fill('')];d.live={players:{},youIdx:me?you.indexOf(me):-1};
 saveJson('lbl:enemyTeam',d);enemyResult=null;try{localStorage.setItem('lbl:draftMode','enemy');}catch{}navigate('draft');if(foes.length)runEnemy();return true;}
function openFromCompanion(){const h=location.hash;if(h.startsWith('#pick=')||h.startsWith('#me=')||h.startsWith('#team=')||h.startsWith('#lanes=')){try{localStorage.setItem('lbl:companion','1');}catch{}setTimeout(companionListen,0);}
 if(h.startsWith('#flex='))return openFlexShared(h);if(h.startsWith('#pick='))return openPickFromCompanion(h);if(h.startsWith('#team='))return openTeamFromCompanion(h);if(h.startsWith('#lanes='))return openLanesFromCompanion(h);if(!h.startsWith('#me='))return false;
 let p;try{p=new URLSearchParams(h.slice(1));}catch{return false;}
 const id=String(p.get('me')||'').trim(),region=String(p.get('region')||'').toLowerCase();
 try{history.replaceState(null,'',location.pathname+location.search);}catch{}
 if(!/^.{3,16}#[A-Za-z0-9]{2,5}$/.test(id))return false;
 const l=loadJson('lbl:live',{id:'',region:'euw1'});l.id=id;if(LIVE_REGIONS.some(([k])=>k===region))l.region=region;saveJson('lbl:live',l);
 if(p.get('you'))saveJson('lbl:laneHints',{you:parseLanes(p.get('you')),them:{},at:Date.now()});
 const mode=p.get('open')==='games'?'games':'enemy';try{localStorage.setItem('lbl:draftMode',mode);}catch{}
 navigate('draft');if(liveUrl())setTimeout(()=>{mode==='games'?gamesFind():liveFind();},0);return true;}
applyMode(viewMode());restoreState();wire();update();navigate('lab');renderFavCount();
openFromCompanion();companionListen();
if(location.hash.startsWith('#vs='))setTimeout(()=>openVs(parseVs(location.hash)),50);
setTimeout(maybeWhatsNew,900);window.LabWhatsNew={entries:whatsNewEntries,show:maybeWhatsNew};
// Data Dragon: the bundled patch is the verified model. Online, check whether Riot shipped a newer
// patch; if so, say so plainly (the model is never silently re-labelled or mixed with new numbers).
async function checkLivePatch(){
 if(LAB_FRAMED)return;
 try{
  const resp=await fetch('https://ddragon.leagueoflegends.com/api/versions.json',{cache:'no-cache'});
  if(!resp.ok)return;const versions=await resp.json();const live=Array.isArray(versions)?versions[0]:null;if(!live)return;
  const pill=$('patchPill'),text=$('patchText');
  if(E.versionNumber(live)>E.versionNumber(E.DD_PATCH)){
   const label=(()=>{const [a,b]=String(live).split('.');return (Number(a)+10)+'.'+b;})();
   pill.classList.add('stale');text.textContent=`MODEL ${E.PATCH} · LIVE ${label} NOT YET VERIFIED`;
   pill.title=`Riot has published patch ${label} (${live}). This model is verified for ${E.PATCH}; numbers that changed in ${label} are not reflected until the data files are updated.`;
  }else{pill.title=`Verified for the current live patch ${E.PATCH} (${live}).`;}
 }catch(err){ /* Offline: the bundled, versioned model is used. */ }
}
if(location.protocol!=='file:'||navigator.onLine)checkLivePatch();
window.__LAB_TEST__={feedbackText:()=>feedbackText(),shareCardSize:async()=>{const b=await shareCard();return b?b.size:0;},openShared:c=>openShared(c),getState:()=>({...s,sharedItems:[...(s.sharedItems||[]) ]}),getResult:()=>result?E.evaluate(s):null,setState:p=>{s={...s,...p};if(!('build' in p)&&('sharedItems' in p||'base' in p)){s.build=[s.base||'none',...(s.sharedItems||[])].slice(0,6);while(s.build.length<6)s.build.push('none');s.swapSlot=0;}update()},getNotes,getSupport:()=>E.getSupport(s),getRoster:()=>E.ROSTER_LIST};
})();
