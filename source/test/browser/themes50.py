# Site themes and music: the theme picker in the header (four themes, keyboard and screen-reader friendly), the choice
# saved on the device, readable colours in every theme (text against what is behind it), and the music: nothing before
# the first tap, the party song on the home page, the quiz song in the Daily Challenge, and the music switch.
import time, os
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'
S='/tmp/raxy-shots/50'; os.makedirs(S, exist_ok=True); res=[]; errs=[]
def ok(c,m): res.append(('PASS ' if c else 'FAIL ')+m); print(res[-1], flush=True)
THEMES=['classic','retro','neon','day']
# counts the notes the page starts (every sound and every note of music is an oscillator or a noise burst)
HOOK="""(()=>{window.__notes=0;const o=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...a){window.__notes++;return o.apply(this,a)};})();"""
CR="""(pairs)=>{const cs=getComputedStyle(document.documentElement);const hex=(v)=>{const c=document.createElement('i');c.style.color=v;document.body.appendChild(c);const m=getComputedStyle(c).color.match(/[\\d.]+/g).map(Number);c.remove();return m};
 const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
 return pairs.map(([a,b])=>{const x=lum(hex(cs.getPropertyValue(a).trim())),y=lum(hex(cs.getPropertyValue(b).trim()));return [a+' on '+b,+((Math.max(x,y)+.05)/(Math.min(x,y)+.05)).toFixed(2)]})}"""
PAIRS=[['--ink','--bg'],['--ink','--card'],['--ink','--card2'],['--mute','--card'],['--mute','--bg'],['--goldink','--gold'],['--gold','--card'],['--ok','--card'],['--no','--card'],['--info','--card']]
# visible text whose colour is too close to the solid colour behind it (WCAG AA: 4.5, or 3 for large text)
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

with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}),args=['--no-sandbox'])
    ctx=b.new_context(bypass_csp=True, viewport={'width':1280,'height':900}); ctx.add_init_script(HOOK); p=ctx.new_page(); p.on('pageerror',lambda e: errs.append(str(e)))
    p.goto(BASE); p.wait_for_selector('.landing')
    ok(p.evaluate("!document.documentElement.dataset.theme") and p.locator('.top .themebtn').count()==1, 'Raxy Classic by default, with a theme button in the header')
    ok(p.locator('.top .snd[title=Music]').count()==1, 'the music switch is in the header on every page')
    # ---- the picker
    p.click('.themebtn'); p.wait_for_selector('.thmenu')
    opts=p.locator('.thmenu [role=radio]'); names=[opts.nth(i).inner_text().split('\n')[0] for i in range(opts.count())]
    ok(names==['Raxy Classic','Retro Arcade','Neon Party','Daylight'], f'four themes to pick from: {names}')
    ok(p.get_attribute('.themebtn','aria-expanded')=='true' and p.get_attribute('.thopt[data-theme-id=classic]','aria-checked')=='true', 'the menu says it is open and which theme is on')
    p.keyboard.press('Escape'); time.sleep(0.2)
    ok(p.locator('.thmenu').count()==0 and p.evaluate("document.activeElement.classList.contains('themebtn')"), 'Escape closes the menu and puts focus back on the button')
    p.click('.themebtn'); p.click('.landing h1', force=True); time.sleep(0.2); ok(p.locator('.thmenu').count()==0, 'a tap outside closes the menu')
    # the first tap has happened: the home page plays the party song
    time.sleep(1.2)
    ok(p.evaluate("document.documentElement.dataset.music")=='party', 'the home page plays the party song')
    # ---- every theme
    bgs=set()
    for t in THEMES:
        p.click('.themebtn'); n0=p.evaluate('window.__notes'); p.click(f'.thopt[data-theme-id={t}]'); time.sleep(0.5)
        cur=p.evaluate("document.documentElement.dataset.theme||'classic'"); bg=p.evaluate("getComputedStyle(document.body).backgroundColor"); bgs.add(p.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()"))
        meta=p.get_attribute('meta[name=theme-color]','content')
        ok(cur==t and p.evaluate("localStorage.getItem('raxy-theme')")==t and p.get_attribute(f'.thopt[data-theme-id={t}]','aria-checked')=='true', f'{t}: picked, saved on this device, marked as on (browser bar colour {meta})')
        p.keyboard.press('Escape'); time.sleep(0.3)
        cr=p.evaluate(CR, PAIRS); low=[x for x in cr if x[1]<4.5]
        ok(not low, f'{t}: theme colours readable (lowest {min(cr,key=lambda x:x[1])}) {low or ""}')
        p.set_viewport_size({'width':1280,'height':2600}); time.sleep(0.4); bad=p.evaluate(SCAN); p.set_viewport_size({'width':1280,'height':900})
        ok(not bad, f'{t}: every piece of text on the home page stands out from its background {bad[:6] or ""}')
        p.screenshot(path=f'{S}/home_{t}.png')
    ok(len(bgs)==4, f'each theme has its own page colour {sorted(bgs)}')
    p.reload(); p.wait_for_selector('.landing'); time.sleep(0.4)
    ok(p.evaluate("document.documentElement.dataset.theme")=='day', 'the theme is still Daylight after a reload')
    if True:
        p.click('.themebtn'); p.click('.thopt[data-theme-id=retro]'); p.keyboard.press('Escape'); time.sleep(0.8)
        ok('Press Start 2P' in p.evaluate("getComputedStyle(document.querySelector('.landing h1')).fontFamily"), 'Retro Arcade sets the big titles in the pixel font')
    p.click('.themebtn'); p.click('.thopt[data-theme-id=classic]'); p.keyboard.press('Escape')
    ok(p.evaluate("!document.documentElement.dataset.theme"), 'back to Raxy Classic')
    # ---- phone: the header still fits with its three buttons
    ph=b.new_context(bypass_csp=True, viewport={'width':320,'height':640}, is_mobile=True).new_page(); ph.goto(BASE); ph.wait_for_selector('.landing')
    fit=ph.evaluate("(()=>{const h=document.querySelector('header.top').getBoundingClientRect(),bs=[...document.querySelectorAll('.top .ib')].map(e=>e.getBoundingClientRect());return document.documentElement.scrollWidth<=innerWidth&&bs.every(r=>r.right<=innerWidth&&r.top>=h.top&&r.bottom<=h.bottom)&&h.height<90})()")
    ok(fit, 'on a 320 px phone the header buttons fit on one line without sideways scrolling')
    ph.click('.themebtn'); ph.wait_for_selector('.thmenu'); mr=ph.evaluate("(()=>{const r=document.querySelector('.thmenu').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()")
    ok(mr, 'the theme menu stays on screen on a small phone'); ph.screenshot(path=f'{S}/phone_menu.png'); ph.context.close()
    # ---- music
    n0=p.evaluate('window.__notes'); time.sleep(2); n1=p.evaluate('window.__notes')
    ok(n1-n0>=12, f'music plays on the home page ({n1-n0} notes in 2 s)')
    p.click('.top .snd[title=Music]'); time.sleep(0.4); n0=p.evaluate('window.__notes'); time.sleep(2); n1=p.evaluate('window.__notes')
    ok(n1-n0<=2 and p.evaluate("JSON.parse(localStorage.getItem('mct-audio')).music")==False, f'the music switch stops it and is saved ({n1-n0} notes in 2 s)')
    p.click('.top .snd[title=Music]'); time.sleep(0.3)
    p.click('.dailycard .b'); p.wait_for_selector('text=Daily Challenge', timeout=15000); time.sleep(1)
    ok(p.evaluate("document.documentElement.dataset.music")=='quiz', 'the Daily Challenge plays the quiz song')
    p.click('.brand'); time.sleep(1); ok(p.evaluate("document.documentElement.dataset.music")=='party', 'back home, the party song returns')
    n0=p.evaluate('window.__notes'); p.click('.themebtn'); p.click('.thopt[data-theme-id=neon]'); n1=p.evaluate('window.__notes'); p.keyboard.press('Escape')
    ok(n1-n0>=4, f'picking a theme plays a sparkle ({n1-n0} notes)')
    # ---- no sound before the first tap (browsers would hold it and play it late)
    # (test browsers count the page as tapped from the start, so this one reports a fresh visit until its first real tap)
    FRESH="""(()=>{let tapped=false;addEventListener('pointerdown',()=>{tapped=true},true);Object.defineProperty(navigator,'userActivation',{get:()=>({get hasBeenActive(){return tapped},get isActive(){return tapped}})});})();"""
    q=b.new_context(bypass_csp=True); q.add_init_script(HOOK); q.add_init_script(FRESH); qp=q.new_page(); qp.goto(BASE); qp.wait_for_selector('.landing'); time.sleep(2)
    ok(qp.evaluate('window.__notes')==0 and qp.evaluate("document.documentElement.dataset.music")=='party', 'before the first tap: the party song is chosen but not a single note plays')
    qp.click('.landing h1'); time.sleep(2); n=qp.evaluate('window.__notes')
    ok(n>=12, f'the first tap starts the sound logo and the music ({n} notes in 2 s)')
    q.close()
    ok(not errs, f'no page errors {errs[:3]}')
    b.close()
print(f"{sum(r.startswith('PASS') for r in res)} passed, {sum(r.startswith('FAIL') for r in res)} failed")
