"use strict";
var SRC = "<!DOCTYPE html>\n" + document.documentElement.outerHTML;
var DATA = JSON.parse(document.getElementById("course-data").textContent);
var CH = DATA.chapters, MOD = DATA.mods, PATHS = DATA.paths, BUILD = DATA.build;
var mods = Array.prototype.slice.call(document.querySelectorAll("article.module"));
var byId = {}; mods.forEach(function(m){ byId[m.id] = m; });
var KEY = "crf-done-v1", LAST = "crf-last", PATHK = "crf-path", TIERK = "crf-tier";
function ls(k, d){ try { var v = localStorage.getItem(k); return v === null ? d : v; } catch(e){ return d; } }
function lset(k, v){ try { localStorage.setItem(k, v); } catch(e){} }
var done = {}; try { done = JSON.parse(ls(KEY, "{}")) || {}; } catch(e){ done = {}; }
function save(){ lset(KEY, JSON.stringify(done)); }
var activePath = null; try { activePath = sessionStorage.getItem(PATHK); } catch(e){}
var tier = ls(TIERK, "MSO");
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
function fmt(m){ return m >= 60 ? Math.floor(m/60) + " h " + (m%60 ? (m%60) + " min" : "") : m + " min"; }
function pathById(id){ for (var i = 0; i < PATHS.length; i++) if (PATHS[i].id === id) return PATHS[i]; return null; }
function pathSteps(p, t){ var out = []; p.phases.forEach(function(ph){ ph.steps.forEach(function(s){ if (t.indexOf(s.tier) >= 0) out.push(s); }); }); return out; }
function pathMins(steps){ return steps.reduce(function(a, s){ return a + (MOD[s.id] ? MOD[s.id].min : 0); }, 0); }
function pathDone(steps){ return steps.filter(function(s){ return done[s.id]; }).length; }

/* ---------- reader nav ---------- */
var nav = $("navlist"), links = {};
CH.forEach(function(c){
  var ms = c.modules.filter(function(id){ return byId[id]; }); if (!ms.length) return;
  var wrap = document.createElement("div"); wrap.className = "nav-ch";
  var b = document.createElement("button"); b.type = "button";
  b.innerHTML = '<span class="num">' + (c.n === 22 ? "App." : "Ch " + c.n) + '</span><span>' + esc(c.title) + '</span>';
  b.setAttribute("aria-expanded","true");
  b.addEventListener("click", function(){ var cl = wrap.hasAttribute("data-closed"); if (cl) wrap.removeAttribute("data-closed"); else wrap.setAttribute("data-closed",""); b.setAttribute("aria-expanded", cl ? "true":"false"); });
  var ol = document.createElement("ol");
  ms.forEach(function(id){
    var li = document.createElement("li"), a = document.createElement("a"); a.href = "#" + id;
    var num = id.replace(/^m/,"").replace("-",".").replace(/^a\./,"A.");
    a.innerHTML = '<span class="dot"></span><span>' + num + "&nbsp; " + esc(byId[id].dataset.t) + "</span>";
    li.appendChild(a); ol.appendChild(li); links[id] = a;
  });
  wrap.appendChild(b); wrap.appendChild(ol); nav.appendChild(wrap);
});
var globalOrder = []; CH.forEach(function(c){ c.modules.forEach(function(id){ if (byId[id]) globalOrder.push(id); }); });

/* ---------- per-module done row, time line, pager ---------- */
mods.forEach(function(m){
  var h1 = m.querySelector("h1");
  if (h1 && MOD[m.id]){ var t = document.createElement("p"); t.className = "mmeta"; t.textContent = "About " + MOD[m.id].min + " min"; h1.insertAdjacentElement("afterend", t); }
  var row = document.createElement("label"); row.className = "done-row";
  var cb = document.createElement("input"); cb.type = "checkbox"; cb.id = "done-" + m.id; cb.checked = !!done[m.id];
  cb.addEventListener("change", function(){ if (cb.checked) done[m.id] = 1; else delete done[m.id]; save(); refresh(); });
  row.appendChild(cb); row.appendChild(document.createTextNode("Mark this module done"));
  m.appendChild(row);
  var p = document.createElement("div"); p.className = "pager"; p.setAttribute("data-pager",""); m.appendChild(p);
});
function setPager(m){
  var seq = globalOrder, p = activePath && pathById(activePath);
  if (p){ var ids = pathSteps(p, tier).map(function(s){ return s.id; }).filter(function(id){ return byId[id]; }); if (ids.indexOf(m.id) >= 0) seq = ids; }
  var i = seq.indexOf(m.id), pv = seq[i-1], nx = seq[i+1];
  m.querySelector("[data-pager]").innerHTML = (pv ? '<a href="#' + pv + '">← ' + esc(byId[pv].dataset.t) + '</a>' : '<span></span>') + (nx ? '<a class="next" href="#' + nx + '">' + esc(byId[nx].dataset.t) + ' →</a>' : "");
}
function refresh(){
  var n = 0; mods.forEach(function(m){ var d = !!done[m.id]; if (d) n++; if (links[m.id]) links[m.id].classList.toggle("done", d); });
  $("pbar").style.width = (100 * n / mods.length) + "%";
  $("ptxt").textContent = n + " of " + mods.length + " modules done";
}
var rail = $("rail"), scrim = $("scrim");
function closeRail(){ rail.classList.remove("open"); scrim.hidden = true; }
$("menuBtn").addEventListener("click", function(){ rail.classList.add("open"); scrim.hidden = false; });
scrim.addEventListener("click", closeRail);

/* ---------- launch screen ---------- */
function renderLaunch(){
  var totalMin = 0; globalOrder.forEach(function(id){ totalMin += MOD[id].min; });
  var labs = DATA.labs;
  var last = ls(LAST, ""); var hasLast = last && byId[last];
  var h = '<div class="glow"></div><div class="grid"></div><div class="lw">' +
   '<div class="lnav"><span class="logo"><span class="mark"><i></i></span><span class="lt">' + esc(DATA.title) + '</span></span><span class="sp"></span>' +
   '<button class="lbtn" id="lSearch">Search <kbd>/</kbd></button><button class="lbtn" id="lDl">Download</button></div>' +
   '<section class="hero"><span class="eyebrow">' + globalOrder.length + ' modules · ' + Math.round(totalMin/60) + ' hours · ' + labs.length + ' interactive labs</span>' +
   '<h1>Learn data analytics from the ground up.</h1>' +
   '<p>Every idea starts from something you already know, gets worked by hand with real numbers, then runs in code. Clustering, regression, statistics, SQL, NLP and local AI in one reader that grows with you.</p>' +
   '<div class="cta">' + (hasLast ? '<a class="lbtn pri" href="#' + last + '">Continue: ' + esc(byId[last].dataset.t) + '</a>' : '<a class="lbtn pri" href="#' + globalOrder[0] + '">Start at the beginning</a>') +
   '<a class="lbtn" href="#paths">Browse learning paths</a></div></section>' +
   '<div class="stats"><div class="stat"><b>' + globalOrder.length + '</b><span>modules</span></div><div class="stat"><b>' + CH.length + '</b><span>chapters</span></div><div class="stat"><b>' + PATHS.length + '</b><span>learning paths</span></div><div class="stat"><b>' + labs.length + '</b><span>interactive labs</span></div><div class="stat"><b>' + Object.keys(done).filter(function(k){ return byId[k]; }).length + '</b><span>modules you finished</span></div></div>' +
   '<section class="sec" id="paths"><h2>Learning paths</h2><p class="sub">Pick a goal. Each path is an ordered list of modules from the course, with time estimates and progress.</p><div class="pgrid">';
  PATHS.forEach(function(p){
    var st = pathSteps(p, "MSO"), mn = pathMins(st), dn = pathDone(st);
    h += '<a class="pcard" style="--c:' + p.accent + '" href="#path/' + p.id + '"><span class="k">' + esc(p.kind) + '</span><h3>' + esc(p.title) + '</h3><p>' + esc(p.tagline || "") + '</p><div class="pbar"><i style="width:' + (st.length ? 100*dn/st.length : 0) + '%"></i></div><div class="meta"><span>' + st.length + ' modules</span><span>' + fmt(mn) + '</span><span>' + dn + ' done</span></div></a>';
  });
  h += '</div>' + (BUILD.private ? '<div class="jd"><div><b>Preparing for a specific job?</b><p>Paste the job description into chat with <code>/prepare</code>. It adds a new path here, built from this course, ranked and timed.</p></div></div>' : '') + '</section>' +
   '<section class="sec"><h2>Every chapter</h2><p class="sub">The full course in reading order.</p><div class="cgrid">';
  CH.forEach(function(c){ var ms = c.modules.filter(function(id){ return byId[id]; }); if (!ms.length) return; var mn = ms.reduce(function(a, id){ return a + MOD[id].min; }, 0);
    h += '<a class="ctile" href="#' + ms[0] + '"><span class="n">' + (c.n === 22 ? "App." : "Ch " + c.n) + '</span><div><b>' + esc(c.title) + '</b><span>' + ms.length + ' modules · ' + fmt(mn) + '</span></div></a>'; });
  h += '</div></section>';
  if (labs.length){ h += '<section class="sec"><h2>Interactive labs</h2><p class="sub">Drag points, step algorithms, change parameters and watch the numbers move.</p><div class="labs">';
    labs.forEach(function(l){ if (byId[l.id]) h += '<a class="lab" href="#' + l.id + '"><b>' + esc(l.name) + '</b><span>' + esc(byId[l.id].dataset.t) + '</span></a>'; }); h += '</div></section>'; }
  h += '<div class="lfoot"><span>Build ' + esc(BUILD.version) + ' · ' + esc(BUILD.date) + '</span><span class="sp"></span><button class="lbtn" id="lExp">Export progress</button><button class="lbtn" id="lImp">Import progress</button></div></div>';
  $("launch").innerHTML = h;
  $("lSearch").onclick = openSearch; $("lDl").onclick = download; $("lExp").onclick = exportProgress; $("lImp").onclick = importProgress;
}

/* ---------- path page ---------- */
function renderPath(id){
  var p = pathById(id); var v = $("pathview");
  if (!p){ location.hash = ""; return; }
  var st = pathSteps(p, tier), mn = pathMins(st), dn = pathDone(st);
  var h = '<p class="crumb">Learning path · ' + esc(p.kind) + '</p><h1>' + esc(p.title) + '</h1><p>' + esc(p.tagline || "") + '</p>';
  if (p.kind === "interview"){
    h += '<div class="tiers" role="group" aria-label="Which tiers"><button aria-pressed="' + (tier==="M") + '" data-t="M">Must only</button><button aria-pressed="' + (tier==="MS") + '" data-t="MS">Must + Should</button><button aria-pressed="' + (tier==="MSO") + '" data-t="MSO">Everything</button></div>';
  }
  h += '<p class="mmeta">' + st.length + ' modules · about ' + fmt(mn) + ' · ' + dn + ' done</p>';
  if (st.length) h += '<p><a class="btn-start" style="display:inline-block;background:var(--accent);color:#fff;padding:9px 16px;border-radius:10px;font:600 .88rem var(--ui);text-decoration:none" href="#' + (st.filter(function(s){ return !done[s.id] && byId[s.id]; })[0] || st[0]).id + '" data-path="' + p.id + '">' + (dn ? "Continue this path" : "Start this path") + '</a></p>';
  var n = 0;
  p.phases.forEach(function(ph){
    var rows = ph.steps.filter(function(s){ return st.indexOf(s) >= 0 && byId[s.id]; }); if (!rows.length) return;
    h += '<h2>' + esc(ph.title) + '</h2>' + (ph.intro ? '<p>' + esc(ph.intro) + '</p>' : "");
    rows.forEach(function(s){ n++;
      h += '<div class="pstep' + (done[s.id] ? " done" : "") + '"><input type="checkbox" data-d="' + s.id + '"' + (done[s.id] ? " checked" : "") + ' aria-label="Done"><div><a href="#' + s.id + '" data-path="' + p.id + '">' + n + '. ' + esc(byId[s.id].dataset.t) + '</a>' + (s.why ? '<small>' + esc(s.why) + '</small>' : "") + '</div>' + (p.kind === "interview" ? '<span class="tb ' + s.tier + '">' + ({M:"Must",S:"Should",O:"Optional"})[s.tier] + '</span>' : '<span></span>') + '<span class="mn">' + MOD[s.id].min + ' min</span></div>'; });
  });
  v.innerHTML = h;
  Array.prototype.forEach.call(v.querySelectorAll("[data-t]"), function(b){ b.onclick = function(){ tier = b.getAttribute("data-t"); lset(TIERK, tier); renderPath(id); }; });
  Array.prototype.forEach.call(v.querySelectorAll("[data-d]"), function(c){ c.onchange = function(){ var k = c.getAttribute("data-d"); if (c.checked) done[k] = 1; else delete done[k]; save(); refresh(); renderPath(id); }; });
  Array.prototype.forEach.call(v.querySelectorAll("a[data-path]"), function(a){ a.addEventListener("click", function(){ setActive(a.getAttribute("data-path")); }); });
}
function setActive(id){ activePath = id; try { sessionStorage.setItem(PATHK, id); } catch(e){} }

/* ---------- routing ---------- */
var launch = $("launch"), app = $("app"), pv = $("pathview");
function route(){
  var id = (location.hash || "").slice(1);
  if (id.indexOf("path/") === 0){ showApp(); mods.forEach(function(m){ m.hidden = true; }); pv.hidden = false; renderPath(id.slice(5)); setHbar(null); document.title = "Paths · " + DATA.title; window.scrollTo(0,0); return; }
  if (id === "paths"){ showLaunch(); var e = $("paths"); if (e) e.scrollIntoView(); return; }
  if (!id || !byId[id]){ showLaunch(); return; }
  showApp(); pv.hidden = true;
  var target = byId[id]; lset(LAST, id);
  mods.forEach(function(m){ m.hidden = (m !== target); });
  Object.keys(links).forEach(function(k){ links[k].classList.toggle("on", k === id); if (k === id) links[k].setAttribute("aria-current","page"); else links[k].removeAttribute("aria-current"); });
  var w = links[id] && links[id].closest(".nav-ch"); if (w) w.removeAttribute("data-closed");
  var p = activePath && pathById(activePath);
  if (p && !pathSteps(p, "MSO").some(function(s){ return s.id === id; })) p = null;
  setHbar(p, id);
  setPager(target);
  document.title = target.dataset.t + " · " + DATA.title;
  closeRail(); window.scrollTo(0,0); requestAnimationFrame(function(){ window.scrollTo(0,0); });
  if (target.querySelector("#lab-reg")) Reg.draw();
  if (target.querySelector("#lab-km")) KM.draw();
  if (target.querySelector("#lab-hc")) HC.draw();
}
function showLaunch(){ renderLaunch(); launch.hidden = false; app.hidden = true; document.title = DATA.title; window.scrollTo(0,0); }
function showApp(){ launch.hidden = true; app.hidden = false; }
function setHbar(p, id){
  var c = $("pathChip");
  if (!p){ c.hidden = true; return; }
  var st = pathSteps(p, tier), i = st.map(function(s){ return s.id; }).indexOf(id);
  c.hidden = false; c.href = "#path/" + p.id; c.textContent = p.title + (i >= 0 ? " · " + (i+1) + "/" + st.length : "");
}
window.addEventListener("hashchange", route);

/* ---------- search ---------- */
var idx = null;
function buildIdx(){ idx = mods.map(function(m){ return {id:m.id, t:m.dataset.t.toLowerCase(), title:m.dataset.t, x:m.textContent.toLowerCase().replace(/\s+/g," ")}; }); }
function openSearch(){
  if (!idx) buildIdx();
  var o = $("srch"); o.hidden = false; var inp = $("sq"); inp.value = ""; inp.focus(); doSearch("");
}
function closeSearch(){ $("srch").hidden = true; }
var sel = 0, results = [];
function doSearch(q){
  q = q.toLowerCase().trim(); var ws = q.split(/\s+/).filter(Boolean); results = [];
  if (ws.length){ idx.forEach(function(d){ var sc = 0, ok = true; ws.forEach(function(w){ var inT = d.t.indexOf(w) >= 0, c = 0, p = -1, n = 0; while ((p = d.x.indexOf(w, p+1)) >= 0 && n < 50){ n++; } c = n; if (!inT && !c && d.id.indexOf(w) < 0) ok = false; sc += (inT ? 20 : 0) + Math.min(c, 15) + (d.id === w ? 30 : 0); }); if (ok) results.push({d:d, sc:sc, w:ws[0]}); }); results.sort(function(a,b){ return b.sc - a.sc; }); results = results.slice(0, 12); }
  else results = globalOrder.slice(0, 8).map(function(id){ return {d:idx.filter(function(x){ return x.id === id; })[0], sc:0, w:""}; });
  sel = 0; var ul = $("sres"); ul.innerHTML = results.map(function(r, i){ var sn = ""; if (r.w){ var p = r.d.x.indexOf(r.w); if (p >= 0) sn = "…" + esc(r.d.x.slice(Math.max(0, p-40), p+80)) + "…"; } return '<li class="' + (i ? "" : "on") + '"><a href="#' + r.d.id + '"><b>' + esc(r.d.title) + '</b><span>' + (sn || r.d.id) + '</span></a></li>'; }).join("") || '<li style="padding:14px;color:#7a8394">No matches.</li>';
}
$("sq").addEventListener("input", function(e){ doSearch(e.target.value); });
$("sq").addEventListener("keydown", function(e){
  var lis = $("sres").querySelectorAll("li");
  if (e.key === "ArrowDown" || e.key === "ArrowUp"){ e.preventDefault(); if (lis[sel]) lis[sel].classList.remove("on"); sel = Math.max(0, Math.min(lis.length-1, sel + (e.key === "ArrowDown" ? 1 : -1))); if (lis[sel]){ lis[sel].classList.add("on"); lis[sel].scrollIntoView({block:"nearest"}); } }
  else if (e.key === "Enter" && results[sel]){ location.hash = "#" + results[sel].d.id; closeSearch(); }
  else if (e.key === "Escape") closeSearch();
});
$("srch").addEventListener("click", function(e){ if (e.target === $("srch") || e.target.closest("a")) closeSearch(); });
document.addEventListener("keydown", function(e){
  var tg = e.target && e.target.tagName;
  if ((e.key === "/" && tg !== "INPUT" && tg !== "TEXTAREA") || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")){ e.preventDefault(); openSearch(); }
  else if (e.key === "Escape" && !$("srch").hidden) closeSearch();
});
$("hSearch").onclick = openSearch;

/* ---------- download / progress ---------- */
function saveBlob(name, text, type){
  function plain(){ var b = new Blob([text], {type:type}), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  if (window.claude && window.claude.use){ window.claude.use("downloads").then(function(d){ if (!d) return plain(); return d.save({filename:name, data:text}); }).catch(function(){ plain(); }); }
  else plain();
}
function download(){ saveBlob("clustering-regression-course-" + BUILD.date + ".html", SRC, "text/html"); }
function exportProgress(){ saveBlob("course-progress-" + BUILD.date + ".json", JSON.stringify({done:done, last:ls(LAST,"")}), "application/json"); }
function importProgress(){ var i = document.createElement("input"); i.type = "file"; i.accept = ".json"; i.onchange = function(){ var f = i.files[0]; if (!f) return; f.text().then(function(t){ try { var o = JSON.parse(t); done = o.done || {}; save(); if (o.last) lset(LAST, o.last); refresh(); route(); } catch(e){ alert("That file is not a progress export."); } }); }; i.click(); }
$("hDl").onclick = download;

/* ---------- labs ---------- */
