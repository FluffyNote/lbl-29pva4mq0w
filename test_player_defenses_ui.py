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
    ctx=b.new_context(viewport={'width':1366,'height':900},reduced_motion='reduce');ctx.route('https://**/*',lambda r:r.abort());ctx.set_default_timeout(6000)
    page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    load(page)
    page.locator('.person:not(.opponent)').click()
    page.locator('[data-action="pick-player"][data-player="alistar"]').click()
    page.locator('.person.opponent').click()
    page.locator('[data-action="pick-opponent"][data-opponent="veigar"]').click()
    page.locator('.advanced-details summary').first.click()
    sel=page.locator('select[data-adv="defUse"][data-key="R"]')
    assert sel.count()==1,'Alistar R select missing'
    sel.select_option('none');page.wait_for_timeout(150)
    before=page.locator('#baseHealth').inner_text()
    sel.select_option('start');page.wait_for_timeout(150)
    after=page.locator('#baseHealth').inner_text()
    assert before!=after,(before,after)
    # a champion with no defensive tools shows no defense selects
    page.locator('.person:not(.opponent)').click()
    page.locator('[data-action="pick-player"][data-player="jinx"]').click()
    assert page.locator('select[data-adv="defUse"]').count()==0
    # every champion with tools renders its selects without errors
    ids=page.evaluate("()=>Object.entries(window.LabAbilities.DEFENSES).filter(([k,v])=>v.length).map(([k])=>k)")
    missing=[]
    for cid in ids:
        page.locator('.person:not(.opponent)').click()
        page.locator(f'[data-action="pick-player"][data-player="{cid}"]').click()
        n=page.evaluate("id=>window.LabAbilities.DEFENSES[id].length",cid)
        if page.locator('select[data-adv="defUse"]').count()!=n: missing.append(cid)
    assert not missing,missing
    assert not errors,errors[:5]
    print(f'PASS: defense selects for {len(ids)} champions; Alistar R changes base result {before} -> {after}; no page errors')
