import time, os, json, sys
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q='?debug=1'
S='/tmp/raxy-shots/33'; os.makedirs(S, exist_ok=True)
NOFS="Object.defineProperty(Document.prototype,'fullscreenEnabled',{get:()=>false});"
IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
COVER="""[...document.querySelectorAll('.turbopad .steer, .turbobtns .tb, .dashfs .b, .dock .dk')].filter(el=>el.offsetParent).map(el=>{const r=el.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,hit=document.elementFromPoint(cx,cy);const inside=r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;return [(el.getAttribute('aria-label')||el.textContent).trim().slice(0,12),(hit&&(el===hit||el.contains(hit)))&&inside?'ok':'BAD '+(hit?hit.className:'offscreen')]})"""
CDP={}
def touch(p, kind, pts):
    if id(p) not in CDP: CDP[id(p)]=p.context.new_cdp_session(p)
    CDP[id(p)].send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'x':x,'y':y,'id':i} for i,(x,y) in enumerate(pts)]})
def center(p, sel):
    r=p.locator(sel).bounding_box(); return (r['x']+r['width']/2, r['y']+r['height']/2), r
fails=[]
def ok(c,m): print(('PASS ' if c else 'FAIL ')+m, flush=True); (None if c else fails.append(m))
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding'])
    o=b.new_context(bypass_csp=True, viewport={'width':1300,'height':900}).new_page(); o.goto(BASE+Q); o.evaluate("localStorage.clear()"); o.reload()
    LOGIN(o); o.wait_for_selector('.hostcard',timeout=30000)
    o.click('.hostcard:has-text("Turbo Drift")'); o.wait_for_selector('text=Turbo Drift race'); o.click('button:has-text("Create the race room")'); o.wait_for_selector('.turbo-room .pillcode')
    code=o.inner_text('.turbo-room .pillcode').split()[-1]
    devs=[('iphone-upright',390,844,IOS,True),('iphone-sideways',844,390,IOS,True),('android-upright',412,915,None,False)]
    ps=[]
    for k,(nm,w,h,ua,nofs) in enumerate(devs):
        kw=dict(bypass_csp=True, viewport={'width':w,'height':h}, has_touch=True, is_mobile=True, device_scale_factor=3)
        if ua: kw['user_agent']=ua
        ctx=b.new_context(**kw)
        if nofs: ctx.add_init_script(NOFS)
        p=ctx.new_page(); p.goto(f'{BASE}{Q}#join-{code}'); p.wait_for_selector('.turbo-room')
        p.locator('.carcard').nth(1).tap(); time.sleep(.2)
        ok(p.locator('.carcard').nth(1).get_attribute('aria-pressed')=='true', f'{nm}: tapping a car card selects it')
        p.fill('[aria-label="Your name"]',nm[:8]); p.screenshot(path=f'{S}/{nm}_lobby.png')
        p.locator('.tteam').nth(k%2).locator('button:has-text("Join")').tap(); ps.append((nm,p)); time.sleep(.5)
    o.wait_for_function("window.__mct.room.view().players.length==3", timeout=15000)
    v=o.evaluate("window.__mct.room.view().players.map(p=>p.cls)"); ok(all(c=='drift' for c in v), 'all three joined with the car they tapped')
    o.click('button:has-text("Start the race")')
    for nm,p in ps: p.wait_for_function("window.__turbo && window.__mctp.view().phase==='racing'", timeout=20000)
    time.sleep(1.2)
    for nm,p in ps:
        fv=p.evaluate("(()=>{const w=document.querySelector('.turbowrap'),r=w.getBoundingClientRect(),c=document.querySelector('.turbocanvas').getBoundingClientRect();return {full:w.classList.contains('fullview'),r:[r.left,r.top,r.width,r.height],c:[Math.round(c.width),Math.round(c.height)],vw:innerWidth,vh:innerHeight,scroll:document.scrollingElement.scrollHeight<=innerHeight+2}})()")
        ok(fv['full'] and fv['r'][0]==0 and fv['r'][1]==0 and abs(fv['r'][2]-fv['vw'])<2 and abs(fv['r'][3]-fv['vh'])<2, f"{nm}: race fills the whole screen by itself (track {fv['c'][0]}x{fv['c'][1]})")
        cov=p.evaluate(COVER); bad=[c for c in cov if c[1]!='ok']; ok(not bad, f"{nm}: every control and the voice/chat buttons are on screen and not covered {bad or ''}")
        # steering by sliding a finger
        (sx,sy),r=center(p,'.turbopad .steer')
        touch(p,'touchStart',[(sx,sy)]); touch(p,'touchMove',[(sx+r['width']*0.45,sy)]); time.sleep(.1)
        st=p.evaluate("window.__turbo.input.steer"); touch(p,'touchMove',[(sx-r['width']*0.45,sy)]); time.sleep(.1); st2=p.evaluate("window.__turbo.input.steer")
        # second finger holds DRIFT while steering
        (dx,dy),_=center(p,'.turbobtns .drift'); touch(p,'touchStart',[(sx-r['width']*0.45,sy),(dx,dy)]); time.sleep(.1)
        dr=p.evaluate("window.__turbo.input.drift"); touch(p,'touchEnd',[]); time.sleep(.1)
        after=p.evaluate("[window.__turbo.input.steer, window.__turbo.input.drift]")
        ok(st>0.5 and st2<-0.5 and dr and after==[0,False], f"{nm}: slide steers right ({st:.2f}) and left ({st2:.2f}); DRIFT holds with a second finger ({dr}); letting go releases both {after}")
        (bx,by),_=center(p,'.turbobtns .brake'); touch(p,'touchStart',[(bx,by)]); time.sleep(.1); br=p.evaluate("window.__turbo.input.brk"); touch(p,'touchEnd',[]); time.sleep(.05)
        ok(br and not p.evaluate("window.__turbo.input.brk"), f'{nm}: BRAKE works while held')
        p.screenshot(path=f'{S}/{nm}_race.png')
    # Android: the first touch turned on true full screen; Exit leaves it
    nm,p=ps[2]
    ok(p.evaluate("!!document.fullscreenElement"), 'android: first touch switches to true full screen (browser bars hidden)')
    p.locator('.dashfs .fsbtn').tap(); time.sleep(.6)
    ok(not p.evaluate("!!document.fullscreenElement") and not p.evaluate("document.querySelector('.turbowrap').classList.contains('fullview')"), 'android: Exit full screen goes back to the normal page')
    p.locator('.dashfs .fsbtn').tap(); time.sleep(.6)
    ok(p.evaluate("document.querySelector('.turbowrap').classList.contains('fullview')"), 'android: Full screen button puts it back')
    # iPhone: Exit and back again with the fallback
    nm,p=ps[0]; p.locator('.dashfs .fsbtn').tap(); time.sleep(.4)
    ok(not p.evaluate("document.querySelector('.turbowrap').classList.contains('fullview')") and p.locator('button:has-text("Leave")').is_visible(), 'iphone: Exit full screen shows the page again with Leave and Spectate')
    p.locator('.dashfs .fsbtn').tap(); time.sleep(.4)
    ok(p.evaluate("document.querySelector('.turbowrap').classList.contains('fullview')"), 'iphone: Full screen button works without the browser full-screen feature')
    # race end: page unlocks
    o.click('button:has-text("End race")'); 
    for nm,p in ps: p.wait_for_selector('.tankpodium', timeout=15000)
    time.sleep(.5)
    ok(all(not p.evaluate("document.documentElement.classList.contains('fullview-on')") for _,p in ps), 'after the race every phone scrolls normally again')
    ps[0][1].screenshot(path=f'{S}/result.png')
    b.close()
print('FAILS:', fails or 'none')
