"""Draft tab tools: bans, matchup lookup and the bot lane 2v2, on desktop and phone."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
URL=(ROOT/'index.html').as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    for vp in [{'width':1280,'height':900},{'width':390,'height':844}]:
        ctx=b.new_context(viewport=vp,service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.add_init_script("localStorage.setItem('lbl:mode','full');localStorage.setItem('lbl:tour','1');")
        pg.goto(URL);pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
        pg.locator('.rail-link[data-view="draft"]').click();pg.wait_for_selector('#draftPanel',state='visible',timeout=15000)
        # Bans
        pg.locator('[data-action="draft-role"][data-role="top"]').click()
        for i,c in enumerate(['leesin','ahri','jinx','thresh']):pg.locator(f'select[data-draft="ally"][data-i="{i}"]').select_option(c)
        pg.locator('[data-action="draft-bans"]').click();pg.wait_for_selector('.team-row',timeout=60000)
        t=pg.locator('#draftResults').inner_text();assert 'Suggested bans' in t and 'Ban 1' in t,t[:300]
        # Matchup
        pg.locator('[data-action="draft-mode"][data-mode="matchup"]').click();pg.wait_for_selector('select[data-mu="a"]')
        assert pg.locator('[data-action="mu-run"]').is_disabled()
        pg.locator('select[data-mu="a"]').select_option('darius');pg.locator('select[data-mu="b"]').select_option('garen')
        pg.locator('[data-action="mu-run"]').click();pg.wait_for_selector('.draft-lane',timeout=30000)
        t=pg.locator('#draftResults').inner_text();assert 'Min 15' in t and ('high-rank' in t.lower() or 'not collected' in t),t[:300]
        pg.locator('[data-action="mu-open"]').click()
        pg.wait_for_function("(()=>{const s=window.__LAB_TEST__.getState();return s.player==='darius'&&s.opponent==='garen'})()",timeout=15000)
        # Bot lane 2v2
        pg.locator('.rail-link[data-view="draft"]').click();pg.wait_for_selector('select[data-mu="a"]')
        pg.locator('[data-action="draft-mode"][data-mode="duo"]').click();pg.wait_for_selector('select[data-duo="you"]')
        for k,i,c in [('you',0,'jinx'),('you',1,'thresh'),('foe',0,'caitlyn'),('foe',1,'lux')]:pg.locator(f'select[data-duo="{k}"][data-i="{i}"]').select_option(c)
        pg.locator('select[data-duo="minute"]').select_option('15')
        pg.locator('[data-action="duo-run"]').click();pg.wait_for_selector('.duo-events',timeout=30000)
        t=pg.locator('#draftResults').inner_text();assert 'minute 15' in t and 'Estimate' in t and 'dies' in t,t[:300]
        assert pg.locator('.duo-left .draft-bar').count()==4
        # Power spikes.
        pg.locator('[data-action="draft-mode"][data-mode="spikes"]').click();pg.wait_for_selector('select[data-spk="id"]')
        pg.locator('[data-action="spk-role"][data-role="bot"]').click();pg.locator('select[data-spk="id"]').select_option('jinx')
        pg.locator('[data-action="spk-run"]').click();pg.wait_for_selector('.spike-chart',timeout=60000)
        t=pg.locator('#draftResults').inner_text();assert 'strongest around' in t and 'Duel strength' in t,t[:300]
        assert pg.locator('.spike-chart .dot').count()==9
        # Patch alerts.
        pg.locator('[data-action="draft-mode"][data-mode="alerts"]').click();pg.wait_for_selector('text=What changed')
        t=pg.locator('#draftPanel').inner_text();assert 'patch' in t.lower(),t[:300]
        # My champion pool: add two bot champions, suggestions stick to them, remove one.
        pg.locator('[data-action="draft-mode"][data-mode="draft"]').click();pg.wait_for_selector('[data-action="draft-run"]')
        pg.locator('[data-action="draft-role"][data-role="bot"]').click()
        pg.locator('.draft-pool summary').click()
        pg.locator('select[data-pool-add="bot"]').select_option('ezreal');pg.locator('select[data-pool-add="bot"]').select_option('varus')
        assert pg.locator('.pool-chip').count()==2 and pg.locator('.draft-pool').evaluate('d=>d.open')
        pg.locator('[data-action="draft-run"]').click();pg.wait_for_selector('.draft-pick',timeout=60000)
        names=sorted(pg.locator('.draft-pick strong').all_inner_texts());assert names==['Ezreal','Varus'],names
        assert 'from your pool' in pg.locator('.draft-sum').inner_text()
        pg.locator('[data-action="pool-remove"][data-id="varus"]').click();assert pg.locator('.pool-chip').count()==1
        pg.locator('input[data-pool-use]').uncheck();pg.locator('[data-action="draft-run"]').click();pg.wait_for_selector('.draft-pick',timeout=60000)
        assert pg.locator('.draft-pick').count()==5
        # Back to the draft form.
        pg.locator('[data-action="draft-mode"][data-mode="draft"]').click();pg.wait_for_selector('[data-action="draft-run"]')
        ow=pg.evaluate("document.documentElement.scrollWidth>window.innerWidth+1");assert not ow,'no sideways scrolling'
        assert not errors,errors
        ctx.close()
    b.close()
print('test_draft_tools_ui: ok')
