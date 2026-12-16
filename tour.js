/* League Build Lab — step-by-step tutorial ("Got it" steps) and the feedback box.
 * The tutorial starts by itself the first time both champions are picked, and can be replayed
 * from the Help button. Each step points at one part of the page and explains it. */
(function(root){
'use strict';
const STEPS=[
 {sel:null,title:'Welcome to League Build Lab',text:'This site shows what really happens in a fight. Will you survive the enemy\'s burst? How much damage do you deal? Would one item change the outcome? This short tour shows you how to use it.'},
 {sel:'#smartLab',title:'The search box',text:'Type what you want in your own words, like “I\'m Ahri, he\'s Zed”, “Garen top vs Darius” or “counter Yasuo”. Suggestions appear as you type and narrow with each letter; nicknames (MF, TF) and typos work. For a matchup it shows the two items worth comparing, and one tap opens the fight in the lab. Your recent searches show under the box, and “Share this comparison” gives a link that opens straight to it.'},
 {sel:'.rail-link[data-view="draft"]',title:'Draft',text:'Picking in champion select? Quick pick gives one answer for your lane against one enemy. Full draft finds the champion that fits your whole team and beats theirs, suggests your whole team or bans, and keeps your champion pool. Also: the bot lane 2 v 2, a review of your last games and patch alerts.'},
 {sel:'.rail-link[data-view="champions"]',title:'Champions',text:'One page per champion: its build and runes from high-rank games, who gives it trouble, its good matchups, and when it is strongest.'},
 {sel:'.encounter-duel',title:'Your matchup',text:'You on the left, the enemy on the right. Tap either champion to change it at any time.'},
 {sel:'.intent',title:'What are you testing?',text:'Choose a goal: survive the enemy\'s burst, keep your damage, or spend your gold well. The results change to answer that question.'},
 {sel:'#simplePanel',title:'The verdict',text:'Who wins a 1 v 1 duel with your build, whether you survive the enemy\'s full burst, and who wins at every level from 1 to 18. Tap “See the fight hit by hit” for every cast, stun and basic attack.'},
 {sel:'.simple-setup',title:'Only two picks needed',text:'Pick your champion and the enemy, then a game minute. Items, levels and your position fill in for you from high-rank builds (or the usual build when there is no data). Untick the box to fill things in yourself.'},
 {sel:'#modeToggle',title:'Simple view or full lab',text:'This is the simple view. “Full lab” (or “Customize everything” at the bottom) opens everything else: comparing items, item ideas and survival details. You can switch back anytime.'},
 {sel:'.config-panel',title:'Set up the fight',text:'Set your level, the enemy\'s level and AP or AD, and your starting health. A new experiment starts blank: level 1, base stats, no items.'},
 {sel:'.config-block.spells',title:'Spells that land',text:'These are the enemy\'s spells. Switch off any spell you would dodge, and the result updates.'},
 {sel:'#inventoryStatus',title:'Your build',text:'Add up to 6 items, including boots. Comparing never changes them. Use “Compare this slot” to choose which item the experiment swaps. An empty slot tests the experiment as an extra item.'},
 {sel:'#enemyItemsStatus',title:'Enemy items and role quests',text:'Give the enemy their items too: their stats and passives count both ways. Role quests add the lane quest rewards for either side.'},
 {sel:'.compare-header',title:'Current item vs the experiment',text:'Left is the item in your compared slot. Right is the item you want to test. Pick any item on the right to see the difference.'},
 {sel:'.timeline-box',title:'The verdict',text:'Above: whether you survive with each item and how much HP is left. Here: the fight hit by hit. Tap a hit below the chart to see its exact numbers.'},
 {sel:'#myDamageBtn',title:'My damage',text:'Your full ability combo on the enemy, counting your items, passives and the enemy\'s defensive items.'},
 {sel:'#duelBtn',title:'Duel',text:'Both champions fight each other with real cooldowns, crowd control, basic attacks and runes until one falls. See who wins, the fight hit by hit, and who wins at every level.'},
 {sel:'.discover-panel',title:'Ideas (optional)',text:'Press “Show item ideas” to see items your build can legally hold, ranked for this exact fight. They stay hidden until you ask. Below it: how much extra defense you need to survive.'},
 {sel:'.bottom-band',title:'Keep and share',text:'Save an experiment to your notebook, or share a link so a friend opens the exact same fight.'},
 {sel:'#feedbackLink',title:'Tell us what you think',text:'Found a bug or have an idea? Send feedback here. You can replay this tour anytime from the Help button.'}
];
const DRAFT_STEPS=[
 {sel:'#draftPanel .draft-tabs',title:'Seven draft tools',text:'Quick pick, Full draft, Enemy team, What to buy, Bot lane 2 v 2, My games and Patch alerts. This tour opens each one for you; tap a tab anytime to switch.'},
 {mode:'quick',sel:'select[data-quick="foe"]',title:'Quick pick',text:'Choose your position above, then the enemy you will face, and press “Show my pick”. You get one champion with its runes and items. “More” shows the full reasons.'},
 {mode:'draft',sel:'.draft-form',title:'Full draft',text:'Your position, your teammates, the enemy team and your lane opponent. Fill in as much or as little as you know: even only your teammates works.'},
 {mode:'draft',sel:'.draft-pool',title:'My champion pool',text:'Add the champions you play in each position. With the box ticked, every suggestion sticks to your pool.'},
 {mode:'draft',sel:'[data-action="draft-run"]',title:'Find my best pick',text:'Ranks every champion for your position on five things: the lane duel, what your team is missing (the synergy part), its 1v1s against the rest of their team, how it fits the 5 v 5 teamfight (engage, poke, peel, dive, tanks, who starts fights and who follows up), and high-rank win rates. The whole game counts more than the lane, so the top pick is good for the whole game. Each pick lists six items with why, a build path for each item (cheap parts first), and the high-rank rune page.'},
 {mode:'draft',sel:'[data-action="draft-team"]',title:'Suggest my whole team',text:'Builds a full team from what you know, even from one enemy pick. Each pick also fits the ones before it.'},
 {mode:'draft',sel:'[data-action="draft-bans"]',title:'Suggest bans',text:'Champions that beat your teammates or your best picks, or that are strong this patch, with the reasons.'},
 {mode:'enemy',sel:'select[data-enemyteam="0"]',title:'Enemy team',text:'In a game, type in their champions from the loading screen and press “Sum up their team”: their damage type, who to watch out for, when each of them gets strong, and what helps against them. “Pick against this team” sends them to Full draft.'},
 {mode:'enemy',sel:'.live-box',when:()=>!!(root.LabLiveConfig&&root.LabLiveConfig.url),title:'Find my game',text:'In a game? Type your Riot ID (Name#TAG) and region and press Find. Both teams fill in by themselves, with positions guessed from each champion\'s usual role and Smite. Each enemy\'s solo queue rank and top mastery champions show right under the box, your Riot ID is remembered on this device ("Forget it" clears it), every lane matchup appears below, and you get counter picks for your lane.'},
 {mode:'enemy',sel:'.companion-get',when:()=>!!(root.LabLiveConfig&&root.LabLiveConfig.url),title:'Desktop app for Windows',text:'Free, and no typing: it reads your League client. It links your Riot ID, follows champ select (suggested picks, then their team and your plan), imports runes, items and spells (at lock-in or when you press Import now), puts everyone in the right lane, gives live tips in game, and lets you accept, ban and pick from your phone. Accepting matches automatically is a switch in the app window: click the app\'s icon by the clock.'},
 {mode:'enemy',sel:'select[data-yourteam="0"]',title:'Lane by lane',text:'Add your own team too, by position, for every lane matchup: who wins the 1 v 1 and when, high-rank results, and the items to buy. “Compare items” opens that matchup.'},
 {mode:'shop',sel:'select[data-shop="me"]',title:'What to buy next',text:'Mid-game in the shop? Choose your champion, your position and, if you like, your lane opponent.'},
 {mode:'shop',sel:'.shop-gold',title:'Your gold and items',text:'Type the gold you have and add the items and parts you own. “What should I buy?” shows the next item of your build and marks each part “now”, “later” or “have”. After buying, tap “I bought these” and your items and gold update.'},
 {mode:'duo',sel:'select[data-duo="you"]',title:'Bot lane 2 v 2',text:'Pick both duos and a game minute to see who wins the 2 v 2, who dies when and the health left. It is an estimate and says what it leaves out.'},
 {mode:'games',sel:'#draftPanel .live-box',when:()=>!!(root.LabLiveConfig&&root.LabLiveConfig.url),title:'My games',text:'Press "Review my games" to read your last 5 games from Riot. Each loss lists what most likely cost it, from the game\'s own numbers: deaths, gold and farm against your lane opponent, damage, defense items, vision and objectives. Wins show what went well.'},
 {mode:'alerts',sel:'#draftPanel h1',title:'Patch alerts',text:'When a new patch arrives this lists what changed for each champion in high-rank games: win rate, most built item, keystone and how often it is played.'}
];
const CHAMP_STEPS=[
 {sel:'#smartChamp',title:'Search',text:'Type a champion, or a whole matchup like “MF bot vs Jinx”. Typos and nicknames are fine.'},
 {sel:'select[data-champ="id"]',title:'Pick a champion',text:'Or choose one from the list.'},
 {sel:'#champPanel [data-tab="tier"]',title:'Tier list',text:'Every champion in each position, ranked S to D on high-rank win rates this patch and this site\'s lane duels. Tap a champion for its page.'},
 {sel:'.champ-labels',title:'In plain words',text:'Short labels like “Scales late” or “Strong early, falls off”, and its high-rank win rate.'},
 {sel:'#champMain .draft-items',title:'Build and runes',text:'The build high-rank players use (or the usual build for its class), with why, and the most used rune page.'},
 {sel:'#champMain .build-path',title:'Build paths',text:'Under each item: the parts to buy, cheapest first, and the gold to combine them. Prices are Riot\'s for this patch.'},
 {sel:'#champMain .champ-h',title:'Counters and good matchups',text:'Who gives this champion trouble and who it beats, from high-rank games and this site\'s duels. “Compare” shows the matchup and the two items to compare against that enemy.'},
 {sel:'.spike-chart',title:'Power through the game',text:'How it does in 1 v 1s from minute 3 to 35, where it spikes and why, and its win rate in short and long games.'}
];
const DONE_KEY='lbl:tour';
const pageNow=()=>{const d=document.getElementById('draftPanel'),c=document.getElementById('champPanel');return d&&!d.hidden?'draft':c&&!c.hidden?'champions':'lab';};
const SETS={lab:STEPS,draft:DRAFT_STEPS,champions:CHAMP_STEPS};
let idx=-1,box=null,ring=null;
const store={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
function esc(t){return String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);}
function visible(el){if(!el)return false;const r=el.getBoundingClientRect();return r.width>0&&r.height>0;}
const curMode=()=>{const a=document.querySelector('#draftPanel .draft-tabs [aria-selected="true"]');return a?a.dataset.mode:null;};
const toMode=m=>{if(!m||curMode()===m)return;const b=document.querySelector(`#draftPanel .draft-tabs [data-mode="${m}"]`);if(b)b.click();};
let startMode=null;
// Steps with a mode open that draft tab first, so the tour covers every tool.
function steps(){return (SETS[pageNow()]||STEPS).filter(s=>(!s.when||s.when())&&(!s.sel||(s.mode&&pageNow()==='draft')||visible(document.querySelector(s.sel))));}
function place(){
 const list=steps(),st=list[idx];if(!st){end(true);return;}
 const el=st.sel?document.querySelector(st.sel):null;
 const mobile=innerWidth<=700;
 if(el){const r=el.getBoundingClientRect();
  ring.hidden=false;Object.assign(ring.style,{top:(r.top-6)+'px',left:(r.left-6)+'px',width:(r.width+12)+'px',height:(r.height+12)+'px'});
  if(mobile){Object.assign(box.style,{left:'12px',right:'12px',top:'',bottom:'12px',width:''});}
  else{const w=Math.min(380,innerWidth-24);let left=Math.min(Math.max(12,r.left),innerWidth-w-12);
   const below=r.bottom+14,above=r.top-14;let top=below+220<innerHeight?below:Math.max(12,above-220);
   if(r.height>innerHeight*.6)top=Math.max(12,Math.min(innerHeight-240,r.top+20)),left=Math.min(innerWidth-w-12,r.right+14>innerWidth-w-12?r.left+20:r.right+14);
   Object.assign(box.style,{left:left+'px',top:top+'px',right:'',bottom:'',width:w+'px'});}
 }else{ring.hidden=true;Object.assign(box.style,mobile?{left:'12px',right:'12px',top:'',bottom:'12px',width:''}:{left:'50%',top:'30%',right:'',bottom:'',width:'420px',transform:'translateX(-50%)'});}
 if(el||mobile)box.style.transform='';
 const last=idx===list.length-1;
 box.innerHTML=`<div class="tour-count">Step ${idx+1} of ${list.length}</div><h3>${esc(st.title)}</h3><p>${esc(st.text)}</p>
 <div class="tour-actions">${idx>0?'<button type="button" class="tour-back" data-tour="back">Back</button>':''}<button type="button" class="tour-skip" data-tour="skip">${last?'Close':'Skip tutorial'}</button><button type="button" class="tour-next" data-tour="next">${last?'Got it, finish':'Got it'}</button></div>`;
 // Keep the whole box (and its buttons) on screen now that its real height is known: below the target,
 // else above it, else as low as fits.
 if(el&&!mobile){const r=el.getBoundingClientRect(),h=box.offsetHeight,top=parseFloat(box.style.top)||12;
  if(top+h>innerHeight-12){const above=r.top-14-h;box.style.top=(above>=12&&r.height<=innerHeight*.6?above:Math.max(12,innerHeight-h-12))+'px';}}
 box.querySelector('.tour-next').focus({preventScroll:true});
}
function show(){
 const list=steps(),st=list[idx];if(!st){end(true);return;}
 if(st.mode)toMode(st.mode);
 const el=st.sel?document.querySelector(st.sel):null;
 if(el){const r=el.getBoundingClientRect();const want=innerWidth<=700?innerHeight*.12:innerHeight*.18;
  if(r.top<0||r.bottom>innerHeight*.62||r.top>innerHeight*.5)scrollTo({top:Math.max(0,scrollY+r.top-want),behavior:'auto'});}
 requestAnimationFrame(place);
}
function onKey(e){if(idx<0)return;if(e.key==='Escape')end(true);else if(e.key==='ArrowRight')next();else if(e.key==='ArrowLeft')back();}
function next(){if(idx>=steps().length-1){end(true);return;}idx++;show();}
function back(){if(idx>0){idx--;show();}}
function end(done){const pg=idx>=0?pageNow():null;idx=-1;if(startMode&&pg==='draft'){const m=startMode;startMode=null;toMode(m);}startMode=null;if(box)box.remove();if(ring)ring.remove();box=ring=null;if(done&&pg)store.set(pg==='lab'?DONE_KEY:DONE_KEY+':'+pg,'1');removeEventListener('resize',place);removeEventListener('scroll',place,true);document.removeEventListener('keydown',onKey);}
function start(){
 end(false);idx=0;startMode=pageNow()==='draft'?curMode():null;
 ring=document.createElement('div');ring.className='tour-ring';ring.hidden=true;
 box=document.createElement('div');box.className='tour-box';box.setAttribute('role','dialog');box.setAttribute('aria-label','Tutorial');
 box.addEventListener('click',e=>{const t=e.target.closest('[data-tour]');if(!t)return;e.stopPropagation();const a=t.dataset.tour;if(a==='next')next();else if(a==='back')back();else end(true);});
 document.body.append(ring,box);addEventListener('resize',place);addEventListener('scroll',place,true);document.addEventListener('keydown',onKey);show();
}
// First visit: start once the lab is on screen (after both champions are picked).
// Draft and Champions: a short tour the first time each is opened.
function maybeAutoStartPage(){const pg=pageNow();if(pg==='lab'||idx>=0||navigator.webdriver||store.get(DONE_KEY+':'+pg))return;setTimeout(()=>{if(idx<0&&pageNow()===pg&&!store.get(DONE_KEY+':'+pg))start();},700);}
function maybeAutoStart(){if(store.get(DONE_KEY)||idx>=0||navigator.webdriver)return;const g=document.querySelector('.lab-grid');if(g&&!g.hidden&&visible(g))setTimeout(()=>{if(idx<0&&!store.get(DONE_KEY))start();},400);}
if(typeof addEventListener==="function")addEventListener("load",()=>setTimeout(maybeAutoStart,600));
const API={start,end,maybeAutoStart,maybeAutoStartPage,STEPS,DRAFT_STEPS,CHAMP_STEPS,pageNow,active:()=>idx>=0};
root.LabTour=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
