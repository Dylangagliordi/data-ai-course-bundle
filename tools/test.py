#!/usr/bin/env python3
"""Browser tests for both builds on desktop and mobile (Playwright, Chromium).
Checks: launch screen, ask-box suggestions, topic page lenses and depth, module page lens bar and pager,
search, progress export/import wiring, every spreadsheet task solution through the real formula engine,
every SQL task through the real sql.js engine, the Python sandbox's offline fallback, and console errors.
Screenshots go to /tmp/shots/.  Usage: python3 tools/test.py [private|public|both]"""
import sys,os,json
from playwright.sync_api import sync_playwright
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
which=sys.argv[1] if len(sys.argv)>1 else 'both'
builds=['private','public'] if which=='both' else [which]
os.makedirs('/tmp/shots',exist_ok=True)
fails=[];errs=[]
def ok(cond,msg):
    print(('  ok   ' if cond else '  FAIL ')+msg)
    if not cond: fails.append(msg)
with sync_playwright() as p:
    b=p.chromium.launch()
    for build in builds:
        url='file://'+os.path.join(R,'dist',build,'index.html')
        for name,vp in [('desk',{'width':1360,'height':900}),('mob',{'width':390,'height':844})]:
            print(f'== {build} {name}')
            ctx=b.new_context(viewport=vp,device_scale_factor=1); pg=ctx.new_page()
            pg.on('console',lambda m,tag=f'{build}/{name}': errs.append(f'{tag}: {m.text}') if m.type=='error' and 'fonts.g' not in m.text and 'ERR_' not in m.text and 'pyodide' not in m.text.lower() else None)
            pg.on('pageerror',lambda e,tag=f'{build}/{name}': errs.append(f'{tag} pageerror: {e}'))
            pg.goto(url); pg.wait_for_timeout(600)
            ok(pg.is_visible('#launch'),'launch visible')
            ok(pg.locator('.tcard').count()>=20,'topic cards: %d'%pg.locator('.tcard').count())
            ok(pg.locator('.stack .tiles a').count()>=12,'stack map tiles')
            pg.screenshot(path=f'/tmp/shots/{build}_{name}_launch.png')
            pg.fill('#ask','sql'); pg.wait_for_timeout(200)
            ok(pg.locator('#sugg li').count()>0 and 'SQL' in pg.inner_text('#sugg li >> nth=0'),'ask box suggests SQL first')
            pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
            ok(pg.evaluate('location.hash')=='#topic-sql','enter opens topic-sql')
            ok(pg.locator('.lenstabs button').count()==3,'three lens tabs')
            n0=pg.locator('#lensbody .pstep').count()
            pg.click('[data-l=deep]'); n1=pg.locator('#lensbody .pstep').count()
            ok(n1>n0>0,f'depth changes path {n0}->{n1}')
            pg.click('[data-l=basics]'); pg.check('[data-k=table]'); n2=pg.locator('#lensbody .pstep').count()
            ok(n2<n0,f'ticking a foundation shortens path {n0}->{n2}')
            pg.screenshot(path=f'/tmp/shots/{build}_{name}_topic_fund.png',full_page=False)
            pg.click('.lenstabs [data-lens=practical]'); ok('Use it when' in pg.inner_text('#lensbody'),'practical lens renders')
            pg.screenshot(path=f'/tmp/shots/{build}_{name}_topic_prac.png')
            pg.click('.lenstabs [data-lens=history]'); ok(pg.locator('#lensbody .tl li').count()>3,'history lens timeline')
            pg.screenshot(path=f'/tmp/shots/{build}_{name}_topic_hist.png')
            pg.click('.lenstabs [data-lens=fundamentals]')
            pg.click('#lensbody a.btn.primary'); pg.wait_for_timeout(300)
            ok(pg.locator('article.module:not([hidden])').count()==1,'start opens a module')
            ok(pg.is_visible('#pathChip') and 'SQL' in pg.inner_text('#pathChip'),'path chip shows SQL')
            m=pg.locator('article.module:not([hidden])')
            m.locator('.lensbar [data-lens=history]').click(); ok(m.locator('.lenspanel').is_visible(),'module history lens panel')
            m.locator('.lensbar [data-lens=practical]').click(); ok('practice' in m.locator('.lenspanel').inner_text().lower(),'module practical lens panel')
            pg.screenshot(path=f'/tmp/shots/{build}_{name}_module.png')
            # sheet sims
            pg.goto(url+'#practice'); pg.wait_for_timeout(500)
            pg.screenshot(path=f'/tmp/shots/{build}_{name}_practice.png',full_page=True)
            res=pg.evaluate("""()=>{const out=[];const S=window.__sims||null;return out}""")
            sheet=pg.locator('#pathview .sim[data-sim=sheet]')
            nt=sheet.locator('.tabs button').count(); good=0
            for i in range(nt):
                sheet.locator('.tabs button').nth(i).click()
                sheet.locator('.sol').click(); sheet.locator('.usol').click(); pg.wait_for_timeout(60)
                if 'Correct' in sheet.locator('.sim-fb').inner_text(): good+=1
                else: print('     sheet task',i+1,'->',sheet.locator('.sim-fb').inner_text()[:160])
            ok(good==nt and nt>0,f'sheet solutions pass in engine {good}/{nt}')
            sheet.locator('.tabs button').nth(10).click(); pg.screenshot(path=f'/tmp/shots/{build}_{name}_sim_sheet.png')
            sql=pg.locator('#pathview .sim[data-sim=sql]'); nt=sql.locator('.tabs button').count(); good=0
            for i in range(nt):
                sql.locator('.tabs button').nth(i).click()
                sql.locator('.sol').click(); sql.locator('.usol').click(); pg.wait_for_timeout(250)
                if 'Correct' in sql.locator('.sim-fb').inner_text(): good+=1
                else: print('     sql task',i+1,'->',sql.locator('.sim-fb').inner_text()[:160])
            ok(good==nt and nt>0,f'sql solutions pass in sql.js {good}/{nt}')
            sql.locator('.tabs button').nth(6).click(); sql.locator('.run').click(); pg.wait_for_timeout(300)
            pg.screenshot(path=f'/tmp/shots/{build}_{name}_sim_sql.png')
            # wrong answers give feedback, not a pass
            sql.locator('.tabs button').nth(3).click(); sql.locator('textarea').fill('SELECT region FROM orders;'); sql.locator('.chk').click(); pg.wait_for_timeout(300)
            ok('Not yet' in sql.locator('.sim-fb').inner_text(),'wrong SQL answer is rejected with feedback')
            sheet.locator('.tabs button').nth(5).click(); sheet.locator('.fx').fill('=103'); sheet.locator('.sbar .btn').click(); sheet.locator('.chk').click()
            ok('Not yet' in sheet.locator('.sim-fb').inner_text(),'typed literal rejected for SUMIFS task')
            py=pg.locator('#pathview .sim[data-sim=py]'); py.locator('.run').click(); pg.wait_for_timeout(4000)
            txt=py.locator('.pyout').inner_text()
            ok(('Hello' in txt) or ('could not load' in txt) or ('Loading' in py.inner_text()),'python runs or falls back gracefully: '+txt[:60].replace('\n',' '))
            pg.screenshot(path=f'/tmp/shots/{build}_{name}_sim_py.png')
            # search
            pg.goto(url+'#m25-1'); pg.wait_for_timeout(300)
            pg.keyboard.press('/'); pg.fill('#sq','window functions'); pg.wait_for_timeout(200)
            ok(pg.locator('#sres li').count()>0,'search finds window functions')
            pg.keyboard.press('Escape')
            pg.goto(url+'#topic/n8n'); pg.wait_for_timeout(300); ok(pg.evaluate('location.hash')=='#topic-n8n','legacy #topic/ link redirects')
            pg.goto(url+'#path-first-analyst'); pg.wait_for_timeout(300); ok(pg.locator('.pstep').count()>30,'default journey renders')
            pg.goto(url+'#nonsense'); pg.wait_for_timeout(200); ok(pg.is_visible('#launch'),'bad hash shows launch')
            w=pg.evaluate('document.documentElement.scrollWidth'); ok(w<=vp['width']+1,f'no horizontal overflow on launch ({w}px)')
            ctx.close()
    b.close()
print('CONSOLE ERRORS',errs)
print('FAILS',len(fails),fails)
sys.exit(1 if fails or errs else 0)
