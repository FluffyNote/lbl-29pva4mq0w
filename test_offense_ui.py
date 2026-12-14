"""Visual and interaction regression for optional Counterattack popup. Run with Playwright/Chromium."""
from pathlib import Path
from zipfile import ZipFile
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
import re
ROOT=Path(__file__).resolve().parent
BASELINE=Path('/mnt/data/League_Build_Lab_Modular_Ability_Website.zip')
SCRIPT=['data/champion_stats.js','data/items_catalog.js','data/items.js','roster.js','ability_models.js','passive_models.js','data/ability_review.js','sequence_conditions.js','role_quests.js','inventory.js','item_passives.js','engine.js','offense_models.js','tradeoff_models.js','reliability_models.js','response_models.js','app.js']
def install(page, html, css, files):
    html=re.sub(r'<script src="[^"]+"></script>','',html)
    page.set_content(html.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>'))
    page.evaluate("() => {const store={'lbl:last':JSON.stringify({playerPicked:true,opponentPicked:true}),'lbl:ideas':'1','lbl:tour':'1'};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]}})}")
    for src in files: page.add_script_tag(content=src)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=(__import__('os').environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    ctx=browser.new_context(viewport={'width':1366,'height':900},device_scale_factor=1,reduced_motion='reduce')
    ctx.route('**/*',lambda r:r.abort())
    ctx.set_default_timeout(10000)
    errors=[]
    if BASELINE.exists():
        with ZipFile(BASELINE) as z:
            def read(n):return z.read('league-build-lab/'+n).decode()
            old=ctx.new_page();old.on('pageerror',lambda e:errors.append('original '+str(e)))
            install(old,read('index.html'),read('style.css'),[read(n) for n in ['roster.js','ability_models.js','passive_models.js','data/ability_review.js','engine.js','app.js']])
            old.screenshot(path=str(ROOT/'_before_offense.png'),animations='disabled')
            old.close()
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append('new '+str(e)))
    install(page,(ROOT/'index.html').read_text(),(ROOT/'style.css').read_text(),[(ROOT/n).read_text() for n in SCRIPT])
    page.screenshot(path=str(ROOT/'_after_offense.png'),animations='disabled')
    if BASELINE.exists():
        before=Image.open(ROOT/'_before_offense.png').convert('RGBA')
        after=Image.open(ROOT/'_after_offense.png').convert('RGBA')
        assert ImageChops.difference(before,after).getbbox() is None,'Homepage changed visually'
    assert page.locator('.lab-grid > .panel:not(.simple-panel)').count()==3
    page.locator('.insight-line').click()
    assert page.locator('#discoveryTitle').inner_text()=='What changed this fight?'
    page.locator('.modal [data-action="view-offense"]').click()
    assert page.locator('#discoveryTitle').inner_text()=='Your damage'
    assert 'Alpha Strike' in page.locator('#modalRoot').inner_text()
    assert 'Wuju Style' in page.locator('#modalRoot').inner_text()
    page.locator('[data-action="view-decision"]').click()
    assert page.locator('#discoveryTitle').inner_text()=='What changed this fight?'
    page.locator('[data-action="close-modal"]').click()
    page.locator('.person:not(.opponent)').click()
    page.locator('#championRosterSearch').fill('Garen')
    page.locator('[data-action="pick-player"][data-player="garen"]').click()
    page.locator('.insight-line').click()
    page.locator('.modal [data-action="view-offense"]').click()
    text=page.locator('#modalRoot').inner_text()
    assert 'decisive strike' in text.lower() and 'demacian justice' in text.lower()
    assert '100% HP' in text
    oldR=page.evaluate("() => window.LabOffense.inspect(window.__LAB_TEST__.getState(),'maw').actions.find(a=>a.id==='r').total")
    page.locator('[data-action="offense-health"][data-pct="25"]').click()
    newR=page.evaluate("() => window.LabOffense.inspect(window.__LAB_TEST__.getState(),'maw').actions.find(a=>a.id==='r').total")
    assert newR>oldR,(newR,oldR)
    assert page.evaluate('window.__LAB_TEST__.getState().enemyHpPct')==25
    assert '25% HP' in page.locator('#modalRoot').inner_text()
    page.screenshot(path=str(ROOT/'_counterattack_preview.png'),animations='disabled',full_page=True)
    page.locator('[data-action="close-modal"]').click()
    page.locator('[data-action="save"]').first.click()
    page.locator('[data-action="nav"][data-view="notebook"]').first.click()
    page.locator('[data-action="load-note"]').first.click()
    assert page.evaluate('window.__LAB_TEST__.getState().enemyHpPct')==25
    page.locator('[data-action="share"]').click()
    assert 'enemyHpPct' in page.evaluate("() => decodeURIComponent(escape(atob((document.querySelector('#shareLink').textContent.split('#experiment=')[1]).replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-document.querySelector('#shareLink').textContent.split('#experiment=')[1].length%4)%4))))")
    page.locator('[data-action="close-modal"]').click()
    page.set_viewport_size({'width':390,'height':844})
    page.locator('.insight-line').click()
    page.locator('.modal [data-action="view-offense"]').click()
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'),'Mobile horizontal overflow'
    page.screenshot(path=str(ROOT/'_counterattack_mobile.png'),animations='disabled',full_page=True)
    assert not errors,errors
    browser.close()
    print('PASS: visual regression, Yi Q, Garen Q/R, health controls, save/share persistence, and mobile popup')
