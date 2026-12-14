"""Role-quest browser regression against shipped standalone HTML and split source."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from zipfile import ZipFile
import re
ROOT=Path(__file__).resolve().parent
SCRIPTS=['data/champion_stats.js','data/items_catalog.js','data/items.js','roster.js','ability_models.js','passive_models.js','data/ability_review.js','sequence_conditions.js','role_quests.js','inventory.js','item_passives.js','engine.js','offense_models.js','tradeoff_models.js','reliability_models.js','response_models.js','app.js']
errors=[]
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=(__import__('os').environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    context=browser.new_context(viewport={'width':1366,'height':900},device_scale_factor=1,reduced_motion='reduce')
    context.set_default_timeout(12000)
    context.route('**/*',lambda route:route.abort())
    page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
    html=(ROOT/'index.html').read_text()
    shell=re.sub(r'<script src="[^"]+"></script>','',html).replace('<link rel="stylesheet" href="style.css">','<style>'+(ROOT/'style.css').read_text()+'</style>')
    page.set_content(shell)
    page.evaluate("""() => {const store={'lbl:last':JSON.stringify({playerPicked:true,opponentPicked:true}),'lbl:ideas':'1','lbl:tour':'1'};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]}})}""")
    for name in SCRIPTS:page.add_script_tag(content=(ROOT/name).read_text())
    assert page.locator('#baseHealth').inner_text()=='−126 HP'
    assert page.locator('#testHealth').inner_text()=='+121 HP'
    assert page.locator('.lab-grid>.panel:not(.simple-panel)').count()==3
    assert page.locator('#roleQuestStatus').count()==1
    # Top reward available at level 20 only after completion.
    page.locator('#roleQuestStatus').click()
    assert page.locator('#discoveryTitle').inner_text()=='Role quests — 2026'
    assert page.locator('#playerRole').count()==1
    page.locator('#playerRole').select_option('top')
    assert 'On completion' in page.locator('#modalRoot').inner_text()
    page.locator('#playerQuest').check()
    page.locator('#playerTeleportShield').check()
    assert page.evaluate('window.__LAB_TEST__.getState().playerTeleportShield')
    page.locator('[data-action="close-modal"]').click()
    assert page.locator('#yiLevel').get_attribute('max')=='20'
    page.locator('#yiLevel').fill('20')
    assert page.locator('#yiLevelOut').inner_text()=='20'
    # Reopen and remove quest; level auto-limited to 18.
    page.locator('#roleQuestStatus').click()
    page.locator('#playerQuest').uncheck()
    page.locator('[data-action="close-modal"]').click()
    assert page.locator('#yiLevel').get_attribute('max')=='18'
    assert page.locator('#yiLevelOut').inner_text()=='18'
    # Mid quest, AP before reward, and item upgrade.
    page.locator('#roleQuestStatus').click()
    page.locator('#enemyRole').select_option('mid')
    page.locator('#enemyBoot').select_option('sorcs')
    page.locator('#enemyQuest').check()
    assert 'Spellslinger' in page.locator('#modalRoot').inner_text()
    assert '659 after' in page.locator('#modalRoot').inner_text()
    page.screenshot(path=str(ROOT/'Role_Quests_Desktop.png'),animations='disabled')
    page.locator('[data-action="close-modal"]').click()
    assert 'before quest' in page.locator('label[for="apInput"]').inner_text()
    page.locator('#apInput').fill('2500')
    assert page.locator('#baseHealth').inner_text()!='−126 HP'
    # Check reset, save/share and clipboard payload.
    page.locator('[data-action="save"]').click()
    notes=page.evaluate('window.__LAB_TEST__.getNotes()')
    assert notes and notes[0]['state']['enemyQuest'] and notes[0]['state']['enemyBoot']=='sorcs'
    page.locator('[data-action="share"]').click()
    code=page.locator('#shareLink').inner_text()
    assert '#experiment=' in code
    page.locator('[data-action="close-modal"]').click()
    # Mobile, no horizontal scrolling, quest modal stacks vertically.
    page.set_viewport_size({'width':390,'height':844})
    page.locator('#roleQuestStatus').click()
    assert page.locator('#enemyRole').input_value()=='mid'
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth+1'),'mobile overflow'
    page.screenshot(path=str(ROOT/'Role_Quests_Mobile.png'),animations='disabled')
    page.locator('[data-action="close-modal"]').click()
    page.locator('[data-action="reset"]').click()
    st=page.evaluate('window.__LAB_TEST__.getState()')
    assert st['level']==1 and st['base']=='none' and st['test']=='none' and st['ap']==0,st
    assert 'Not set' in page.locator('#roleQuestStatus').inner_text()
    # Standalone output has all modules in the right order and same live page.
    standalone=context.new_page();standalone.on('pageerror',lambda e:errors.append('standalone: '+str(e)))
    standalone.set_content((ROOT/'Standalone_Demo.html').read_text())
    assert standalone.evaluate('window.LabRoleQuests.ROLES.mid.points')==1350
    assert standalone.evaluate('window.__LAB_TEST__.getState().level')==1  # a fresh visit starts blank
    assert standalone.locator('[data-action="role-quests"]').count()==1
    assert not errors,errors
    print('PASS: role quest desktop/mobile controls, levels 19–20, mid boots/AP, survival, save/share, reset, standalone, no errors')
    browser.close()
