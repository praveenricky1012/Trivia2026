# (with the site's real Content Security Policy on) Phone-to-phone movement: in an Office Dash race the organiser, two racers and a spectator link up directly;
# positions then skip the server; ghosts still move; a forged sender or a result sent over a link is ignored;
# with ?mesh=0 everything still works through the server.
import time, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q='?debug=1'; PW=os.environ.get('PW',__import__('os').environ.get('PW','ci-only-test-password'))
fails=0; errs=[]
def ok(c,m):
    global fails; print(('PASS ' if c else 'FAIL ')+m, flush=True); fails+=0 if c else 1
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
def POLL(p, expr, timeout=20000):   # wait_for_function needs eval, which the real CSP forbids; evaluate() does not
    end=time.time()+timeout/1000
    while time.time()<end:
        try:
            if p.evaluate(expr): return True
        except Exception: pass
        time.sleep(0.25)
    raise TimeoutError(expr)
with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    def page(vw=1000, vh=700):
        p=b.new_context(viewport={'width':vw,'height':vh}).new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    o=page(1300,900); o.goto(BASE+Q)
    o.click('text=Organiser login'); W(o,'#opw, .hostcard')
    if not o.locator('.hostcard').count(): o.fill('#opw',PW); o.click('button:has-text("Unlock")')
    W(o,'.hostcard',30000); o.click('.hostcard:has-text("Office Dash")'); W(o,'button:has-text("Create")'); o.click('button:has-text("Create")'); W(o,'.dash-room .pillcode')
    code=o.inner_text('.dash-room .pillcode').split()[-1]
    ps=[]
    for n in ['Asha','Ravi']:
        p=page(); p.goto(f'{BASE}{Q}#join-{code}'); W(p,'.dash-room'); p.fill('[aria-label="Your name"]',n); p.click('.dash-room form button, .dash-room button:has-text("Join")'); ps.append(p); time.sleep(0.4)
    POLL(o, "window.__mct.room.view().players.length==2", 15000)
    sp=page(); sp.goto(f'{BASE}{Q}#watch-{code}'); W(sp,'.dash-room')
    POLL(o, "window.__mct.room.net.mesh && window.__mct.room.net.mesh.linked().length===3", 20000)
    ok(True, 'the organiser screen links directly to both racers and the spectator')
    for k,p in enumerate(ps): POLL(p, "window.__mctp.net.mesh && window.__mctp.net.mesh.linked().length===3", 20000)
    ok(True, 'every racer links directly to the other three screens')
    o.click('button:has-text("Start the race")'); time.sleep(5)
    for p in ps: p.evaluate("window.__dash && (window.__dash.input.r=true)")
    time.sleep(3)
    st=[p.evaluate("window.__mctp.net.mesh.stats") for p in ps]
    ok(all(s['direct']>20 for s in st) and all(s['viaServer']<=s['direct']*0.2 for s in st), f'positions go phone to phone ({st[0]["direct"]} direct, {st[0]["viaServer"]} via server)')
    ok(all(s['rx']>20 for s in st), f'and arrive from the other phones ({st[1]["rx"]} received)')
    hb=o.evaluate("document.querySelectorAll('.raceboard li').length"); ok(hb==2, 'the organiser race board still shows both racers')
    # a forged sender and a result over a link are ignored
    asha=ps[0].evaluate("window.__mctp.pid"); ravi=ps[1].evaluate("window.__mctp.pid")
    ps[0].evaluate(f"""(()=>{{const m=window.__mctp.net.mesh, p=m.peers.get('{ravi}'); p.ch.send(JSON.stringify({{id:'forge1',t:'pos',pid:'someoneElse',x:1,y:2}})); p.ch.send(JSON.stringify({{id:'forge2',t:'lap',pid:'{asha}',lap:1,ms:1}})); p.ch.send('x'.repeat(9000));}})()""")
    time.sleep(1)
    seen=ps[1].evaluate("""(()=>{const n=window.__mctp.net; return {f1:n.seen.has('a:forge1'), f2:n.seen.has('a:forge2'), dropped:n.mesh.stats.dropped}})()""")
    ok(seen['f1'] and not seen['f2'] and seen['dropped']>=2, f'a result sent over a link and an oversized frame are dropped ({seen})')
    ps[1].evaluate("window.__got=null; window.__mctp.net.sub('a', m=>{ if(m&&m.id==='forge3') window.__got=m.pid; }); 1")
    ps[0].evaluate(f"window.__mctp.net.mesh.peers.get('{ravi}').ch.send(JSON.stringify({{id:'forge3',t:'pos',pid:'{ravi}',x:5,y:5}}))"); time.sleep(0.8)
    got=ps[1].evaluate("window.__got"); ok(got==asha, 'a message claiming to be from someone else is credited to the phone that sent it')
    # without the mesh
    p3=page(); p3.goto(f'{BASE}?debug=1&mesh=0#watch-{code}'); W(p3,'.dash-room'); time.sleep(2)
    ok(p3.evaluate("!window.__mctp.net.mesh"), 'with ?mesh=0 a screen uses the server only')
    time.sleep(2)
    st2=ps[0].evaluate("window.__mctp.net.mesh.stats"); ok(st2['viaServer']>st[0]['viaServer'], 'with a screen that is not linked, positions go through the server again')
    ok(not errs, 'page errors: '+(';'.join(errs)[:300] or 'none'))
    b.close()
print(f'{fails} failed')
