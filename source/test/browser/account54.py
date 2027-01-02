# Organiser admin, account and site switches in the browser: the ⚙️ Admin area (a menu of separate sections: Overview,
# Inbox, Lobby chat, Announcements, Site controls, Security, Activity log) apart from the hosting dashboard;
# "Forgot password?" on the login page; setting the backup password and hint in Security (with the hint warning);
# signing in with the backup password and setting a new organiser password (other devices signed out); the Activity
# log (sign-ins, method, time, actions, per-day usage); pausing a game (its tile shows Paused and its rooms turn players
# away) and maintenance mode (players see the notice, help pages stay open, the organiser keeps full access).
# Everything is put back at the end.
import time, os, random
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'; PW=os.environ.get('PW','ci-only-test-password')
S='/tmp/raxy-shots/54'; os.makedirs(S, exist_ok=True); res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
NET={'cf-connecting-ip': '198.51.100.%d' % random.randint(1,250)}
BK='Backup-'+''.join(random.choice('abcdefghjkmnpqrstuvwxyz23456789') for _ in range(6))
SECTIONS=['Overview','Inbox','Lobby chat','Announcements','Site controls','Security','Activity log']
def ctx(b, **kw): return b.new_context(bypass_csp=True, extra_http_headers=NET, **kw)
def login_page(p, password):
    p.goto(BASE); W(p,'.landing, .maintpage'); p.click('text=Organiser login'); W(p,'#opw, .hostcard')
    if p.locator('.hostcard').count(): return
    p.fill('#opw', password); p.click('button:has-text("Unlock")'); W(p,'.hostcard',30000)
def adm(p, sec, sel):   # open an Admin section (from the dashboard or from another section)
    if not p.locator('.adminpage').count(): p.click('.adminbtn'); W(p,'.adminnav')
    p.click(f'.adminnav [data-sec={sec}]'); W(p, sel, 20000)
def dash(p):            # back to the hosting dashboard
    if p.locator('.adminpage').count(): p.click('.adminhead button:has-text("Back to the dashboard")')
    W(p,'.hostcard')
def save_switches(o):
    o.click('.sitectl button:has-text("Save changes")'); W(o,'.sitectl .okmsg'); time.sleep(0.8)

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}),args=['--no-sandbox'])
    try:
        g=ctx(b, viewport={'width':390,'height':844}, is_mobile=True).new_page(); g.on('pageerror',lambda e: errs.append('guest '+str(e)))
        g.goto(BASE); W(g,'.landing'); g.click('text=Organiser login'); W(g,'#opw'); g.click('button:has-text("Forgot password?")'); W(g,'.forgot')
        ok('No backup password has been set' in g.inner_text('.forgot'), 'Forgot password? says when no backup password exists')
        # ---- the dashboard hosts games; ⚙️ Admin is a separate area with a menu
        o=ctx(b, viewport={'width':1360,'height':950}).new_page(); o.on('pageerror',lambda e: errs.append('org '+str(e)))
        login_page(o, PW)
        ok(o.locator('.dash .acct, .dash .sitectl, .dash .inbox, .dash .hostchat, .dash .annform').count()==0 and o.locator('.adminbtn').count()==1, 'the dashboard only hosts games; an ⚙️ Admin button leads to the rest')
        o.click('.adminbtn'); W(o,'.admoverview .admtile')
        names=[x.strip() for x in o.locator('.adminnav button').all_inner_texts()]
        ok(len(names)==len(SECTIONS) and all(SECTIONS[i] in names[i] for i in range(len(SECTIONS))), f'Admin has its own menu: {", ".join(SECTIONS)}')
        ok(o.locator('.admoverview .admtile').count()==6 and o.get_attribute('.adminnav [data-sec=overview]','aria-current')=='page', 'it opens on an Overview with a tile per section')
        o.click('.admtile:has-text("Activity log")'); W(o,'.acct .acctstats')
        ok(o.locator('.adminbody > *').count()==1 and o.locator('.adminbody .sitectl, .adminbody .inbox').count()==0, 'a tile opens its section on its own screen')
        ok(o.locator('.visits .mtag.password').count()>=1 and 'this session' in o.inner_text('.visits'), 'Activity log lists this sign-in with the organiser password')
        # ---- Security: backup password and hint
        adm(o,'security','#bk-cur')
        o.fill('#bk-cur', PW); o.fill('#bk-new', BK); o.fill('#bk-again', BK); o.fill('#bk-hint', BK[0]+'×'*(len(BK)-1))
        ok('1 character' in o.inner_text('.acct .warnline'), 'the hint warning appears while typing')
        o.click('.acct button:has-text("Save backup password")'); W(o,'.acct .okmsg')
        ok('Backup password set' in o.inner_text('.acct .okmsg'), 'the backup password is saved')
        o.screenshot(path=f'{S}/security.png', full_page=True)
        g.reload(); W(g,'.landing'); g.click('text=Organiser login'); W(g,'#opw'); g.click('button:has-text("Forgot password?")'); W(g,'.forgot')
        ok('Use your backup password' in g.inner_text('.forgot') and BK[0]+'×' in g.inner_text('.forgot'), 'the login page now points to the backup password and shows the hint')
        g.screenshot(path=f'{S}/forgot.png')
        # ---- signing in with the backup password, setting a new organiser password
        k=ctx(b, viewport={'width':1280,'height':900}).new_page(); k.on('pageerror',lambda e: errs.append('backup '+str(e)))
        login_page(k, BK)
        ok('signed in with the backup password' in k.inner_text('.dash').replace('\n',' '), 'a backup sign-in shows a banner asking for a new organiser password')
        k.click('.dash button:has-text("Set a new organiser password")'); W(k,'#pw-cur')
        ok(k.get_attribute('.adminnav [data-sec=security]','aria-current')=='page', 'the banner opens Admin › Security')
        k.fill('#pw-cur', BK); k.fill('#pw-new', PW); k.fill('#pw-again', PW); k.click('.acct button:has-text("Set the new password")'); W(k,'.acct .okmsg',15000)
        ok('Password changed' in k.inner_text('.acct .okmsg'), 'the new organiser password is set with the backup password')
        time.sleep(0.5)
        ok(o.evaluate("fetch('/api/account',{credentials:'same-origin'}).then(r=>r.status)")==401, 'the other organiser device was signed out')
        k.reload(); W(k,'.landing'); k.click('text=Organiser login'); W(k,'#opw, .hostcard',20000)
        ok(k.locator('#opw').count()==0 and k.locator('.hostcard').count()>=1, 'this device stays signed in after the change (no password asked after a reload)')
        adm(k,'activity','.acct .evlog li'); log=k.inner_text('.acct .evlog')
        ok('reset using the backup password' in log and 'Backup password set' in log and k.locator('.visits .mtag.backup').count()>=1, 'the account log shows the reset, the backup being set and the backup sign-in')
        ok(k.locator('.usage tbody tr').count()==14 and k.locator('.usage tbody tr').first.inner_text().split('\t')[1].strip()!='0', 'time spent per day: 14 days, today counted')
        k.screenshot(path=f'{S}/activity.png', full_page=True)
        o=k   # carry on as the organiser on this device
        # ---- pausing a game
        adm(o,'site','#sw-ludo'); o.click('#sw-ludo'); save_switches(o)
        ok('Paused' in o.inner_text('.gameswitches'), 'Ludo switched to Paused in Admin › Site controls')
        dash(o); ok(o.locator('.hostcard.g-ludo .pausedtag').count()==1, 'the organiser sees Paused on the Ludo card')
        g.goto(BASE); W(g,'.gtile.g-ludo')
        ok('paused' in g.get_attribute('.gtile.g-ludo','class') and 'Paused by the organiser' in g.inner_text('.gtile.g-ludo'), 'players see the Ludo tile marked Paused')
        o.click('.hostcard:has-text("Ludo")'); W(o,'.board-room .pillcode',20000); code=o.inner_text('.board-room .pillcode').split()[-1]
        g.goto(BASE+'#join-'+code); W(g,'.pausedroom',20000)
        ok('Ludo is paused' in g.inner_text('.pausedroom'), f'a player opening Ludo room {code} is told the game is paused')
        g.screenshot(path=f'{S}/paused_room.png')
        o.click('button:has-text("Close room")'); W(o,'.hostcard',20000)
        # ---- maintenance mode
        adm(o,'site','#sw-maint'); o.click('#sw-maint'); o.fill('#maint-msg','Back at 6 pm with new games!'); save_switches(o)
        adm(o,'overview','.admtile'); tile=o.locator('.admtile:has-text("Site controls")')
        ok('Maintenance mode is ON' in tile.inner_text() and 'alert' in tile.get_attribute('class'), 'the Overview flags maintenance mode on the Site controls tile')
        o.screenshot(path=f'{S}/overview.png', full_page=True)
        dash(o); ok('Maintenance mode is on' in o.inner_text('.dash').replace('\n',' '), 'the dashboard says maintenance mode is on')
        g.goto(BASE); W(g,'.maintpage',20000)
        ok('Back at 6 pm with new games!' in g.inner_text('.maintpage') and g.locator('#rc').count()==0, 'players see the maintenance notice and message instead of the home page')
        g.screenshot(path=f'{S}/maintenance.png')
        g.goto(BASE+'#daily'); W(g,'.maintpage'); ok(True, 'the Daily Challenge shows the maintenance notice')
        g.goto(BASE+'#faq'); W(g,'.faq'); ok(g.locator('.maintpage').count()==0, 'help pages still open during maintenance')
        o.goto(BASE); W(o,'.orgmaint',15000); ok(o.locator('.landing').count()==1 and o.locator('.maintpage').count()==0, 'the organiser still sees the home page, with a maintenance note')
        # ---- a phone: the Admin menu scrolls sideways, nothing else does
        m=ctx(b, viewport={'width':360,'height':740}, is_mobile=True).new_page(); login_page(m, PW); m.click('.adminbtn'); W(m,'.admoverview')
        ok(not m.evaluate("document.documentElement.scrollWidth>innerWidth+1") and m.evaluate("getComputedStyle(document.querySelector('.adminnav')).flexDirection")=='row', 'on a phone the Admin menu becomes a row that scrolls, and the page does not scroll sideways')
        m.screenshot(path=f'{S}/phone_admin.png'); m.context.close()
        # ---- readable in the themes
        SCAN=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'info52.py')).read().split('SCAN="""',1)[1].split('"""',1)[0]
        SEL={'overview':'.admtile','site':'.gameswitches','security':'#pw-cur','activity':'.acct .acctstats','inbox':'.inboxtabs'}
        for t in ['classic','day','retro','neon']:
            for pg in (o,g): pg.evaluate(f"localStorage.setItem('raxy-theme','{t}')")
            o.goto(BASE); W(o,'.landing'); o.click('text=Organiser login'); W(o,'.hostcard',20000); bad=[]
            for sec,sel in SEL.items():
                adm(o, sec, sel); o.set_viewport_size({'width':1360,'height':5000}); time.sleep(0.3); bad+=[sec+': '+x for x in o.evaluate(SCAN)]; o.set_viewport_size({'width':1360,'height':950})
            g.goto(BASE); W(g,'.maintpage'); bad+=g.evaluate(SCAN)
            ok(not bad, f'{t}: every Admin section and the maintenance notice are readable {bad[:5] or ""}')
        for pg in (o,g): pg.evaluate("localStorage.removeItem('raxy-theme')")
    finally:
        # put everything back: test password, no backup, every switch off
        rq=pw.request.new_context(base_url=BASE, extra_http_headers={'origin':BASE.rstrip('/'),'cf-connecting-ip':'198.51.100.251'})
        r=rq.post('/api/login', data={'password':PW}); restored=False
        if r.ok:
            csrf=r.json()['csrf']
            a=rq.post('/api/settings', data={'maintenance':False,'off':[]}, headers={'x-csrf-token':csrf})
            rq.post('/api/account/backup', data={'current':PW,'remove':True}, headers={'x-csrf-token':csrf})
            restored=a.ok
        print('restored' if restored else 'COULD NOT RESTORE'); ok(restored, 'put back: test password, no backup, every switch off')
        rq.dispose()
    ok(not errs, f'no page errors {errs[:3]}')
    b.close()
print(f"{sum(r.startswith('PASS') for r in res)} passed, {sum(r.startswith('FAIL') for r in res)} failed")
