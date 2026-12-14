"""Browser check: your champion's defensive tools appear in Advanced assumptions and change the result."""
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
    page.locator('[data-action="pick-player"][data-player="malphite"]').click()
    page.locator('.person.opponent').click()
    page.locator('[data-action="pick-opponent"][data-opponent="veigar"]').click()
    page.locator('.advanced-details summary').first.click()
    before=page.locator('#baseHealth').inner_text()
    page.locator('select[data-adv="runes"][data-key="shardDefense"]').select_option('hp65');page.wait_for_timeout(150)
    mid=page.locator('#baseHealth').inner_text()
    assert before!=mid,(before,mid)
    page.locator('select[data-adv="runes"][data-key="keystone"]').select_option('aftershock');page.wait_for_timeout(150)
    sel=page.locator('select[data-adv="runes"][data-key="aftershockAt"]')
    assert sel.count()==1,'Aftershock timing select missing'
    sel.select_option('start');page.wait_for_timeout(150)
    after=page.locator('#baseHealth').inner_text()
    assert after!=mid,(mid,after)
    # A champion flagged by the automatic wiki check shows a warning and the top badge changes.
    page.evaluate("()=>{window.LabAbilityReview.changed={veigar:['Primordial Burst']};window.__LAB_TEST__.setState({})}");page.wait_for_timeout(150)
    assert 'Veigar' in page.locator('#rankNote').inner_text() and '\u26a0' in page.locator('#rankNote').inner_text(),page.locator('#rankNote').inner_text()[:200]
    assert 'RE-CHECK PENDING' in page.locator('#patchText').inner_text()
    page.evaluate("()=>{window.LabAbilityReview.changed={};window.__LAB_TEST__.setState({})}");page.wait_for_timeout(150)
    assert 'VERIFIED MODEL' in page.locator('#patchText').inner_text()
    # Summoner spells panel
    page.locator('select[data-adv="summoners"][data-key="barrierAt"]').select_option('start');page.wait_for_timeout(150)
    assert page.locator('#baseHealth').inner_text()!=after
    saved=page.evaluate("()=>JSON.stringify(window.LabState?window.LabState.runes:null)")
    assert not errors,errors[:5]
    print(f'PASS: runes panel on a phone: {before} -> {mid} (65 health shard) -> {after} (Aftershock); no page errors')
