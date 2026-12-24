# Security in the browser: the page runs under a strict content security policy (sent as a header), outside and
# inline scripts are blocked, and a player can't end a game with a blank or fake "closed" message: only the
# organiser's connection can.
import time, json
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
    def page(csp=True): p=b.new_context(bypass_csp=not csp, viewport={'width':1100,'height':800}).new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    o=page(False); o.goto(BASE+Q); LOGIN(o); W(o,'.hostcard',30000)
    o.click('.hostcard:has-text("Snakes")'); W(o,'.board-room .pillcode'); code=o.inner_text('.board-room .pillcode').split()[-1]
    pl=page(); pl.goto(f'{BASE}{Q}#join-{code}'); W(pl,'.board-room'); pl.fill('[aria-label="Your name"]','Asha'); pl.click('.panel button:has-text("Join")')
    o.wait_for_function("window.__mct.room.view().players.length==1", timeout=15000)
    hdr=pl.evaluate("fetch('/').then(r=>r.headers.get('content-security-policy'))")
    ok(bool(hdr) and "script-src 'self'" in hdr and 'unsafe' not in hdr.split('script-src')[1].split(';')[0], 'the page runs under a strict content security policy header')
    inline=pl.evaluate("new Promise(r=>{window.__inl=0;const s=document.createElement('script');s.textContent='window.__inl=1';document.head.appendChild(s);setTimeout(()=>r(window.__inl),300)})")
    ok(inline==0, 'an injected inline script does not run')
    blocked=pl.evaluate("new Promise(r=>{const s=document.createElement('script');s.src='https://example.com/evil.js';s.onerror=()=>r(true);s.onload=()=>r(false);document.head.appendChild(s);setTimeout(()=>r(true),3000)})")
    ok(blocked, 'a script from an outside site is blocked')
    # an attacker on the relay: a blank retained message, then a forged "closed" notice with no / a wrong signature
    atk=page(False); atk.goto(f'{BASE}{Q}'); time.sleep(1)
    # use the app's own connection by opening the room as a viewer, then publishing on it
    atk.goto(f'{BASE}{Q}#watch-{code}'); W(atk,'.board-room')
    gid=pl.evaluate("window.__mctp.script.gid")
    atk.evaluate("window.__mctp.net.pub('g', null, true)")
    atk.evaluate(f"window.__mctp.net.pub('g', {{ id: 'x1', body: JSON.stringify({{ room: '{code}', gid: '{gid}', closed: true, at: Date.now() }}), sig: 'AAAA' }}, true)")
    time.sleep(2.5)
    ok(not pl.evaluate("window.__mctp.closed") and pl.locator('text=closed this game').count()==0, 'a blank or forged "room closed" message from a stranger is ignored')
    o.evaluate("window.__mct.room.publishScript(window.__mct.room.script)") if False else None
    o.click('button:has-text("Close room")'); time.sleep(2.5)
    ok(pl.evaluate("window.__mctp.closed")==True, "the organiser's close still ends the game for players")
    b.close()
print('page errors:', [e for e in errs if 'evil' not in e] or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
