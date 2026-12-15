"""Find my game: a Riot ID fills in both teams from the live game server (mocked here), guesses positions
(Smite = jungle) and runs lane by lane; errors read plainly; the box stays hidden until the server exists."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
URL=(ROOT/'index.html').as_uri()
GAME={'inGame':True,'queue':420,'minutes':3,'team':'red','teams':{
 'blue':[{'championId':122,'smite':False,'you':False,'rank':{'tier':'GOLD','division':'II','lp':45,'wins':40,'losses':35},'mastery':[{'championId':122,'level':7,'points':200000},{'championId':86,'level':5,'points':30000}]},{'championId':254,'smite':True,'you':False},{'championId':238,'smite':False,'you':False,'rank':{'tier':'UNRANKED'}},{'championId':51,'smite':False,'you':False},{'championId':111,'smite':False,'you':False}],
 'red':[{'championId':86,'smite':False,'you':False},{'championId':64,'smite':True,'you':False},{'championId':103,'smite':False,'you':True},{'championId':222,'smite':False,'you':False},{'championId':89,'smite':False,'you':False}]}}
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    for vp in [{'width':1280,'height':900},{'width':390,'height':844}]:
        ctx=b.new_context(viewport=vp,service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');localStorage.setItem('lbl:tour:draft','1');localStorage.setItem('lbl:tour:champions','1');localStorage.setItem('lbl:draftMode','enemy');")
        seen=[]
        def answer(route):
            u=route.request.url;seen.append(u)
            body={'error':'player'} if 'Nobody' in u else {'inGame':False} if 'Idle' in u else GAME
            route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body=json.dumps(body))
        pg.route('https://lbl-live.test.workers.dev/**',answer)
        pg.goto(URL);pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
        assert pg.evaluate('window.LabLiveConfig.url').startswith('https://')
        pg.evaluate("window.LabLiveConfig.url=''");pg.locator('.rail-link[data-view="draft"]').click()
        assert pg.locator('.live-box').count()==0,'hidden when no server is set'
        pg.evaluate("window.LabLiveConfig.url='https://lbl-live.test.workers.dev'");pg.locator('[data-action="draft-mode"][data-mode="enemy"]').click()
        assert pg.locator('.live-box').is_visible()
        pg.fill('[data-live="id"]','bad');pg.locator('[data-action="live-find"]').click();assert 'Name#TAG' in pg.locator('#liveMsg').inner_text()
        pg.fill('[data-live="id"]','Nobody#EUW');pg.locator('[data-action="live-find"]').click();pg.wait_for_function("document.getElementById('liveMsg').textContent.includes('No player')",timeout=30000)
        pg.fill('[data-live="id"]','Idle#EUW');pg.press('[data-live="id"]','Enter');pg.wait_for_function("document.getElementById('liveMsg').textContent.includes('not in a game')",timeout=30000)
        pg.fill('[data-live="id"]','Fluffy#EUW');pg.select_option('[data-live="region"]','euw1');pg.locator('[data-action="live-find"]').click()
        pg.wait_for_selector('.lane-row',timeout=60000)
        st=pg.evaluate("JSON.parse(localStorage.getItem('lbl:enemyTeam'))")
        assert st['you'][1]=='leesin' and st['you'][2]=='ahri' and st['enemies'][1]=='vi' and st['enemies'][2]=='zed','smite is jungle, you are on red: '+json.dumps(st)
        assert set(st['enemies'])=={'darius','vi','zed','caitlyn','nautilus'} and set(st['you'])=={'garen','leesin','ahri','jinx','leona'}
        assert 'Found your game' in pg.locator('#liveMsg').inner_text() and pg.locator('.lane-row').count()==5
        pg.wait_for_selector('.player-line',timeout=30000);txt=pg.locator('.enemy-sum').inner_text()
        assert 'Gold II 45 LP' in txt and '40W 35L (53%)' in txt and 'Top mastery: Darius, Garen' in txt and 'Unranked in solo queue' in txt,txt[:800]
        roster=pg.locator('.live-roster').inner_text();assert 'Their players' in roster and 'Gold II 45 LP' in roster and 'Unranked in solo queue' in roster and 'Darius' in roster,roster
        assert pg.locator('#liveSaved').is_visible() and pg.input_value('[data-live="id"]')=='Fluffy#EUW'
        pg.locator('[data-action="live-forget"]').click();assert pg.input_value('[data-live="id"]')=='' and not pg.locator('#liveSaved').is_visible()
        assert pg.evaluate("JSON.parse(localStorage.getItem('lbl:live')).id")==''
        assert 'Counter picks for your lane' in txt and 'against Zed' in txt,txt[:800]
        assert pg.evaluate("JSON.parse(localStorage.getItem('lbl:enemyTeam')).live.youIdx")==2
        assert 'id=Fluffy%23EUW' in seen[-1] and 'region=euw1' in seen[-1]
        titles=pg.evaluate("window.LabTour.DRAFT_STEPS.map(s=>s.title)");assert 'Find my game' in titles
        assert pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"),'no sideways scroll'
        assert not errors,errors
        ctx.close()
    b.close()
print('test_live_ui: ok')
