"""Search suggestions as you type, typo-tolerant champion search, the What's new box and the search box tour step,
on desktop and phone."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
URL=(ROOT/'index.html').as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    for vp in [{'width':1280,'height':900},{'width':390,'height':844}]:
        # Returning visitor who last saw 0.3.3: the box shows once, "Got it" closes it for good.
        ctx=b.new_context(viewport=vp,service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.add_init_script("if(!sessionStorage.getItem('init')){sessionStorage.setItem('init','1');localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');localStorage.setItem('lbl:whatsnew','0.3.3');localStorage.setItem('lbl:whatsnewTest','1');}")
        pg.goto(URL);pg.wait_for_selector('.whats-new',timeout=30000)
        t=pg.locator('.whats-new').inner_text();cur=pg.evaluate('window.LabPatchNotes.current')
        shown=pg.evaluate('window.LabPatchNotes.NOTES.find(n=>!n.quiet).version');assert ('Version '+shown) in t and 'Read more' in t and 'Got it' in t,t[:300]
        assert pg.locator('.whats-new li').count()>=3
        pg.locator('.whats-new .button-primary').click();assert pg.locator('.whats-new').count()==0
        assert pg.evaluate("localStorage.getItem('lbl:whatsnew')")==cur
        assert pg.evaluate('window.LabWhatsNew.entries().length')==0,'shown once per version'
        pg.evaluate('window.LabWhatsNew.show()');pg.wait_for_timeout(200);assert pg.locator('.whats-new').count()==0
        # "Read more" opens the patch notes.
        pg.evaluate("localStorage.setItem('lbl:whatsnew','0.3.3')");pg.evaluate('window.LabWhatsNew.show()');pg.wait_for_selector('.whats-new',timeout=30000)
        pg.locator('[data-action="wn-more"]').click();pg.wait_for_timeout(200)
        assert 'Patch notes' in pg.locator('#modalRoot').inner_text() and pg.evaluate("localStorage.getItem('lbl:whatsnew')")==cur
        pg.locator('[data-action="close-modal"]').first.click()
        # Suggestions narrow as you type; arrows and Enter pick one.
        pg.click('#smartLabInput');pg.type('#smartLabInput','Ahri vs z',delay=20);pg.wait_for_selector('#smartLabAc:not([hidden]) .smart-ac-item',timeout=30000)
        opts=pg.locator('#smartLabAc .smart-ac-item .ac-text').all_inner_texts();assert 'Ahri vs Zed' in opts and all(o.startswith('Ahri vs Z') for o in opts),opts
        pg.type('#smartLabInput','e',delay=20);pg.wait_for_timeout(100)
        opts=pg.locator('#smartLabAc .smart-ac-item .ac-text').all_inner_texts();assert opts and all(o.startswith('Ahri vs Ze') for o in opts),opts
        i=opts.index('Ahri vs Zed')
        for _ in range(i+1):pg.keyboard.press('ArrowDown')
        pg.keyboard.press('Enter');pg.wait_for_selector('#smartLabOut .smart-item',timeout=30000)
        assert pg.input_value('#smartLabInput')=='Ahri vs Zed' and pg.locator('#smartLabAc').is_hidden()
        # Typos and tapping a suggestion.
        pg.fill('#smartLabInput','');pg.type('#smartLabInput','yasou',delay=20);pg.wait_for_selector('#smartLabAc:not([hidden]) .smart-ac-item',timeout=30000)
        assert pg.locator('#smartLabAc .ac-text').first.inner_text()=='Yasuo'
        pg.locator('#smartLabAc .smart-ac-item').first.click();pg.wait_for_timeout(300);assert pg.input_value('#smartLabInput')=='Yasuo'
        pg.keyboard.press('Escape')
        # The champion search forgives typos too.
        pg.locator('[aria-label="Change your champion"]').click();pg.fill('#championRosterSearch','draius');pg.wait_for_timeout(200)
        assert pg.locator('[data-action="pick-player"][data-player="darius"]').count()>=1
        pg.keyboard.press('Escape');pg.wait_for_timeout(100)
        if not pg.locator('#modalRoot').is_hidden():pg.evaluate("document.querySelector('[data-action=\"close-modal\"]')&&document.querySelector('[data-action=\"close-modal\"]').click()")
        # The tour's search box step.
        pg.evaluate("()=>window.__LAB_TEST__.setState({playerPicked:true,opponentPicked:true,player:'ahri',opponent:'zed'})");pg.wait_for_timeout(200)
        pg.evaluate('window.LabTour.start()');pg.locator('.tour-next').click();pg.wait_for_timeout(100)
        assert pg.locator('.tour-box h3').inner_text()=='The search box' and 'Suggestions appear as you type' in pg.locator('.tour-box').inner_text()
        pg.locator('.tour-skip').click()
        assert pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"),'no sideways scroll'
        assert not errors,errors
        ctx.close()
        # First visit: no box (the tutorial comes instead), and this version is marked as seen.
        ctx=b.new_context(viewport=vp,service_workers='block');pg=ctx.new_page()
        pg.add_init_script("localStorage.setItem('lbl:whatsnewTest','1')")
        pg.goto(URL);pg.wait_for_timeout(1500);assert pg.locator('.whats-new').count()==0
        assert pg.evaluate("localStorage.getItem('lbl:whatsnew')")==pg.evaluate('window.LabPatchNotes.current')
        ctx.close()
    b.close()
print('test_whatsnew_ui: ok')
