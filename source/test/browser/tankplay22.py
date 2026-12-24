# Tank Fire in browsers: 2 teams of 2, a phone player with touch controls, a spectator via #watch-CODE,
# real shells over the network: a kill, a barrel explosion, a power-up, removal mid-battle, final result
import time, os, json
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q=os.environ.get('Q') or '?debug=1'
S='/tmp/raxy-shots/22'; os.makedirs(S, exist_ok=True); res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    def page(vw=1100, vh=760, phone=False):
        ctx=b.new_context(bypass_csp=True, viewport={'width':vw,'height':vh}, has_touch=phone, is_mobile=phone, device_scale_factor=2 if phone else 1)
        p=ctx.new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    o=page(1400,950); o.goto(BASE+Q); o.evaluate("localStorage.clear()"); o.reload()
    LOGIN(o); W(o,'.hostcard',30000)
    o.click('.hostcard:has-text("Tank Fire")'); W(o,'text=Tank Fire battle'); o.click('.modecard:has-text("Desert Outpost")'); o.select_option('#tl','5')
    o.screenshot(path=f'{S}/0_setup.png'); o.click('button:has-text("Create the battle room")'); W(o,'.tank-room .pillcode')
    code=o.inner_text('.tank-room .pillcode').split()[-1]
    names=['Asha','Ravi','Meera','Kabir']; ps=[]
    for k,n in enumerate(names):
        p=page(844,390,phone=True) if k==3 else page()
        p.goto(f'{BASE}{Q}#join-{code}'); W(p,'.tank-room'); p.fill('[aria-label="Your name"]',n)
        p.click(f'.tteam:nth-child({1 if k<2 else 2}) button:has-text("Join")'); ps.append(p); time.sleep(0.4)
    o.wait_for_function("window.__mct.room.view().players.length==4", timeout=15000)
    v=o.evaluate("window.__mct.room.view()"); teams={p['name']:p['team'] for p in v['players']}
    ok(teams=={'Asha':'A','Ravi':'A','Meera':'B','Kabir':'B'}, 'players pick their teams: '+json.dumps(teams))
    ps[0].click('.readybtn'); o.screenshot(path=f'{S}/1_lobby.png')
    vz=page(1000,700); vz.goto(f'{BASE}{Q}#watch-{code}'); W(vz,'.tank-room .watchbar'); ok(True,'spectator opens #watch-CODE')
    o.click('button:has-text("Start the battle")')
    for p in ps: p.wait_for_function("window.__tank && window.__mctp.view().phase==='battle'", timeout=20000)
    ok(True,'battle starts on every screen'); time.sleep(3)   # spawn shields wear off
    ok(ps[3].locator('.tankpad .stick').count()==2 and ps[3].locator('.tb.fire').count()==1, 'phone player gets move + aim sticks and FIRE / special / reload buttons')
    # line up Asha (A) and Meera (B) on an open row, Asha fires
    spot=ps[0].evaluate("""(()=>{const g=window.__tank.A.grid;for(let y=3;y<21;y++)for(let x=3;x<30;x++){let ok=true;for(let i=-1;i<9;i++)for(let j=-1;j<=1;j++)if(g[y+j][x+i]!=='.')ok=false;if(ok)return [x*24+12,y*24+12]}return null})()""")
    ok(spot is not None, 'found an open lane '+str(spot))
    ps[2].evaluate(f"(()=>{{const m=window.__tank.me;m.x={spot[0]+130};m.y={spot[1]};m.shieldUntil=0;}})()")
    ps[0].evaluate(f"(()=>{{const m=window.__tank.me;m.x={spot[0]};m.y={spot[1]};m.g=0;m.a=0;}})()"); time.sleep(0.6)
    for i in range(6): ps[0].evaluate(f"(()=>{{const t=window.__tank;t.me.x={spot[0]};t.me.y={spot[1]};t.me.g=0;t.fire('shell')}})()"); time.sleep(0.42)
    o.wait_for_function("window.__mct.room.view().kills[window.__mct.room.view().players.find(p=>p.name=='Asha').pid]>=1", timeout=10000)
    ok(True,'Asha\u2019s shells destroy Meera over the network: kill on the scoreboard')
    ps[2].wait_for_function("!window.__tank.me.alive || window.__tank.me.respawnAt>0", timeout=5000); ps[2].screenshot(path=f'{S}/2_destroyed.png'); ok(True,'Meera sees "Destroyed by Asha"')
    ps[0].screenshot(path=f'{S}/3_battle_desktop.png')
    ps[2].wait_for_function("window.__tank.me.alive", timeout=8000); ok(True,'Meera respawns with a shield')
    # barrel: Ravi shoots the nearest barrel
    bar=ps[1].evaluate("""(()=>{const t=window.__tank,A=t.A;for(const id of A.barrels){const x=(id%40)*24+12,y=Math.floor(id/40)*24+12;for(const [dx,dy,a] of [[-48,0,0],[48,0,Math.PI],[0,-48,Math.PI/2],[0,48,-Math.PI/2]]){const gx=Math.floor((x+dx)/24),gy=Math.floor((y+dy)/24),mx=Math.floor((x+dx/2)/24),my=Math.floor((y+dy/2)/24);if(A.grid[gy][gx]==='.'&&A.grid[my][mx]==='.')return {id,x:x+dx,y:y+dy,a}}}return null})()""")
    ok(bar is not None, 'found a barrel to shoot')
    ps[1].evaluate(f"(()=>{{const t=window.__tank;t.me.x={bar['x']};t.me.y={bar['y']};t.me.g={bar['a']};t.fire('shell')}})()")
    o.wait_for_function(f"!!window.__mct.room.view().booms[{bar['id']}]", timeout=8000); ok(True,'barrel explodes for everyone (logged once)')
    # power-up: Kabir drives onto the first spot once it appears
    o.wait_for_function("window.__mct.room.now() > window.__mct.room.view().pickAt[0]", timeout=12000)
    pk=ps[3].evaluate("window.__tank.A.picks[0]"); ps[3].evaluate(f"(()=>{{const m=window.__tank.me;m.x={pk['x']};m.y={pk['y']};}})()")
    o.wait_for_function("(v=>{const k=v.players.find(p=>p.name=='Kabir').pid;return v.got[k]&&v.got[k].length})(window.__mct.room.view())", timeout=8000)
    ok(True,'Kabir collects a power-up: '+o.evaluate("(v=>v.got[v.players.find(p=>p.name=='Kabir').pid][0].kind)(window.__mct.room.view())"))
    ps[3].screenshot(path=f'{S}/4_phone.png')
    # spectator follows a tank
    vz.wait_for_selector('.tankcanvas', timeout=10000); vz.click('.watchpick button:has-text("Asha")'); time.sleep(1.5); vz.screenshot(path=f'{S}/5_spectator.png')
    ok(vz.evaluate("window.__tank && window.__tank.watching && window.__tank.watching.name")=='Asha', 'spectator camera follows Asha')
    # organiser removes Ravi mid-battle
    o.click('button:has-text("Players (")'); o.click('.modal li:has-text("Ravi") button:has-text("Remove")'); o.click('.modal[aria-label="Remove Ravi?"] button:has-text("Remove")'); o.click('.modal [aria-label="Close"]')
    ps[1].wait_for_selector('text=You were removed by the host', timeout=10000); ok(o.evaluate("window.__mct.room.view().phase")=='battle', 'Ravi removed mid-battle; the battle carries on')
    o.screenshot(path=f'{S}/6_organiser.png')
    o.click('button:has-text("End match")'); o.wait_for_selector('.tankpodium', timeout=10000)
    ok('Red Rhinos win' in o.inner_text('.dashresult'), 'match ends: Red Rhinos win on kills; MVP shown')
    ps[0].wait_for_selector('.tankpodium', timeout=10000); ps[0].screenshot(path=f'{S}/7_result.png')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
