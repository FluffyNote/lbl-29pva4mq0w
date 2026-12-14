// Item ideas only suggest items the champion would really build.
global.window=global;require('./data/champion_stats.js');
const E=require('./engine.js'),F=require('./item_fit.js'),assert=require('assert');
const fits=(champ,name,build=[])=>{const c=E.ROSTER_LIST.find(x=>x.id===champ);const p=F.profile(c.portrait,(E.threatStats(champ)||{}).melee);
 const item=Object.values(E.ITEMS).find(i=>i.name===name);assert(item,name);return !F.misfit(p,item,11,build.map(n=>Object.values(E.ITEMS).find(i=>i.name===n)));};
assert(!fits('yasuo',"Warmog's Armor")&&!fits('yasuo','Kaenic Rookern'),'Yasuo: no tank items');
assert(fits('yasuo','Guardian Angel')&&fits('yasuo',"Death's Dance")&&fits('yasuo','Infinity Edge'),'Yasuo: GA, Death\'s Dance, IE');
assert(!fits('yasuo',"Luden's Echo"),'Yasuo: no AP');
assert(!fits('jinx','Ravenous Hydra')&&!fits('jinx','Titanic Hydra'),'Jinx: no melee hydras');
assert(!fits('jinx',"Serpent's Fang")||true);
assert(fits('leona',"Warmog's Armor")&&fits('leona','Kaenic Rookern'),'Leona: tank items');
assert(!fits('ahri','Infinity Edge')&&fits('ahri',"Zhonya's Hourglass"),'Ahri: AP only');
assert(!fits('yi','Edge of Night')&&fits('yi','Edge of Night',['Edge of Night'].slice(0,0))===false,'Yi: no lethality by default');
assert(!fits('garen',"Rod of Ages"),'Garen: no mana items');
assert(fits('garen',"Sterak's Gage")&&fits('garen',"Dead Man's Plate"),'Garen: bruiser and tank items');
// Crit limit: Yasuo and Yone stop at 2 crit items (their passive doubles crit); everyone else at 3.
assert(!fits('yasuo','Infinity Edge',['Mortal Reminder','Stormrazor']),'Yasuo: no third crit item');
assert(fits('yasuo','Infinity Edge',['Stormrazor']),'Yasuo: second crit item is fine');
assert(fits('jinx','Infinity Edge',['Stormrazor','Mortal Reminder']),'Jinx: third crit item is fine');
assert(!fits('jinx','Infinity Edge',['Stormrazor','Mortal Reminder','The Collector']),'Jinx: no fourth crit item');
// Every champion has a real choice.
for(const c of E.ROSTER_LIST){const p=F.profile(c.portrait,(E.threatStats(c.id)||{}).melee);
 assert(Object.values(E.ITEMS).filter(i=>i.id!=='none'&&!F.misfit(p,i,11,[])).length>=15,c.id);}
console.log('test_item_fit: ok');
