// Live game server: input checks, the site-only rule, Riot errors, and that only champions go back (no names or ids).
const assert=require('assert');
(async()=>{
 const W=await import('./live/worker.js');const env={RIOT_API_KEY:'RGAPI-test',ALLOWED_ORIGIN:'https://fluffynote.github.io'};
 const req=(q,origin='https://fluffynote.github.io')=>new Request('https://lbl-live.example.workers.dev/game?'+q,{headers:{Origin:origin,'CF-Connecting-IP':'1.2.3.'+Math.random()}});
 let calls=[];const reply=(map)=>{global.fetch=async(url,opt)=>{calls.push([url,opt.headers['X-Riot-Token']]);for(const [k,v] of map)if(url.includes(k))return new Response(JSON.stringify(v[1]),{status:v[0]});return new Response('{}',{status:500});};};
 assert.deepEqual(W.parseRiotId('Faker#KR1'),{name:'Faker',tag:'KR1'});assert.equal(W.parseRiotId('x#1'),null);assert.equal(W.parseRiotId('no tag'),null);assert.equal(W.parseRiotId('a/b#EUW'),null);
 // Not the site: refused, Riot never called.
 reply([]);calls=[];let r=await W.handle(req('id=Faker%23KR1&region=kr','https://evil.example'),env);assert.equal(r.status,403);assert.equal(calls.length,0);
 r=await W.handle(req('id=bad&region=kr'),env);assert.equal(r.status,400);r=await W.handle(req('id=Faker%23KR1&region=zz'),env);assert.equal(r.status,400);
 // In a game: champions, Smite and which one is you; no puuids or names.
 reply([['by-riot-id',[200,{puuid:'P-ME',gameName:'Faker',tagLine:'KR1'}]],['active-games',[200,{gameQueueConfigId:420,gameLength:305,participants:[
  {puuid:'P-ME',teamId:100,championId:103,spell1Id:4,spell2Id:14,riotId:'Faker#KR1'},{puuid:'P-2',teamId:100,championId:64,spell1Id:11,spell2Id:4,riotId:'Other#1'},
  {puuid:'P-3',teamId:200,championId:238,spell1Id:4,spell2Id:14,riotId:'Third#2'}]}]],
  ['league/v4/entries/by-puuid/P-3',[200,[{queueType:'RANKED_FLEX_SR',tier:'SILVER',rank:'I',leaguePoints:3},{queueType:'RANKED_SOLO_5x5',tier:'GOLD',rank:'II',leaguePoints:45,wins:40,losses:35,summonerId:'S-3'}]]],
  ['champion-masteries/by-puuid/P-3/top',[200,[{championId:238,championLevel:7,championPoints:120000,puuid:'P-3'},{championId:91,championLevel:5,championPoints:40000,puuid:'P-3'}]]]]);calls=[];
 r=await W.handle(req('id=Faker%23KR1&region=kr'),env);assert.equal(r.status,200);assert.equal(r.headers.get('Access-Control-Allow-Origin'),'https://fluffynote.github.io');
 const text=await r.text(),b=JSON.parse(text);assert(b.inGame&&b.team==='blue'&&b.queue===420&&b.minutes===5);
 assert.deepEqual(b.teams.blue,[{championId:103,smite:false,you:true},{championId:64,smite:true,you:false}]);assert.equal(b.teams.red[0].championId,238);
 assert.deepEqual(b.teams.red[0].rank,{tier:'GOLD',division:'II',lp:45,wins:40,losses:35});assert.deepEqual(b.teams.red[0].mastery,[{championId:238,level:7,points:120000},{championId:91,level:5,points:40000}]);
 assert(!calls.some(c=>/P-ME\/|P-2\//.test(c[0])&&/league|mastery/.test(c[0])),'only enemies are looked up');assert(!/S-3/.test(text));
 assert(!/P-ME|P-2|Other|Third|RGAPI/.test(text),'no ids, names or key in the answer');
 assert(calls[0][0].startsWith('https://asia.api.riotgames.com/riot/account/v1/')&&calls[1][0].startsWith('https://kr.api.riotgames.com/lol/spectator/v5/')&&calls.every(c=>c[1]==='RGAPI-test'));assert.equal(calls.length,4);
 // A repeat lookup within a minute does not ask Riot again.
 calls=[];r=await W.handle(req('id=Faker%23KR1&region=kr'),env);assert.equal(r.status,200);assert.equal(calls.length,0);
 // Not in a game, unknown player, expired key, busy.
 reply([['by-riot-id',[200,{puuid:'P'}]],['active-games',[404,{}]]]);r=await W.handle(req('id=Idle%23EUW&region=euw1'),env);assert.deepEqual(await r.json(),{inGame:false});
 reply([['by-riot-id',[404,{}]]]);r=await W.handle(req('id=Nobody%23EUW&region=euw1'),env);assert.equal((await r.json()).error,'player');
 reply([['by-riot-id',[403,{}]]]);r=await W.handle(req('id=Keyless%23EUW&region=euw1'),env);assert.equal((await r.json()).error,'key');
 r=await W.handle(req('id=Faker%23KR1&region=euw1'),{ALLOWED_ORIGIN:env.ALLOWED_ORIGIN});assert.equal((await r.json()).error,'key');
 console.log('test_live_worker: ok');
})().catch(e=>{console.error(e);process.exit(1);});
