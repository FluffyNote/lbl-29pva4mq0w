// v2.1 batch 4 threats, hand-checked against the League Wiki ability data (patch 26.24).
const assert=require('assert');
const E=require('./engine.js');const A=E.ABILITIES;
const near=(a,b,m)=>assert(Math.abs(a-b)<1e-6,`${m}: ${a} vs ${b}`);
const on={q:true,w:true,r:true,eSpell:true,pSpell:true,qRank:5,wRank:5,eSpellRank:5,rRank:3};
const raw=(id,s,ctx,evId,hp=1000,maxHp=2000)=>{const ev=A.getEvents(id,{...on,...s},ctx.ap,ctx).find(e=>e.id===evId);assert(ev,id+' '+evId);return ev.raw(hp,maxHp,ctx);};
const ad={level:18,ap:0,bonusAd:100,baseAd:100,totalAd:200};
const ap={level:18,ap:400,bonusAd:0,baseAd:100,totalAd:100};
near(raw('nidalee',{},ap,'Q'),3.25*(150+200),'Nidalee max javelin');
near(raw('nidalee',{},ap,'P',1000,2000),1.3*(80+75+160)*(1+1.75*.5),'Nidalee Takedown at 18, 50% missing');
near(raw('elise',{},ap,'P',1000,2000),170+(.08+.12)*1000,'Elise bite');
near(raw('kindred',{},ad,'E',1000,2000),200+200+100+(.05+.02)*1000,'Kindred E with 4 marks');
near(raw('warwick',{},ad,'Q'),.10*2000+240+55+15,'Warwick Q with on-hit at 18');
near(raw('yi',{},ad,'Q'),1.75*(100+120),'Yi Alpha Strike single target');
near(raw('yi',{},ad,'E1'),40+35,'Yi Wuju');
near(raw('briar',{},ad,'E'),600+300,'Briar full scream');
near(raw('belveth',{},ad,'E1',1000,2000),(18+24)*1.5,'Bel\'Veth slash at 50% HP');
console.log('test_v21_batch4: ok');
// part B
{const near=(a,b,m)=>assert(Math.abs(a-b)<1e-6,`${m}: ${a} vs ${b}`);
const on={q:true,w:true,r:true,eSpell:true,pSpell:true,qRank:5,wRank:5,eSpellRank:5,rRank:3};
const raw=(id,s,ctx,evId,hp=1000,maxHp=2000)=>{const ev=A.getEvents(id,{...on,...s},ctx.ap,ctx).find(e=>e.id===evId);assert(ev,id+' '+evId);return ev.raw(hp,maxHp,ctx);};
const ad={level:18,ap:0,bonusAd:100,baseAd:100,totalAd:200};
near(raw('nocturne',{},ad,'R'),400+120,'Nocturne R');
near(raw('xinzhao',{},ad,'R',1000),275+100+150,'Xin R 15% current');
near(raw('jarvaniv',{},ad,'R'),450+180,'J4 R');
near(raw('wukong',{},ad,'R'),.16*2000+550,'Wukong R cast');
near(raw('olaf',{},ad,'E'),250+.5*(200+30+50),'Olaf E with Ragnarok');
near(raw('trundle',{},ad,'R'),.30*2000,'Trundle R');
const q=A.getEvents('jarvaniv',on,0,ad).find(e=>e.id==='Q');near(q.appliesArmorReduction,.26,'J4 Q armor reduction');
console.log('test_v21_batch4 part B: ok');}
