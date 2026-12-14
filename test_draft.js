// Draft helper: positions from the League Wiki, scores from the duel engine and team needs.
global.window=global;require('./data/champion_stats.js');require('./data/champion_profiles.js');require('./passive_models.js');
const E=require('./engine.js'),D=require('./draft.js'),DD=require('./data/champion_draft.js'),assert=require('assert');
for(const c of E.ROSTER_LIST)assert(DD[c.portrait]&&DD[c.portrait].pos.length,'positions for '+c.portrait);
assert(D.plays('jinx','bot')&&!D.plays('jinx','jungle')&&D.plays('leesin','jungle'));
const r=D.rank({role:'mid',allies:['garen','leesin','jinx','thresh'],enemies:['darius','vi','zed','caitlyn','leona']});
assert.equal(r.lane,'zed','lane opponent guessed from positions');assert(r.picks.length===5&&r.considered>20);
for(const p of r.picks){assert(D.plays(p.id,'mid')&&!['garen','leesin','jinx','thresh','darius','vi','zed','caitlyn','leona'].includes(p.id));
 assert(p.score>=0&&p.score<=100&&p.laneRows.length===4&&p.vsRows.length===4&&p.reasons.length>=1);}
for(let i=1;i<r.all.length;i++)assert(r.all[i-1].score>=r.all[i].score);
// An all-AD team rewards AP picks.
const ap=D.teamFit('lux',['garen','leesin','jinx','zed']),ad=D.teamFit('talon',['garen','leesin','jinx','zed']);assert(ap.score>ad.score&&ap.reasons.some(x=>/magic damage/.test(x)));
// A chosen lane opponent is used.
assert.equal(D.rank({role:'mid',enemies:['darius','ahri'],lane:'darius',limit:3}).lane,'darius');
// Team only, no enemies: an AD-heavy team with no tank gets tanky magic-damage tops, scored on the team part alone.
{const r=D.rank({role:'top',allies:['jarvaniv','talon','ashe','seraphine'],enemies:[],limit:5});
 assert.equal(r.picks.length,5);assert(r.teamOnly&&r.lane==='');
 for(const p of r.picks){assert.equal(p.lane,null);assert.equal(p.vsTeam,null);assert(Math.abs(p.score-p.team)<1e-9);}
 const top=r.picks.map(p=>p.id);assert(top.some(id=>['malphite','gragas','maokai','zac','chogath','tahmkench'].includes(id)),top);
 const all=r.all.map(p=>p.id);assert(all.indexOf('malphite')<all.indexOf('kennen')&&all.indexOf('ornn')<all.indexOf('fiora'),'tanks rank above squishy or carry tops here');}
// Nobody entered: nothing to score.
assert.equal(D.rank({role:'top',allies:[],enemies:[]}).picks.length,0);
// Item plan: six slots, no repeats, each with a reason; tailored to the enemy team.
{const p=D.itemPlan('malphite','top',['jarvaniv','talon','ashe','seraphine'],['darius','vi','zed','caitlyn','leona']);
 assert.equal(p.slots.length,6);const ids=p.slots.filter(x=>x.id).map(x=>x.id);assert.equal(new Set(ids).size,ids.length);
 assert(p.slots.every(x=>x.name&&x.why));assert(p.slots.some(x=>x.boots==='steelcaps'),'steelcaps against an all-AD team');
 assert(p.slots.some(x=>x.name==='Thornmail'&&/Darius/.test(x.why)),'anti-heal against Darius');
 const ap=D.itemPlan('malphite','top',[],['lux','syndra','brand','vladimir','zed']);assert(ap.slots.some(x=>x.boots==='mercs'));assert(ap.slots.some(x=>/Force of Nature|Kaenic|Spirit Visage/.test(x.name)));
 const vex=D.itemPlan('vex','mid',[],['zed']);assert(vex.slots.some(x=>x.name==="Luden's Echo"),'Vex builds as a mage');}
console.log('test_draft: ok');
