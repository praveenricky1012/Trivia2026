# Run it back: a Tank Fire match ends, the organiser taps Run it back, both players land in the new lobby by
# themselves with the same teams; a player who was removed does not follow. Then Ludo: same in a board game.
import time, os, json
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q='?debug=1'; PW=os.environ.get('PW',__import__('os').environ.get('PW','ci-only-test-password'))
fails=0; errs=[]
def ok(c,m):
    global fails; print(('PASS ' if c else 'FAIL ')+m, flush=True); fails+=0 if c else 1
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    def page(vw=1100, vh=760):
        p=b.new_context(bypass_csp=True, viewport={'width':vw,'height':vh}).new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    o=page(1400,950); o.goto(BASE+Q)
    o.click('text=Organiser login'); W(o,'#opw, .hostcard')
    if not o.locator('.hostcard').count(): o.fill('#opw',PW); o.click('button:has-text("Unlock")')
    W(o,'.hostcard',30000)
    o.click('.hostcard:has-text("Tank Fire")'); W(o,'text=Tank Fire battle'); o.click('button:has-text("Create the battle room")'); W(o,'.tank-room .pillcode')
    code=o.inner_text('.tank-room .pillcode').split()[-1]
    ps=[]
    for k,n in enumerate(['Asha','Ravi','Meera']):
        p=page(); p.goto(f'{BASE}{Q}#join-{code}'); W(p,'.tank-room'); p.fill('[aria-label="Your name"]',n)
        p.click(f'.tteam:nth-child({1 if k==0 else 2}) button:has-text("Join")'); ps.append(p); time.sleep(0.4)
    o.wait_for_function("window.__mct.room.view().players.length==3", timeout=15000)
    gid1=o.evaluate("window.__mct.room.script.gid"); cfg1=o.evaluate("(({arena,mins,teams})=>JSON.stringify({arena,mins,teams}))(window.__mct.room.script)")
    # remove Meera before the match
    o.click('button:has-text("Players")'); o.click('button[aria-label="Remove Meera"]'); o.click('.modal[aria-label="Remove Meera?"] button.red')
    o.wait_for_function("window.__mct.room.view().players.length==2", timeout=10000); o.keyboard.press('Escape')
    o.click('button:has-text("Start the battle")'); time.sleep(2.5); o.click('button:has-text("End match")')
    W(o,'button:has-text("Run it back")', 15000); ok(True,'organiser sees Run it back on the final screen')
    try: ps[0].wait_for_selector('text=If the organiser runs it back', timeout=10000)   # the player's screen catches up over the network a moment after the organiser's
    except Exception: pass
    ok(ps[0].locator('text=If the organiser runs it back').count()==1, 'players are told they will follow a rematch')
    o.click('button:has-text("Run it back")')
    o.wait_for_function(f"window.__mct.room.script.gid!=='{gid1}' && window.__mct.room.view().phase==='lobby'", timeout=15000); ok(True,'a new game opens in the same room')
    o.wait_for_function("window.__mct.room.view().players.length==2", timeout=15000)
    v=o.evaluate("window.__mct.room.view()"); teams={p['name']:p['team'] for p in v['players']}
    ok(teams=={'Asha':'A','Ravi':'B'}, 'both players rejoined by themselves with their teams: '+json.dumps(teams))
    time.sleep(1.5); ok(len(o.evaluate("window.__mct.room.view()")['players'])==2, 'the removed player did not follow into the rematch')
    cfg2=o.evaluate("(({arena,mins,teams})=>JSON.stringify({arena,mins,teams}))(window.__mct.room.script)"); ok(cfg1==cfg2, 'same settings carried over: '+cfg2[:80])
    o.click('button:has-text("Close room")'); W(o,'.hostcard')
    # Ludo
    o.click('.hostcard:has-text("Ludo")'); W(o,'.invite'); code=o.inner_text('.invite .code.big').strip()
    lp=[]
    for n in ['Kabir','Zoya']:
        p=page(); p.goto(f'{BASE}{Q}#join-{code}'); W(p,'input[placeholder="Your name"]'); p.fill('input[placeholder="Your name"]',n); p.click('form.joinrow button'); lp.append(p); time.sleep(0.4)
    o.wait_for_function("window.__mct.room.view().players.length==2", timeout=15000)
    sc=o.evaluate("window.__mct.room.script"); gid1=sc['gid']
    o.evaluate("window.__mct.room.publishScript((()=>{const s={...window.__mct.room.script};s.gid='b'+Date.now().toString(36);return s})())")   # what Run it back does, without playing a full Ludo game
    o.wait_for_function(f"window.__mct.room.script.gid!=='{gid1}'", timeout=10000)
    o.wait_for_function("window.__mct.room.view().players.length==2", timeout=15000)
    ok(sorted(p['name'] for p in o.evaluate("window.__mct.room.view()")['players'])==['Kabir','Zoya'], 'Ludo players follow a new game too')
    ok(not errs, 'page errors: '+(';'.join(errs)[:300] or 'none'))
    b.close()
print(f'{fails} failed')
