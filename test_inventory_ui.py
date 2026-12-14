from pathlib import Path
from playwright.sync_api import sync_playwright
import re
P=Path(__file__).parent
SCRIPTS=['data/champion_stats.js','data/items_catalog.js','data/items.js','roster.js','ability_models.js','passive_models.js','data/ability_review.js','sequence_conditions.js','role_quests.js','inventory.js','item_passives.js','engine.js','offense_models.js','tradeoff_models.js','reliability_models.js','response_models.js','app.js']
def install(page):
    html=(P/'index.html').read_text()
    html=re.sub(r'<script src="[^"]+"></script>','',html)
    html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+(P/'style.css').read_text()+'</style>')
    page.set_content(html)
    page.evaluate("""() => {const store={'lbl:last':JSON.stringify({playerPicked:true,opponentPicked:true}),'lbl:ideas':'1','lbl:tour':'1'};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]}});window.__testStore=store;}""")
    for script in SCRIPTS:page.add_script_tag(content=(P/script).read_text())
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=(__import__('os').environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
 page=browser.new_page(viewport={'width':1366,'height':900},device_scale_factor=1)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('**/*',lambda route:route.abort())
 install(page)
 assert 'Your build' in page.locator('#inventoryStatus').inner_text()
 assert 'Wit' in page.locator('#baseButton').inner_text()
 default=page.locator('#baseHealth').inner_text()
 page.locator('#inventoryStatus').click()
 assert page.get_by_role('heading',name='Your build').is_visible()
 assert page.locator('[data-inventory-slot]').count()==6
 page.locator('[data-inventory-slot="1"]').select_option('ruby')
 assert page.locator('[data-inventory-slot="1"]').input_value()=='ruby'
 assert page.evaluate('window.__LAB_TEST__.getState().sharedItems[0]')=='ruby'
 page.locator('[data-action="close-modal"]').click()
 assert page.locator('#baseHealth').inner_text()!=default
 page.locator('#inventoryStatus').click()
 page.locator('[data-inventory-slot="2"]').select_option('mantle')
 assert page.evaluate('window.__LAB_TEST__.getState().sharedItems[1]')=='mantle'
 page.screenshot(path=str(P/'Inventory_Desktop_Popup.png'),full_page=False,animations='disabled')
 page.locator('[data-action="close-modal"]').click()
 page.evaluate("window.__LAB_TEST__.setState({playerRole:'mid',playerBoot:'sorcs',playerQuest:true})")
 page.locator('#inventoryStatus').click()
 assert page.locator('[data-inventory-slot]').count()==5
 assert page.get_by_text('Mid quest boots (set in Role quests)').is_visible()
 assert page.locator('#botBootSelect').count()==0
 page.locator('[data-action="close-modal"]').click()
 page.evaluate("window.__LAB_TEST__.setState({playerRole:'bot',playerQuest:true,playerBoot:'none'})")
 page.locator('#inventoryStatus').click()
 assert page.locator('[data-inventory-slot]').count()==6
 assert page.locator('#botBootSelect').count()==1
 page.locator('#botBootSelect').select_option('mercs')
 assert page.evaluate('window.__LAB_TEST__.getState().botBoot')=='mercs'
 page.locator('[data-action="close-modal"]').click()
 assert page.evaluate("JSON.parse(window.__testStore['lbl:last']).botBoot")=='mercs'
 assert page.evaluate('window.__LAB_TEST__.getState().sharedItems[0]')=='ruby'
 assert page.locator('[data-action="role-quests"]').count()==1
 assert page.locator('#eventTabs .event-tab').count()>0
 page.screenshot(path=str(P/'inventory_desktop_preview.png'),full_page=False,animations='disabled')
 mobile=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1)
 mobile.route('**/*',lambda route:route.abort())
 install(mobile)
 mobile.locator('#inventoryStatus').click()
 assert mobile.get_by_role('heading',name='Your build').is_visible()
 assert mobile.locator('[data-inventory-slot]').count()==6
 mobile.screenshot(path=str(P/'inventory_mobile_preview.png'),full_page=False,animations='disabled')
 # Comparing never changes your build: a new experiment item leaves every slot as it was.
 before=page.evaluate('window.__LAB_TEST__.getState().build')
 page.locator('#testButton').click();page.locator('[data-action="pick-item"][data-item="kaenic"]').first.click()
 assert page.evaluate('window.__LAB_TEST__.getState().build')==before
 assert page.evaluate('window.__LAB_TEST__.getState().test')=='kaenic'
 # Pick another slot to compare: the base becomes that slot's item, the build stays the same.
 page.locator('#inventoryStatus').click();page.locator('[data-action="swap-slot"][data-slot="1"]').click()
 st=page.evaluate('window.__LAB_TEST__.getState()')
 assert st['swapSlot']==1 and st['base']=='ruby' and st['build']==before and 'wits' in st['sharedItems'],st['sharedItems']
 page.locator('[data-action="close-modal"]').click()
 assert 'Ruby' in page.locator('#baseButton').inner_text()
 assert not errors,errors
 print('PASS: desktop/mobile inventory, Mid reserved slot, Bot 7th boots slot, state persistence, original interface')
 browser.close()
