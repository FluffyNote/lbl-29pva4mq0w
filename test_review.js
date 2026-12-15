// Match review: the history route (no names or ids, request count, errors) and the loss reasons (only from real numbers).
const assert=require('assert');
const RV=require('./review.js');const CAT=require('./data/items_catalog.js');
const P=(o)=>({championId:1,teamPosition:'MIDDLE',kills:2,deaths:3,assists:4,totalMinionsKilled:150,neutralMinionsKilled:0,goldEarned:9000,champLevel:14,
  totalDamageDealtToChampions:15000,physicalDamageDealtToChampions:5000,magicDamageDealtToChampions:9000,trueDamageDealtToChampions:1000,totalDamageTaken:20000,
  visionScore:20,wardsPlaced:8,visionWardsBoughtInGame:1,item0:0,item1:0,item2:0,item3:0,item4:0,item5:0,win:false,...o});
function match(meOver,teams){const parts=[
  P({puuid:'P-ME',riotIdGameName:'Me',participantId:1,teamId:100,championId:103,...meOver}),
  P({puuid:'A1',riotIdGameName:'Ally',participantId:2,teamId:100,teamPosition:'TOP',deaths:2}),P({puuid:'A2',participantId:3,teamId:100,teamPosition:'JUNGLE',deaths:4}),
  P({puuid:'A3',participantId:4,teamId:100,teamPosition:'BOTTOM'}),P({puuid:'A4',participantId:5,teamId:100,teamPosition:'UTILITY',deaths:5}),
  P({puuid:'F1',riotIdGameName:'Foe',participantId:6,teamId:200,championId:238,teamPosition:'MIDDLE',goldEarned:14000,totalMinionsKilled:260,win:true,physicalDamageDealtToChampions:20000,magicDamageDealtToChampions:2000}),
  P({puuid:'F2',participantId:7,teamId:200,teamPosition:'TOP',win:true,physicalDamageDealtToChampions:18000,magicDamageDealtToChampions:1000}),P({puuid:'F3',participantId:8,teamId:200,teamPosition:'JUNGLE',win:true,physicalDamageDealtToChampions:15000,magicDamageDealtToChampions:1000}),
  P({puuid:'F4',participantId:9,teamId:200,teamPosition:'BOTTOM',win:true,physicalDamageDealtToChampions:22000,magicDamageDealtToChampions:500}),P({puuid:'F5',participantId:10,teamId:200,teamPosition:'UTILITY',win:true,physicalDamageDealtToChampions:3000,magicDamageDealtToChampions:6000})];
  return {metadata:{participants:parts.map(p=>p.puuid)},info:{gameDuration:1800,queueId:420,gameStartTimestamp:1,participants:parts,teams:teams||[
   {teamId:100,objectives:{dragon:{kills:1},baron:{kills:0},tower:{kills:3},champion:{kills:20}}},{teamId:200,objectives:{dragon:{kills:4},baron:{kills:1},tower:{kills:10},champion:{kills:35}}}]}};}
(async()=>{
 const W=await import('./live/worker.js');const env={RIOT_API_KEY:'RGAPI-test',ALLOWED_ORIGIN:'https://fluffynote.github.io'};
 const req=(q,origin='https://fluffynote.github.io')=>new Request('https://lbl-live.example.workers.dev/history?'+q,{headers:{Origin:origin,'CF-Connecting-IP':'9.9.9.'+Math.random()}});
 let calls=[];const reply=(map)=>{global.fetch=async(url,opt)=>{calls.push(url);for(const [k,v] of map)if(url.includes(k))return new Response(JSON.stringify(typeof v[1]==='function'?v[1](url):v[1]),{status:v[0]});return new Response('{}',{status:500});};};
 const timeline={info:{frames:Array.from({length:16},(_,m)=>({participantFrames:{'1':{totalGold:500+m*300,minionsKilled:m*6,jungleMinionsKilled:0,level:1+m},'6':{totalGold:500+m*420,minionsKilled:m*8,jungleMinionsKilled:0,level:2+m}},
   events:m===4||m===8||m===12?[{type:'CHAMPION_KILL',victimId:1,killerId:6,timestamp:m*60000+1000}]:[]}))}};
 reply([['by-riot-id',[200,{puuid:'P-ME',gameName:'Me',tagLine:'EUW'}]],['/ids?',[200,['EUW1_1','EUW1_2']]],['/timeline',[200,timeline]],
  ['matches/EUW1_1',[200,match({deaths:9,item0:3020,item1:3031,item2:3072})]],['matches/EUW1_2',[200,match({win:true,deaths:1,kills:10})]]]);
 let r=await W.handle(req('id=Mee%23EUW&region=euw1'),env);assert.equal(r.status,200);const text=await r.text(),b=JSON.parse(text);
 assert.equal(b.games.length,2);assert(!/P-ME|A1|F1|"Me"|Ally|Foe|EUW1_|RGAPI|puuid|participantId/.test(text),'no names, ids or key: '+text.slice(0,300));
 const g=b.games[0];assert.equal(g.win,false);assert.equal(g.me.championId,103);assert.equal(g.opp.championId,238);assert.equal(g.enemy.dragons,4);assert.equal(g.allies.length,4);assert.equal(g.foes.length,5);
 assert.deepEqual(g.early.at15.me,{gold:5000,cs:90,level:16});assert.equal(g.early.deathsBefore15,3);assert(!b.games[1].early);
 assert.equal(calls.length,5);assert(calls[1].startsWith('https://europe.api.riotgames.com/lol/match/v5/matches/by-puuid/P-ME/ids?start=0&count=5'));
 // Repeat within 5 minutes: no Riot calls. Errors: unknown player, busy, not the site, OCE goes to the sea route.
 calls=[];r=await W.handle(req('id=Mee%23EUW&region=euw1'),env);assert.equal(r.status,200);assert.equal(calls.length,0);
 reply([['by-riot-id',[404,{}]]]);r=await W.handle(req('id=Nobody%23EUW&region=euw1'),env);assert.equal((await r.json()).error,'player');
 reply([['by-riot-id',[200,{puuid:'X'}]],['/ids?',[429,{}]]]);r=await W.handle(req('id=Busy%23EUW&region=euw1'),env);assert.equal((await r.json()).error,'busy');
 reply([]);calls=[];r=await W.handle(req('id=Mee%23EUW&region=euw1','https://evil.example'),env);assert.equal(r.status,403);assert.equal(calls.length,0);
 reply([['by-riot-id',[200,{puuid:'O'}]],['/ids?',[200,[]]]]);calls=[];r=await W.handle(req('id=Oce%23OCE&region=oc1'),env);assert.deepEqual(await r.json(),{games:[]});assert(calls[1].startsWith('https://sea.api.riotgames.com/'));
 // Reasons: deaths (most on team), early deaths, lane gold at 15, farm, physical damage with no armor, objectives. All numbers from the game.
 const name=id=>({238:'Zed'})[id]||'?';
 const reasons=RV.lossReasons(g,{name,catalog:CAT});const keys=reasons.map(x=>x.key);
 for(const k of ['deaths','early-deaths','lane-gold','farm','defense','dragons','baron','towers'])assert(keys.includes(k),k+' in '+keys);
 const t=reasons.map(x=>x.text).join(' | ');
 assert(/You died 9 times, the most on your team/.test(t)&&/At 15 minutes Zed had 1,800 more gold than you \(6,800 to 5,000\)/.test(t)&&/You farmed 5\.0 minions a minute; Zed farmed 8\.7/.test(t),t);
 assert(/physical, and you had no item with armor/.test(t),t);assert(/They took 4 dragons to your team's 1/.test(t),t);
 // An armor item removes the defense reason; a win and a remake give no loss reasons; non-Rift modes give none.
 const g2=JSON.parse(JSON.stringify(g));g2.me.items=[3075,3020,3031];assert(!RV.lossReasons(g2,{name,catalog:CAT}).some(x=>x.key==='defense'));
 assert.deepEqual(RV.lossReasons(b.games[1],{name,catalog:CAT}),[]);const g3={...g,remake:true};assert.deepEqual(RV.lossReasons(g3,{name}),[]);
 assert.deepEqual(RV.lossReasons({...g,queue:450},{name}),[]);
 assert(RV.goodSigns(b.games[1]).some(x=>/KDA/.test(x)));
 const sm=RV.summary([g,g,b.games[1]],{name,catalog:CAT});assert.equal(sm.wins,1);assert.equal(sm.losses,2);assert(sm.pattern&&sm.pattern.count===2,JSON.stringify(sm));
 console.log('test_review: ok');
})().catch(e=>{console.error(e);process.exit(1);});
