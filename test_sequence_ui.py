"""Interaction and visual regression for the optional sequence and shield checks."""
from pathlib import Path
from zipfile import ZipFile
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
import re
ROOT=Path(__file__).resolve().parent
OLD=Path('/mnt/data/League_Build_Lab_Tradeoff_Lens_Website.zip')
CURRENT=['data/champion_stats.js','data/items_catalog.js','data/items.js','roster.js','ability_models.js','passive_models.js','data/ability_review.js','sequence_conditions.js','role_quests.js','inventory.js','item_passives.js','engine.js','offense_models.js','tradeoff_models.js','reliability_models.js','response_models.js','app.js']
PREVIOUS=['data/champion_stats.js','data/items_catalog.js','data/items.js','roster.js','ability_models.js','passive_models.js','data/ability_review.js','engine.js','offense_models.js','tradeoff_models.js','app.js']
def load(page, html, css, scripts):
    clean=re.sub(r'<script src="[^"]+"></script>','',html)
    page.set_content(clean.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>'))
    page.evaluate("() => {const store={'lbl:last':JSON.stringify({playerPicked:true,opponentPicked:true}),'lbl:ideas':'1','lbl:tour':'1'};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]}})}")
    for script in scripts: page.add_script_tag(content=script)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=(__import__('os').environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    ctx=browser.new_context(viewport={'width':1366,'height':900},device_scale_factor=1,reduced_motion='reduce')
    ctx.route('**/*',lambda route:route.abort())
    ctx.set_default_timeout(9000)
    errors=[]
    if OLD.exists():
        with ZipFile(OLD) as z:
            old=ctx.new_page();old.on('pageerror',lambda err:errors.append('old: '+str(err)))
            load(old,z.read('league-build-lab/index.html').decode(),z.read('league-build-lab/style.css').decode(),[z.read('league-build-lab/'+file).decode() for file in PREVIOUS])
            old.screenshot(path=str(ROOT/'_old_sequence_home.png'),animations='disabled');old.close()
    page=ctx.new_page();page.on('pageerror',lambda err:errors.append('new: '+str(err)))
    load(page,(ROOT/'index.html').read_text(),(ROOT/'style.css').read_text(),[(ROOT/file).read_text() for file in CURRENT])
    page.screenshot(path=str(ROOT/'_new_sequence_home.png'),animations='disabled')
    if OLD.exists():
        assert ImageChops.difference(Image.open(ROOT/'_old_sequence_home.png').convert('RGBA'),Image.open(ROOT/'_new_sequence_home.png').convert('RGBA')).getbbox() is None,'Homepage altered'
    assert page.locator('#baseHealth').inner_text()=='−126 HP'
    # Drill into existing 'Why this item?' popup and test shield readiness.
    page.locator('.insight-line').click()
    assert page.locator('[data-action="view-reliability"]').count()==1
    page.locator('[data-action="view-reliability"]').click()
    assert page.locator('#discoveryTitle').inner_text()=='Will that shield be ready?'
    assert 'Shield is decisive here' in page.locator('#modalRoot').inner_text()
    page.screenshot(path=str(ROOT/'_reliability_desktop.png'),animations='disabled')
    page.locator('[data-action="reliability-apply"][data-mode="unavailable"]').click()
    assert page.evaluate('window.__LAB_TEST__.getState().shieldState')=='unavailable'
    assert page.locator('#testHealth').inner_text().startswith('−')
    page.locator('.insight-line').click();page.locator('[data-action="view-reliability"]').click()
    page.locator('[data-action="reliability-apply"][data-mode="prepared"]').click()
    assert page.locator('#testHealth').inner_text()=='+121 HP'
    # Optional hypothetical physical damage packet, never described as real enemy autos.
    page.locator('.advanced-details summary').click()
    page.locator('#physicalFollowUp').select_option('300')
    assert page.evaluate('window.__LAB_TEST__.getState().physicalFollowUp')==300
    assert page.locator('.event-tab[data-event="FOLLOW_UP"]').count()==1
    page.locator('.event-tab[data-event="FOLLOW_UP"]').click()
    detail=page.locator('#eventDetail').inner_text()
    assert 'physical' in detail.lower() and 'armor' in detail.lower(),detail
    assert 'user-specified physical hit' in detail
    page.locator('.insight-line').click()
    assert page.locator('[data-action="try-miss-spell"]').count()==3
    assert 'FOLLOW_UP' in page.locator('#modalRoot').inner_text()
    page.locator('[data-action="view-tradeoffs"]').click()
    assert 'Find your trade-off' in page.locator('#discoveryTitle').inner_text()
    page.locator('[data-action="close-modal"]').click()
    page.locator('[data-action="save"]').first.click()
    page.locator('[data-action="nav"][data-view="notebook"]').first.click()
    page.locator('[data-action="load-note"]').first.click()
    assert page.evaluate('window.__LAB_TEST__.getState().physicalFollowUp')==300
    assert page.locator('.event-tab[data-event="FOLLOW_UP"]').count()==1
    page.locator('[data-action="share"]').click()
    assert page.evaluate("() => {const code=document.querySelector('#shareLink').textContent.split('#experiment=')[1];return JSON.parse(decodeURIComponent(escape(atob(code.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-code.length%4)%4))))).physicalFollowUp}")==300
    page.locator('[data-action="close-modal"]').click()
    page.locator('[data-action="reset"]').click()
    assert page.locator('#pickFirst').is_visible()  # reset clears everything, champions included
    st=page.evaluate('window.__LAB_TEST__.getState()')
    assert st['level']==1 and st['base']=='none' and st['physicalFollowUp']==0,st
    page.evaluate("()=>window.__LAB_TEST__.setState({...window.LabEngine.DEFAULT,playerPicked:true,opponentPicked:true})")
    page.set_viewport_size({'width':390,'height':844})
    page.locator('.insight-line').click();page.locator('[data-action="view-reliability"]').click()
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth+1'),'Mobile layout overflow'
    page.screenshot(path=str(ROOT/'_reliability_mobile.png'),animations='disabled')
    # The exact standalone demo has all scripts inline and works offline.
    standalone=ctx.new_page();standalone.on('pageerror',lambda err:errors.append('standalone: '+str(err)))
    standalone.set_content((ROOT/'Standalone_Demo.html').read_text())
    assert standalone.evaluate('typeof window.LabReliability.inspect')=='function'
    assert standalone.evaluate('typeof window.LabSequence.additionalEvents')=='function'
    assert standalone.evaluate('window.__LAB_TEST__.getState().level')==1  # a fresh visit starts blank
    assert not errors,errors
    print('PASS: original homepage pixel-identical, shield readiness interactions, physical follow-up, timeline, save/share/reset, trade-off, mobile, standalone')
    browser.close()
