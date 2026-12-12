// Summons, pets and damage-over-time that used to be left out, hand-checked against the League Wiki (patch 26.24).
const assert=require('assert');
const E=require('./engine.js');const A=E.ABILITIES;
const near=(a,b,m)=>assert(Math.abs(a-b)<1e-6,`${m}: ${a} vs ${b}`);
const on={q:true,w:true,r:true,eSpell:true,pSpell:true,qRank:5,wRank:5,eSpellRank:5,rRank:3};
const ev=(id,o,ctx,evId)=>A.getEvents(id,{...on,modelOptions:o},ctx.ap,ctx).find(e=>e.id===evId);
const raw=(id,o,ctx,evId,hp=1000,maxHp=2000)=>{const e=ev(id,o,ctx,evId);assert(e,id+' '+evId);return e.raw(hp,maxHp,ctx);};
const ap={level:18,ap:200,bonusAd:0,baseAd:100,totalAd:100};
const ad={level:18,ap:0,bonusAd:100,baseAd:100,totalAd:200};
// Heimerdinger: 2 turrets for 4 s = 2 x floor(7) shots of 23 + 35% AP.
near(raw('heimerdinger',{heimTurrets:2,heimSec:4},ap,'Q'),14*(23+70),'Heimer turrets');
assert(!ev('heimerdinger',{heimTurrets:0},ap,'Q'),'no turrets means no turret event');
// Yorick Maiden at R3: 3 s x (100 + 30% bonus AD).
near(raw('yorick',{yorickSec:3},ad,'R'),3*(100+30),'Maiden of the Mist');
// Annie Tibbers R3, 2 s: floor(2.8)=2 attacks of 70+10% AP and 8 aura ticks of 5+1% AP.
near(raw('annie',{tibbersSec:2},ap,'R2'),2*(70+20)+8*(5+2),'Tibbers');
// Zyra: 2 plants, 4 s: floor(3.2)=3 attacks of 75+20% AP, second plant 50%.
near(raw('zyra',{zyraPlants:2,zyraSec:4},ap,'PL'),3*(75+40)*1.5,'Zyra plants');
// Ivern Daisy R3, 4 s: floor(4.8)=4 attacks of 130 + 15% AP.
near(raw('ivern',{daisySec:4},ap,'R'),4*(130+30),'Daisy');
// Bard: 20 chimes, 2 meep attacks: 2 x (30 + 24 + 40% AP).
near(raw('bard',{bardChimes:20,bardMeeps:2},ap,'P'),2*(54+80),'Bard meeps');
// Lulu Pix: three bolts of 39 + 5% AP at level 18.
near(raw('lulu',{},ap,'P'),117+30,'Pix bolts');
// Lillia Dream Dust: (5% + 1.25% per 100 AP) of max HP.
near(raw('lillia',{},ap,'P'),.075*2000,'Dream Dust');
// Darius: 5 stacks bleeding 2 s at level 18: 5 x (30 + 25 bonus AD) x 2/5.
near(raw('darius',{dariusStacks:5,dariusBleed:2},ad,'P'),5*55*2/5,'Hemorrhage bleed');
// Urgot: one leg at 18: 100% AD + 6% max HP.
near(raw('urgot',{urgotLegs:1},ad,'P'),200+.06*2000,'Echoing Flames');
// Twitch: 6 stacks x 2 s x 5 true at 18 with no AP.
near(raw('twitch',{twitchAttacks:6,twitchVenom:2},ad,'PV'),60,'Deadly Venom ticks');
// Naafiri at 18: 5 Packmates x 2 attacks x (20 + 4% bonus AD).
near(raw('naafiri',{naafiriPack:2},ad,'PK'),10*(20+4),'Packmates');
// Amumu Cursed Touch is 10% of the magic damage after Curse.
{const evs=A.getEvents('amumu',{...on,modelOptions:{amumuW:2}},200,ap);const later=evs.filter(e=>e.time>.8&&e.damageType==='magic');const p=evs.find(e=>e.id==='P');near(p.raw(1000,2000,ap),.1*later.reduce((a,e)=>a+e.raw(1000,2000,ap),0),'Cursed Touch');assert.equal(p.damageType,'true');}
// Brand with all four abilities detonates at 2.4 s: burn from the first three stacks until then.
near(raw('brand',{},ap,'PB'),.02*2000*((2.2/4)+(1.9/4)+(1.2/4)),'Ablaze burn');
console.log('test_v21_pets: ok');
