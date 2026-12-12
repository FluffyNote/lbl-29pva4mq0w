// v2.1 batch 5 (mages), hand-checked against the League Wiki ability data (patch 26.24).
const assert=require('assert');
const E=require('./engine.js');const A=E.ABILITIES;
const near=(a,b,m)=>assert(Math.abs(a-b)<1e-6,`${m}: ${a} vs ${b}`);
const on={q:true,w:true,r:true,eSpell:true,pSpell:true,qRank:5,wRank:5,eSpellRank:5,rRank:3};
const raw=(id,s,ctx,evId,hp=1000,maxHp=2000)=>{const ev=A.getEvents(id,{...on,...s},ctx.ap,ctx).find(e=>e.id===evId);assert(ev,id+' '+evId);return ev.raw(hp,maxHp,ctx);};
const ap={level:18,ap:400,bonusAd:0,baseAd:100,totalAd:100};
near(raw('anivia',{},ap,'E'),2*(155+220),'Anivia chilled E');
near(raw('azir',{},ap,'W1'),72+110+260,'Azir soldier at 18');
near(raw('hwei',{},ap,'Q'),170+320+.07*2000,'Hwei Devastating Fire');
near(raw('karthus',{},ap,'Q1'),2*(116+140),'Karthus isolated Q');
near(raw('kennen',{},ap,'R'),5*(120+100),'Kennen 5 bolts');
near(raw('neeko',{},ap,'Q'),260+240+2*(135+100),'Neeko 3 blooms');
near(raw('velkoz',{},ap,'R'),950+500,'Vel\'Koz full ray');
const S=require('./data/champion_stats.js').get('Vladimir');const vh=S.hp+S.hpGrowth*17*(.7025+.0175*17)+640;
near(raw('vladimir',{},ap,'E'),180+.06*vh+320,'Vladimir full E');
near(raw('ziggs',{modelOptions:{ziggsMines:3}},ap,'E'),1.8*(190+180),'Ziggs 3 mines');
near(raw('lillia',{},ap,'W'),480+420,'Lillia centre W');
console.log('test_v21_batch5: ok');
