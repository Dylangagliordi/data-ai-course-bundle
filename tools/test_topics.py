import sys,asyncio
from playwright.sync_api import sync_playwright
which=sys.argv[1] if len(sys.argv)>1 else 'public'
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    for vp in ({'width':1300,'height':800},{'width':390,'height':800}):
        pg=b.new_page(viewport=vp)
        pg.on('pageerror',lambda e:errs.append('pageerror '+str(e)))
        pg.on('console',lambda m:errs.append('console '+m.text) if m.type=='error' else None)
        pg.goto(f'file:///home/claude/site/dist/{which}/index.html')
        n=pg.locator('#topics .pcard').count(); print(vp['width'],'topic cards',n)
        pg.goto(f'file:///home/claude/site/dist/{which}/index.html#topic/n8n'); pg.reload()
        pg.wait_for_selector('.tknow')
        def steps(): return pg.locator('#pathview .pstep').count()
        print('basics steps',steps(), pg.locator('#pathview .mmeta').nth(1).inner_text())
        pg.locator('[data-l=working]').click(); a=steps()
        pg.locator('[data-l=deep]').click(); d=steps(); print('working',a,'deep',d)
        pg.locator('[data-l=basics]').click()
        pg.locator('[data-k=http]').check(); print('after skipping http',steps())
        pg.locator('a.btn-start').click(); pg.wait_for_timeout(300)
        print('hash',pg.evaluate('location.hash'),'title',pg.locator('article.module:not([hidden]) h1').inner_text())
        print('chip',pg.locator('#pathChip').inner_text(), pg.locator('#pathChip').get_attribute('href'))
        pg.evaluate("localStorage.clear()")
        pg.goto(f'file:///home/claude/site/dist/{which}/index.html#m23-7'); pg.reload()
        print('m23-7 h1',pg.locator('article.module:not([hidden]) h1').inner_text())
    b.close()
print('ERRORS',errs)
