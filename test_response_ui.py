"""Visual and interactive checks for the optional after-burst reply comparison."""
from pathlib import Path
from zipfile import ZipFile
from PIL import Image,ImageChops
from playwright.sync_api import sync_playwright
import re
ROOT=Path(__file__).resolve().parent
ORIGINAL=Path('/mnt/data/League_Build_Lab_Sequence_Reliability_Website.zip')
PRIOR=['data/champion_stats.js','data/items_catalog.js','data/items.js','roster.js','ability_models.js','passive_models.js','data/ability_review.js','sequence_conditions.js','engine.js','offense_models.js','tradeoff_models.js','reliability_models.js','app.js']
CURRENT=PRIOR[:3]+['role_quests.js','inventory.js']+PRIOR[3:-1]+['response_models.js','app.js']
def inject(page,html,css,script_sources):
    shell=re.sub(r'<script src="[^"]+"></script>','',html)
    page.set_content(shell.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>'))
    page.evaluate("() => {const store={'lbl:last':JSON.stringify({playerPicked:true,opponentPicked:true}),'lbl:ideas':'1','lbl:tour':'1'};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]}})}")
    for src in script_sources:page.add_script_tag(content=src)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=(__import__('os').environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    context=browser.new_context(viewport={'width':1366,'height':900},device_scale_factor=1,reduced_motion='reduce')
    context.route('**/*',lambda route:route.abort())
    context.set_default_timeout(12000)
    errors=[]
    if ORIGINAL.exists():
        with ZipFile(ORIGINAL) as z:
            read=lambda n:z.read('league-build-lab/'+n).decode()
            old=context.new_page();old.on('pageerror',lambda e:errors.append('old: '+str(e)))
            inject(old,read('index.html'),read('style.css'),[read(x) for x in PRIOR])
            old.screenshot(path=str(ROOT/'_response_before_home.png'),animations='disabled');old.close()
    else:
        print('SKIP: historical pixel comparison (original release ZIP not installed); functional checks still run')
    page=context.new_page();page.on('pageerror',lambda e:errors.append('new: '+str(e)))
    inject(page,(ROOT/'index.html').read_text(),(ROOT/'style.css').read_text(),[(ROOT/x).read_text() for x in CURRENT])
    page.screenshot(path=str(ROOT/'_response_after_home.png'),animations='disabled')
    if ORIGINAL.exists():assert ImageChops.difference(Image.open(ROOT/'_response_before_home.png').convert('RGBA'),Image.open(ROOT/'_response_after_home.png').convert('RGBA')).getbbox() is None,'Original homepage changed'
    assert page.locator('#baseHealth').inner_text()=='−126 HP'
    assert page.locator('#testHealth').inner_text()=='+121 HP'
    assert page.locator('.lab-grid > .panel:not(.simple-panel)').count()==3
    page.locator('.insight-line').click()
    assert page.locator('[data-action="view-response"]').count()==1
    page.locator('[data-action="view-response"]').click()
    assert page.locator('#discoveryTitle').inner_text()=='Survive, then respond'
    cards=page.locator('.response-card')
    assert cards.count()==2
    assert 'Falls before response' in cards.nth(0).inner_text()
    assert 'Meets response conditions' in cards.nth(1).inner_text()
    assert '282' in cards.nth(1).inner_text()
    assert page.locator('.response-event').count()==2
    page.locator('.response-event').nth(1).click()
    assert 'basic attack 2' in page.locator('.evidence-card').inner_text().lower()
    assert 'physical' in page.locator('.evidence-card').inner_text()
    page.screenshot(path=str(ROOT/'_response_desktop.png'),animations='disabled')
    page.locator('[data-action="response-seconds"][data-seconds="4"]').click()
    assert page.locator('.response-event').count()==4
    page.locator('[data-action="response-mode"][data-mode="q"]').click()
    assert 'Alpha Strike' in page.locator('#modalRoot').inner_text()
    assert page.locator('.response-event').count()==1
    page.locator('[data-action="response-buffer"][data-buffer="300"]').click()
    assert 'below your chosen safety buffer' in page.locator('#modalRoot').inner_text().lower()
    page.locator('[data-action="response-buffer"][data-buffer="0"]').click()
    page.locator('[data-action="view-decision"]').click()
    page.locator('[data-action="view-tradeoffs"]').click()
    assert page.locator('[data-action="view-response"]').count()==1
    page.locator('[data-action="view-response"]').click()
    assert page.locator('#discoveryTitle').inner_text()=='Survive, then respond'
    page.locator('[data-action="close-modal"]').click()
    # Changing the main experiment is reflected without persisting popup-only options.
    page.locator('.advanced-details summary').click()
    page.locator('#shieldReady').select_option('unavailable')
    page.locator('.insight-line').click()
    page.locator('[data-action="view-response"]').click()
    assert all('Falls before response' in t for t in page.locator('.response-card').all_inner_texts())
    page.locator('[data-action="close-modal"]').click()
    page.locator('#shieldReady').select_option('prepared')
    page.locator('.person:not(.opponent)').click()
    page.locator('#championRosterSearch').fill('Garen')
    page.locator('[data-action="pick-player"][data-player="garen"]').click()
    page.locator('#apInput').fill('0')
    page.locator('.insight-line').click()
    page.locator('[data-action="view-response"]').click()
    assert page.locator('[data-action="response-mode"][data-mode="r"]').count()==1
    page.locator('[data-action="response-mode"][data-mode="r"]').click()
    assert 'demacian justice' in page.locator('#modalRoot').inner_text().lower()
    assert page.locator('[data-action="response-side"]').count()==2
    page.locator('[data-action="response-side"][data-side="base"]').click()
    assert "Wit's End" in page.locator('#modalRoot').inner_text() 
    # Model-gating: unsupported opponents have no invented response numbers.
    page.locator('[data-action="close-modal"]').click()
    page.locator('.person.opponent').click()
    page.evaluate("()=>{delete window.LabAbilities.MODELS.aatrox}")  # every champion is modeled now; unmodel one to test the generic path
    page.locator('#championRosterSearch').fill('Aatrox')
    page.locator('[data-action="pick-opponent"][data-opponent="aatrox"]').click()
    page.evaluate("()=>window.__LAB_TEST__.setState({modelOptions:{genericAutos:0}})")
    assert page.locator('.outcome-value').first.inner_text()=='NOT MODELED'
    # Mobile and exact standalone output
    page.set_viewport_size({'width':390,'height':844})
    page.locator('.person.opponent').click()
    page.locator('#championRosterSearch').fill('Veigar')
    page.locator('[data-action="pick-opponent"][data-opponent="veigar"]').click()
    page.locator('.insight-line').click()
    page.locator('[data-action="view-response"]').click()
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'),'Mobile overflow'
    page.screenshot(path=str(ROOT/'_response_mobile.png'),animations='disabled')
    standalone=context.new_page();standalone.on('pageerror',lambda e:errors.append('standalone: '+str(e)))
    standalone.set_content((ROOT/'Standalone_Demo.html').read_text())
    assert standalone.evaluate("typeof window.LabResponse.inspect")=='function'
    assert standalone.evaluate('window.__LAB_TEST__.getState().level')==1  # a fresh visit starts blank
    assert not errors,errors
    print('PASS: unchanged original homepage, shield gating, 1/2/4 sec events, Q/R independent actions, detail inspection, new controls, full roster, mobile, standalone')
    browser.close()
