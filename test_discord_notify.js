// Discord posts: release and patch alert messages, and the webhook address check (never printed).
const assert=require('assert');const N=require('./tools/discord_notify.js');const notes=require('./data/patch_notes.js');
const m=N.releaseMessage(notes,'0.3.3');assert(m&&m.includes(notes.current)&&m.includes('Open the site')&&m.length<=1900);
assert(!/claude|chatgpt|openai|\bAI\b/i.test(m),'no assistant names in posts');
assert.equal(N.releaseMessage(notes,notes.current),null,'no post when the version did not change');
assert.equal(N.releaseMessage({current:'9.0.1',NOTES:[{version:'9.0.1',quiet:true,title:'x',notes:['y']}]},'9.0.0'),null,'quiet versions are not announced');
const a={ready:true,patch:'16.25',prevPatch:'16.24',alerts:[{name:'Malphite',role:'top',notes:['Win rate up from 50% to 55%']}],wiki:[{name:'Zed'}]};
const t=N.alertsMessage(a);assert(t.includes('Malphite')&&t.includes('16.25')&&t.includes('Zed'));
assert.equal(N.alertsMessage({ready:false,alerts:[],wiki:[]}),null);
assert.equal(N.plain('@everyone *x*'),'@​everyone \\*x\\*');
process.env.DISCORD_WEBHOOK_URL='https://example.com/hook';assert.equal(N.webhook(),null);
process.env.DISCORD_WEBHOOK_URL='https://discord.com/api/webhooks/123/abc_DEF-1';assert(N.webhook());
delete process.env.DISCORD_WEBHOOK_URL;assert.equal(N.webhook(),null);
console.log('test_discord_notify: ok');
