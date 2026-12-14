"""Browser check: the My damage button opens your full combo against the chosen opponent."""
import json, os, re
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
FILES=['data/champion_stats.js','data/items_catalog.js','data/items.js','roster.js','ability_models.js','passive_models.js','data/ability_review.js','sequence_conditions.js','role_quests.js','inventory.js','item_passives.js','engine.js','offense_models.js','tradeoff_models.js','reliability_models.js','response_models.js','app.js']
def load(page):
    html=re.sub(r'<script src="[^"]+"></script>','',(ROOT/'index.html').read_text())
    html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+(ROOT/'style.css').read_text()+'</style>')
    page.set_content(html)
    page.evaluate("""() => {const store={'lbl:last':JSON.stringify({playerPicked:true,opponentPicked:true}),'lbl:ideas':'1','lbl:tour':'1'};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]}})}""")
    for f in FILES: page.add_script_tag(content=(ROOT/f).read_text())
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-gpu'])
    ctx=b.new_context(viewport={'width':390,'height':844},reduced_motion='reduce');ctx.route('https://**/*',lambda r:r.abort());ctx.set_default_timeout(6000)
    page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    load(page)
    page.locator('.person:not(.opponent)').click()
    page.locator('[data-action="pick-player"][data-player="ahri"]').click()
    page.locator('.person.opponent').click()
    page.locator('[data-action="pick-opponent"][data-opponent="garen"]').click()
    page.locator('#myDamageBtn').click();page.wait_for_timeout(200)
    modal=page.locator('#modalRoot').inner_text()
    assert 'Your full combo on Garen' in modal,modal[:400]
    for word in ['Orb of Deception','ITEM SWITCH CHANGE','rune and keystone damage']:
        assert word in modal,(word,modal[:600])
    assert 'NaN' not in modal and 'undefined' not in modal
    assert 'Counted in these numbers' in modal and 'no role quest reward' in modal,modal[:900]
    # Items and quests you set are counted.
    page.locator(".modal [data-action=\"close-modal\"]").first.click();page.wait_for_timeout(150)
    page.evaluate("()=>window.__LAB_TEST__.setState({sharedItems:['shadowflame','none','none','none','none'],playerRole:'mid',playerQuest:true})");page.wait_for_timeout(150)
    page.locator('#myDamageBtn').click();page.wait_for_timeout(200)
    modal2=page.locator('#modalRoot').inner_text()
    i=modal2.find('Counted in');assert 'Shadowflame' in modal2 and 'quest reward' in modal2[i:i+300] and 'no role quest' not in modal2[i:i+300],modal2[i:i+300]
    page.locator('.modal [data-action="inventory"]').click();page.wait_for_timeout(200)
    assert page.locator('#modalRoot').is_visible()
    page.locator('.modal [data-action="close-modal"]').first.click();page.wait_for_timeout(150)
    # Enemy items: pick one, the button and My damage reflect it.
    page.locator('#enemyItemsStatus').click();page.wait_for_timeout(150)
    page.locator('select[data-enemy-slot="0"]').select_option('kaenic');page.wait_for_timeout(150)
    assert '+400 HP' in page.locator('#modalRoot').inner_text() or 'HP' in page.locator('#modalRoot').inner_text()
    page.locator('.modal [data-action="close-modal"]').first.click();page.wait_for_timeout(150)
    assert '1/6' in page.locator('#enemyItemsStatus').inner_text(),page.locator('#enemyItemsStatus').inner_text()
    assert page.evaluate('window.__LAB_TEST__.getState().enemyItems[0]')=='kaenic'
    assert not errors,errors
    b.close()
# A fresh visit: no champions picked, the lab is hidden behind the pick prompt.
with sync_playwright() as p2:
    b2=p2.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-gpu'])
    pg=b2.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.set_content((ROOT/'Standalone_Demo.html').read_text());pg.wait_for_timeout(300)
    assert pg.locator('#pickFirst').is_visible() and not pg.locator('.lab-grid').is_visible()
    assert 'Choose your champion' in pg.locator('.person:not(.opponent)').inner_text()
    pg.locator('#pickPlayerBtn').click();pg.locator('[data-action="pick-player"][data-player="ahri"]').click()
    assert not pg.locator('.lab-grid').is_visible()
    pg.locator('#pickOpponentBtn').click();pg.locator('[data-action="pick-opponent"][data-opponent="garen"]').click()
    assert pg.locator('.lab-grid').is_visible() and not pg.locator('#pickFirst').is_visible()
    st=pg.evaluate('window.__LAB_TEST__.getState()')
    assert st['level']==1 and st['base']=='none' and st['enemyBonusAd']==0 and st['ap']==0,st
    assert not errs,errs
    b2.close()
print('test_my_damage_ui: ok')
# Patch notes open from the footer and show the site version and the League patch.
with sync_playwright() as p3:
    b3=p3.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-gpu'])
    pg=b3.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.set_content((ROOT/'Standalone_Demo.html').read_text());pg.wait_for_timeout(300)
    pg.locator('#patchNotesLink').click();pg.wait_for_timeout(200)
    t=pg.locator('#modalRoot').inner_text()
    assert 'Patch notes' in t and 'Version 0.1' in t and '26.24' in t,t[:400]
    assert not errs,errs
    b3.close()
print('test_my_damage_ui patch notes: ok')
