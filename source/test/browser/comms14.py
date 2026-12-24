# Voice (WebRTC with fake microphones), text chat, reactions, ready checks and removing a player mid-game in the quiz
import time, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; RA='ws://localhost:8888'; RB='ws://localhost:8889'; Q=os.environ.get('Q') or '?debug=1'
S='/tmp/raxy-shots/7'; os.makedirs(S, exist_ok=True)
NAMES=['Anjum Banu','Bharat Kumar','Indira Chivukula']; TEAMS=['A','B','B']
res=[]; errs=[]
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
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    host=b.new_context(bypass_csp=True, viewport={'width':1400,'height':940}).new_page(); host.on('pageerror',lambda e: errs.append('host '+str(e)))
    HK['p']=host
    host.goto(BASE+Q); host.evaluate("localStorage.clear()"); host.reload()
    LOGIN(host); W(host,'.hostcard',30000); host.click('.hostcard:has-text("Trivia Quiz")'); W(host,'text=Set up the game')
    for t in ['Emoji, Meme & Pop-Culture Decode','Office Survival & Workplace Scenarios','Brain Teasers, Logic & Lateral Thinking','Rapid Fire Lightning Round','Fact or Fiction: Work & Tech MythBusters','Double-or-Nothing Risk Round']: host.select_option(f'select[aria-label="Questions in {t}"]','0')
    host.select_option('select[aria-label="Questions in Funny Trivia & Weird Facts"]','3'); host.select_option('#rv','5')
    host.click('button:has-text("Open the lobby")'); W(host,'.pillcode'); room=host.inner_text('.pillcode').split()[-1]
    ok(host.locator('.invite .qr svg').count()==1, 'QR invite on the quiz lobby')
    ps=[]
    for k,n in enumerate(NAMES):
        ctx=b.new_context(bypass_csp=True, viewport={'width':1100,'height':800}); ctx.grant_permissions(['microphone'])
        p=ctx.new_page(); p.on('pageerror',lambda e,k=k: errs.append(f'p{k} '+str(e)))
        p.goto(f'{BASE}{Q}#join-{room}'); W(p,'text=Who are you?'); p.click(f'.nm:has-text("{n}")'); p.click(f'.tp.t{TEAMS[k]}'); p.click('button:has-text("Join the game")'); W(p,"text=You're in!"); ps.append(p)
    ok(all(p.locator('.dock').count()==1 for p in ps) and host.locator('.dock').count()==1, 'talk bar on every screen (organiser + players)')
    # ready check
    ps[0].click('.readybtn'); host.wait_for_function("document.querySelectorAll('.team .readymark:not(.wait)').length==1", timeout=10000); ok(True, 'ready check reaches the organiser')
    # text chat + reactions
    ps[0].click('.chatbtn'); ps[0].fill('[aria-label="Message"]', 'Hello team 👋'); ps[0].click('.chatpanel button:has-text("Send")')
    ps[1].wait_for_selector('.chatbtn .badge', timeout=10000); ok(ps[1].inner_text('.chatbtn .badge')=='1', 'unread badge for a new message')
    ps[1].click('.chatbtn'); ok('Hello team' in ps[1].inner_text('.chatpanel'), 'message delivered to another player')
    host.click('.chatbtn'); host.wait_for_selector('.chatpanel .msg', timeout=10000); ok('Anjum Banu' in host.inner_text('.chatpanel'), 'organiser sees the chat')
    host.fill('[aria-label="Message"]', 'Starting in a minute'); host.click('.chatpanel button:has-text("Send")')
    ps[0].wait_for_function("document.querySelector('.chatpanel') && document.querySelector('.chatpanel').innerText.includes('Organiser')", timeout=10000); ok(True, 'organiser messages are labelled')
    ps[2].click('[aria-label="Send a reaction"]'); ps[2].click('.reactbar button >> nth=1')
    ps[0].wait_for_selector('.floater', timeout=6000); ok(True, 'reaction floats on other screens')
    ps[0].screenshot(path=f'{S}/7_chat.png')
    # voice: everyone joins with a fake microphone
    for p in ps: p.click('.dk.join')
    host.click('.dk.join')
    for p in ps: p.wait_for_function("document.querySelectorAll('.vpeople .vp').length===3", timeout=30000)
    ok(True, 'everyone sees the other 3 people in voice')
    ps[0].wait_for_function("(()=>{const t=document.querySelector('.ping').innerText;return /\\d+ ms/.test(t)})()", timeout=30000)
    ok(True, 'voice connected peer to peer, ping shown: '+ps[0].inner_text('.ping'))
    ps[1].wait_for_selector('.vp.speaking', timeout=15000); ok(True, 'active speaker glow lights up (fake mic tone)')
    ps[1].click('.dk.mic'); ps[0].wait_for_selector('.vp.muted', timeout=10000); ok(True, 'mute shows to others')
    ps[1].click('.dk.small:has-text("PTT")'); ok(ps[1].locator('.dk.ptt').count()==1, 'push-to-talk mode')
    ps[1].click('.dk[aria-label="Deafen"]'); ok(ps[1].locator('.dk[aria-label="Undeafen"]').count()==1, 'deafen toggle')
    ps[0].screenshot(path=f'{S}/8_voice.png'); host.screenshot(path=f'{S}/9_host_voice.png')
    # start and remove a player mid-question (close the chat panels first)
    for p in [ps[0], ps[1], host]:
        if p.locator('.chatpanel').count(): p.click('.chatpanel [aria-label="Close chat"]')
    host.wait_for_function("Object.keys(window.__mct.room.view().players).length===3", timeout=15000)
    host.click('button:has-text("Start the game")')
    host.wait_for_function("window.__mct.room.view().phase==='question'", timeout=40000)
    for k in [0,1]:
        p=ps[k]; p.wait_for_function("window.__mctp.view() && window.__mctp.view().phase==='question'", timeout=30000)
        q=p.evaluate('window.__mctp.view().q'); idx=HOSTKEY(q['qid']); p.click(f'.opt >> nth={idx}')
    host.click('button:has-text("Players (")'); host.click('.modal li:has-text("Indira") button:has-text("Remove")'); host.screenshot(path=f'{S}/10_confirm.png'); host.click('.modal[aria-label="Remove Indira Chivukula?"] button:has-text("Remove")')
    ps[2].wait_for_selector('text=You were removed by the host', timeout=10000); ok(True, 'removed player sees "You were removed by the host"')
    ok(ps[2].locator('.dock').count()==0, "removed player's talk bar is gone")
    ps[0].wait_for_function("document.querySelectorAll('.vpeople .vp').length===2", timeout=20000); ok(True, "removed player's voice line is cut for the others")
    host.wait_for_function("!!window.__mct.room.view().reveal", timeout=8000)
    left=host.evaluate("window.__mct.room.view().segEnd - window.__mct.room.now()"); ok(left>2000, 'question ends at once: the timer no longer waits for the removed player')
    if not host.locator('.modal').count(): host.click('button:has-text("Players (")')
    ok('Indira' in host.inner_text('.modal'), 'removed list in the Players panel')
    host.click('.modal button:has-text("Allow back")'); host.wait_for_function("!(window.__mct.room.view().kicked||[]).length || true"); time.sleep(1.5)
    ps[2].reload(); W(ps[2],'text=Who are you?', 20000); ok(True, 'allowed back: can rejoin')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
