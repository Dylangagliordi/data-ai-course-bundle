# Data & AI from the Ground Up

One course, one source of truth. The website and the downloadable single file are generated from this repo.

- Website: https://dylangagliordi.github.io/data-ai-course-bundle/ (served from `index.html`)
- Always-current single file: https://github.com/Dylangagliordi/data-ai-course-bundle/releases/latest/download/course.html

## How the course is organised
- **Topic guides** (`topics/*.json`): what a reader types on the home screen ("SQL", "n8n"). Each guide has
  ordered *foundations* with a plain "you can already do X" check, modules for three depths (`basics`, `working`,
  `deep`), and three lenses: `practical` (use when / avoid when / choose over / real work), `history`
  (problem, timeline, today), and the fundamentals path itself. `stands_on` / `leads_to` / `related` link topics.
- **Modules** (`modules/*.html`): one `<article class="module">` each. Pattern: plain idea, analogy, numbers by
  hand, code, trap, connection, at least two check questions. Optional `<div class="sim" data-sim="sheet|sql|py" data-tasks="id,id">`.
- **Chapters and parts** (`course.json`): chapter order, the chapter's topic and a short history note (shown in
  every module's History lens), parts (A to G), the home-screen stack map, featured topics and the history strip.
- **Designed journeys** (`paths/*.json`): longer routes through several topics.
- **Simulators** (`sims/`): `shop.json` is the shared 8-order sample shop. `sheet.json`, `sql.json`, `py.json` are tasks.
  SQL answers are computed by the build with sqlite3. Python answers come from `tools/verify_sims.py`.

## Simulators: technology and trade-offs
- Spreadsheet: a formula engine written for this course (`src/sims.js`), about 45 functions including SUMIFS,
  XLOOKUP, INDEX/MATCH, FILTER, SORT, UNIQUE, LET and spilling. Offline. Not full Excel: no dates as serial numbers,
  no `A1#` spill references, no formatting.
- SQL: real SQLite via sql.js 1.13.0 (WebAssembly), inlined in the file (about 0.9 MB). Offline.
- Python: Pyodide 0.27.7 loaded from cdn.jsdelivr.net on the first Run (about 10 MB, more for pandas). Needs internet
  the first time; offline it shows the expected output instead.

## Build, verify, test
```
python3 build.py              # validates and writes dist/private (if private/ exists) and dist/public
python3 build.py --deploy     # also copies the public build to index.html
python3 build.py -v           # list warnings (e.g. modules with fewer than two check questions)
python3 tools/verify_sims.py  # run every Python task solution; refresh sims/py_expected.json
python3 tools/verify_code.py m25-1 m28-2   # run a module's Python blocks and compare with the shown output
node tools/verify_formulas.js  # evaluate every `=FORMULA → result` line in <pre class="xl"> blocks with the course's own engine
python3 tools/verify_sql.py   # run every <pre class="sql"> query on the shop DB and compare with the <pre class="sqlres"> result
python3 tools/test.py both    # Playwright: desktop + mobile, both builds, every sheet/SQL task, screenshots in /tmp/shots
```
The build fails on: broken links, unlisted modules, unknown topics or simulator tasks, a private module in
`modules/`, and any class or job reference in the public build (the `LEAK` check).

## Private vs public
`private/` is gitignored. It holds private modules (`private/modules`), private paths, and
`private/archive-class-versions` (pre-overhaul copies, not used by the build). Public sources contain no class or
job material; there is no build-time rewording any more.
