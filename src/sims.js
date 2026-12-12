/* ---------- simulators: spreadsheet (own formula engine), SQL (sql.js, inlined), Python (Pyodide from CDN) ---------- */
var Sims = (function(){
  var SHOP = DATA.shop || {};
  var TASKS = {}; ["sheet","sql","py"].forEach(function(k){ (SIMT[k] || []).forEach(function(t){ t.kind = k; TASKS[t.id] = t; }); });
  var PASSK = "crf-sim-pass";
  var passed = {}; try { passed = JSON.parse(ls(PASSK, "{}")) || {}; } catch(e){}
  function markPass(id){ passed[id] = 1; lset(PASSK, JSON.stringify(passed)); }

  /* ===== formula engine ===== */
  function Err(code){ this.e = code; } Err.prototype.toString = function(){ return this.e; };
  function isErr(v){ return v instanceof Err; }
  var E = {div:new Err("#DIV/0!"), na:new Err("#N/A"), name:new Err("#NAME?"), val:new Err("#VALUE!"), ref:new Err("#REF!"), calc:new Err("#CALC!"), spill:new Err("#SPILL!"), circ:new Err("#CIRC!")};
  function colNum(s){ var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64); return n; }
  function colName(n){ var s = ""; while (n > 0){ var r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; }
  function addr(c, r){ return colName(c) + r; }
  function parseAddr(a){ var m = /^\$?([A-Z]+)\$?(\d+)$/.exec(a.toUpperCase()); return m ? {c:colNum(m[1]), r:+m[2]} : null; }
  function tokenize(src){
    var t = [], i = 0, m;
    var re = {ws:/^\s+/, num:/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i, str:/^"((?:[^"]|"")*)"/, ref:/^\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?/, name:/^[A-Za-z_][A-Za-z0-9_.]*/, op:/^(<>|<=|>=|[-+*\/^&=<>(),;%])/};
    while (i < src.length){
      var s = src.slice(i);
      if ((m = re.ws.exec(s))){ i += m[0].length; continue; }
      if ((m = re.num.exec(s))){ t.push({k:"num", v:parseFloat(m[0])}); i += m[0].length; continue; }
      if ((m = re.str.exec(s))){ t.push({k:"str", v:m[1].replace(/""/g, '"')}); i += m[0].length; continue; }
      if ((m = re.ref.exec(s)) && !/^[A-Za-z_]/.test(s.slice(m[0].length)) && s.charAt(m[0].length) !== "("){ t.push({k:"ref", v:m[0].toUpperCase().replace(/\$/g, "")}); i += m[0].length; continue; }
      if ((m = re.name.exec(s))){ t.push({k:"name", v:m[0].toUpperCase()}); i += m[0].length; continue; }
      if ((m = re.op.exec(s))){ t.push({k:"op", v:m[0] === ";" ? "," : m[0]}); i += m[0].length; continue; }
      throw new Err("#NAME?");
    }
    return t;
  }
  function parse(src){
    var t = tokenize(src), p = 0;
    function peek(v){ return t[p] && t[p].k === "op" && t[p].v === v; }
    function eat(v){ if (!peek(v)) throw new Err("#VALUE!"); p++; }
    var BIN = [["=","<>","<",">","<=",">="],["&"],["+","-"],["*","/"],["^"]];
    function lvl(i){
      if (i === BIN.length) return unary();
      var l = lvl(i + 1);
      while (t[p] && t[p].k === "op" && BIN[i].indexOf(t[p].v) >= 0){ var o = t[p++].v; l = {k:"bin", o:o, a:l, b:lvl(i + 1)}; }
      return l;
    }
    function unary(){ if (peek("-")){ p++; return {k:"neg", a:unary()}; } if (peek("+")){ p++; return unary(); } var x = postfix(); return x; }
    function postfix(){ var x = prim(); while (peek("%")){ p++; x = {k:"bin", o:"/", a:x, b:{k:"lit", v:100}}; } return x; }
    function prim(){
      var tk = t[p++]; if (!tk) throw new Err("#VALUE!");
      if (tk.k === "num" || tk.k === "str") return {k:"lit", v:tk.v};
      if (tk.k === "ref") return tk.v.indexOf(":") >= 0 ? {k:"range", v:tk.v} : {k:"ref", v:tk.v};
      if (tk.k === "name"){
        if (peek("(")){ p++; var args = []; if (!peek(")")){ args.push(lvl(0)); while (peek(",")){ p++; args.push(lvl(0)); } } eat(")"); return {k:"fn", n:tk.v, args:args}; }
        if (tk.v === "TRUE" || tk.v === "FALSE") return {k:"lit", v:tk.v === "TRUE"};
        return {k:"name", v:tk.v};
      }
      if (tk.k === "op" && tk.v === "("){ var e = lvl(0); eat(")"); return e; }
      throw new Err("#VALUE!");
    }
    var ast = lvl(0); if (p < t.length) throw new Err("#VALUE!"); return ast;
  }
  function Sheet(cells){ this.raw = {}; this.cache = {}; this.busy = {}; var me = this; Object.keys(cells || {}).forEach(function(k){ me.raw[k] = cells[k]; }); }
  Sheet.prototype.set = function(a, v){ if (v === "" || v == null) delete this.raw[a]; else this.raw[a] = v; this.cache = {}; };
  Sheet.prototype.get = function(a){
    if (a in this.cache) return this.cache[a];
    var r = this.raw[a], v;
    if (r === undefined) v = null;
    else if (typeof r === "string" && r.charAt(0) === "="){
      if (this.busy[a]) return E.circ;
      this.busy[a] = 1;
      try { v = this.evalAst(parse(r.slice(1)), {}); } catch(e){ v = isErr(e) ? e : E.val; }
      delete this.busy[a];
    } else if (typeof r === "string" && r.trim() !== "" && !isNaN(+r)) v = +r;
    else v = r;
    this.cache[a] = v; return v;
  };
  Sheet.prototype.range = function(s){ var ab = s.split(":"), a = parseAddr(ab[0]), b = parseAddr(ab[1]); if (!a || !b) return E.ref; var out = []; for (var r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r); r++){ var row = []; for (var c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++){ var v = this.get(addr(c, r)); row.push(Array.isArray(v) ? v[0][0] : v); } out.push(row); } return out; };
  function scalar(v){ return Array.isArray(v) ? v[0][0] : v; }
  function num(v){ v = scalar(v); if (isErr(v)) throw v; if (v === null || v === "") return 0; if (typeof v === "boolean") return v ? 1 : 0; if (typeof v === "number") return v; var n = +v; if (isNaN(n)) throw E.val; return n; }
  function str(v){ v = scalar(v); if (isErr(v)) throw v; if (v === null) return ""; if (typeof v === "boolean") return v ? "TRUE" : "FALSE"; return String(v); }
  function bool(v){ v = scalar(v); if (isErr(v)) throw v; if (typeof v === "string"){ if (/^true$/i.test(v)) return true; if (/^false$/i.test(v)) return false; throw E.val; } return !!v; }
  function flatten(args){ var o = []; args.forEach(function(a){ if (Array.isArray(a)) a.forEach(function(r){ r.forEach(function(x){ o.push(x); }); }); else o.push(a); }); return o; }
  function nums(args, strict){ var o = []; args.forEach(function(a){ if (Array.isArray(a)) a.forEach(function(r){ r.forEach(function(x){ if (isErr(x)) throw x; if (typeof x === "number") o.push(x); }); }); else { if (isErr(a)) throw a; if (a !== null && a !== "") o.push(num(a)); } }); return o; }
  function map2(a, b, f){
    var A = Array.isArray(a), B = Array.isArray(b);
    if (!A && !B) return f(a, b);
    var ra = A ? a.length : 1, ca = A ? a[0].length : 1, rb = B ? b.length : 1, cb = B ? b[0].length : 1, R = Math.max(ra, rb), C = Math.max(ca, cb), out = [];
    for (var i = 0; i < R; i++){ var row = []; for (var j = 0; j < C; j++){ var x = A ? (a[ra === 1 ? 0 : i] || [])[ca === 1 ? 0 : j] : a, y = B ? (b[rb === 1 ? 0 : i] || [])[cb === 1 ? 0 : j] : b; var v; try { v = (x === undefined || y === undefined) ? E.na : f(x, y); } catch(e){ v = isErr(e) ? e : E.val; } row.push(v); } out.push(row); }
    return out;
  }
  function cmp(x, y){ if (typeof x === "string" && typeof y === "string"){ x = x.toLowerCase(); y = y.toLowerCase(); } if (x === null) x = typeof y === "string" ? "" : 0; if (y === null) y = typeof x === "string" ? "" : 0; return x < y ? -1 : x > y ? 1 : 0; }
  function binop(o, x, y){
    if (isErr(x)) throw x; if (isErr(y)) throw y;
    switch (o){
      case "+": return num(x) + num(y); case "-": return num(x) - num(y); case "*": return num(x) * num(y);
      case "/": var d = num(y); if (d === 0) throw E.div; return num(x) / d;
      case "^": return Math.pow(num(x), num(y)); case "&": return str(x) + str(y);
      case "=": return cmp(x, y) === 0; case "<>": return cmp(x, y) !== 0; case "<": return cmp(x, y) < 0; case ">": return cmp(x, y) > 0; case "<=": return cmp(x, y) <= 0; case ">=": return cmp(x, y) >= 0;
    }
  }
  function crit(c){
    c = scalar(c);
    if (typeof c === "number") return function(v){ return typeof v === "number" ? v === c : (v !== null && +v === c && String(v).trim() !== ""); };
    var s = str(c), m = /^(<>|<=|>=|=|<|>)?(.*)$/.exec(s), op = m[1] || "=", rhs = m[2], isN = rhs !== "" && !isNaN(+rhs);
    if (isN){ var n = +rhs; return function(v){ if (typeof v !== "number") return op === "<>"; return binop(op, v, n); }; }
    var rx = new RegExp("^" + rhs.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", "i");
    if (op === "=") return function(v){ return rhs === "" ? (v === null || v === "") : rx.test(v === null ? "" : String(v)); };
    if (op === "<>") return function(v){ return !rx.test(v === null ? "" : String(v)); };
    return function(v){ return v !== null && typeof v !== "number" && binop(op, String(v), rhs); };
  }
  function ifs(sumR, pairs){
    var keep = null;
    for (var i = 0; i < pairs.length; i += 2){ var r = pairs[i], f = crit(pairs[i + 1]); if (!Array.isArray(r)) throw E.val; var k = flatten([r]).map(function(v){ return f(v); }); if (keep && keep.length !== k.length) throw E.val; keep = keep ? keep.map(function(x, j){ return x && k[j]; }) : k; }
    var vals = sumR ? flatten([sumR]) : keep.map(function(){ return 1; });
    if (vals.length !== keep.length) throw E.val;
    return vals.filter(function(v, j){ return keep[j]; });
  }
  function col(arr, j){ return arr.map(function(r){ return r[j]; }); }
  function lookupIdx(v, list, exact){ v = scalar(v); for (var i = 0; i < list.length; i++){ if (cmp(list[i], v) === 0) return i; } if (!exact){ var best = -1; for (var k = 0; k < list.length; k++){ if (typeof list[k] === typeof v && cmp(list[k], v) <= 0) best = k; } return best; } return -1; }
  function dateParts(v){ v = scalar(v); var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v)); if (!m) throw E.val; return [+m[1], +m[2], +m[3]]; }
  var FN = {
    SUM:function(a){ return nums(a).reduce(function(s, x){ return s + x; }, 0); },
    AVERAGE:function(a){ var n = nums(a); if (!n.length) throw E.div; return FN.SUM(a) / n.length; },
    MIN:function(a){ var n = nums(a); return n.length ? Math.min.apply(null, n) : 0; }, MAX:function(a){ var n = nums(a); return n.length ? Math.max.apply(null, n) : 0; },
    COUNT:function(a){ return nums(a).length; }, COUNTA:function(a){ return flatten(a).filter(function(v){ return v !== null && v !== ""; }).length; }, COUNTBLANK:function(a){ return flatten(a).filter(function(v){ return v === null || v === ""; }).length; },
    MEDIAN:function(a){ var n = nums(a).sort(function(x, y){ return x - y; }); if (!n.length) throw E.num; var h = n.length >> 1; return n.length % 2 ? n[h] : (n[h - 1] + n[h]) / 2; },
    LARGE:function(a){ var n = nums([a[0]]).sort(function(x, y){ return y - x; }), k = num(a[1]); if (k < 1 || k > n.length) throw E.val; return n[k - 1]; },
    SMALL:function(a){ var n = nums([a[0]]).sort(function(x, y){ return x - y; }), k = num(a[1]); if (k < 1 || k > n.length) throw E.val; return n[k - 1]; },
    ROUND:function(a){ var d = a.length > 1 ? num(a[1]) : 0, f = Math.pow(10, d); return Math.round(num(a[0]) * f + 1e-9 * Math.sign(num(a[0]))) / f; },
    ABS:function(a){ return Math.abs(num(a[0])); }, SQRT:function(a){ var x = num(a[0]); if (x < 0) throw E.val; return Math.sqrt(x); },
    AND:function(a){ return flatten(a).every(function(v){ return bool(v); }); }, OR:function(a){ return flatten(a).some(function(v){ return bool(v); }); }, NOT:function(a){ return !bool(a[0]); },
    SUMIF:function(a){ return ifs(a.length > 2 ? a[2] : a[0], [a[0], a[1]]).reduce(function(s, v){ return s + (typeof v === "number" ? v : 0); }, 0); },
    SUMIFS:function(a){ return ifs(a[0], a.slice(1)).reduce(function(s, v){ return s + (typeof v === "number" ? v : 0); }, 0); },
    COUNTIF:function(a){ return ifs(null, a).length; }, COUNTIFS:function(a){ return ifs(null, a).length; },
    AVERAGEIF:function(a){ var v = ifs(a.length > 2 ? a[2] : a[0], [a[0], a[1]]).filter(function(x){ return typeof x === "number"; }); if (!v.length) throw E.div; return v.reduce(function(s, x){ return s + x; }, 0) / v.length; },
    AVERAGEIFS:function(a){ var v = ifs(a[0], a.slice(1)).filter(function(x){ return typeof x === "number"; }); if (!v.length) throw E.div; return v.reduce(function(s, x){ return s + x; }, 0) / v.length; },
    SUMPRODUCT:function(a){ var arrs = a.map(function(x){ return Array.isArray(x) ? flatten([x]) : [x]; }), n = arrs[0].length, s = 0; arrs.forEach(function(x){ if (x.length !== n) throw E.val; }); for (var i = 0; i < n; i++){ var p = 1; arrs.forEach(function(x){ p *= typeof x[i] === "boolean" ? (x[i] ? 1 : 0) : (typeof x[i] === "number" ? x[i] : 0); }); s += p; } return s; },
    VLOOKUP:function(a){ var tb = a[1]; if (!Array.isArray(tb)) throw E.val; var k = num(a[2]), exact = a.length > 3 ? !bool(a[3]) : false; if (k < 1 || k > tb[0].length) throw E.ref; var i = lookupIdx(a[0], col(tb, 0), exact); if (i < 0) throw E.na; return tb[i][k - 1]; },
    XLOOKUP:function(a){ var keys = flatten([a[1]]), vals = a[2], i = lookupIdx(a[0], keys, true); if (i < 0){ if (a.length > 3) return scalar(a[3]); throw E.na; } if (!Array.isArray(vals)) return vals; if (vals.length === keys.length) return vals[i].length > 1 ? [vals[i]] : vals[i][0]; var c = vals.map(function(r){ return [r[i]]; }); return c.length > 1 ? c : c[0][0]; },
    MATCH:function(a){ var i = lookupIdx(a[0], flatten([a[1]]), a.length > 2 ? num(a[2]) === 0 : false); if (i < 0) throw E.na; return i + 1; },
    INDEX:function(a){ var tb = a[0]; if (!Array.isArray(tb)) return tb; var r = num(a[1]), c = a.length > 2 ? num(a[2]) : 1; if (tb.length === 1 && a.length === 2){ c = r; r = 1; } if (r < 1 || r > tb.length || c < 1 || c > tb[0].length) throw E.ref; return tb[r - 1][c - 1]; },
    LEFT:function(a){ return str(a[0]).slice(0, a.length > 1 ? num(a[1]) : 1); }, RIGHT:function(a){ var s = str(a[0]), n = a.length > 1 ? num(a[1]) : 1; return n ? s.slice(-n) : ""; }, MID:function(a){ return str(a[0]).substr(num(a[1]) - 1, num(a[2])); },
    LEN:function(a){ return str(a[0]).length; }, UPPER:function(a){ return str(a[0]).toUpperCase(); }, LOWER:function(a){ return str(a[0]).toLowerCase(); },
    SUBSTITUTE:function(a){ var s = str(a[0]), o = str(a[1]), nw = str(a[2]); if (!o) return s; if (a.length > 3){ var k = num(a[3]), i = -1; while (k-- > 0){ i = s.indexOf(o, i + 1); if (i < 0) return s; } return s.slice(0, i) + nw + s.slice(i + o.length); } return s.split(o).join(nw); },
    FIND:function(a){ var i = str(a[1]).indexOf(str(a[0]), (a.length > 2 ? num(a[2]) : 1) - 1); if (i < 0) throw E.val; return i + 1; },
    SEARCH:function(a){ var i = str(a[1]).toLowerCase().indexOf(str(a[0]).toLowerCase(), (a.length > 2 ? num(a[2]) : 1) - 1); if (i < 0) throw E.val; return i + 1; },
    TEXTBEFORE:function(a){ var s = str(a[0]), i = s.indexOf(str(a[1])); if (i < 0) throw E.na; return s.slice(0, i); },
    TEXTAFTER:function(a){ var s = str(a[0]), d = str(a[1]), i = s.indexOf(d); if (i < 0) throw E.na; return s.slice(i + d.length); },
    VALUE:function(a){ var s = str(a[0]).trim().replace(/,/g, ""), v = Number(s); if (s === "" || isNaN(v)) throw E.val; return v; },
    PROPER:function(a){ return str(a[0]).toLowerCase().replace(/(^|[^a-z])([a-z])/g, function(m, p, c){ return p + c.toUpperCase(); }); },
    TRIM:function(a){ return str(a[0]).trim().replace(/\s+/g, " "); }, CONCAT:function(a){ return flatten(a).map(str).join(""); }, CONCATENATE:function(a){ return FN.CONCAT(a); },
    TEXTJOIN:function(a){ var d = str(a[0]), skip = bool(a[1]); return flatten(a.slice(2)).filter(function(v){ return !skip || (v !== null && v !== ""); }).map(str).join(d); },
    TEXT:function(a){ var v = num(a[0]), f = str(a[1]); var dec = (f.split(".")[1] || "").replace(/[^0#]/g, "").length; var s = v.toFixed(dec); if (f.indexOf(",") >= 0) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ","); if (f.indexOf("%") >= 0) s = (v * 100).toFixed(dec) + "%"; return (f.charAt(0) === "$" ? "$" : "") + s; },
    YEAR:function(a){ return dateParts(a[0])[0]; }, MONTH:function(a){ return dateParts(a[0])[1]; }, DAY:function(a){ return dateParts(a[0])[2]; },
    ROWS:function(a){ return Array.isArray(a[0]) ? a[0].length : 1; }, COLUMNS:function(a){ return Array.isArray(a[0]) ? a[0][0].length : 1; },
    ISBLANK:function(a){ var v = scalar(a[0]); return v === null; }, ISNUMBER:function(a){ return typeof scalar(a[0]) === "number"; }, ISTEXT:function(a){ return typeof scalar(a[0]) === "string"; },
    FILTER:function(a){ var tb = a[0], inc = a[1]; if (!Array.isArray(tb) || !Array.isArray(inc)) throw E.val; var keep = flatten([inc]).map(function(v){ return isErr(v) ? false : bool(v); }), out; if (keep.length === tb.length) out = tb.filter(function(r, i){ return keep[i]; }); else if (keep.length === tb[0].length) out = tb.map(function(r){ return r.filter(function(x, j){ return keep[j]; }); }); else throw E.val; if (!out.length || !out[0].length){ if (a.length > 2) return scalar(a[2]); throw E.calc; } return out; },
    SORT:function(a){ var tb = Array.isArray(a[0]) ? a[0].map(function(r){ return r.slice(); }) : [[a[0]]], k = a.length > 1 && a[1] !== null ? num(a[1]) - 1 : 0, ord = a.length > 2 && a[2] !== null ? num(a[2]) : 1; return tb.sort(function(x, y){ return cmp(x[k], y[k]) * ord; }); },
    SORTBY:function(a){ var tb = a[0].map(function(r, i){ return {r:r, i:i}; }), by = flatten([a[1]]), ord = a.length > 2 ? num(a[2]) : 1; return tb.sort(function(x, y){ return cmp(by[x.i], by[y.i]) * ord; }).map(function(o){ return o.r; }); },
    UNIQUE:function(a){ var tb = Array.isArray(a[0]) ? a[0] : [[a[0]]], seen = {}, out = []; tb.forEach(function(r){ var k = r.map(function(x){ return typeof x + ":" + String(x).toLowerCase(); }).join("|"); if (!seen[k]){ seen[k] = 1; out.push(r); } }); return out; },
    TRANSPOSE:function(a){ var tb = a[0]; return tb[0].map(function(x, j){ return tb.map(function(r){ return r[j]; }); }); },
    "STDEV.S":function(a){ var n = nums(a); if (n.length < 2) throw E.div; var m = n.reduce(function(s, x){ return s + x; }, 0) / n.length; return Math.sqrt(n.reduce(function(s, x){ return s + (x - m) * (x - m); }, 0) / (n.length - 1)); },
    STDEV:function(a){ return FN["STDEV.S"](a); },
    "VAR.S":function(a){ var s = FN["STDEV.S"](a); return s * s; },
    CORREL:function(a){ var x = nums([a[0]]), y = nums([a[1]]); if (x.length !== y.length || x.length < 2) throw E.na; var mx = x.reduce(function(s, v){ return s + v; }, 0) / x.length, my = y.reduce(function(s, v){ return s + v; }, 0) / y.length, sxy = 0, sxx = 0, syy = 0; for (var i = 0; i < x.length; i++){ sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) * (x[i] - mx); syy += (y[i] - my) * (y[i] - my); } if (!sxx || !syy) throw E.div; return sxy / Math.sqrt(sxx * syy); },
    SLOPE:function(a){ var y = nums([a[0]]), x = nums([a[1]]); if (x.length !== y.length || x.length < 2) throw E.na; var mx = x.reduce(function(s, v){ return s + v; }, 0) / x.length, my = y.reduce(function(s, v){ return s + v; }, 0) / y.length, sxy = 0, sxx = 0; for (var i = 0; i < x.length; i++){ sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) * (x[i] - mx); } if (!sxx) throw E.div; return sxy / sxx; },
    INTERCEPT:function(a){ var y = nums([a[0]]), x = nums([a[1]]), b = FN.SLOPE(a); return y.reduce(function(s, v){ return s + v; }, 0) / y.length - b * x.reduce(function(s, v){ return s + v; }, 0) / x.length; },
    RSQ:function(a){ var r = FN.CORREL([a[1], a[0]]); return r * r; },
    POWER:function(a){ return Math.pow(num(a[0]), num(a[1])); },
    SEQUENCE:function(a){ var r = num(a[0]), c = a.length > 1 ? num(a[1]) : 1, s = a.length > 2 ? num(a[2]) : 1, st = a.length > 3 ? num(a[3]) : 1, out = []; for (var i = 0; i < r; i++){ var row = []; for (var j = 0; j < c; j++) row.push(s + (i * c + j) * st); out.push(row); } return out; }
  };
  E.num = new Err("#NUM!");
  Sheet.prototype.evalAst = function(n, env){
    var me = this;
    switch (n.k){
      case "lit": return n.v;
      case "ref": return this.get(n.v);
      case "range": return this.range(n.v);
      case "name": if (n.v in env) return env[n.v]; throw E.name;
      case "neg": var a = this.evalAst(n.a, env); return Array.isArray(a) ? map2(a, 0, function(x){ return -num(x); }) : -num(a);
      case "bin": var x = this.evalAst(n.a, env), y = this.evalAst(n.b, env); return map2(x, y, function(p, q){ return binop(n.o, p, q); });
      case "fn":
        if (n.n === "IF"){ var c = this.evalAst(n.args[0], env); if (Array.isArray(c)){ var tv = n.args.length > 1 ? this.evalAst(n.args[1], env) : true, fv = n.args.length > 2 ? this.evalAst(n.args[2], env) : false; return map2(map2(c, tv, function(cc, t){ return [cc, t]; }), fv, function(pr, f){ return bool(pr[0]) ? pr[1] : f; }); } return bool(c) ? (n.args.length > 1 ? this.evalAst(n.args[1], env) : true) : (n.args.length > 2 ? this.evalAst(n.args[2], env) : false); }
        if (n.n === "IFS"){ if (n.args.length < 2 || n.args.length % 2) throw E.val; for (var q = 0; q < n.args.length; q += 2){ var cv = scalar(this.evalAst(n.args[q], env)); if (isErr(cv)) throw cv; if (bool(cv)) return this.evalAst(n.args[q + 1], env); } throw E.na; }
        if (n.n === "IFERROR"){ var v; try { v = this.evalAst(n.args[0], env); } catch(e){ v = e; } return isErr(scalar(v)) ? this.evalAst(n.args[1], env) : v; }
        if (n.n === "IFNA"){ var w; try { w = this.evalAst(n.args[0], env); } catch(e){ w = e; } return scalar(w) === E.na || (isErr(scalar(w)) && scalar(w).e === "#N/A") ? this.evalAst(n.args[1], env) : w; }
        if (n.n === "LET"){ var env2 = Object.create(env); for (var i = 0; i + 1 < n.args.length; i += 2){ if (n.args[i].k !== "name") throw E.val; env2[n.args[i].v] = this.evalAst(n.args[i + 1], env2); } return this.evalAst(n.args[n.args.length - 1], env2); }
        var f = FN[n.n]; if (!f) throw E.name;
        var args = n.args.map(function(x){ return me.evalAst(x, env); });
        return f(args);
    }
  };
  function show(v){
    if (v === null || v === undefined) return "";
    if (isErr(v)) return v.e;
    if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
    if (typeof v === "number"){ if (!isFinite(v)) return "#NUM!"; var s = Math.abs(v) >= 1e11 || (Math.abs(v) < 1e-6 && v !== 0) ? v.toExponential(4) : String(+v.toPrecision(11)); return s; }
    return String(v);
  }
  function sameVal(a, b){ if (typeof b === "number") return typeof a === "number" && Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)); return String(a).toLowerCase() === String(b).toLowerCase(); }

  /* ===== spreadsheet UI ===== */
  function orderCells(){
    var cells = {}, o = SHOP.orders || {cols:[], rows:[]}, cols = SHOP.sheet_cols || o.cols;
    cols.forEach(function(h, j){ cells[addr(j + 1, 1)] = SHOP.sheet_heads ? SHOP.sheet_heads[j] : h; });
    o.rows.forEach(function(r, i){ cols.forEach(function(h, j){ cells[addr(j + 1, i + 2)] = r[o.cols.indexOf(h)]; }); });
    return cells;
  }
  function sheetSim(host, task){
    var COLS = 11, ROWS = 14, base = orderCells(), sh = new Sheet(base), sel = task.cell || "I2", dataLast = (SHOP.orders ? SHOP.orders.rows.length : 8) + 1;
    (task.given ? Object.keys(task.given) : []).forEach(function(k){ sh.set(k, task.given[k]); base[k] = task.given[k]; });
    host.innerHTML = '<div class="sbar"><span class="nm" aria-live="polite"></span><input class="fx" aria-label="Formula for the selected cell" spellcheck="false" autocomplete="off" placeholder="Type a formula, starting with ="><button type="button" class="btn go">Enter</button></div><div class="sgrid scroll" tabindex="0" aria-label="Spreadsheet grid"></div>';
    var nm = host.querySelector(".nm"), fx = host.querySelector(".fx"), grid = host.querySelector(".sgrid");
    function draw(){
      var spill = {}, h = '<table class="sheet"><thead><tr><th></th>';
      for (var c = 1; c <= COLS; c++) h += '<th>' + colName(c) + '</th>';
      h += '</tr></thead><tbody>';
      Object.keys(sh.raw).forEach(function(a){ var v = sh.get(a); if (Array.isArray(v)){ var p = parseAddr(a), blocked = false; v.forEach(function(r, i){ r.forEach(function(x, j){ if ((i || j) && sh.raw[addr(p.c + j, p.r + i)] !== undefined) blocked = true; }); }); if (blocked){ sh.cache[a] = E.spill; return; } v.forEach(function(r, i){ r.forEach(function(x, j){ spill[addr(p.c + j, p.r + i)] = {v:x, origin:!(i || j)}; }); }); } });
      for (var r = 1; r <= ROWS; r++){ h += '<tr><th>' + r + '</th>'; for (var c2 = 1; c2 <= COLS; c2++){ var a = addr(c2, r), v = spill[a] ? spill[a].v : sh.get(a), cls = [];
          if (r === 1 && c2 <= 7) cls.push("hd"); if (c2 <= 7 && r <= dataLast) cls.push("dat"); if (a === sel) cls.push("sel"); if (spill[a] && !spill[a].origin) cls.push("sp"); if (isErr(v)) cls.push("er"); if (typeof v === "number") cls.push("n"); if (a === task.cell) cls.push("tgt");
          h += '<td data-a="' + a + '" class="' + cls.join(" ") + '">' + esc(show(v)) + '</td>'; } h += '</tr>'; }
      grid.innerHTML = h + '</tbody></table>';
      nm.textContent = sel; var raw = sh.raw[sel]; fx.value = raw == null ? "" : String(raw);
      fx.readOnly = isLocked(sel);
    }
    function isLocked(a){ var p = parseAddr(a); return p.c <= 7 && p.r <= dataLast; }
    function commit(){ if (isLocked(sel)){ toast("The data cells are locked so the answers stay checkable. Use the empty cells to the right."); return; } sh.set(sel, fx.value.trim()); draw(); if (sel === task.cell && api.onChange) api.onChange(); }
    grid.addEventListener("click", function(e){ var td = e.target.closest("td[data-a]"); if (!td) return; sel = td.getAttribute("data-a"); draw(); if (!isLocked(sel)) fx.focus(); });
    fx.addEventListener("keydown", function(e){ if (e.key === "Enter"){ e.preventDefault(); commit(); } });
    host.querySelector(".btn.go").addEventListener("click", commit);
    var api = {
      value:function(){ return sh.get(task.cell); }, formula:function(){ return sh.raw[task.cell] || ""; },
      setFormula:function(f){ sel = task.cell; sh.set(task.cell, f); draw(); }, reset:function(){ sh = new Sheet(base); sel = task.cell; draw(); }
    };
    draw();
    requestAnimationFrame(function(){ var tc = grid.querySelector('td.tgt'); if (tc && grid.scrollWidth > grid.clientWidth) grid.scrollLeft = Math.max(0, tc.offsetLeft - 90); });
    return api;
  }
  function checkSheet(task, api){
    var f = String(api.formula()), v = api.value();
    if (!f) return {ok:false, msg:"Click cell " + task.cell + ", type a formula starting with =, and press Enter."};
    if (f.charAt(0) !== "=") return {ok:false, msg:"That is a typed value, not a formula. Start with = so it updates when the data changes."};
    if (task.must && !new RegExp(task.must, "i").test(f)) return {ok:false, msg:"The number may be right, but this task is practising " + (task.must_label || task.must) + ". Use it in your formula."};
    if (isErr(scalar(v))) return {ok:false, msg:"Your formula returns " + scalar(v).e + ". " + (ERRHELP[scalar(v).e] || "")};
    var exp = task.expect;
    if (Array.isArray(exp)){ var got = Array.isArray(v) ? flatten([v]) : [v]; var ok = got.length === exp.length && got.every(function(x, i){ return sameVal(x, exp[i]); }); return ok ? {ok:true} : {ok:false, msg:"Your formula spills " + got.map(show).join(", ") + ". Expected " + exp.join(", ") + "."}; }
    return sameVal(scalar(v), exp) ? {ok:true} : {ok:false, msg:"Your formula gives " + show(scalar(v)) + ", but the answer is not that. Check the ranges cover rows 2 to 9 and the criteria match the text exactly."};
  }
  var ERRHELP = {"#NAME?":"Excel does not recognise a name: check the spelling of the function and that text is inside double quotes.", "#VALUE!":"Something has the wrong type or ranges have different sizes.", "#DIV/0!":"Something is divided by zero or an empty cell.", "#N/A":"A lookup did not find its value. Check spelling and the lookup column.", "#REF!":"A reference points outside the table.", "#CALC!":"FILTER found nothing that matches.", "#SPILL!":"The result needs empty cells below or to the right. Clear them.", "#CIRC!":"The formula refers to its own cell."};

  /* ===== SQL ===== */
  var sqlP = null;
  function sqlEngine(){
    if (sqlP) return sqlP;
    sqlP = new Promise(function(res, rej){
      if (typeof initSqlJs !== "function") return rej(new Error("no engine"));
      var b64 = (document.getElementById("sqlwasm") || {}).textContent || ""; if (b64.length < 1000) return rej(new Error("no wasm"));
      var bin = atob(b64.trim()), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      initSqlJs({wasmBinary:u}).then(res, rej);
    });
    return sqlP;
  }
  function freshDb(SQL){ var db = new SQL.Database(); db.run(SHOP.sql_ddl || ""); return db; }
  function table(cols, rows, max){ max = max || 60; return '<div class="scroll"><table class="res"><thead><tr>' + cols.map(function(c){ return '<th>' + esc(c) + '</th>'; }).join("") + '</tr></thead><tbody>' + rows.slice(0, max).map(function(r){ return '<tr>' + r.map(function(v){ return '<td' + (typeof v === "number" ? ' class="n"' : "") + '>' + (v === null ? '<span class="nul">NULL</span>' : esc(typeof v === "number" ? +v.toFixed(6) : v)) + '</td>'; }).join("") + '</tr>'; }).join("") + '</tbody></table></div><p class="rc">' + rows.length + ' row' + (rows.length === 1 ? "" : "s") + (rows.length > max ? ", first " + max + " shown" : "") + '</p>'; }
  function normRows(rows, ordered){ var r = rows.map(function(x){ return x.map(function(v){ return typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v; }); }); if (!ordered) r = r.map(JSON.stringify).sort().map(JSON.parse); return JSON.stringify(r); }
  function sqlSim(host, task){
    host.innerHTML = '<div class="schema"></div><textarea class="code" spellcheck="false" aria-label="SQL query" rows="5"></textarea><div class="runrow"><button type="button" class="btn go run">Run query</button><span class="mmeta">Ctrl or Cmd + Enter also runs it</span></div><div class="out" aria-live="polite"></div>';
    var ta = host.querySelector("textarea"), out = host.querySelector(".out"), last = null;
    host.querySelector(".schema").innerHTML = (SHOP.sql_schema || []).map(function(t){ return '<span><b>' + esc(t.name) + '</b> ' + esc(t.cols.join(", ")) + '</span>'; }).join("");
    ta.value = task.starter || "SELECT *\nFROM orders;";
    function run(){
      return sqlEngine().then(function(SQL){
        var db = freshDb(SQL);
        try { var r = db.exec(ta.value); db.close(); if (!r.length){ out.innerHTML = '<p class="mmeta">The query ran but returned no rows.</p>'; last = {cols:[], rows:[]}; } else { var x = r[r.length - 1]; last = {cols:x.columns, rows:x.values}; out.innerHTML = table(x.columns, x.values); } }
        catch(e){ db.close(); last = null; out.innerHTML = '<p class="err">' + esc(String(e.message || e)) + '</p><p class="mmeta">' + esc(sqlHint(String(e.message || e))) + '</p>'; }
        if (api.onChange) api.onChange(); return last;
      }, function(){ out.innerHTML = '<p class="err">The SQL engine could not start in this browser.</p><p class="mmeta">You can still read the task, compare with the solution, and see the expected result below.</p>' + (task.expect ? table(task.expect.cols, task.expect.rows) : ""); last = null; });
    }
    host.querySelector(".run").addEventListener("click", run);
    ta.addEventListener("keydown", function(e){ if (e.key === "Enter" && (e.ctrlKey || e.metaKey)){ e.preventDefault(); run(); } });
    var api = {run:run, result:function(){ return last; }, setCode:function(c){ ta.value = c; }, reset:function(){ ta.value = task.starter || "SELECT *\nFROM orders;"; out.innerHTML = ""; last = null; }};
    return api;
  }
  function sqlHint(m){ if (/no such column/.test(m)) return "A column name is misspelled or belongs to another table. Check the table list above."; if (/no such table/.test(m)) return "The tables are orders, customers and products."; if (/syntax error/.test(m)) return "Look near the word mentioned: a missing comma, a missing quote, or a keyword out of order (SELECT, FROM, WHERE, GROUP BY, HAVING, ORDER BY)."; if (/ambiguous/.test(m)) return "Two tables share that column name. Prefix it, as in orders.customer_id."; if (/misuse of aggregate/.test(m)) return "SUM, COUNT and AVG cannot go in WHERE. Filter groups with HAVING instead."; return ""; }
  function checkSql(task, api){
    var r = api.result(); if (!r) return {ok:false, msg:"Run your query first. If it shows an error, fix that first."};
    var e = task.expect; if (!e) return {ok:false, msg:"This task has no stored answer."};
    if (r.cols.length !== e.cols.length) return {ok:false, msg:"Your result has " + r.cols.length + " column" + (r.cols.length === 1 ? "" : "s") + "; the answer has " + e.cols.length + " (" + e.cols.join(", ") + ")."};
    if (r.rows.length !== e.rows.length) return {ok:false, msg:"Your result has " + r.rows.length + " rows; the answer has " + e.rows.length + ". Check your filter or join."};
    if (normRows(r.rows, task.ordered) !== normRows(e.rows, task.ordered)) return {ok:false, msg:normRows(r.rows, false) === normRows(e.rows, false) ? "Right rows, wrong order. Add or fix ORDER BY." : "Same shape, but some values differ. Compare your numbers with a quick hand calculation."};
    return {ok:true};
  }

  /* ===== Python (Pyodide) ===== */
  var pyP = null, PYV = "0.27.7";
  function pyEngine(status, pandas){
    if (!pyP) pyP = new Promise(function(res, rej){
      status("Loading Python (about 10 MB, only the first time)…");
      var s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/pyodide/v" + PYV + "/full/pyodide.js";
      s.onload = function(){ loadPyodide({indexURL:"https://cdn.jsdelivr.net/pyodide/v" + PYV + "/full/"}).then(function(py){ py.runPython(SHOP.py_setup || ""); res(py); }, rej); };
      s.onerror = function(){ pyP = null; rej(new Error("offline")); };
      document.head.appendChild(s);
    });
    return pyP.then(function(py){ if (pandas && !py._pd){ status("Loading pandas (first time only)…"); return py.loadPackage("pandas").then(function(){ py.runPython(SHOP.py_pandas || ""); py._pd = 1; return py; }); } return py; });
  }
  function pySim(host, task){
    host.innerHTML = '<textarea class="code" spellcheck="false" aria-label="Python code" rows="6"></textarea><div class="runrow"><button type="button" class="btn go run">Run</button><span class="mmeta st">Ctrl or Cmd + Enter also runs it</span></div><pre class="pyout" aria-live="polite" hidden></pre>';
    var ta = host.querySelector("textarea"), out = host.querySelector(".pyout"), st = host.querySelector(".st"), lastOk = null, lastOut = "";
    ta.value = task.starter || "";
    function status(m){ st.textContent = m; }
    function run(){
      out.hidden = false; out.textContent = "";
      return pyEngine(status, task.pandas).then(function(py){
        status("Running…"); var buf = [];
        py.setStdout({batched:function(s){ buf.push(s); }}); py.setStderr({batched:function(s){ buf.push(s); }});
        try { py.runPython("__ns = dict(__base); __ns.update(__fresh())"); py.globals.set("__code", ta.value); py.runPython("exec(compile(__code, '<your code>', 'exec'), __ns)"); lastOk = true; }
        catch(e){ var msg = String(e.message || e).split("\n").filter(function(l){ return !/File "<exec>"|_pyodide|pyodide\/|^\s*\^+\s*$/.test(l); }); buf.push(msg.slice(-6).join("\n")); lastOk = false; }
        lastOut = buf.join("\n"); out.textContent = lastOut || "(no output: use print() to show a value)"; status("Done."); if (api.onChange) api.onChange(); return py;
      }, function(){ status(""); out.textContent = "Python could not load. It needs an internet connection the first time. Expected output for the solution:\n\n" + (task.expect_out || ""); lastOk = null; });
    }
    host.querySelector(".run").addEventListener("click", run);
    ta.addEventListener("keydown", function(e){ if (e.key === "Enter" && (e.ctrlKey || e.metaKey)){ e.preventDefault(); run(); } if (e.key === "Tab" && !e.shiftKey){ e.preventDefault(); var s = ta.selectionStart; ta.value = ta.value.slice(0, s) + "    " + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = s + 4; } });
    var api = {run:run, setCode:function(c){ ta.value = c; }, reset:function(){ ta.value = task.starter || ""; out.hidden = true; lastOk = null; },
      check:function(){ if (lastOk === null) return Promise.resolve({ok:false, msg:"Press Run first."}); if (!lastOk) return Promise.resolve({ok:false, msg:"Your code raised an error. Read the last line of the output: it names the problem."});
        return pyP.then(function(py){ try { py.globals.set("__chk", task.check); py.globals.set("__lastout", lastOut); py.runPython("__ns['__out'] = __lastout"); var ok = py.runPython("bool(eval(__chk, __ns))"); return ok ? {ok:true} : {ok:false, msg:task.fail || "Not yet. Compare your output with what the task asks for."}; } catch(e){ return {ok:false, msg:task.fail || "Not yet: a variable the task asks for is missing or has the wrong type."}; } }); }};
    return api;
  }

  /* ===== task frame ===== */
  function mount(host){
    if (host.getAttribute("data-mounted")) return; host.setAttribute("data-mounted", "1");
    var kind = host.getAttribute("data-sim"), ids = (host.getAttribute("data-tasks") || "").split(",").filter(function(i){ return TASKS[i]; }), cur = 0;
    if (!ids.length){ host.innerHTML = '<p class="mmeta">This exercise is not available in this build.</p>'; return; }
    var label = {sheet:"Spreadsheet", sql:"SQL playground", py:"Python"}[kind];
    host.innerHTML = '<div class="sim-head"><b>' + label + '</b><div class="tabs" role="tablist"></div></div><div class="sim-task"></div><div class="sim-work"></div><div class="sim-foot"><button type="button" class="btn dark chk">Check my answer</button><button type="button" class="btn ghost hint">Hint</button><button type="button" class="btn ghost sol">Show solution</button><button type="button" class="btn ghost rst">Reset</button></div><div class="sim-fb" aria-live="polite"></div>';
    var tabs = host.querySelector(".tabs"), tbox = host.querySelector(".sim-task"), work = host.querySelector(".sim-work"), fb = host.querySelector(".sim-fb"), api = null;
    function drawTabs(){ tabs.innerHTML = ids.length > 1 ? ids.map(function(id, i){ return '<button type="button" role="tab" aria-selected="' + (i === cur) + '" data-i="' + i + '">' + (passed[id] ? "✓ " : "") + (i + 1) + '</button>'; }).join("") : ""; each(tabs.querySelectorAll("button"), function(b){ b.onclick = function(){ cur = +b.getAttribute("data-i"); load(); }; }); }
    function load(){
      var t = TASKS[ids[cur]]; drawTabs(); fb.innerHTML = ""; fb.className = "sim-fb";
      tbox.innerHTML = '<p><b>Task ' + (cur + 1) + (ids.length > 1 ? " of " + ids.length : "") + ':</b> ' + esc(t.prompt) + '</p>';
      api = kind === "sheet" ? sheetSim(work, t) : kind === "sql" ? sqlSim(work, t) : pySim(work, t);
    }
    function verdict(r){
      var t = TASKS[ids[cur]];
      if (r.ok){ markPass(t.id); drawTabs(); fb.className = "sim-fb ok"; fb.innerHTML = '<b>Correct.</b> ' + esc(t.why || "") + (cur < ids.length - 1 ? ' <button type="button" class="btn nx">Next task</button>' : ""); var nb = fb.querySelector(".nx"); if (nb) nb.onclick = function(){ cur++; load(); }; }
      else { fb.className = "sim-fb no"; fb.innerHTML = '<b>Not yet.</b> ' + esc(r.msg); }
    }
    host.querySelector(".chk").onclick = function(){ var t = TASKS[ids[cur]];
      if (kind === "sheet") verdict(checkSheet(t, api));
      else if (kind === "sql"){ var r = api.result(); (r ? Promise.resolve() : api.run()).then(function(){ verdict(checkSql(t, api)); }); }
      else api.check().then(verdict); };
    host.querySelector(".hint").onclick = function(){ var t = TASKS[ids[cur]]; fb.className = "sim-fb"; fb.innerHTML = '<b>Hint.</b> ' + esc(t.hint || "Re-read the task and check each range or column name."); };
    host.querySelector(".sol").onclick = function(){ var t = TASKS[ids[cur]]; fb.className = "sim-fb"; fb.innerHTML = '<b>Solution.</b> <code>' + esc(t.solution).replace(/\n/g, "<br>") + '</code> ' + esc(t.why || "") + ' <button type="button" class="btn usol">Put it in and run</button>'; fb.querySelector(".usol").onclick = function(){ if (kind === "sheet"){ api.setFormula(t.solution); verdict(checkSheet(t, api)); } else { api.setCode(t.solution); api.run().then(function(){ host.querySelector(".chk").click(); }); } }; };
    host.querySelector(".rst").onclick = function(){ api.reset(); fb.innerHTML = ""; fb.className = "sim-fb"; };
    load();
  }
  function mountAll(root){ each(root.querySelectorAll(".sim[data-sim]"), mount); }
  return {mountAll:mountAll, Sheet:Sheet, show:show, isErr:isErr, sqlEngine:sqlEngine, TASKS:TASKS};
})();
