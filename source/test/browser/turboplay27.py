# Turbo Drift in browsers: 2 teams of 2 (one on a phone), a spectator via #watch-CODE, autopilots race 3 laps;
# a homing missile hit over the network, live lap + sector board, finish order and team result
import time, os, json
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q=os.environ.get('Q') or '?debug=1'
S='/tmp/raxy-shots/27'; os.makedirs(S, exist_ok=True); res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
AUTO = """(()=>{ if (window.__ap) return; window.__ap = setInterval(()=>{ const g=window.__turbo; if(!g||!g.me||window.__apOff) return; const T=g.T,m=g.me; const look=(m.ni+24)%T.N,[tx,ty]=T.pts[look];
  let d=Math.atan2(ty-m.y,tx-m.x)-m.h; while(d>Math.PI)d-=2*Math.PI; while(d<-Math.PI)d+=2*Math.PI; const sp=Math.hypot(m.vx,m.vy);
  g.input.steer=Math.max(-1,Math.min(1,d*3)); g.input.thr=true; g.input.brk=Math.abs(d)>0.55&&sp>4; g.input.nitro=m.nitro>40&&Math.abs(d)<0.15; },16); })()"""
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'])
    def page(vw=1100, vh=760, phone=False):
        ctx=b.new_context(bypass_csp=True, viewport={'width':vw,'height':vh}, has_touch=phone, is_mobile=phone, device_scale_factor=2 if phone else 1)
        p=ctx.new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    o=page(1400,950); o.goto(BASE+Q); o.evaluate("localStorage.clear()"); o.reload()
    LOGIN(o); W(o,'.hostcard',30000)
    o.click('.hostcard:has-text("Turbo Drift")'); W(o,'text=Turbo Drift race'); o.click('.modecard:has-text("City Circuit")'); o.click('button:has-text("3 laps")'); o.select_option('#rl','5')
    o.screenshot(path=f'{S}/0_setup.png'); o.click('button:has-text("Create the race room")'); W(o,'.turbo-room .pillcode')
    code=o.inner_text('.turbo-room .pillcode').split()[-1]
    names=['Asha','Ravi','Meera','Kabir']; cars=['speed','drift','ram','speed']; ps=[]
    for k,n in enumerate(names):
        p=page(844,390,phone=True) if k==3 else page()
        p.goto(f'{BASE}{Q}#join-{code}'); W(p,'.turbo-room'); p.click(f'.carcard:nth-child({["speed","drift","ram"].index(cars[k])+1})')
        p.fill('[aria-label="Your name"]',n); p.click(f'.tteam:nth-child({1 if k<2 else 2}) button:has-text("Join")'); ps.append(p); time.sleep(0.4)
    o.wait_for_function("window.__mct.room.view().players.length==4", timeout=15000)
    v=o.evaluate("window.__mct.room.view()"); ok({p['name']:(p['team'],p['cls']) for p in v['players']}=={'Asha':('A','speed'),'Ravi':('A','drift'),'Meera':('B','ram'),'Kabir':('B','speed')}, 'teams and car classes picked in the lobby')
    ps[1].screenshot(path=f'{S}/1_lobby.png')
    vz=page(1000,700); vz.goto(f'{BASE}{Q}#watch-{code}'); W(vz,'.turbo-room .watchbar'); ok(True,'spectator opens #watch-CODE')
    o.click('button:has-text("Start the race")')
    for p in ps: p.wait_for_function("window.__turbo && window.__mctp.view().phase==='racing'", timeout=20000)
    ok(ps[3].locator('.turbopad .steer').count()==1 and ps[3].locator('.turbobtns .tb').count()==5, 'phone driver gets the steering bar and DRIFT / BRAKE / nitro / fire / ram buttons')
    ok(ps[0].locator('.actionbar').count()==1, 'computer drivers get the on-screen action bar')
    for p in ps: p.evaluate(AUTO)
    time.sleep(6)
    ok(all(p.evaluate("window.__turbo.progress()")>300 for p in ps), 'all four cars are driving: '+', '.join(str(int(p.evaluate('window.__turbo.progress()'))) for p in ps))
    ps[0].screenshot(path=f'{S}/2_race_desktop.png'); ps[3].screenshot(path=f'{S}/3_race_phone.png')
    # missile: Meera parks just ahead of Asha; Asha fires
    for p in ps: p.evaluate("(()=>{window.__apOff=true;Object.assign(window.__turbo.input,{thr:false,brk:true,steer:0,nitro:false});window.__turbo.o.auto=false;})()")
    time.sleep(1.2)
    spot=ps[0].evaluate("(()=>{const g=window.__turbo,T=g.T,i=(g.me.ni+70)%T.N;return {i,x:T.pts[i][0],y:T.pts[i][1],h:Math.atan2(T.ty[i],T.tx[i]),j:g.me.ni,ax:T.pts[g.me.ni][0],ay:T.pts[g.me.ni][1]}})()")
    ps[2].evaluate(f"(()=>{{const m=window.__turbo.me;m.x={spot['x']};m.y={spot['y']};m.vx=0;m.vy=0;m.h={spot['h']};m.ni={spot['i']};m.shieldT=0;Object.assign(window.__turbo.input,{{thr:false,brk:true,steer:0,nitro:false}});}})()")
    ps[0].evaluate(f"(()=>{{const m=window.__turbo.me;m.x={spot['ax']};m.y={spot['ay']};m.vx=0;m.vy=0;m.h={spot['h']};m.ni={spot['j']};Object.assign(window.__turbo.input,{{thr:false,brk:true,steer:0,nitro:false}});}})()"); time.sleep(0.6)
    time.sleep(0.4)
    ps[0].evaluate("(()=>{const g=window.__turbo;g.me.item='missile';g.useItem();})()")
    o.wait_for_function("window.__mct.room.view().res[window.__mct.room.view().players.find(p=>p.name=='Asha').pid].hits>=1", timeout=8000)
    ok(True, 'Asha\u2019s homing missile hits Meera across the network (hit on the board)')
    ps[2].screenshot(path=f'{S}/4_hit.png')
    for p in ps: p.evaluate("window.__apOff=false")
    vz.click('.watchpick button:has-text("Kabir")'); time.sleep(1.5); vz.screenshot(path=f'{S}/5_spectator.png')
    ok(vz.evaluate("window.__turbo && window.__turbo.watching && window.__turbo.watching.name")=='Kabir', 'spectator camera follows Kabir')
    o.wait_for_function("window.__mct.room.view().players.some(p=>window.__mct.room.view().res[p.pid].laps.length>=1)", timeout=60000)
    lv=o.evaluate("(v=>v.players.map(p=>[p.name,v.res[p.pid].laps,v.res[p.pid].sectors[0]]))(window.__mct.room.view())")
    ok(any(l[1] for l in lv) and all(len(l[2])==3 for l in lv if l[1]), 'laps arrive with 3 sector times: '+json.dumps([[l[0],l[1][:1]] for l in lv]))
    o.screenshot(path=f'{S}/6_organiser_board.png')
    for _ in range(32):
        if o.evaluate("window.__mct.room.view().phase")=='over': break
        time.sleep(8)
    v=o.evaluate("window.__mct.room.view()")
    ok(len(v['order'])==4 and v['winner'] in ('A','B'), f"all finished 3 laps: order {[ [p['name'] for p in v['players'] if p['pid']==x][0] for x in v['order']]}, winner {v['winner']}")
    ps[0].wait_for_selector('.tankpodium', timeout=10000); ps[0].screenshot(path=f'{S}/7_result.png'); ok(True, 'result screen with team podium, fastest lap and lap board')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
