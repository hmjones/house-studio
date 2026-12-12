# House Studio build log (Dec 10)

All published to the House Studio artifact. Latest version: 1796912334-db30.

## 1. Stairs and railings (Structure > Stairs)
- Shapes: Straight, L (quarter turn), U (half turn); turn left or right; "Landing after N risers" stepper.
- Built: oak treads with nosing, painted risers, stringers both sides, drywall soffit, solid landings (room for a closet below).
- Railing per side: Auto / Open / Wall rail / None. Auto = wall-mounted rail where a wall runs alongside, open railing elsewhere.
- Balusters: Square, Turned, Iron, Half wall. Newels: Box, Turned. Treads: Oak, White oak, Walnut, Dark stain, Painted.
- Floor above: the opening follows the real stair footprint and gets a 36" guard on its open edges automatically.
- Plan: tread lines, landings, walking line with arrow, open railings shown as a double line, guard shown upstairs.

## 2. Column styles (porch panel "Column style", or per column)
- Square, Tapered (Craftsman), Round (Tuscan), Turned (Victorian), Chamfered, On a pier (masonry uses the foundation facing).

## 3. Cabinets (Interior > Cabinets, then select a run)
- Style for the whole house: Full overlay / Inset / Partial overlay; Shaker / Slab / Raised / Beadboard doors; Pulls / Knobs / Bars / None; Brass / Black / Nickel; Crown on uppers.
- Real door and drawer fronts with reveals, face frames for inset and partial overlay, shaker rails, glass doors, hardware.
- New finishes: Navy, Oak, Walnut. New tops: White quartz, Dark granite, Concrete.
- Library: each run shows its cabinets in order. Change any cabinet's type and width (standard widths 9" to 48"), reorder with arrows, remove, or Add from the list. "Back to automatic" returns to the auto layout.
- Base types: Door base, Drawer base, Sink base, Dishwasher, Trash pullout, Range, Refrigerator, Open shelves, Filler. Upper: Wall cabinet, Glass doors, Open shelves. Tall: Pantry, Wall oven, Refrigerator.

## 4. Interior trim (Interior > Trim, or select a room)
- Casing for every interior door and window: Flat, Craftsman, Colonial (backband), Victorian (plinth and corner blocks), None. Width 2 1/2" to 5 1/2".
- Baseboard: Flat, With a cap, Colonial, None; 3 1/2" to 9 1/4". Stops at door casings, cabinets, tubs, vanities and fireplaces.
- Crown: Crown, Craftsman stepped, Cove, None; 3 1/2" to 7 1/4".
- House defaults, and each room can override base and crown.

## 5. Room finishes (select a room > Finishes)
- Floor: Oak, White oak, Walnut, Gray wood, Light tile, Slate, Marble, Checkerboard, Carpet, Concrete. "Use this floor everywhere" button.
- Ceiling finish (flat ceilings): Drywall, Beadboard, Shiplap, Exposed beams, Coffered, Tray.
- The old "Ceiling" choice is now "Ceiling shape" (Flat or Vaulted).

## 6. Fireplace (Interior > Fireplace)
- Click a room near the wall it backs onto. Styles: Painted mantel, Brick, Stone to ceiling, Modern linear. Hearth included.

## 7. Basement (Structure > Foundation > Type: Basement)
- Depth 8'-6" / 9'-6" / 10'-6"; Unfinished or Finished (drywall inside the foundation walls, floor finish).
- LIMITATION: you can't yet draw walls and rooms in the basement as their own level. That needs a below-grade level type; next on the list.

## 8. Site (Site tab)
- Lot: drag it out. Panel: size, acres, street side, setbacks (front, sides, rear), terrain (high side and total fall), north.
- Setbacks show as a dashed buildable area; contours every foot of fall; STREET label; north arrow.
- Driveway: drag it out; Concrete, Asphalt, Gravel, Pavers.
- 3D: the ground slopes across the lot with a flat pad around the house; driveways follow the grade.

## 9. Sheets (Sheets > Title block)
- Logo upload, firm, website, address, phone, email, designed by (saved for every project), client and site address (this project), show or hide general notes, and edit the first note.

## 10. Menus
- "Layout" is now "Structure": Room, Wall, Split, Detect | Stairs, Column, Porch | Add level, Foundation.
- Interior: Cabinets, Bath, Furniture, Fireplace | Flooring, Ceiling, Trim.
- Removed dead "Divide" and "Railing" placeholders. Still marked Soon: Plan image, Skylight, Sun study.

## Judgment calls
- Handrails at 34" over the nosings, guards at 36", 2 balusters per tread.
- Default trim: Craftsman casing 3 1/2", capped base 5 1/4", no crown.
- Cabinet style settings apply house-wide, as finishes already did.
- Ceiling finishes only on flat ceilings; vaulted rooms keep the drywall liner under the roof.

## Not done / next
- Basement as a drawable level (walls, rooms, stair down).
- Stand-alone railing tool (lofts, balconies).
- Interior doors already had a full style library, so I left those alone and focused on casing.

## Gable vents (published 1796919297-8c28)
- Openings > Gable vent (after Window). Click an outside wall with a gable over it; the vent centers under the peak.
- Shapes: triangle (fills the gable top, width follows pitch), rectangle, round, octagon, arched, half-round.
- Inspector: shape, height or width/diameter, "Below the roof", off center, trim width (siding only), delete.
- Siding walls: trim ring with louvers. Brick/stone: masonry surround standing proud with louvers set back, cast stone sill (not on round/octagon).
- Siding and brick patterns stop at the vent's outline on plan-built and fill-built gables.
- Any size that won't fit is brought down to fit: under the rake, above the eave line, on the wall, and clear of windows and doors below. An offset that is too far slides back toward the peak first.
- Louvers read in elevations on every side of the house (fixed depth relief that the hidden-line pass was treating as one surface).

## Cutaway picking and mitred baseboard (published 1796948121-13ac)
- Cutaway: clicks and hover ignore anything above the cut height, so they reach what you can see (before, the roof took every click).
- Baseboard and crown now follow the joined wall faces at any angle and meet on a mitre at inside and outside corners. A wall end standing free in a room gets the base wrapped round its end. Cabinets and fireplaces still stop the base, doors still open it.

## Inset cabinets (published 1796948648-887e)
- Bug: inset fronts were placed behind a solid face-frame panel, so only the hardware showed.
- Now the face frame is built with an opening for each door and drawer, the fronts sit flush in them with a 1/16" reveal, and a dark box back shows in the reveal. Shaker panels are recessed 5/16" so the rails read.
- Known leftover: in Lines, a few inner shaker rail edges drop out at some angles (also on full overlay).

## Selection keeps the camera (published 1796948768-f433)
- Removed the auto zoom to the room when a cabinet or fixture is selected.

## Cabinets rebuilt as single units (published 1796951648-3468)
- Every cabinet is its own unit (M.cabs entries with u:2: t type, w, x,y back middle, ux,uy). Old runs and islands convert automatically when a project opens.
- Cabinet tool: the right panel shows a library (Base / Upper / Tall, cards with a front thumbnail) and a width. Hover a wall on the plan or in 3D: a ghost slides along the wall and stops at corners, doors, windows and neighbours; it lines up with cabinet edges above or below. Click to place.
- Corner types: lazy susan (36" L, pie-cut), blind corner (blind end into the corner), corner wall cabinet (24" L). They only go into an inside corner.
- Select a cabinet in 3D, plan or an elevation: its panel has kind, width, hinge, upper height, add one left/right, delete, plus the house style.
- 3D: a blue arrow along the cabinet. Drag to slide (snaps to stops, settles into a stop within 1' on release); click an arrow head to jump to the next stop that way. Plan drag and arrow keys work too.
- Free cabinets (away from walls) stand on their own, snap side by side or back to back. "Make an island" groups the touching ones; the island panel sets seating side (back, front, either end), overhang 12/15/18", support (legs square/turned, or end panels). Arrows move the whole island.
- Counters are traced as one outline over each set of touching base cabinets (1" past fronts, open ends and free backs), crowns likewise over uppers and talls. Ranges, talls and walls stop counters. Plinths are cabinet coloured with a shadowed recess, so free backs and ends run to the floor.

## Tool panels, cutaway sun, rotating cabinets (published 1796952693-4581)
- Picking any tool (other than Select and Pan) clears the selection, so the panel shows that tool's options.
- Cutaway: meshes reaching above the cut stop casting sun shadows (three.js clipping does not apply to the shadow pass), so rooms are sunlit.
- Plan: a selected base or tall cabinet, or an island, gets a round rotate handle off one corner, and hovering just outside any corner shows a rotate cursor. Drag round: 15° steps, Shift for 1°. A turned wall cabinet comes off the wall and stands free; turning it back to 0° puts it back.

## Every tool has a panel, 3D turning (published 1796953135-4a9e)
- Picking a tool always clears the selection and shows that tool's panel. New panels (TOPT, saved in localStorage hs-topt): Windows (8 presets with thumbnails, style, width, height, head, units across, shutters), Cased openings, Gable vents (shape), Columns (size, style), Chimneys (finish, size), Roofs (type, pitch), Stairs (shape, width). Short panels for room, porch, split, dormer, section, interior elevation, text, leader, cloud, lot, driveway. The panel eyebrow names the tool's menu.
- 3D: a selected base or tall cabinet (not in an island), or an island, shows a flat curved-arrow turn handle off a corner. Drag round: 15° steps, Shift for 1°.

## Gable wall above a window (published 1796953703-e5e4)
- Bug: on walls that rise to the roof (upper floor gable walls), the wall piece above a window whose head is past the plate was never built, leaving a slot to the roof. prism() now raises to the roof before its empty check, and the segment above a window always calls it.

## Dimension preview (published 1796956963-7eca)
- After the first pick, plan and elevation dimensions preview as a real horizontal or vertical dimension (whichever way the pointer has moved further), its line through the pointer, instead of a dashed diagonal. Second pick fixes the measured point, then the line slides to where it is clicked down. Shift on the plan still gives an aligned one.

## Wall tools work on elevations (published 1796957325-3797)
- Door, Window, Opening, Gable vent and Light no longer leave an elevation. Clicking a wall there places the item at that point along the wall, on whichever floor that wall is (switching the active level), using the tool panel settings. Cursor shows copy over a wall.

## Elevation placing preview, casement default (published 1796957535-066b)
- On an elevation, Window, Door, Opening and Light show a full-size blue outline where they will land (window sashes and units drawn), at their real sill and head, following the pointer along the wall.
- Default window is a 3x5 casement (head 7-6). Tool settings key is now hs-topt2, so earlier saved tool settings reset once.
- Fixed: windows placed on the plan were not taking the window panel style, units, sashes or shutters (plan used its own ghost); now they do.

## Dormer placement preview + chain dimensions
- Dormer tool: hovering a sloped roof face in 3D shows a translucent blue dormer (red if it won't fit). build3d wrapper -> build3dMain; dgPaint runs before merge3d so the ghost isn't merged away.
- Dimension tool (plan): after 2 points, further clicks on corners/openings/cross walls add references; click open space or Enter places a chain (dims share `ch`); dragging one moves the whole chain.
- Elevation dims: same chaining (notes share `ch`), chain drags together.
- Fix: a reference picked on a wall face locks the dimension direction square across that wall (dimWallDir); point-to-point picks lock to the dominant axis when it's more than 3:1. Cursor no longer flips a chain to the 0'-8" vertical.
- Fix 2: snapDim returns hd hint (opening points -> along their wall, wall faces -> across). Direction = hint vote (tie -> larger separation). A 3rd pick that only fits the other direction flips the dim and is added instead of placing it.

## Exact wall moves (Revit-style temporary dimensions)
- Selected wall in plan shows clear distance to nearest parallel wall each side (tdimFind/tdimSVG, pills class ks so they hold size). Click pill -> input (tdimEdit); absolute value or +/- relative; tdParse handles ft-in with fractions; fmtF shows 1/16".
- Wall drag step now zoom-aware: 1,2,3,6,12 inches (first step >= 9px).
- Arrow keys already nudged walls 1" (Shift 6").

## Associative plan dimensions
- snapDim points carry r: {w,e,t,off} corner/end, {w,s,off} face line, {o,k,off} opening. dimSync() in drawRaw re-resolves d.a/d.b from refs every draw; legacy dims infer ref once (snapDim tol .004), r=0 if none.
- Note: moving a perpendicular wall shifts openings on the joined wall slightly (moveSeg behavior), dims follow the model.

## Associative elevation dimensions
- elvDimSync() at top of mkRender: each dim note gets n.refs (inferred once): {lv, o|w|fl, ed:0 min/1 max/2 mid, d offset} via elvBoxes (openings pri 2, walls pri 1; outside elevations front/rear/left/right use exterior walls only; floor/plate lines for vertical dims). Resolves axis value each render.
- Not attached: dormers, roofs, chimneys, porches (those ends stay fixed).
- Elevation dims also follow dormers: elvDormBox(dm,rv,win) body (faces bbox) pri 1.5 and window pri 2.5; refs {dm,win,ed,d}.
- Elevation dims follow porches (deck box {lv,pr}; columns {lv,pr,fx,fy} re-found as nearest porchPosts to stored fraction), loose columns {ps}, chimneys {ch} box x±w/2,y±d/2 from lvZ(0) to chimTop.

## Round window
- style 'round': WPRE 'rd' (2'-6"), winThumb circle, tool + inspector style option (stays square, head kept), hides units/header/sill; winDesc 'Round'; elevGhostSVG circle.
- 3D: winParts(...,SH,FWD) round branch: rings via shp (ExtrudeGeometry in wall frame), glass disk, chord muntins (gx/gy default 2), casing ring (lap) or brick ring proud of veneer (masonry), interior trim ring; corners of the square hole filled with shp.face (wall finish material, both sides).
- Elevation: round windows don't cut the wall (RNDe) and are drawn FWD (pushed proud) so no square hole lines; hatch holes use circle poly (also hiO for gables; V2 now honors poly holes); wall outline draws circle instead of rect.
- Pre-existing: rectangular windows entirely in a gable show vertical lines below the sill in elevation (gable notch from plate up).
- Fixed: gable hole (hiO) bottom is max(H, sill), so a window wholly in the gable no longer leaves an empty notch from the plate up to its sill (stray vertical lines in elevation).

## Shed porch side infill reaches the house
- Infill triangle above side beams was blocked under the house eave overhang (lo raised to house roof) and sampling missed the face (runs start .25 in). Now two bands over the porch: beam -> house soffit (roof z - th - .1) and house roof -> porch roof; exact sample at the house face (sF = run.a - dh(pA)), roof evaluated .03 inside.
- Round windows edge-on: the "drawn proud of an uncut wall" elevation trick only applies when the elevation faces the wall (rndFacing via ELMD set in captureElev; sections never). Edge-on walls build the round window in its hole normally.

## Repo
- GitHub: hmjones/house-studio, cloned at /home/claude/hs-repo (main). After each publish: cp studio/index.html + WORKLOG.md into the repo, commit, push (git -c push.negotiate=true push).
- tests/make_dbg.py builds tests/out/dbg.html (vendor paths rewritten to ../../vendor/); tests use tests/hs.py for paths.

## Shed porch rake reaches the wall (porch on a tall wall)
- rakeUncovered: a rake counts as buried only under a roof within ~1.2' above it (roofOver now takes a top limit), not under an eave far overhead.
- roofBase: a shed joined on its high side to a roof whose plate is well above the shed's high edge (__low) no longer extends to the target or gets trimmed to it (roofFaces00 skips trimTo, and the big roof doesn't trimUnder it). It runs to the wall face.
- roofClipDs: which side of a wall a roof lies on uses its own footprint (B.F), not E (a join could carry E past the wall and the whole roof got clipped away; box3 porch roof vanished).

## Project menu under the project name
- Top bar: #pname input replaced by #pbtn (doc icon, name, chevron); the + (#newbtn) is gone. pmOpen() menu: New ▸ (blank, Cambridge sample), Open ▸ (recent + Import), Edit (Undo/Redo with shortcuts, disabled when empty), Rename… (in-place field via hidden #pname), Duplicate, Export ▸ (.json, .glb), Delete. Submenus fly out on hover. projectMenu() now just opens it.

## Plan tags
- Window/door tags sit 19px off the wall face (was 27). Tags now draw after all dimensions with a clear halo (rect 31x24 / circle r14 in paper color) so dimension and extension lines break around them.

## Pier columns
- 'pier' style: pier = post + 2.5" each side, shifted inward so it is flush with the porch edge(s) (never overhangs); foundation finish with world UVs (boxUV) for pier and a matching cap course; straight column (no taper) centered on the pier, capital block under the beam.
- 'turned' removed from COL_STY; colStyleOf maps any saved 'turned' to 'square'.

## Warm light theme
- :root light grays converted to warm neutrals (same lightness, slight red/yellow tint); ground #f5f4f1, panel #fff, line #e6e3de, soft #ecebe7, hov #e9e7e3. Accent blue, chip, dark theme untouched.
- Light-only raised actives: browser current item, pressed tools, segmented buttons -> white + hairline + soft shadow (no blue bar). Browser on ground color.
- Account button moved from the top-right avatar to the foot of the project browser (pbUser, sticky); menu: dark/light mode, keyboard shortcuts, account settings and sign out (disabled placeholders).

## Roof edges against walls + Pick walls (version 1797014674-fc9f)
- Each roof edge can be "Against wall": no slope, overhang or trim on that side; the roof dies into the wall. Edges panel (Front/Back/Left/Right) in the roof inspector: eave / hip / gable / against wall, or open / high side on sheds.
- New roofs detect a taller parallel wall at an edge on their own (the wall must rise past the roof's peak, so knee walls don't count). Existing roofs are checked once (roofWallMigrate, r.wck).
- Roof clipping fixed for a roof ending exactly at a wall face; side walls near a wall-side edge stop under the roof.
- Roof tool "Draw by: Picking walls": click walls to toggle, Make roof / Enter. Roof covers their outside faces, r.on records the walls, sheds climb toward the open side.

## Dark mode matches the light look (version 1797015603-01c6)
- Active tools, ribbon buttons, level tags, segmented buttons and chips in dark mode are a raised lighter grey (#383a40, soft ring and shadow) with white text instead of blue.
- Project browser in dark mode sits on the ground color; the current view is a raised card with no blue bar or icon.

## Docked cut-height bar (version 1797015955-1546)
- The 3D cutaway meter is now a 76px column docked against the properties panel (solid #f1f0ec light, #24262a dark, line on the left), not an overlay. The 3D canvas shrinks to make room (#view.cutx; renderer now sizes to the canvas).
- Recessed groove, foot ticks and labels left of it, level marks (L1, L2) right of it, "Cut" caption on top.
- Handle is a horizontal pill (44x14) a shade lighter than the bar, with a soft shadow, top highlight and grip lines; value readout still floats to its left.

## Slimmer cut bar (version 1797016339-0d76)
- Bar 52px wide; flat 30x9 pill handle (a shade lighter than the bar, hairline ring, small shadow), thin 2px track, smaller ticks and labels.
- Floating height tooltip removed; the bar's header shows the height and level (e.g. 13'-0" / L2 +3'), with a short rule before the meter starts.
- The Color / Lines / Cutaway buttons move left of the bar while it is open (body.cutx .mh).

## Cut bar breathing room (version 1797016577-4932)
- Bar 64px with 8px side padding on the header; scale re-centered so foot labels and level marks clear both edges.
- Header drops the redundant offset on the ground floor (shows "L1", not "L1 +8'-3"").

## Wall dormer window band fix (version 1797017233-9e99)
- Inside, a strip of the upper wall's drywall ran across wall dormer windows just above the plate (visible in Lines mode). Cause: the "wall rises on above a window" prism over a dws hole was zero height, but eave walls raise prism tops by 4' and the clip ran the inside face up to the sloped ceiling. Now skipped across a wall dormer's window, since the dormer face takes over there.
- Also guarded the dormer face's below-sill and above-head pieces against inverted (negative height) boxes when the window drops below the plate.

## ArchRender sign-in (version pending)
- On *.archrender.ai the studio loads supabase-js (vendor/supabase.js, 2.120.0) with ArchRender's public URL and anon key, reads the shared session, and sends signed-out visitors to /auth?redirect=/studio/. Elsewhere (prototype preview) it runs as before.
- Account card shows the signed-in name and email; menu adds Back to ArchRender, Credits and usage (/usage), and Sign out.
- .vercelignore keeps tests/, test models and the worklog out of the deployment.
- arch-render PR #55 (branch house-studio-mount): /studio rewrite to the House Studio deployment + post-sign-in redirect.
- Admin only until launch: on archrender.ai, after the session check the studio looks up user_roles for role 'admin' (same query as the app's useAdminRole); anyone else is sent back to /.
- Sign-in gate also runs on ArchRender's Vercel preview hosts (arch-render-*.vercel.app) so PRs can be tested.
- arch-render PR #55 merged (squash c5932bd): app.archrender.ai/studio/ proxies to house-studio-rosy.vercel.app; admin only. Tested on the PR preview with Google sign-in.

## Cloud save to the ArchRender account (branch cloud-save)
- Signed in on archrender.ai, houses save to Supabase table studio_houses ~2 s after the last edit; the browser copy stays as a backup. Status next to the name: Saving… / Saved / Saved on this computer · will sync (retries with backoff).
- Each save names the revision it started from; if another tab or device saved in between, a prompt offers keep this screen's version or load the other.
- Snapshot to studio_house_versions on the first save after opening and every 15 min (the database keeps the newest 30 automatic ones; named versions kept).
- Project menu: Open lists the account's houses; New, Duplicate, Import create account houses; Delete moves to Trash (deleted_at). Opening a house does not write unless something changed.
- Boot: reopens the last house from the account; keeps local edits the account has not seen; an empty account gets what is on screen as its first house.
- Migration in arch-render branch studio-houses (supabase/migrations/20261211220000_studio_houses.sql), tested with PGlite: owner + admin RLS, rev conflict check, version pruning.
- Outside archrender.ai (the prototype) everything stays in the browser as before.

## Credits and usage popup
- Account menu "Credits and usage" opens a modal in the studio's style instead of leaving for /usage: total credits with a bar, monthly and rollover (with expiry), plan with Active pill and renewal date, storage with a bar. Same rules as the app's Usage page (rollover counted until it expires, plan allowances, pay-as-you-go from payment_log).
- Paid plans: Manage subscription opens the Stripe portal (manage-subscription function, returns to the studio). Free: Get more credits goes to /usage. Esc, Done or clicking outside closes it. Light and dark checked.
- Favicon: the studio had no icon link, so browsers fell back to app.archrender.ai/favicon.ico (Lovable's leftover). Now links /favicon.png, ArchRender's icon.
- Upgrade: on free and pay-as-you-go accounts the Credits popup's Upgrade button widens the same popup into a pricing view (back link to Credits and usage). Monthly/Yearly toggle with Save 20%, Basic/Pro/Studio cards (Pro marked Most popular, strikethrough list price on monthly, yearly shows monthly equivalent + billed yearly), checkout through ArchRender's create-checkout function. Outside US/CA/AU/FR (country ArchRender cached this session) it shows the one-time credit packs instead, like the app. Same plans and prices as src/data/subscriptionPlans.ts and internationalCreditPackages.ts (keep in sync).
- Stripe returns to the app (/ or /usage) after checkout, since create-checkout builds those URLs itself.

## Recessed entries (doors)
- A door on an outside wall has Entry: In the wall / Recessed. Recessed sets o.rec={d,head}: Set back (default 2'-0", from the wall's outside face to the door, min wall + 3", max 8') and Opening head (Square, Round arch, Shallow arch = segmental rise .18W, Pointed arch = two arcs R .7W).
- The opening is the door plus a 4" reveal each side and above (REC_M); arches spring 4" over the door head and drop if they would pass 4" under the wall top. recGeo/archPts work it all out from the door, so it moves and resizes with it.
- Plan: the recess cuts into the room behind (chosen option 2). recessPieces() adds a back wall either side of the door, two side walls and a hole through the outside wall to the plan's wall pieces (same path as dormer pieces: joined outlines, layers in fine detail). Openings draw the recess floor, the head dashed on the outside face, and the door at the back wall. The click area covers the whole recess. Room areas subtract the recess (recArea, axis-aligned walls).
- 3D: the wall is cut to the opening (proxy op type 'rhole'); doorParts builds the door in a back wall; side walls, fill over the recess, the arch spandrel through the wall and recess depth (with the wall's finish on its outside face), and a stone floor. The opening is outlined on the outside face; siding/brick courses stop at the arch.
- Elevations follow from 3D (front elevation without recesses is pixel-identical to before).
- Opening width and Opening height fields for recessed entries (o.rec.ow, o.rec.oh): width from the door's width to 6' more; height is the top of the head, 3'-0" up to 4" under the wall top. Arches keep their shape and spring from height minus rise. Defaults stay door + 4" reveal.
- Fix: in the wall builder's opening loop `xs` is the list of split points, not the outside side; the recess used it for its door and finish face, making NaN meshes. A NaN mesh hits every ray, so clicking anywhere on that side of the house in 3D picked the door. Now uses XS=extSide(w,n).
- Cleaner opening: the wall is cut full height over the opening and the head (arch or flat head up to the plate, through the wall and back over the recess) is one piece tagged as the wall, so siding/brick runs round the arch in elevations and no rectangle or seam shows. Above the plate the wall still rises to the roof.
- Inside the recess the side walls and back wall carry the wall's finish (siding, brick) in 3D.

## Selected upper wall flickering over the floor band (3D lines mode)
- An upper floor's outside wall hangs down over the floor framing to the plate below (WB0), and the wall under it also filled up to the next floor (the fill stopped at upZ where a wall stands above). Both covered 9'-10' in one plane, so the selected wall's blue fought the wall below in a jagged band. The fill now stops at the plate where the wall above hangs down (upTop). Also, an eave wall with the next floor's wall standing on it no longer rises past its plate there (upOn in prism).
- Checked: no coplanar overlap left between the two walls (ray test), selection clean in lines mode; hj2 front elevation pixel-identical, Pool House front differs only by a pixel line at the plate.
