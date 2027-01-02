# Lobby chat in the browser: a guest opens the chat on the home page and posts; the organiser sees it on the
# dashboard, deletes and mutes; markup shows as text; the guest sees the mute.
import time, os
from playwright.sync_api import sync_playwright
BASE=os.environ.get('BASE','http://localhost:8787/'); PW=os.environ.get('PW',__import__('os').environ.get('PW','ci-only-test-password')); S='/tmp/raxy-shots/after'
fails=0
def ok(c,m):
    global fails; print(('PASS ' if c else 'FAIL ')+m); fails+=0 if c else 1
with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    o=b.new_context(bypass_csp=True, viewport={'width':1366,'height':900}).new_page(); errs=[]
    o.on('pageerror', lambda e: errs.append(str(e)))
    o.goto(BASE); o.click('text=Organiser login'); o.wait_for_selector('#opw, .hostcard', timeout=20000)
    if not o.locator('.hostcard').count(): o.fill('#opw',PW); o.click('button:has-text("Unlock")')
    o.wait_for_selector('.adminbtn', timeout=20000); o.click('.adminbtn'); o.click('.adminnav [data-sec=chat]')   # lobby chat moderation lives in Admin › Lobby chat
    o.wait_for_selector('.hostchat .conn:has-text("Live")', timeout=20000); ok(True,'organiser admin has the chat with moderation')
    o.click('.modbar button:has-text("Clear")'); o.click('button:has-text("Clear for everyone")')
    o.select_option('.modbar select','0'); time.sleep(0.4)
    g=b.new_context(bypass_csp=True, viewport={'width':390,'height':844}, is_mobile=True, has_touch=True).new_page(); g.on('pageerror', lambda e: errs.append(str(e)))
    g.goto(BASE); g.wait_for_selector('.chatcard.closed'); ok(g.locator('.chatcard.closed button:has-text("Open chat")').count()==1, 'home page: chat starts closed (no socket until opened)')
    g.click('.chatcard.closed button'); g.wait_for_selector('.chatcard .conn:has-text("Live")', timeout=15000)
    g.fill('.chatname','Asha'); g.fill('.chattext','Hello from my phone 👋'); g.click('.chatform button')
    o.wait_for_selector('.hostchat .chatlist li:has-text("Hello from my phone")', timeout=8000); ok(True,'organiser sees the guest line live')
    g.fill('.chattext','<b>bold?</b> <script>x</script>'); g.click('.chatform button'); time.sleep(0.8)
    ok(g.locator('.chatlist b:has-text("bold?")').count()==0 and g.locator('.chatlist li:has-text("<b>bold?</b>")').count()==1, 'markup shows as plain text')
    g.fill('.chattext','visit www.spam.com'); g.click('.chatform button'); g.wait_for_selector('.chaterr', timeout=5000)
    ok('Links' in g.inner_text('.chaterr'), 'a link is refused with a clear message')
    o.fill('.hostchat .chattext','Welcome everyone!'); o.click('.hostchat .chatform button')
    g.wait_for_selector('.chatlist li.org:has-text("Welcome everyone!")', timeout=8000); ok('organiser' in g.inner_text('.chatlist li.org').lower(), 'organiser lines are labelled Organiser for guests')
    o.click('.hostchat .chatlist li:has-text("<b>bold?</b>") button:has-text("Delete")')
    g.wait_for_function("![...document.querySelectorAll('.chatlist li')].some(l=>l.textContent.includes('<b>bold?</b>'))", timeout=8000); ok(True,'a deleted line disappears for the guest')
    o.screenshot(path=f'{S}/9_dashboard_chat.png', full_page=True)
    o.click('.hostchat .chatlist li:has-text("Hello from my phone") button:has-text("Mute 10 min")')
    g.wait_for_selector('.chatnote.bad', timeout=8000); ok('muted' in g.inner_text('.chatnote.bad'), 'the guest sees they are muted: '+g.inner_text('.chatnote.bad'))
    ok(g.locator('.chattext').is_disabled(), 'a muted guest cannot type')
    o.wait_for_selector('.mutechip'); o.click('.mutechip button:has-text("Unmute")')
    g.wait_for_function("!document.querySelector('.chatnote.bad')", timeout=8000); ok(not g.locator('.chattext').is_disabled(), 'unmute: the guest can type again')
    g.screenshot(path=f'{S}/10_home_chat_phone.png', full_page=True)
    o.select_option('.modbar select','3')
    ok(not errs, 'page errors: '+(';'.join(errs) or 'none'))
    b.close()
print(f"{fails} failed")
