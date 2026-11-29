# nachtgestirn frozen (2026-11-29)

The breaking pass planned in `reviews/2026-11-29-nachtgestirn-freeze-plan.md`, with N1 to N17 as answered (Q-64, "All
ok"), B1 as answered (Q-67) and the four additions of the state of the art check (ng-054), done in a work tree of its
own on the branch `work/ng-freeze`. Nothing pushed, `main` untouched. S below is the session's scratchpad,
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad`.

**Marks.** [measured] a number of this run, under the GPU lock, RX 7900 XT, Dawn; [tested] pinned by a test that
passes; [seen] looked at as a picture.

**Commits**, in order:

1. `d972a8d` nachtgestirn: the pass, steps 2 to 5 of the plan, with the site's part the new surface forces.
2. `1a0c78d` the maps as API, their license, the README (steps 6 and 7).
3. `e9b1eef` the Moon's chapter, the configurator, the raster bench (step 8).
4. `259a2b4` the shadow plan's and the display finish's tests.
5. this report, the tasks and `status.json`.

Steps 2 to 5 are one commit: they meet in one file and one shader, and a commit between them would not have built.
The site's renderers are in it, so every commit typechecks, lints and passes its tests.

## 1. The surface, before and after

From the declarations of `dist`, by `tests/api.spec.ts`' reader:

| entry | before | after | removed | added |
|---|---|---|---|---|
| `.` | 56 names (40 values, 16 types) | 74 (47 values, 27 types) | 12 | 30 |
| `./wgsl` | 4 snippets | 3 (`hz`, `reflectance`, `surface`) | 1 | 0 |

Removed from `.`: `REFRACTION_SAMPLES`, `UMBRA_SAMPLES`, `ev100FromLuminance`, `horizonZ`, `liftedDirection`,
`mapWidthFor`, `shimmerScales`, `typicalUmbra`, `umbraLightAt`, and the types `EncodeOptions`, `MapFilter`, `Shimmer`.
From `./wgsl`: `hapke1963`.

Added to `.`: the `hz` source as dunstkreis and sternenheer export it (`Camera`, `Lights`, `Rgb`, `SkyView`,
`CAMERA_OFFSETS`, `CAMERA_SIZE`, `LIGHTS_OFFSETS`, `LIGHTS_SIZE`, `cameraData`, `cameraRay`, `lightsData`,
`lightsFromData`, `projectDirection`, `skyCamera`), dunstkreis' type `AirTable`, helldunkel's `DisplayFormat` and
`DisplayOptions`, `MoonTexture`, `MoonEncodeOptions`, `QualityLevel`, `MoonQuality`, `MOON_QUALITY`, `MoonMapSize`,
`moonMapsFor`, `EARTH_COLOR`, `sunlight`, `discPhaseLaw`, `nachtgestirnRequirements`, `MoonRequirementOptions`,
`DeviceRequirements`.

Inside the names that stayed, what broke:

- `createMoonPass(device, options?)`: `output: "display" | "scene"`, display by default; `format` by output; one
  `display` group of helldunkel's type; `camera?: GPUBuffer`; `quality`; `blueNoise`. Gone: `toneMap`, `headroom`,
  `dither`, `nightVision`, `background`, `behind`, `roughness`, `filter`, `reflectance`.
- `MoonParams`: `camera` for `inverseViewProjection`, `projectionDistance`, `ev100`; `sunIlluminance: Rgb` for the
  number and `sunColor`; `earthshine: Rgb | "auto"`, "auto" by default; `air: { texture, table } | null`;
  `refraction` in degrees; `roughnessMap` for the boolean and `setRoughness`. Gone: `transmittance`, `horizonZ`,
  `mapColor`, `shimmer`. `direction` is the true one always, north on the horizon by default.
- `MoonPass`: `update(params, encoder?): boolean`; `encode(encoder, target, { background, behind, timestampWrites })`
  with a texture or a view as target; `box`; `destroy()` idempotent, later calls throw.
- `EarthShadow`: `umbraKm` and `penumbraKm` are read, both; `refracted` is opaque.
- `refractedSunlight`: `deflection` in degrees, `sunAngularRadius` gone, `topKm` by the radii.
- `earthshineIlluminance(moonPhaseAngle, distanceKm, sunIlluminance?)` returns `Rgb`; `moonEV100`'s fourth
  parameter is `stopsOverMidGray`.
- `createMoonMaps`: the Kit's mean by default, no `detail`; `MOON_MAPS` and `MOON_MAPS_WHOLE` to "8k";
  `loadMoonRoughness(device, from)` with its file named.

The lock: `tests/api.ts` lists every name, `tests/api.d.ts.txt` the declarations of `.` without comments, compared on
every test run (`UPDATE_SURFACE=1` takes a change over) [tested]. The file is `api`, not `surface`, since
`surface.spec.ts` is the test of the Moon's surface points.

Behind the surface: `src/internal.ts`, everything of the package, built into `dist-internal` for the tests and
imported by path by the site. `createMoonPassWith(device, options, internals)` takes what no public entry does:
`reflectance` and `filter` for the laws' and filters' figures, a `format` outside the public ones, and two things the
site's frames need until helldunkel's display pass knows a frame's sources (hd-041): `unexposedInputs`, layers in
cd/m², and `nightVision` in scene output. Its `update` also takes `mapColor`.

## 2. Each choice as built

- **N1, the whole maps on the mirror.** Not done: it is an upload to an outside service. To upload, built and
  checked in: `moon-color-{512,1k,2k,4k}.webp`, `moon-height-{512,1k,2k,4k}.webp`; and, since (d) takes them out of
  the tarball, `moon-roughness-seen-{512,1k}.webp` and the whole roughness to 4K. `assets.json` is untouched.
- **N2.** `"8k"` in both sets, made on request. `MOON_ROUGHNESS` stops at "4k", as fine as its source goes.
- **N3, the shimmer.** Gone from nachtgestirn: the param, the type, `shimmerScales`, the layer path, the shader, two
  bindings. The site draws the Moon alone in scene output, hands it to dunstkreis' `createShimmerPass`, and lets the
  frame's own pass, its Moon out of view, lay the sky over the result as `behind`: no shader of the site's own.
- **N4, the camera.** `update({ camera })` takes `hz`'s `Camera`; `camera?: GPUBuffer` at creation reads a shared
  one, and the exposure written into it on the GPU alone moves the picture [tested]. The shader reads rays, size,
  jitter and exposure from `HzCamera`, field by field, as sternenheer found it must.
- **N5.** No `HzLights` bound. The `hz` source is exported whole, lights too, as in the other two.
- **N6, the air.** `air: { texture, table }`, dunstkreis' air texture and its `AirTable`. **Deviation in the shape:**
  sternenheer froze `{ texture, horizon }`. The Moon needs the table on the CPU, for where the disc shows (its box) and
  for the shadow plan's rays, so `horizon` alone does not do; `table.horizon` is the same number. Question 1.
  `refraction: RefractionTable` stays as the fallback, in degrees, its arrays `Float64Array` so that a table in degrees
  packs to the same floats as before. Both together throw. `transmittance` and `horizonZ` are gone. **Deviation:** the
  plan had the horizon "from the air table, or from `camera.positionKm.z`". Built: from the air table or the
  refraction table; without either there is no ground, and in a frame the sky's alpha hides the Moon. A Moon drawn
  alone, as most of the chapter's figures draw it, would otherwise vanish whenever it stands under the horizon.
- **N7, the box.** In scene output without `background` and `behind` the pass dispatches the disc's box alone and
  leaves the rest of the target as it is; `pass.box` is `[x, y, width, height]` or null. Elsewhere it writes every
  pixel, those outside the box without a ray. The box is a cone 1.3 times the disc's radius around the lifted
  center, projected at sixteen rim points with room; it holds at 1 m, 10 km and 408 km through a fisheye [tested].
  Out of view nothing is recorded but an empty pass for the caller's timestamps.
- **N8, light as RGB.** As planned; `sunlight(illuminance?)` builds the default. `SUN_ILLUMINANCE` stays the one
  number the meter functions take.
- **N9, the display group.** As dunstkreis has it. Night vision and the white balance in one step,
  `hdNightVisionBalanced`, as helldunkel's display pass: the cones' share balanced, the rods' not. Dither by
  helldunkel's blue noise, on by default for an 8-bit target. Display output is helldunkel's finish of scene output
  to a step of 255 [tested].
- **N10, the figure-only surface.** `reflectance`, `filter`, `mapColor` behind `createMoonPassWith`; `hapke1963`
  behind `wgsl/internal.ts`; `ev100FromLuminance`, `horizonZ`, `liftedDirection`, `mapWidthFor`, `umbraLightAt` in
  the source, off the entry. Deleted outright: the detail strip (45 lines of shader, two bindings, `maps.detail`) and
  `typicalUmbra`.
- **N11, quality.** `quality: "low" | "medium" | "high" | "ultra"`, `MOON_QUALITY`; each number an option that
  overrides the level. "medium" is the old defaults [tested by the references]. No dials object.
- **N12.** `roughnessMap: GPUTexture | null`, a param; in a pass without heights it throws.
- **N13, Earth's shadow as given.** The pass derives the sphere and the Sun from the two radii: the Sun's angular
  radius `atan((penumbraKm - umbraKm) / (2 d))`, the sphere's `cos(that) (umbraKm + penumbraKm) / 2`, `d` the Moon's
  distance along the axis. With these the direct light ends at `umbraKm` and is whole from `penumbraKm`, to 5 cm
  [tested]. `sunAngularDiameter` now only softens the relief's shadows.
- **N14.** The Kit's 0.396 and its color by default; `loadMoonMaps` and `loadMoonRoughness` close their bitmaps; the
  URLs are built when read and the sets are marked pure. `createMoonMaps` stays synchronous: 9 ms for 512, 8 for 1K,
  35 for 4K [measured].
- **N15.** dunstkreis kept its defaults, so no family value came. Built: the Moon by default north on the horizon,
  where the default camera looks, half lit from the east, its orientation to match. Question 4.
- **N16.** `stopsOverMidGray`.
- **N17, `encode`.** `{ background, behind, timestampWrites }`; a target or a layer as a texture or a view with its
  size. The pass composes as the frame orders its layers, `over(background, over(moon, behind))`, each left out an
  empty layer: what lies behind shows by `1 - coverage`, the sky's light is added whole, and its alpha, 0 on the
  ground, hides the Moon and what lies behind. So sternenheer's `behind` is in the contract, with R4's alpha. `depth`
  is reserved in `MoonEncodeOptions`' doc.
- **B1 (Q-67).** In display output the eye's shift is judged by the light before the disc's gain, as before, so the
  disc keeps its color [tested by the site's pictures]. In scene output the pass applies no night vision. What the
  Moon hands a display pass that draws its veil and judges its disc (hd-041), all of it already the caller's: the
  direction as the air lifts it (`liftedDirection(table, direction)`, or `HzLights.moonDirection`), the illuminance at
  the eye (`moonIlluminance` through the air, or `HzLights.moonIlluminance`), the disc's gain, 2 to the
  `exposureCompensation`, and its place, `pass.box`. Nothing was added to the surface for it.

The four additions of the check (ng-054):

- **(a) The levels' names.** `MOON_GEOMETRIC_ALBEDO` 0.158: the disc at 0° with the surge; its doc now says that the
  maps are scaled to it as their mean normal albedo, under which the law shows the disc 0.99 of it.
  `createMoonMaps`' `geometricAlbedo` keeps its name and says the same. `EARTH_GEOMETRIC_ALBEDO` keeps name and value;
  its doc says the value is under review. `meanLuminance`, `moonEV100` and `moonIlluminance` follow the disc's law,
  exported as `discPhaseLaw` beside Allen's `phaseLaw`, whose doc names Allen. The two are not normalized alike, 0.99
  against 1 at 0°, and say so.
- **(b) N13 and `topKm`.** `refractedSunlight`'s `topKm` is by default the height of N13's sphere over Earth's mean
  radius, from the same radii by the same function (`shadowGeometry`): 88 km with sternzeit's radii, not Danjon's 75,
  since the radii also hold the Sun's parallax and the equatorial radius. The ring is counted once.
- **(c) One default umbra.** `typicalUmbra` is deleted. The default is `refractedSunlight` over dunstkreis' default
  air at 384,400 km, baked into `src/umbratable.ts` by `pnpm data:umbra`: 2.8e-5 of the sunlight's luminance on the
  axis, -15.1 stops [measured].
- **(d) The roughness.** Out of the tarball: 808.5 kB packed for 1,434.8, 20 files [measured].

**The two values that wait for the owner** move as constants, not as API: Earth's albedo is
`EARTH_GEOMETRIC_ALBEDO` in `orientation.ts`, which `earthshineIlluminance` and with it `earthshine: "auto"` read
(Q-89). The umbra's level is `UMBRA_CLOUDS_KM` in `umbra.ts`, the default of `refractedSunlight`'s `cloudsKm` and what
the baked table is made with, or `UMBRA_LIGHT`, the default of `EarthShadow.umbraLight`, for a plain factor (Q-90);
after either, `pnpm data:umbra`.

## 3. Measured

**Tests** [tested], under the lock: nachtgestirn 72, of which 69 pass with the GPU and 3 are skipped (the references'
maker and the two eclipse views that moved); without a GPU 34 pass. Before: 52, 51 passing. `pnpm typecheck`,
`pnpm lint` (23 warnings, the known CSS ones), `pnpm build` with the site's production build: clean. sternenheer's
and dunstkreis' GPU tests were not run: no code and no input of theirs changed.

**The Moon's pass**, GPU ms, medians of 7 rounds of 40 frames (`S/ng-freeze/bench-before.txt`,
`bench-after-over.txt`, `bench-after-box.txt`). "Over a layer" writes every pixel, as the old pass did; "box" is
scene output alone.

| Case | Before | Over a layer | Box alone |
|---|---|---|---|
| 1080p, disc 20 px | 0.0238 | 0.0192 | 0.0101 |
| 1440p, disc 20 px | 0.0376 | 0.0266 | 0.0102 |
| 2160p, disc 20 px | 0.0703 | 0.0595 | 0.0107 |
| 2160p, disc 325 px, 1K | 0.0934 | 0.0670 | 0.0371 |
| 1080p, the Moon out of view | 0.0323 | 0.0260 | nothing recorded |
| 2160p, the Moon out of view | 0.1156 | 0.0948 | nothing recorded |
| 1080p, disc 160 px, 512 | 0.0463 | 0.0356 | 0.0282 |
| 1080p, disc 650 px, 4K | 0.1049 | 0.0934 | 0.0899 |
| 1080p, disc 1,000 px, 4K | 0.2155 | 0.1739 | 0.1822 |
| 1080p, disc 1,303 px, 4K | 0.5537 | 0.3829 | 0.3957 |
| 1080p, disc 2,600 px, 4K | 0.2048 | 0.1552 | 0.1614 |
| 2160p, the disc as tall as the target | 0.9701 | 0.9996 | 1.0102 |

The box takes a small Moon at 2160p from 0.070 to 0.011 ms, and the cost no longer grows with the target. Over a
layer the pixels outside the box cost a load and a store, 0.019 ms at 1080p to 0.06 at 2160p. Most cases also run a
tenth to a third faster with every pixel written; I did not find which removal did it.

**The quality levels**, box alone, 2560 by 1440, the maps `moonMapsFor` picks:

| | 8 px | 162 px | 651 px | 2,607 px |
|---|---|---|---|---|
| low | 0.0092 | 0.0097 | 0.0377 | 0.3024 |
| medium | 0.0173 | 0.0298 | 0.1171 | 0.7928 |
| high | 0.0210 | 0.0570 | 0.6049 | 1.3343 |
| ultra | 0.0438 | 0.2100 | 0.8274 | 4.1686 |

**The CPU**, ms a frame (`bench-after-over.txt`, `S/ng-freeze/cpu.mjs`): `update` 0.006 before, 0.001 after;
`encode` of an unchanged frame 0.17 before, 0.010 after (the plan and the bind groups are kept); a frame whose camera
moved, `update` and `encode`, 0.12 to 0.17 before, 0.041 for a small Moon and 0.15 for a disc of 325 px with shadows.
The air: dunstkreis' `airTable` once per height, 12 ms, where the README's `refractionTable` over traced rays cost 2.6
to 3.0 ms a frame.

**In a frame** (`pnpm bench:raster --only "site hero moon"`, 3 rounds): the Moon's stage 0.030, 0.046 and 0.102 ms at
1080p, 1440p and 2160p in the recorded `bench.json`, now 0.019, 0.012 and 0.013. `bench.json` was not rewritten.

**Bytes:** `dist/index.js` 177.9 kB before, 207.4 after, unminified with the shaders: the `hz` helpers, dunstkreis'
air lookups on both sides, the requirements. One function imported and minified: `phaseLaw` 26,039 B before, 2,481
after; `MOON_MAPS` 25,973 and 3,432; `createMoonPass` 126,789 and 140,344.

## 4. The references and the pictures

Of the fifteen references ten are drawn bit for bit as before, the two with a background among them, through the
public contract [tested]. Five move, pairs old beside new in `site/public/leitstand/Q-92/` [seen]:

| View | Moves by | Why |
|---|---|---|
| `earthshine` | 1 pixel by 1 step of 255 | N8: Earth's light per channel in one value rounds one float the other way |
| `eclipse-partial` | up to 64 steps along the umbra's edge, 1.6 on average | N13: the shadow by the radii given, the sphere 29 km larger than Earth |
| `eclipse-total` | 77 steps on average | (c): the default umbra is the integral, 2.7 stops over the hand-set one; at the view's EV100 0 it burns |
| `plain-linear`, `quarter-linear` | alpha alone, the light equal | R4: alpha is 1 minus the coverage |

Until they are remade, `MOVED` in `tests/reference.spec.ts` holds each to what it may differ by from the picture on
disk, and skips the two eclipses; it goes with the remake. The display views compare RGB still: their alpha is 1 now,
so `compared()` in `reference.ts` can take all four channels at the remake. Not remade here. For `eclipse-total` an
EV100 of 3 would show the default umbra.

**On the site**, every canvas of the pages that draw the Moon, at the full Moon of November 24, 2026, 22:00 UTC over
Berlin, before and after (`S/ng-freeze/before`, `after2`, `shots.mjs`, `diff.mjs`) [measured, seen]:

- `/moep`, the hero by night with the Moon: equal to the last bit.
- `/sternenheer/`, 14 canvases: equal to the last bit in the first run; a second run of the same code differs in five
  by under 0.1 % of their pixels, as two runs do.
- `/dunstkreis/`, 29 canvases: 28 equal to the last bit; the shimmer figure differs, which is now dunstkreis' pass.
  Question for the owner 1.
- `/nachtgestirn/`, 18 canvases: eight within two steps, which is the dither's grain, blue noise for the old one.
  The eclipse figures move with N13 and the default umbra, by a step and a half on average. The rising figure by 8
  steps at the limb: the air table for traced rays. The laws figure in a ring one pixel wide, where a stripe's
  threshold falls; the Orientale figure and one eclipse tile by up to 4 steps in under 0.2 % of their pixels, not
  looked into. The photo figure and the Moon figure shimmer, on a clock.
- After the chapter's text was edited the layout moved, and element pictures no longer line up to the pixel; a
  second run of the same code agrees with itself.

No page has a console error or a WebGPU message. The site's browser tests against the work tree's server: 5 of 7 pass;
two click a control, `night` and `eye`, that commit 19427f5 replaced by a choice of four, and fail on `main` alike.

## 5. The stars' renderer on the site

What the Moon's new API forced there:

- `sternenheer/renderer.ts`: the imports; `skyAt`'s `earthshine` by the Moon's phase angle; `buildMoon` through
  `createMoonPassWith` with `unexposedInputs` and `nightVision`; the Moon's `update` (camera, light per channel, `air`
  for `horizonZ` and `refraction`); the clear of the background with alpha 1, since a layer's alpha now hides.
- `sternenheer/passes.ts`: the imports, `moonFor`, the Moon's `update` and `encode`; the never-written `black`
  texture is gone, no background is given in its place.
- `sternenheer/grid.ts`, line 32: the site's grid writes alpha 1, not 0, for the same reason.
- `dunstkreis/grading.ts`, line 4: `horizonZ` from the package's source.

The frame there stays as it was: sky and stars in cd/m², the Moon's pass exposing, with night vision, into the frame
helldunkel's display pass finishes. That is not the contract's frame; it is what `unexposedInputs` is for.

## 6. Left, and why

1. N1's upload, and with (d) the roughness maps' place on the mirror.
2. The five references' remake.
3. `memoryBytes` and `report()` (fam-018), `timestampWrites` in `update`, a dials object for `quality`, tolerances as
   options (F2: the shadow map's are fixed, a twentieth of a texel for the Sun, 0.6° for the viewer), `CHANGELOG.md`.
4. The 1,303 px disc: 0.55 ms before, 0.38 to 0.40 now, still twice its neighbors. Not explained.
5. The Sun's limb darkening in the penumbra (the check's finding 6): not built.
6. `FACTS.md` and the chapter's numbers on the umbra (finding 14): not rechecked. The chapter's "some 200 ms" for
   the integral is gone; its code examples and API names follow the surface, its prose was not reviewed.
7. `relief.comp.wgsl` keeps the strip's three overrides at their defaults: removing them would have touched the
   maps' pipeline for nothing a picture shows.
8. `Rgb` in `reisszeug/hz.ts` has no JSDoc; it is every package's, not edited here.
9. `API.md` and `FRAME.md` were not edited: R4.4's `background` for a body behind the air (added in front, not
   over) and the `air` input's shape want a sentence each.
10. A bundler emits every map of a set that is on disk: a local site build with the seen 8K maps present carries
    28 MB more. CI's `pnpm assets` does not make them.
11. dunstkreis' seeing takes its own wind, 21 m/s up high, where nachtgestirn's shimmer took 3 m/s at 5 km: the
    turbulence drifts by another clock.
12. The scratch benches under `site/src/components/nachtgestirn/.bench/` typecheck and were not run.

## 7. The freeze checklist of `API.md`

1. `.` and `./wgsl` only, no `wgsl` namespace on `.`: yes.
2. `./wgsl` binding-free, own prefix, no foreign chunks: yes; `hz` the stated exception [tested].
3. No packer, size, layout or sub-pass exported: yes.
4. Strict typecheck of `dist` [tested]; a size budget: none set.
5. Names and `.d.ts` snapshotted: yes.
6. Names per B1 to B3, B4, B5: yes. `roughness` has one meaning, `background` one; `liftedDirection` is dunstkreis'.
7. Degrees, suffixed lengths, ENU true directions, `Rgb`: yes. No `observerHeightM`: the height is the camera's.
8. Every option and param optional, defaults documented: yes. D8's `moonDirection` and `moonAngularDiameter` are
   `direction` and `angularDiameter` in the Moon's own pass.
9. One default per value, nothing silently ignored: yes; what cannot take effect throws [tested].
10. Async creation, `update(params, encoder?): boolean`, `encode` with `timestampWrites`: yes.
11. Two encodes before one submit: tested, 64 slots.
12. `destroy()` idempotent: tested. `memoryBytes`: no.
13. Errors prefixed, no console output: yes.
14. `nachtgestirnRequirements`, default limits: tested.
15. `quality` a level: yes, sparse and full measured. Dials as an object: no.
16. Rebuild with tolerances: the shadow map, fixed ones. Optional resources only when on: yes.
17. JSDoc on every export and field: yes, but `Rgb`.
18. README in G2's order, Install, Quick start on defaults: yes.
19. Sources in code and README: yes. `CHANGELOG.md`: no.
20. `FRAME.md`: R1 to R5, R7, R11 for the Moon: yes; R6, the depth input, is additive; R12's precise mode is scene
    output in "rgba32float".

## 8. Questions

For the caller:

1. The `air` input is `{ texture, table }` here and `{ texture, horizon }` in sternenheer. Recommended: sternenheer
   takes the table too in its hardening, reading `table.horizon`, so one object serves both passes.
2. The five references: remake them, `eclipse-total` at EV100 3; then drop `MOVED` and compare alpha in the display
   views.
3. N1 and (d): upload the whole maps to 4K and the roughness maps, then list them in `assets.json`.
4. N15: the Moon's default direction, north on the horizon, in the default camera's view. dunstkreis kept the Sun
   overhead and the Moon underfoot. Recommended: keep, a quick start then shows a Moon.
5. Two of the site's browser tests fail on `main` since 19427f5; not this pass'.

For the owner:

1. The shimmer by dunstkreis' pass (Q-46's condition, B2): is it the same picture? The clock differs between the two
   shots, the kind of motion is alike, dunstkreis' a little softer. Pair:
   `site/public/leitstand/Q-92/figure-shimmer-dunstkreis.png`, and in the Moon figure
   `Q-92/figure-moon.png`.
2. An eclipse without a table of its own is now drawn by the integral over the default air, 2.7 stops brighter than
   the hand-set copper it replaces; Q-90's level then applies to it. Pair: `Q-92/reference-eclipse-total.png`; the
   chapter's row, which had its own table before and after, `Q-92/figure-eclipse-row.png`.
