"""v2 browser checks: dynamic threat UI, enemy items, legality in the picker, thresholds, legacy codes, mobile."""
import os,re,base64,json
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
SCRIPTS=['data/champion_stats.js','data/items_catalog.js','data/items.js','roster.js','ability_models.js','passive_models.js','data/ability_review.js','sequence_conditions.js','role_quests.js','inventory.js','item_passives.js','engine.js','data/ability_cooldowns.js','data/ability_cc.js','data/ability_heals.js','offense_models.js','tradeoff_models.js','reliability_models.js','response_models.js','app.js']
def load(page,hash_=''):
    page.route('https://**/*',lambda r:r.abort())
    html=(ROOT/'index.html').read_text().replace('<link rel="stylesheet" href="style.css">','<style>'+(ROOT/'style.css').read_text()+'</style>')
    html=re.sub(r'<script src="[^"]+"></script>','',html)
    page.set_content(html)
    page.evaluate("""h => {const store={'lbl:last':JSON.stringify({playerPicked:true,opponentPicked:true}),'lbl:ideas':'1','lbl:tour':'1'};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]}}); if(h) history.replaceState(null,'',location.pathname+h);}""",hash_)
    for s in SCRIPTS:page.add_script_tag(content=(ROOT/s).read_text())
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    page=b.new_page(viewport={'width':1440,'height':950});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    load(page)
    assert 'PATCH 26.24' in page.locator('#patchText').inner_text()
    assert page.locator('.spell-chip').count()==3
    assert page.locator('#thresholdLine').inner_text().strip()!=''
    # Zed: physical threat -> bonus AD field, 4 chips, armor breakpoint wording, enemy lethality items
    page.locator('.person.opponent').click();page.locator('#championRosterSearch').fill('Zed')
    page.locator('[data-action="pick-opponent"][data-opponent="zed"]').click()
    assert 'bonus AD' in page.locator('label[for="apInput"]').inner_text()
    assert page.locator('.spell-chip').count()==4
    assert page.evaluate('window.__LAB_TEST__.getState().enemyBonusAd')>0
    page.locator('.advanced-details summary').click()
    assert page.locator('#rank_r').count()==1
    page.locator('#apInput').fill('400')
    before=page.evaluate('window.__LAB_TEST__.getResult().current.total')
    assert page.locator('input[data-adv="gear"]').count()==0,'penetration ticks were replaced by the enemy items'
    page.evaluate("()=>window.__LAB_TEST__.setState({enemyItems:['ldr']})")
    after=page.evaluate('window.__LAB_TEST__.getResult().current.total')
    assert after>before,'armor penetration must increase physical damage'
    page.evaluate("()=>window.__LAB_TEST__.setState({enemyItems:[]})")
    # Item picker: legality reasons shown, illegal pick refused
    page.evaluate("()=>window.__LAB_TEST__.setState({opponent:'veigar',qRank:5,wRank:3,rRank:2,enemyGear:[],sharedItems:['maw','none','none','none','none'],base:'wits',test:'kaenic'})")
    page.locator('#testButton').click()
    hex_=page.locator('.modal-item[data-item="hex"]')
    assert 'blocked' in hex_.get_attribute('class') and 'Conflicts' in hex_.inner_text()
    hex_.click(force=True)
    assert page.evaluate('window.__LAB_TEST__.getState().test')=='kaenic'
    assert page.locator('.model-badge').count()>40
    page.keyboard.press('Escape')
    # Zhonya timing control appears only with Zhonya's; held spells land after stasis
    page.evaluate("()=>window.__LAB_TEST__.setState({sharedItems:['none','none','none','none','none'],test:'zhonya',zhonyaAt:'W'})")
    assert page.locator('#zhonyaAtSel').count()==1
    ids=page.evaluate("window.__LAB_TEST__.getResult().test.events.map(e=>e.id)")
    assert 'R_HELD' in ids,(ids,page.evaluate('JSON.stringify(window.__LAB_TEST__.getState())'))
    # Legacy v1 share code: Ahri without eSpell key must not gain the new E hit
    legacy={'player':'yi','opponent':'ahri','level':11,'ap':450,'hpPct':100,'q':True,'w':True,'r':True,'base':'wits','test':'maw','enemyGear':['void']}
    code=base64.b64encode(json.dumps(legacy).encode()).decode().rstrip('=').replace('+','-').replace('/','_')
    page2=b.new_page(viewport={'width':390,'height':844});page2.on('pageerror',lambda e:errors.append(str(e)))
    load(page2)
    assert page2.evaluate('c=>window.__LAB_TEST__.openShared(c)',code)
    assert page2.locator('[data-action="import-note"]').count()==0
    st=page2.evaluate('window.__LAB_TEST__.getState()')
    assert st['opponent']=='ahri' and st['eSpell'] is False
    assert 'void' in st['enemyItems'] and st['enemyGear']==[],'old penetration ticks move into the enemy items'
    assert page2.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'),'mobile overflow'
    page2.screenshot(path=str(ROOT/'_v2_mobile.png'),full_page=True)
    assert not errors,errors
    b.close()
    print('PASS: v2 UI — patch label, dynamic chips/ranks, bonus AD threats, enemy penetration, picker legality, Zhonya timing, legacy codes, mobile')
