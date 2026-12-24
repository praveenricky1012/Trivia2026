# After your own match: finished racers watch the others live; when the race ends, "Watch other live games"
# lists the rooms on the dashboard and opens one straight in spectator mode (#watch-CODE)
import time, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q='?debug=1'
S='/tmp/raxy-shots/18'; res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    def page(vw=900, vh=800):
        p=b.new_context(bypass_csp=True, viewport={'width':vw,'height':vh}).new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    def org():
        o=page(1300,900); o.goto(BASE+Q); LOGIN(o); W(o,'.hostcard',30000); return o
    # a Ludo room, live and posted on the dashboard
    o1=org(); o1.evaluate("localStorage.clear()")
    o1.fill('[aria-label="Custom room code"]','LUDO-NIGHT'); o1.click('.hostcard:has-text("Ludo")'); W(o1,'.board-room .pillcode'); o1.click('button:has-text("Post to dashboard")'); W(o1,'button:has-text("📣 Posted")')
    lp=[]
    for n in ['Kabir','Zoya']:
        p=page(); p.goto(BASE+Q+'#join-LUDO-NIGHT'); W(p,'.board-room'); p.fill('[aria-label="Your name"]',n); p.click('.panel button:has-text("Join")'); lp.append(p)
    o1.wait_for_function("document.querySelectorAll('.gplayers li').length==2", timeout=15000); o1.click('button:has-text("Start the game")')
    # a Devil's Door race in another tab
    o2=org(); o2.click('.hostcard:has-text("Devil")'); o2.click('.modecard:has-text("Levels 1 to 5")'); o2.click('button:has-text("Create the race room")'); W(o2,'.board-room .pillcode')
    code=o2.inner_text('.board-room .pillcode').split()[-1]
    rs=[]
    for n in ['Asha','Ravi']:
        p=page(); p.goto(f'{BASE}{Q}#join-{code}'); W(p,'.board-room'); p.fill('[aria-label="Your name"]',n); p.click('.panel button:has-text("Join")'); rs.append(p)
    o2.wait_for_function("document.querySelectorAll('.gplayers li').length==2", timeout=15000); o2.click('button:has-text("Open the doors")')
    rs[0].wait_for_function("window.__mctp.view().phase==='racing'", timeout=15000); time.sleep(0.5)
    for lv in range(5): time.sleep(2.2); rs[0].evaluate(f"window.__mctp.act('fin', {{ level: {lv}, ms: 2000, deaths: 1 }})")   # the server refuses times that are impossible
    rs[0].wait_for_selector('.watchbar.mine', timeout=15000)
    ok('You finished' in rs[0].inner_text('.watchbar.mine'), 'Asha finishes: her result stays on screen')
    ok(rs[0].locator('.specwrap canvas').count()==1, '…and she now watches the others race live')
    time.sleep(1.5); rs[0].screenshot(path=f'{S}/10_finished_watching.png')
    o2.click('button:has-text("End race")')
    rs[0].wait_for_selector('.livegames', timeout=20000); ok('LUDO-NIGHT' in rs[0].inner_text('.livegames'), 'race over: "Watch other live games" lists the live Ludo room')
    rs[0].screenshot(path=f'{S}/11_watch_other_games.png')
    rs[0].click('.livegames a:has-text("Watch")'); W(rs[0],'svg.ludo, svg.snakes',20000)
    ok(rs[0].locator('.watchbar').count()==1 and rs[0].locator('[aria-label="Your name"]').count()==0, 'one tap opens the Ludo game in spectator mode')
    ok('#watch-LUDO-NIGHT' in rs[0].url, 'link: #watch-LUDO-NIGHT')
    o1.wait_for_timeout(500); ok(o1.evaluate("window.__mct.room.view().players.length")==2, 'watching does not take a seat in the game')
    rs[0].screenshot(path=f'{S}/12_watching_ludo.png')
    o1.click('button:has-text("Close room")')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
