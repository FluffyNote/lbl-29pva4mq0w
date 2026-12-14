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
// 0.1.4: cooldown recasts, ability haste and weaving autos.
{
 const s={...E.DEFAULT,player:'yasuo',opponent:'poppy',level:11,veigarLevel:11,ap:0,enemyBonusAd:0,base:'none',test:'none',hpPct:100,enemyHpPct:100};
 Object.assign(s,A.autoRanks('poppy',11));
 const d=O.duel(s,'none');assert(d.ready);
 const q=d.timeline.filter(h=>h.side==='you'&&/Steel Tempest/.test(h.title)).map(h=>h.time);
 assert(q.length>=3,'Yasuo recasts Q');for(let k=1;k<q.length;k++)assert(q[k]-q[k-1]>=1.3-1e-9,'Q respects its cooldown');
 const e=d.timeline.filter(h=>h.side==='you'&&/Sweeping Blade/.test(h.title)).map(h=>h.time);
 for(let k=1;k<e.length;k++)assert(e[k]-e[k-1]>=6-1e-9,'E waits for its per-target timer');
 assert(d.timeline.some(h=>h.side==='you'&&h.title==='Basic attack')&&d.timeline.some(h=>h.side==='enemy'&&h.title==='Basic attack'),'both sides weave autos');
 assert(d.recasts.you>0&&d.recasts.enemy>0);
 // Ability haste: more recasts with a haste item.
 const ah=Object.keys(E.ITEMS).find(k=>E.ITEMS[k].ah>=20&&E.ITEMS[k].kind!=='component'&&(E.ITEMS[k].ad||0)>0);
 const s2={...s,player:'ahri',opponent:'garen'};Object.assign(s2,A.autoRanks('garen',11));
 s2.enemyHpPct=100;const low=O.duel({...s2,hpPct:100},'none');
 const sOff={...s2};const base=O.duel(sOff,'none');
 assert(base.haste.you===0&&low.ready);
 if(ah){const withAh=O.duel(sOff,ah);assert(withAh.haste.you>=20,'item haste counted: '+ah);}
 const C=require('./data/ability_cooldowns.js');assert(Object.keys(C).length>=170&&C.Ahri.Q.length===5);
}
console.log('test_duel 0.1.4: ok');
// 0.1.6: crowd control and counters.
{
 const mk=(a,b,lvl=11)=>{const s={...E.DEFAULT,player:a,opponent:b,level:lvl,veigarLevel:lvl,ap:0,enemyBonusAd:0,base:'none',test:'none',hpPct:100,enemyHpPct:100};Object.assign(s,A.autoRanks(b,lvl));return s;};
 const CC=require('./data/ability_cc.js');assert(Object.keys(CC).length>=150&&CC.Yasuo.E.dash&&CC.Lux.Q.cc[0].type==='root');
 // Poppy W stops Yasuo's dash.
 let d=O.duel(mk('yasuo','poppy'),'none');
 assert(d.timeline.some(h=>h.note&&/Steadfast Presence stops Yasuo's Sweeping Blade/.test(h.title)),'Poppy W stops Yasuo E');
 // Last Breath only after a knock-up.
 const tl=d.timeline.filter(h=>h.side==='you');const r=tl.find(h=>/Last Breath/.test(h.title)),q3=tl.find(h=>/tornado/.test(h.title));
 if(r)assert(q3&&q3.time<=r.time,'Yasuo R waits for a knock-up');
 // Wind Wall blocks Ahri's projectiles.
 d=O.duel(mk('ahri','yasuo'),'none');
 assert(d.timeline.some(h=>h.note&&/blocked by Wind Wall/.test(h.title)),'Wind Wall blocks projectiles');
 // Garen Q silences: Leona casts nothing during it.
 d=O.duel(mk('garen','leona'),'none');const sil=d.timeline.find(h=>h.side==='you'&&/silences/.test(h.title));
 assert(sil,'Garen Q silences');const m=/silences ([0-9.]+) s/.exec(sil.title);const until=sil.time+Number(m[1]);
 assert(!d.timeline.some(h=>h.side==='enemy'&&!h.note&&h.title!=='Basic attack'&&h.time>sil.time+1e-6&&h.time<until-1e-6),'no Leona spells while silenced');
 // Mercury's Treads shorten a stun by 30%.
 const s1=mk('garen','leona');const plain=O.duel(s1,'none').timeline.find(h=>/Shield of Daybreak · stuns/.test(h.title));
 const s2={...s1,build:['boot:mercs','none','none','none','none','none'],sharedItems:['boot:mercs','none','none','none','none'],swapSlot:1,base:'none'};
 const merc=O.duel(s2,'none').timeline.find(h=>/Shield of Daybreak · stuns/.test(h.title));
 if(plain&&merc)assert(/stuns 0.7 s/.test(merc.title)&&/stuns 1 s/.test(plain.title),merc.title+' | '+plain.title);
}
console.log('test_duel 0.1.6: ok');
// 0.1.7: damage runes for both sides.
{
 const mk=(a,b,runes,lvl=11)=>{const s={...E.DEFAULT,player:a,opponent:b,level:lvl,veigarLevel:lvl,ap:0,enemyBonusAd:0,base:'none',test:'none',hpPct:100,enemyHpPct:100,runes};Object.assign(s,A.autoRanks(b,lvl));return s;};
 const plain=O.duel(mk('annie','garen',{}),'none');
 for(const ks of Object.keys(O.KEYSTONES)){const d=O.duel(mk('annie','garen',{keystone:ks}),'none');assert(d.ready,ks);
  if(['electrocute','arcanecomet','darkharvest'].includes(ks))assert(d.timeline.some(h=>h.side==='you'&&new RegExp(O.KEYSTONES[ks]).test(h.title)&&h.damage>0)||d.winner==='enemy'&&d.time<3,ks+' procs');}
 // Electrocute: 70-240 by level (+10% bonus AD, +5% AP), raw before magic resist.
 const el=O.duel(mk('annie','garen',{keystone:'electrocute'}),'none').timeline.find(h=>h.title==='Electrocute');assert(el&&el.damage>0);
 // Enemy runes count too, and change the result.
 const foe=O.duel(mk('annie','garen',{enemyKeystone:'conqueror',enemyDamageRune:'cutdown'}),'none');
 assert(foe.runes.enemy.keystone==='conqueror'&&foe.runes.enemy.damageRune==='cutdown');
 const sum=d=>d.timeline.filter(h=>h.side==='enemy').reduce((a,h)=>a+(h.damage||0),0);
 assert(sum(foe)>sum(plain)+20,'enemy runes add damage');
 // Lethal Tempo speeds up attacks; Hail of Blades adds true damage hits.
 const n=d=>d.timeline.filter(h=>h.side==='you'&&h.title==='Basic attack').length;
 const yi0=O.duel(mk('jinx','garen',{}),'none'),yi1=O.duel(mk('jinx','soraka',{keystone:'lethaltempo'}),'none');
 assert(yi1.timeline.some(h=>h.title==='Lethal Tempo bolt'),'tempo bolts');
 const hob=O.duel(mk('jinx','soraka',{keystone:'hailofblades'}),'none');assert(hob.timeline.some(h=>h.title==='Hail of Blades'),'hail');
 // Unknown values are ignored.
 assert(O.duel(mk('annie','garen',{keystone:'nonsense',damageRune:'x'}),'none').runes.you.keystone==='none');
}
console.log('test_duel 0.1.7: ok');
// 0.1.9: choose your skill order.
{
 assert.equal(A.skillOrderFor('ahri','EQ'),'EQWEEREEQQRQQWWRWW');
 for(const o of ['QW','QE','WQ','WE','EQ','EW']){const seq=A.skillOrderFor('garen',o);assert.equal(seq.length,18);
  const c=L=>[...seq].filter(x=>x===L).length;assert(c('Q')===5&&c('W')===5&&c('E')===5&&c('R')===3,o);assert.equal(A.maxOrderOf(seq),o+'QWE'.replace(o[0],'').replace(o[1],''));}
 assert.equal(A.skillOrderFor('ahri','QQ'),A.MODELS.ahri.skillOrder,'bad choices fall back');
 const s={...E.DEFAULT,player:'ahri',opponent:'garen',level:9,veigarLevel:9,ap:0,enemyBonusAd:0,base:'none',test:'none',hpPct:100,enemyHpPct:100};Object.assign(s,A.autoRanks('garen',9));
 const q=O.combo({...s,skillOrder:'QW'},'none'),e=O.combo({...s,skillOrder:'EQ'},'none');
 assert(/Q 5/.test(q.ranks)&&/E 5/.test(e.ranks),q.ranks+' | '+e.ranks);assert(Math.abs(q.total-e.total)>1,'skill order changes damage');
}
console.log('test_duel 0.1.9: ok');
console.log('test_duel: all ok');
