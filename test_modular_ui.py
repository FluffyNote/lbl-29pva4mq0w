"""Browser regression: same homepage, richer Ahri events, same original UI."""
from pathlib import Path
from zipfile import ZipFile
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
OLD=Path('/mnt/data/League_Build_Lab_Full_Roster_Website.zip')

def load(page, html, style, scripts):
    import re
    html=re.sub(r'<script src="[^"]+"></script>', '', html)
    html=html.replace('<link rel="stylesheet" href="style.css">', '<style>'+style+'</style>')
    page.set_content(html)
    page.evaluate("""() => {const store={'lbl:last':JSON.stringify({playerPicked:true,opponentPicked:true}),'lbl:ideas':'1','lbl:tour':'1'};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]}})}""")
    for js in scripts: page.add_script_tag(content=js)

with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=(__import__('os').environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    ctx=browser.new_context(viewport={'width':1366,'height':900},device_scale_factor=1,reduced_motion='reduce')
    ctx.route('https://**/*',lambda r:r.abort())
    ctx.set_default_timeout(6000)
    errors=[]
    if OLD.exists():
        with ZipFile(OLD) as z:
            base='league-build-lab/'
            h=z.read(base+'index.html').decode();css=z.read(base+'style.css').decode()
            scripts=[z.read(base+x).decode() for x in ['roster.js','engine.js','app.js']]
        old=ctx.new_page();old.on('pageerror',lambda e:errors.append('old '+str(e)))
        load(old,h,css,scripts)
        old.screenshot(path=str(ROOT/'_baseline_default.png'),animations='disabled')
        old.close()
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
    load(page,(ROOT/'index.html').read_text(),(ROOT/'style.css').read_text(),[(ROOT/f).read_text() for f in ['data/champion_stats.js','data/items_catalog.js','data/items.js','roster.js','ability_models.js','passive_models.js','data/ability_review.js','sequence_conditions.js','role_quests.js','inventory.js','item_passives.js','engine.js','offense_models.js','tradeoff_models.js','reliability_models.js','response_models.js','app.js']])
    page.screenshot(path=str(ROOT/'_current_default.png'),animations='disabled')
    if OLD.exists():
        prev=Image.open(ROOT/'_baseline_default.png').convert('RGBA')
        curr=Image.open(ROOT/'_current_default.png').convert('RGBA')
        assert prev.size==curr.size,(prev.size,curr.size)
        assert ImageChops.difference(prev,curr).getbbox() is None, 'Original first screen changed'
        print('PASS: original homepage pixel-identical to previous ZIP')
    assert page.locator('.lab-grid>.panel:not(.simple-panel)').count()==3
    page.locator('.person.opponent').click()
    page.locator('#championRosterSearch').fill('Ahri')
    assert page.locator('[data-action="pick-opponent"]').count()==1
    assert 'Modeled abilities' in page.locator('[data-action="pick-opponent"]').inner_text()
    page.locator('[data-action="pick-opponent"][data-opponent="ahri"]').click()
    assert page.locator('.person.opponent strong').inner_text()=='Ahri'
    assert page.locator('.event-tab').count()==5  # v2: Ahri E (Charm) is modeled
    assert page.locator('.event-tab[data-event="Q_RETURN"]').count()==1
    page.locator('.event-tab[data-event="Q_RETURN"]').click()
    assert 'true' in page.locator('#eventDetail').inner_text().lower()
    assert 'bypasses MR' in page.locator('#eventDetail').inner_text()
    page.locator('.insight-line').click()
    assert page.locator('#discoveryTitle').inner_text()=='What changed this fight?'
    assert page.locator('[data-action="try-miss-spell"]').count()==4,'Q return should not create duplicate skip-Q button'
    page.locator('[data-action="try-miss-spell"][data-spell="q"]').click()
    assert page.locator('.event-tab[data-event="Q_RETURN"]').count()==0
    page.locator('[data-action="reset"]').click()
    page.locator('.person:not(.opponent)').click()
    page.locator('[data-action="pick-player"][data-player="yi"]').click()
    page.locator('.person.opponent').click()
    page.locator('[data-action="pick-opponent"][data-opponent="ahri"]').click()
    page.locator('#apInput').fill('2500')
    assert page.evaluate('window.__LAB_TEST__.getState().ap')==2500
    page.locator('[data-action="save"]').first.click()
    page.locator('[data-action="nav"][data-view="notebook"]').first.click()
    assert 'Ahri' in page.locator('.note-card').first.inner_text()
    page.locator('[data-action="load-note"]').first.click()
    assert page.locator('.person.opponent strong').inner_text()=='Ahri'
    page.locator('.event-tab[data-event="Q_RETURN"]').click()
    page.screenshot(path=str(ROOT/'_modular_ahri_preview.png'),animations='disabled',full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    page.screenshot(path=str(ROOT/'_modular_ahri_mobile.png'),animations='disabled',full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'),'mobile horizontal overflow'
    page.locator('.person.opponent').click()
    page.evaluate("()=>{delete window.LabAbilities.MODELS.aatrox}")  # every champion is modeled now; unmodel one to test the generic path
    page.locator('#championRosterSearch').fill('Aatrox')
    page.locator('[data-action="pick-opponent"][data-opponent="aatrox"]').click()
    page.evaluate("()=>window.__LAB_TEST__.setState({modelOptions:{genericAutos:0}})")
    assert page.evaluate('window.__LAB_TEST__.getSupport().ready') is False
    assert page.locator('.outcome-value').first.inner_text()=='NOT MODELED'
    assert not errors,errors
    browser.close()
    print('PASS: Ahri selector, four events, true hit detail, skipped Q, uncapped AP, save/load, unsupported gating, mobile')
