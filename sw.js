/* Versioned PWA cache. Network-first for JS/CSS/HTML so a previous offline build
   cannot silently hide newly added champion selectors after an update. */
const CACHE='lbl-experiment-v44-live';
const LOCAL=['./','./index.html','./style.css','./data/champion_stats.js','./data/items_catalog.js','./data/items.js','./roster.js','./data/patch_notes.js','./ability_models.js','./passive_models.js','./data/ability_review.js','./sequence_conditions.js','./role_quests.js','./inventory.js','./item_passives.js','./engine.js','./data/ability_cooldowns.js','./data/ability_cc.js','./data/ability_heals.js','./offense_models.js','./tradeoff_models.js','./reliability_models.js','./response_models.js','./search.js','./data/champion_profiles.js','./item_fit.js','./data/champion_draft.js','./data/meta_builds.js','./data/runes_catalog.js','./data/meta_prev.js','./data/champion_keys.js','./data/live_config.js','./smart_search.js','./draft.js','./review.js','./app.js','./tour.js','./icon.svg','./icon-192.png','./icon-512.png','./manifest.webmanifest'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(LOCAL)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('lbl-experiment-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||new URL(request.url).origin!==location.origin)return;
 const path=new URL(request.url).pathname;
 const freshShell=path.endsWith('/')||/\/(?:index\.html|champion_stats\.js|items_catalog\.js|items\.js|roster\.js|ability_models\.js|passive_models\.js|patch_notes\.js|ability_review\.js|sequence_conditions\.js|role_quests\.js|inventory\.js|item_passives\.js|engine\.js|offense_models\.js|tradeoff_models\.js|reliability_models\.js|ability_review\.js|response_models\.js|app\.js|review\.js|tour\.js|item_fit\.js|champion_draft\.js|meta_builds\.js|runes_catalog\.js|meta_prev\.js|champion_keys\.js|live_config\.js|smart_search\.js|draft\.js|search\.js|champion_profiles\.js|ability_cooldowns\.js|ability_cc\.js|ability_heals\.js|style\.css)$/.test(path);
 if(freshShell){
  // Fresh copy first. If the network fails or answers with an error (for example
  // while a new version is being published), use the saved copy instead, and
  // never hand the page an empty answer.
  event.respondWith(fetch(request,{cache:'no-store'}).then(response=>{
   if(response.ok){const cloned=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(request,cloned)));return response;}
   return caches.match(request,{ignoreSearch:true}).then(cached=>cached||response);
  }).catch(()=>caches.match(request,{ignoreSearch:true}).then(cached=>cached||Response.error())));
 }else{
  // Artwork and icons: cache on first use so the installed app keeps its pictures offline.
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{if(response.ok&&path.includes('/assets/')){const c=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(request,c)));}return response;})));
 }
});
