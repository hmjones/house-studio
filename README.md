# House Studio

A browser-based residential design tool inside ArchRender: plans, elevations, sections, 3D and sheets, built to work like Revit but simpler.

There is no build step. Open `index.html` in a browser or serve the project directory. Keep `src/`, `vendor/` and the exterior assets beside the page.

## Layout

- `index.html` holds the editor, project state, and the wiring for the scripts below. The factories receive model and level accessors so they follow undo, project switches and level changes.
- `src/wall-moves.js` handles wall links, movement, room boundaries and attached objects.
- `src/wall-openings.js` groups openings by wall for trim and wall cuts. It also projects windows onto coincident wall segments.
- `src/wall-geometry.js` builds the wall core and veneer, clips them beneath roofs and dormers, and assigns interior paint by room and wall.
- `src/roof-joins.js` clips shared roof planes at the rake.
- `src/foundation.js` computes supports, footprint, porch returns and footing geometry.
- `src/interior-materials.js` generates tile and oak textures. `src/tile-editor.js` handles their tile controls.
- `src/scene-batching.js` combines meshes and lines while keeping the original geometry available for selection.
- `src/roof-framing.js` builds rafter tails and rake framing. Wall and room bounds are shared only within a single scene build.
- `src/wall-roof-cuts.js` calculates wall heights beneath joined roofs, swept returns and bump-outs for each level.
- `src/roof-edges.js` builds eave ends, gutters, downspouts and swept roof closures. Downspouts and porch siding share a roof surface sampler.
- `src/roof-surfaces.js` builds roof coverings and drywall liners. Main roofs and dormers share a per-build set of face planes and bounds for visible edges.
- `src/gable-geometry.js` builds gable ends, masonry courses, windows and vents using the wall opening index for each level.
- `src/dormer-geometry.js` builds dormer roofs, walls, windows and ceilings for the model and drag preview.
- `src/exterior-details.js` builds porches, columns, railings and chimneys. Shed porch side walls sample adjacent roof planes once per build.
- `src/fixture-geometry.js` builds bathroom fixtures and fireplaces using the current model and material settings.
- `src/stair-geometry.js` shares each stair layout across flights, landing rails, upper guards and floor and ceiling openings during a 3D build.
- `src/floor-geometry.js` builds upper floors, room slabs and porch decks, including garage thresholds and recessed entries.
- `src/room-finishes.js` builds ceilings, baseboards and crown, and records wall paint spans. It indexes openings by wall for each level.
- `src/opening-geometry.js` builds doors, garage doors, windows and shutters for walls, gables and dormers.
- `src/inspector-layout.js` arranges the properties panel and tracks the active tab. Field handlers stay with the editor.
- `vendor/`: three.js and the PDF/SVG helpers it loads
- `WORKLOG.md`: running notes on what changed and why
- `tests/`: browser checks driven by Playwright
  - `models/`: test houses (`hj2` is the Cambridge plan; `pool3`, `box3` and the `box*` files are smaller test models)
  - `materials.cjs` and `material-library.cjs`: exterior finishes, project copies, browser storage and simulated account requests
  - `materials-db.cjs`: isolated migration and access checks using PGlite and fictional accounts
  - `make_dbg.py`: builds `tests/out/dbg.html`, the app with hooks the checks use. Run it after every change to `index.html`.
  - `syntax.py` checks inline and local editor scripts together with `node --check`.
  - `roof-pulls.cjs` checks incremental wall moves and hip joins. Pass a local house file with a hip continuing a gable slope to test a wall move and undo on that project too.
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
