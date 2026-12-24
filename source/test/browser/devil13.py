# Devil's Door: organiser hosts, two players race, levels clear, deaths/points recorded, kick mid-race
import time, json
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q='?debug=1'; S='/tmp/raxy-shots/7'
import os; os.makedirs(S, exist_ok=True)
res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
WIN="""(()=>{const g=window.__devil; if(!g||g.paused||g.sim.won||g.sim.st.dead||g.levelStart==null||g.o.clock()-g.levelStart<2000) return false; const d=g.sim.door(); Object.assign(g.sim.p,{x:d.x,y:d.y+8,vx:0,vy:0}); return true;})()"""
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    o=b.new_page(bypass_csp=True, viewport={'width':1440,'height':900}); o.on('pageerror',lambda e: errs.append('org '+str(e)))
    o.goto(BASE+Q); LOGIN(o); W(o,'.hostcard',30000)
    ok(o.locator('.hostcard:has-text("Devil")').count()==1, "Devil's Door card on the organiser dashboard")
    o.click('.hostcard:has-text("Devil")'); W(o,'text=race'); o.click('.modecard:has-text("Levels 1 to 5")')
    o.screenshot(path=f'{S}/1_setup.png')
    o.click('button:has-text("Create the race room")'); W(o,'.dash-room .hostpill'); code=o.inner_text('.dash-room .pillcode').split()[-1]
    ok(o.locator('.invite .qr svg').count()==1, 'QR invite in the lobby')
    ps=[]
    for n,e in [('Asha','🦊'),('Ravi','🐯')]:
        p=b.new_context(bypass_csp=True, viewport={'width':1366,'height':768}).new_page(); p.on('pageerror',lambda x,n=n: errs.append(n+' '+str(x)))
        p.goto(BASE+Q); p.fill('#rc', code); p.click('button:has-text("Join ▶")'); W(p,'.dash-room'); p.fill('[aria-label="Your name"]', n); W(p,'.apick'); p.click(f'.aopt:has-text("{e}")'); p.click('.panel button:has-text("Join")'); ps.append(p)
    o.wait_for_function("document.querySelectorAll('.gplayers li').length==2", timeout=20000)
    ps[0].click('.readybtn'); o.wait_for_function("document.querySelectorAll('.gplayers .readymark:not(.wait)').length==1", timeout=10000); ok(True, 'ready check shows on the organiser screen')
    o.screenshot(path=f'{S}/2_lobby.png')
    o.click('button:has-text("Open the doors")')
    for p in ps: p.wait_for_function("window.__devil && !window.__devil.paused", timeout=15000)
    time.sleep(0.5); ps[0].screenshot(path=f'{S}/3_level1.png')
    # die once on purpose on level 1 (walk into the quick-collapse pit), then finish
    ps[0].keyboard.down('ArrowRight'); time.sleep(4.5); ps[0].keyboard.up('ArrowRight')
    deaths=ps[0].evaluate("window.__devil.sim.deaths"); ok(deaths>=1, f'falling into the trap kills and respawns instantly (deaths {deaths})')
    for lv in range(3):
        ps[0].wait_for_function(WIN, timeout=15000); ps[0].wait_for_function(f"!window.__devil || window.__devil.idx=={lv+1} || window.__devil.done", timeout=8000)
        if lv==1: time.sleep(0.6); ps[0].screenshot(path=f'{S}/4_level3.png')
    v=o.evaluate("window.__mct.room.view()"); r=v['results']
    asha=[p for p in v['players'] if p['name']=='Asha'][0]['pid']; ravi=[p for p in v['players'] if p['name']=='Ravi'][0]['pid']
    ok(len(r[asha]['done'])==3 and r[asha]['done'][0]['deaths']>=1, f"levels and deaths recorded {[(d['level'],d['deaths'],d['pts']) for d in r[asha]['done']]}")
    o.screenshot(path=f'{S}/5_host_board.png')
    # kick Ravi mid-race
    o.click('button:has-text("Players (")'); o.click('.modal li:has-text("Ravi") button:has-text("Remove")'); o.click('.modal[aria-label="Remove Ravi?"] button:has-text("Remove")')
    ps[1].wait_for_selector('text=You were removed by the host', timeout=10000); ok(True, 'kicked racer sees the removed screen')
    v=o.evaluate("window.__mct.room.view()"); ok(all(p['pid']!=ravi for p in v['players']) and v['phase']=='racing', 'race goes on without the kicked player')
    ps[1].reload(); time.sleep(1.5)
    if ps[1].locator('#rc').count(): ps[1].fill('#rc', code); ps[1].click('button:has-text("Join ▶")')
    time.sleep(3)
    ok(ps[1].locator('text=You were removed by the host').count()==1, 'kicked player cannot rejoin')
    for lv in range(3,5):
        ps[0].wait_for_function(WIN, timeout=15000); time.sleep(0.4); ps[0].wait_for_function(f"!window.__devil || window.__devil.idx=={lv+1} || window.__devil.done", timeout=8000)
    o.wait_for_function("window.__mct.room.view().phase==='over'", timeout=20000)
    v=o.evaluate("window.__mct.room.view()"); ok(v['winner']==asha, 'race ends when the remaining racer finishes; winner set')
    o.screenshot(path=f'{S}/6_over.png')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
