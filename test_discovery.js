const assert=require('node:assert/strict');
const E=require('./engine.js');
const s={...E.DEFAULT};
const first=E.exploreThreatAP(s);
assert.equal(first.step,5);
assert(first.maxAP>=1200);
assert.equal(first.bands[0].from,0);
assert.equal(first.bands.at(-1).to,first.maxAP);
assert(first.bands.some(b=>b.kind==='onlyTest'),'Default scenario should have an alternative-only window');
assert(first.bands.some(b=>b.kind==='bothSurvive'));
assert(first.bands.some(b=>b.kind==='bothFall'));
assert.equal(first.now,'onlyTest');
let coverage=0;
for(let i=0;i<first.bands.length;i++){
 const b=first.bands[i];
 assert(b.from<=b.to);
 assert.equal(b.from%first.step,0);assert.equal(b.to%first.step,0);
 if(i)assert.equal(b.from,first.bands[i-1].to+first.step,'Bands must be contiguous, without gaps or overlaps');
 assert(['onlyTest','onlyBase','bothSurvive','bothFall'].includes(b.kind));
 for(let ap=b.from;ap<=b.to;ap+=first.step){
  const cur=E.simulate({...s,ap},s.base),alt=E.simulate({...s,ap},s.test);
  const expected=cur.dead?(alt.dead?'bothFall':'onlyTest'):(alt.dead?'onlyBase':'bothSurvive');
  assert.equal(b.kind,expected,`Misclassified AP ${ap}`);
  coverage++;
 }
}
assert.equal(coverage,first.maxAP/first.step+1);
assert.equal(E.exploreThreatAP({...s,w:false}).now,(E.simulate({...s,w:false},s.base).dead?(E.simulate({...s,w:false},s.test).dead?'bothFall':'onlyTest'):(E.simulate({...s,w:false},s.test).dead?'onlyBase':'bothSurvive')));
const original=E.evaluate(s);
E.exploreThreatAP(s);
const after=E.evaluate(s);
assert.deepEqual(original,after,'Threat window must not mutate existing state or item mechanics');
assert(E.exploreThreatAP({...s,ap:2000}).maxAP>2000, 'Threat Window expands beyond the entered AP');
console.log('PASS: 12 threat-window consistency assertions and exhaustive sampled classification');
