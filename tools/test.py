import sys,json
from playwright.sync_api import sync_playwright
which=sys.argv[1] if len(sys.argv)>1 else 'private'
url='file:///home/claude/site/dist/%s/index.html'%which
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    for name,vp in [('desk',{'width':1280,'height':900}),('mob',{'width':390,'height':844})]:
        pg=b.new_page(viewport=vp)
        pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'fonts' not in m.text and 'ERR_' not in m.text else None)
        pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.goto(url); pg.wait_for_timeout(500)
        print(name,'launch visible',pg.is_visible('#launch'),'cards',pg.locator('.pcard').count(),'tiles',pg.locator('.ctile').count(),'labs',pg.locator('a.lab').count())
        pg.screenshot(path=f'/tmp/L_{which}_{name}.png')
        pg.screenshot(path=f'/tmp/L_{which}_{name}_full.png',full_page=True)
        # open path
        pg.click('.pcard >> nth=0'); pg.wait_for_timeout(300)
        print(' path page',pg.inner_text('#pathview h1')[:60],pg.locator('.pstep').count())
        pg.screenshot(path=f'/tmp/P_{which}_{name}.png')
        pg.click('a[data-path] >> nth=0'); pg.wait_for_timeout(300)
        print(' module',pg.title(), 'chip',pg.inner_text('#pathChip') if pg.is_visible('#pathChip') else None, 'pager',pg.locator('[data-pager] a:visible').count())
        pg.screenshot(path=f'/tmp/M_{which}_{name}.png')
        pg.click('.pager a.next:visible'); pg.wait_for_timeout(200); print(' next ->',pg.title())
        # search
        pg.keyboard.press('/'); pg.fill('#sq','silhouette'); pg.wait_for_timeout(200); print(' search hits',pg.locator('#sres li').count(), pg.inner_text('#sres li >> nth=0')[:50].replace('\n',' '))
        pg.keyboard.press('Enter'); pg.wait_for_timeout(300); print(' after enter',pg.title())
        # labs
        pg.goto(url+'#m3-2'); pg.wait_for_timeout(300); print(' reg lab svg children',pg.evaluate("document.getElementById('regSvg').childNodes.length"))
        pg.goto(url+'#m16-7'); pg.wait_for_timeout(300)
        pg.goto(url+'#home'); pg.wait_for_timeout(200); print(' bad hash home',pg.is_visible('#launch'))
        pg.close()
    b.close()
print('ERRORS',errs)
