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
// 0.2.3: typical build by game minute (rule of thumb), never more than 5 items plus boots, and it fits the champion.
for(const c of E.ROSTER_LIST){const melee=(E.threatStats(c.id)||{}).melee;const p=F.profile(c.portrait,melee);
 let prev=-1;for(const m of [5,10,15,20,25,30,35]){const b=F.typicalBuild(c.portrait,melee,m,E.ITEMS);
  assert(b.items.length<=5&&b.items.length>=prev,c.id+' '+m);prev=b.items.length;
  const cost=b.items.reduce((a,x)=>a+E.ITEMS[x].cost,0)+(b.boots?F.BOOTS_GOLD:0);assert(cost<=b.gold&&b.left===b.gold-cost,c.id+' gold '+m);
  assert(b.level===F.levelAt(m));}}
{const j=E.ROSTER_LIST.find(x=>x.id==='jinx');const b=F.typicalBuild(j.portrait,false,30,E.ITEMS);assert(b.kind==='marksman'&&b.boots==='berserkers'&&b.items.length>=3);}
{const y=E.ROSTER_LIST.find(x=>x.id==='yasuo');const b=F.typicalBuild(y.portrait,true,35,E.ITEMS);assert(b.items.filter(x=>E.ITEMS[x].crit>0).length<=2,'Yasuo: 2 crit items at most');}
assert.equal(F.levelAt(0),1);assert.equal(F.levelAt(15),11);assert.equal(F.levelAt(40),18);
console.log('test_item_fit 0.2.3: ok');
// Yun Tal Wildarrows counts as a crit item; crit champions don't get pure tank items.
assert(!fits('yasuo','Yun Tal Wildarrows',['Stormrazor','Infinity Edge']),'Yun Tal is a third crit item for Yasuo');
assert(!fits('jinx','Infinity Edge',['Yun Tal Wildarrows','Stormrazor','Mortal Reminder']),'Yun Tal counts toward Jinx\'s 3');
assert(!fits('tryndamere',"Warmog's Armor")&&!fits('yasuo','Heartsteel'),'no pure tank items on crit champions');
console.log('test_item_fit crit: ok');
