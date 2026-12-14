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
console.log('test_draft: ok');
