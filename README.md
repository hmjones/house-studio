# House Studio

A browser-based residential design tool inside ArchRender: plans, elevations, sections, 3D and sheets, built to work like Revit but simpler.

The whole app is `index.html` (three.js r187 and a few helpers in `vendor/`). There is no build step: open `index.html` in a browser, or publish it as is.

## Layout

- `index.html`: the app
- `vendor/`: three.js and the PDF/SVG helpers it loads
- `WORKLOG.md`: running notes on what changed and why
- `tests/`: browser checks driven by Playwright
  - `models/`: test houses (`hj2` is the Cambridge plan; `pool3`, `box3` and the `box*` files are smaller test models)
  - `materials.cjs` and `material-library.cjs`: exterior finishes, project copies, browser storage and simulated account requests
  - `materials-db.cjs`: isolated migration and access checks using PGlite and fictional accounts
  - `make_dbg.py`: builds `tests/out/dbg.html`, the app with hooks the checks use. Run it after every change to `index.html`.
  - `syntax.py`: checks the inline scripts with `node --check`
  - `evx.py MODEL VIEW...`: elevation snapshots (views: front, rear, left, right); set `SETUP` to JS run after the model loads
  - `ov.py`, `shot.py`, `cs.py`, `geoj.py`: plan and 3D snapshots and geometry dumps
  - `tm2.py`, `prof.py`: build timing and a CPU profile on the Cambridge model

## Running the checks

```
pip install playwright && playwright install chromium
python3 tests/syntax.py
python3 tests/make_dbg.py
python3 tests/evx.py hj2 front left
```

Screenshots land in `tests/out/` (ignored by git).

## My Materials

**Save to My Materials** stores a named exterior finish independently of any house. Applying it copies the finish into the current project. Local builds use browser storage. Hosted builds use `public.studio_user_materials` in Supabase. The access policy follows the Studio admin preview restriction. When opening Studio to more users, update that restriction alongside the house policies and keep the ownership checks.

The browser tests use Playwright. The optional database test runs entirely in memory with `@electric-sql/pglite@0.3.14` on the Node module path. It needs no project credentials.
