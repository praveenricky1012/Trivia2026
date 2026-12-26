# Daily Challenge in a phone browser: home card, name, ten questions with a timer, right/wrong shown only after
# answering, final score and rank, the board, the weekly board and streak, and "you've played today" on a second visit.
import time
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787/'
fails=0; errs=[]
def ok(c,m):
    global fails; print(('PASS ' if c else 'FAIL ')+m, flush=True); fails+=0 if c else 1
with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path': __import__('os').environ['CHROME']} if __import__('os').environ.get('CHROME') else {}),args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True)
    p=ctx.new_page(); p.on('pageerror',lambda e: errs.append(str(e)))
    p.goto(BASE); p.wait_for_selector('.dailycard'); ok(True,'home page shows the Daily Challenge card')
    p.click('.dailycard button'); p.wait_for_selector('.daily h1'); ok('#daily' in p.url and 'Daily Challenge' in p.title(), 'opens at #daily with its own title')
    p.fill('.dstart .in','Phone Player'); p.click('.dstart button')
    for i in range(10):
        p.wait_for_selector(f'.dq .pillcode:has-text("{i+1} / 10")', timeout=10000)
        if i==0: ok(p.locator('.opt.right').count()==0 and p.locator('.dtimer').count()==1, 'a question shows a timer and no answer before you pick')
        if i==0: p.screenshot(path='/tmp/raxy-shots/12_daily_phone.png')
        p.click('.opt.o1'); p.wait_for_selector('.dq .verdict', timeout=8000)
        if i==0: ok(p.locator('.opt.right').count()==1, 'after answering, the right answer is shown')
    p.wait_for_selector('text=points', timeout=10000); p.wait_for_selector('.dboard li', timeout=10000)
    ok('#' in p.inner_text('.daily') and p.locator('.dboard li.me').count()==1, 'final score, rank and your row on the board')
    ok(p.locator('.dweek li.me').count()==1 and 'This week' in p.inner_text('.dweek h2'), 'this week\'s board shows your row')
    ok(p.locator('.daily .dstreak').count()==1 and 'in a row' in p.inner_text('.daily .dstreak'), 'the final screen shows your streak')
    p.screenshot(path='/tmp/raxy-shots/13_daily_final.png', full_page=True)
    p.goto(BASE+'#daily'); p.reload(); p.wait_for_selector("text=You’ve played today", timeout=10000); ok(True, 'a second visit says you have played today')
    ok(p.locator('.daily .dstreak').count()==1 and p.locator('.dweek li.me').count()==1, 'a second visit shows your streak and weekly row')
    p.goto(BASE); p.wait_for_selector('.dailycard button:has-text("Your score")', timeout=10000); ok(True,'home card shows your score')
    ok(p.locator('.dailycard .dstreak').count()==1 and 'keep it going' not in p.inner_text('.dailycard .dstreak'), 'home card shows the streak (already kept today)')
    p.screenshot(path='/tmp/raxy-shots/14_daily_streak_card.png')
    ok(not errs, 'page errors: '+(';'.join(errs)[:300] or 'none'))
    b.close()
print(f'{fails} failed')
