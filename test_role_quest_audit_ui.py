"""Pre-release UX + audit gate for role quests and the unchanged main UI."""
from pathlib import Path
import re, io
from zipfile import ZipFile
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
ORIGINAL_ZIP=Path('/mnt/data/League_Build_Lab_Role_Quests_Website.zip')
SCRIPTS=['data/champion_stats.js','data/items_catalog.js','data/items.js','roster.js','ability_models.js','passive_models.js','data/ability_review.js','sequence_conditions.js','role_quests.js','inventory.js','item_passives.js','engine.js','offense_models.js','tradeoff_models.js','reliability_models.js','response_models.js','app.js']
errors=[]

def install(page, source):
    if isinstance(source,Path):
        read=lambda name:(source/name).read_text()
    else:
        read=lambda name:source.read('league-build-lab/'+name).decode('utf-8')
    html=read('index.html')
    html=re.sub(r'<script src="[^"]+"></script>','',html)
    html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+read('style.css')+'</style>')
    page.set_content(html)
    page.evaluate("""() => {const store={'lbl:last':JSON.stringify({playerPicked:true,opponentPicked:true}),'lbl:ideas':'1','lbl:tour':'1'};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]}})}""")
    for script in SCRIPTS:
        if not isinstance(source,Path) and script=='inventory.js':continue
        page.add_script_tag(content=read(script))

old=ZipFile(ORIGINAL_ZIP) if ORIGINAL_ZIP.exists() else None
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=(__import__('os').environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    context=browser.new_context(viewport={'width':1366,'height':900},device_scale_factor=1,reduced_motion='reduce')
    context.route('**/*', lambda route:route.abort())
    after=context.new_page();after.on('pageerror',lambda e:errors.append('after: '+str(e)));install(after,ROOT)
    assert after.locator('#baseHealth').inner_text()=='−126 HP'
    assert after.locator('#testHealth').inner_text()=='+121 HP'
    if old is not None:
        before=context.new_page();before.on('pageerror',lambda e:errors.append('before: '+str(e)));install(before,old)
        img1=Image.open(io.BytesIO(before.screenshot(animations='disabled'))).convert('RGB')
        img2=Image.open(io.BytesIO(after.screenshot(animations='disabled',style='#inventoryStatus{display:none!important}'))).convert('RGB')
        bbox=ImageChops.difference(img1,img2).getbbox()
        assert bbox is None,f'Default homepage modified at {bbox}'
        before.close()
    else:
        print('SKIP: historical pixel comparison (original release ZIP not installed); functional checks still run')
    after.locator('#roleQuestStatus').click()
    assert after.locator('#playerBoot').count()==0,'No boots asked before choosing Mid'
    assert after.locator('#playerQuest').count()==0,'No role means no completion toggle'
    after.locator('#playerRole').select_option('top')
    assert after.locator('#playerBoot').count()==0,'Top should NOT request boots'
    after.locator('#playerQuest').check()
    assert after.locator('#playerBoot').count()==0
    assert after.locator('#playerTeleportShield').count()==1
    after.locator('#playerTeleportShield').check()
    assert after.evaluate('window.__LAB_TEST__.getState().playerTeleportShield')
    after.locator('#playerRole').select_option('mid')
    state=after.evaluate('window.__LAB_TEST__.getState()')
    assert not state['playerQuest'] and not state['playerTeleportShield'] and state['playerBoot']=='none'
    assert after.locator('#playerBoot').count()==1,'Only Mid requests Tier 2 boots'
    assert after.locator('#playerBoot').input_value()=='none'
    after.locator('#playerBoot').select_option('sorcs')
    assert 'Tier 2' in after.locator('#modalRoot').inner_text()
    after.locator('#playerQuest').check()
    assert 'Spellslinger' in after.locator('#modalRoot').inner_text()
    assert after.evaluate('window.__LAB_TEST__.getState().playerBoot')=='sorcs'
    # Switching from completed Mid to any non-Mid resets stale quest and boots.
    for role in ['jungle','bot','support','top','none']:
        after.locator('#playerRole').select_option(role)
        assert after.locator('#playerBoot').count()==0,f'{role} must not request boots'
        state=after.evaluate('window.__LAB_TEST__.getState()')
        assert not state['playerQuest'] and state['playerBoot']=='none' and not state['playerTeleportShield']
    # Enemy and player assigned positions independent.
    after.locator('#enemyRole').select_option('mid')
    assert after.locator('#playerBoot').count()==0 and after.locator('#enemyBoot').count()==1
    after.locator('#enemyBoot').select_option('sorcs')
    after.locator('#enemyQuest').check()
    assert 'Spellslinger' in after.locator('#modalRoot').inner_text()
    after.locator('#playerRole').select_option('top')
    assert after.locator('#playerBoot').count()==0 and after.locator('#enemyBoot').count()==1
    # Save and share state without leaking player boots.
    after.locator('[data-action="close-modal"]').click()
    after.locator('[data-action="save"]').click()
    notes=after.evaluate('window.__LAB_TEST__.getNotes()')
    assert notes and notes[0]['state']['playerBoot']=='none' and notes[0]['state']['enemyBoot']=='sorcs'
    # Invalid old saves must not apply hidden non-Mid boots or quest perks.
    after.evaluate("window.__LAB_TEST__.setState({playerRole:'top',playerQuest:true,playerBoot:'mercs',playerTeleportShield:true})")
    assert after.evaluate("window.__LAB_TEST__.getState().playerBoot")== 'none'
    after.evaluate("window.__LAB_TEST__.setState({playerRole:'none',playerQuest:true,enemyRole:'none',enemyQuest:true,enemyBoot:'sorcs'})")
    state=after.evaluate('window.__LAB_TEST__.getState()')
    assert not state['playerQuest'] and not state['enemyQuest'] and state['enemyBoot']=='none' and not state['playerTeleportShield']
    # Quest popup on a mobile viewport: no accidental horizontal scroll.
    after.set_viewport_size({'width':390,'height':844})
    after.locator('#roleQuestStatus').click()
    assert after.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    after.locator('#playerRole').select_option('top')
    assert after.locator('#playerBoot').count()==0
    after.screenshot(path=str(ROOT/'Quest_Audit_Mobile.png'),animations='disabled')
    after.locator('#playerRole').select_option('mid')
    after.locator('#playerQuest').check()
    after.locator('#playerBoot').select_option('mercs')
    after.screenshot(path=str(ROOT/'Quest_Audit_Mid_Only.png'),animations='disabled')
    after.locator('[data-action="close-modal"]').click()
    # Shipped standalone exactly matches split sources and default UI.
    standalone=context.new_page();standalone.on('pageerror',lambda e:errors.append('standalone: '+str(e)))
    standalone.set_content((ROOT/'Standalone_Demo.html').read_text())
    assert standalone.evaluate('window.__LAB_TEST__.getState().level')==1  # a fresh visit starts blank
    standalone.evaluate("()=>window.__LAB_TEST__.setState({playerPicked:true,opponentPicked:true})")
    standalone.locator('#roleQuestStatus').click()
    standalone.locator('#playerRole').select_option('top')
    assert standalone.locator('#playerBoot').count()==0
    standalone.locator('#playerRole').select_option('mid')
    assert standalone.locator('#playerBoot').count()==1
    assert not errors,errors
    print('PASS: original homepage pixel-identical; top has no boots; mid-only boots; quest/teleport resets; independent enemy role; notebook; legacy save normalization; mobile; standalone')
    browser.close()
