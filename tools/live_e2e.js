// End-to-end check of "Find my game" with a real game in progress: finds a featured game through Riot,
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
    const fg=await riot(`https://${region}.api.riotgames.com/lol/spectator/v5/featured-games`);
    const games=fg.body&&Array.isArray(fg.body.gameList)?fg.body.gameList:[];
    console.log(`Live game check (${region}): featured games HTTP ${fg.status}, ${games.length} games`);
    for(const g of games.slice(0,3)){
      const p=(g.participants||[]).find(x=>x.puuid&&!x.bot);if(!p)continue;
      const lg=await riot(`https://${region}.api.riotgames.com/lol/league/v4/entries/by-puuid/${encodeURIComponent(p.puuid)}`);
      console.log(`  Riot rank lookup for one player: HTTP ${lg.status}${Array.isArray(lg.body)?`, ${lg.body.length} entries`:''}`);
      const acc=await riot(`https://${platform}.api.riotgames.com/riot/account/v1/accounts/by-puuid/${encodeURIComponent(p.puuid)}`);
      if(acc.status!==200||!acc.body||!acc.body.gameName){console.log(`  account lookup HTTP ${acc.status}`);continue;}
      const id=`${acc.body.gameName}#${acc.body.tagLine}`;
      const r=await fetch(`${base}/game?id=${encodeURIComponent(id)}&region=${region}`,{headers:{Origin:ORIGIN}});
      let b=null;try{b=await r.json();}catch(e){}
      if(!b||!b.inGame){console.log(`  server: HTTP ${r.status} ${b&&b.error?'error '+b.error:'not in game'}`);continue;}
      const all=[...(b.teams.blue||[]),...(b.teams.red||[])],foes=b.team?(b.teams[b.team==='red'?'blue':'red']||[]):[];
      console.log(`  server: HTTP ${r.status}, ${all.length} players, your side found: ${b.team?'yes':'no'}, enemies with rank ${foes.filter(x=>x.rank).length}/${foes.length}, with mastery ${foes.filter(x=>x.mastery).length}/${foes.length}${b.diag?', Riot answers '+JSON.stringify(b.diag):''}`);
      return;
    }
  }
})().catch(e=>console.log('Live game check: failed ('+String(e&&e.message||e).slice(0,100)+')'));
