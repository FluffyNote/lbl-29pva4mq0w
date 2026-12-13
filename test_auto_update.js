// The automatic-update pieces: the wiki drift baseline covers every champion, the review file is valid,
// and the workflow runs daily, checks the wiki, tests before publishing and deploys public/.
const assert=require('assert'),fs=require('fs');
const E=require('./engine.js');const R=require('./data/ability_review.js');
const fp=JSON.parse(fs.readFileSync(__dirname+'/data/ability_fingerprints.json','utf8'));
assert.deepEqual(Object.keys(E.ROSTER).filter(id=>!fp[id]),[],'every champion has a verified-numbers fingerprint');
for(const [id,v] of Object.entries(fp)){assert(E.ROSTER[id],id+' is a roster id');assert(Object.values(v).filter(Boolean).length>=4,id+' has its abilities fingerprinted');}
assert(R&&typeof R.changed==='object'&&/^\d{4}-\d\d-\d\d$/.test(R.checked),'review file shape');
for(const id of Object.keys(R.changed))assert(E.ROSTER[id],'review id '+id);
const wf=fs.readFileSync(__dirname+'/.github/workflows/pages.yml','utf8');
assert(/cron: '33 6 \* \* \*'/.test(wf),'daily schedule');
assert(wf.indexOf('update_patch.sh')<wf.indexOf('run_tests.sh')&&wf.indexOf('run_tests.sh')<wf.indexOf('build_public.sh'),'update, then test, then build');
assert(wf.includes('check_drift.sh')&&wf.includes('path: public'),'wiki check and public deploy');
const pub=fs.readFileSync(__dirname+'/tools/build_public.sh','utf8');
for(const f of fs.readFileSync(__dirname+'/index.html','utf8').match(/src="([^"]+\.js)"/g).map(x=>x.slice(5,-1)))assert(pub.includes(f.split('/').pop()),'public build copies '+f);
// Hidden link: search engines are told not to list the site.
assert(/<meta name="robots" content="noindex, nofollow/.test(fs.readFileSync(__dirname+'/index.html','utf8')),'noindex meta');
assert.equal(fs.readFileSync(__dirname+'/robots.txt','utf8'),'User-agent: *\nDisallow: /\n','robots.txt blocks crawlers');
assert(pub.includes('cp robots.txt public/robots.txt'),'public build ships robots.txt');
console.log('test_auto_update: ok');
