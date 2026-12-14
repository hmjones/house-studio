# House Studio production roadmap

Track implementation separately from the full drawing-set rehearsal. Keep customer drawings, sample models derived from them and output PDFs private.

## 1. Levels, foundations and site — regression scenario passed

- [x] Edit plate height, finished ceiling and floor assembly depth independently. Carry fractional heights through stacked floors, stair rise and elevation labels. Exercise undo, redo and JSON round-trip in tests/levels.cjs.
- [x] Preview and create an editable lower level, exclude bays, migrate references and control adjacent plan underlays. Set individual slab drops and thicknesses.
- [x] Add walkout presets and four editable corner grades. Project grade into elevations and the 3D terrain. Test visibility and picking on all four sides.
- [x] Coordinate garage thresholds, door-linked driveway landings and side retaining walls. Support extra grade points with sloped or stepped approaches.
- [x] Add rectangular floor openings, framing notes and span symbols. Cut the floor and ceiling below. Verify a clear opening and solid adjacent floor with 3D rays.
- [x] Exercise two garage conditions, move a lower door, save locally, open another house and reopen. Check the floor plan, section cut, driveway heights and visible front and rear geometry in tests/levels.cjs.

The site model interpolates perimeter grades over the building bounds. Retaining walls can follow garage landings or a stepped perimeter grade. At a step, choose Follow grade and edit the wall length, thickness and height above grade. The wall starts at the outermost parallel facade, or the bounding edge when no parallel wall crosses the station. Review oblique walls and setbacks individually.

## 2. Roof and envelope — regression scenario passed

- [x] Add a room-level slope-to-flat ceiling, preview section, automatic plan breaks and a modeled flat lid. Split knee walls at dormer openings.
- [x] Move a dormer across the ceiling break and change porch pitch. Inspect plan and roof output, all exterior captures, section and mark. Verify the old location returns to the slope and the new location reaches the flat lid.
- [x] Add editable limestone surrounds and returns to recessed entries. Use the existing Porch tool for the landing. Check wall dormer eave runs at both locations, coincident edges and custom wall heights in tests/envelope.cjs.

Roof warnings are geometric review prompts. Near-corner valley gaps use a tolerance and wall heights are sampled. Check the actual intersections and finishes visually in the 15-sheet rehearsal.

## 3. Views, annotations and details — regression scenario passed

- [x] Drag a plan callout, edit the crop, move the bubble, and optionally follow an enclosed door. Show drawing and sheet numbers from live placements. Move the viewport to a different sheet and test renumbering, undo and local reopening in tests/drawings.cjs.
- [x] Open saved drawings from the Project Browser. Support independent scales, halftone linework, layer controls, section depth and local markup. Duplicate with or without local markup.
- [x] Add blank details and drafting on live views. Exercise line, arc, offset, trim, hatch, mask, editable templates and a nonoverlapping mixed-scale sheet with a section, entry and detail. Templates are browser-local.
- [x] Add cabinet corner references, inches-only measurements, fractional rounding, draggable plan witnesses and baseline offsets.
- [x] Tag a wall finish or other layer, with an optional local override. Test live changes and isolate reusable templates from project wall IDs.
- [x] Export the mixed-scale sheet with MIXED_PDF set in tests/drawings.cjs. On the 34 × 22 inch PDF, a 9 ft section height measured 2.25 inches, the 3 ft opening measured 1.502 inches, and the 6 ft detail measured 6 inches at 288 dpi.

## 4. Schedules and interiors — regression scenario passed

- [x] Assign stable project marks to openings and wall lights. Keep grouped quantities, add individual rows and make tags follow model IDs. Allow selection, column changes, sort, level grouping, manual row splits and CSV export.
- [x] Generate door, window, room finish and light schedules from the same rows for both sheet workflows. Test a larger new window, resized existing window, changed floor, editable finish and fixture information, grouped continuation, selection and reopening in tests/schedules.cjs. Inspect the optional SCHEDULE_PDF export.
- [x] Assign area categories independently of room names, aggregate wraparound porches, show unrounded values and flag discrepancies between rounded rows and the total. Test a two-level discrepancy, exclusion, rename, undo and both live plan tables. Existing projects initially retain the earlier garage and porch classifications. The table defaults to wall centers with an inside-face option.
- [x] Add integrated refrigerator fronts, pantry drawers, appliance garages, countertop splashes and local casing profiles. Respect casing width when fitting cabinets.
- [x] Restore grouped room elevations from the Project Browser. Generate editable width, opening, overall and height strings. Drag an upper string, change an offset, widen a base cabinet, undo, redo, save and reopen in tests/interiors.cjs. Export and inspect six half-inch views together using INTERIOR_PDF.

Automatic dimensions are enabled on new room elevations. Existing views can opt in. The strings measure wall-facing cabinets and openings. Use manual annotations for freestanding islands, custom components and oblique conditions. Check label spacing at the final sheet scale.

## 5. Lighting and publishing — regression scenario passed

- [x] Add a lighting plan per level, halftone background, dedicated dimensions, ceiling beam outlines, mounting notes, fixture marks and independent symbols. Place pendants over an island and preview a grid centered within beam bays. Add ceiling fixtures, recessed lights and sconces to 3D and the fixture schedule.
- [x] Exercise E1 and E2 through the canvas and sheet controls in tests/lighting.cjs. Move one pendant, undo, redo, reopen, change the wall and confirm the architectural dimensions remain unchanged. Inspect the two-page LIGHTING_PDF export.

- [x] Save browser-local office templates, edit the notes column, choose a project cover image, record revision information and renumber a selected set. Scope cover contents and references to the published sheets. Review missing placements, title changes, empty views and clipping before printing.
- [x] Export a 15-page calibration set with tests/publishing.cjs using PUBLISH_PDF. Run tests/publishing_pdf.py with the exported path. The index matched the 15 title blocks and the 20-foot test line measured 5.000 inches on a 34 × 22 inch sheet.

The grid uses the selected rectangular ceiling field, split at floor and stair openings. The user can adjust individual lights after placement. Check sloped ceilings, fixture clearances, host changes and note positions during the full rehearsal. Publishing warnings use browser text bounds and known view links. Review the final PDF for overlap and custom titles.

## 6. Private drawing-set verification

- [x] Author an independent three-level project from a blank model in an isolated browser. Save, reopen and export a 15-sheet set. Change the lower plate height, move a dormer and renumber a section sheet. Undo and redo each change. Repeat the save, reopen and export sequence.
- [x] Check both sets against the title index, paper dimensions and the model's room, opening and lighting records. Compare changes across plans, elevations, sections, referenced drawings and lighting. Confirm that the typical details and interior drawing areas remain unchanged.
- [x] Import the revised project file in a fresh profile. Check the office copy, site data, model records and sheet references again after saving and reopening. Keep the review files outside version control.

The rehearsal exercises the model and drawing workflows through browser automation. It does not certify structural sizing or code compliance. Review project-specific dimensions, clearances, grades and construction notes before issuing drawings.

### Rehearsal findings

- A3 and A4 — Select a floor opening to show a linked overhead outline on the plan below. Independently choose whether to deduct the opening from floor area. Existing openings keep the original display and totals. Check the changed width, deduction, visibility and reopening in tests/levels.cjs.
- A4 — Recalculate newly generated knee walls with dormer and roof changes. Merge collinear pieces before filtering short fragments so a moved dormer retains its opening width. Preserve manually placed and legacy walls. Verify both ends of the opening after reopening the project.

- A5 — Remove driveway and retaining wall meshes from roof plans so their outside edges cannot become stray lines. Retain those objects in plans, elevations, sections and 3D.
- A1 through E2 — Let projects keep their own office details, logo and notes. The default follows the device. Confirm that importing a project copy into a fresh profile preserves its title blocks and leaves the receiving office settings unchanged. Recheck all 15 titles, the calibration span and all four published schedules after reopening.

- A13 — Set Depth past wall on one interior elevation to show a window through a cased opening. Verify the selected elevation alone changes depth, the opening dimensions remain on the original wall and the depth survives reopening.
- A3 — Include the countertop seating overhang when finding clear space for a kitchen label. Verify the exported label clears the counter.

- A7 — The side stair was above the sloping grade. Add a level approach with a retaining wall linked to the step. Test dimensions, undo, redo, plan output and mesh creation. Verify the private elevation and both saved revisions.

- A2–A4 — Position printed room labels in available space away from fixtures, cabinets, door swings, opening marks, ceiling breaks and section lines. Verify that a tag returns to center when the obstruction is removed. Very tight rooms still require a visual check.

- A3 and A12 — Add optional bold plan cuts and larger schedules to project print settings and office templates. Preserve existing print defaults. Reflow tables in order into columns when that allows larger text. Verified non-overlap, template restore and exported schedules with four tables. Tested 4:12, 6:12 and 15:12 together on A5.

- A4, A6, A9 — Rendering a different floor could substitute its walls for the walls supporting a raised gable. This incorrectly suppressed upper windows and interrupted the siding. Fixed the level lookup and added a regression in tests/envelope.cjs that checks the bearing height and window from both floors.
- A1 — Publishing directly from plan could give the hidden camera a zero aspect ratio and produce a white cover. Ignore zero-sized resize events, frame the full model at the cover aspect ratio and restore the renderer after capture. Check nonblank image pixels in tests/publishing.cjs.
- A10 — Enlargements triggered false warnings for source labels entirely beyond the crop. Check source text crossing a crop edge and all local annotations. Verify both cases in tests/publishing.cjs.
- A5 — Roof plans omitted building section references. Project section lines into the roof view and carry sheet numbers through renumbering. Test opening a section from its roof marker and hiding markers on a derived view.
- First private draft saved, reopened and exported. All 15 page sizes and title blocks matched the index.
- A13 — A lower wall was filling to the main roof through the middle of a kitchen. The refrigerator and both pantry units were hidden. Limit automatic lower wall fill to roofs on that level unless explicitly extended. Check wall height and cabinet visibility in tests/levels.cjs.
- A2 and A4 — Link the outline of excluded main-floor slabs to the lower plan. Allow hiding each outline from the room inspector. Keep room tags clear of floor openings and stairs.
- E2 — Follow the local slope below a flat ceiling cap. Test the mounting height and orientation of recessed trim on a pitched plane and preserve explicit height overrides.
- A8 — Allow gable vents when the roof footprint ends at the wall centerline. Check visibility in elevation and reject eave walls.
- A2 and A3 — Place outside dimension strings beyond the garage landings and porch treads. Include both projections in the printed plan bounds.
- A13 — Clip interior elevations at the finished floor. Keep the lower story out of the dimension margin. Check the bottom of rendered lines on all six walls.
- Both private review sets passed preflight after save and reopen. Verified all four schedules by object ID and compared the printed entries against the model. A11 and A13 drawing areas matched pixel for pixel across revisions.
