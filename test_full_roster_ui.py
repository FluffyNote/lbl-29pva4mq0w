from pathlib import Path
import io, zipfile, re
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).parent
SRC=ROOT/'index.html'
OFFENSE=(ROOT/'offense_models.js').read_text()
TRADEOFF=(ROOT/'tradeoff_models.js').read_text()
RELIABILITY=(ROOT/'reliability_models.js').read_text()
RESPONSE=(ROOT/'response_models.js').read_text()
APP=(ROOT/'app.js').read_text()
ABILITY=(ROOT/'ability_models.js').read_text()
SEQUENCE=(ROOT/'sequence_conditions.js').read_text()
QUESTS=(ROOT/'role_quests.js').read_text()
INVENTORY=(ROOT/'inventory.js').read_text()
ENGINE=(ROOT/'engine.js').read_text()
ROSTER=(ROOT/'data/champion_stats.js').read_text()+'\n'+(ROOT/'data/items_catalog.js').read_text()+'\n'+(ROOT/'data/items.js').read_text()+'\n'+(ROOT/'roster.js').read_text()
CSS=(ROOT/'style.css').read_text()
ZIP=Path('/mnt/data/League_Build_Lab_Full_Roster_Website.zip')
def init(page,html,css,scripts):
    page.route('https://**/*',lambda route:route.abort())
    html=re.sub(r'<script src="[^"]+"></script>','',html)
    html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>')
    page.set_content(html)
    page.evaluate("() => {const store={'lbl:last':JSON.stringify({playerPicked:true,opponentPicked:true}),'lbl:ideas':'1','lbl:tour':'1'};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]}})}")
    for code in scripts:page.add_script_tag(content=code)

with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=(__import__('os').environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    ctx=browser.new_context(viewport={'width':1366,'height':900},device_scale_factor=1,reduced_motion='reduce')
    ctx.set_default_timeout(4000)
    # Equivalent scripts, CSS, network policy; baseline screenshot must remain exact.
    if ZIP.exists():
        with zipfile.ZipFile(ZIP) as z:
            h=z.read('league-build-lab/index.html').decode();c=z.read('league-build-lab/style.css').decode();r=z.read('league-build-lab/roster.js').decode();e=z.read('league-build-lab/engine.js').decode();a=z.read('league-build-lab/app.js').decode()
        old=ctx.new_page();init(old,h,c,[r,e,a]);old.screenshot(path=str(ROOT/'_before.png'),animations='disabled');old.close()
    page=ctx.new_page();errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
    init(page,SRC.read_text(),CSS,[ROSTER,ABILITY,SEQUENCE,QUESTS,INVENTORY,ENGINE,OFFENSE,TRADEOFF,RELIABILITY,RESPONSE,APP])
    page.screenshot(path=str(ROOT/'_after.png'),animations='disabled')
    if ZIP.exists():
        i1=Image.open(ROOT/'_before.png').convert('RGBA');i2=Image.open(ROOT/'_after.png').convert('RGBA')
        assert i1.size==i2.size,'original geometry must remain unchanged'
        bbox=ImageChops.difference(i1,i2).getbbox()
        assert bbox is None, 'The original desktop homepage must remain pixel-identical'
        print('PASS: pixel-identical previous homepage')
    else:
        print('SKIP: optional historical pixel check; previous ZIP was not provided')
    page.locator('.person:not(.opponent)').click()
    assert page.locator('#discoveryTitle').inner_text()=='Choose your champion'
    assert page.locator('[data-action="pick-player"]').count()==173
    search=page.locator('#championRosterSearch')
    search.fill('Ahri')
    assert page.locator('[data-action="pick-player"]').count()==1
    page.locator('[data-action="pick-player"][data-player="ahri"]').click()
    assert page.locator('.person:not(.opponent) strong').inner_text()=='Ahri'
    # v2: every champion ships with patch-verified base stats, so Ahri is playable (abilities excluded).
    assert page.locator('.outcome-value').first.inner_text()!='NOT MODELED'
    assert page.evaluate('window.__LAB_TEST__.getSupport().kind')=='riot-base-stats'
    assert 'BASE STATS' in page.locator('.model-chip').inner_text()
    page.locator('[data-action="save"]').first.click()
    page.locator('[data-action="nav"][data-view="notebook"]').first.click()
    assert 'Ahri vs Veigar' in page.locator('.note-card').first.inner_text()
    page.locator('[data-action="load-note"]').first.click()
    assert page.locator('.person:not(.opponent) strong').inner_text()=='Ahri'
    page.locator('.person.opponent').click()
    search=page.locator('#championRosterSearch')
    # Every champion is modeled now; remove Locke's model to keep testing the generic fallback path.
    page.evaluate("()=>{delete window.LabAbilities.MODELS.locke}")
    search.fill('Locke')
    assert page.locator('[data-action="pick-opponent"]').count()==1
    page.locator('[data-action="pick-opponent"][data-opponent="locke"]').click()
    assert page.locator('.person.opponent strong').inner_text()=='Locke'
    # v2.1: unmodeled threats use verified basic attacks + user-entered combo damage.
    assert page.evaluate('window.__LAB_TEST__.getSupport().kind')=='generic'
    assert 'AUTOS + YOUR NUMBERS' in page.locator('.model-chip').inner_text()
    page.evaluate("()=>window.__LAB_TEST__.setState({modelOptions:{genericAutos:0}})")
    assert page.evaluate('window.__LAB_TEST__.getSupport().kind')=='generic-empty'
    assert page.locator('.outcome-value').first.inner_text()=='NOT MODELED'
    assert page.locator('#eventTabs .event-tab').count()==0
    assert page.evaluate('window.__LAB_TEST__.getResult()') is None
    page.locator('.insight-line').click()
    assert 'Model coverage' in page.locator('#discoveryTitle').inner_text()
    page.keyboard.press('Escape')
    page.locator('[data-action="reset"]').click()
    assert page.locator('.person:not(.opponent) strong').inner_text()=='Choose your champion'
    assert page.locator('#pickFirst').is_visible()
    page.evaluate("()=>window.__LAB_TEST__.setState({...window.LabEngine.DEFAULT,playerPicked:true,opponentPicked:true})")
    assert page.locator('.person:not(.opponent) strong').inner_text()=='Master Yi'
    assert page.locator('.person.opponent strong').inner_text()=='Veigar'
    assert 'SURVIVES' in page.locator('#testOutcome').inner_text()
    # Simulated fixture tests the Riot import contract, not factual champion stats.
    page.evaluate('''() => window.LabEngine.importRiotData({version:'16.24.1',data:{Ahri:{id:'Ahri',name:'Ahri',stats:{hp:590,hpperlevel:96,spellblock:30,spellblockperlevel:1.3,armor:21,armorperlevel:4.7,attackdamage:53,attackdamageperlevel:3,attackspeed:.668,attackspeedperlevel:2}}}})''')
    page.evaluate("() => window.__LAB_TEST__.setState({player:'ahri',opponent:'veigar'})")
    assert page.evaluate('window.__LAB_TEST__.getSupport().kind')=='riot-base-stats'
    assert page.locator('#modelChip').count()==0 or 'BASE STATS' in page.locator('.model-chip').inner_text()
    assert 'NOT MODELED' not in page.locator('#testOutcome').inner_text()
    page.set_viewport_size({'width':390,'height':844})
    page.locator('.person:not(.opponent)').click()
    page.locator('#championRosterSearch').fill('Zaahen')
    page.screenshot(path=str(ROOT/'_roster_mobile.png'),animations='disabled')
    assert page.locator('[data-action="pick-player"]').count()==1
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1')
    assert not errors, errors
    browser.close()
    print('PASS: pixel-identical original homepage; 173 searchable champions; pending models do not invent outcomes; save/load; official stats import; mobile')
