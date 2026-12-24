import json, time, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; RA='ws://localhost:8888'; RB='ws://localhost:8889'
S='/tmp/raxy-shots/4'; os.makedirs(S, exist_ok=True)
NAMES=['Anjum Banu','Bharat Kumar','Indira Chivukula']; TEAMS=['A','B','A']
res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
TAPI=[{"category":"science","correctAnswer":f"Answer {i}","incorrectAnswers":[f"W{i}a",f"W{i}b",f"W{i}c"],"question":{"text":f"Brand new science question number {i} about planet {chr(65+i)}{i*7}?"},"difficulty":"easy","type":"text_choice"} for i in range(12)]
OTDB={"response_code":0,"results":[{"type":"boolean","difficulty":"easy","category":"Science%3A%20Computers","question":f"Fresh%20computer%20statement%20{i}%20about%20gadget%20{chr(70+i)}{i*3}.","correct_answer":"True" if i%2 else "False","incorrect_answers":["False" if i%2 else "True"]} for i in range(10)]}
def LOGIN(p, pw=__import__('os').environ.get('PW','ci-only-test-password')):
    p.click('text=Organiser login'); p.wait_for_selector('#opw, .hostcard', timeout=20000)
    if p.locator('.hostcard').count(): return
    p.fill('#opw', pw); p.click('button:has-text("Unlock")')

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    hctx=b.new_context(bypass_csp=True, viewport={'width':1360,'height':940})
    hctx.route('**/the-trivia-api.com/**', lambda r: r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin':'*'}, body=json.dumps(TAPI)))
    hctx.route('**/opentdb.com/**', lambda r: r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin':'*'}, body=json.dumps(OTDB)))
    host=hctx.new_page(); host.on('pageerror',lambda e: errs.append('host '+str(e)))
    host.goto(f'{BASE}?debug=1'); host.evaluate("localStorage.clear()"); host.reload()
    LOGIN(host); W(host,'.hostcard',30000); host.click('.hostcard:has-text("Trivia Quiz")'); W(host,'text=Set up the game')
    # emoji quiz mode
    host.click('button:has-text("Emoji Quiz")'); host.select_option('select[aria-label="Questions in Emoji Quiz"]','5')
    host.click('button:has-text("Open the lobby")'); W(host,'.pillcode')
    sc=host.evaluate('window.__mct.room.script'); ok(len(sc['qs'])==5 and all(q['pub']['big'] for q in sc['qs']) and sc['mode']=='emoji', f'Emoji Quiz mode: {len(sc["qs"])} questions, all emoji puzzles')
    ok('Emoji Quiz' in host.inner_text('[data-testid=generating]'), 'banner: '+host.inner_text('[data-testid=generating]').replace('\n',' '))
    host.screenshot(path=f'{S}/4_emoji_lobby.png')
    host.evaluate("localStorage.removeItem('mct-session')"); host.reload(); LOGIN(host); W(host,'.hostcard',30000); host.click('.hostcard:has-text("Trivia Quiz")'); W(host,'text=Set up the game')
    host.click('button:has-text("Trivia rounds")')
    for t in ['Emoji, Meme & Pop-Culture Decode','Office Survival & Workplace Scenarios','Brain Teasers, Logic & Lateral Thinking','Rapid Fire Lightning Round']: host.select_option(f'select[aria-label="Questions in {t}"]','0')
    host.select_option('select[aria-label="Questions in Funny Trivia & Weird Facts"]','3'); host.select_option('select[aria-label="Questions in Fact or Fiction: Work & Tech MythBusters"]','1'); host.select_option('select[aria-label="Questions in Double-or-Nothing Risk Round"]','1'); host.select_option('#rv','5')
    host.click('[data-testid=bankinfo] >> text=Fetch New Questions Online'); W(host,'[data-testid=fetchpanel]'); host.click('[data-testid=fetchpanel] button.go'); W(host,'[data-testid=fetchpanel] .okmsg, [data-testid=fetchpanel] .err',60000)
    fm=host.inner_text('[data-testid=fetchpanel] .okmsg, [data-testid=fetchpanel] .err')   # this test machine has no internet: the server-side fetch may report that
    ok('new added' in fm or 'HTTP 502' in fm, 'fetch online goes through the game server: '+fm)
    host.click('button:has-text("Open the lobby")'); W(host,'.pillcode'); room=host.inner_text('.pillcode').split()[-1]
    q0=host.evaluate('window.__mct.room.script.qs.map(q=>q.id)'); host.click('button:has-text("Shuffle Questions")'); time.sleep(0.6)
    q1=host.evaluate('window.__mct.room.script.qs.map(q=>q.id)'); ok(q0!=q1 and len(q1)==5, 'Shuffle Questions in lobby redraws the queue')
    players=[]
    for k,n in enumerate(NAMES):
        p=b.new_context(bypass_csp=True, viewport={'width':390,'height':844}, is_mobile=True).new_page(); p.on('pageerror',lambda e,k=k: errs.append(f'p{k} '+str(e)))
        p.goto(f'{BASE}?debug=1#join-{room}'); W(p,'text=Who are you?'); p.click(f'.nm:has-text("{n}")'); p.click(f'.tp.t{TEAMS[k]}'); p.click('button:has-text("Join the game")'); W(p,"text=You're in!"); players.append(p)
    host.wait_for_function("Object.keys(window.__mct.room.view().players).length===3", timeout=15000)
    host.click('button:has-text("Start the game")')
    shown=[]
    for i in range(5):
        host.wait_for_function(f"window.__mct.room.view().phase==='question' && window.__mct.room.view().q.i=={i}", timeout=40000)
        q=host.evaluate('window.__mct.room.view().q'); shown.append(q['qid']); key=host.evaluate(f'window.__mct.room.script.key["{q["qid"]}"]')
        if i==1:
            host.click('button:has-text("Add Player / Team")'); host.fill('[aria-label="New player name"]','Late Larry'); host.fill('[aria-label="Starting points for new player"]','300'); host.click('[data-testid=addpanel] button:has-text("Add player")')
            host.wait_for_function("Object.values(window.__mct.room.view().players).some(p=>p.name==='Late Larry' && p.score===300)", timeout=8000)
            ok(host.evaluate('window.__mct.room.view().phase')=='question', 'added Late Larry (300 pts) mid-question; question still running')
            host.fill('[aria-label="New team name"]','Late Lions'); host.click('[data-testid=addpanel] button:has-text("Add team")')
            host.wait_for_function("window.__mct.room.view().teams.length===3", timeout=8000); ok(True, 'added a new team mid-game')
            players[2].wait_for_function("window.__mctp.view().teams.length===3", timeout=8000); ok(True, 'players see the new team (signed organiser event accepted)')
            host.click('button:has-text("Add Player / Team")')
        for k,p in enumerate(players):
            p.wait_for_function(f"window.__mctp.view().phase==='question' && window.__mctp.view().q.i=={i}", timeout=20000)
            if q['risk'] and k==0: p.click('.riskbtn')
            p.click(f".opt >> nth={key['index'] if k!=1 else (key['index']+1)%len(q['options'])}")
        host.wait_for_function(f"!!window.__mct.room.view().reveal && window.__mct.room.view().q.i=={i}", timeout=30000)
        if i==1:
            before=host.evaluate('window.__mct.room.script.qs.map(q=>q.id)'); sc0=json.dumps(host.evaluate('window.__mct.room.view().scores'))
            host.click('button:has-text("Shuffle Questions")'); time.sleep(0.8)
            after=host.evaluate('window.__mct.room.script.qs.map(q=>q.id)')
            ok(after[:2]==before[:2] and after[2:]!=before[2:] and json.dumps(host.evaluate('window.__mct.room.view().scores'))==sc0, 'mid-game Shuffle: upcoming redrawn, shown questions and scores kept')
            players[0].wait_for_function(f"window.__mctp.script.v=={host.evaluate('window.__mct.room.script.v')}", timeout=8000); ok(True,'players received the reshuffled (signed) script')
        if q['risk']:
            v=host.evaluate('window.__mct.room.view().reveal'); pa=v['pts']; pids=host.evaluate("Object.fromEntries(Object.entries(window.__mct.room.view().players).map(([id,p])=>[p.name,id]))")
            ok(v['detail'][pids['Anjum Banu']].get('risk') and pa[pids['Anjum Banu']]>200, f"Double-or-Nothing right = {pa[pids['Anjum Banu']]} (doubled)")
    host.wait_for_function("window.__mct.room.view().phase==='final'", timeout=40000); ok(True,'final results appeared automatically')
    played=host.evaluate("JSON.parse(localStorage.getItem('playedQuizIds')||'[]')"); allq=host.evaluate('window.__mct.room.script.qs.map(q=>q.id)')
    ok(set(allq)<=set(played), f'played history has all {len(allq)} shown questions')
    host.click('button:has-text("Play again")'); host.wait_for_function("window.__mct.room.view().phase==='lobby'", timeout=10000)
    g2=host.evaluate('window.__mct.room.script.qs.map(q=>q.id)'); ok(len(g2)==5 and not set(g2)&set(played), 'next game: 5 new questions, none repeated')
    ok(host.evaluate("Object.keys(window.__mct.room.view().players).length")>=3, 'players carried into the next game')
    # hard reset
    host.evaluate("localStorage.removeItem('mct-session')"); host.reload(); LOGIN(host); W(host,'.hostcard',30000); host.click('.hostcard:has-text("Trivia Quiz")'); W(host,'text=Set up the game')
    before=host.evaluate("JSON.parse(localStorage.getItem('playedQuizIds')||'[]')"); np=len(before)
    host.click('button:has-text("Reset & load fresh questions")'); W(host,'.warnpanel'); host.screenshot(path=f'{S}/5_reset_confirm.png')
    host.click('button:has-text("Yes, delete and load fresh ones")'); host.wait_for_selector('text=deleted for good', timeout=40000)
    msg=host.inner_text('.okmsg'); retired=set(host.evaluate("JSON.parse(localStorage.getItem('mctRetiredIds')||'[]')")); playedN=len(host.evaluate("JSON.parse(localStorage.getItem('playedQuizIds')||'[]')"))
    ok(set(before)<=retired and playedN==0, f'hard reset: {np} played questions deleted for good, history cleared. "{msg}"')
    bankq=host.evaluate('(()=>{const ids=new Set(JSON.parse(localStorage.getItem("mctRetiredIds")));return JSON.parse(localStorage.getItem("mct-online-bank")||"[]").filter(q=>ids.has(q.id)).length})()')
    ok(bankq==0, 'deleted questions removed from the stored question file')
    b.close()
print('page errors:', errs or 'none'); print(sum(r.startswith('PASS') for r in res),'passed,',sum(r.startswith('FAIL') for r in res),'failed')
