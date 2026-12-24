import json, time, os
from playwright.sync_api import sync_playwright
SRV='http://localhost:8787'; BASE=f'http://localhost:8787/?debug=1'
NAMES=['Anjum Banu','Bharat Kumar','Indira Chivukula','Saptarshi Roy']; TEAMS=['A','A','B','B']
res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    hctx=b.new_context(bypass_csp=True, viewport={'width':1360,'height':940}); host=hctx.new_page(); host.on('pageerror',lambda e: errs.append('host '+str(e)))
    host.goto(BASE); host.evaluate("localStorage.clear()"); host.reload()
    LOGIN(host); W(host,'.hostcard',30000); host.click('.hostcard:has-text("Trivia Quiz")'); W(host,'text=Set up the game')
    for t in ['Emoji, Meme & Pop-Culture Decode','Office Survival & Workplace Scenarios','Brain Teasers, Logic & Lateral Thinking','Rapid Fire Lightning Round','Fact or Fiction: Work & Tech MythBusters']: host.select_option(f'select[aria-label="Questions in {t}"]','0')
    host.select_option('select[aria-label="Questions in Funny Trivia & Weird Facts"]','4'); host.select_option('select[aria-label="Questions in Double-or-Nothing Risk Round"]','1'); host.select_option('#rv','5')
    host.click('button:has-text("Open the lobby")'); W(host,'.pillcode'); room=host.inner_text('.pillcode').split()[-1]
    ok(host.evaluate('window.__mct.room.net.server===true'), 'organiser is connected through the backend')
    KEY=host.evaluate('window.__mct.room.script.key'); ok(len(KEY)==5, 'organiser keeps the answers locally')
    players=[]
    for k,n in enumerate(NAMES):
        p=b.new_context(bypass_csp=True, viewport={'width':390,'height':844}, is_mobile=True).new_page(); p.on('pageerror',lambda e,k=k: errs.append(f'p{k} '+str(e)))
        p.goto(BASE+f'#join-{room}'); W(p,'text=Who are you?'); p.click(f'.nm:has-text("{n}")'); p.click(f'.tp.t{TEAMS[k]}'); p.click('button:has-text("Join the game")'); W(p,"text=You're in!"); players.append(p)
    ok(players[0].evaluate('Object.keys(window.__mctp.script.key||{}).length')==0, 'phones hold NO answers before the game (answers stay on the server)')
    host.wait_for_function("Object.keys(window.__mct.room.view().players).length===4", timeout=15000)
    host.click('button:has-text("Start the game")')
    def play(i, right):
        for k,p in enumerate(players):
            p.wait_for_function(f"window.__mctp.view() && window.__mctp.view().phase==='question' && window.__mctp.view().q.i=={i}", timeout=40000)
            q=p.evaluate('window.__mctp.view().q')
            if i==0 and k==0: ok(not p.evaluate(f'!!(window.__mctp.script.key||{{}})["{q["qid"]}"]'), 'during a question the phone does not have its answer')
            idx=KEY[q['qid']]['index']
            if q['risk'] and k==0: p.click('.riskbtn')
            p.click(f'.opt >> nth={idx if right[k] else (idx+1)%len(q["options"])}')
    play(0,[1,1,0,1]); players[0].wait_for_function("!!window.__mctp.view().reveal", timeout=20000)
    ok(players[0].evaluate('window.__mctp.view().segEnd - window.__mctp.now()')>2500, 'server ended the question early when everyone answered, then revealed the answer')
    hctx.close(); t0=time.time(); ok(True,'organiser closed their tab')
    for i in range(1,5):
        play(i,[1,0,1,1])
        players[3].wait_for_function(f"window.__mctp.view().q && window.__mctp.view().q.i=={i} && !!window.__mctp.view().reveal", timeout=40000)
    for p in players: p.wait_for_function("window.__mctp.view().phase==='final'", timeout=40000)
    ok(True, f'final results reached on all phones with the organiser gone ({int(time.time()-t0)}s)')
    sc=[json.dumps(p.evaluate('window.__mctp.view().scores'),sort_keys=True) for p in players]; ok(len(set(sc))==1, 'identical scores everywhere: '+sc[0])
    # a brand-new device joining after the end sees the same result (server kept the game)
    late=b.new_context(bypass_csp=True).new_page(); late.goto(BASE+f'#join-{room}'); late.wait_for_function("window.__mctp && window.__mctp.view() && window.__mctp.view().phase==='final'", timeout=20000)
    ok(json.dumps(late.evaluate('window.__mctp.view().scores'),sort_keys=True)==sc[0], 'a device opening the room afterwards gets the same final scores from the server')
    # board game through the server: organiser hosts, players join by code
    o=b.new_context(bypass_csp=True).new_page(); o.goto(BASE); LOGIN(o); o.wait_for_selector('.hostcard', timeout=30000)
    o.click('.hostcard:has-text("Snakes")'); o.wait_for_selector('.board-room .hostpill', timeout=20000); code=o.inner_text('.board-room .pillcode').split()[-1]
    g=[]
    for k in range(2):
        p=b.new_context(bypass_csp=True).new_page(); p.goto(BASE); p.fill('#rc', code); p.click('button:has-text("Join ▶")'); p.wait_for_selector('.board-room', timeout=20000); p.fill('[aria-label="Your name"]', f'Gamer {k+1}'); p.click('.panel button:has-text("Join")'); g.append(p)
    o.wait_for_function("document.querySelectorAll('.gplayers li').length==2", timeout=20000); o.click('button:has-text("Start the game")')
    for _ in range(6):
        for p in g:
            p.wait_for_timeout(200)
            if p.locator('.dice.live').count(): p.click('.dice.live'); time.sleep(0.3)
    ok(g[0].inner_text('.gplayers').replace(' (you)','')==g[1].inner_text('.gplayers').replace(' (you)','') and g[0].locator('.turnpanel').count()==1, 'Snakes & Ladders hosted by the organiser runs through the server')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
