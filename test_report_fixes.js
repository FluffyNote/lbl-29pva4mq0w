// Fixes from the usability report: Thresh-type champions count as magic damage, one patch number, and search phrasing.
const assert=require('assert');const DR=require('./draft.js');const SS=require('./smart_search.js');
assert.equal(DR.enemyTeam(['darius','leesin','zed','jinx','thresh']).damage,'Mostly physical damage (4 of 5)');
assert.equal(DR.enemyTeam(['thresh','leona','akali','shen','rammus']).damage,'Mostly magic damage (5 of 5)');
const r=DR.rank({role:'mid',allies:[],enemies:['zed'],limit:3});const meta=r.picks.flatMap(p=>p.reasons).filter(x=>/patch/.test(x));
assert(meta.every(x=>/patch 2\d\.\d+/.test(x)),meta);
let p=SS.parse('i keep dying to zed as ahri');assert.equal(p.me,'ahri');assert.equal(p.foe,'zed');
p=SS.parse('what do i buy on ahri 1300 gold');assert.equal(p.me,'ahri');assert.equal(p.unknown.length,0);
p=SS.parse('enemy darius lee zed jinx thresh');assert.equal(p.intent,'enemyteam');assert.deepEqual(p.team,['darius','leesin','zed','jinx','thresh']);
p=SS.parse('Ahri vs Zed');assert.equal(p.intent,'matchup');assert.equal(p.me,'ahri');
console.log('test_report_fixes: ok');
