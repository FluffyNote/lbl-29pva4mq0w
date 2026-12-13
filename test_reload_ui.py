"""Browser check over http: what a returning visitor sees after reloading the page."""
import functools, http.server, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_address[1]}/index.html'
def picked(pg): return pg.locator('.lab-grid').is_visible() and not pg.locator('#pickFirst').is_visible()
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-gpu'])
    ctx=b.new_context(viewport={'width':1280,'height':900},reduced_motion='reduce',service_workers='block')
    ctx.route('https://**/*',lambda r:r.abort());ctx.set_default_timeout(8000)
    pg=ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    # Fresh visit, then a reload: still nothing picked (it used to come back as Master Yi vs Veigar).
    pg.goto(URL);pg.wait_for_timeout(300)
    assert not picked(pg)
    pg.reload();pg.wait_for_timeout(300)
    assert not picked(pg),'a reload must not preset champions'
    # Pick both, reload: the picks stay and the lab still responds.
    pg.locator('#pickPlayerBtn').click();pg.locator('[data-action="pick-player"][data-player="ahri"]').click()
    pg.locator('#pickOpponentBtn').click();pg.locator('[data-action="pick-opponent"][data-opponent="garen"]').click()
    assert picked(pg)
    pg.reload();pg.wait_for_timeout(300)
    assert picked(pg),'picks must survive a reload'
    st=pg.evaluate('window.__LAB_TEST__.getState()');assert st['player']=='ahri' and st['opponent']=='garen',st
    pg.locator('.person.opponent').click();pg.locator('[data-action="pick-opponent"][data-opponent="darius"]').click()
    assert pg.evaluate('window.__LAB_TEST__.getState().opponent')=='darius'
    pg.locator('#yiLevel').fill('7');assert pg.evaluate('window.__LAB_TEST__.getState().level')==7
    # A setup saved by an older version (before the empty start) is not brought back.
    pg.evaluate("""()=>localStorage.setItem('lbl:last',JSON.stringify({player:'yi',opponent:'veigar',level:9}))""")
    pg.reload();pg.wait_for_timeout(300)
    assert not picked(pg),'old saved setups start empty'
    assert not errs,errs
    b.close()
srv.shutdown()
print('test_reload_ui: ok')
