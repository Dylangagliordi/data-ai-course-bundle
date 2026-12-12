#!/usr/bin/env python3
"""Run every Python simulator solution exactly as the in-page sandbox does (same setup code, same check
expression) and store the printed output in sims/py_expected.json. The build shows that output when
Python cannot load (offline). Exits non-zero if any solution fails its own check.
Usage: python3 tools/verify_sims.py"""
import json,os,io,contextlib,re,sys
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src=open(os.path.join(R,'build.py')).read()
shop=json.load(open(os.path.join(R,'sims','shop.json')))
ns_build={'json':json,'shop':shop}
exec(re.search(r'def pyset\(\):.*?\n(?=SIMS=)',src,re.S).group(0),ns_build)
setup=ns_build['pyset']()
g={}; exec(setup,g); g['__pd_ready']=True
tasks=json.load(open(os.path.join(R,'sims','py.json')))
out={}; bad=0
for t in tasks:
    ns=dict(g['__base']); ns.update(g['__fresh']())
    buf=io.StringIO()
    with contextlib.redirect_stdout(buf): exec(compile(t['solution'],t['id'],'exec'),ns)
    ns['__out']=buf.getvalue()
    ok=bool(eval(t['check'],ns))
    # the starter alone must NOT pass (otherwise the task checks nothing)
    ns2=dict(g['__base']); ns2.update(g['__fresh']()); b2=io.StringIO(); starter_pass=False
    try:
        with contextlib.redirect_stdout(b2): exec(compile(t.get('starter',''),t['id'],'exec'),ns2)
        ns2['__out']=b2.getvalue(); starter_pass=bool(eval(t['check'],ns2))
    except Exception: pass
    print(t['id'],'solution passes' if ok else 'SOLUTION FAILS','| starter passes too!' if starter_pass else '')
    bad+=(not ok)+starter_pass
    out[t['id']]={'solution':t['solution'],'out':buf.getvalue()}
json.dump(out,open(os.path.join(R,'sims','py_expected.json'),'w'),indent=1)
sys.exit(1 if bad else 0)
