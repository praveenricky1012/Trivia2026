# Home page: a live room on the board has Join + Watch; Watch opens it as a spectator; the code box has "Watch live instead"
import time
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
    def page(phone=False):
        ctx=b.new_context(bypass_csp=True, viewport={'width':390,'height':844} if phone else {'width':1200,'height':820}, has_touch=phone, is_mobile=phone)
        p=ctx.new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    o=page(); o.goto(BASE+Q); LOGIN(o); W(o,'.hostcard',30000)
    o.fill('[aria-label="Custom room code"]','WATCH-ME'); o.click('.hostcard:has-text("Snakes")'); W(o,'.board-room .pillcode'); o.click('button:has-text("Post to dashboard")'); W(o,'button:has-text("📣 Posted")')
    pl=[]
    for n in ['Asha','Ravi']:
        p=page(); p.goto(BASE+Q+'#join-WATCH-ME'); W(p,'.board-room'); p.fill('[aria-label="Your name"]',n); p.click('.panel button:has-text("Join")'); pl.append(p)
    o.wait_for_function("window.__mct.room.view().players.length==2", timeout=15000); o.click('button:has-text("Start the game")')
    v=page(True); v.goto(BASE+Q); W(v,'.annboard .post:has-text("WATCH-ME") .watchcode',20000)
    ok(v.locator('.annboard .post:has-text("WATCH-ME") .codebtn').count()==1, 'home page: live room shows Join and 👁️ Watch')
    v.screenshot(path='/tmp/raxy-shots/24/4_home_watch.png')
    v.click('.annboard .post:has-text("WATCH-ME") .watchcode'); W(v,'.board-room .watchbar')
    ok('#watch-WATCH-ME' in v.url and 'Watching WATCH-ME' in v.inner_text('header.top'), 'Watch opens the live game as a spectator ("👁️ Watching WATCH-ME")')
    ok(o.evaluate("window.__mct.room.view().players.length")==2, 'watching takes no seat')
    w2=page(); w2.goto(BASE+Q); w2.fill('#rc','watch-me'); w2.click('button:has-text("Watch live instead")'); W(w2,'.board-room .watchbar'); ok(True, 'code box: "Watch live instead" opens the game to watch')
    o.click('button:has-text("Close room")')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
