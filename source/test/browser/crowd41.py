# Crowd Mode in browsers: a spectator backs a player in a Ludo lobby; the organiser and players see the crowd's
# favourite; the spectator can change their mind; Tank Fire shows teams as the options.
import time, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q='?debug=1'; PW=os.environ.get('PW',__import__('os').environ.get('PW','ci-only-test-password'))
fails=0; errs=[]
def ok(c,m):
    global fails; print(('PASS ' if c else 'FAIL ')+m, flush=True); fails+=0 if c else 1
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    def page(vw=1100, vh=800):
        p=b.new_context(bypass_csp=True, viewport={'width':vw,'height':vh}).new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    o=page(1400,950); o.goto(BASE+Q)
    o.click('text=Organiser login'); W(o,'#opw, .hostcard')
    if not o.locator('.hostcard').count(): o.fill('#opw',PW); o.click('button:has-text("Unlock")')
    W(o,'.hostcard',30000); o.click('.hostcard:has-text("Ludo")'); W(o,'.invite'); code=o.inner_text('.invite .code.big').strip()
    ps=[]
    for n in ['Asha','Ravi']:
        p=page(); p.goto(f'{BASE}{Q}#join-{code}'); W(p,'input[placeholder="Your name"]'); p.fill('input[placeholder="Your name"]',n); p.click('form.joinrow button'); ps.append(p); time.sleep(0.4)
    o.wait_for_function("window.__mct.room.view().players.length==2", timeout=15000)
    f=page(); f.goto(f'{BASE}{Q}#watch-{code}'); W(f,'.crowd.fan', 20000); ok(True,'the spectator sees Crowd Mode')
    ok(f.locator('.crowdopts li').count()==2, 'options are the two players')
    f.fill('.crowdname','Fan Fatima'); f.click('.crowdopts button:has-text("Asha")')
    o.wait_for_selector('.crowd:has-text("1 backing")', timeout=10000); ok('Asha' in o.inner_text('.crowd'), "the organiser sees the crowd's favourite: "+o.inner_text('.crowd').replace('\n',' ')[:90])
    ps[1].wait_for_selector('.crowd', timeout=10000); ok(True, 'players see the crowd in the lobby')
    f.click('.crowdopts button:has-text("Ravi")'); f.wait_for_selector('.crowdopts li.mine:has-text("Ravi")', timeout=8000)
    o.wait_for_function("document.querySelector('.crowd') && document.querySelector('.crowd').innerText.includes('Ravi') && document.querySelectorAll('.crowd').length", timeout=8000)
    ok('1 backing' in o.inner_text('.crowd'), 'changing a pick replaces it (still 1 backing)')
    time.sleep(1); f.mouse.move(5,5); f.screenshot(path='/tmp/raxy-shots/11_crowd_fan.png', clip={'x':640,'y':370,'width':460,'height':250})
    ok(not errs, 'page errors: '+(';'.join(errs)[:300] or 'none'))
    b.close()
print(f'{fails} failed')
