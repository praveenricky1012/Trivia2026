# Ludo and Snakes & Ladders: chat, ready check, removing the player whose turn it is, last player standing wins
import time, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; RA='ws://localhost:8888'; RB='ws://localhost:8889'; Q='?debug=1'
S='/tmp/raxy-shots/7'; res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    o=b.new_page(bypass_csp=True, viewport={'width':1300,'height':900}); o.on('pageerror',lambda e: errs.append('org '+str(e)))
    o.goto(BASE+Q); o.evaluate("localStorage.clear()"); o.reload()
    LOGIN(o); W(o,'text=What are we hosting today?',30000)
    for game,label in [('ludo','Ludo'),('snakes','Snakes')]:
        o.click(f'.hostcard:has-text("{label}")'); W(o,'.board-room .hostpill'); code=o.inner_text('.board-room .pillcode').split()[-1]
        ok(o.locator('.invite .qr svg').count()==1, f'{label}: QR invite for the organiser')
        ps=[]
        for n in ['Asha','Ravi','Meera']:
            p=b.new_context(bypass_csp=True, viewport={'width':430,'height':880}).new_page(); p.on('pageerror',lambda e,n=n: errs.append(n+' '+str(e)))
            p.goto(BASE+Q); p.fill('#rc', code); p.click('button:has-text("Join ▶")'); W(p,'.board-room'); p.fill('[aria-label="Your name"]',n); p.click('.panel button:has-text("Join")'); ps.append(p)
        o.wait_for_function("document.querySelectorAll('.gplayers li').length==3", timeout=20000)
        ps[1].click('.readybtn'); o.wait_for_function("document.querySelectorAll('.gplayers .readymark:not(.wait)').length==1", timeout=10000); ok(True, f'{label}: ready check')
        ps[0].click('.chatbtn'); ps[0].fill('[aria-label="Message"]','gl hf'); ps[0].click('.chatpanel button:has-text("Send")'); ps[0].click('.chatpanel [aria-label="Close chat"]')
        ps[2].wait_for_selector('.chatbtn .badge', timeout=10000); ok(True, f'{label}: chat reaches other players')
        o.click('button:has-text("Start the game")'); [p.wait_for_selector('.turnpanel', timeout=15000) for p in ps]
        v=o.evaluate("window.__mct.room.view()"); cur=v['players'][v['turn']]; ci=[p.evaluate("window.__mctp.pid") for p in ps].index(cur['pid'])
        o.click('button:has-text("Players (")'); o.click('.modal li:has-text("%s") button:has-text("Remove")' % cur['name']); o.click('.modal[aria-label="Remove %s?"] button:has-text("Remove")' % cur['name']); o.click('.modal [aria-label="Close"]')
        ps[ci].wait_for_selector('text=You were removed by the host', timeout=10000); ok(True, f'{label}: current-turn player {cur["name"]} removed, sees the removed screen')
        o.wait_for_function("window.__mct.room.view().players.length==2", timeout=10000)
        v=o.evaluate("window.__mct.room.view()"); nxt=v['players'][v['turn']]['name']
        ok(nxt!=cur['name'] and v['phase'] in ('roll','move'), f'{label}: turn moved on to {nxt}, game keeps going ({v["phase"]})')
        rest=[p for k,p in enumerate(ps) if k!=ci]
        live=[]
        for _ in range(50):   # the next player's dice goes live a moment after the turn moves on: wait for it, don't race it
            live=[p for p in rest if p.locator('.dice.live').count()]
            if live: break
            time.sleep(0.1)
        if live: live[0].click('.dice.live'); time.sleep(0.5)
        try: o.wait_for_function("window.__mct.room.view().rolls>=1", timeout=5000)
        except Exception: pass
        ok(o.evaluate("window.__mct.room.view().rolls")>=1, f'{label}: remaining players can still roll')
        ps[ci].reload(); W(ps[ci],'.board-room, .removed', 20000)
        if ps[ci].locator('[aria-label="Your name"]').count(): ps[ci].fill('[aria-label="Your name"]',cur['name']); ps[ci].click('.panel button:has-text("Join")')
        time.sleep(3); ok(ps[ci].locator('text=You were removed by the host').count()==1, f'{label}: still shows the removed screen after a reload')
        ok(o.evaluate("window.__mct.room.view().players.length")==2, f'{label}: removed player cannot rejoin')
        last=o.evaluate("window.__mct.room.view()")['players'][0]['name']
        o.click('button:has-text("Players (")'); o.click('.modal li:has-text("%s") button:has-text("Remove")' % last); o.click('.modal[aria-label="Remove %s?"] button:has-text("Remove")' % last)
        o.wait_for_function("window.__mct.room.view().phase=='over'", timeout=10000); v=o.evaluate("window.__mct.room.view()")
        if o.locator('.modal [aria-label="Close"]').count(): o.click('.modal [aria-label="Close"]')
        ok(v['winner']==v['players'][0]['pid'], f'{label}: last player standing wins ({v["players"][0]["name"]}, +{v["points"][v["winner"]]} pts)')
        o.screenshot(path=f'{S}/11_{game}_kick.png')
        for p in ps: p.context.close()
        o.click('button:has-text("Close room")'); W(o,'text=What are we hosting today?')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
