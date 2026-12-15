"""My games: your last games from the live server (mocked here); each loss lists what most likely cost it,
from the game's own numbers; errors read plainly; the saved Riot ID is reused."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
URL=(ROOT/'index.html').as_uri()
def pl(cid,pos,k=2,d=3,a=4,cs=150,gold=9000,dmg=15000,phys=5000,magic=9000,items=()):
    return {'championId':cid,'position':pos,'k':k,'d':d,'a':a,'cs':cs,'gold':gold,'level':14,'dmg':dmg,'phys':phys,'magic':magic,'trueDmg':1000,'taken':20000,'vision':20,'wards':8,'controlWards':1,'items':list(items)}
LOSS={'queue':420,'minutes':30,'start':1,'win':False,'remake':False,'me':pl(103,'MIDDLE',d=9,items=(3020,3031,3072)),'opp':pl(238,'MIDDLE',cs=260,gold=14000,phys=20000,magic=2000),
 'allies':[pl(86,'TOP',d=2),pl(64,'JUNGLE',d=4),pl(222,'BOTTOM'),pl(89,'UTILITY',d=5)],
 'foes':[pl(238,'MIDDLE',phys=20000,magic=2000),pl(122,'TOP',phys=18000,magic=1000),pl(254,'JUNGLE',phys=15000,magic=1000),pl(51,'BOTTOM',phys=22000,magic=500),pl(111,'UTILITY',phys=3000,magic=6000)],
 'team':{'dragons':1,'barons':0,'heralds':0,'grubs':0,'towers':3,'inhibitors':0,'kills':20,'firstBlood':False,'firstTower':False},
 'enemy':{'dragons':4,'barons':1,'heralds':1,'grubs':3,'towers':10,'inhibitors':2,'kills':35,'firstBlood':True,'firstTower':True},
 'early':{'at10':{'me':{'gold':3500,'cs':60,'level':8},'opp':{'gold':4700,'cs':80,'level':9}},'at15':{'me':{'gold':5000,'cs':90,'level':11},'opp':{'gold':6800,'cs':120,'level':12}},'deathsBefore15':3}}
WIN={**LOSS,'win':True,'early':None,'me':pl(103,'MIDDLE',k=10,d=1,a=8,cs=240,dmg=30000)}
ARAM={**LOSS,'queue':450,'early':None}
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    for vp in [{'width':1280,'height':900},{'width':390,'height':844}]:
        ctx=b.new_context(viewport=vp,service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');localStorage.setItem('lbl:tour:draft','1');localStorage.setItem('lbl:tour:champions','1');localStorage.setItem('lbl:draftMode','games');localStorage.setItem('lbl:live',JSON.stringify({id:'Fluffy#EUW',region:'tr1'}));")
        seen=[]
        def answer(route):
            u=route.request.url;seen.append(u)
            body={'error':'busy'} if 'Busy' in u else {'games':[LOSS,WIN,ARAM]}
            route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body=json.dumps(body))
        pg.route('https://lbl-live.test.workers.dev/**',answer)
        pg.goto(URL);pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
        pg.evaluate("window.LabLiveConfig.url='https://lbl-live.test.workers.dev'");pg.locator('.rail-link[data-view="draft"]').click()
        pg.locator('#draftPanel [data-action="draft-mode"][data-mode="games"]').click()
        assert pg.input_value('[data-live="id"]')=='Fluffy#EUW' and pg.input_value('[data-live="region"]')=='tr1','saved Riot ID is reused'
        pg.fill('[data-live="id"]','Busy#EUW');pg.locator('[data-action="games-find"]').click();pg.wait_for_function("document.getElementById('liveMsg').textContent.includes('Too many lookups')",timeout=30000)
        pg.fill('[data-live="id"]','Fluffy#EUW');pg.locator('[data-action="games-find"]').click();pg.wait_for_selector('.game-card',timeout=30000)
        assert '/history?id=Fluffy%23EUW&region=tr1' in seen[-1]
        assert pg.locator('.game-card').count()==3
        loss=pg.locator('.game-card.loss').first.inner_text()
        assert 'Loss · Ahri Mid' in loss and 'vs Zed' in loss and 'You died 9 times, the most on your team' in loss and 'At 15 minutes Zed had 1,800 more gold' in loss,loss
        assert 'Ranked solo' in loss and '9/' not in loss.split('\n')[0]
        win=pg.locator('.game-card.win').inner_text();assert 'what went well' in win.lower() and 'KDA 18.0' in win,win
        aram=pg.locator('.game-card').nth(2).inner_text();assert 'only worked out for Summoner' in aram,aram
        sm=pg.locator('.games-sum').inner_text();assert '1W 1L' in sm,sm
        assert 'No other player' in pg.locator('#gamesOut').inner_text()
        assert pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"),'no sideways scroll'
        assert not errors,errors
        ctx.close()
    b.close()
print('test_games_ui: ok')
