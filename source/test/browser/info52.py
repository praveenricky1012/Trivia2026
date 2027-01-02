# Information pages, Help form and organiser inbox: the "New here?" boxes and How to play links on the home page,
# the footer on every page, each information page (How it works, How to play, FAQ, What's new, Help, Privacy),
# readable text in every theme, phones without sideways scrolling, and a Help message travelling from a guest's
# form to the organiser's inbox, where it is marked done, moved back and deleted. Markup in a message stays text.
import time, os, random, json
from playwright.sync_api import sync_playwright
VERSION = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'package.json')))['version']
BASE='http://localhost:8787/'; PW=os.environ.get('PW','ci-only-test-password')
S='/tmp/raxy-shots/52'; os.makedirs(S, exist_ok=True); res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
W=lambda p,sel,t=20000: p.wait_for_selector(sel, timeout=t)
NET={'cf-connecting-ip': '198.51.100.%d' % random.randint(1,250)}   # this run's own network, so the Help form's per-network limit starts fresh
PAGES=[('about','How it works'),('how-to-play','How to play'),('faq','FAQ'),('whats-new',"What's new"),('help','Help & feedback'),('privacy','Privacy & safety')]
SCAN="""()=>{const L=(c)=>{const m=c.match(/[\\d.]+/g);if(!m)return null;let [r,g,b,a]=m.map(Number);if(c.startsWith('color(srgb')){r*=255;g*=255;b*=255}return {r,g,b,a:a==null?1:a}};
const lum=({r,g,b})=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
const mix=(t,u)=>({r:t.r*t.a+u.r*(1-t.a),g:t.g*t.a+u.g*(1-t.a),b:t.b*t.a+u.b*(1-t.a),a:1});
const bgOf=(el)=>{let ls=[];for(let e=el;e;e=e.parentElement){const cs=getComputedStyle(e);if(cs.backgroundImage!=='none'&&!/gradient/.test(cs.backgroundImage))return null;const c=L(cs.backgroundColor);if(c&&c.a>0){ls.push(c);if(c.a>=1)break}}
 let base=L(getComputedStyle(document.documentElement).backgroundColor)||{r:255,g:255,b:255,a:1};for(let i=ls.length-1;i>=0;i--)base=mix(ls[i],base);return base};
const out=[];for(const el of document.querySelectorAll('body *')){const txt=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join('');if(!txt)continue;
 const r=el.getBoundingClientRect();if(!r.width||!r.height)continue;const cs=getComputedStyle(el);if(cs.visibility==='hidden'||+cs.opacity<.5||el.closest('[disabled],:disabled,[aria-hidden=true]'))continue;
 if(cs.webkitTextFillColor==='rgba(0, 0, 0, 0)')continue;const fg=L(cs.color),bg=bgOf(el);if(!fg||!bg)continue;const f=mix(fg,bg);
 const a=lum(f),b=lum(bg),cr=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);const big=parseFloat(cs.fontSize)>=24||(parseFloat(cs.fontSize)>=18.6&&+cs.fontWeight>=700);
 if(cr<(big?3:4.5))out.push(txt.slice(0,24)+' '+cr.toFixed(2))}return out}"""
def ctx(b, **kw): return b.new_context(bypass_csp=True, extra_http_headers=NET, **kw)

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}),args=['--no-sandbox'])
    c=ctx(b, viewport={'width':1280,'height':900}); p=c.new_page(); p.on('pageerror',lambda e: errs.append(str(e)))
    p.goto(BASE); W(p,'.landing')
    # ---- home page
    ok(p.locator('.infohub .hubcards .card').count()==3, 'home page ends with three "New here?" boxes (how it works, what\'s new, help)')
    TILES=p.evaluate("[...document.querySelectorAll('.gtile')].map(e=>[...e.classList].find(c=>c.startsWith('g-')).slice(2))")
    ok(len(TILES)>=8 and p.locator('.gtile .howlink').count()==len(TILES), f'every game tile ({len(TILES)}) has a How to play link')
    p.click('.g-tank .howlink'); W(p,'#play-tank'); time.sleep(0.5)
    top=p.evaluate("document.getElementById('play-tank').getBoundingClientRect().top")
    ok('#how-to-play:tank' in p.url and 0<=top<200, f'Tank Fire\'s link opens How to play at Tank Fire (section top {round(top)} px)')
    # ---- footer on every page
    links=p.locator('footer .fcol a, footer .fcol button'); n=links.count()
    ok(n==11 and 'Developed by Praveen' in p.inner_text('footer'), f'the footer has {n} links in Play, Learn and Help, and the credit line')
    for label,want in [('How it works','How it works'),('FAQ','FAQ'),('Report a problem','Help & feedback'),('Privacy & safety','Privacy & safety'),('What’s new',"What's new")]:
        p.click(f'footer .fcol a:has-text("{label}")'); W(p,'.infobody h1'); time.sleep(0.2)
        ok(want in p.inner_text('.infobody h1') and want in p.title(), f'footer "{label}" opens {want} (title "{p.title()}")')
    p.click('footer .fcol button:has-text("Join a game")'); W(p,'.landing'); ok(p.locator('#rc').count()==1, 'footer "Join a game" goes back to the room-code box')
    # ---- each page
    for pid,title in PAGES:
        p.goto(BASE+'#'+pid); W(p,'.infobody h1'); time.sleep(0.2)
        cur=p.get_attribute('.infotabs a[aria-current=page]','href')
        ok(title in p.inner_text('.infobody h1') and cur=='#'+pid and p.locator('.infobody h2, .infobody .faq').count()>=1, f'{title}: heading, its tab marked as the current page, sections (or questions)')
    p.goto(BASE+'#how-to-play'); W(p,'.gamehow')
    secs=[p.get_attribute(f'.gamehow >> nth={i}','id') for i in range(p.locator('.gamehow').count())]
    missing=[g for g in TILES+['daily'] if 'play-'+g not in secs]
    ok(not missing and p.locator('.gamehow .keytable').count()==len(secs), f'How to play covers every game on the home page and the Daily Challenge ({len(secs)}), each with a controls table {missing or ""}')
    p.goto(BASE+'#faq'); W(p,'.faq')
    nq=p.locator('.faq').count(); p.click('.faq summary >> nth=2'); op=p.evaluate("document.querySelectorAll('.faq')[2].open")
    p.focus('.faq summary >> nth=3'); p.keyboard.press('Enter'); op2=p.evaluate("document.querySelectorAll('.faq')[3].open")
    ok(nq>=12 and op and op2, f'{nq} FAQ answers open with a click or the keyboard')
    p.goto(BASE+'#whats-new'); W(p,'.news')
    ok(p.locator('.news > li').count()>=6 and ('v'+VERSION) in p.inner_text('.news > li >> nth=0'), 'What\'s new lists the updates, newest first')
    p.goto(BASE+'#about'); W(p,'.infobody'); p.click('.backhome .link'); W(p,'.landing'); ok(True, '"Back to the games" returns home')
    # ---- every theme: readable text on the information pages
    for t in ['classic','retro','neon','day']:
        p.evaluate(f"localStorage.setItem('raxy-theme','{t}')")
        bad=[]
        for pid in ['how-to-play','faq','help','privacy']:
            p.goto(BASE+'#'+pid); W(p,'.infobody h1'); time.sleep(0.2); p.set_viewport_size({'width':1280,'height':5000}); time.sleep(0.2)
            bad+= [pid+': '+x for x in p.evaluate(SCAN)]; p.set_viewport_size({'width':1280,'height':900})
        ok(not bad, f'{t}: text on How to play, FAQ, Help and Privacy stands out from its background {bad[:5] or ""}')
    p.evaluate("localStorage.removeItem('raxy-theme')")
    # ---- phone: no sideways scrolling
    ph=ctx(b, viewport={'width':320,'height':640}, is_mobile=True).new_page(); wide=[]
    for pid,_ in PAGES:
        ph.goto(BASE+'#'+pid); W(ph,'.infobody h1'); time.sleep(0.2)
        if ph.evaluate("document.documentElement.scrollWidth>innerWidth+1"): wide.append(pid)
    ph.goto(BASE); W(ph,'.landing'); time.sleep(0.3)
    if ph.evaluate("document.documentElement.scrollWidth>innerWidth+1"): wide.append('home')
    ok(not wide, f'on a 320 px phone no page scrolls sideways {wide or ""}');
    ph.goto(BASE+'#help'); W(ph,'.helpform'); ph.screenshot(path=f'{S}/phone_help.png', full_page=True); ph.context.close()
    # adding games: copies of a tile stand in for new games; the grid must re-flow with equal tiles and no overflow
    ADD="(n)=>{const ul=document.querySelector('.gtiles');for(let i=0;i<n;i++){const li=ul.lastElementChild.cloneNode(true);ul.appendChild(li)}return ul.children.length}"
    SHAPE="""()=>{const t=[...document.querySelectorAll('.gtiles>li')].map(e=>e.getBoundingClientRect());const rows=[...new Set(t.map(r=>Math.round(r.top)))];
      const last=t[t.length-1],first=t[0];return {n:t.length,rows:rows.length,firstW:Math.round(first.width),lastW:Math.round(last.width),over:document.documentElement.scrollWidth>innerWidth+1,
      gapOk:t.length<2||Math.abs((t[1].left-first.right)-(parseFloat(getComputedStyle(document.querySelector('.gtiles')).columnGap)))<2}}"""
    for w,add in [(390,1),(390,2),(1280,1),(1280,3),(1920,5)]:
        q=ctx(b, viewport={'width':w,'height':900}).new_page(); q.goto(BASE); W(q,'.gtiles'); n=q.evaluate(ADD, add); time.sleep(0.3); sh=q.evaluate(SHAPE)
        if w==390 and n%2: good=not sh['over'] and sh['lastW']>sh['firstW']*1.8   # an odd last game spans the row on phones
        else: good=not sh['over'] and abs(sh['lastW']-sh['firstW'])<=2 and sh['gapOk']
        ok(good, f'{n} games at {w} px: {sh["rows"]} rows, tiles {sh["firstW"]} px (last {sh["lastW"]} px), even gaps, no sideways scrolling')
        q.context.close()
    # ---- the Help form
    p.goto(BASE+'#help:idea'); W(p,'.helpform')
    ok(p.is_checked('input[name=kind][value=idea]') and 'Your idea' in p.inner_text('label[for=fb-text]'), 'a "Send an idea" link opens the form with Idea picked')
    opts=p.evaluate("[...document.querySelectorAll('#fb-topic option')].map(o=>o.value)"); nogame=[g for g in TILES+['daily'] if g not in opts]
    ok(not nogame, f'every game can be picked in the Help form {nogame or ""}')
    ok(p.evaluate("(()=>{const h=document.querySelector('.hpfield');const r=h.getBoundingClientRect();return h.getAttribute('aria-hidden')==='true'&&document.getElementById('fb-web').tabIndex===-1&&(r.right<0||r.width<=1)})()"), 'the bot trap is hidden from people, screen readers and the keyboard')
    p.click('button:has-text("Send message")'); W(p,'.helpform .err'); ok('at least 10 characters' in p.inner_text('.helpform .err'), 'an empty message is caught before sending')
    p.click('label.fbkind:has-text("Something is broken")'); p.select_option('#fb-topic','ludo')
    text='Dice stuck after a six <img src=x onerror="window.__xss=1"> in the Friday game '+str(random.randint(1000,9999))
    p.fill('#fb-text', text); p.fill('#fb-room','friday-99'); p.fill('#fb-mail','not an email')
    time.sleep(2.7); p.click('button:has-text("Send message")'); W(p,'.helpform .err')
    ok("doesn't look right" in p.inner_text('.helpform .err'), 'the server explains a wrong email address')
    p.fill('#fb-mail','asha@example.com'); p.click('button:has-text("Send message")'); W(p,'.sentnote', 15000)
    ok('Thanks' in p.inner_text('.sentnote') and 'asha@example.com' in p.inner_text('.sentnote'), 'the message is sent: thanks, and where a reply will go')
    p.screenshot(path=f'{S}/help_sent.png')
    # ---- the organiser's inbox
    o=ctx(b, viewport={'width':1360,'height':950}).new_page(); o.on('pageerror',lambda e: errs.append('org '+str(e)))
    o.goto(BASE); o.click('text=Organiser login'); W(o,'#opw, .hostcard')
    if not o.locator('.hostcard').count(): o.fill('#opw',PW); o.click('button:has-text("Unlock")')
    W(o,'.hostcard',30000); W(o,'.inboxchip',15000); chip=o.inner_text('.inboxchip')
    o.click('.inboxchip'); W(o,'.inbox .fbmsg',15000)
    seen=o.evaluate("(()=>{const r=document.getElementById('inboxh').getBoundingClientRect();return r.top>=0&&r.top<innerHeight})()")
    ok('new' in chip and seen and o.locator('.adminnav [data-sec=inbox].on').count()==1, f'a "{chip}" button on the dashboard opens Admin › Inbox')
    card=o.locator('.inbox .fbmsg', has_text=text[-4:]).first
    ok(card.count()==1, 'the organiser\'s Inbox has the new message')
    ct=card.inner_text()
    ok('Problem' in ct and 'Ludo' in ct and 'FRIDAY-99' in ct and 'asha@example.com' in ct and 'Chrome' in ct, 'it shows the kind, game, room code, reply email and device')
    ok('<img src=x' in ct and o.evaluate("!window.__xss && !document.querySelector('.inbox img')"), 'markup in a message shows as text and never runs')
    ok(o.locator('.inboxbadge').count()==1 and 'new' in o.inner_text('.inboxbadge'), f'a badge counts new messages ("{o.inner_text(".inboxbadge")}")')
    ok(o.locator('.adminnav [data-sec=inbox] .navbadge').count()==1, 'the Admin menu shows the new-message count next to Inbox')
    ok(card.locator('a[href^="mailto:"]').count()==1, 'Reply to opens an email to the sender')
    o.screenshot(path=f'{S}/inbox.png')
    card.locator('button:has-text("Mark done")').click(); time.sleep(0.8)
    ok(o.locator('.inbox .fbmsg', has_text=text[-4:]).count()==0, 'Mark done takes it out of New')
    o.click('.inboxtabs button:has-text("Done")'); time.sleep(0.8); card=o.locator('.inbox .fbmsg', has_text=text[-4:]).first
    ok(card.count()==1 and '✓ Done' in card.inner_text(), 'it is listed under Done')
    card.locator('button:has-text("Move to New")').click(); time.sleep(0.8)
    o.click('.inboxtabs button:has-text("New")'); time.sleep(0.8); card=o.locator('.inbox .fbmsg', has_text=text[-4:]).first
    ok(card.count()==1, 'Move to New brings it back')
    card.locator('button:has-text("Delete")').click(); ok(card.locator('.confirm').count()==1, 'Delete asks to confirm first')
    card.locator('.confirm button:has-text("Delete")').click(); time.sleep(0.8)
    o.click('.inboxtabs button:has-text("All")'); time.sleep(0.8)
    ok(o.locator('.inbox .fbmsg', has_text=text[-4:]).count()==0, 'Delete removes it for good')
    # ---- guests can't read it
    g=ctx(b).new_page(); g.goto(BASE); W(g,'.landing')
    st=g.evaluate("fetch('/api/feedback?status=all',{credentials:'same-origin'}).then(r=>r.status)")
    ok(st==401, f'a guest asking for the inbox is refused ({st})')
    ok(not errs, f'no page errors {errs[:3]}')
    b.close()
print(f"{sum(r.startswith('PASS') for r in res)} passed, {sum(r.startswith('FAIL') for r in res)} failed")
