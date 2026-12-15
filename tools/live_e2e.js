// End-to-end check of "Find my game" with a real game in progress: finds a top player who is in a game,
// looks up one of its players through the live server, and prints only counts and status codes
// (no names, ids or ranks). Needs RIOT_API_KEY and the server address as the first argument.
'use strict';
const base=(process.argv[2]||'').replace(/\/$/,''),key=process.env.RIOT_API_KEY||'';
const ORIGIN='https://fluffynote.github.io';
const REGIONS=[['euw1','europe'],['kr','asia'],['na1','americas']];
async function riot(url){const r=await fetch(url,{headers:{'X-Riot-Token':key}});let b=null;try{b=await r.json();}catch(e){}return {status:r.status,body:b};}
(async()=>{
  if(!base||!key){console.log('Live game check: skipped (no server address or Riot key).');return;}
  for(const [region,platform] of REGIONS){
    // Top solo queue players play a lot: one of the first 15 is usually in a game.
    const top=await riot(`https://${region}.api.riotgames.com/lol/league/v4/challengerleagues/by-queue/RANKED_SOLO_5x5`);
    const list=top.body&&Array.isArray(top.body.entries)?top.body.entries.filter(x=>x.puuid).slice(0,15):[];
    console.log(`Live game check (${region}): top players HTTP ${top.status}, ${list.length} to try`);
    if(list.length){const lg=await riot(`https://${region}.api.riotgames.com/lol/league/v4/entries/by-puuid/${encodeURIComponent(list[0].puuid)}`);
      console.log(`  Riot rank lookup for one player: HTTP ${lg.status}${Array.isArray(lg.body)?`, ${lg.body.length} entries`:''}`);}
    for(const p of list){
      const sp=await riot(`https://${region}.api.riotgames.com/lol/spectator/v5/active-games/by-summoner/${encodeURIComponent(p.puuid)}`);
      if(sp.status!==200)continue;
      const parts=sp.body&&Array.isArray(sp.body.participants)?sp.body.participants:[];
      console.log(`  found a game: ${parts.length} players, ${parts.filter(x=>x.puuid).length} with a player id`);
      const acc=await riot(`https://${platform}.api.riotgames.com/riot/account/v1/accounts/by-puuid/${encodeURIComponent(p.puuid)}`);
      if(acc.status!==200||!acc.body||!acc.body.gameName){console.log(`  account lookup HTTP ${acc.status}`);break;}
      const id=`${acc.body.gameName}#${acc.body.tagLine}`;
      const r=await fetch(`${base}/game?id=${encodeURIComponent(id)}&region=${region}`,{headers:{Origin:ORIGIN}});
      let b=null;try{b=await r.json();}catch(e){}
      if(!b||!b.inGame){console.log(`  server: HTTP ${r.status} ${b&&b.error?'error '+b.error:'not in game'}`);break;}
      const all=[...(b.teams.blue||[]),...(b.teams.red||[])],foes=b.team?(b.teams[b.team==='red'?'blue':'red']||[]):[];
      console.log(`  server: HTTP ${r.status}, ${all.length} players, your side found: ${b.team?'yes':'no'}, enemies with rank ${foes.filter(x=>x.rank).length}/${foes.length}, with mastery ${foes.filter(x=>x.mastery).length}/${foes.length}${b.diag?', Riot answers '+JSON.stringify(b.diag):''}`);
      const h=await fetch(`${base}/history?id=${encodeURIComponent(id)}&region=${region}`,{headers:{Origin:ORIGIN}});let hb=null;try{hb=await h.json();}catch(e){}
      const gs=hb&&Array.isArray(hb.games)?hb.games:[];
      console.log(`  match history: HTTP ${h.status}${hb&&hb.error?' error '+hb.error:''}, ${gs.length} games, ${gs.filter(g=>g.opp).length} with a lane opponent, latest loss timeline: ${gs.some(g=>g.early&&g.early.at15)?'yes':'no'}`);
      return;
    }
  }
})().catch(e=>console.log('Live game check: failed ('+String(e&&e.message||e).slice(0,100)+')'));
