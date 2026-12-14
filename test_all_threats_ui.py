"""Browser sweep: every roster champion can be picked as the enemy and renders modeled events with no page errors."""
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
    ids=page.evaluate("()=>Object.keys(window.LabAbilities.MODELS)")
    assert len(ids)>=173,len(ids)
    bad=[]
    for cid in ids:
        page.locator('.person.opponent').click()
        page.locator(f'[data-action="pick-opponent"][data-opponent="{cid}"]').click()
        tabs=page.locator('.event-tab').count()
        if tabs==0: bad.append(cid)
    assert not bad,('no events rendered for',bad)
    assert not errors,errors[:5]
    print(f'PASS: {len(ids)} enemies picked in the browser, all render events, no page errors')
