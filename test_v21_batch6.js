// v2.1 batch 6 (supports), hand-checked against the League Wiki ability data (patch 26.24).
const assert=require('assert');
const E=require('./engine.js');const A=E.ABILITIES;
const near=(a,b,m)=>assert(Math.abs(a-b)<1e-6,`${m}: ${a} vs ${b}`);
const on={q:true,w:true,r:true,eSpell:true,pSpell:true,qRank:5,wRank:5,eSpellRank:5,rRank:3};
const raw=(id,s,ctx,evId,hp=1000,maxHp=2000)=>{const ev=A.getEvents(id,{...on,...s},ctx.ap,ctx).find(e=>e.id===evId);assert(ev,id+' '+evId);return ev.raw(hp,maxHp,ctx);};
const ap={level:18,ap:200,bonusAd:0,baseAd:100,totalAd:100};
near(raw('thresh',{},ap,'R'),500+200,'Thresh R');
near(raw('blitzcrank',{},ap,'E'),200+50,'Blitz Power Fist');
near(raw('nautilus',{},ap,'R'),400+160,'Naut R primary');
near(raw('morgana',{},ap,'W',1000,2000),4*(35+20)*1.5,'Morgana W 4 ticks at 50% HP');
near(raw('seraphine',{},ap,'Q',200,2000),(160+80)*1.75,'Seraphine Q capped +75%');
near(raw('alistar',{},ap,'E2'),275,'Alistar stun attack at 18');
near(raw('senna',{},{level:18,ap:0,bonusAd:100,baseAd:100,totalAd:200},'R'),550+115,'Senna R');
// New models whose P slot is core damage start with it switched on in the app.
assert(A.MODELS.vayne.pDefault&&!A.MODELS.zed.pDefault);
console.log('test_v21_batch6: ok');
