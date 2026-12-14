/* League Build Lab — draft helper: which champion fits this draft best.
 * Scores every champion that plays your position on three things, all from the site's own models:
 *  1. Lane (50%): the 1v1 duel against your lane opponent at minutes 5, 10, 15 and 25, both sides with the
 *     typical build, level, runes and summoner spells for that minute (the same duel as the Duel screen).
 *  2. Your team (25%): what the pick adds that your team is missing — AD or AP damage balance, a frontline
 *     (toughness) and crowd control — from the League Wiki's champion ratings.
 *  3. The enemy team (25%): the duel at minute 15 against each of the other enemies.
 * It does not use win rates or popularity, and says so on screen. */
(function(root){
'use strict';
const req=n=>typeof require==='function'?require(n):null;
const E=root.LabEngine||req('./engine.js'),O=root.LabOffense||req('./offense_models.js'),A=root.LabAbilities||req('./ability_models.js');
const F=root.LabItemFit||req('./item_fit.js'),D=root.LabDraftData||req('./data/champion_draft.js');
const POSITIONS={top:'Top',jungle:'Jungle',mid:'Middle',bot:'Bottom',support:'Support'};
const LANE_MINUTES=[5,10,15,25],TEAM_MINUTE=15;
const byId=()=>{const m={};for(const c of E.ROSTER_LIST)m[c.id]=c;return m;};
const info=id=>{const c=byId()[id];return c&&D?D[c.portrait]:null;};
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
// What the team is missing, and what this pick adds (each part 0 to 100).
function teamFit(id,allies){
 const me=info(id)||{},team=allies.map(info).filter(Boolean),reasons=[];
 const phys=team.filter(t=>t.adaptive==='Physical').length,mag=team.filter(t=>t.adaptive==='Magic').length;
 let dmg=50;
 if(team.length>=2){if(me.adaptive==='Magic'&&phys>=mag+2){dmg=100;reasons.push(`Adds magic damage: your team is mostly AD (${phys} of ${team.length})`);}
  else if(me.adaptive==='Physical'&&mag>=phys+2){dmg=100;reasons.push(`Adds physical damage: your team is mostly AP (${mag} of ${team.length})`);}
  else if((me.adaptive==='Magic'&&mag>=phys+2)||(me.adaptive==='Physical'&&phys>=mag+2)){dmg=10;reasons.push(`Your team already leans ${me.adaptive==='Magic'?'AP':'AD'}: easier for them to build armor or magic resist`);}}
 const tough=Math.max(0,...team.map(t=>t.toughness||0)),ctrl=team.reduce((a,t)=>a+(t.control||0),0);
 let front=50;if(team.length>=2){if(tough<3&&(me.toughness||0)>=3){front=100;reasons.push('Gives your team a frontline (no one else is tanky)');}else if(tough<3&&(me.toughness||0)<=1){front=20;}}
 let cc=50;if(team.length>=2){const avgCtrl=ctrl/team.length;if(avgCtrl<2&&(me.control||0)>=3){cc=100;reasons.push('Adds crowd control your team is short on');}else if(avgCtrl<1.6&&(me.control||0)<=1)cc=25;}
 return {score:(dmg+front+cc)/3,reasons};
}
function laneText(rows){const win=rows.filter(r=>r.margin>0).map(r=>r.minute),lose=rows.filter(r=>r.margin<0).map(r=>r.minute);
 if(!rows.length)return '';if(!lose.length)return 'Wins the lane duel at every minute checked';if(!win.length)return 'Loses the lane duel at every minute checked';
 return `Lane duel: ahead at minute ${win.join(', ')}, behind at minute ${lose.join(', ')}`;}
/* opts: {role, allies:[ids], enemies:[ids], lane:id or '', exclude:[ids], limit}
 * Returns {picks:[{id,name,score,lane,team,vsTeam,laneRows,vsRows,reasons,setup}], considered, skipped} */
function rank(opts){
 const role=POSITIONS[opts.role]?opts.role:'mid',allies=(opts.allies||[]).filter(Boolean),enemies=(opts.enemies||[]).filter(Boolean);
 const lane=opts.lane&&enemies.includes(opts.lane)?opts.lane:enemies.find(e=>plays(e,role))||'';
 const taken=new Set([...allies,...enemies,...(opts.exclude||[])]);
 const pool=(opts.pool&&opts.pool.length?opts.pool:E.ROSTER_LIST.map(c=>c.id)).filter(id=>A.MODELS[id]&&plays(id,role)&&!taken.has(id));
 const others=enemies.filter(e=>e!==lane),C=byId(),out=[];let skipped=0;
 for(const id of pool){
  const laneRows=lane?LANE_MINUTES.map(m=>duelAt(id,lane,m,role,role)).filter(Boolean):[];
  const vsRows=others.map(e=>{const r=duelAt(id,e,TEAM_MINUTE,role,'none');return r?{...r,vs:e}:null;}).filter(Boolean);
  if(lane&&!laneRows.length&&!vsRows.length){skipped++;continue;}
  const laneScore=laneRows.length?50+avg(laneRows.map(r=>r.margin))/2:50,vsScore=vsRows.length?50+avg(vsRows.map(r=>r.margin))/2:50;
  const tf=teamFit(id,allies);
  const score=0.5*laneScore+0.25*tf.score+0.25*vsScore;
  const reasons=[];if(laneRows.length)reasons.push(laneText(laneRows)+` against ${C[lane].name}`);
  reasons.push(...tf.reasons);
  const beats=vsRows.filter(r=>r.margin>0).map(r=>C[r.vs].name),loses=vsRows.filter(r=>r.margin<0).map(r=>C[r.vs].name);
  if(beats.length)reasons.push(`Wins 1v1 at minute ${TEAM_MINUTE} against ${beats.join(', ')}`);
  if(loses.length)reasons.push(`Loses 1v1 at minute ${TEAM_MINUTE} against ${loses.join(', ')}`);
  const c=C[id],typ=O.typicalSetup(c.portrait,(E.threatStats(id)||{}).melee,role),b=F.typicalBuild(c.portrait,(E.threatStats(id)||{}).melee,35,E.ITEMS);
  out.push({id,name:c.name,portrait:c.portrait,score,lane:laneScore,team:tf.score,vsTeam:vsScore,laneRows,vsRows,reasons,
   setup:{keystone:typ.keystone,damageRune:typ.damageRune,spells:typ.spells,why:typ.why,items:b.items,boots:b.boots}});}
 out.sort((a,b)=>b.score-a.score);
 return {picks:out.slice(0,opts.limit||5),all:out,lane,considered:pool.length,skipped,role};
}
const API={rank,duelAt,teamFit,plays,POSITIONS,LANE_MINUTES,TEAM_MINUTE};
root.LabDraft=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
