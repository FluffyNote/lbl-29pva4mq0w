/* League Build Lab — draft helper: which champion fits this draft best.
 * Scores every champion that plays your position on three things, all from the site's own models:
 *  1. Lane (25%): the 1v1 duel against your lane opponent at minutes 5, 10, 15 and 25, both sides with the
 *     typical build, level, runes and summoner spells for that minute (the same duel as the Duel screen).
 *  2. Your team (25%): what the pick adds that your team is missing — AD or AP damage balance, a frontline
 *     (toughness) and crowd control — from the League Wiki's champion ratings.
 *  3. The enemy team (20%): the duel at minute 15 against each of the other enemies.
 *  4. Teamfight (20%): how the pick fits the 5 v 5 by champion class (see teamfight below).
 * It does not use win rates or popularity, and says so on screen. */
(function(root){
'use strict';
const req=n=>typeof require==='function'?require(n):null;
const E=root.LabEngine||req('./engine.js'),O=root.LabOffense||req('./offense_models.js'),A=root.LabAbilities||req('./ability_models.js');
const F=root.LabItemFit||req('./item_fit.js'),D=root.LabDraftData||req('./data/champion_draft.js');
const POSITIONS={top:'Top',jungle:'Jungle',mid:'Middle',bot:'Bottom',support:'Support'};
const LANE_MINUTES=[5,10,15,25],TEAM_MINUTE=15;
const byId=()=>{const m={};for(const c of E.ROSTER_LIST)m[c.id]=c;return m;};
// The League Wiki's "adaptive" type is what bonus stats the champion gets, not the damage it deals. Champions whose
// abilities (in this site's ability models) scale only with AP deal mostly magic damage: Thresh, Leona, Akali, Shen...
const DMG_FIXED=new Set();
const info=id=>{const c=byId()[id];const d=c&&D?D[c.portrait]:null;if(d&&!DMG_FIXED.has(c.portrait)){DMG_FIXED.add(c.portrait);
 const m=A&&A.MODELS&&A.MODELS[id],sc=m&&Array.isArray(m.scales)?m.scales.join(','):'';if(sc==='ap'&&d.adaptive==='Physical')d.adaptive='Magic';}return d;};
function plays(id,role){const d=info(id);return !!(d&&d.pos.includes(POSITIONS[role]));}
// One duel between two champions at a game minute, with typical builds, levels, runes and spells.
function duelAt(you,foe,minute,role,foeRole){
 const C=byId(),a=C[you],b=C[foe];if(!a||!b)return null;
 const L=F.levelAt(minute),ta=F.typicalBuild(a.portrait,(E.threatStats(you)||{}).melee,minute,E.ITEMS),tb=F.typicalBuild(b.portrait,(E.threatStats(foe)||{}).melee,minute,E.ITEMS);
 const build=[...ta.items,...(ta.boots?['boot:'+ta.boots]:[])];while(build.length<6)build.push('none');
 const s={...E.DEFAULT,player:you,opponent:foe,playerPicked:true,opponentPicked:true,level:L,veigarLevel:L,enemyLevelLinked:true,ap:0,enemyBonusAd:0,base:'none',test:'none',hpPct:100,enemyHpPct:100,
  runes:{},playerRole:role||'none',enemyRole:foeRole||'none',build,sharedItems:build.slice(0,5),enemyItems:[...tb.items,...(tb.boots?['boot:'+tb.boots]:[])]};
 Object.assign(s,A.autoRanks(foe,L));
 let d=null;try{d=O.duel(s,'none');}catch(e){d=null;}
 if(!d||!d.ready)return null;
 const yp=d.yourHp/d.yourMaxHp*100,fp=d.foeHp/d.foeMaxHp*100;
 return {minute,level:L,winner:d.winner,margin:d.winner==='you'?yp:d.winner==='enemy'?-fp:yp-fp};
}
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
// What the team is missing, and what this pick adds (0 to 100). Each need is weighed by how badly the team
// lacks it, so a pick that fills a big gap scores higher than one that fills a small gap.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function teamFit(id,allies){
 const me=info(id)||{},team=allies.map(info).filter(Boolean),reasons=[];
 if(!team.length)return {score:50,reasons,parts:null};
 const n=team.length,phys=team.filter(t=>t.adaptive==='Physical').length,mag=team.filter(t=>t.adaptive==='Magic').length;
 // 1. AD and AP balance: lean is +1 when every teammate deals physical damage, -1 when all deal magic.
 const lean=(phys-mag)/n*Math.min(1,n/3),mine=me.adaptive==='Magic'?1:me.adaptive==='Physical'?-1:0;
 const dmgType=clamp(50+50*lean*mine,0,100);
 if(lean>=.5&&mine>0)reasons.push(`Adds magic damage: your team ${n>=3?'is mostly':'so far is'} AD (${phys} of ${n})`);
 else if(lean<=-.5&&mine<0)reasons.push(`Adds physical damage: your team ${n>=3?'is mostly':'so far is'} AP (${mag} of ${n})`);
 else if(Math.abs(lean)>=.5&&mine===Math.sign(-lean))reasons.push(`Your team already leans ${lean<0?'AP':'AD'}: easier for the enemy to build ${lean<0?'magic resist':'armor'}`);
 // 2. Frontline: how many teammates are tanky (League Wiki toughness 3 of 3).
 const tanks=team.filter(t=>(t.toughness||0)>=3).length,frontNeed=tanks===0?1:tanks===1?.4:.1,meT=((me.toughness||1)-1)/2;
 const front=clamp(50+50*(meT*2-1)*frontNeed,0,100);
 if(tanks===0&&(me.toughness||0)>=3)reasons.push('Gives your team a frontline (no one else is tanky)');
 else if(tanks===0&&(me.toughness||0)<=1)reasons.push('Your team still has no frontline, and this pick is not one');
 // 3. Crowd control, against the team's average control rating.
 const ctrlAvg=avg(team.map(t=>t.control||0)),ccNeed=ctrlAvg<2?1:ctrlAvg<2.5?.6:.3;
 const cc=clamp(50+50*((me.control||0)-2)*ccNeed,0,100);
 if(ctrlAvg<2&&(me.control||0)>=3)reasons.push('Adds crowd control your team is short on');
 else if((me.control||0)>=3&&tanks===0&&(me.toughness||0)>=3)reasons.push('Can start fights for your team (crowd control plus a frontline)');
 // 4. Damage, if the team is light on it.
 const dmgAvg=avg(team.map(t=>t.damage||0)),dNeed=dmgAvg<2?1:dmgAvg<2.5?.5:.2;
 const dmg=clamp(50+50*((me.damage||0)-2)*dNeed,0,100);
 if(dmgAvg<2&&(me.damage||0)>=3)reasons.push('Adds damage your team is short on');
 // Utility as a small tie-break.
 const util=clamp(50+25*((me.utility||1)-2),0,100);
 const score=.3*dmgType+.35*front+.2*cc+.1*dmg+.05*util;
 return {score,reasons,parts:{dmgType,front,cc,dmg,util}};
}
/* Teamfight fit: how a pick fits the 5 v 5, from each champion's class (League Wiki roles such as Vanguard,
 * Diver or Enchanter) and its style ratings. It follows the usual team-comp rules: engage beats poke, poke
 * beats peel and slow sieges, peel and disengage beat dive and engage; sustained damage beats a tanky team,
 * burst and dive punish a squishy one; and fights go best when someone starts them and others follow up.
 * A rule of thumb from champion classes, not a simulated teamfight. Returns {score, reasons} or null. */
const ROLE_W={
 engage:{Vanguard:1,Catcher:.7,Diver:.7,Juggernaut:.3},dive:{Assassin:1,Diver:.8,Skirmisher:.6},
 poke:{Artillery:1,Marksman:.4,Burst:.3,Battlemage:.3},peel:{Warden:1,Enchanter:1,Catcher:.3},
 sustain:{Marksman:1,Juggernaut:.8,Battlemage:.8,Skirmisher:.6,Specialist:.4},burst:{Assassin:1,Burst:1,Diver:.4},
 follow:{Battlemage:.9,Burst:.6,Artillery:.6,Marksman:.6}};
function axes(id){const d=info(id);if(!d)return null;const roles=d.role||[],ranged=d.range==='Ranged';
 const w=k=>Math.min(1,Math.max(0,...roles.map(r=>ROLE_W[k][r]||0)));
 const a={engage:w('engage'),dive:w('dive'),poke:w('poke')*(ranged?1:.3),peel:w('peel'),sustain:w('sustain'),burst:w('burst'),follow:w('follow'),
  front:(d.toughness||1)>=3?1:(d.toughness||1)>=2?.4:0,mobile:(d.mobility||1)>=2,ranged,squishy:(d.toughness||1)<=1,control:d.control||0};
 if(a.control>=3&&a.front>=1)a.engage=Math.max(a.engage,.8);if(a.control>=3&&ranged)a.peel=Math.max(a.peel,.4);
 return a;}
function teamfight(id,allies,enemies){const me=axes(id),C=byId();if(!me)return null;
 const E=enemies.map(e=>[e,axes(e)]).filter(x=>x[1]),A=allies.map(e=>[e,axes(e)]).filter(x=>x[1]);
 if(E.length<2&&A.length<2)return null;
 const sum=(L,k)=>L.reduce((s,x)=>s+x[1][k],0),who=(L,k,min)=>L.filter(x=>x[1][k]>=min).map(x=>C[x[0]].name),list=n=>n.length>1?n.slice(0,-1).join(', ')+' and '+n[n.length-1]:n[0]||'';
 let d=0;const reasons=[];const add=(v,t)=>{d+=v;if(t&&Math.abs(v)>=4)reasons.push(t);};
 if(E.length>=2){
  // Their dive and assassins: peel and a frontline help; a squishy carry with no escape is their target.
  if(sum(E,'dive')>=1.6){const n=who(E,'dive',.6);
   if(me.peel>=.6||me.front>=1)add(10*Math.max(me.peel,me.front),`They dive the backline (${list(n)}): this pick ${me.peel>=.6?'peels and protects':'stands in front'}`);
   else if(me.squishy&&!me.mobile)add(-8,`They dive the backline (${list(n)}): this pick is squishy with no escape, an easy target`);}
  // Their poke and long range: hard engage or dive gets on top of them; a slow melee pick gets worn down.
  if(sum(E,'poke')>=1.4){const n=who(E,'poke',.4),go=Math.max(me.engage,me.dive)*(me.mobile?1:.7);
   if(go>=.6)add(12*go,`They poke from range (${list(n)}): this pick can jump on them`);
   else if(!me.ranged&&!me.mobile)add(-6,`They poke from range (${list(n)}): this slow melee pick gets worn down`);}
  // Their engage: peel, disengage and range to kite.
  if(sum(E,'engage')>=1.4){const n=who(E,'engage',.7),v=me.peel>=.6?10:me.ranged&&me.control>=2?6:me.front>=1?4:0;
   if(v)add(v,`They want to start fights (${list(n)}): this pick ${me.peel>=.6?'can disengage and peel':me.ranged?'can kite and slow them':'can take the first hit'}`);}
  // Their frontline: sustained damage beats tanks, burst falls off.
  const tanks=who(E,'front',1);
  if(tanks.length>=2){if(me.sustain>=.6)add(10*me.sustain,`They have ${tanks.length} tanks (${list(tanks)}): this pick keeps dealing damage through them`);
   else if(me.burst>=.8&&me.sustain<.4)add(-8,`They have ${tanks.length} tanks (${list(tanks)}): burst damage falls off against them`);}
  // A squishy enemy team: burst and dive punish it.
  const soft=E.filter(x=>x[1].squishy).map(x=>C[x[0]].name);
  if(soft.length>=3&&Math.max(me.burst,me.dive)>=.8)add(9,`Their team is squishy (${list(soft)}): this pick can kill them quickly`);
 }
 if(A.length>=1){
  // Someone starts the fight, others follow up.
  const starters=who(A,'engage',.7),followers=who(A,'follow',.6),guards=who(A,'peel',.6);
  if(starters.length&&me.follow>=.6&&me.engage<.7)add(8,`Follows up when ${list(starters)} starts a fight`);
  if(me.engage>=.7&&followers.length>=1&&!starters.length)add(10,`Starts fights for ${list(followers)} to follow up`);
  else if(me.engage>=.7&&followers.length>=1&&starters.length<2)add(4,`Another way to start fights for ${list(followers)}`);
  if(guards.length&&me.sustain>=1&&me.ranged)add(8,`${list(guards)} can protect this carry`);
  if(me.peel>=.6&&A.some(x=>x[1].sustain>=1&&x[1].ranged))add(6,`Protects ${list(A.filter(x=>x[1].sustain>=1&&x[1].ranged).map(x=>C[x[0]].name))}`);
  if(me.engage>=.7&&starters.length>=2)add(-5,`Your team already has ${list(starters)} to start fights; it may lack damage`);
 }
 return {score:clamp(50+d,0,100),reasons};}
function laneText(rows){const win=rows.filter(r=>r.margin>0).map(r=>r.minute),lose=rows.filter(r=>r.margin<0).map(r=>r.minute);
 if(!rows.length)return '';if(!lose.length)return 'Wins the lane duel at every minute checked';if(!win.length)return 'Loses the lane duel at every minute checked';
 return `Lane duel: ahead at minute ${win.join(', ')}, behind at minute ${lose.join(', ')}`;}
/* Item plan for a pick: six slots (boots included) with what each item is and why it fits this draft.
 * Starts from the usual build for the champion's class (the same rule of thumb as "Fill in a typical
 * build"), then swaps items for the enemy team: armor or magic resist by their damage type, anti-heal
 * against healers, penetration against tanks, and one safety item for carries. Rules of thumb, not
 * live build data. */
const WHAT={
 "Sunfire Aegis":'health and armor; burns enemies near you',"Thornmail":'armor and health; attackers who hit you get Grievous Wounds (less healing)',
 "Randuin's Omen":'armor and health; less damage from critical strikes',"Frozen Heart":'armor, mana and haste; slows the attack speed of enemies near you',
 "Force of Nature":'health and magic resist; more magic resist after repeated magic hits',"Kaenic Rookern":'health and magic resist; a magic damage shield',
 "Spirit Visage":'health and magic resist; boosts all your healing and shields by 25%',"Jak'Sho, The Protean":'health, armor and magic resist; grows tankier during a fight',
 "Mortal Reminder":'attack damage, crit and armor penetration; Grievous Wounds on your attacks',"Morellonomicon":'ability power and health; Grievous Wounds on your magic damage',
 "Chempunk Chainsword":'attack damage, health and haste; Grievous Wounds on your physical damage',"Void Staff":'ability power and 40% magic penetration',
 "Lord Dominik's Regards":'attack damage, crit and armor penetration; extra damage to high-health targets',"Serylda's Grudge":'attack damage, haste and armor penetration',
 "Black Cleaver":'attack damage, health and haste; shreds enemy armor',"Guardian Angel":'attack damage and armor; revives you once',
 "Zhonya's Hourglass":'ability power and armor; 2.5 seconds of invulnerability on use',"Banshee's Veil":'ability power and magic resist; blocks one enemy ability',
 "Maw of Malmortius":'attack damage and magic resist; a magic damage shield when low',"Unending Despair":'health and armor; drains nearby enemies and heals you',
 "Heartsteel":'lots of health; grows your health over the game',"Dead Man's Plate":'health and armor; builds speed and a heavy first hit',
 "Abyssal Mask":'health and magic resist; nearby enemies take more magic damage',"Knight's Vow":'armor and health; protects a chosen ally'};
const BOOT_WHAT={steelcaps:'armor; less damage from basic attacks',mercs:'magic resist; shorter stuns and slows',sorcs:'magic penetration',berserkers:'attack speed',
 lucidity:'ability and summoner spell haste',swiftness:'movement speed; shorter slows',none:''};
const BOOT_NAME={steelcaps:'Plated Steelcaps',mercs:"Mercury's Treads",sorcs:"Sorcerer's Shoes",berserkers:"Berserker's Greaves",lucidity:'Ionian Boots of Lucidity',swiftness:'Boots of Swiftness'};
function statLine(it){const p=[];if(it.ad)p.push('attack damage');if(it.ap)p.push('ability power');if(it.as)p.push('attack speed');if(it.crit)p.push('crit');if(it.lethality)p.push('lethality');
 if(it.hp)p.push('health');if(it.armor)p.push('armor');if(it.mr)p.push('magic resist');if(it.ah)p.push('haste');if(it.mana)p.push('mana');return p.join(', ');}
const HEALERS=()=>{const H=root.LabHeals||req('./data/ability_heals.js');return H&&H.HEALS?new Set(Object.keys(H.HEALS)):new Set();};
// Meta builds (data/meta_builds.js): what Challenger and Grandmaster players end games with this patch,
// counted from Riot's match data by tools/update_meta.py. Used as the base when there are enough games.
const META_MIN_GAMES=20;
// Riot's match data says the game version (16.24); players and the rest of the site call that patch 26.24.
function playerPatch(m){if(m&&m.patch&&!m.rawPatch){m.rawPatch=m.patch;const x=/^(\d+)\.(\d+)/.exec(String(m.patch));if(x&&+x[1]>=15&&+x[1]<40)m.patch=`${+x[1]+10}.${x[2]}`;}return m;}
const META=()=>playerPatch(root.LabMeta||req('./data/meta_builds.js')||{builds:{}});
function metaFor(portrait,role){const M=META(),b=M&&M.builds||{};const key=Object.keys(b).find(k=>k.toLowerCase()===String(portrait).toLowerCase());
 const row=key&&b[key][role];return row&&row.games>=META_MIN_GAMES?{...row,patch:M.patch,updated:M.updated}:null;}
const DD_BOOT={3047:'steelcaps',3111:'mercs',3020:'sorcs',3006:'berserkers',3158:'lucidity',3009:'swiftness'};
// Counter items for this enemy team, most important first: [item name, reason].
function counterWants(o){const {kind,prof,foes,nAD,nAP,healers,tanks,crits,names}=o,out=[];if(!foes.length||kind==='enchanter')return out;
 if(healers.length)out.push([kind==='tank'?'Thornmail':kind==='fighter'?'Chempunk Chainsword':prof.dmg==='ap'?'Morellonomicon':prof.crit?'Mortal Reminder':'Chempunk Chainsword',`Grievous Wounds cuts healing from ${names(healers)}`]);
 const armorFirst=nAD>=nAP,mixed=foes.length>=2&&Math.abs(nAD-nAP)<=1,one=foes.length===1?foes[0].c.name:null,side=one?`${one} deals ${armorFirst?'physical':'magic'} damage`:armorFirst?`their team deals mostly physical damage (${nAD} of ${foes.length})`:`their team deals mostly magic damage (${nAP} of ${foes.length})`;
 if(kind==='tank'){
  if(mixed)out.push(["Jak'Sho, The Protean",`Armor and magic resist: their damage is mixed (${nAD} physical, ${nAP} magic)`]);
  else if(armorFirst)out.push(crits.length?["Randuin's Omen",`Armor, and less crit damage from ${names(crits)}: ${side}`]:["Frozen Heart",`Armor, and slows their attackers: ${side}`]);
  else out.push(["Force of Nature",`Magic resist: ${side}`],["Kaenic Rookern",`Magic resist and a shield: ${side}`]);
 }else if(kind==='fighter'||kind==='apFighter'){
  if(!mixed)out.push(armorFirst?(kind==='fighter'?["Death's Dance",`Armor and delayed damage: ${side}`]:["Zhonya's Hourglass",`Armor and a stasis: ${side}`]):(kind==='fighter'?["Maw of Malmortius",`Magic resist and a shield: ${side}`]:["Spirit Visage",`Magic resist and more healing: ${side}`]));
 }else{
  if(tanks.length>=2)out.push(prof.dmg==='ap'?['Void Staff',`Magic penetration against their tanks (${names(tanks)})`]:[prof.crit?"Lord Dominik's Regards":"Serylda's Grudge",`Armor penetration against their tanks (${names(tanks)})`]);
  if(!mixed||nAD+nAP>=3)out.push(prof.dmg==='ap'?(armorFirst?["Zhonya's Hourglass",`Armor and a stasis: ${side}`]:["Banshee's Veil",`Magic resist and a spell shield: ${side}`]):(!armorFirst&&prof.melee?["Maw of Malmortius",`Magic resist and a shield: ${side}`]:["Guardian Angel",'A second life against their burst']));
 }
 return out;}
function metaPlan(o){const {c,role,kind,kindName,prof,plan,by,inv,foes,nAD,nAP,ccHeavy,metaRow}=o;
 const byDd={};for(const it of Object.values(E.ITEMS))if(it&&it.dd&&!byDd[it.dd])byDd[it.dd]=it;
 const where=`${metaRow.games} high-rank ${c.name} ${({top:'top',jungle:'jungle',mid:'mid',bot:'bot lane',support:'support'})[role]} games (patch ${metaRow.patch})`;
 const clash=(it,list)=>inv&&list.some(b=>b.id!==it.id&&inv.conflicts(it.id,b.id,E.ITEMS));
 const base=[];for(const [dd,pct] of metaRow.items){const it=byDd[dd];if(!it||base.some(b=>b.it.id===it.id)||clash(it,base.map(b=>b.it)))continue;const ord=metaRow.order&&metaRow.order[dd];base.push({it,pct,ord,why:`Meta: built in ${pct}% of ${where}${ord!=null?`; usually item ${Math.round(ord)+1} bought`:''}`});if(base.length>=5)break;}
 for(const name of plan.items){if(base.length>=5)break;const it=by[name];if(!it||base.some(b=>b.it.id===it.id)||clash(it,base.map(b=>b.it))||F.misfit(prof,it,18,base.map(b=>b.it)))continue;base.push({it,pct:0,why:`Usual item for ${kindName} (the meta data had no more common items)`});}
 // Counter swaps: the first two meta items stay (the core that makes the champion work); at most two others change.
 let swaps=0;const MAX_SWAPS=2;
 for(const [name,reason] of counterWants(o)){const it=by[name];if(!it)continue;
  const have=base.find(b=>b.it.id===it.id);if(have){have.why+=`. Also good here: ${reason}`;have.good=true;continue;}
  if(swaps>=MAX_SWAPS)continue;
  // Swap out the item that helps least here: one whose only resist is the wrong kind for this enemy team, else the least built.
  const wrong=b=>(nAP>=nAD+2&&b.it.armor>0&&!(b.it.mr>0))||(nAD>=nAP+2&&b.it.mr>0&&!(b.it.armor>0));
  const cand=base.map((b,i)=>({b,i})).filter(({b,i})=>i>=2&&!b.counter&&!b.good&&!clash(it,base.filter((_,j)=>j!==i).map(x=>x.it)));
  cand.sort((x,y)=>(wrong(y.b)-wrong(x.b))||((x.b.pct||0)-(y.b.pct||0))||(y.i-x.i));
  const vi=cand.length?cand[0].i:-1;
  if(vi<0)continue;const v=base[vi];
  base[vi]={it,pct:null,ord:v.ord,counter:true,why:`Counter: ${reason}. Swapped in for ${v.it.name}${v.pct?` (built in ${v.pct}%)`:''}`};swaps++;}
 // Buy order from Riot's match timelines, when known for every item that has one; the rest keep their place.
 const hasOrder=base.filter(b=>b.ord!=null).length>=3;if(hasOrder){const big=99;base.forEach((b,i)=>b.k=b.ord!=null?b.ord:big+i);base.sort((a,b)=>a.k-b.k);}
 // Boots: the meta pick, unless the enemy team calls for armor or tenacity.
 const mb=(metaRow.boots||[]).find(([dd])=>DD_BOOT[dd]);let boots=mb?DD_BOOT[mb[0]]:plan.boots,bootWhy=mb?`Meta: bought in ${mb[1]}% of ${where}`:`Usual boots for ${kindName}`;
 if(foes.length&&!['enchanter','marksman','onhit','mage'].includes(kind)){
  const want=ccHeavy>=3||nAP>=nAD+3?'mercs':nAD>=nAP+3&&(kind==='tank'||kind==='fighter'||prof.melee)?'steelcaps':null;
  if(want&&want!==boots){const was=BOOT_NAME[boots]||boots;boots=want;bootWhy=`Counter: ${want==='mercs'?(ccHeavy>=3?`shorter stuns and slows, ${ccHeavy} enemies have a lot of crowd control`:'magic resist, their team deals mostly magic damage'):'armor, their team deals mostly physical damage'}. Swapped in for ${was}`;}}
 const slots=[];const bootSlot={boots,name:BOOT_NAME[boots]||boots,what:BOOT_WHAT[boots]||'',why:bootWhy};
 base.forEach((b,i)=>{if(i===1)slots.push(bootSlot);slots.push({id:b.it.id,name:b.it.name,what:WHAT[b.it.name]||statLine(b.it),why:b.why,counter:!!b.counter});});
 if(base.length<2)slots.push(bootSlot);slots.forEach((x,i)=>x.slot=i+1);
 return {kind,slots,basedOnEnemies:foes.length>0,source:'meta',ordered:hasOrder,meta:{games:metaRow.games,winRate:metaRow.winRate,patch:metaRow.patch,updated:metaRow.updated}};}
function itemPlan(id,role,allies,enemies){
 const C=byId(),c=C[id];if(!c)return null;
 const melee=(E.threatStats(id)||{}).melee,prof=F.profile(c.portrait,melee),kind=F.buildKind(prof),plan=F.BUILDS[kind];
 const by={};for(const it of Object.values(E.ITEMS))if(it&&it.name&&!by[it.name])by[it.name]=it;
 const inv=root.LabInventory||req('./inventory.js');
 const foes=(enemies||[]).map(e=>({id:e,c:C[e],d:info(e)})).filter(x=>x.c&&x.d);
 const nAD=foes.filter(f=>f.d.adaptive==='Physical').length,nAP=foes.filter(f=>f.d.adaptive==='Magic').length;
 const heal=HEALERS(),healers=foes.filter(f=>heal.has(f.c.portrait)).map(f=>f.c.name),tanks=foes.filter(f=>(f.d.toughness||0)>=3).map(f=>f.c.name);
 const ccHeavy=foes.filter(f=>(f.d.control||0)>=3).length,crits=foes.filter(f=>(f.d.role||[]).includes('Marksman')).map(f=>f.c.name);
 const team=(allies||[]).map(info).filter(Boolean),teamTanks=team.filter(t=>(t.toughness||0)>=3).length;
 const tanky=['tank','fighter','apFighter'].includes(kind),names=list=>list.slice(0,3).join(', ')+(list.length>3?' and others':'');
 const chosen=[],why={};
 const ok=name=>{const it=by[name];if(!it||chosen.some(x=>x.id===it.id))return false;
  if(kind!=='enchanter'&&F.misfit(prof,it,18,chosen))return false;if(inv&&chosen.some(b=>inv.conflicts(it.id,b.id,E.ITEMS)))return false;return true;};
 const add=(name,reason)=>{if(chosen.length>=5||!ok(name))return false;chosen.push(by[name]);why[by[name].id]=reason;return true;};
 const kindName={tank:'tanks',fighter:'fighters',apFighter:'magic damage fighters',mage:'mages',apAssassin:'magic damage assassins',adAssassin:'assassins',marksman:'marksmen',onhit:'on-hit attackers',apOnhit:'on-hit mages',critFighter:'crit fighters',enchanter:'enchanters'}[kind]||'this class';
 const metaRow=metaFor(c.portrait,role);
 if(metaRow)return metaPlan({c,role,kind,kindName,prof,plan,by,inv,foes,nAD,nAP,healers,tanks,ccHeavy,crits,names,metaRow});
 // Slots 1 and 2: the class core.
 const core=plan.items.filter(n=>ok(n)).slice(0,2);
 for(const n of core)add(n,`Core item for ${kindName} like ${c.name}${chosen.length===0?': buy it first':''}`);
 // Enemy-driven swaps.
 if(foes.length){
  if(healers.length){const gw=`Grievous Wounds cuts healing from ${names(healers)}`;
   if(kind==='tank'){const t=chosen.find(x=>x.name==='Thornmail');if(t)why[t.id]+=`; its Grievous Wounds cuts healing from ${names(healers)}`;else add('Thornmail',gw)||add('Chempunk Chainsword',gw);}
   else add(kind==='apFighter'?'Morellonomicon':kind==='fighter'?'Chempunk Chainsword':prof.dmg==='ap'?'Morellonomicon':prof.crit?'Mortal Reminder':'Chempunk Chainsword',gw);}
  if(kind==='fighter'||kind==='apFighter'){
   // Fighters keep their damage and add one resist item for the side that hurts them most.
   const armorFirst=nAD>=nAP,opts=armorFirst?(kind==='fighter'?["Death's Dance","Randuin's Omen"]:["Zhonya's Hourglass","Randuin's Omen"]):(kind==='fighter'?["Maw of Malmortius","Spirit Visage"]:["Spirit Visage","Force of Nature"]);
   const r=foes.length===1?`${armorFirst?'Armor':'Magic resist'}: ${foes[0].c.name} deals ${armorFirst?'physical':'magic'} damage`:armorFirst?`Armor: their team deals mostly physical damage (${nAD} of ${foes.length})`:`Magic resist: their team deals mostly magic damage (${nAP} of ${foes.length})`;
   const have=chosen.find(x=>opts.includes(x.name));if(have)why[have.id]+=`; also ${r[0].toLowerCase()+r.slice(1)}`;else for(const nm of opts)if(add(nm,r))break;
  }else if(tanky){
   const armorFirst=nAD>=nAP;
   const armor=[crits.length?["Randuin's Omen",`Armor, and less crit damage from ${names(crits)}`]:null,["Frozen Heart",'Armor, and slows the attacks of physical damage dealers near you'],["Thornmail",'Armor against their physical damage'],["Sunfire Aegis",'Armor and health against their physical damage'],["Dead Man's Plate",'Armor and health against their physical damage']].filter(Boolean);
   const mr=[["Force of Nature",'Magic resist against their magic damage'],["Kaenic Rookern",'A shield and magic resist against their magic damage'],["Spirit Visage",'Magic resist, and boosts your own healing'],["Abyssal Mask",'Magic resist, and your team deals more magic damage near you']];
   const order=armorFirst?[...armor,...mr]:[...mr,...armor];
   const why1=foes.length===1?`${foes[0].c.name} deals ${armorFirst?'physical':'magic'} damage`:armorFirst?`their team deals mostly physical damage (${nAD} of ${foes.length})`:`their team deals mostly magic damage (${nAP} of ${foes.length})`;
   if(foes.length>=2&&Math.abs(nAD-nAP)<=1)add("Jak'Sho, The Protean",`Armor and magic resist: their damage is mixed (${nAD} physical, ${nAP} magic)`);
   const lopsided=Math.abs(nAD-nAP)>=3,cap=lopsided?5:4,first=armorFirst?armor:mr,second=armorFirst?mr:armor;
   for(const [nm,r] of first){if(chosen.length>=cap)break;add(nm,`${r}: ${why1}`);}
   if(!lopsided)for(const [nm,r] of second){if(chosen.length>=5)break;add(nm,`${r}: some of their damage is ${armorFirst?'magic':'physical'} too`);}
  }else{
   if(tanks.length>=2){if(prof.dmg==='ap')add('Void Staff',`Magic penetration against their tanks (${names(tanks)})`);else add(prof.crit?"Lord Dominik's Regards":"Serylda's Grudge",`Armor penetration against their tanks (${names(tanks)})`)||add('Black Cleaver',`Shreds armor on their tanks (${names(tanks)})`);}
   const safety=prof.dmg==='ap'?(nAD>nAP?["Zhonya's Hourglass",`Armor and a stasis to survive their physical damage dealers`]:["Banshee's Veil",`Magic resist and a spell shield against their magic damage`])
    :(nAP>nAD&&prof.melee?["Maw of Malmortius",'Magic resist and a shield against their magic damage']:["Guardian Angel",'A second life, so their divers and assassins have to kill you twice']);
   const keep=chosen.length;add(safety[0],safety[1]);if(chosen.length>keep){const last=chosen.pop();const fill=plan.items.filter(n=>ok(n));for(const nm of fill){if(chosen.length>=4)break;if(nm!==last.name)add(nm,`Core damage item for ${kindName}`);}chosen.push(last);}
  }
 }else if(tanky&&teamTanks===0&&team.length){
  // No enemies entered: a tank that is the team's only frontline buys a mix of resists.
  add("Jak'Sho, The Protean",'Armor and magic resist: you are the only frontline for your team');
 }
 // Fill the rest from the class build.
 for(const n of plan.items){if(chosen.length>=5)break;add(n,`Usual item for ${kindName}`);}
 // Boots.
 let boots=plan.boots,bootWhy=`Usual boots for ${kindName}`;
 if(foes.length&&kind!=='enchanter'&&kind!=='marksman'&&kind!=='onhit'&&kind!=='mage'){
  if(ccHeavy>=3||nAP>=nAD+2){boots='mercs';bootWhy=ccHeavy>=3?`Shorter stuns and slows: ${ccHeavy} enemies have a lot of crowd control`:`Magic resist: their team deals mostly magic damage`;}
  else if(nAD>=nAP+2&&(tanky||prof.melee)){boots='steelcaps';bootWhy=`Armor and less basic attack damage: their team deals mostly physical damage`;}}
 const slots=[];
 const item=(it,n)=>({slot:n,id:it.id,name:it.name,what:WHAT[it.name]||statLine(it),why:why[it.id]});
 chosen.forEach((it,i)=>{if(i===1)slots.push({slot:0,boots,name:BOOT_NAME[boots]||boots,what:BOOT_WHAT[boots]||'',why:bootWhy});slots.push(item(it,0));});
 if(chosen.length<2)slots.push({slot:0,boots,name:BOOT_NAME[boots]||boots,what:BOOT_WHAT[boots]||'',why:bootWhy});
 slots.forEach((x,i)=>x.slot=i+1);
 return {kind,slots,basedOnEnemies:foes.length>0,source:'rules'};
}
// Meta strength from the same Riot match data: win rate in this position this patch, pulled toward 50%
// when there are few games (50 games' worth of a 50% prior), and the lane matchup when there are 10+ games.
function metaRowAny(portrait,role){const M=META(),b=M&&M.builds||{};const key=Object.keys(b).find(k=>k.toLowerCase()===String(portrait).toLowerCase());return key?b[key][role]||null:null;}
const metaKeyOf=portrait=>{const b=(META()||{}).builds||{};return Object.keys(b).find(k=>k.toLowerCase()===String(portrait).toLowerCase())||portrait;};
function metaStrength(id,role,laneFoe){const C=byId(),c=C[id];if(!c)return null;const M=META();if(!M||!M.games)return null;
 const r=metaRowAny(c.portrait,role);const g=r?r.games:0,w=r&&r.winRate!=null?r.winRate*g/100:0;
 const wr=(w+25)/(g+50)*100,share=M.games?g/M.games*100:0;
 let score=clamp(50+(wr-50)*5,0,100);const reasons=[];
 if(g>=META_MIN_GAMES)reasons.push(`Meta: wins ${r.winRate}% of ${g} high-rank games in this position (patch ${M.patch})`);
 let lane=null;if(laneFoe&&r&&r.vs){const f=C[laneFoe],v=f&&r.vs[metaKeyOf(f.portrait)];
  if(v&&v[0]>=10){lane={games:v[0],winRate:Math.round(v[1]/v[0]*1000)/10};const lwr=(v[1]+10)/(v[0]+20)*100;score=clamp(.6*score+.4*(50+(lwr-50)*5),0,100);reasons.push(`Meta: wins ${lane.winRate}% of ${v[0]} high-rank games against ${f.name}`);}}
 return {score,games:g,winRate:r?r.winRate:null,pickShare:share,lane,reasons};}
// Meta rune pages: the two pages high-rank players use most with this champion in this position.
const RUNES=()=>root.LabRunes||req('./data/runes_catalog.js')||{styles:{},perks:{},shards:{}};
function runePages(id,role){const c=byId()[id];if(!c)return null;const r=metaRowAny(c.portrait,role),M=META()||{};
 if(!r||r.games<META_MIN_GAMES||!Array.isArray(r.runes)||!r.runes.length)return null;const R=RUNES();
 const pages=[];for(const [sig,pct,n] of r.runes){const m=/^(\d+):([\d,]+)\|(\d+):([\d,]+)\|([\d,]+)$/.exec(sig);if(!m)continue;
  const perk=x=>R.perks[x]?{id:+x,name:R.perks[x].name,icon:R.perks[x].icon}:null,style=x=>R.styles[x]?{id:+x,name:R.styles[x].name,icon:R.styles[x].icon}:null;
  const prim=m[2].split(',').map(perk),sec=m[4].split(',').map(perk);if(prim.some(x=>!x)||sec.some(x=>!x)||!style(m[1])||!style(m[3]))continue;
  pages.push({pct,games:n,keystone:prim[0],primary:{style:style(m[1]),runes:prim.slice(1)},secondary:{style:style(m[3]),runes:sec},shards:m[5].split(',').map(x=>R.shards[x]||'Shard '+x)});}
 return pages.length?{pages,games:r.games,patch:M.patch}:null;}
/* opts: {role, allies:[ids], enemies:[ids], lane:id or '', exclude:[ids], limit}
 * Returns {picks:[{id,name,score,lane,team,vsTeam,laneRows,vsRows,reasons,setup}], considered, skipped} */
function realPick(id,role){const d=info(id);if(!d)return false;if(d.pos[0]===POSITIONS[role])return true;const c=byId()[id],r=c&&metaRowAny(c.portrait,role);return !!(r&&r.games>=META_MIN_GAMES);}
function rank(opts){
 const role=POSITIONS[opts.role]?opts.role:'mid',allies=(opts.allies||[]).filter(Boolean),enemies=(opts.enemies||[]).filter(Boolean);
 const lane=opts.lane&&enemies.includes(opts.lane)?opts.lane:enemies.find(e=>plays(e,role))||'';
 const taken=new Set([...allies,...enemies,...(opts.exclude||[])]);
 if(!allies.length&&!enemies.length)return {picks:[],all:[],lane:'',considered:0,skipped:0,role};
 // Your own champion pool for this position (any champion you put there counts, even off-position).
 const own=Array.isArray(opts.pool)&&opts.pool.length;
 const pool=(own?opts.pool:E.ROSTER_LIST.map(c=>c.id)).filter(id=>A.MODELS[id]&&(own||plays(id,role))&&!taken.has(id));
 // Keep to champions whose main position this is, or who are played here in high-rank games (no Yasuo bot
 // just because he wins a standing duel), when that leaves enough choice. opts.anyPosition turns this off.
 if(!opts.anyPosition&&!own){const main=pool.filter(id=>realPick(id,role));if(main.length>=5)pool.splice(0,pool.length,...main);}
 const others=enemies.filter(e=>e!==lane),C=byId(),out=[];let skipped=0;
 for(const id of pool){
  const laneRows=lane?LANE_MINUTES.map(m=>duelAt(id,lane,m,role,role)).filter(Boolean):[];
  const vsRows=others.map(e=>{const r=duelAt(id,e,TEAM_MINUTE,role,'none');return r?{...r,vs:e}:null;}).filter(Boolean);
  if(enemies.length&&!laneRows.length&&!vsRows.length){skipped++;continue;}
  const laneScore=laneRows.length?50+avg(laneRows.map(r=>r.margin))/2:50,vsScore=vsRows.length?50+avg(vsRows.map(r=>r.margin))/2:50;
  const tf=teamFit(id,allies);
  // Only the parts that have something to go on count; their weights are scaled back up to 100%.
  const ms=metaStrength(id,role,lane);
  // Lane 25%, your team 25%, the enemy team 40% (duels 20%, teamfight 20%); meta is a small tiebreaker. A lane win can still lose the game.
  const fight=teamfight(id,allies,enemies);
  const parts=[[laneRows.length,.25,laneScore],[allies.length,.25,tf.score],[vsRows.length,.2,vsScore],[fight?1:0,.2,fight?fight.score:50],[ms?1:0,.1,ms?ms.score:50]].filter(x=>x[0]);
  const wsum=parts.reduce((a,x)=>a+x[1],0),score=wsum?parts.reduce((a,x)=>a+x[1]*x[2],0)/wsum:50;
  const reasons=[];if(laneRows.length)reasons.push(laneText(laneRows)+` against ${C[lane].name}`);
  reasons.push(...tf.reasons);if(fight)reasons.push(...fight.reasons);if(ms)reasons.push(...ms.reasons);
  const beats=vsRows.filter(r=>r.margin>0).map(r=>C[r.vs].name),loses=vsRows.filter(r=>r.margin<0).map(r=>C[r.vs].name);
  if(beats.length)reasons.push(`Wins 1v1 at minute ${TEAM_MINUTE} against ${beats.join(', ')}`);
  if(loses.length)reasons.push(`Loses 1v1 at minute ${TEAM_MINUTE} against ${loses.join(', ')}`);
  const c=C[id],typ=O.typicalSetup(c.portrait,(E.threatStats(id)||{}).melee,role),b=F.typicalBuild(c.portrait,(E.threatStats(id)||{}).melee,35,E.ITEMS);
  out.push({id,name:c.name,portrait:c.portrait,score,lane:laneRows.length?laneScore:null,team:allies.length?tf.score:null,vsTeam:vsRows.length?vsScore:null,fight:fight?fight.score:null,meta:ms?ms.score:null,metaInfo:ms,laneRows,vsRows,reasons,
   runes:runePages(id,role),setup:{keystone:typ.keystone,damageRune:typ.damageRune,spells:typ.spells,why:typ.why,items:b.items,boots:b.boots},plan:itemPlan(id,role,allies,enemies)});}
 out.sort((a,b)=>b.score-a.score);
 return {picks:out.slice(0,opts.limit||5),all:out,lane,considered:pool.length,skipped,role,teamOnly:!enemies.length,fromPool:!!own};
}

/* A whole team from what is known so far (even one enemy pick): one champion for every position that is
 * still open, chosen in turn so each pick also fits the picks before it. Each enemy is treated as the
 * lane opponent of the first open position it plays. Returns the best pick and two alternates per position. */
const ms0=p=>p.meta!=null?'Picked on meta strength: no big gap left in your team':'Balanced fit: no big gap left in your team to fill';
const TEAM_ORDER=['bot','support','jungle','mid','top'];
function suggestTeam(opts){
 const allies=(opts.allies||[]).filter(Boolean),enemies=(opts.enemies||[]).filter(Boolean),C=byId();
 const filled=new Set(),mine={};
 for(const a of allies){const r=TEAM_ORDER.find(x=>plays(a,x)&&!filled.has(x));if(r){filled.add(r);mine[r]=a;}}
 const foeLane={},used=new Set();for(const r of TEAM_ORDER)for(const e of enemies)if(!used.has(e)&&plays(e,r)){foeLane[r]=e;used.add(e);break;}
 const team=[...allies],rows=[];
 for(const role of TEAM_ORDER){
  if(mine[role]){rows.push({role,fixed:true,pick:{id:mine[role],name:C[mine[role]].name,portrait:C[mine[role]].portrait}});continue;}
  const lane=foeLane[role]||'';
  const r=rank({mainOnly:true,role,allies:team,enemies:lane?[lane]:enemies.slice(0,1).filter(e=>plays(e,role)),lane,exclude:[...team,...enemies],limit:3,pool:opts.pool&&opts.pool[role]});
  // Other enemies count through the team score and the meta, not through extra duels, to keep this quick.
  if(!r.picks.length){rows.push({role,pick:null,alternates:[]});continue;}
  for(const p of r.picks)if(!p.reasons.length)p.reasons.push(ms0(p));
  team.push(r.picks[0].id);rows.push({role,lane,pick:r.picks[0],alternates:r.picks.slice(1,3)});}
 return {rows,enemies,metaGames:(META()||{}).games||0,metaPatch:(META()||{}).patch||null};
}

/* Matchup lookup: high-rank games between two champions in one position (from Riot match data, both
 * directions merged), and this site's own duel at minutes 5, 10, 15 and 25 with typical builds. */
function matchup(a,b,role){const C=byId();if(!C[a]||!C[b])return null;
 const ra=metaRowAny(C[a].portrait,role),rb=metaRowAny(C[b].portrait,role);
 const va=ra&&ra.vs&&ra.vs[metaKeyOf(C[b].portrait)],vb=rb&&rb.vs&&rb.vs[metaKeyOf(C[a].portrait)];
 // Each game is counted once from each side, so either direction alone is enough; prefer the larger.
 let games=0,winsA=0;if(va&&(!vb||va[0]>=vb[0])){games=va[0];winsA=va[1];}else if(vb){games=vb[0];winsA=vb[0]-vb[1];}
 const M=META()||{};
 return {a,b,role,meta:games?{games,winRate:Math.round(winsA/games*1000)/10,patch:M.patch}:null,metaGames:M.games||0,
  aOverall:ra&&ra.games?{games:ra.games,winRate:ra.winRate}:null,bOverall:rb&&rb.games?{games:rb.games,winRate:rb.winRate}:null,
  duels:LANE_MINUTES.map(m=>duelAt(a,b,m,role,role)).filter(Boolean)};}

/* Ban suggestions: champions that beat your team's picks 1v1 in their positions, beat your own best picks
 * for your position, or are strong in high-rank games this patch. */
function suggestBans(opts){const role=POSITIONS[opts.role]?opts.role:'mid',C=byId();
 const allies=(opts.allies||[]).filter(Boolean),enemies=(opts.enemies||[]).filter(Boolean);
 const allyRole={},used=new Set();for(const a of allies){const r=['top','jungle','mid','bot','support'].find(x=>plays(a,x)&&!used.has(x)&&x!==role);if(r){allyRole[a]=r;used.add(r);}}
 const mine=rank({role,allies,enemies,limit:3,pool:opts.pool}).picks.map(p=>p.id);
 const out=[];
 for(const c of E.ROSTER_LIST){const x=c.id;if(!A.MODELS[x]||allies.includes(x)||enemies.includes(x)||mine.includes(x))continue;
  let threat=0;const reasons=[];
  for(const a of allies){const r=allyRole[a];if(!r||!(info(x)||{pos:[]}).pos.slice(0,2).includes(POSITIONS[r]))continue;const d=duelAt(x,a,TEAM_MINUTE,r,r);if(d&&d.margin>0){threat+=d.margin/2;reasons.push(`Beats your ${C[a].name} 1v1 at minute ${TEAM_MINUTE}`);}
   const ra=metaRowAny(C[a].portrait,r),v=ra&&ra.vs&&ra.vs[metaKeyOf(c.portrait)];if(v&&v[0]>=10&&v[1]/v[0]<.47){threat+=(50-v[1]/v[0]*100)*2;reasons.push(`Your ${C[a].name} wins only ${Math.round(v[1]/v[0]*100)}% against it in ${v[0]} high-rank games`);}}
  if(realPick(x,role)&&mine.length){const rows=mine.map(m=>duelAt(x,m,TEAM_MINUTE,role,role)).filter(Boolean),beat=rows.filter(r=>r.margin>0).length;
   if(beat>=2){threat+=avg(rows.map(r=>r.margin))/2+10*beat;reasons.push(`Beats ${beat} of your best ${POSITIONS[role].toLowerCase()} picks (${mine.map(m=>C[m].name).join(', ')}) 1v1`);}}
  const d=info(x),mainRole=d&&Object.keys(POSITIONS).find(k=>POSITIONS[k]===d.pos[0]),ms=mainRole?metaStrength(x,mainRole,''):null;
  if(ms&&ms.games>=META_MIN_GAMES&&ms.score>60){threat+=(ms.score-50)/2;reasons.push(`Strong this patch: wins ${ms.winRate}% of ${ms.games} high-rank games`);}
  if(threat>0&&reasons.length)out.push({id:x,name:c.name,portrait:c.portrait,threat,reasons});}
 out.sort((p,q)=>q.threat-p.threat);
 return {bans:out.slice(0,opts.limit||5),role,mine};}

/* Bot lane 2v2: an estimate built from the four 1v1 duels between the two duos at one game minute.
 * Each 1v1 gives how fast one champion takes health off the other (after healing); the 2v2 then runs
 * with both sides focusing whichever enemy they can kill fastest. Crowd control between the four,
 * peel, ally shields and heals, and positioning are not modeled, and the result says so. */
function pairRate(x,y,minute,rx,ry){const C=byId(),a=C[x],b=C[y];if(!a||!b)return null;
 const L=F.levelAt(minute),ta=F.typicalBuild(a.portrait,(E.threatStats(x)||{}).melee,minute,E.ITEMS),tb=F.typicalBuild(b.portrait,(E.threatStats(y)||{}).melee,minute,E.ITEMS);
 const build=[...ta.items,...(ta.boots?['boot:'+ta.boots]:[])];while(build.length<6)build.push('none');
 const s={...E.DEFAULT,player:x,opponent:y,playerPicked:true,opponentPicked:true,level:L,veigarLevel:L,enemyLevelLinked:true,ap:0,enemyBonusAd:0,base:'none',test:'none',hpPct:100,enemyHpPct:100,
  runes:{},playerRole:rx,enemyRole:ry,build,sharedItems:build.slice(0,5),enemyItems:[...tb.items,...(tb.boots?['boot:'+tb.boots]:[])]};
 Object.assign(s,A.autoRanks(y,L));let d=null;try{d=O.duel(s,'none');}catch(e){d=null;}
 if(!d||!d.ready||!(d.time>0))return null;
 return {xHp:d.yourMaxHp,yHp:d.foeMaxHp,xToY:Math.max(0,d.foeMaxHp-d.foeHp)/d.time,yToX:Math.max(0,d.yourMaxHp-d.yourHp)/d.time,level:L};}
function botDuo(opts){const C=byId(),you=opts.you||[],foe=opts.foe||[],minute=opts.minute||10;
 if(you.length!==2||foe.length!==2||[...you,...foe].some(id=>!C[id]))return {ready:false,reason:'Pick all four champions.'};
 const roles=['bot','support'],hp={},rate={};
 for(let i=0;i<2;i++)for(let j=0;j<2;j++){const r=pairRate(you[i],foe[j],minute,roles[i],roles[j]);
  if(!r)return {ready:false,reason:`The ${C[you[i]].name} vs ${C[foe[j]].name} duel is not modeled, so no 2v2 estimate is shown.`};
  hp[you[i]]=r.xHp;hp[foe[j]]=r.yHp;rate[you[i]+'>'+foe[j]]=r.xToY;rate[foe[j]+'>'+you[i]]=r.yToX;}
 const max={...hp},alive=new Set([...you,...foe]),events=[];let t=0;const dt=.05;
 const pickTarget=(side,other)=>{const live=other.filter(o=>alive.has(o));if(!live.length)return null;
  return live.reduce((best,o)=>{const dps=side.filter(a=>alive.has(a)).reduce((s2,a)=>s2+rate[a+'>'+o],0);const tt=dps>0?hp[o]/dps:Infinity;return !best||tt<best.tt?{o,tt}:best;},null).o;};
 while(t<30&&you.some(a=>alive.has(a))&&foe.some(a=>alive.has(a))){
  const ty=pickTarget(you,foe),tf=pickTarget(foe,you),dmg={};
  for(const a of you)if(alive.has(a)&&ty)dmg[ty]=(dmg[ty]||0)+rate[a+'>'+ty]*dt;
  for(const a of foe)if(alive.has(a)&&tf)dmg[tf]=(dmg[tf]||0)+rate[a+'>'+tf]*dt;
  t+=dt;for(const [k,v] of Object.entries(dmg)){hp[k]-=v;if(hp[k]<=0&&alive.has(k)){alive.delete(k);events.push({t:Math.round(t*10)/10,id:k,name:C[k].name,side:you.includes(k)?'you':'enemy'});}}}
 const youAlive=you.some(a=>alive.has(a)),foeAlive=foe.some(a=>alive.has(a));
 const winner=youAlive&&!foeAlive?'you':foeAlive&&!youAlive?'enemy':'none';
 return {ready:true,minute,level:F.levelAt(minute),winner,time:Math.round(t*10)/10,events,
  left:[...you,...foe].map(id=>({id,name:C[id].name,side:you.includes(id)?'you':'enemy',hpPct:Math.max(0,Math.round(hp[id]/max[id]*100))})),
  rates:Object.fromEntries(Object.entries(rate).map(([k,v])=>[k,Math.round(v)]))};}

/* Patch change alerts: what moved for each champion between the previous patch and this one in
 * high-rank games (win rate, most built item, keystone, how often it is played), plus champions whose
 * ability numbers changed on the League Wiki since this site last checked them. */
function patchAlerts(){const M=META()||{},P=playerPatch(root.LabMetaPrev||req('./data/meta_prev.js')||{}),C=byId(),out=[];
 const byPortrait={};for(const c of E.ROSTER_LIST)byPortrait[c.portrait.toLowerCase()]=c;
 const R=RUNES(),itemName=dd=>{const it=Object.values(E.ITEMS).find(x=>x&&x.dd===dd);return it?it.name:'item '+dd;};
 const ks=r=>r&&r.runes&&r.runes[0]?(R.perks[r.runes[0][0].split(':')[1].split(',')[0]]||{}).name:null;
 if(P.patch&&M.patch&&P.patch!==M.patch)for(const [champ,ps] of Object.entries(M.builds||{})){const c=byPortrait[champ.toLowerCase()];if(!c)continue;
  const prevKey=Object.keys(P.builds||{}).find(k=>k.toLowerCase()===champ.toLowerCase());
  for(const [role,r] of Object.entries(ps)){if(r.games<15)continue;const q=prevKey&&P.builds[prevKey][role],notes=[];let w=0;
   const shareNow=r.games/(M.games||1)*100,sharePrev=q?q.games/(P.games||1)*100:0;
   if(!q||q.games<5){if(r.games>=20){notes.push(`Now played in this position: ${r.games} high-rank games this patch, almost none last patch`);w+=6;}}
   else{const d=Math.round((r.winRate-q.winRate)*10)/10;
    if(q.games>=20&&Math.abs(d)>=2.5){notes.push(`Win rate ${d>0?'up':'down'} from ${q.winRate}% to ${r.winRate}%`);w+=Math.abs(d);}
    if(sharePrev>0&&(shareNow/sharePrev>=1.6||shareNow/sharePrev<=.6)&&q.games>=10){notes.push(`Played ${shareNow>sharePrev?'more':'less'} often: in ${shareNow.toFixed(1)}% of games, was ${sharePrev.toFixed(1)}%`);w+=2;}
    const a=r.items&&r.items[0],b=q.items&&q.items[0];if(a&&b&&a[0]!==b[0]&&r.games>=20){notes.push(`Most built item changed from ${itemName(b[0])} to ${itemName(a[0])}`);w+=3;}
    const k1=ks(r),k0=ks(q);if(k1&&k0&&k1!==k0&&r.games>=20){notes.push(`Most used keystone changed from ${k0} to ${k1}`);w+=3;}}
   if(notes.length)out.push({id:c.id,name:c.name,portrait:c.portrait,role,notes,weight:w});}}
 const REV=(root.LabAbilityReview&&root.LabAbilityReview.changed)||(()=>{try{return req('./data/ability_review.js').changed;}catch(e){return {};}})()||{};
 const wiki=Object.entries(REV).filter(([id])=>C[id]).map(([id,names])=>({id,name:C[id].name,portrait:C[id].portrait,abilities:names}));
 out.sort((x,y)=>y.weight-x.weight);
 return {patch:M.patch||null,prevPatch:P.patch||null,ready:!!(P.patch&&M.patch&&P.patch!==M.patch),alerts:out,wiki};}

/* Power spikes: how strong a champion is through the game in this site's duels (average result against
 * the champions most played in its position, with typical builds and levels at each minute), what
 * changed at each jump (a level or a finished item), and high-rank win rates by game length. */
const SPIKE_MINUTES=[3,6,9,12,15,20,25,30,35];
function powerSpikes(id,role,opts={}){const C=byId(),c=C[id];if(!c)return null;
 const M=META()||{},keyOf=x=>metaKeyOf(x);
 let opps=E.ROSTER_LIST.filter(o=>o.id!==id&&A.MODELS[o.id]&&realPick(o.id,role)).map(o=>({id:o.id,g:(metaRowAny(o.portrait,role)||{}).games||0}));
 opps.sort((a,b)=>b.g-a.g||a.id.localeCompare(b.id));opps=opps.slice(0,opts.opponents||8).map(o=>o.id);
 const melee=(E.threatStats(id)||{}).melee;
 const points=SPIKE_MINUTES.map(m=>{const rows=opps.map(o=>duelAt(id,o,m,role,role)).filter(Boolean);const b=F.typicalBuild(c.portrait,melee,m,E.ITEMS);
  return {minute:m,level:F.levelAt(m),score:rows.length?Math.round(50+avg(rows.map(r=>r.margin))/2):null,wins:rows.filter(r=>r.margin>0).length,of:rows.length,items:b.items.slice()};}).filter(p=>p.score!=null);
 const spikes=[];for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],jump=b.score-a.score;if(jump<6)continue;
  const why=[];for(const L of [6,11,16])if(a.level<L&&b.level>=L)why.push(`level ${L} (ultimate rank up)`);
  const newItems=b.items.filter(x=>!a.items.includes(x)).map(x=>E.ITEMS[x]&&E.ITEMS[x].name).filter(Boolean);if(newItems.length)why.push(`finishes ${newItems.join(' and ')}`);
  if(!why.length)why.push(`levels ${a.level} to ${b.level}`);
  spikes.push({from:a.minute,to:b.minute,jump,why});}
 spikes.sort((x,y)=>y.jump-x.jump);
 const best=points.reduce((x,y)=>!x||y.score>x.score?y:x,null);
 const r=metaRowAny(c.portrait,role),bl=r&&r.byLength;let byLength=null;
 if(bl){const t=Object.values(bl).reduce((a,v)=>a+v[0],0);if(t>=META_MIN_GAMES)byLength=['early','mid','late'].filter(k=>bl[k]).map(k=>({bucket:k,games:bl[k][0],winRate:Math.round(bl[k][1]/bl[k][0]*1000)/10}));}
 return {id,name:c.name,portrait:c.portrait,role,opponents:opps.map(o=>C[o].name),points,spikes:spikes.slice(0,3),best,byLength,patch:M.patch};}

/* Build for a game minute: the high-rank items (in buy order when known) when there are enough games,
 * otherwise the class rule of thumb; bought with the same rough laner income as typicalBuild. */
function buildAt(id,role,minute){const C=byId(),c=C[id];if(!c)return null;const melee=(E.threatStats(id)||{}).melee;
 const row=metaFor(c.portrait,role);const L=F.levelAt(minute);
 if(!row||!row.items||!row.items.length){const b=F.typicalBuild(c.portrait,melee,minute,E.ITEMS);return {...b,source:'rules'};}
 const byDd={};for(const it of Object.values(E.ITEMS))if(it&&it.dd&&!byDd[it.dd])byDd[it.dd]=it;
 const inv=root.LabInventory||req('./inventory.js');
 let list=row.items.map(([dd,pct])=>({it:byDd[dd],pct,ord:row.order&&row.order[dd]})).filter(x=>x.it);
 if(list.filter(x=>x.ord!=null).length>=3)list.sort((a,b)=>(a.ord??99)-(b.ord??99));
 const mb=(row.boots||[]).find(([dd])=>DD_BOOT[dd]);const bootsKey=mb?DD_BOOT[mb[0]]:F.BUILDS[F.buildKind(F.profile(c.portrait,melee))].boots;
 let left=F.goldAt(minute),boots=null;const bought=[];
 for(const {it} of list){if(bought.length>=5)break;if(bought.some(b=>b.id===it.id||(inv&&inv.conflicts(it.id,b.id,E.ITEMS))))continue;if(it.cost>left)break;left-=it.cost;bought.push(it);
  if(!boots&&left>=F.BOOTS_GOLD){boots=bootsKey;left-=F.BOOTS_GOLD;}}
 if(!boots&&!bought.length&&left>=F.BOOTS_GOLD){boots=bootsKey;left-=F.BOOTS_GOLD;}
 return {minute,level:L,items:bought.map(x=>x.id),boots,left,source:'meta',games:row.games,patch:row.patch};}

/* The two items worth comparing in a matchup: your usual first item, and the best counter pick against
 * this enemy (from the draft item plan with this one enemy), each with why. */
function matchupItems(me,foe,role){const plan=itemPlan(me,role,[],[foe]);if(!plan)return null;
 const items=plan.slots.filter(x=>x.id);if(!items.length)return null;
 const core=items[0];let alt=items.find(x=>x.counter)||items.find(x=>x!==core&&/Also good here/.test(x.why))||items.find(x=>x!==core&&!/^(Core item|Usual item|Meta:|Core damage)/.test(x.why))||items[1];
 if(!alt||alt.id===core.id)return {core,alt:null,source:plan.source};
 return {core,alt,source:plan.source};}
/* Plain words for a power curve: "Strong early", "Scales late" and so on. */
function plainLabels(sp){if(!sp||!sp.points.length)return [];const pts=sp.points,at=ms=>{const v=pts.filter(p=>ms.includes(p.minute)).map(p=>p.score);return v.length?avg(v):null;};
 const early=at([3,6,9]),late=at([25,30,35]),all=avg(pts.map(p=>p.score)),out=[];
 if(early!=null&&late!=null){if(late-early>=8)out.push('Scales late');else if(early-late>=8)out.push('Strong early, falls off');else out.push('Even through the game');}
 if(all>=58)out.push('Wins most 1v1s');else if(all<=42)out.push('Weak in 1v1s: needs the team');
 const top=sp.spikes[0];if(top)out.push(`Big spike: minute ${top.to}`);
 return out;}
/* Who gives a champion trouble in a position, and who it beats: high-rank lane results (10+ games)
 * first, then this site's duel at minutes 10 and 20 against the champions played there. */
function counters(id,role,opts={}){const C=byId(),c=C[id];if(!c)return null;const r=metaRowAny(c.portrait,role);
 const opp=E.ROSTER_LIST.filter(o=>o.id!==id&&A.MODELS[o.id]&&realPick(o.id,role)).map(o=>o.id);
 const rows=[];for(const o of opp){const k=metaKeyOf(C[o].portrait),v=r&&r.vs&&r.vs[k];
  const d=[10,20].map(m=>duelAt(id,o,m,role,role)).filter(Boolean);const duel=d.length?avg(d.map(x=>x.margin)):null;
  let score=duel==null?0:duel/2,why=[];
  if(duel!=null)why.push(duel<0?`loses the 1v1 at minutes 10 and 20 in this site's duels`:`wins the 1v1 at minutes 10 and 20 in this site's duels`);
  if(v&&v[0]>=10){const wr=v[1]/v[0]*100;score=score*.4+(wr-50)*1.5;why.unshift(`${c.name} wins ${Math.round(wr)}% of ${v[0]} high-rank games against it`);}
  if(duel==null&&!(v&&v[0]>=10))continue;rows.push({id:o,name:C[o].name,portrait:C[o].portrait,score,why});}
 rows.sort((a,b)=>a.score-b.score);const n=opts.limit||5;
 return {trouble:rows.slice(0,n).filter(x=>x.score<0),easy:rows.slice(-n).reverse().filter(x=>x.score>0),checked:rows.length};}

/* ---- Build paths, what to buy next, and the enemy team in short. ---- */
// Recipes and prices come from Riot's Data Dragon item list for this patch (data/items_catalog.js).
const CAT=()=>root.LabItemCatalog||req('./data/items_catalog.js')||{ITEMS:[],PARTS:{},BOOTS:{}};
const BOOT_DD={steelcaps:3047,mercs:3111,sorcs:3020,berserkers:3006,lucidity:3158,swiftness:3009};
function recipeOf(dd){dd=Number(dd);const K=CAT(),it=(K.ITEMS||[]).find(x=>x.dd===dd);
 if(it)return {dd,name:it.name,cost:it.cost,from:it.from||[]};const p=(K.PARTS||{})[dd]||(K.BOOTS||{})[dd];return p?{dd,name:p.name,cost:p.cost,from:p.from||[]}:null;}
function ddOf(ref){if(typeof ref==='number')return ref;const s=String(ref||'');if(s.startsWith('boot:'))return BOOT_DD[s.slice(5)]||null;
 if(/^i?\d+$/.test(s)&&!E.ITEMS[s])return Number(s.replace('i',''));const it=E.ITEMS[s];return it&&it.dd?it.dd:null;}
// Cheap parts first: each part's own parts (cheapest first), then the gold to combine them.
// owned: a Map of dd -> count of parts you already hold; those steps are marked "have" and cost nothing.
function buildPath(ref,owned){const dd=ddOf(ref),top=dd&&recipeOf(dd);if(!top)return null;const have=new Map(owned||[]);const steps=[];
 const walk=(r,isTop)=>{if(!isTop&&have.get(r.dd)>0){have.set(r.dd,have.get(r.dd)-1);steps.push({dd:r.dd,name:r.name,cost:r.cost,kind:'have'});return steps.length-1;}
  const parts=(r.from||[]).map(recipeOf).filter(Boolean).sort((a,b)=>a.cost-b.cost||a.name.localeCompare(b.name));
  if(!parts.length){steps.push({dd:r.dd,name:r.name,cost:r.cost,kind:'part'});return steps.length-1;}
  const kids=parts.map(p=>walk(p,false));const combine=r.cost-parts.reduce((a,p)=>a+p.cost,0);
  steps.push({dd:r.dd,name:r.name,cost:Math.max(0,combine),kind:'combine',total:r.cost,kids});return steps.length-1;};
 walk(top,true);
 // Order: parts you hold, then the cheapest parts, and each combine as soon as its parts are in.
 const leaves=steps.map((x,i)=>i).filter(i=>steps[i].kind!=='combine').sort((a,b)=>(steps[a].kind==='have'?-1:0)-(steps[b].kind==='have'?-1:0)||steps[a].cost-steps[b].cost||a-b);
 const order=[],placed=new Set();const flush=()=>{let more=true;while(more){more=false;steps.forEach((x,i)=>{if(x.kind==='combine'&&!placed.has(i)&&x.kids.every(k=>placed.has(k))){placed.add(i);order.push(i);more=true;}});}};
 for(const i of leaves){placed.add(i);order.push(i);flush();}
 const pos=new Map(order.map((i,n)=>[i,n]));const out=order.map(i=>steps[i].kind==='combine'?{...steps[i],kids:steps[i].kids.map(k=>pos.get(k))}:steps[i]);
 const left=out.filter(x=>x.kind!=='have').reduce((a,x)=>a+x.cost,0);
 return {dd,name:top.name,cost:top.cost,steps:out,left};}
const countMap=list=>{const m=new Map();for(const d of list)if(d)m.set(d,(m.get(d)||0)+1);return m;};
/* What to buy next: the next item in your usual build (high-rank meta when there is enough data,
 * otherwise the class build, with swaps for the enemies you name), and which parts fit your gold now. */
function nextBuy(o){const plan=itemPlan(o.me,o.role,[],(o.foes||[]).filter(Boolean));if(!plan)return null;
 const K=CAT(),bootsDd=new Set(Object.keys(K.BOOTS||{}).map(Number).filter(d=>d!==1001));
 const haveDd=(o.have||[]).map(ddOf).filter(Boolean),gold=Math.max(0,Math.floor(Number(o.gold)||0));
 const finished=new Set(haveDd.filter(d=>{const r=recipeOf(d);return r&&!(K.PARTS||{})[d]&&d!==1001;}));
 const hasBoots=haveDd.some(d=>bootsDd.has(d));
 const slots=plan.slots.map(x=>({...x,dd:x.boots?BOOT_DD[x.boots]:ddOf(x.id)})).filter(x=>x.dd);
 const done=slots.filter(x=>x.boots?hasBoots:finished.has(x.dd));
 const todo=slots.filter(x=>!(x.boots?hasBoots:finished.has(x.dd)));
 const base={plan:slots.map(x=>({name:x.name,done:done.includes(x)})),source:plan.source,gold};
 if(!todo.length)return {...base,finished:true};
 const target=todo[0],path=buildPath(target.dd,countMap(haveDd.filter(d=>!finished.has(d)&&!bootsDd.has(d))));
 if(!path)return {...base,target:{name:target.name,why:target.why},path:null};
 const bought=new Set();let left=gold;
 path.steps.forEach((st,i)=>{if(st.kind==='have')return;const ready=st.kind!=='combine'||st.kids.every(k=>path.steps[k].kind==='have'||bought.has(k));
  if(ready&&st.cost<=left){bought.add(i);left-=st.cost;}});
 const steps=path.steps.map((st,i)=>({...st,buy:bought.has(i)}));const spend=gold-left;
 const complete=steps.every(x=>x.kind==='have'||x.buy);
 const next=todo[1]?{name:todo[1].name}:null;
 return {...base,target:{name:target.name,why:target.why,cost:path.cost,boots:!!target.boots},steps,spend,left,stillNeed:path.left-spend,complete,next};}
/* The enemy team in short: damage type, who wins the most 1v1s in this site's duels, crowd control,
 * healing, and when each of them gets strong (their biggest power spike). */
function enemyTeam(enemies,opts={}){const C=byId(),heal=HEALERS();
 const foes=(enemies||[]).filter(id=>C[id]).map(id=>{const c=C[id],d=info(id)||{};
  const roles=(d.pos||[]).map(p=>Object.keys(POSITIONS).find(k=>POSITIONS[k]===p)).filter(Boolean);
  const pos=roles.map(r=>({r,g:(metaRowAny(c.portrait,r)||{}).games||0})).sort((a,b)=>b.g-a.g)[0];const role=(opts.roles&&POSITIONS[opts.roles[id]]&&opts.roles[id])||(pos?pos.r:'mid');
  let sp=null;try{sp=powerSpikes(id,role,{opponents:opts.opponents||5});}catch(e){sp=null;}
  const score=sp&&sp.points.length?avg(sp.points.map(p=>p.score)):null;
  return {id,name:c.name,portrait:c.portrait,role,damage:d.adaptive==='Magic'?'magic':'physical',control:d.control||0,tough:d.toughness||0,
   heals:heal.has(c.portrait),labels:plainLabels(sp),spike:sp&&sp.spikes[0]?{minute:sp.spikes[0].to,why:sp.spikes[0].why}:null,score};});
 if(!foes.length)return null;
 const nAD=foes.filter(f=>f.damage==='physical').length,nAP=foes.length-nAD;
 const damage=foes.length===1?`${foes[0].name} deals ${foes[0].damage} damage`:nAD>=nAP+2?`Mostly physical damage (${nAD} of ${foes.length})`:nAP>=nAD+2?`Mostly magic damage (${nAP} of ${foes.length})`:`Mixed damage (${nAD} physical, ${nAP} magic)`;
 const watch=[];const scored=foes.filter(f=>f.score!=null).sort((a,b)=>b.score-a.score);
 if(scored[0]&&scored[0].score>=55)watch.push({id:scored[0].id,name:scored[0].name,why:"the strongest in their lane in this site's duels"});
 for(const f of foes)if(f.control>=3&&!watch.some(w=>w.id===f.id))watch.push({id:f.id,name:f.name,why:'a lot of crowd control'});
 for(const f of foes)if(f.heals&&!watch.some(w=>w.id===f.id))watch.push({id:f.id,name:f.name,why:'heals a lot'});
 const early=foes.filter(f=>f.labels.some(l=>/^Strong early/.test(l))),late=foes.filter(f=>f.labels.includes('Scales late'));
 const when=early.length>=2&&early.length>late.length?`They are strongest early (${early.map(f=>f.name).join(', ')}): play safe early, and fight more as the game goes on.`
  
  :late.length>=2&&late.length>early.length?`They get stronger late (${late.map(f=>f.name).join(', ')}): push your lead early, before they scale.`
  :`No clear early or late team: watch each champion's spike below.`;
 const tips=[];const tanks=foes.filter(f=>f.tough>=3).map(f=>f.name),healers=foes.filter(f=>f.heals).map(f=>f.name),cc=foes.filter(f=>f.control>=3).length;
 if(nAD>=nAP+2)tips.push('Armor helps most: most of their damage is physical.');else if(nAP>=nAD+2)tips.push('Magic resist helps most: most of their damage is magic.');
 if(healers.length)tips.push(`Grievous Wounds cuts healing from ${healers.join(', ')}.`);
 if(cc>=2)tips.push(`Mercury's Treads or Cleanse: ${cc} of them have a lot of crowd control.`);
 if(tanks.length>=2)tips.push(`Armor or magic penetration against their tanks (${tanks.join(', ')}).`);
 const spikes=foes.filter(f=>f.spike).sort((a,b)=>a.spike.minute-b.spike.minute).map(f=>({name:f.name,minute:f.spike.minute,why:f.spike.why}));
 return {foes,damage,nAD,nAP,watch,when,tips,spikes};}

/* Tier list for a position: every champion played there, ranked on high-rank win rate this patch
 * (pulled toward 50% when there are few games) and this site's 1v1 duels at minutes 10 and 20 against the
 * five champions played most in that position. Tiers are by rank: top 10% S, next 20% A, 40% B, 20% C, last 10% D. */
const TIER_CUTS=[['S',.10],['A',.30],['B',.70],['C',.90],['D',1]];
function tierList(role,opts={}){role=POSITIONS[role]?role:'mid';const C=byId(),M=META()||{};
 let pool=E.ROSTER_LIST.filter(c=>A.MODELS[c.id]&&realPick(c.id,role)).map(c=>c.id);
 if(pool.length<5)pool=E.ROSTER_LIST.filter(c=>A.MODELS[c.id]&&plays(c.id,role)).map(c=>c.id);
 const opps=pool.map(id=>({id,g:(metaRowAny(C[id].portrait,role)||{}).games||0})).sort((a,b)=>b.g-a.g||a.id.localeCompare(b.id)).slice(0,opts.opponents||5).map(x=>x.id);
 const rows=pool.map(id=>{const c=C[id];const d=[];for(const o of opps){if(o===id)continue;for(const m of [10,20]){const r=duelAt(id,o,m,role,role);if(r)d.push(r.margin);}}
  const duel=d.length?clamp(50+avg(d)/2,0,100):null,wins=d.filter(x=>x>0).length;
  const ms=metaStrength(id,role),enough=ms&&ms.games>=META_MIN_GAMES;
  // Few games pull the win rate part toward 50% (metaStrength), so a champion is not ranked on duels alone.
  const mscore=ms?ms.score:50,score=duel!=null?.6*mscore+.4*duel:mscore;
  return {id,name:c.name,portrait:c.portrait,score,duel,duelWins:wins,duels:d.length,games:ms?ms.games:0,winRate:enough?ms.winRate:null,pickShare:ms?Math.round(ms.pickShare*10)/10:0,data:enough?'meta':'duels'};});
 rows.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
 const n=rows.length;rows.forEach((r,i)=>{r.rank=i+1;r.tier=TIER_CUTS.find(([,q])=>(i+1)/n<=q+1e-9)[0];});
 const tiers=TIER_CUTS.map(([t])=>({tier:t,rows:rows.filter(r=>r.tier===t)}));
 return {role,patch:M.patch||null,games:M.games||0,opponents:opps.map(o=>C[o].name),tiers,count:n};}

/* Lane by lane for a whole game typed in from the loading screen: both teams in position order
 * (top, jungle, mid, bot, support). Each pair gets this site's lane duels at minutes 5 to 25, the
 * high-rank result of the matchup when there are 10+ games, and the two items to compare. */
const LANE_ORDER=['top','jungle','mid','bot','support'];
function gameOverview(you,foe){const C=byId(),rows=[];
 LANE_ORDER.forEach((role,i)=>{const a=(you||[])[i],b=(foe||[])[i];if(!a||!b||!C[a]||!C[b])return;
  const m=matchup(a,b,role)||{duels:[]};const wins=m.duels.filter(d=>d.margin>0).map(d=>d.minute),loses=m.duels.filter(d=>d.margin<0).map(d=>d.minute);
  const verdict=!m.duels.length?'1v1 not modeled for this pair':!loses.length?`You win the 1v1 at every minute checked`:!wins.length?`You lose the 1v1 at every minute checked: play safe`:wins[0]<loses[0]?`You are stronger early (minute ${wins[0]}), weaker from minute ${loses[0]}`:`You are weaker early, stronger from minute ${wins[0]}`;
  let items=null;try{items=matchupItems(a,b,role);}catch(e){items=null;}
  rows.push({role,you:a,foe:b,youName:C[a].name,foeName:C[b].name,youPortrait:C[a].portrait,foePortrait:C[b].portrait,verdict,
   meta:m.meta&&m.meta.games>=10?m.meta:null,core:items&&items.core?items.core.name:null,alt:items&&items.alt?items.alt.name:null,altWhy:items&&items.alt?items.alt.why:null});});
 return {rows};}

/* Positions for a team from live game data (no positions given): the champion with Smite is the
 * jungler, and the rest go where they fit best by their usual positions and high-rank games. */
function assignPositions(ids){const C=byId(),list=(ids||[]).filter(id=>C[id]).slice(0,5);const out=['','','','',''];
 const fit=(id,role)=>{if(!id)return 0;const d=info(id)||{pos:[]},i=(d.pos||[]).indexOf(POSITIONS[role]);const g=(metaRowAny(C[id].portrait,role)||{}).games||0;return (i<0?0:3-i)+Math.min(2,g/50);};
 const smite=(arguments[1]||[]);let rest=list.slice();const j=rest.findIndex(id=>smite.includes(id));if(j>=0){out[1]=rest[j];rest.splice(j,1);}
 const open=LANE_ORDER.map((r,i)=>i).filter(i=>!out[i]);let best=null;
 const perm=(arr,k=0)=>{if(k===arr.length){let s=0;arr.forEach((id,n)=>{if(n<open.length)s+=fit(id,LANE_ORDER[open[n]]);});if(!best||s>best.s)best={s,a:arr.slice()};return;}for(let i=k;i<arr.length;i++){[arr[k],arr[i]]=[arr[i],arr[k]];perm(arr,k+1);[arr[k],arr[i]]=[arr[i],arr[k]];}};
 while(rest.length<open.length)rest.push('');perm(rest);if(best)best.a.forEach((id,n)=>{if(n<open.length)out[open[n]]=id;});return out;}
const API={teamfight,assignPositions,gameOverview,LANE_ORDER,tierList,buildPath,nextBuy,enemyTeam,matchupItems,plainLabels,counters,buildAt,patchAlerts,powerSpikes,SPIKE_MINUTES,runePages,matchup,suggestBans,botDuo,suggestTeam,metaStrength,rank,itemPlan,metaFor,META_MIN_GAMES,duelAt,teamFit,plays,POSITIONS,LANE_MINUTES,TEAM_MINUTE};
root.LabDraft=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
