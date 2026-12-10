import re,json,hashlib
h=open('/home/claude/fold/new/index.html').read()
pre=h[:12967]
css=pre[pre.find('<style>',1484-10)+7:pre.rfind('</style>')]
open('src/reader.css','w').write(css)
arts=list(re.finditer(r'<article class="module".*?</article>',h,re.S))
chap={}
order=[]
for m in arts:
    t=m.group(0); i=re.search(r'id="([^"]+)"',t).group(1); ch=int(re.search(r'data-ch="(\d+)"',t).group(1))
    open(f'modules/{i}.html','w').write(t+'\n')
    chap.setdefault(ch,[]).append(i)
# script: CH titles + labs
s=h[h.find('<script>')+8:h.rfind('</script>')]
CH=json.loads(re.search(r'var CH = (\[.*?\]);',s).group(1))
labs=s[s.find('/* ---------- helpers ---------- */'):s.find('refresh();\nshow();')]
open('src/labs.js','w').write(labs)
course={'title':'Clustering & Regression from Zero','chapters':[{'n':n,'title':CH[n],'modules':chap[n]} for n in sorted(chap)]}
json.dump(course,open('course.json','w'),indent=1)
# lab html fragments referenced by id live inside articles, so nothing else needed
# checksum of module text for lossless check
ck={i:hashlib.md5(open(f'modules/{i}.html').read().strip().encode()).hexdigest() for c in course['chapters'] for i in c['modules']}
json.dump(ck,open('tools/split_checksums.json','w'))
print(len(arts),len(course['chapters']),len(css),len(labs))
