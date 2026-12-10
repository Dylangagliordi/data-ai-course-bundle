# Clustering & Regression from Zero

One course, one source of truth. The website is generated from the files in this repo.

## Layout
```
modules/*.html     one module per file (an <article class="module" id data-ch data-t>)
course.json        chapter order, which modules are private, path order
paths/*.json       learning paths (shown as cards on the launch screen)
src/               design: shell.html, reader.css, launch.css, reader.js, labs.js
build.py           validates everything and writes dist/private and dist/public
index.html         the public build (what GitHub Pages serves)
legacy/            the old AN 306 launchpad, kept for history
```

## Add a module
1. Add `modules/m5-4.html` (copy any module as a template).
2. Add `"m5-4"` to its chapter in `course.json`.
3. `python3 build.py` (it fails on broken links, unlisted files, bad paths).

## Add a learning path
Create `paths/my-path.json`:
```json
{"id":"my-path","title":"...","tagline":"...","kind":"interview","accent":"#f59e0b","private":true,
 "phases":[{"title":"Phase 1","intro":"...","steps":[{"id":"m17-1","tier":"M","why":"..."}]}]}
```
Tiers: `M` must, `S` should, `O` optional. Or use `"chapters":[17]` to make a path from whole chapters. Set `"private": true` to keep it out of the public build. Add its id to `path_order` in `course.json` to control position.

## Private vs public
`course.json -> private_modules` are left out of the public build and links to them are removed. The private build has everything.

## Build and release
`python3 build.py --deploy` writes the public build to `index.html`. The GitHub Action in `.github/workflows` rebuilds on every push and attaches `course.html` to the release named `latest`, so these links always give the newest file:
- https://github.com/Dylangagliordi/data-ai-course-bundle/releases/latest/download/course.html

## Topic guides

`topics/*.json` define the "pick a topic" guides on the home page. Each lists ordered foundations (with a plain "you can already do X" description), the modules for three depths (`basics`, `working`, `deep`), and resources. The reader lets people tick what they know and picks a depth; the build checks every module id exists.

## Class-specific material

Modules listed in `class_modules` (and `private_modules`) are left out of the public build, and remaining class wording is rewritten at build time (see `neutral()` in `build.py`).
