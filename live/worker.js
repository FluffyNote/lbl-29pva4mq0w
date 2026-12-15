/* League Build Lab live game lookup: a small Cloudflare Worker that keeps the Riot key off the website.
 * GET /game?id=Name%23TAG&region=euw1
 *   -> {inGame:false} or {inGame:true, queue, minutes, team, teams:{blue:[{championId,smite,you,rank?,mastery?}], red:[...]}}
 * Enemy players also get their solo queue rank and their three highest mastery champions.
 * No player names or ids go back.
 * The key comes from the RIOT_API_KEY secret. Only the site's own address may call it (ALLOWED_ORIGIN). */
const PLATFORMS={euw1:'europe',eun1:'europe',tr1:'europe',ru:'europe',me1:'europe',na1:'americas',br1:'americas',la1:'americas',la2:'americas',
  kr:'asia',jp1:'asia',oc1:'asia',sg2:'asia',tw2:'asia',vn2:'asia'};
const MATCH_ROUTE={...PLATFORMS,oc1:'sea',sg2:'sea',tw2:'sea',vn2:'sea'};
const HISTORY_GAMES=5;
const LIMIT_PER_MINUTE=12;
const hits=new Map(),recent=new Map();

function cors(origin,env){const allowed=(env.ALLOWED_ORIGIN||'https://fluffynote.github.io').split(',').map(s=>s.trim());
  return allowed.includes(origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin'}:{};}
function reply(body,status,origin,env){return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store',...cors(origin,env)}});}
function limited(ip,now=Date.now()){const list=(hits.get(ip)||[]).filter(t=>now-t<60000);list.push(now);hits.set(ip,list);if(hits.size>5000)hits.clear();return list.length>LIMIT_PER_MINUTE;}
export function parseRiotId(id){const m=/^(.{3,16})#([A-Za-z0-9]{2,5})$/u.exec(String(id||'').trim());if(!m)return null;const name=m[1].trim();if(!name||/[\/\\?#%]/.test(name))return null;return {name,tag:m[2]};}

async function riot(url,key){const r=await fetch(url,{headers:{'X-Riot-Token':key}});let body=null;try{body=await r.json();}catch(e){body=null;}return {status:r.status,body};}

// Solo queue rank and the three highest mastery champions of one enemy player. Missing data is left out.
async function enemyInfo(region,puuid,key,diag){const out={};
  const [lg,ms]=await Promise.all([
    riot(`https://${region}.api.riotgames.com/lol/league/v4/entries/by-puuid/${encodeURIComponent(puuid)}`,key).catch(()=>null),
    riot(`https://${region}.api.riotgames.com/lol/champion-mastery/v4/champion-masteries/by-puuid/${encodeURIComponent(puuid)}/top?count=3`,key).catch(()=>null)]);
  const tally=(k,r)=>{const c=String(r?r.status:'net');diag[k][c]=(diag[k][c]||0)+1;};if(diag){tally('league',lg);tally('mastery',ms);}
  if(lg&&lg.status===200&&Array.isArray(lg.body)){const e=lg.body.find(x=>x.queueType==='RANKED_SOLO_5x5');
    out.rank=e?{tier:String(e.tier||''),division:String(e.rank||''),lp:Number(e.leaguePoints)||0,wins:Number(e.wins)||0,losses:Number(e.losses)||0}:{tier:'UNRANKED'};}
  if(ms&&ms.status===200&&Array.isArray(ms.body))out.mastery=ms.body.slice(0,3).map(m=>({championId:Number(m.championId)||0,level:Number(m.championLevel)||0,points:Number(m.championPoints)||0}));
  return out;}

export async function handle(request,env){
  const origin=request.headers.get('Origin')||'';const url=new URL(request.url);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...cors(origin,env),'Access-Control-Allow-Methods':'GET','Access-Control-Max-Age':'86400'}});
  if(request.method!=='GET'||(url.pathname!=='/game'&&url.pathname!=='/history'))return reply({error:'notfound'},404,origin,env);
  if(!Object.keys(cors(origin,env)).length)return reply({error:'origin'},403,origin,env);
  if(limited(request.headers.get('CF-Connecting-IP')||'?'))return reply({error:'busy'},429,origin,env);
  const rid=parseRiotId(url.searchParams.get('id')),region=String(url.searchParams.get('region')||'').toLowerCase();
  if(!rid||!PLATFORMS[region])return reply({error:'input'},400,origin,env);
  if(!env.RIOT_API_KEY)return reply({error:'key'},503,origin,env);
  if(url.pathname==='/history')return history(rid,region,origin,env);
  // The same lookup within a minute is answered from Cloudflare's cache, which saves Riot requests (the key has a low limit).
  const cache=typeof caches!=='undefined'?caches.default:null,ck=new Request(`https://cache.lbl-live/${region}/${encodeURIComponent((rid.name+'#'+rid.tag).toLowerCase())}`);
  // (The Cache API does nothing on workers.dev addresses, so each server copy also remembers its last minute of lookups.)
  const mk=ck.url,mem=recent.get(mk);if(mem&&Date.now()-mem.at<60000)return reply(mem.body,200,origin,env);
  if(cache){const hit=await cache.match(ck).catch(()=>null);if(hit)return reply(await hit.json(),200,origin,env);}
  const done=async body=>{recent.set(mk,{at:Date.now(),body});if(recent.size>2000)recent.clear();if(cache)await cache.put(ck,new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json','Cache-Control':'max-age=60'}})).catch(()=>{});return reply(body,200,origin,env);};
  const acc=await riot(`https://${PLATFORMS[region]}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(rid.name)}/${encodeURIComponent(rid.tag)}`,env.RIOT_API_KEY);
  if(acc.status===404)return reply({error:'player'},404,origin,env);
  if(acc.status===401||acc.status===403)return reply({error:'key'},503,origin,env);
  if(acc.status===429)return reply({error:'busy'},429,origin,env);
  if(acc.status!==200||!acc.body||!acc.body.puuid)return reply({error:'riot'},502,origin,env);
  const puuid=acc.body.puuid;
  const g=await riot(`https://${region}.api.riotgames.com/lol/spectator/v5/active-games/by-summoner/${encodeURIComponent(puuid)}`,env.RIOT_API_KEY);
  if(g.status===404)return done({inGame:false});
  if(g.status===401||g.status===403)return reply({error:'key'},503,origin,env);
  if(g.status===429)return reply({error:'busy'},429,origin,env);
  if(g.status!==200||!g.body||!Array.isArray(g.body.participants))return reply({error:'riot'},502,origin,env);
  const side=t=>t===100?'blue':t===200?'red':null,teams={blue:[],red:[]},diag={league:{},mastery:{}};let team=null;
  const me=g.body.participants.find(p=>p.puuid===puuid);team=me?side(me.teamId):null;
  const rows=await Promise.all(g.body.participants.map(async p=>{const s=side(p.teamId);if(!s)return null;
    const row={side:s,championId:Number(p.championId)||0,smite:p.spell1Id===11||p.spell2Id===11,you:p.puuid===puuid};
    if(team&&s!==team&&p.puuid)Object.assign(row,await enemyInfo(region,p.puuid,env.RIOT_API_KEY,diag));return row;}));
  for(const r of rows){if(!r)continue;const s=r.side;delete r.side;teams[s].push(r);}
  return done({diag,inGame:true,queue:Number(g.body.gameQueueConfigId)||0,minutes:Math.max(0,Math.floor((Number(g.body.gameLength)||0)/60)),team,teams});
}

// ---- Match history: your last few games, with what is needed to explain a loss. No names or ids go back. ----
// Costs 2 + HISTORY_GAMES + 1 Riot requests (account, match list, each match, and the timeline of the latest loss);
// the same Riot ID is answered from memory for 5 minutes.
const pick=p=>({championId:Number(p.championId)||0,position:String(p.teamPosition||''),k:Number(p.kills)||0,d:Number(p.deaths)||0,a:Number(p.assists)||0,
  cs:(Number(p.totalMinionsKilled)||0)+(Number(p.neutralMinionsKilled)||0),gold:Number(p.goldEarned)||0,level:Number(p.champLevel)||0,
  dmg:Number(p.totalDamageDealtToChampions)||0,phys:Number(p.physicalDamageDealtToChampions)||0,magic:Number(p.magicDamageDealtToChampions)||0,trueDmg:Number(p.trueDamageDealtToChampions)||0,
  taken:Number(p.totalDamageTaken)||0,vision:Number(p.visionScore)||0,wards:Number(p.wardsPlaced)||0,controlWards:Number(p.visionWardsBoughtInGame)||0,
  items:[p.item0,p.item1,p.item2,p.item3,p.item4,p.item5].map(x=>Number(x)||0).filter(Boolean)});
function teamSum(info,teamId){const t=(info.teams||[]).find(x=>x.teamId===teamId)||{},o=t.objectives||{},n=k=>Number(o[k]&&o[k].kills)||0,f=k=>!!(o[k]&&o[k].first);
  return {dragons:n('dragon'),barons:n('baron'),heralds:n('riftHerald'),grubs:n('horde'),towers:n('tower'),inhibitors:n('inhibitor'),kills:n('champion'),firstBlood:f('champion'),firstTower:f('tower')};}
function matchRow(m,puuid){const info=m&&m.info;if(!info||!Array.isArray(info.participants))return null;
  const me=info.participants.find(p=>p.puuid===puuid);if(!me)return null;
  const allies=info.participants.filter(p=>p.teamId===me.teamId),foes=info.participants.filter(p=>p.teamId!==me.teamId);
  const opp=me.teamPosition?foes.find(p=>p.teamPosition===me.teamPosition):null;
  const secs=Number(info.gameDuration)||0;
  return {queue:Number(info.queueId)||0,minutes:Math.round(secs/60),start:Number(info.gameStartTimestamp)||0,win:!!me.win,remake:secs>0&&secs<300||!!me.gameEndedInEarlySurrender,
    me:pick(me),opp:opp?pick(opp):null,allies:allies.filter(p=>p!==me).map(pick),foes:foes.map(pick),
    team:teamSum(info,me.teamId),enemy:teamSum(info,foes[0]?foes[0].teamId:0),_ids:{me:me.participantId,opp:opp?opp.participantId:0}};}
function laneAt(tl,ids,minute){const fr=tl&&tl.info&&Array.isArray(tl.info.frames)?tl.info.frames[minute]:null;if(!fr||!fr.participantFrames)return null;
  const one=id=>{const f=fr.participantFrames[String(id)];return f?{gold:Number(f.totalGold)||0,cs:(Number(f.minionsKilled)||0)+(Number(f.jungleMinionsKilled)||0),level:Number(f.level)||0}:null;};
  return {me:one(ids.me),opp:ids.opp?one(ids.opp):null};}
function earlyDeaths(tl,id,minute){let n=0;for(const fr of (tl&&tl.info&&tl.info.frames)||[])for(const e of fr.events||[])if(e.type==='CHAMPION_KILL'&&e.victimId===id&&(Number(e.timestamp)||0)<minute*60000)n++;return n;}
async function history(rid,region,origin,env){
  const key=env.RIOT_API_KEY,route=MATCH_ROUTE[region],mk=`history/${region}/${(rid.name+'#'+rid.tag).toLowerCase()}`,mem=recent.get(mk);
  if(mem&&Date.now()-mem.at<300000)return reply(mem.body,200,origin,env);
  const acc=await riot(`https://${PLATFORMS[region]}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(rid.name)}/${encodeURIComponent(rid.tag)}`,key);
  const fail=st=>st===404?['player',404]:st===401||st===403?['key',503]:st===429?['busy',429]:['riot',502];
  if(acc.status!==200||!acc.body||!acc.body.puuid){const [e,c]=fail(acc.status);return reply({error:e},c,origin,env);}
  const puuid=acc.body.puuid;
  const ids=await riot(`https://${route}.api.riotgames.com/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?start=0&count=${HISTORY_GAMES}`,key);
  if(ids.status!==200||!Array.isArray(ids.body)){const [e,c]=fail(ids.status);return reply({error:e},c,origin,env);}
  const ms=await Promise.all(ids.body.slice(0,HISTORY_GAMES).map(id=>riot(`https://${route}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(String(id))}`,key).catch(()=>null)));
  if(ms.some(m=>m&&m.status===429))return reply({error:'busy'},429,origin,env);
  const games=[];ms.forEach((m,i)=>{const row=m&&m.status===200?matchRow(m.body,puuid):null;if(row){row._id=String(ids.body[i]);games.push(row);}});
  // The latest real loss also gets its first 15 minutes from the timeline: gold, farm and deaths against your lane opponent.
  const loss=games.find(g=>!g.win&&!g.remake);
  if(loss){const tl=await riot(`https://${route}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(loss._id)}/timeline`,key).catch(()=>null);
    if(tl&&tl.status===200){loss.early={at10:laneAt(tl.body,loss._ids,10),at15:laneAt(tl.body,loss._ids,15),deathsBefore15:earlyDeaths(tl.body,loss._ids.me,15)};}}
  for(const g of games){delete g._ids;delete g._id;}
  const body={games};recent.set(mk,{at:Date.now(),body});if(recent.size>2000)recent.clear();
  return reply(body,200,origin,env);}
export default {fetch:(request,env)=>handle(request,env).catch(()=>reply({error:'riot'},502,request.headers.get('Origin')||'',env))};
