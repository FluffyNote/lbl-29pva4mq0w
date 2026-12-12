from pathlib import Path
from io import BytesIO
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from PIL import Image,ImageChops,ImageDraw

ROOT=Path(__file__).resolve().parent
ZIP=Path('/mnt/data/League_Build_Lab_Experiment_Website.zip')

def make_html(idx,css):
    return idx.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>').replace('<script src="engine.js"></script><script src="app.js"></script>','')

def prepare(page,html,engine,app):
    page.route('**/*',lambda route: route.abort())
    errs=[]
    page.on('pageerror',lambda e:errs.append(str(e)))
    page.set_content(html,wait_until='domcontentloaded')
    page.evaluate("() => { const store={};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]}}}) }")
    page.add_script_tag(content=engine)
    page.add_script_tag(content=app)
    return errs

with ZipFile(ZIP) as f:
    prefix='league-build-lab/'
    original={n:f.read(prefix+n).decode() for n in ('index.html','style.css','engine.js','app.js')}
modified={n:(ROOT/n).read_text() for n in original}
assert modified['index.html']==original['index.html'].replace('id="apInput" type="number" min="0" max="2000" step="10"','id="apInput" type="number" min="0" step="1"').replace('id="apRange" type="range" min="0" max="1200" value="610" step="10"','id="apRange" type="range" min="0" max="1200" value="610" step="1"'),'Main layout HTML changed beyond AP input configuration'
assert modified['style.css'].startswith(original['style.css']),'Original CSS rules changed'
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-gpu'])
    opts={'viewport':{'width':1366,'height':900},'device_scale_factor':1}
    old=browser.new_page(**opts)
    e1=prepare(old,make_html(original['index.html'],original['style.css']),original['engine.js'],original['app.js'])
    old.screenshot(path=str(ROOT/'_original_preview.png'),full_page=True,animations='disabled')
    new=browser.new_page(**opts)
    e2=prepare(new,make_html(modified['index.html'],modified['style.css']),modified['engine.js'],modified['app.js'])
    new.screenshot(path=str(ROOT/'_restored_preview.png'),full_page=True,animations='disabled')
    with Image.open(ROOT/'_original_preview.png') as a,Image.open(ROOT/'_restored_preview.png') as b:
        assert a.size==b.size, f'Original layout dimensions changed: {a.size} vs {b.size}'
        # The encounter selector labels now show tiny chevrons. All content outside that
        # existing header region must remain pixel-identical to the original UI.
        a=a.copy();b=b.copy()
        ImageDraw.Draw(a).rectangle((750,330,1365,405),fill='black')
        ImageDraw.Draw(b).rectangle((750,330,1365,405),fill='black')
        assert ImageChops.difference(a,b).getbbox() is None,'Original UI changed outside the champion selector header'
        print('PASS: original layout pixel-identical outside existing selector labels')
    assert new.locator('#baseButton').inner_text().startswith("Wit's End")
    assert new.locator('#testButton').inner_text().startswith('Maw')
    assert new.locator('#labPanel').is_visible()
    assert new.locator('.insight-line').get_attribute('role')=='button'
    new.locator('.insight-line').click()
    assert new.locator('#discoveryTitle').inner_text()=='What changed this fight?'
    assert new.locator('.disc-table tbody tr').count()==3
    assert 'shield is decisive' in new.locator('.discovery-scroll').inner_text()
    assert new.locator('.evidence-trial').count()==3
    assert new.locator('.evidence-equation').is_visible()
    new.screenshot(path=str(ROOT/'_decision_popup_preview.png'),full_page=False,animations='disabled')
    assert new.locator('.disc-stats').first.is_visible()
    new.locator('[data-action="try-miss-spell"][data-spell="w"]').click()
    assert not new.evaluate('window.__LAB_TEST__.getState().w')
    assert new.locator('.spell-chip[data-spell="w"]').get_attribute('aria-pressed')=='false'
    assert new.locator('#modalRoot').is_hidden()
    new.locator('[data-action="reset"]').click()
    new.locator('.insight-line').click()
    new.locator('[data-action="view-threat"]').click()
    assert new.locator('#discoveryTitle').inner_text()=='The Threat Window'
    assert new.locator('.disc-band').count()>2
    assert new.locator('.disc-range-list button').count()>2
    new.locator('.disc-band.zone-bothSurvive').first.click()
    assert new.locator('#modalRoot').is_hidden()
    assert new.evaluate('window.__LAB_TEST__.getState().ap')!=610
    new.locator('[data-action="openBreakpoint"]').click()
    assert new.locator('#bpTitle').inner_text()=='The breakpoint, explained'
    new.locator('[data-action="view-threat"]').click()
    assert new.locator('#discoveryTitle').inner_text()=='The Threat Window'
    new.locator('.disc-range-list button').last.click()
    assert new.locator('#modalRoot').is_hidden()
    new.locator('.insight-line').focus()
    new.keyboard.press('Enter')
    assert new.locator('#discoveryTitle').inner_text()=='What changed this fight?'
    new.keyboard.press('Escape')
    assert new.locator('#modalRoot').is_hidden()
    assert not e1 and not e2,(e1,e2)
    new.set_viewport_size({'width':390,'height':844})
    new.locator('[data-action="reset"]').click()
    new.screenshot(path=str(ROOT/'_mobile_preview.png'),full_page=True,animations='disabled')
    new.locator('[data-action="openBreakpoint"]').click()
    new.locator('[data-action="view-threat"]').click()
    assert new.locator('.disc-track').is_visible()
    assert new.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'),'Mobile horizontal overflow'
    new.screenshot(path=str(ROOT/'_threat_popup_mobile.png'),full_page=False,animations='disabled')
    print('PASS: modal interaction, AP testing, keyboard access, mobile responsive, no page JS errors')
    browser.close()
