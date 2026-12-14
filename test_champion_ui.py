from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parent
SOURCE=(ROOT/'index.html').read_text()
CSS=(ROOT/'style.css').read_text()
ROSTER=(ROOT/'data/champion_stats.js').read_text()+'\n'+(ROOT/'data/items_catalog.js').read_text()+'\n'+(ROOT/'data/items.js').read_text()+'\n'+(ROOT/'roster.js').read_text()
ABILITY=(ROOT/'ability_models.js').read_text()
SEQUENCE=(ROOT/'sequence_conditions.js').read_text()
QUESTS=(ROOT/'role_quests.js').read_text()
INVENTORY=(ROOT/'inventory.js').read_text()
ENGINE=(ROOT/'engine.js').read_text()
OFFENSE=(ROOT/'offense_models.js').read_text()
TRADEOFF=(ROOT/'tradeoff_models.js').read_text()
RELIABILITY=(ROOT/'reliability_models.js').read_text()
RESPONSE=(ROOT/'response_models.js').read_text()
APP=(ROOT/'app.js').read_text()
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=(__import__('os').environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    page=browser.new_page(viewport={'width':1366,'height':900},device_scale_factor=1)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('https://**/*',lambda r:r.abort())
    # Local file navigation is blocked here. Inject the exact packaged source into a browser instead.
    html=SOURCE.replace('<link rel="stylesheet" href="style.css">','<style>'+CSS+'</style>')
    import re
    html=re.sub(r'<script src="[^"]+"></script>', '', html)
    page.set_content(html)
    page.evaluate("() => {const store={'lbl:last':JSON.stringify({playerPicked:true,opponentPicked:true}),'lbl:ideas':'1','lbl:tour':'1'};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]}})}")
    page.add_script_tag(content=ROSTER)
    page.add_script_tag(content=ABILITY)
    page.add_script_tag(content=SEQUENCE)
    page.add_script_tag(content=QUESTS)
    page.add_script_tag(content=INVENTORY)
    page.add_script_tag(content=ENGINE)
    page.add_script_tag(content=OFFENSE)
    page.add_script_tag(content=TRADEOFF)
    page.add_script_tag(content=RELIABILITY)
    page.add_script_tag(content=RESPONSE)
    page.add_script_tag(content=APP)
    assert page.locator('.person:not(.opponent)').get_attribute('role')=='button'
    assert page.locator('.person.opponent').get_attribute('role')=='button'
    assert page.locator('.person:not(.opponent) strong').inner_text()=='Master Yi'
    assert page.locator('.person.opponent strong').inner_text()=='Veigar'
    assert page.locator('.metric-grid').is_visible()
    old_health=page.locator('#currentStart').inner_text()
    page.screenshot(path=str(ROOT/'_champion_baseline.png'),full_page=True,animations='disabled')
    # No redesign: same three original panels, selections behind their existing portraits.
    assert page.locator('.lab-grid>.panel:not(.simple-panel)').count()==3
    # Both selectors must be operable by click and keyboard, not just hidden hotkeys.
    page.locator('.person:not(.opponent)').click()
    assert page.locator('#discoveryTitle').inner_text()=='Choose your champion'
    assert page.locator('[data-action="pick-player"]').count()==173
    page.locator('[data-action="pick-player"][data-player="garen"]').click()
    assert page.locator('.person:not(.opponent) strong').inner_text()=='Garen'
    assert page.locator('#currentStart').inner_text()!=old_health
    assert 'Garen Courage' in page.locator('label[for="meditate"]').text_content()
    assert page.locator('#meditate option').count()==1
    assert page.evaluate("window.__LAB_TEST__.getState().player")=='garen'
    page.locator('.person.opponent').focus()
    page.keyboard.press('Enter')
    assert page.locator('#discoveryTitle').inner_text()=='Choose the threat'
    assert page.locator('[data-action="pick-opponent"]').count()==173
    page.locator('[data-action="pick-opponent"][data-opponent="lux"]').click()
    assert page.locator('.person.opponent strong').inner_text()=='Lux'
    assert [x.inner_text() for x in page.locator('.spell-chip span').all()]==['Q','E','R']
    assert [x.inner_text() for x in page.locator('.event-tab').all()][:3][1].startswith('E')
    page.locator('.event-tab[data-event="E"]').click()
    assert 'Lucent Singularity' in page.locator('#eventDetail').inner_text()
    page.locator('.insight-line').click()
    assert page.locator('#discoveryTitle').inner_text()=='What changed this fight?'
    assert page.locator('[data-action="try-miss-spell"][data-spell="w"]').count()==1
    page.locator('[data-action="try-miss-spell"][data-spell="w"]').click()
    assert page.evaluate("window.__LAB_TEST__.getState().w") is False
    assert page.locator('.event-tab[data-event="E"]').count()==0
    page.locator('[data-action="reset"]').click()
    assert page.locator('.person:not(.opponent) strong').inner_text()=='Choose your champion'
    page.evaluate("()=>window.__LAB_TEST__.setState({...window.LabEngine.DEFAULT,playerPicked:true,opponentPicked:true})")
    assert page.locator('.person:not(.opponent) strong').inner_text()=='Master Yi'
    assert page.locator('.person.opponent strong').inner_text()=='Veigar'
    # Compound opponent selection and high stacking AP, decision evidence and notebook all retained.
    page.locator('.person.opponent').click()
    page.locator('[data-action="pick-opponent"][data-opponent="annie"]').click()
    assert page.locator('.person.opponent strong').inner_text()=='Annie'
    page.locator('#apInput').fill('2500')
    assert page.evaluate('window.__LAB_TEST__.getState().ap')==2500
    assert page.locator('#apRange').input_value()=='2500'
    page.locator('.person:not(.opponent)').click()
    page.locator('[data-action="pick-player"][data-player="garen"]').click()
    page.locator('[data-action="save"]').first.click()
    page.locator('[data-action="nav"][data-view="notebook"]').first.click()
    assert 'Garen vs Annie' in page.locator('.note-card').first.inner_text()
    page.locator('[data-action="load-note"]').first.click()
    assert page.evaluate('window.__LAB_TEST__.getState().player')=='garen'
    assert page.evaluate('window.__LAB_TEST__.getState().opponent')=='annie'
    assert page.evaluate('window.__LAB_TEST__.getState().ap')==2500
    page.locator('[data-action="share"]').click()
    assert '#experiment=' in page.locator('#shareLink').inner_text()
    page.keyboard.press('Escape')
    # Threat Window still available.
    page.locator('[data-action="openBreakpoint"]').click()
    page.locator('[data-action="view-threat"]').click()
    assert page.locator('#discoveryTitle').inner_text()=='The Threat Window'
    page.keyboard.press('Escape')
    page.screenshot(path=str(ROOT/'_champion_garen_annie.png'),full_page=True,animations='disabled')
    page.set_viewport_size({'width':390,'height':844})
    page.screenshot(path=str(ROOT/'_champion_mobile.png'),full_page=True,animations='disabled')
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'),'mobile horizontal overflow'
    page.locator('.person:not(.opponent)').click()
    assert page.locator('#discoveryTitle').inner_text()=='Choose your champion'
    page.locator('[data-action="pick-player"][data-player="yi"]').click()
    assert page.locator('.person:not(.opponent) strong').inner_text()=='Master Yi'
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1')
    assert not errors,errors
    browser.close()
    print('PASS: both selectors, opponent Lux E, 2500 AP, evidence, threat popup, save/share, mobile and no JS errors')
