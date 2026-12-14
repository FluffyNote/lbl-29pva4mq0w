/* League Build Lab — modular threat (enemy) ability registry.
 *
 * Every number below was checked against the League of Legends Wiki and Riot patch notes
 * for patch 26.24 (12 Dec 2026). The four original 26.21 profiles (Veigar, Annie, Lux, Ahri)
 * were re-verified: no changes between 26.21 and 26.24 except that Ahri's E (Charm) damage
 * was previously missing and is now an optional event.
 *
 * Each model lists its hit events, the order they land in, and its exclusions. Adding a
 * champion here never makes unlisted passives, items or crowd control "magically simulated".
 *
 * Event fields
 *   id, stateKey   stateKey is the toggle: 'q','w','r' (legacy), 'eSpell', 'pSpell'
 *   time           seconds after the combo starts (deterministic order, not animation-accurate)
 *   damageType     'magic' | 'physical' | 'true'
 *   raw(hp,maxHp,ctx)  pre-mitigation damage. ctx carries ap, bonusAd, totalAd, level,
 *                  priorRaw (raw physical+magic dealt earlier), lastDealt, opts, prior events
 *   ability        false for passive procs / basic attacks (spell shields ignore them)
 *   basicAttack    true when the hit is a basic attack (Plated Steelcaps applies)
 *   approx         true when a by-level value is linearly interpolated between the wiki's
 *                  level-1 and level-18 endpoints (shown to the user as an estimate)
 */
(function(root){
'use strict';
const VERIFIED='26.24';
const pick=(arr,rank)=>Array.isArray(arr)?arr[Math.max(0,Math.min(arr.length-1,Math.round(Number(rank)||1)-1))]:arr;
const value=(bases,ratios,rank,ap)=>pick(bases,rank)+pick(ratios,rank)*ap;
// Linear interpolation between level-1 and level-18 values. Flagged as approx wherever used.
const GROW=(b,g,ctx)=>{const n=LVL(ctx)-1;return b+g*n*(.7025+.0175*n);};
const byLevel=(min,max,level)=>min+(max-min)*(Math.max(1,Math.min(18,Number(level)||1))-1)/17;
const hit=(id,stateKey,time,title,damageType,raw,extra={})=>({id,stateKey,time,title,damageType,raw,ability:true,...extra});
const opt=(s,key,fallback)=>{const o=s&&s.modelOptions&&Object.prototype.hasOwnProperty.call(s.modelOptions,key)?s.modelOptions[key]:fallback;return o;};
const has=(s,key)=>Boolean(s&&s[key])&&(key==='pSpell'||Number(s[key+'Rank'])>0);
const R=(s,key)=>Number(s[key+'Rank'])||0;
// v2.1 helpers. L(a,b,n): the wiki's "a to b" over n ranks (5 for basic abilities, 3 for ultimates).
const L=(a,b,n=5)=>Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1));
const L3=(a,b)=>L(a,b,3);
const TAD=ctx=>ctx&&Number.isFinite(ctx.totalAd)?ctx.totalAd:0;
const BAD=ctx=>ctx&&Number.isFinite(ctx.bonusAd)?ctx.bonusAd:0;
const BASEAD=ctx=>ctx&&Number.isFinite(ctx.baseAd)?ctx.baseAd:0;
const APC=ctx=>ctx&&Number.isFinite(ctx.ap)?ctx.ap:0;
const LVL=ctx=>Math.max(1,Math.min(18,Number(ctx&&ctx.level)||11));
const MISS=(hp,maxHp)=>maxHp>0?Math.min(1,Math.max(0,1-Math.max(0,hp)/maxHp)):0;
// Value from a per-level table (index = level-1).
const atLevel=(table,ctx)=>table[Math.min(table.length,LVL(ctx))-1];
// Value that steps at given levels: steps([[1,a],[6,b],[11,c]],ctx).
const steps=(pairs,ctx)=>{let v=pairs[0][1];for(const [l,x] of pairs)if(LVL(ctx)>=l)v=x;return v;};
// A threat's own stat at its level (e.g. Malphite's armor), from the bundled patch table.
const ownStat=(name,key,ctx)=>{const S=root.LabChampionStats||(typeof require==='function'?require('./data/champion_stats.js'):null);const st=S&&S.get(name);if(!st)return 0;const n=LVL(ctx)-1;return st[key]+st[key+'Growth']*n*(.7025+.0175*n);};

const MODELS={
 /* ---------------- Original four (unchanged numbers, re-verified for 26.24) ---------------- */
 veigar:{id:'veigar',name:'Veigar',portrait:'Veigar',monogram:'V',scales:['ap'],defaultAp:610,
  slots:['q','w','r'],spellKeys:{q:'Q',w:'W',r:'R'},spellNames:{Q:'Baleful Strike',W:'Dark Matter',R:'Primordial Burst'},slotLabels:{q:'Strike',w:'Matter',r:'Burst'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'Veigar R missing-health scaling is modeled (+1.5% damage per 1% missing health, up to +100%). Unlimited AP stacks are entered as total AP. E (stun) deals no damage; item procs are excluded.',
  events:(s,ap)=>[
   hit('Q','q',.48,'Baleful Strike','magic',()=>value([80,120,160,200,240],[.50,.55,.60,.65,.70],s.qRank,ap)),
   hit('W','w',1.51,'Dark Matter','magic',()=>value([85,140,195,250,305],[.70,.80,.90,1,1.10],s.wRank,ap)),
   hit('R','r',2.35,'Primordial Burst','magic',(hp,maxHp)=>{const minimum=value([175,250,325],[.65,.70,.75],s.rRank,ap);return minimum*(1+Math.min(1,Math.max(0,1-Math.max(0,hp)/maxHp)*1.5));})
  ]},
 annie:{id:'annie',name:'Annie',portrait:'Annie',monogram:'A',scales:['ap'],defaultAp:450,
  slots:['q','w','r'],spellKeys:{q:'Q',w:'W',r:'R'},spellNames:{Q:'Disintegrate',W:'Incinerate',R:'Summon: Tibbers'},slotLabels:{q:'Fireball',w:'Flame',r:'Tibbers'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'Direct Q/W/R hits and R passive magic penetration (10/15/20%) are modeled. Tibbers’ attacks (30/50/70 + 10% AP, about 1.4 a second while enraged) and Flame Aura (2.5–5 + 1% AP every 0.25 s) are added for the seconds you choose; stun is not damage.',
  magicPen:s=>[0,.10,.15,.20][Math.min(3,Math.max(0,Number(s.rRank)||0))],
  options:[{key:'tibbersSec',label:'Seconds Tibbers fights you',values:[0,2,3,4,6],default:3}],
  events:(s,ap)=>[
   hit('Q','q',.48,'Disintegrate','magic',()=>value([80,125,170,215,260],.80,s.qRank,ap)),
   hit('W','w',1.51,'Incinerate','magic',()=>value([70,110,150,190,230],.80,s.wRank,ap)),
   hit('R','r',2.35,'Summon: Tibbers (summon hit)','magic',()=>value([150,275,400],.75,s.rRank,ap)),
   ...(()=>{const sec=Number(opt(s,'tibbersSec',3))||0;return sec>0?[hit('R2','r',2.35+sec,'Tibbers attacks + aura ('+sec+' s)','magic',()=>Math.floor(sec*1.4)*([30,50,70][Math.max(1,Math.min(3,R(s,'r')))-1]+.10*ap)+4*sec*([2.5,3.75,5][Math.max(1,Math.min(3,R(s,'r')))-1]+.01*ap),{ability:false,approx:true})]:[];})()
  ]},
 lux:{id:'lux',name:'Lux',portrait:'Lux',monogram:'L',scales:['ap'],defaultAp:500,
  slots:['q','w','r'],spellKeys:{q:'Q',w:'E',r:'R'},spellNames:{Q:'Light Binding',E:'Lucent Singularity',R:'Final Spark'},slotLabels:{q:'Binding',w:'Singularity',r:'Spark'},
  skillOrder:'EQWEERQEQERQQWWRWW',
  notes:'Q, E detonation and R are direct hits. Illumination passive (30–200 + 35% AP), W shield, CC and item procs are excluded.',
  events:(s,ap)=>[
   hit('Q','q',.48,'Light Binding','magic',()=>value([80,120,160,200,240],.75,s.qRank,ap)),
   hit('E','w',1.51,'Lucent Singularity (detonation)','magic',()=>value([65,115,165,215,265],.80,s.wRank,ap)),
   hit('R','r',2.35,'Final Spark','magic',()=>value([300,400,500],1.20,s.rRank,ap))
  ]},
 ahri:{id:'ahri',name:'Ahri',portrait:'Ahri',monogram:'A',scales:['ap'],defaultAp:450,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Charm',Q:'Orb of Deception',W:'Fox-Fire',R:'Spirit Rush'},slotLabels:{eSpell:'Charm',q:'Orb',w:'Fox-Fire',r:'Dash'},
  skillOrder:'QEWQQRQWQWRWWEEREE',
  notes:'E (Charm) is an optional first hit. Q outbound magic and returning true damage are separate hits; W assumes all three fox-fires hit you (72% of base for the two extra fires); R represents one cast and one bolt. Charm duration, healing and further R casts are excluded.',
  events:(s,ap)=>[
   hit('E','eSpell',.15,'Charm','magic',()=>value([80,120,160,200,240],.85,s.eSpellRank,ap)),
   hit('Q','q',.48,'Orb of Deception — outbound','magic',()=>value([35,60,85,110,135],.50,s.qRank,ap)),
   hit('Q_RETURN','q',.88,'Orb of Deception — return','true',()=>value([35,60,85,110,135],.50,s.qRank,ap),{meditateEligible:false}),
   hit('W','w',1.51,'Fox-Fire — three hits (assumed)','magic',()=>value([40,60,80,100,120],.40,s.wRank,ap)*1.8),
   hit('R','r',2.35,'Spirit Rush — one cast','magic',()=>value([75,125,175],.35,s.rRank,ap))
  ]},

 /* ---------------- New in this release: mages ---------------- */
 syndra:{id:'syndra',name:'Syndra',portrait:'Syndra',monogram:'S',scales:['ap'],defaultAp:500,
  slots:['q','w','eSpell','r'],spellKeys:{q:'Q',w:'W',eSpell:'E',r:'R'},spellNames:{Q:'Dark Sphere',W:'Force of Will',E:'Scatter the Weak',R:'Unleashed Power'},slotLabels:{q:'Sphere',w:'Force',eSpell:'Scatter',r:'Unleash'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'syndraSpheres',label:'Dark Spheres in Syndra R',values:[3,4,5,6,7],default:5,hint:'3 base spheres plus any on the field (max 7).'}],
  notes:'Q, W, E and R (80/120/160 + 20% AP per sphere, 3–7 spheres) are modeled. Transcendent (Splinter) bonuses — W true damage at 60 Splinters, R execute at 100 — are excluded.',
  events:(s,ap)=>[
   hit('Q','q',.30,'Dark Sphere','magic',()=>value([90,125,160,195,230],.70,s.qRank,ap)),
   hit('W','w',.90,'Force of Will','magic',()=>value([70,100,130,160,190],.65,s.wRank,ap)),
   hit('E','eSpell',1.35,'Scatter the Weak','magic',()=>value([60,95,130,165,200],.60,s.eSpellRank,ap)),
   hit('R','r',2.20,'Unleashed Power','magic',()=>{const n=Math.max(3,Math.min(7,Number(opt(s,'syndraSpheres',5))||5));return n*value([80,120,160],.20,s.rRank,ap);})
  ]},
 leblanc:{id:'leblanc',name:'LeBlanc',portrait:'Leblanc',monogram:'LB',scales:['ap'],defaultAp:450,
  slots:['q','w','eSpell','r'],spellKeys:{q:'Q',w:'W',eSpell:'E',r:'R'},spellNames:{Q:'Sigil of Malice',W:'Distortion',E:'Ethereal Chains',R:'Mimic'},slotLabels:{q:'Sigil',w:'Distortion',eSpell:'Chains',r:'Mimic'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'leblancMimic',label:'LeBlanc R mimics',values:['Q','W','E'],labels:['Mimic Sigil (Q)','Mimic Distortion (W)','Mimic Chains (E)'],default:'Q'}],
  notes:'Q orb, Q mark detonation (needs a later LeBlanc hit), W, E (initial + fracture if the tether holds) and the chosen R mimic are modeled. Mimicked Sigil assumes its mark is detonated. Clone and movement are excluded.',
  events:(s,ap)=>{
   const later=['w','eSpell','r'].some(k=>has(s,k));
   const mimic=opt(s,'leblancMimic','Q');
   const ev=[
    hit('Q','q',.30,'Sigil of Malice — orb','magic',()=>value([65,90,115,140,165],.35,s.qRank,ap)),
    hit('W','w',.70,'Distortion','magic',()=>value([75,115,155,195,235],.90,s.wRank,ap)),
    hit('E','eSpell',1.10,'Ethereal Chains — initial','magic',()=>value([50,70,90,110,130],.40,s.eSpellRank,ap)),
    hit('E_FRACTURE','eSpell',2.60,'Ethereal Chains — fracture (tether held)','magic',()=>value([80,120,160,200,240],.85,s.eSpellRank,ap))
   ];
   if(later)ev.push(hit('Q_MARK','q',.71,'Sigil mark detonation','magic',()=>value([65,90,115,140,165],.35,s.qRank,ap)));
   if(mimic==='W')ev.push(hit('R','r',1.60,'Mimic: Distortion','magic',()=>value([150,315,480],.90,s.rRank,ap)));
   else if(mimic==='E'){ev.push(hit('R','r',1.60,'Mimic: Chains — initial','magic',()=>value([70,150,230],.40,s.rRank,ap)));ev.push(hit('R_FRACTURE','r',3.10,'Mimic: Chains — fracture','magic',()=>value([140,300,460],.85,s.rRank,ap)));}
   else ev.push(hit('R','r',1.60,'Mimic: Sigil (orb + detonation)','magic',()=>value([210,450,690],1.20,s.rRank,ap)));
   return ev;
  }},
 brand:{id:'brand',name:'Brand',portrait:'Brand',monogram:'B',scales:['ap'],defaultAp:400,
  slots:['eSpell','q','w','r','pSpell'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R',pSpell:'P'},spellNames:{E:'Conflagration',Q:'Sear',W:'Pillar of Flame',R:'Pyroclasm',P:'Blaze detonation'},slotLabels:{eSpell:'Conflag',q:'Sear',w:'Pillar',r:'Pyroclasm',pSpell:'Detonate*'},
  skillOrder:'QWEWWRWEWERQQQQREE',
  options:[{key:'brandBounces',label:'Pyroclasm bounces that hit you',values:[1,2,3],default:1,hint:'R needs other nearby units to bounce back to you. 1v1 usually means one hit.'}],
  notes:'E, Q, W (+25% when you are ablaze), R per bounce and the 3-stack Blaze detonation are modeled. The detonation’s 6–12% max-HP base is interpolated by level (estimate). The Ablaze burn (2% max HP per stack over 4 seconds) is counted until the detonation consumes it, or in full without a detonation.',
  events:(s,ap)=>{
   const ev=[
    hit('E','eSpell',.20,'Conflagration','magic',()=>value([55,80,105,130,155],.60,s.eSpellRank,ap)),
    hit('Q','q',.50,'Sear','magic',()=>value([70,100,130,160,190],.65,s.qRank,ap)),
    hit('W','w',1.20,'Pillar of Flame','magic',(hp,maxHp,ctx)=>{const base=value([75,120,165,210,255],.70,s.wRank,ap);return ctx&&ctx.priorAbilityHits>0?base*1.25:base;})
   ];
   const bounces=Math.max(1,Math.min(3,Number(opt(s,'brandBounces',1))||1));
   for(let i=0;i<bounces;i++)ev.push(hit(i?'R'+(i+1):'R','r',1.9+i*.3,i?'Pyroclasm — bounce '+(i+1):'Pyroclasm','magic',()=>value([100,175,250],.30,s.rRank,ap)));
   const stackers=['eSpell','q','w'].filter(k=>has(s,k)).length+(has(s,'r')?1:0);
   if(stackers>=3)ev.push(hit('P','pSpell',2.40,'Blaze detonation (3 stacks)','magic',(hp,maxHp,ctx)=>maxHp*(byLevel(.06,.12,ctx?ctx.level:11)+.02*ap/100),{ability:false,approx:true}));
   {const times=[['eSpell',.2],['q',.5],['w',1.2],['r',1.9]].filter(([k])=>has(s,k)).map(([,x])=>x).slice(0,3);if(times.length){const frac=stackers>=3?times.reduce((a,x)=>a+Math.min(4,2.4-x)/4,0):times.length;ev.push(hit('PB','pSpell',stackers>=3?2.39:2.0+4,'Ablaze burn','magic',(hp,maxHp)=>.02*maxHp*frac,{ability:false,approx:true}));}}
   return ev;
  }},
 zoe:{id:'zoe',name:'Zoe',portrait:'Zoe',monogram:'Z',scales:['ap'],defaultAp:450,
  slots:['eSpell','q','pSpell'],spellKeys:{eSpell:'E',q:'Q',pSpell:'P'},spellNames:{E:'Sleepy Trouble Bubble',Q:'Paddle Star',P:'More Sparkles!'},slotLabels:{eSpell:'Bubble',q:'Paddle',pSpell:'Sparkles*'},
  skillOrder:'QEWQQRQEQERWEEWRWW',
  options:[{key:'zoeQRange',label:'Paddle Star travel distance',values:['max','min'],labels:['Long range (max damage)','Point blank (min damage)'],default:'max'}],
  notes:'E damage, the wake-up true damage (equal to the waking hit, capped), Paddle Star at min/max distance and one empowered passive attack are modeled. Paddle Star and passive have a by-level part that is interpolated (estimate). W spell-thief and R blink are excluded.',
  events:(s,ap)=>{
   const far=opt(s,'zoeQRange','max')!=='min';
   const qRaw=(ctx)=>far?byLevel(5,145,ctx?ctx.level:11)+pick([125,200,275,350,425],s.qRank)+1.5*ap:byLevel(2,58,ctx?ctx.level:11)+pick([50,80,110,140,170],s.qRank)+.6*ap;
   const ev=[hit('E','eSpell',.30,'Sleepy Trouble Bubble','magic',()=>value([70,110,150,190,230],.45,s.eSpellRank,ap))];
   ev.push(hit('Q','q',2.00,'Paddle Star'+(far?' (max distance)':' (min distance)'),'magic',(hp,maxHp,ctx)=>qRaw(ctx),{approx:true}));
   if(has(s,'eSpell')&&has(s,'q'))ev.push(hit('E_WAKE','eSpell',2.01,'Wake-up bonus true damage','true',(hp,maxHp,ctx)=>Math.min(value([70,110,150,190,230],.45,s.eSpellRank,ap),ctx?ctx.lastDealt:0),{ability:false,meditateEligible:false}));
   ev.push(hit('P','pSpell',2.50,'More Sparkles! empowered attack','magic',(hp,maxHp,ctx)=>byLevel(16,150,ctx?ctx.level:11)+.20*ap,{ability:false,approx:true}));
   return ev;
  }},
 vex:{id:'vex',name:'Vex',portrait:'Vex',monogram:'VX',scales:['ap'],defaultAp:450,
  slots:['eSpell','q','w','r','pSpell'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R',pSpell:'P'},spellNames:{E:'Looming Darkness',Q:'Mistral Bolt',W:'Personal Space',R:'Shadow Surge',P:'Gloom detonation'},slotLabels:{eSpell:'Darkness',q:'Bolt',w:'Space',r:'Surge',pSpell:'Gloom*'},
  skillOrder:'QEWQQRQEQERWEEWRWW',
  notes:'E, Q, W and both R hits are modeled. The Gloom detonation (40–162.94 by level + 25% AP) is interpolated by level (estimate). Fear, Doom fear trigger and R reset are excluded.',
  events:(s,ap)=>[
   hit('E','eSpell',.15,'Looming Darkness','magic',()=>value([50,70,90,110,130],[.40,.45,.50,.55,.60],s.eSpellRank,ap)),
   hit('Q','q',.55,'Mistral Bolt','magic',()=>value([70,115,160,205,250],.70,s.qRank,ap)),
   hit('P','pSpell',.56,'Gloom detonation','magic',(hp,maxHp,ctx)=>byLevel(40,162.94,ctx?ctx.level:11)+.25*ap,{ability:false,approx:true}),
   hit('W','w',1.00,'Personal Space','magic',()=>value([80,120,160,200,240],.30,s.wRank,ap)),
   hit('R','r',1.50,'Shadow Surge — bolt','magic',()=>value([75,125,175],.20,s.rRank,ap)),
   hit('R_DASH','r',2.10,'Shadow Surge — recast dash','magic',()=>value([150,250,350],.50,s.rRank,ap))
  ]},
 viktor:{id:'viktor',name:'Viktor',portrait:'Viktor',monogram:'VK',scales:['ap'],defaultAp:450,
  slots:['eSpell','q','r'],spellKeys:{eSpell:'E',q:'Q',r:'R'},spellNames:{E:'Hextech Ray',Q:'Siphon Power',R:'Arcane Storm'},slotLabels:{eSpell:'Ray',q:'Siphon',r:'Storm'},
  skillOrder:'EQWEERQEQERQQWWRWW',
  options:[{key:'viktorAftershock',label:'Hextech Ray aftershock',values:['off','on'],labels:['Not augmented','Augmented (aftershock)'],default:'off'},{key:'viktorStormTicks',label:'Arcane Storm ticks that hit you',values:[0,1,2,3,4,5,6],default:2}],
  notes:'E beam (+ optional augmented aftershock), Q bolt and R initial hit (26.22: 60% AP) plus chosen storm ticks are modeled. Q’s empowered attack is excluded because Viktor’s AD growth is not verified in this bundle. W deals no damage.',
  events:(s,ap)=>{
   const ev=[
    hit('E','eSpell',.20,'Hextech Ray','magic',()=>value([70,110,150,190,230],.50,s.eSpellRank,ap)),
    hit('Q','q',.55,'Siphon Power — bolt','magic',()=>value([60,75,90,105,120],.40,s.qRank,ap)),
    hit('R','r',1.20,'Arcane Storm — initial','magic',()=>value([100,175,250],.60,s.rRank,ap))
   ];
   if(opt(s,'viktorAftershock','off')==='on')ev.push(hit('E_AFTER','eSpell',1.21,'Hextech Ray — aftershock','magic',()=>value([20,50,80,110,140],.80,s.eSpellRank,ap)));
   const ticks=Math.max(0,Math.min(6,Number(opt(s,'viktorStormTicks',2))||0));
   for(let i=1;i<=ticks;i++)ev.push(hit('R_T'+i,'r',1.2+i*.5,'Arcane Storm — tick '+i,'magic',()=>value([65,105,145],.35,s.rRank,ap),{ability:false}));
   return ev;
  }},
 orianna:{id:'orianna',name:'Orianna',portrait:'Orianna',monogram:'O',scales:['ap'],defaultAp:450,
  slots:['q','w','r'],spellKeys:{q:'Q',w:'W',r:'R'},spellNames:{Q:'Command: Attack',W:'Command: Dissonance',R:'Command: Shockwave'},slotLabels:{q:'Attack',w:'Dissonance',r:'Shockwave'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'Q (first target), W and R are modeled. Clockwork Winding autos, E pass-through damage, slows and pulls are excluded.',
  events:(s,ap)=>[
   hit('Q','q',.40,'Command: Attack','magic',()=>value([60,90,120,150,180],.60,s.qRank,ap)),
   hit('W','w',.80,'Command: Dissonance','magic',()=>value([70,110,150,190,230],.85,s.wRank,ap)),
   hit('R','r',1.60,'Command: Shockwave','magic',()=>value([225,350,475],1.10,s.rRank,ap))
  ]},
 xerath:{id:'xerath',name:'Xerath',portrait:'Xerath',monogram:'X',scales:['ap'],defaultAp:450,
  slots:['eSpell','w','q','r'],spellKeys:{eSpell:'E',w:'W',q:'Q',r:'R'},spellNames:{E:'Shocking Orb',W:'Eye of Destruction',Q:'Arcanopulse',R:'Rite of the Arcane'},slotLabels:{eSpell:'Orb',w:'Eye',q:'Pulse',r:'Rite'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'xerathCenter',label:'Eye of Destruction',values:['center','edge'],labels:['Center hit (166.7%)','Edge hit'],default:'center'},{key:'xerathShots',label:'R missiles that hit you',values:[0,1,2,3,4,5,6],default:2}],
  notes:'E, W (center or edge), Q and the chosen number of R missiles (170/220/270 + 45% AP; 4/5/6 per rank) are modeled. Arcane Perfection stacks are excluded.',
  events:(s,ap)=>{
   const center=opt(s,'xerathCenter','center')!=='edge';
   const ev=[
    hit('E','eSpell',.30,'Shocking Orb','magic',()=>value([70,100,130,160,190],.45,s.eSpellRank,ap)),
    hit('W','w',.95,'Eye of Destruction'+(center?' (center)':''),'magic',()=>value([50,85,120,155,190],.65,s.wRank,ap)*(center?1.667:1)),
    hit('Q','q',1.60,'Arcanopulse','magic',()=>value([70,110,150,190,230],.90,s.qRank,ap))
   ];
   const max=[0,4,5,6][Math.max(0,Math.min(3,R(s,'r')))];
   const shots=Math.max(0,Math.min(max,Number(opt(s,'xerathShots',2))||0));
   for(let i=1;i<=shots;i++)ev.push(hit(i===1?'R':'R'+i,'r',2.0+(i-1)*.55,'Rite of the Arcane — missile '+i,'magic',()=>value([170,220,270],.45,s.rRank,ap)));
   return ev;
  }},
 lissandra:{id:'lissandra',name:'Lissandra',portrait:'Lissandra',monogram:'LS',scales:['ap'],defaultAp:400,
  slots:['eSpell','w','q','r'],spellKeys:{eSpell:'E',w:'W',q:'Q',r:'R'},spellNames:{E:'Glacial Path',W:'Ring of Frost',Q:'Ice Shard',R:'Frozen Tomb'},slotLabels:{eSpell:'Path',w:'Ring',q:'Shard',r:'Tomb'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'E, W, Q and R (enemy cast) are modeled. Frozen Thrall passive, R slow field and roots are excluded.',
  events:(s,ap)=>[
   hit('E','eSpell',.20,'Glacial Path','magic',()=>value([70,105,140,175,210],.60,s.eSpellRank,ap)),
   hit('R','r',.60,'Frozen Tomb','magic',()=>value([150,250,350],.75,s.rRank,ap)),
   hit('W','w',.90,'Ring of Frost','magic',()=>value([70,105,140,175,210],.70,s.wRank,ap)),
   hit('Q','q',1.30,'Ice Shard','magic',()=>value([80,115,150,185,220],.75,s.qRank,ap))
  ]},
 /* ---------------- AP assassins / divers ---------------- */
 fizz:{id:'fizz',name:'Fizz',portrait:'Fizz',monogram:'F',scales:['ap'],defaultAp:400,
  slots:['r','q','w','eSpell'],spellKeys:{r:'R',q:'Q',w:'W',eSpell:'E'},spellNames:{R:'Chum the Waters',Q:'Urchin Strike',W:'Seastone Trident',E:'Playful / Trickster'},slotLabels:{r:'Shark',q:'Urchin',w:'Trident',eSpell:'Playful'},
  skillOrder:'EQWEERQEQERQQWWRWW',
  options:[{key:'fizzShark',label:'Chum the Waters shark size',values:['guppy','chomper','gigalodon'],labels:['Guppy (short throw)','Chomper (medium)','Gigalodon (long throw)'],default:'chomper'}],
  notes:'R (by shark size), Q (magic + 100% total AD physical), W empowered attack and E are modeled. W bleed, on-hit after W and Fizz basic attacks are excluded.',
  events:(s,ap)=>{
   const size=opt(s,'fizzShark','chomper');
   const shark=size==='guppy'?[[180,300,420],.60]:size==='gigalodon'?[[270,450,630],.90]:[[225,375,525],.75];
   return [
    hit('Q','q',.30,'Urchin Strike (magic part)','magic',()=>value([10,25,40,55,70],.55,s.qRank,ap)),
    hit('Q_AD','q',.31,'Urchin Strike (physical part)','physical',(hp,maxHp,ctx)=>ctx?ctx.totalAd:0,{ability:false}),
    hit('W','w',.60,'Seastone Trident — empowered attack','magic',()=>value([50,75,100,125,150],.45,s.wRank,ap),{basicAttack:false}),
    hit('E','eSpell',1.10,'Playful / Trickster','magic',()=>value([80,130,180,230,280],.95,s.eSpellRank,ap)),
    hit('R','r',1.60,'Chum the Waters — '+size,'magic',()=>value(shark[0],shark[1],s.rRank,ap))
   ];
  }},
 diana:{id:'diana',name:'Diana',portrait:'Diana',monogram:'D',scales:['ap'],defaultAp:400,
  slots:['q','r','eSpell','w','pSpell'],spellKeys:{q:'Q',r:'R',eSpell:'E',w:'W',pSpell:'P'},spellNames:{Q:'Crescent Strike',R:'Moonfall',E:'Lunar Rush',W:'Pale Cascade',P:'Moonsilver Blade'},slotLabels:{q:'Crescent',r:'Moonfall',eSpell:'Rush',w:'Cascade',pSpell:'Cleave*'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'Q, E, W (all three orbs), R base (one champion pulled) and one passive cleave (20–220 by level + 50% AP, interpolated — estimate) are modeled. R bonus per extra champion is excluded.',
  events:(s,ap)=>[
   hit('Q','q',.25,'Crescent Strike','magic',()=>value([70,105,140,175,210],.70,s.qRank,ap)),
   hit('E','eSpell',.55,'Lunar Rush','magic',()=>value([50,70,90,110,130],.60,s.eSpellRank,ap)),
   hit('R','r',.85,'Moonfall','magic',()=>value([200,300,400],.60,s.rRank,ap)),
   hit('W','w',1.20,'Pale Cascade — three orbs','magic',()=>value([60,96,132,168,204],.54,s.wRank,ap)),
   hit('P','pSpell',1.70,'Moonsilver Blade cleave','magic',(hp,maxHp,ctx)=>byLevel(20,220,ctx?ctx.level:11)+.50*ap,{ability:false,approx:true})
  ]},
 evelynn:{id:'evelynn',name:'Evelynn',portrait:'Evelynn',monogram:'EV',scales:['ap'],defaultAp:450,
  slots:['q','eSpell','r'],spellKeys:{q:'Q',eSpell:'E',r:'R'},spellNames:{Q:'Hate Spike',E:'Whiplash',R:'Last Caress'},slotLabels:{q:'Spike',eSpell:'Whiplash',r:'Caress'},
  skillOrder:'QEWQQRQEQERWEEWRWW',
  options:[{key:'evelynnEmpowered',label:'Whiplash',values:['empowered','normal'],labels:['Empowered (from camouflage)','Normal'],default:'empowered'}],
  notes:'Q dart + mark bonus, E (normal or empowered, % of your max HP) and R (×2.4 below 30% HP at impact) are modeled. Q spike recasts, Allure charm and its magic-resist shred are excluded.',
  events:(s,ap)=>{
   const emp=opt(s,'evelynnEmpowered','empowered')!=='normal';
   return [
    hit('Q','q',.20,'Hate Spike — dart + mark bonus','magic',()=>value([45,75,105,135,165],.75,s.qRank,ap)),
    hit('E','eSpell',.60,emp?'Whiplash (empowered)':'Whiplash','magic',(hp,maxHp)=>emp?pick([80,120,160,200,240],s.eSpellRank)+maxHp*(.04+.025*ap/100):pick([60,90,120,150,180],s.eSpellRank)+maxHp*(.03+.015*ap/100)),
    hit('R','r',1.50,'Last Caress','magic',(hp,maxHp)=>{const base=value([125,250,375],.75,s.rRank,ap);return hp<.3*maxHp?base*2.4:base;})
   ];
  }},
 ekko:{id:'ekko',name:'Ekko',portrait:'Ekko',monogram:'EK',scales:['ap'],defaultAp:400,
  slots:['q','eSpell','pSpell','r'],spellKeys:{q:'Q',eSpell:'E',pSpell:'P',r:'R'},spellNames:{Q:'Timewinder',E:'Phase Dive',P:'Z-Drive Resonance',R:'Chronobreak'},slotLabels:{q:'Timewinder',eSpell:'Phase',pSpell:'Resonance*',r:'Chrono'},
  skillOrder:'QEWQQRQEQERWEEWRWW',
  notes:'Q outbound and return, E empowered attack, Z-Drive third hit (30–150 by level + 80% AP, interpolated — estimate) and R are modeled. W’s missing-health passive below 30% HP is applied to each Ekko hit when it qualifies. Heal and stun are excluded.',
  events:(s,ap)=>{
   const wPassive=(hp,maxHp)=>has(s,'w')||Number(s.wRank)>0?(hp<.3*maxHp?Math.max(15,(maxHp-hp)*(.03+.03*ap/100)):0):0;
   return [
    hit('Q','q',.30,'Timewinder — outbound','magic',(hp,maxHp)=>value([80,95,110,125,140],.30,s.qRank,ap)+wPassive(hp,maxHp)),
    hit('E','eSpell',.90,'Phase Dive — empowered attack','magic',(hp,maxHp)=>value([50,75,100,125,150],.40,s.eSpellRank,ap)+wPassive(hp,maxHp)),
    hit('P','pSpell',.91,'Z-Drive Resonance (3rd hit)','magic',(hp,maxHp,ctx)=>byLevel(30,150,ctx?ctx.level:11)+.80*ap,{ability:false,approx:true}),
    hit('Q_RETURN','q',1.20,'Timewinder — return','magic',(hp,maxHp)=>value([40,65,90,115,140],.70,s.qRank,ap)+wPassive(hp,maxHp)),
    hit('R','r',2.30,'Chronobreak','magic',(hp,maxHp)=>value([200,350,500],1.75,s.rRank,ap)+wPassive(hp,maxHp))
   ];
  }},

 /* ---------------- AD threats ---------------- */
 zed:{id:'zed',name:'Zed',portrait:'Zed',monogram:'ZD',scales:['bonusAd'],defaultBonusAd:150,
  slots:['r','eSpell','q','pSpell'],spellKeys:{r:'R',eSpell:'E',q:'Q',pSpell:'P'},spellNames:{R:'Death Mark',E:'Shadow Slash',Q:'Razor Shuriken',P:'Contempt for the Weak'},slotLabels:{r:'Mark',eSpell:'Slash',q:'Shuriken',pSpell:'Contempt'},
  skillOrder:'QEWQQRQEQERWEEWRWW',
  notes:'Death Mark is applied first; its detonation deals 100% AD + 25/40/55% of the raw physical and magic damage Zed dealt during the mark (true damage is not stored). E, Q, one basic attack and Contempt for the Weak (5% / 7.5% / 10% of your max HP when you are below 50% HP at that attack; the level breakpoints 1/7/17 are an estimate) are modeled. Only one shuriken is modeled: extra shadow shurikens on the same target are not verified. Shadow swaps and energy are excluded.',
  events:(s)=>{
   const ev=[
    hit('E','eSpell',.25,'Shadow Slash','physical',(hp,maxHp,ctx)=>pick([70,92.5,115,137.5,160],s.eSpellRank)+.70*(ctx?ctx.bonusAd:0)),
    hit('Q','q',.55,'Razor Shuriken','physical',(hp,maxHp,ctx)=>pick([80,120,160,200,240],s.qRank)+1.0*(ctx?ctx.bonusAd:0))
   ];
   ev.push(hit('AA','pSpell',1.00,'Basic attack','physical',(hp,maxHp,ctx)=>ctx?ctx.totalAd:0,{ability:false,basicAttack:true}));
   ev.push(hit('P','pSpell',1.01,'Contempt for the Weak','magic',(hp,maxHp,ctx)=>{if(hp>=.5*maxHp)return 0;const L=ctx?ctx.level:11;return maxHp*(L>=17?.10:L>=7?.075:.05);},{ability:false,approx:true}));
   if(has(s,'r'))ev.push(hit('R','r',3.00,'Death Mark detonation','physical',(hp,maxHp,ctx)=>(ctx?ctx.totalAd:0)+pick([.25,.40,.55],s.rRank)*(ctx?ctx.priorRaw:0)));
   return ev;
  }},
 talon:{id:'talon',name:'Talon',portrait:'Talon',monogram:'T',scales:['bonusAd'],defaultBonusAd:150,
  slots:['w','q','r','pSpell'],spellKeys:{w:'W',q:'Q',r:'R',pSpell:'P'},spellNames:{W:'Rake',Q:'Noxian Diplomacy',R:'Shadow Assault',P:"Blade's End"},slotLabels:{w:'Rake',q:'Diplomacy',r:'Assault',pSpell:'Bleed*'},
  skillOrder:'WQEWWRWQWQRQQEEREE',
  notes:'W outbound + return, Q melee crit (150%), both R passes and the 3-stack Blade’s End bleed (80–303.53 by level + 210% bonus AD, interpolated — estimate, applied as one packet) are modeled. All physical. E deals no damage.',
  events:(s,ap,ctx0)=>[
   hit('W','w',.20,'Rake — outbound','physical',(hp,maxHp,ctx)=>pick([50,60,70,80,90],s.wRank)+.40*(ctx?ctx.bonusAd:0)),
   hit('Q','q',.60,'Noxian Diplomacy — melee crit','physical',(hp,maxHp,ctx)=>pick([97.5,127.5,157.5,187.5,217.5],s.qRank)+1.5*(ctx?ctx.bonusAd:0)),
   hit('W_RETURN','w',.90,'Rake — return','physical',(hp,maxHp,ctx)=>pick([60,90,120,150,180],s.wRank)+.90*(ctx?ctx.bonusAd:0)),
   hit('R','r',1.10,'Shadow Assault — cast','physical',(hp,maxHp,ctx)=>pick([90,135,180],s.rRank)+1.0*(ctx?ctx.bonusAd:0)),
   hit('P','pSpell',2.30,"Blade's End bleed (3 wounds)",'physical',(hp,maxHp,ctx)=>byLevel(80,303.53,ctx?ctx.level:11)+2.10*(ctx?ctx.bonusAd:0),{ability:false,approx:true}),
   hit('R_RETURN','r',2.60,'Shadow Assault — converge','physical',(hp,maxHp,ctx)=>pick([90,135,180],s.rRank)+1.0*(ctx?ctx.bonusAd:0))
  ]},
 khazix:{id:'khazix',name:"Kha'Zix",portrait:'Khazix',monogram:'KZ',scales:['bonusAd'],defaultBonusAd:150,
  slots:['eSpell','q','w','pSpell'],spellKeys:{eSpell:'E',q:'Q',w:'W',pSpell:'P'},spellNames:{E:'Leap',Q:'Taste Their Fear',W:'Void Spike',P:'Unseen Threat'},slotLabels:{eSpell:'Leap',q:'Taste',w:'Spike',pSpell:'Unseen*'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'khazixIsolated',label:'Are you isolated?',values:['yes','no'],labels:['Isolated (Q ×2.1)','Not isolated'],default:'yes'}],
  notes:'E, Q (isolated ×2.1 or normal), W and one Unseen Threat empowered attack (22–141 by level + 50% bonus AD magic, interpolated — estimate) are modeled. Evolutions, R camouflage and Q resets are excluded.',
  events:(s)=>{
   const iso=opt(s,'khazixIsolated','yes')!=='no';
   return [
    hit('E','eSpell',.20,'Leap','physical',(hp,maxHp,ctx)=>pick([65,100,135,170,205],s.eSpellRank)+.40*(ctx?ctx.bonusAd:0)),
    hit('Q','q',.50,iso?'Taste Their Fear (isolated)':'Taste Their Fear','physical',(hp,maxHp,ctx)=>iso?pick([168,220.5,273,325.5,378],s.qRank)+2.205*(ctx?ctx.bonusAd:0):pick([80,105,130,155,180],s.qRank)+1.05*(ctx?ctx.bonusAd:0)),
    hit('P','pSpell',.90,'Unseen Threat empowered attack','magic',(hp,maxHp,ctx)=>byLevel(22,141,ctx?ctx.level:11)+.50*(ctx?ctx.bonusAd:0),{ability:false,approx:true}),
    hit('W','w',1.30,'Void Spike','physical',(hp,maxHp,ctx)=>pick([75,105,135,165,195],s.wRank)+1.0*(ctx?ctx.bonusAd:0))
   ];
  }},
 qiyana:{id:'qiyana',name:'Qiyana',portrait:'Qiyana',monogram:'QY',scales:['bonusAd'],defaultBonusAd:150,
  slots:['eSpell','q','r'],spellKeys:{eSpell:'E',q:'Q',r:'R'},spellNames:{E:'Audacity',Q:'Edge of Ixtal / Elemental Wrath',R:'Supreme Display of Talent'},slotLabels:{eSpell:'Audacity',q:'Edge',r:'Display'},
  skillOrder:'QWEQQRQEQERWEEWRWW',
  options:[{key:'qiyanaTerrain',label:'Q element',values:['none','terrain'],labels:['No element / grass / river','Terrain (bonus below 50% HP)'],default:'terrain'}],
  notes:'E, Q (terrain bonus applies when you are below 50% HP at impact) and R (+10% of your max HP) are modeled. Royal Privilege, W on-hit enhancement and terrain explosion count are excluded.',
  events:(s)=>{
   const terrain=opt(s,'qiyanaTerrain','terrain')==='terrain';
   return [
    hit('E','eSpell',.20,'Audacity','physical',(hp,maxHp,ctx)=>pick([50,90,130,170,210],s.eSpellRank)+.50*(ctx?ctx.bonusAd:0)),
    hit('R','r',.70,'Supreme Display of Talent','physical',(hp,maxHp,ctx)=>pick([100,200,300],s.rRank)+1.25*(ctx?ctx.bonusAd:0)+.10*maxHp),
    hit('Q','q',1.10,terrain?'Elemental Wrath (terrain)':'Edge of Ixtal','physical',(hp,maxHp,ctx)=>{const b=ctx?ctx.bonusAd:0;let d=pick([70,100,130,160,190],s.qRank)+.90*b;if(terrain&&hp<.5*maxHp)d+=pick([112,160,208,256,304],s.qRank)+1.44*b;return d;})
   ];
  }},
 darius:{id:'darius',name:'Darius',portrait:'Darius',monogram:'DA',scales:['bonusAd'],defaultBonusAd:120,
  slots:['q','w','r'],spellKeys:{q:'Q',w:'W',r:'R'},spellNames:{Q:'Decimate',W:'Crippling Strike',R:'Noxian Guillotine'},slotLabels:{q:'Decimate',w:'Crippling',r:'Guillotine'},
  skillOrder:'QEWQQRQWQWRWWEEREE',
  options:[{key:'dariusStacks',label:'Hemorrhage stacks when R lands',values:[0,1,2,3,4,5],default:5},{key:'dariusBleed',label:'Seconds of Hemorrhage bleed',values:[0,1,2,3,5],default:2}],
  notes:'Q blade (total AD), W empowered attack, R true damage (+20% per Hemorrhage stack, max +100%) and E’s passive armor penetration (20–40%) are modeled. The Hemorrhage bleed (13–30 by level + 25% bonus AD per stack over 5 seconds) is added for the seconds you choose at the stacks above; before it was excluded from this burst.',
  armorPen:s=>Number(s.eSpellRank)>0?[0,.20,.25,.30,.35,.40][Math.min(5,Number(s.eSpellRank)||0)]:0,
  events:(s)=>[
   hit('Q','q',.30,'Decimate — blade','physical',(hp,maxHp,ctx)=>pick([50,80,110,140,170],s.qRank)+pick([1.0,1.1,1.2,1.3,1.4],s.qRank)*(ctx?ctx.totalAd:0)),
   hit('W','w',.90,'Crippling Strike (empowered attack)','physical',(hp,maxHp,ctx)=>(ctx?ctx.totalAd:0)*(1+pick([.40,.45,.50,.55,.60],s.wRank)),{basicAttack:true}),
   hit('R','r',1.60,'Noxian Guillotine','true',(hp,maxHp,ctx)=>{const st=Math.max(0,Math.min(5,Number(opt(s,'dariusStacks',5))||0));const b=ctx?ctx.bonusAd:0;return (pick([125,250,375],s.rRank)+.75*b)*(1+.2*st);},{meditateEligible:false}),
   ...(()=>{const sec=Number(opt(s,'dariusBleed',2))||0,st=Math.max(0,Math.min(5,Number(opt(s,'dariusStacks',5))||0));return sec>0&&st>0?[hit('P','q',1.6+sec/2,'Hemorrhage bleed ('+st+' stacks × '+sec+' s)','physical',(hp,maxHp,ctx)=>st*(byLevel(13,30,LVL(ctx))+.25*BAD(ctx))*sec/5,{ability:false,meditateEligible:false})]:[];})()
  ]},
 garen:{id:'garen',name:'Garen',portrait:'Garen',monogram:'G',scales:['bonusAd'],defaultBonusAd:100,
  slots:['q','eSpell','r'],spellKeys:{q:'Q',eSpell:'E',r:'R'},spellNames:{Q:'Decisive Strike',E:'Judgment',R:'Demacian Justice'},slotLabels:{q:'Strike',eSpell:'Judgment',r:'Justice'},
  skillOrder:'QEWEEREQEQRQQWWRWW',
  options:[{key:'garenSpins',label:'Judgment spins that hit you',values:[3,5,7,8,9],default:7,hint:'7 spins + 1 per 25% bonus attack speed.'}],
  notes:'Q empowered attack (AD + 30–150 + 50% AD), Judgment spins (6+ hits apply 25% armor reduction to later hits) and R true damage (+25/30/35% of your missing HP) are modeled. Nearest-enemy spin bonus and crits are excluded.',
  events:(s)=>{
   const spins=Math.max(1,Math.min(9,Number(opt(s,'garenSpins',7))||7));
   const ev=[hit('Q','q',.30,'Decisive Strike (empowered attack)','physical',(hp,maxHp,ctx)=>{const ad=ctx?ctx.totalAd:0;return ad+pick([30,60,90,120,150],s.qRank)+.5*ad;},{basicAttack:true})];
   ev.push(hit('E','eSpell',.60,'Judgment — '+spins+' spins','physical',(hp,maxHp,ctx)=>spins*(pick([4,7,10,13,16],s.eSpellRank)+pick([.40,.43,.46,.49,.52],s.eSpellRank)*(ctx?ctx.totalAd:0))));
   ev.push(hit('R','r',2.60,'Demacian Justice','true',(hp,maxHp)=>pick([125,200,275],s.rRank)+pick([.25,.30,.35],s.rRank)*Math.max(0,maxHp-Math.max(0,hp)),{meditateEligible:false}));
   if(spins>=6)ev[1].appliesArmorReduction=.25;
   return ev;
  }},
 /* ---------------- Added Dec 12, 2026 (v2.1): formulas from the League Wiki ability data, patch 26.24 ---------------- */
 akali:{id:'akali',name:'Akali',portrait:'Akali',monogram:'AK',scales:['ap'],defaultAp:350,
  slots:['q','eSpell','pSpell','r'],spellKeys:{q:'Q',eSpell:'E',pSpell:'P',r:'R'},spellNames:{Q:'Five Point Strike',E:'Shuriken Flip',P:"Assassin's Mark",R:'Perfect Execution'},slotLabels:{q:'Five Point',eSpell:'Shuriken',pSpell:'Kama',r:'Execution'},
  skillOrder:'QEQWQRQEQEREEWWRWW',
  notes:'Q, both parts of E (30% + 70%), the Swinging Kama empowered attack (base-AD basic attack + 35–182 by level + 55% AP magic) and both R casts (recast +2.86% per 1% of your missing HP, up to ×3) are modeled. Assumes an AP build: AD ratios use her base AD only. R recast lands 2.5 s after the first cast. Twilight Shroud invisibility is not modeled.',
  events:(s)=>{
   const ad=ctx=>ctx&&Number.isFinite(ctx.baseAd)?ctx.baseAd:0;
   const kama=lvl=>{const l=Math.max(1,Math.min(18,Number(lvl)||1));return l<=7?35+3*(l-1):l<=13?53+9*(l-7):107+15*(l-13);};
   return [
    hit('Q','q',.25,'Five Point Strike','magic',(hp,maxHp,ctx)=>pick([45,70,95,120,145],s.qRank)+.65*ad(ctx)+.60*(ctx?ctx.ap:0)),
    hit('E','eSpell',.55,'Shuriken Flip — shuriken','magic',(hp,maxHp,ctx)=>.3*(pick([70,140,210,280,350],s.eSpellRank)+ad(ctx)+1.10*(ctx?ctx.ap:0))),
    hit('E_RECAST','eSpell',.95,'Shuriken Flip — dash','magic',(hp,maxHp,ctx)=>.7*(pick([70,140,210,280,350],s.eSpellRank)+ad(ctx)+1.10*(ctx?ctx.ap:0))),
    hit('P_AA','pSpell',1.15,'Swinging Kama — basic attack','physical',(hp,maxHp,ctx)=>ad(ctx),{ability:false,basicAttack:true}),
    hit('P','pSpell',1.15,'Swinging Kama — bonus magic','magic',(hp,maxHp,ctx)=>kama(ctx?ctx.level:11)+.55*(ctx?ctx.ap:0),{ability:false}),
    hit('R','r',1.45,'Perfect Execution — first dash','magic',(hp,maxHp,ctx)=>pick([110,220,330],s.rRank)+.30*(ctx?ctx.ap:0)),
    hit('R_RECAST','r',3.95,'Perfect Execution — recast','magic',(hp,maxHp,ctx)=>{const miss=Math.min(.7,Math.max(0,1-Math.max(0,hp)/maxHp));return (pick([70,140,210],s.rRank)+.30*(ctx?ctx.ap:0))*(1+2.86*miss);})
   ];
  }},
 katarina:{id:'katarina',name:'Katarina',portrait:'Katarina',monogram:'KA',scales:['ap'],defaultAp:350,
  slots:['q','eSpell','pSpell','r'],spellKeys:{q:'Q',eSpell:'E',pSpell:'P',r:'R'},spellNames:{Q:'Bouncing Blade',E:'Shunpo',P:'Sinister Steel',R:'Death Lotus'},slotLabels:{q:'Blade',eSpell:'Shunpo',pSpell:'Daggers',r:'Lotus'},
  skillOrder:'QEQWQRQEQEREEWWRWW',
  options:[{key:'katarinaDaggers',label:'Daggers she picks up on you',values:[1,2],default:2},
           {key:'katarinaLotus',label:'Death Lotus daggers that hit you',values:[5,10,15],default:10,hint:'15 = full 2.5 s channel.'}],
  notes:'Q, E, Sinister Steel dagger pickups (68–240 by level + 70–100% AP) and Death Lotus magic damage per dagger (25/37.5/50 + 19% AP) are modeled. Assumes an AP build: AD ratios use base AD only and Death Lotus physical damage (bonus AD) is 0. On-hit effects and resets from takedowns are excluded.',
  events:(s)=>{
   const ad=ctx=>ctx&&Number.isFinite(ctx.baseAd)?ctx.baseAd:0;
   const steel=[68,72,77,82,89,96,103,112,121,131,142,154,166,180,194,208,224,240,257,275];
   const steelAp=l=>l<6?.7:l<11?.8:l<16?.9:1;
   const daggers=Math.max(1,Math.min(2,Number(opt(s,'katarinaDaggers',2))||2));
   const lotus=Math.max(1,Math.min(15,Number(opt(s,'katarinaLotus',10))||10));
   const pickup=(hp,maxHp,ctx)=>{const l=Math.max(1,Math.min(20,Number(ctx?ctx.level:11)||11));return steel[l-1]+steelAp(l)*(ctx?ctx.ap:0);};
   const ev=[
    hit('Q','q',.20,'Bouncing Blade','magic',(hp,maxHp,ctx)=>pick([80,115,150,185,220],s.qRank)+.40*(ctx?ctx.ap:0)),
    hit('E','eSpell',.70,'Shunpo','magic',(hp,maxHp,ctx)=>pick([20,30,40,50,60],s.eSpellRank)+.40*ad(ctx)+.25*(ctx?ctx.ap:0)),
    hit('P','pSpell',.85,'Sinister Steel — dagger pickup','magic',pickup,{ability:false})];
   if(daggers>=2)ev.push(hit('P2','pSpell',1.25,'Sinister Steel — second dagger','magic',pickup,{ability:false}));
   ev.push(hit('R','r',1.60,'Death Lotus — '+lotus+' daggers','magic',(hp,maxHp,ctx)=>lotus*(pick([25,37.5,50],s.rRank)+.19*(ctx?ctx.ap:0))));
   return ev;
  }},
 leesin:{id:'leesin',name:'Lee Sin',portrait:'LeeSin',monogram:'LS',scales:['bonusAd'],defaultBonusAd:120,
  slots:['q','eSpell','r'],spellKeys:{q:'Q',eSpell:'E',r:'R'},spellNames:{Q:'Sonic Wave / Resonating Strike',E:'Tempest',R:"Dragon's Rage"},slotLabels:{q:'Sonic Wave',eSpell:'Tempest',r:"Dragon's Rage"},
  skillOrder:'QWEQQRQEQEREEWWRWW',
  notes:'Sonic Wave, Resonating Strike (+1% per 1% of your missing HP, up to ×2), Tempest (90% total AD, magic) and Dragon’s Rage (150/350/550 + 200% bonus AD) are modeled. Flurry basic attacks, Safeguard shield and the R collision bonus are excluded.',
  events:(s)=>[
   hit('Q','q',.25,'Sonic Wave','physical',(hp,maxHp,ctx)=>pick([60,90,120,150,180],s.qRank)+.90*(ctx?ctx.bonusAd:0)),
   hit('E','eSpell',.70,'Tempest','magic',(hp,maxHp,ctx)=>pick([35,60,85,110,135],s.eSpellRank)+.90*(ctx&&Number.isFinite(ctx.totalAd)?ctx.totalAd:0)),
   hit('R','r',1.10,"Dragon's Rage",'physical',(hp,maxHp,ctx)=>pick([150,350,550],s.rRank)+2.0*(ctx?ctx.bonusAd:0)),
   hit('Q_RECAST','q',1.60,'Resonating Strike','physical',(hp,maxHp,ctx)=>{const miss=Math.min(1,Math.max(0,1-Math.max(0,hp)/maxHp));return (pick([60,90,120,150,180],s.qRank)+.90*(ctx?ctx.bonusAd:0))*(1+miss);})
  ]},
 ezreal:{id:'ezreal',name:'Ezreal',portrait:'Ezreal',monogram:'EZ',scales:['bonusAd'],defaultBonusAd:150,
  slots:['w','q','eSpell','r'],spellKeys:{w:'W',q:'Q',eSpell:'E',r:'R'},spellNames:{W:'Essence Flux',Q:'Mystic Shot',E:'Arcane Shift',R:'Trueshot Barrage'},slotLabels:{w:'Flux',q:'Mystic Shot',eSpell:'Shift',r:'Barrage'},
  skillOrder:'QEWQQRQWQWRWWEEREE',
  notes:'Mystic Shot (130% AD), the Essence Flux mark detonated by Mystic Shot (115% bonus AD, magic), Arcane Shift and Trueshot Barrage are modeled. Assumes an AD build: AP ratios are not counted. On-hit item effects from Mystic Shot and Rising Spell Force autos are excluded.',
  events:(s)=>[
   hit('Q','q',.60,'Mystic Shot','physical',(hp,maxHp,ctx)=>pick([20,45,70,95,120],s.qRank)+1.30*(ctx&&Number.isFinite(ctx.totalAd)?ctx.totalAd:0)),
   hit('W','w',.61,'Essence Flux — mark detonated','magic',(hp,maxHp,ctx)=>pick([80,135,190,245,300],s.wRank)+1.15*(ctx?ctx.bonusAd:0)),
   hit('E','eSpell',.95,'Arcane Shift','magic',(hp,maxHp,ctx)=>pick([80,130,180,230,280],s.eSpellRank)+.60*(ctx?ctx.bonusAd:0)),
   hit('R','r',2.10,'Trueshot Barrage','magic',(hp,maxHp,ctx)=>pick([350,600,850],s.rRank)+1.10*(ctx?ctx.bonusAd:0))
  ]},
 caitlyn:{id:'caitlyn',name:'Caitlyn',portrait:'Caitlyn',monogram:'CA',scales:['bonusAd'],defaultBonusAd:150,
  slots:['eSpell','pSpell','q','r'],spellKeys:{eSpell:'E',pSpell:'P',q:'Q',r:'R'},spellNames:{E:'90 Caliber Net',P:'Headshot',Q:'Piltover Peacemaker',R:'Ace in the Hole'},slotLabels:{eSpell:'Net',pSpell:'Headshot',q:'Peacemaker',r:'Ace'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'caitlynTrap',label:'Headshot source',values:['net','trap'],labels:['After the net','After a trap (bonus damage)'],default:'net'}],
  notes:'90 Caliber Net, one Headshot (basic attack + 60/70/80% AD by level; a trap Headshot adds 35–215 + 30% bonus AD by W rank), Piltover Peacemaker (first target) and Ace in the Hole are modeled. Assumes no crit items: crit scaling on Headshot and R is excluded. AP ratios are not counted.',
  events:(s)=>{
   const trap=opt(s,'caitlynTrap','net')==='trap';
   const tad=ctx=>ctx&&Number.isFinite(ctx.totalAd)?ctx.totalAd:0;
   return [
    hit('E','eSpell',.20,'90 Caliber Net','magic',()=>pick([80,130,180,230,280],s.eSpellRank)),
    hit('P','pSpell',.55,trap?'Headshot (trap)':'Headshot (net)','physical',(hp,maxHp,ctx)=>{const l=Number(ctx?ctx.level:11)||11;const pct=l>=13?.8:l>=7?.7:.6;let d=tad(ctx)*(1+pct);if(trap)d+=pick([35,80,125,170,215],s.wRank)+.30*(ctx?ctx.bonusAd:0);return d;},{ability:false,basicAttack:true}),
    hit('Q','q',1.20,'Piltover Peacemaker','physical',(hp,maxHp,ctx)=>pick([50,95,140,185,230],s.qRank)+pick([1.25,1.45,1.65,1.85,2.05],s.qRank)*tad(ctx)),
    hit('R','r',2.60,'Ace in the Hole','physical',(hp,maxHp,ctx)=>pick([300,475,650],s.rRank)+1.0*(ctx?ctx.bonusAd:0))
   ];
  }},
 /* ---------------- v2.1 batch 1 (wiki ability data, patch 26.24) ---------------- */
 yasuo:{id:'yasuo',name:'Yasuo',portrait:'Yasuo',monogram:'YA',scales:['bonusAd'],defaultBonusAd:120,
  slots:['eSpell','q','r'],spellKeys:{eSpell:'E',q:'Q',r:'R'},spellNames:{E:'Sweeping Blade',Q:'Steel Tempest',R:'Last Breath'},slotLabels:{eSpell:'Sweeping',q:'Tempest',r:'Last Breath'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'yasuoQ',label:'Steel Tempest hits',values:[1,2,3],default:3,hint:'The third is the tornado that enables Last Breath.'}],
  notes:'Sweeping Blade (first dash, no stacks), up to three Steel Tempests (100% AD) and Last Breath (150% bonus AD) are modeled. Assumes no crit items: crits, the doubled crit chance and Flow shield are excluded. Last Breath needs you airborne (the third Q).',
  events:(s)=>{const n=Math.max(1,Math.min(3,Number(opt(s,'yasuoQ',3))||3));const q=(hp,maxHp,ctx)=>pick(L(20,120),s.qRank)+TAD(ctx);
   const ev=[hit('E','eSpell',.15,'Sweeping Blade','magic',(hp,maxHp,ctx)=>pick(L(70,130),s.eSpellRank)+.20*BAD(ctx))];
   for(let i=0;i<n;i++)ev.push(hit(i?'Q'+(i+1):'Q','q',.45+.7*i,i===2?'Steel Tempest — tornado':'Steel Tempest','physical',q));
   ev.push(hit('R','r',.45+.7*(n-1)+.5,'Last Breath','physical',(hp,maxHp,ctx)=>pick([200,350,500],s.rRank)+1.5*BAD(ctx)));return ev;}},
 yone:{id:'yone',name:'Yone',portrait:'Yone',monogram:'YO',scales:['bonusAd'],defaultBonusAd:120,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Soul Unbound',Q:'Mortal Steel',W:'Spirit Cleave',R:'Fate Sealed'},slotLabels:{eSpell:'Soul Unbound',q:'Mortal Steel',w:'Cleave',r:'Fate Sealed'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'Mortal Steel (105% AD), Spirit Cleave (half physical, half magic: 5–25 + 4–6% of your max HP each), Fate Sealed (half physical, half magic) and the Soul Unbound snap-back (25–35% of the damage he dealt after casting it, as true damage) are modeled. Basic attacks and crits are excluded.',
  events:(s)=>[
   hit('Q','q',.30,'Mortal Steel','physical',(hp,maxHp,ctx)=>pick(L(25,125),s.qRank)+1.05*TAD(ctx)),
   hit('W','w',.65,'Spirit Cleave — physical half','physical',(hp,maxHp)=>pick(L(5,25),s.wRank)+pick(L(.04,.06),s.wRank)*maxHp),
   hit('W_MAGIC','w',.65,'Spirit Cleave — magic half','magic',(hp,maxHp)=>pick(L(5,25),s.wRank)+pick(L(.04,.06),s.wRank)*maxHp),
   hit('R','r',1.30,'Fate Sealed — physical half','physical',(hp,maxHp,ctx)=>pick(L3(100,300),s.rRank)+.40*BAD(ctx)),
   hit('R_MAGIC','r',1.30,'Fate Sealed — magic half','magic',(hp,maxHp,ctx)=>pick(L3(100,300),s.rRank)+.40*BAD(ctx)),
   hit('E','eSpell',2.40,'Soul Unbound — stored damage','true',(hp,maxHp,ctx)=>pick(L(.25,.35),s.eSpellRank)*(ctx&&ctx.priorDealt||0),{meditateEligible:false})
  ]},
 jinx:{id:'jinx',name:'Jinx',portrait:'Jinx',monogram:'JX',scales:['bonusAd'],defaultBonusAd:150,
  slots:['w','eSpell','r'],spellKeys:{w:'W',eSpell:'E',r:'R'},spellNames:{W:'Zap!',E:'Flame Chompers!',R:'Super Mega Death Rocket!'},slotLabels:{w:'Zap!',eSpell:'Chompers',r:'Rocket'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'jinxRange',label:'Rocket travel distance',values:['far','close'],labels:['1500+ units (full damage)','Point blank (10% base damage)'],default:'far'}],
  notes:'Zap! (140% AD), one Flame Chomper and Super Mega Death Rocket! (base + 120% bonus AD scaled by distance, plus 25/30/35% of your missing HP) are modeled. Assumes an AD build: Chomper AP ratio is not counted. Basic attacks are excluded.',
  events:(s)=>{const far=opt(s,'jinxRange','far')!=='close'?1:.1;return [
   hit('W','w',.40,'Zap!','physical',(hp,maxHp,ctx)=>pick(L(10,210),s.wRank)+1.40*TAD(ctx)),
   hit('E','eSpell',1.10,'Flame Chompers!','magic',()=>pick(L(90,290),s.eSpellRank)),
   hit('R','r',1.90,'Super Mega Death Rocket!','physical',(hp,maxHp,ctx)=>far*(pick(L3(200,500),s.rRank)+1.2*BAD(ctx))+pick([.25,.30,.35],s.rRank)*Math.max(0,maxHp-Math.max(0,hp)))];}},
 kaisa:{id:'kaisa',name:"Kai'Sa",portrait:'Kaisa',monogram:'KS',scales:['bonusAd'],defaultBonusAd:120,
  slots:['w','q'],spellKeys:{w:'W',q:'Q'},spellNames:{W:'Void Seeker',Q:'Icathian Rain'},slotLabels:{w:'Void Seeker',q:'Icathian Rain'},
  skillOrder:'QWEQQRQEQEREEWWRWW',
  options:[{key:'kaisaQEvolved',label:'Icathian Rain',values:['base','evolved'],labels:['6 missiles','Evolved: 12 missiles'],default:'base'}],
  notes:'Void Seeker (130% AD, magic) and every Icathian Rain missile hitting you alone (first missile full, the rest 25%) are modeled. Assumes an AD build: AP ratios are not counted. Plasma detonations and basic attacks are excluded.',
  events:(s)=>{const mult=opt(s,'kaisaQEvolved','base')==='evolved'?1+.25*11:1+.25*5;return [
   hit('W','w',.35,'Void Seeker','magic',(hp,maxHp,ctx)=>pick(L(30,130),s.wRank)+1.30*TAD(ctx)),
   hit('Q','q',.95,'Icathian Rain (all missiles)','physical',(hp,maxHp,ctx)=>mult*(pick(L(35,95),s.qRank)+.55*BAD(ctx)))];}},
 sylas:{id:'sylas',name:'Sylas',portrait:'Sylas',monogram:'SY',scales:['ap'],defaultAp:300,
  slots:['eSpell','pSpell','q','w'],spellKeys:{eSpell:'E',pSpell:'P',q:'Q',w:'W'},spellNames:{E:'Abduct',P:'Petricite Burst',Q:'Chain Lash',W:'Kingslayer'},slotLabels:{eSpell:'Abduct',pSpell:'Petricite',q:'Chain Lash',w:'Kingslayer'},
  skillOrder:'QWEQQRQEQEREEWWRWW',
  notes:'Abduct, one Petricite Burst empowered attack (130% AD + 30% AP magic; base AD), Chain Lash chains and explosion, and Kingslayer are modeled. Assumes an AP build. Hijacked ultimates are excluded.',
  events:(s)=>[
   hit('E','eSpell',.30,'Abduct','magic',(hp,maxHp,ctx)=>pick(L(80,280),s.eSpellRank)+.80*APC(ctx)),
   hit('P','pSpell',.65,'Petricite Burst','magic',(hp,maxHp,ctx)=>1.30*BASEAD(ctx)+.30*APC(ctx),{ability:false,basicAttack:true}),
   hit('Q','q',.95,'Chain Lash — chains','magic',(hp,maxHp,ctx)=>pick(L(40,120),s.qRank)+.40*APC(ctx)),
   hit('Q_BURST','q',1.55,'Chain Lash — explosion','magic',(hp,maxHp,ctx)=>pick(L(60,280),s.qRank)+.80*APC(ctx)),
   hit('W','w',1.85,'Kingslayer','magic',(hp,maxHp,ctx)=>pick(L(75,215),s.wRank)+.60*APC(ctx))
  ]},
 viego:{id:'viego',name:'Viego',portrait:'Viego',monogram:'VG',scales:['bonusAd'],defaultBonusAd:100,
  slots:['q','pSpell','r'],spellKeys:{q:'Q',pSpell:'P',r:'R'},spellNames:{Q:'Blade of the Ruined King',P:'Basic attack + mark',R:'Heartbreaker'},slotLabels:{q:'Blade',pSpell:'Attack + mark',r:'Heartbreaker'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'Blade of the Ruined King (70% AD), one basic attack that consumes the Q mark (two strikes, each with the 2–6% current-HP on-hit, minimum 10–30) and Heartbreaker (120% AD + 12/16/20% (+5% per 100 bonus AD) of your missing HP) are modeled. Spectral Maw’s AP-only damage, crits and possession are excluded.',
  events:(s)=>{const onHit=(hp)=>Math.max(pick(L(10,30),s.qRank),pick(L(.02,.06),s.qRank)*Math.max(0,hp));return [
   hit('Q','q',.25,'Blade of the Ruined King','physical',(hp,maxHp,ctx)=>pick(L(25,85),s.qRank)+.70*TAD(ctx)),
   hit('P','pSpell',.60,'Basic attack (+ Q on-hit)','physical',(hp,maxHp,ctx)=>TAD(ctx)+(R(s,'q')>0?onHit(hp):0),{ability:false,basicAttack:true}),
   hit('P_MARK','pSpell',.70,'Mark second strike (+ Q on-hit)','physical',(hp,maxHp,ctx)=>.20*TAD(ctx)+(R(s,'q')>0?onHit(hp):0),{ability:false}),
   hit('R','r',1.40,'Heartbreaker','physical',(hp,maxHp,ctx)=>1.2*TAD(ctx)+(pick([.12,.16,.20],s.rRank)+.05*BAD(ctx)/100)*Math.max(0,maxHp-Math.max(0,hp)))];}},
 jhin:{id:'jhin',name:'Jhin',portrait:'Jhin',monogram:'JH',scales:['bonusAd'],defaultBonusAd:150,
  slots:['q','w','pSpell','r'],spellKeys:{q:'Q',w:'W',pSpell:'P',r:'R'},spellNames:{Q:'Dancing Grenade',W:'Deadly Flourish',P:'Whisper (4th shot)',R:'Curtain Call'},slotLabels:{q:'Grenade',w:'Flourish',pSpell:'4th shot',r:'Curtain Call'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'jhinShots',label:'Curtain Call shots that hit you',values:[1,2,3,4],default:4}],
  notes:'Dancing Grenade (no kills), Deadly Flourish, the 4th-shot crit (Jhin crits deal 75% of normal: 131% AD, + 15/20/25% of your missing HP) and Curtain Call (+3% per 1% of your missing HP; 4th shot crits for double) are modeled. Enter his total bonus AD, including Every Moment Matters.',
  events:(s)=>{const n=Math.max(1,Math.min(4,Number(opt(s,'jhinShots',4))||4));
   const ev=[hit('Q','q',.30,'Dancing Grenade','physical',(hp,maxHp,ctx)=>pick(L(44,144),s.qRank)+pick(L(.44,.74),s.qRank)*TAD(ctx)),
    hit('W','w',.90,'Deadly Flourish','physical',(hp,maxHp,ctx)=>pick(L(70,210),s.wRank)+.50*TAD(ctx)),
    hit('P','pSpell',1.40,'Whisper — 4th shot crit','physical',(hp,maxHp,ctx)=>1.75*.75*TAD(ctx)+steps([[1,.15],[6,.20],[11,.25]],ctx)*Math.max(0,maxHp-Math.max(0,hp)),{ability:false,basicAttack:true})];
   for(let i=0;i<n;i++)ev.push(hit(i?'R'+(i+1):'R','r',2.0+.75*i,'Curtain Call — shot '+(i+1)+(i===3?' (crit)':''),'physical',(hp,maxHp,ctx)=>(i===3?2:1)*(pick(L3(64,192),s.rRank)+.25*TAD(ctx))*(1+3*MISS(hp,maxHp))));
   return ev;}},
 vayne:{id:'vayne',name:'Vayne',portrait:'Vayne',monogram:'VA',scales:['bonusAd'],defaultBonusAd:120,
  slots:['pSpell','q','w','eSpell'],spellKeys:{pSpell:'P',q:'Q',w:'W',eSpell:'E'},spellNames:{P:'Basic attack',Q:'Tumble',W:'Silver Bolts',E:'Condemn'},slotLabels:{pSpell:'Attack',q:'Tumble',w:'Silver Bolts',eSpell:'Condemn'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'vayneUlt',label:'Final Hour active?',values:['yes','no'],labels:['Yes (+35/50/65 AD)','No'],default:'yes'},{key:'vayneWall',label:'Condemn into a wall?',values:['yes','no'],labels:['Yes (stun + bonus)','No'],default:'yes'}],
  notes:'Three basic attacks (one Tumble-empowered, the third proccing Silver Bolts: 4–10% of your max HP true, minimum 40–100), Condemn (and its wall bonus) and Final Hour’s bonus AD are modeled. AP ratios and crits are excluded.',
  events:(s)=>{const ult=opt(s,'vayneUlt','yes')!=='no'&&R(s,'r')>0?pick([35,50,65],s.rRank):0;const ad=ctx=>TAD(ctx)+ult;const wall=opt(s,'vayneWall','yes')!=='no';return [
   hit('P','pSpell',0,'Basic attack','physical',(hp,maxHp,ctx)=>ad(ctx),{ability:false,basicAttack:true}),
   hit('Q','q',.65,'Tumble-empowered attack','physical',(hp,maxHp,ctx)=>ad(ctx)*(1+pick(L(.85,1.25),s.qRank)),{basicAttack:true}),
   hit('P2','pSpell',1.30,'Basic attack','physical',(hp,maxHp,ctx)=>ad(ctx),{ability:false,basicAttack:true}),
   hit('W','w',1.31,'Silver Bolts (3rd hit)','true',(hp,maxHp)=>Math.max(pick(L(40,100),s.wRank),pick(L(.04,.10),s.wRank)*maxHp),{ability:false}),
   hit('E','eSpell',1.70,wall?'Condemn (into wall)':'Condemn','physical',(hp,maxHp,ctx)=>(wall?2.5:1)*(pick(L(50,190),s.eSpellRank)+.50*(BAD(ctx)+ult)))];}},
 kayn:{id:'kayn',name:'Kayn',portrait:'Kayn',monogram:'KY',scales:['bonusAd'],defaultBonusAd:120,
  slots:['q','w','r'],spellKeys:{q:'Q',w:'W',r:'R'},spellNames:{Q:'Reaping Slash',W:"Blade's Reach",R:'Umbral Trespass'},slotLabels:{q:'Reaping Slash',w:"Blade's Reach",r:'Umbral Trespass'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'kaynForm',label:'Form',values:['assassin','rhaast'],labels:['Shadow Assassin','Rhaast (Darkin)'],default:'assassin'}],
  notes:'Reaping Slash (two hits), Blade’s Reach and Umbral Trespass are modeled for both forms: Rhaast uses his %-max-HP versions. Shadow Assassin’s bonus magic damage on combat start is excluded.',
  events:(s)=>{const rh=opt(s,'kaynForm','assassin')==='rhaast';
   const q=(hp,maxHp,ctx)=>rh?.65*TAD(ctx)+(.06+.035*BAD(ctx)/100)*maxHp:pick(L(75,195),s.qRank)+.85*BAD(ctx);
   return [hit('Q','q',.25,'Reaping Slash — dash','physical',q),hit('Q2','q',.60,'Reaping Slash — spin','physical',q),
    hit('W','w',1.10,"Blade's Reach",'physical',(hp,maxHp,ctx)=>pick(L(85,265),s.wRank)+1.10*BAD(ctx)),
    hit('R','r',2.20,'Umbral Trespass','physical',(hp,maxHp,ctx)=>rh?(.15+.10*BAD(ctx)/100)*maxHp:pick(L3(150,350),s.rRank)+1.5*BAD(ctx))];}},
 pyke:{id:'pyke',name:'Pyke',portrait:'Pyke',monogram:'PY',scales:['bonusAd'],defaultBonusAd:100,
  slots:['q','eSpell','r'],spellKeys:{q:'Q',eSpell:'E',r:'R'},spellNames:{Q:'Bone Skewer',E:'Phantom Undertow',R:'Death from Below'},slotLabels:{q:'Bone Skewer',eSpell:'Undertow',r:'Death from Below'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Bone Skewer, Phantom Undertow and Death from Below are modeled. R executes you if your health is below 250–550 by level (+80% bonus AD, +1.5 per lethality); otherwise it deals half that as physical damage. Lethality comes from the enemy items you set. Enter his bonus AD including the AD he gets from bonus health.',
  events:(s)=>{const th=ctx=>atLevel([250,250,250,250,250,250,290,330,370,400,430,450,470,490,510,530,540,550],ctx)+.8*BAD(ctx)+1.5*(ctx&&ctx.lethality||0);return [
   hit('Q','q',.25,'Bone Skewer','physical',(hp,maxHp,ctx)=>pick(L(100,300),s.qRank)+.75*BAD(ctx)),
   hit('E','eSpell',1.30,'Phantom Undertow','physical',(hp,maxHp,ctx)=>pick(L(100,300),s.eSpellRank)+BAD(ctx)),
   hit('R','r',2.00,'Death from Below (executes below the threshold)','physical',(hp,maxHp,ctx)=>{const t=th(ctx);return Math.max(0,hp)<=t?99999:t/2;},{meditateEligible:false})];}},
 malphite:{id:'malphite',name:'Malphite',portrait:'Malphite',monogram:'MA',scales:['ap'],defaultAp:200,
  slots:['q','r','eSpell','w'],spellKeys:{q:'Q',r:'R',eSpell:'E',w:'W'},spellNames:{Q:'Seismic Shard',R:'Unstoppable Force',E:'Ground Slam',W:'Thunderclap'},slotLabels:{q:'Shard',r:'Unstoppable',eSpell:'Ground Slam',w:'Thunderclap'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'malphiteArmor',label:'Malphite bonus armor from items',values:[0,50,100,150,200,300],default:0}],
  notes:'Seismic Shard, Unstoppable Force, Ground Slam (40% armor) and the Thunderclap empowered attack (15% armor) are modeled. Armor = his patch base armor at his level + the item armor you choose + Thunderclap’s passive bonus. The Granite Shield and the tripled armor while it is up are excluded.',
  events:(s)=>{const armor=ctx=>{const base=ownStat('Malphite','armor',ctx)+Number(opt(s,'malphiteArmor',0)||0);return base*(1+(R(s,'w')>0?pick(L(.10,.30),s.wRank):0));};return [
   hit('Q','q',.30,'Seismic Shard','magic',(hp,maxHp,ctx)=>pick(L(70,270),s.qRank)+.60*APC(ctx)),
   hit('R','r',1.00,'Unstoppable Force','magic',(hp,maxHp,ctx)=>pick(L3(200,400),s.rRank)+.90*APC(ctx)),
   hit('E','eSpell',1.40,'Ground Slam','magic',(hp,maxHp,ctx)=>pick(L(60,200),s.eSpellRank)+.60*APC(ctx)+.40*armor(ctx)),
   hit('W','w',1.80,'Thunderclap attack','physical',(hp,maxHp,ctx)=>BASEAD(ctx)+pick(L(30,70),s.wRank)+.20*APC(ctx)+.15*armor(ctx),{basicAttack:true})];}},
 sett:{id:'sett',name:'Sett',portrait:'Sett',monogram:'SE',scales:['bonusAd'],defaultBonusAd:80,
  slots:['q','eSpell','r','w'],spellKeys:{q:'Q',eSpell:'E',r:'R',w:'W'},spellNames:{Q:'Knuckle Down',E:'Facebreaker',R:'The Show Stopper',W:'Haymaker'},slotLabels:{q:'Knuckle Down',eSpell:'Facebreaker',r:'Show Stopper',w:'Haymaker'},
  skillOrder:'QWEQQRQEQEREEWWRWW',
  options:[{key:'settGrit',label:'Grit spent on Haymaker',values:[0,100,200,300,400,500],default:300,hint:'Grit is up to 50% of his max HP; you choose how much he stored.'},{key:'settCenter',label:'Haymaker centre line?',values:['yes','no'],labels:['Yes (true damage)','No (physical)'],default:'yes'}],
  notes:'Two Knuckle Down punches (each 100% AD + 1% (+1–3% per 100 AD) of your max HP), Facebreaker, The Show Stopper (+40–60% of YOUR bonus health) and Haymaker (80–160 + 25% (+25% per 100 bonus AD) of the Grit you choose) are modeled.',
  events:(s)=>{const qh=(hp,maxHp,ctx)=>pick(L(10,50),s.qRank)+TAD(ctx)+(.01+pick(L(.01,.03),s.qRank)*TAD(ctx)/100)*maxHp;const center=opt(s,'settCenter','yes')!=='no';return [
   hit('Q','q',.20,'Knuckle Down — left punch','physical',qh,{basicAttack:true}),hit('Q2','q',.45,'Knuckle Down — right punch','physical',qh,{basicAttack:true}),
   hit('E','eSpell',.80,'Facebreaker','physical',(hp,maxHp,ctx)=>pick(L(50,130),s.eSpellRank)+.60*TAD(ctx)),
   hit('R','r',1.60,'The Show Stopper','physical',(hp,maxHp,ctx)=>pick(L3(200,400),s.rRank)+1.2*BAD(ctx)+pick([.40,.50,.60],s.rRank)*(ctx&&ctx.targetBonusHp||0)),
   hit('W','w',2.40,'Haymaker'+(center?' (centre)':''),center?'true':'physical',(hp,maxHp,ctx)=>pick(L(80,160),s.wRank)+(.25+.25*BAD(ctx)/100)*Number(opt(s,'settGrit',300)||0))];}},
 /* ---------------- v2.1 batch 2 ---------------- */
 riven:{id:'riven',name:'Riven',portrait:'Riven',monogram:'RV',scales:['bonusAd'],defaultBonusAd:120,
  slots:['q','pSpell','w','r'],spellKeys:{q:'Q',pSpell:'P',w:'W',r:'R'},spellNames:{Q:'Broken Wings',P:'Runic Blade attacks',W:'Ki Burst',R:'Blade of the Exile / Wind Slash'},slotLabels:{q:'Broken Wings',pSpell:'Runic attacks',w:'Ki Burst',r:'Wind Slash'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Three Broken Wings casts, each followed by a basic attack with Runic Blade (30–45% AD by level), Ki Burst, Blade of the Exile (+20% AD while active) and Wind Slash (+2.667% per 1% of your missing HP, up to +200%) are modeled. Valor’s shield and crits are excluded.',
  events:(s)=>{const ult=R(s,'r')>0&&s.r?1.2:1;const ad=ctx=>TAD(ctx)*ult;const bad=ctx=>BAD(ctx)+TAD(ctx)*(ult-1);
   const ev=[];for(let i=0;i<3;i++){ev.push(hit(i?'Q'+(i+1):'Q','q',.20+.55*i,'Broken Wings '+(i+1),'physical',(hp,maxHp,ctx)=>pick(L(45,165),s.qRank)+pick(L(.60,.80),s.qRank)*bad(ctx)));
    ev.push(hit(i?'P'+(i+1):'P','pSpell',.30+.55*i,'Basic attack + Runic Blade','physical',(hp,maxHp,ctx)=>ad(ctx)*(1+byLevel(.30,.45,LVL(ctx))),{ability:false,basicAttack:true,approx:true}));}
   ev.push(hit('W','w',.60,'Ki Burst','physical',(hp,maxHp,ctx)=>pick(L(65,185),s.wRank)+bad(ctx)));
   ev.push(hit('R','r',1.70,'Wind Slash','physical',(hp,maxHp,ctx)=>(pick(L3(100,200),s.rRank)+.55*bad(ctx))*(1+Math.min(2,2.667*MISS(hp,maxHp)))));return ev;}},
 irelia:{id:'irelia',name:'Irelia',portrait:'Irelia',monogram:'IR',scales:['bonusAd'],defaultBonusAd:100,
  slots:['eSpell','r','q','w'],spellKeys:{eSpell:'E',r:'R',q:'Q',w:'W'},spellNames:{E:'Flawless Duet',R:"Vanguard's Edge",Q:'Bladesurge',W:'Defiant Dance'},slotLabels:{eSpell:'Flawless Duet',r:"Vanguard's Edge",q:'Bladesurge',w:'Defiant Dance'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'ireliaQ',label:'Bladesurge hits on you',values:[1,2,3],default:2,hint:'E and R mark you, so Q resets.'}],
  notes:'Flawless Duet, Vanguard’s Edge, Bladesurge (80% AD) and a fully charged Defiant Dance (30–150 + 120% AD) are modeled. Assumes an AD build: AP ratios are not counted. Ionian Fervor on-hit and basic attacks are excluded.',
  events:(s)=>{const n=Math.max(1,Math.min(3,Number(opt(s,'ireliaQ',2))||2));const ev=[
   hit('E','eSpell',.20,'Flawless Duet','magic',()=>pick(L(70,230),s.eSpellRank)),
   hit('R','r',.60,"Vanguard's Edge",'magic',()=>pick(L3(125,275),s.rRank))];
   for(let i=0;i<n;i++)ev.push(hit(i?'Q'+(i+1):'Q','q',1.0+.4*i,'Bladesurge','physical',(hp,maxHp,ctx)=>pick(L(5,85),s.qRank)+.80*TAD(ctx)));
   ev.push(hit('W','w',1.0+.4*n+.6,'Defiant Dance (full charge)','physical',(hp,maxHp,ctx)=>pick(L(30,150),s.wRank)+1.20*TAD(ctx)));return ev;}},
 camille:{id:'camille',name:'Camille',portrait:'Camille',monogram:'CM',scales:['bonusAd'],defaultBonusAd:100,
  slots:['q','eSpell','w','r'],spellKeys:{q:'Q',eSpell:'E',w:'W',r:'R'},spellNames:{Q:'Precision Protocol',E:'Wall Dive',W:'Tactical Sweep',R:'The Hextech Ultimatum'},slotLabels:{q:'Precision',eSpell:'Wall Dive',w:'Tactical Sweep',r:'Ultimatum'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Precision Protocol (first attack, then the charged second attack: doubled bonus and 40–100% of its total damage as true damage), Wall Dive, the outer cone of Tactical Sweep (+7–9% (+2.5% per 100 bonus AD) of your max HP) and The Hextech Ultimatum’s on-hit (4/6/8% of your current HP, magic) are modeled.',
  events:(s)=>{const trueShare=ctx=>Math.min(1,.36+.04*Math.min(16,LVL(ctx)));const q2=ctx=>TAD(ctx)*(1+2*pick(L(.20,.40),s.qRank));return [
   hit('Q','q',.30,'Precision Protocol — first attack','physical',(hp,maxHp,ctx)=>TAD(ctx)*(1+pick(L(.20,.40),s.qRank)),{basicAttack:true}),
   hit('E','eSpell',.80,'Wall Dive','physical',(hp,maxHp,ctx)=>pick(L(60,180),s.eSpellRank)+.75*BAD(ctx)),
   hit('W','w',1.30,'Tactical Sweep (outer cone)','physical',(hp,maxHp,ctx)=>pick(L(60,160),s.wRank)+.60*BAD(ctx)+(pick(L(.07,.09),s.wRank)+.025*BAD(ctx)/100)*maxHp),
   hit('Q2','q',2.00,'Precision Protocol — charged (physical part)','physical',(hp,maxHp,ctx)=>q2(ctx)*(1-trueShare(ctx)),{basicAttack:true}),
   hit('Q2_TRUE','q',2.00,'Precision Protocol — charged (true part)','true',(hp,maxHp,ctx)=>q2(ctx)*trueShare(ctx)),
   hit('R','r',2.01,'Hextech Ultimatum on-hit','magic',(hp)=>pick([.04,.06,.08],s.rRank)*Math.max(0,hp),{ability:false})];}},
 fiora:{id:'fiora',name:'Fiora',portrait:'Fiora',monogram:'FI',scales:['bonusAd'],defaultBonusAd:110,
  slots:['q','eSpell','pSpell','r'],spellKeys:{q:'Q',eSpell:'E',pSpell:'P',r:'R'},spellNames:{Q:'Lunge',E:'Bladework',P:"Duelist's Dance vitals",R:'Grand Challenge'},slotLabels:{q:'Lunge',eSpell:'Bladework',pSpell:'Vital',r:'Grand Challenge'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Lunge, two Bladework attacks (the second crits for 160–200%), one Duelist’s Dance vital and, with Grand Challenge, all four vitals (each 3% (+4% per 100 bonus AD) of your max HP, true damage) are modeled. Riposte’s AP-only damage is excluded.',
  events:(s)=>{const vital=(hp,maxHp,ctx)=>(.03+.04*BAD(ctx)/100)*maxHp;const ev=[
   hit('Q','q',.25,'Lunge','physical',(hp,maxHp,ctx)=>pick(L(70,110),s.qRank)+pick(L(.90,1.10),s.qRank)*BAD(ctx)),
   hit('P','pSpell',.26,'Vital proc','true',vital,{ability:false}),
   hit('E','eSpell',.60,'Bladework — first attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{basicAttack:true}),
   hit('E2','eSpell',.95,'Bladework — crit','physical',(hp,maxHp,ctx)=>TAD(ctx)*pick(L(1.6,2.0),s.eSpellRank),{basicAttack:true})];
   for(let i=0;i<4;i++)ev.push(hit('R'+(i+1),'r',1.4+.45*i,'Grand Challenge vital '+(i+1),'true',vital,{ability:false}));return ev;}},
 jax:{id:'jax',name:'Jax',portrait:'Jax',monogram:'JA',scales:['bonusAd'],defaultBonusAd:100,
  slots:['q','w','r','eSpell'],spellKeys:{q:'Q',w:'W',r:'R',eSpell:'E'},spellNames:{Q:'Leap Strike',W:'Empower',R:'Grandmaster-at-Arms',E:'Counter Strike'},slotLabels:{q:'Leap Strike',w:'Empower',r:'3rd hit',eSpell:'Counter Strike'},
  skillOrder:'QWEQQRQEQEREEWWRWW',
  options:[{key:'jaxDodges',label:'Attacks Counter Strike dodged',values:[0,1,2,3,4,5],default:0}],
  notes:'Leap Strike, Empower on the leap (magic), two basic attacks, the Grandmaster-at-Arms third hit (75/130/185 magic) and Counter Strike (40–160 + 4% of your max HP, +20% per dodged attack) are modeled. Assumes an AD build: AP ratios are not counted. The R active’s resistances are excluded.',
  events:(s)=>{const dodges=Math.max(0,Math.min(5,Number(opt(s,'jaxDodges',0))||0));return [
   hit('Q','q',.30,'Leap Strike','physical',(hp,maxHp,ctx)=>pick(L(65,225),s.qRank)+BAD(ctx)),
   hit('W','w',.31,'Empower','magic',()=>pick(L(50,190),s.wRank)),
   hit('AA','q',.85,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{ability:false,basicAttack:true}),
   hit('R','r',1.40,'Grandmaster-at-Arms (3rd hit)','magic',()=>pick(L3(75,185),s.rRank),{ability:false}),
   hit('R_AA','r',1.40,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{ability:false,basicAttack:true}),
   hit('E','eSpell',2.00,'Counter Strike','magic',(hp,maxHp)=>(pick(L(40,160),s.eSpellRank)+.04*maxHp)*(1+.2*dodges))];}},
 renekton:{id:'renekton',name:'Renekton',portrait:'Renekton',monogram:'RN',scales:['bonusAd'],defaultBonusAd:100,
  slots:['eSpell','w','q','r'],spellKeys:{eSpell:'E',w:'W',q:'Q',r:'R'},spellNames:{E:'Slice and Dice',W:'Ruthless Predator',Q:'Cull the Meek',R:'Dominus'},slotLabels:{eSpell:'Slice and Dice',w:'Ruthless Predator',q:'Cull',r:'Dominus'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'renektonFury',label:'Fury-empowered ability',values:['w','q','e','none'],labels:['Ruthless Predator','Cull the Meek','Dice','None'],default:'w'},{key:'renektonTicks',label:'Dominus ticks on you',values:[0,2,4,6],default:4}],
  notes:'Slice and Dice (both dashes; empowered Dice adds 70–250 + 135% bonus AD), Ruthless Predator (2 strikes, or 3 when empowered), Cull the Meek (empowered: 90–270 + 140% bonus AD) and Dominus ticks are modeled. Empowered Dice’s armor reduction and shield-breaking W are excluded.',
  events:(s)=>{const f=opt(s,'renektonFury','w');const ticks=Number(opt(s,'renektonTicks',4))||0;const ev=[
   hit('E','eSpell',.20,'Slice','physical',(hp,maxHp,ctx)=>pick(L(40,160),s.eSpellRank)+.90*BAD(ctx)),
   hit('W','w',.50,f==='w'?'Ruthless Predator (empowered, 3 strikes)':'Ruthless Predator (2 strikes)','physical',(hp,maxHp,ctx)=>(f==='w'?3:2)*(pick(L(5,65),s.wRank)+.75*TAD(ctx)),{basicAttack:true}),
   hit('Q','q',.90,f==='q'?'Cull the Meek (empowered)':'Cull the Meek','physical',(hp,maxHp,ctx)=>f==='q'?pick(L(90,270),s.qRank)+1.40*BAD(ctx):pick(L(60,180),s.qRank)+BAD(ctx)),
   hit('E2','eSpell',1.40,f==='e'?'Dice (empowered)':'Dice','physical',(hp,maxHp,ctx)=>pick(L(40,160),s.eSpellRank)+.90*BAD(ctx)+(f==='e'?pick(L(70,250),s.eSpellRank)+1.35*BAD(ctx):0))];
   if(ticks>0)ev.push(hit('R','r',1.80,'Dominus — '+ticks+' ticks','magic',(hp,maxHp,ctx)=>ticks*(pick(L3(30,120),s.rRank)+.05*BAD(ctx))));return ev;}},
 aatrox:{id:'aatrox',name:'Aatrox',portrait:'Aatrox',monogram:'AA',scales:['bonusAd'],defaultBonusAd:100,
  slots:['q','w','pSpell','r'],spellKeys:{q:'Q',w:'W',pSpell:'P',r:'R'},spellNames:{Q:'The Darkin Blade',W:'Infernal Chains',P:'Deathbringer Stance',R:'World Ender'},slotLabels:{q:'Darkin Blade',w:'Chains',pSpell:'Deathbringer',r:'World Ender'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'aatroxSweet',label:'Q sweet spots that hit you',values:[0,1,2,3],default:2},{key:'aatroxPull',label:'Infernal Chains pull you?',values:['yes','no'],default:'yes'}],
  notes:'All three Darkin Blade casts (+25% per cast, ×1.75 on a sweet spot), Infernal Chains (doubled if you are pulled), one Deathbringer Stance attack (4–10% of your max HP by level, magic) and World Ender’s +20–40% AD are modeled.',
  events:(s)=>{const ult=R(s,'r')>0&&s.r?1+pick([.20,.30,.40],s.rRank):1;const ad=ctx=>TAD(ctx)*ult;const sweet=Number(opt(s,'aatroxSweet',2))||0;const pull=opt(s,'aatroxPull','yes')!=='no';
   const ev=[];for(let i=0;i<3;i++)ev.push(hit(i?'Q'+(i+1):'Q','q',.25+.75*i,'The Darkin Blade '+(i+1)+(i<sweet?' (sweet spot)':''),'physical',(hp,maxHp,ctx)=>(pick(L(10,70),s.qRank)+pick(L(.60,.90),s.qRank)*ad(ctx))*(1+.25*i)*(i<sweet?1.75:1)));
   ev.push(hit('W','w',.60,'Infernal Chains'+(pull?' (pulled)':''),'physical',(hp,maxHp,ctx)=>(pull?2:1)*(pick(L(30,70),s.wRank)+.40*ad(ctx))));
   ev.push(hit('P','pSpell',1.30,'Deathbringer Stance attack','physical',(hp,maxHp,ctx)=>ad(ctx),{ability:false,basicAttack:true}));
   ev.push(hit('P_MAGIC','pSpell',1.30,'Deathbringer Stance bonus','magic',(hp,maxHp,ctx)=>byLevel(.04,.10,LVL(ctx))*maxHp,{ability:false,approx:true}));return ev;}},
 mordekaiser:{id:'mordekaiser',name:'Mordekaiser',portrait:'Mordekaiser',monogram:'MO',scales:['ap'],defaultAp:300,
  slots:['eSpell','q','pSpell'],spellKeys:{eSpell:'E',q:'Q',pSpell:'P'},spellNames:{E:"Death's Grasp",Q:'Obliterate',P:'Empowered attacks'},slotLabels:{eSpell:"Death's Grasp",q:'Obliterate',pSpell:'Attacks'},
  skillOrder:'QEQWQRQEQEREEWWRWW',
  options:[{key:'mordeIsolated',label:'Obliterate hits only you?',values:['yes','no'],default:'yes'}],
  notes:'Death’s Grasp, Obliterate (isolated ×1.3–1.5; +7 per level from 10) and two basic attacks with Darkness Rise’s 40% AP on-hit are modeled. Death’s Grasp’s passive magic penetration (5–15%) applies. Assumes an AP build. The Darkness Rise aura and Realm of Death are excluded.',
  magicPen:s=>R(s,'eSpell')>0?pick(L(.05,.15),s.eSpellRank):0,
  events:(s)=>{const iso=opt(s,'mordeIsolated','yes')!=='no';return [
   hit('E','eSpell',.50,"Death's Grasp",'magic',(hp,maxHp,ctx)=>pick(L(60,140),s.eSpellRank)+.45*APC(ctx)),
   hit('Q','q',1.00,'Obliterate'+(iso?' (isolated)':''),'magic',(hp,maxHp,ctx)=>(Math.max(0,7*(LVL(ctx)-9))+pick(L(80,220),s.qRank)+1.2*BAD(ctx)+.70*APC(ctx))*(iso?pick(L(1.3,1.5),s.qRank):1)),
   hit('P','pSpell',1.40,'Basic attack','physical',(hp,maxHp,ctx)=>BASEAD(ctx),{ability:false,basicAttack:true}),
   hit('P_MAGIC','pSpell',1.40,'Darkness Rise on-hit','magic',(hp,maxHp,ctx)=>.40*APC(ctx),{ability:false}),
   hit('P2','pSpell',2.40,'Basic attack','physical',(hp,maxHp,ctx)=>BASEAD(ctx),{ability:false,basicAttack:true}),
   hit('P2_MAGIC','pSpell',2.40,'Darkness Rise on-hit','magic',(hp,maxHp,ctx)=>.40*APC(ctx),{ability:false})];}},
 graves:{id:'graves',name:'Graves',portrait:'Graves',monogram:'GR',scales:['bonusAd'],defaultBonusAd:150,
  slots:['q','r'],spellKeys:{q:'Q',r:'R'},spellNames:{Q:'End of the Line',R:'Collateral Damage'},slotLabels:{q:'End of the Line',r:'Collateral Damage'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'End of the Line (shot and detonation) and Collateral Damage (direct hit) are modeled. His shotgun basic attacks (pellet spread) and Smoke Screen’s AP-only damage are excluded, so his real burst is higher if he lands point-blank autos.',
  events:(s)=>[
   hit('Q','q',.25,'End of the Line — shot','physical',(hp,maxHp,ctx)=>pick(L(50,150),s.qRank)+.55*BAD(ctx)),
   hit('R','r',.80,'Collateral Damage','physical',(hp,maxHp,ctx)=>pick(L3(275,575),s.rRank)+1.5*BAD(ctx)),
   hit('Q2','q',1.25,'End of the Line — detonation','physical',(hp,maxHp,ctx)=>pick(L(80,260),s.qRank)+pick(L(.45,1.05),s.qRank)*BAD(ctx))]},
 rengar:{id:'rengar',name:'Rengar',portrait:'Rengar',monogram:'RG',scales:['bonusAd'],defaultBonusAd:130,
  slots:['pSpell','eSpell','q','r'],spellKeys:{pSpell:'P',eSpell:'E',q:'Q',r:'R'},spellNames:{P:'Empowered Savagery leap',E:'Bola Strike',Q:'Savagery',R:'Thrill of the Hunt'},slotLabels:{pSpell:'Ferocity leap',eSpell:'Bola',q:'Savagery',r:'Thrill bonus'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'The leap with a Ferocity-empowered Savagery (35–240 by level + 20% AD, plus the attack), Bola Strike, a second Savagery (20–160 + 5% AD) and Thrill of the Hunt’s first attack (+100% AD) are modeled. Battle Roar’s AP-only damage and trophies are excluded; enter his bonus AD with trophies.',
  events:(s)=>{const fq=ctx=>{const l=LVL(ctx);return l<=8?35+15*(l-1):150+10*(l-9);};return [
   hit('P','pSpell',.10,'Leap — empowered Savagery','physical',(hp,maxHp,ctx)=>TAD(ctx)+fq(ctx)+.20*TAD(ctx),{basicAttack:true}),
   hit('R','r',.11,'Thrill of the Hunt — first attack bonus','physical',(hp,maxHp,ctx)=>TAD(ctx)),
   hit('E','eSpell',.50,'Bola Strike','physical',(hp,maxHp,ctx)=>pick(L(55,235),s.eSpellRank)+.80*BAD(ctx)),
   hit('Q','q',.95,'Savagery','physical',(hp,maxHp,ctx)=>TAD(ctx)+pick(L(20,160),s.qRank)+.05*TAD(ctx),{basicAttack:true})];}},
 hecarim:{id:'hecarim',name:'Hecarim',portrait:'Hecarim',monogram:'HE',scales:['bonusAd'],defaultBonusAd:100,
  slots:['eSpell','r','q','w'],spellKeys:{eSpell:'E',r:'R',q:'Q',w:'W'},spellNames:{E:'Devastating Charge',R:'Onslaught of Shadows',Q:'Rampage',W:'Spirit of Dread'},slotLabels:{eSpell:'Charge',r:'Onslaught',q:'Rampage',w:'Spirit of Dread'},
  skillOrder:'QWEQQRQEQEREEWWRWW',
  notes:'A fully charged Devastating Charge attack (60–180 + 100% bonus AD plus the attack), Onslaught of Shadows, Rampage (first cast, no stacks) and four Spirit of Dread ticks are modeled. Enter his bonus AD including Warpath. AP ratios are not counted.',
  events:(s)=>[
   hit('E','eSpell',.30,'Devastating Charge (full)','physical',(hp,maxHp,ctx)=>TAD(ctx)+pick(L(60,180),s.eSpellRank)+BAD(ctx),{basicAttack:true}),
   hit('R','r',.80,'Onslaught of Shadows','magic',()=>pick(L3(150,350),s.rRank)),
   hit('Q','q',1.20,'Rampage','physical',(hp,maxHp,ctx)=>pick(L(60,180),s.qRank)+.90*BAD(ctx)),
   hit('W','w',2.00,'Spirit of Dread (4 ticks)','magic',()=>4*pick(L(20,60),s.wRank))]},
 vi:{id:'vi',name:'Vi',portrait:'Vi',monogram:'VI',scales:['bonusAd'],defaultBonusAd:100,
  slots:['q','eSpell','w','r'],spellKeys:{q:'Q',eSpell:'E',w:'W',r:'R'},spellNames:{Q:'Vault Breaker',E:'Relentless Force',W:'Denting Blows',R:'Cease and Desist'},slotLabels:{q:'Vault Breaker',eSpell:'Relentless Force',w:'Denting Blows',r:'Cease and Desist'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'A fully charged Vault Breaker, Cease and Desist, Relentless Force (empowered attack, 110% AD), a Denting Blows proc (4–8% (+3.5% per 100 bonus AD) of your max HP) and one more basic attack are modeled. Blast Shield and armor shred are excluded; AP ratios are not counted.',
  events:(s)=>[
   hit('Q','q',.30,'Vault Breaker (full charge)','physical',(hp,maxHp,ctx)=>2.5*(pick(L(40,120),s.qRank)+.60*BAD(ctx))),
   hit('R','r',.90,'Cease and Desist','physical',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+.90*BAD(ctx)),
   hit('E','eSpell',1.30,'Relentless Force','physical',(hp,maxHp,ctx)=>pick(L(10,110),s.eSpellRank)+1.10*TAD(ctx),{basicAttack:true}),
   hit('AA','w',1.80,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{ability:false,basicAttack:true}),
   hit('W','w',1.81,'Denting Blows (3rd hit)','physical',(hp,maxHp,ctx)=>(pick(L(.04,.08),s.wRank)+.035*BAD(ctx)/100)*maxHp,{ability:false})]},
 /* ---------------- v2.1 batch 3 ---------------- */
 draven:{id:'draven',name:'Draven',portrait:'Draven',monogram:'DR',scales:['bonusAd'],defaultBonusAd:130,
  slots:['q','eSpell','r'],spellKeys:{q:'Q',eSpell:'E',r:'R'},spellNames:{Q:'Spinning Axe attacks',E:'Stand Aside',R:'Whirling Death'},slotLabels:{q:'Axe attacks',eSpell:'Stand Aside',r:'Whirling Death'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'dravenAxes',label:'Spinning Axe attacks that hit you',values:[1,2,3,4,5,6],default:3}],
  notes:'Basic attacks with Spinning Axe (40–60 + 75–115% bonus AD each), Stand Aside and both passes of Whirling Death (each 200/300/400 + 110–150% bonus AD) are modeled. Crits and Adoration gold are excluded.',
  events:(s)=>{const n=Math.max(1,Math.min(6,Number(opt(s,'dravenAxes',3))||3));const ev=[hit('E','eSpell',.10,'Stand Aside','physical',(hp,maxHp,ctx)=>pick(L(75,215),s.eSpellRank)+.50*BAD(ctx))];
   for(let i=0;i<n;i++)ev.push(hit('Q'+(i+1),'q',.35+.55*i,'Spinning Axe attack','physical',(hp,maxHp,ctx)=>TAD(ctx)+pick(L(40,60),s.qRank)+pick(L(.75,1.15),s.qRank)*BAD(ctx),{ability:false,basicAttack:true}));
   const r=(hp,maxHp,ctx)=>pick(L3(200,400),s.rRank)+pick([1.10,1.30,1.50],s.rRank)*BAD(ctx);
   ev.push(hit('R','r',.35+.55*n,'Whirling Death — out','physical',r),hit('R2','r',.35+.55*n+.8,'Whirling Death — back','physical',r));return ev;}},
 samira:{id:'samira',name:'Samira',portrait:'Samira',monogram:'SA',scales:['bonusAd'],defaultBonusAd:130,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Wild Rush',Q:'Flair',W:'Blade Whirl',R:'Inferno Trigger'},slotLabels:{eSpell:'Wild Rush',q:'Flair',w:'Blade Whirl',r:'Inferno Trigger'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Wild Rush, Flair (110% AD), both Blade Whirl hits and all 10 Inferno Trigger shots (each 20/40/60 + 30% AD) are modeled. Daredevil Impulse’s melee bonus magic damage, crits and life steal are excluded.',
  events:(s)=>{const ev=[hit('E','eSpell',.15,'Wild Rush','magic',(hp,maxHp,ctx)=>pick(L(50,90),s.eSpellRank)+.20*BAD(ctx)),
   hit('Q','q',.45,'Flair','physical',(hp,maxHp,ctx)=>pick(L(0,20),s.qRank)+1.10*TAD(ctx)),
   hit('W','w',.75,'Blade Whirl — first hit','physical',(hp,maxHp,ctx)=>pick(L(20,80),s.wRank)+.50*BAD(ctx)),
   hit('W2','w',1.25,'Blade Whirl — second hit','physical',(hp,maxHp,ctx)=>pick(L(20,80),s.wRank)+.50*BAD(ctx))];
   ev.push(hit('R','r',1.60,'Inferno Trigger — 10 shots','physical',(hp,maxHp,ctx)=>10*(pick(L3(20,60),s.rRank)+.30*TAD(ctx))));return ev;}},
 lucian:{id:'lucian',name:'Lucian',portrait:'Lucian',monogram:'LU',scales:['bonusAd'],defaultBonusAd:130,
  slots:['q','w','pSpell','r'],spellKeys:{q:'Q',w:'W',pSpell:'P',r:'R'},spellNames:{Q:'Piercing Light',W:'Ardent Blaze',P:'Lightslinger attacks',R:'The Culling'},slotLabels:{q:'Piercing Light',w:'Ardent Blaze',pSpell:'Double shots',r:'The Culling'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'lucianShots',label:'Culling shots that hit you',values:[8,12,16,22],default:16}],
  notes:'Piercing Light, Ardent Blaze (base damage; AP ratio not counted), two Lightslinger double shots (attack + 50/55/60% AD) and The Culling shots (15/30/45 + 25% AD each) are modeled. Crits and Vigilance are excluded.',
  events:(s)=>{const ds=(hp,maxHp,ctx)=>TAD(ctx)*(1+steps([[1,.5],[7,.55],[13,.6]],ctx));const n=Number(opt(s,'lucianShots',16))||16;return [
   hit('Q','q',.25,'Piercing Light','physical',(hp,maxHp,ctx)=>pick(L(90,250),s.qRank)+BAD(ctx)),
   hit('P','pSpell',.55,'Lightslinger double shot','physical',ds,{ability:false,basicAttack:true}),
   hit('W','w',.85,'Ardent Blaze','magic',()=>pick(L(75,215),s.wRank)),
   hit('P2','pSpell',1.15,'Lightslinger double shot','physical',ds,{ability:false,basicAttack:true}),
   hit('R','r',1.70,'The Culling — '+n+' shots','physical',(hp,maxHp,ctx)=>n*(pick(L3(15,45),s.rRank)+.25*TAD(ctx)))];}},
 missfortune:{id:'missfortune',name:'Miss Fortune',portrait:'MissFortune',monogram:'MF',scales:['bonusAd'],defaultBonusAd:130,
  slots:['q','pSpell','eSpell','r'],spellKeys:{q:'Q',pSpell:'P',eSpell:'E',r:'R'},spellNames:{Q:'Double Up',P:'Love Tap attack',E:'Make It Rain',R:'Bullet Time'},slotLabels:{q:'Double Up',pSpell:'Love Tap',eSpell:'Make It Rain',r:'Bullet Time'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'mfWaves',label:'Bullet Time waves that hit you',values:['all','half'],labels:['All (14/16/18)','Half (you walk out)'],default:'all'}],
  notes:'Double Up with Love Tap (50–100% AD by level), a Love Tap basic attack, Make It Rain (base damage; AP ratio not counted) and Bullet Time waves (20/30/40 + 60% AD each) are modeled. Crits on Double Up’s bounce are excluded.',
  events:(s)=>{const tap=ctx=>steps([[1,.5],[4,.6],[7,.7],[9,.8],[11,.9],[13,1]],ctx)*TAD(ctx);const waves=pick([14,16,18],s.rRank)*(opt(s,'mfWaves','all')==='half'?.5:1);return [
   hit('Q','q',.25,'Double Up (+ Love Tap)','physical',(hp,maxHp,ctx)=>pick(L(20,120),s.qRank)+TAD(ctx)+tap(ctx)),
   hit('E','eSpell',.60,'Make It Rain','magic',()=>pick(L(90,210),s.eSpellRank)),
   hit('P','pSpell',.90,'Basic attack (+ Love Tap)','physical',(hp,maxHp,ctx)=>TAD(ctx)+tap(ctx),{ability:false,basicAttack:true}),
   hit('R','r',1.40,'Bullet Time — '+waves+' waves','physical',(hp,maxHp,ctx)=>waves*(pick(L3(20,40),s.rRank)+.60*TAD(ctx)))];}},
 ashe:{id:'ashe',name:'Ashe',portrait:'Ashe',monogram:'AS',scales:['bonusAd'],defaultBonusAd:120,
  slots:['r','w','q'],spellKeys:{r:'R',w:'W',q:'Q'},spellNames:{R:'Enchanted Crystal Arrow',W:'Volley',Q:"Ranger's Focus attacks"},slotLabels:{r:'Crystal Arrow',w:'Volley',q:'Focus attacks'},
  skillOrder:'WQEWWRWQWQRQQEEREE',
  options:[{key:'asheAttacks',label:"Ranger's Focus attacks that hit you",values:[2,3,4,5,6],default:4}],
  notes:'Enchanted Crystal Arrow (base damage; AP ratio not counted), Volley (one arrow) and basic attacks during Ranger’s Focus (each 110–130% AD) are modeled. Crits are excluded.',
  events:(s)=>{const n=Math.max(1,Math.min(6,Number(opt(s,'asheAttacks',4))||4));const ev=[
   hit('R','r',.20,'Enchanted Crystal Arrow','magic',()=>pick(L3(200,600),s.rRank)),
   hit('W','w',.60,'Volley','physical',(hp,maxHp,ctx)=>pick(L(60,200),s.wRank)+BAD(ctx))];
   for(let i=0;i<n;i++)ev.push(hit('Q'+(i+1),'q',1.0+.45*i,"Ranger's Focus flurry",'physical',(hp,maxHp,ctx)=>pick(L(1.10,1.30),s.qRank)*TAD(ctx),{ability:false,basicAttack:true}));return ev;}},
 twitch:{id:'twitch',name:'Twitch',portrait:'Twitch',monogram:'TW',scales:['bonusAd'],defaultBonusAd:130,
  slots:['pSpell','r','eSpell'],spellKeys:{pSpell:'P',r:'R',eSpell:'E'},spellNames:{P:'Basic attacks',R:'Spray and Pray (+AD)',E:'Contaminate'},slotLabels:{pSpell:'Attacks',r:'Spray and Pray',eSpell:'Contaminate'},
  skillOrder:'EQWEERWEWERWWQQRQQ',
  options:[{key:'twitchAttacks',label:'Basic attacks before Contaminate',values:[2,3,4,5,6,8],default:6},{key:'twitchVenom',label:'Seconds of Deadly Venom ticks',values:[0,1,2,3,4],default:2}],
  notes:'Basic attacks (Spray and Pray adds 30/45/60 AD), and Contaminate with the Deadly Venom stacks they applied (20–60 + 15–35 (+35% bonus AD) per stack, up to 6) are modeled. Deadly Venom’s own true damage ticks (1–5 by level + 3% AP per stack per second) are added for the seconds you choose; crits are excluded; AP ratios are not counted.',
  events:(s)=>{const n=Math.max(1,Math.min(8,Number(opt(s,'twitchAttacks',6))||6));const ult=s.r&&R(s,'r')>0?pick([30,45,60],s.rRank):0;const ev=[];
   for(let i=0;i<n;i++)ev.push(hit('P'+(i+1),'pSpell',.15+.5*i,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx)+ult,{ability:false,basicAttack:true}));
   ev.push(hit('E','eSpell',.15+.5*n,'Contaminate ('+Math.min(6,n)+' stacks)','physical',(hp,maxHp,ctx)=>pick(L(20,60),s.eSpellRank)+Math.min(6,n)*(pick(L(15,35),s.eSpellRank)+.35*(BAD(ctx)+ult))));
   const vs=Number(opt(s,'twitchVenom',2))||0;if(vs>0)ev.push(hit('PV','pSpell',.2+.5*n,'Deadly Venom ticks ('+Math.min(6,n)+' stacks × '+vs+' s)','true',(hp,maxHp,ctx)=>{const l=LVL(ctx);return Math.min(6,n)*vs*([1,2,3,4,5][[1,5,9,13,17].filter(x=>l>=x).length-1]+.03*APC(ctx));},{ability:false,approx:true,meditateEligible:false}));return ev;}},
 tristana:{id:'tristana',name:'Tristana',portrait:'Tristana',monogram:'TR',scales:['bonusAd'],defaultBonusAd:130,
  slots:['eSpell','w','pSpell','r'],spellKeys:{eSpell:'E',w:'W',pSpell:'P',r:'R'},spellNames:{E:'Explosive Charge',W:'Rocket Jump',P:'Basic attacks',R:'Buster Shot'},slotLabels:{eSpell:'Explosive Charge',w:'Rocket Jump',pSpell:'Attacks',r:'Buster Shot'},
  skillOrder:'EQWEERQEQERQQWWRWW',
  notes:'Rocket Jump, three basic attacks, Buster Shot and the Explosive Charge detonation with 4 stacks (×2: 120–320 + 160% bonus AD) are modeled. AP ratios and crits are excluded.',
  events:(s)=>{const ev=[hit('W','w',.10,'Rocket Jump','magic',(hp,maxHp,ctx)=>pick(L(70,210),s.wRank)+BAD(ctx))];
   for(let i=0;i<3;i++)ev.push(hit('P'+(i+1),'pSpell',.50+.5*i,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{ability:false,basicAttack:true}));
   ev.push(hit('R','r',1.90,'Buster Shot','magic',(hp,maxHp,ctx)=>pick(L3(225,325),s.rRank)+.70*BAD(ctx)),
    hit('E','eSpell',2.00,'Explosive Charge (4 stacks)','physical',(hp,maxHp,ctx)=>2*(pick(L(60,160),s.eSpellRank)+.80*BAD(ctx))));return ev;}},
 kassadin:{id:'kassadin',name:'Kassadin',portrait:'Kassadin',monogram:'KD',scales:['ap'],defaultAp:400,
  slots:['r','eSpell','q','w'],spellKeys:{r:'R',eSpell:'E',q:'Q',w:'W'},spellNames:{R:'Riftwalk',E:'Force Pulse',Q:'Null Sphere',W:'Nether Blade'},slotLabels:{r:'Riftwalk',eSpell:'Force Pulse',q:'Null Sphere',w:'Nether Blade'},
  skillOrder:'QWEQQRQEQEREEWWRWW',
  options:[{key:'kassadinStacks',label:'Riftwalk stacks',values:[0,1,2,3,4],default:1},{key:'kassadinMana',label:'Kassadin max mana',values:[1000,1500,2000,2500],default:1500}],
  notes:'Riftwalk (with the stacks and max mana you choose), Force Pulse, Null Sphere and a Nether Blade attack (50–150 + 80% AP magic + base-AD attack) are modeled.',
  events:(s)=>{const st=Number(opt(s,'kassadinStacks',1))||0;const mana=Number(opt(s,'kassadinMana',1500))||1500;return [
   hit('R','r',.10,'Riftwalk ('+st+' stacks)','magic',(hp,maxHp,ctx)=>pick(L3(80,110),s.rRank)+.50*APC(ctx)+.02*mana+st*(pick(L3(35,55),s.rRank)+.07*APC(ctx)+.01*mana)),
   hit('E','eSpell',.35,'Force Pulse','magic',(hp,maxHp,ctx)=>pick(L(70,190),s.eSpellRank)+.70*APC(ctx)),
   hit('Q','q',.65,'Null Sphere','magic',(hp,maxHp,ctx)=>pick(L(65,185),s.qRank)+.80*APC(ctx)),
   hit('W','w',1.00,'Nether Blade — bonus','magic',(hp,maxHp,ctx)=>pick(L(50,150),s.wRank)+.80*APC(ctx)),
   hit('W_AA','w',1.00,'Nether Blade — attack','physical',(hp,maxHp,ctx)=>BASEAD(ctx),{ability:false,basicAttack:true})];}},
 cassiopeia:{id:'cassiopeia',name:'Cassiopeia',portrait:'Cassiopeia',monogram:'CS',scales:['ap'],defaultAp:400,
  slots:['r','q','eSpell','w'],spellKeys:{r:'R',q:'Q',eSpell:'E',w:'W'},spellNames:{R:'Petrifying Gaze',Q:'Noxious Blast',E:'Twin Fang',W:'Miasma'},slotLabels:{r:'Petrifying Gaze',q:'Noxious Blast',eSpell:'Twin Fang',w:'Miasma'},
  skillOrder:'QEWEEREEQQRQQWWRWW',
  options:[{key:'cassE',label:'Poisoned Twin Fangs',values:[2,3,4,5,6],default:4}],
  notes:'Petrifying Gaze, Noxious Blast (full poison), two seconds of Miasma and poisoned Twin Fangs (50–120 by level + 20–120 + 65% AP each) are modeled.',
  events:(s)=>{const n=Math.max(1,Math.min(6,Number(opt(s,'cassE',4))||4));const ev=[
   hit('R','r',.20,'Petrifying Gaze','magic',(hp,maxHp,ctx)=>pick(L3(125,325),s.rRank)+.75*APC(ctx)),
   hit('Q','q',.60,'Noxious Blast (full poison)','magic',(hp,maxHp,ctx)=>pick(L(65,205),s.qRank)+.75*APC(ctx)),
   hit('W','w',.90,'Miasma (2 s)','magic',(hp,maxHp,ctx)=>2*(pick(L(20,40),s.wRank)+.10*APC(ctx)))];
   for(let i=0;i<n;i++)ev.push(hit('E'+(i+1),'eSpell',1.0+.5*i,'Twin Fang (poisoned)','magic',(hp,maxHp,ctx)=>byLevel(50,120,LVL(ctx))+pick(L(20,120),s.eSpellRank)+.65*APC(ctx),{approx:true}));return ev;}},
 malzahar:{id:'malzahar',name:'Malzahar',portrait:'Malzahar',monogram:'MZ',scales:['ap'],defaultAp:400,
  slots:['eSpell','r','q','w'],spellKeys:{eSpell:'E',r:'R',q:'Q',w:'W'},spellNames:{E:'Malefic Visions',R:'Nether Grasp',Q:'Call of the Void',W:'Void Swarm'},slotLabels:{eSpell:'Malefic Visions',r:'Nether Grasp',q:'Call of the Void',w:'Voidlings'},
  skillOrder:'QEWEEREEQQRQQWWRWW',
  options:[{key:'malzVoidling',label:'Voidling hits on you',values:[0,3,6,9,12],default:6}],
  notes:'Malefic Visions (full), Nether Grasp (125–275 + 80% AP + 10–20% (+2.5% per 100 AP) of your max HP), Call of the Void and Voidling hits are modeled. Void Shift’s spell shield is on his side and not part of your survival.',
  events:(s)=>{const vh=Number(opt(s,'malzVoidling',6))||0;const ev=[
   hit('E','eSpell',.20,'Malefic Visions (full)','magic',(hp,maxHp,ctx)=>pick(L(80,220),s.eSpellRank)+.80*APC(ctx)),
   hit('R','r',.60,'Nether Grasp','magic',(hp,maxHp,ctx)=>pick(L3(125,275),s.rRank)+.80*APC(ctx)+(pick([.10,.15,.20],s.rRank)+.025*APC(ctx)/100)*maxHp),
   hit('Q','q',3.20,'Call of the Void','magic',(hp,maxHp,ctx)=>pick(L(70,210),s.qRank)+.55*APC(ctx))];
   if(vh>0)ev.push(hit('W','w',3.60,'Voidlings — '+vh+' hits','magic',(hp,maxHp,ctx)=>{const n=LVL(ctx)-1;return vh*(5+3.5*n*(.7025+.0175*n)+pick(L(12,20),s.wRank)+.20*APC(ctx));}));return ev;}},
 twistedfate:{id:'twistedfate',name:'Twisted Fate',portrait:'TwistedFate',monogram:'TF',scales:['ap'],defaultAp:350,
  slots:['w','q','eSpell'],spellKeys:{w:'W',q:'Q',eSpell:'E'},spellNames:{W:'Pick a Card',Q:'Wild Cards',E:'Stacked Deck'},slotLabels:{w:'Pick a Card',q:'Wild Cards',eSpell:'Stacked Deck'},
  skillOrder:'WQEWWRWQWQRQQEEREE',
  options:[{key:'tfCard',label:'Card',values:['gold','red','blue'],labels:['Gold (stun)','Red','Blue'],default:'gold'}],
  notes:'Pick a Card (the card you choose, with its attack), Wild Cards and one Stacked Deck proc are modeled. Assumes an AP build (base AD). Destiny/Gate deals no damage.',
  events:(s)=>{const c=opt(s,'tfCard','gold');const card={gold:[L(15,45),.5],red:[L(30,90),.7],blue:[L(40,120),1]}[c]||[L(15,45),.5];return [
   hit('W','w',.20,c[0].toUpperCase()+c.slice(1)+' Card','magic',(hp,maxHp,ctx)=>pick(card[0],s.wRank)+BASEAD(ctx)+card[1]*APC(ctx)),
   hit('Q','q',.60,'Wild Cards','magic',(hp,maxHp,ctx)=>pick(L(60,240),s.qRank)+.85*APC(ctx)),
   hit('E','eSpell',1.10,'Stacked Deck attack','magic',(hp,maxHp,ctx)=>pick(L(65,165),s.eSpellRank)+.40*APC(ctx)),
   hit('E_AA','eSpell',1.10,'Basic attack','physical',(hp,maxHp,ctx)=>BASEAD(ctx),{ability:false,basicAttack:true})];}},
 ryze:{id:'ryze',name:'Ryze',portrait:'Ryze',monogram:'RY',scales:['ap'],defaultAp:350,
  slots:['eSpell','q','w'],spellKeys:{eSpell:'E',q:'Q',w:'W'},spellNames:{E:'Spell Flux',Q:'Overload',W:'Rune Prison'},slotLabels:{eSpell:'Spell Flux',q:'Overload',w:'Rune Prison'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'ryzeMana',label:'Ryze bonus mana',values:[0,400,800,1200,1600],default:800}],
  notes:'Spell Flux, two Overloads and Rune Prison (each with its bonus-mana ratio) are modeled. Overload’s extra damage against Flux-marked targets is excluded, so his real burst is higher.',
  events:(s)=>{const m=Number(opt(s,'ryzeMana',800))||0;const q=(hp,maxHp,ctx)=>pick(L(75,155),s.qRank)+.60*APC(ctx)+.02*m;return [
   hit('E','eSpell',.20,'Spell Flux','magic',(hp,maxHp,ctx)=>pick(L(60,180),s.eSpellRank)+.60*APC(ctx)+.02*m),
   hit('Q','q',.50,'Overload','magic',q),
   hit('W','w',.80,'Rune Prison','magic',(hp,maxHp,ctx)=>pick(L(60,180),s.wRank)+.70*APC(ctx)+.03*m),
   hit('Q2','q',1.20,'Overload','magic',q)];}},
 varus:{id:'varus',name:'Varus',portrait:'Varus',monogram:'VR',scales:['bonusAd'],defaultBonusAd:130,
  slots:['pSpell','eSpell','q','w'],spellKeys:{pSpell:'P',eSpell:'E',q:'Q',w:'W'},spellNames:{P:'Basic attacks',E:'Hail of Arrows',Q:'Piercing Arrow',W:'Blighted Quiver'},slotLabels:{pSpell:'Attacks',eSpell:'Hail of Arrows',q:'Piercing Arrow',w:'Blight'},
  skillOrder:'QWEQQRQEQEREEWWRWW',
  notes:'Three basic attacks with Blighted Quiver on-hit, Hail of Arrows, a fully charged Piercing Arrow (×1.7) and the 3-stack Blight detonation it triggers (3 × 2.5–4.5% of your max HP, ×1.7) are modeled. Chain of Corruption deals AP damage only and is excluded; AP ratios are not counted.',
  events:(s)=>{const ev=[];for(let i=0;i<3;i++){ev.push(hit('P'+(i+1),'pSpell',.10+.6*i,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{ability:false,basicAttack:true}));
    ev.push(hit('W'+(i+1),'w',.10+.6*i,'Blighted Quiver on-hit','magic',(hp,maxHp,ctx)=>pick(L(4,28),s.wRank)+.20*BAD(ctx),{ability:false}));}
   ev.push(hit('E','eSpell',1.60,'Hail of Arrows','physical',(hp,maxHp,ctx)=>pick(L(60,180),s.eSpellRank)+.90*BAD(ctx)),
    hit('Q','q',2.60,'Piercing Arrow (full charge)','physical',(hp,maxHp,ctx)=>1.7*(pick(L(50,250),s.qRank)+.80*BAD(ctx))),
    hit('W_BLIGHT','w',2.61,'Blight detonation (3 stacks)','magic',(hp,maxHp)=>3*1.7*pick(L(.025,.045),s.wRank)*maxHp));return ev;}},
 xayah:{id:'xayah',name:'Xayah',portrait:'Xayah',monogram:'XA',scales:['bonusAd'],defaultBonusAd:130,
  slots:['q','r','eSpell'],spellKeys:{q:'Q',r:'R',eSpell:'E'},spellNames:{Q:'Double Daggers',R:'Featherstorm',E:'Bladecaller'},slotLabels:{q:'Double Daggers',r:'Featherstorm',eSpell:'Bladecaller'},
  skillOrder:'QEWEEREEQQRQQWWRWW',
  options:[{key:'xayahFeathers',label:'Feathers that hit you on recall',values:[2,4,6,8],default:6}],
  notes:'Both Double Daggers, Featherstorm and the Bladecaller recall (50–110 + 40% bonus AD per feather, each later feather −5%) are modeled. Basic attacks and crits are excluded.',
  events:(s)=>{const n=Number(opt(s,'xayahFeathers',6))||2;let mult=0;for(let k=0;k<n;k++)mult+=Math.max(.1,1-.05*k);const qd=(hp,maxHp,ctx)=>pick(L(45,105),s.qRank)+.50*BAD(ctx);return [
   hit('Q','q',.25,'Double Daggers 1','physical',qd),hit('Q2','q',.35,'Double Daggers 2','physical',qd),
   hit('R','r',1.20,'Featherstorm','physical',(hp,maxHp,ctx)=>pick(L3(200,400),s.rRank)+BAD(ctx)),
   hit('E','eSpell',1.80,'Bladecaller — '+n+' feathers','physical',(hp,maxHp,ctx)=>mult*(pick(L(50,110),s.eSpellRank)+.40*BAD(ctx)))];}},
 /* ---------------- v2.1 batch 4 ---------------- */
 nidalee:{id:'nidalee',name:'Nidalee',portrait:'Nidalee',monogram:'NI',scales:['ap'],defaultAp:350,
  slots:['q','w','eSpell','pSpell'],spellKeys:{q:'Q',w:'W',eSpell:'E',pSpell:'P'},spellNames:{Q:'Javelin Toss',W:'Pounce',E:'Swipe',P:'Takedown'},slotLabels:{q:'Javelin',w:'Pounce',eSpell:'Swipe',pSpell:'Takedown'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'nidaleeRange',label:'Javelin distance',values:['far','close'],labels:['Max range (×3.25)','Point blank'],default:'far'}],
  notes:'Javelin Toss (×3.25 at max range), then cougar Pounce, Takedown (+100–175% at 100% missing HP, ×1.3 on a Hunted target) and Swipe are modeled. Cougar ability ranks follow Aspect of the Cougar (levels 1/6/11/16). Assumes an AP build (base AD).',
  events:(s)=>{const far=opt(s,'nidaleeRange','far')!=='close'?3.25:1;const cr=ctx=>steps([[1,1],[6,2],[11,3],[16,4]],ctx);const c4=(a,b,ctx)=>a+(b-a)*(cr(ctx)-1)/3;return [
   hit('Q','q',.20,'Javelin Toss','magic',(hp,maxHp,ctx)=>far*(pick(L(70,150),s.qRank)+.50*APC(ctx))),
   hit('W','w',1.10,'Pounce (cougar)','magic',(hp,maxHp,ctx)=>c4(50,170,ctx)+.30*APC(ctx)),
   hit('P','pSpell',1.40,'Takedown (Hunted)','magic',(hp,maxHp,ctx)=>1.3*(c4(5,80,ctx)+.75*BASEAD(ctx)+.40*APC(ctx))*(1+c4(1,1.75,ctx)*MISS(hp,maxHp)),{basicAttack:true}),
   hit('E','eSpell',1.70,'Swipe (cougar)','magic',(hp,maxHp,ctx)=>c4(70,250,ctx)+.55*APC(ctx))];}},
 elise:{id:'elise',name:'Elise',portrait:'Elise',monogram:'EL',scales:['ap'],defaultAp:300,
  slots:['q','w'],spellKeys:{q:'Q',w:'W'},spellNames:{Q:'Neurotoxin + Venomous Bite',W:'Volatile Spiderling'},slotLabels:{q:'Neurotoxin/Bite',w:'Spiderling'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'Human Neurotoxin (40–160 + 4% (+3% per 100 AP) of your current HP), Volatile Spiderling, then spider Venomous Bite (50–170 + 8% (+3% per 100 AP) of your missing HP) are modeled. Spider-form basic attack bonuses and Spiderlings are excluded.',
  events:(s)=>[
   hit('Q','q',.20,'Neurotoxin','magic',(hp,maxHp,ctx)=>pick(L(40,160),s.qRank)+(.04+.03*APC(ctx)/100)*Math.max(0,hp)),
   hit('W','w',.70,'Volatile Spiderling','magic',(hp,maxHp,ctx)=>pick(L(60,220),s.wRank)+.75*APC(ctx)),
   hit('P','q',1.20,'Venomous Bite','magic',(hp,maxHp,ctx)=>pick(L(50,170),s.qRank)+(.08+.03*APC(ctx)/100)*Math.max(0,maxHp-Math.max(0,hp)))]},
 kindred:{id:'kindred',name:'Kindred',portrait:'Kindred',monogram:'KI',scales:['bonusAd'],defaultBonusAd:120,
  slots:['q','w','eSpell'],spellKeys:{q:'Q',w:'W',eSpell:'E'},spellNames:{Q:'Dance of Arrows',W:"Wolf's Frenzy",E:'Mounting Dread'},slotLabels:{q:'Dance of Arrows',w:'Wolf bites',eSpell:'Mounting Dread'},
  skillOrder:'QWEQQRQEQEREEWWRWW',
  options:[{key:'kindredMarks',label:'Mark of the Kindred stacks',values:[0,2,4,6,8,10],default:4}],
  notes:'Dance of Arrows, three Wolf bites (25–45 + 20% bonus AD + 1.5% (+1% per mark) of your current HP), two basic attacks and the Mounting Dread third hit (80–200 + 100% bonus AD + 5% (+0.5% per mark) of your missing HP) are modeled. Lamb’s Respite deals no damage.',
  events:(s)=>{const m=Number(opt(s,'kindredMarks',4))||0;const ev=[hit('Q','q',.20,'Dance of Arrows','physical',(hp,maxHp,ctx)=>pick(L(40,140),s.qRank)+.75*BAD(ctx))];
   for(let i=0;i<3;i++)ev.push(hit('W'+(i+1),'w',.50+.55*i,'Wolf bite','magic',(hp,maxHp,ctx)=>pick(L(25,45),s.wRank)+.20*BAD(ctx)+(.015+.01*m)*Math.max(0,hp),{ability:false}));
   ev.push(hit('AA','eSpell',.75,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{ability:false,basicAttack:true}),
    hit('AA2','eSpell',1.30,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{ability:false,basicAttack:true}),
    hit('E','eSpell',1.85,'Mounting Dread (3rd hit)','physical',(hp,maxHp,ctx)=>TAD(ctx)+pick(L(80,200),s.eSpellRank)+BAD(ctx)+(.05+.005*m)*Math.max(0,maxHp-Math.max(0,hp)),{basicAttack:true}));return ev;}},
 shaco:{id:'shaco',name:'Shaco',portrait:'Shaco',monogram:'SH',scales:['bonusAd'],defaultBonusAd:120,
  slots:['q','eSpell','pSpell','r'],spellKeys:{q:'Q',eSpell:'E',pSpell:'P',r:'R'},spellNames:{Q:'Deceive',E:'Two-Shiv Poison',P:'Basic attack',R:'Hallucinate'},slotLabels:{q:'Deceive',eSpell:'Two-Shiv',pSpell:'Attack',r:'Clone explosion'},
  skillOrder:'EQWEERWEWERWWQQRQQ',
  notes:'The Deceive attack from stealth with Backstab (20–35 by level + 20% bonus AD), Two-Shiv Poison with its Backstab bonus (×1.5 below 30% HP), one more basic attack and the Hallucinate clone explosion (AP part not counted) are modeled. Crits and Jack in the Box are excluded.',
  events:(s)=>{const bs=ctx=>byLevel(20,35,LVL(ctx))+.20*BAD(ctx);return [
   hit('Q','q',.20,'Deceive attack + Backstab','physical',(hp,maxHp,ctx)=>TAD(ctx)+pick(L(25,65),s.qRank)+.60*BAD(ctx)+bs(ctx),{basicAttack:true,approx:true}),
   hit('E','eSpell',.60,'Two-Shiv Poison','magic',(hp,maxHp,ctx)=>{const low=Math.max(0,hp)<.3*maxHp?1.5:1;return low*(pick(L(70,170),s.eSpellRank)+.80*BAD(ctx)+byLevel(15,30,LVL(ctx))+.10*BAD(ctx));},{approx:true}),
   hit('P','pSpell',1.10,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{ability:false,basicAttack:true}),
   hit('R','r',2.00,'Hallucinate clone explosion','magic',()=>pick(L3(150,300),s.rRank))];}},
 warwick:{id:'warwick',name:'Warwick',portrait:'Warwick',monogram:'WW',scales:['bonusAd'],defaultBonusAd:80,
  slots:['r','q','pSpell'],spellKeys:{r:'R',q:'Q',pSpell:'P'},spellNames:{R:'Infinite Duress',Q:'Jaws of the Beast',P:'Basic attacks'},slotLabels:{r:'Infinite Duress',q:'Jaws',pSpell:'Attacks'},
  skillOrder:'QEWQQRQWQWRWWEEREE',
  notes:'Infinite Duress (175/350/525 + 167% bonus AD, applying his on-hit 3 times), Jaws of the Beast (6–10% of your max HP + 120% AD, with on-hit) and two basic attacks, each with Eternal Hunger (6–55 by level + 15% bonus AD, magic), are modeled. AP ratios are not counted.',
  events:(s)=>{const oh=ctx=>byLevel(6,55,LVL(ctx))+.15*BAD(ctx);return [
   hit('R','r',.30,'Infinite Duress (+3 on-hits)','magic',(hp,maxHp,ctx)=>pick(L3(175,525),s.rRank)+1.67*BAD(ctx)+3*oh(ctx),{approx:true}),
   hit('Q','q',1.80,'Jaws of the Beast (+ on-hit)','magic',(hp,maxHp,ctx)=>pick(L(.06,.10),s.qRank)*maxHp+1.2*TAD(ctx)+oh(ctx),{approx:true}),
   hit('P','pSpell',2.30,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{ability:false,basicAttack:true}),
   hit('P_MAGIC','pSpell',2.30,'Eternal Hunger on-hit','magic',(hp,maxHp,ctx)=>oh(ctx),{ability:false,approx:true}),
   hit('P2','pSpell',2.85,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{ability:false,basicAttack:true}),
   hit('P2_MAGIC','pSpell',2.85,'Eternal Hunger on-hit','magic',(hp,maxHp,ctx)=>oh(ctx),{ability:false,approx:true})];}},
 yi:{id:'yi',name:'Master Yi',portrait:'MasterYi',monogram:'MY',scales:['bonusAd'],defaultBonusAd:120,
  slots:['q','pSpell','eSpell'],spellKeys:{q:'Q',pSpell:'P',eSpell:'E'},spellNames:{Q:'Alpha Strike',P:'Basic attacks',E:'Wuju Style'},slotLabels:{q:'Alpha Strike',pSpell:'Attacks',eSpell:'Wuju Style'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'yiAttacks',label:'Basic attacks after Alpha Strike',values:[2,3,4,5,6,8],default:4}],
  notes:'Alpha Strike when you are the only target (all four strikes: ×1.75, 60% AD) and basic attacks with Wuju Style true damage (20–40 + 35% bonus AD each) are modeled. Double Strike, crits and Highlander’s untargetability are excluded. (This is the enemy Master Yi; yours is the default player champion.)',
  events:(s)=>{const n=Math.max(1,Math.min(8,Number(opt(s,'yiAttacks',4))||4));const ev=[hit('Q','q',.30,'Alpha Strike (all strikes on you)','physical',(hp,maxHp,ctx)=>1.75*(pick(L(20,100),s.qRank)+.60*TAD(ctx)))];
   for(let i=0;i<n;i++){ev.push(hit('P'+(i+1),'pSpell',1.0+.45*i,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{ability:false,basicAttack:true}));
    ev.push(hit('E'+(i+1),'eSpell',1.0+.45*i,'Wuju Style true damage','true',(hp,maxHp,ctx)=>pick(L(20,40),s.eSpellRank)+.35*BAD(ctx),{ability:false}));}return ev;}},
 briar:{id:'briar',name:'Briar',portrait:'Briar',monogram:'BR',scales:['bonusAd'],defaultBonusAd:100,
  slots:['q','w','eSpell','r'],spellKeys:{q:'Q',w:'W',eSpell:'E',r:'R'},spellNames:{Q:'Head Rush',W:'Blood Frenzy / Snack Attack',E:'Chilling Scream',R:'Certain Death'},slotLabels:{q:'Head Rush',w:'Frenzy',eSpell:'Chilling Scream',r:'Certain Death'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'briarFrenzy',label:'Frenzy attacks before Snack Attack',values:[2,3,4,5,6],default:4},{key:'briarScream',label:'Chilling Scream charge',values:['full','none'],labels:['Fully charged','Not charged'],default:'full'}],
  notes:'Certain Death (base damage), Head Rush, Blood Frenzy attacks (60–100% AD each), Snack Attack (5–65 + 5% AD + 9% (+2.5% per 100 bonus AD) of your missing HP) and Chilling Scream (fully charged: 200–600 + 300% bonus AD) are modeled. AP ratios are not counted.',
  events:(s)=>{const n=Math.max(1,Math.min(6,Number(opt(s,'briarFrenzy',4))||4));const full=opt(s,'briarScream','full')!=='none';const ev=[
   hit('R','r',.20,'Certain Death','magic',()=>pick(L3(150,350),s.rRank)),
   hit('Q','q',.60,'Head Rush','physical',(hp,maxHp,ctx)=>pick(L(60,160),s.qRank)+.60*BAD(ctx))];
   for(let i=0;i<n;i++)ev.push(hit('W'+(i+1),'w',.9+.35*i,'Blood Frenzy attack','physical',(hp,maxHp,ctx)=>pick(L(.60,1.0),s.wRank)*TAD(ctx),{ability:false,basicAttack:true}));
   ev.push(hit('W_SNACK','w',.9+.35*n,'Snack Attack','physical',(hp,maxHp,ctx)=>pick(L(5,65),s.wRank)+.05*TAD(ctx)+(.09+.025*BAD(ctx)/100)*Math.max(0,maxHp-Math.max(0,hp))),
    hit('E','eSpell',1.4+.35*n,'Chilling Scream'+(full?' (full charge)':''),'magic',(hp,maxHp,ctx)=>full?pick(L(200,600),s.eSpellRank)+3*BAD(ctx):.025*(pick(L(80,220),s.eSpellRank)+BAD(ctx))));return ev;}},
 belveth:{id:'belveth',name:"Bel'Veth",portrait:'Belveth',monogram:'BV',scales:['bonusAd'],defaultBonusAd:80,
  slots:['q','w','eSpell'],spellKeys:{q:'Q',w:'W',eSpell:'E'},spellNames:{Q:'Void Surge',W:'Above and Below',E:'Royal Maelstrom'},slotLabels:{q:'Void Surge',w:'Above and Below',eSpell:'Royal Maelstrom'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'belvethQ',label:'Void Surge dashes through you',values:[1,2],default:2}],
  notes:'Void Surge dashes (12–20 + 105% AD), Above and Below (base damage; AP ratio not counted) and six Royal Maelstrom slashes (10–18 + 12% AD, +1% per 1% of your missing HP) are modeled. Her basic attacks, Endless Banquet true damage and True Form are excluded.',
  events:(s)=>{const nq=Number(opt(s,'belvethQ',2))||1;const ev=[];for(let i=0;i<nq;i++)ev.push(hit(i?'Q2':'Q','q',.20+.5*i,'Void Surge','physical',(hp,maxHp,ctx)=>pick(L(12,20),s.qRank)+1.05*TAD(ctx)));
   ev.push(hit('W','w',1.30,'Above and Below','magic',()=>pick(L(80,320),s.wRank)));
   for(let i=0;i<6;i++)ev.push(hit('E'+(i+1),'eSpell',1.6+.25*i,'Royal Maelstrom slash','physical',(hp,maxHp,ctx)=>(pick(L(10,18),s.eSpellRank)+.12*TAD(ctx))*(1+MISS(hp,maxHp))));return ev;}},
 nocturne:{id:'nocturne',name:'Nocturne',portrait:'Nocturne',monogram:'NO',scales:['bonusAd'],defaultBonusAd:110,
  slots:['r','q','eSpell','pSpell'],spellKeys:{r:'R',q:'Q',eSpell:'E',pSpell:'P'},spellNames:{R:'Paranoia',Q:'Duskbringer',E:'Unspeakable Horror',P:'Basic attacks'},slotLabels:{r:'Paranoia',q:'Duskbringer',eSpell:'Horror',pSpell:'Attacks'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Paranoia, Duskbringer (and its 15–55 bonus AD for his attacks), Unspeakable Horror (base damage; AP ratio not counted) and two basic attacks are modeled. Umbra Blades is excluded.',
  events:(s)=>{const qad=R(s,'q')>0&&s.q?pick(L(15,55),s.qRank):0;return [
   hit('R','r',.20,'Paranoia','physical',(hp,maxHp,ctx)=>pick([150,275,400],s.rRank)+1.2*BAD(ctx)),
   hit('Q','q',.60,'Duskbringer','physical',(hp,maxHp,ctx)=>pick(L(65,225),s.qRank)+.85*BAD(ctx)),
   hit('E','eSpell',1.00,'Unspeakable Horror','magic',()=>pick(L(80,260),s.eSpellRank)),
   hit('P','pSpell',1.30,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx)+qad,{ability:false,basicAttack:true}),
   hit('P2','pSpell',1.80,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx)+qad,{ability:false,basicAttack:true})];}},
 xinzhao:{id:'xinzhao',name:'Xin Zhao',portrait:'XinZhao',monogram:'XZ',scales:['bonusAd'],defaultBonusAd:100,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Audacious Charge',Q:'Three Talon Strike',W:'Wind Becomes Lightning',R:'Crescent Guard'},slotLabels:{eSpell:'Charge',q:'Three Talon',w:'Wind/Lightning',r:'Crescent Guard'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Audacious Charge (base damage; AP ratio not counted), three Three Talon Strike attacks (each 15–75 + 45% bonus AD extra), Wind Becomes Lightning (slashes + thrust, 120% AD) and Crescent Guard (75–275 + 100% bonus AD + 15% of your current HP) are modeled.',
  events:(s)=>{const ev=[hit('E','eSpell',.10,'Audacious Charge','magic',()=>pick(L(50,150),s.eSpellRank))];
   for(let i=0;i<3;i++)ev.push(hit('Q'+(i+1),'q',.45+.4*i,'Three Talon Strike attack','physical',(hp,maxHp,ctx)=>TAD(ctx)+pick(L(15,75),s.qRank)+.45*BAD(ctx),{basicAttack:true}));
   ev.push(hit('W','w',1.75,'Wind Becomes Lightning','physical',(hp,maxHp,ctx)=>pick(L(80,260),s.wRank)+1.2*TAD(ctx)),
    hit('R','r',2.10,'Crescent Guard','physical',(hp,maxHp,ctx)=>pick(L3(75,275),s.rRank)+BAD(ctx)+.15*Math.max(0,hp)));return ev;}},
 jarvaniv:{id:'jarvaniv',name:'Jarvan IV',portrait:'JarvanIV',monogram:'J4',scales:['bonusAd'],defaultBonusAd:100,
  slots:['eSpell','q','r'],spellKeys:{eSpell:'E',q:'Q',r:'R'},spellNames:{E:'Demacian Standard',Q:'Dragon Strike',R:'Cataclysm'},slotLabels:{eSpell:'Standard',q:'Dragon Strike',r:'Cataclysm'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Demacian Standard (base damage; AP ratio not counted), Dragon Strike (145% bonus AD; its 10–26% armor reduction applies to later hits), Cataclysm and one basic attack are modeled. Martial Cadence is excluded.',
  events:(s)=>{const q=hit('Q','q',.35,'Dragon Strike','physical',(hp,maxHp,ctx)=>pick(L(90,250),s.qRank)+1.45*BAD(ctx));if(R(s,'q')>0)q.appliesArmorReduction=pick(L(.10,.26),s.qRank);return [
   hit('E','eSpell',.10,'Demacian Standard','magic',()=>pick(L(80,240),s.eSpellRank)),q,
   hit('R','r',.90,'Cataclysm','physical',(hp,maxHp,ctx)=>pick(L3(200,450),s.rRank)+1.8*BAD(ctx)),
   hit('AA','q',1.40,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{ability:false,basicAttack:true})];}},
 wukong:{id:'wukong',name:'Wukong',portrait:'MonkeyKing',monogram:'WU',scales:['bonusAd'],defaultBonusAd:100,
  slots:['eSpell','q','r'],spellKeys:{eSpell:'E',q:'Q',r:'R'},spellNames:{E:'Nimbus Strike',Q:'Crushing Blow',R:'Cyclone'},slotLabels:{eSpell:'Nimbus Strike',q:'Crushing Blow',r:'Cyclone'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'wukongR',label:'Cyclone casts',values:[1,2],default:2}],
  notes:'Nimbus Strike (base damage; AP ratio not counted), the Crushing Blow attack (its 10–30% armor reduction applies to later hits) and Cyclone (each cast 8/12/16% of your max HP + 275% AD) are modeled.',
  events:(s)=>{const n=Number(opt(s,'wukongR',2))||1;const q=hit('Q','q',.40,'Crushing Blow','physical',(hp,maxHp,ctx)=>TAD(ctx)+pick(L(20,120),s.qRank)+.50*BAD(ctx),{basicAttack:true});if(R(s,'q')>0)q.appliesArmorReduction=pick(L(.10,.30),s.qRank);
   const ev=[hit('E','eSpell',.10,'Nimbus Strike','magic',()=>pick(L(80,240),s.eSpellRank)),q];
   for(let i=0;i<n;i++)ev.push(hit(i?'R2':'R','r',.9+2*i,'Cyclone','physical',(hp,maxHp,ctx)=>pick([.08,.12,.16],s.rRank)*maxHp+2.75*TAD(ctx)));return ev;}},
 olaf:{id:'olaf',name:'Olaf',portrait:'Olaf',monogram:'OL',scales:['bonusAd'],defaultBonusAd:100,
  slots:['q','eSpell','pSpell','r'],spellKeys:{q:'Q',eSpell:'E',pSpell:'P',r:'R'},spellNames:{Q:'Undertow',E:'Reckless Swing',P:'Basic attacks',R:'Ragnarok (+AD)'},slotLabels:{q:'Undertow',eSpell:'Reckless Swing',pSpell:'Attacks',r:'Ragnarok'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Undertow, two Reckless Swings (true damage, 70–250 + 50% AD), two basic attacks and Ragnarok’s bonus AD (10–30 + 25% AD) are modeled.',
  events:(s)=>{const rb=ctx=>s.r&&R(s,'r')>0?pick(L3(10,30),s.rRank)+.25*TAD(ctx):0;const ad=ctx=>TAD(ctx)+rb(ctx);return [
   hit('Q','q',.20,'Undertow','physical',(hp,maxHp,ctx)=>pick(L(70,270),s.qRank)+BAD(ctx)+rb(ctx)),
   hit('P','pSpell',.60,'Basic attack','physical',(hp,maxHp,ctx)=>ad(ctx),{ability:false,basicAttack:true}),
   hit('E','eSpell',1.00,'Reckless Swing','true',(hp,maxHp,ctx)=>pick(L(70,250),s.eSpellRank)+.5*ad(ctx)),
   hit('P2','pSpell',1.50,'Basic attack','physical',(hp,maxHp,ctx)=>ad(ctx),{ability:false,basicAttack:true}),
   hit('E2','eSpell',2.00,'Reckless Swing','true',(hp,maxHp,ctx)=>pick(L(70,250),s.eSpellRank)+.5*ad(ctx))];}},
 trundle:{id:'trundle',name:'Trundle',portrait:'Trundle',monogram:'TD',scales:['bonusAd'],defaultBonusAd:80,
  slots:['r','q','pSpell'],spellKeys:{r:'R',q:'Q',pSpell:'P'},spellNames:{R:'Subjugate',Q:'Chomp',P:'Basic attacks'},slotLabels:{r:'Subjugate',q:'Chomp',pSpell:'Attacks'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'Subjugate (20/25/30% (+2% per 100 AP) of your max HP), the Chomp attack (10–90 + 15–55% AD) and two basic attacks with Chomp’s 20–40 bonus AD are modeled. Subjugate’s resistance steal and Chomp’s AD reduction are excluded.',
  events:(s)=>{const qad=R(s,'q')>0&&s.q?pick(L(20,40),s.qRank):0;return [
   hit('R','r',.20,'Subjugate','magic',(hp,maxHp,ctx)=>(pick([.20,.25,.30],s.rRank)+.02*APC(ctx)/100)*maxHp),
   hit('Q','q',.60,'Chomp','physical',(hp,maxHp,ctx)=>TAD(ctx)+pick(L(10,90),s.qRank)+pick(L(.15,.55),s.qRank)*TAD(ctx),{basicAttack:true}),
   hit('P','pSpell',1.10,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx)+qad,{ability:false,basicAttack:true}),
   hit('P2','pSpell',1.60,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx)+qad,{ability:false,basicAttack:true})];}},
 /* ---------------- v2.1 batch 5 (mages) ---------------- */
 anivia:{id:'anivia',name:'Anivia',portrait:'Anivia',monogram:'AN',scales:['ap'],defaultAp:400,
  slots:['q','eSpell','r'],spellKeys:{q:'Q',eSpell:'E',r:'R'},spellNames:{Q:'Flash Frost',E:'Frostbite',R:'Glacial Storm'},slotLabels:{q:'Flash Frost',eSpell:'Frostbite',r:'Glacial Storm'},
  skillOrder:'QEWEEREQEQRQQWWRWW',
  options:[{key:'aniviaTicks',label:'Glacial Storm ticks on you (empowered)',values:[0,2,4,6,8],default:4}],
  notes:'Flash Frost (pass + detonation), Frostbite doubled on a chilled target, and empowered Glacial Storm ticks (3× 15–30 + 6.25% AP each) are modeled. Rebirth is on her side.',
  events:(s)=>{const t=Number(opt(s,'aniviaTicks',4))||0;const ev=[
   hit('Q','q',.40,'Flash Frost — pass','magic',(hp,maxHp,ctx)=>pick(L(50,130),s.qRank)+.25*APC(ctx)),
   hit('Q2','q',.80,'Flash Frost — detonation','magic',(hp,maxHp,ctx)=>pick(L(60,200),s.qRank)+.45*APC(ctx)),
   hit('E','eSpell',1.20,'Frostbite (chilled ×2)','magic',(hp,maxHp,ctx)=>2*(pick(L(55,155),s.eSpellRank)+.55*APC(ctx)))];
   if(t>0)ev.push(hit('R','r',2.20,'Glacial Storm — '+t+' empowered ticks','magic',(hp,maxHp,ctx)=>t*3*(pick(L3(15,30),s.rRank)+.0625*APC(ctx))));return ev;}},
 aurelionsol:{id:'aurelionsol',name:'Aurelion Sol',portrait:'AurelionSol',monogram:'AS',scales:['ap'],defaultAp:400,
  slots:['r','eSpell','q'],spellKeys:{r:'R',eSpell:'E',q:'Q'},spellNames:{R:'Falling Star',E:'Singularity',Q:'Breath of Light'},slotLabels:{r:'Falling Star',eSpell:'Singularity',q:'Breath of Light'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'asolBreath',label:'Seconds of Breath of Light on you',values:[1,2,3],default:2}],
  notes:'Falling Star, a full Singularity (50–170 + 60–80% AP) and Breath of Light per second (45–105 + 55% AP) are modeled. Stardust bonuses and the Singularity execute are excluded, so his late-game damage is higher.',
  events:(s)=>{const sec=Number(opt(s,'asolBreath',2))||1;return [
   hit('R','r',.30,'Falling Star','magic',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+.75*APC(ctx)),
   hit('E','eSpell',.80,'Singularity (full)','magic',(hp,maxHp,ctx)=>pick(L(50,170),s.eSpellRank)+pick(L(.60,.80),s.eSpellRank)*APC(ctx)),
   hit('Q','q',1.00+sec,'Breath of Light — '+sec+' s','magic',(hp,maxHp,ctx)=>sec*(pick(L(45,105),s.qRank)+.55*APC(ctx)))];}},
 aurora:{id:'aurora',name:'Aurora',portrait:'Aurora',monogram:'AU',scales:['ap'],defaultAp:400,
  slots:['eSpell','q','r'],spellKeys:{eSpell:'E',q:'Q',r:'R'},spellNames:{E:'The Weirding',Q:'Twofold Hex',R:'Between Worlds'},slotLabels:{eSpell:'The Weirding',q:'Twofold Hex',r:'Between Worlds'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'The Weirding, both parts of Twofold Hex (the recast up to ×1.5 by your missing HP; estimate: linear) and Between Worlds are modeled. Spirit Abjuration is excluded.',
  events:(s)=>[
   hit('E','eSpell',.20,'The Weirding','magic',(hp,maxHp,ctx)=>pick(L(80,240),s.eSpellRank)+.70*APC(ctx)),
   hit('Q','q',.50,'Twofold Hex','magic',(hp,maxHp,ctx)=>pick(L(45,145),s.qRank)+.40*APC(ctx)),
   hit('R','r',1.00,'Between Worlds','magic',(hp,maxHp,ctx)=>pick(L3(175,375),s.rRank)+.70*APC(ctx)),
   hit('Q2','q',1.60,'Twofold Hex — recast','magic',(hp,maxHp,ctx)=>(pick(L(45,145),s.qRank)+.40*APC(ctx))*(1+.5*MISS(hp,maxHp)),{approx:true})]},
 azir:{id:'azir',name:'Azir',portrait:'Azir',monogram:'AZ',scales:['ap'],defaultAp:400,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Shifting Sands',Q:'Conquering Sands',W:'Arise! (soldier attacks)',R:"Emperor's Divide"},slotLabels:{eSpell:'Shifting Sands',q:'Conquering Sands',w:'Soldier attacks',r:"Emperor's Divide"},
  skillOrder:'WQEQQRQWQWRWWEEREE',
  options:[{key:'azirAttacks',label:'Sand Soldier attacks on you',values:[1,2,3,4,6],default:3}],
  notes:'Shifting Sands, Conquering Sands, Emperor’s Divide and Sand Soldier attacks (50–110 + 35–65% AP, +8 per level from level 10) are modeled.',
  events:(s)=>{const n=Number(opt(s,'azirAttacks',3))||1;const ev=[
   hit('E','eSpell',.20,'Shifting Sands','magic',(hp,maxHp,ctx)=>pick(L(70,230),s.eSpellRank)+.60*APC(ctx)),
   hit('Q','q',.50,'Conquering Sands','magic',(hp,maxHp,ctx)=>pick(L(75,155),s.qRank)+pick(L(.35,.55),s.qRank)*APC(ctx)),
   hit('R','r',.90,"Emperor's Divide",'magic',(hp,maxHp,ctx)=>pick(L3(200,600),s.rRank)+.75*APC(ctx))];
   for(let i=0;i<n;i++)ev.push(hit('W'+(i+1),'w',1.3+.6*i,'Sand Soldier attack','magic',(hp,maxHp,ctx)=>Math.max(0,8*(LVL(ctx)-9))+pick(L(50,110),s.wRank)+pick(L(.35,.65),s.wRank)*APC(ctx),{ability:false}));return ev;}},
 hwei:{id:'hwei',name:'Hwei',portrait:'Hwei',monogram:'HW',scales:['ap'],defaultAp:400,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Grim Visage',Q:'Devastating Fire',W:'Severing Bolt',R:'Spiraling Despair'},slotLabels:{eSpell:'Grim Visage',q:'Devastating Fire',w:'Severing Bolt',r:'Spiraling Despair'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Grim Visage, Devastating Fire (+3–7% of your max HP), Severing Bolt (up to +200–350% by your missing HP; estimate: linear, uses Q ranks) and Spiraling Despair with its ticks are modeled. The Severing Bolt slot uses his Q ranks.',
  events:(s)=>[
   hit('E','eSpell',.20,'Grim Visage','magic',(hp,maxHp,ctx)=>pick(L(70,230),s.eSpellRank)+.65*APC(ctx)),
   hit('Q','q',.60,'Devastating Fire','magic',(hp,maxHp,ctx)=>pick(L(50,170),s.qRank)+.80*APC(ctx)+pick(L(.03,.07),s.qRank)*maxHp),
   hit('R','r',1.00,'Spiraling Despair','magic',(hp,maxHp,ctx)=>pick(L3(200,450),s.rRank)+.80*APC(ctx)+3*(pick(L3(10,30),s.rRank)+.05*APC(ctx))),
   hit('W','w',1.50,'Severing Bolt','magic',(hp,maxHp,ctx)=>(pick(L(60,160),s.qRank)+.30*APC(ctx))*(1+pick(L(2.0,3.5),s.qRank)*MISS(hp,maxHp)),{approx:true})]},
 karthus:{id:'karthus',name:'Karthus',portrait:'Karthus',monogram:'KT',scales:['ap'],defaultAp:400,
  slots:['q','eSpell','r'],spellKeys:{q:'Q',eSpell:'E',r:'R'},spellNames:{Q:'Lay Waste',E:'Defile',R:'Requiem'},slotLabels:{q:'Lay Waste',eSpell:'Defile',r:'Requiem'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'karthusQ',label:'Isolated Lay Wastes on you',values:[1,2,3,4],default:3},{key:'karthusDefile',label:'Seconds in Defile',values:[0,1,2,3],default:2}],
  notes:'Isolated Lay Wastes (×2: 80–232 + 70% AP), Defile per second and Requiem (after its 3 s channel) are modeled.',
  events:(s)=>{const n=Number(opt(s,'karthusQ',3))||1;const d=Number(opt(s,'karthusDefile',2))||0;const ev=[];
   for(let i=0;i<n;i++)ev.push(hit('Q'+(i+1),'q',.4+.55*i,'Lay Waste (isolated)','magic',(hp,maxHp,ctx)=>2*(pick(L(40,116),s.qRank)+.35*APC(ctx))));
   if(d>0)ev.push(hit('E','eSpell',.4+.55*n,'Defile — '+d+' s','magic',(hp,maxHp,ctx)=>d*(pick(L(30,110),s.eSpellRank)+.20*APC(ctx))));
   ev.push(hit('R','r',3.20,'Requiem','magic',(hp,maxHp,ctx)=>pick(L3(200,500),s.rRank)+.70*APC(ctx)));return ev;}},
 kennen:{id:'kennen',name:'Kennen',portrait:'Kennen',monogram:'KN',scales:['ap'],defaultAp:350,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Lightning Rush',Q:'Thundering Shuriken',W:'Electrical Surge',R:'Slicing Maelstrom'},slotLabels:{eSpell:'Lightning Rush',q:'Shuriken',w:'Electrical Surge',r:'Maelstrom'},
  skillOrder:'QEWQQRQWQWRWWEEREE',
  options:[{key:'kennenBolts',label:'Slicing Maelstrom bolts on you',values:[3,5,7.5],labels:['3','5','7.5 (all)'],default:5}],
  notes:'Lightning Rush, Thundering Shuriken, Electrical Surge and Slicing Maelstrom bolts (50/85/120 + 25% AP each) are modeled. Mark of the Storm stun damage is excluded.',
  events:(s)=>{const b=Number(opt(s,'kennenBolts',5))||3;return [
   hit('E','eSpell',.20,'Lightning Rush','magic',(hp,maxHp,ctx)=>pick(L(80,240),s.eSpellRank)+.80*APC(ctx)),
   hit('Q','q',.50,'Thundering Shuriken','magic',(hp,maxHp,ctx)=>pick(L(75,275),s.qRank)+.75*APC(ctx)),
   hit('R','r',.90,'Slicing Maelstrom — '+b+' bolts','magic',(hp,maxHp,ctx)=>b*(pick(L3(50,120),s.rRank)+.25*APC(ctx))),
   hit('W','w',1.40,'Electrical Surge','magic',(hp,maxHp,ctx)=>pick(L(70,170),s.wRank)+.80*APC(ctx))];}},
 mel:{id:'mel',name:'Mel',portrait:'Mel',monogram:'ME',scales:['ap'],defaultAp:400,
  slots:['eSpell','r'],spellKeys:{eSpell:'E',r:'R'},spellNames:{E:'Solar Snare',R:'Golden Eclipse'},slotLabels:{eSpell:'Solar Snare',r:'Golden Eclipse'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'melStacks',label:'Overwhelm stacks on you',values:[0,5,10,20,30],default:10}],
  notes:'Solar Snare’s orb and Golden Eclipse (125–275 + 30% AP, plus 4–10 (+4% AP) per Overwhelm stack) are modeled. Radiant Barrage’s per-bolt scaling could not be verified from the wiki data and is excluded, so her real burst is higher.',
  events:(s)=>{const st=Number(opt(s,'melStacks',10))||0;return [
   hit('E','eSpell',.30,'Solar Snare','magic',(hp,maxHp,ctx)=>pick(L(60,240),s.eSpellRank)+.70*APC(ctx)),
   hit('R','r',1.20,'Golden Eclipse ('+st+' stacks)','magic',(hp,maxHp,ctx)=>pick(L3(125,275),s.rRank)+.30*APC(ctx)+st*(pick(L3(4,10),s.rRank)+.04*APC(ctx)))];}},
 neeko:{id:'neeko',name:'Neeko',portrait:'Neeko',monogram:'NE',scales:['ap'],defaultAp:400,
  slots:['eSpell','r','q'],spellKeys:{eSpell:'E',r:'R',q:'Q'},spellNames:{E:'Tangle-Barbs',R:'Pop Blossom',Q:'Blooming Burst'},slotLabels:{eSpell:'Tangle-Barbs',r:'Pop Blossom',q:'Blooming Burst'},
  skillOrder:'QEQWQRQEQEREEWWRWW',
  notes:'Tangle-Barbs, Pop Blossom and Blooming Burst with both extra blooms are modeled. Shapesplitter’s empowered attack is excluded.',
  events:(s)=>[
   hit('E','eSpell',.20,'Tangle-Barbs','magic',(hp,maxHp,ctx)=>pick(L(80,220),s.eSpellRank)+.65*APC(ctx)),
   hit('R','r',1.50,'Pop Blossom','magic',(hp,maxHp,ctx)=>pick(L3(150,550),s.rRank)+1.2*APC(ctx)),
   hit('Q','q',1.80,'Blooming Burst (3 blooms)','magic',(hp,maxHp,ctx)=>pick(L(60,260),s.qRank)+.60*APC(ctx)+2*(pick(L(35,135),s.qRank)+.25*APC(ctx)))]},
 swain:{id:'swain',name:'Swain',portrait:'Swain',monogram:'SW',scales:['ap'],defaultAp:300,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Nevermove',Q:"Death's Hand",W:'Vision of Empire',R:'Demonflare'},slotLabels:{eSpell:'Nevermove',q:"Death's Hand",w:'Vision of Empire',r:'Demonflare'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Nevermove, Death’s Hand (all bolts on you: ×2), Vision of Empire and Demonflare are modeled. Demonic Ascension drain ticks are excluded.',
  events:(s)=>[
   hit('E','eSpell',.30,'Nevermove','magic',(hp,maxHp,ctx)=>pick(L(90,250),s.eSpellRank)+.70*APC(ctx)),
   hit('Q','q',.70,"Death's Hand (all bolts)",'magic',(hp,maxHp,ctx)=>2*(pick(L(60,180),s.qRank)+.45*APC(ctx))),
   hit('W','w',1.50,'Vision of Empire','magic',(hp,maxHp,ctx)=>pick(L(70,250),s.wRank)+.60*APC(ctx)),
   hit('R','r',2.50,'Demonflare','magic',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+.40*APC(ctx))]},
 taliyah:{id:'taliyah',name:'Taliyah',portrait:'Taliyah',monogram:'TA',scales:['ap'],defaultAp:400,
  slots:['eSpell','q'],spellKeys:{eSpell:'E',q:'Q'},spellNames:{E:'Unraveled Earth',Q:'Threaded Volley'},slotLabels:{eSpell:'Unraveled Earth',q:'Threaded Volley'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Unraveled Earth with all four stone detonations (damage 100/75/50/25%) and a full Threaded Volley on one target (×2.6) are modeled. Seismic Shove has no verified damage value here and is excluded.',
  events:(s)=>[
   hit('E','eSpell',.30,'Unraveled Earth','magic',(hp,maxHp,ctx)=>pick(L(70,250),s.eSpellRank)+.70*APC(ctx)),
   hit('E2','eSpell',.90,'Stone detonations (4)','magic',(hp,maxHp,ctx)=>2.5*pick(L(30,90),s.eSpellRank)+.75*APC(ctx)),
   hit('Q','q',1.40,'Threaded Volley (all rocks)','magic',(hp,maxHp,ctx)=>2.6*pick(L(55,125),s.qRank)+1.30*APC(ctx))]},
 velkoz:{id:'velkoz',name:"Vel'Koz",portrait:'Velkoz',monogram:'VK',scales:['ap'],defaultAp:400,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Tectonic Disruption',Q:'Plasma Fission',W:'Void Rift',R:'Life Form Disintegration Ray'},slotLabels:{eSpell:'Tectonic',q:'Plasma Fission',w:'Void Rift',r:'Disintegration Ray'},
  skillOrder:'QWEWWRWQWQRQQEEREE',
  notes:'Tectonic Disruption, Plasma Fission, both Void Rift hits, the Organic Deconstruction true-damage proc (35–205 by level + 65% AP) and the full Disintegration Ray (450–950 + 125% AP) are modeled.',
  events:(s)=>[
   hit('E','eSpell',.20,'Tectonic Disruption','magic',(hp,maxHp,ctx)=>pick(L(70,190),s.eSpellRank)+.30*APC(ctx)),
   hit('Q','q',.60,'Plasma Fission','magic',(hp,maxHp,ctx)=>pick(L(80,240),s.qRank)+.90*APC(ctx)),
   hit('W','w',1.00,'Void Rift (both hits)','magic',(hp,maxHp,ctx)=>pick(L(75,275),s.wRank)+.45*APC(ctx)),
   hit('P','w',1.01,'Organic Deconstruction (3 stacks)','true',(hp,maxHp,ctx)=>byLevel(35,205,LVL(ctx))+.65*APC(ctx),{ability:false,approx:true}),
   hit('R','r',3.20,'Disintegration Ray (full)','magic',(hp,maxHp,ctx)=>pick(L3(450,950),s.rRank)+1.25*APC(ctx))]},
 vladimir:{id:'vladimir',name:'Vladimir',portrait:'Vladimir',monogram:'VL',scales:['ap'],defaultAp:400,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Tides of Blood',Q:'Transfusion',W:'Sanguine Pool',R:'Hemoplague'},slotLabels:{eSpell:'Tides of Blood',q:'Transfusion',w:'Sanguine Pool',r:'Hemoplague'},
  skillOrder:'QEQWQRQEQEREEWWRWW',
  notes:'Tides of Blood (fully charged: 60–180 + 6% of his max HP + 80% AP), an empowered Transfusion (×1.85, 111% AP), Hemoplague and Sanguine Pool (4 ticks, 3.75% bonus HP each) are modeled. His HP = patch base HP at his level + 160% AP from Crimson Pact (item HP not counted). Hemoplague’s 10% damage amplification is excluded.',
  events:(s)=>{const bonus=ctx=>1.6*APC(ctx);return [
   hit('E','eSpell',.80,'Tides of Blood (full charge)','magic',(hp,maxHp,ctx)=>pick(L(60,180),s.eSpellRank)+.06*(ownStat('Vladimir','hp',ctx)+bonus(ctx))+.80*APC(ctx)),
   hit('R','r',1.00,'Hemoplague','magic',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+.70*APC(ctx)),
   hit('Q','q',1.30,'Transfusion (empowered)','magic',(hp,maxHp,ctx)=>1.85*pick(L(80,160),s.qRank)+1.11*APC(ctx)),
   hit('W','w',2.30,'Sanguine Pool (4 ticks)','magic',(hp,maxHp,ctx)=>4*(pick(L(20,75),s.wRank)+.0375*bonus(ctx)))];}},
 ziggs:{id:'ziggs',name:'Ziggs',portrait:'Ziggs',monogram:'ZG',scales:['ap'],defaultAp:400,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Hexplosive Minefield',Q:'Bouncing Bomb',W:'Satchel Charge',R:'Mega Inferno Bomb'},slotLabels:{eSpell:'Minefield',q:'Bouncing Bomb',w:'Satchel Charge',r:'Mega Inferno'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'ziggsMines',label:'Mines you step on',values:[1,2,3,5],default:2}],
  notes:'Hexplosive Minefield (first mine full, later mines 40%), Bouncing Bomb, Satchel Charge and Mega Inferno Bomb (epicenter) are modeled. Short Fuse is excluded.',
  events:(s)=>{const m=Number(opt(s,'ziggsMines',2))||1;return [
   hit('E','eSpell',.30,'Minefield — '+m+' mines','magic',(hp,maxHp,ctx)=>(1+.4*(m-1))*(pick(L(30,190),s.eSpellRank)+pick(L(.25,.45),s.eSpellRank)*APC(ctx))),
   hit('Q','q',.80,'Bouncing Bomb','magic',(hp,maxHp,ctx)=>pick(L(80,280),s.qRank)+pick(L(.60,.80),s.qRank)*APC(ctx)),
   hit('W','w',1.20,'Satchel Charge','magic',(hp,maxHp,ctx)=>pick(L(70,250),s.wRank)+.50*APC(ctx)),
   hit('R','r',2.00,'Mega Inferno Bomb (epicenter)','magic',(hp,maxHp,ctx)=>pick(L3(300,700),s.rRank)+APC(ctx))];}},
 zyra:{id:'zyra',name:'Zyra',portrait:'Zyra',monogram:'ZY',scales:['ap'],defaultAp:350,
  slots:['eSpell','q','r'],spellKeys:{eSpell:'E',q:'Q',r:'R'},options:[{key:'zyraPlants',label:'Plants attacking you',values:[0,1,2,3],default:1,hint:'Q or E on a seed grows a plant. Plants after the first deal 50% damage.'},{key:'zyraSec',label:'Seconds plants attack',values:[2,3,4,6],default:3}],spellNames:{E:'Grasping Roots',Q:'Deadly Spines',R:'Stranglethorns'},slotLabels:{eSpell:'Grasping Roots',q:'Deadly Spines',r:'Stranglethorns'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Grasping Roots, Deadly Spines and Stranglethorns are modeled. Plant attacks are added for the plants and seconds you choose (15–75 by level + 20% AP each, 0.8 attacks a second; plants after the first deal 50%). The flurry from Stranglethorns hitting plants is not counted.',
  events:(s)=>[
   hit('E','eSpell',.30,'Grasping Roots','magic',(hp,maxHp,ctx)=>pick(L(60,200),s.eSpellRank)+.60*APC(ctx)),
   hit('Q','q',.90,'Deadly Spines','magic',(hp,maxHp,ctx)=>pick(L(60,220),s.qRank)+.65*APC(ctx)),
   hit('R','r',1.60,'Stranglethorns','magic',(hp,maxHp,ctx)=>pick(L3(200,400),s.rRank)+.70*APC(ctx)),
   ...(()=>{const n=Number(opt(s,'zyraPlants',1))||0,sec=Number(opt(s,'zyraSec',3))||3,a=Math.floor(sec*.8);return n>0&&a>0?[hit('PL','q',1.0+sec/2,'Plant attacks ('+n+' × '+sec+' s)','magic',(hp,maxHp,ctx)=>a*(byLevel(15,75,LVL(ctx))+.20*APC(ctx))*(1+.5*(n-1)),{ability:false,approx:true})]:[];})()]},
 lillia:{id:'lillia',name:'Lillia',portrait:'Lillia',monogram:'LI',scales:['ap'],defaultAp:350,
  slots:['eSpell','q','w','r','pSpell'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R',pSpell:'P'},spellNames:{E:'Swirlseed',Q:'Blooming Blows',W:'Watch Out! Eep!',R:'Lilting Lullaby',P:'Dream Dust'},slotLabels:{eSpell:'Swirlseed',q:'Blooming Blows',w:'Watch Out! Eep!',r:'Lullaby',pSpell:'Dream Dust burn'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'lilliaQ',label:'Blooming Blows outer-edge hits',values:[1,2,3],default:2}],
  notes:'Swirlseed, Blooming Blows on the outer edge (magic + equal true damage), the centre of Watch Out! Eep! (×3) and Lilting Lullaby are modeled. Dream Dust (5% + 1.25% per 100 AP of your max HP over 3 seconds, refreshed by each hit) is counted once at the end.',
  events:(s)=>{const n=Number(opt(s,'lilliaQ',2))||1;const ev=[hit('E','eSpell',.20,'Swirlseed','magic',(hp,maxHp,ctx)=>pick(L(60,160),s.eSpellRank)+.50*APC(ctx))];
   for(let i=0;i<n;i++){ev.push(hit('Q'+(i+1),'q',.6+.6*i,'Blooming Blows (edge)','magic',(hp,maxHp,ctx)=>pick(L(35,75),s.qRank)+.35*APC(ctx)));ev.push(hit('Q'+(i+1)+'_TRUE','q',.6+.6*i,'Blooming Blows edge true damage','true',(hp,maxHp,ctx)=>pick(L(35,75),s.qRank)+.35*APC(ctx)));}
   ev.push(hit('W','w',.6+.6*n,'Watch Out! Eep! (centre)','magic',(hp,maxHp,ctx)=>3*pick(L(80,160),s.wRank)+1.05*APC(ctx)),
    hit('R','r',1.2+.6*n,'Lilting Lullaby','magic',(hp,maxHp,ctx)=>pick(L3(100,200),s.rRank)+.40*APC(ctx)),
    hit('P','pSpell',4.2+.6*n,'Dream Dust burn','magic',(hp,maxHp,ctx)=>(.05+.0125*APC(ctx)/100)*maxHp,{ability:false}));return ev;}},
 /* ---------------- v2.1 batch 6 (supports) ---------------- */
 thresh:{id:'thresh',name:'Thresh',portrait:'Thresh',monogram:'TH',scales:['ap'],defaultAp:100,
  slots:['q','eSpell','r'],spellKeys:{q:'Q',eSpell:'E',r:'R'},spellNames:{Q:'Death Sentence',E:'Flay',R:'The Box'},slotLabels:{q:'Death Sentence',eSpell:'Flay',r:'The Box'},
  skillOrder:'QEWEEREQEQRQQWWRWW',
  notes:'Death Sentence, Flay and The Box (one wall) are modeled. Damnation’s empowered attack is excluded.',
  events:(s)=>[
   hit('Q','q',.40,'Death Sentence','magic',(hp,maxHp,ctx)=>pick(L(100,300),s.qRank)+.90*APC(ctx)),
   hit('E','eSpell',1.20,'Flay','magic',(hp,maxHp,ctx)=>pick(L(65,245),s.eSpellRank)+.60*APC(ctx)),
   hit('R','r',1.80,'The Box','magic',(hp,maxHp,ctx)=>pick(L3(200,500),s.rRank)+APC(ctx))]},
 blitzcrank:{id:'blitzcrank',name:'Blitzcrank',portrait:'Blitzcrank',monogram:'BL',scales:['ap'],defaultAp:100,
  slots:['q','eSpell','r'],spellKeys:{q:'Q',eSpell:'E',r:'R'},spellNames:{Q:'Rocket Grab',E:'Power Fist',R:'Static Field'},slotLabels:{q:'Rocket Grab',eSpell:'Power Fist',r:'Static Field'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Rocket Grab, Power Fist (attack + 100% AD + 25% AP bonus) and the Static Field active are modeled. Static Field’s passive zaps are excluded.',
  events:(s)=>[
   hit('Q','q',.40,'Rocket Grab','magic',(hp,maxHp,ctx)=>pick(L(110,310),s.qRank)+1.2*APC(ctx)),
   hit('E','eSpell',.90,'Power Fist','physical',(hp,maxHp,ctx)=>2*BASEAD(ctx)+.25*APC(ctx),{basicAttack:true}),
   hit('R','r',1.30,'Static Field','magic',(hp,maxHp,ctx)=>pick(L3(275,525),s.rRank)+APC(ctx))]},
 nautilus:{id:'nautilus',name:'Nautilus',portrait:'Nautilus',monogram:'NA',scales:['ap'],defaultAp:100,
  slots:['q','pSpell','eSpell','r'],spellKeys:{q:'Q',pSpell:'P',eSpell:'E',r:'R'},spellNames:{Q:'Dredge Line',P:'Staggering Blow',E:'Riptide',R:'Depth Charge'},slotLabels:{q:'Dredge Line',pSpell:'Staggering Blow',eSpell:'Riptide',r:'Depth Charge'},
  skillOrder:'QEWEEREQEQRQQWWRWW',
  notes:'Dredge Line, a Staggering Blow attack (14–116 by level bonus physical), Riptide (one wave) and Depth Charge on its primary target (150–400 + 80% AP) are modeled. Titan’s Wrath on-hits are excluded.',
  events:(s)=>[
   hit('Q','q',.40,'Dredge Line','magic',(hp,maxHp,ctx)=>pick(L(85,245),s.qRank)+.90*APC(ctx)),
   hit('P','pSpell',.80,'Staggering Blow','physical',(hp,maxHp,ctx)=>BASEAD(ctx)+byLevel(14,116,LVL(ctx)),{ability:false,basicAttack:true,approx:true}),
   hit('E','eSpell',1.10,'Riptide','magic',(hp,maxHp,ctx)=>pick(L(55,195),s.eSpellRank)+.50*APC(ctx)),
   hit('R','r',1.80,'Depth Charge (primary target)','magic',(hp,maxHp,ctx)=>pick(L3(150,400),s.rRank)+.80*APC(ctx))]},
 leona:{id:'leona',name:'Leona',portrait:'Leona',monogram:'LE',scales:['ap'],defaultAp:100,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Zenith Blade',Q:'Shield of Daybreak',W:'Eclipse',R:'Solar Flare'},slotLabels:{eSpell:'Zenith Blade',q:'Shield of Daybreak',w:'Eclipse',r:'Solar Flare'},
  skillOrder:'QWEWWRWEWERQQQQREE',
  notes:'Zenith Blade, the Shield of Daybreak attack (10–110 + 30% AP bonus magic), Eclipse and Solar Flare are modeled. Sunlight procs need her allies’ damage and are excluded.',
  events:(s)=>[
   hit('E','eSpell',.30,'Zenith Blade','magic',(hp,maxHp,ctx)=>pick(L(50,210),s.eSpellRank)+.40*APC(ctx)),
   hit('Q','q',.70,'Shield of Daybreak','magic',(hp,maxHp,ctx)=>pick(L(10,110),s.qRank)+.30*APC(ctx)),
   hit('Q_AA','q',.70,'Basic attack','physical',(hp,maxHp,ctx)=>BASEAD(ctx),{ability:false,basicAttack:true}),
   hit('R','r',1.20,'Solar Flare','magic',(hp,maxHp,ctx)=>pick(L3(150,300),s.rRank)+.80*APC(ctx)),
   hit('W','w',2.80,'Eclipse','magic',(hp,maxHp,ctx)=>pick(L(55,175),s.wRank)+.40*APC(ctx))]},
 morgana:{id:'morgana',name:'Morgana',portrait:'Morgana',monogram:'MG',scales:['ap'],defaultAp:300,
  slots:['q','w','r'],spellKeys:{q:'Q',w:'W',r:'R'},spellNames:{Q:'Dark Binding',W:'Tormented Shadow',R:'Soul Shackles'},slotLabels:{q:'Dark Binding',w:'Tormented Shadow',r:'Soul Shackles'},
  skillOrder:'QWEWWRWQWQRQQEEREE',
  options:[{key:'morganaW',label:'Tormented Shadow ticks on you',values:[2,4,6,10],default:4},{key:'morganaR',label:'Soul Shackles completes?',values:['yes','no'],default:'yes'}],
  notes:'Dark Binding, Tormented Shadow ticks (9–35 + 10% AP, up to ×2 by your missing HP) and Soul Shackles (both hits if you stay tethered) are modeled.',
  events:(s)=>{const t=Number(opt(s,'morganaW',4))||2;const full=opt(s,'morganaR','yes')!=='no';const r=(hp,maxHp,ctx)=>pick(L3(200,350),s.rRank)+.80*APC(ctx);const ev=[
   hit('Q','q',.40,'Dark Binding','magic',(hp,maxHp,ctx)=>pick(L(80,300),s.qRank)+.90*APC(ctx)),
   hit('W','w',1.00,'Tormented Shadow — '+t+' ticks','magic',(hp,maxHp,ctx)=>t*(pick(L(9,35),s.wRank)+.10*APC(ctx))*(1+MISS(hp,maxHp))),
   hit('R','r',1.50,'Soul Shackles','magic',r)];
   if(full)ev.push(hit('R2','r',4.50,'Soul Shackles — second hit','magic',r));return ev;}},
 senna:{id:'senna',name:'Senna',portrait:'Senna',monogram:'SN',scales:['bonusAd'],defaultBonusAd:120,
  slots:['w','q','pSpell','r'],spellKeys:{w:'W',q:'Q',pSpell:'P',r:'R'},spellNames:{W:'Last Embrace',Q:'Piercing Darkness',P:'Relic Cannon attacks',R:'Dawning Shadow'},slotLabels:{w:'Last Embrace',q:'Piercing Darkness',pSpell:'Attacks',r:'Dawning Shadow'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'Last Embrace, Piercing Darkness, two Relic Cannon attacks (+20% AD) and Dawning Shadow are modeled. Enter her bonus AD including souls. AP ratios are not counted.',
  events:(s)=>[
   hit('W','w',.30,'Last Embrace','physical',(hp,maxHp,ctx)=>pick(L(70,230),s.wRank)+.90*BAD(ctx)),
   hit('Q','q',.80,'Piercing Darkness','physical',(hp,maxHp,ctx)=>pick(L(30,130),s.qRank)+.60*BAD(ctx)),
   hit('P','pSpell',1.30,'Relic Cannon attack','physical',(hp,maxHp,ctx)=>1.2*TAD(ctx),{ability:false,basicAttack:true}),
   hit('P2','pSpell',2.10,'Relic Cannon attack','physical',(hp,maxHp,ctx)=>1.2*TAD(ctx),{ability:false,basicAttack:true}),
   hit('R','r',2.60,'Dawning Shadow','physical',(hp,maxHp,ctx)=>pick(L3(250,550),s.rRank)+1.15*BAD(ctx))]},
 seraphine:{id:'seraphine',name:'Seraphine',portrait:'Seraphine',monogram:'SE',scales:['ap'],defaultAp:300,
  slots:['eSpell','q','r'],spellKeys:{eSpell:'E',q:'Q',r:'R'},spellNames:{E:'Beat Drop',Q:'High Note',R:'Encore'},slotLabels:{eSpell:'Beat Drop',q:'High Note',r:'Encore'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Beat Drop, High Note (+1% per 1% of your missing HP, up to +75%) and Encore are modeled. Echoed double casts and Notes are excluded.',
  events:(s)=>[
   hit('E','eSpell',.30,'Beat Drop','magic',(hp,maxHp,ctx)=>pick(L(70,190),s.eSpellRank)+.50*APC(ctx)),
   hit('R','r',.80,'Encore','magic',(hp,maxHp,ctx)=>pick(L3(150,250),s.rRank)+.40*APC(ctx)),
   hit('Q','q',1.30,'High Note','magic',(hp,maxHp,ctx)=>(pick(L(60,160),s.qRank)+.40*APC(ctx))*(1+Math.min(.75,MISS(hp,maxHp))))]},
 karma:{id:'karma',name:'Karma',portrait:'Karma',monogram:'KR',scales:['ap'],defaultAp:250,
  slots:['q','w'],spellKeys:{q:'Q',w:'W'},spellNames:{Q:'Inner Flame',W:'Focused Resolve'},slotLabels:{q:'Inner Flame',w:'Focused Resolve'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Inner Flame and both Focused Resolve hits are modeled. Mantra-empowered Soulflare’s extra damage depends on Mantra values that could not be verified and is excluded.',
  events:(s)=>[
   hit('Q','q',.40,'Inner Flame','magic',(hp,maxHp,ctx)=>pick(L(60,260),s.qRank)+.70*APC(ctx)),
   hit('W','w',.80,'Focused Resolve — tether','magic',(hp,maxHp,ctx)=>pick(L(40,140),s.wRank)+.45*APC(ctx)),
   hit('W2','w',2.80,'Focused Resolve — root','magic',(hp,maxHp,ctx)=>pick(L(40,140),s.wRank)+.45*APC(ctx))]},
 rakan:{id:'rakan',name:'Rakan',portrait:'Rakan',monogram:'RK',scales:['ap'],defaultAp:150,
  slots:['r','w','q'],spellKeys:{r:'R',w:'W',q:'Q'},spellNames:{R:'The Quickness',W:'Grand Entrance',Q:'Gleaming Quill'},slotLabels:{r:'The Quickness',w:'Grand Entrance',q:'Gleaming Quill'},
  skillOrder:'WEQWWRWEWERQQQQREE',
  notes:'The Quickness, Grand Entrance and Gleaming Quill are modeled.',
  events:(s)=>[
   hit('R','r',.10,'The Quickness','magic',(hp,maxHp,ctx)=>pick(L3(100,300),s.rRank)+.50*APC(ctx)),
   hit('W','w',.50,'Grand Entrance','magic',(hp,maxHp,ctx)=>pick(L(70,270),s.wRank)+.80*APC(ctx)),
   hit('Q','q',1.30,'Gleaming Quill','magic',(hp,maxHp,ctx)=>pick(L(70,250),s.qRank)+.70*APC(ctx))]},
 alistar:{id:'alistar',name:'Alistar',portrait:'Alistar',monogram:'AL',scales:['ap'],defaultAp:100,
  slots:['w','q','eSpell'],spellKeys:{w:'W',q:'Q',eSpell:'E'},spellNames:{W:'Headbutt',Q:'Pulverize',E:'Trample'},slotLabels:{w:'Headbutt',q:'Pulverize',eSpell:'Trample'},
  skillOrder:'QWEQQRQEQEREEWWRWW',
  notes:'Headbutt, Pulverize, a full Trample and its stun attack (20–275 by level, magic) are modeled.',
  events:(s)=>[
   hit('W','w',.20,'Headbutt','magic',(hp,maxHp,ctx)=>pick(L(55,275),s.wRank)+APC(ctx)),
   hit('Q','q',.60,'Pulverize','magic',(hp,maxHp,ctx)=>pick(L(60,220),s.qRank)+.80*APC(ctx)),
   hit('E','eSpell',2.00,'Trample (full)','magic',(hp,maxHp,ctx)=>pick(L(80,200),s.eSpellRank)+.70*APC(ctx)),
   hit('E2','eSpell',2.30,'Trample stun attack','magic',(hp,maxHp,ctx)=>byLevel(20,275,LVL(ctx)),{ability:false,approx:true})]},
 /* ---------------- v2.1 batch 7 (tanks and bruisers) ---------------- */
 chogath:{id:'chogath',name:"Cho'Gath",portrait:'Chogath',monogram:'CG',scales:['ap'],defaultAp:150,
  slots:['q','w','eSpell','r'],spellKeys:{q:'Q',w:'W',eSpell:'E',r:'R'},spellNames:{Q:'Rupture',W:'Feral Scream',E:'Vorpal Spikes',R:'Feast'},slotLabels:{q:'Rupture',w:'Feral Scream',eSpell:'Vorpal Spikes',r:'Feast'},
  skillOrder:'QEWEEREQEQRQQWWRWW',
  options:[{key:'chogathStacks',label:'Feast stacks',values:[0,3,6,10],default:3},{key:'chogathHp',label:"Cho'Gath bonus health",values:[0,500,1000,1500,2000,3000],default:1000}],
  notes:'Rupture, Feral Scream, three Vorpal Spikes attacks (2.5–3.9% (+0.5% per Feast stack) of your max HP) and Feast (true: 300/475/650 + 50% AP + 10% of his bonus health) are modeled.',
  events:(s)=>{const st=Number(opt(s,'chogathStacks',3))||0;const bhp=Number(opt(s,'chogathHp',1000))||0;const ev=[
   hit('Q','q',.60,'Rupture','magic',(hp,maxHp,ctx)=>pick(L(80,300),s.qRank)+APC(ctx)),
   hit('W','w',.90,'Feral Scream','magic',(hp,maxHp,ctx)=>pick(L(80,280),s.wRank)+.70*APC(ctx))];
   for(let i=0;i<3;i++)ev.push(hit('E'+(i+1),'eSpell',1.2+.5*i,'Vorpal Spikes attack','magic',(hp,maxHp,ctx)=>pick(L(30,110),s.eSpellRank)+.30*APC(ctx)+(pick(L(.025,.039),s.eSpellRank)+.005*st)*maxHp));
   ev.push(hit('R','r',2.60,'Feast','true',(hp,maxHp,ctx)=>pick([300,475,650],s.rRank)+.50*APC(ctx)+.10*bhp,{meditateEligible:false}));return ev;}},
 drmundo:{id:'drmundo',name:'Dr. Mundo',portrait:'DrMundo',monogram:'DM',scales:['bonusAd'],defaultBonusAd:40,
  slots:['q','eSpell','w'],spellKeys:{q:'Q',eSpell:'E',w:'W'},spellNames:{Q:'Infected Bonesaw',E:'Blunt Force Trauma',W:'Heart Zapper'},slotLabels:{q:'Bonesaw',eSpell:'Blunt Force',w:'Heart Zapper'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'mundoHp',label:'Dr. Mundo bonus health',values:[0,500,1000,1500,2000,3000],default:1000}],
  notes:'Infected Bonesaw (20–30% of your current HP, minimum 80–280), Blunt Force Trauma’s empowered attack (5–45 + 5% bonus HP; minimum, at full health) with its passive bonus AD (2–3.2% of his max HP), and the Heart Zapper burst (20–80 + 7% bonus HP) are modeled. His max HP = patch base HP + the bonus health you choose.',
  events:(s)=>{const bhp=Number(opt(s,'mundoHp',1000))||0;const mhp=ctx=>ownStat('DrMundo','hp',ctx)+bhp;return [
   hit('Q','q',.30,'Infected Bonesaw','magic',(hp)=>Math.max(pick(L(80,280),s.qRank),pick(L(.20,.30),s.qRank)*Math.max(0,hp))),
   hit('E','eSpell',.90,'Blunt Force Trauma attack','physical',(hp,maxHp,ctx)=>TAD(ctx)+(R(s,'eSpell')>0?pick(L(.02,.032),s.eSpellRank)*mhp(ctx):0)+pick(L(5,45),s.eSpellRank)+.05*bhp,{basicAttack:true}),
   hit('W','w',1.80,'Heart Zapper burst','magic',()=>pick(L(20,80),s.wRank)+.07*bhp)];}},
 gragas:{id:'gragas',name:'Gragas',portrait:'Gragas',monogram:'GG',scales:['ap'],defaultAp:300,
  slots:['eSpell','q','r','w'],spellKeys:{eSpell:'E',q:'Q',r:'R',w:'W'},spellNames:{E:'Body Slam',Q:'Barrel Roll',R:'Explosive Cask',W:'Drunken Rage'},slotLabels:{eSpell:'Body Slam',q:'Barrel Roll',r:'Explosive Cask',w:'Drunken Rage'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Body Slam, a fully fermented Barrel Roll (×1.5, 120% AP), Explosive Cask and the Drunken Rage attack (20–140 + 7% of your max HP + 70% AP) are modeled.',
  events:(s)=>[
   hit('E','eSpell',.20,'Body Slam','magic',(hp,maxHp,ctx)=>pick(L(80,260),s.eSpellRank)+.60*APC(ctx)),
   hit('Q','q',1.00,'Barrel Roll (full)','magic',(hp,maxHp,ctx)=>1.5*pick(L(80,240),s.qRank)+1.2*APC(ctx)),
   hit('R','r',1.30,'Explosive Cask','magic',(hp,maxHp,ctx)=>pick(L3(200,400),s.rRank)+.80*APC(ctx)),
   hit('W','w',1.80,'Drunken Rage attack','magic',(hp,maxHp,ctx)=>pick(L(20,140),s.wRank)+.07*maxHp+.70*APC(ctx)),
   hit('W_AA','w',1.80,'Basic attack','physical',(hp,maxHp,ctx)=>BASEAD(ctx),{ability:false,basicAttack:true})]},
 gwen:{id:'gwen',name:'Gwen',portrait:'Gwen',monogram:'GW',scales:['ap'],defaultAp:350,
  slots:['q','r','pSpell'],spellKeys:{q:'Q',r:'R',pSpell:'P'},spellNames:{Q:'Snip Snip!',R:'Needlework',P:'Basic attacks'},slotLabels:{q:'Snip Snip!',r:'Needlework',pSpell:'Attacks'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'gwenNeedles',label:'Needlework needles on you',values:[1,4,9],labels:['1 (first cast)','4 (two casts)','9 (all three casts)'],default:9}],
  notes:'A fully stacked Snip Snip! (centre: 60–160 + 35% AP final snip + 5 snips of 10–26 + 5% AP), Needlework needles (30/50/70 + 10% AP) and two basic attacks are modeled; each hit adds A Thousand Cuts (1% (+0.6% per 100 AP) of your max HP). Hallowed Mist is on her side.',
  events:(s)=>{const cuts=(maxHp,ctx)=>(.01+.006*APC(ctx)/100)*maxHp;const n=Number(opt(s,'gwenNeedles',9))||1;return [
   hit('P','pSpell',.20,'Basic attack + A Thousand Cuts','magic',(hp,maxHp,ctx)=>cuts(maxHp,ctx),{ability:false}),
   hit('P_AA','pSpell',.20,'Basic attack','physical',(hp,maxHp,ctx)=>BASEAD(ctx),{ability:false,basicAttack:true}),
   hit('Q','q',.80,'Snip Snip! (6 snips, centre)','magic',(hp,maxHp,ctx)=>pick(L(60,160),s.qRank)+5*pick(L(10,26),s.qRank)+.60*APC(ctx)+6*cuts(maxHp,ctx)),
   hit('R','r',1.40,'Needlework — '+n+' needles','magic',(hp,maxHp,ctx)=>n*(pick(L3(30,70),s.rRank)+.10*APC(ctx)+cuts(maxHp,ctx))),
   hit('P2','pSpell',2.00,'Basic attack + A Thousand Cuts','magic',(hp,maxHp,ctx)=>cuts(maxHp,ctx),{ability:false}),
   hit('P2_AA','pSpell',2.00,'Basic attack','physical',(hp,maxHp,ctx)=>BASEAD(ctx),{ability:false,basicAttack:true})];}},
 illaoi:{id:'illaoi',name:'Illaoi',portrait:'Illaoi',monogram:'IL',scales:['bonusAd'],defaultBonusAd:80,
  slots:['w','q','r','pSpell'],spellKeys:{w:'W',q:'Q',r:'R',pSpell:'P'},spellNames:{W:'Harsh Lesson',Q:'Tentacle Smash',R:'Leap of Faith',P:'Tentacle slams'},slotLabels:{w:'Harsh Lesson',q:'Tentacle Smash',r:'Leap of Faith',pSpell:'Extra tentacles'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'illaoiTentacles',label:'Extra tentacle slams after R',values:[0,1,2,3,4],default:2}],
  notes:'Harsh Lesson (attack + 3–5% (+3.5% per 100 AD) of your max HP, minimum 20–60), Tentacle Smash, Leap of Faith and tentacle slams (9–180 by level + 110% AD, +10–30% from Q’s rank) are modeled. Test of Spirit is excluded.',
  events:(s)=>{const t=(hp,maxHp,ctx)=>(byLevel(9,180,LVL(ctx))+1.1*TAD(ctx))*(1+(R(s,'q')>0?pick([.10,.15,.20,.25,.30],s.qRank):0));const n=Number(opt(s,'illaoiTentacles',2))||0;const ev=[
   hit('W','w',.30,'Harsh Lesson','physical',(hp,maxHp,ctx)=>TAD(ctx)+Math.max(pick(L(20,60),s.wRank),(pick(L(.03,.05),s.wRank)+.035*TAD(ctx)/100)*maxHp),{basicAttack:true}),
   hit('W_T','w',.60,'Tentacle slam (from W)','physical',t,{approx:true}),
   hit('Q','q',1.00,'Tentacle Smash','physical',t,{approx:true}),
   hit('R','r',1.50,'Leap of Faith','physical',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+.50*BAD(ctx))];
   for(let i=0;i<n;i++)ev.push(hit('P'+(i+1),'pSpell',2.0+.5*i,'Tentacle slam','physical',t,{ability:false,approx:true}));return ev;}},
 ksante:{id:'ksante',name:"K'Sante",portrait:'KSante',monogram:'KS',scales:['bonusAd'],defaultBonusAd:30,
  slots:['q','w'],spellKeys:{q:'Q',w:'W'},spellNames:{Q:'Ntofo Strikes',W:'Path Maker'},slotLabels:{q:'Ntofo Strikes',w:'Path Maker'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'ksanteResist',label:"K'Sante bonus armor and MR (each)",values:[0,50,100,150,200],default:100},{key:'ksanteQ',label:'Ntofo Strikes on you',values:[1,2,3],default:2}],
  notes:'Ntofo Strikes (70–190 + 40% bonus armor + 40% bonus MR) and Path Maker (45–205 + 8% (+2% per 100 bonus armor and per 100 bonus MR) of your max HP) are modeled. All Out is excluded.',
  events:(s)=>{const r=Number(opt(s,'ksanteResist',100))||0;const n=Number(opt(s,'ksanteQ',2))||1;const ev=[];
   for(let i=0;i<n;i++)ev.push(hit(i?'Q'+(i+1):'Q','q',.3+.8*i,'Ntofo Strikes','physical',()=>pick(L(70,190),s.qRank)+.8*r));
   ev.push(hit('W','w',.3+.8*n,'Path Maker','physical',(hp,maxHp)=>pick(L(45,205),s.wRank)+(.08+.04*r/100)*maxHp));return ev;}},
 kled:{id:'kled',name:'Kled',portrait:'Kled',monogram:'KL',scales:['bonusAd'],defaultBonusAd:100,
  slots:['r','q','eSpell','w'],spellKeys:{r:'R',q:'Q',eSpell:'E',w:'W'},spellNames:{R:'Chaaaaaaaarge!!!',Q:'Bear Trap on a Rope',E:'Jousting',W:'Violent Tendencies'},slotLabels:{r:'Charge',q:'Bear Trap',eSpell:'Jousting',w:'4th attack'},
  skillOrder:'QWEQQRQEQEREEWWRWW',
  notes:'A full-charge Chaaaaaaaarge!!! (×3: 4/6/8% (+3% per 100 bonus AD) of your max HP each), Bear Trap on a Rope (hook + pull, ×3), both Jousting dashes and the Violent Tendencies 4th attack (20–60 + 4.5–6.5% (+2% per 100 bonus AD) of your max HP) are modeled.',
  events:(s)=>[
   hit('R','r',.30,'Chaaaaaaaarge!!! (full)','magic',(hp,maxHp,ctx)=>3*(pick([.04,.06,.08],s.rRank)+.03*BAD(ctx)/100)*maxHp),
   hit('Q','q',.70,'Bear Trap on a Rope (hook + pull)','physical',(hp,maxHp,ctx)=>3*(pick(L(30,130),s.qRank)+.60*BAD(ctx))),
   hit('E','eSpell',1.10,'Jousting','physical',(hp,maxHp,ctx)=>pick(L(35,135),s.eSpellRank)+.55*BAD(ctx)),
   hit('W','w',1.70,'Violent Tendencies 4th attack','physical',(hp,maxHp,ctx)=>TAD(ctx)+pick(L(20,60),s.wRank)+(pick(L(.045,.065),s.wRank)+.02*BAD(ctx)/100)*maxHp,{basicAttack:true}),
   hit('E2','eSpell',2.20,'Jousting — second dash','physical',(hp,maxHp,ctx)=>pick(L(35,135),s.eSpellRank)+.55*BAD(ctx))]},
 nasus:{id:'nasus',name:'Nasus',portrait:'Nasus',monogram:'NS',scales:['bonusAd'],defaultBonusAd:50,
  slots:['eSpell','q','r'],spellKeys:{eSpell:'E',q:'Q',r:'R'},spellNames:{E:'Spirit Fire',Q:'Siphoning Strike',R:'Fury of the Sands'},slotLabels:{eSpell:'Spirit Fire',q:'Siphoning Strike',r:'Fury ticks'},
  skillOrder:'QEWQQRQWQWRWWEEREE',
  options:[{key:'nasusStacks',label:'Siphoning Strike stacks',values:[0,100,200,300,500,800,1200],default:300},{key:'nasusQ',label:'Siphoning Strikes on you',values:[1,2,3],default:2},{key:'nasusTicks',label:'Fury of the Sands seconds',values:[0,2,4,6],default:4}],
  notes:'Spirit Fire (its 30–50% armor reduction applies to later hits), Siphoning Strike attacks (30–110 + your chosen stacks) and Fury of the Sands burn (1.5–2.5% (+0.5% per 100 AP) of your max HP per second) are modeled.',
  events:(s)=>{const st=Number(opt(s,'nasusStacks',300))||0;const n=Number(opt(s,'nasusQ',2))||1;const t=Number(opt(s,'nasusTicks',4))||0;
   const e=hit('E','eSpell',.20,'Spirit Fire','magic',(hp,maxHp,ctx)=>pick(L(50,170),s.eSpellRank)+.60*APC(ctx));if(R(s,'eSpell')>0)e.appliesArmorReduction=pick(L(.30,.50),s.eSpellRank);
   const ev=[e];for(let i=0;i<n;i++)ev.push(hit(i?'Q'+(i+1):'Q','q',.6+1.2*i,'Siphoning Strike','physical',(hp,maxHp,ctx)=>TAD(ctx)+pick(L(30,110),s.qRank)+st,{basicAttack:true}));
   if(t>0)ev.push(hit('R','r',.6+1.2*n,'Fury of the Sands — '+t+' s','magic',(hp,maxHp,ctx)=>t*(pick([.015,.02,.025],s.rRank)+.005*APC(ctx)/100)*maxHp));return ev;}},
 ornn:{id:'ornn',name:'Ornn',portrait:'Ornn',monogram:'OR',scales:['bonusAd'],defaultBonusAd:20,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Searing Charge',Q:'Volcanic Rupture',W:'Bellows Breath',R:'Call of the Forge God'},slotLabels:{eSpell:'Searing Charge',q:'Volcanic Rupture',w:'Bellows Breath',r:'Forge God (both waves)'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'ornnResist',label:'Ornn bonus armor and MR (each)',values:[0,50,100,150,200],default:100}],
  notes:'Searing Charge (80–260 + 40% bonus armor + 40% bonus MR), Volcanic Rupture (20–120 + 110% AD), Bellows Breath (12–16% of your max HP, minimum 80–280) and both waves of Call of the Forge God (125/175/225 + 20% AP each) are modeled. Brittle bonus damage is excluded.',
  events:(s)=>{const r=Number(opt(s,'ornnResist',100))||0;return [
   hit('E','eSpell',.30,'Searing Charge','physical',()=>pick([80,125,170,215,260],s.eSpellRank)+.8*r),
   hit('Q','q',.80,'Volcanic Rupture','physical',(hp,maxHp,ctx)=>pick(L(20,120),s.qRank)+1.10*TAD(ctx)),
   hit('W','w',1.50,'Bellows Breath','magic',(hp,maxHp)=>Math.max(pick(L(80,280),s.wRank),pick(L(.12,.16),s.wRank)*maxHp)),
   hit('R','r',2.40,'Call of the Forge God — first wave','magic',(hp,maxHp,ctx)=>pick([125,175,225],s.rRank)+.20*APC(ctx)),
   hit('R2','r',3.20,'Call of the Forge God — headbutted wave','magic',(hp,maxHp,ctx)=>pick([125,175,225],s.rRank)+.20*APC(ctx))];}},
 pantheon:{id:'pantheon',name:'Pantheon',portrait:'Pantheon',monogram:'PA',scales:['bonusAd'],defaultBonusAd:100,
  slots:['r','w','eSpell','q'],spellKeys:{r:'R',w:'W',eSpell:'E',q:'Q'},spellNames:{R:'Grand Starfall',W:'Shield Vault',E:'Aegis Assault',Q:'Comet Spear'},slotLabels:{r:'Grand Starfall',w:'Shield Vault',eSpell:'Aegis Assault',q:'Comet Spear'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'pantheonEmpowered',label:'Mortal Will empowered Shield Vault',values:['on','off'],labels:['Empowered (3-hit attack)','Not empowered'],default:'on'}],
  notes:'Grand Starfall (300–700 + 100% AP), Shield Vault (6–8% (+1.5% per 100 AP) of your max HP; his bonus health part is excluded) with its Mortal Will triple attack (120–165 by level, total), Aegis Assault (55–255 + 150% bonus AD) and a thrown Comet Spear (70–190 + 115% bonus AD + 50% AP, 155–455 + 230% bonus AD + 100% AP when you are below 20% HP) are modeled.',
  events:(s)=>{const ev=[
   hit('R','r',.30,'Grand Starfall','magic',(hp,maxHp,ctx)=>pick(L3(300,700),s.rRank)+APC(ctx)),
   hit('W','w',1.40,'Shield Vault','physical',(hp,maxHp,ctx)=>(pick(L(.06,.08),s.wRank)+.015*APC(ctx)/100)*maxHp)];
   if(opt(s,'pantheonEmpowered','on')==='on')ev.push(hit('W2','w',1.80,'Mortal Will triple attack','physical',(hp,maxHp,ctx)=>120+45*(LVL(ctx)-1)/17,{basicAttack:true}));
   ev.push(hit('E','eSpell',2.30,'Aegis Assault','physical',(hp,maxHp,ctx)=>pick(L(55,255),s.eSpellRank)+1.50*BAD(ctx)),
    hit('Q','q',3.30,'Comet Spear (thrown)','physical',(hp,maxHp,ctx)=>Math.max(0,hp)<.20*maxHp?pick(L(155,455),s.qRank)+2.30*BAD(ctx)+APC(ctx):pick(L(70,190),s.qRank)+1.15*BAD(ctx)+.50*APC(ctx)));return ev;}},
 poppy:{id:'poppy',name:'Poppy',portrait:'Poppy',monogram:'PP',scales:['bonusAd'],defaultBonusAd:40,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Heroic Charge',Q:'Hammer Shock',W:'Steadfast Presence',R:"Keeper's Verdict"},slotLabels:{eSpell:'Heroic Charge',q:'Hammer Shock (both hits)',w:'Steadfast Presence',r:"Keeper's Verdict (tap)"},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'poppyWall',label:'Heroic Charge into a wall',values:['yes','no'],labels:['Pinned to a wall (double damage)','No wall'],default:'yes'}],
  notes:'Heroic Charge (40–120 + 60% bonus AD, doubled into a wall), both Hammer Shock hits (30–130 + 75% bonus AD + 7–9% of your max HP each), Steadfast Presence (70–230 + 70% AP) and a quick-cast Keeper’s Verdict (100–200 + 45% bonus AD) are modeled. Iron Ambassador is excluded.',
  events:(s)=>{const wall=opt(s,'poppyWall','yes')==='yes'?2:1;const q=(hp,maxHp,ctx)=>pick(L(30,130),s.qRank)+.75*BAD(ctx)+pick(L(.07,.09),s.qRank)*maxHp;return [
   hit('E','eSpell',.30,'Heroic Charge','physical',(hp,maxHp,ctx)=>wall*(pick(L(40,120),s.eSpellRank)+.60*BAD(ctx))),
   hit('Q','q',1.00,'Hammer Shock','physical',q),
   hit('Q2','q',2.00,'Hammer Shock — second hit','physical',q),
   hit('W','w',1.40,'Steadfast Presence','magic',(hp,maxHp,ctx)=>pick(L(70,230),s.wRank)+.70*APC(ctx)),
   hit('R','r',2.60,"Keeper's Verdict (quick cast)",'physical',(hp,maxHp,ctx)=>pick(L3(100,200),s.rRank)+.45*BAD(ctx))];}},
 sion:{id:'sion',name:'Sion',portrait:'Sion',monogram:'SI',scales:['bonusAd'],defaultBonusAd:40,
  slots:['r','eSpell','q','w'],spellKeys:{r:'R',eSpell:'E',q:'Q',w:'W'},spellNames:{R:'Unstoppable Onslaught',E:'Roar of the Slayer',Q:'Decimating Smash',W:'Soul Furnace'},slotLabels:{r:'Onslaught',eSpell:'Roar',q:'Decimating Smash',w:'Soul Furnace burst'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'sionCharge',label:'Charge time on Q and R',values:['full','min'],labels:['Fully charged','Quick release'],default:'full'}],
  notes:'Unstoppable Onslaught (150–450 + 40% bonus AD, tripled at full charge), Roar of the Slayer (65–205 + 55% AP), Decimating Smash (30–90 + 40–80% AD, up to 90–350 + 120–240% AD fully charged) and the Soul Furnace burst (40–140 + 40% AP + 14% of your max HP) are modeled.',
  events:(s)=>{const f=opt(s,'sionCharge','full')==='full';return [
   hit('R','r',.30,'Unstoppable Onslaught','physical',(hp,maxHp,ctx)=>(f?3:1)*(pick(L3(150,450),s.rRank)+.40*BAD(ctx))),
   hit('E','eSpell',.90,'Roar of the Slayer','magic',(hp,maxHp,ctx)=>pick(L(65,205),s.eSpellRank)+.55*APC(ctx)),
   hit('Q','q',2.40,'Decimating Smash','physical',(hp,maxHp,ctx)=>f?pick(L(90,350),s.qRank)+pick(L(1.2,2.4),s.qRank)*TAD(ctx):pick(L(30,90),s.qRank)+pick(L(.4,.8),s.qRank)*TAD(ctx)),
   hit('W','w',3.20,'Soul Furnace burst','magic',(hp,maxHp,ctx)=>pick(L(40,140),s.wRank)+.40*APC(ctx)+.14*maxHp)];}},
 urgot:{id:'urgot',name:'Urgot',portrait:'Urgot',monogram:'UR',scales:['bonusAd'],defaultBonusAd:60,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Disdain',Q:'Corrosive Charge',W:'Purge',R:'Fear Beyond Death'},slotLabels:{eSpell:'Disdain',q:'Corrosive Charge',w:'Purge shots',r:'Fear Beyond Death'},
  skillOrder:'WEQWWRWEWERQQQQREE',
  options:[{key:'urgotShots',label:'Purge shots that hit you',values:[0,3,6,9,12],default:6},{key:'urgotLegs',label:'Echoing Flames leg shots on you',values:[0,1,2,3],default:1,hint:'Each leg fires once, then waits for its own cooldown.'}],
  notes:'Disdain (90–210 + 100% bonus AD), Corrosive Charge (25–205 + 70% AD), Purge shots (12 + 20–34% AD each) and Fear Beyond Death (100–350 + 50% bonus AD; it executes if it leaves you below 25% max HP, judged before your armor) are modeled. Echoing Flames leg shots are excluded.',
  events:(s)=>{const n=Number(opt(s,'urgotShots',6))||0;const ev=[
   hit('E','eSpell',.30,'Disdain','physical',(hp,maxHp,ctx)=>pick(L(90,210),s.eSpellRank)+BAD(ctx)),
   hit('Q','q',.70,'Corrosive Charge','physical',(hp,maxHp,ctx)=>pick(L(25,205),s.qRank)+.70*TAD(ctx))];
   if(n>0)ev.push(hit('W','w',1.20,'Purge — '+n+' shots','physical',(hp,maxHp,ctx)=>n*(12+pick(L(.20,.34),s.wRank)*TAD(ctx))));
   const legs=Number(opt(s,'urgotLegs',1))||0;if(legs>0)ev.push(hit('P','w',1.50,'Echoing Flames ('+legs+' leg'+(legs>1?'s':'')+')','physical',(hp,maxHp,ctx)=>{const l=LVL(ctx);return legs*([.40,.52,.64,.76,.88,1.0][[1,6,9,11,13,15].filter(x=>l>=x).length-1]*TAD(ctx)+(.02+.04*(Math.min(13,l)-1)/12)*maxHp);},{ability:false,approx:true}));
   ev.push(hit('R','r',3.20,'Fear Beyond Death','physical',(hp,maxHp,ctx)=>{const d=pick(L3(100,350),s.rRank)+.50*BAD(ctx);return Math.max(0,hp)-d<.25*maxHp?99999:d;},{approx:true,meditateEligible:false}));return ev;}},
 volibear:{id:'volibear',name:'Volibear',portrait:'Volibear',monogram:'VB',scales:['bonusAd'],defaultBonusAd:30,
  slots:['r','q','w','eSpell'],spellKeys:{r:'R',q:'Q',w:'W',eSpell:'E'},spellNames:{R:'Stormbringer',Q:'Thundering Smash',W:'Frenzied Maul',E:'Sky Splitter'},slotLabels:{r:'Stormbringer',q:'Thundering Smash',w:'Frenzied Maul (×2)',eSpell:'Sky Splitter'},
  skillOrder:'WEQWWRWEWERQQQQREE',
  options:[{key:'voliHp',label:'Volibear bonus health',values:[0,500,1000,1500,2000,3000],default:1000}],
  notes:'Stormbringer (300–700 + 250% bonus AD + 125% AP), the Thundering Smash attack (10–50 + 160% bonus AD on top of the attack), two Frenzied Mauls (5–105 + 110% AD + 6% of his bonus health) and Sky Splitter (80–200 + 70% AP + 11–15% of your max HP) are modeled. The Relentless Storm lightning is excluded.',
  events:(s)=>{const bhp=Number(opt(s,'voliHp',1000))||0;const w=(hp,maxHp,ctx)=>pick(L(5,105),s.wRank)+1.10*TAD(ctx)+.06*bhp;return [
   hit('R','r',.40,'Stormbringer','physical',(hp,maxHp,ctx)=>pick(L3(300,700),s.rRank)+2.50*BAD(ctx)+1.25*APC(ctx)),
   hit('Q','q',.90,'Thundering Smash attack','physical',(hp,maxHp,ctx)=>TAD(ctx)+pick(L(10,50),s.qRank)+1.60*BAD(ctx),{basicAttack:true}),
   hit('W','w',1.50,'Frenzied Maul','physical',w),
   hit('E','eSpell',2.00,'Sky Splitter','magic',(hp,maxHp,ctx)=>pick(L(80,200),s.eSpellRank)+.70*APC(ctx)+pick(L(.11,.15),s.eSpellRank)*maxHp),
   hit('W2','w',2.60,'Frenzied Maul (second)','physical',w)];}},
 shen:{id:'shen',name:'Shen',portrait:'Shen',monogram:'SH',scales:['ap'],defaultAp:0,
  slots:['eSpell','q'],spellKeys:{eSpell:'E',q:'Q'},spellNames:{E:'Shadow Dash',Q:'Twilight Assault'},slotLabels:{eSpell:'Shadow Dash',q:'Twilight Assault (3 attacks)'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'shenHp',label:'Shen bonus health',values:[0,500,1000,1500,2000,3000],default:1000},{key:'shenQ',label:'Twilight Assault',values:['empowered','normal'],labels:['Blade passed through you (empowered)','Not empowered'],default:'empowered'}],
  notes:'Shadow Dash (60–160 + 11% bonus health) and three Twilight Assault attacks, each with bonus magic damage (10–40 by level + 2–4% of your max HP, or 5–7% when empowered, +1.5–2% per 100 AP) are modeled. Stand United only shields his ally, so it is not damage.',
  events:(s)=>{const bhp=Number(opt(s,'shenHp',1000))||0;const emp=opt(s,'shenQ','empowered')==='empowered';
   const flat=ctx=>steps([[1,10],[4,16],[7,22],[10,28],[13,34],[16,40]],ctx);
   const ev=[hit('E','eSpell',.30,'Shadow Dash','physical',()=>pick(L(60,160),s.eSpellRank)+.11*bhp)];
   for(let i=0;i<3;i++){const t=.8+.7*i;
    ev.push(hit(i?'QA'+(i+1):'QA','q',t,'Twilight Assault attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{basicAttack:true,ability:false}));
    ev.push(hit(i?'Q'+(i+1):'Q','q',t+.01,'Twilight Assault bonus','magic',(hp,maxHp,ctx)=>flat(ctx)+((emp?pick(L(.05,.07),s.qRank)+.02*APC(ctx)/100:pick(L(.02,.04),s.qRank)+.015*APC(ctx)/100))*maxHp));}
   return ev;}},
 sejuani:{id:'sejuani',name:'Sejuani',portrait:'Sejuani',monogram:'SJ',scales:['ap'],defaultAp:50,
  slots:['q','r','w','eSpell'],spellKeys:{q:'Q',r:'R',w:'W',eSpell:'E'},spellNames:{Q:'Arctic Assault',R:'Glacial Prison',W:"Winter's Wrath",E:'Permafrost'},slotLabels:{q:'Arctic Assault',r:'Glacial Prison',w:"Winter's Wrath (both swings)",eSpell:'Permafrost'},
  skillOrder:'WQEWWRWQWQRQQEEREE',
  options:[{key:'sejHp',label:'Sejuani bonus health',values:[0,500,1000,1500,2000,3000],default:1000}],
  notes:'Arctic Assault (90–290 + 75% AP), Glacial Prison (125/150/175 + 40% AP), both Winter’s Wrath swings (10–130 + 90% AP + 12% of her max HP in total) and Permafrost (55–255 + 70% AP) are modeled. Her max HP = patch base HP + the bonus health you choose.',
  events:(s)=>{const bhp=Number(opt(s,'sejHp',1000))||0;const mhp=ctx=>ownStat('Sejuani','hp',ctx)+bhp;return [
   hit('Q','q',.30,'Arctic Assault','magic',(hp,maxHp,ctx)=>pick(L(90,290),s.qRank)+.75*APC(ctx)),
   hit('R','r',.90,'Glacial Prison','magic',(hp,maxHp,ctx)=>pick([125,150,175],s.rRank)+.40*APC(ctx)),
   hit('W','w',1.40,"Winter's Wrath — first swing",'physical',(hp,maxHp,ctx)=>pick(L(5,45),s.wRank)+.30*APC(ctx)+.04*mhp(ctx)),
   hit('W2','w',2.10,"Winter's Wrath — lash",'physical',(hp,maxHp,ctx)=>pick(L(5,85),s.wRank)+.60*APC(ctx)+.08*mhp(ctx)),
   hit('E','eSpell',2.60,'Permafrost','magic',(hp,maxHp,ctx)=>pick(L(55,255),s.eSpellRank)+.70*APC(ctx))];}},
 /* ---------------- v2.1 batch 8 (top and jungle) ---------------- */
 rammus:{id:'rammus',name:'Rammus',portrait:'Rammus',monogram:'RM',scales:['ap'],defaultAp:0,
  slots:['q','r'],spellKeys:{q:'Q',r:'R'},spellNames:{Q:'Powerball',R:'Soaring Slam'},slotLabels:{q:'Powerball',r:'Soaring Slam'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'Powerball (80–240 + 100% AP) and Soaring Slam (150–350 + 60% AP) are modeled. Spiked Shell and the Defensive Ball Curl armor reflection are excluded.',
  events:(s)=>[
   hit('R','r',.20,'Soaring Slam','magic',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+.60*APC(ctx)),
   hit('Q','q',.80,'Powerball','magic',(hp,maxHp,ctx)=>pick(L(80,240),s.qRank)+APC(ctx))]},
 maokai:{id:'maokai',name:'Maokai',portrait:'Maokai',monogram:'MK',scales:['ap'],defaultAp:0,
  slots:['r','w','q','eSpell'],spellKeys:{r:'R',w:'W',q:'Q',eSpell:'E'},spellNames:{R:"Nature's Grasp",W:'Twisted Advance',Q:'Bramble Smash',E:'Sapling Toss'},slotLabels:{r:"Nature's Grasp",w:'Twisted Advance',q:'Bramble Smash',eSpell:'Sapling Toss'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'maoHp',label:'Maokai bonus health',values:[0,500,1000,1500,2000,3000],default:1000}],
  notes:"Nature's Grasp (150–300 + 75% AP), Twisted Advance (60–160 + 40% AP), Bramble Smash (75–255 + 2.5–4.5% of your max HP + 50% AP) and one Sapling Toss explosion (50–150 + 5% bonus health + 25% AP) are modeled.",
  events:(s)=>{const bhp=Number(opt(s,'maoHp',1000))||0;return [
   hit('R','r',.30,"Nature's Grasp",'magic',(hp,maxHp,ctx)=>pick(L3(150,300),s.rRank)+.75*APC(ctx)),
   hit('W','w',1.00,'Twisted Advance','magic',(hp,maxHp,ctx)=>pick(L(60,160),s.wRank)+.40*APC(ctx)),
   hit('Q','q',1.50,'Bramble Smash','magic',(hp,maxHp,ctx)=>pick(L(75,255),s.qRank)+pick(L(.025,.045),s.qRank)*maxHp+.50*APC(ctx)),
   hit('E','eSpell',2.20,'Sapling Toss','magic',(hp,maxHp,ctx)=>pick(L(50,150),s.eSpellRank)+.05*bhp+.25*APC(ctx))];}},
 skarner:{id:'skarner',name:'Skarner',portrait:'Skarner',monogram:'SK',scales:['bonusAd'],defaultBonusAd:20,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:"Ixtal's Impact",Q:'Shattered Earth',W:'Seismic Bastion',R:'Impale'},slotLabels:{eSpell:"Ixtal's Impact",q:'Shattered Earth (3 attacks)',w:'Seismic Bastion',r:'Impale'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'skarHp',label:'Skarner bonus health',values:[0,500,1000,1500,2000,3000],default:1000}],
  notes:"Ixtal's Impact (30–150 + 120% bonus AD + 6% of his max HP), three Shattered Earth attacks (10–50 + 90% bonus AD + 3% bonus health each, the last also 11% of your max HP), Seismic Bastion (50–130 + 80% AP) and Impale (150–350 + 100% AP) are modeled. His max HP = patch base HP + the bonus health you choose.",
  events:(s)=>{const bhp=Number(opt(s,'skarHp',1000))||0;const mhp=ctx=>ownStat('Skarner','hp',ctx)+bhp;const qb=ctx=>pick(L(10,50),s.qRank)+.90*BAD(ctx)+.03*bhp;const ev=[
   hit('E','eSpell',.30,"Ixtal's Impact",'physical',(hp,maxHp,ctx)=>pick(L(30,150),s.eSpellRank)+1.20*BAD(ctx)+.06*mhp(ctx)),
   hit('R','r',.90,'Impale','magic',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+APC(ctx)),
   hit('W','w',1.20,'Seismic Bastion','magic',(hp,maxHp,ctx)=>pick(L(50,130),s.wRank)+.80*APC(ctx))];
   for(let i=0;i<3;i++)ev.push(hit(i?'Q'+(i+1):'Q','q',1.6+.6*i,i<2?'Shattered Earth attack':'Upheaval (boulder slam)','physical',(hp,maxHp,ctx)=>TAD(ctx)+qb(ctx)+(i===2?.11*maxHp:0),{basicAttack:true}));
   return ev;}},
 tryndamere:{id:'tryndamere',name:'Tryndamere',portrait:'Tryndamere',monogram:'TR',scales:['bonusAd'],defaultBonusAd:120,
  slots:['eSpell','pSpell'],spellKeys:{eSpell:'E',pSpell:'P'},spellNames:{E:'Spinning Slash',P:'Battle Fury'},slotLabels:{eSpell:'Spinning Slash',pSpell:'Attacks (crit average)'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'trynCrit',label:'Tryndamere crit chance',values:[0,25,50,75,100],labels:['0%','25%','50%','75%','100%'],default:50},{key:'trynAttacks',label:'Basic attacks on you',values:[2,4,6,8],default:4}],
  notes:'Spinning Slash (80–240 + 100% bonus AD + 80% AP) and his basic attacks are modeled. Attacks use the average crit (175% crit damage × your chosen crit chance, which includes Battle Fury). Enter his bonus AD including Bloodlust. Undying Rage keeps him alive but deals no damage.',
  events:(s)=>{const c=(Number(opt(s,'trynCrit',50))||0)/100;const n=Number(opt(s,'trynAttacks',4))||1;const ev=[
   hit('E','eSpell',.20,'Spinning Slash','physical',(hp,maxHp,ctx)=>pick(L(80,240),s.eSpellRank)+BAD(ctx)+.80*APC(ctx))];
   for(let i=0;i<n;i++)ev.push(hit(i?'P'+(i+1):'P','pSpell',.6+.6*i,'Basic attack (average crit)','physical',(hp,maxHp,ctx)=>TAD(ctx)*(1+.75*c),{basicAttack:true,ability:false,approx:true}));
   return ev;}},
 yorick:{id:'yorick',name:'Yorick',portrait:'Yorick',monogram:'YO',scales:['bonusAd'],defaultBonusAd:80,
  slots:['eSpell','q','r'],spellKeys:{eSpell:'E',q:'Q',r:'R'},spellNames:{E:'Mourning Mist',Q:'Last Rites + Mist Walkers',R:'Eulogy of the Isles'},slotLabels:{eSpell:'Mourning Mist',q:'Last Rites + walkers',r:'Maiden of the Mist'},
  options:[{key:'yorickGhouls',label:'Mist Walkers from graves (Q)',values:[0,1,2,3,4],default:2,hint:'Awakening raises one walker per nearby grave, up to 4.'},{key:'yorickSec',label:'Seconds his summons attack you',values:[2,3,4,6],default:3}],
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Mourning Mist (6–8% (+3% per 100 AP) of your max HP; its 13–25% armor reduction applies to later hits) and the Last Rites attack (30–110 + 50% AD on top of the attack) are modeled. Mist Walkers (15 + 5 growth per level + 20% bonus AD physical per attack) and, with R, the Maiden of the Mist (50–100 + 30% bonus AD magic per attack, plus 2/3/4 more walkers) attack you for the seconds you choose. Her mark bonus on his next attack is not counted, so treat his total as a lower bound.',
  events:(s)=>{const e=hit('E','eSpell',.30,'Mourning Mist','magic',(hp,maxHp,ctx)=>(pick(L(.06,.08),s.eSpellRank)+.03*APC(ctx)/100)*maxHp);if(R(s,'eSpell')>0)e.appliesArmorReduction=pick(L(.13,.25),s.eSpellRank);return [e,
   hit('Q','q',.90,'Last Rites attack','physical',(hp,maxHp,ctx)=>1.50*TAD(ctx)+pick(L(30,110),s.qRank),{basicAttack:true}),
   ...(()=>{const g=Number(opt(s,'yorickGhouls',2))||0,sec=Number(opt(s,'yorickSec',3))||3,out=[];const as=ctx=>{const n=LVL(ctx)-1;return .5+.5*(.08+(.72/17)*n*(.7025+.0175*n));};
    if(g>0)out.push(hit('G','q',1.2+sec/2,'Mist Walkers ('+g+' × '+sec+' s)','physical',(hp,maxHp,ctx)=>g*Math.floor(sec*as(ctx))*(GROW(15,5,ctx)+.20*BAD(ctx)),{ability:false,approx:true}));
    if(R(s,'r')>0){const w=[2,3,4][Math.min(3,R(s,'r'))-1];out.push(hit('R','r',1.5+sec/2,'Maiden of the Mist ('+sec+' s)','magic',(hp,maxHp,ctx)=>Math.floor(sec)*(pick(L3(50,100),s.rRank)+.30*BAD(ctx)),{approx:true}),hit('RG','r',1.6+sec/2,'Maiden\u2019s Mist Walkers ('+w+' × '+sec+' s)','physical',(hp,maxHp,ctx)=>w*Math.floor(sec*as(ctx))*(GROW(15,5,ctx)+.20*BAD(ctx)),{ability:false,approx:true}));}
    return out;})()];}},
 udyr:{id:'udyr',name:'Udyr',portrait:'Udyr',monogram:'UD',scales:['bonusAd'],defaultBonusAd:40,
  slots:['q','r'],spellKeys:{q:'Q',r:'R'},spellNames:{Q:'Wilding Claw',R:'Wingborne Storm'},slotLabels:{q:'Wilding Claw (2 attacks)',r:'Wingborne Storm blizzard'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Two empowered Wilding Claw attacks (3–8% (+3.5% per 100 bonus AD) of your max HP each, plus 6–36 + 20% bonus AD on-hit) and the full Wingborne Storm blizzard (80–400 + 140% AP over 4 seconds) are modeled. Udyr has six ranks per stance; the rank is estimated from his level.',
  events:(s)=>{const rk=ctx=>Math.min(6,1+Math.floor((LVL(ctx)-1)/3));const q=(hp,maxHp,ctx)=>TAD(ctx)+(pick(L(.03,.08,6),rk(ctx))+.035*BAD(ctx)/100)*maxHp+pick(L(6,36,6),rk(ctx))+.20*BAD(ctx);
   return [hit('Q','q',.30,'Wilding Claw attack','physical',q,{basicAttack:true,approx:true}),hit('Q2','q',.80,'Wilding Claw attack','physical',q,{basicAttack:true,approx:true}),
   hit('R','r',1.60,'Wingborne Storm blizzard (4 s)','magic',(hp,maxHp,ctx)=>8*pick(L(10,50,6),rk(ctx))+1.40*APC(ctx),{approx:true})];}},
 tahmkench:{id:'tahmkench',name:'Tahm Kench',portrait:'TahmKench',monogram:'TK',scales:['ap'],defaultAp:0,
  slots:['q','w','r'],spellKeys:{q:'Q',w:'W',r:'R'},spellNames:{Q:'Tongue Lash',W:'Abyssal Dive',R:'Devour'},slotLabels:{q:'Tongue Lash',w:'Abyssal Dive',r:'Devour'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'tahmHp',label:'Tahm Kench bonus health',values:[0,500,1000,1500,2000,3000],default:1500}],
  notes:'Tongue Lash (75–255 + 100% AP, plus An Acquired Taste: 5–60 by level + 4% bonus health), Abyssal Dive (100–240 + 150% AP) and Devour on you (100–400 + 15% (+7% per 100 AP) of your max HP) are modeled.',
  events:(s)=>{const bhp=Number(opt(s,'tahmHp',1500))||0;return [
   hit('Q','q',.30,'Tongue Lash','magic',(hp,maxHp,ctx)=>pick(L(75,255),s.qRank)+APC(ctx)+5+55*(Math.min(12,LVL(ctx))-1)/11+.04*bhp+.0125*APC(ctx)*bhp/100),
   hit('R','r',1.00,'Devour','magic',(hp,maxHp,ctx)=>pick(L3(100,400),s.rRank)+(.15+.07*APC(ctx)/100)*maxHp),
   hit('W','w',2.00,'Abyssal Dive','magic',(hp,maxHp,ctx)=>pick(L(100,240),s.wRank)+1.50*APC(ctx))];}},
 zac:{id:'zac',name:'Zac',portrait:'Zac',monogram:'ZC',scales:['ap'],defaultAp:0,
  slots:['eSpell','r','q','w'],spellKeys:{eSpell:'E',r:'R',q:'Q',w:'W'},spellNames:{E:'Elastic Slingshot',R:"Let's Bounce!",Q:'Stretching Strikes',W:'Unstable Matter'},slotLabels:{eSpell:'Slingshot',r:"Let's Bounce! (full)",q:'Stretching Strikes',w:'Unstable Matter'},
  skillOrder:'EWQEERWEWERWWQQRQQ',
  options:[{key:'zacHp',label:'Zac bonus health',values:[0,500,1000,1500,2000,3000],default:1500}],
  notes:"Elastic Slingshot (60–240 + 80% AP), all of Let's Bounce! (300–650 + 100% AP), both Stretching Strikes hits (60–180 + 30% AP + 3% bonus health each) and Unstable Matter (40–80 + 4–8% (+3% per 100 AP) of your max HP) are modeled.",
  events:(s)=>{const bhp=Number(opt(s,'zacHp',1500))||0;const q=(hp,maxHp,ctx)=>pick(L(60,180),s.qRank)+.30*APC(ctx)+.03*bhp;return [
   hit('E','eSpell',.30,'Elastic Slingshot','magic',(hp,maxHp,ctx)=>pick(L(60,240),s.eSpellRank)+.80*APC(ctx)),
   hit('R','r',1.00,"Let's Bounce! (all bounces)",'magic',(hp,maxHp,ctx)=>pick(L3(300,650),s.rRank)+APC(ctx)),
   hit('Q','q',2.20,'Stretching Strikes','magic',q),
   hit('W','w',2.50,'Unstable Matter','magic',(hp,maxHp,ctx)=>pick(L(40,80),s.wRank)+(pick(L(.04,.08),s.wRank)+.03*APC(ctx)/100)*maxHp),
   hit('Q2','q',2.90,'Stretching Strikes — second hit','magic',q)];}},
 amumu:{id:'amumu',name:'Amumu',portrait:'Amumu',monogram:'AM',scales:['ap'],defaultAp:150,
  slots:['q','r','eSpell','w'],spellKeys:{q:'Q',r:'R',eSpell:'E',w:'W'},spellNames:{Q:'Bandage Toss',R:'Curse of the Sad Mummy',E:'Tantrum',W:'Despair'},slotLabels:{q:'Bandage Toss',r:'Curse',eSpell:'Tantrum',w:'Despair'},
  skillOrder:'QEWEEREWEWRWWQQRQQ',
  options:[{key:'amumuW',label:'Seconds in Despair',values:[0,2,4,6],default:4}],
  notes:'Bandage Toss (70–170 + 85% AP), Curse of the Sad Mummy (200–400 + 80% AP), Tantrum (65–185 + 50% AP) and Despair (5 + 0.5–1% (+0.25% per 100 AP) of your max HP every half second) are modeled. After Curse lands, Cursed Touch adds 10% of the later magic damage as true damage.',
  events:(s)=>{const t=Number(opt(s,'amumuW',4))||0;const ev=[
   hit('Q','q',.30,'Bandage Toss','magic',(hp,maxHp,ctx)=>pick(L(70,170),s.qRank)+.85*APC(ctx)),
   hit('R','r',.80,'Curse of the Sad Mummy','magic',(hp,maxHp,ctx)=>pick(L3(200,400),s.rRank)+.80*APC(ctx)),
   hit('E','eSpell',1.40,'Tantrum','magic',(hp,maxHp,ctx)=>pick(L(65,185),s.eSpellRank)+.50*APC(ctx))];
   if(t>0)ev.push(hit('W','w',1.0+t/2,'Despair — '+t+' s','magic',(hp,maxHp,ctx)=>2*t*(5+(pick(L(.005,.01),s.wRank)+.0025*APC(ctx)/100)*maxHp)));
   const later=ev.filter(e=>e.time>.8&&e.damageType==='magic'&&has(s,e.stateKey));if(later.length)ev.push(hit('P','r',Math.max(...later.map(e=>e.time))+.01,'Cursed Touch (10% of later magic damage as true)','true',(hp,maxHp,ctx)=>.10*later.reduce((a,e)=>a+e.raw(hp,maxHp,ctx),0),{ability:false,approx:true,meditateEligible:false}));return ev;}},
 fiddlesticks:{id:'fiddlesticks',name:'Fiddlesticks',portrait:'Fiddlesticks',monogram:'FD',scales:['ap'],defaultAp:250,
  slots:['r','eSpell','q','w'],spellKeys:{r:'R',eSpell:'E',q:'Q',w:'W'},spellNames:{R:'Crowstorm',E:'Reap',Q:'Terrify',W:'Bountiful Harvest'},slotLabels:{r:'Crowstorm',eSpell:'Reap',q:'Terrify',w:'Bountiful Harvest'},
  skillOrder:'WEQWWRWEWERQQQQREE',
  options:[{key:'fiddleR',label:'Seconds inside Crowstorm',values:[1,2,3,5],default:3}],
  notes:'Crowstorm (150–350 + 50% AP per second, up to 5 seconds), Reap (70–210 + 50% AP), Terrify (4–6% (+3% per 100 AP) of your current HP, minimum 40–120) and the full Bountiful Harvest drain (120–360 + 90% AP + 12–22% of your missing HP) are modeled.',
  events:(s)=>{const t=Number(opt(s,'fiddleR',3))||1;return [
   hit('R','r',.30,'Crowstorm — '+t+' s','magic',(hp,maxHp,ctx)=>t/5*(pick(L3(750,1750),s.rRank)+2.50*APC(ctx))),
   hit('E','eSpell',1.00,'Reap','magic',(hp,maxHp,ctx)=>pick(L(70,210),s.eSpellRank)+.50*APC(ctx)),
   hit('Q','q',1.40,'Terrify','magic',(hp,maxHp,ctx)=>Math.max(pick(L(40,120),s.qRank),(pick(L(.04,.06),s.qRank)+.03*APC(ctx)/100)*Math.max(0,hp))),
   hit('W','w',3.40,'Bountiful Harvest','magic',(hp,maxHp,ctx)=>pick(L(120,360),s.wRank)+.90*APC(ctx)+pick(L(.12,.22),s.wRank)*Math.max(0,maxHp-hp))];}},
 shyvana:{id:'shyvana',name:'Shyvana',portrait:'Shyvana',monogram:'SY',scales:['bonusAd','ap'],defaultBonusAd:40,defaultAp:100,
  slots:['r','eSpell','w','q'],spellKeys:{r:'R',eSpell:'E',w:'W',q:'Q'},spellNames:{R:"Dragon's Descent",E:'Molten Burst',W:'Inferno Aegis',Q:'Emberstrike'},slotLabels:{r:"Dragon's Descent",eSpell:'Molten Burst',w:'Inferno Aegis',q:'Emberstrike'},
  skillOrder:'EQWEEREQEQRQQWWRWW',
  notes:"Dragon's Descent (150–350 + 100% AP), Molten Burst (50–110 + 60–80% AP + 5% of your max HP), Inferno Aegis (80–160 + 65% AP) and Emberstrike (10–30 + 110% AD + 30% AP) are modeled in human-form values; dragon-form bonuses are excluded.",
  events:(s)=>[
   hit('R','r',.30,"Dragon's Descent",'magic',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+APC(ctx)),
   hit('E','eSpell',.90,'Molten Burst','magic',(hp,maxHp,ctx)=>pick(L(50,110),s.eSpellRank)+pick(L(.6,.8),s.eSpellRank)*APC(ctx)+.05*maxHp),
   hit('W','w',1.30,'Inferno Aegis','magic',(hp,maxHp,ctx)=>pick(L(80,160),s.wRank)+.65*APC(ctx)),
   hit('Q','q',1.80,'Emberstrike','physical',(hp,maxHp,ctx)=>pick(L(10,30),s.qRank)+1.10*TAD(ctx)+.30*APC(ctx))]},
 reksai:{id:'reksai',name:"Rek'Sai",portrait:'RekSai',monogram:'RS',scales:['bonusAd'],defaultBonusAd:60,
  slots:['w','q','eSpell','r'],spellKeys:{w:'W',q:'Q',eSpell:'E',r:'R'},spellNames:{W:'Unburrow',Q:"Queen's Wrath",E:'Furious Bite',R:'Void Rush'},slotLabels:{w:'Unburrow',q:"Queen's Wrath (3 attacks)",eSpell:'Furious Bite',r:'Void Rush'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'reksaiFury',label:'Furious Bite at full Fury',values:['yes','no'],labels:['Full Fury (true damage)','Not full'],default:'yes'}],
  notes:"Unburrow (30–130 + 80% AP), three Queen's Wrath attacks (30–50% AD bonus each), Furious Bite (70–170 + 60% bonus AD, ×1.2 as true damage at full Fury) and Void Rush (150–350 + 100% bonus AD + 15–25% of your max HP) are modeled.",
  events:(s)=>{const full=opt(s,'reksaiFury','yes')==='yes';const ev=[
   hit('W','w',.20,'Unburrow','magic',(hp,maxHp,ctx)=>pick(L(30,130),s.wRank)+.80*APC(ctx))];
   for(let i=0;i<3;i++)ev.push(hit(i?'Q'+(i+1):'Q','q',.6+.5*i,"Queen's Wrath attack",'physical',(hp,maxHp,ctx)=>TAD(ctx)*(1+pick(L(.30,.50),s.qRank)),{basicAttack:true}));
   ev.push(hit('E','eSpell',2.20,'Furious Bite',full?'true':'physical',(hp,maxHp,ctx)=>(full?1.2:1)*(pick(L(70,170),s.eSpellRank)+.60*BAD(ctx))),
    hit('R','r',2.80,'Void Rush','physical',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+BAD(ctx)+pick(L3(.15,.25),s.rRank)*maxHp));return ev;}},
 /* ---------------- v2.1 batch 9 (top, mid and jungle) ---------------- */
 gangplank:{id:'gangplank',name:'Gangplank',portrait:'Gangplank',monogram:'GP',scales:['bonusAd'],defaultBonusAd:150,
  slots:['eSpell','q','pSpell','r'],spellKeys:{eSpell:'E',q:'Q',pSpell:'P',r:'R'},spellNames:{E:'Powder Keg',Q:'Parrrley',P:'Trial by Fire',R:'Cannon Barrage'},slotLabels:{eSpell:'Powder Keg',q:'Parrrley',pSpell:'Trial by Fire',r:'Cannon Barrage'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'gpKegs',label:'Powder Kegs that hit you',values:[1,2,3],default:1},{key:'gpWaves',label:'Cannon Barrage waves on you',values:[0,3,6,12],default:6}],
  notes:'Powder Keg explosions (his attack damage + 75–155 bonus; ignoring 40% of your armor), Parrrley (10–130 + 100% AD), the Trial by Fire burn (50–250 true by level; its bonus AD part is excluded) and Cannon Barrage waves (40–100 + 10% AP each) are modeled.',
  events:(s)=>{const k=Number(opt(s,'gpKegs',1))||1;const w=Number(opt(s,'gpWaves',6))||0;const ev=[];
   for(let i=0;i<k;i++)ev.push(hit(i?'E'+(i+1):'E','eSpell',.3+.5*i,'Powder Keg explosion','physical',(hp,maxHp,ctx)=>TAD(ctx)+pick(L(75,155),s.eSpellRank),{armorPenPct:.4}));
   ev.push(hit('Q','q',.4+.5*k,'Parrrley','physical',(hp,maxHp,ctx)=>pick(L(10,130),s.qRank)+TAD(ctx)),
    hit('P','pSpell',.9+.5*k,'Trial by Fire burn','true',(hp,maxHp,ctx)=>50+200*(LVL(ctx)-1)/17,{ability:false,meditateEligible:false}));
   if(w>0)ev.push(hit('R','r',1.6+.5*k,'Cannon Barrage — '+w+' waves','magic',(hp,maxHp,ctx)=>w*(pick(L3(40,100),s.rRank)+.10*APC(ctx))));return ev;}},
 gnar:{id:'gnar',name:'Gnar',portrait:'Gnar',monogram:'GN',scales:['bonusAd'],defaultBonusAd:40,
  slots:['r','w','q','eSpell'],spellKeys:{r:'R',w:'W',q:'Q',eSpell:'E'},spellNames:{R:'GNAR!',W:'Wallop / Hyper',Q:'Boulder / Boomerang',E:'Crunch / Hop'},slotLabels:{r:'GNAR!',w:'Wallop / Hyper',q:'Boulder / Boomerang',eSpell:'Crunch / Hop'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'gnarForm',label:'Gnar form',values:['mega','mini'],labels:['Mega Gnar','Mini Gnar'],default:'mega'},{key:'gnarWall',label:'GNAR! into a wall',values:['yes','no'],labels:['Into a wall (×1.5)','No wall'],default:'yes'}],
  notes:'Mega Gnar: GNAR! (200–400 + 50% bonus AD + 100% AP, ×1.5 into a wall), Wallop (45–165 + 100% AD), Boulder Toss (45–225 + 150% AD) and Crunch (80–220 + 6% of his max HP). Mini Gnar: Boomerang Throw (5–165 + 135% AD), Hop (50–190 + 6% of his max HP) and the Hyper proc (0–40 + 6–14% of your max HP + 100% AP) with two attacks. His max HP is his patch base HP.',
  events:(s)=>{const mega=opt(s,'gnarForm','mega')==='mega';const mhp=ctx=>ownStat('Gnar','hp',ctx);
   if(!mega)return [hit('Q','q',.30,'Boomerang Throw','physical',(hp,maxHp,ctx)=>pick(L(5,165),s.qRank)+1.35*TAD(ctx)),
    hit('E','eSpell',.80,'Hop','physical',(hp,maxHp,ctx)=>pick(L(50,190),s.eSpellRank)+.06*mhp(ctx)),
    hit('W','w',1.40,'Basic attacks + Hyper proc','magic',(hp,maxHp,ctx)=>pick(L(0,40),s.wRank)+pick(L(.06,.14),s.wRank)*maxHp+APC(ctx)),
    hit('P','w',1.41,'Two basic attacks','physical',(hp,maxHp,ctx)=>2*TAD(ctx),{basicAttack:true,ability:false})];
   return [hit('R','r',.30,'GNAR!','physical',(hp,maxHp,ctx)=>(opt(s,'gnarWall','yes')==='yes'?1.5:1)*(pick(L3(200,400),s.rRank)+.50*BAD(ctx)+APC(ctx))),
    hit('W','w',.90,'Wallop','physical',(hp,maxHp,ctx)=>pick(L(45,165),s.wRank)+TAD(ctx)),
    hit('Q','q',1.50,'Boulder Toss','physical',(hp,maxHp,ctx)=>pick(L(45,225),s.qRank)+1.50*TAD(ctx)),
    hit('E','eSpell',2.10,'Crunch','physical',(hp,maxHp,ctx)=>pick(L(80,220),s.eSpellRank)+.06*mhp(ctx))];}},
 jayce:{id:'jayce',name:'Jayce',portrait:'Jayce',monogram:'JY',scales:['bonusAd'],defaultBonusAd:120,
  slots:['q','r','w','eSpell'],spellKeys:{q:'Q',r:'R',w:'W',eSpell:'E'},spellNames:{Q:'Shock Blast / To the Skies!',R:'Transform',W:'Lightning Field',E:'Thundering Blow'},slotLabels:{q:'Shock Blast + To the Skies!',r:'Transform attack',w:'Lightning Field',eSpell:'Thundering Blow'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'jayceGate',label:'Shock Blast through Acceleration Gate',values:['yes','no'],labels:['Gated (+40%)','No gate'],default:'yes'}],
  notes:'Cannon-to-hammer combo: Shock Blast (80–285 + 130% bonus AD, +40% through the gate), To the Skies! (60–310 + 135% bonus AD), the Transform attack (25–130 magic by level), Lightning Field (140–440 + 100% AP) and Thundering Blow (8–22% of your max HP + 100% bonus AD). His abilities have six ranks; your rank setting is spread across them.',
  events:(s)=>{const r6=r=>Math.max(1,Math.round(1+(Math.max(1,r)-1)*1.25));const g=opt(s,'jayceGate','yes')==='yes'?1.4:1;return [
   hit('Q','q',.30,'Shock Blast','physical',(hp,maxHp,ctx)=>g*(pick(L(80,285,6),r6(s.qRank))+1.30*BAD(ctx))),
   hit('Q2','q',.90,'To the Skies!','physical',(hp,maxHp,ctx)=>pick(L(60,310,6),r6(s.qRank))+1.35*BAD(ctx)),
   hit('R','r',1.30,'Transform empowered attack','magic',(hp,maxHp,ctx)=>25+105*(LVL(ctx)-1)/17,{approx:true}),
   hit('W','w',1.60,'Lightning Field (4 s)','magic',(hp,maxHp,ctx)=>4*pick(L(35,110,6),r6(s.wRank))+APC(ctx)),
   hit('E','eSpell',2.00,'Thundering Blow','magic',(hp,maxHp,ctx)=>pick(L(.08,.22,6),r6(s.eSpellRank))*maxHp+BAD(ctx))];}},
 rumble:{id:'rumble',name:'Rumble',portrait:'Rumble',monogram:'RU',scales:['ap'],defaultAp:250,
  slots:['r','eSpell','q'],spellKeys:{r:'R',eSpell:'E',q:'Q'},spellNames:{R:'The Equalizer',E:'Electro Harpoon',Q:'Flamespitter'},slotLabels:{r:'The Equalizer',eSpell:'Electro Harpoon (×2)',q:'Flamespitter'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'rumbleHeat',label:'Danger Zone (enhanced) Flamespitter',values:['yes','no'],labels:['Enhanced (+50%)','Normal'],default:'yes'},{key:'rumbleR',label:'Seconds in The Equalizer',values:[0,1,2,3,5],default:2}],
  notes:'The Equalizer burn (120–280 + 48% AP per second), both Electro Harpoons (55–155 + 50% AP each) and a full Flamespitter (50–150 + 105% AP + 6–8% of your max HP, +50% in the Danger Zone) are modeled. The harpoons’ magic-resist shred is excluded.',
  events:(s)=>{const t=Number(opt(s,'rumbleR',2))||0;const h=opt(s,'rumbleHeat','yes')==='yes'?1.5:1;const ev=[];
   if(t>0)ev.push(hit('R','r',.30,'The Equalizer — '+t+' s','magic',(hp,maxHp,ctx)=>t*(pick(L3(120,280),s.rRank)+.48*APC(ctx))));
   ev.push(hit('E','eSpell',.60,'Electro Harpoon','magic',(hp,maxHp,ctx)=>pick(L(55,155),s.eSpellRank)+.50*APC(ctx)),
    hit('Q','q',1.20,'Flamespitter (3 s)','magic',(hp,maxHp,ctx)=>h*(pick(L(50,150),s.qRank)+1.05*APC(ctx)+pick(L(.06,.08),s.qRank)*maxHp)),
    hit('E2','eSpell',1.80,'Electro Harpoon — second','magic',(hp,maxHp,ctx)=>pick(L(55,155),s.eSpellRank)+.50*APC(ctx)));return ev;}},
 singed:{id:'singed',name:'Singed',portrait:'Singed',monogram:'SG',scales:['ap'],defaultAp:200,
  slots:['eSpell','q'],spellKeys:{eSpell:'E',q:'Q'},spellNames:{E:'Fling',Q:'Poison Trail'},slotLabels:{eSpell:'Fling',q:'Poison Trail'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'singedQ',label:'Seconds in Poison Trail',values:[2,4,6,8],default:4}],
  notes:'Fling (50–90 + 6–8% of your max HP + 55% AP) and Poison Trail (20–60 + 42.5% AP per second, for the seconds you choose) are modeled.',
  events:(s)=>{const t=Number(opt(s,'singedQ',4))||2;return [
   hit('E','eSpell',.30,'Fling','magic',(hp,maxHp,ctx)=>pick(L(50,90),s.eSpellRank)+pick(L(.06,.08),s.eSpellRank)*maxHp+.55*APC(ctx)),
   hit('Q','q',.30+t,'Poison Trail — '+t+' s','magic',(hp,maxHp,ctx)=>t*(pick(L(20,60),s.qRank)+.425*APC(ctx)))];}},
 teemo:{id:'teemo',name:'Teemo',portrait:'Teemo',monogram:'TM',scales:['ap'],defaultAp:250,
  slots:['r','q','eSpell'],spellKeys:{r:'R',q:'Q',eSpell:'E'},spellNames:{R:'Noxious Trap',Q:'Blinding Dart',E:'Toxic Shot'},slotLabels:{r:'Noxious Trap',q:'Blinding Dart',eSpell:'Toxic Shot attacks'},
  skillOrder:'QEWEEREQEQRQQWWRWW',
  options:[{key:'teemoShrooms',label:'Mushrooms you step on',values:[0,1,2,3],default:1},{key:'teemoAttacks',label:'Basic attacks on you',values:[1,2,4,6],default:4}],
  notes:'Noxious Trap mushrooms (200–450 + 50% AP each), Blinding Dart (80–260 + 70% AP), and basic attacks with Toxic Shot (9–65 + 5% bonus AD + 30% AP on-hit each, plus one 4-second poison: 24–120 + 10% bonus AD + 40% AP) are modeled.',
  events:(s)=>{const m=Number(opt(s,'teemoShrooms',1))||0;const n=Number(opt(s,'teemoAttacks',4))||1;const ev=[];
   if(m>0)ev.push(hit('R','r',.30,'Noxious Trap ×'+m,'magic',(hp,maxHp,ctx)=>m*(pick(L3(200,450),s.rRank)+.50*APC(ctx))));
   ev.push(hit('Q','q',.80,'Blinding Dart','magic',(hp,maxHp,ctx)=>pick(L(80,260),s.qRank)+.70*APC(ctx)));
   for(let i=0;i<n;i++){ev.push(hit(i?'P'+(i+1):'P','eSpell',1.2+.6*i,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{basicAttack:true,ability:false}));
    ev.push(hit(i?'E'+(i+1):'E','eSpell',1.21+.6*i,'Toxic Shot on-hit','magic',(hp,maxHp,ctx)=>pick(L(9,65),s.eSpellRank)+.05*BAD(ctx)+.30*APC(ctx),{ability:false}));}
   ev.push(hit('EP','eSpell',1.2+.6*n,'Toxic Shot poison (4 s)','magic',(hp,maxHp,ctx)=>pick(L(24,120),s.eSpellRank)+.10*BAD(ctx)+.40*APC(ctx),{ability:false}));return ev;}},
 quinn:{id:'quinn',name:'Quinn',portrait:'Quinn',monogram:'QN',scales:['bonusAd'],defaultBonusAd:120,
  slots:['q','eSpell','pSpell','r'],spellKeys:{q:'Q',eSpell:'E',pSpell:'P',r:'R'},spellNames:{Q:'Blinding Assault',E:'Vault',P:'Harrier',R:'Skystrike'},slotLabels:{q:'Blinding Assault',eSpell:'Vault',pSpell:'Harrier attacks',r:'Skystrike'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Blinding Assault (65–205 + 80–100% bonus AD + 50% AP), Vault (40–140 + 20% bonus AD), two Harrier-marked attacks (his attack + 15–120 by level; the bonus AD part of Harrier is excluded) and Skystrike (60–120 + 35% bonus AD) are modeled.',
  events:(s)=>[
   hit('Q','q',.30,'Blinding Assault','physical',(hp,maxHp,ctx)=>pick(L(65,205),s.qRank)+pick(L(.8,1),s.qRank)*BAD(ctx)+.50*APC(ctx)),
   hit('P','pSpell',.70,'Harrier attack','physical',(hp,maxHp,ctx)=>TAD(ctx)+15+105*(LVL(ctx)-1)/17,{basicAttack:true,ability:false}),
   hit('E','eSpell',1.10,'Vault','physical',(hp,maxHp,ctx)=>pick(L(40,140),s.eSpellRank)+.20*BAD(ctx)),
   hit('P2','pSpell',1.50,'Harrier attack','physical',(hp,maxHp,ctx)=>TAD(ctx)+15+105*(LVL(ctx)-1)/17,{basicAttack:true,ability:false}),
   hit('R','r',2.20,'Skystrike','physical',(hp,maxHp,ctx)=>pick(L3(60,120),s.rRank)+.35*BAD(ctx))]},
 kayle:{id:'kayle',name:'Kayle',portrait:'Kayle',monogram:'KY',scales:['ap'],defaultAp:300,
  slots:['r','q','eSpell'],spellKeys:{r:'R',q:'Q',eSpell:'E'},spellNames:{R:'Divine Judgment',Q:'Radiant Blast',E:'Starfire Spellblade'},slotLabels:{r:'Divine Judgment',q:'Radiant Blast',eSpell:'Starfire Spellblade + attacks'},
  skillOrder:'QWEEEREQEQRQQWWRWW',
  options:[{key:'kayleAttacks',label:'Basic attacks on you',values:[1,2,4,6],default:2}],
  notes:'Divine Judgment (200–400 + 100% bonus AD + 70% AP), Radiant Blast (60–180 + 60% bonus AD + 50% AP), the Starfire Spellblade strike (8–10% (+1.5% per 100 AP) of your missing HP) and basic attacks with the Starfire on-hit (15–35 + 10% bonus AD + 20% AP) are modeled. Her level 11+ fire waves are excluded.',
  events:(s)=>{const n=Number(opt(s,'kayleAttacks',2))||1;const oh=ctx=>pick(L(15,35),s.eSpellRank)+.10*BAD(ctx)+.20*APC(ctx);const ev=[
   hit('Q','q',.30,'Radiant Blast','magic',(hp,maxHp,ctx)=>pick(L(60,180),s.qRank)+.60*BAD(ctx)+.50*APC(ctx)),
   hit('E','eSpell',.80,'Starfire Spellblade strike','magic',(hp,maxHp,ctx)=>oh(ctx)+(pick(L(.08,.10),s.eSpellRank)+.015*APC(ctx)/100)*Math.max(0,maxHp-hp)),
   hit('EA','eSpell',.81,'Starfire Spellblade attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{basicAttack:true,ability:false})];
   for(let i=1;i<n;i++){ev.push(hit('P'+i,'eSpell',.8+.7*i,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{basicAttack:true,ability:false}),hit('E'+(i+1),'eSpell',.81+.7*i,'Starfire on-hit','magic',(hp,maxHp,ctx)=>oh(ctx),{ability:false}));}
   ev.push(hit('R','r',1.0+.7*n,'Divine Judgment','magic',(hp,maxHp,ctx)=>pick(L3(200,400),s.rRank)+BAD(ctx)+.70*APC(ctx)));return ev;}},
 akshan:{id:'akshan',name:'Akshan',portrait:'Akshan',monogram:'AK',scales:['bonusAd'],defaultBonusAd:100,
  slots:['q','eSpell','r'],spellKeys:{q:'Q',eSpell:'E',r:'R'},spellNames:{Q:'Avengerang',E:'Heroic Swing',R:'Comeuppance'},slotLabels:{q:'Avengerang (both ways)',eSpell:'Heroic Swing shots',r:'Comeuppance'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Avengerang out and back (45–165 + 70% bonus AD each), four Heroic Swing shots (12–48 + 25% AD each; bonus attack speed scaling excluded) and a full Comeuppance (5/6/7 bullets of 25–45 + 15% AD, up to ×3 by your missing health, +3% per 1% missing) are modeled.',
  events:(s)=>[
   hit('Q','q',.30,'Avengerang (out and back)','physical',(hp,maxHp,ctx)=>2*(pick(L(45,165),s.qRank)+.70*BAD(ctx))),
   hit('E','eSpell',1.00,'Heroic Swing — 4 shots','physical',(hp,maxHp,ctx)=>4*(pick(L(12,48),s.eSpellRank)+.25*TAD(ctx)),{approx:true}),
   hit('R','r',2.20,'Comeuppance (all bullets)','physical',(hp,maxHp,ctx)=>pick([5,6,7],s.rRank)*(pick(L3(25,45),s.rRank)+.15*TAD(ctx))*(1+Math.min(2,3*MISS(hp,maxHp))),{meditateEligible:false})]},
 ambessa:{id:'ambessa',name:'Ambessa',portrait:'Ambessa',monogram:'AB',scales:['bonusAd'],defaultBonusAd:100,
  slots:['eSpell','q','w','pSpell','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',pSpell:'P',r:'R'},spellNames:{E:'Lacerate',Q:'Cunning Sweep / Sundering Slam',W:'Repudiation',P:"Drakehound's Step",R:'Public Execution'},slotLabels:{eSpell:'Lacerate',q:'Sweep + Slam',w:'Repudiation',pSpell:'Empowered attacks',r:'Public Execution'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:"Lacerate (80–240 + 100% bonus AD total), edge-hit Cunning Sweep (40–120 + 60% bonus AD + 4–6% (+3% per 100 bonus AD) of your max HP), Sundering Slam (50–150 + 90% bonus AD + 4–6% (+4% per 100 bonus AD) of your max HP), Repudiation (50–150 + 50% bonus AD), two Drakehound's Step attacks (his attack + 5–25 by level + 20% bonus AD) and Public Execution (150–350 + 80% bonus AD) are modeled. Public Execution's 10–30% armor penetration is applied to all of them.",
  events:(s)=>{const pen=R(s,'r')>0?pick(L3(.10,.30),s.rRank):0;const x={armorPenPct:pen};const pa=(hp,maxHp,ctx)=>TAD(ctx)+5+20*(LVL(ctx)-1)/17+.20*BAD(ctx);return [
   hit('E','eSpell',.30,'Lacerate (both hits)','physical',(hp,maxHp,ctx)=>2*(pick(L(40,120),s.eSpellRank)+.50*BAD(ctx)),x),
   hit('P','pSpell',.70,"Drakehound's Step attack",'physical',pa,{...x,basicAttack:true,ability:false}),
   hit('Q','q',1.00,'Cunning Sweep (edge)','physical',(hp,maxHp,ctx)=>pick(L(40,120),s.qRank)+.60*BAD(ctx)+(pick(L(.04,.06),s.qRank)+.03*BAD(ctx)/100)*maxHp,x),
   hit('Q2','q',1.60,'Sundering Slam (edge)','physical',(hp,maxHp,ctx)=>pick(L(50,150),s.qRank)+.90*BAD(ctx)+(pick(L(.04,.06),s.qRank)+.04*BAD(ctx)/100)*maxHp,x),
   hit('P2','pSpell',2.00,"Drakehound's Step attack",'physical',pa,{...x,basicAttack:true,ability:false}),
   hit('W','w',2.40,'Repudiation','physical',(hp,maxHp,ctx)=>pick(L(50,150),s.wRank)+.50*BAD(ctx),x),
   hit('R','r',3.00,'Public Execution','physical',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+.80*BAD(ctx),x)];}},
 galio:{id:'galio',name:'Galio',portrait:'Galio',monogram:'GA',scales:['ap'],defaultAp:250,
  slots:['r','eSpell','q','w'],spellKeys:{r:'R',eSpell:'E',q:'Q',w:'W'},spellNames:{R:"Hero's Entrance",E:'Justice Punch',Q:'Winds of War',W:'Shield of Durand'},slotLabels:{r:"Hero's Entrance",eSpell:'Justice Punch',q:'Winds of War + tornado',w:'Shield of Durand (full)'},
  skillOrder:'QWEQQRQEQEREEWWRWW',
  options:[{key:'galioMr',label:'Galio bonus magic resist',values:[0,25,50,100,150],default:50}],
  notes:"Hero's Entrance (150–350 + 70% AP + 100% bonus MR), Justice Punch (100–240 + 100% AP), Winds of War (70–210 + 70% AP, plus the 2-second tornado: 8% (+4% per 100 AP) of your max HP) and a fully charged Shield of Durand (60–180 + 90% AP) are modeled. Colossal Smash is excluded.",
  events:(s)=>{const mr=Number(opt(s,'galioMr',50))||0;return [
   hit('R','r',.30,"Hero's Entrance",'magic',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+.70*APC(ctx)+mr),
   hit('E','eSpell',1.00,'Justice Punch','magic',(hp,maxHp,ctx)=>pick(L(100,240),s.eSpellRank)+APC(ctx)),
   hit('Q','q',1.50,'Winds of War','magic',(hp,maxHp,ctx)=>pick(L(70,210),s.qRank)+.70*APC(ctx)),
   hit('Q2','q',2.50,'Winds of War tornado (2 s)','magic',(hp,maxHp,ctx)=>(.08+.04*APC(ctx)/100)*maxHp),
   hit('W','w',3.00,'Shield of Durand (full charge)','magic',(hp,maxHp,ctx)=>pick(L(60,180),s.wRank)+.90*APC(ctx))];}},
 naafiri:{id:'naafiri',name:'Naafiri',portrait:'Naafiri',monogram:'NF',scales:['bonusAd'],defaultBonusAd:100,
  options:[{key:'naafiriPack',label:'Attacks by each Packmate',values:[0,1,2,3,4],default:2,hint:'Her hits command every Packmate to attack you; they attack at her attack speed.'}],slots:['r','eSpell','q'],spellKeys:{r:'R',eSpell:'E',q:'Q'},spellNames:{R:"Hound's Pursuit",E:'Eviscerate',Q:'Darkin Daggers'},slotLabels:{r:"Hound's Pursuit",eSpell:'Eviscerate',q:'Darkin Daggers (×2)'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:"Hound's Pursuit (125–275 + 100% bonus AD), Eviscerate dash and flurry (75–215 + 120% bonus AD), and two Darkin Daggers (70–190 + 100% bonus AD with the bleed, the second adding at least 30–80 + 40% bonus AD) are modeled. Packmates (2–5 by level) are added: each attack deals 10–20 by level + 4% bonus AD (the wiki marks this as a placeholder formula, so it is an estimate). Her Packmates were previously excluded, so treat her total as a lower bound.",
  events:(s)=>[
   hit('R','r',.30,"Hound's Pursuit",'physical',(hp,maxHp,ctx)=>pick(L3(125,275),s.rRank)+BAD(ctx)),
   hit('E','eSpell',.70,'Eviscerate','physical',(hp,maxHp,ctx)=>pick(L(75,215),s.eSpellRank)+1.20*BAD(ctx)),
   hit('Q','q',1.00,'Darkin Daggers (hit + bleed)','physical',(hp,maxHp,ctx)=>pick(L(70,190),s.qRank)+BAD(ctx)),
   hit('Q2','q',2.00,'Darkin Daggers — second (on bleed)','physical',(hp,maxHp,ctx)=>pick(L(35,55),s.qRank)+.20*BAD(ctx)+pick(L(30,80),s.qRank)+.40*BAD(ctx),{approx:true}),
   ...((Number(opt(s,'naafiriPack',2))||0)>0?[hit('PK','q',2.10,'Packmate attacks','physical',(hp,maxHp,ctx)=>{const L0=LVL(ctx),n=L0>=15?5:L0>=12?4:L0>=9?3:2;return n*(Number(opt(s,'naafiriPack',2))||0)*(byLevel(10,20,L0)+.04*BAD(ctx));},{ability:false,approx:true})]:[])]},
 ivern:{id:'ivern',name:'Ivern',portrait:'Ivern',monogram:'IV',scales:['ap'],defaultAp:150,
  slots:['q','eSpell','w','r'],spellKeys:{q:'Q',eSpell:'E',w:'W',r:'R'},spellNames:{Q:'Rootcaller',E:'Triggerseed',W:'Brushmaker',R:'Daisy!'},slotLabels:{q:'Rootcaller',eSpell:'Triggerseed',w:'Brushmaker attacks',r:'Daisy'},
  options:[{key:'daisySec',label:'Seconds Daisy attacks you',values:[2,3,4,6],default:3}],
  skillOrder:'EQWEEREQEQRQQWWRWW',
  notes:'Rootcaller (80–260 + 80% AP), Triggerseed (70–150 + 80% AP) and two Brushmaker-empowered attacks (20–60 + 30% AP each on top of his attack) are modeled. With R, Daisy’s attacks (70–130 + 15% AP physical, 0.975–1.2 a second by R rank) are added for the seconds you choose; her shockwave knock-up is not counted.',
  events:(s)=>[
   hit('Q','q',.30,'Rootcaller','magic',(hp,maxHp,ctx)=>pick(L(80,260),s.qRank)+.80*APC(ctx)),
   hit('E','eSpell',1.00,'Triggerseed','magic',(hp,maxHp,ctx)=>pick(L(70,150),s.eSpellRank)+.80*APC(ctx)),
   hit('W','w',1.40,'Brushmaker attacks (×2)','magic',(hp,maxHp,ctx)=>2*(pick(L(20,60),s.wRank)+.30*APC(ctx))),
   hit('P','w',1.41,'Two basic attacks','physical',(hp,maxHp,ctx)=>2*TAD(ctx),{basicAttack:true,ability:false}),
   ...(()=>{const sec=Number(opt(s,'daisySec',3))||3,r=Math.max(1,Math.min(3,R(s,'r')));return R(s,'r')>0?[hit('R','r',1.0+sec/2,'Daisy attacks ('+sec+' s)','physical',(hp,maxHp,ctx)=>Math.floor(sec*[.975,1.0875,1.2][r-1])*(pick(L3(70,130),s.rRank)+.15*APC(ctx)),{ability:false,approx:true})]:[];})()]},
 nunuwillump:{id:'nunuwillump',name:'Nunu & Willump',portrait:'Nunu',monogram:'NU',scales:['ap'],defaultAp:150,
  slots:['w','eSpell','q','r'],spellKeys:{w:'W',eSpell:'E',q:'Q',r:'R'},spellNames:{W:'Biggest Snowball Ever!',E:'Snowball Barrage',Q:'Consume',R:'Absolute Zero'},slotLabels:{w:'Biggest Snowball',eSpell:'Snowball Barrage',q:'Consume',r:'Absolute Zero'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'nunuHp',label:'Nunu bonus health',values:[0,500,1000,1500,2000],default:1000},{key:'nunuR',label:'Absolute Zero charge',values:['full','half','none'],labels:['Full channel','Half channel','Not used'],default:'half'}],
  notes:'A full-size Biggest Snowball Ever! (180–360 + 150% AP), all nine Snowball Barrage hits with the root burst (135–405 + 135% AP, then 20–60 + 80% AP), Consume (60–220 + 65% AP + 5% bonus health) and Absolute Zero (up to 750–1450 + 300% AP, scaled by your chosen channel) are modeled.',
  events:(s)=>{const bhp=Number(opt(s,'nunuHp',1000))||0;const rc={full:1,half:.5,none:0}[opt(s,'nunuR','half')];const ev=[
   hit('W','w',.30,'Biggest Snowball Ever!','magic',(hp,maxHp,ctx)=>pick(L(180,360),s.wRank)+1.50*APC(ctx)),
   hit('E','eSpell',1.00,'Snowball Barrage (9 hits)','magic',(hp,maxHp,ctx)=>9*(pick(L(15,45),s.eSpellRank)+.12*APC(ctx)),{approx:true}),
   hit('E2','eSpell',1.60,'Snowball Barrage root burst','magic',(hp,maxHp,ctx)=>pick(L(20,60),s.eSpellRank)+.80*APC(ctx)),
   hit('Q','q',1.90,'Consume','magic',(hp,maxHp,ctx)=>pick(L(60,220),s.qRank)+.65*APC(ctx)+.05*bhp)];
   if(rc>0)ev.push(hit('R','r',2.20+3*rc,'Absolute Zero ('+(rc===1?'full':'half')+' channel)','magic',(hp,maxHp,ctx)=>rc*(pick(L3(750,1450),s.rRank)+3*APC(ctx))));return ev;}},
 /* ---------------- v2.1 batch 10 (marksmen, enchanters and newest champions) ---------------- */
 corki:{id:'corki',name:'Corki',portrait:'Corki',monogram:'CK',scales:['bonusAd','ap'],defaultBonusAd:150,defaultAp:0,
  slots:['q','r','eSpell','pSpell','w'],spellKeys:{q:'Q',r:'R',eSpell:'E',pSpell:'P',w:'W'},spellNames:{Q:'Phosphorus Bomb',R:'Missile Barrage',E:'Gatling Gun',P:'Basic attacks',W:'Valkyrie'},slotLabels:{q:'Phosphorus Bomb',r:'Missile Barrage',eSpell:'Gatling Gun',pSpell:'Basic attacks',w:'Valkyrie burn'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'corkiMissiles',label:'Missile Barrage rockets on you',values:[1,2,3,4],default:2},{key:'critChance',label:'Crit chance',values:[0,25,50,75,100],labels:['0%','25%','50%','75%','100%'],default:50},{key:'attacks',label:'Basic attacks on you',values:[0,2,4,6],default:3},{key:'corkiW',label:'Seconds in the Valkyrie trail',values:[0,0.5,1,1.5,2.5],default:1}],
  notes:'Phosphorus Bomb (60–240 + 125% bonus AD + 100% AP), Missile Barrage rockets (100–280 + 90% bonus AD each), the full Gatling Gun (80–280 + 240% bonus AD), basic attacks at the average crit (175% crit damage × your chosen crit chance) and the Valkyrie burn (30–90 + 40% bonus AD + 30% AP per half second, for the seconds you choose) are modeled. His attacks are treated as fully physical, and the Gatling Gun resist shred is excluded.',
  events:(s)=>{const m=Number(opt(s,'corkiMissiles',2))||1;const c=(Number(opt(s,'critChance',50))||0)/100;const n=Number(opt(s,'attacks',3))||0;const ev=[
   hit('Q','q',.30,'Phosphorus Bomb','magic',(hp,maxHp,ctx)=>pick(L(60,240),s.qRank)+1.25*BAD(ctx)+APC(ctx)),
   hit('R','r',.60,'Missile Barrage ×'+m,'physical',(hp,maxHp,ctx)=>m*(pick(L3(100,280),s.rRank)+.90*BAD(ctx))),
   hit('E','eSpell',1.00,'Gatling Gun (full)','physical',(hp,maxHp,ctx)=>pick(L(80,280),s.eSpellRank)+2.40*BAD(ctx))];
   for(let i=0;i<n;i++)ev.push(hit(i?'P'+(i+1):'P','pSpell',1.2+.6*i,'Basic attack (average crit)','physical',(hp,maxHp,ctx)=>TAD(ctx)*(1+.75*c),{basicAttack:true,ability:false,approx:true}));
   const wt=Math.round(2*(Number(opt(s,'corkiW',1))||0));if(wt>0)ev.push(hit('W','w',1.4+.6*n,'Valkyrie burn ('+wt+' ticks)','magic',(hp,maxHp,ctx)=>wt*(pick(L(30,90),s.wRank)+.40*BAD(ctx)+.30*APC(ctx))));return ev;}},
 kalista:{id:'kalista',name:'Kalista',portrait:'Kalista',monogram:'KA',scales:['bonusAd'],defaultBonusAd:120,
  slots:['pSpell','q','eSpell'],spellKeys:{pSpell:'P',q:'Q',eSpell:'E'},spellNames:{P:'Basic attacks',Q:'Pierce',E:'Rend'},slotLabels:{pSpell:'Basic attacks',q:'Pierce',eSpell:'Rend'},
  skillOrder:'EQWEEREQEQRQQWWRWW',
  options:[{key:'kalistaSpears',label:'Rend spears in you',values:[2,4,6,8,10],default:6}],
  notes:'Basic attacks (one spear each), Pierce (10–270 + 105% AD, one spear) and Rend (5–45 + 70% AD + 65% AP for the first spear, then 7–35 + 20–50% AD + 50% AP per extra spear) are modeled.',
  events:(s)=>{const sp=Number(opt(s,'kalistaSpears',6))||2;const hasQ=R(s,'q')>0;const n=Math.max(0,sp-(hasQ?1:0));const ev=[];
   for(let i=0;i<n;i++)ev.push(hit(i?'P'+(i+1):'P','pSpell',.3+.55*i,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{basicAttack:true,ability:false}));
   ev.push(hit('Q','q',.3+.55*n,'Pierce','physical',(hp,maxHp,ctx)=>pick(L(10,270),s.qRank)+1.05*TAD(ctx)),
    hit('E','eSpell',.6+.55*n,'Rend — '+sp+' spears','physical',(hp,maxHp,ctx)=>pick(L(5,45),s.eSpellRank)+.70*TAD(ctx)+.65*APC(ctx)+(sp-1)*(pick(L(7,35),s.eSpellRank)+pick(L(.20,.50),s.eSpellRank)*TAD(ctx)+.50*APC(ctx)),{meditateEligible:false}));return ev;}},
 kogmaw:{id:'kogmaw',name:"Kog'Maw",portrait:'KogMaw',monogram:'KM',scales:['bonusAd','ap'],defaultBonusAd:60,defaultAp:100,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Void Ooze',Q:'Caustic Spittle',W:'Bio-Arcane Barrage',R:'Living Artillery'},slotLabels:{eSpell:'Void Ooze',q:'Caustic Spittle',w:'Barrage attacks',r:'Living Artillery'},
  skillOrder:'WQEWWRWQWQRQQEEREE',
  options:[{key:'kogAttacks',label:'Bio-Arcane Barrage attacks on you',values:[2,4,6,8,10],default:6},{key:'kogR',label:'Living Artillery hits',values:[0,1,2,3],default:1}],
  notes:'Void Ooze (70–230 + 65% AP), Caustic Spittle (80–260 + 90% AP), Bio-Arcane Barrage attacks (his attack + 3–6% (+1.5% per 100 AP) of your max HP as magic each) and Living Artillery (100–180 + 75% bonus AD + 35–45% AP, up to double by your missing health, full below 40%) are modeled. Caustic Spittle’s resist shred is excluded.',
  events:(s)=>{const n=Number(opt(s,'kogAttacks',6))||1;const r=Number(opt(s,'kogR',1))||0;const ev=[
   hit('E','eSpell',.30,'Void Ooze','magic',(hp,maxHp,ctx)=>pick(L(70,230),s.eSpellRank)+.65*APC(ctx)),
   hit('Q','q',.70,'Caustic Spittle','magic',(hp,maxHp,ctx)=>pick(L(80,260),s.qRank)+.90*APC(ctx))];
   for(let i=0;i<n;i++){const t=1.0+.45*i;ev.push(hit(i?'P'+(i+1):'P','w',t,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{basicAttack:true,ability:false}),
    hit(i?'W'+(i+1):'W','w',t+.01,'Bio-Arcane Barrage on-hit','magic',(hp,maxHp,ctx)=>(pick(L(.03,.06),s.wRank)+.015*APC(ctx)/100)*maxHp,{ability:false}));}
   for(let i=0;i<r;i++)ev.push(hit(i?'R'+(i+1):'R','r',1.2+.45*n+.6*i,'Living Artillery','magic',(hp,maxHp,ctx)=>(pick(L3(100,180),s.rRank)+.75*BAD(ctx)+pick(L3(.35,.45),s.rRank)*APC(ctx))*(1+Math.min(1,MISS(hp,maxHp)/.6))));return ev;}},
 nilah:{id:'nilah',name:'Nilah',portrait:'Nilah',monogram:'NL',scales:['bonusAd'],defaultBonusAd:120,
  slots:['eSpell','q','pSpell','r'],spellKeys:{eSpell:'E',q:'Q',pSpell:'P',r:'R'},spellNames:{E:'Slipstream',Q:'Formless Blade',P:'Basic attacks',R:'Apotheosis'},slotLabels:{eSpell:'Slipstream',q:'Formless Blade',pSpell:'Basic attacks',r:'Apotheosis (full)'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'critChance',label:'Crit chance',values:[0,25,50,75,100],labels:['0%','25%','50%','75%','100%'],default:50},{key:'attacks',label:'Basic attacks on you',values:[0,2,4,6],default:3}],
  notes:'Slipstream (60–100 + 20% bonus AD), Formless Blade (0–40 + 100% AD; its crit scaling is averaged), basic attacks at the average crit and a full Apotheosis (185–465 + 140% bonus AD) are modeled.',
  events:(s)=>{const c=(Number(opt(s,'critChance',50))||0)/100;const n=Number(opt(s,'attacks',3))||0;const ev=[
   hit('E','eSpell',.20,'Slipstream','physical',(hp,maxHp,ctx)=>pick(L(60,100),s.eSpellRank)+.20*BAD(ctx)),
   hit('Q','q',.50,'Formless Blade','physical',(hp,maxHp,ctx)=>(pick(L(0,40),s.qRank)+TAD(ctx))*(1+.91*c),{approx:true})];
   for(let i=0;i<n;i++)ev.push(hit(i?'P'+(i+1):'P','pSpell',.9+.6*i,'Basic attack (average crit)','physical',(hp,maxHp,ctx)=>TAD(ctx)*(1+.75*c),{basicAttack:true,ability:false,approx:true}));
   ev.push(hit('R','r',1.0+.6*n,'Apotheosis (spin + burst)','physical',(hp,maxHp,ctx)=>pick(L3(185,465),s.rRank)+1.40*BAD(ctx)));return ev;}},
 sivir:{id:'sivir',name:'Sivir',portrait:'Sivir',monogram:'SV',scales:['bonusAd'],defaultBonusAd:150,
  slots:['q','pSpell'],spellKeys:{q:'Q',pSpell:'P'},spellNames:{Q:'Boomerang Blade',P:'Basic attacks'},slotLabels:{q:'Boomerang Blade (both ways)',pSpell:'Basic attacks'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'critChance',label:'Crit chance',values:[0,25,50,75,100],labels:['0%','25%','50%','75%','100%'],default:50},{key:'attacks',label:'Basic attacks on you',values:[0,2,4,6,8],default:4}],
  notes:'Boomerang Blade out and back (60–160 + 70% bonus AD + 60% AP each way) and basic attacks at the average crit (175% × your chosen crit chance) are modeled. Ricochet bounces only matter in teamfights, so they are excluded.',
  events:(s)=>{const c=(Number(opt(s,'critChance',50))||0)/100;const n=Number(opt(s,'attacks',4))||0;const ev=[
   hit('Q','q',.30,'Boomerang Blade (out and back)','physical',(hp,maxHp,ctx)=>2*(pick(L(60,160),s.qRank)+.70*BAD(ctx)+.60*APC(ctx)))];
   for(let i=0;i<n;i++)ev.push(hit(i?'P'+(i+1):'P','pSpell',.8+.55*i,'Basic attack (average crit)','physical',(hp,maxHp,ctx)=>TAD(ctx)*(1+.75*c),{basicAttack:true,ability:false,approx:true}));
   return ev;}},
 smolder:{id:'smolder',name:'Smolder',portrait:'Smolder',monogram:'SM',scales:['bonusAd'],defaultBonusAd:120,
  slots:['w','q','r','eSpell'],spellKeys:{w:'W',q:'Q',r:'R',eSpell:'E'},spellNames:{W:'Achooo!',Q:'Super Scorcher Breath',R:'MMOOOMMMM!',E:'Flap, Flap, Flap'},slotLabels:{w:'Achooo!',q:'Super Scorcher Breath (×3)',r:'MMOOOMMMM!',eSpell:'Flap, Flap, Flap'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'smolderStacks',label:'Dragon Practice stacks',values:[0,125,225,400,600],default:125},{key:'critChance',label:'Crit chance',values:[0,25,50,75,100],labels:['0%','25%','50%','75%','100%'],default:25}],
  notes:'Achooo! (85–225 + 110% bonus AD + 80% AP on a champion hit), three Super Scorcher Breaths (60–100 + 130% bonus AD, its 0–75% crit scaling averaged; at 225+ stacks each also burns for 2.5% per 100 bonus AD (+0.5% per 100 stacks) of your max HP as true damage, counted once), MMOOOMMMM! (150–350 + 100% bonus AD + 100% AP) and Flap, Flap, Flap’s minimum (50–150 + 150% AD) are modeled.',
  events:(s)=>{const st=Number(opt(s,'smolderStacks',125))||0;const c=(Number(opt(s,'critChance',25))||0)/100;const ev=[
   hit('W','w',.30,'Achooo!','physical',(hp,maxHp,ctx)=>pick(L(85,225),s.wRank)+1.10*BAD(ctx)+.80*APC(ctx))];
   for(let i=0;i<3;i++){ev.push(hit(i?'Q'+(i+1):'Q','q',.8+.9*i,'Super Scorcher Breath','physical',(hp,maxHp,ctx)=>(pick(L(60,100),s.qRank)+1.30*BAD(ctx))*(1+.75*c),{approx:c>0}));
    if(st>=225&&i===0)ev.push(hit('QB','q',.81+.9*i,'Super Scorcher burn (3 s)','true',(hp,maxHp,ctx)=>(.025*BAD(ctx)/100+.005*st/100)*maxHp,{meditateEligible:false}));}
   ev.push(hit('R','r',3.20,'MMOOOMMMM!','physical',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+BAD(ctx)+APC(ctx)),
    hit('E','eSpell',3.60,'Flap, Flap, Flap (5 hits)','physical',(hp,maxHp,ctx)=>pick(L(50,150),s.eSpellRank)+1.50*TAD(ctx)));return ev;}},
 aphelios:{id:'aphelios',name:'Aphelios',portrait:'Aphelios',monogram:'AP',scales:['bonusAd'],defaultBonusAd:150,
  slots:['q','r','pSpell'],spellKeys:{q:'Q',r:'R',pSpell:'P'},spellNames:{Q:'Weapon ability',R:'Moonlight Vigil',P:'Basic attacks'},slotLabels:{q:'Weapon ability',r:'Moonlight Vigil',pSpell:'Basic attacks'},
  skillOrder:'QWEQQRQEQEREEWWRWW',
  options:[{key:'apheliosQ',label:'Weapon ability used',values:['moonshot','onslaught'],labels:['Calibrum: Moonshot','Severum: Onslaught (6 attacks)'],default:'moonshot'},{key:'critChance',label:'Crit chance',values:[0,25,50,75,100],labels:['0%','25%','50%','75%','100%'],default:50},{key:'attacks',label:'Basic attacks on you',values:[0,2,4,6],default:3}],
  notes:'Moonshot (80–170 by level + 42–60% bonus AD + 100% AP) or Onslaught (six hits of 20–41% AD), Moonlight Vigil (125–225 + 20% bonus AD + 100% AP, plus one main-weapon attack) and basic attacks at the average crit are modeled. His weapon passives (Infernum, Gravitum, Crescendum and the Calibrum mark) are excluded, so treat his total as a lower bound.',
  events:(s)=>{const st=(arr,ctx)=>arr[Math.min(6,Math.floor((LVL(ctx)-1)/2))];const c=(Number(opt(s,'critChance',50))||0)/100;const n=Number(opt(s,'attacks',3))||0;const ev=[];
   if(opt(s,'apheliosQ','moonshot')==='moonshot')ev.push(hit('Q','q',.30,'Moonshot','physical',(hp,maxHp,ctx)=>st(L(80,170,7),ctx)+st(L(.42,.60,7),ctx)*BAD(ctx)+APC(ctx)));
   else ev.push(hit('Q','q',.30,'Onslaught (6 hits)','physical',(hp,maxHp,ctx)=>6*st(L(.20,.41,7),ctx)*TAD(ctx)*(1+.75*c),{approx:true}));
   ev.push(hit('R','r',1.00,'Moonlight Vigil','physical',(hp,maxHp,ctx)=>steps([[1,125],[11,175],[16,225]],ctx)+.20*BAD(ctx)+APC(ctx)),
    hit('R2','r',1.30,'Moonlight Vigil attack','physical',(hp,maxHp,ctx)=>TAD(ctx)*(1+.75*c),{basicAttack:true,approx:true}));
   for(let i=0;i<n;i++)ev.push(hit(i?'P'+(i+1):'P','pSpell',1.7+.6*i,'Basic attack (average crit)','physical',(hp,maxHp,ctx)=>TAD(ctx)*(1+.75*c),{basicAttack:true,ability:false,approx:true}));
   return ev;}},
 zeri:{id:'zeri',name:'Zeri',portrait:'Zeri',monogram:'ZR',scales:['bonusAd','ap'],defaultBonusAd:120,defaultAp:0,
  slots:['r','w','q'],spellKeys:{r:'R',w:'W',q:'Q'},spellNames:{R:'Lightning Crash',W:'Ultrashock Laser',Q:'Burst Fire'},slotLabels:{r:'Lightning Crash',w:'Ultrashock Laser',q:'Burst Fire shots'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'zeriShots',label:'Burst Fire shots on you',values:[2,4,6,8],default:5},{key:'critChance',label:'Crit chance',values:[0,25,50,75,100],labels:['0%','25%','50%','75%','100%'],default:50}],
  notes:'Lightning Crash (150–350 + 60% bonus AD + 110% AP), Ultrashock Laser (30–190 + 100% AD + 50% AP) and Burst Fire shots (22–38 + 102–110% AD each, average crit, plus 22–30 + 20% AP magic from Spark Surge when she has ranked E) are modeled.',
  events:(s)=>{const n=Number(opt(s,'zeriShots',5))||1;const c=(Number(opt(s,'critChance',50))||0)/100;const sparks=R(s,'eSpell')>0;const ev=[
   hit('R','r',.30,'Lightning Crash','magic',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+.60*BAD(ctx)+1.10*APC(ctx)),
   hit('W','w',.70,'Ultrashock Laser','physical',(hp,maxHp,ctx)=>pick(L(30,190),s.wRank)+TAD(ctx)+.50*APC(ctx))];
   for(let i=0;i<n;i++){ev.push(hit(i?'Q'+(i+1):'Q','q',1.1+.5*i,'Burst Fire (average crit)','physical',(hp,maxHp,ctx)=>(pick(L(22,38),s.qRank)+pick(L(1.02,1.10),s.qRank)*TAD(ctx))*(1+.75*c),{basicAttack:true,approx:true}));
    if(sparks)ev.push(hit(i?'E'+(i+1):'E','q',1.11+.5*i,'Spark Surge bonus','magic',(hp,maxHp,ctx)=>pick(L(22,30),s.eSpellRank)+.20*APC(ctx),{ability:false}));}
   return ev;}},
 yunara:{id:'yunara',name:'Yunara',portrait:'Yunara',monogram:'YU',scales:['bonusAd'],defaultBonusAd:130,
  slots:['w','r','q','pSpell'],spellKeys:{w:'W',r:'R',q:'Q',pSpell:'P'},spellNames:{W:'Arc of Judgment',R:"Arc of Ruin (in Transcend One's Self)",Q:'Cultivation of Spirit',P:'Basic attacks'},slotLabels:{w:'Arc of Judgment',r:'Arc of Ruin',q:'Cultivation on-hit',pSpell:'Basic attacks'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  options:[{key:'critChance',label:'Crit chance',values:[0,25,50,75,100],labels:['0%','25%','50%','75%','100%'],default:50},{key:'attacks',label:'Basic attacks on you',values:[2,4,6,8],default:4}],
  notes:"Arc of Judgment (55–215 + 85% bonus AD + 50% AP, plus 60% more if you stay in it), Arc of Ruin during Transcend One's Self (160–480 + 120% bonus AD + 75% AP), basic attacks at the average crit and Cultivation of Spirit's on-hit (3–23 + 20% AP, doubled while active) are modeled.",
  events:(s)=>{const c=(Number(opt(s,'critChance',50))||0)/100;const n=Number(opt(s,'attacks',4))||1;const ev=[
   hit('W','w',.30,'Arc of Judgment','magic',(hp,maxHp,ctx)=>1.6*(pick(L(55,215),s.wRank)+.85*BAD(ctx)+.50*APC(ctx)),{approx:true})];
   for(let i=0;i<n;i++){ev.push(hit(i?'P'+(i+1):'P','pSpell',.8+.5*i,'Basic attack (average crit)','physical',(hp,maxHp,ctx)=>TAD(ctx)*(1+.75*c),{basicAttack:true,ability:false,approx:true}));
    ev.push(hit(i?'Q'+(i+1):'Q','q',.81+.5*i,'Cultivation of Spirit on-hit','magic',(hp,maxHp,ctx)=>2*(pick(L(3,23),s.qRank)+.20*APC(ctx)),{ability:false}));}
   ev.push(hit('R','r',1.0+.5*n,'Arc of Ruin','magic',(hp,maxHp,ctx)=>pick(L3(160,480),s.rRank)+1.20*BAD(ctx)+.75*APC(ctx)));return ev;}},
 locke:{id:'locke',name:'Locke',portrait:'Locke',monogram:'LO',scales:['ap'],defaultAp:250,
  slots:['eSpell','q','pSpell','r'],spellKeys:{eSpell:'E',q:'Q',pSpell:'P',r:'R'},spellNames:{E:'Ashen Pursuit',Q:'Ritual Nails',P:'Silver Stake',R:'Purgatory'},slotLabels:{eSpell:'Ashen Pursuit',q:'Ritual Nails',pSpell:'Silver Stake attacks',r:'Purgatory'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'lockeNails',label:'Ritual Nails that hit you',values:[1,2,3],default:3},{key:'attacks',label:'Basic attacks on you',values:[0,1,2,4],default:2}],
  notes:'Ashen Pursuit blink and dash (80–220 + 90% AP), Ritual Nails (40–72 + 20% AP per nail; the bonus from stacking nails is excluded), basic attacks with Silver Stake (5–40 by level + 10% AP, up to double by your missing health, full at 70% missing) and Purgatory (150–300 + 60% AP; it executes if it leaves you below 10–12% max HP) are modeled.',
  events:(s)=>{const k=Number(opt(s,'lockeNails',3))||1;const n=Number(opt(s,'attacks',2))||0;const ev=[
   hit('E','eSpell',.30,'Ashen Pursuit','magic',(hp,maxHp,ctx)=>pick(L(80,220),s.eSpellRank)+.90*APC(ctx))];
   for(let i=0;i<k;i++)ev.push(hit(i?'Q'+(i+1):'Q','q',.7+.4*i,'Ritual Nail','magic',(hp,maxHp,ctx)=>pick(L(40,72),s.qRank)+.20*APC(ctx),{approx:true}));
   for(let i=0;i<n;i++){const t=.9+.4*k+.6*i;ev.push(hit(i?'A'+(i+1):'A','pSpell',t,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{basicAttack:true,ability:false}),
    hit(i?'P'+(i+1):'P','pSpell',t+.01,'Silver Stake on-hit','magic',(hp,maxHp,ctx)=>(5+35*(LVL(ctx)-1)/17+.10*APC(ctx))*(1+Math.min(1,MISS(hp,maxHp)/.7)),{ability:false}));}
   ev.push(hit('R','r',1.3+.4*k+.6*n,'Purgatory','magic',(hp,maxHp,ctx)=>{const d=pick(L3(150,300),s.rRank)+.60*APC(ctx);return Math.max(0,hp)-d<pick([.10,.11,.12],s.rRank)*maxHp?99999:d;},{approx:true,meditateEligible:false}));return ev;}},
 zaahen:{id:'zaahen',name:'Zaahen',portrait:'Zaahen',monogram:'ZH',scales:['bonusAd'],defaultBonusAd:100,
  slots:['eSpell','q','w','r'],spellKeys:{eSpell:'E',q:'Q',w:'W',r:'R'},spellNames:{E:'Aureate Rush',Q:'The Darkin Glaive',W:'Dreaded Return',R:'Grim Deliverance'},slotLabels:{eSpell:'Aureate Rush',q:'The Darkin Glaive',w:'Dreaded Return',r:'Grim Deliverance'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Aureate Rush (40–120 + 50% bonus AD), The Darkin Glaive (15–75 + 100% AD + 20–40% bonus AD over two hits), both Dreaded Return hits (70–230 + 80% bonus AD) and Grim Deliverance (250–550 + 200% bonus AD) are modeled. Grim Deliverance’s 10–30% armor penetration is applied to all of them. Aureate Rush’s empowered version and Determination stacks are excluded; enter his bonus AD including Determination.',
  events:(s)=>{const x={armorPenPct:R(s,'r')>0?pick(L3(.10,.30),s.rRank):0};return [
   hit('E','eSpell',.30,'Aureate Rush','physical',(hp,maxHp,ctx)=>pick(L(40,120),s.eSpellRank)+.50*BAD(ctx),x),
   hit('Q','q',.80,'The Darkin Glaive (2 hits)','physical',(hp,maxHp,ctx)=>pick(L(15,75),s.qRank)+TAD(ctx)+pick(L(.20,.40),s.qRank)*BAD(ctx),{...x,basicAttack:true}),
   hit('W','w',1.40,'Dreaded Return (both hits)','physical',(hp,maxHp,ctx)=>pick(L(70,230),s.wRank)+.80*BAD(ctx),x),
   hit('R','r',2.00,'Grim Deliverance','physical',(hp,maxHp,ctx)=>pick(L3(250,550),s.rRank)+2.00*BAD(ctx),x)];}},
 bard:{id:'bard',name:'Bard',portrait:'Bard',monogram:'BD',scales:['ap'],defaultAp:100,
  slots:['q','pSpell'],spellKeys:{q:'Q',pSpell:'P'},spellNames:{Q:'Cosmic Binding',P:'Meep attacks'},slotLabels:{q:'Cosmic Binding',pSpell:'Meep attacks'},
  options:[{key:'bardChimes',label:'Chimes collected',values:[0,5,10,15,20,30,40,60],default:10},{key:'bardMeeps',label:'Meep attacks on you',values:[1,2,3],default:1}],
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'Cosmic Binding (80–260 + 100% AP) is modeled. Meep attacks (30 + 6 per 5 chimes + 40% AP each) are added for the chimes and attacks you choose; the attack’s own physical damage is not counted. Tempered Fate stops time but deals no damage.',
  events:(s)=>{const ch=Number(opt(s,'bardChimes',10))||0,m=Number(opt(s,'bardMeeps',1))||1;return [hit('Q','q',.30,'Cosmic Binding','magic',(hp,maxHp,ctx)=>pick(L(80,260),s.qRank)+APC(ctx)),
   hit('P','pSpell',1.20,'Meep attacks ('+m+')','magic',(hp,maxHp,ctx)=>m*(30+6*Math.floor(ch/5)+.40*APC(ctx)),{ability:false})];}},
 braum:{id:'braum',name:'Braum',portrait:'Braum',monogram:'BR',scales:['ap'],defaultAp:0,
  slots:['q','pSpell','r'],spellKeys:{q:'Q',pSpell:'P',r:'R'},spellNames:{Q:"Winter's Bite",P:'Concussive Blows',R:'Glacial Fissure'},slotLabels:{q:"Winter's Bite",pSpell:'Concussive Blows (3 attacks + proc)',r:'Glacial Fissure'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'braumHp',label:'Braum bonus health',values:[0,500,1000,1500,2000],default:1000}],
  notes:"Winter's Bite (75–255 + 2.5% of his max HP), three basic attacks that finish the Concussive Blows stun (26–196 by level) and Glacial Fissure (150–350 + 60% AP) are modeled. His max HP = patch base HP + the bonus health you choose.",
  events:(s)=>{const bhp=Number(opt(s,'braumHp',1000))||0;const ev=[
   hit('R','r',.30,'Glacial Fissure','magic',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+.60*APC(ctx)),
   hit('Q','q',.80,"Winter's Bite",'magic',(hp,maxHp,ctx)=>pick(L(75,255),s.qRank)+.025*(ownStat('Braum','hp',ctx)+bhp))];
   for(let i=0;i<3;i++)ev.push(hit(i?'A'+(i+1):'A','pSpell',1.3+.6*i,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{basicAttack:true,ability:false}));
   ev.push(hit('P','pSpell',2.51,'Concussive Blows stun','magic',(hp,maxHp,ctx)=>26+170*(LVL(ctx)-1)/17,{ability:false}));return ev;}},
 heimerdinger:{id:'heimerdinger',name:'Heimerdinger',portrait:'Heimerdinger',monogram:'HD',scales:['ap'],defaultAp:250,
  slots:['eSpell','w','r','q'],spellKeys:{eSpell:'E',w:'W',r:'R',q:'Q'},spellNames:{E:'CH-2 Electron Storm Grenade',W:'Hextech Micro-Rockets',R:'UPGRADE!!! (Rocket Swarm)',Q:'H-28G Evolution Turrets'},slotLabels:{eSpell:'Storm Grenade',w:'Micro-Rockets',r:'Upgraded Rocket Swarm',q:'Turrets'},
  options:[{key:'heimTurrets',label:'Turrets shooting you',values:[0,1,2,3],default:1,hint:'He can have up to 3 turrets out. Each fires 1.75 shots a second at 7–23 + 35% AP.'},{key:'heimSec',label:'Seconds in turret range',values:[2,3,4,6],default:3}],
  skillOrder:'QWEWWRWEWERQQQQREE',
  notes:'CH-2 Electron Storm Grenade (60–220 + 60% AP), Hextech Micro-Rockets (all five on you: 90–270 + 103% AP) and, with UPGRADE!!!, Hextech Rocket Swarm (all twenty on you: 503–892 + 183% AP by R rank) are modeled. H-28G turret shots (7–23 + 35% AP each, 1.75 a second per turret) are added for the turrets and seconds you choose; the fully charged turret beam is not counted.',
  events:(s)=>[
   hit('E','eSpell',.30,'Electron Storm Grenade','magic',(hp,maxHp,ctx)=>pick(L(60,220),s.eSpellRank)+.60*APC(ctx)),
   hit('W','w',1.00,'Hextech Micro-Rockets (5)','magic',(hp,maxHp,ctx)=>pick(L(50,150),s.wRank)+.55*APC(ctx)+4*(pick(L(10,30),s.wRank)+.12*APC(ctx))),
   hit('R','r',2.00,'Hextech Rocket Swarm (20)','magic',(hp,maxHp,ctx)=>pick(L3(135,225),s.rRank)+4*pick(L3(32,58),s.rRank)+7.5*pick(L3(32,58),s.rRank)+1.83*APC(ctx)),
   ...(()=>{const n=Number(opt(s,'heimTurrets',1))||0,sec=Number(opt(s,'heimSec',3))||3,shots=n*Math.floor(sec*1.75);return shots>0?[hit('Q','q',Math.max(.5,sec-.5),'Turret shots ('+n+' × '+sec+' s = '+shots+')','magic',(hp,maxHp,ctx)=>shots*(pick(L(7,23),s.qRank)+.35*APC(ctx)),{ability:false,approx:true})]:[];})()]},
 janna:{id:'janna',name:'Janna',portrait:'Janna',monogram:'JN',scales:['ap'],defaultAp:100,
  slots:['q','w'],spellKeys:{q:'Q',w:'W'},spellNames:{Q:'Howling Gale',W:'Zephyr'},slotLabels:{q:'Howling Gale',w:'Zephyr'},
  skillOrder:'QEWEEREQEQRQQWWRWW',
  options:[{key:'jannaQ',label:'Howling Gale charge',values:['min','max'],labels:['Quick release','Fully charged'],default:'min'},{key:'jannaMs',label:'Janna bonus movement speed',values:[0,40,80,120],default:40}],
  notes:'Howling Gale (55–195 + 50% AP, up to 85–285 + 80% AP fully charged) and Zephyr (55–175 + 50% AP + 30% of her bonus movement speed) are modeled.',
  events:(s)=>{const mx=opt(s,'jannaQ','min')==='max';const ms=Number(opt(s,'jannaMs',40))||0;return [
   hit('Q','q',.30,'Howling Gale','magic',(hp,maxHp,ctx)=>mx?pick(L(85,285),s.qRank)+.80*APC(ctx):pick(L(55,195),s.qRank)+.50*APC(ctx)),
   hit('W','w',.90,'Zephyr','magic',(hp,maxHp,ctx)=>pick(L(55,175),s.wRank)+.50*APC(ctx)+.30*ms)];}},
 lulu:{id:'lulu',name:'Lulu',portrait:'Lulu',monogram:'LU',scales:['ap'],defaultAp:150,
  slots:['eSpell','q','pSpell'],spellKeys:{eSpell:'E',q:'Q',pSpell:'P'},spellNames:{E:'Help, Pix!',Q:'Glitterlance',P:'Pix, Faerie Companion'},slotLabels:{eSpell:'Help, Pix!',q:'Glitterlance (Lulu + Pix)',pSpell:'Attacks with Pix'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Help, Pix! (70–230 + 50% AP), both Glitterlance bolts (90–300 + 75% AP total) and two basic attacks with Pix’s bolts (three bolts of 5–39 by level + 5% AP each) are modeled. Wild Growth and Whimsy deal no damage.',
  events:(s)=>[
   hit('E','eSpell',.30,'Help, Pix!','magic',(hp,maxHp,ctx)=>pick(L(70,230),s.eSpellRank)+.50*APC(ctx)),
   hit('Q','q',.80,'Glitterlance (both bolts)','magic',(hp,maxHp,ctx)=>1.5*(pick(L(60,200),s.qRank)+.50*APC(ctx))),
   hit('A','pSpell',1.30,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{basicAttack:true,ability:false}),
   hit('P','pSpell',1.31,'Pix bolts','magic',(hp,maxHp,ctx)=>15+102*(LVL(ctx)-1)/17+.15*APC(ctx),{ability:false,approx:true}),
   hit('A2','pSpell',1.90,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{basicAttack:true,ability:false}),
   hit('P2','pSpell',1.91,'Pix bolts','magic',(hp,maxHp,ctx)=>15+102*(LVL(ctx)-1)/17+.15*APC(ctx),{ability:false,approx:true})]},
 milio:{id:'milio',name:'Milio',portrait:'Milio',monogram:'MI',scales:['ap'],defaultAp:100,
  slots:['q'],spellKeys:{q:'Q'},spellNames:{Q:'Ultra Mega Fire Kick'},slotLabels:{q:'Ultra Mega Fire Kick'},
  skillOrder:'QEWEEREQEQRQQWWRWW',
  notes:'Ultra Mega Fire Kick (80–320 + 120% AP) is modeled. The Fired Up! burn rides on his allies’ attacks, so it is excluded; his other abilities heal or shield.',
  events:(s)=>[hit('Q','q',.30,'Ultra Mega Fire Kick','magic',(hp,maxHp,ctx)=>pick(L(80,320),s.qRank)+1.20*APC(ctx))]},
 nami:{id:'nami',name:'Nami',portrait:'Nami',monogram:'NM',scales:['ap'],defaultAp:150,
  slots:['q','r','w','eSpell'],spellKeys:{q:'Q',r:'R',w:'W',eSpell:'E'},spellNames:{Q:'Aqua Prison',R:'Tidal Wave',W:'Ebb and Flow',E:"Tidecaller's Blessing"},slotLabels:{q:'Aqua Prison',r:'Tidal Wave',w:'Ebb and Flow',eSpell:"Tidecaller's Blessing (3 hits)"},
  skillOrder:'WEQWWRWEWERQQQQREE',
  notes:"Aqua Prison (90–310 + 50% AP), Tidal Wave (150/250/350 + 60% AP), Ebb and Flow (60–200 + 50% AP) and three Tidecaller's Blessing hits (20–80 + 20% AP each) are modeled.",
  events:(s)=>[
   hit('Q','q',.30,'Aqua Prison','magic',(hp,maxHp,ctx)=>pick(L(90,310),s.qRank)+.50*APC(ctx)),
   hit('R','r',1.00,'Tidal Wave','magic',(hp,maxHp,ctx)=>pick([150,250,350],s.rRank)+.60*APC(ctx)),
   hit('W','w',1.50,'Ebb and Flow','magic',(hp,maxHp,ctx)=>pick(L(60,200),s.wRank)+.50*APC(ctx)),
   hit('E','eSpell',2.00,"Tidecaller's Blessing (3 hits)",'magic',(hp,maxHp,ctx)=>3*(pick(L(20,80),s.eSpellRank)+.20*APC(ctx)))]},
 rell:{id:'rell',name:'Rell',portrait:'Rell',monogram:'RL',scales:['ap'],defaultAp:0,
  slots:['w','r','q','eSpell'],spellKeys:{w:'W',r:'R',q:'Q',eSpell:'E'},spellNames:{W:'Ferromancy: Crash Down',R:'Magnet Storm',Q:'Shattering Strike',E:'Full Tilt'},slotLabels:{w:'Crash Down',r:'Magnet Storm',q:'Shattering Strike',eSpell:'Full Tilt attack'},
  skillOrder:'WQEWWRWQWQRQQEEREE',
  notes:'Ferromancy: Crash Down (60–180 + 60% AP), the full Magnet Storm (150–350 + 110% AP), Shattering Strike (60–220 + 60% AP) and a Full Tilt attack (his attack + 5–7% (+3% per 100 AP) of your max HP) are modeled. Break the Mold’s resist steal is excluded.',
  events:(s)=>[
   hit('W','w',.30,'Ferromancy: Crash Down','magic',(hp,maxHp,ctx)=>pick(L(60,180),s.wRank)+.60*APC(ctx)),
   hit('R','r',.90,'Magnet Storm (2 s)','magic',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+1.10*APC(ctx)),
   hit('Q','q',1.40,'Shattering Strike','magic',(hp,maxHp,ctx)=>pick(L(60,220),s.qRank)+.60*APC(ctx)),
   hit('A','eSpell',1.90,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{basicAttack:true,ability:false}),
   hit('E','eSpell',1.91,'Full Tilt bonus','magic',(hp,maxHp,ctx)=>(pick(L(.05,.07),s.eSpellRank)+.03*APC(ctx)/100)*maxHp)]},
 renataglasc:{id:'renataglasc',name:'Renata Glasc',portrait:'Renata',monogram:'RG',scales:['ap'],defaultAp:100,
  slots:['q','eSpell'],spellKeys:{q:'Q',eSpell:'E'},spellNames:{Q:'Handshake',E:'Loyalty Program'},slotLabels:{q:'Handshake',eSpell:'Loyalty Program'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  notes:'Handshake (80–260 + 80% AP) and Loyalty Program (65–185 + 55% AP) are modeled. Leverage only pops when her allies hit you, and Hostile Takeover deals no damage itself, so both are excluded.',
  events:(s)=>[
   hit('Q','q',.30,'Handshake','magic',(hp,maxHp,ctx)=>pick(L(80,260),s.qRank)+.80*APC(ctx)),
   hit('E','eSpell',1.00,'Loyalty Program','magic',(hp,maxHp,ctx)=>pick(L(65,185),s.eSpellRank)+.55*APC(ctx))]},
 sona:{id:'sona',name:'Sona',portrait:'Sona',monogram:'SO',scales:['ap'],defaultAp:150,
  slots:['r','q'],spellKeys:{r:'R',q:'Q'},spellNames:{R:'Crescendo',Q:'Hymn of Valor'},slotLabels:{r:'Crescendo',q:'Hymn of Valor + attack'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'Crescendo (150/250/350 + 50% AP), Hymn of Valor (50–190 + 40% AP) and her next attack with the Hymn aura (10–30 + 10% AP) are modeled. Power Chord is excluded.',
  events:(s)=>[
   hit('R','r',.30,'Crescendo','magic',(hp,maxHp,ctx)=>pick([150,250,350],s.rRank)+.50*APC(ctx)),
   hit('Q','q',.80,'Hymn of Valor','magic',(hp,maxHp,ctx)=>pick(L(50,190),s.qRank)+.40*APC(ctx)),
   hit('A','q',1.30,'Basic attack','physical',(hp,maxHp,ctx)=>TAD(ctx),{basicAttack:true,ability:false}),
   hit('Q2','q',1.31,'Hymn of Valor aura','magic',(hp,maxHp,ctx)=>pick(L(10,30),s.qRank)+.10*APC(ctx),{ability:false})]},
 soraka:{id:'soraka',name:'Soraka',portrait:'Soraka',monogram:'SR',scales:['ap'],defaultAp:100,
  slots:['eSpell','q'],spellKeys:{eSpell:'E',q:'Q'},spellNames:{E:'Equinox',Q:'Starcall'},slotLabels:{eSpell:'Equinox (both hits)',q:'Starcall'},
  skillOrder:'QWEWWRWQWQRQQEEREE',
  notes:'Equinox (70–170 + 40% AP on cast and again when it roots) and Starcall (85–225 + 35% AP) are modeled.',
  events:(s)=>[
   hit('E','eSpell',.30,'Equinox','magic',(hp,maxHp,ctx)=>pick(L(70,170),s.eSpellRank)+.40*APC(ctx)),
   hit('Q','q',1.00,'Starcall','magic',(hp,maxHp,ctx)=>pick(L(85,225),s.qRank)+.35*APC(ctx)),
   hit('E2','eSpell',1.80,'Equinox root','magic',(hp,maxHp,ctx)=>pick(L(70,170),s.eSpellRank)+.40*APC(ctx))]},
 taric:{id:'taric',name:'Taric',portrait:'Taric',monogram:'TC',scales:['ap'],defaultAp:0,
  slots:['eSpell'],spellKeys:{eSpell:'E'},spellNames:{E:'Dazzle'},slotLabels:{eSpell:'Dazzle'},
  skillOrder:'EWQEERWEWERWWQQRQQ',
  options:[{key:'taricArmor',label:'Taric bonus armor',values:[0,40,80,120,160],default:80}],
  notes:'Dazzle (90–250 + 50% AP + 50% bonus armor) is modeled. Bravado attacks are excluded; his other abilities heal or protect.',
  events:(s)=>{const a=Number(opt(s,'taricArmor',80))||0;return [hit('E','eSpell',1.00,'Dazzle','magic',(hp,maxHp,ctx)=>pick(L(90,250),s.eSpellRank)+.50*APC(ctx)+.50*a)];}},
 yuumi:{id:'yuumi',name:'Yuumi',portrait:'Yuumi',monogram:'YM',scales:['ap'],defaultAp:150,
  slots:['q','r'],spellKeys:{q:'Q',r:'R'},spellNames:{Q:'Prowling Projectile',R:'Final Chapter'},slotLabels:{q:'Prowling Projectile',r:'Final Chapter'},
  skillOrder:'QEWQQRQEQEREEWWRWW',
  options:[{key:'yuumiQ',label:'Prowling Projectile travel',values:['long','short'],labels:['Long flight (empowered)','Short flight'],default:'long'}],
  notes:'Prowling Projectile (60–235 + 20% AP, or 80–355 + 30% AP after a long flight) and Final Chapter waves (150–350 + 50% AP in total) are modeled. Her Q has six ranks; your rank setting is spread across them.',
  events:(s)=>{const r6=r=>Math.max(1,Math.round(1+(Math.max(1,r)-1)*1.25));const lg=opt(s,'yuumiQ','long')==='long';return [
   hit('Q','q',.30,'Prowling Projectile','magic',(hp,maxHp,ctx)=>lg?pick(L(80,355,6),r6(s.qRank))+.30*APC(ctx):pick(L(60,235,6),r6(s.qRank))+.20*APC(ctx)),
   hit('R','r',1.20,'Final Chapter waves','magic',(hp,maxHp,ctx)=>pick(L3(150,350),s.rRank)+.50*APC(ctx))];}},
 zilean:{id:'zilean',name:'Zilean',portrait:'Zilean',monogram:'ZL',scales:['ap'],defaultAp:200,
  slots:['q'],spellKeys:{q:'Q'},spellNames:{Q:'Time Bomb'},slotLabels:{q:'Time Bomb (×2)'},
  skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:'Two Time Bombs (75/115/165/230/300 + 90% AP each, the double-bomb stun combo) are modeled. His other abilities speed, slow or revive.',
  events:(s)=>{const q=(hp,maxHp,ctx)=>pick([75,115,165,230,300],s.qRank)+.90*APC(ctx);return [hit('Q','q',3.00,'Time Bomb','magic',q),hit('Q2','q',3.40,'Time Bomb (second)','magic',q)];}}
};
for(const m of Object.values(MODELS)){m.verified=VERIFIED;m.scales=m.scales||['ap'];}
// v2.1 models whose 'P' slot is core damage (basic attacks, Takedown, Kama…) start switched on.
// The original models' P slots are optional estimated passive procs and start off.
for(const id of ['akali','katarina','caitlyn','sylas','viego','jhin','vayne','riven','fiora','aatrox','mordekaiser','rengar','lucian','missfortune','twitch','tristana','varus','nidalee','shaco','warwick','yi','nocturne','olaf','trundle','nautilus','senna','gwen','illaoi','tryndamere','gangplank','quinn','ambessa','corki','kalista','nilah','sivir','aphelios','yunara','locke','braum','bard','lillia','brand'])if(MODELS[id])MODELS[id].pDefault=true;
function get(id){return MODELS[id]||null;}
const RANK_CAP={q:5,w:5,eSpell:5,r:3,pSpell:1};
function getEvents(idOrModel,s,ap,ctx){const model=typeof idOrModel==='object'&&idOrModel?idOrModel:get(idOrModel);if(!model)return [];
 return model.events(s,ap,ctx).filter(ev=>Boolean(s[ev.stateKey])&&(model.noRanks||ev.stateKey==='pSpell'||Number(s[ev.stateKey+'Rank'])>0)).sort((a,b)=>a.time-b.time);
}
/* Generic threat for any champion whose abilities are not modeled. It never invents ability
 * damage: it uses the champion's verified basic attacks (patch stats, AD by level + the bonus
 * AD the user enters) and raw combo damage the USER types in (e.g. from in-game tooltips). */
const num=(v,max)=>{const n=Number(v);return Number.isFinite(n)&&n>0?Math.min(max,n):0;};
function generic(entry,stats){
 const st=stats||{};
 return {id:entry.id,name:entry.name,portrait:entry.portrait,monogram:entry.monogram,generic:true,noRanks:true,scales:['bonusAd'],defaultBonusAd:0,verified:VERIFIED,
  slots:['q','w','r','eSpell'],spellKeys:{q:'A',w:'M',r:'P',eSpell:'T'},
  spellNames:{A:'Basic attacks',M:'Your magic combo damage',P:'Your physical combo damage',T:'Your true combo damage'},
  slotLabels:{q:'Autos',w:'Magic',r:'Physical',eSpell:'True'},skillOrder:'QWEQQRQWQWRWWEEREE',
  notes:`${entry.name}'s abilities are not modeled yet. This fight uses ${entry.name}'s verified basic attacks (attack damage by level plus the bonus AD you enter) and any raw combo damage you type in below, for example read from their in-game tooltips.`,
  autosAvailable:st.adGrowth!==null&&st.adGrowth!==undefined,
  options:[
   {key:'genericAutos',label:'Basic attacks that hit you',values:[0,1,2,3,4,5,6,8,10],default:3},
   {key:'customMagic',label:'Magic combo damage (raw, before your MR)',type:'number',default:0,max:50000},
   {key:'customPhysical',label:'Physical combo damage (raw, before your armor)',type:'number',default:0,max:50000},
   {key:'customTrue',label:'True damage in the combo',type:'number',default:0,max:50000,hint:'Type the numbers from the enemy\'s tooltips with their items. Penetration from the enemy items you tick is applied to the magic and physical parts.'}],
  events:(s,ap,ctx)=>{
   const ev=[];const lvl=Math.max(1,Math.min(20,Number(ctx&&ctx.level)||1)),n=lvl-1;
   const as=(st.as||0.625)*(1+((st.asGrowth===null||st.asGrowth===undefined)?0:st.asGrowth)/100*n*(0.7025+0.0175*n));
   const autos=Math.max(0,Math.min(10,Number(opt(s,'genericAutos',3))||0));
   if(ctx&&Number.isFinite(ctx.totalAd))for(let k=0;k<autos;k++)ev.push(hit('AA'+(k+1),'q',+(0.2+k/Math.min(2.5,as)).toFixed(2),'Basic attack '+(k+1),'physical',(hp,maxHp,c)=>c.totalAd,{ability:false,basicAttack:true}));
   const m=num(opt(s,'customMagic',0),50000),p=num(opt(s,'customPhysical',0),50000),tr=num(opt(s,'customTrue',0),50000);
   if(m)ev.push(hit('M','w',0.55,'Your entered magic combo damage','magic',()=>m));
   if(p)ev.push(hit('P','r',0.95,'Your entered physical combo damage','physical',()=>p));
   if(tr)ev.push(hit('T','eSpell',1.35,'Your entered true damage','true',()=>tr));
   return ev;
  }};
}
// Legal default ranks for a model's skill order at a given level.
/* A chosen skill order: "QE" means max Q first, then E (the third ability last), ultimate at 6, 11 and 16.
 * Levels 1-3 take one point in each basic ability, first the one maxed first. */
const RLEVELS=new Set([6,11,16]);
function canChooseOrder(id){const m=get(id);const o=m&&m.skillOrder||'';return o.length>=16&&[...o].filter(x=>x==='R').length===3&&o[5]==='R'&&o[10]==='R'&&o[15]==='R';}
function skillOrderFor(id,choice){const m=get(id)||MODELS.veigar;
 if(typeof choice!=='string'||!/^[QWE]{2}$/.test(choice)||choice[0]===choice[1]||!canChooseOrder(id))return m.skillOrder||'QWEQQRQWQWRWWEERER';
 const third='QWE'.replace(choice[0],'').replace(choice[1],''),seq=[choice[0],choice[1],third],n={Q:0,W:0,E:0};let out='';
 for(let lv=1;lv<=18;lv++){if(RLEVELS.has(lv)){out+='R';continue;}let pick;if(lv<=3)pick=seq[lv-1];else pick=seq.find(x=>n[x]<5);n[pick]++;out+=pick;}
 return out;}
function maxOrderOf(order){const n={Q:0,W:0,E:0},done=[];for(const x of order){if(!(x in n))continue;if(++n[x]===5)done.push(x);}return done.join('');}
function autoRanks(id,level,choice){
 const model=get(id)||MODELS.veigar,order=skillOrderFor(id,choice).slice(0,Math.max(1,Math.min(18,Number(level)||1)));
 const inv={};for(const [k,v] of Object.entries(model.spellKeys))inv[v]=k;
 const out={qRank:0,wRank:0,eSpellRank:0,rRank:0};
 for(const letter of order){const key=inv[letter];if(key&&key!=='pSpell'){out[key+'Rank']=(out[key+'Rank']||0)+1;}}
 for(const k of Object.keys(out)){const base=k.replace('Rank','');out[k]=Math.min(RANK_CAP[base]||5,out[k]);}
 return out;
}

/* ---------------- Player-side defenses (your own champion's kit) ----------------
 * Each champion lists the parts of its kit that keep it alive in a fight you are testing:
 * shields, damage reduction, bonus resistances, heals, untargetable or invulnerable windows,
 * spell shields, health floors and revives. Numbers are from the League Wiki's patch 26.24
 * ability data. Damage you deal (and healing that depends on it) is not part of a defensive
 * simulation, so life steal style healing is left out and each tool's note says so.
 * Ranks: an ultimate is rank 1/2/3 at levels 6/11/16; a basic ability is assumed to be maxed
 * second (ranks at levels 2, 8, 10, 12, 13) unless the tool says otherwise.
 * Effect types (t): shield, dr, resist, heal, hot, untargetable, spellshield, floor, revive, flat.
 */
const BASIC_RANK_LEVELS=[2,8,10,12,13],ULT_RANK_LEVELS=[6,11,16];
const toolRank=(tool,level)=>{const lv=Number(level)||1;if(tool.slot==='P')return 1;const at=tool.slot==='R'?ULT_RANK_LEVELS:(tool.rankLevels||BASIC_RANK_LEVELS);return Math.max(1,at.filter(x=>lv>=x).length);};
// c: {r (rank), level, ap, ad, bonusAd, baseAd, maxHp, bonusHp, baseHp, armor, bonusArmor, mr, bonusMr, hp, missing}
const RK=(arr)=>c=>arr[Math.max(0,Math.min(arr.length-1,c.r-1))];           // per-rank table
const LIN=(a,b,n=5)=>c=>a+(b-a)*(Math.max(1,Math.min(n,c.r))-1)/(n-1);      // linear over ranks
const LV=(a,b)=>c=>a+(b-a)*(Math.max(1,Math.min(18,c.level))-1)/17;        // linear over levels 1-18
const val=(f,c)=>typeof f==='function'?f(c):Number(f)||0;
const SH=(amount,o={})=>({t:'shield',amount,types:o.types||'all',dur:o.dur===undefined?Infinity:o.dur,decay:!!o.decay});
const DR=(pct,dur,o={})=>({t:'dr',pct,dur,types:o.types||'all'});
const RES=(armor,mr,dur)=>({t:'resist',armor,mr,dur});
const HEAL=amount=>({t:'heal',amount});
const HOT=(amount,dur)=>({t:'hot',amount,dur});
const UNT=dur=>({t:'untargetable',dur});
const SS=dur=>({t:'spellshield',dur});
const FLOOR=(amount,dur)=>({t:'floor',amount,dur});
const REVIVE=o=>({t:'revive',...o});
const GREY=(pct,o={})=>({t:'grey',pct,window:o.window,cap:o.cap,as:o.as||'shield',dur:o.dur,decay:!!o.decay});
const FLAT=(amount,o={})=>({t:'flat',amount,types:o.types||'physical',cap:o.cap===undefined?1:o.cap});
const T=(key,slot,name,fx,o={})=>({key,slot,name,fx,passive:!!o.passive,firstHit:!!o.firstHit,note:o.note||'',rankLevels:o.rankLevels});
const DEFENSES={
 aatrox:[],
 alistar:[T('R','R','Unbreakable Will',[DR(RK([.55,.65,.75]),7)],{note:'55/65/75% damage reduction for 7 seconds.'})],
 ambessa:[T('W','W','Repudiation',[SH(c=>LV(50,320)(c)+1.5*c.bonusAd,{dur:1.5})],{note:'Shield 50–320 by level + 150% bonus AD for 1.5 seconds.'})],
 amumu:[T('P','E','Tantrum (passive)',[FLAT(c=>LIN(5,13)(c)+.03*c.bonusArmor+.03*c.bonusMr,{types:'physical',cap:.5})],{passive:true,note:'Every physical hit is reduced by 5–13 (+3% bonus armor and MR) before armor, up to half the hit.'})],
 anivia:[T('P','P','Rebirth',[REVIVE({hp:c=>c.maxHp,armor:c=>[-40,-25,-10,5,20][[1,5,8,12,15].filter(x=>c.level>=x).length-1],mr:c=>[-40,-25,-10,5,20][[1,5,8,12,15].filter(x=>c.level>=x).length-1],resistDur:6})],{passive:true,note:'On fatal damage she becomes an egg with full health for 6 seconds (armor and MR change by −40 to +20 by level). The enemy keeps hitting the egg; if it survives the combo, she lives.'})],
 annie:[T('E','E','Molten Shield',[SH(c=>LIN(60,200)(c)+.4*c.ap,{dur:3})],{note:'Shield 60–200 + 40% AP for 3 seconds.'})],
 azir:[T('E','E','Shifting Sands',[SH(c=>LIN(70,230)(c)+.6*c.ap,{dur:1.5})],{note:'Shield 70–230 + 60% AP for 1.5 seconds.'})],
 bard:[T('W','W','Caretaker\'s Shrine',[HEAL(c=>LIN(25,125)(c)+.4*c.ap)],{note:'Picking up a fresh shrine heals 25–125 + 40% AP (fully charged shrines heal more).'}),T('R','R','Tempered Fate (on himself)',[UNT(2.5)],{note:'Stasis for 2.5 seconds: the enemy waits it out.'})],
 belveth:[T('E','E','Royal Maelstrom',[DR(LIN(.20,.60),1.5)],{note:'20–60% damage reduction for 1.5 seconds. Its life steal is not counted.'})],
 braum:[T('W','W','Stand Behind Me',[RES(c=>LIN(20,40)(c)+.36*c.bonusArmor,c=>LIN(20,40)(c)+.36*c.bonusMr,3)],{note:'+20–40 armor and MR (+36% of bonus resists) for 3 seconds.'}),T('E','E','Unbreakable',[DR(LIN(.35,.55),3.5)],{note:'35–55% damage reduction from the front for 3–4 seconds.'})],
 briar:[T('E','E','Chilling Scream (charge)',[DR(.35,1),HEAL(c=>LIN(.10,.16)(c)*c.maxHp)],{note:'35% damage reduction while charging (1 s) and heals up to 10–16% of max HP.'})],
 camille:[T('P','P','Adaptive Defenses',[SH(c=>(c.level>=13?.20:c.level>=7?.15:.10)*c.maxHp,{dur:2})],{passive:true,note:'Her next attack on a champion grants a 10/15/20% max HP shield for 2 seconds (by level).'}),T('R','R','The Hextech Ultimatum',[UNT(.5)],{note:'Untargetable during the 0.5-second leap.'})],
 diana:[T('W','W','Pale Cascade',[SH(c=>LIN(45,105)(c)+.3*c.ap+.14*c.bonusHp,{dur:5})],{note:'Shield 45–105 + 30% AP + 14% bonus health for 5 seconds (reapplied if all three spheres hit, not counted).'})],
 drmundo:[T('R','R','Maximum Dosage',[HEAL(c=>LIN(.15,.25,3)(c)*c.missing),HOT(c=>LIN(.20,.60,3)(c)*c.maxHp,10)],{note:'Gains 15–25% of missing health as base health and regenerates 20–60% of max HP over 10 seconds.'})],
 ekko:[T('R','R','Chronobreak',[UNT(.5),HEAL(c=>LIN(100,200,3)(c)+.6*c.ap)],{note:'Stasis while rewinding, then heals 100–200 + 60% AP (more for damage taken in the last 4 seconds, not counted).'})],
 elise:[T('E','E','Rappel',[UNT(2)],{note:'Spider form: untargetable for up to 2 seconds.'})],
 evelynn:[T('R','R','Last Caress',[UNT(.5)],{note:'Untargetable during the 0.5-second cast.'})],
 fiora:[T('W','W','Riposte',[DR(1,.75)],{note:'Blocks all damage for 0.75 seconds.'})],
 fizz:[T('P','P','Nimble Fighter',[FLAT(c=>4+.01*c.ap,{types:['physical','magic','true'],cap:.5})],{passive:true,note:'Every hit is reduced by 4 (+1% AP) before resists, up to half the hit.'}),T('E','E','Playful / Trickster',[UNT(.75)],{note:'Untargetable for 0.75 seconds.'})],
 galio:[T('P','W','Anti-Magic Bulwark',[SH(c=>LIN(.08,.20)(c)*c.maxHp,{types:['magic']})],{passive:true,note:'Magic shield of 8–20% max HP, ready when out of combat.'}),
  T('W','W','Shield of Durand (charge)',[DR(c=>LIN(.25,.45)(c)+.04*c.ap/100+.08*c.bonusMr/100+.01*c.bonusHp/100,2,{types:['magic']}),DR(c=>(LIN(.25,.45)(c)+.04*c.ap/100+.08*c.bonusMr/100+.01*c.bonusHp/100)/2,2,{types:['physical']})],{note:'Magic damage reduction 25–45% (+4% per 100 AP, +8% per 100 bonus MR, +1% per 100 bonus health); physical is half of that. 2 seconds.'})],
 gangplank:[T('W','W','Remove Scurvy',[HEAL(c=>LIN(45,145)(c)+.9*c.ap+.13*c.missing)],{note:'Heals 45–145 + 90% AP + 13% of missing health.'})],
 gragas:[T('W','W','Drunken Rage',[DR(c=>LIN(.10,.26)(c)+.04*c.ap/100,2.5)],{note:'10–26% (+4% per 100 AP) damage reduction for 2.5 seconds.'}),T('P','P','Happy Hour',[HEAL(c=>.055*c.maxHp)],{passive:true,note:'Heals 5.5% of max HP after casting an ability.'})],
 graves:[T('P','E','True Grit (4 stacks)',[RES(c=>4*LIN(7,19)(c),c=>2*LIN(7,19)(c),Infinity)],{passive:true,note:'Assumes 4 True Grit stacks: +28–76 armor and half that MR.'})],
 gwen:[T('W','W','Hallowed Mist',[RES(c=>LIN(22,30)(c)+.07*c.ap,c=>LIN(22,30)(c)+.07*c.ap,4)],{note:'+22–30 armor and MR (+7% AP) for 4 seconds. Untargetability from outside the mist is not counted, since the enemy can step in.'})],
 hecarim:[T('W','W','Spirit of Dread',[RES(LIN(5,25),LIN(5,25),4)],{note:'+5–25 armor and MR for 4 seconds; its healing depends on damage dealt and is not counted.'})],
 hwei:[T('W','W','Pool of Reflection',[SH(c=>2*(LIN(50,130)(c)+.3*c.ap),{dur:3})],{note:'Shield up to 100–260 + 60% AP while standing in the pool.'})],
 irelia:[T('W','W','Defiant Dance',[DR(c=>LV(.40,.70)(c)+.08*c.ap/100,1.5,{types:['physical']}),DR(c=>(LV(.40,.70)(c)+.08*c.ap/100)/2,1.5,{types:['magic']})],{note:'Physical damage reduction 40–70% by level (+8% per 100 AP), half against magic, for up to 1.5 seconds.'})],
 ivern:[T('E','E','Triggerseed',[SH(c=>LIN(75,215)(c)+.6*c.ap,{dur:2})],{note:'Shield 75–215 + 60% AP for 2 seconds.'})],
 janna:[T('E','E','Eye of the Storm',[SH(c=>LIN(80,240)(c)+.55*c.ap,{dur:4})],{note:'Shield 80–240 + 55% AP for 4 seconds.'}),T('R','R','Monsoon',[HOT(c=>LIN(300,600,3)(c)+1.5*c.ap,3)],{note:'Heals 300–600 + 150% AP over 3 seconds.'})],
 jarvaniv:[T('W','W','Golden Aegis',[SH(c=>LIN(60,140)(c)+.7*c.bonusAd+.013*c.maxHp,{dur:4})],{note:'Shield 60–140 + 70% bonus AD + 1.3% max HP (one champion hit) for 4 seconds.'})],
 jax:[T('E','E','Counter Strike',[DR(1,2,{types:'basic'})],{note:'Dodges all basic attacks for 2 seconds. The 25% reduction against area abilities is not counted.'})],

 ksante:[T('E','E','Footwork',[SH(c=>LIN(70,240)(c)+.135*c.bonusHp,{dur:2})],{note:'Shield 70–240 + 13.5% bonus health for 2 seconds.'}),T('W','W','Path Maker (charge)',[DR(.25,1)],{note:'25% damage reduction while charging (up to 1 second; 70% during All Out, not counted).'})],
 kaisa:[T('R','R','Killer Instinct',[SH(c=>LIN(100,200,3)(c)+LIN(.9,1.8,3)(c)*c.ad+1.2*c.ap,{dur:2})],{note:'Shield 100–200 + 90–180% AD + 120% AP for 2 seconds.'})],
 karma:[T('E','E','Inspire',[SH(c=>LIN(80,280)(c)+.6*c.ap,{dur:2.5})],{note:'Shield 80–280 + 60% AP for 2.5 seconds (Mantra bonus not counted).'}),T('W','W','Renewal (Mantra)',[HEAL(c=>(.17+.01*c.ap/100)*c.missing)],{note:'Mantra W heals 17% (+1% per 100 AP) of missing health on cast; the second heal is not counted.'})],
 kassadin:[T('Q','Q','Null Sphere',[SH(c=>LIN(80,200)(c)+.3*c.ap,{types:['magic'],dur:1.5})],{note:'Magic shield 80–200 + 30% AP for 1.5 seconds.'})],
 kayle:[T('R','R','Divine Judgment (on herself)',[DR(1,2.5)],{note:'Invulnerable for 2.5 seconds.'}),T('W','W','Celestial Blessing',[HEAL(c=>LIN(55,155)(c)+.25*c.ap)],{note:'Heals 55–155 + 25% AP.'})],
 kayn:[T('E','E','Shadow Step',[HEAL(c=>LIN(90,130)(c)+.45*c.bonusAd)],{note:'Heals 90–130 + 45% bonus AD on entering terrain.'})],
 kennen:[T('R','R','Slicing Maelstrom',[RES(LIN(25,75,3),LIN(25,75,3),3)],{note:'+25–75 armor and MR for 3 seconds.'})],
 khazix:[T('W','W','Void Spike',[HEAL(c=>LIN(55,135)(c)+.5*c.ap)],{note:'Heals 55–135 + 50% AP when he is in the explosion.'})],
 kindred:[T('R','R','Lamb\'s Respite',[FLOOR(c=>.10*c.maxHp,4)],{note:'Cannot drop below 10% max HP for 4 seconds (the heal at the end is not counted).'})],
 leesin:[T('W','W','Safeguard',[SH(c=>LIN(60,240)(c)+.8*c.ap,{dur:2})],{note:'Shield 60–240 + 80% AP for 2 seconds.'})],
 leona:[T('W','W','Eclipse',[FLAT(LIN(8,24),{types:['physical','magic','true'],cap:.5}),RES(c=>LIN(20,50)(c)+.2*c.bonusArmor,c=>LIN(20,50)(c)+.2*c.bonusMr,3)],{note:'For 3 seconds: every hit −8–24 before resists (up to half), and +20–50 armor and MR (+20% bonus resists).'})],
 lissandra:[T('R','R','Frozen Tomb (on herself)',[UNT(2.5),HOT(c=>LIN(100,200,3)(c)+.55*c.ap,2.5)],{note:'Stasis for 2.5 seconds and heals 100–200 + 55% AP (more at low health, not counted).'})],
 lulu:[T('R','R','Wild Growth (on herself)',[SH(c=>LIN(275,575,3)(c)+.55*c.ap,{dur:7})],{note:'+275–575 + 55% AP bonus health for 7 seconds (counted like a shield).'}),T('E','E','Help, Pix!',[SH(c=>LIN(70,230)(c)+.5*c.ap,{dur:2.5})],{note:'Shield 70–230 + 50% AP for 2.5 seconds.'})],
 lux:[T('W','W','Prismatic Barrier',[SH(c=>2*(LIN(40,100)(c)+.4*c.ap),{dur:2.5})],{note:'Shield on throw and on return: up to 80–200 + 80% AP.'})],
 malphite:[T('P','P','Granite Shield',[SH(c=>.10*c.maxHp)],{passive:true,note:'Shield of 10% max HP, ready when out of combat.'}),T('W','W','Thunderclap (passive)',[RES(c=>LIN(.10,.30)(c)*c.armor,0,Infinity)],{passive:true,note:'+10–30% armor (tripled while Granite Shield holds; the triple is not counted).'})],
 malzahar:[T('P','P','Void Shift',[DR(.9,.26)],{passive:true,firstHit:true,note:'The first champion hit is reduced by 90%.'})],
 maokai:[T('W','W','Twisted Advance',[UNT(.4)],{note:'Untargetable during the dash.'})],
 mel:[T('W','W','Rebuttal',[SH(c=>LIN(50,210)(c)+.5*c.ap,{dur:2.5}),UNT(.75)],{note:'Destroys incoming projectiles for 0.75 seconds (counted as untargetable) and shields 50–210 + 50% AP.'})],
 milio:[T('E','E','Warm Hugs',[SH(c=>LIN(45,165)(c)+.45*c.ap,{dur:2.5})],{note:'Shield 45–165 + 45% AP for 2.5 seconds.'}),T('R','R','Breath of Life',[HEAL(c=>LIN(150,350,3)(c)+.5*c.ap)],{note:'Heals 150–350 + 50% AP.'})],
 morgana:[T('E','E','Black Shield',[SH(c=>LIN(100,320)(c)+.7*c.ap,{types:['magic'],dur:5})],{note:'Magic shield 100–320 + 70% AP for 5 seconds.'})],
 naafiri:[T('W','W','The Call of the Pack',[UNT(1)],{note:'Untargetable for 1 second.'}),T('R','R','Hounds\' Pursuit',[SH(c=>LIN(100,200,3)(c)+1.5*c.bonusAd,{dur:3})],{note:'Shield 100–200 + 150% bonus AD for 3 seconds.'})],
 nami:[T('W','W','Ebb and Flow (on herself)',[HEAL(c=>LIN(55,155)(c)+.4*c.ap)],{note:'Heals 55–155 + 40% AP.'})],
 nasus:[T('R','R','Fury of the Sands',[SH(LIN(300,600,3),{dur:15}),RES(LIN(40,70,3),LIN(40,70,3),15)],{note:'+300–600 bonus health (counted like a shield) and +40–70 armor and MR for 15 seconds.'})],
 nautilus:[T('W','W','Titan\'s Wrath',[SH(c=>LIN(50,90)(c)+LIN(.08,.12)(c)*c.maxHp,{dur:6})],{note:'Shield 50–90 + 8–12% max HP for 6 seconds.'})],
 nidalee:[T('E','E','Primal Surge',[HEAL(c=>(LIN(50,150)(c)+.35*c.ap)*(1+Math.min(1,c.missing/c.maxHp)))],{note:'Heals 50–150 + 35% AP, up to double at low health.'})],
 nilah:[T('W','W','Jubilant Veil',[DR(.25,2.25,{types:['magic']}),DR(1,2.25,{types:'basic'})],{note:'For 2.25 seconds: dodges basic attacks and takes 25% less magic damage.'})],
 nocturne:[T('W','W','Shroud of Darkness',[SS(1.5)],{note:'Spell shield for 1.5 seconds.'})],
 olaf:[T('W','W','Tough It Out',[SH(c=>LIN(10,130)(c)+.175*Math.min(c.missing,.7*c.maxHp),{dur:2.5})],{note:'Shield 10–130 + 17.5% of missing health for 2.5 seconds.'}),T('P','R','Ragnarok (passive)',[RES(LIN(10,20,3),LIN(10,20,3),Infinity)],{passive:true,note:'+10–20 armor and MR while Ragnarok is ready.'})],
 orianna:[T('E','E','Command: Protect',[SH(c=>LIN(55,195)(c)+.45*c.ap,{dur:2.5})],{note:'Shield 55–195 + 45% AP for 2.5 seconds.'}),T('P','E','Clockwork Windup',[RES(LIN(6,30),LIN(6,30),Infinity)],{passive:true,note:'+6–30 armor and MR while the ball is on her.'})],

 pantheon:[T('E','E','Aegis Assault',[DR(1,1.5)],{note:'Blocks all champion damage from the front for 1.5 seconds.'})],
 poppy:[T('P','P','Iron Ambassador (buckler)',[SH(c=>LV(.11,.20)(c)*c.maxHp,{dur:3})],{note:'Picking up her buckler shields 11–20% of max HP for 3 seconds.'}),T('W','W','Stubborn to a Fault',[RES(c=>.16*c.armor,c=>.16*c.mr,Infinity)],{passive:true,note:'+16% armor and MR (doubled below 40% health, not counted).'})],
 rakan:[T('P','P','Fey Feathers',[SH(c=>LV(30,225)(c)+.95*c.ap)],{passive:true,note:'Shield 30–225 by level + 95% AP, ready when out of combat.'})],
 rammus:[T('W','W','Defensive Ball Curl',[RES(c=>LIN(25,45)(c)+LIN(.30,.50)(c)*c.armor,c=>LIN(20,40)(c)+LIN(.30,.50)(c)*c.mr,7)],{note:'+25–45 armor (+30–50% of armor) and +20–40 MR (+30–50% of MR) for 7 seconds.'})],
 rell:[T('W','W','Ferromancy: Crash Down',[SH(c=>LIN(20,100)(c)+.11*c.maxHp)],{note:'Shield 20–100 + 11% max HP until broken.'})],
 renataglasc:[T('E','E','Loyalty Program',[SH(c=>LIN(50,110)(c)+.5*c.ap,{dur:3})],{note:'Shield 50–110 + 50% AP.'})],
 renekton:[T('R','R','Dominus',[SH(LIN(300,700,3),{dur:15})],{note:'+300–700 bonus health for 15 seconds (counted like a shield).'}),T('Q','Q','Cull the Meek (one champion)',[HEAL(c=>LIN(12,44)(c)+.17*c.bonusAd)],{note:'Heals 12–44 + 17% bonus AD for one champion hit (tripled with 50 Fury, not counted).'})],
 rengar:[T('W','W','Battle Roar',[GREY(.5,{window:1.5,as:'heal'})],{note:'Heals back 50% of the damage taken in the last 1.5 seconds.'})],
 riven:[T('E','E','Valor',[SH(c=>LIN(70,170)(c)+1.1*c.bonusAd,{dur:1.5})],{note:'Shield 70–170 + 110% bonus AD for 1.5 seconds.'})],
 rumble:[T('W','W','Scrap Shield',[SH(c=>LIN(25,145)(c)+.3*c.ap+.04*c.maxHp,{dur:1.5})],{note:'Shield 25–145 + 30% AP + 4% max HP for 1.5 seconds (+50% in the Danger Zone, not counted).'})],
 ryze:[T('R','R','Realm Warp',[UNT(.75)],{note:'Untargetable for 0.75 seconds on arrival.'})],
 sejuani:[T('P','P','Frost Armor',[RES(c=>10+.75*c.bonusArmor,c=>10+.75*c.bonusMr,2.3)],{passive:true,firstHit:true,note:'+10 (+75% bonus) armor and MR when the fight starts, for about 2 seconds.'})],
 senna:[T('R','R','Dawning Shadow',[SH(c=>LIN(120,200,3)(c)+.5*c.ap,{dur:3})],{note:'Shield 120–200 + 50% AP for 3 seconds (the Absolution part is not counted).'}),T('Q','Q','Piercing Darkness (heal)',[HEAL(c=>LIN(40,120)(c)+.4*c.bonusAd+.35*c.ap)],{note:'Heals 40–120 + 40% bonus AD + 35% AP.'})],
 seraphine:[T('W','W','Surround Sound',[SH(c=>LIN(60,140)(c)+.2*c.ap,{dur:2.5})],{note:'Shield 60–140 + 20% AP for 2.5 seconds.'})],
 sett:[T('W','W','Haymaker',[GREY(1,{cap:c=>.5*c.maxHp,dur:3,decay:true})],{note:'Shield equal to the damage he has taken (up to 50% max HP), decaying over 3 seconds.'})],
 shen:[T('P','P','Ki Barrier',[SH(c=>LV(47,120)(c)+.13*c.bonusHp,{dur:2.5})],{note:'Shield 47–120 by level + 13% bonus health for 2.5 seconds after an ability.'})],
 shyvana:[T('W','W','Inferno Aegis',[SH(c=>1.3*(LIN(60,140)(c)+.12*c.bonusHp),{dur:2.5})],{note:'Shield 60–140 + 12% bonus health, +30% with one enemy champion nearby, for 2.5 seconds.'})],
 singed:[T('R','R','Insanity Potion',[RES(LIN(25,85,3),LIN(25,85,3),25),HOT(c=>LIN(125,425,3)(c),25)],{note:'+25–85 armor and MR and 125–425 health regenerated over 25 seconds.'})],
 sion:[T('P','P','Glory in Death',[REVIVE({hp:c=>c.maxHp,hold:1.5})],{passive:true,note:'On fatal damage he reanimates with full health after 1.5 seconds (that health then drains quickly, not counted).'}),T('W','W','Soul Furnace',[SH(c=>LIN(60,120)(c)+.4*c.ap+LIN(.08,.16)(c)*c.maxHp,{dur:6})],{note:'Shield 60–120 + 40% AP + 8–16% max HP for 6 seconds.'})],
 sivir:[T('E','E','Spell Shield',[SS(1.5),HEAL(c=>LIN(.6,.8)(c)*c.ad+.5*c.ap)],{note:'Blocks one ability within 1.5 seconds and heals 60–80% AD + 50% AP.'})],
 skarner:[T('W','W','Seismic Bastion',[SH(c=>.08*c.maxHp,{dur:2.5})],{note:'Shield 8% max HP for 2.5 seconds.'})],
 smolder:[T('R','R','MMOOOMMMM! (self heal)',[HEAL(c=>LIN(100,250,3)(c)+.75*c.bonusAd+.75*c.ap)],{note:'Heals 100–250 + 75% bonus AD + 75% AP when the wave passes him.'})],
 sona:[T('W','W','Aria of Perseverance',[HEAL(c=>LIN(30,90)(c)+.3*c.ap),SH(c=>LIN(25,105)(c)+.25*c.ap,{dur:1.5})],{note:'Heals 30–90 + 30% AP; with Power Chord also shields 25–105 + 25% AP.'})],
 soraka:[T('R','R','Wish',[HEAL(c=>(LIN(150,350,3)(c)+.5*c.ap)*(c.hp<.4*c.maxHp?1.5:1))],{note:'Heals 150–350 + 50% AP, +50% below 40% health.'}),T('Q','Q','Starcall (Rejuvenation)',[HOT(c=>LIN(60,120)(c)+.3*c.ap,2.4)],{note:'Heals 60–120 + 30% AP over 2.4 seconds after hitting a champion.'})],
 swain:[T('R','R','Demonic Ascension (one target)',[HOT(c=>12*(LIN(15,45,3)(c)/2+.025*c.ap+.0075*c.bonusHp),6)],{note:'Drains one nearby enemy: about 7.5–22.5 (+2.5% AP + 0.75% bonus health) every half second, counted for 6 seconds.'})],
 sylas:[T('W','W','Kingslayer',[HEAL(c=>(LIN(20,100)(c)+.3*c.ap+.05*c.bonusHp)*(1+Math.min(1,c.missing/c.maxHp)))],{note:'Heals 20–100 + 30% AP + 5% bonus health, up to double at low health.'})],
 tahmkench:[T('E','E','Thick Skin',[GREY(LIN(.15,.47),{dur:2.5})],{note:'Turns 15–47% of the damage he has taken into a shield for 2.5 seconds.'}),T('Q','Q','Tongue Lash (heal)',[HEAL(c=>LIN(10,50)(c)+LIN(.05,.07)(c)*c.missing)],{note:'Heals 10–50 + 5–7% missing health when it hits a champion.'})],
 taric:[T('W','W','Bastion',[SH(c=>LIN(.07,.11)(c)*c.maxHp,{dur:2.5}),RES(c=>LIN(.06,.10)(c)*c.armor,0,Infinity)],{note:'Shield 7–11% max HP for 2.5 seconds; passive +6–10% armor.'}),T('R','R','Cosmic Radiance',[DR(1,2.5)],{note:'Invulnerable for 2.5 seconds after a 2.5-second delay: set it a few spells early.'}),T('Q','Q','Starlight\'s Touch (5 charges)',[HEAL(c=>125+.75*c.ap+.05*c.maxHp)],{note:'Heals 125 + 75% AP + 5% max HP at 5 charges.'})],
 thresh:[T('W','W','Dark Passage',[SH(LIN(50,130),{dur:4})],{note:'Shield 50–130 for 4 seconds (+2 per soul, not counted).'})],
 tryndamere:[T('R','R','Undying Rage',[FLOOR(RK([30,50,70]),5)],{note:'Cannot drop below 30/50/70 health for 5 seconds.'}),T('Q','Q','Bloodlust (100 Fury)',[HEAL(c=>LIN(80,300)(c)+1.5*c.ap)],{note:'Heals 80–300 + 150% AP at 100 Fury (after Undying Rage).'})],
 udyr:[T('W','W','Iron Mantle',[SH(c=>LIN(45,145,6)({...c,r:Math.min(6,Math.ceil(c.level/3))})+.5*c.bonusAd+.4*c.ap+LIN(.02,.035,6)({...c,r:Math.min(6,Math.ceil(c.level/3))})*c.maxHp,{dur:4})],{note:'Shield 45–145 + 50% bonus AD + 40% AP + 2–3.5% max HP for 4 seconds (six ranks, estimated from level; Awaken is not counted).'})],
 urgot:[T('E','E','Disdain',[SH(c=>LIN(55,135)(c)+1.35*c.bonusAd+.135*c.bonusHp,{dur:4})],{note:'Shield 55–135 + 135% bonus AD + 13.5% bonus health for 4 seconds.'})],
 vex:[T('W','W','Personal Space',[SH(c=>LIN(50,150)(c)+.75*c.ap,{dur:2.5})],{note:'Shield 50–150 + 75% AP for 2.5 seconds.'})],
 vi:[T('P','P','Blast Shield',[SH(c=>.10*c.maxHp,{dur:3})],{passive:true,note:'Shield 10% max HP for 3 seconds after her next ability hit.'})],
 viktor:[T('Q','Q','Siphon Power',[SH(c=>LV(30,130)(c)+.2*c.ap,{dur:2})],{note:'Shield 30–130 by level + 20% AP for 2 seconds.'})],
 vladimir:[T('W','W','Sanguine Pool',[UNT(2)],{note:'Untargetable for 2 seconds (the small heal from its damage is not counted).'}),T('R','R','Hemoplague (one champion)',[HEAL(c=>LIN(150,350,3)(c)+.7*c.ap)],{note:'Heals 150–350 + 70% AP after 4 seconds for one infected champion.'})],
 volibear:[T('R','R','Stormbringer',[SH(LIN(175,525,3),{dur:12})],{note:'+175–525 bonus health (counted like a shield).'}),T('E','E','Sky Splitter',[SH(c=>.14*c.maxHp,{dur:3})],{note:'Shield 14% max HP if he stands in his own bolt.'}),T('W','W','Frenzied Maul (bite)',[HEAL(c=>LIN(20,80)(c)+LIN(.08,.20)(c)*c.missing)],{note:'Heals 20–80 + 8–20% missing health on a second Maul.'})],
 warwick:[T('E','E','Primal Howl',[DR(LIN(.35,.55),2.75)],{note:'35–55% damage reduction for up to 2.75 seconds.'})],
 wukong:[T('P','P','Stone Skin',[RES(LV(4.5,10),0,Infinity)],{passive:true,note:'+4.5–10 armor by level (Strength of Stone stacks not counted).'})],
 xayah:[T('R','R','Featherstorm',[UNT(1.5)],{note:'Untargetable for 1.5 seconds.'})],
 yasuo:[T('P','P','Resolve (Flow shield)',[SH(LV(125,600),{dur:1})],{passive:true,firstHit:true,note:'At full Flow, the first champion hit triggers a 125–600 shield for 1 second.'})],
 yone:[T('W','W','Spirit Cleave',[SH(c=>2*(LV(40,90)(c)+.65*c.bonusAd),{dur:1.5})],{note:'Shield 40–90 by level + 65% bonus AD, doubled for hitting a champion, for 1.5 seconds.'})],
 yuumi:[T('E','E','Zoomies',[SH(c=>LIN(65,165)(c)+.4*c.ap,{dur:3})],{note:'Shield 65–165 + 40% AP for 3 seconds.'})],
 zaahen:[T('R','R','Grim Deliverance (wind-up)',[DR(.5,.6)],{note:'50% damage reduction during the 0.6-second wind-up.'}),T('Q','Q','The Darkin Glaive (heal)',[HEAL(c=>LIN(.05,.09)(c)*c.maxHp)],{note:'Heals 5–9% max HP when it hits a champion.'})],
 zed:[T('R','R','Death Mark',[UNT(.6)],{note:'Untargetable during the 0.6-second dash.'})],
 zilean:[T('R','R','Chronoshift (on himself)',[REVIVE({hp:c=>LIN(600,1100,3)(c)+2*c.ap,hold:3})],{note:'On fatal damage he rewinds for 3 seconds (enemy waits), then revives with 600–1100 + 200% AP health.'})],
 darius:[T('Q','Q','Decimate (blade heal)',[HEAL(c=>.17*c.missing)],{note:'Hitting one champion with the blade heals 17% of missing health (more with more champions hit).'})],
 kled:[T('P','P','Skaarl the Cowardly Lizard',[SH(c=>{const n=Math.max(0,Math.min(18,c.level)-1);return 400+(1000/17)*n*(0.7025+0.0175*n);},{dur:Infinity})],{passive:true,note:'Skaarl soaks damage first with his own health (400 + about 59 per level, from the League Wiki), counted like a shield. Bonus health is counted on Kled instead, so the total is the same; remounting is not counted.'}),T('R','R','Chaaaaaaaarge!!!',[SH(c=>LIN(200,400,3)(c)+3*c.bonusAd,{dur:2})],{note:'Shield 200–400 + 300% bonus AD after a full 2-second charge, lasting 2 seconds.'})],
 mordekaiser:[T('W','W','Indestructible',[GREY(.075,{cap:c=>.3*c.maxHp,dur:4,decay:true})],{note:'Shield from his stored potential: only the 7.5% of damage he takes is counted (damage he deals also adds to it in a real fight), up to 30% max HP, decaying over 4 seconds.'})],
 trundle:[T('R','R','Subjugate',[HEAL(c=>(LIN(.2,.3,3)(c)+.0002*c.ap)*c.foeHp),RES(c=>.4*c.foeArmor,c=>.4*c.foeMr,8)],{note:'Heals 20–30% (+2% per 100 AP) of the enemy’s max health and steals 40% of their armor and MR, counted all at once from the enemy’s level stats plus any bonus you entered.'})],
 xinzhao:[T('P','P','Determination (third hit heal)',[HEAL(c=>{const r=[1,6,11].filter(x=>c.level>=x).length;return [.02,.035,.05][r-1]*c.maxHp+[.4,.5,.7][r-1]*c.ap;})],{note:'Every third attack heals 2–5% max HP (+40–70% AP) by level. Choose when his third hit lands.'}),T('R','R','Crescent Guard (far attacker only)',[UNT(4)],{note:'Only for a ranged enemy outside his circle: he takes no damage from champions far away for 4 seconds. Do not use it against melee champions.'})],
 yorick:[T('Q','Q','Last Rites (heal)',[HEAL(c=>{const x=Math.max(1,Math.min(18,c.level));return 8+2*Math.min(x,6)+3*Math.max(0,Math.min(x,12)-6)+5*Math.max(0,x-12)+LIN(.06,.10)(c)*c.missing;})],{note:'Hitting a champion heals by level plus 6–10% of missing health.'})],
 zac:[T('P','P','Cell Division',[REVIVE({hp:c=>.5*c.maxHp,hold:c=>[8,7,6,5,4][[1,6,10,13,17].filter(x=>c.level>=x).length-1]})],{passive:true,note:'On fatal damage he revives with 50% max HP after 8–4 seconds by level. Approximate: in a real fight enemies can kill his blobs, which this does not model.'})],
 blitzcrank:[T('P','P','Mana Barrier',[SH(c=>.35*(c=>{const n=Math.max(0,Math.min(18,c.level)-1);return 267+40*n*(0.7025+0.0175*n);})(c),{dur:10})],{note:'At 30% health he gets a shield of 35% of max mana (base mana by level; mana from items not counted). Choose the hit that takes him there.'})],
 illaoi:[T('P','P','Tentacle heal',[HEAL(c=>.05*c.missing)],{note:'Each tentacle slam that hits a champion heals 5% of missing health.'})],
 nunuwillump:[T('Q','Q','Consume (champion)',[HEAL(c=>(LIN(65,185)(c)+.9*c.ap+.1*c.bonusHp)*.6*(c.hp<.5*c.maxHp?1.5:1))],{note:'Biting a champion heals 60% of 65–185 + 90% AP + 10% bonus health, 50% more below half health.'})],
 jayce:[T('R','R','Mercury Hammer stance',[RES(c=>[5,12,19,26][[1,6,11,16].filter(x=>c.level>=x).length-1]+.075*c.bonusAd,c=>[5,12,19,26][[1,6,11,16].filter(x=>c.level>=x).length-1]+.075*c.bonusAd,Infinity)],{note:'In hammer stance he has +5–26 (+7.5% bonus AD) armor and MR.'})],
 akali:[],ahri:[],akshan:[],aphelios:[],ashe:[],aurelionsol:[],aurora:[],brand:[],caitlyn:[],cassiopeia:[],chogath:[],corki:[],draven:[],ezreal:[],fiddlesticks:[],gnar:[],heimerdinger:[],jhin:[],jinx:[],kalista:[],karthus:[],katarina:[],kogmaw:[],leblanc:[],lillia:[],locke:[],lucian:[],missfortune:[],neeko:[],ornn:[],pyke:[],qiyana:[],quinn:[],reksai:[],samira:[],shaco:[],syndra:[],taliyah:[],talon:[],teemo:[],tristana:[],twistedfate:[],twitch:[],varus:[],vayne:[],veigar:[],velkoz:[],viego:[],xerath:[],yunara:[],zeri:[],ziggs:[],zoe:[],zyra:[],
 yi:[],garen:[],
};
function defensesFor(id){return DEFENSES[id]||[];}
function defenseContext(tool,stats,hpNow,foe){const lv=stats.level;return {r:toolRank(tool,lv),level:lv,ap:stats.ap||0,ad:stats.ad||0,bonusAd:stats.bonusAd||0,baseAd:stats.baseAd||0,
 maxHp:stats.maxHp,bonusHp:stats.bonusHp||0,baseHp:stats.baseHp||0,armor:stats.armor||0,bonusArmor:stats.bonusArmor||0,mr:stats.mr||0,bonusMr:stats.bonusMr||0,hp:hpNow,missing:Math.max(0,stats.maxHp-hpNow),foeHp:foe?foe.maxHp+(foe.bonusHp||0):0,foeArmor:foe?foe.armor:0,foeMr:foe?foe.mr:0};}
const API={MODELS,get,getEvents,generic,autoRanks,skillOrderFor,canChooseOrder,maxOrderOf,byLevel,VERIFIED,RANK_CAP,DEFENSES,defensesFor,defenseContext,toolRank,defenseValue:val};
root.LabAbilities=API;
if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
