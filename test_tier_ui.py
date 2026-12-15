"""Tier lists, lane by lane in Enemy team, and share links that open straight to a comparison, on desktop and phone."""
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
        # A share link opens straight to the comparison.
        pg.goto(URL+'#vs=ahri.zed.mid');pg.wait_for_selector('#smartLabOut .smart-item',timeout=30000)
        assert pg.input_value('#smartLabInput')=='Ahri mid vs Zed';t=pg.locator('#smartLabOut').inner_text();assert 'Ahri' in t and 'Zed' in t and pg.locator('#smartLabOut .smart-item').count()==2
        pg.locator('#smartLabOut [data-action="vs-share"]').click()
        assert pg.locator('#smartLabOut .share-row input').input_value().endswith('#vs=ahri.zed.mid')
        # A bad link is ignored.
        pg.evaluate("location.hash='#vs=nobody.zed'");pg.wait_for_timeout(200)
        # Tier list: tiers S to D, a tap opens the champion page.
        pg.locator('.rail-link[data-view="champions"]').click();pg.locator('#champPanel [data-tab="tier"]').click()
        pg.locator('[data-action="tier-role"][data-role="bot"]').click();pg.wait_for_selector('.tier-group',timeout=60000)
        badges=pg.locator('.tier-badge').all_inner_texts();assert badges[0]=='S' and badges[-1]=='D' and 'B' in badges,badges
        assert 'high-rank' in pg.locator('#tierBody .disc-caveat').inner_text()
        name=pg.locator('.tier-row strong').first.inner_text();pg.locator('.tier-row').first.click();pg.wait_for_selector('#champMain .draft-items',timeout=60000)
        assert name in pg.locator('#champBody h2').inner_text()
        # Lane by lane: both teams by position.
        pg.locator('.rail-link[data-view="draft"]').click();pg.locator('[data-action="draft-mode"][data-mode="enemy"]').click()
        for i,(a,c) in enumerate(zip(['garen','leesin','ahri','jinx','leona'],['darius','viego','zed','caitlyn','nautilus'])):
            pg.select_option(f'select[data-yourteam="{i}"]',a);pg.select_option(f'select[data-enemyteam="{i}"]',c)
        pg.locator('[data-action="enemy-run"]').click();pg.wait_for_selector('.lane-row',timeout=60000)
        assert pg.locator('.lane-row').count()==5 and 'Lane by lane' in pg.locator('.enemy-sum').inner_text()
        pg.locator('.lane-row [data-action="lane-compare"]').nth(2).click();pg.wait_for_selector('#smartLabOut .smart-item',timeout=30000)
        assert pg.input_value('#smartLabInput')=='Ahri mid vs Zed'
        # The tours mention the new parts.
        titles=pg.evaluate("[...window.LabTour.CHAMP_STEPS,...window.LabTour.DRAFT_STEPS].map(s=>s.title)");assert 'Tier list' in titles and 'Lane by lane' in titles
        assert pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"),'no sideways scroll'
        assert not errors,errors
        ctx.close()
    b.close()
print('test_tier_ui: ok')
