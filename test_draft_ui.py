"""Draft tab: pick a position and enemies, get ranked picks, open one in the lab."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
URL=(ROOT/'index.html').as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    for vp in [{'width':1280,'height':900},{'width':390,'height':844}]:
        ctx=b.new_context(viewport=vp,service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.add_init_script("localStorage.setItem('lbl:mode','full');localStorage.setItem('lbl:tour','1');localStorage.setItem('lbl:draftMode','draft');")
        pg.goto(URL);pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
        pg.locator('.rail-link[data-view="draft"]').click()
        pg.wait_for_selector('#draftPanel',state='visible',timeout=15000)
        assert pg.locator('[data-action="draft-run"]').is_disabled()
        pg.locator('[data-action="draft-role"][data-role="top"]').click()
        # Team only: no enemies needed.
        for i,c in enumerate(['jarvaniv','talon','ashe','seraphine']):pg.locator(f'select[data-draft="ally"][data-i="{i}"]').select_option(c)
        pg.locator('[data-action="draft-run"]').click();pg.wait_for_selector('.draft-pick',timeout=30000)
        txt=pg.locator('#draftResults').inner_text();assert 'Your team' in txt and 'Lane\n' not in txt and 'Enemy team' not in txt and 'frontline' in txt,txt[:400]
        for i,c in enumerate(['darius','vi','zed','caitlyn','leona']):pg.locator(f'select[data-draft="enemy"][data-i="{i}"]').select_option(c)
        for i,c in enumerate(['ahri','leesin','jinx','thresh']):pg.locator(f'select[data-draft="ally"][data-i="{i}"]').select_option(c)
        pg.locator('select[data-draft="lane"]').select_option('darius')
        pg.locator('[data-action="draft-run"]').click()
        pg.wait_for_selector('.draft-pick',timeout=30000)
        assert pg.locator('.draft-pick').count()==5
        txt=pg.locator('#draftResults').inner_text();assert 'Darius' in txt and 'Lane' in txt and 'Items for this draft' in txt and pg.locator('.draft-pick').first.locator('.draft-items > ol > li').count()==6,txt[:300]
        # Whole team from what is known.
        pg.locator('[data-action="draft-team"]').click();pg.wait_for_selector('.team-row',timeout=30000)
        assert pg.locator('.team-row').count()==5;tt=pg.locator('#draftResults').inner_text();assert 'Suggested team' in tt and 'Your pick' in tt,tt[:300]
        # Saved on the device: the stored draft holds the picks, and the tab rebuilds from it after leaving and coming back.
        assert 'darius' in (pg.evaluate("localStorage.getItem('lbl:draft')") or '')
        pg.locator('.rail-link[data-view="notebook"], .rail-link[data-view="notes"]').first.click();pg.locator('.rail-link[data-view="draft"]').click()
        pg.wait_for_selector('select[data-draft="enemy"][data-i="0"]',timeout=15000)
        assert pg.locator('select[data-draft="enemy"][data-i="0"]').input_value()=='darius'
        pg.locator('[data-action="draft-run"]').click();pg.wait_for_selector('.draft-pick',timeout=30000)
        name=pg.locator('.draft-pick strong').first.inner_text()
        pg.locator('[data-action="draft-open"]').first.click()
        pg.wait_for_function("(()=>{const s=window.__LAB_TEST__.getState();return s.opponent==='darius'&&s.playerRole==='top'})()",timeout=15000)
        pg.wait_for_selector('#labPanel',state='visible',timeout=15000)
        st=pg.evaluate('window.__LAB_TEST__.getState()');assert st['opponent']=='darius' and st['playerRole']=='top',(st['opponent'],st['playerRole'])
        assert pg.locator('#labPanel').is_visible()
        ow=pg.evaluate("document.documentElement.scrollWidth>window.innerWidth+1");assert not ow,'no sideways scrolling'
        assert not errors,errors
        ctx.close()
    b.close()
print('test_draft_ui: ok')
