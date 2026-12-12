// v2.1 batch 10 (marksmen, enchanters and newest champions), hand-checked against the League Wiki ability data (patch 26.24).
const assert=require('assert');
const E=require('./engine.js');const A=E.ABILITIES;
const near=(a,b,m)=>assert(Math.abs(a-b)<1e-6,`${m}: ${a} vs ${b}`);
const on={q:true,w:true,r:true,eSpell:true,pSpell:true,qRank:5,wRank:5,eSpellRank:5,rRank:3};
const raw=(id,s,ctx,evId,hp=1000,maxHp=2000)=>{const ev=A.getEvents(id,{...on,modelOptions:s},ctx.ap,ctx).find(e=>e.id===evId);assert(ev,id+' '+evId);return ev.raw(hp,maxHp,ctx);};
const ap={level:18,ap:200,bonusAd:0,baseAd:100,totalAd:100};
const ad={level:18,ap:0,bonusAd:100,baseAd:100,totalAd:200};
near(raw('corki',{corkiMissiles:2},ad,'R'),2*(280+90),'Corki 2 rockets');
near(raw('corki',{corkiW:1},ad,'W'),2*(90+40),'Corki Valkyrie 1 s');
near(raw('kalista',{kalistaSpears:6},ad,'E'),45+140+5*(35+100),'Kalista 6-spear Rend');
near(raw('kogmaw',{kogR:1},ap,'R',2000,2000),180+90,'Kog R full health');
near(raw('kogmaw',{kogR:1},ap,'R',600,2000),2*(180+90),'Kog R below 40%');
near(raw('sivir',{},ad,'Q'),2*(160+70),'Sivir Q both ways');
near(raw('smolder',{smolderStacks:225,critChance:0},ad,'QB',1000,2000),(.025+.005*2.25)*2000,'Smolder burn');
near(raw('zeri',{},ap,'R'),350+220,'Zeri R');
near(raw('locke',{},ap,'R',2000,2000),300+120,'Locke R damage');
near(raw('locke',{},ap,'R',500,2000),99999,'Locke R execute');
near(raw('zaahen',{},ad,'R'),550+200,'Zaahen R');
near(raw('braum',{},ap,'P'),196,'Braum stun at 18');
near(raw('heimerdinger',{},ap,'R'),225+4*58+7.5*58+366,'Heimer Rocket Swarm');
near(raw('nami',{},ap,'R'),350+120,'Nami R');
near(raw('taric',{taricArmor:80},ap,'E'),250+100+40,'Taric Dazzle');
near(raw('yuumi',{yuumiQ:'long'},ap,'Q'),355+60,'Yuumi long Q');
near(raw('zilean',{},ap,'Q2'),300+180,'Zilean second bomb');
near(raw('rell',{},ap,'E',1000,2000),(.07+.06)*2000,'Rell Full Tilt');
// Every champion on the roster now has an ability model.
const ROSTER=require('./roster.js').ROSTER;assert.deepEqual(Object.keys(ROSTER).filter(k=>!A.MODELS[k]),[]);
console.log('test_v21_batch10: ok');
