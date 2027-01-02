# v3.1 platform: dashboard board + custom code + ?room= link, 6-player Ludo, organiser mute / mute all,
# spectate (organiser moves a player), ask-to-join + let in, board post removed when the room closes
import time, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; Q=os.environ.get('Q') or '?debug=1'
S='/tmp/raxy-shots/18'; os.makedirs(S, exist_ok=True); res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    def page(vw=430, vh=880, mic=True):
        ctx=b.new_context(bypass_csp=True, viewport={'width':vw,'height':vh})
        if mic: ctx.grant_permissions(['microphone'])
        p=ctx.new_page(); p.on('pageerror',lambda e: errs.append(str(e))); return p
    o=page(1400,950); o.goto(BASE+Q); o.evaluate("localStorage.clear()"); o.reload()
    LOGIN(o); W(o,'text=What are we hosting today?',30000)
    # announcement without a code, then a custom room code
    o.click('.adminbtn'); o.click('.adminnav [data-sec=announce]'); W(o,'[aria-label="Announcement"]')   # announcements live in Admin › Announcements
    o.fill('[aria-label="Announcement"]','Friday games at 5 pm! 🎉'); o.click('.annform button:has-text("Post")')
    W(o,'.annboard.edit .post'); ok(True,'organiser posts an announcement')
    o.click('.adminhead button:has-text("Back to the dashboard")'); W(o,'.hostcard')
    o.fill('[aria-label="Custom room code"]','friday 99'); ok(o.input_value('[aria-label="Custom room code"]')=='FRIDAY99','code is cleaned as typed')
    o.fill('[aria-label="Custom room code"]','FRIDAY-99'); o.click('.hostcard:has-text("Ludo")'); W(o,'.board-room .hostpill')
    code=o.inner_text('.board-room .pillcode').split()[-1]; ok(code=='FRIDAY-99', 'room opens with the custom code FRIDAY-99')
    o.click('button:has-text("Post to dashboard")'); W(o,'button:has-text("📣 Posted")'); ok(True,'room posted to the dashboard')
    # player 1: home page board -> one-tap join
    ps=[]; p1=page(); p1.goto(BASE+Q); W(p1,'.annboard .codebtn',20000)
    ok('Friday games at 5 pm' in p1.inner_text('.annboard'), 'player sees the announcement live on the home page')
    p1.click('.annboard .codebtn:has-text("FRIDAY-99")'); W(p1,'.board-room'); ok(True,'one tap on the code opens the room')
    p1.screenshot(path=f'{S}/1_joined_from_board.png'); ps.append(p1)
    # players 2-6: ?room= deep link
    for k in range(1,6):
        p=page(); p.goto(BASE+Q+'&room=FRIDAY-99'); W(p,'.board-room'); ps.append(p)
    ok('#join-FRIDAY-99' in ps[1].url and 'room=' not in ps[1].url, '?room=FRIDAY-99 link opens the room and tidies the address')
    for k,p in enumerate(ps): p.fill('[aria-label="Your name"]',['Asha','Ravi','Meera','Arjun','Kabir','Zoya'][k]); p.click('.panel button:has-text("Join")')
    o.wait_for_function("document.querySelectorAll('.gplayers li').length==6", timeout=20000); ok(True,'6 players in the Ludo lobby')
    o.click('button:has-text("Start the game")'); o.wait_for_selector('svg.ludo6', timeout=15000)
    ok(o.evaluate("window.__mct.room.view().arms")==6, '6 players: the 6-player board is used')
    o.screenshot(path=f'{S}/2_ludo6_organiser.png'); ps[0].screenshot(path=f'{S}/3_ludo6_phone.png')
    # play a few turns
    for _ in range(12):
        v=o.evaluate("window.__mct.room.view()"); cur=v['current']['pid']
        pp=[p for p in ps if p.evaluate("window.__mctp.pid")==cur][0]
        if v['phase']=='roll': pp.click('.dice.live')
        else: pp.click('.tok.movable >> nth=0')
        time.sleep(0.5)
    ok(o.evaluate("window.__mct.room.view().rolls")>=5, '6-player turns run: '+str(o.evaluate("window.__mct.room.view().rolls"))+' rolls')
    # voice + organiser mute
    for p in ps[:2]: p.click('.dk.join')
    o.click('.dk.join')
    ps[0].wait_for_function("document.querySelectorAll('.vpeople .vp').length>=2", timeout=30000)
    o.click('button:has-text("Players (")'); o.click('[aria-label="Mute Ravi"]')
    ps[1].wait_for_selector('.dk.hm', timeout=10000); ok(True,'organiser mutes Ravi: Ravi sees "Muted by organiser"')
    ps[0].wait_for_function("[...document.querySelectorAll('.vpeople .vp')].some(e=>e.classList.contains('muted'))", timeout=10000); ok(True,'others see Ravi muted')
    ok(ps[1].evaluate("!window.__mctp || true") and ps[1].locator('.dk.mic').count()==0, "Ravi's own mic button is gone while muted")
    o.click('.modal button:has-text("Mute all")'); ps[0].wait_for_selector('.dk.hm', timeout=10000); ok(True,'Mute all mutes everyone')
    o.screenshot(path=f'{S}/4_players_panel.png')
    o.click('.modal button:has-text("Unmute all")'); ps[0].wait_for_selector('.dk.hm', state='detached', timeout=10000); ps[1].wait_for_selector('.dk.hm', state='detached', timeout=10000); ok(True,'Unmute all gives everyone their mic back')
    # organiser moves the current player to the spectators
    v=o.evaluate("window.__mct.room.view()"); cur=v['current']['name']
    o.click(f'[aria-label="Make {cur} a spectator"]')
    o.wait_for_function(f"!window.__mct.room.view().players.some(p=>p.name=='{cur}')", timeout=10000)
    v=o.evaluate("window.__mct.room.view()"); ok(v['current']['name']!=cur and v['phase'] in ('roll','move'), f'{cur} moved to spectators mid-game; turn passed to {v["current"]["name"]}')
    sp=ps[['Asha','Ravi','Meera','Arjun','Kabir','Zoya'].index(cur)]
    sp.wait_for_selector('.watchbar', timeout=10000); ok('organiser made you a spectator' in sp.inner_text('.watchbar'), 'spectator sees the live board with a spectating bar')
    o.click('.modal [aria-label="Close"]')
    # a visitor arrives mid-game, watches, asks to join; organiser lets them in (the freed seat)
    vz=page(); vz.goto(BASE+Q+'#join-FRIDAY-99'); W(vz,'.watchbar'); ok(vz.locator('svg.ludo6').count()==1, 'a visitor mid-game watches the live board')
    vz.click('.watchbar button:has-text("Ask to join")'); o.wait_for_selector('button.attn:has-text("1 waiting")', timeout=10000); ok(True,'organiser sees "1 waiting"')
    o.click('button:has-text("Players (")'); o.screenshot(path=f'{S}/5_waiting.png'); o.click('.modal button:has-text("Let in")')
    o.wait_for_function("window.__mct.room.view().players.length==6", timeout=10000)
    v=o.evaluate("window.__mct.room.view()"); newp=[p for p in v['players'] if p['name']=='Player'][0]
    ok(newp['color'] and all(t==-1 for t in v['tokens'][newp['color']]), f"visitor let in: takes the free colour ({newp['color']}), tokens at base")
    vz.wait_for_selector('.watchbar', state='detached', timeout=10000); ok(True,'their spectating bar goes away')
    o.click('.modal [aria-label="Close"]')
    # closing the room takes its post down
    o.click('button:has-text("Close room")'); W(o,'text=What are we hosting today?')
    h=page(); h.goto(BASE+Q); W(h,'.annboard .post',20000); time.sleep(2)
    ok('FRIDAY-99' not in h.inner_text('.annboard') and 'Friday games' in h.inner_text('.annboard'), 'closed room disappears from the board; the note stays')
    h.screenshot(path=f'{S}/6_board_after_close.png')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
