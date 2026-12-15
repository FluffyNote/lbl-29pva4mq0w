"""Simpler site: smart search, two-pick lab with auto-filled builds, quick pick, champion pages and
page tours, on desktop and phone."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
URL=(ROOT/'index.html').as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    for vp in [{'width':1280,'height':900},{'width':390,'height':844}]:
        ctx=b.new_context(viewport=vp,service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');")
        pg.goto(URL);pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
        # Smart search: a matchup shows two items with engine results.
        pg.fill('#smartLabInput',"I'm Ahri, he's Zed");pg.wait_for_selector('#smartLabOut .smart-item',timeout=30000)
        t=pg.locator('#smartLabOut').inner_text();assert 'Ahri' in t and 'Zed' in t and pg.locator('#smartLabOut .smart-item').count()==2 and 'With it' in t,t[:300]
        # Typos and "counter".
        pg.fill('#smartLabInput','counter yasou');pg.wait_for_selector('#smartLabOut .team-row',timeout=60000)
        t=pg.locator('#smartLabOut').inner_text();assert 'Read "yasou" as Yasuo' in t and 'against' in t,t[:300]
        # Nothing recognised: closest names offered, and a tap fixes it.
        pg.fill('#smartLabInput','xqzzy');pg.wait_for_selector('#smartLabOut [data-action="smart-fix"]',timeout=30000)
        # Open the comparison in the lab.
        pg.fill('#smartLabInput','mf bot vs jinx');pg.wait_for_selector('#smartLabOut .smart-item',timeout=30000)
        pg.locator('[data-action="smart-lab"]').click()
        pg.wait_for_function("(()=>{const s=window.__LAB_TEST__.getState();return s.player==='missfortune'&&s.opponent==='jinx'&&s.test&&s.test!=='none'})()",timeout=30000)
        # Simple lab: two picks fill in items and levels; the minute changes them.
        pg.evaluate("document.getElementById('modeToggle').click()");pg.wait_for_function("document.body.classList.contains('simple')",timeout=30000)
        pg.locator('[aria-label="Change your champion"]').click();pg.locator('[data-action="pick-player"][data-player="ahri"]').first.click()
        pg.locator('.person.opponent').click();pg.locator('[data-action="pick-opponent"][data-opponent="zed"]').first.click()
        pg.wait_for_function("window.__LAB_TEST__.getState().autoSig==='ahri|zed|15|mid'",timeout=30000)
        st=pg.evaluate('window.__LAB_TEST__.getState()');assert st['build'][0]!='none' and st['level']==11 and any(x!='none' for x in st['enemyItems']),st['build']
        pg.locator('select[data-simple="minute"]').select_option('25');pg.wait_for_function("window.__LAB_TEST__.getState().level===16",timeout=30000)
        assert 'Filled in for minute 25' in pg.locator('#simplePanel').inner_text()
        # Quick pick.
        pg.locator('.rail-link[data-view="draft"]').click();pg.wait_for_selector('select[data-quick="foe"]',timeout=30000)
        pg.locator('select[data-quick="foe"]').select_option('zed');pg.locator('[data-action="quick-run"]').click();pg.wait_for_selector('.quick-card',timeout=60000)
        t=pg.locator('#draftResults').inner_text();assert 'YOUR PICK' in t and 'Items:' in t and 'Runes:' in t,t[:300]
        pg.locator('.quick-more > summary').click();assert pg.locator('.quick-more .draft-pick').count()>=1
        # Draft page tour (Help button) uses the draft steps.
        pg.locator('#helpBtn').click();pg.wait_for_selector('.tour-box h3',timeout=30000);assert 'draft tools' in pg.locator('.tour-box').inner_text().lower();pg.keyboard.press('Escape')
        # Champion page.
        pg.locator('.rail-link[data-view="champions"]').click();pg.wait_for_selector('select[data-champ="id"]',timeout=30000)
        pg.locator('select[data-champ="id"]').select_option('darius');pg.wait_for_selector('#champMain .champ-h',timeout=60000)
        t=pg.locator('#champBody').inner_text();assert 'Who gives Darius trouble' in t and 'Good matchups' in t and 'Power through the game' in t,t[:300]
        assert pg.locator('#champLabels .chip').count()>=1 and pg.locator('.spike-chart').count()==1
        pg.locator('select[data-champ="vs"]').select_option('garen');pg.wait_for_selector('#champVs [data-action="champ-lab"]',timeout=60000)
        assert 'Min 15' in pg.locator('#champVs').inner_text()
        pg.locator('#champVs [data-action="champ-lab"]').click();pg.wait_for_function("(()=>{const s=window.__LAB_TEST__.getState();return s.player==='darius'&&s.opponent==='garen'})()",timeout=30000)
        pg.locator('.rail-link[data-view="champions"]').click();pg.wait_for_selector('#champMain .champ-h',timeout=60000)
        pg.locator('#helpBtn').click();pg.wait_for_selector('.tour-box h3',timeout=30000);assert 'search' in pg.locator('.tour-box').inner_text().lower();pg.keyboard.press('Escape')
        ow=pg.evaluate("document.documentElement.scrollWidth>window.innerWidth+1");assert not ow,'no sideways scrolling'
        assert not errors,errors
        ctx.close()
    b.close()
print('test_simplify_ui: ok')
