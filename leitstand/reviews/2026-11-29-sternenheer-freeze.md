# sternenheer frozen (2026-11-29)

The breaking pass planned in `reviews/2026-11-29-sternenheer-freeze-plan.md`, with S1 to S12 as answered (Q-59), done
in a work tree of its own on the branch `work/sh-freeze`, in five commits. Nothing pushed, `main` untouched. S below is
the session's scratchpad, `/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad`.

**Marks.** [measured] a number of this run, under the GPU lock, RX 7900 XT; [tested] pinned by a test that passes;
[seen] looked at as a picture.

**Commits**, in order:

1. `d7e867f` nachtgestirn: `behind`, what lies behind the Moon, hidden by the disc's coverage (ng-021, smallest form).
2. `bb11aee` sternenheer: the pass, everything of the freeze but S1's removals.
3. `bb93c8b` the site follows.
4. `5ba8716` sternenheer: the old catalogs' loaders and options leave the public surface (S1), with the site's part.
5. this report, the tasks and `status.json`.

## 1. The surface, before and after

From the declarations of `dist`, by `tests/surface.spec.ts`' reader:

| entry | before | after | removed | added |
|---|---|---|---|---|
| `.` | 88 names (64 values, 24 types) | 73 (43 values, 30 types) | 46 | 31 |
| `./wgsl` | 3 snippets (`hz`, `air`, `seeing`) | 1 (`hz`) | 2 | 0 |

Removed from `.`: `BRIGHT_STARS`, `COMPACT_BLOCK_WORDS`, `COMPACT_STAR_WORDS`, `CatalogVariant`, `DEEP_STEPS`,
`DeepStars`, `EncodeOptions`, `FaintStar`, `HIPPARCOS`, `MILKY_WAY_BAND`, `PackedStars`, `STAR_FIELDS`,
`SUN_ILLUMINANCE`, `SUN_MAGNITUDE`, `SpreadLevel`, `StarCatalog`, `StarDepth`, `StarImage`, `StarsDepth`,
`StarsInspection`, `TYCHO`, `catalogFromBuffer`, `catalogFromStars`, `cellDirection`, `constellationMask`,
`deepStarBlocks`, `deepStarsFromBuffer`, `depthDrawn`, `isCompact`, `limitingMagnitude`, `loadCatalog`,
`loadDeepStars`, `loadFaintStars`, `matchConstellations`, `packStars`, `packedStarAt`, `packedStarColors`,
`packedStarsFromBuffer`, `parseYale`, `spreadGrid`, `spreadLevelWidth`, `spreadLevels`, `spreadWeights`, `starAt`,
`starsPassOptions`, `typicalColorIndex`.

Added to `.`: the `hz` source as dunstkreis exports it (`Camera`, `Lights`, `SkyView`, `Vec3`, `CAMERA_OFFSETS`,
`CAMERA_SIZE`, `LIGHTS_OFFSETS`, `LIGHTS_SIZE`, `cameraData`, `cameraRay`, `lightsData`, `lightsFromData`,
`projectDirection`, `skyCamera`), dunstkreis' type `Seeing`, helldunkel's `DisplayFormat` and `DisplayOptions`,
`QualityLevel`, `STARS_QUALITY`, `StarsQuality`, `StarPoint`, `ConstellationStyle`, `StarsEncodeOptions`,
`StarsReport`, `StarsTexture`, `MilkyWayOptions`, `MILKY_WAY_CELLS`, `cutoffMagnitude`, `sternenheerRequirements`,
`StarsRequirementOptions`, `DeviceRequirements`.

Inside the names that stayed, what broke:

- `createStarsPass(device, options?)`: every option optional. `output: "display" | "scene"`, `format` by output, one
  `display` group of helldunkel's type for `toneMap`, `headroom`, `dither`, `nightVision` and the start value of
  `whiteBalance`; `camera?: GPUBuffer`; `stars` for `catalog`, `faintStars`, `deepStars`, `depth`; `quality`;
  `threshold` an option; `background` and `debug` gone.
- `StarsParams`: `camera` for `inverseViewProjection`, `projectionDistance`, `ev100`; `timeS`; `seeing` a `Seeing`;
  `drawStars`, `drawMilkyWay` for the multipliers; `constellations: ConstellationStyle | false`; `pixelRatio`;
  `points`; `occluder`, `faintStars`, `deepStars`, `threshold`, `maxRadius` gone; `magnitudeLimit` Infinity by default.
- `StarsPass`: `update(params, encoder?): boolean`; `encode(encoder, target, { background, timestampWrites })` with
  a texture or a view as target; `setStars(stars)` for `setCatalog`; `report()` for `depth()`; `destroy()` idempotent,
  later calls throw; `readStars`, `inspect`, `timings` gone from it.
- `ConstellationLines` holds places, not catalog rows; `loadConstellations(from)` takes bytes too.
- `createMilkyWay(device, image, { luminance, stops, cells })`; `MILKY_WAY_MAPS` keyed "2k", "4k", "8k".
- `starTierFor(view, { margin, quality })`; `StarView.starCompensation` for `starLight`.
- `starsFromList` and Yale's catalog are complete to half a magnitude past their faintest star, so the pass' fade
  no longer takes the last star away.

The lock: `tests/surface.ts` lists every name, `tests/surface.d.ts.txt` the declarations of `.` without comments,
compared on every test run (`UPDATE_SURFACE=1` takes a change over) [tested].

Behind the surface: `src/internal.ts`, everything of the package, built into `dist-internal` for the tests and
imported by path by the site's figures that look inside a frame (`createStarsPassWith(device, options, { debug, tiers,
set, format })`, the old loaders, `starSet`, `matchConstellations`, the spread's functions). It is no entry of the
package.

## 2. Each choice as built

- **S1, one `stars` option.** Built, in its own commit, 5ba8716. Not as the plan had it in one respect: the old
  loaders (`loadCatalog`, `loadFaintStars`, `loadDeepStars`, their URLs and layouts) are gone from the public surface,
  and still exist behind `src/internal.ts`. The site's figures that tell the Yale, Hipparcos and Tycho-2 story, the
  published site's fallback and the 21 reference pictures read them there (`site/src/components/sternenheer/today.ts`,
  `createTodayPass`). So S1 no longer waits for the tiers to be published: after it the published site draws what it
  drew. What remains for the day the tiers are published is sh-083 alone: `STAR_TIERS` on in
  `site/src/components/sternenheer/tiers.ts` and the `unpublished-stars` plugin out of `site/astro.config.mjs`.
  Deleting the old loaders, `brightstars*.bin.gz` and the three old scripts comes with the chapter's rework and the
  calibration's move onto the tiers (sh-086), since `scripts/milkyway.mjs` and `cells.mjs` read `brightstars.csv` and
  `hipparcos.csv`. `brightstars.*` left `package.json`'s `files` (Q-11).
- **S2, internals.** Built, section 1. `pass.report().counts` holds `cutoffMagnitude`, `drawnMagnitude`, `stars`,
  `milkyWay`.
- **S3, the camera.** Built. Every shader reads rays, size and exposure from `HzCamera`: the pass' own, in its ring,
  or the frame's shared buffer. The GPU computes the limiting magnitude from the camera's exposure
  (`shMagnitudeLimit`, a limit at exposure 1 from the CPU plus 2.5 log10 of the exposure), and with it the fade, the
  deep stars' limit and the Milky Way's factors per cell; the cut-off, knee and spread read the exposure directly. The
  CPU picks only the blocks of deep stars, a magnitude deeper than the hint with a shared buffer [tested: the exposure
  rewritten on the GPU alone takes a star out, `contract.spec.ts`]. **Deviation:** `displayEV100` stays, for a frame
  kept in cd/m² whose camera's exposure is 1 (FRAME R12's precise mode), which is how the site's renderer and the
  references run. Without it such a frame cannot tell the stars the exposure they are shown at.
- **S4, `occluder` gone.** Built. nachtgestirn's `behind` input takes the stars' layer; the site's renderer draws the
  stars alone and hands the Moon pass the sky as `background` and the stars as `behind`.
- **S5, output and display.** Built as dunstkreis has it. Alpha 1 in both outputs [tested]. Scene output in
  rgba16float holds a pixel to 65504, color kept. A `background` is the frame's layer at the camera's exposure, in
  both outputs: a caller that finished stars over a sky in cd/m² now gives the sky's camera the frame's exposure (the
  passes figure and the grading figure do).
- **S6, a star under night vision.** Built in display output: `shStarSeen` in the bin pass judges each star by the
  luminance of its light over an eye point spread of one arcminute, by helldunkel's `hdNightVisionBalanced`, before
  the knee; the compose pass judges the rest by pixel, balance and night vision in one step (sh-066). The eye's width
  is fixed, not the image's: with the core's width on the screen the result changed with the target's size. Cost: not
  measurable in the bin pass (one call a star). Scene output is plain light.
- **S7.** `drawStars`, `drawMilkyWay`; the compensations in stops.
- **S8.** As listed. `pixelRatio` scales the lines' width and gap; `psfPixels` stays in device pixels.
- **S9.** `loadStars` returns data; said in its JSDoc and the README. `API.md` B1 is not reworded here.
- **S10 and sh-084, quality.** `quality` on the pass sets the tiles' capacity, the threshold and whether the spread
  grid exists; `STARS_QUALITY[level].deepestTier` is what `starTierFor(view, { quality })` stops at: low 1, medium 2,
  high 3, ultra 4. The pass never fetches. **Not built:** "low" drawing tier 1's faint stars by sums instead of tiles;
  it has no spread grid and the tiers' cap. The default is "medium", so by default a frame stops at tier 2; the site
  asks for "high", today's picture.
- **S11.** `./wgsl` holds `hz`.
- **S12.** Nothing to build.
- **Points (sh-012), built.** `points: { direction, illuminance, color }[]`, 64 at most, drawn by the stars' bin pass
  after the catalog's stars: lifted, dimmed and reddened by the air, core, knee and spread as a star, no twinkling
  [tested]. Not built: discs (a planet's diameter in a telescope view), and points in a pass without stars throw.
- **Lines by place.** `data/constellations.csv` holds d3-celestial's own coordinates (its
  `constellations.lines.json`, 743 lines), `constellations.bin` a tagged file of them; the pass matches each end to
  the nearest star within an arcminute among those within a magnitude of the brightest there. Checked against the old
  rows: all 1,486 ends find the same Yale star, and tier 1 finds all [tested].
- **The ring (E5).** 64 slots of 3,328 bytes for a frame's camera, params, line style, deep cone and points, written
  when the parameters, the stars, the target's size or the background's presence changed; the deep block lists in a
  ring of their own. Two encodes with different cameras before one submit give two right pictures [tested].
- **Requirements.** `sternenheerRequirements`; the tests' device is made without asking for a limit and has WebGPU's
  defaults, 8 storage buffers a stage [tested]. The most a stage binds is 7.

From the state of the art check (`reviews/2026-11-29-sternenheer-sota.md`):

- (a) `limitingMagnitude` is `cutoffMagnitude`, and the report's field too, documented as the drawing's cut-off with
  no sky floor under it.
- (b) `MAGNITUDE_ZERO_ILLUMINANCE` is the one exported zero point; `SUN_ILLUMINANCE` and `SUN_MAGNITUDE` are private
  to `light.ts`. **Not unified:** `SH_MAGNITUDE_ZERO_LUX` in `params.wgsl` is 2.5775e-6, the TypeScript value
  2.577567e-6, 2.6e-5 apart. Making them one moves every reference's light past its tolerance of 1e-9, so it goes
  with the next remake; the three scripts were not touched.
- (c) `MILKY_WAY_BAND` is internal; `MILKY_WAY_LUMINANCE`'s doc names no source. The cells come in as bytes
  (`createMilkyWay(..., { cells })`), fetched from `MILKY_WAY_CELLS`, the one place that says where (Q-75).
- (d) `dither` is on by default for an 8-bit target, the family's rule, as dunstkreis; no reference draws with it, and
  the site's figures name it. `psfPixels` stays 0.7: any other value moves every reference. Question 2 below.

## 3. Measured

**Tests** [tested], with the GPU, under the lock: sternenheer 88 tests, 84 passed, 4 skipped as before (three need
NASA's EXR files, one makes the references); nachtgestirn 31. `pnpm typecheck`, `pnpm lint` (23 warnings, the known
CSS ones), `pnpm build` with the site's production build: clean.

**The stars pass**, 2560x1440, rgba32float, the 4K map, the air, GPU ms between two empty passes, medians of 64 frames,
second round; CPU ms for `update` and `encode` with the camera turning (`tests/bench.mjs`, S/`sh-freeze/bench-*.txt`):

| stars | fov | EV100 | GPU before | GPU after | CPU before | CPU after |
|---|---|---|---|---|---|---|
| tier 1 | 85° | -6.5 | 0.254 | 0.254 | 0.200 | 0.221 |
| tier 1 | 85° | -2.5 | 0.251 | 0.248 | 0.197 | 0.221 |
| tier 1 | 30° | -6.5 | 0.286 | 0.285 | 0.190 | 0.217 |
| tier 1 | 30° | -2.5 | 0.279 | 0.277 | 0.192 | 0.215 |
| tier 1 | 10° | -6.5 | 0.280 | 0.278 | 0.199 | 0.214 |
| tier 1 | 10° | -2.5 | 0.278 | 0.275 | 0.201 | 0.211 |
| tiers 1 to 3 | 85° | -6.5 | 0.734 | 0.736 | 0.251 | 0.257 |
| tiers 1 to 3 | 85° | -2.5 | 0.514 | 0.515 | 0.266 | 0.261 |
| tiers 1 to 3 | 30° | -6.5 | 0.519 | 0.526 | 0.245 | 0.253 |
| tiers 1 to 3 | 30° | -2.5 | 0.443 | 0.447 | 0.249 | 0.250 |
| tiers 1 to 3 | 10° | -6.5 | 0.357 | 0.358 | 0.237 | 0.246 |
| tiers 1 to 3 | 10° | -2.5 | 0.339 | 0.340 | 0.245 | 0.248 |

The GPU is the same to the percent. The CPU's 0.02 ms more with tier 1 is the slot of 3.3 KB written per changed frame
for 0.4 KB before; under the 15 % that count.

**The quality levels**, the same frame at EV100 -6.5, each with the tiers it stops at: low 0.164 ms at 85° and 0.190
at 30°; medium 0.427 and 0.370; high 0.736 and 0.525; ultra 1.006 and 0.653. The CPU 0.13 ms at low, 0.25 to 0.27
above.

**The bundle:** `dist/index.js` 194 kB before, 225 kB after, unminified with the shaders: the `hz` helpers, the
points, the requirements and dunstkreis' seeing packer came, the old layouts' loaders are still inside for the
internal entry.

**Not measured:** co-041's gap between 0.11 and 0.33 ms; the raster bench and the hero bench were not rerun, their
scripts were moved to the new API and not run.

## 4. The references

All 21 hold their light: the linear pictures' totals move by 1.2e-10 at most against a tolerance of 1e-9, as a repeat
does [tested]. Two things were needed for that and are kept: `shProject`, the pass' own forward projection, not
`hzCameraProject`, and the pixel's ray written field by field, not `hzCameraRay(shCamera, ...)`: with the struct passed
by value the Milky Way's total moved by 2 to 5e-7, through the mip level, which hangs on the difference of two rays.

**The display pictures of 18 move, 01 to 18**, wanted: the three looks with night vision. Pairs, old beside new, in
`site/public/leitstand/Q-84/<name>.jpg` [seen]:

- 01 to 07 and 11 to 18 (`figure`, `manual`): the white balance on the Moon's white beside night vision is gone, as
  the site has had it since sh-066 (sh-082 asked for this with the freeze), and each star is judged by its own light.
  Less blue all over; Betelgeuse orange again.
- 08 to 10 (`hero`): the stars' cores alone, some 90,000 pixels of two million; bright stars keep their color.
- 19 to 21 (`camera`): equal, 1 step of 65,535 at most.

Until they are remade, `tests/reference.ts`' `DISPLAY_MOVED` lets those looks' display pictures differ and still
compares their light; remove it with the remake. Not remade here.

**On the site** [seen, measured]: sh Fig. 1 at a moonless night and with the full Moon in view is equal to the last
bit before and after, at every commit (S/`sh-freeze/before`, `after`, `after2`). The stars chapter's first forty
screens are equal; from "A frame, pass by pass" on the text moved the layout. The hero differs by its clouds, which
drift with the clock. No page has a console error (sternenheer, dunstkreis, nachtgestirn, gewoelk, helldunkel, moep).

## 5. Deviations and what was left

1. `displayEV100` kept (S3), for the precise mode.
2. The old loaders behind the internal entry, not deleted (S1); `brightstars.csv` and `hipparcos.csv` stay in the
   repository as the calibration's inputs (sh-050, sh-051 remain open in that part).
3. `hzCameraProject` and `hzCameraRay` not taken, for the references; to switch with the next remake, together with
   the zero point (b) and the stable sine of dunstkreis' report.
4. "low" without the tile and sum split of the design's 2.7.
5. `memoryBytes` and a full `report()` are not built (fam-018), as in dunstkreis; `update` takes no
   `timestampWrites`, it records nothing.
6. `update` returns false always: the stars keep no table.
7. `tests/variants.spec.ts`, the full against the compact layout of the old files, is deleted; the layouts are still
   drawn by the references and the deep tests.
8. The largest star image is 256 pixels in radius, fixed; `starpatch.ts` asked for more on targets past 512 pixels.
9. The chapter: its six code examples and the frame's passage follow the API. Its prose still tells the catalogs'
   story with `loadFaintStars` and `loadDeepStars`, says of night vision that it runs over the composed picture, and
   names `debug` and `inspect` as the pass'; the data section lists the old scripts. For the chapter's review.
10. `site/src/components/dunstkreis/grading.ts` was touched, 20 lines, though the brief keeps that folder out: it
    makes a stars pass. It will conflict with the branch that removes the day's ramp.
11. JSDoc: every export of `stars.ts`, `quality.ts`, `requirements.ts`, `tiers.ts` and `light.ts` has it; the color
    functions were not gone through again (sh-049 left open). No CHANGELOG.

Additive, after the freeze, as planned: the depth input, `shStarsAt`, the Milky Way in the sky's pass, per-star eye in
the composing pass, label anchors, streaming, a worker.

## 6. The freeze checklist of `API.md`

1. `.` and `./wgsl` only, no `wgsl` namespace on `.`: yes.
2. `./wgsl` binding-free, no foreign chunks: yes, `hz` alone.
3. No packer, size, layout or sub-pass exported: yes.
4. Strict typecheck of `dist` [tested]; a size budget: none set.
5. Names and `.d.ts` snapshotted: yes.
6. Names per B1 to B3, B4, B5: yes; `loadStars` the stated exception to B1.
7. Degrees, suffixed lengths, ENU true directions, `Rgb`: yes; no `observerHeightM`, the pass has no height.
8. Every option and param optional, defaults documented: yes.
9. One default per value, nothing silently ignored: yes; a line whose star the catalog lacks is left out, documented.
10. Async creation, `update(params, encoder?): boolean`, `encode` with `timestampWrites`: yes.
11. Two encodes before one submit: tested.
12. `destroy()` idempotent: tested. `memoryBytes`: no.
13. Errors prefixed, no console output: yes.
14. `sternenheerRequirements`, default limits: tested.
15. `quality` a level: yes, measured; dials as an object: no, the three raw options stand for them.
16. Rebuild keys with tolerances: not applicable, no tables; optional resources only when on: yes.
17. JSDoc on every export and field: nearly, see 11 above.
18. README in G2's order, Install, Quick start: yes.
19. Sources in code and README: Moffat, Ballesteros, Jensen, the catalogs. CHANGELOG: no.
20. `FRAME.md`: R1 to R5, R7, R11 for the stars: yes; R6, the depth input, is additive.

## 7. Questions

For the caller:

1. S1 as built keeps the old loaders internal. Land 5ba8716 with the rest, or hold it: both work. Recommended: land.
2. `DISPLAY_MOVED` in the reference test goes once the 18 display pictures are remade. Recommended: remake them
   together with the switch to `hzCameraProject` and the single zero point, one move of the references instead of three.
3. `grading.ts` against the ramp's branch: take this branch's 20 lines by hand there.

For the owner (Q-84):

1. The eye at night on the stars: are the 18 pictures right, bright stars keeping their color and the figure's look
   without the Moon's white balance? Pairs: `site/public/leitstand/Q-84/01-figure-default120.jpg` to
   `18-manual-zenith100-yale.jpg`.
2. The core's width: `psfPixels` 0.7 lets a star's peak pixel swing between 1.0 and 0.6 with its place within the
   pixel. 1.0 steadies it and softens every star. Pairs: `site/public/leitstand/Q-84/psf-04.jpg`, `psf-10.jpg`.
   Recommended: stay at 0.7 until seen in motion; either way it moves all 21 references.
3. The default quality is "medium", which stops at tier 2, V 9.5; the site asks for "high". Is "medium" the right
   default for someone who installs the package, or should the default be today's picture?
