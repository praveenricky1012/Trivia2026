import json, time, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; RA='ws://localhost:8888'; RB='ws://localhost:8889'
S='/tmp/raxy-shots/4'; os.makedirs(S, exist_ok=True)
NAMES=['Anjum Banu','Bharat Kumar','Indira Chivukula','Saptarshi Roy']; TEAMS=['A','A','B','B']; RELAY=[RA,RB,RA+','+RB,RB]   # phones 0 and 1 share no relay; phone 2 reaches both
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
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    hctx=b.new_context(bypass_csp=True, viewport={'width':1360,'height':940}); host=hctx.new_page(); host.on('pageerror',lambda e: errs.append('host '+str(e)))
    HK['p']=host
    host.goto(f'{BASE}?debug=1'); host.evaluate("localStorage.clear()"); host.reload()
    LOGIN(host); W(host,'.hostcard',30000); host.click('.hostcard:has-text("Trivia Quiz")'); W(host,'text=Set up the game')
    host.click('button:has-text("India-focused")'); ok('India-related' in host.inner_text('[data-testid=generating]'), 'India-focused shows: '+host.inner_text('[data-testid=generating]').replace('\n',' '))
    host.click('button:has-text("Custom mix")'); host.fill('input[type=range]','70'); ok('70% India · 30% Global' in host.inner_text('[data-testid=generating]'), 'custom slider 70%: '+host.inner_text('[data-testid=generating]').replace('\n',' '))
    host.click('button:has-text("50 / 50")')
    for t in ['Emoji, Meme & Pop-Culture Decode','Office Survival & Workplace Scenarios','Brain Teasers, Logic & Lateral Thinking','Rapid Fire Lightning Round']: host.select_option(f'select[aria-label="Questions in {t}"]','0')
    host.select_option('select[aria-label="Questions in Funny Trivia & Weird Facts"]','4'); host.select_option('select[aria-label="Questions in Fact or Fiction: Work & Tech MythBusters"]','2'); host.select_option('select[aria-label="Questions in Double-or-Nothing Risk Round"]','2'); host.select_option('#rv','5')
    host.click('button:has-text("Open the lobby")'); W(host,'.pillcode'); room=host.inner_text('.pillcode').split()[-1]
    sc=host.evaluate('window.__mct.room.script'); india=sum(1 for q in sc['qs'] if q['pub']['region']=='india')
    ok(abs(india-4)<=1 and len(sc['qs'])==8, f'50/50 mix: {india} India + {len(sc["qs"])-india} global of {len(sc["qs"])}')
    ok('Generating' in host.inner_text('[data-testid=generating]'), 'lobby shows '+host.inner_text('[data-testid=generating]').replace('\n',' '))
    players=[]
    for k,n in enumerate(NAMES):
        p=b.new_context(bypass_csp=True, viewport={'width':390,'height':844}, is_mobile=True).new_page(); p.on('pageerror',lambda e,k=k: errs.append(f'p{k} '+str(e)))
        p.goto(f'{BASE}?debug=1#join-{room}'); W(p,'text=Who are you?'); p.click(f'.nm:has-text("{n}")'); p.click(f'.tp.t{TEAMS[k]}'); p.click('button:has-text("Join the game")'); W(p,"text=You're in!"); players.append(p)
    ok('Generating' in players[3].inner_text('[data-testid=generating]'), 'player lobby shows the mix banner')
    host.wait_for_function("Object.keys(window.__mct.room.view().players).length===4", timeout=15000)
    host.click('button:has-text("Start the game")')
    def answer_round(i, right):
        for k,p in enumerate(players):
            p.wait_for_function(f"window.__mctp.view() && window.__mctp.view().phase==='question' && window.__mctp.view().q.i=={i}", timeout=40000)
            q=p.evaluate('window.__mctp.view().q'); idx=HOSTKEY(q['qid'])
            if q['risk'] and k==0: p.click('.riskbtn')
            p.click(f'.opt >> nth={idx if right[k] else (idx+1)%len(q["options"])}')
    answer_round(0,[1,1,1,0])
    players[0].wait_for_function("!!window.__mctp.view().reveal", timeout=30000)
    t_reveal=players[0].evaluate('window.__mctp.view().segEnd - window.__mctp.now()')
    ok(t_reveal>3000, 'question ended early once everyone answered (organiser = referee)')
    host.screenshot(path=f'{S}/1_host_q1.png')
    # ---- organiser closes the tab mid-game
    hctx.close(); t0=time.time()
    ok(True, 'organiser closed their tab after question 1')
    for i in range(1,8):
        answer_round(i,[1,0,1,1] if i%2 else [1,1,0,1])
        players[1].wait_for_function(f"window.__mctp.view().phase==='reveal' && window.__mctp.view().q.i=={i} && !!window.__mctp.view().reveal", timeout=40000)
        if i==1:
            refs=[p.evaluate('window.__mctp.isReferee') for p in players]
            ok(sum(refs)==0, f'no phone needs to referee: the game server does ({refs})')
            ok(players[2].locator('.away').count()==1, 'players see "organiser is away, the quiz keeps running"')
            players[2].screenshot(path=f'{S}/2_player_away.png')
    for p in players: p.wait_for_function("window.__mctp.view().phase==='final'", timeout=40000)
    ok(True, f'all 4 phones reached the final results by themselves ({int(time.time()-t0)}s after the organiser left)')
    scores=[json.dumps(p.evaluate('window.__mctp.view().scores'),sort_keys=True) for p in players]
    ok(len(set(scores))==1, 'every phone shows identical final scores: '+scores[0])
    players[0].screenshot(path=f'{S}/3_player_final.png')
    # ---- organiser comes back
    h2ctx=b.new_context(bypass_csp=True, viewport={'width':1360,'height':940}, storage_state=None)
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
