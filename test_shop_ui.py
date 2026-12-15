"""What to buy next, enemy team, build paths, recent searches and the draft tour, on desktop and phone."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
URL=(ROOT/'index.html').as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    for vp in [{'width':1280,'height':900},{'width':390,'height':844}]:
        ctx=b.new_context(viewport=vp,service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');localStorage.setItem('lbl:tour:draft','1');localStorage.setItem('lbl:tour:champions','1');")
        pg.goto(URL);pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
        # Recent searches: Enter saves, an empty box lists them, a tap runs one again, Clear empties the list.
        pg.fill('#smartLabInput','Ahri vs Zed');pg.press('#smartLabInput','Enter');pg.wait_for_selector('#smartLabOut .smart-item',timeout=30000)
        pg.fill('#smartLabInput','');pg.dispatch_event('#smartLabInput','input');pg.wait_for_selector('#smartLabOut [data-action="smart-hist"]',timeout=30000)
        assert pg.locator('#smartLabOut [data-action="smart-hist"]').first.inner_text()=='Ahri vs Zed'
        pg.locator('#smartLabOut [data-action="smart-hist"]').first.click();pg.wait_for_selector('#smartLabOut .smart-item',timeout=30000)
        assert pg.input_value('#smartLabInput')=='Ahri vs Zed'
        pg.fill('#smartLabInput','');pg.dispatch_event('#smartLabInput','input');pg.wait_for_selector('#smartLabOut [data-action="smart-hist-clear"]',timeout=30000)
        pg.locator('[data-action="smart-hist-clear"]').click();assert pg.locator('#smartLabOut [data-action="smart-hist"]').count()==0
        # What to buy: champion, gold, an owned part; parts marked now/later/have; "I bought these" updates gold.
        pg.locator('.rail-link[data-view="draft"]').click();pg.locator('[data-action="draft-mode"][data-mode="shop"]').click()
        pg.select_option('select[data-shop="me"]','ahri');pg.locator('[data-action="shop-role"][data-role="mid"]').click()
        pg.select_option('select[data-shop="foe"]','zed')
        pg.fill('.shop-gold','1000');pg.dispatch_event('.shop-gold','change')
        pg.select_option('select[data-shop="add"]','tome')
        assert 'Amplifying Tome' in pg.locator('.shop-have').inner_text()
        pg.locator('[data-action="shop-run"]').click();pg.wait_for_selector('.shop-steps',timeout=30000)
        t=pg.locator('#draftResults').inner_text();assert 'NEXT ITEM' in t.upper() and pg.locator('.shop-tag.now').count()>=1,t[:400]
        spend=pg.evaluate("(()=>{const s=JSON.parse(localStorage.getItem('lbl:shop'));return s.gold})()");assert spend==1000
        pg.locator('[data-action="shop-bought"]').click();pg.wait_for_timeout(200)
        st=pg.evaluate("JSON.parse(localStorage.getItem('lbl:shop'))");assert st['gold']<1000 and len(st['have'])>=1,st
        # Rich: the whole item at once.
        pg.fill('.shop-gold','20000');pg.dispatch_event('.shop-gold','change');pg.wait_for_timeout(200)
        assert 'now.' in pg.locator('#draftResults .draft-sum').inner_text(),pg.locator('#draftResults').inner_text()[:300]
        # Enemy team summary.
        pg.locator('[data-action="draft-mode"][data-mode="enemy"]').click()
        for i,c in enumerate(['zed','darius','jinx','leona','leesin']):pg.select_option(f'select[data-enemyteam="{i}"]',c)
        pg.locator('[data-action="enemy-run"]').click();pg.wait_for_selector('.enemy-sum',timeout=60000)
        t=pg.locator('.enemy-sum').inner_text();assert 'physical' in t.lower() and 'When they get strong' in t and 'What helps' in t,t[:400]
        pg.locator('[data-action="enemy-draft"]').click();pg.wait_for_selector('[data-action="draft-run"]',timeout=30000)
        assert pg.evaluate("JSON.parse(localStorage.getItem('lbl:draft')).enemies.includes('leona')")
        # Build paths on a champion page.
        pg.locator('.rail-link[data-view="champions"]').click();pg.select_option('select[data-champ="id"]','ahri')
        pg.wait_for_selector('#champMain .build-path',timeout=60000);pg.locator('#champMain .build-path summary').first.click()
        assert 'Combine into' in pg.locator('#champMain .build-path').first.inner_text()
        # The draft tour visits every tab, including the new ones, and ends on the tab it started from.
        pg.locator('.rail-link[data-view="draft"]').click();pg.locator('[data-action="draft-mode"][data-mode="quick"]').click()
        pg.evaluate('window.LabTour.start()');titles=[]
        for _ in range(20):
            if not pg.locator('.tour-box').count():break
            titles.append(pg.locator('.tour-box h3').inner_text());pg.locator('.tour-next').click();pg.wait_for_timeout(80)
        for need in ['Enemy team','What to buy next','Your gold and items','Bot lane 2 v 2','Patch alerts']:assert need in titles,titles
        assert pg.locator('#draftPanel .draft-tabs [aria-selected="true"]').get_attribute('data-mode')=='quick'
        assert pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"),'no sideways scroll'
        assert not errors,errors
        ctx.close()
    b.close()
print('test_shop_ui: ok')
