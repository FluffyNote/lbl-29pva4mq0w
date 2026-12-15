/* Posts League Build Lab news to a Discord channel through a webhook.
 *   node tools/discord_notify.js release <old patch_notes.js>   new site version (compared with the old file)
 *   node tools/discord_notify.js alerts                          patch alerts after a new League patch
 *   node tools/discord_notify.js announce                        the current version again (manual run)
 *   node tools/discord_notify.js test                            one test post
 * The webhook address comes only from the DISCORD_WEBHOOK_URL environment variable (a repository secret)
 * and is never printed. Without it, nothing is sent. A failed post never fails the site update. */
'use strict';
const path=require('path');
const ROOT=path.resolve(__dirname,'..');
const SITE='https://fluffynote.github.io/lbl-29pva4mq0w/';
const LIMIT=1900;

const vnum=v=>String(v||'0').split('.').map(Number).reduce((a,x)=>a*1000+(x||0),0);
const clip=(s,n=LIMIT)=>s.length<=n?s:s.slice(0,n-1)+'…';
const firstSentence=x=>String(x).split(/(?<=\.)\s/)[0];
// Discord markdown: keep text from being read as formatting or mentions.
const plain=s=>String(s).replace(/([*_~`|>\\])/g,'\\$1').replace(/@/g,'@\u200b');

function releaseMessage(notes,prevVersion){
  const fresh=notes.NOTES.filter(n=>!n.quiet&&vnum(n.version)>vnum(prevVersion));
  if(!fresh.length)return null;
  const lines=[`**League Build Lab ${plain(notes.current)} is live**`];
  // Quiet versions (groundwork only) are not announced.
  for(const n of fresh.slice(0,3)){
    lines.push('',`__${plain(n.title)}__`);
    for(const b of (n.brief&&n.brief.length?n.brief:n.notes.map(firstSentence)).slice(0,8))lines.push('• '+plain(b));
  }
  lines.push('',`Open the site: ${SITE}`);
  return clip(lines.join('\n'));
}

function alertsMessage(a){
  if(!a||!a.ready||!(a.alerts.length||a.wiki.length))return null;
  const RN={top:'Top',jungle:'Jungle',mid:'Mid',bot:'Bot',support:'Support'};
  const lines=[`**Patch alerts: League patch ${plain(a.patch)}** (compared with ${plain(a.prevPatch)}, high-rank games)`];
  for(const x of a.alerts.slice(0,12))lines.push(`• **${plain(x.name)}** ${RN[x.role]||x.role}: ${plain(x.notes.join('; '))}`);
  if(a.alerts.length>12)lines.push(`…and ${a.alerts.length-12} more on the site.`);
  if(a.wiki.length)lines.push('',`Ability numbers changed for: ${plain(a.wiki.slice(0,15).map(w=>w.name).join(', '))}${a.wiki.length>15?' and others':''}`);
  lines.push('',`All alerts: ${SITE} (Draft, then Patch alerts)`);
  return clip(lines.join('\n'));
}

function webhook(){
  const url=process.env.DISCORD_WEBHOOK_URL||'';
  if(!url)return null;
  if(!/^https:\/\/(discord\.com|discordapp\.com|ptb\.discord\.com|canary\.discord\.com)\/api\/webhooks\/\d+\/[\w-]+$/.test(url.trim())){
    console.log('Discord: the DISCORD_WEBHOOK_URL secret is not a Discord webhook address; nothing sent.');return null;}
  return url.trim();
}

async function send(content){
  const url=webhook();
  if(!url){console.log('Discord: no webhook set; nothing sent.');return false;}
  try{
    const r=await fetch(url+'?wait=true',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({content,username:'League Build Lab',allowed_mentions:{parse:[]}})});
    console.log(`Discord: ${r.ok?'posted':'not posted'} (HTTP ${r.status}).`);return r.ok;
  }catch(e){console.log('Discord: could not reach Discord; nothing sent.');return false;}
}

function loadAlerts(){
  const g=globalThis;
  g.LabMeta=require(path.join(ROOT,'data/meta_builds.js'));
  g.LabMetaPrev=require(path.join(ROOT,'data/meta_prev.js'));
  return require(path.join(ROOT,'draft.js')).patchAlerts();
}

async function main(){
  const [mode,arg]=process.argv.slice(2);
  if(mode==='test')return send('Test post: League Build Lab notifications are connected. New versions and patch alerts will show up here.');
  if(mode==='release'){
    const now=require(path.join(ROOT,'data/patch_notes.js'));
    let prev='0';try{prev=require(path.resolve(arg)).current;}catch(e){console.log('Discord: no earlier version to compare with; nothing sent.');return;}
    const msg=releaseMessage(now,prev);if(!msg){console.log(`Discord: version ${now.current} was already out; nothing sent.`);return;}
    return send(msg);
  }
  if(mode==='announce'){const now=require(path.join(ROOT,'data/patch_notes.js'));const prev=(now.NOTES[1]||{}).version||'0';return send(releaseMessage(now,prev));}
  if(mode==='alerts'){const msg=alertsMessage(loadAlerts());if(!msg){console.log('Discord: no patch alerts to post.');return;}return send(msg);}
  console.log('Usage: node tools/discord_notify.js release <old patch_notes.js> | alerts | test');
}
if(require.main===module)main().then(()=>process.exit(0),()=>process.exit(0));
module.exports={releaseMessage,alertsMessage,webhook,plain};
