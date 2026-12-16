"""Desktop companion hand-off: #me=Name%23TAG&region=..&open=game|games fills the Riot ID, opens the right
tab and runs the lookup; the hash is cleared; a bad ID does nothing."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
URL=(ROOT/'index.html').as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    for hash_,path,mode in [('#me=Fluffy%23EUW&region=tr1&open=game','/game','enemy'),('#me=Fluffy%23EUW&region=kr&open=games','/history','games')]:
        ctx=b.new_context(viewport={'width':1280,'height':900},service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');")
        seen=[]
        def answer(route):
            seen.append(route.request.url)
            body={'inGame':False} if '/game' in route.request.url else {'games':[]}
            route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body=json.dumps(body))
        pg.route('https://lbl-live.fluffynote.workers.dev/**',answer)
        pg.goto(URL+hash_);pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
        pg.wait_for_function('document.getElementById("liveMsg")&&document.getElementById("liveMsg").textContent.length>0||document.querySelector("#gamesOut .disc-caveat")',timeout=30000)
        assert not pg.locator('#draftPanel').is_hidden(),'draft tab is open'
        assert pg.evaluate("localStorage.getItem('lbl:draftMode')")==mode
        assert pg.input_value('[data-live="id"]')=='Fluffy#EUW'
        assert any(path+'?id=Fluffy%23EUW&region='+('tr1' if mode=='enemy' else 'kr') in u for u in seen),seen
        assert pg.evaluate('location.hash')=='','hash cleared'
        assert not errors,errors
        ctx.close()
    ctx=b.new_context(service_workers='block');pg=ctx.new_page()
    pg.add_init_script("localStorage.setItem('lbl:tour','1');")
    pg.goto(URL+'#me=x&region=euw1');pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
    assert pg.evaluate("localStorage.getItem('lbl:live')") is None,'bad ID is ignored'
    ctx.close();b.close()
print('test_companion_ui: ok')

# Champ select: #pick=... fills Full draft (position, teammates, enemies) and runs it.
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    ctx=b.new_context(viewport={'width':1280,'height':900},service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');")
    pg.goto(URL+'#pick=1&role=top&allies=103,64,99999&enemies=122,238');pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
    pg.wait_for_selector('#draftResults .draft-pick',timeout=60000)
    d=json.loads(pg.evaluate("localStorage.getItem('lbl:draft')"))
    assert d['role']=='top' and d['allies'][:3]==['ahri','leesin',''] and d['enemies'][:3]==['darius','zed',''],d
    assert pg.evaluate("localStorage.getItem('lbl:draftMode')")=='draft' and pg.evaluate('location.hash')==''
    assert 'Darius' in pg.locator('.draft-sum').inner_text() or pg.locator('.draft-pick').count()>0
    assert not errors,errors
    ctx.close();b.close()
print('test_companion_ui (champ select): ok')

# The open tab listens to the app: a link the app hands over updates this tab (no new tab).
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    ctx=b.new_context(viewport={'width':1280,'height':900},service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');window.__LAB_COMPANION_TEST__=1;")
    calls=[];state={'n':0}
    def app(route):
        u=route.request.url;calls.append(u);state['n']+=1
        if 'after=0' in u: body={'seq':100}
        elif state['n']==2: body={'seq':101,'hash':'#pick=1&role=mid&enemies=238'}
        else: body={'seq':101}
        route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body=json.dumps(body))
    pg.route('http://127.0.0.1:47811/**',app)
    pg.route('https://lbl-live.fluffynote.workers.dev/**',lambda r:r.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body='{"inGame":false}'))
    pg.goto(URL);pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
    pg.wait_for_timeout(1500)
    assert not calls,'a tab never opened by the app does not listen'
    pg.goto(URL+'#me=Fluffy%23EUW&region=tr1&open=game');pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
    pg.wait_for_selector('#draftResults .draft-pick',timeout=60000)
    d=json.loads(pg.evaluate("localStorage.getItem('lbl:draft')"))
    assert d['role']=='mid' and d['enemies'][0]=='zed',d
    assert 'after=0' in calls[0] and 'after=100' in calls[1] and 'after=101' in calls[2],calls[:3]
    assert pg.evaluate('location.hash')=='' and len(ctx.pages)==1
    assert not errors,errors
    ctx.close();b.close()
print('test_companion_ui (same tab): ok')

# Lock in: the app asks the open tab for the plan; the tab answers with Riot item ids in order and a rune page.
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    ctx=b.new_context(viewport={'width':1280,'height':900},service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');localStorage.setItem('lbl:companion','1');window.__LAB_COMPANION_TEST__=1;")
    posted=[];state={'n':0}
    def app(route):
        u=route.request.url
        if '/plan' in u:
            posted.append((u,json.loads(route.request.post_data or '{}')));route.fulfill(status=204,headers={'Access-Control-Allow-Origin':'*'});return
        state['n']+=1
        body={'seq':100} if 'after=0' in u else ({'seq':101,'req':'r7','plan':{'champion':86,'role':'top','allies':[103,64],'enemies':[122,238,8]}} if state['n']==2 else {'seq':101})
        route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body=json.dumps(body))
    pg.route('http://127.0.0.1:47811/**',app)
    pg.goto(URL);pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
    pg.wait_for_function('true');import time
    for _ in range(100):
        if posted:break
        pg.wait_for_timeout(200)
    assert posted,'the tab answered the plan request'
    u,plan=posted[0]
    assert 'req=r7' in u and plan['champion']==86 and plan['name']=='Garen' and plan['role']=='top',plan
    assert len(plan['items'])>=4 and all(isinstance(x,int) and x>1000 for x in plan['items']),plan['items']
    assert plan['basedOnEnemies'] and len(plan['why'])==len(plan['items'])
    assert plan['runes'] is None or (len(plan['runes']['perks'])==9 and plan['runes']['primary']>=8000),plan['runes']
    assert not errors,errors
    print('plan:',plan['items'],plan['runes'])
    ctx.close();b.close()
print('test_companion_ui (import plan): ok')

# After lock-in: #team=... opens Enemy team with your team in its positions and runs it.
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    ctx=b.new_context(viewport={'width':1280,'height':900},service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');")
    pg.goto(URL+'#team=1&role=top&me=86&allies=mid:103,jungle:64,8&enemies=122,238,99999');pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
    pg.wait_for_function("document.getElementById('draftResults')&&!/Sizing up/.test(document.getElementById('draftResults').innerText)&&document.getElementById('draftResults').innerText.length>40",timeout=60000)
    d=json.loads(pg.evaluate("localStorage.getItem('lbl:enemyTeam')"))
    assert d['you'][0]=='garen' and d['you'][2]=='ahri' and d['you'][1]=='leesin' and 'vladimir' in d['you'],d['you']
    assert sorted([x for x in d['enemies'] if x])==['darius','zed'] and d['live']['youIdx']==0,d
    assert pg.evaluate("localStorage.getItem('lbl:draftMode')")=='enemy' and pg.evaluate('location.hash')==''
    assert not errors,errors
    ctx.close();b.close()
print('test_companion_ui (after lock-in): ok')

# Lanes: off-meta picks (enemy Mel bot, Ezreal top, Yasuo mid). Your team comes from champ select; theirs from the live game.
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    ctx=b.new_context(viewport={'width':1280,'height':900},service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');window.__LAB_COMPANION_TEST__=1;")
    P=lambda k,smite=False,you=False:{'championId':k,'smite':smite,'you':you}
    game={'inGame':True,'team':'blue','minutes':0,'teams':{'blue':[P(18,you=True),P(777),P(86),P(64,True),P(412)],'red':[P(800),P(81),P(157),P(121,True),P(99)]}}
    pg.route('https://lbl-live.fluffynote.workers.dev/**',lambda r:r.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body=json.dumps(game)))
    state={'n':0}
    def app(route):
        state['n']+=1;u=route.request.url
        body={'seq':100} if 'after=0' in u else ({'seq':101,'hash':'#lanes=1&you=bot:Tristana,mid:Yone&them=top:Ezreal,jungle:Khazix,mid:Yasuo,bot:Mel,support:Lux'} if state['n']==2 else {'seq':101})
        route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body=json.dumps(body))
    pg.route('http://127.0.0.1:47811/**',app)
    # Your team from champ select: Tristana bot, Yone mid, Garen top, Lee Sin jungle, Thresh support.
    pg.goto(URL+'#me=Fluffy%23TR1&region=tr1&open=game&you=top:86,jungle:64,mid:777,bot:18,support:412');pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
    pg.wait_for_function("(JSON.parse(localStorage.getItem('lbl:enemyTeam')||'{}').you||[]).some(Boolean)",timeout=30000)
    d=json.loads(pg.evaluate("localStorage.getItem('lbl:enemyTeam')"))
    assert d['you']==['garen','leesin','yone','tristana','thresh'],d['you']
    assert d['live']['youIdx']==3,d['live']
    # Then the live game's positions correct their team.
    pg.wait_for_function("JSON.parse(localStorage.getItem('lbl:enemyTeam')).enemies[3]==='mel'",timeout=30000)
    d=json.loads(pg.evaluate("localStorage.getItem('lbl:enemyTeam')"))
    assert d['enemies']==['ezreal','khazix','yasuo','mel','lux'],d['enemies']
    assert d['you'][3]=='tristana' and d['live']['youIdx']==3
    assert not errors,errors
    ctx.close();b.close()
print('test_companion_ui (lanes): ok')

# Live tips from the app show in a small box, newest first; hiding keeps them hidden until a new tip.
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    ctx=b.new_context(viewport={'width':390,'height':844},service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');localStorage.setItem('lbl:companion','1');window.__LAB_COMPANION_TEST__=1;")
    tips=[{'text':'Mel reached level 6 before you and has their ultimate: play safe until you hit 6.','kind':'danger','at':401},{'text':'You have 1400 gold: back to buy when it\'s safe.','kind':'info','at':300}]
    state={'n':0}
    def app(route):
        state['n']+=1;u=route.request.url
        body={'seq':100,'tips':tips} if 'after=0' in u else {'seq':100+state['n']}
        route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body=json.dumps(body))
    pg.route('http://127.0.0.1:47811/**',app)
    pg.goto(URL);pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
    pg.wait_for_selector('#companionTips .ct',timeout=20000)
    t=pg.inner_text('#companionTips');assert 'LIVE TIPS' in t.upper() and '6:41' in t and 'Mel reached level 6' in t,t
    assert pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1")
    pg.click('#companionTips [data-ct="hide"]');assert pg.locator('#companionTips').count()==0
    assert not errors,errors
    ctx.close();b.close()
print('test_companion_ui (live tips): ok')

# Shared team plan: a #flex link (Riot ids or champion names, by lane) opens the same plan for a friend,
# who taps their own champion; the share button rebuilds the same link.
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    ctx=b.new_context(viewport={'width':390,'height':844},service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');")
    pg.add_init_script("navigator.share=async o=>{window.__shared=o};")
    pg.goto(URL+'#flex=1&you=86.LeeSin.103.Tristana.412&them=Ezreal.121.Yasuo.Mel.99');pg.wait_for_function('!!window.__LAB_TEST__',timeout=30000)
    pg.wait_for_selector('.who-am-i',timeout=30000)
    d=json.loads(pg.evaluate("localStorage.getItem('lbl:enemyTeam')"))
    assert d['you']==['garen','leesin','ahri','tristana','thresh'],d['you']
    assert d['enemies']==['ezreal','khazix','yasuo','mel','lux'],d['enemies']
    assert pg.evaluate('location.hash')=='','hash cleared'
    assert 'Which one are you' in pg.inner_text('.who-am-i')
    assert pg.locator('.lane-row').count()==5
    t=pg.inner_text('.enemy-sum');assert 'Mel Bot' in t.replace('\n',' ') or 'Mel\nBot' in t,'their champions keep the lanes from the link'
    pg.click('.who-row button[data-i="3"]');pg.wait_for_function("document.querySelector('.who-am-i')&&document.querySelector('.who-am-i').textContent.includes('You play Tristana')",timeout=30000)
    pg.wait_for_selector('text=Counter picks for your lane',timeout=30000)
    pg.click('[data-action="team-share"]');pg.wait_for_function('!!window.__shared',timeout=10000)
    u=pg.evaluate('window.__shared.url')
    assert u.split('#',1)[1]=='flex=1&you=86.64.103.18.412&them=81.121.157.800.99',u
    assert pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1")
    pg.screenshot(path='/tmp/pt/flex.png',full_page=False)
    assert not errors,errors
    ctx.close();b.close()
print('test_companion_ui (shared team plan): ok')
