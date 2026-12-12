#!/usr/bin/env python3
"""Run the Python code blocks in modules and compare them with the output blocks shown after them.
A <pre> right after a code block that holds no code-like lines is treated as that block's expected output.
A block whose expected output is an error (a line like 'NameError: ...') must raise that error.
Blocks in one module share a namespace, in order, like a notebook.
Usage: python3 tools/verify_code.py m25-1 m25-2 ...   (or --all-new for modules listed in tools/verified.json)"""
import sys,re,io,contextlib,html,os,json,traceback
from bs4 import BeautifulSoup
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE=re.compile(r'(^|\n)\s*(import |from |def |for |if |while |print\(|return |[A-Za-z_][\w\[\]"\', ]*\s=[^=]|[A-Za-z_]\w*\.[a-z_]+\()')
def blocks(i):
    s=BeautifulSoup(open(os.path.join(R,'modules',i+'.html'),encoding='utf-8').read(),'html.parser')
    return [p.get_text() for p in s.select('pre') if 'nr' not in (p.get('class') or [])]
def norm(s): return '\n'.join(l.rstrip() for l in s.strip().splitlines())
def run(i,lang_skip=('SELECT','WITH','=','LET\n','FUNCTION()')):
    bs=blocks(i); ns={}; ok=True; prev=None; results=[]
    for b in bs:
        t=b.strip()
        if prev is not None and not CODE.search(t):
            exp=t; out,err=prev
            if re.search(r'^\w+Error:',exp,re.M):
                name=re.search(r'^(\w+Error):',exp,re.M).group(1)
                good=err is not None and name in err
                results.append(('error '+name,good, err))
            else:
                good=norm(out)==norm(exp)
                results.append(('output',good,out if not good else ''))
            ok&=good; prev=None; continue
        if t.upper().startswith(lang_skip) or t.startswith('Traceback') or not CODE.search(t): prev=None; continue
        buf=io.StringIO(); err=None
        try:
            with contextlib.redirect_stdout(buf): exec(compile(t,i,'exec'),ns)
        except Exception as e: err=type(e).__name__+': '+str(e)
        prev=(buf.getvalue(),err)
        if err and not re.search(r'Error',''.join(bs[bs.index(b)+1:bs.index(b)+2])): results.append(('unexpected error',False,err)); ok=False
    return ok,results
if __name__=='__main__':
    ids=sys.argv[1:]
    allok=True
    for i in ids:
        ok,res=run(i); allok&=ok
        print(i,'OK' if ok else 'FAIL',len(res),'checks')
        for k,g,d in res:
            if not g: print('   ',k,'\n      got:',repr(d)[:400])
    sys.exit(0 if allok else 1)
