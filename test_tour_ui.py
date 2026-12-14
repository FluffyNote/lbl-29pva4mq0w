"""Browser check over http: the step-by-step tutorial and the feedback box."""
import functools, http.server, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_address[1]}/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-gpu'])
    for vp in ({'width':1440,'height':900},{'width':390,'height':844}):
        ctx=b.new_context(viewport=vp,reduced_motion='reduce',service_workers='block')
        ctx.route('https://**/*',lambda r:r.abort());ctx.set_default_timeout(8000)
        pg=ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto(URL);pg.wait_for_timeout(300)
        pg.locator('#pickPlayerBtn').click();pg.locator('[data-action="pick-player"][data-player="ahri"]').click()
        pg.locator('#pickOpponentBtn').click();pg.locator('[data-action="pick-opponent"][data-opponent="garen"]').click()
        # Tutorial: walk every step with "Got it", the box stays on screen, then it closes and stays closed.
        pg.evaluate('window.LabTour.start()');pg.wait_for_timeout(150)
        n=0
        while pg.locator('.tour-box').count() and n<20:
            bb=pg.locator('.tour-box').bounding_box()
            assert bb and bb['x']>=0 and bb['y']>=0 and bb['x']+bb['width']<=vp['width']+1 and bb['y']+bb['height']<=vp['height']+1,(n,bb)
            pg.locator('.tour-next').click();pg.wait_for_timeout(80);n+=1
        assert n>=10,n
        assert pg.evaluate("localStorage.getItem('lbl:tour')")=='1'
        # Help button replays it, Skip closes it.
        pg.locator('[data-action="tour"]').first.click();assert pg.locator('.tour-box').is_visible()
        pg.locator('.tour-skip').click();assert pg.locator('.tour-box').count()==0
        # Feedback: copy needs text, includes the setup.
        pg.locator('#feedbackLink').click()
        pg.locator('#feedbackText').fill('The ult number looks off')
        txt=pg.evaluate("window.__LAB_TEST__.feedbackText()")
        assert 'The ult number looks off' in txt and 'Ahri' in txt and 'Garen' in txt and '#experiment=' in txt,txt
        pg.locator('#feedbackSetup').uncheck();assert pg.evaluate("window.__LAB_TEST__.feedbackText()")=='The ult number looks off'
        pg.locator('[data-action="close-modal"]').first.click()
        # Duel popup shows a verdict and the hits; item ideas start folded away.
        pg.locator('#duelBtn').click();assert pg.locator('.duel-card').count()>=1 and pg.locator('.duel-row').count()>0
        # Runes and summoner spells start on "Typical" for both sides; the damage rune is folded away.
        assert pg.locator('select[data-duel-rune="keystone"]').input_value()=='auto'
        assert 'Typical:' in pg.locator('select[data-duel-rune="enemyKeystone"] option[value="auto"]').inner_text()
        for k in ['spell1','spell2','enemySpell1','enemySpell2']:assert pg.locator(f'select[data-duel-rune="{k}"]').count()==1,k
        assert pg.locator('select[data-duel-rune="spell1"] option').count()==11,'Typical, None and all 9 spells'
        assert not pg.locator('select[data-duel-rune="damageRune"]').is_visible()
        pg.locator('select[data-duel-rune="enemySpell2"]').select_option('exhaust')
        assert 'Exhaust on' in pg.locator('#modalRoot').inner_text()
        pg.locator('select[data-duel-rune="enemySpell2"]').select_option('auto')
        # Runes for both sides, picked inside the duel.
        pg.locator('select[data-duel-rune="keystone"]').select_option('electrocute')
        assert pg.locator('select[data-duel-rune="keystone"]').input_value()=='electrocute'
        assert pg.evaluate('window.__LAB_TEST__.getState().runes.keystone')=='electrocute'
        pg.locator('select[data-duel-rune="enemyKeystone"]').select_option('darkharvest')
        assert pg.locator('select[data-duel-rune="enemyHarvestSouls"]').count()==1
        pg.locator('select[data-duel-rune="enemyKeystone"]').select_option('none')
        if pg.locator('select[data-skill-order]').count():
            pg.locator('.duel-runes select[data-skill-order]').select_option('EQ')
            assert pg.evaluate('window.__LAB_TEST__.getState().skillOrder')=='EQ'
            pg.locator('.duel-runes select[data-skill-order]').select_option('auto')
        # Level chart: 18 columns and a one-line summary.
        assert pg.locator('.lvl-col').count()==18 and pg.locator('.duel-lvl-sum').inner_text().strip()!=''
        pg.locator('[data-action="close-modal"]').first.click()
        # Components can repeat (two Amplifying Tomes, two Sapphire Crystals), on both sides.
        pg.locator('#inventoryStatus').click()
        for i,v in enumerate(['tome','tome','i1027','i1027']):pg.locator(f'[data-inventory-slot="{i}"]').select_option(v)
        assert pg.evaluate('window.__LAB_TEST__.getState().build')[:4]==['tome','tome','i1027','i1027']
        pg.locator('[data-action="close-modal"]').first.click()
        pg.locator('#enemyItemsStatus').click()
        for i,v in enumerate(['tome','tome','i1027']):pg.locator(f'[data-enemy-slot="{i}"]').select_option(v)
        assert pg.evaluate('window.__LAB_TEST__.getState().enemyItems')[:3]==['tome','tome','i1027']
        assert pg.locator('[data-enemy-slot="3"] option[value="kaenic"]').get_attribute('disabled') is None
        pg.locator('[data-enemy-slot="3"]').select_option('kaenic')
        assert pg.locator('[data-enemy-slot="4"] option[value="kaenic"]').get_attribute('disabled') is not None,'legendaries stay unique'
        pg.locator('[data-action="close-modal"]').first.click()
        # Forgiving search: nicknames and word starts find items and champions.
        pg.locator('#inventoryStatus').click()
        pg.locator('#quickAddInput').fill('ga');pg.wait_for_timeout(50)
        assert 'Guardian Angel' in pg.locator('#quickAddResults .quick-add-item').first.inner_text()
        pg.locator('#quickAddInput').fill('brute');pg.wait_for_timeout(50)
        assert 'The Brutalizer' in pg.locator('#quickAddResults').inner_text()
        # Jungle pet: only shown to junglers.
        assert pg.locator('#petSelect').count()==0,'no pet picker unless you play jungle'
        pg.locator('[data-action="close-modal"]').first.click()
        pg.evaluate("window.__LAB_TEST__.setState({playerRole:'jungle'})")
        pg.locator('#inventoryStatus').click()
        # It takes a slot until fully evolved, then the slot frees up.
        pg.locator('[data-inventory-slot="4"]').select_option('none')
        pg.locator('#petSelect').select_option('scorch')
        assert 'i1101' in pg.evaluate('window.__LAB_TEST__.getState().build')
        pg.locator('#petStage').select_option('2')
        st=pg.evaluate('window.__LAB_TEST__.getState()')
        assert 'i1101' not in st['build'] and st['jungle']['pet']=='scorch' and st['jungle']['stage']==2,st['jungle']
        pg.locator('[data-action="close-modal"]').first.click()
        pg.locator('#myDamageBtn').click();assert 'Smite' in pg.locator('#modalRoot').inner_text() and 'Scorchclaw' in pg.locator('#modalRoot').inner_text()
        pg.locator('[data-action="close-modal"]').first.click()
        # Switching your position away from Jungle removes the pet.
        pg.evaluate("window.__LAB_TEST__.setState({})");pg.locator('#roleQuestStatus').click();pg.locator('#playerRole').select_option('mid')
        st=pg.evaluate('window.__LAB_TEST__.getState()');assert st['jungle']['pet']=='none',st['jungle']
        pg.locator('[data-action="close-modal"]').first.click();pg.locator('#inventoryStatus').click();assert pg.locator('#petSelect').count()==0
        pg.locator('[data-action="close-modal"]').first.click()
        pg.locator('.person:not(.opponent)').click();pg.locator('#championRosterSearch').fill('mf');pg.wait_for_timeout(50)
        assert 'Miss Fortune' in pg.locator('#championRosterRows .roster-choice').first.inner_text()
        pg.locator('[data-action="close-modal"]').first.click()
        assert pg.locator('#ideasBox').is_hidden();pg.locator('#ideasToggle').click();assert pg.locator('#ideasBox').is_visible()
        assert pg.locator('#suggestions .suggestion-rank').count()>=1 and pg.locator('#suggestions .suggestion-why i').count()>=1
        # Next items asks for your first item first.
        pg.evaluate("window.__LAB_TEST__.setState({build:['none','none','none','none','none','none']})")
        pg.locator('[data-action="next-items"]').click();assert 'Pick your first item first' in pg.locator('#modalRoot').inner_text() and pg.locator('.next-row').count()==0
        pg.locator('[data-action="close-modal"]').first.click()
        pg.evaluate("window.__LAB_TEST__.setState({build:['i3031','none','none','none','none','none']})")
        pg.locator('[data-action="next-items"]').click();assert pg.locator('.next-row').count()>=1
        pg.locator('[data-action="next-items-add"]').click();assert len([x for x in pg.evaluate('window.__LAB_TEST__.getState().build') if x!='none'])>=4
        assert not errs,errs
        ctx.close()
    b.close()
srv.shutdown()
print('test_tour_ui: ok')
