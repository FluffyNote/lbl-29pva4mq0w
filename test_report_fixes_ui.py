"""Fixes from the usability report, in the browser: no code names on screen, the lab opened from a search card shows the
card's numbers and keeps Simple view for next time, plain wording, the enemy-team search, and the toast stays off the buttons on phones."""
import os,re
from pathlib import Path
from playwright.sync_api import sync_playwright
URL=(Path(__file__).resolve().parent/'index.html').as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    for vp in [{'width':1366,'height':800},{'width':390,'height':844}]:
        ctx=b.new_context(viewport=vp,service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');localStorage.setItem('lbl:tour:draft','1');localStorage.setItem('lbl:tour:champions','1');")
        pg.goto(URL);pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
        pg.locator('.rail-link[data-view="method"]').click();assert 'Pick two champions in the Lab' in pg.locator('#methodPanel .lead').inner_text()
        pg.locator('.rail-link[data-view="lab"]').click()
        pg.fill('#smartLabInput','zed');pg.wait_for_selector('#smartLabOut .smart-card',timeout=30000);assert 'Zed vs Zed' not in pg.locator('#smartLabOut').inner_text()
        pg.fill('#smartLabInput','Ahri vs Zed');pg.press('#smartLabInput','Enter');pg.wait_for_selector('#smartLabOut .smart-item',timeout=30000)
        card=pg.locator('#smartLabOut').inner_text();hp=re.search(r'survives the full burst with ([\d,]+) HP',card).group(1)
        assert 'patch 26.' in card and 'patch 16.' not in card,card[:300]
        pg.locator('#smartLabOut button',has_text='Open this comparison').click();pg.wait_for_selector('.event-tab',timeout=30000)
        assert ('+'+hp+' HP') in pg.locator('.big-outcome').inner_text(),(hp,pg.locator('.big-outcome').inner_text())
        assert not pg.evaluate("[...document.querySelectorAll('body *')].some(e=>e.children.length===0&&/ITEM\\d+_/.test(e.textContent))"),'no code names'
        assert pg.evaluate("localStorage.getItem('lbl:mode')")=='simple','Simple view is kept for next time'
        if vp['width']<500:
            top=pg.evaluate("parseFloat(getComputedStyle(document.getElementById('toast')).top)");assert top<150,top
        pg.locator('.rail-link[data-view="lab"]').click()
        pg.fill('#smartLabInput','enemy darius lee zed jinx thresh');pg.press('#smartLabInput','Enter');pg.wait_for_selector('[data-action="smart-enemyteam"]',timeout=30000)
        pg.locator('[data-action="smart-enemyteam"]').click();pg.wait_for_selector('.enemy-sum',timeout=60000)
        assert 'Mostly physical damage (4 of 5)' in pg.locator('.enemy-sum').inner_text()
        assert pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1")
        assert not errors,errors
        ctx.close()
    b.close()
print('test_report_fixes_ui: ok')
