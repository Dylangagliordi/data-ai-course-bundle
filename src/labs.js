/* ---------- helpers ---------- */
var NS = "http://www.w3.org/2000/svg";
function el(tag, attrs, parent){ var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
function clear(s){ while (s.firstChild) s.removeChild(s.firstChild); }
function svgPt(svg, evt){ var p = svg.createSVGPoint(); p.x = evt.clientX; p.y = evt.clientY; var m = svg.getScreenCTM(); return m ? p.matrixTransform(m.inverse()) : {x:0,y:0}; }
function f(x, d){ return (Math.round(x * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d); }
var SER = ["--s1","--s2","--s3","--s4","--s5","--s6"];
function sc(i){ return i < SER.length ? "var(" + SER[i] + ")" : "var(--ink-3)"; }
function marker(g, shape, x, y, r, color, extra){
  var st = "fill:" + color + ";stroke:var(--sheet);stroke-width:1.5" + (extra || "");
  var e;
  if (shape === 0 || shape >= 6) e = el("circle", {cx:x, cy:y, r:r}, g);
  else if (shape === 1) e = el("rect", {x:x-r*0.9, y:y-r*0.9, width:r*1.8, height:r*1.8, rx:1.5}, g);
  else if (shape === 2) e = el("path", {d:"M"+x+" "+(y-r*1.15)+"L"+(x+r*1.1)+" "+(y+r*0.85)+"L"+(x-r*1.1)+" "+(y+r*0.85)+"Z"}, g);
  else if (shape === 3) e = el("path", {d:"M"+x+" "+(y-r*1.25)+"L"+(x+r*1.15)+" "+y+"L"+x+" "+(y+r*1.25)+"L"+(x-r*1.15)+" "+y+"Z"}, g);
  else if (shape === 4) e = el("path", {d:"M"+x+" "+(y+r*1.15)+"L"+(x+r*1.1)+" "+(y-r*0.85)+"L"+(x-r*1.1)+" "+(y-r*0.85)+"Z"}, g);
  else e = el("path", {d:"M"+(x-r*0.4)+" "+(y-r*1.1)+"h"+(r*0.8)+"v"+(r*0.7)+"h"+(r*0.7)+"v"+(r*0.8)+"h"+(-r*0.7)+"v"+(r*0.7)+"h"+(-r*0.8)+"v"+(-r*0.7)+"h"+(-r*0.7)+"v"+(-r*0.8)+"h"+(r*0.7)+"Z"}, g);
  e.setAttribute("style", st);
  return e;
}
var seed = 7;
function rnd(){ seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
function gauss(){ var u = rnd() || 1e-9, v = rnd(); return Math.sqrt(-2*Math.log(u)) * Math.cos(2*Math.PI*v); }
function d2(a, b){ var s = 0; for (var i = 0; i < a.length; i++){ var t = a[i]-b[i]; s += t*t; } return s; }

/* tooltip */
var tip = document.getElementById("tip");
document.addEventListener("pointermove", function(e){
  var t = e.target && e.target.closest ? e.target.closest("[data-tip]") : null;
  if (!t){ tip.hidden = true; return; }
  tip.textContent = t.getAttribute("data-tip"); tip.hidden = false;
  tip.style.left = e.clientX + "px"; tip.style.top = e.clientY + "px";
});

/* ---------- distance lab ---------- */
(function(){
  var A = document.getElementById("distA"), B = document.getElementById("distB"), out = document.getElementById("distOut");
  function parse(s){ return s.split(/[,\s]+/).filter(Boolean).map(Number); }
  function go(){
    var a = parse(A.value), b = parse(B.value);
    if (a.length !== b.length || a.some(isNaN) || b.some(isNaN) || !a.length){ out.innerHTML = "<span>Enter two lists of numbers with the same length.</span>"; return; }
    var e = 0, m = 0, dot = 0, na = 0, nb = 0;
    for (var i = 0; i < a.length; i++){ e += (a[i]-b[i])*(a[i]-b[i]); m += Math.abs(a[i]-b[i]); dot += a[i]*b[i]; na += a[i]*a[i]; nb += b[i]*b[i]; }
    var cos = (na && nb) ? dot / Math.sqrt(na*nb) : NaN;
    out.innerHTML = "<span>Euclidean <b>" + f(Math.sqrt(e),3) + "</b></span><span>Manhattan <b>" + f(m,3) + "</b></span><span>Cosine similarity <b>" + (isNaN(cos) ? "undefined (zero vector)" : f(cos,3)) + "</b></span><span>Cosine distance <b>" + (isNaN(cos) ? "–" : f(1-cos,3)) + "</b></span>";
  }
  A.addEventListener("input", go); B.addEventListener("input", go); go();
})();

/* ---------- regression lab ---------- */
var Reg = (function(){
  var svg = document.getElementById("regSvg");
  var W = 560, H = 340, L = 42, R = 14, T = 14, Bm = 34;
  var init = [[1,2.2],[2,3.1],[3,3.4],[4,4.8],[5,5.1],[6,6.3],[7,6.1],[8,7.9],[9,8.2]];
  var pts = init.map(function(p){ return p.slice(); });
  var drag = -1;
  function X(v){ return L + v/10*(W-L-R); } function Y(v){ return T + (1 - v/10)*(H-T-Bm); }
  function iX(px){ return (px-L)/(W-L-R)*10; } function iY(py){ return (1-(py-T)/(H-T-Bm))*10; }
  function fit(){
    var n = pts.length, mx = 0, my = 0; pts.forEach(function(p){ mx += p[0]; my += p[1]; }); mx /= n; my /= n;
    var sxy = 0, sxx = 0, sst = 0; pts.forEach(function(p){ sxy += (p[0]-mx)*(p[1]-my); sxx += (p[0]-mx)*(p[0]-mx); sst += (p[1]-my)*(p[1]-my); });
    var b1 = sxx ? sxy/sxx : 0, b0 = my - b1*mx, sse = 0;
    pts.forEach(function(p){ var r = p[1]-(b0+b1*p[0]); sse += r*r; });
    return {b0:b0, b1:b1, sse:sse, r2: sst ? 1 - sse/sst : 0, n:n};
  }
  function draw(){
    clear(svg);
    for (var g = 0; g <= 10; g += 2){
      el("line",{x1:X(g),x2:X(g),y1:T,y2:H-Bm,"class":"gridl"},svg); el("line",{x1:L,x2:W-R,y1:Y(g),y2:Y(g),"class":"gridl"},svg);
      el("text",{x:X(g),y:H-Bm+16,"text-anchor":"middle","class":"axt"},svg).textContent = g;
      el("text",{x:L-8,y:Y(g)+4,"text-anchor":"end","class":"axt"},svg).textContent = g;
    }
    el("line",{x1:L,x2:W-R,y1:H-Bm,y2:H-Bm,"class":"ax"},svg); el("line",{x1:L,x2:L,y1:T,y2:H-Bm,"class":"ax"},svg);
    el("text",{x:(L+W-R)/2,y:H-4,"text-anchor":"middle","class":"axt"},svg).textContent = "x (years of experience)";
    var t = el("text",{x:12,y:(T+H-Bm)/2,"text-anchor":"middle","class":"axt",transform:"rotate(-90 12 "+((T+H-Bm)/2)+")"},svg); t.textContent = "y (salary, $10K)";
    var m = fit();
    if (document.getElementById("regResid").checked){
      pts.forEach(function(p){ var yh = m.b0 + m.b1*p[0]; el("line",{x1:X(p[0]),x2:X(p[0]),y1:Y(p[1]),y2:Y(Math.max(-1,Math.min(11,yh))),style:"stroke:var(--s2);stroke-width:1.5;stroke-dasharray:3 3"},svg); });
    }
    var cp = el("clipPath",{id:"regClip"},svg); el("rect",{x:L,y:T,width:W-L-R,height:H-T-Bm},cp);
    var lg = el("g",{"clip-path":"url(#regClip)"},svg);
    el("line",{x1:X(0),y1:Y(m.b0),x2:X(10),y2:Y(m.b0+10*m.b1),style:"stroke:var(--s1);stroke-width:2.5"},lg);
    var mine = document.getElementById("regMine").checked, mm = +document.getElementById("regM").value, mb = +document.getElementById("regB").value, msse = 0;
    if (mine){
      el("line",{x1:X(0),y1:Y(mb),x2:X(10),y2:Y(mb+10*mm),style:"stroke:var(--s7);stroke-width:2;stroke-dasharray:7 5"},lg);
      pts.forEach(function(p){ var r = p[1]-(mb+mm*p[0]); msse += r*r; });
    }
    pts.forEach(function(p, i){
      var c = marker(svg, 0, X(p[0]), Y(p[1]), 6.5, "var(--ink)");
      c.setAttribute("data-tip","x " + f(p[0],1) + ", y " + f(p[1],1) + ", residual " + f(p[1]-(m.b0+m.b1*p[0]),2));
      c.style.cursor = "grab";
    });
    document.getElementById("regOut").innerHTML =
      '<span><span style="color:var(--s1)">━</span> OLS line ŷ = <b>' + f(m.b0,2) + " + " + f(m.b1,2) + "x</b></span><span>SSE <b>" + f(m.sse,2) + "</b></span><span>R² <b>" + f(m.r2,3) + "</b></span><span>n <b>" + m.n + "</b></span>" +
      (mine ? '<span><span style="color:var(--s7)">╍</span> your line SSE <b>' + f(msse,2) + "</b> (" + (msse <= m.sse + 1e-9 ? "tied with OLS" : "+" + f(msse - m.sse,2) + " worse") + ")</span>" : "");
  }
  svg.addEventListener("pointerdown", function(e){
    var p = svgPt(svg, e), best = -1, bd = 196;
    pts.forEach(function(q, i){ var dd = (X(q[0])-p.x)*(X(q[0])-p.x) + (Y(q[1])-p.y)*(Y(q[1])-p.y); if (dd < bd){ bd = dd; best = i; } });
    if (best >= 0){ drag = best; svg.setPointerCapture(e.pointerId); }
    else if (p.x > L && p.x < W-R && p.y > T && p.y < H-Bm && pts.length < 40){ pts.push([iX(p.x), iY(p.y)]); draw(); }
  });
  svg.addEventListener("pointermove", function(e){ if (drag < 0) return; var p = svgPt(svg, e); pts[drag] = [Math.max(0,Math.min(10,iX(p.x))), Math.max(0,Math.min(10,iY(p.y)))]; draw(); });
  svg.addEventListener("pointerup", function(){ drag = -1; });
  svg.addEventListener("pointercancel", function(){ drag = -1; });
  ["regResid","regMine","regM","regB"].forEach(function(id){ document.getElementById(id).addEventListener("input", draw); });
  document.getElementById("regReset").addEventListener("click", function(){ pts = init.map(function(p){ return p.slice(); }); draw(); });
  return {draw:draw};
})();

/* ---------- k-means lab ---------- */
var KM = (function(){
  var svg = document.getElementById("kmSvg");
  var W = 560, H = 360, P = 14;
  var pts = [], cents = null, labels = [], phase = "init", iter = 0, done_ = false, lastChanged = true;
  function X(v){ return P + v/100*(W-2*P); } function Y(v){ return H - P - v/64*(H-2*P); }
  function iX(px){ return (px-P)/(W-2*P)*100; } function iY(py){ return (H-P-py)/(H-2*P)*64; }
  function blob(cx, cy, sd, n, out){ for (var i = 0; i < n; i++) out.push([cx + gauss()*sd, cy + gauss()*sd]); }
  function make(kind){
    var o = [];
    if (kind === "blobs"){ blob(24,18,5.5,40,o); blob(72,20,5.5,40,o); blob(48,47,5.5,40,o); }
    else if (kind === "five"){ blob(18,16,4.5,26,o); blob(50,12,4.5,26,o); blob(82,18,4.5,26,o); blob(32,46,4.5,26,o); blob(70,48,4.5,26,o); }
    else if (kind === "overlap"){ blob(38,26,10,45,o); blob(58,34,10,45,o); blob(48,46,9,30,o); }
    else if (kind === "moons"){
      for (var i = 0; i < 60; i++){ var a = Math.PI * i/59; o.push([40 + 24*Math.cos(a) + gauss()*1.8, 26 + 24*Math.sin(a) + gauss()*1.8]); }
      for (var j = 0; j < 60; j++){ var b = Math.PI + Math.PI * j/59; o.push([62 + 24*Math.cos(b) + gauss()*1.8, 38 + 24*Math.sin(b) + gauss()*1.8]); }
    }
    else { blob(34,32,11,110,o); blob(84,14,2.8,16,o); }
    return o.map(function(p){ return [Math.max(1,Math.min(99,p[0])), Math.max(1,Math.min(63,p[1]))]; });
  }
  function initCents(data, k, how){
    var c = [];
    if (how === "rand"){ var idx = []; while (idx.length < k){ var r = Math.floor(rnd()*data.length); if (idx.indexOf(r) < 0) idx.push(r); } return idx.map(function(i){ return data[i].slice(); }); }
    c.push(data[Math.floor(rnd()*data.length)].slice());
    while (c.length < k){
      var ds = data.map(function(p){ var m = Infinity; c.forEach(function(q){ m = Math.min(m, d2(p,q)); }); return m; });
      var tot = ds.reduce(function(a,b){ return a+b; }, 0), r2 = rnd()*tot, acc = 0, pick = data.length-1;
      for (var i = 0; i < ds.length; i++){ acc += ds[i]; if (acc >= r2){ pick = i; break; } }
      c.push(data[pick].slice());
    }
    return c;
  }
  function assign(data, c){ return data.map(function(p){ var b = 0, bd = Infinity; c.forEach(function(q, j){ var dd = d2(p,q); if (dd < bd){ bd = dd; b = j; } }); return b; }); }
  function update(data, lab, c){ return c.map(function(q, j){ var sx = 0, sy = 0, n = 0; data.forEach(function(p, i){ if (lab[i] === j){ sx += p[0]; sy += p[1]; n++; } }); return n ? [sx/n, sy/n] : q.slice(); }); }
  function inertia(data, lab, c){ var s = 0; data.forEach(function(p, i){ s += d2(p, c[lab[i]]); }); return s; }
  function fullRun(data, k, how){
    var c = initCents(data, k, how), lab = assign(data, c);
    for (var it = 0; it < 100; it++){ c = update(data, lab, c); var nl = assign(data, c); var ch = nl.some(function(v,i){ return v !== lab[i]; }); lab = nl; if (!ch) break; }
    return {c:c, lab:lab, inertia:inertia(data, lab, c)};
  }
  function k(){ return +document.getElementById("kmK").value; }
  function how(){ return document.getElementById("kmInit").value; }
  function restart(){ cents = null; labels = pts.map(function(){ return -1; }); phase = "init"; iter = 0; done_ = false; lastChanged = true; draw(); }
  function newData(){ pts = make(document.getElementById("kmData").value); restart(); }
  function step(){
    if (done_) return;
    if (phase === "init"){ cents = initCents(pts, k(), how()); phase = "assign"; }
    else if (phase === "assign"){ var nl = assign(pts, cents); lastChanged = nl.some(function(v,i){ return v !== labels[i]; }); labels = nl; iter++; if (!lastChanged){ done_ = true; } else phase = "update"; }
    else { cents = update(pts, labels, cents); phase = "assign"; }
    draw();
  }
  function run(){ var guard = 0; while (!done_ && guard++ < 400) step(); }
  function draw(){
    clear(svg);
    el("rect",{x:P,y:P,width:W-2*P,height:H-2*P,rx:6,style:"fill:none;stroke:var(--rule)"},svg);
    for (var gx = 10; gx < 100; gx += 10) el("line",{x1:X(gx),x2:X(gx),y1:P,y2:H-P,"class":"gridl"},svg);
    for (var gy = 8; gy < 64; gy += 8) el("line",{x1:P,x2:W-P,y1:Y(gy),y2:Y(gy),"class":"gridl"},svg);
    if (cents && labels[0] >= 0){
      pts.forEach(function(p, i){ var c = cents[labels[i]]; el("line",{x1:X(p[0]),y1:Y(p[1]),x2:X(c[0]),y2:Y(c[1]),style:"stroke:"+sc(labels[i])+";stroke-opacity:.18;stroke-width:1"},svg); });
    }
    pts.forEach(function(p, i){ var l = labels[i]; var mk = marker(svg, l >= 0 ? l : 0, X(p[0]), Y(p[1]), 5, l >= 0 ? sc(l) : "var(--ink-3)"); mk.setAttribute("data-tip", l >= 0 ? "cluster " + (l+1) : "not assigned yet"); });
    if (cents) cents.forEach(function(c, j){
      var g = el("g",{},svg);
      el("circle",{cx:X(c[0]),cy:Y(c[1]),r:12,style:"fill:var(--sheet);stroke:"+sc(j)+";stroke-width:3"},g);
      el("path",{d:"M"+(X(c[0])-5)+" "+(Y(c[1])-5)+"L"+(X(c[0])+5)+" "+(Y(c[1])+5)+"M"+(X(c[0])+5)+" "+(Y(c[1])-5)+"L"+(X(c[0])-5)+" "+(Y(c[1])+5),style:"stroke:var(--ink);stroke-width:2.5;stroke-linecap:round"},g);
      g.setAttribute("data-tip","centroid " + (j+1) + " (" + f(c[0],1) + ", " + f(c[1],1) + ")");
    });
    var msg;
    if (!cents) msg = "Press Step to place " + k() + " starting centroids (" + (how() === "pp" ? "k-means++, spread out" : "random rows") + ").";
    else if (done_) msg = "Converged: no point changed cluster. Final inertia " + f(inertia(pts, labels, cents),0) + ".";
    else if (phase === "assign") msg = iter === 0 ? "Next: assign every point to its nearest centroid." : "Next: re-assign points to the nearest (moved) centroid.";
    else msg = "Next: move each centroid to the mean of its points.";
    document.getElementById("kmStatus").textContent = msg;
    var sizes = cents && labels[0] >= 0 ? cents.map(function(_, j){ return labels.filter(function(v){ return v === j; }).length; }) : [];
    document.getElementById("kmOut").innerHTML = "<span>round <b>" + iter + "</b></span><span>points <b>" + pts.length + "</b></span>" +
      (cents && labels[0] >= 0 ? "<span>inertia <b>" + f(inertia(pts, labels, cents),0) + "</b></span><span>cluster sizes <b>" + sizes.join(" · ") + "</b></span>" : "");
  }
  svg.addEventListener("pointerdown", function(e){ var p = svgPt(svg, e); if (p.x < P || p.x > W-P || p.y < P || p.y > H-P) return; pts.push([iX(p.x), iY(p.y)]); labels.push(-1); if (labels[0] >= 0 && cents){ labels = assign(pts, cents); done_ = false; phase = "update"; } draw(); });
  document.getElementById("kmStep").addEventListener("click", step);
  document.getElementById("kmRun").addEventListener("click", run);
  document.getElementById("kmRestart").addEventListener("click", restart);
  document.getElementById("kmNew").addEventListener("click", newData);
  document.getElementById("kmData").addEventListener("change", newData);
  document.getElementById("kmK").addEventListener("change", restart);
  document.getElementById("kmInit").addEventListener("change", restart);
  pts = make("blobs"); labels = pts.map(function(){ return -1; });
  return {draw:draw, data:function(){ return pts; }, fullRun:fullRun};
})();

/* ---------- elbow + silhouette lab ---------- */
(function(){
  var svg = document.getElementById("elSvg"), out = document.getElementById("elOut");
  function silhouette(data, lab, k){
    var n = data.length, s = 0;
    var D = data.map(function(p){ return data.map(function(q){ return Math.sqrt(d2(p,q)); }); });
    for (var i = 0; i < n; i++){
      var sums = new Array(k).fill(0), cnt = new Array(k).fill(0);
      for (var j = 0; j < n; j++){ if (j === i) continue; sums[lab[j]] += D[i][j]; cnt[lab[j]]++; }
      if (!cnt[lab[i]]){ continue; }
      var a = sums[lab[i]] / cnt[lab[i]], b = Infinity;
      for (var c = 0; c < k; c++){ if (c !== lab[i] && cnt[c]) b = Math.min(b, sums[c]/cnt[c]); }
      s += (b - a) / Math.max(a, b);
    }
    return s / n;
  }
  function panel(x0, w, title, rows, key, fmt, best){
    var T = 30, B = 266, Lp = x0 + 46, Rp = x0 + w - 10;
    var vals = rows.map(function(r){ return r[key]; }), mx = Math.max.apply(null, vals), mn = key === "sil" ? 0 : 0;
    var top = key === "sil" ? Math.max(0.1, Math.ceil(mx*10)/10) : mx * 1.08;
    function px(k){ return Lp + (k-2)/6*(Rp-Lp); } function py(v){ return B - (v-mn)/(top-mn)*(B-T); }
    el("text",{x:x0+4,y:16,"class":"axt",style:"font-weight:700;fill:var(--ink-2);font-size:12px"},svg).textContent = title;
    for (var t = 0; t <= 4; t++){ var v = mn + (top-mn)*t/4; el("line",{x1:Lp,x2:Rp,y1:py(v),y2:py(v),"class":"gridl"},svg); el("text",{x:Lp-6,y:py(v)+4,"text-anchor":"end","class":"axt"},svg).textContent = fmt(v); }
    el("line",{x1:Lp,x2:Rp,y1:B,y2:B,"class":"ax"},svg);
    rows.forEach(function(r){ el("text",{x:px(r.k),y:B+16,"text-anchor":"middle","class":"axt"},svg).textContent = r.k; });
    el("text",{x:(Lp+Rp)/2,y:B+30,"text-anchor":"middle","class":"axt"},svg).textContent = "k";
    var d = rows.map(function(r, i){ return (i ? "L" : "M") + px(r.k) + " " + py(r[key]); }).join("");
    el("path",{d:d,style:"fill:none;stroke:var(--s1);stroke-width:2"},svg);
    rows.forEach(function(r){
      var isB = r.k === best;
      var c = el("circle",{cx:px(r.k),cy:py(r[key]),r:isB ? 6 : 4.5,style:"fill:" + (isB ? "var(--s2)" : "var(--s1)") + ";stroke:var(--sheet);stroke-width:2"},svg);
      c.setAttribute("data-tip","k = " + r.k + ": " + title.toLowerCase() + " " + fmt(r[key]));
      var hit = el("circle",{cx:px(r.k),cy:py(r[key]),r:14,style:"fill:transparent"},svg); hit.setAttribute("data-tip", c.getAttribute("data-tip"));
    });
  }
  function run(){
    var data = KM.data(), rows = [];
    for (var k = 2; k <= 8; k++){
      var best = null; for (var t = 0; t < 6; t++){ var r = KM.fullRun(data, k, "pp"); if (!best || r.inertia < best.inertia) best = r; }
      rows.push({k:k, inertia:best.inertia, sil:silhouette(data, best.lab, k)});
    }
    var bestK = rows.reduce(function(a, b){ return b.sil > a.sil ? b : a; }).k;
    clear(svg);
    panel(0, 280, "Inertia", rows, "inertia", function(v){ return v >= 1000 ? f(v/1000,1) + "k" : f(v,0); }, -1);
    panel(280, 280, "Silhouette", rows, "sil", function(v){ return f(v,2); }, bestK);
    out.innerHTML = rows.map(function(r){ return "<span>k=" + r.k + " <b>" + f(r.sil,2) + "</b></span>"; }).join("") + "<span>highest silhouette at <b>k = " + bestK + "</b></span>";
  }
  document.getElementById("elRun").addEventListener("click", run);
  out.innerHTML = "<span>Press the button to fit k-means for each k on the stepper's data.</span>";
})();

/* ---------- hierarchical lab ---------- */
var HC = (function(){
  var ps = document.getElementById("hcPts"), tr = document.getElementById("hcTree");
  var pts = [], merges = [], maxH = 1, drag = -1;
  function gen(){
    pts = [];
    var cs = [[25,28],[72,32],[46,74]];
    var n = [5,4,4];
    cs.forEach(function(c, i){ for (var j = 0; j < n[i]; j++) pts.push([Math.max(6,Math.min(94,c[0]+gauss()*8)), Math.max(6,Math.min(94,c[1]+gauss()*8))]); });
    pts.push([Math.max(6,Math.min(94,50+gauss()*20)), Math.max(6,Math.min(94,40+gauss()*20))]);
  }
  function build(){
    var link = document.getElementById("hcLink").value;
    var cl = pts.map(function(_, i){ return {id:i, m:[i]}; }), next = pts.length; merges = [];
    function cd(A, B){
      if (link === "ward"){
        var ca = [0,0], cb = [0,0]; A.m.forEach(function(i){ ca[0] += pts[i][0]; ca[1] += pts[i][1]; }); B.m.forEach(function(i){ cb[0] += pts[i][0]; cb[1] += pts[i][1]; });
        ca = [ca[0]/A.m.length, ca[1]/A.m.length]; cb = [cb[0]/B.m.length, cb[1]/B.m.length];
        return Math.sqrt(2*A.m.length*B.m.length/(A.m.length+B.m.length)) * Math.sqrt(d2(ca,cb));
      }
      var best = link === "single" ? Infinity : (link === "complete" ? -Infinity : 0);
      A.m.forEach(function(i){ B.m.forEach(function(j){ var d = Math.sqrt(d2(pts[i],pts[j])); if (link === "single") best = Math.min(best, d); else if (link === "complete") best = Math.max(best, d); else best += d; }); });
      return link === "average" ? best / (A.m.length*B.m.length) : best;
    }
    while (cl.length > 1){
      var bi = 0, bj = 1, bd = Infinity;
      for (var i = 0; i < cl.length; i++) for (var j = i+1; j < cl.length; j++){ var d = cd(cl[i], cl[j]); if (d < bd){ bd = d; bi = i; bj = j; } }
      var nc = {id:next++, m:cl[bi].m.concat(cl[bj].m), a:cl[bi], b:cl[bj], h:bd};
      merges.push(nc); cl.splice(bj,1); cl.splice(bi,1); cl.push(nc);
    }
    maxH = merges.length ? merges[merges.length-1].h : 1;
    return cl[0];
  }
  function draw(){
    var root = build();
    var cutPct = +document.getElementById("hcCut").value, cut = maxH * 1.08 * cutPct/100;
    /* clusters at cut */
    var groups = [];
    (function walk(n){ if (n.m.length === 1 || n.h <= cut){ groups.push(n.m.slice()); return; } walk(n.a); walk(n.b); })(root);
    var gOf = {}; groups.forEach(function(g, gi){ g.forEach(function(i){ gOf[i] = gi; }); });
    /* leaf order */
    var order = []; (function lo(n){ if (n.m.length === 1 && !n.a){ order.push(n.m[0]); return; } lo(n.a); lo(n.b); })(root);
    /* tree */
    clear(tr);
    var W = 300, H = 260, L = 34, R = 8, T = 24, B = 236;
    function hx(i){ return L + (order.indexOf(i) + 0.5) / order.length * (W-L-R); }
    function hy(h){ return B - h/(maxH*1.08)*(B-T); }
    for (var t = 0; t <= 4; t++){ var v = maxH*1.08*t/4; el("line",{x1:L,x2:W-R,y1:hy(v),y2:hy(v),"class":"gridl"},tr); el("text",{x:L-4,y:hy(v)+4,"text-anchor":"end","class":"axt",style:"font-size:10px"},tr).textContent = f(v,0); }
    var pos = {};
    function lay(n){ if (!n.a){ pos[n.id] = {x:hx(n.m[0]), y:B}; return pos[n.id]; } var a = lay(n.a), b = lay(n.b); var y = hy(n.h);
      var col = n.h <= cut ? sc(gOf[n.m[0]]) : "var(--ink-3)";
      el("path",{d:"M"+a.x+" "+a.y+"V"+y+"H"+b.x+"V"+b.y,style:"fill:none;stroke:"+col+";stroke-width:2"},tr).setAttribute("data-tip","merge at height " + f(n.h,1) + " (" + n.m.length + " points)");
      pos[n.id] = {x:(a.x+b.x)/2, y:y}; return pos[n.id]; }
    lay(root);
    order.forEach(function(i){ el("text",{x:hx(i),y:B+14,"text-anchor":"middle","class":"axt",style:"font-size:10px"},tr).textContent = String.fromCharCode(65+i); });
    var cy = hy(cut);
    el("line",{x1:L,x2:W-R,y1:cy,y2:cy,style:"stroke:var(--s2);stroke-width:2;stroke-dasharray:6 4"},tr);
    el("text",{x:W-R,y:cy-5,"text-anchor":"end","class":"axt",style:"fill:var(--s2);font-weight:700"},tr).textContent = "cut";
    el("text",{x:4,y:11,"class":"axt",style:"font-size:10px"},tr).textContent = "merge height";
    /* points */
    clear(ps);
    el("rect",{x:4,y:4,width:292,height:252,rx:6,style:"fill:none;stroke:var(--rule)"},ps);
    function PX(v){ return 6 + v/100*288; } function PY(v){ return 254 - v/100*248; }
    pts.forEach(function(p, i){ var gi = gOf[i]; var mk = marker(ps, gi < 6 ? gi : 0, PX(p[0]), PY(p[1]), 7, sc(gi)); mk.style.cursor = "grab"; mk.setAttribute("data-tip","point " + String.fromCharCode(65+i) + ", cluster " + (gi+1));
      el("text",{x:PX(p[0])+10,y:PY(p[1])+4,"class":"axt",style:"font-size:10px"},ps).textContent = String.fromCharCode(65+i); });
    var extra = groups.length > 6 ? " Clusters beyond 6 are drawn in gray." : "";
    document.getElementById("hcStatus").textContent = "Cut at height " + f(cut,1) + " gives " + groups.length + " cluster" + (groups.length === 1 ? "" : "s") + "." + extra;
  }
  tr.addEventListener("pointerdown", function(e){ tr.setPointerCapture(e.pointerId); setCut(e); });
  tr.addEventListener("pointermove", function(e){ if (e.buttons) setCut(e); });
  function setCut(e){ var p = svgPt(tr, e); var v = Math.max(0, Math.min(100, (236 - p.y)/(236-24)*100)); document.getElementById("hcCut").value = v; draw(); }
  ps.addEventListener("pointerdown", function(e){ var p = svgPt(ps, e), best = -1, bd = 225; pts.forEach(function(q, i){ var dx = 6 + q[0]/100*288 - p.x, dy = 254 - q[1]/100*248 - p.y; if (dx*dx+dy*dy < bd){ bd = dx*dx+dy*dy; best = i; } }); if (best >= 0){ drag = best; ps.setPointerCapture(e.pointerId); } });
  ps.addEventListener("pointermove", function(e){ if (drag < 0) return; var p = svgPt(ps, e); pts[drag] = [Math.max(2,Math.min(98,(p.x-6)/288*100)), Math.max(2,Math.min(98,(254-p.y)/248*100))]; draw(); });
  ps.addEventListener("pointerup", function(){ drag = -1; }); ps.addEventListener("pointercancel", function(){ drag = -1; });
  document.getElementById("hcLink").addEventListener("change", draw);
  document.getElementById("hcCut").addEventListener("input", draw);
  document.getElementById("hcNew").addEventListener("click", function(){ gen(); draw(); });
  gen();
  return {draw:draw};
})();

/* ---------- TF-IDF lab ---------- */
(function(){
  var ids = ["tfD1","tfD2","tfD3","tfD4"], out = document.getElementById("tfOut");
  function shade(v){ var pct = Math.round(Math.min(1, v) * 55); return "background:color-mix(in srgb, var(--accent) " + pct + "%, transparent)"; }
  function go(){
    var docs = ids.map(function(id){ return document.getElementById(id).value.toLowerCase().split(/[^a-z0-9+#]+/).filter(function(w){ return w.length > 1 || w === "r"; }); });
    var n = docs.length, vocab = {}, df = {};
    docs.forEach(function(d){ var seen = {}; d.forEach(function(w){ vocab[w] = 1; if (!seen[w]){ seen[w] = 1; df[w] = (df[w]||0) + 1; } }); });
    var terms = Object.keys(vocab).sort();
    var idf = {}; terms.forEach(function(t){ idf[t] = Math.log((1+n)/(1+df[t])) + 1; });
    var vecs = docs.map(function(d){ var tf = {}; d.forEach(function(w){ tf[w] = (tf[w]||0) + 1; }); var v = terms.map(function(t){ return (tf[t]||0) * idf[t]; }); var len = Math.sqrt(v.reduce(function(a,b){ return a + b*b; }, 0)) || 1; return v.map(function(x){ return x/len; }); });
    var h = '<div class="tbl"><table><tr><th>term</th><th class="n">docs with it</th><th class="n">IDF</th>' + ids.map(function(_, i){ return '<th class="n">D' + (i+1) + '</th>'; }).join("") + "</tr>";
    terms.forEach(function(t, ti){ h += "<tr><td><code>" + t + '</code></td><td class="n">' + df[t] + '</td><td class="n">' + f(idf[t],3) + "</td>" + vecs.map(function(v){ return '<td class="n" style="' + (v[ti] ? shade(v[ti]) : "") + '">' + (v[ti] ? f(v[ti],3) : "") + "</td>"; }).join("") + "</tr>"; });
    h += "</table></div>";
    h += '<p class="needs" style="margin:10px 0 4px">Cosine similarity between postings (1 = identical word mix)</p><div class="tbl"><table><tr><th></th>' + ids.map(function(_, i){ return '<th class="n">D' + (i+1) + "</th>"; }).join("") + "</tr>";
    vecs.forEach(function(a, i){ h += "<tr><th>D" + (i+1) + "</th>" + vecs.map(function(b){ var c = a.reduce(function(s, x, k){ return s + x*b[k]; }, 0); return '<td class="n" style="' + shade(c) + '">' + f(c,2) + "</td>"; }).join("") + "</tr>"; });
    h += "</table></div>";
    out.innerHTML = h;
  }
  ids.forEach(function(id){ document.getElementById(id).addEventListener("input", go); });
  go();
})();


/* ---------- sampling-distribution lab ---------- */
(function(){
  var svg = document.getElementById("sampSvg"); if (!svg) return;
  var W = 560, H = 360, L = 40, R = 12;
  // a right-skewed "order value" population: 2,000 values, most small, a long tail
  var s0 = seed; seed = 12345; var pop = []; for (var i = 0; i < 2000; i++) pop.push(Math.round((5 + (-Math.log(rnd() || 1e-9)) * 25) * 100) / 100); seed = s0;
  var mu = pop.reduce(function(a, b){ return a + b; }, 0) / pop.length;
  var sigma = Math.sqrt(pop.reduce(function(a, b){ return a + (b - mu) * (b - mu); }, 0) / pop.length);
  var means = [], lastSample = [];
  var XMAX = 150;
  function X(v){ return L + Math.min(v, XMAX) / XMAX * (W - L - R); }
  function n(){ return +document.getElementById("sampN").value; }
  function draw1(){ var s = [], k = n(); for (var j = 0; j < k; j++) s.push(pop[Math.floor(rnd() * pop.length)]); lastSample = s; means.push(s.reduce(function(a, b){ return a + b; }, 0) / k); }
  function hist(vals, y0, h, bins, color, label){
    var counts = new Array(bins).fill(0); vals.forEach(function(v){ counts[Math.min(bins - 1, Math.floor(Math.min(v, XMAX - 1e-9) / XMAX * bins))]++; });
    var mx = Math.max.apply(null, counts.concat([1])), bw = (W - L - R) / bins;
    counts.forEach(function(c, b){ if (c) el("rect", {x:L + b * bw + 0.5, y:y0 + h - c / mx * h, width:Math.max(1, bw - 1), height:c / mx * h, style:"fill:" + color}, svg); });
    el("line", {x1:L, x2:W - R, y1:y0 + h, y2:y0 + h, "class":"ax"}, svg);
    el("text", {x:L, y:y0 - 4, "class":"axt"}, svg).textContent = label;
  }
  function draw(){
    clear(svg);
    hist(pop, 22, 110, 50, "var(--ink-3)", "Population: 2,000 order values (right-skewed)");
    el("line", {x1:X(mu), x2:X(mu), y1:18, y2:136, style:"stroke:var(--s1);stroke-width:2"}, svg);
    lastSample.forEach(function(v){ el("circle", {cx:X(v), cy:140, r:3, style:"fill:var(--s2)"}, svg); });
    hist(means, 186, 130, 50, "var(--s1)", "Means of the samples drawn so far (" + means.length + ")");
    for (var g = 0; g <= XMAX; g += 25){ el("text", {x:X(g), y:H - 8, "text-anchor":"middle", "class":"axt"}, svg).textContent = "$" + g; }
    var k = n(), m = means.length, mm = m ? means.reduce(function(a, b){ return a + b; }, 0) / m : NaN;
    var sd = m > 1 ? Math.sqrt(means.reduce(function(a, b){ return a + (b - mm) * (b - mm); }, 0) / (m - 1)) : NaN;
    document.getElementById("sampOut").innerHTML = "<span>population mean μ <b>" + f(mu, 2) + "</b></span><span>σ <b>" + f(sigma, 2) + "</b></span>" +
      "<span>mean of sample means <b>" + (m ? f(mm, 2) : "–") + "</b></span><span>SD of sample means <b>" + (m > 1 ? f(sd, 2) : "–") + "</b></span><span>σ/√n <b>" + f(sigma / Math.sqrt(k), 2) + "</b></span>";
  }
  document.getElementById("samp1").addEventListener("click", function(){ draw1(); draw(); });
  document.getElementById("samp100").addEventListener("click", function(){ for (var j = 0; j < 100; j++) draw1(); draw(); });
  document.getElementById("sampN").addEventListener("change", function(){ means = []; lastSample = []; draw(); });
  document.getElementById("sampReset").addEventListener("click", function(){ means = []; lastSample = []; draw(); });
  draw();
})();

/* ---------- confidence-interval coverage lab ---------- */
(function(){
  var svg = document.getElementById("ciSvg"); if (!svg) return;
  var W = 560, H = 330, L = 14, R = 14, T = 10, B = 26, SHOW = 40;
  var ivs = [], hits = 0, total = 0;
  var Z = {"90":1.645, "95":1.96, "99":2.576};
  function p(){ return +document.getElementById("ciP").value; }
  function n(){ return +document.getElementById("ciN").value; }
  function z(){ return Z[document.getElementById("ciConf").value]; }
  function X(v){ return L + v * (W - L - R); }
  function one(){
    var k = n(), x = 0; for (var i = 0; i < k; i++) if (rnd() < p()) x++;
    var ph = x / k, se = Math.sqrt(ph * (1 - ph) / k), lo = ph - z() * se, hi = ph + z() * se, hit = lo <= p() && p() <= hi;
    ivs.push({lo:lo, hi:hi, ph:ph, hit:hit}); if (ivs.length > SHOW) ivs.shift(); total++; if (hit) hits++;
  }
  function draw(){
    clear(svg);
    for (var g = 0; g <= 10; g += 2){ var v = g / 10; el("line", {x1:X(v), x2:X(v), y1:T, y2:H - B, "class":"gridl"}, svg); el("text", {x:X(v), y:H - 8, "text-anchor":"middle", "class":"axt"}, svg).textContent = v.toFixed(1); }
    var rowH = (H - T - B) / SHOW;
    ivs.forEach(function(iv, i){
      var y = T + (i + 0.5) * rowH, col = iv.hit ? "var(--ink-3)" : "var(--s2)";
      el("line", {x1:X(Math.max(0, iv.lo)), x2:X(Math.min(1, iv.hi)), y1:y, y2:y, style:"stroke:" + col + ";stroke-width:" + (iv.hit ? 2 : 3)}, svg);
      el("circle", {cx:X(iv.ph), cy:y, r:2.2, style:"fill:" + col}, svg);
    });
    el("line", {x1:X(p()), x2:X(p()), y1:T, y2:H - B, style:"stroke:var(--s1);stroke-width:2"}, svg);
    var cov = total ? hits / total : NaN, np_ = n() * p(), nq = n() * (1 - p());
    document.getElementById("ciOut").innerHTML = "<span>intervals drawn <b>" + total + "</b></span><span>caught the true p <b>" + hits + "</b></span><span>coverage <b>" + (total ? f(100 * cov, 1) + "%" : "–") + "</b> (aim " + document.getElementById("ciConf").value + "%)</span>" +
      "<span>n·p <b>" + f(np_, 1) + "</b>, n·(1−p) <b>" + f(nq, 1) + "</b>" + (Math.min(np_, nq) < 10 ? " (below 10: the formula is unreliable)" : "") + "</span>";
  }
  function reset(){ ivs = []; hits = 0; total = 0; document.getElementById("ciPv").textContent = p().toFixed(2); draw(); }
  document.getElementById("ci20").addEventListener("click", function(){ for (var i = 0; i < 20; i++) one(); draw(); });
  document.getElementById("ci500").addEventListener("click", function(){ for (var i = 0; i < 500; i++) one(); draw(); });
  ["ciP", "ciN", "ciConf"].forEach(function(id){ document.getElementById(id).addEventListener("input", reset); });
  reset();
})();

/* ---------- gradient-descent lab ---------- */
(function(){
  var svg = document.getElementById("gdSvg"); if (!svg) return;
  var W = 560, H = 330, L = 46, R = 14, T = 14, B = 34;
  var xs = [1, 2, 3, 4, 5], ys = [2.1, 3.9, 6.2, 8.1, 9.8], N = xs.length;
  var sxx = 0, sxy = 0, syy = 0; for (var i = 0; i < N; i++){ sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i]; syy += ys[i] * ys[i]; }
  function loss(w){ return (syy - 2 * w * sxy + w * w * sxx) / N; }
  function grad(w){ return 2 * (w * sxx - sxy) / N; }
  var WMIN = -1, WMAX = 5, LMAX = loss(WMIN) * 1.05, path = [], w;
  function X(v){ return L + (v - WMIN) / (WMAX - WMIN) * (W - L - R); }
  function Y(v){ return T + (1 - Math.min(v, LMAX) / LMAX) * (H - T - B); }
  function lr(){ return +document.getElementById("gdLr").value; }
  function reset(){ w = +document.getElementById("gdW0").value; path = [w]; draw(); }
  function step(){ w = w - lr() * grad(w); path.push(w); }
  function draw(){
    clear(svg);
    for (var g = WMIN; g <= WMAX; g++){ el("line", {x1:X(g), x2:X(g), y1:T, y2:H - B, "class":"gridl"}, svg); el("text", {x:X(g), y:H - B + 16, "text-anchor":"middle", "class":"axt"}, svg).textContent = g; }
    el("line", {x1:L, x2:W - R, y1:H - B, y2:H - B, "class":"ax"}, svg);
    el("text", {x:(L + W - R) / 2, y:H - 4, "text-anchor":"middle", "class":"axt"}, svg).textContent = "w (the slope being learned)";
    var t = el("text", {x:12, y:(T + H - B) / 2, "text-anchor":"middle", "class":"axt", transform:"rotate(-90 12 " + ((T + H - B) / 2) + ")"}, svg); t.textContent = "loss (mean squared error)";
    var d = ""; for (var v = WMIN; v <= WMAX + 1e-9; v += 0.05) d += (d ? "L" : "M") + X(v).toFixed(1) + " " + Y(loss(v)).toFixed(1);
    el("path", {d:d, style:"fill:none;stroke:var(--ink-3);stroke-width:2"}, svg);
    for (var k = 1; k < path.length; k++){
      var a = path[k - 1], b = path[k];
      if (Math.abs(a) > 50 || Math.abs(b) > 50) break;
      el("line", {x1:X(Math.max(WMIN, Math.min(WMAX, a))), y1:Y(loss(a)), x2:X(Math.max(WMIN, Math.min(WMAX, b))), y2:Y(loss(b)), style:"stroke:var(--s2);stroke-width:1.5"}, svg);
    }
    if (Math.abs(w) < 50){ var cx = Math.max(WMIN, Math.min(WMAX, w)); el("circle", {cx:X(cx), cy:Y(loss(w)), r:6, style:"fill:var(--s1);stroke:var(--sheet);stroke-width:1.5"}, svg); }
    var best = sxy / sxx, diverged = !isFinite(w) || Math.abs(w) > 1e6;
    document.getElementById("gdOut").innerHTML = "<span>steps <b>" + (path.length - 1) + "</b></span><span>w <b>" + (diverged ? "blew up" : f(w, 4)) + "</b></span><span>loss <b>" + (diverged ? "∞" : f(loss(w), 4)) + "</b></span><span>gradient <b>" + (diverged ? "–" : f(grad(w), 3)) + "</b></span><span>best possible w <b>" + f(best, 4) + "</b></span>";
  }
  document.getElementById("gdStep").addEventListener("click", function(){ step(); draw(); });
  document.getElementById("gdRun").addEventListener("click", function(){ for (var k = 0; k < 20; k++) step(); draw(); });
  ["gdLr", "gdW0"].forEach(function(id){ document.getElementById(id).addEventListener("input", reset); });
  document.getElementById("gdReset").addEventListener("click", reset);
  reset();
})();

/* ---------- SQL join lab ---------- */
(function(){
  var svg = document.getElementById("joinSvg"); if (!svg) return;
  var C = [[1,"Ana"],[2,"Ben"],[3,"Chen"],[4,"Dee"],[5,"Eli"],[6,"Fay"]];
  var O = [[1001,1,25],[1002,2,10],[1003,1,18],[1004,3,30],[1005,2,30],[1006,4,60],[1007,3,50],[1008,5,36],[1009,7,40]];
  var cids = C.map(function(c){ return c[0]; }), ocids = O.map(function(o){ return o[1]; });
  function kind(){ return document.getElementById("joinKind").value; }
  function rows(k){
    var out = [];
    if (k === "RIGHT"){ O.forEach(function(o){ var c = C.filter(function(c){ return c[0] === o[1]; })[0]; out.push([c ? c[0] : null, c ? c[1] : null, o[0], o[2], c ? "m" : "r"]); }); return out; }
    C.forEach(function(c){
      var os = O.filter(function(o){ return o[1] === c[0]; });
      if (os.length) os.forEach(function(o){ out.push([c[0], c[1], o[0], o[2], "m"]); });
      else if (k === "LEFT" || k === "FULL") out.push([c[0], c[1], null, null, "l"]);
    });
    if (k === "FULL") O.forEach(function(o){ if (cids.indexOf(o[1]) < 0) out.push([null, null, o[0], o[2], "r"]); });
    return out;
  }
  function cell(v){ return v === null ? '<td class="n" style="color:var(--warn)">NULL</td>' : '<td class="n">' + v + "</td>"; }
  function draw(){
    var k = kind(); clear(svg);
    var shadeL = k === "LEFT" || k === "FULL", shadeR = k === "RIGHT" || k === "FULL";
    var defs = el("defs", {}, svg), cp = el("clipPath", {id:"joinClip"}, defs); el("circle", {cx:150, cy:90, r:70}, cp);
    el("circle", {cx:150, cy:90, r:70, style:"fill:" + (shadeL ? "var(--s1)" : "none") + ";fill-opacity:.35;stroke:var(--ink-2);stroke-width:1.5"}, svg);
    el("circle", {cx:250, cy:90, r:70, style:"fill:" + (shadeR ? "var(--s2)" : "none") + ";fill-opacity:.35;stroke:var(--ink-2);stroke-width:1.5"}, svg);
    el("circle", {cx:250, cy:90, r:70, "clip-path":"url(#joinClip)", style:"fill:var(--s3);fill-opacity:.75"}, svg);
    el("text", {x:110, y:94, "text-anchor":"middle", "class":"axt"}, svg).textContent = "Fay only";
    el("text", {x:200, y:94, "text-anchor":"middle", "class":"axt"}, svg).textContent = "match";
    el("text", {x:290, y:94, "text-anchor":"middle", "class":"axt"}, svg).textContent = "1009 only";
    el("text", {x:150, y:178, "text-anchor":"middle", "class":"axt"}, svg).textContent = "customers (left)";
    el("text", {x:250, y:178, "text-anchor":"middle", "class":"axt"}, svg).textContent = "orders (right)";
    var sql = k === "INNER" ? "INNER JOIN" : k === "FULL" ? "FULL OUTER JOIN" : k + " JOIN";
    document.getElementById("joinSql").textContent = "SELECT c.customer_id, c.name, o.order_id, o.revenue\nFROM customers c\n" + sql + " orders o ON o.customer_id = c.customer_id";
    var r = rows(k), bg = {m:"", l:"background:var(--good-soft)", r:"background:var(--warn-soft)"};
    var h = '<div class="tbl"><table><tr><th>customer_id</th><th>name</th><th>order_id</th><th>revenue</th></tr>';
    r.forEach(function(x){ h += '<tr style="' + bg[x[4]] + '">' + cell(x[0]) + (x[1] === null ? cell(null) : "<td>" + x[1] + "</td>") + cell(x[2]) + cell(x[3]) + "</tr>"; });
    document.getElementById("joinRes").innerHTML = h + "</table></div>";
    var nm = r.filter(function(x){ return x[4] === "m"; }).length;
    document.getElementById("joinOut").innerHTML = "<span>result rows <b>" + r.length + "</b></span><span>matched <b>" + nm + "</b></span><span>only in customers <b>" + r.filter(function(x){ return x[4] === "l"; }).length + "</b></span><span>only in orders <b>" + r.filter(function(x){ return x[4] === "r"; }).length + "</b></span><span>Ana, Ben, Chen appear <b>twice</b> (2 orders each)</span>";
  }
  document.getElementById("joinKind").addEventListener("change", draw);
  draw();
})();
