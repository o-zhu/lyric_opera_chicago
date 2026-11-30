# Lyric Opera · Inside the House

An interactive, photo- and drawing-informed reconstruction of Chicago's Lyric Opera House auditorium. Explore the room in free flight, follow an architectural tour, choose a numbered seat, or compare main-floor Row F seats 103–104.

**Current release: 5.1.0.** The detailed version 5 architecture, furnishings and corrected balcony aisles are retained. The version 6 repair pass addresses browser startup and adds explicit loading failure/retry behavior, browser import-graph validation and portable development commands. See the [startup repair record](docs/validation-v6/README.md) and [documentation index](docs/index.md).

## Run locally

Use Node.js 20 or newer; the automated checks run on Node.js 22.

```bash
git clone https://github.com/o-zhu/lyric_opera_chicago.git
cd lyric_opera_chicago
npm ci
npm start
```

Open **http://127.0.0.1:4173** in a browser with WebGL 2 and hardware acceleration. There is no build step: `dist/` contains the authored application and is also the deployment directory. Serve it over HTTP rather than opening `index.html` with a `file:` URL. Three.js r170, its required addons, reference images and material maps are bundled locally; the runtime does not need a CDN.

Use `npm start -- --port 8080` for another port, or `npm start -- --host 0.0.0.0` to make the local preview reachable from another device on the same network. The development server disables HTTP caching so that reloads use current files. A managed Sites preview can instead use `sites-preview start <checkout>`.

## Development commands

| Command | What it does |
| --- | --- |
| `npm start` | Serve the existing `dist/` application with no bundling or compilation. |
| `npm run check` | Check JavaScript syntax, JSON syntax and the browser's local module/import-map graph. |
| `npm test` | Run startup, module-resolution, navigation, transition, balcony-proximity, aisle/rail and chair regressions. |

Run `npm run check` and `npm test` before publishing a change. The GitHub workflow runs the same commands after `npm ci`. These checks need no browser, graphics driver, Blender or optional canvas package. Browser import resolution is checked separately from Node module resolution because Node can resolve an installed package that the browser cannot load.

For geometry export and offline Cycles rendering, see the [optional offline QA workflow](tools/offline-qa/README.md). Generated exports and full render workspaces are ignored by Git; compact historical evidence remains in `docs/`.

## Repository layout

| Path | Purpose |
| --- | --- |
| `dist/` | Authored browser modules, HTML and CSS; deploy this directory as a static site. |
| `dist/assets/` | Seating data, research ledger, reference material and local surface maps. |
| `dist/vendor/` | Pinned Three.js r170 runtime and required addons, with the MIT license. |
| `tools/` | Local server, source checks and portable regression runner. |
| `tools/tests/` | Targeted regression fixtures for loading, movement and modeled geometry. |
| `tools/offline-qa/` | Optional actual-scene export and Blender inspection scripts. |
| `docs/` | Architecture decisions and versioned validation evidence; start at [the index](docs/index.md). |
| `.github/workflows/check.yml` | Source and regression checks on pushes and pull requests. |

`dist/` is intentionally committed source, not disposable build output. Keep its relative module and asset paths intact when deploying. The root `package.json` pins the matching Node-side Three.js dependency for regression checks and offline export.

## Experience

- Orbit, pan, zoom, or free flight with WASD/arrows and Q/E elevation. Shift accelerates.
- Eight main viewpoints, including a box seat and an ornament close-up, plus a nine-stop architectural tour.
- Current chart-derived seat numbers on the Main Floor, First Balcony/Dress Circle, and Upper Balcony; clickable 3D seats and plan map.
- Empty fixed-seat pans rest raised; selecting a chair lowers its pan and leaving restores it. Box chairs use a separate freestanding design.
- F103/F104 highlights and individual seated views. Positive model x is house right. Seat 104 adjoins Aisle 2.
- Adjustable lighting, brightness, curtain opening, stage scale figures, lens, movement speed, quality, and architectural cutaway.
- Cinema view hides the interface (C / Escape or the frame button). Balanced, Cinematic, and Lightweight quality levels. Phones and coarse-pointer tablets start in Lightweight mode; the quality selector remains available.
- Responsive controls, independent multi-finger direction-pad holds, interruption/release recovery, reduced-motion transitions, keyboard focus states, native accessible dialogs.
- Free flight is bounded by the modeled outer shell. Nearby balcony decks dissolve locally during a crossing; ordinary seated views remain opaque. Orbit and cutaway still allow an architectural exterior study.
- The map shows the camera's vertical X/Z projection, with the same scale and origin across all four seat layers and all flight heights.
- Local architectural drawing and photo-reference gallery with attribution, source links, current chart, and documented/inferred distinctions.

## Model and limits

The model is constructed geometry, not photogrammetry or a laser scan. The inner proscenium is calibrated to the published 50 × 30 ft (15.24 × 9.144 m) dimensions. Room extents, the eight ascending ceiling bays, tier elevations, fan-shaped plan, and rakes are scaled estimates from public as-built sections and a reflected ceiling plan, cross-checked against independent photographs. Ornament depths, lighting, and eye positions remain interpretations. The decorative portal is taller and deeper than the technical opening. Stage scenery/curtains and scale figures are illustrative, not the Nutcracker production. No guaranteed sightlines, obstruction conclusions, legroom, or accessibility advice should be inferred.

The current PDF supplies 2,988 numbered positions in this extraction (Main Floor 1,435, First Balcony 828, Upper Balcony 725); box furniture is modeled generically and unnumbered. This is not an asserted venue capacity. Wheelchair/companion furniture is not individually distinguished. Legacy seat-view photos are used only for architectural reference because Lyric states that they show the old seating plan.

## Source files

- `dist/startup.js`: dependency-free application entry, loading progress, failure reporting and retry.
- `dist/architecture.js`: shared drawing-derived room dimensions, stepped ceiling, fan-shaped plan, portal and tier anchors.
- `dist/balconies.js`: chart recalibration, curved balcony fronts, continuous soffits and 31 box compartments.
- `dist/aisles.js`: spatially continuous aisle paths, rotated-chair clearance, rail segments and intermediate stair treads.
- `dist/batching.js`: static-mesh batching with preserved groups, normals, UVs and raycasting.
- `dist/theatre.js`: envelope, chart-driven flooring, scene assembly and curtain animation.
- `dist/seats.js`: sculpted instanced chairs, wood shells, upholstery piping, aisle standards and seat-picking correspondence.
- `dist/chairs.js`: photo-informed fixed-chair and movable-box-chair shapes, raised/occupied pan poses and detailed aisle-standard parts.
- `dist/stage-details.js`: gathered house curtain and silk fringe, painted stage, masking, pit furniture and curved rear-wall joinery.
- `dist/proscenium.js`: complete deep splayed stage surround, framed cheeks, sloping soffit, plinths and instanced leaf chains.
- `dist/materials.js`: local PBR texture loading, cloth sheen, wood varnish and material calibration.
- `dist/lighting.js`: area/point/stage lighting and two cached directional shadow maps.
- `dist/rendering.js`: local cubemap capture, PMREM reflections, contact AO, restrained bloom, AgX tone mapping and FXAA.
- `dist/soft-shadows.js`: bounded directional blocker search and contact-dependent shadow filtering for the pinned Three.js version.
- `dist/proximity.js`: exact local balcony-surface distance queries, geometry masks and matched color/normal-pass dissolve.
- `dist/navigation.js`: shared outer-shell movement bounds and fixed plan projection.
- `dist/touch-input.js`: pointer-owned holds and native-touch release/cancel fallbacks.
- `dist/assets/pbr/sources.json`: texture provenance and CC0 attribution.
- `dist/decor.js`: efficient gilded beams, coffers, wall panels, curtains, medallions, and ornament.
- `dist/ornament.js`: folded rays, bevelled octagonal frames, openwork central fixtures, carved leafwork and ceiling ornament primitives.
- `dist/wall-details.js`: shared carved doorway crowns, leaf borders, sconces, green veined insets and exit plaques.
- `dist/main.js`: rendering, controls, movement, tour, picking, map, settings, responsive behavior.
- `dist/assets/seating-data.json`: chart coordinates, current numbered positions, extraction methods and limits.
- `dist/assets/architecture-notes.json`: research ledger, sources and photograph credits.

## Furnishings, walls and continuous aisles · version 5

The full-resolution renovated-house photograph guides a broader reconstruction of chairs, aisle ends, wall panels, doors, balcony fronts and light fixtures. Fixed chairs now have raised gravity-return pans, separately sculpted copper upholstery and walnut shells, fine piping, grounded splayed steel feet and more detailed illuminated gilded aisle standards. Movable box chairs have their own furniture geometry. Selecting a fixed chair lowers its pan; leaving restores the empty pose. Seat anchors and labels remain unchanged, while widths adapt within tight chart-derived row blocks to avoid overlapping adjacent chairs. These widths are a visualization adjustment, not measured chair dimensions.

Both balconies now connect gaps by spatial corridor continuity. Rails stop at broad landings, use straight non-overshooting segments and clear conservative rotated chair envelopes. The regression fixture reproduces 62 chair-crossing links in the old ordinal-gap algorithm; the new paths have zero crossings, with at least 19.6 cm physical rail clearance. Intermediate stair treads and mounted posts follow the same checked corridors. These are reasonable reconstructed handrail placements, not a surveyed rail plan.

Gallery fronts now have scalloped palmettes, curled leaf wings, fine reeding, dark upholstered caps, painted rose/brown soffits and larger glass diffusers in stepped housings. The side walls have veined green insets, layered leaf borders and paneled dado. Broken-pediment doors are correctly centred beneath the curtain bays and have fluted finials, grilles, joinery and leaf-and-bowl sconces. The architectural proscenium has refined plinths, crest relief and visible footlight housings.

A close photograph of the regular house drape replaces the invented top swags with straight crimson gathers and a broad golden silk fringe. Dark painted stage boards, black operational masking, a layered pit rail, detailed music desks and musician chairs complete the neutral stage setup. The pit and stage slab no longer overlap. Rear curtains follow their curved walls instead of clipping into the wall. Painted concrete beneath the fixed seating is distinct from the red carpet aisles.

See `docs/architecture-v5/` for sources and inferred details, and `docs/validation-v5/` for the actual-scene verification. The earlier touch, map, bounded-flight, soft-shadow and local balcony-dissolve features remain in place. Extra detail is shared and instanced; these geometry counts do not establish mobile GPU performance.

## Ornament, light and movement · version 4

The user-supplied close-ups revealed details missing from the previous model. The wall panels now have a layered octagonal frame, dense folded outer rays, fine inner ray fans, beaded borders, carved laurel clasps and a narrow openwork central ornament. The ceiling now combines star-centred grilles, curved leaf-covered straps, small mouldings, raised rosettes and an original painted leaf pattern. The room's drawing-derived dimensions remain unchanged. See `docs/architecture-v4/ornament.md` for the evidence and inferred detail.

Directional shadows now use a bounded blocker search and depth-aware filter: contact shadows stay tight, while shadows cast farther from a surface become softer. Receiver-slope correction and smaller depth offsets reduce stair-stepping and detached edges. Shadow maps remain cached; merely moving the camera or passing through a balcony does not rerender them.

Movement controls suppress iOS selection and callouts and track each held pointer independently. Release, cancellation, lost capture, native touch-end, page hiding and focus loss all clear the appropriate holds. The new Box seat preset uses a generated front-rank chair near the centre; the Details preset approaches a wall emblem. The plan dot is always the camera's X/Z position, independent of altitude and seat-layer selection.

Balcony crossings use exact nearby floor/soffit triangles to trigger a camera-local coverage dissolve. This keeps depth ordering stable without turning entire galleries transparent. Floors and nearby furniture clear together; normal and color passes share the same mask, and ray picking respects the cleared region. All modeled box and balcony seated viewpoints remain opaque.

The final scene contains approximately 2.85 million visible triangles in 190 mesh objects, with shared geometry and material batches. This is a geometric complexity count, not a device frame-rate claim. All assets remain local; the painted ceiling tile is generated deterministically at runtime. Current verification evidence and limitations are in `docs/validation-v4/`.

## Architectural rebuild · version 3

The public Deep Design Studio gallery, SOM architectural section and 1930 Architectural Forum plates revealed major errors in the previous generic shell. Version 3 reconstructs eight ceiling elevations (approximately 18–27 m), a room widening from approximately 22–32 m, a roughly 7 m proscenium splay, repositioned balconies with deeply swept ends and continuous undersides, and two box ranks. Source pixels, confidence, drawing/photo distinctions and implementation dimensions are retained in `docs/architecture-v3/`. These are modeling estimates, not licensed survey/BIM data.

Static architecture is batched to keep 183 total mesh objects despite the more detailed geometry. Free movement, tour, current chart labels, F103/F104 shortcuts and curtain controls remain available.

## Rendering foundation · version 2

The rebuilt chairs have copper upholstery, curved walnut shells, low-profile arms, black standards, fine piping and exposed aisle-end gilt panels. Actual CC0 walnut and velour texture scans provide directional grain and cloth pile; deterministic material maps provide restrained gilding, plaster, curtain and carpet microstructure. There are 18 local 1K source maps, with shared texture data and selective physical materials.

The lighting uses four broad area sources, modest ceiling/under-balcony fills, stage spots and two shadow-casting directional sources. Shadow maps are cached until geometry, visibility or quality changes. Ambient illumination is kept low enough for relief to read. A one-time cubemap captures the modeled room and is prefiltered for material reflections. This is a single reflection-probe approximation; the browser does not perform path tracing or full global-illumination baking.

The linear HDR pipeline is RenderPass → GTAO → Bloom → OutputPass/AgX → FXAA. Contact AO uses a restrained 0.55 m radius, 12 samples at reduced resolution in Balanced, and 24 samples at full resolution in Cinematic. Shadow maps use 2048 px in Balanced, 4096 px in Cinematic, and 1024 px in Lightweight. Lightweight omits AO and bloom. All addons match Three.js r170; no newer undocumented API is used.

Research informing these decisions includes the [Three.js shadow guidance](https://threejs.org/manual/pages/shadows.html), [physical-material documentation](https://threejs.org/docs/pages/MeshPhysicalMaterial.html), and [Bruno Simon's explanation of baked interior lighting](https://threejs-journey.com/lessons/baking-and-exporting-the-scene). The current implementation uses realtime shading, cached shadows and captured reflections; full baked GI remains a separate production technique.

## Primary references

- [Deep Design Studio public as-built gallery](https://www.deep3ds.com/portfolio/lyric-opera-house-in-chicago/)
- [SOM Civic Opera House renovation and section](https://www.som.com/projects/civic-opera-house-renovation/)
- [Architectural Forum, April 1930](https://www.usmodernist.org/AF/AF-1930-04-1.pdf)

- [Official current chart](https://lyricoperamedia.s3.amazonaws.com/_pdf/seatingchart/LyricOperaSeatingChart.pdf)
- [Official seating page and legacy-photo caveat](https://www.lyricopera.org/shows/seating-chart/)
- [Lyric technical event brochure](https://lyricoperamedia.s3.amazonaws.com/_pdf/LyricOperaHouse/LyricOperaHouse_EventBrochure.pdf)
- [Lyric architectural history and palette](https://www.lyricopera.org/about/history/lyric-opera-house-history/)
- [Official house-right aisle confirmation](https://www.lyricopera.org/SoundShirt)
- [Joffrey auditorium photo](https://joffrey.org/performances-and-tickets/26-27-season/)
- [Chicago Architecture Center: Eric Allix Rogers photograph](https://openhousechicago.org/sites/site/lyric-opera-of-chicago/)
- [Schuler Shook renovated seating](https://schulershook.com/projects/lyric-opera-seating-renovation)
- [Lyric’s seat, floor and original aisle-panel renovation account](https://www.lyricopera.org/lyric-lately/your-seat-awaits/)
- [Bruce Duffie / regular house-curtain photograph and interview](https://www.bruceduffie.com/samaritani.html)

Surface scans: [Walnut Veneer](https://polyhaven.com/a/walnut_veneer) by Jenelle van Heerden and [Velour Velvet](https://polyhaven.com/a/velour_velvet) by colormass / Rico Cilliers, published under [Poly Haven CC0](https://polyhaven.com/license).

Photographs, drawings and the seating chart remain attributed to their respective publishers/photographers. Their inclusion as reference material does not place them under the texture or software licenses. See [third-party notices](THIRD_PARTY_NOTICES.md) for the separate scopes and credits; the complete Three.js MIT license is retained in `dist/vendor/THREE-LICENSE.txt`.

## Verification

The current startup repair and reproducible commands are recorded in [version 6 validation](docs/validation-v6/README.md). The reports below are historical snapshots of the corresponding geometry versions; their mesh counts, source hashes and temporary workspace paths are evidence of those runs, not fresh measurements of every later revision. Passing Node checks does not certify device-specific GPU performance or physical iPhone/iPad behavior.

Version 5 passes the production-data rail/aisle and chair-geometry regressions. Tests reproduce the original rail defect, check every new segment and tread against rotated chair envelopes, verify chair/aisle-standard footprints, ensure floor contact, and exercise pan selection/restoration and seat picking correspondence. The complete scene export validates actual geometry and material textures, and all generated box/balcony seated eye positions retain full opacity. Focused offline renders inspect the upper aisle, seating, lower wall, gallery soffit, curtain and orchestra pit. This is structural/material validation, not WebGL frame-rate or Apple/WebKit certification; the existing browser graphics limitation remains.

Version 4 passes the targeted movement/input, proximity, shadow-math and source/asset checks. The actual scene exports with finite geometry, valid indices and zero reported failures. Ten representative expanded Three.js shader pairs pass standalone Khronos GLSL compilation and linking, including instanced physical materials and the matched GTAO dissolve. Geometry/material views are inspected separately with Cycles. These checks do not establish Apple/WebKit behavior, GPU frame rate or rendered WebGL parity: the managed preview browser has its graphics driver disabled, and no physical iPhone/iPad was available for verification. The validation notes keep those distinctions explicit.

Version 3 passes the source/import/asset checks and actual scene-export geometry checks. Independently checked balcony treads have no inverted triangles or vertices outside the house; seat anchors clear their own soffits and the tier above. Final application-geometry renders and source hashes are retained in `docs/validation-v3/`. The browser graphics limitation described below remains.


Version 2 passed JavaScript syntax, local import resolution, control-ID checks, actual scene construction, all 18 texture decodes, and finite position/normal/UV/index validation. The final scene has 2,988 chart-numbered seats and approximately 1.55 million visible triangles. Seated F104, stage-to-audience, chair-detail and overview geometry/material views were inspected with Cycles. The offline renderer uses translated lights and its own light transport, so it is geometry/material evidence, not a browser screenshot. The cloud preview browser reports WebGL disabled at the graphics-driver level, so accelerated rendering and end-to-end 3D interaction in that browser cannot be verified. Geometry is additionally inspected with offline renders of the same scene; those renders do not certify WebGL visual parity. Use a modern browser with WebGL 2 and hardware acceleration enabled for the interactive experience.

Offline QA scripts and usage notes are retained in `tools/offline-qa/`; compact validation records and explicitly labeled offline renders are retained in `docs/validation-v2/`. These are development evidence and are not served as the interactive experience.
