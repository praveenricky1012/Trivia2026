# Microphone blocked: the player still joins voice to listen, and the quiz carries on
import time
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q='?debug=1'; errs=[]; res=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox','--use-fake-device-for-media-stream'])
    o=b.new_page(bypass_csp=True); o.goto(BASE+Q); o.evaluate("localStorage.clear()"); o.reload()
    LOGIN(o); o.wait_for_selector('text=What are we hosting today?',timeout=30000)
    o.click('.hostcard:has-text("Snakes")'); o.wait_for_selector('.board-room .hostpill'); code=o.inner_text('.board-room .pillcode').split()[-1]
    ctx=b.new_context(bypass_csp=True); p=ctx.new_page(); p.on('pageerror',lambda e: errs.append(str(e)))   # no microphone permission granted -> denied
    p.goto(BASE+Q); p.fill('#rc',code); p.click('button:has-text("Join ▶")'); p.wait_for_selector('.board-room'); p.fill('[aria-label="Your name"]','Asha'); p.click('.panel button:has-text("Join")')
    p.click('.dk.join'); p.wait_for_function("document.querySelector('.dock') && /listen/i.test(document.querySelector('.dock').innerText)", timeout=15000)
    ok(True, 'mic blocked -> joins voice as listen-only: '+p.inner_text('.dock').replace('\n',' ')[:90])
    p2=b.new_context(bypass_csp=True).new_page(); p2.goto(BASE+Q); p2.fill('#rc',code); p2.click('button:has-text("Join ▶")'); p2.wait_for_selector('.board-room'); p2.fill('[aria-label="Your name"]','Ravi'); p2.click('.panel button:has-text("Join")')
    o.wait_for_function("document.querySelectorAll('.gplayers li').length==2", timeout=20000); o.click('button:has-text("Start the game")')
    p.wait_for_selector('.turnpanel', timeout=15000); ok(True, 'the game starts and plays as normal')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
