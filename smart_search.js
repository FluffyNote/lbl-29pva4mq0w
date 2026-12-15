/* League Build Lab — smart search (smart_search.js). Reads plain phrases like "Ahri mid vs Zed", "I'm Zed, she's Ahri",
 * "mf bot against jinx" or "what counters yasuo" with keyword rules only (no language model, no server):
 * champion names, nicknames and small typos, positions, and words that say whose champion is whose.
 * Returns what it understood plus the closest matches for anything it could not place. */
(function(root){
'use strict';
const req=n=>typeof require==='function'?require(n):null;
const E=root.LabEngine||req('./engine.js');

// Common nicknames. Only ids that exist in the roster are kept.
const NICK={mf:'missfortune',miss:'missfortune',tf:'twistedfate',j4:'jarvaniv',jarvan:'jarvaniv',jarvan4:'jarvaniv',asol:'aurelionsol',aurelion:'aurelionsol',
 cait:'caitlyn',ez:'ezreal',voli:'volibear',mumu:'amumu',kass:'kassadin',kat:'katarina',lb:'leblanc',morde:'mordekaiser',mord:'mordekaiser',naut:'nautilus',
 noc:'nocturne',ori:'orianna',panth:'pantheon',renek:'renekton',sej:'sejuani',trynd:'tryndamere',tryn:'tryndamere',vlad:'vladimir',ww:'warwick',xin:'xinzhao',
 yi:'masteryi',master:'masteryi',gp:'gangplank',kog:'kogmaw',cho:'chogath',mundo:'drmundo',dr:'drmundo',heimer:'heimerdinger',heimy:'heimerdinger',fiddle:'fiddlesticks',
 malph:'malphite',rek:'reksai',kha:'khazix',khazix:'khazix',kaisa:'kaisa',velkoz:'velkoz',vel:'velkoz',belveth:'belveth',bel:'belveth',ksante:'ksante',blitz:'blitzcrank',
 lee:'leesin',yas:'yasuo',hec:'hecarim',eve:'evelynn',tahm:'tahmkench',kench:'tahmkench',aph:'aphelios',aphe:'aphelios',sera:'seraphine',nida:'nidalee',liss:'lissandra',
 zil:'zilean',vik:'viktor',sing:'singed',trist:'tristana',raka:'soraka',ali:'alistar',naafiri:'naafiri',pyke:'pyke',fio:'fiora',gwen:'gwen',ilaoi:'illaoi',
 karth:'karthus',kayle:'kayle',kindred:'kindred',kled:'kled',leo:'leona',lulu:'lulu',malz:'malzahar',mao:'maokai',morg:'morgana',nami:'nami',nas:'nasus',
 olaf:'olaf',quinn:'quinn',rammus:'rammus',renata:'renata',riven:'riven',rumble:'rumble',ryze:'ryze',sam:'samira',shyv:'shyvana',shy:'shyvana',sk:'skarner',
 syn:'syndra',talon:'talon',taric:'taric',teemo:'teemo',thresh:'thresh',udyr:'udyr',urgot:'urgot',varus:'varus',vayne:'vayne',veig:'veigar',vex:'vex',
 wu:'monkeyking',wukong:'monkeyking',monkey:'monkeyking',xer:'xerath',yuumi:'yuumi',zac:'zac',zed:'zed',zeri:'zeri',ziggs:'ziggs',zoe:'zoe',zyra:'zyra',
 nunu:'nunu',willump:'nunu',ivern:'ivern',jayce:'jayce',jhin:'jhin',jinx:'jinx',kalista:'kalista',karma:'karma',kennen:'kennen',lucian:'lucian',lux:'lux',
 milio:'milio',neeko:'neeko',nilah:'nilah',poppy:'poppy',qiyana:'qiyana',rakan:'rakan',rell:'rell',sett:'sett',shaco:'shaco',shen:'shen',sion:'sion',
 sivir:'sivir',sona:'sona',swain:'swain',sylas:'sylas',taliyah:'taliyah',vi:'vi',viego:'viego',xayah:'xayah',yone:'yone',yorick:'yorick',akali:'akali',
 akshan:'akshan',anivia:'anivia',annie:'annie',ashe:'ashe',azir:'azir',bard:'bard',brand:'brand',braum:'braum',briar:'briar',camille:'camille',cassio:'cassiopeia',
 cass:'cassiopeia',corki:'corki',darius:'darius',diana:'diana',draven:'draven',ekko:'ekko',elise:'elise',fizz:'fizz',galio:'galio',garen:'garen',gnar:'gnar',
 gragas:'gragas',graves:'graves',hwei:'hwei',irelia:'irelia',janna:'janna',jax:'jax',kayn:'kayn',kled2:'kled',lillia:'lillia',mel:'mel',smolder:'smolder',
 aurora:'aurora',ambessa:'ambessa',yunara:'yunara',zaahen:'zaahen'};
// Positions.
const ROLE={top:'top',toplane:'top',toplaner:'top',jungle:'jungle',jungler:'jungle',jg:'jungle',jng:'jungle',jgl:'jungle',jung:'jungle',
 mid:'mid',middle:'mid',midlane:'mid',midlaner:'mid',bot:'bot',bottom:'bot',adc:'bot',ad:'bot',carry:'bot',marksman:'bot',botlane:'bot',
 support:'support',supp:'support',sup:'support',sp:'support',utility:'support'};
// Words that say the NEXT champion is the enemy, or that it is yours.
const FOE_WORDS=new Set(['vs','v','versus','against','agianst','aginst','agains','vrs','facing','into','counter','counters','countering','beat','beats','beating',
 'enemy','enemies','opponent','opp','he','hes','she','shes','they','theyre','them','him','her','their','his','laning','lane','fighting','fight']);
const MINE_WORDS=new Set(['im','i','me','my','mine','playing','play','as','main','maining','am','we']);
// "into" and "counter" are special: "X into Y" means X is yours; "counter Y" means you want something against Y.
const COUNTER_WORDS=new Set(['counter','counters','countering','beat','beats','beating','vs?','against?']);
const STOP=new Set(['the','a','an','and','or','with','what','who','which','how','do','does','to','is','are','in','on','at','for','should','would','build','builds',
 'item','items','pick','picks','best','good','better','vs.','plz','please','help','games','game','level','lvl','minute','min','rune','runes','what\'s','whats','if','when']);

let INDEX=null;
function buildIndex(){
 const byKey=new Map(),names=[];
 const add=(k,id)=>{if(k&&!byKey.has(k))byKey.set(k,id);};
 for(const c of E.ROSTER_LIST){const flat=c.name.toLowerCase().replace(/[^a-z0-9]/g,'');add(flat,c.id);add(c.id,c.id);names.push({id:c.id,key:flat,name:c.name});
  const parts=c.name.toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(Boolean);if(parts.length>1&&parts[0].length>=4)add(parts[0],c.id);}
 for(const [k,id] of Object.entries(NICK))if(E.ROSTER[id]&&!byKey.has(k))byKey.set(k,id);
 INDEX={byKey,names};return INDEX;}
// Damerau-Levenshtein distance with an early exit.
function dist(a,b,max){if(Math.abs(a.length-b.length)>max)return max+1;const d=[];for(let i=0;i<=a.length;i++){d[i]=[i];}for(let j=0;j<=b.length;j++)d[0][j]=j;
 for(let i=1;i<=a.length;i++){let best=Infinity;for(let j=1;j<=b.length;j++){const c=a[i-1]===b[j-1]?0:1;d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+c);
  if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);best=Math.min(best,d[i][j]);}if(best>max)return max+1;}return d[a.length][b.length];}
const allow=len=>len<=3?0:len<=5?1:2;
// Champion for a word (or a few joined words): exact, nickname, prefix, then small typos.
function champFor(word){const I=INDEX||buildIndex();if(!word||word.length<2)return null;
 if(I.byKey.has(word))return {id:I.byKey.get(word),exact:true};
 if(word.length>=4){const pre=I.names.filter(n=>n.key.startsWith(word));if(pre.length===1)return {id:pre[0].id,exact:false,how:'start'};}
 const max=allow(word.length);if(!max)return null;
 let best=null,ties=[];for(const n of I.names){const d=dist(word,n.key,max);if(d<=max){if(!best||d<best.d){best={id:n.id,d};ties=[n.id];}else if(d===best.d)ties.push(n.id);}}
 for(const [k,id] of I.byKey){if(k.length<4)continue;const d=dist(word,k,max);if(d<=max&&(!best||d<best.d)){best={id,d};ties=[id];}}
 if(best&&new Set(ties).size===1)return {id:best.id,exact:false,how:'typo'};
 return null;}
// Closest names for a word that matched nothing, for "did you mean".
function closest(word,n=4){const I=INDEX||buildIndex();return I.names.map(x=>({id:x.id,name:x.name,d:dist(word,x.key,6)+(x.key.startsWith(word.slice(0,2))?0:1)})).sort((a,b)=>a.d-b.d).slice(0,n);}

function parse(text){
 const I=INDEX||buildIndex();
 const raw=String(text||'').toLowerCase().replace(/[’`]/g,"'").slice(0,200);
 // Join "i'm", "he's"; split on anything that is not a letter, digit or apostrophe.
 const toks=raw.replace(/'/g,'').split(/[^a-z0-9?]+/).filter(Boolean).map(t=>t.replace(/\?+$/,''));
 const found=[],unknown=[];let role=null,foeRole=null,next=null,counterAsk=false,sawFoeWord=false;
 for(let i=0;i<toks.length;i++){const t=toks[i];
  if(ROLE[t]&&!(t==='ad'&&toks[i+1]==='carry')){if(found.length&&found[found.length-1].side==='foe')foeRole=foeRole||ROLE[t];else role=role||ROLE[t];continue;}
  if(t==='ad'&&toks[i+1]==='carry'){role=role||'bot';i++;continue;}
  if(COUNTER_WORDS.has(t)&&!found.some(f=>f.side==='me'))counterAsk=true;
  if(t==='into'){next='foe';sawFoeWord=true;continue;}
  if(FOE_WORDS.has(t)){next='foe';sawFoeWord=true;continue;}
  if(MINE_WORDS.has(t)){next='me';continue;}
  if(STOP.has(t)||/^\d+$/.test(t))continue;
  // Try three, two, then one joined words ("miss fortune", "lee sin", "master yi").
  let hit=null,used=1;
  for(const n of [3,2]){if(i+n<=toks.length){const j=toks.slice(i,i+n).join('');const c=I.byKey.get(j)||(j.length>=6?champFor(j):null);const id=c&&(c.id||c);if(id){hit={id:typeof id==='string'?id:c.id,how:'name'};used=n;break;}}}
  if(!hit){const c=champFor(t);if(c)hit={id:c.id,how:c.exact?'name':c.how};}
  if(hit){found.push({id:hit.id,word:toks.slice(i,i+used).join(' '),side:next,how:hit.how});next=null;i+=used-1;continue;}
  if(t.length>=3)unknown.push(t);}
 // Decide sides: explicit words first, then order (first is yours, second the enemy).
 let me=found.find(f=>f.side==='me'),foe=found.find(f=>f.side==='foe');
 const rest=found.filter(f=>f!==me&&f!==foe);
 if(!me&&!foe&&rest.length){if(counterAsk&&rest.length===1)foe=rest.shift();else{me=rest.shift();if(rest.length)foe=rest.shift();}}
 else{if(!me&&rest.length&&!(counterAsk&&!foe))me=rest.shift();if(!foe&&rest.length)foe=rest.shift();}
 // "counter Zed" / "what beats Zed": the one champion named is the enemy.
 if(counterAsk&&me&&!foe&&!found.some(f=>f.side==='me')){foe=me;me=null;}
 const intent=me&&foe?'matchup':foe&&!me?'counter':me?'champion':'none';
 return {me:me?me.id:null,foe:foe?foe.id:null,role,foeRole:foeRole||role,intent,
  typos:found.filter(f=>f.how==='typo'||f.how==='start').map(f=>({word:f.word,id:f.id})),
  unknown:unknown.filter(u=>!STOP.has(u)).map(u=>({word:u,closest:closest(u)})),extra:found.filter(f=>f!==me&&f!==foe).map(f=>f.id)};}
const API={parse,champFor,closest,NICK,ROLE};
root.LabSmartSearch=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
