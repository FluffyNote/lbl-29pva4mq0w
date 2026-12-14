"""Typical enemy build by game minute (editable afterwards) and favorite matchups."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
URL=(ROOT/'index.html').as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=(os.environ.get('CHROMIUM_PATH') or None),args=['--no-sandbox','--disable-gpu'])
    for vp in [{'width':1280,'height':900},{'width':390,'height':844}]:
        ctx=b.new_context(viewport=vp,service_workers='block');pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.add_init_script("localStorage.setItem('lbl:mode','simple');localStorage.setItem('lbl:tour','1');localStorage.setItem('lbl:ideas','1');")
        pg.goto(URL);pg.wait_for_timeout(300)
        pg.evaluate("()=>window.__LAB_TEST__.setState({playerPicked:true,opponentPicked:true,player:'garen',opponent:'jinx',level:5,veigarLevel:5})")
        pg.wait_for_selector('#simplePanel .simple-card')
        # Typical enemy build for minute 25: items, boots and level filled in, still editable.
        pg.locator('#simplePanel [data-action="enemy-items"]').click()
        pg.locator('#typicalMinute').select_option('25');pg.locator('[data-action="enemy-typical"]').click();pg.wait_for_timeout(150)
        st=pg.evaluate('window.__LAB_TEST__.getState()')
        items=[x for x in st['enemyItems'] if x!='none']
        assert len(items)>=3 and any(x.startswith('boot:') for x in items),items
        assert st['level']==16 and st['veigarLevel']==16,(st['level'],st['veigarLevel'])
        pg.locator('[data-enemy-slot="0"]').select_option('none')
        assert pg.evaluate('window.__LAB_TEST__.getState().enemyItems')[0]=='none','slots stay editable'
        pg.locator('[data-action="close-modal"]').first.click()
        # Favorites: save, see the count, open it again after switching champions, remove it.
        assert pg.locator('#favBtn').is_visible()
        pg.locator('#simplePanel [data-action="fav-save"]').click()
        assert pg.locator('#favBtn span').inner_text()=='1'
        pg.evaluate("()=>window.__LAB_TEST__.setState({player:'ahri',opponent:'zed'})");pg.wait_for_timeout(100)
        pg.locator('#favBtn').click();assert 'Garen vs Jinx' in pg.locator('.fav-list').inner_text()
        pg.locator('[data-action="fav-open"]').first.click();pg.wait_for_timeout(150)
        st=pg.evaluate('window.__LAB_TEST__.getState()');assert st['player']=='garen' and st['opponent']=='jinx' and st['level']==16,(st['player'],st['opponent'])
        pg.locator('#favBtn').click();pg.locator('[data-action="fav-remove"]').first.click()
        assert pg.locator('.fav-open').count()==0 and pg.locator('#favBtn span').inner_text()==''
        pg.locator('[data-action="close-modal"]').first.click()
        # Healing line shows in the duel when a side heals.
        pg.evaluate("()=>window.__LAB_TEST__.setState({player:'garen',opponent:'jinx',runes:{keystone:'conqueror'}})")
        pg.locator('#simplePanel [data-action="duel"]').click();assert 'Healing counted' in pg.locator('#modalRoot').inner_text()
        assert not errors,errors
        ctx.close()
    b.close()
print('test_favs_ui: ok')
