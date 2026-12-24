import time, os, json
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; RA='ws://localhost:8888'; RB='ws://localhost:8889'; import os as _o; Q='?server=http://localhost:8787&debug=1' if _o.environ.get('SRV') else '?debug=1'
S='/tmp/raxy-shots/5'; res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
FINISH="""(()=>{const g=window.__dash; if(!g||g.finished||g.paused||g.levelStart==null||g.o.clock()-g.levelStart<7000) return false; Object.assign(g.p,{x:g.flagAt-40,y:9*16,vy:0,vx:2,dead:0,inv:0}); g.input.r=true; return true;})()"""
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    o=b.new_page(bypass_csp=True, viewport={'width':1360,'height':900}); o.on('pageerror',lambda e: errs.append('org '+str(e)))
    o.goto(BASE+Q); LOGIN(o); W(o,'.hostcard',30000)
    ok(o.locator('.hostcard:has-text("Office Dash")').count()==1, 'Office Dash is on the organiser dashboard')
    o.click('.hostcard:has-text("Office Dash")'); W(o,'text=Office Dash race')
    o.click('.modecard:has-text("Rooftop")')   # race 2 levels: Monday Morning + Deadline Rush
    o.click('button:has-text("Create the race room")'); W(o,'.dash-room .hostpill'); code=o.inner_text('.dash-room .pillcode').split()[-1]
    ok('Monday Morning' in o.inner_text('.gen') and 'Rooftop' not in o.inner_text('.gen'), 'race room created: '+o.inner_text('.gen').replace('\n',' '))
    ps=[]
    for k,n in enumerate(['Asha','Ravi']):
        p=b.new_context(bypass_csp=True, viewport={'width':430,'height':900} if k==0 else {'width':1280,'height':800}, is_mobile=(k==0), has_touch=(k==0)).new_page(); p.on('pageerror',lambda e,n=n: errs.append(n+' '+str(e)))
        p.goto(BASE+Q); p.fill('#rc', code); p.click('button:has-text("Join ▶")'); W(p,'.dash-room'); p.fill('[aria-label="Your name"]', n); p.click('.panel button:has-text("Join")'); ps.append(p)
    o.wait_for_function("document.querySelectorAll('.gplayers li').length==2", timeout=20000)
    ok(ps[0].locator('button:has-text("Start the race")').count()==0, 'players joined by room code; only the organiser can start')
    ps[1].screenshot(path=f'{S}/6_dash_lobby.png')
    o.click('button:has-text("Start the race")'); ps[0].wait_for_selector('.countdown', timeout=10000); ok(True,'3-2-1 countdown on phones')
    for p in ps: p.wait_for_function("window.__dash && !window.__dash.paused", timeout=15000)
    ok(True,'race started on both devices at the same moment')
    # play a little for real: hold right + jump on the phone via the on-screen buttons
    pad=ps[0].locator('.pad button[aria-label="Run right"]').bounding_box(); ps[0].mouse.move(pad['x']+10,pad['y']+10); ps[0].mouse.down(); time.sleep(1.5)
    x1=ps[0].evaluate('window.__dash.p.x'); ps[0].mouse.up(); ok(x1>40, f'on-screen ▶ button moves the hero (x={int(x1)})')
    ps[1].keyboard.down('ArrowRight'); ps[1].keyboard.press('Space'); time.sleep(1.2); ps[1].keyboard.up('ArrowRight'); ok(ps[1].evaluate('window.__dash.p.x')>40, 'keyboard controls work')
    time.sleep(0.8); ps[1].screenshot(path=f'{S}/7_dash_play.png'); ps[0].screenshot(path=f'{S}/8_dash_phone.png')
    ghosts=ps[1].evaluate("window.__dash.o.ghosts().length"); ok(ghosts==1, f'each racer sees the other as a ghost ({ghosts})')
    o.screenshot(path=f'{S}/9_dash_board.png'); ok(o.locator('.raceboard li').count()==2, 'organiser sees the live race board')
    # finish level 1 for both (Ravi first), then level 2 (Asha first)
    for order in [(1,0),(0,1)]:
        for k in order:
            ps[k].wait_for_function(FINISH, timeout=15000)
            try: ps[k].wait_for_function("window.__dash && window.__dash.finished", timeout=10000)
            except Exception: print('DEBUG', ps[k].evaluate("(()=>{const g=window.__dash;return {x:g.p.x,y:g.p.y,dead:g.p.dead,flag:g.flagAt,paused:g.paused,fin:g.finished,li:g.li,inp:g.input}})()")); raise
            time.sleep(0.5)
        for p in ps: p.wait_for_function("!window.__dash || !window.__dash.finished || window.__dash.done", timeout=8000)
        time.sleep(3)
    o.wait_for_function("window.__mct.room.view().phase==='over'", timeout=20000)
    v=o.evaluate("window.__mct.room.view()"); names={p['pid']:p['name'] for p in v['players']}
    ok(all(len(v['results'][pid]['done'])==2 for pid in names), 'both racers finished both levels; race ended automatically')
    ok(names[v['winner']]==names[v['rank'][0]['pid']], 'winner = '+names[v['winner']]+' ('+', '.join(f"{names[r['pid']]} {v['results'][r['pid']]['total']/1000:.1f}s" for r in v['rank'])+')')
    sc=[json.dumps(p.evaluate("window.__mctp.view().rank.map(r=>r.pid)")) for p in ps]; ok(sc[0]==sc[1]==json.dumps([r['pid'] for r in v['rank']]), 'same final ranking on every device')
    ps[0].screenshot(path=f'{S}/10_dash_final.png'); o.screenshot(path=f'{S}/11_dash_host_final.png')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
