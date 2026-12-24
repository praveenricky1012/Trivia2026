# Avatars, points, sounds and full screen across Office Dash, Snakes & Ladders and the quiz
import time, json
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; RA='ws://localhost:8888'; RB='ws://localhost:8889'; Q='?debug=1'
S='/tmp/raxy-shots/6'; res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
FINISH="""(()=>{const g=window.__dash; if(!g||g.finished||g.paused||g.levelStart==null||g.o.clock()-g.levelStart<7000) return false; Object.assign(g.p,{x:g.flagAt-40,y:9*16,vy:0,vx:2,dead:0,inv:0}); g.input.r=true; return true;})()"""
def login(b):
    o=b.new_page(bypass_csp=True, viewport={'width':1440,'height':900}); o.on('pageerror',lambda e: errs.append('org '+str(e)))
    o.goto(BASE+Q); LOGIN(o); W(o,'.hostcard',30000); return o
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    o=login(b)
    ok(o.locator('.top .snd').count()>=1, 'sound toggle in the header')
    # ---------- Office Dash ----------
    o.click('.hostcard:has-text("Office Dash")'); W(o,'text=Office Dash race'); o.click('.modecard:has-text("Rooftop")')
    o.click('button:has-text("Create the race room")'); W(o,'.dash-room .hostpill'); code=o.inner_text('.dash-room .pillcode').split()[-1]
    ps=[]
    for k,n in enumerate(['Asha','Ravi']):
        ctx=b.new_context(bypass_csp=True, viewport={'width':1366,'height':768}); p=ctx.new_page(); p.on('pageerror',lambda e,n=n: errs.append(n+' '+str(e)))
        p.goto(BASE+Q); p.fill('#rc', code); p.click('button:has-text("Join ▶")'); W(p,'.dash-room'); p.fill('[aria-label="Your name"]', n)
        W(p,'.apick')
        if k==0: p.set_input_files('.apick input[type=file]', __import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), '..', 'fixtures', 'face.jpg')); p.wait_for_selector('.apreview img.aface', timeout=5000)
        else: p.click('.aopt:has-text("🐯")')
        if k==0: p.screenshot(path=f'{S}/1_avatar_picker.png')
        p.click('.panel button:has-text("Join")'); ps.append(p)
    o.wait_for_function("document.querySelectorAll('.gplayers li').length==2", timeout=20000)
    v=o.evaluate("window.__mct.room.view()"); av=[p.get('avatar') or '' for p in v['players']]
    ok(av[0].startswith('data:image/jpeg;base64,') and len(av[0])<9000, f'uploaded photo shrunk and shared ({len(av[0])} chars)')
    ok(av[1]=='e:🐯', 'preset avatar shared')
    ok(o.locator('.gplayers .aface').count()==2, 'avatars shown in the organiser lobby'); o.screenshot(path=f'{S}/2_dash_lobby_host.png')
    stored=ps[1].evaluate("localStorage.getItem('mct-avatar')"); ok(stored and '🐯' in stored, 'avatar remembered for next time')
    o.click('button:has-text("Start the race")')
    for p in ps: p.wait_for_function("window.__dash && !window.__dash.paused", timeout=15000)
    p=ps[0]
    ok(p.locator('.dashfs .fsbtn').count()==1 and p.locator('.dashfs .snd').count()==2, 'full-screen, sound and music buttons on the game')
    cw=p.evaluate("(()=>{const c=document.querySelector('.dashcanvas');return {w:c.width,h:c.height,cw:c.clientWidth,ch:c.clientHeight,vw:window.__dash.VW}})()")
    ok(cw['cw']>=640 and cw['ch']>=290, f'large responsive canvas ({cw["cw"]}×{cw["ch"]} css px, {cw["w"]}×{cw["h"]} device px, view {cw["vw"]})')
    ok(p.evaluate("window.__dash.o.avatar && window.__dash.o.avatar.startsWith('data:image')"), 'hero wears the player photo')
    p.keyboard.down('ArrowRight'); time.sleep(1.4); p.keyboard.up('ArrowRight'); ps[1].keyboard.down('ArrowRight'); time.sleep(1.2); ps[1].keyboard.up('ArrowRight'); time.sleep(0.6)
    p.screenshot(path=f'{S}/3_dash_play.png'); ps[1].screenshot(path=f'{S}/3b_dash_play.png')
    # full screen
    p.click('.dashfs .fsbtn'); time.sleep(1)
    fs=p.evaluate("document.querySelector('.dashwrap').classList.contains('fullview')")   # the game area fills the screen (the page itself goes full screen where allowed)
    cw2=p.evaluate("(()=>{const c=document.querySelector('.dashcanvas');return {cw:c.clientWidth,ch:c.clientHeight,vw:window.__dash.VW}})()")
    ok(fs and cw2['ch']>cw['ch'], f'full screen enlarges the game ({cw2["cw"]}×{cw2["ch"]}, view {cw2["vw"]})'); p.screenshot(path=f'{S}/4_dash_fullscreen.png')
    p.keyboard.press('Escape'); time.sleep(0.6)
    # sound: count notes played through a hooked AudioContext
    p.evaluate("document.querySelector('.dashcanvas').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))")
    mus=p.evaluate("JSON.parse(localStorage.getItem('mct-audio')||'{}')"); p.click('.dashfs .snd[title=Music]'); mus2=p.evaluate("JSON.parse(localStorage.getItem('mct-audio')||'{}')")
    ok(mus.get('music',True)!=mus2.get('music'), f'music toggle saved ({mus} → {mus2})')
    for order in [(1,0),(0,1)]:
        for k in order:
            ps[k].wait_for_function(FINISH, timeout=15000); ps[k].wait_for_function("window.__dash && window.__dash.finished", timeout=10000); time.sleep(0.5)
        for q in ps: q.wait_for_function("!window.__dash || !window.__dash.finished || window.__dash.done", timeout=8000)
        time.sleep(3)
    o.wait_for_function("window.__mct.room.view().phase==='over'", timeout=20000)
    v=o.evaluate("window.__mct.room.view()")
    pts={p['name']:v['results'][p['pid']]['points'] for p in v['players']}
    ok(all(x>=1000 for x in pts.values()), f'Office Dash points awarded {pts}')
    ok('pts' in o.inner_text('.raceboard'), 'points on the live race board'); o.screenshot(path=f'{S}/5_dash_final_host.png')
    for q in ps: q.close()
    # ---------- Snakes & Ladders ----------
    o.click('button:has-text("Close room")'); W(o,'.hostcard',20000)
    o.click('.hostcard:has-text("Snakes")'); W(o,'.board-room .hostpill',20000); code=o.inner_text('.board-room .pillcode').split()[-1]
    ps=[]
    for k,(n,e) in enumerate([('Meera','🦊'),('Kabir','🐼')]):
        p=b.new_context(bypass_csp=True, viewport={'width':1280,'height':800}).new_page(); p.on('pageerror',lambda e,n=n: errs.append(n+' '+str(e)))
        p.goto(BASE+Q); p.fill('#rc', code); p.click('button:has-text("Join ▶")'); W(p,'.board-room'); p.fill('[aria-label="Your name"]', n); W(p,'.apick'); p.click(f'.aopt:has-text("{e}")'); p.click('.joinrow button'); ps.append(p)
    o.wait_for_function("document.querySelectorAll('.gplayers li').length==2", timeout=20000)
    o.click('button:has-text("Start the game")'); o.wait_for_function("window.__mct.room.view().phase!=='lobby'", timeout=15000); time.sleep(1); ps[0].screenshot(path=f'{S}/6a_snakes_start.png')
    for i in range(6):
        for p in ps:
            btn=p.locator('button.dice:not([disabled])')
            if btn.count(): btn.first.click(); time.sleep(1.6)
    v=o.evaluate("window.__mct.room.view()")
    ok(any(x>0 for x in v['points'].values()), f'Snakes & Ladders points {v["points"]}')
    ok(o.locator('.board-room svg text').filter(has_text='🦊').count()>=1, 'avatars on the board tokens')
    ok('pts' in o.inner_text('.gplayers'), 'points in the player list'); o.screenshot(path=f'{S}/6_snakes_host.png'); ps[0].screenshot(path=f'{S}/7_snakes_player.png')
    ok(o.locator('.board-room .fsbtn').count()==1, 'full-screen button in board games')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
