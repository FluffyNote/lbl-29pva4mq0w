// Duel mode and the newest passives: every champion pair runs, numbers stay sane.
global.window=global;require('./data/champion_stats.js');
const E=require('./engine.js'),O=require('./offense_models.js'),A=require('./ability_models.js');require('./passive_models.js');
const assert=require('assert');
const ids=E.ROSTER_LIST.map(c=>c.id).filter(id=>A.MODELS[id]);
let ran=0,results={you:0,enemy:0,both:0,none:0};
for(let i=0;i<ids.length;i++){
 const s={...E.DEFAULT,player:ids[i],opponent:ids[(i*11+5)%ids.length],level:13,veigarLevel:13,ap:0,enemyBonusAd:0,base:'none',test:'none',hpPct:100,enemyHpPct:100};
 Object.assign(s,A.autoRanks(s.opponent,13));
 const d=O.duel(s,'none');if(!d.ready)continue;ran++;
 assert(['you','enemy','both','none'].includes(d.winner),d.winner);results[d.winner]++;
 assert(d.yourHp>=0&&d.foeHp>=0&&d.yourHp<=d.yourMaxHp+1&&d.foeHp<=d.foeMaxHp+1,`${s.player} vs ${s.opponent}`);
 for(let k=1;k<d.timeline.length;k++)assert(d.timeline[k].time>=d.timeline[k-1].time);
 if(d.winner==='you')assert(d.foeHp===0);if(d.winner==='enemy')assert(d.yourHp===0);
}
assert(ran>150,'duels ran: '+ran);
// The last eight passives, plus Kai'Sa and Zeri, now add damage.
for(const id of ['akshan','briar','tahmkench','xinzhao','rell','renataglasc','kayle','mel','kaisa','zeri']){
 const m=A.MODELS[id];const s={qRank:5,wRank:5,eSpellRank:5,rRank:3,q:1,w:1,eSpell:1,r:1,pSpell:1,modelOptions:{}};
 const c={level:16,ap:100,bonusAd:50,totalAd:150,baseAd:100,casterBonusHp:800,casterArmor:120,casterMr:80};
 const ev=A.getEvents(m,s,100,c).filter(e=>e.stateKey==='pSpell');
 assert(ev.length&&ev.every(e=>e.raw(1500,2500,c)>0),id);
}
console.log('test_duel: ok',ran,'duels',JSON.stringify(results));
