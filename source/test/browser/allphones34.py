# Every game on two phones with real touches: an iPhone held upright (no browser full-screen feature, like Safari and the
# installed iPhone app) and an Android phone held sideways. Controls must be on screen, not covered by the talk bar, and
# work by touch; full screen must work on both.
import time, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q=os.environ.get('Q') or '?debug=1'
S='/tmp/raxy-shots/34'; os.makedirs(S, exist_ok=True); res=[]; errs=[]
NOFS="Object.defineProperty(Document.prototype,'fullscreenEnabled',{get:()=>false});"
IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
COV="""(sel)=>[...document.querySelectorAll(sel)].filter(el=>el.offsetParent||getComputedStyle(el).position==='fixed').map(el=>{const r=el.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  if(cy<0||cy>innerHeight){el.scrollIntoView({block:'center'});} const q=el.getBoundingClientRect(),x=q.left+q.width/2,y=q.top+q.height/2,hit=document.elementFromPoint(x,y);
  return [(el.getAttribute('aria-label')||el.textContent).trim().slice(0,14), hit&&(el===hit||el.contains(hit))&&x>=0&&x<=innerWidth&&y>=0&&y<=innerHeight?'ok':'COVERED by '+(hit?(hit.className||hit.tagName):'offscreen')]})"""
CDP={}
def touch(p, kind, pts):
    if id(p) not in CDP: CDP[id(p)]=p.context.new_cdp_session(p)
    CDP[id(p)].send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'x':x,'y':y,'id':i} for i,(x,y) in enumerate(pts)]})
def mid(p, sel):
    r=p.locator(sel).first.bounding_box(); return r['x']+r['width']/2, r['y']+r['height']/2, r
def covered(p, sel, label):
    c=p.evaluate(COV, sel); bad=[x for x in c if x[1]!='ok']; ok(c and not bad, f'{label}: {len(c)} controls on screen and free {bad or ""}')
def fills(p, sel):
    return p.evaluate("(s)=>{const e=document.querySelector(s),r=e.getBoundingClientRect();return e.classList.contains('fullview')&&r.left===0&&r.top===0&&Math.abs(r.width-innerWidth)<2&&Math.abs(r.height-innerHeight)<2}", sel)
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'])
    def phone(kind):
        if kind=='iphone':
            ctx=b.new_context(bypass_csp=True, viewport={'width':390,'height':844}, has_touch=True, is_mobile=True, device_scale_factor=2, user_agent=IOS); ctx.add_init_script(NOFS)
        else:
            ctx=b.new_context(bypass_csp=True, viewport={'width':844,'height':390}, has_touch=True, is_mobile=True, device_scale_factor=2)
        p=ctx.new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    o=b.new_context(bypass_csp=True, viewport={'width':1300,'height':900}).new_page(); o.goto(BASE+Q); o.evaluate("localStorage.clear()"); o.reload()
    LOGIN(o); W(o,'.hostcard',30000)
    # ---- Trivia quiz
    o.click('.hostcard:has-text("Trivia Quiz")'); W(o,'text=Set up the game')
    for t in ['Emoji, Meme & Pop-Culture Decode','Office Survival & Workplace Scenarios','Brain Teasers, Logic & Lateral Thinking','Rapid Fire Lightning Round','Fact or Fiction: Work & Tech MythBusters','Double-or-Nothing Risk Round']: o.select_option(f'select[aria-label="Questions in {t}"]','0')
    o.select_option('select[aria-label="Questions in Funny Trivia & Weird Facts"]','1'); o.select_option('#rv','5')
    o.click('button:has-text("Open the lobby")'); W(o,'.pillcode'); room=o.inner_text('.pillcode').split()[-1]
    ip=phone('iphone'); an=phone('android')
    for p,n,t in [(ip,'Anjum Banu','A'),(an,'Bharat Kumar','B')]:
        p.goto(f'{BASE}{Q}#join-{room}'); W(p,'text=Who are you?'); p.locator(f'.nm:has-text("{n}")').tap(); p.locator(f'.tp.t{t}').tap(); p.locator('button:has-text("Join the game")').tap(); W(p,"text=You're in!")
    o.click('button:has-text("Start the game")')
    for p in (ip,an): p.wait_for_function("window.__mctp.view() && window.__mctp.view().phase==='question'", timeout=40000)
    time.sleep(1)
    for nm,p in [('iphone',ip),('android',an)]:
        covered(p,'.opt',f'Trivia {nm}'); p.locator('.opt').first.tap(); p.wait_for_selector('.locked', timeout=5000); ok(True, f'Trivia {nm}: answer by tapping'); p.screenshot(path=f'{S}/trivia_{nm}.png')
    o.click('button:has-text("End game")'); o.click('button:has-text("End now")'); o.click('button:has-text("Close room")'); ip.context.close(); an.context.close()
    # ---- Ludo and Snakes
    for g in ['Ludo','Snakes']:
        W(o,'.hostcard'); o.click(f'.hostcard:has-text("{g}")'); W(o,'.board-room .pillcode'); code=o.inner_text('.board-room .pillcode').split()[-1]
        ip=phone('iphone'); an=phone('android'); who={'Asha':ip,'Ravi':an}
        for n,p in who.items():
            p.goto(f'{BASE}{Q}#join-{code}'); W(p,'.board-room'); p.fill('[aria-label="Your name"]',n); p.locator('.panel button:has-text("Join")').first.tap()
        o.wait_for_function("window.__mct.room.view().players.length==2", timeout=15000); o.click('button:has-text("Start the game")')
        seen=set()
        for step in range(10):
            v=o.evaluate("window.__mct.room.view()")
            if v['phase']=='over': break
            p=who[v['current']['name']]; nm='iphone' if p is ip else 'android'
            try:
                if v['phase']=='roll':
                    p.wait_for_selector('.dice.live', timeout=5000)
                    if nm not in seen: covered(p,'.dice.live',f'{g} {nm} dice'); seen.add(nm)
                    p.locator('.dice.live').tap()
                else: p.wait_for_selector('.tok.movable', timeout=5000); p.locator('.tok.movable').first.tap()
            except Exception as e: pass
            time.sleep(0.9)
        rolls=o.evaluate("window.__mct.room.view().rolls"); ok(rolls>=4, f'{g}: both phones play by tapping ({rolls} rolls)')
        ip.locator('.fsbtn').first.tap(); time.sleep(.4); ok(fills(ip,'.board-room'), f'{g}: full screen works on the iPhone')
        ip.screenshot(path=f'{S}/{g}_iphone_full.png'); ip.locator('.fsbtn').first.tap(); time.sleep(.3)
        ok(not ip.evaluate("document.documentElement.classList.contains('fullview-on')"), f'{g}: and back again')
        an.screenshot(path=f'{S}/{g}_android.png'); ip.context.close(); an.context.close(); o.click('button:has-text("Close room")')
    # ---- Office Dash and Devil's Door (shared platform view)
    for g,start,hook,room_sel in [('Office Dash','Start the race','__dash','.dash-room'),("Devil",'Open the doors','__devil','.board-room')]:
        W(o,'.hostcard'); o.click(f'.hostcard:has-text("{g}")'); o.click('button:has-text("Create the race room")'); W(o,'.board-room .pillcode, .dash-room .pillcode'); code=o.inner_text('.pillcode').split()[-1]
        ip=phone('iphone'); an=phone('android')
        for n,p in [('Zoya',ip),('Kabir',an)]:
            p.goto(f'{BASE}{Q}#join-{code}'); W(p,'.panel'); p.fill('[aria-label="Your name"]',n); p.locator('.panel button:has-text("Join")').first.tap()
        o.wait_for_function("window.__mct.room.view().players.length==2", timeout=15000); o.click(f'button:has-text("{start}")')
        for p in (ip,an): p.wait_for_selector('.pad .padj', timeout=15000)
        time.sleep(4.5)
        for nm,p in [('iphone',ip),('android',an)]:
            ok(fills(p,'.dashwrap'), f'{g} {nm}: the race fills the screen by itself')
            covered(p,'.pad button, .dashfs .b, .dock .dk',f'{g} {nm}')
            P = "(window.__dash.sim ? window.__dash.sim.p : window.__dash.p)"   # Devil's Door keeps its hero in .sim
            x0=p.evaluate(P+'.x'); p.evaluate("P=>{window.__mx=0;clearInterval(window.__mxt);window.__mxt=setInterval(()=>{window.__mx=Math.max(window.__mx,eval(P).x)},20)}", P)
            x,y,_=mid(p,'.pad button[aria-label="Run right"]'); touch(p,'touchStart',[(x,y)]); time.sleep(1.2)
            jx,jy,_=mid(p,'.pad .padj'); touch(p,'touchStart',[(x,y),(jx,jy)]); time.sleep(.15); touch(p,'touchEnd',[]); x1=p.evaluate('window.__mx')
            ok(x1>x0+20, f'{g} {nm}: holding ▶ runs and JUMP works with a second finger (x {int(x0)} → {int(x1)})')
        ip.screenshot(path=f'{S}/{g[:6]}_iphone_full.png'); an.screenshot(path=f'{S}/{g[:6]}_android.png')
        ip.locator('.fsbtn').first.tap(); time.sleep(.4); ok(not fills(ip,'.dashwrap') and ip.locator('button:has-text("Leave")').count()>0, f'{g}: Exit full screen shows the page on the iPhone')
        ip.locator('.fsbtn').first.tap(); time.sleep(.4); ok(fills(ip,'.dashwrap'), f'{g}: the full screen button puts it back'); ip.context.close(); an.context.close()
        o.click('button:has-text("Close room")')
    # ---- Tank Fire
    W(o,'.hostcard'); o.click('.hostcard:has-text("Tank Fire")'); W(o,'text=Tank Fire battle'); o.click('button:has-text("Create the battle room")'); W(o,'.tank-room .pillcode')
    code=o.inner_text('.tank-room .pillcode').split()[-1]; ip=phone('iphone'); an=phone('android')
    for k,(n,p) in enumerate([('Meera',ip),('Ravi',an)]):
        p.goto(f'{BASE}{Q}#join-{code}'); W(p,'.tank-room'); p.fill('[aria-label="Your name"]',n); p.locator('.tteam').nth(k).locator('button:has-text("Join")').tap()
    o.wait_for_function("window.__mct.room.view().players.length==2", timeout=15000); o.click('button:has-text("Start the battle")')
    for p in (ip,an): p.wait_for_function("window.__tank && window.__mctp.view().phase==='battle'", timeout=20000)
    time.sleep(1)
    for nm,p in [('iphone',ip),('android',an)]:
        ok(fills(p,'.tankwrap'), f'Tank Fire {nm}: battle fills the screen by itself')
        covered(p,'.tankpad .stick, .tankbtns .tb, .dashfs .b, .dock .dk',f'Tank Fire {nm}')
        sx,sy,r=mid(p,'.stick:not(.aim)'); fx,fy,_=mid(p,'.tankbtns .fire')
        touch(p,'touchStart',[(sx,sy)]); touch(p,'touchMove',[(sx+r['width']*0.45,sy)]); touch(p,'touchStart',[(sx+r['width']*0.45,sy),(fx,fy)]); time.sleep(.15)
        st=p.evaluate("[window.__tank.input.mx, window.__tank.input.fire]"); touch(p,'touchEnd',[]); time.sleep(.1)
        ok(st[0]>0.5 and st[1], f'Tank Fire {nm}: MOVE stick drives ({st[0]:.2f}) while FIRE is held with a second finger')
        p.screenshot(path=f'{S}/tank_{nm}.png')
    o.click('button:has-text("End battle")') if o.locator('button:has-text("End battle")').count() else None
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
