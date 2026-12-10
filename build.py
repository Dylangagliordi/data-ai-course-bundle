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
CLASS=set(course.get('class_modules',[]))   # class-specific: kept in the private build, left out of the public one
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
def load_topics():
    ts=[]
    for f in sorted(glob.glob(os.path.join(R,'topics','*.json'))):
        t=json.load(open(f)); ts.append(t)
    order=course.get('topic_order')
    if order: ts.sort(key=lambda t:order.index(t['id']) if t['id'] in order else 99)
    return ts
NEUT=[(r"your professor's",'the instructor\'s'),(r"[Yy]our professor",lambda m:('Your' if m.group(0)[0]=='Y' else 'your')+' instructor'),(r"[Tt]he professor",lambda m:m.group(0)[:-9]+'instructor'),(r"\bProfessor's",'Instructor\'s'),(r"\b[Pp]rofessors?\b",lambda m:'instructor'+('s' if m.group(0).endswith('s') else '')),
 (r"(?<=[>.!?] )Presentation 4",'The capstone project'),(r"Presentation 4",'the capstone project'),(r"(?<=[>.!?] )Presentation 3",'The forecasting project'),(r"Presentation 3",'the forecasting project'),(r"Presentation 2",'the case-study project'),
 (r"AN ?30[06](?:-\d+)?",'this course'),
 (r"[Tt]he this course",lambda m:'This course' if m.group(0)[0]=='T' and False else 'this course'),(r"The this course",'This course'),
 (r"this course P[1-5]\b",'the course projects'),(r"P1–P4",'the projects'),(r"\(Used in P2, P3, P4\)",'(used across the projects)'),(r"Typical Use in P3",'Typical Use'),(r"your P3 ticker",'your ticker'),(r"Your P3 presentation",'Your forecasting presentation'),(r"For P3:",'For a forecasting project:'),(r"the P3 guide",'the forecasting guide'),(r"what P4 requires",'what a text-mining capstone requires'),(r"\bP[1-5]\b",'the project'),
 (r"At Southern Star,",'At a gas pipeline company,'),(r"The Southern Star posting",'A typical data job posting'),(r"Southern Star's responsibilities section",'A typical posting\'s responsibilities section'),(r"Southern Star likely uses",'Companies often use'),(r"Southern Star Central Corp",'Meridian Gas Corp'),(r"Southern Star",'Meridian Gas'),
]
def neutral(t):
    s=BeautifulSoup(t,'html.parser')
    for b in s.select('.box.p4, .box.src'):
        if re.search(r'AN ?30[06]|Presentation \d|[Pp]rofessor|Southern Star|Greenbabe|\bP[1-5]\b',b.get_text()): b.decompose()
    t=str(s)
    for p,r in NEUT: t=re.sub(p,r,t)
    return t
def build(public):
    keep={i:neutral(t) if public else t for i,t in MODH.items() if not(public and (i in PRIV or i in CLASS))}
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
    topics=load_topics()
    for t in topics:
        for f in t['foundations']:
            for lv in f['levels']:
                for i in f['levels'][lv]:
                    if i not in keep and i not in MODH and i not in PRIV: errors.append(f"topic {t['id']} foundation {f['id']} names missing module {i}")
                f['levels'][lv]=[i for i in f['levels'][lv] if i in keep]
        t['foundations']=[f for f in t['foundations'] if any(f['levels'].values())]
        for l in t.get('resources',[]):
            if not l['url'].startswith('https://'): errors.append(f"topic {t['id']} resource {l['title']} is not https")
    chapters=[{'n':c['n'],'title':(c.get('public_title') or c['title']) if public else c['title'],'modules':[i for i in c['modules'] if i in keep]} for c in course['chapters']]
    mods={i:{'min':minutes(t),'ch':int(re.search(r'data-ch="(\d+)"',t).group(1))} for i,t in body.items()}
    LN={'lab-dist':'Distance and similarity','lab-reg':'Regression: drag points, see the line','lab-km':'K-means: step the algorithm','lab-elbow':'Elbow and silhouette','lab-hc':'Hierarchical clustering: cut the tree','lab-tfidf':'TF-IDF: edit documents','lab-vram':'Local-model VRAM calculator'}
    labs=[{'id':i,'name':n} for i,t in body.items() for k,n in LN.items() if 'id="%s"'%k in t]
    seen=set(); labs=[l for l in labs if not(l['name'] in seen or seen.add(l['name']))]
    # integrity
    ids=list(body)
    for i,t in body.items():
        for h in re.findall(r'href="#(m[^"]+)"',t):
            if h not in body: errors.append(f'{i} links to missing {h}')
    data={'title':course['title'],'chapters':chapters,'mods':mods,'paths':paths,'topics':topics,'labs':labs,'build':{'version':ver,'date':today,'private':not public}}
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
