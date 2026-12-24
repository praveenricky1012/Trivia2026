# The organiser picks "Devil's Return"; a racer plays the 6 new levels; screenshot each new trap
import time, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q='?debug=1'; S='/tmp/raxy-shots/29'; os.makedirs(S, exist_ok=True); res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'])
    def page(vw=1100, vh=760): p=b.new_context(bypass_csp=True, viewport={'width':vw,'height':vh}).new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    o=page(1300,900); o.goto(BASE+Q); LOGIN(o); W(o,'.hostcard',30000)
    o.click('.hostcard:has-text("Devil")'); o.click('.modecard:has-text("Devil’s Return")')
    ok(o.locator('.levellist li').count()==6 and 'Magnet Ceiling' in o.inner_text('.levellist'), 'setup offers "Devil’s Return": the 6 new levels')
    o.screenshot(path=f'{S}/0_setup.png'); o.click('button:has-text("Create the race room")'); W(o,'.board-room .pillcode'); code=o.inner_text('.board-room .pillcode').split()[-1]
    p=page(); p.goto(f'{BASE}{Q}#join-{code}'); W(p,'.board-room'); p.fill('[aria-label="Your name"]','Asha'); p.click('.panel button:has-text("Join")')
    o.wait_for_function("window.__mct.room.view().players.length==1", timeout=15000); o.click('button:has-text("Open the doors")')
    p.wait_for_function("window.__devil && window.__mctp.view().phase==='racing'", timeout=20000)
    ok(p.evaluate("window.__devil.sim.def.name")=='Magnet Ceiling', 'the race starts on Magnet Ceiling')
    for i, wait in enumerate([1.6, 1.0, 0.4, 0.4, 0.4, 2.2]):
        p.evaluate(f"(()=>{{const g=window.__devil;g.load({i});g.start(window.__mctp.now());}})()"); time.sleep(0.3)
        if i==4: p.evaluate("(()=>{const s=window.__devil.sim;s.p.x=6*16;s.p.y=11*16;})()")      # step onto the bridge
        if i==5: p.keyboard.down('ArrowRight'); time.sleep(1.4); p.keyboard.up('ArrowRight')
        time.sleep(wait); p.locator('canvas.dashcanvas').screenshot(path=f'{S}/{i+1}_{p.evaluate("window.__devil.sim.def.name").replace(" ","_")}.png')
    ok(p.evaluate("window.__devil.sim.deaths")>=1, 'Shadow Chaser: standing still, your shadow catches you')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
