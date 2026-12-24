# Every game on PC and phone: quiz answers with keys 1-4 / A-D, Ludo + Snakes roll with Space and move with 1-4,
# phone-size screenshots of each game; races and Tank Fire already covered (keys + on-screen pads)
import time, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q='?debug=1'; S='/tmp/raxy-shots/24'; os.makedirs(S, exist_ok=True); res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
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
    def page(phone=False):
        ctx=b.new_context(bypass_csp=True, viewport={'width':390,'height':844} if phone else {'width':1200,'height':820}, has_touch=phone, is_mobile=phone, device_scale_factor=2 if phone else 1)
        p=ctx.new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    o=page(); o.goto(BASE+Q); LOGIN(o); W(o,'.hostcard',30000)
    HK['p']=o
    # quiz: PC answers with a key, phone taps
    o.click('.hostcard:has-text("Trivia Quiz")'); W(o,'text=Set up the game')
    for t in ['Emoji, Meme & Pop-Culture Decode','Office Survival & Workplace Scenarios','Brain Teasers, Logic & Lateral Thinking','Rapid Fire Lightning Round','Fact or Fiction: Work & Tech MythBusters','Double-or-Nothing Risk Round']: o.select_option(f'select[aria-label="Questions in {t}"]','0')
    o.select_option('select[aria-label="Questions in Funny Trivia & Weird Facts"]','1'); o.select_option('#rv','5')
    o.click('button:has-text("Open the lobby")'); W(o,'.pillcode'); room=o.inner_text('.pillcode').split()[-1]
    pc=page(); ph=page(True)
    for p,n,t in [(pc,'Anjum Banu','A'),(ph,'Bharat Kumar','B')]:
        p.goto(f'{BASE}{Q}#join-{room}'); W(p,'text=Who are you?'); p.click(f'.nm:has-text("{n}")'); p.click(f'.tp.t{t}'); p.click('button:has-text("Join the game")'); W(p,"text=You're in!")
    o.click('button:has-text("Start the game")')
    for p in (pc,ph): p.wait_for_function("window.__mctp.view() && window.__mctp.view().phase==='question'", timeout=40000)
    time.sleep(1); pc.screenshot(path=f'{S}/0_pc_q.png')
    ok(pc.locator('.keyhint').count()==1 and ph.locator('.keyhint').is_hidden(), 'PC shows the key hint; the phone does not')
    idx=HOSTKEY(pc.evaluate('window.__mctp.view().q.qid')); pc.keyboard.press(str(idx+1))
    pc.wait_for_selector('.locked', timeout=5000); ok(True, f'PC answers by pressing {idx+1}')
    ph.screenshot(path=f'{S}/1_quiz_phone.png'); ph.tap('.opt >> nth=0'); ph.wait_for_selector('.locked', timeout=5000); ok(True, 'phone answers by tapping')
    o.click('button:has-text("End game")'); o.click('button:has-text("End now")'); o.click('button:has-text("Close room")')
    for g in ['Ludo','Snakes']:
        W(o,'.hostcard'); o.click(f'.hostcard:has-text("{g}")'); W(o,'.board-room .pillcode'); code=o.inner_text('.board-room .pillcode').split()[-1]
        pc=page(); ph=page(True)
        for p,n in [(pc,'Asha'),(ph,'Ravi')]:
            p.goto(f'{BASE}{Q}#join-{code}'); W(p,'.board-room'); p.fill('[aria-label="Your name"]',n); p.click('.panel button:has-text("Join")')
        o.wait_for_function("window.__mct.room.view().players.length==2", timeout=15000); o.click('button:has-text("Start the game")')
        for step in range(8):
            v=o.evaluate("window.__mct.room.view()")
            if v['phase']=='over': break
            cur=v['current']['name']; p=pc if cur=='Asha' else ph
            if p is pc:
                if v['phase']=='roll': pc.keyboard.press('Space')
                else:
                    mv=pc.evaluate("(()=>{const v=window.__mctp.view();const me=v.players.find(p=>p.pid===window.__mctp.pid);const fin=v.finish||56;return v.tokens[me.color].map((p,k)=>p===fin?null:p===-1?(v.roll===6?k:null):(p+v.roll<=fin?k:null)).filter(k=>k!=null)})()")
                    pc.keyboard.press(str(mv[0]+1))
            else:
                if v['phase']=='roll': ph.tap('.dice.live')
                else: ph.tap('.tok.movable >> nth=0')
            time.sleep(0.9)
        rolls=o.evaluate("window.__mct.room.view().rolls")
        ok(rolls>=4, f'{g}: PC plays with the keyboard, phone by tapping ({rolls} rolls)')
        ph.screenshot(path=f'{S}/2_{g}_phone.png'); pc.close(); ph.close()
        o.click('button:has-text("Close room")')
    # races + tank: phone shows the on-screen pad, PC has keys
    W(o,'.hostcard'); o.click('.hostcard:has-text("Devil")'); o.click('button:has-text("Create the race room")'); W(o,'.board-room .pillcode'); code=o.inner_text('.board-room .pillcode').split()[-1]
    ph=page(True); ph.goto(f'{BASE}{Q}#join-{code}'); W(ph,'.board-room'); ph.fill('[aria-label="Your name"]','Zoya'); ph.click('.panel button:has-text("Join")')
    o.wait_for_function("window.__mct.room.view().players.length==1", timeout=15000); o.click('button:has-text("Open the doors")')
    ph.wait_for_selector('.pad .padj', timeout=15000); time.sleep(4); ph.screenshot(path=f'{S}/3_devil_phone.png'); ok(True, "Devil's Door: phone gets on-screen ◀ ▶ JUMP")
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
