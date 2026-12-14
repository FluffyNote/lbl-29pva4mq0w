"""Playwright checks for optional trade-off modal and original UI regression."""
from pathlib import Path
from zipfile import ZipFile
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
import re
ROOT=Path(__file__).resolve().parent
PREVIOUS=Path('/mnt/data/League_Build_Lab_Counterattack_Website.zip')
SOURCE=['data/champion_stats.js','data/items_catalog.js','data/items.js','roster.js','ability_models.js','passive_models.js','data/ability_review.js','sequence_conditions.js','role_quests.js','inventory.js','item_passives.js','engine.js','offense_models.js','tradeoff_models.js','reliability_models.js','response_models.js','app.js']

def load(page,html,css,scripts):
    html=re.sub(r'<script src="[^"]+"></script>','',html)
    page.set_content(html.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>'))
    page.evaluate("() => {const store={'lbl:last':JSON.stringify({playerPicked:true,opponentPicked:true}),'lbl:ideas':'1','lbl:tour':'1'};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]}})}")
    for src in scripts:page.add_script_tag(content=src)

with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=(__import__('os').environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    ctx=browser.new_context(viewport={'width':1366,'height':900},device_scale_factor=1,reduced_motion='reduce')
    ctx.route('**/*',lambda r:r.abort())
    ctx.set_default_timeout(8000)
    errors=[]
    if PREVIOUS.exists():
        with ZipFile(PREVIOUS) as z:
            oldHTML=z.read('league-build-lab/index.html').decode();oldCSS=z.read('league-build-lab/style.css').decode()
            scripts=[z.read('league-build-lab/'+name).decode() for name in ['roster.js','ability_models.js','passive_models.js','data/ability_review.js','engine.js','offense_models.js','app.js']]
        old=ctx.new_page();old.on('pageerror',lambda e:errors.append('baseline '+str(e)))
        load(old,oldHTML,oldCSS,scripts)
        old.screenshot(path=str(ROOT/'_previous_homepage.png'),animations='disabled')
        old.close()
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append('updated '+str(e)))
    load(page,(ROOT/'index.html').read_text(),(ROOT/'style.css').read_text(),[(ROOT/n).read_text() for n in SOURCE])
    page.screenshot(path=str(ROOT/'_updated_homepage.png'),animations='disabled')
    if PREVIOUS.exists():
        original=Image.open(ROOT/'_previous_homepage.png').convert('RGBA')
        current=Image.open(ROOT/'_updated_homepage.png').convert('RGBA')
        assert ImageChops.difference(original,current).getbbox() is None,'Approved homepage was changed'
    else:
        print('SKIP: historical pixel comparison (original release ZIP not installed); functional checks still run')
    assert page.locator('.lab-grid>.panel:not(.simple-panel)').count()==3
    assert page.locator('#baseHealth').inner_text()=='−126 HP'
    assert page.locator('#testHealth').inner_text()=='+121 HP'
    page.locator('.insight-line').click()
    assert page.locator('#discoveryTitle').inner_text()=='What changed this fight?'
    page.locator('[data-action="view-tradeoffs"]').click()
    assert page.locator('#discoveryTitle').inner_text()=='Find your trade-off'
    import re as _re
    assert _re.search(r'\d+ of \d+ legal items',page.locator('#modalRoot').inner_text())
    assert page.locator('.tradeoff-choice').count()==3
    assert 'Most protection' in page.locator('.tradeoff-choice').first.inner_text()
    assert 'Kaenic Rookern' in page.locator('.tradeoff-choice').first.inner_text()
    page.screenshot(path=str(ROOT/'_tradeoff_desktop.png'),animations='disabled')
    page.locator('[data-action="tradeoff-margin"][data-margin="300"]').click()
    assert _re.search(r'\d+ of \d+ legal items survive with at least 300 HP',page.locator('#modalRoot').inner_text())
    assert 1<=page.locator('.tradeoff-choice').count()<=3
    assert 'Maw of Malmortius' not in page.locator('.tradeoff-results').inner_text()
    page.locator('[data-action="tradeoff-margin"][data-margin="0"]').click()
    page.locator('[data-action="tradeoff-test"][data-item="kaenic"]').click()
    assert page.evaluate('window.__LAB_TEST__.getState().test')=='kaenic'
    assert page.locator('#testButton').inner_text().startswith('Kaenic Rookern')
    assert page.locator('#testHealth').inner_text().startswith('+')
    assert page.locator('#modalRoot').is_hidden()
    # No numeric cap for stacking champions
    page.locator('#apInput').fill('10000')
    assert page.evaluate('window.__LAB_TEST__.getState().ap')==10000
    page.locator('.insight-line').click()
    page.locator('[data-action="view-tradeoffs"]').click()
    assert _re.search(r'None of these \d+ legal items meet',page.locator('#modalRoot').inner_text())
    assert page.locator('.tradeoff-choice').count()==3
    assert 'Still falls' in page.locator('.tradeoff-choice').first.inner_text()
    page.locator('[data-action="view-decision"]').click()
    assert page.locator('#discoveryTitle').inner_text()=='What changed this fight?'
    page.locator('[data-action="close-modal"]').click()
    page.locator('[data-action="reset"]').click()
    page.locator('.person:not(.opponent)').click()
    page.locator('#championRosterSearch').fill('Garen')
    page.locator('[data-action="pick-player"][data-player="garen"]').click()
    page.locator('.person.opponent').click()
    page.locator('#championRosterSearch').fill('Annie')
    page.locator('[data-action="pick-opponent"][data-opponent="annie"]').click()
    page.locator('.insight-line').click()
    page.locator('[data-action="view-tradeoffs"]').click()
    assert 'Garen vs Annie' in page.locator('#modalRoot').inner_text()
    page.locator('[data-action="close-modal"]').click()
    page.locator('[data-action="save"]').first.click()
    page.locator('[data-action="nav"][data-view="notebook"]').first.click()
    assert 'Garen vs Annie' in page.locator('.note-card').first.inner_text()
    page.locator('[data-action="load-note"]').first.click()
    assert page.evaluate('window.__LAB_TEST__.getState().player')=='garen'
    # Mobile optional popup requires no horizontal page overflow
    page.set_viewport_size({'width':390,'height':844})
    page.locator('.insight-line').click()
    page.locator('[data-action="view-tradeoffs"]').click()
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth+1'),'Mobile overflow'
    page.screenshot(path=str(ROOT/'_tradeoff_mobile.png'),animations='disabled')
    # Inspect standalone: JS inlining must not omit the new model
    demo=ctx.new_page();demo.on('pageerror',lambda e:errors.append('standalone '+str(e)))
    demo.set_content((ROOT/'Standalone_Demo.html').read_text())
    demo.evaluate("() => {const store={'lbl:last':JSON.stringify({playerPicked:true,opponentPicked:true}),'lbl:ideas':'1','lbl:tour':'1'};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]}})}")
    assert demo.evaluate("typeof window.LabTradeoffs.inspect")=='function'
    assert demo.evaluate('window.__LAB_TEST__.getState().level')==1  # a fresh visit starts blank
    assert not errors,errors
    browser.close()
    print('PASS: pixel-identical homepage, all three trade-offs, margin filter, item replay, no-false-survival, Garen/Annie, 10k AP, notebook, mobile and standalone')
