// Draft helper: positions from the League Wiki, scores from the duel engine and team needs.
global.window=global;require('./data/champion_stats.js');require('./data/champion_profiles.js');require('./passive_models.js');
const E=require('./engine.js'),D=require('./draft.js'),DD=require('./data/champion_draft.js'),assert=require('assert');
// The real meta data changes every day: the checks below run without it, and a last section checks the real file's shape.
const REAL_META=require('./data/meta_builds.js');global.LabMeta={patch:null,games:0,builds:{}};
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
 for(const p of r.picks){assert.equal(p.lane,null);assert.equal(p.vsTeam,null);const want=p.fight==null?p.team:(.25*p.team+.2*p.fight)/.45;assert(Math.abs(p.score-want)<1e-9,'team only: your team and teamfight parts');}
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
// Meta builds: the meta items are the base, the first two stay, and at most two slots become counter items.
{const saved=global.LabMeta;global.LabMeta={patch:'16.24',updated:'2026-12-15',games:500,builds:{Malphite:{top:{games:120,winRate:51,items:[[3068,80],[3075,62],[6665,40],[3143,33],[4401,30]],boots:[[3047,70]]}}}};
 const few=D.itemPlan('vex','mid',[],[]);assert.equal(few.source,'rules','no meta row: rules of thumb');
 const calm=D.itemPlan('malphite','top',[],[]);assert.equal(calm.source,'meta');assert.deepEqual(calm.slots.map(x=>x.name),['Sunfire Aegis','Plated Steelcaps','Thornmail',"Jak'Sho, The Protean","Randuin's Omen",'Force of Nature']);
 assert(calm.slots.every(x=>/^Meta:/.test(x.why)));
 const ap=D.itemPlan('malphite','top',[],['lux','syndra','brand','vladimir','leona']);
 assert.equal(ap.slots[0].name,'Sunfire Aegis');assert(ap.slots.filter(x=>/^Counter:/.test(x.why)&&x.id).length<=2);
 assert(ap.slots.some(x=>x.boots==='mercs'&&/Swapped in for Plated Steelcaps/.test(x.why)));
 assert(!ap.slots.some(x=>x.name==="Randuin's Omen"),'the armor-only meta item goes first against an AP team');
 global.LabMeta=saved;}
// Whole team from one enemy pick: five positions, distinct champions, main positions only, Jinx as the bot opponent.
{const t=D.suggestTeam({allies:[],enemies:['jinx']});assert.equal(t.rows.length,5);const ids=t.rows.map(r=>r.pick&&r.pick.id);assert(ids.every(Boolean));assert.equal(new Set(ids).size,5);
 assert(!ids.includes('jinx'));const bot=t.rows.find(r=>r.role==='bot');assert.equal(bot.lane,'jinx');assert.notEqual(bot.pick.id,'yasuo');
 const mine=D.suggestTeam({allies:['thresh','leesin'],enemies:['jinx']});assert(mine.rows.find(r=>r.role==='support').fixed&&mine.rows.find(r=>r.role==='jungle').fixed);}
// Meta strength: a strong win rate raises the score, few games stay near 50.
{const saved=global.LabMeta;global.LabMeta={patch:'16.24',games:1000,builds:{Malphite:{top:{games:300,winRate:56,items:[],boots:[],vs:{Darius:[40,26]}}},Garen:{top:{games:5,winRate:80,items:[],boots:[]}}}};
 const m=D.metaStrength('malphite','top','darius'),g=D.metaStrength('garen','top','');assert(m.score>70&&m.lane&&m.lane.games===40);assert(Math.abs(g.score-50)<20);
 // Buy order from timelines reorders the slots.
 global.LabMeta={patch:'16.24',updated:'2026-12-15',games:500,builds:{Malphite:{top:{games:120,winRate:51,items:[[3068,80],[3075,62],[6665,40],[3143,33],[4401,30]],boots:[[3047,70]],order:{3068:1.2,3075:0.1,6665:2.5,3143:3.1}}}}};
 const ord=D.itemPlan('malphite','top',[],[]);assert(ord.ordered);assert.equal(ord.slots[0].name,'Thornmail');assert(/usually item 1 bought/.test(ord.slots[0].why));
 global.LabMeta=saved;}
// Matchup, bans and bot lane 2v2.
{const m=D.matchup('darius','garen','top');assert.equal(m.duels.length,4);
 const b=D.suggestBans({role:'top',allies:['leesin','ahri','jinx','thresh'],enemies:[]});assert(b.bans.length>0&&b.bans.length<=5);assert(b.bans.every(x=>x.reasons.length&&!['leesin','ahri','jinx','thresh'].includes(x.id)));
 const d=D.botDuo({you:['jinx','thresh'],foe:['caitlyn','lux'],minute:15});assert(d.ready&&['you','enemy','none'].includes(d.winner)&&d.left.length===4);
 assert(d.events.every((e,i,a)=>i===0||e.t>=a[i-1].t));
 assert.equal(D.botDuo({you:['jinx'],foe:['caitlyn','lux']}).ready,false);}
// Rune pages from meta data.
{const saved=global.LabMeta;require('./data/runes_catalog.js');global.LabMeta={patch:'16.24',games:100,builds:{Malphite:{top:{games:30,winRate:50,items:[],boots:[],runes:[['8400:8437,8446,8444,8242|8000:9111,8014|5008,5008,5011',60,18],['broken',10,3]]}}}};
 const rp=D.runePages('malphite','top');assert.equal(rp.pages.length,1);assert.equal(rp.pages[0].keystone.name,'Grasp of the Undying');assert.equal(rp.pages[0].secondary.style.name,'Precision');assert.deepEqual(rp.pages[0].shards,['Adaptive Force','Adaptive Force','Health']);
 assert.equal(D.runePages('garen','top'),null);global.LabMeta=saved;}
// Champion pool: only your champions, even off-position.
{const r=D.rank({role:'top',allies:['jarvaniv'],enemies:['darius'],pool:['garen','teemo','ahri'],limit:5});assert(r.fromPool);assert.deepEqual(r.picks.map(p=>p.id).sort(),['ahri','garen','teemo']);
 const t=D.suggestTeam({allies:[],enemies:['jinx'],pool:{bot:['ezreal','varus'],top:null}});assert(['ezreal','varus'].includes(t.rows.find(x=>x.role==='bot').pick.id));}
// Power spikes and patch alerts.
{const p=D.powerSpikes('jinx','bot');assert.equal(p.points.length,D.SPIKE_MINUTES.length);assert(p.opponents.length>=5&&!p.opponents.includes('Jinx'));assert(p.points.every(x=>x.score>=0&&x.score<=100));assert(p.best);
 assert(p.spikes.every(s=>s.jump>=6&&s.why.length));
 const savedM=global.LabMeta,savedP=global.LabMetaPrev;
 global.LabMeta={patch:'16.25',games:1000,builds:{Malphite:{top:{games:60,winRate:55,items:[[3075,70]],boots:[]}},Garen:{top:{games:40,winRate:50,items:[],boots:[]}}}};
 global.LabMetaPrev={patch:'16.24',games:1000,builds:{Malphite:{top:{games:50,winRate:50,items:[[3068,80]]}},Garen:{top:{games:2,winRate:50,items:[]}}}};
 const a=D.patchAlerts();assert(a.ready);assert.equal(a.alerts[0].name,'Malphite');assert(a.alerts[0].notes.some(n=>/up from 50% to 55%/.test(n)));assert(a.alerts[0].notes.some(n=>/Sunfire Aegis to Thornmail/.test(n)));
 assert(a.alerts.some(x=>x.name==='Garen'&&/Now played/.test(x.notes[0])));
 global.LabMetaPrev={patch:null,builds:{}};assert.equal(D.patchAlerts().ready,false);
 global.LabMeta=savedM;global.LabMetaPrev=savedP;}
// Smart search phrases.
{const S=require('./smart_search.js');const t=(q,me,foe,role)=>{const r=S.parse(q);assert.equal(r.me,me,q+' me');assert.equal(r.foe,foe,q+' foe');if(role!==undefined)assert.equal(r.role||r.foeRole,role,q+' role');};
 t('Ahri mid vs Zed','ahri','zed','mid');t('Zed against Ahri','zed','ahri');t("I'm Ahri, he's Zed",'ahri','zed');t("Im zed she's ahri",'zed','ahri');
 t('mf bot against jinx','missfortune','jinx','bot');t('Yasou vs yone','yasuo','yone');t('what counters yasuo',null,'yasuo');t('j4 jungle into lee sin','jarvaniv','leesin','jungle');
 t('playing jinx, enemy is caitlyn','jinx','caitlyn');t('how do i beat zed as ahri','ahri','zed');t('cait vs ez adc','caitlyn','ezreal','bot');t('tf mid','twistedfate',null,'mid');
 assert(S.parse('xqzzy').unknown[0].closest.length>0);assert.equal(S.parse('Yasou vs yone').typos[0].id,'yasuo');}
// Matchup items, plain labels, counters and builds by minute.
{const m=D.matchupItems('malphite','darius','top');assert(m.core&&m.alt&&m.core.id!==m.alt.id);
 assert.deepEqual(D.plainLabels({points:[{minute:3,score:30},{minute:6,score:30},{minute:9,score:30},{minute:25,score:60},{minute:30,score:62},{minute:35,score:64}],spikes:[]}).slice(0,1),['Scales late']);
 const c=D.counters('darius','top');assert(c.checked>5&&c.trouble.every(x=>x.score<0)&&c.easy.every(x=>x.score>0));
 const b5=D.buildAt('darius','top',5),b25=D.buildAt('darius','top',25);assert(b25.items.length>b5.items.length&&b25.level>b5.level);}
// Build paths, what to buy next and the enemy team.
{const p=D.buildPath('zhonya');assert(p&&p.steps.length>=3);assert.equal(p.steps.reduce((a,x)=>a+x.cost,0),p.cost);
 p.steps.forEach((x,i)=>{if(x.kind==='combine')assert(x.kids.every(k=>k<i),'combine after its parts');});
 const parts=p.steps.filter(x=>x.kind==='part');assert(parts[0].cost<=parts[parts.length-1].cost,'cheap parts first');
 const m=D.buildPath('boot:mercs');assert.equal(m.name,"Mercury's Treads");assert.equal(m.steps[m.steps.length-1].kind,'combine');
 const owned=D.buildPath('zhonya',new Map([[1052,1]]));assert.equal(owned.steps.filter(x=>x.kind==='have').length,1);assert.equal(owned.left,p.cost-400);
 const z=D.nextBuy({me:'ahri',role:'mid',foes:['zed'],have:[],gold:0});assert(z.target&&z.spend===0&&!z.complete);
 const rich=D.nextBuy({me:'ahri',role:'mid',foes:['zed'],have:[],gold:20000});assert(rich.complete&&rich.left===20000-rich.target.cost);
 const first=rich.target.name,id=Object.values(E.ITEMS).find(i=>i.name===first).id;
 const after=D.nextBuy({me:'ahri',role:'mid',foes:['zed'],have:[id],gold:500});assert.notEqual(after.target.name,first);assert(after.plan.find(x=>x.name===first).done);
 assert(after.spend<=500&&after.left===500-after.spend);
 const all=D.nextBuy({me:'ahri',role:'mid',foes:[],have:[],gold:0});const ids=[];for(const s of all.plan){const it=Object.values(E.ITEMS).find(i=>i.name===s.name);ids.push(it?it.id:'3020');}
 const done=D.nextBuy({me:'ahri',role:'mid',foes:[],have:ids,gold:0});assert(done.finished,'every item owned: build complete');
 const e=D.enemyTeam(['zed','darius','jinx','leona','leesin']);assert.equal(e.foes.length,5);assert(/physical/i.test(e.damage));
 assert(e.spikes.every((x,i,a)=>!i||a[i-1].minute<=x.minute));assert(e.tips.some(x=>/Armor/.test(x)));
 assert.equal(D.enemyTeam([]),null);}
// Tier lists and lane by lane.
{const t=D.tierList('mid');assert(t.count>=5);assert.deepEqual(t.tiers.map(g=>g.tier),['S','A','B','C','D']);
 const all=t.tiers.flatMap(g=>g.rows);assert.equal(all.length,t.count);assert(all.every((r,i)=>r.rank===i+1));assert(all.every((r,i)=>!i||all[i-1].score>=r.score));
 assert(t.tiers[0].rows.length>=1&&t.tiers[0].rows.length<=Math.ceil(t.count*.1)+1);
 const g=D.gameOverview(['garen','leesin','ahri','jinx','leona'],['darius','viego','zed','caitlyn','nautilus']);assert.equal(g.rows.length,5);
 assert.deepEqual(g.rows.map(r=>r.role),['top','jungle','mid','bot','support']);assert(g.rows.every(r=>r.verdict&&r.core));
 assert.equal(D.gameOverview(['garen'],['']).rows.length,0);}
// The real meta file, whatever it holds today.
{global.LabMeta=REAL_META;assert(REAL_META&&typeof REAL_META.builds==='object');
 for(const [c,ps] of Object.entries(REAL_META.builds))for(const [p,r] of Object.entries(ps)){assert(['top','jungle','mid','bot','support'].includes(p),p);assert(r.games>0&&Array.isArray(r.items));}
 const t=D.suggestTeam({allies:[],enemies:['jinx']});assert.equal(t.rows.length,5);
 const rows=[];for(const [c,ps] of Object.entries(REAL_META.builds))for(const [p,r] of Object.entries(ps))if(r.games>=D.META_MIN_GAMES)rows.push([c,p]);
 for(const [c,p] of rows.slice(0,10)){const ch=E.ROSTER_LIST.find(x=>x.portrait.toLowerCase()===c.toLowerCase());if(!ch)continue;const pl=D.itemPlan(ch.id,p,[],['darius','vladimir']);
  assert.equal(pl.source,'meta');assert(pl.slots.length>=5);const ids=pl.slots.filter(x=>x.id).map(x=>x.id);assert.equal(new Set(ids).size,ids.length);}}
console.log('test_draft: ok');
