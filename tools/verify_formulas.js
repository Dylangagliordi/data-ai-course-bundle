// Checks spreadsheet formulas written on module pages against the course's own formula engine.
// A checkable line looks like:  =SUMIFS(G2:G9,C2:C9,"North")   → 103
// Sheet layout (stated on the pages): orders in A1:G9, products in K1:N5, customers in P1:S7.
// Usage: node tools/verify_formulas.js m17-6 m17-7 ...   (no args = every module that has such lines)
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = path.join(__dirname, '..');
const ctx = { console, Math, Date, JSON, Array, Object, String, Number, isNaN, parseFloat, parseInt, RegExp, Error };
ctx.window = ctx; ctx.DATA = { shop: {}, sims: {} }; ctx.SIMT = {}; ctx.each = (l, f) => Array.prototype.forEach.call(l, f); ctx.esc = s => String(s); ctx.document = { querySelectorAll: () => [], getElementById: () => null };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(R, 'src/sims.js'), 'utf8') + '\nthis.Sims = Sims;', ctx);
const shop = JSON.parse(fs.readFileSync(path.join(R, 'sims/shop.json'), 'utf8'));
const cells = {};
const put = (col0, heads, rows) => {
  const L = c => String.fromCharCode(65 + c);
  heads.forEach((h, j) => { cells[L(col0 + j) + '1'] = h; });
  rows.forEach((r, i) => r.forEach((v, j) => { cells[L(col0 + j) + (i + 2)] = v; }));
};
const ocols = shop.orders.cols, keep = shop.sheet_cols.map(c => ocols.indexOf(c));
put(0, shop.sheet_heads, shop.orders.rows.map(r => keep.map(k => r[k])));
put(10, shop.products.cols, shop.products.rows);
put(15, shop.customers.cols, shop.customers.rows);
const decode = s => s.replace(/<[^>]+>/g, '').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
let ids = process.argv.slice(2), fails = 0, total = 0;
if (!ids.length) ids = fs.readdirSync(path.join(R, 'modules')).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5));
for (const id of ids) {
  const html = fs.readFileSync(path.join(R, 'modules', id + '.html'), 'utf8');
  const blocks = [...html.matchAll(/<pre class="xl"><code>([\s\S]*?)<\/code><\/pre>/g)].map(m => decode(m[1]));
  let n = 0;
  for (const b of blocks) for (const line of b.split('\n')) {
    const m = line.match(/^\s*(=.+?)\s+→\s+(.+?)\s*$/); if (!m) continue;
    n++; total++;
    const sh = new ctx.Sims.Sheet(Object.assign({}, cells));
    sh.set('Z1', m[1]);
    let got = sh.get('Z1');
    if (Array.isArray(got)) got = got.map(r => r.join(' | ')).join(' ; ');
    const want = m[2].replace(/^"|"$/g, '');
    const ok = String(got) === want || (typeof got === 'number' && Math.abs(got - parseFloat(want)) < 0.006 && /^-?[\d.]+$/.test(want));
    if (!ok) { fails++; console.log(`${id} FAIL ${m[1]}  want ${want}  got ${JSON.stringify(got)}`); }
  }
  if (n) console.log(`${id} ${n} formulas checked`);
}
console.log(`total ${total}, fails ${fails}`);
process.exit(fails ? 1 : 0);
