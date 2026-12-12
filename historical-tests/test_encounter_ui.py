from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from PIL import Image,ImageChops,ImageDraw
ROOT=Path(__file__).resolve().parent
ZIP=Path('/mnt/data/League_Build_Lab_Decision_Evidence_Website.zip')
with ZipFile(ZIP) as f:
 old={k:f.read('league-build-lab/'+k).decode() for k in ('index.html','style.css','engine.js','app.js')}
new={k:(ROOT/k).read_text() for k in old}
assert new['style.css'].startswith(old['style.css']),'Original stylesheet was changed (not appended)' 
# The only HTML changes are number-input cap and slider granularity.
expected_index=old['index.html'].replace('id="apInput" type="number" min="0" max="2000" step="10"','id="apInput" type="number" min="0" step="1"').replace('id="apRange" type="range" min="0" max="1200" value="610" step="10"','id="apRange" type="range" min="0" max="1200" value="610" step="1"')
assert expected_index==new['index.html'],'Unintended main layout HTML changes'
def html(index,css):return index.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>').replace('<script src="engine.js"></script><script src="app.js"></script>','')
def prep(browser,values):
 page=browser.new_page(viewport={'width':1366,'height':900},device_scale_factor=1)
 errors=[]
 page.route('**/*',lambda r:r.abort())
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(html(values['index.html'],values['style.css']))
 page.evaluate("() => {const a={};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>a[k]||null,setItem:(k,v)=>a[k]=v,removeItem:k=>delete a[k]}})}")
 page.add_script_tag(content=values['engine.js'])
 page.add_script_tag(content=values['app.js'])
 return page,errors
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-gpu'])
 a,ea=prep(browser,old)
 a.screenshot(path=str(ROOT/'_before.png'),full_page=True,animations='disabled')
 b,eb=prep(browser,new)
 b.screenshot(path=str(ROOT/'_after.png'),full_page=True,animations='disabled')
 with Image.open(ROOT/'_before.png') as x, Image.open(ROOT/'_after.png') as y:
  assert x.size==y.size,(x.size,y.size)
  # Only the existing champion header's selection cues may differ.
  x=x.copy();y=y.copy()
  ImageDraw.Draw(x).rectangle((750,330,1365,405),fill='black')
  ImageDraw.Draw(y).rectangle((750,330,1365,405),fill='black')
  assert ImageChops.difference(x,y).getbbox() is None,'Homepage visuals changed beyond the champion selection affordance'
 print('PASS: existing homepage layout preserved outside champion selector header')
 assert b.locator('label[for="apInput"]').inner_text()=='Veigar total AP'
 assert b.locator('#apInput').get_attribute('max') is None
 b.locator('#apInput').fill('2500')
 assert b.evaluate('window.__LAB_TEST__.getState().ap')==2500
 assert b.locator('#apRange').input_value()=='2500'
 assert int(b.locator('#apRange').get_attribute('max'))>=3000
 b.locator('[data-action="openBreakpoint"]').click()
 b.locator('[data-action="view-threat"]').click()
 assert b.locator('#discoveryTitle').inner_text()=='The Threat Window'
 assert '3,000 AP' in b.locator('.discovery-scroll').inner_text()
 assert b.locator('.disc-band').count()>0
 b.locator('.disc-range-list button').last.click()
 assert b.locator('#modalRoot').is_hidden()
 b.locator('#apInput').fill('10000')
 assert b.evaluate('window.__LAB_TEST__.getState().ap')==10000
 assert int(b.locator('#apRange').get_attribute('max'))>=12000
 assert b.locator('#breakpointNumber').inner_text() != 'NOT FOUND'
 b.locator('.insight-line').click()
 assert b.locator('#discoveryTitle').inner_text()=='What changed this fight?'
 b.keyboard.press('Escape')
 assert b.locator('#modalRoot').is_hidden()
 # The opponent's existing portrait/name is the new entry point.
 b.locator('.person.opponent').click()
 assert b.locator('#discoveryTitle').inner_text()=='Choose the threat'
 b.locator('[data-action="pick-opponent"][data-opponent="annie"]').click()
 assert b.evaluate('window.__LAB_TEST__.getState().opponent')=='annie'
 assert b.locator('.person.opponent strong').inner_text()=='Annie'
 assert b.locator('label[for="apInput"]').inner_text()=='Annie total AP'
 assert b.locator('[data-spell="r"] small').inner_text()=='Tibbers'
 b.locator('#apInput').fill('610')
 b.locator('.event-tab[data-event="Q"]').click()
 assert 'Disintegrate' in b.locator('#eventDetail').inner_text()
 b.locator('.insight-line').click()
 assert b.locator('#discoveryTitle').inner_text()=='What changed this fight?'
 assert 'Annie' in b.locator('.discovery-scroll').inner_text()
 assert 'Veigar R scales with missing health' not in b.locator('.discovery-scroll').inner_text()
 b.keyboard.press('Escape')
 b.locator('[data-action="save"]').first.click()
 b.locator('[data-action="nav"][data-view="notebook"]').first.click()
 assert 'Annie' in b.locator('.note-card').first.inner_text()
 b.locator('[data-action="load-note"]').first.click()
 assert b.locator('.person.opponent strong').inner_text()=='Annie'
 b.locator('[data-action="nav"][data-view="method"]').first.click()
 assert 'Annie' in b.locator('#methodPanel').inner_text()
 b.locator('[data-action="nav"][data-view="lab"]').first.click()
 b.locator('.person.opponent').focus();b.keyboard.press('Enter')
 assert b.locator('#discoveryTitle').inner_text()=='Choose the threat'
 b.locator('[data-action="pick-opponent"][data-opponent="veigar"]').click()
 assert b.locator('.person.opponent strong').inner_text()=='Veigar'
 b.locator('[data-action="reset"]').click()
 assert b.evaluate('window.__LAB_TEST__.getState().ap')==610
 assert not ea and not eb,(ea,eb)
 b.set_viewport_size({'width':390,'height':844})
 b.screenshot(path=str(ROOT/'_original_ui_mobile.png'),full_page=True,animations='disabled')
 b.locator('.person.opponent').click()
 assert b.locator('#discoveryTitle').inner_text()=='Choose the threat'
 assert b.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'),'Mobile horizontal overflow'
 b.screenshot(path=str(ROOT/'_encounter_popup_mobile.png'),animations='disabled')
 b.locator('[data-action="pick-opponent"][data-opponent="annie"]').click()
 b.locator('#apInput').fill('2500')
 assert b.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'),'Mobile horizontal overflow at high AP'
 assert not eb,eb
 browser.close()
 print('PASS: AP >1200, Threat Window, Annie event damage, Decision Evidence, notebook, keyboard, mobile, no errors')
