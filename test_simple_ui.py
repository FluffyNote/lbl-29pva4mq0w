"""Simple view: verdict, duel and level chart on one screen; the full lab one tap away."""
import os,subprocess,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
URL=(ROOT/'index.html').as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    for vp in [{'width':1440,'height':900},{'width':390,'height':844}]:
        ctx=b.new_context(viewport=vp,service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');localStorage.setItem('lbl:ideas','1');")
        pg.goto(URL);pg.wait_for_timeout(300)
        assert pg.evaluate("document.body.classList.contains('simple')")
        pg.evaluate("()=>window.__LAB_TEST__.setState({playerPicked:true,opponentPicked:true,player:'garen',opponent:'ahri',level:9,veigarLevel:9})")
        pg.wait_for_selector('#simplePanel .simple-card');pg.wait_for_selector('#simpleLevels .lvl-col')
        assert pg.locator('#simplePanel .lvl-col').count()==18
        assert not pg.locator('.result-panel').is_visible() and not pg.locator('.discover-panel').is_visible()
        txt=pg.locator('#simplePanel').inner_text()
        assert 'Garen vs Ahri' in txt and ('You win' in txt or 'You lose' in txt or 'Nobody' in txt or 'trade' in txt),txt
        size=pg.evaluate('window.__LAB_TEST__.shareCardSize()');assert size>20000,size
        with pg.expect_download() as dl: pg.locator('#simplePanel [data-action="share-image"]').click()
        assert dl.value.suggested_filename=='Garen-vs-Ahri.png',dl.value.suggested_filename
        dl.value.save_as(str(ROOT/'_share_card.png'))
        pg.locator('#simplePanel [data-action="duel"]').click();assert pg.locator('.duel-row').count()>0
        pg.locator('[data-action="close-modal"]').first.click()
        pg.locator('.simple-more').click()
        assert pg.locator('.result-panel').is_visible() and not pg.locator('#simplePanel').is_visible()
        assert pg.evaluate("localStorage.getItem('lbl:mode')")=='full'
        pg.locator('#modeToggle').click();assert pg.locator('#simplePanel').is_visible()
        assert pg.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'),'overflow'
        pg.screenshot(path=str(ROOT/('_simple_%d.png'%vp['width'])))
        assert not errors,errors
        ctx.close()
    b.close()
print('test_simple_ui: ok')
