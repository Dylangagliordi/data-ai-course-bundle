#!/usr/bin/env python3
"""Build the course site from source files.
   modules/*.html      one <article class="module"> per file (public source, no class or job material)
   private/            gitignored: private modules and private paths (private/archive-class-versions keeps the
                       pre-overhaul class-flavoured module copies for reference; the build does not use them)
   course.json         parts, chapter order, chapter topic + history note, the home-screen stack map
   topics/*.json       topic guides: foundations by depth, practical lens, history lens, connections
   paths/*.json        designed journeys
   sims/               simulator data (shop.json) and tasks (sheet/sql/py.json); SQL answers are computed here
   src/                shell.html, reader.css, launch.css, reader.js, labs.js, sims.js, tail.js, vendor/sql.js
Outputs dist/private/index.html (everything) and dist/public/index.html (private modules and paths removed).
Usage: python3 build.py [--version X] [--deploy]"""
import re,json,os,sys,glob,html,datetime,base64,sqlite3
from bs4 import BeautifulSoup
R=os.path.dirname(os.path.abspath(__file__))
def rd(p): return open(os.path.join(R,p),encoding='utf-8').read()
def jl(p): return json.loads(rd(p))
course=jl('course.json')
PRIV=set(course.get('private_modules',[]))
CLASS=set(course.get('class_modules',[]))
today=datetime.date.today().isoformat()
ver=sys.argv[sys.argv.index('--version')+1] if '--version' in sys.argv else datetime.datetime.now().strftime('%Y.%m.%d.%H%M')
errors=[];warns=[];MISSING_PRIV=set()
MODH={};OVR={}
for c in course['chapters']:
    for i in c['modules']:
        f=f'modules/{i}.html'
        if not os.path.exists(os.path.join(R,f)): f=f'private/modules/{i}.html'
        if not os.path.exists(os.path.join(R,f)):
            if i in PRIV: MISSING_PRIV.add(i); continue
            errors.append(f'course.json lists {i} but modules/{i}.html is missing'); continue
        MODH[i]=rd(f).strip()
listed=[i for c in course['chapters'] for i in c['modules']]
for i in set(listed):
    if listed.count(i)>1: errors.append(f'{i} is listed in more than one chapter')
for f in glob.glob(os.path.join(R,'modules','*.html'))+glob.glob(os.path.join(R,'private','modules','*.html')):
    i=os.path.basename(f)[:-5]
    if i not in listed: errors.append(f'module file {i} is not listed in course.json (add it to a chapter)')
for i in PRIV:
    if os.path.exists(os.path.join(R,'modules',i+'.html')): errors.append(f'private module {i} sits in public modules/ (move it to private/modules/)')
chn={c['n'] for c in course['chapters']}
for p in course.get('parts',[]):
    for n in p['chapters']:
        if n not in chn: errors.append(f"part {p['id']} names missing chapter {n}")
inparts=[n for p in course.get('parts',[]) for n in p['chapters']]
for n in chn:
    if n not in inparts: errors.append(f'chapter {n} is in no part')
# module structure checks
for i,t in MODH.items():
    a=BeautifulSoup(t,'html.parser')
    if not a.find('article',class_='module'): errors.append(f'{i}: not an <article class="module">')
    if len(a.select('.check details'))<2: warns.append(f'{i}: fewer than two check questions')
def minutes(t):
    a=BeautifulSoup(t,'html.parser'); w=len(a.get_text(' ',strip=True).split())
    chk=sum(len(c.find_all('details')) for c in a.select('.check'))
    return max(1,round(w/200+2*len(a.select('pre'))+len(a.select('.math'))+chk+4*len(a.select('.sim'))))
def load_paths():
    ps=[]
    for f in sorted(glob.glob(os.path.join(R,'paths','*.json'))+glob.glob(os.path.join(R,'private','paths','*.json'))):
        p=json.load(open(f))
        if 'chapters' in p:
            by={c['n']:c for c in course['chapters']}
            p['phases']=[{'title':by[n]['title'],'steps':[{'id':i,'tier':'M'} for i in by[n]['modules']]} for n in p['chapters'] if n in by]
        for ph in p['phases']:
            for s in ph['steps']: s.setdefault('tier','M')
        ps.append(p)
    order=course.get('path_order')
    if order: ps.sort(key=lambda p:order.index(p['id']) if p['id'] in order else 99)
    return ps
def load_topics():
    ts=[json.load(open(f)) for f in sorted(glob.glob(os.path.join(R,'topics','*.json')))]
    ids={t['id'] for t in ts}
    for t in ts:
        for k in ('stands_on','leads_to','related'):
            for r in t.get(k,[]):
                if r not in ids: errors.append(f"topic {t['id']} {k} names unknown topic {r}")
        for k in ('practical','history'):
            if k not in t: warns.append(f"topic {t['id']} has no {k} lens")
        if t.get('part') not in {p['id'] for p in course.get('parts',[])}: errors.append(f"topic {t['id']} has unknown part {t.get('part')}")
    for c in course['chapters']:
        if c.get('topic') and c['topic'] not in ids: errors.append(f"chapter {c['n']} names unknown topic {c['topic']}")
    for l in course.get('stack',[]):
        for it in l['items']:
            if it['topic'] not in ids: errors.append(f"stack item {it['label']} names unknown topic {it['topic']}")
    order=course.get('topic_order')
    if order: ts.sort(key=lambda t:order.index(t['id']) if t['id'] in order else 99)
    return ts
# ---------- simulators ----------
shop=jl('sims/shop.json')
def ddl():
    out=[]
    for name in ('customers','products','orders'):
        tb=shop[name]; types=[]
        for j,c in enumerate(tb['cols']):
            v=tb['rows'][0][j]; types.append(f"{c} {'INTEGER' if isinstance(v,int) else 'REAL' if isinstance(v,float) else 'TEXT'}")
        out.append(f"CREATE TABLE {name} ({', '.join(types)});")
        for r in tb['rows']: out.append(f"INSERT INTO {name} VALUES ({', '.join(json.dumps(x).replace(chr(34),chr(39)) for x in r)});")
    return '\n'.join(out)
DDL=ddl()
def pyset():
    def recs(n): return json.dumps([dict(zip(shop[n]['cols'],r)) for r in shop[n]['rows']])
    return ("import copy, json\n__ORD=json.loads('''%s''')\n__CUS=json.loads('''%s''')\n__PRO=json.loads('''%s''')\n__base={}\n"
            "def __fresh():\n    d={'order_list':copy.deepcopy(__ORD),'customer_list':copy.deepcopy(__CUS),'product_list':copy.deepcopy(__PRO)}\n"
            "    if globals().get('__pd_ready'):\n        import pandas as pd\n        d.update(pd=pd,orders=pd.DataFrame(__ORD),customers=pd.DataFrame(__CUS),products=pd.DataFrame(__PRO))\n    return d\n")%(recs('orders'),recs('customers'),recs('products'))
SIMS={k:jl(f'sims/{k}.json') for k in ('sheet','sql','py')}
db=sqlite3.connect(':memory:'); db.executescript(DDL)
for t in SIMS['sql']:
    try:
        cur=db.execute(t['solution']); t['expect']={'cols':[d[0] for d in cur.description],'rows':[list(r) for r in cur.fetchall()]}
    except Exception as e: errors.append(f"sql task {t['id']} solution fails: {e}")
pyexp={}
if os.path.exists(os.path.join(R,'sims','py_expected.json')): pyexp=jl('sims/py_expected.json')
for t in SIMS['py']:
    e=pyexp.get(t['id'])
    if not e or e.get('solution')!=t['solution']: warns.append(f"py task {t['id']} not verified: run tools/verify_sims.py")
    else: t['expect_out']=e['out']
allsim={t['id'] for k in SIMS for t in SIMS[k]}
if len(allsim)!=sum(len(v) for v in SIMS.values()): errors.append('duplicate simulator task id')
SHOPDATA={'orders':shop['orders'],'customers':shop['customers'],'products':shop['products'],'sheet_cols':shop['sheet_cols'],'sheet_heads':shop['sheet_heads'],
  'sql_ddl':DDL,'sql_schema':[{'name':n,'cols':shop[n]['cols']} for n in ('orders','customers','products')],'py_setup':pyset(),'py_pandas':'__pd_ready = True\n'}
WASM=base64.b64encode(open(os.path.join(R,'src','vendor','sql-wasm.wasm'),'rb').read()).decode()
SQLJS=rd('src/vendor/sql-wasm.js').replace('</script','<\\/script')
# ---------- public-build wording safety net (sources are already clean; this catches regressions) ----------
LEAK=re.compile(r"(?i:AN ?30[06]|Presentation [0-9]|professor|Southern Star|Greenbabe|Qualume|Gagliordi|Valvoline|Gatton|STA ?296|Final Review|Owensboro|Chanute|Line 300)|(?<![:!])\bP[1-5]\b(?! *[=(:])|\bLab [0-9]+\b|(?i:\bmodule [0-9]+\.[0-9])|Chapter [0-9]+ of [0-9]+|<></>")
def build(public):
    src={i:(t if public else OVR.get(i,t)) for i,t in MODH.items()}
    keep={i:t for i,t in src.items() if not(public and (i in PRIV or i in CLASS))}
    def unlink(t):
        if not public: return t
        t=re.sub(r'<li><a href="#(m[^"]+)">.*?</a></li>',lambda m:m.group(0) if m.group(1) in keep else '',t,flags=re.S)
        t=re.sub(r'<h3>[^<]*</h3><(ol|ul)></\1>','',t)
        return re.sub(r'<a href="#(m[^"]+)">(.*?)</a>',lambda m:m.group(0) if m.group(1) in keep else m.group(2),t,flags=re.S)
    body={i:unlink(t) for i,t in keep.items()}
    if public:
        for i,t in body.items():
            for m in LEAK.finditer(BeautifulSoup(t,'html.parser').get_text(' ')): errors.append(f'public leak in {i}: {m.group(0)}')
            for m in re.finditer(r'claude\.ai/(?:artifact|chat|project|code)[^"\s]*|private to you',t): errors.append(f'public leak in {i}: personal link or wording {m.group(0)}')
    paths=[p for p in load_paths() if not(public and p.get('private'))]
    for p in paths:
        for ph in p['phases']:
            for s in ph['steps']:
                if s['id'] not in MODH and s['id'] not in PRIV: errors.append(f"path {p['id']} names missing module {s['id']}")
            ph['steps']=[s for s in ph['steps'] if s['id'] in keep]
        p['phases']=[ph for ph in p['phases'] if ph['steps']]
    topics=load_topics()
    for t in topics:
        for f in t['foundations']:
            for lv in f['levels']:
                for i in f['levels'][lv]:
                    if i not in MODH and i not in PRIV: errors.append(f"topic {t['id']} foundation {f['id']} names missing module {i}")
                f['levels'][lv]=[i for i in f['levels'][lv] if i in keep]
        t['foundations']=[f for f in t['foundations'] if any(f['levels'].values())]
        for l in t.get('resources',[]):
            if not l['url'].startswith('https://'): errors.append(f"topic {t['id']} resource {l['title']} is not https")
        pf=(t.get('practical') or {}).get('first_task')
        if pf and pf['module'] not in keep: del t['practical']['first_task']
    chapters=[{'n':c['n'],'title':(c.get('public_title') or c['title']) if public else c['title'],'modules':[i for i in c['modules'] if i in keep],'topic':c.get('topic'),'history':c.get('history','')} for c in course['chapters']]
    mods={i:{'min':minutes(t)} for i,t in body.items()}
    LN={'lab-dist':'Distance and similarity','lab-reg':'Regression: drag points, see the line','lab-km':'K-means: step the algorithm','lab-elbow':'Elbow and silhouette','lab-hc':'Hierarchical clustering: cut the tree','lab-tfidf':'TF-IDF: edit documents','lab-vram':'Local-model VRAM calculator','lab-samp':'Sampling distribution: draw samples','lab-ci':'Confidence intervals: coverage','lab-gd':'Gradient descent: learning rate','lab-join':'SQL joins: inner, left, right, full'}
    labs=[{'id':i,'name':n} for i,t in body.items() for k,n in LN.items() if 'id="%s"'%k in t]
    for i,t in body.items():
        for h in re.findall(r'href="#(m[^"]+)"',t):
            if h not in body: errors.append(f'{i} links to missing {h}')
        for h in re.findall(r'href="#topic-([^"]+)"',t):
            if h not in {x['id'] for x in topics}: errors.append(f'{i} links to missing topic {h}')
        for ids in re.findall(r'data-tasks="([^"]*)"',t):
            for s in ids.split(','):
                if s not in allsim: errors.append(f'{i} uses unknown simulator task {s}')
    data={'aliases':{a:b for a,b in course.get('aliases',{}).items() if b in body},'title':course['title'],'short':course.get('short',course['title']),'parts':course.get('parts',[]),'stack':course.get('stack',[]),'featured':course.get('featured',[]),'history':course.get('history',[]),
          'chapters':chapters,'mods':mods,'paths':paths,'topics':topics,'labs':labs,'sims':SIMS,'shop':SHOPDATA,'build':{'version':ver,'date':today,'private':not public}}
    dj=json.dumps(data,separators=(',',':'),ensure_ascii=False).replace('</','<\\/')
    arts='\n'.join(body[i] for c in chapters for i in c['modules'])
    js=rd('src/reader.js')+rd('src/labs.js')+rd('src/sims.js')+rd('src/tail.js')
    out=rd('src/shell.html')
    for k,v in (('{{READERCSS}}',rd('src/reader.css')),('{{LAUNCHCSS}}',rd('src/launch.css')),('{{DATA}}',dj),('{{SQLWASM}}',WASM),('{{SQLJS}}',SQLJS),('{{JS}}',js),('{{TITLE}}',html.escape(course['title'])),('{{SHORT}}',html.escape(course.get('short',course['title']))),('{{DESC}}',html.escape(course['description']))):
        out=out.replace(k,v,1) if k not in ('{{TITLE}}',) else out.replace(k,v)
    out=out.replace('{{ARTICLES}}',arts,1)
    d=os.path.join(R,'dist','public' if public else 'private'); os.makedirs(d,exist_ok=True)
    open(os.path.join(d,'index.html'),'w',encoding='utf-8').write(out)
    print(('public ' if public else 'private'),len(body),'modules',len(paths),'paths',len(topics),'topics',sum(len(v) for v in SIMS.values()),'sim tasks',round(len(out)/1e6,2),'MB')
    if not public:
        for g in re.findall(r'<article class="module".*?</article>',out,re.S):
            i=re.search(r'id="([^"]+)"',g).group(1)
            if g.strip()!=OVR.get(i,MODH[i]): errors.append(f'round-trip mismatch {i}')
    return out
for pub in ((True,) if MISSING_PRIV else (False,True)): build(pub)
if '--deploy' in sys.argv and not errors:
    import shutil
    shutil.copy(os.path.join(R,'dist','public','index.html'),os.path.join(R,'index.html'))
    os.makedirs(os.path.join(R,'dist','release'),exist_ok=True)
    shutil.copy(os.path.join(R,'dist','public','index.html'),os.path.join(R,'dist','release','course.html'))
    print('deployed root index.html (public build)')
if '-v' in sys.argv:
    for w in warns: print('WARN',w)
else: print('warnings',len(warns),'(run with -v to list)')
for e in errors: print('ERROR',e)
print('errors',len(errors)); sys.exit(1 if errors else 0)
