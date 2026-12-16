// Meta updater: counts Riot match results per champion and position for the newest patch (offline fixture).
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'meta-'));
const run=(fx='meta')=>cp.execFileSync('python3',['-I',path.join(__dirname,'tools','update_meta.py'),'--fixture',path.join(__dirname,'tests','fixtures',fx)],{env:{...process.env,META_OUT_DIR:dir,PYTHONDONTWRITEBYTECODE:'1'}}).toString();
run('meta_old');run();
// The finished patch is kept for patch alerts.
{const P=require(path.join(dir,'meta_prev.js'));assert.equal(P.patch,'16.23');assert.equal(P.builds.Malphite.top.games,1);assert.equal(P.builds.Malphite.top.winRate,100);}
const load=()=>{const f=path.join(dir,'meta_builds.js');delete require.cache[f];return require(f);};
let M=load();
assert.equal(M.patch,'16.24');assert.equal(M.games,4,'remake and older patch left out');
const m=M.builds.Malphite.top;assert.equal(m.games,4);assert.equal(m.winRate,25);
assert.deepEqual(m.byLength,{mid:[4,1]},'wins by game length');assert.deepEqual(m.order,{3075:0,3068:1,3143:2},'buy order from timelines');
assert.deepEqual(m.items[0],[3068,100]);assert(m.items.some(x=>x[0]===3075&&x[1]===100));
assert(!m.items.some(x=>x[0]===2003||x[0]===3340),'no potions or trinkets');
assert.deepEqual(m.boots[0],[3047,100],'Armored Advance folds into Plated Steelcaps');
assert(M.builds.Ahri.mid.boots.some(b=>b[0]===3020));assert(M.builds.Ahri.mid.boots.some(b=>b[0]===3006),'Gunmetal Greaves folds into Berserker');assert(!M.builds.Ahri.mid.items.some(i=>i[0]===3172));
assert.deepEqual(m.vs.Darius,[1,1],'lane matchup counted');assert.deepEqual(M.builds.Darius.top.vs.Malphite,[1,0]);
assert.deepEqual(m.spells,[['4,12',75,3],['4,14',25,1]],'summoner spells as pairs');assert.deepEqual(m.runes[0],['8400:8437,8446,8444,8242|8000:9111,8014|5008,5008,5011',75,3],'most common rune page first');assert.equal(m.runes.length,2);
const R=require(path.join(dir,'runes_catalog.js'));assert.equal(R.perks[8437].name,'Grasp of the Undying');assert.equal(R.styles[8400].name,'Resolve');assert.equal(R.shards[5011],'Health');
// Running again does not count the same games twice.
run();M=load();assert.equal(M.games,4);
// No key, live mode: nothing changes and it exits cleanly.
const out=cp.execFileSync('python3',['-I',path.join(__dirname,'tools','update_meta.py')],{env:{...process.env,META_OUT_DIR:dir,RIOT_API_KEY:''}}).toString();
assert(/no RIOT_API_KEY/.test(out));
console.log('test_meta_tool: ok');
