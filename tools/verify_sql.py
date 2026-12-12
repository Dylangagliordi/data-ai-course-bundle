"""Run the SQL examples on module pages against the course shop database and compare their printed results.

A checkable example is a query block followed directly by its result block:
    <pre class="sql"><code>SELECT ...</code></pre>
    <pre class="sqlres"><code>col_a | col_b
    1     | x</code></pre>
Columns in the result are separated by ' | ' (spacing around the bar is ignored). Numbers are compared to 2 decimals.
Usage: python3 tools/verify_sql.py m17-2 m17-3 ...   (no args: every module with such blocks)
       python3 tools/verify_sql.py --run "SELECT ..."   (print a query's result in the page format)
"""
import html, json, os, re, sqlite3, sys

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def db():
    shop = json.load(open(os.path.join(R, 'sims', 'shop.json')))
    con = sqlite3.connect(':memory:')
    for name in ('orders', 'customers', 'products'):
        cols, rows = shop[name]['cols'], shop[name]['rows']
        con.execute(f'CREATE TABLE {name} ({", ".join(cols)})')
        con.executemany(f'INSERT INTO {name} VALUES ({",".join("?" * len(cols))})', rows)
    return con


def fmt(v):
    if isinstance(v, float):
        v = round(v, 2)
        return str(int(v)) if v == int(v) else str(v)
    return 'NULL' if v is None else str(v)


def run(con, q):
    cur = con.execute(q)
    head = [d[0] for d in cur.description]
    rows = [[fmt(v) for v in r] for r in cur.fetchall()]
    w = [max(len(x) for x in col) for col in zip(head, *rows)]
    line = lambda r: ' | '.join(x.ljust(n) for x, n in zip(r, w)).rstrip()
    return '\n'.join([line(head)] + [line(r) for r in rows])


def norm(s):
    return [[c.strip() for c in ln.split('|')] for ln in s.strip().splitlines() if ln.strip()]


def same(a, b):
    if len(a) != len(b):
        return False
    for ra, rb in zip(a, b):
        if len(ra) != len(rb):
            return False
        for x, y in zip(ra, rb):
            if x == y:
                continue
            try:
                if abs(float(x) - float(y)) < 0.006:
                    continue
            except ValueError:
                pass
            return False
    return True


if __name__ == '__main__':
    con = db()
    if sys.argv[1:2] == ['--run']:
        print(run(con, sys.argv[2]))
        sys.exit(0)
    ids = sys.argv[1:] or sorted(f[:-5] for f in os.listdir(os.path.join(R, 'modules')) if f.endswith('.html'))
    fails = total = 0
    for i in ids:
        t = open(os.path.join(R, 'modules', i + '.html')).read()
        pairs = re.findall(r'<pre class="sql"><code>(.*?)</code></pre>\s*<pre class="sqlres"><code>(.*?)</code></pre>', t, re.S)
        for q, res in pairs:
            q, res = html.unescape(re.sub('<[^>]+>', '', q)), html.unescape(re.sub('<[^>]+>', '', res))
            total += 1
            try:
                got = run(con, q)
            except Exception as e:
                got = f'ERROR {e}'
            if not same(norm(got), norm(res)):
                fails += 1
                print(f'{i} FAIL\n--- query\n{q}\n--- page\n{res}\n--- got\n{got}\n')
        if pairs:
            print(f'{i} {len(pairs)} queries checked')
    print(f'total {total}, fails {fails}')
    sys.exit(1 if fails else 0)
