import json, time, os, subprocess
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; RA='ws://localhost:8888'; RB='ws://localhost:8889'; Q='?debug=1'
S='/tmp/raxy-shots/5'; os.makedirs(S, exist_ok=True); res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
def player(b, code, name):
    p=b.new_context(bypass_csp=True, viewport={'width':420,'height':860}).new_page(); p.on('pageerror',lambda e: errs.append(name+' '+str(e)))
    p.goto(BASE+Q); p.fill('#rc', code); p.click('button:has-text("Join ▶")'); return p
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    pub=b.new_page(bypass_csp=True, viewport={'width':1280,'height':900}); pub.on('pageerror',lambda e: errs.append('public '+str(e)))
    pub.goto(BASE+Q); W(pub,'#rc'); txt=pub.inner_text('main')
    ok(all(x not in txt for x in ['Create','Host a','Play Ludo','Play Snakes','Try the demo','Play demo','Host it']), 'public page has no create/host/demo options')
    ok(pub.locator('#rc').count()==1 and 'Organiser login' in txt, 'public page: room-code join box + organiser login link only')
    pub.screenshot(path=f'{S}/1_public_home.png', full_page=True)
    # organiser login
    pub.click('text=Organiser login'); pub.fill('#opw','SANTA2026'); pub.click('button:has-text("Unlock")'); W(pub,'text=Wrong organiser password',30000); ok(True,'wrong password rejected by the server')
    pub.fill('#opw',__import__('os').environ.get('PW','ci-only-test-password')); pub.click('button:has-text("Unlock")'); W(pub,'text=What are we hosting today?',30000)
    ok(pub.locator('.hostcard').count()==9, "organiser dashboard: Trivia, Emoji Quiz, Ludo, Snakes & Ladders, Office Dash, Devil's Door, Tank Fire, Turbo Drift + practice demo")
    pub.screenshot(path=f'{S}/2_dashboard.png', full_page=True)
    # host Ludo
    pub.click('.hostcard:has-text("Ludo")'); W(pub,'.board-room .hostpill'); code=pub.inner_text('.board-room .pillcode').split()[-1]
    ok(pub.locator('button:has-text("Start the game")').count()==1, f'organiser created Ludo room {code} and has the Start button')
    p1=player(b, code, 'p1'); W(p1,'.board-room'); p1.fill('[aria-label="Your name"]','Asha'); p1.click('.panel button:has-text("Join")')
    p2=player(b, code, 'p2'); W(p2,'.board-room'); p2.fill('[aria-label="Your name"]','Ravi'); p2.click('.panel button:has-text("Join")')
    pub.wait_for_function("document.querySelectorAll('.gplayers li').length==2", timeout=20000)
    ok(p1.locator('button:has-text("Start the game")').count()==0 and 'Waiting for the organiser' in p1.inner_text('.panel'), 'players joined Ludo by code; no Start button for them')
    p1.evaluate("window.__mctp.act('start')"); time.sleep(2)
    ok(p1.evaluate("window.__mctp.view().phase")=='lobby' and pub.evaluate("window.__mct.room.view().phase")=='lobby', 'a player forging a "start" is ignored')
    p1.screenshot(path=f'{S}/3_player_ludo_lobby.png')
    pub.click('button:has-text("Start the game")'); p1.wait_for_selector('.turnpanel', timeout=15000); p2.wait_for_selector('.turnpanel', timeout=15000); ok(True,'organiser started Ludo; both players see the board')
    for _ in range(4):
        for p in (p1,p2):
            if p.locator('.dice.live').count(): p.click('.dice.live'); time.sleep(0.3)
            if p.locator('.tok.movable').count(): p.locator('.tok.movable').first.dispatch_event('click'); time.sleep(0.3)
    ok(p1.inner_text('.gplayers').replace(' (you)','')==p2.inner_text('.gplayers').replace(' (you)',''), 'players play Ludo in sync')
    pub.screenshot(path=f'{S}/4_host_ludo.png')
    pub.click('button:has-text("Close room")'); W(pub,'text=What are we hosting today?')
    # host Emoji Quiz; players join with the same code box
    pub.click('.hostcard:has-text("Emoji Quiz")'); W(pub,'text=Set up the game'); pub.click('button:has-text("Open the lobby")'); W(pub,'.pillcode'); code2=pub.inner_text('.pillcode').split()[-1]
    ok(pub.evaluate("window.__mct.room.script.mode")=='emoji', f'organiser opened an Emoji Quiz room {code2}')
    p3=player(b, code2, 'p3'); W(p3,'text=Who are you?'); ok('Emoji Quiz' in p3.inner_text('[data-testid=generating]'), 'player joined the Emoji Quiz with the same code box')
    # forged rooms (a player connection trying to publish its own game script to the server)
    for room,kind in [('FAKE01','snakes'),('FAKE02','trivia')]:
        subprocess.run(['node','test/forge.mjs',BASE,room,kind],check=True,capture_output=True)
        f=player(b, room, 'forge'); f.wait_for_timeout(4000)
        ok(f.evaluate("window.__mctp.script")==None, f'forged {kind} room {room}: the server refused it, players see no game')
    f.screenshot(path=f'{S}/5_forged_rejected.png')
    # practice demo lives in the dashboard
    o2=b.new_page(bypass_csp=True); o2.goto(BASE+Q); LOGIN(o2); W(o2,'.hostcard',30000)
    o2.click('.hostcard:has-text("Practice demo")'); W(o2,'text=Start the demo lobby'); o2.click('button:has-text("Start the demo lobby")'); W(o2,'.dhost .lobby',15000); ok(True,'practice demo opens from the dashboard')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
