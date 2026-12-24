# Tank Fire controls: Space fires, the on-screen FIRE button fires, rules + controls are shown in the lobby and the ❓ popup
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
    def page(): p=b.new_context(bypass_csp=True, viewport={'width':1200,'height':820}).new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    o=page(); o.goto(BASE+Q); LOGIN(o); W(o,'.hostcard',30000)
    o.click('.hostcard:has-text("Tank Fire")'); o.click('button:has-text("Create the battle room")'); W(o,'.tank-room .pillcode'); code=o.inner_text('.tank-room .pillcode').split()[-1]
    ps=[]
    for n in ['Asha','Meera']:
        p=page(); p.goto(f'{BASE}{Q}#join-{code}'); W(p,'.tank-room'); p.fill('[aria-label="Your name"]',n); p.click('button:has-text("Join any team")'); ps.append(p)
    txt=ps[0].inner_text('.howtotank'); ok('Space' in txt and 'Right stick' in txt and 'Rules' in txt, 'lobby shows keyboard controls, phone controls and the rules')
    o.wait_for_function("window.__mct.room.view().players.length==2", timeout=15000); o.click('button:has-text("Start the battle")')
    ps[0].wait_for_function("window.__tank && window.__mctp.view().phase==='battle'", timeout=20000); time.sleep(0.5)
    ok(ps[0].locator('.actionbar .tb.fire').count()==1, 'computer players get an on-screen FIRE / Special / Reload bar')
    ps[0].click('.tankcanvas'); a0=ps[0].evaluate('window.__tank.me.ammo'); ps[0].keyboard.press('Space'); time.sleep(0.3)
    ok(ps[0].evaluate('window.__tank.me.ammo')==a0-1, 'Space fires a shell')
    time.sleep(0.4); a1=ps[0].evaluate('window.__tank.me.ammo'); b0=ps[0].locator('.actionbar .tb.fire').bounding_box()
    ps[0].mouse.move(b0['x']+20,b0['y']+20); ps[0].mouse.down(); time.sleep(0.15); ps[0].mouse.up(); time.sleep(0.2)
    ok(ps[0].evaluate('window.__tank.me.ammo')<a1, 'the on-screen FIRE button fires')
    ps[0].click('button:has-text("How to play")'); W(ps[0],'.modal[aria-label="How to play Tank Fire"]'); ok(True, '❓ How to play opens the rules and controls during the battle')
    ps[0].screenshot(path='/tmp/raxy-shots/22/8_howto.png'); ps[0].click('.modal [aria-label="Close"]'); ps[0].screenshot(path='/tmp/raxy-shots/22/9_actionbar.png')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
