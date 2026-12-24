import sys, time
from playwright.sync_api import sync_playwright
B='http://localhost:8787/?debug=1'; out='/tmp/raxy-shots/after'
fails=0
def ok(c,m):
    global fails
    print(('PASS ' if c else 'FAIL ')+m); fails+=0 if c else 1
with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    d=b.new_context(viewport={'width':1920,'height':1080}, bypass_csp=True).new_page()
    errs=[]; d.on('pageerror', lambda e: errs.append(str(e)))
    d.goto(B); d.click('text=Organiser login'); d.wait_for_selector('#opw, .hostcard', timeout=20000)
    if not d.locator('.hostcard').count(): d.fill('#opw',__import__('os').environ.get('PW','ci-only-test-password')); d.click('button:has-text("Unlock")')
    d.wait_for_selector('.hostcard', timeout=20000)
    d.click('.hostcard:has-text("Ludo")'); d.wait_for_selector('.invite', timeout=20000)
    code=d.inner_text('.invite .code.big').strip()
    names=['Asha','Ravi','Meera']
    for n in names:
        p=b.new_context(viewport={'width':390,'height':844}, bypass_csp=True).new_page()
        p.goto(f'http://localhost:8787/#join-{code}'); p.wait_for_selector('input[placeholder="Your name"]', timeout=20000)
        p.fill('input[placeholder="Your name"]', n); p.click('form.joinrow button'); time.sleep(0.6)
    d.click('button:has-text("Big screen")'); d.wait_for_selector('.bigscreen')
    d.wait_for_function("document.querySelectorAll('.bsplayers li').length>=3", timeout=15000)
    time.sleep(0.6); d.screenshot(path=f'{out}/7_bigscreen_tv.png')
    ok(d.locator('.bschunk').count()>=1, 'big screen shows the code in chunks: '+' '.join(d.locator('.bschunk').all_inner_texts()).replace('\n',''))
    ok(''.join(d.locator('.bschunk').all_inner_texts()).replace('\n','')==code.replace('-',''), 'chunked code matches the room code')
    ok(d.locator('.bsqr svg').count()==1, 'big QR shown')
    ok('3 joined' in d.inner_text('.bscount'), 'live joined count: '+d.inner_text('.bscount'))
    d.keyboard.press('Escape'); d.wait_for_selector('.bigscreen', state='detached'); ok(True,'Escape closes the big screen')
    d.click('button:has-text("Start the game")'); d.wait_for_selector('.cornercode', timeout=15000)
    ok(code in d.inner_text('.cornercode'), 'code stays in the corner during play')
    time.sleep(0.5); d.screenshot(path=f'{out}/8_play_corner.png')
    ok(not errs, 'page errors: '+(';'.join(errs) or 'none'))
    b.close()
print(f'{fails} failed')
