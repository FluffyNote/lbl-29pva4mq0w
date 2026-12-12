const assert=require('node:assert/strict');
const roster=require('./roster');
const E=require('./engine');
// Every champion now has a model; remove one here to exercise the generic (unmodeled) path.
delete E.ABILITIES.MODELS.aatrox;
assert.equal(roster.CHAMPIONS.length,173);
assert.equal(new Set(roster.CHAMPIONS.map(c=>c.id)).size,173);
assert.equal(Object.keys(E.ROSTER).length,173);
assert.equal(E.ROSTER.locke.name,'Locke');
for(const name of ['Hwei','Aphelios','Yunara','Zaahen','Nunu & Willump','Master Yi','Garen','Veigar','Lux','Annie']){
 assert.ok(E.ROSTER_LIST.some(c=>c.name===name),name+' should be selectable');
}
const base={...E.DEFAULT};
assert.equal(E.getSupport(base).ready,true);
assert.equal(E.getSupport({...base,opponent:'aatrox'}).kind,'generic');
assert.equal(E.getSupport({...base,opponent:'aatrox',modelOptions:{genericAutos:0}}).kind,'generic-empty');
// Every champion now has bundled patch 26.24 base stats: all 173 are playable defenders.
for(const c of E.ROSTER_LIST)assert.equal(E.player({player:c.id}).statsAvailable,true,c.name+' bundled stats');
assert.equal(E.getSupport({...base,player:'ahri'}).kind,'riot-base-stats');
assert.throws(()=>E.evaluate({...base,opponent:'aatrox',modelOptions:{genericAutos:0}}),/Simulation unavailable/);
assert.equal(E.getSupport({...base,player:'yi'}).kind,'focused');
assert.throws(()=>E.importRiotData({version:'16.20.1',data:{}}),/different patch/);
const fixture={version:'16.24.1',data:{Ahri:{id:'Ahri',name:'Ahri',stats:{hp:590,hpperlevel:96,spellblock:30,spellblockperlevel:1.3,armor:21,armorperlevel:4.7,attackdamage:53,attackdamageperlevel:3,attackspeed:.668,attackspeedperlevel:2}}}};
assert.equal(E.importRiotData(fixture),1);
assert.equal(E.getRiotStatus().version,'16.24.1');
assert.deepEqual(E.getRiotStatus().changed,['Ahri'],'live import reports which champions differ from the bundle');
assert.equal(E.getSupport({...base,player:'ahri'}).kind,'riot-base-stats');
assert.equal(E.getSupport({...base,player:'ahri',opponent:'aatrox',modelOptions:{genericAutos:0}}).ready,false);
const calc=E.evaluate({...base,player:'ahri'});
assert.ok(Number.isFinite(calc.current.hp));
assert.equal(E.player({player:'ahri'}).hp,590);
assert.equal(E.player({player:'ahri'}).source,'Riot Data Dragon 16.24.1');
assert.equal(E.player({player:'ahri'}).adGrowth,3,'live AD growth of 3 accepted');
E.importRiotData({version:'16.25.1',data:{Annie:{id:'Annie',name:'Annie',stats:{hp:560,hpperlevel:96,spellblock:30,spellblockperlevel:1.3,armor:23,armorperlevel:4,attackdamage:50,attackdamageperlevel:0,attackspeed:.61,attackspeedperlevel:1.36,attackrange:625}}}});
assert.equal(E.player({player:'annie'}).adGrowth,2.65,'Data Dragon zero AD growth never overrides the verified value');
assert.equal(E.getRiotStatus().version,'16.25.1','newer patch accepted for base stats');
assert.ok(E.evaluate(base).current.events.length>=1,'original matchup must survive importing a separate player');
console.log('PASS: 173 roster entries; unsupported abilities gated; Riot data import validated; modeled matchups preserved');
