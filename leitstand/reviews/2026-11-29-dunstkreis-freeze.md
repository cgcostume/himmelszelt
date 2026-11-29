# dunstkreis frozen (2026-11-29)

The breaking pass planned in `reviews/2026-11-29-dunstkreis-freeze-plan.md`, with D1 to D11 as answered, done in a work
tree of its own on the branch `freeze/dunstkreis`: the package, the site, the benches and the three packages that
follow, in two commits (the pass, then this report). Nothing pushed, `main` untouched. S below is the session's
scratchpad, `/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad`.

**Marks.** [measured] a number of this run, under the GPU lock, RX 7900 XT; [tested] pinned by a test that passes;
[seen] looked at as a picture.

## 1. The surface, before and after

From the declarations of `dist`, counted by `tests/surface.spec.ts`' reader, old `dist` against new:

| entry | before | after | removed | added |
|---|---|---|---|---|
| `.` | 115 names | 110 (60 values, 50 types) | 35 | 30 |
| `./wgsl` | 12 snippets | 14 | 1 | 3 |

Removed from `.`: `AIR_DISPERSION`, `AerialPerspectiveOptions`, `AutoExposureKey`, `DEFAULT_QUALITY`, `GroundGridView`,
`MULTI_SCATTERING_LOG2_OFFSET`, `NO_WHITE_BALANCE`, `OSGHIMMEL_ATMOSPHERE_MODEL`, `QualityConstants`,
`RGB_ATMOSPHERE_MODEL`, `SEEING_WAVELENGTH_M`, `SkyCubeOptions`, `Tint`, `apparentHorizon`, `aureoleConstants`,
`autoExposureCompensation`, `autoExposureTint`, `clampObserverHeight`, `ev100FromLuminance`, `exposureFromEV100`,
`fitSpectrumToRgb`, `luminanceOf`, `ozoneAbsorptionAt`, `pipelineConstants`, `rayleighAt`, `reflectanceAt`,
`rgbOfSpectrum`, `shimmerScales`, `skySpectrum`, `solarIrradianceAt`, `turbulenceStrength`, `turbulenceWind`,
`whiteBalance`, `zenithScintillation`, `zenithTilt`.

Added to `.`: the `hz` source (`Camera`, `Lights`, `Rgb`, `Vec3`, `SkyView`, `CAMERA_OFFSETS`, `CAMERA_SIZE`,
`LIGHTS_OFFSETS`, `LIGHTS_SIZE`, `cameraData`, `cameraRay`, `lightsData`, `lightsFromData`, `projectDirection`,
`skyCamera`), helldunkel's types `DisplayFormat` and `DisplayOptions`, `QualityLevel`, `TEXTURE_CONFIGS`,
`shaderConstants`, and the types the family's names ask for: `SkyEncodeOptions`, `SkyPassDebug`, `SkyCubePassOptions`,
`AerialPerspectiveVolumeOptions`, `AerialPerspectiveEncodeOptions`, `ShimmerEncodeOptions`, `GroundGridParams`,
`GroundGridPassOptions`, `GroundGridEncodeOptions`, `GroundGridFlown`.

`./wgsl`: `camera` gave way to `hz`; `skygrid` and `groundgrid` are new, public by D8's two exceptions.

Inside the names that stayed, what broke:

- `createSkyPass`: `output: "display" | "scene"`, `format` optional, one `display` group of helldunkel's type in place
  of `toneMap`, `headroom`, `dither`, `darkAdapted`; `camera?: GPUBuffer`; `quality`; `skyGrid` for `debugGrid`;
  `rebuildTolerance`; `discAlpha` and `scattering` gone.
- `SkyParams`: `camera` in place of `inverseViewProjection`, `projectionDistance`, `observerHeightM`, `ev100`;
  `autoExposureKeys` gone; `skyGridInk` for `gridInk`; `sunDiscCeiling` a number in display white, 0 for none.
- `SkyPass`: `lights` (80 bytes, `HzLights`) for `lightBuffer`; `readLights()` for the four readbacks;
  `environmentScale` for `skyViewScale`; `debug.skyView` for `skyViewTexture`; `update()` returns a boolean;
  `encode(encoder, target, { timestampWrites })`; `destroy()` idempotent, later calls throw, and it takes the cube and
  aerial passes with it, which have a `destroy()` of their own.
- `createAerialPerspectivePass({ format? })`: `clearDepth` and `metersPerUnit` are the camera's, no white balance.
- `createShimmerPass`: `encode(encoder, source, target, { air })`, `camera` and `timeS` in its params, and the frame's
  alpha on its layer, what it lets through, 1 where it holds nothing.
- `createGroundGridPass(device, { format })` is async, with `update({ camera, planetRadiusKm, flown })`,
  `encode(encoder, source, target)`, `textureLike(texture)`.
- `apparentDirection(model, observerHeightM, direction)`, `lightThroughAir(model, observerHeightM, direction, lux)`;
  every function that takes a height holds it within 1 m and 408 km itself.
- `precomputeAtmosphere(device, { quality })`; `AtmosphereLUTs.quality`.
- The WGSL default of `DK_AUREOLE_SHARE` is 0.05, the TypeScript one; `DK_DITHER` false.

The lock: `tests/surface.ts` lists every name, `tests/surface.d.ts.txt` holds the declarations of `.` without comments,
398 lines, compared on every test run (`UPDATE_SURFACE=1` takes a change over) [tested].

## 2. Measured

**Tests** [tested], all with the GPU, under the lock: dunstkreis 116, gewoelk 59, sternenheer 70 (4 skipped, as before)
with all 21 reference pictures, nachtgestirn 30, helldunkel 67, rundbild 63. `pnpm typecheck`, `pnpm lint` (23
warnings, all CSS, none new), `pnpm build` with the site's production build: clean.

**Heights** [tested]: every CPU function of the height at -5 m, 0 m, 1 m, 408 km and 10,000 km (`refraction.spec.ts`,
`air.spec.ts`); the lights at 10 m, 300 km, 408 km and beyond (`tables.spec.ts`); the aerial perspective volume at 0 m,
1 m, 2 km, 20 km, 99 km, 101 km and 408 km (`aerial.spec.ts`). Not added: the cube from space, moonlight from space,
the public snippets above 100 km.

**The raster bench** [measured], 2560x1440, 143 cases, 3 rounds, before and after, medians of after over before per
stage: sky 1.00 (0.71 to 1.38 over the cases), aerial 0.98, update 1.09, lights 1.02, stars 1.00, clouds 1.00, the
frame 1.00. Nothing moved past the noise but the update of a moving camera, 0.088 to 0.096 ms by day and 0.117 to
0.141 ms with the Moon: the meter now sums again for every new view, with moonlight over 4096 lookups of the Moon's
table. Files: `S/dk-freeze/bench-raster-before.txt`, `bench-raster-after.txt`.

**The hero bench** [measured], 2560x1440, GPU ms, before to after:

| case | frame | air tables | sky | CPU renderer |
|---|---|---|---|---|
| day | 4.74 to 4.46 | 0.278 to 0.004 | 0.635 to 0.672 | 1.4 to 0.4 |
| night | 3.74 to 3.48 | 0.272 to 0.004 | 2.109 to 2.144 | 1.4 to 0.4 |
| sparse | 1.74 to 1.49 | 0.272 to 0.004 | 0.452 to 0.488 | 1.4 to 0.4 |
| layered | 3.72 to 3.45 | 0.277 to 0.004 | 0.634 to 0.673 | 1.4 to 0.4 |

The tables stage is gone from a playing clock because of the rebuild tolerance: at the hero's speed the Sun moves less
than 0.01° a frame. The CPU's millisecond was the two refraction traces and the site's meter, a frame each. The sky
stage's 6 % is inside the noise. Files: `S/dk-freeze/bench-hero-before.txt`, `bench-hero-after.txt`.

**`update()` on the CPU** [measured], Sun and Moon both moving 0.004° a call, moonlight on (`S/dk-freeze/updatecpu.mjs`):
from 2 m 1.82 ms a call with exact rebuilds, as before the pass, and 0.066 ms in the median with the default
tolerance, the rebuild every third call or so; from 408 km 0.058 ms, where the trace ends at once.

**The view from 408 km** [measured], the sky pass at 1920x1080 over the limb with the Sun behind it: 0.65 ms at "low",
0.97 at "medium", 1.79 at "ultra", against 0.19 to 0.21 ms at noon from the ground. The per-pixel march from space is
five times the lookup: within the 1 ms budget at 1080p only at "low".

**Quality levels** [measured, seen], 1920x1080, remade after the sky's light on the ground went back into "low"
(section 8): `S/dk-freeze/quality/` (`<view>-<level>.png`, `sheet-<view>.png` with the four side by side,
`quality.json`):

| view | low | medium | high | ultra |
|---|---|---|---|---|
| noon, sky pass ms | 0.195 | 0.221 | 0.220 | 0.223 |
| Sun at -4°, sky pass ms | 0.288 | 0.303 | 0.307 | 0.303 |
| 408 km, sky pass ms | 0.638 | 0.920 | 0.922 | 1.794 |
| an update that rebuilds, noon, wall ms | 1.23 | 1.23 | 1.23 | 1.54 |
| picture against "low", mean of 255, noon | 0 | 0.095 | 0.095 | 0.138 |
| the same, Sun at -4° | 0 | 0.182 | 0.182 | 0.157 |
| the same, 408 km | 0 | 0.044 | 0.044 | 0.055 |

Said plainly: on the ground "low" and "medium" are the same picture to a seventh of an 8-bit step on average; what
differs is the row of pixels on the horizon and the disc's edge, which "low" does not supersample (up to 163 steps in
single pixels at dusk). Their cost differs by 5 to 12 %, inside the 15 % that count as noise, and a rebuild costs the
same. Only from above the air is "low" worth its name: 0.64 ms against 0.92 ms, the march at 20 samples for 30.
"medium" and "high" are the same in everything until D1's table exists. "ultra" costs nothing more on the ground and
twice from orbit, for a picture 0.04 steps from "medium". Four levels for the sky today are two that show, low and
ultra from orbit, and nothing that shows on the ground.

## 3. Pictures

- Every figure of the dunstkreis chapter and the hero at four moments (noon, the Sun 3° down, a full Moon night,
  noon from 408 km): `S/dk-freeze/before/`, `S/dk-freeze/after/`, and `S/dk-freeze/after/diff/` with before, after and
  eight times the difference side by side for every picture that moved. `S/dk-freeze/after-compare.txt` has the
  numbers, `after/problems.json` the pages' console: empty on every page.
- Identical to the last bit or the last step of 8 bits: lookup, tables, wavelengths, grading, air table, flicker,
  lighting, generator, at the three moments on the ground. The orbit set differs by a pixel row of layout, not content.
- The hero: noon and dusk within 0.7 % of pixels (the readouts' digits); the moonlit night exposed at EV100 -1.1 for
  -1.2 before, the view's meter now reading the Moon's own sky table for the fitted table of the site [seen].
- Moved in the first run and since put back (section 8): dk Fig. 1 (the sky) and the sky's parts with "metered" pressed. The view's meter with
  the Sun in view exposes about a stop darker at noon and at dusk no longer lifts the dark upper sky
  (`after/diff/noon-dunstkreis-00-sky.png`, `dusk-dunstkreis-00-sky.png`) [seen]. Question A.
- The refraction figure keeps its glow: within 0.5 % of pixels.
- D7, both shimmer passes over the same Moon: `S/dk-freeze/shimmer/sheet-alt3.png`, `sheet-alt20.png` (still,
  nachtgestirn's, dunstkreis', four times the difference). At 3° up each moves the picture by 19.5 % and 19.7 % rms of
  its mean light, at 20° by 5.3 % and 5.2 %; the coverage agrees to 0.3 % and 0.2 %. They are the same picture in
  kind and strength, not pixel for pixel: the waves lie elsewhere, since nachtgestirn puts the turbulence 5 km up times
  the air column and dunstkreis reads its distance from the table [measured, seen].

## 4. Deviations from the plan, each with its reason

1. **The stable sine in `hz` is not taken.** `sinTheta = k * (d + cosTheta)` moves one pixel of sternenheer's reference
   `01-figure-default120`, a bent view, by 13 of 255, past its tolerance; with the old formula all 21 hold. Left as it
   was in both files, as the brief says for pictures that do not hold. To take with the next remake of the references.
2. **The declarations need a tsconfig at the root.** The hz report's "no build change is needed" does not hold once a
   package exports `hz.ts`' types: the declaration bundler emits only under its tsconfig's directory. New:
   `tsconfig.dts.json` at the root, `@webgpu/types` and `@types/node` as root dev dependencies (six lines of the
   lockfile), and `dts({ tsconfig: "../../tsconfig.dts.json" })` in dunstkreis' `rolldown.config.ts`. The three
   packages that follow export only the snippet for now and need it at their own freeze.
3. **The veil in scene output is allowed when asked for.** FRAME R7.4 forbids it; helldunkel's display pass does not
   draw the veil yet (hd-041). Scene output's default is no veil; `veil` given there adds it to the layer, which the
   hero, the stars figure, nachtgestirn's figures and the clouds figure do, to keep their look. No surface changes when
   hd-041 lands: the option then throws in scene output.
4. **`whiteBalance` is also a parameter.** The `display` group is fixed at creation, since curve, headroom, dither and
   night vision are compiled in; the white follows the Sun on the site every frame. `display.whiteBalance` is the
   start value, `update({ whiteBalance })` changes it, and scene output throws on one.
5. **`sunDiscCeiling` defaults by output.** 2 in an rgba16float scene layer, as decided; 0 in display output, where
   the pass curves sky and disc apart and a ceiling would tint the low Sun's disc; 0 in rgba32float, which holds cd/m²
   at an exposure of 1 and has no display white.
6. **`meteredLuminance` stays the Sun's sky; `meteredEV100` is the view's.** The lights hold both: the whole-sky mean
   as before, which the site's ramp, the lighting figure and the hero's clouds read and whose golden values hold, and
   D4's reading, with the Moon's sky from its own table. Adding the Moon to the whole-sky mean would darken the
   hero's moonlit nights by half a stop through `nightStops`. Question C.
7. **From space the view's meter also reads below the horizon.** The site's meter read the sky above it alone, black
   from orbit; looking down at the lit planet it exposed for night.
8. **Auto exposure of a lone sky pass reads the whole sky's mean**, as before the freeze (changed back after the first
   run, section 8); the view's reading is in the lights only.
9. **The exposure ramp moved to the site**, `site/src/components/dunstkreis/exposureramp.ts`, not to helldunkel: it is
   policy of this site until the entry point exists. Its two package tests went with it.
10. **The orders of scattering stay reachable for the site** through `createSkyPassWith(device, options, internals)`
    in `src/sky.ts`, not exported; their package test is dropped.
11. **The refraction figure** marks the disc by a second encode of the lit sky with the disc held at a known ceiling,
    in place of `discAlpha`.
12. **`update(params, encoder?)` takes no `timestampWrites`** (API E4): it has no options object. The table rebuilds
    are labeled `dunstkreis:skyView` for a timer that stamps by label, as the benches do.
13. **`report()`, `memoryBytes`, the timer, the depth input, the aureole table, the GPU air table** are not built, as
    the brief has it. The `inputs` of `encode` is `SkyEncodeOptions`, where `depth` will go.
14. **`rebuildTolerance: { degrees, heightRatio }`** is the option's name and shape, proposed here for the family. The
    Moon's light takes `heightRatio` too.
15. **The table's turbulence straight up is 0.992, not 1**, from 1 m: the air table now takes the ground as 1 m like
    everything else, and the first meter holds 0.8 % of the seeing. One test reworded.
16. **`status.json` is not touched**: it is edited in the main tree by others today; the cells to set are in section 6.

## 5. Left for after the freeze

Additive, as planned: the depth input and tile dispatch (co-038), the aureole from a table (D1, dk-035), the tolerance
of the camera's turn for the aerial volume (co-040), the GPU air table (co-029), `dkSkyAt` (dk-032, co-013),
`report()` and `memoryBytes` (fam-018), the baked color matrix (dk-051), the hashes to `reisszeug` (dk-024), dk-043.

New from this pass:

- The veil out of scene output once helldunkel draws it (deviation 3), and the site's four renderers with it.
- nachtgestirn's shimmer pass goes for dunstkreis' (D7), in nachtgestirn's freeze.
- gewoelk, sternenheer and nachtgestirn take `Camera` and the `lights` buffer in their own freezes; today they take
  the matrix and numbers the site hands them, unchanged.
- The stable sine in `hz` with the next remake of the references (deviation 1).
- Tests still missing for the height: the cube and moonlight from space, the public snippets above 100 km.
- `site/FACTS.md` rows on the exposure keys and the sky pass' cost, and the chapter's cost numbers (dk-048), not
  rewritten; the chapter's text was changed only where the API it names changed.
- The site's own browser tests (`pnpm -C site test:browser`) were not run; the pages were loaded by a script instead,
  every chapter, the start page and the hero, with no console error.
- The default `autoExposureRange` is still [4, 20] (dk-012): a single metered sky does not follow into a moonlit night
  unless the range is lowered.

## 6. Tasks

Done: dk-003, dk-004, dk-005, dk-006, dk-007 (as reversed: the grid stays, async, with the family's lifecycle), dk-008,
dk-009, dk-011, dk-013, dk-015, dk-016, dk-017, dk-018, dk-020, dk-022, dk-025, dk-026, dk-027, dk-028 (in the
lights), dk-029, dk-030, dk-034, dk-036 (as the boolean), dk-037, dk-038, dk-039 (measured, section 2), dk-040, dk-041,
dk-042, dk-044, dk-045, dk-046, dk-047, dk-049, dk-052, dk-053. Closed as answered or moot: dk-010, dk-012 (the floor
stays, see above), dk-014, dk-019, dk-021, dk-023, dk-031, dk-033, dk-050. Open: dk-024, dk-032, dk-035, dk-043,
dk-048, dk-051.

For `status.json`, dunstkreis: `api` done (frozen, this report); `compose` wip (the sky adopted FRAME R2, R3, R4, R7,
R8, with deviation 3); `scale` unchanged.

## 7. Questions

For the caller, by recommendation:

- **C. Should `meteredLuminance` include the Moon's sky?** Recommended: yes, once the hero's hand-tuned cloud light
  goes (Q-15), since "the sky's mean" at night should be the moonlit sky's. Today it would darken the hero's moonlit
  nights by up to half a stop.
- **D. `rebuildTolerance: { degrees, heightRatio }` as the family's name and shape** (deviation 14). Recommended: yes.
- **E. The veil in scene output until hd-041** (deviation 3). Recommended: keep, then throw.

For the owner, with pictures:

- **A, now Q-68. Should a lone sky pass meter by the view?** It meters by the whole sky again, as before the freeze.
  The view's meter made dk Fig. 1 about a stop darker with the Sun in view and kept dusk's upper sky dark:
  `S/dk-freeze/after/diff/noon-dunstkreis-00-sky.png`, `S/dk-freeze/after/diff/dusk-dunstkreis-00-sky.png`. One
  constant switches it.
- **B, answered: the sky lights the ground at every level.** What is left to decide is whether four levels are worth
  having for the sky: the numbers are under "Quality levels" in section 2, the pictures in `S/dk-freeze/quality/`.
- **F. gewoelk's references** (section 8): remake them on this branch, or exempt the sky's saturated pixels?

## 8. After the merge of main (2d34111), and two changes asked for

**The merge.** The five resolved conflicts hold: gewoelk's `./wgsl` exports `corona`, `hz`, `noise`, `phase`,
`rainbow`, its internals take `aerial` alone from dunstkreis and `hz` through its own index, `layerpass.ts` prepends
`wgsl.hz`. Adapted: `packages/gewoelk/tests/reference.ts` to the frozen sky (scene output with the lens' veil as
before, `Camera`, `readLights()`, exact rebuilds), which `bench.ts` and `baseline.spec.ts` go through;
`site/src/components/nachtgestirn/.bench/check.mjs` (`wgsl.hz`). gewoelk's surface snapshot was updated on purpose:
`hz` is new on `./wgsl` (`tests/surface.ts`, `surface/wgsl.d.ts.txt`), and in `surface/index.d.ts.txt` two JSDoc
sentences of `CloudParams` now name the sky pass' lights in place of `SkyPass.sunIlluminance()` and
`moonIlluminance()`; no signature changed.

**gewoelk's 32 reference pictures: 3 hold bit for bit, 29 do not, and may not be remade by me.** What gewoelk gets from
the sky, old build against new (`S/dk-freeze/gwprobe.mjs`, `gwprobe32.mjs`) [measured]:

- The Sun's illuminance: identical, every bit, at all three moments.
- The sky's irradiance: off by at most 1.05e-7 of its value (4.2e-8, 4.7e-8, 2.7e-8 at noon). Before, the CPU turned
  the four wavelengths into RGB in double precision; now the GPU does, in single, when it writes the lights. This is
  what moves the half floats of the "linear" pictures and of the full Moon's, with no 8-bit step apart in most.
- The sky layer behind the clouds: identical, every bit, at full Moon; at noon and with the Sun 3° up identical but for
  38 and 43 pixels around the Sun's disc that pass 65504 cd/m². There each channel used to stop at 65504 on its own,
  white; now the pixel is scaled down with its color kept, as FRAME R3.4 asks. These are the pictures with 22 to 83
  pixels apart and up to 52 steps (`S/dk-freeze/gw-reference-after.txt` has every picture's numbers).
- The layer's alpha is 0 on the ground now (243,249 pixels of 810,000); gewoelk does not read it, as the three
  pictures that hold show.

Passing: `fullMoon-fair-layered`, `fullMoon-fair-voxel`, `fullMoon-towering-layered` alone in a run; the suite stops
at its first failure, so `pnpm --filter @himmelszelt/gewoelk test:gpu` shows 61 passed, 1 failed, 31 not run. To get
them green again someone has to decide: remake the references on this branch (the two causes above are wanted), or
exempt the sky's saturated pixels and compare the rest.

**A finding on the way, for every package that adopts `hzCameraRay`.** As written, `(pixel + jitter) / size`, it does
not give the old rays to the last bit even with a jitter of 0: the driver rounds the division another way once the
sum stands in it, the rays move by a last bit, and through the tables' fixed-point filter 1 to 2 % of the sky's pixels
change by up to 1e-4 of their value (24,924 to 45,133 of 2,430,000 channels in full floats; 350 half floats of the
layer by one step). The sky pass now divides the pixel by the target's size as before and adds the jitter as a term
of its own in clip space, which is bit-identical to before for a jitter of 0 [measured: 0 half floats differ at full
Moon]. `hz.wgsl` itself is unchanged; sternenheer, nachtgestirn and gewoelk will meet the same when they adopt it, and
their references will show it.

Also fixed for bit parity: the tables are keyed by the eye's height in double precision, not read back from the packed
camera, and a body that has not moved shows where it was traced, not where its remembered lift puts it.

**A, a lone sky pass meters by the whole sky again.** `autoExposure` reads `meteredLuminance`, camera-free, as before
the freeze; the view's reading stays in the lights' `meteredEV100`, raw, for a composed frame. The switch is one
constant, `DK_AUTO_EXPOSURE_BY_VIEW` in `src/wgsl/meter.comp.wgsl`. Deviation 8 of section 4 and question A of
section 7 are answered so; the pictures for Q-68 are `S/dk-freeze/after/diff/noon-dunstkreis-00-sky.png` and
`dusk-dunstkreis-00-sky.png` (the view's meter) against `S/dk-freeze/after2/` (the whole sky's).

**B, the sky lights the ground at every level.** "low" now differs from "medium" by its tables and by no
supersampling of the disc's and the horizon's pixels, nothing else.

**Pictures again**, every figure of the chapter and the hero against the "before" set: `S/dk-freeze/after2/`,
`after2/diff/`, `S/dk-freeze/after2-compare.txt`. dk Fig. 1 and the sky's parts are back: 0.06 to 0.15 % of pixels
differ, the readouts' digits. Refraction 0.5 % (the disc's edge, by the marking pass), the hero as in section 3.
Lookup, tables and wavelengths identical. The figures from "Grading the day" down differ by 3 to 33 % of pixels in
this set and were identical in the first: they stand a pixel row lower since the paragraph above them was reworded
(three report the changed height), so text and lines fall on other pixels; none of their code changed in between.

**Done of what was left.** The README's quick start runs as a test (`tests/readme.spec.ts`: it configures a canvas,
draws, and the Sun and a blue sky are in the picture). The chapter's changed passages were read against
`site/WRITING.md`: a formula in prose went (the exposure's), the auto exposure sentence was rewritten for A, the rest
held (one idea a paragraph, no bold, no lists, API names as called, 120 columns).

**Verification on the merged tree** [tested]: `pnpm build`, `pnpm typecheck`, `pnpm lint` (23 CSS warnings) clean.
With the GPU: sternzeit 186, helldunkel 67, rundbild 79, dunstkreis 117, sternenheer 70 with its 21 references
unmoved, nachtgestirn 30, gewoelk 61 passed and its reference test failed as above.
