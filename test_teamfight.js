// Teamfight fit in Find my best pick: team-comp rules by champion class, with reasons that name the champions.
const assert=require('assert');const DR=require('./draft.js');
// Against divers, a peeling support scores higher than a squishy immobile mage, and says why.
const dive=['zed','vi','khazix','camille','talon'];
const peel=DR.teamfight('janna',['jinx','garen'],dive),soft=DR.teamfight('xerath',['jinx','garen'],dive);
assert(peel.score>soft.score,JSON.stringify([peel,soft]));assert(peel.reasons.some(r=>/dive the backline/.test(r)&&/peels/.test(r)),peel.reasons);
assert(soft.reasons.some(r=>/easy target/.test(r)),soft.reasons);
// Against poke, an engage tank beats a slow melee pick.
const poke=['xerath','jayce','varus','ziggs','karma'];
const eng=DR.teamfight('malphite',[],poke);assert(eng.score>55&&eng.reasons.some(r=>/poke from range/.test(r)&&/jump on them/.test(r)),JSON.stringify(eng));
// Against two or more tanks, sustained damage beats burst.
const tanks=['malphite','sejuani','ornn','jinx','nautilus'];
const dps=DR.teamfight('vayne',[],tanks),burst=DR.teamfight('zed',[],tanks);assert(dps.score>burst.score,JSON.stringify([dps,burst]));
// Wombo: a follow-up mage after an engage teammate.
const wombo=DR.teamfight('orianna',['malphite'],['ahri','zed']);assert(wombo.reasons.some(r=>/Follows up when Malphite starts a fight/.test(r)),wombo.reasons);
// Too little to go on: no part, and no invented numbers.
assert.equal(DR.teamfight('ahri',[],['zed']),null);
// It is part of the ranked score and its bar.
const r=DR.rank({role:'support',allies:['jinx','garen'],enemies:dive,limit:3});assert(r.picks.every(p=>typeof p.fight==='number'));
console.log('test_teamfight: ok');
