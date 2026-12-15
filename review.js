/* League Build Lab match review: reads your last games (from the live server) and points out what most likely cost a loss.
 * Every reason is a number from the game itself compared with a simple line (for example "the most deaths on your team");
 * nothing is guessed or predicted. These are clues, not the whole story. */
(function(root){'use strict';
const QUEUES={400:'Normal draft',420:'Ranked solo',430:'Normal blind',440:'Ranked flex',450:'ARAM',480:'Swiftplay',490:'Quickplay',700:'Clash',900:'URF',1700:'Arena',1900:'URF',1300:'Nexus Blitz',1400:'Ultimate Spellbook',1020:'One for All'};
const RIFT=new Set([400,420,430,440,480,490,700]);
const POS={TOP:'top',JUNGLE:'jungle',MIDDLE:'mid',BOTTOM:'bot',UTILITY:'support'};
const fmt=n=>Math.round(n).toLocaleString('en-US');
const pct=(a,b)=>b>0?Math.round(a/b*100):0;
function itemStats(cat){const by={};for(const it of (cat&&cat.ITEMS)||[])if(it.dd)by[it.dd]=it.stats||{};return by;}
function queueName(q){return QUEUES[q]||'Other mode';}
function isRift(g){return RIFT.has(g.queue);}
function perMin(x,g){return g.minutes>0?x/g.minutes:0;}

// The reasons for one lost game, strongest first. Each: {key, text, weight}. names(championId) gives a champion's name.
function lossReasons(g,opts){const o=opts||{},name=o.name||(id=>'your lane opponent'),stats=itemStats(o.catalog);
  if(g.win||g.remake||!isRift(g)||!g.me)return [];
  const me=g.me,opp=g.opp,role=POS[me.position]||'',out=[],add=(key,weight,text)=>out.push({key,weight,text});
  const team=[me,...(g.allies||[])],foes=g.foes||[];
  // Deaths.
  const maxD=Math.max(...team.map(p=>p.d));
  if(me.d>=7&&me.d>=maxD)add('deaths',me.d,`You died ${me.d} times, the most on your team. Each death gives the enemy gold and time on the map.`);
  else if(me.d>=9)add('deaths',me.d-1,`You died ${me.d} times.`);
  if(g.early&&g.early.deathsBefore15>=3)add('early-deaths',g.early.deathsBefore15+2,`You died ${g.early.deathsBefore15} times before 15 minutes, which put you behind early.`);
  // Lane gold and farm against the same position on their team.
  const oppName=opp?name(opp.championId):'';
  const at15=g.early&&g.early.at15&&g.early.at15.me&&g.early.at15.opp?g.early.at15:null;
  if(at15&&role!=='support'&&at15.opp.gold-at15.me.gold>=1000)add('lane-gold',(at15.opp.gold-at15.me.gold)/250,`At 15 minutes ${oppName} had ${fmt(at15.opp.gold-at15.me.gold)} more gold than you (${fmt(at15.opp.gold)} to ${fmt(at15.me.gold)}).`);
  else if(opp&&role!=='support'&&opp.gold-me.gold>=3000)add('lane-gold',(opp.gold-me.gold)/700,`${oppName} ended with ${fmt(opp.gold-me.gold)} more gold than you.`);
  if(opp&&role&&role!=='support'&&role!=='jungle'){const a=perMin(me.cs,g),b=perMin(opp.cs,g);
    if(g.minutes>=15&&a<6&&b-a>=1.5)add('farm',(b-a)*2,`You farmed ${a.toFixed(1)} minions a minute; ${oppName} farmed ${b.toFixed(1)}. Every 1 a minute is roughly 400 gold over 20 minutes.`);}
  // Damage share (not for supports).
  const teamDmg=team.reduce((s,p)=>s+p.dmg,0);
  if(role!=='support'&&g.minutes>=20&&teamDmg>0&&pct(me.dmg,teamDmg)<14)add('damage',4,`You did ${pct(me.dmg,teamDmg)}% of your team's damage to champions (an even share is 20%).`);
  // Defense items against a one-sided enemy team.
  const fPhys=foes.reduce((s,p)=>s+p.phys,0),fMag=foes.reduce((s,p)=>s+p.magic,0),fAll=foes.reduce((s,p)=>s+p.dmg,0);
  const has=k=>(me.items||[]).some(id=>stats[id]&&stats[id][k]>0);
  if(g.minutes>=20&&(me.items||[]).length>=3&&fAll>0){
    if(pct(fMag,fAll)>=60&&!has('mr'))add('defense',3.5,`${pct(fMag,fAll)}% of their damage to champions was magic, and you had no item with magic resist.`);
    else if(pct(fPhys,fAll)>=65&&!has('armor')&&role!=='support')add('defense',3,`${pct(fPhys,fAll)}% of their damage to champions was physical, and you had no item with armor.`);}
  // Vision.
  if(g.minutes>=20){const v=perMin(me.vision,g),line=role==='support'?1.5:role==='jungle'?0.9:0.6;
    if(v<line)add('vision',role==='support'?4:2,`Your vision score was ${me.vision} (${v.toFixed(1)} a minute${role==='support'?'; supports usually reach 1.5 or more':''}). You bought ${me.controlWards} control ward${me.controlWards===1?'':'s'}.`);}
  // Objectives (team-wide, so weighted lower).
  const T=g.team||{},E=g.enemy||{};
  if(E.dragons-T.dragons>=2)add('dragons',2.5,`They took ${E.dragons} dragons to your team's ${T.dragons}.`);
  if(E.barons>T.barons)add('baron',2.5,`They took Baron ${E.barons} time${E.barons>1?'s':''}${T.barons?` to your ${T.barons}`:''}.`);
  if(E.towers-T.towers>=5)add('towers',2,`They destroyed ${E.towers} towers to your team's ${T.towers}.`);
  out.sort((a,b)=>b.weight-a.weight);
  return out;}

// What went well in a game (for wins, and to balance a loss). Short and only from numbers.
function goodSigns(g){if(!g.me||g.remake||!isRift(g))return [];const me=g.me,role=POS[me.position]||'',out=[];
  const team=[me,...(g.allies||[])],teamDmg=team.reduce((s,p)=>s+p.dmg,0),kills=team.reduce((s,p)=>s+p.k,0);
  const kda=(me.k+me.a)/Math.max(1,me.d);
  if(kda>=4)out.push(`KDA ${kda.toFixed(1)} (${me.k}/${me.d}/${me.a}).`);
  if(role!=='support'&&teamDmg>0&&pct(me.dmg,teamDmg)>=28)out.push(`${pct(me.dmg,teamDmg)}% of your team's damage.`);
  if(kills>0&&pct(me.k+me.a,kills)>=65)out.push(`In on ${pct(me.k+me.a,kills)}% of your team's kills.`);
  if(role&&role!=='support'&&role!=='jungle'&&perMin(me.cs,g)>=7.5)out.push(`${perMin(me.cs,g).toFixed(1)} minions a minute.`);
  if(g.opp&&role!=='support'&&me.gold-g.opp.gold>=2000)out.push(`${fmt(me.gold-g.opp.gold)} more gold than your lane opponent.`);
  return out;}

// Across all games: record, averages, and the reason that came up most in losses.
function summary(games,opts){const rift=(games||[]).filter(g=>isRift(g)&&!g.remake&&g.me);
  const wins=rift.filter(g=>g.win).length,losses=rift.length-wins;
  const avg=f=>rift.length?rift.reduce((s,g)=>s+f(g),0)/rift.length:0;
  const counts={};for(const g of rift)if(!g.win)for(const r of lossReasons(g,opts))counts[r.key]=(counts[r.key]||0)+1;
  const top=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
  const TOPIC={deaths:'dying the most on your team','early-deaths':'dying early','lane-gold':'falling behind in gold in lane',farm:'farming less than your lane opponent',damage:'low damage to champions',defense:'missing defense against a one-sided enemy team',vision:'low vision',dragons:'losing dragons',baron:'losing Baron',towers:'losing towers'};
  return {games:rift.length,wins,losses,deaths:avg(g=>g.me.d),kda:avg(g=>(g.me.k+g.me.a)/Math.max(1,g.me.d)),
    csMin:avg(g=>perMin(g.me.cs,g)),pattern:top&&top[1]>=2?{key:top[0],count:top[1],text:`In ${top[1]} of your ${losses} losses: ${TOPIC[top[0]]}.`}:null};}

const API={QUEUES,queueName,isRift,lossReasons,goodSigns,summary};
root.LabReview=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
