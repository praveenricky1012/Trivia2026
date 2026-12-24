# The installable app: manifest + icons served, service worker active (offline start works), install card shown,
# and an "app" player (service worker on, installed look) plays in the same live room as a plain browser player
import time, json, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q='?debug=1'; res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    actx=b.new_context(bypass_csp=True, viewport={'width':390,'height':844}, has_touch=True, is_mobile=True, device_scale_factor=2); app=actx.new_page(); app.on('pageerror',lambda e: errs.append(str(e)))
    app.goto(BASE+'index.html'+Q); W(app,'.getapp')
    m=app.evaluate("fetch('manifest.webmanifest').then(r=>r.json())"); ok(m['display']=='standalone' and len(m['icons'])==3 and m['start_url']=='./', 'manifest: standalone app, 3 icons, starts at the site')
    ok(all(app.evaluate(f"fetch('{f}').then(r=>r.ok)") for f in ['icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png','sw.js']), 'icons and service worker are served')
    app.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller || (navigator.serviceWorker.getRegistration().then(r=>!!(r&&r.active)))", timeout=15000)
    app.reload(); app.wait_for_function("!!navigator.serviceWorker.controller", timeout=15000); ok(True, 'service worker installed and controlling the page')
    app.click('.getapp button'); W(app,'.modal[aria-label="Install the app"]'); ok('Add to Home Screen' in app.inner_text('.modal') or 'Install app' in app.inner_text('.modal'), 'phone users get clear install steps'); app.click('.modal [aria-label="Close"]')
    app.screenshot(path='/tmp/raxy-shots/24/5_getapp.png')
    actx.set_offline(True); app.reload(); W(app,'text=Join a game', 15000); ok(True, 'the app opens with no connection (from its saved files)'); actx.set_offline(False)
    # organiser (browser) hosts Snakes; one browser player + the app player join the same room
    o=b.new_context(bypass_csp=True, viewport={'width':1300,'height':900}).new_page(); o.on('pageerror',lambda e: errs.append(str(e)))
    o.goto(BASE+'index.html'+Q); LOGIN(o); W(o,'.hostcard',30000)
    o.click('.hostcard:has-text("Snakes")'); W(o,'.board-room .pillcode'); code=o.inner_text('.board-room .pillcode').split()[-1]
    br=b.new_context(bypass_csp=True, viewport={'width':1100,'height':760}).new_page(); br.goto(f'{BASE}index.html{Q}#join-{code}'); W(br,'.board-room'); br.fill('[aria-label="Your name"]','Browser Bala'); br.click('.panel button:has-text("Join")')
    app.goto(f'{BASE}index.html{Q}#join-{code}'); W(app,'.board-room'); app.fill('[aria-label="Your name"]','App Anu'); app.click('.panel button:has-text("Join")')
    o.wait_for_function("window.__mct.room.view().players.length==2", timeout=15000); ok(True, 'app player and browser player are in the same room')
    o.click('button:has-text("Start the game")')
    for _ in range(6):
        v=o.evaluate("window.__mct.room.view()"); cur=v['current']['name']; p=app if cur=='App Anu' else br
        (p.tap if p is app else p.click)('.dice.live'); time.sleep(0.9)
    a=app.evaluate("JSON.stringify(window.__mctp.view().pos)"); bb=br.evaluate("JSON.stringify(window.__mctp.view().pos)")
    ok(a==bb and o.evaluate("window.__mct.room.view().rolls")>=5, 'every roll shows identically in the app and the browser: '+a)
    app.click('.chatbtn'); app.fill('[aria-label="Message"]','hi from the app'); app.click('.chatpanel button:has-text("Send")')
    br.wait_for_selector('.chatbtn .badge', timeout=10000); ok(True, 'chat from the app reaches the browser')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
