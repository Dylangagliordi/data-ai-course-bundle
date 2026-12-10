#!/usr/bin/env python3
"""Build the course site from source files.
   modules/*.html  one <article class="module"> per file
   course.json     chapter order, private module list, labs
   paths/*.json    learning paths (phases/steps, or 'chapters':[n,...] shorthand)
   src/            reader.css, launch.css, reader.js, labs.js, tail.js
Outputs dist/private/index.html (everything) and dist/public/index.html (private modules and paths removed).
Usage: python3 build.py [--version X]"""
import re,json,os,sys,glob,html,datetime,ast,hashlib
R=os.path.dirname(os.path.abspath(__file__))
def rd(p): return open(os.path.join(R,p),encoding='utf-8').read()
course=json.loads(rd('course.json'))
PRIV=set(course.get('private_modules',[]))
today=datetime.date.today().isoformat()
ver=sys.argv[sys.argv.index('--version')+1] if '--version' in sys.argv else datetime.datetime.now().strftime('%Y.%m.%d.%H%M')
errors=[];warns=[];MISSING_PRIV=set()
MODH={}
for c in course['chapters']:
    for i in c['modules']:
        f=f'modules/{i}.html'
        if not os.path.exists(os.path.join(R,f)): f=f'private/modules/{i}.html'
        if not os.path.exists(os.path.join(R,f)):
            if i in PRIV: MISSING_PRIV.add(i); continue   # public-only checkout (e.g. CI): private source is not in the repo
            errors.append(f'course.json lists {i} but modules/{i}.html is missing'); continue
        MODH[i]=rd(f).strip()
# unlisted module files
listed={i for c in course['chapters'] for i in c['modules']}
for f in glob.glob(os.path.join(R,'modules','*.html'))+glob.glob(os.path.join(R,'private','modules','*.html')):
    i=os.path.basename(f)[:-5]
    if i not in listed: errors.append(f'module file {i} is not listed in course.json (add it to a chapter)')
from bs4 import BeautifulSoup
def minutes(t):
    a=BeautifulSoup(t,'html.parser'); w=len(a.get_text(' ',strip=True).split())
    chk=sum(len(c.find_all('details')) for c in a.select('.check'))
    return max(1,round(w/200+2*len(a.select('pre'))+len(a.select('.math'))+chk))
def title(t): return html.unescape(re.search(r'data-t="([^"]*)"',t).group(1))
def load_paths():
    ps=[]
    for f in sorted(glob.glob(os.path.join(R,'paths','*.json'))+glob.glob(os.path.join(R,'private','paths','*.json'))):
        p=json.load(open(f)); 
        if 'chapters' in p:
            by={c['n']:c for c in course['chapters']}
            p['phases']=[{'title':('Chapter %d · %s'%(n,by[n]['title'])),'steps':[{'id':i,'tier':'M'} for i in by[n]['modules']]} for n in p['chapters'] if n in by]
        for ph in p['phases']:
            for s in ph['steps']: s.setdefault('tier','M')
        ps.append(p)
    order=course.get('path_order')
    if order: ps.sort(key=lambda p:order.index(p['id']) if p['id'] in order else 99)
    return ps
def build(public):
    keep={i:t for i,t in MODH.items() if not(public and i in PRIV)}
    def unlink(t):
        def rep(m):
            return m.group(0) if m.group(1) in keep else m.group(2)
        if not public: return t
        t=re.sub(r'<li><a href="#(m[^"]+)">.*?</a></li>',lambda m:m.group(0) if m.group(1) in keep else '',t,flags=re.S)
        t=re.sub(r'<h3>[^<]*</h3><(ol|ul)></\1>','',t)
        return re.sub(r'<a href="#(m[^"]+)">(.*?)</a>',rep,t,flags=re.S)
    body={i:unlink(t) for i,t in keep.items()}
    paths=[p for p in load_paths() if not(public and p.get('private'))]
    for p in paths:
        for ph in p['phases']:
            ph['steps']=[s for s in ph['steps'] if s['id'] in keep or (errors.append(f"path {p['id']} names missing module {s['id']}") if (s['id'] not in MODH and s['id'] not in PRIV) else False)]
    chapters=[{'n':c['n'],'title':c['title'],'modules':[i for i in c['modules'] if i in keep]} for c in course['chapters']]
    mods={i:{'min':minutes(t),'ch':int(re.search(r'data-ch="(\d+)"',t).group(1))} for i,t in body.items()}
    LN={'lab-dist':'Distance and similarity','lab-reg':'Regression: drag points, see the line','lab-km':'K-means: step the algorithm','lab-elbow':'Elbow and silhouette','lab-hc':'Hierarchical clustering: cut the tree','lab-tfidf':'TF-IDF: edit documents','lab-vram':'Local-model VRAM calculator'}
    labs=[{'id':i,'name':n} for i,t in body.items() for k,n in LN.items() if 'id="%s"'%k in t]
    seen=set(); labs=[l for l in labs if not(l['name'] in seen or seen.add(l['name']))]
    # integrity
    ids=list(body)
    for i,t in body.items():
        for h in re.findall(r'href="#(m[^"]+)"',t):
            if h not in body: errors.append(f'{i} links to missing {h}')
    data={'title':course['title'],'chapters':chapters,'mods':mods,'paths':paths,'labs':labs,'build':{'version':ver,'date':today,'private':not public}}
    dj=json.dumps(data,separators=(',',':')).replace('</','<\\/')
    arts='\n'.join(body[i] for c in chapters for i in c['modules'])
    shell=rd('src/shell.html')
    out=shell.replace('{{TITLE}}',html.escape(course['title'])).replace('{{READERCSS}}',rd('src/reader.css')).replace('{{LAUNCHCSS}}',rd('src/launch.css')).replace('{{ARTICLES}}',arts).replace('{{DATA}}',dj).replace('{{JS}}',rd('src/reader.js')+rd('src/labs.js')+rd('src/tail.js')).replace('{{DESC}}',html.escape(course['description'] if not public else course['description']))
    d=os.path.join(R,'dist','public' if public else 'private'); os.makedirs(d,exist_ok=True)
    open(os.path.join(d,'index.html'),'w',encoding='utf-8').write(out)
    print(('public ' if public else 'private'),len(body),'modules',len(paths),'paths',round(len(out)/1e6,2),'MB')
    # round trip: articles in output equal source (private build only)
    if not public:
        got=re.findall(r'<article class="module".*?</article>',out,re.S)
        for g in got:
            i=re.search(r'id="([^"]+)"',g).group(1)
            if g.strip()!=MODH[i]: errors.append(f'round-trip mismatch {i}')
    return out
for pub in ((True,) if MISSING_PRIV else (False,True)): build(pub)
if '--deploy' in sys.argv and not errors:
    import shutil
    shutil.copy(os.path.join(R,'dist','public','index.html'),os.path.join(R,'index.html'))
    os.makedirs(os.path.join(R,'dist','release'),exist_ok=True)
    if os.path.exists(os.path.join(R,'dist','private','index.html')) and not MISSING_PRIV: shutil.copy(os.path.join(R,'dist','private','index.html'),os.path.join(R,'dist','release','course-full.html'))
    shutil.copy(os.path.join(R,'dist','public','index.html'),os.path.join(R,'dist','release','course.html'))
    print('deployed root index.html (public build)')
for e in errors: print('ERROR',e)
print('errors',len(errors)); sys.exit(1 if errors else 0)
