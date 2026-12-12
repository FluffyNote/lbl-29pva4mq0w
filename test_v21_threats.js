// v2.1 threat models (Akali, Katarina, Lee Sin, Ezreal, Caitlyn): hand-checked against the
// League Wiki ability data for patch 26.24.
const assert=require('assert');
const E=require('./engine.js');const A=E.ABILITIES;
const near=(a,b,m)=>assert(Math.abs(a-b)<1e-6,`${m}: ${a} vs ${b}`);
const on={q:true,w:true,r:true,eSpell:true,pSpell:true,qRank:5,wRank:5,eSpellRank:5,rRank:3};
const raw=(id,s,ctx,evId,hp=1000,maxHp=2000)=>{const ev=A.getEvents(id,{...on,...s},ctx.ap,ctx).find(e=>e.id===evId);assert(ev,id+' '+evId);return ev.raw(hp,maxHp,ctx);};
const ad={level:18,ap:0,bonusAd:120,baseAd:100,totalAd:220};
// Lee Sin
near(raw('leesin',{},ad,'Q'),180+.9*120,'Lee Q1');
near(raw('leesin',{},ad,'E'),135+.9*220,'Lee E uses total AD');
near(raw('leesin',{},ad,'R'),550+240,'Lee R');
near(raw('leesin',{},ad,'Q_RECAST',1000,2000),(180+108)*1.5,'Lee Q2 at 50% missing HP');
// Ezreal
near(raw('ezreal',{},ad,'Q'),120+1.3*220,'Ezreal Q');
near(raw('ezreal',{},ad,'W'),300+1.15*120,'Ezreal W detonation');
near(raw('ezreal',{},ad,'R'),850+1.1*120,'Ezreal R');
// Caitlyn
near(raw('caitlyn',{},ad,'Q'),230+2.05*220,'Caitlyn Q rank 5');
near(raw('caitlyn',{},ad,'P'),220*1.8,'Caitlyn net Headshot at 18');
near(raw('caitlyn',{modelOptions:{caitlynTrap:'trap'}},ad,'P'),220*1.8+215+36,'Caitlyn trap Headshot');
near(raw('caitlyn',{},{...ad,level:6},'P'),220*1.6,'Caitlyn Headshot level 6');
near(raw('caitlyn',{},ad,'R'),650+120,'Caitlyn R');
// Akali (AP build: base AD only)
const apc={level:11,ap:300,bonusAd:50,baseAd:90,totalAd:140};
near(raw('akali',{},apc,'Q'),145+.65*90+.6*300,'Akali Q ignores bonus AD');
near(raw('akali',{},apc,'E')+raw('akali',{},apc,'E_RECAST'),350+90+330,'Akali E total');
near(raw('akali',{},apc,'P'),53+9*4+.55*300,'Akali Kama at 11');
near(raw('akali',{},apc,'R_RECAST',2000,2000),210+90,'Akali R2 at full HP');
near(raw('akali',{},apc,'R_RECAST',200,2000),(210+90)*(1+2.86*.7),'Akali R2 capped at 70% missing');
// Katarina
near(raw('katarina',{},apc,'Q'),220+.4*300,'Kata Q');
near(raw('katarina',{},apc,'P'),142+.9*300,'Kata dagger at 11');
near(raw('katarina',{modelOptions:{katarinaLotus:15}},apc,'R'),15*(50+.19*300),'Kata full Lotus');
assert.equal(A.getEvents('katarina',{...on,modelOptions:{katarinaDaggers:1}},300,apc).filter(e=>e.stateKey==='pSpell').length,1,'one dagger option');
// Engine integration: every new threat simulates at levels 1, 6, 11, 18 with finite results
for(const id of ['akali','katarina','leesin','ezreal','caitlyn']){
 assert(!E.encounter({opponent:id}).generic,id+' is a real model');
 for(const lvl of [1,6,11,18]){const st={...E.DEFAULT,opponent:id,veigarLevel:lvl,level:lvl,pSpell:true};
  const r=E.evaluate?E.evaluate(st):null;const sim=E.simulate(st,st.base);
  assert(Number.isFinite(sim.damage??sim.totalDamage??0),id+' '+lvl);}
}
console.log('test_v21_threats: ok');
