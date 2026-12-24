# v3.1: quiz team-up, "Just watch", organiser moves a player to spectators (answers stop counting), Let play;
# Devil's Door live spectating (camera follows a runner) + a racer stepping out to watch
import time, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q=os.environ.get('Q') or '?debug=1'
S='/tmp/raxy-shots/18'; res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
NAMES=['Anjum Banu','Bharat Kumar','Indira Chivukula']; TEAMS=['A','B','B']
HK={}
def HOSTKEY(qid):
    try: HK['keys']=HK['p'].evaluate('window.__mct.room.script.key')   # the organiser's copy (cached in case that tab closes)
    except Exception: pass
    return HK['keys'][qid]['index']
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    def page(vw=480, vh=900):
        p=b.new_context(bypass_csp=True, viewport={'width':vw,'height':vh}).new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    o=page(1400,950); o.goto(BASE+Q); o.evaluate("localStorage.clear()"); o.reload()
    HK['p']=o
    LOGIN(o); W(o,'.hostcard',30000)
    o.click('.hostcard:has-text("Trivia Quiz")'); W(o,'text=Set up the game')
    for t in ['Emoji, Meme & Pop-Culture Decode','Office Survival & Workplace Scenarios','Brain Teasers, Logic & Lateral Thinking','Rapid Fire Lightning Round','Fact or Fiction: Work & Tech MythBusters','Double-or-Nothing Risk Round']: o.select_option(f'select[aria-label="Questions in {t}"]','0')
    o.select_option('select[aria-label="Questions in Funny Trivia & Weird Facts"]','2'); o.select_option('#rv','5')
    o.click('button:has-text("Open the lobby")'); W(o,'.pillcode'); room=o.inner_text('.pillcode').split()[-1]
    ps=[]
    for k,n in enumerate(NAMES):
        p=page(); p.goto(f'{BASE}{Q}#join-{room}'); W(p,'text=Who are you?'); p.click(f'.nm:has-text("{n}")'); p.click(f'.tp.t{TEAMS[k]}'); p.click('button:has-text("Join the game")'); W(p,"text=You're in!"); ps.append(p)
    # team up: Anjum (A) asks Bharat (B)
    ps[0].select_option('#pairto', label='Bharat Kumar'); ps[0].click('.teamup button:has-text("Ask")')
    W(ps[0],'text=Waiting for Bharat'); ps[1].wait_for_selector('.pairreq', timeout=10000); ok('Anjum' in ps[1].inner_text('.pairreq'), 'Bharat gets "Anjum wants to team up"')
    ps[1].screenshot(path=f'{S}/7_pair_request.png'); ps[1].click('.pairreq button:has-text("Accept")')
    o.wait_for_function("(v=>v.players[Object.keys(v.players).find(k=>v.players[k].name=='Anjum Banu')].team==v.players[Object.keys(v.players).find(k=>v.players[k].name=='Bharat Kumar')].team)(window.__mct.room.view())", timeout=10000)
    ok(True, 'accepted: Anjum and Bharat are on the same team')
    # a visitor just watches
    vz=page(); vz.goto(f'{BASE}{Q}#join-{room}'); W(vz,'text=Who are you?'); vz.click('button:has-text("Just watch")'); W(vz,'.watchcard'); ok('Spectating' in vz.inner_text('.watchbar'), 'visitor taps "Just watch" and sees the lobby as a spectator')
    # organiser makes Indira a spectator
    o.click('button:has-text("Players (")'); o.click('[aria-label="Make Indira Chivukula a spectator"]'); o.click('.modal [aria-label="Close"]')
    ps[2].wait_for_selector('.watchcard', timeout=10000); ok('organiser made you a spectator' in ps[2].inner_text('.watchcard'), 'Indira sees she was made a spectator')
    o.wait_for_selector('li.watching', timeout=10000); ok(True, 'organiser lobby shows Indira as watching')
    o.click('button:has-text("Start the game")'); o.wait_for_function("window.__mct.room.view().phase==='question'", timeout=40000)
    vz.wait_for_selector('.watchcard .qtitle', timeout=20000); ok(vz.locator('.watchcard .opt').count()>=2 and vz.locator('.watchcard .opt:not([disabled])').count()==0, 'spectator sees the live question, options locked')
    ps[2].wait_for_selector('.watchcard .qtitle', timeout=20000); ok(True, 'Indira watches the live question')
    for k in [0,1]:
        p=ps[k]; p.wait_for_function("window.__mctp.view() && window.__mctp.view().phase==='question'", timeout=30000)
        q=p.evaluate('window.__mctp.view().q'); idx=HOSTKEY(q['qid']); p.click(f'.opt >> nth={idx}')
    o.wait_for_function("!!window.__mct.room.view().reveal", timeout=8000)
    left=o.evaluate("window.__mct.room.view().segEnd - window.__mct.room.now()"); ok(left>2000, 'question ends as soon as both players answer: the spectator is not waited for')
    vz.screenshot(path=f'{S}/8_quiz_spectator.png')
    o.click('button:has-text("Players (")'); o.click('.modal li:has-text("Indira") button:has-text("Let play")'); o.click('.modal [aria-label="Close"]')
    ps[2].wait_for_selector('.watchcard', state='detached', timeout=10000); ok(True, 'organiser lets Indira play again')
    o.click('button:has-text("End game")'); o.click('button:has-text("End now")'); o.click('button:has-text("Close room")') if o.locator('button:has-text("Close room")').count() else None
    for p in ps+[vz]: p.context.close()
    # ---- Devil's Door: spectate a live race
    o.goto(BASE+Q); LOGIN(o); W(o,'.hostcard',30000)
    o.click('.hostcard:has-text("Devil")'); o.click('.modecard:has-text("Levels 1 to 5")'); o.click('button:has-text("Create the race room")'); W(o,'.board-room .pillcode')
    code=o.inner_text('.board-room .pillcode').split()[-1]
    rs=[]
    for n in ['Asha','Ravi']:
        p=page(900,700); p.goto(f'{BASE}{Q}#join-{code}'); W(p,'.board-room'); p.fill('[aria-label="Your name"]',n); p.click('.panel button:has-text("Join")'); rs.append(p)
    vz=page(900,700); vz.goto(f'{BASE}{Q}#join-{code}'); W(vz,'.board-room'); vz.click('button:has-text("Just watch")'); W(vz,'.watchbar'); ok(True, 'visitor chooses to watch the race lobby')
    o.wait_for_function("document.querySelectorAll('.gplayers li').length==2", timeout=15000); o.click('button:has-text("Open the doors")')
    vz.wait_for_selector('.specwrap canvas', timeout=15000); ok(True, 'spectator gets a live race view')
    time.sleep(1.5)
    for _ in range(25): rs[0].keyboard.down('ArrowRight'); time.sleep(0.08)
    rs[0].keyboard.up('ArrowRight'); time.sleep(1)
    vz.click('.watchpick button:has-text("Asha")'); time.sleep(1.2)
    px=vz.evaluate("(()=>{const c=document.querySelector('.specwrap canvas');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4000)if(d[i]+d[i+1]+d[i+2]>60)n++;return n})()")
    ok(px>50, 'spectator canvas draws the level and runners')
    ok(vz.locator('.watchpick button.on:has-text("Asha")').count()==1, 'spectator picks Asha to follow')
    vz.screenshot(path=f'{S}/9_race_spectator.png')
    rs[1].click('button:has-text("Spectate")'); rs[1].wait_for_selector('.specwrap canvas', timeout=10000); ok(True, 'a racer taps Spectate and switches to the live view')
    o.wait_for_function("window.__mct.room.view().players.length==1 && Object.keys(window.__mct.room.view().spect).length==1", timeout=10000); ok(o.evaluate("window.__mct.room.view().phase")=='racing', 'the race carries on with the other runner')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
