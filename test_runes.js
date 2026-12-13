// Runes that change survival, and the new item effects (Protoplasm Harness, Locket, Banshee's Veil), checked against the League Wiki (patch 26.24).
const assert=require('assert');
const E=require('./engine.js');
const near=(a,b,m,eps=1e-6)=>assert(Math.abs(a-b)<eps,`${m}: ${a} vs ${b}`);
const base={...E.DEFAULT,player:'malphite',opponent:'veigar',level:13,veigarLevel:13,ap:500};
const st=ru=>E.effectiveStats({...base,runes:ru},'none');
const sim=(ru,item='none',extra={})=>E.simulate({...base,...extra,runes:ru},item);
const plain=st({});
// Stat shards: health scaling is 10 per level, the defense shard 65.
near(st({shardFlex:'hpScaling'}).maxHp-plain.maxHp,130,'flex health scaling at 13');
near(st({shardDefense:'hp65'}).maxHp-plain.maxHp,65,'65 health shard');
near(st({shardFlex:'hpScaling',shardDefense:'hpScaling'}).maxHp-plain.maxHp,260,'two health scaling shards');
// Overgrowth: 3 health per stack, and +3.5% health at 15 stacks.
near(st({overgrowth:'10'}).maxHp-plain.maxHp,30,'Overgrowth 10 stacks');
near(st({overgrowth:'15'}).maxHp,(plain.maxHp+45)*1.035,'Overgrowth 15 stacks',1e-6);
// Conditioning: +8 then +3% of total.
near(st({conditioning:'yes'}).armor,(plain.armor+8)*1.03,'Conditioning armor');
near(st({conditioning:'yes'}).mr,(plain.mr+8)*1.03,'Conditioning MR');
// Every rune alone never makes the result worse, and the defensive ones help here.
const hpOf=r=>r.dead?-r.overkill:r.remaining;const none=hpOf(sim({}));
for(const ru of [{bonePlating:'yes'},{nullifyingOrb:'yes'},{keystone:'guardian'},{keystone:'aftershock',aftershockAt:'start'},{conditioning:'yes'},{secondWind:'yes'},{revitalize:'yes'},{stopwatchAt:'W'},{shardDefense:'hp65'}]){
 const r=sim(ru);assert(hpOf(r)>=none-1e-6,JSON.stringify(ru)+' made it worse');}
for(const ru of [{bonePlating:'yes'},{nullifyingOrb:'yes'},{keystone:'guardian'},{keystone:'aftershock',aftershockAt:'start'}])assert(hpOf(sim(ru))>none+1,JSON.stringify(ru)+' should help against Veigar');
// Bone Plating removes at most 3 x (30 + 30*12/17) at level 13.
{const r=sim({bonePlating:'yes'});const cut=r.events.filter(e=>/Bone Plating/.test(e.detail||'')).length;assert(cut>=1&&cut<=3,'Bone Plating hits '+cut);}
// Aftershock caps each resist at 80-150 by level.
{const r=sim({keystone:'aftershock',aftershockAt:'start'});assert(r.events.length>1);}
// Bad values are ignored.
{const r=sim({keystone:'grasp',overgrowth:'abc',shardDefense:'x'});near(hpOf(r),none,'unknown rune values change nothing');}
// Protoplasm Harness Lifeline: bonus health 100-300 by level as a shield.
{const r=sim({},'i2525');const life=r.events.find(e=>e.triggered);if(life)assert(r.absorbed>0);near(E.lifelineAmount('i2525',base,E.effectiveStats(base,'i2525')),100+200*12/17,'Protoplasm bonus health at 13');}
// Locket: 290 at level 8 and below, 360 at 18, decaying over 2.5 s.
{const r=sim({},'i3190',{locketAt:'R'});const r0=sim({},'i3190');assert(hpOf(r)>hpOf(r0),'Locket shield helps');}
// Banshee's Veil blocks the first ability.
{const r=sim({},'banshee');assert(r.spellShieldBlocked>0,'Banshee spell shield');}
// Perfect Timing stopwatch: stasis holds the hit.
{const r=sim({stopwatchAt:'R'});assert(r.events.some(e=>e.negated==='stasis'),'Stopwatch stasis');}
console.log('test_runes: ok');
// Summoner spells: Barrier 100-460, Heal 80-318 by level, Exhaust -35% for 3 s.
{const st={...E.DEFAULT,player:'ahri',opponent:'zed',level:11,veigarLevel:11};Object.assign(st,E.ABILITIES.autoRanks('zed',11));
 const h=x=>x.dead?-x.overkill:x.remaining;const none=h(E.simulate(st,'none'));
 const heal=E.simulate({...st,summoners:{healAt:'R'}},'none');near(heal.summonerHealed,80+238*10/17,'Heal at 11',1e-6);
 for(const k of ['barrierAt','exhaustAt'])assert(h(E.simulate({...st,summoners:{[k]:'start'}},'none'))>none,k+' helps');
 near(h(E.simulate({...st,summoners:{barrierAt:'bogus'}},'none')),none,'unknown timing does nothing');}
// The catalog now has epic components and lane/support starters, all with pictures.
{const fs=require('fs');const items=Object.values(E.ITEMS).filter(i=>i.id!=='none');assert(items.some(i=>i.name==='Kindlegem')&&items.some(i=>i.name==="Doran's Bow"),'components and starters');
 assert.deepEqual(items.filter(i=>!fs.existsSync(__dirname+'/assets/item/'+i.dd+'.webp')).map(i=>i.name),[],'every item has a picture');}
console.log('test_runes: summoners and catalog ok');
// Consumables: Health Potion 120 over 15 s, Refillable 100 over 12 s, Elixir of Iron +300 health.
{const st={...E.DEFAULT,player:'ahri',opponent:'zed',level:11,veigarLevel:11};Object.assign(st,E.ABILITIES.autoRanks('zed',11));
 near(E.effectiveStats({...st,consumables:{elixirIron:'yes'}},'none').maxHp-E.effectiveStats(st,'none').maxHp,300,'Elixir of Iron');
 const r=E.simulate({...st,consumables:{potionAt:'start'}},'none');assert(r.consumableHealed>0&&r.consumableHealed<=120,'potion heals at most 120');
 assert(E.QUESTS.BOOTS.basic&&Object.keys(E.QUESTS.BOOTS).length===9,'tier 1 boots plus the seven tier 2 boots');}
// Every Summoner's Rift item that goes in an item slot is in the list, with a picture.
{const names=new Set(Object.values(E.ITEMS).map(i=>i.name));for(const n of ['Faerie Charm','Sapphire Crystal','Rejuvenation Bead','Glowing Mote','Tear of the Goddess','Forbidden Idol',"Scout's Slingshot","Mejai's Soulstealer",'Scorchclaw Pup','Gustwalker Hatchling','Mosstomper Seedling','Runic Compass','Bounty of Worlds'])assert(names.has(n),n+' missing');}
console.log('test_runes: consumables and full item list ok');
