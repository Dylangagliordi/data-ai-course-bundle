"use strict";
/* Course reader: launch screen, topic guides with three lenses, paths, practice hub, modules, search, progress. */
var SRC = "<!DOCTYPE html>\n" + document.documentElement.outerHTML;
var DATA = JSON.parse(document.getElementById("course-data").textContent);
var CH = DATA.chapters, MOD = DATA.mods, PATHS = DATA.paths, TOPICS = DATA.topics || [], PARTS = DATA.parts || [], BUILD = DATA.build, SIMT = DATA.sims || {};
var mods = Array.prototype.slice.call(document.querySelectorAll("article.module"));
var byId = {}; mods.forEach(function(m){ byId[m.id] = m; });
var KEY = "crf-done-v1", LAST = "crf-last", PATHK = "crf-path", TIERK = "crf-tier", LENSK = "crf-lens";
function ls(k, d){ try { var v = localStorage.getItem(k); return v === null ? d : v; } catch(e){ return d; } }
function lset(k, v){ try { localStorage.setItem(k, v); } catch(e){} }
var done = {}; try { done = JSON.parse(ls(KEY, "{}")) || {}; } catch(e){ done = {}; }
function save(){ lset(KEY, JSON.stringify(done)); }
var ALIAS = DATA.aliases || {}; (function(){ var ch = false; Object.keys(ALIAS).forEach(function(a){ if (done[a]){ done[ALIAS[a]] = 1; delete done[a]; ch = true; } }); if (ch) save(); var l = ls(LAST, ""); if (ALIAS[l]) lset(LAST, ALIAS[l]); })();
var activePath = null; try { activePath = sessionStorage.getItem(PATHK); } catch(e){}
var tier = ls(TIERK, "MSO");
function $(id){ return document.getElementById(id); }
function each(list, fn){ Array.prototype.forEach.call(list, fn); }
function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function fmt(m){ if (m < 60) return m + " min"; var h = Math.floor(m/60), r = m % 60; return h + " h" + (r ? " " + r + " min" : ""); }
function toast(msg){ var t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function(){ t.hidden = true; }, 2600); }
var chOf = {}, chByN = {}; CH.forEach(function(c){ chByN[c.n] = c; c.modules.forEach(function(id){ chOf[id] = c; }); });
var LV = ["basics","working","deep"];
function topicById(id){ for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].id === id) return TOPICS[i]; return null; }
function modNum(id){ var c = chOf[id]; if (!c) return ""; return (c.n === 22 ? "R" : c.n) + "." + (c.modules.indexOf(id) + 1); }
function modTitle(id){ return byId[id] ? byId[id].dataset.t : id; }

/* ---------- topics: plans ---------- */
function tsel(t){ var d = {level:"basics", known:[]}; try { var v = JSON.parse(ls("crf-topic-" + t.id, "")); if (v && v.level) d = v; } catch(e){} if (!Array.isArray(d.known)) d.known = []; return d; }
function tstore(t, sel){ lset("crf-topic-" + t.id, JSON.stringify(sel)); }
function topicPlan(t, sel){
  var upto = LV.indexOf(sel.level), seen = {}, phases = [];
  t.foundations.forEach(function(f){
    if (sel.known.indexOf(f.id) >= 0) return;
    var steps = [];
    LV.slice(0, upto + 1).forEach(function(lv){ (f.levels[lv] || []).forEach(function(id){ if (byId[id] && !seen[id]){ seen[id] = 1; steps.push({id:id, tier:"M", why:f.why || ""}); } }); });
    if (steps.length) phases.push({title:f.title, intro:f.know, steps:steps, fid:f.id});
  });
  return phases;
}
function flat(phases){ var o = []; phases.forEach(function(p){ o = o.concat(p.steps); }); return o; }
function topicPath(t){ return {id:"topic-" + t.id, title:t.title, tagline:t.tagline, kind:"topic", phases:topicPlan(t, tsel(t))}; }
function pathById(id){ if (id.indexOf("topic-") === 0){ var t = topicById(id.slice(6)); return t ? topicPath(t) : null; } for (var i = 0; i < PATHS.length; i++) if (PATHS[i].id === id) return PATHS[i]; return null; }
function pathSteps(p, t){ var out = []; p.phases.forEach(function(ph){ ph.steps.forEach(function(s){ if (t.indexOf(s.tier) >= 0 && byId[s.id]) out.push(s); }); }); return out; }
function pathMins(steps){ return steps.reduce(function(a, s){ return a + (MOD[s.id] ? MOD[s.id].min : 0); }, 0); }
function pathDone(steps){ return steps.filter(function(s){ return done[s.id]; }).length; }
function topicStats(t){ var b = flat(topicPlan(t, {level:"basics", known:[]})), d = flat(topicPlan(t, {level:"deep", known:[]})); return {b:pathMins(b), d:pathMins(d), n:d.length, done:pathDone(d)}; }

/* ---------- rail nav ---------- */
var nav = $("navlist"), links = {};
(function(){
  var partOf = {}; PARTS.forEach(function(p){ p.chapters.forEach(function(n){ partOf[n] = p; }); });
  var lastPart = null;
  CH.forEach(function(c){
    var ms = c.modules.filter(function(id){ return byId[id]; }); if (!ms.length) return;
    var p = partOf[c.n];
    if (p && p !== lastPart){ var h = document.createElement("p"); h.className = "nav-part"; h.textContent = p.title; nav.appendChild(h); lastPart = p; }
    var wrap = document.createElement("div"); wrap.className = "nav-ch"; wrap.setAttribute("data-closed", "");
    var b = document.createElement("button"); b.type = "button";
    b.innerHTML = '<span class="num">' + (c.n === 22 ? "R" : c.n) + '</span><span>' + esc(c.title) + '</span>';
    b.setAttribute("aria-expanded", "false");
    b.addEventListener("click", function(){ var cl = wrap.hasAttribute("data-closed"); if (cl) wrap.removeAttribute("data-closed"); else wrap.setAttribute("data-closed", ""); b.setAttribute("aria-expanded", cl ? "true" : "false"); });
    var ol = document.createElement("ol");
    ms.forEach(function(id){
      var li = document.createElement("li"), a = document.createElement("a"); a.href = "#" + id;
      a.innerHTML = '<span class="dot"></span><span>' + esc(byId[id].dataset.t) + "</span>";
      li.appendChild(a); ol.appendChild(li); links[id] = a;
    });
    wrap.appendChild(b); wrap.appendChild(ol); nav.appendChild(wrap);
  });
})();
var globalOrder = []; CH.forEach(function(c){ c.modules.forEach(function(id){ if (byId[id]) globalOrder.push(id); }); });

/* ---------- per-module chrome ---------- */
mods.forEach(function(m){
  var h1 = m.querySelector("h1"), c = chOf[m.id];
  var cr = m.querySelector(".crumb"); if (cr && c){ var pp = null; PARTS.forEach(function(p){ if (p.chapters.indexOf(c.n) >= 0) pp = p; }); var tn = pp && /^T\d/.test(pp.id) ? "Track " + pp.id.slice(1) + " · " : ""; cr.textContent = tn + c.title; }
  if (h1 && MOD[m.id]){ var t = document.createElement("p"); t.className = "mmeta"; t.textContent = (c ? "Page " + (c.modules.indexOf(m.id) + 1) + " of " + c.modules.length + " · " : "") + "about " + MOD[m.id].min + " min"; h1.insertAdjacentElement("afterend", t);
    var lb = document.createElement("div"); lb.className = "lensbar"; lb.setAttribute("role", "group"); lb.setAttribute("aria-label", "Lens");
    lb.innerHTML = '<button type="button" data-lens="practical" aria-pressed="false">Practical</button><button type="button" data-lens="fundamentals" aria-pressed="true">Fundamentals</button><button type="button" data-lens="history" aria-pressed="false">History</button>';
    var panel = document.createElement("div"); panel.className = "lenspanel"; panel.hidden = true;
    var anchor = m.querySelector(".needs") || t; anchor.insertAdjacentElement("afterend", lb); lb.insertAdjacentElement("afterend", panel);
    each(lb.querySelectorAll("button"), function(btn){ btn.addEventListener("click", function(){ setModLens(m, btn.getAttribute("data-lens")); }); });
  }
  each(m.querySelectorAll("pre"), function(pre){ var b = document.createElement("button"); b.type = "button"; b.className = "copy"; b.textContent = "Copy"; b.addEventListener("click", function(){ var tx = pre.querySelector("code") ? pre.querySelector("code").innerText : pre.innerText; copyText(tx.replace(/\nCopy$/, ""), b); }); pre.appendChild(b); });
  var row = document.createElement("label"); row.className = "done-row";
  var cb = document.createElement("input"); cb.type = "checkbox"; cb.id = "done-" + m.id; cb.checked = !!done[m.id];
  cb.addEventListener("change", function(){ if (cb.checked) done[m.id] = 1; else delete done[m.id]; save(); refresh(); });
  row.appendChild(cb); row.appendChild(document.createTextNode("I have finished this module"));
  m.appendChild(row);
  var p = document.createElement("nav"); p.className = "pager"; p.setAttribute("data-pager", ""); p.setAttribute("aria-label", "Next and previous"); m.appendChild(p);
});
function copyText(tx, b){
  function ok(){ if (b){ var o = b.textContent; b.textContent = "Copied"; setTimeout(function(){ b.textContent = o; }, 1400); } }
  try { navigator.clipboard.writeText(tx).then(ok, function(){ toast("Copy is blocked here. Select the text instead."); }); } catch(e){ toast("Copy is blocked here. Select the text instead."); }
}
function lensList(a){ return (a || []).map(function(x){ return "<li>" + esc(x) + "</li>"; }).join(""); }
function setModLens(m, lens){
  var lb = m.querySelector(".lensbar"), panel = m.querySelector(".lenspanel"); if (!lb) return;
  each(lb.querySelectorAll("button"), function(b){ b.setAttribute("aria-pressed", String(b.getAttribute("data-lens") === lens)); });
  var c = chOf[m.id], t = c && c.topic ? topicById(c.topic) : null, h = "";
  if (lens === "practical"){
    var pr = t && t.practical;
    if (pr){ h = '<h3>Why this matters in practice</h3><p>' + esc(pr.for) + '</p>' + (pr.use_when ? '<p><b>Reach for it when</b></p><ul>' + lensList(pr.use_when.slice(0, 3)) + '</ul>' : "") + (pr.avoid_when ? '<p><b>Not the right tool when</b></p><ul>' + lensList(pr.avoid_when.slice(0, 2)) + '</ul>' : "") + '<p><a href="#topic-' + t.id + '" data-lensgo="practical">The full practical guide to ' + esc(t.title) + ' →</a></p>'; }
    else h = '<p>This module is part of ' + esc(c ? c.title : "the course") + '. Its practical use is described in the module itself.</p>';
  } else if (lens === "history"){
    h = '<h3>Where this came from</h3><p>' + esc((c && c.history) || "") + '</p>';
    if (t && t.history && t.history.timeline){ h += '<ul>' + t.history.timeline.slice(0, 4).map(function(e){ return '<li><b>' + esc(e.y) + '</b> ' + esc(e.t) + '</li>'; }).join("") + '</ul><p><a href="#topic-' + t.id + '" data-lensgo="history">The history of ' + esc(t.title) + ' →</a></p>'; }
  }
  panel.innerHTML = h; panel.hidden = !h;
  each(panel.querySelectorAll("[data-lensgo]"), function(a){ a.addEventListener("click", function(){ lset(LENSK, a.getAttribute("data-lensgo")); }); });
}
function setPager(m){
  var seq = globalOrder, p = activePath && pathById(activePath);
  if (p){ var ids = pathSteps(p, tier).map(function(s){ return s.id; }); if (ids.indexOf(m.id) >= 0) seq = ids; }
  var i = seq.indexOf(m.id), pv = seq[i-1], nx = seq[i+1];
  m.querySelector("[data-pager]").innerHTML = (pv ? '<a href="#' + pv + '"><small>Previous</small>' + esc(modTitle(pv)) + '</a>' : '') + (nx ? '<a class="next" href="#' + nx + '"><small>Next' + (seq !== globalOrder ? " in your path" : "") + '</small>' + esc(modTitle(nx)) + '</a>' : "");
}
function refresh(){
  var n = 0; mods.forEach(function(m){ var d = !!done[m.id]; if (d) n++; if (links[m.id]) links[m.id].classList.toggle("done", d); var cb = $("done-" + m.id); if (cb) cb.checked = d; });
  $("pbar").style.width = (100 * n / mods.length) + "%";
  $("ptxt").textContent = n + " of " + mods.length + " modules done";
}
var rail = $("rail"), scrim = $("scrim");
function closeRail(){ rail.classList.remove("open"); scrim.hidden = true; }
$("menuBtn").addEventListener("click", function(){ rail.classList.add("open"); scrim.hidden = false; });
scrim.addEventListener("click", closeRail);

/* ---------- launch screen ---------- */
function topicCard(t){
  var s = topicStats(t);
  return '<a class="tcard" href="#topic-' + t.id + '"><h4>' + esc(t.title) + '</h4><p>' + esc(t.tagline || "") + '</p>' + (s.done ? '<div class="bar"><i style="width:' + Math.round(100 * s.done / Math.max(1, s.n)) + '%"></i></div>' : "") + '<div class="meta"><span>Just enough: ' + fmt(s.b) + '</span><span>Deep: ' + fmt(s.d) + '</span>' + (s.done ? '<span>' + s.done + ' done</span>' : "") + '</div></a>';
}
function renderLaunch(){
  var last = ls(LAST, ""), hasLast = last && byId[last];
  var started = TOPICS.filter(function(t){ return ls("crf-topic-" + t.id, "") && topicStats(t).done; });
  var stack = DATA.stack || [];
  var h = '<div class="lw"><header class="lnav"><a class="logo" href="#"><i></i>' + esc(DATA.short || DATA.title) + '</a>' +
   '<a class="btn ghost hide-s" href="#practice">Practice</a><a class="btn ghost hide-s" href="#contents">Contents</a><button class="btn ghost" id="lSearch" type="button">Search</button><button class="btn" id="lDl" type="button">Download</button></header>' +
   '<section class="hero"><div><h1>Pick a topic. Learn it from the ground up.</h1>' +
   '<p class="lead">Name what you want to learn. The course works out what it stands on, skips what you already know, and gives you an ordered path with practice built in. Every idea is explained in plain English, worked by hand, then coded.</p>' +
   '<div class="ask"><input id="ask" type="search" placeholder="What do you want to learn?" autocomplete="off" aria-label="What do you want to learn?" aria-controls="sugg"><ul class="sugg" id="sugg" hidden></ul></div>' +
   '<div class="chips">' + (DATA.featured || []).map(function(id){ var t = topicById(id); return t ? '<a href="#topic-' + t.id + '">' + esc(t.title) + '</a>' : ""; }).join("") + '</div>' +
   '<div class="resume">' + (hasLast ? '<a class="btn dark" href="#' + last + '">Continue: ' + esc(byId[last].dataset.t) + '</a>' : '<a class="btn primary" href="#topic-data-start">New to all of this? Start here</a>') + started.slice(0, 2).map(function(t){ return '<a class="btn" href="#topic-' + t.id + '">Your ' + esc(t.title) + ' path</a>'; }).join("") + '</div></div>' +
   '<div class="stack" aria-label="Map of the modern data stack"><h2>How the pieces fit</h2><p>Data flows down this map. Tap any part to learn it.</p>' +
   stack.map(function(l){ return '<div class="layer"><b>' + esc(l.title) + '</b><div class="tiles">' + l.items.map(function(it){ var t = topicById(it.topic); return '<a href="#topic-' + esc(it.topic) + '"' + (it.start ? ' class="start"' : "") + '>' + esc(it.label) + (it.note ? '<small>' + esc(it.note) + '</small>' : "") + '</a>'; }).join("") + '</div></div>'; }).join("") + '</div></section>';
  h += '<section class="sec" id="topics"><header><h2>Topic guides</h2><p>Each guide shows the topic three ways: what it is for, how it works underneath, and where it came from. Tick what you know and choose a depth.</p></header>';
  PARTS.forEach(function(p){ var ts = TOPICS.filter(function(t){ return t.part === p.id; }); if (!ts.length) return; h += '<div class="partrow"><h3>' + esc(p.title) + '</h3><div class="tgrid">' + ts.map(topicCard).join("") + '</div></div>'; });
  h += '</section>';
  h += '<section class="sec" id="practice-teaser"><header><h2>Practise, do not just read</h2><p>Three simulators run inside the course on the same small shop dataset, with tasks that check your answer instantly.</p></header><div class="sims">' +
   '<a class="simcard" href="#practice"><b>Spreadsheet</b><p>Type real formulas into a working grid: SUMIFS, XLOOKUP, FILTER and more.</p><pre>=SUMIFS(G2:G9,C2:C9,"North")\n→ 103</pre><span>Works offline</span></a>' +
   '<a class="simcard" href="#practice"><b>SQL playground</b><p>Run real SQLite queries against orders, customers and products.</p><pre>SELECT region, SUM(revenue)\nFROM orders GROUP BY region;</pre><span>Works offline</span></a>' +
   '<a class="simcard" href="#practice"><b>Python and pandas</b><p>Write Python in the page. Loads a real Python runtime the first time you press Run.</p><pre>orders.groupby("region")\n      ["revenue"].sum()</pre><span>Needs internet the first time</span></a></div></section>';
  h += '<section class="sec" id="paths"><header><h2>Designed journeys</h2><p>Longer routes through several topics, in a deliberate order.</p></header><div class="pgrid">';
  PATHS.forEach(function(p){ var st = pathSteps(p, "MSO"), dn = pathDone(st); h += '<a class="tcard" href="#path-' + p.id + '"><h4>' + esc(p.title) + '</h4><p>' + esc(p.tagline || "") + '</p>' + (dn ? '<div class="bar"><i style="width:' + Math.round(100 * dn / Math.max(1, st.length)) + '%"></i></div>' : "") + '<div class="meta"><span>' + st.length + ' modules</span><span>' + fmt(pathMins(st)) + '</span>' + (dn ? '<span>' + dn + ' done</span>' : "") + '</div></a>'; });
  h += '</div>' + (BUILD.private ? '<p class="mmeta" style="margin-top:14px">Preparing for a specific job? Paste the posting into chat with /prepare and a path is added here.</p>' : "") + '</section>';
  if (DATA.history && DATA.history.length){ h += '<section class="sec"><header><h2>Where it all came from</h2><p>Every idea here was invented to solve a problem. Read the course in the order history wrote it.</p></header><div class="hist">' + DATA.history.map(function(e){ return '<a href="' + (e.href || "#path-history-timeline") + '"><b>' + esc(e.y) + '</b><span>' + esc(e.t) + '</span></a>'; }).join("") + '</div></section>'; }
  h += '<section class="sec" id="contents"><header><h2>Everything in the course</h2><p>' + globalOrder.length + ' modules in ' + CH.filter(function(c){ return c.modules.some(function(i){ return byId[i]; }); }).length + ' chapters.</p></header><div class="contents">';
  PARTS.forEach(function(p){ var cs = p.chapters.map(function(n){ return chByN[n]; }).filter(function(c){ return c && c.modules.some(function(i){ return byId[i]; }); }); if (!cs.length) return;
    h += '<section><h3>' + esc(p.title) + '</h3>' + cs.map(function(c){ var ms = c.modules.filter(function(i){ return byId[i]; }); return '<a href="#' + ms[0] + '"><span>' + esc(c.title) + '</span><small>' + ms.length + ' · ' + fmt(pathMins(ms.map(function(i){ return {id:i}; }))) + '</small></a>'; }).join("") + '</section>'; });
  h += '</div></section><footer class="lfoot"><span>Version ' + esc(BUILD.version) + '</span><span class="sp"></span><button class="btn ghost" id="lExp" type="button">Export progress</button><button class="btn ghost" id="lImp" type="button">Import progress</button></footer></div>';
  $("launch").innerHTML = h;
  $("lSearch").onclick = function(){ openSearch(); }; $("lDl").onclick = download; $("lExp").onclick = exportProgress; $("lImp").onclick = importProgress;
  wireAsk();
}
function matchItems(q, limit){
  q = q.toLowerCase().trim(); if (!q) return [];
  var ws = q.split(/\s+/), out = [];
  TOPICS.forEach(function(t){ var hay = (t.title + " " + (t.aliases || []).join(" ") + " " + (t.tagline || "")).toLowerCase(), sc = 0; ws.forEach(function(w){ if (hay.indexOf(w) >= 0) sc += 10; if (t.title.toLowerCase().indexOf(w) === 0) sc += 15; if ((t.aliases || []).some(function(a){ return a.toLowerCase() === q; })) sc += 30; }); if (sc) out.push({sc:sc + 20, href:"#topic-" + t.id, title:t.title, kind:"Topic guide"}); });
  if (!idx) buildIdx();
  idx.forEach(function(d){ var sc = 0, ok = true; ws.forEach(function(w){ var inT = d.t.indexOf(w) >= 0; if (!inT && d.x.indexOf(w) < 0) ok = false; sc += inT ? 8 : 1; }); if (ok) out.push({sc:sc, href:"#" + d.id, title:d.title, kind:"Module"}); });
  out.sort(function(a, b){ return b.sc - a.sc; });
  return out.slice(0, limit || 8);
}
function wireAsk(){
  var inp = $("ask"), ul = $("sugg"), cur = 0, items = [];
  function draw(){ items = matchItems(inp.value, 7); cur = 0; if (!items.length){ ul.hidden = true; return; } ul.hidden = false; ul.innerHTML = items.map(function(r, i){ return '<li class="' + (i ? "" : "on") + '"><a href="' + r.href + '">' + esc(r.title) + '<small>' + r.kind + '</small></a></li>'; }).join(""); }
  inp.addEventListener("input", draw);
  inp.addEventListener("keydown", function(e){ var lis = ul.querySelectorAll("li"); if (e.key === "ArrowDown" || e.key === "ArrowUp"){ e.preventDefault(); if (!lis.length) return; lis[cur].classList.remove("on"); cur = (cur + (e.key === "ArrowDown" ? 1 : lis.length - 1)) % lis.length; lis[cur].classList.add("on"); } else if (e.key === "Enter" && items[cur]){ location.hash = items[cur].href; } else if (e.key === "Escape"){ ul.hidden = true; } });
  inp.addEventListener("blur", function(){ setTimeout(function(){ ul.hidden = true; }, 200); });
}

/* ---------- topic page with three lenses ---------- */
function renderTopic(id){
  var t = topicById(id), v = $("pathview"); if (!t){ location.hash = ""; return; }
  var lens = ls(LENSK, "fundamentals"); if (["practical","fundamentals","history"].indexOf(lens) < 0) lens = "fundamentals";
  var h = '<p class="crumb">Topic guide</p><h1>' + esc(t.title) + '</h1><p class="lead">' + esc(t.tagline || "") + '</p>' + (t.intro ? '<p>' + esc(t.intro) + '</p>' : "");
  h += '<div class="lenstabs" role="tablist" aria-label="Three ways to see this topic">' + [["practical","Practical","What it is for"],["fundamentals","Fundamentals","How it works"],["history","History","Where it came from"]].map(function(x){ return '<button type="button" role="tab" data-lens="' + x[0] + '" aria-pressed="' + (lens === x[0]) + '" aria-selected="' + (lens === x[0]) + '">' + x[1] + '<small>' + x[2] + '</small></button>'; }).join("") + '</div><div class="lensbody" id="lensbody"></div>';
  h += connections(t);
  if (t.resources && t.resources.length){ h += '<h2>Go further</h2><p class="mmeta">Trusted outside resources for when you want more than this course covers.</p><ul class="res">' + t.resources.map(function(r){ return '<li><a href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer">' + esc(r.title) + '</a>' + (r.checked ? "" : '<span class="uv">link not yet checked</span>') + (r.note ? '<small>' + esc(r.note) + '</small>' : "") + '</li>'; }).join("") + '</ul>'; }
  v.innerHTML = h;
  each(v.querySelectorAll(".lenstabs button"), function(b){ b.onclick = function(){ lset(LENSK, b.getAttribute("data-lens")); each(v.querySelectorAll(".lenstabs button"), function(x){ x.setAttribute("aria-pressed", String(x === b)); x.setAttribute("aria-selected", String(x === b)); }); drawLens(t, b.getAttribute("data-lens")); }; });
  drawLens(t, lens);
}
function connections(t){
  var h = '<h2>How this connects</h2>', any = false;
  function row(label, ids){ ids = (ids || []).map(topicById).filter(Boolean); if (!ids.length) return ""; any = true; return '<p class="mmeta" style="margin:10px 0 0">' + label + '</p><div class="conn">' + ids.map(function(o){ return '<a href="#topic-' + o.id + '">' + esc(o.title) + '</a>'; }).join("") + '</div>'; }
  h += row("Stands on", t.stands_on) + row("Leads to", t.leads_to) + row("Often used with", t.related);
  return any ? h : "";
}
function drawLens(t, lens){
  var b = $("lensbody"), h = "";
  if (lens === "practical"){
    var p = t.practical || {};
    h += '<h2>What it is for</h2><p>' + esc(p.for || t.intro || "") + '</p>';
    if (p.use_when || p.avoid_when) h += '<div class="cols2"><div class="card yes"><h3>Use it when</h3><ul>' + lensList(p.use_when) + '</ul></div><div class="card no"><h3>Do not use it when</h3><ul>' + lensList(p.avoid_when) + '</ul></div></div>';
    if (p.real_work) h += '<h2>What real work looks like</h2><p>' + esc(p.real_work) + '</p>';
    if (p.choose_over && p.choose_over.length) h += '<h2>Choosing it over the alternatives</h2><div class="vs">' + p.choose_over.map(function(c){ return '<div><b>vs ' + esc(c.vs) + '</b><span>' + esc(c.pick) + '</span></div>'; }).join("") + '</div>';
    if (p.first_task) h += '<div class="box why"><b>Try it in two minutes</b><p>' + esc(p.first_task.text) + ' <a href="#' + esc(p.first_task.module) + '">Open the exercise →</a></p></div>';
  } else if (lens === "history"){
    var hi = t.history || {};
    if (hi.problem) h += '<h2>The problem it was invented to solve</h2><p>' + esc(hi.problem) + '</p>';
    if (hi.timeline) h += '<h2>How it got here</h2><ol class="tl">' + hi.timeline.map(function(e, i){ return '<li' + (i === hi.timeline.length - 1 ? ' class="now"' : "") + '><b>' + esc(e.y) + '</b>' + esc(e.t) + '</li>'; }).join("") + '</ol>';
    if (hi.today) h += '<h2>Why it looks the way it does today</h2><p>' + esc(hi.today) + '</p>';
    h += '<p class="mmeta">History notes are summaries of widely documented events. For a reading path in historical order, see <a href="#path-history-timeline">Data and AI history</a>.</p>';
  } else {
    var sel = tsel(t), phases = topicPlan(t, sel), steps = flat(phases), mn = pathMins(steps), dn = pathDone(steps), info = t.levels || {};
    h += '<div class="step-h"><i>1</i><h2>What can you already do?</h2></div><p>Tick anything you can already do. Those parts are skipped. If you are unsure, leave it unticked: the first module of each part is a quick check.</p><div class="tknow">';
    t.foundations.forEach(function(f){ var k = sel.known.indexOf(f.id) >= 0; h += '<label class="tk' + (k ? " on" : "") + '"><input type="checkbox" data-k="' + f.id + '"' + (k ? " checked" : "") + '><span><b>' + esc(f.title) + '</b><small>' + esc(f.know || "") + '</small></span></label>'; });
    h += '</div><div class="step-h"><i>2</i><h2>How deep do you want to go?</h2></div><div class="depth" role="group" aria-label="Depth">';
    LV.forEach(function(lv){ var st = flat(topicPlan(t, {level:lv, known:sel.known})); h += '<button type="button" data-l="' + lv + '" aria-pressed="' + (sel.level === lv) + '"><b>' + esc((info[lv] && info[lv].title) || lv) + '</b><span>' + esc((info[lv] && info[lv].blurb) || "") + '</span><span>' + st.length + ' modules · ' + fmt(pathMins(st)) + '</span></button>'; });
    h += '</div><div class="step-h"><i>3</i><h2>Your path</h2></div>';
    if (steps.length){ var nx = steps.filter(function(s){ return !done[s.id]; })[0] || steps[0];
      h += '<div class="pathsum"><div><b>' + fmt(mn) + '</b><span>' + steps.length + ' modules · ' + dn + ' done</span></div><a class="btn primary" href="#' + nx.id + '" data-path="topic-' + t.id + '">' + (dn ? "Continue: " + esc(modTitle(nx.id)) : "Start the first module") + '</a></div>';
      var n = 0; phases.forEach(function(ph){ h += '<div class="phase"><h3>' + esc(ph.title) + '</h3><p>' + esc(ph.intro || "") + '</p>' + ph.steps.map(function(s){ n++; return stepRow(s, n, "topic-" + t.id, false); }).join("") + '</div>'; });
    } else h += '<p>You ticked everything this depth covers. Choose a deeper level, or untick something to review it.</p>';
  }
  b.innerHTML = h;
  if (lens === "fundamentals"){
    var sel2 = tsel(t);
    each(b.querySelectorAll("[data-k]"), function(c){ c.onchange = function(){ var k = c.getAttribute("data-k"), i = sel2.known.indexOf(k); if (c.checked && i < 0) sel2.known.push(k); if (!c.checked && i >= 0) sel2.known.splice(i, 1); tstore(t, sel2); drawLens(t, lens); }; });
    each(b.querySelectorAll("[data-l]"), function(x){ x.onclick = function(){ sel2.level = x.getAttribute("data-l"); tstore(t, sel2); drawLens(t, lens); }; });
    wireSteps(b, function(){ drawLens(t, lens); });
  }
}
function stepRow(s, n, pid, showTier){
  return '<div class="pstep' + (done[s.id] ? " done" : "") + '"><input type="checkbox" data-d="' + s.id + '"' + (done[s.id] ? " checked" : "") + ' aria-label="Mark ' + esc(modTitle(s.id)) + ' done"><div><a href="#' + s.id + '" data-path="' + pid + '">' + n + '. ' + esc(modTitle(s.id)) + '</a>' + (s.why ? '<small>' + esc(s.why) + '</small>' : "") + '</div>' + (showTier ? '<span class="tb ' + s.tier + '">' + ({M:"Must",S:"Should",O:"Optional"})[s.tier] + '</span>' : '<span></span>') + '<span class="mn">' + (MOD[s.id] ? MOD[s.id].min : "?") + ' min</span></div>';
}
function wireSteps(root, redraw){
  each(root.querySelectorAll("[data-d]"), function(c){ c.onchange = function(){ var k = c.getAttribute("data-d"); if (c.checked) done[k] = 1; else delete done[k]; save(); refresh(); redraw(); }; });
  each(root.querySelectorAll("a[data-path]"), function(a){ a.addEventListener("click", function(){ setActive(a.getAttribute("data-path")); }); });
}

/* ---------- path page ---------- */
function renderPath(id){
  var p = pathById(id), v = $("pathview"); if (!p){ location.hash = ""; return; }
  var tiered = p.kind === "interview", st = pathSteps(p, tiered ? tier : "MSO"), dn = pathDone(st);
  var h = '<p class="crumb">Designed journey</p><h1>' + esc(p.title) + '</h1><p class="lead">' + esc(p.tagline || "") + '</p>';
  if (tiered) h += '<div class="tiers" role="group" aria-label="Which tiers">' + [["M","Must only"],["MS","Must and should"],["MSO","Everything"]].map(function(x){ return '<button type="button" aria-pressed="' + (tier === x[0]) + '" data-t="' + x[0] + '">' + x[1] + '</button>'; }).join("") + '</div>';
  if (st.length){ var nx = st.filter(function(s){ return !done[s.id]; })[0] || st[0]; h += '<div class="pathsum"><div><b>' + fmt(pathMins(st)) + '</b><span>' + st.length + ' modules · ' + dn + ' done</span></div><a class="btn primary" href="#' + nx.id + '" data-path="' + p.id + '">' + (dn ? "Continue" : "Start this journey") + '</a></div>'; }
  var n = 0;
  p.phases.forEach(function(ph){ var rows = ph.steps.filter(function(s){ return st.indexOf(s) >= 0; }); if (!rows.length) return; h += '<div class="phase"><h3>' + esc(ph.title) + '</h3>' + (ph.intro ? '<p>' + esc(ph.intro) + '</p>' : "") + rows.map(function(s){ n++; return stepRow(s, n, p.id, tiered); }).join("") + '</div>'; });
  v.innerHTML = h;
  each(v.querySelectorAll("[data-t]"), function(b){ b.onclick = function(){ tier = b.getAttribute("data-t"); lset(TIERK, tier); renderPath(id); }; });
  wireSteps(v, function(){ renderPath(id); });
}
function setActive(id){ activePath = id; try { sessionStorage.setItem(PATHK, id); } catch(e){} }

/* ---------- practice hub ---------- */
function renderPractice(){
  var v = $("pathview"), groups = [["sheet","Spreadsheet","Formulas on the Orders sheet. Works offline."],["sql","SQL","Real SQLite queries on the shop tables. Works offline."],["py","Python and pandas","Real Python in the page. Needs internet the first time you press Run."]];
  var h = '<p class="crumb">Practice</p><h1>Simulators</h1><p class="lead">Every task uses the same small shop: 8 orders, 6 customers, 4 products. It is small on purpose, so you can check every answer by hand.</p>';
  groups.forEach(function(g){ var ts = (SIMT[g[0]] || []); if (!ts.length) return; h += '<h2>' + g[1] + '</h2><p class="mmeta">' + g[2] + '</p><div class="sim" data-sim="' + g[0] + '" data-tasks="' + ts.map(function(x){ return x.id; }).join(",") + '"></div>'; });
  v.innerHTML = h;
  if (typeof Sims !== "undefined") Sims.mountAll(v);
}

/* ---------- routing ---------- */
var launch = $("launch"), app = $("app"), pv = $("pathview");
function showPage(fn, arg, title){ showApp(); mods.forEach(function(m){ m.hidden = true; }); pv.hidden = false; fn(arg); setHbar(null); document.title = title + " · " + DATA.short; window.scrollTo(0, 0); closeRail(); }
function route(){
  var id = decodeURIComponent((location.hash || "").slice(1));
  if (/^(topic|path)\//.test(id)){ location.replace("#" + id.replace("/", "-")); return; }
  if (id.indexOf("path-") === 0 && pathById(id.slice(5))){ var p = pathById(id.slice(5)); showPage(renderPath, id.slice(5), p.title); return; }
  if (id.indexOf("topic-") === 0 && topicById(id.slice(6))){ showPage(renderTopic, id.slice(6), topicById(id.slice(6)).title); return; }
  if (id === "practice"){ showPage(renderPractice, null, "Practice"); return; }
  if (id === "paths" || id === "topics" || id === "contents"){ showLaunch(); var e0 = $(id); if (e0) e0.scrollIntoView(); return; }
  if (ALIAS[id] && byId[ALIAS[id]]){ location.replace("#" + ALIAS[id]); return; }
  if (!id || !byId[id]){ showLaunch(); return; }
  showApp(); pv.hidden = true;
  var target = byId[id]; lset(LAST, id);
  mods.forEach(function(m){ m.hidden = (m !== target); });
  Object.keys(links).forEach(function(k){ links[k].classList.toggle("on", k === id); if (k === id) links[k].setAttribute("aria-current", "page"); else links[k].removeAttribute("aria-current"); });
  var w = links[id] && links[id].closest(".nav-ch"); if (w){ w.removeAttribute("data-closed"); var bt = w.querySelector("button"); if (bt) bt.setAttribute("aria-expanded", "true"); }
  var p2 = activePath && pathById(activePath);
  if (p2 && !pathSteps(p2, "MSO").some(function(s){ return s.id === id; })) p2 = null;
  setHbar(p2, id); setPager(target); setModLens(target, "fundamentals");
  document.title = target.dataset.t + " · " + DATA.short;
  closeRail(); window.scrollTo(0, 0); requestAnimationFrame(function(){ window.scrollTo(0, 0); if (links[id]) links[id].scrollIntoView({block:"nearest"}); });
  if (target.querySelector("#lab-reg")) Reg.draw();
  if (target.querySelector("#lab-km")) KM.draw();
  if (target.querySelector("#lab-hc")) HC.draw();
  if (typeof Sims !== "undefined") Sims.mountAll(target);
}
function showLaunch(){ renderLaunch(); launch.hidden = false; app.hidden = true; document.title = DATA.title; window.scrollTo(0, 0); }
function showApp(){ launch.hidden = true; app.hidden = false; }
function setHbar(p, id){
  var c = $("pathChip");
  if (!p){ c.hidden = true; return; }
  var st = pathSteps(p, tier), i = st.map(function(s){ return s.id; }).indexOf(id);
  c.hidden = false; c.href = (p.id.indexOf("topic-") === 0 ? "#topic-" + p.id.slice(6) : "#path-" + p.id); c.textContent = p.title + (i >= 0 ? " · " + (i + 1) + " of " + st.length : "");
}
window.addEventListener("hashchange", route);

/* ---------- search ---------- */
var idx = null;
function buildIdx(){ idx = mods.map(function(m){ return {id:m.id, t:m.dataset.t.toLowerCase(), title:m.dataset.t, x:m.textContent.toLowerCase().replace(/\s+/g, " ")}; }); }
function openSearch(q){ if (!idx) buildIdx(); var o = $("srch"); o.hidden = false; var inp = $("sq"); inp.value = q || ""; inp.focus(); doSearch(inp.value); }
function closeSearch(){ $("srch").hidden = true; }
var sel = 0, results = [];
function doSearch(q){
  results = q.trim() ? matchItems(q, 14) : TOPICS.slice(0, 8).map(function(t){ return {href:"#topic-" + t.id, title:t.title, kind:"Topic guide"}; });
  sel = 0; var ql = q.toLowerCase().trim().split(/\s+/)[0] || "";
  $("sres").innerHTML = results.map(function(r, i){ var sn = ""; if (ql && r.kind === "Module"){ var d = idx.filter(function(x){ return "#" + x.id === r.href; })[0], p = d ? d.x.indexOf(ql) : -1; if (p >= 0) sn = "…" + esc(d.x.slice(Math.max(0, p - 40), p + 80)) + "…"; } return '<li class="' + (i ? "" : "on") + '"><a href="' + r.href + '"><b><em>' + r.kind + '</em>' + esc(r.title) + '</b>' + (sn ? '<span>' + sn + '</span>' : "") + '</a></li>'; }).join("") || '<li style="padding:14px;color:var(--ink-3)">No matches. Try a shorter word.</li>';
}
$("sq").addEventListener("input", function(e){ doSearch(e.target.value); });
$("sq").addEventListener("keydown", function(e){
  var lis = $("sres").querySelectorAll("li");
  if (e.key === "ArrowDown" || e.key === "ArrowUp"){ e.preventDefault(); if (lis[sel]) lis[sel].classList.remove("on"); sel = Math.max(0, Math.min(lis.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1))); if (lis[sel]){ lis[sel].classList.add("on"); lis[sel].scrollIntoView({block:"nearest"}); } }
  else if (e.key === "Enter" && results[sel]){ location.hash = results[sel].href; closeSearch(); }
  else if (e.key === "Escape") closeSearch();
});
$("srch").addEventListener("click", function(e){ if (e.target === $("srch") || e.target.closest("a")) closeSearch(); });
document.addEventListener("keydown", function(e){
  var tg = e.target && e.target.tagName;
  if ((e.key === "/" && tg !== "INPUT" && tg !== "TEXTAREA") || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")){ e.preventDefault(); openSearch(); }
  else if (e.key === "Escape" && !$("srch").hidden) closeSearch();
});
$("hSearch").onclick = function(){ openSearch(); };

/* ---------- download / progress ---------- */
function saveBlob(name, text, type){
  function plain(){ try { var b = new Blob([text], {type:type}), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500); toast("Download started. If nothing happens, use the download link on the course website."); } catch(e){ toast("Downloads are blocked here. Use the download link on the course website."); } }
  if (window.claude && window.claude.use){ window.claude.use("downloads").then(function(d){ if (!d) return plain(); return d.save({filename:name, data:text}); }).catch(function(){ plain(); }); }
  else plain();
}
function download(){ saveBlob("data-ai-course-" + BUILD.date + ".html", SRC, "text/html"); }
function exportProgress(){ saveBlob("course-progress-" + BUILD.date + ".json", JSON.stringify({done:done, last:ls(LAST, ""), topics:TOPICS.reduce(function(o, t){ var v = ls("crf-topic-" + t.id, ""); if (v) o[t.id] = v; return o; }, {})}), "application/json"); }
function importProgress(){ var i = document.createElement("input"); i.type = "file"; i.accept = ".json,application/json"; i.onchange = function(){ var f = i.files[0]; if (!f) return; f.text().then(function(t){ try { var o = JSON.parse(t); done = o.done || {}; save(); if (o.last) lset(LAST, o.last); if (o.topics) Object.keys(o.topics).forEach(function(k){ lset("crf-topic-" + k, o.topics[k]); }); refresh(); route(); toast("Progress imported: " + Object.keys(done).length + " modules done."); } catch(e){ toast("That file is not a progress export."); } }); }; i.click(); }

/* ---------- labs ---------- */
