# dunstkreis: the plan for its freeze pass (2026-11-29)

Read-and-plan, no code changed. Prepares M2's dunstkreis step: every P0, the frame contract (co-007) and the family
rules in one breaking pass, as helldunkel (66c6416), rundbild (0a531bb) and sternzeit (d643921, frozen 84395fd) had.

**What I read.** `CLAUDE.md`, `leitstand/README.md`, `ROADMAP.md`, `API.md`, `FRAME.md`, `DECISIONS.md`,
`REVIEW-QUEUE.md`, `tasks/dunstkreis.md`, `family.md`, `compositing.md`, `helldunkel.md`, `rundbild.md`, the dk parts of
`sternenheer.md` and `nachtgestirn.md`, `reviews/2026-11-28-api-dunstkreis.md`, the dk parts of the compositing,
release readiness, illustration-only and night metering reviews, `reviews/2026-11-29-raster-benchmark.md`, and the
three freeze commits' stats. Code read: `packages/dunstkreis/src/index.ts`, `wgsl/index.ts`, `pass.ts`, `sky.ts` (all),
`refraction.ts` (130 to 278), `air.ts` (119 to 170), `seeing.ts` (100 to 268), `shimmer.ts` (1 to 72), `quality.ts`
(60 to 155), `requirements.ts`, the WGSL signatures of the public snippets, `aerialvolume.comp.wgsl` (1 to 60),
helldunkel's `display.ts`, `autoexposure.ts`, `gpufloat.ts`, the site's `astro.config.mjs` aliases and
`site/src/components/sternenheer/meter.ts` (head), and greps over the tests and the site.

**Marks.** [code] I checked it in the working tree of today (dunstkreis has no uncommitted change); [doc] I took it
from a leitstand document without checking; [measured] a number from a report, not rerun. No GPU work was run.

**Counts.** The task file's open tasks match the brief: 8 P0, 19 P1, 23 P2 [code, counted]. Of these, 2 are done or
moot already (dk-014, dk-023), 6 more are answered or superseded by later decisions, see section 2.

## 1. The decision list, renewed

### Already answered by a later decision

**Old 1, the air kit.** Answered: it stays in dunstkreis. `DECISIONS.md`, 2026-11-28, Q-19: "The six further choices
stand as `API.md` recommends them (targets as a texture or a view with its size, true directions, four quality
levels, refreshed data as a minor release, the air in dunstkreis, both schemes for precise and approximate)". Settles
nothing in the task list by itself; it makes the air table's texture layout public ABI (risk 2 in section 3).

**Old 2, re-exports of helldunkel and rundbild.** Answered, and the recommendation held. Q-19: "no re-exports of another
package's snippets or functions, the `hz` source excepted". 2026-11-29, helldunkel's D7: "a snippet is exported only
by its owner, the others inline it into internal pass shaders only". Types stay allowed (`API.md` A5). Today
[code]: `index.ts` still re-exports `ev100FromLuminance`, `exposureFromEV100`, `NO_WHITE_BALANCE`, `whiteBalance`, and
`wgsl/index.ts` still re-exports `glare`, `tonemap`, `vision`, `whitebalance`; rundbild's `cube` is gone (rb-021, done).
Settles dk-008 and dunstkreis' part of hd-046. New with the `display` group: dunstkreis re-exports helldunkel's
`DisplayOptions` type, not a copy of it.

**Old 3, the default exposure.** Answered, against the old recommendation ("autoExposure on"). Q-18, 2026-11-28: "The
entry point's default is dunstkreis' analytic value; a single pass keeps a fixed exposure." So `ev100: 14` stays the
sky pass' default and the twilight trap is the README's to explain. Settles dk-019 (closed as "fixed, documented").
What it leaves open is whether the sky pass keeps an `autoExposure` option at all: new decision D5 below.

**Old 5, research exports.** Answered, against the old recommendation ("`./research`"). Q-19: "internals and research
helpers are not exported at all". The site keeps them by importing source paths, as it already does for the internal
WGSL (`site/src/components/sternenheer/grid.ts:1` [code]). Settles dk-018, dk-015, and the radian outputs of
`zenithTilt` and `shimmerScales` against fam-008, which leave with them. The list of what leaves is D8.

### Still open

Numbered D1 to D11 here; to be filed in `REVIEW-QUEUE.md` under the next free Q numbers.

**D1 (old 4), the aureole: a table by default?** Should the sky pass take the aureole around the Sun and the Moon from
a small table built with the sky view, and keep the exact per-pixel march only at the top quality level?
- Options: (a) table by default, march at "ultra"; (b) march by default, table at "low" (FRAME's tier table today:
  fast table, balanced march); (c) march always, document the cost.
- Recommended: (a). The old reason was "two thirds of the sky pass" [doc]. The raster benchmark makes it stronger
  [measured]: the march's cost follows the pixels of its 20° cone, so it grows with focal length, 0.18, 0.34, 0.57 ms at
  90°, 60°, 45° at 2560x1440 by sunset, 1.28 ms at 3840x2160 and 45°; with the Moon in view 0.23 to 0.63 ms of a frame
  whose budget is 1 ms. A usual engine camera (45° to 60°) pays this every frame the Sun or Moon is in view. It very
  likely explains co-033 too.
- Costs: the result changes slightly near the disc; the table must be rebuilt on a Sun or Moon move (with the sky view,
  past the same tolerance), and a second one with `moonlight`. Measure first: error against the march at 45° and 90°,
  Sun at 1° and 35°, Moon in view; table size; build cost. Not an API break either way, so it may land after the
  freeze, but the quality levels (D9) name it.
- Settles: dk-035, co-039, dk-048's numbers, probably co-033; changes FRAME section 3's tier table.

**D2 (old 6, renewed), compute only, and depth.** Do the sky's passes stay compute passes for 1.0 (FRAME R6.5, open
choice 7), with a depth input on `encode` in 1.0, built after the freeze?
- The old recommendation ("compute-only for 1.0, since the report ranks the raster variant P2") no longer holds as
  written: the raster benchmark made depth awareness P0 (co-038). But it also showed what to build: the saving comes
  from skipping covered pixels by dispatch over 8x8 tiles that hold sky, not from a fragment pass. An early return
  saved 11 to 18 % of the library frame and cost 3 to 28 % where nothing is covered [measured].
- Options: (a) compute only; a `depth` input of `encode`, skip by tile dispatch; (b) also a render-pass variant of the
  sky for engines that want a draw call; (c) compute only, no depth input before 1.x.
- Recommended: (a). Compute reading depth meets R6 and the measured saving; a render-pass variant doubles the surface
  for no measured gain. Not breaking if the freeze reserves its shape now: `encode(encoder, target, inputs?)` with an
  inputs object (`API.md` E3), and `clearDepth` and `unitKm` in the camera (R2). The build itself belongs with the
  rasterized example (co-016 to co-019) in M3.
- Costs: an engine that wants the sky inside its own render pass uses the snippets or, later, the fused part
  (co-013), not a pass.
- Settles: dk-031 (superseded), FRAME open choice 7, co-038's dunstkreis part as "1.0, additive, M3".

**D3 (old 7), Bruneton's 4D table.** Keep it planned without reserving a name?
- Recommended: yes, nothing in 1.0. The old recommendation (reserve `skyView: "hillaire" | "bruneton"`) is not needed:
  every option is optional (`API.md` D2), so adding one in 1.x is additive. Reserving `skyView` would also clash with
  `PrecomputedTextureConfig.skyView` (B4, one meaning per name). The README drops its "Status" section anyway (G2).
- Settles: dk-021 (dropped).

**D4 (new), which meter writes `HzLights.meteredEV100`?** dunstkreis' meter today is the geometric mean of the whole
sky above the horizon, independent of the view [code: `sky.ts:712-721`, `meteredEV100()` at 732]. The hero and the
stars figure no longer use it: since 988da94 they meter by the view, center weighted, the Sun and the Moon by the veil
they lay in the eye, on the CPU in `site/src/components/sternenheer/meter.ts` (208 lines), reading private offsets of
`lightBuffer` (sh-064, sh-068) [code, doc].
- Options: (a) move the view-weighted meter into dunstkreis, on the GPU, as the value it writes to the lights;
  (b) keep the whole-sky mean in the lights and leave the view weighting to the entry point; (c) both, two fields.
- Recommended: (a). It is the meter the site judged right (no 1.4 stop step at the frame's edge, a night that shows
  the Milky Way [measured]); its own header says it is "a pure function of plain inputs, so it can move onto the GPU as
  it is"; and (b) keeps the site reading a private layout, which the freeze cannot allow. Part of the same answer:
  `meteredEV100` in the lights is the raw reading. Compensation, limits, low light and adaptation are helldunkel's
  `createExposurePass` (done in 66c6416, [code]), so FRAME R8's comment "compensated, held in range" is reworded.
- Costs: the meter then depends on the camera and reruns on a camera move (one dispatch over 4096 samples, cost not
  measured; measure first). The Moon's sky term uses a table measured once (`SKY_PER_LUX`), to be replaced by metering
  the Moon's own sky-view table. The night level (`NIGHT_EV100` -6.5) is policy and moves to helldunkel's side.
- Settles: dk-052, dk-027's EV100 field, dk-012 (the range floor leaves the pass), sh-068 (nothing private left to
  export).

**D5 (new), exposure on a single sky pass.** The sky pass has `ev100`, `autoExposure`, `autoExposureRange`,
`autoExposureKeys` (a ramp of compensations and tints by Sun altitude) and `exposureCompensation` [code, `pass.ts:61-79`].
In scene output R3.3 forbids all but the camera's exposure. What stays for `output: "display"`?
- Options: (a) only the camera's EV100; auto exposure is helldunkel's exposure pass; (b) also `autoExposure: true`,
  reading the pass' own meter on the GPU with `exposureCompensation` and a range, display output only; (c) keep all
  five as today in display output.
- Recommended: (b), with the keys and tints out of the pass. `autoExposure` costs nothing (the meter runs anyway), it is
  what makes a newcomer's one-package sky follow day into night, and it is already tested. The keys' tints are a color
  grade, which R7 puts in the finish; their compensation is a CPU function of the Sun's altitude whose result an
  application passes as `exposureCompensation` each frame. `autoExposureCompensation` and `autoExposureTint` move to
  helldunkel or the entry point (they are exposure policy).
- Being critical: (b) reads against the letter of "a single pass keeps a fixed exposure". If Daniel meant "no auto
  exposure in a pass at all", take (a): removing an option after 1.0 breaks, adding one does not.
- Costs: the "Grading the day" figure (`site/src/components/dunstkreis/grading.ts`, 530 lines) and helldunkel's
  chapter section on a moving sky follow.
- Settles: the exposure half of co-007, dk-012, dk-019.

**D6 (new), how the camera reaches the sky pass.** FRAME R2.1: "Every pass must accept it as `camera: GPUBuffer` [...]
Plain fields remain for a pass used alone." The sky pass needs the camera on the CPU as well [code]: the sky-view
table is keyed by the height (`sky.ts:677`), the aerial volume by the matrix (`:685`), and the veil's fade by
`inFrame` of the matrix (`:655-659`). A buffer alone tells the CPU nothing.
- Options: (a) `update({ camera })` takes R2's TypeScript `Camera` object, replacing `inverseViewProjection`,
  `projectionDistance`, `observerHeightM` and `ev100` in `SkyParams`; a creation option `camera?: GPUBuffer` makes the
  pass read a shared buffer (the entry point's) instead of its own; (b) the GPU buffer only, rebuilding the aerial
  volume every frame and moving the veil's fade onto the GPU; (c) plain fields as today plus the buffer.
- Recommended: (a). One way to give a camera in both uses, the CPU keys keep working, and the shared buffer carries
  the exposure written on the GPU. (c) leaves two spellings of one camera.
- Costs: the entry point writes both from one `Camera`; a pass made with a shared buffer must not write it.
- Settles: the camera half of co-007, dk-020 and dk-029 (with fam-020 and fam-011), co-042's "camera to five passes".

**D7 (new), one shimmer pass.** dunstkreis' `createShimmerPass` and nachtgestirn's own shimmer pass
(`nachtgestirn/src/wgsl/shimmer.comp.wgsl`) are two copies of one job; the site's figure uses nachtgestirn's, dunstkreis'
serves tests and one code example in the chapter (`dunstkreis.mdx:588`) [code, doc].
- Options: (a) keep dunstkreis' as the one, nachtgestirn inlines its snippet in its own freeze; (b) drop dunstkreis'
  pass, keep `wgsl.shimmer`, the CPU helpers and nachtgestirn's pass.
- Recommended: (a). The air is dunstkreis' (Q-19), the shimmer is the air's, and any layer may need it, not only the
  Moon. Check first that both copies give the same picture.
- Costs: nachtgestirn's freeze gains a task. With (a) the pass gets the family rules: target per E3 (dk-016), the
  camera (dk-013), `destroy` that throws after.
- Settles: dk-013, dk-016, the illustration audit's duplicate.

**D8 (new), the figure-only surface leaves.** Approve this list of what stops being public, the site importing it from
`src` [code, from `index.ts` and the illustration audit]:
- the ground grid (dk-007, decided in principle): `createGroundGridPass`, `GROUND_GRID_STRENGTH`, `groundGridOffsets`,
  `GroundGridPass`, `GroundGridView`;
- the debug overlay: `debugGrid`, `gridInk`, `pixelRatio`, `grid.wgsl`, drawn by a site post pass over the finished
  image instead, as R5.4 puts overlays after the finish. Recommended over dk-010's `debug: { ... }` group, since a group
  freezes the overlay as API;
- the teaching switch `scattering: { single, multiple }`, its overrides becoming internal;
- spectral and seeing research: `fitSpectrumToRgb`, `rgbOfSpectrum`, `skySpectrum`, `rayleighAt`, `ozoneAbsorptionAt`,
  `solarIrradianceAt`, `reflectanceAt`, `luminanceOf`, `turbulenceStrength`, `turbulenceWind`, `zenithTilt`,
  `zenithScintillation`, `shimmerScales`, `SEEING_WAVELENGTH_M`;
- encodings and duplicates: `MULTI_SCATTERING_LOG2_OFFSET` (or a decode helper), `AIR_DISPERSION` (derived, dk-022),
  `DEFAULT_QUALITY` (dk-025), `apparentHorizon` (no user), `clampObserverHeight` once the twins clamp (dk-004);
- debug outputs: `skyViewTexture` and `skyViewScale` move outside the frozen surface (A6), since publishing the table
  freezes its parameterization; `environmentScale` in the lights replaces `skyViewScale` for the cube;
- the models: `OSGHIMMEL_ATMOSPHERE_MODEL` and `RGB_ATMOSPHERE_MODEL` to the site, `DEFAULT_ATMOSPHERE_MODEL` stays.
  Daniel may want osgHimmel's air kept public as the port's heritage: a veto here costs nothing.
- Recommended: yes to the list. Costs: deep imports in some 15 site files; `clampObserverHeight` alone is called in 12.

**D9 (new), what the quality levels set.** `API.md` F1 binds every pass to `quality?: "low" | "medium" | "high" |
"ultra"`, default "medium"; dunstkreis has none [code].
- Proposed: "low": table sizes of a fast preset, aureole from the table, no supersampling, no sky light on the ground;
  "medium": today's tables, aureole from the table, supersampling of the disc's and horizon's edge pixels; "high": the
  exact aureole march; "ultra": a reference preset of table sizes and samples (dk-037's three presets, from
  `research/README.md`). `moonlight`, `aerialPerspective`, `sunDisc` stay features, not levels; FRAME's tier table
  follows.
- Recommended: yes, with D1's answer filling the aureole rows. Costs: the default look changes where "medium" differs
  from today's (only the aureole, by D1). Measure the four levels on the raster and hero benches.
- Settles: dk-037, dk-025, dunstkreis' part of fam-009.

**D10 (new), the aerial volume's lookup.** The volume follows the screen (froxels, `dkAerialPerspective(..., uv,
distance)`, [code `aerial.wgsl:55`]) and is rebuilt on every camera move, 0.09 to 0.12 ms [measured], which a
rasterized application pays nearly every frame (co-040). Its layout and lookup are public ABI.
- Options: (a) keep Hillaire's screen froxels and the `uv` lookup for 1.0, add a tolerance of the turn (additive);
  (b) lay the volume over directions now, a lookup by ENU direction, no rebuild on a turn, usable by reflections and
  cube faces, but a design not yet tried.
- Recommended: (a). It is the standard design, and a direction-indexed volume can come in 1.x as a second, additive
  lookup. Changing the existing one after 1.0 would break; adding one does not.
- Settles: co-040's API half; its cost half stays a task.

**D11 (new), the Moon's light as input stays a scalar.** `API.md` C6 makes light `Rgb` everywhere; `SkyParams.moonIlluminance`
is one number, lux above the air [code, `pass.ts:92`], because the moonlit sky is the Sun's spectrum at a share,
marched at four wavelengths. An `Rgb` input cannot be put into that march exactly.
- Recommended: keep the scalar, documented as the one exception to C6; the lights' outputs are `Rgb`. Alternative: take
  `Rgb` and use only its luminance, which silently ignores the color (against D5 of `API.md`).
- Settles: dunstkreis' row in `API.md` C6.

## 2. The freeze pass' scope

### Prerequisite, outside dunstkreis

**fam-020, the `hz` source in `reisszeug`** (P0, decided 2026-11-28, not built: `reisszeug/` holds no camera or lights
file [code]). `HzCamera` (128 B) with `cameraData` and `hzCameraRay`, `HzLights` (80 B) with its packer, the camera
helper of fam-011 (dk-029's `skyCamera` and `projectDirection`). dunstkreis is the first package to adopt them and owns
`camera.wgsl` today, which sternenheer, nachtgestirn and gewoelk re-export from their `./wgsl` [code]. Build it first,
as its own step; helldunkel's veil (hd-041) waits on it too. The timer (`createTimer`) belongs to the same source but
is additive; it can follow. Settle while building it: `Camera.inverseViewProjection` is `ArrayLike<number>` in FRAME R2
and `Float32Array` in dunstkreis today (dk-020); take `ArrayLike<number>` on input.

### In the one breaking pass, in this order

1. **Measure before** (an idle GPU, under the lock): `pnpm bench:raster` and `pnpm bench:hero` as the baseline; the
   400 km case (dk-039), since above 100 km the sky pass marches every pixel and that cost was never measured; the CPU
   time of `update()` with the Sun moving every frame (`apparentDirection` bisects 40 times over traced rays,
   `refraction.ts:254-278`); D1's table against the march; D4's meter on the GPU.
2. **Removals** (breaking, low risk): dk-008 re-exports; dk-007 ground grid to the site; D8's list (dk-018, dk-015,
   dk-022, dk-025, dk-010 and dk-050 by the overlay's move); D7's shimmer; dk-049 description and keywords (with
   rel-015, rel-016, rel-017: the port framing, the stale localhost link).
3. **The CPU air functions**: dk-003, one order `(model, observerHeightM, ...)`. Verified [code]: `refractionAngle`,
   `airTransmittance`, `airTable` comply already; `apparentDirection(direction, model, h)` and `lightThroughAir(model,
   direction, h, illuminance)` do not. dk-004, clamp to 1 m and 408 km inside. Tests at 0 m, 1 m and 408 km for every
   function that takes the height (section 3).
4. **The contract, co-007**: `output: "scene" | "display"`; one `display` group of helldunkel's `DisplayOptions` type
   replacing `toneMap`, `headroom`, `dither`, `whiteBalance`, `darkAdapted` (dk-005's dither part, dk-009's formats:
   display as helldunkel's `DisplayFormat`, scene `rgba16float`, `rgba32float` for the precise mode); the veil and
   `moonVeil` in display output only (R7); `discAlpha` out (decided); `sunDiscCeiling` in display white, default twice
   the headroom (decided), and R3.4's clamp to 65504 in scene output; alpha 1 where the sky shows, 0 on the ground (R4.3);
   the camera per D6; the aerial apply pass takes `clearDepth` and `unitKm` from the camera and drops its white balance
   (`aerialapply.comp.wgsl:50`, R6).
5. **The lights, R8**: one `lights` buffer of 80 B in `HzLights` (dk-027), RGB sky irradiance (not the four
   wavelengths), apparent Sun and Moon directions (dk-028), `meteredEV100` written on the GPU (dk-052, D4), exposure
   and `environmentScale` (R9); `readLights()` in place of the four promises (dk-006); the 32 kB of meter samples stay
   internal. Exposure per D5.
6. **Lifecycle and family rules**: `update(params, encoder?): boolean` (E2; dk-036's object return is superseded by
   the boolean plus `report().rebuilt`); `encode(encoder, target, inputs?)` with `timestampWrites` (E3, E4) and the
   `depth` slot reserved (D2); `destroy()` on the cube and aerial passes, idempotent, later calls throwing (dk-017, E7);
   rebuild past a tolerance by numbers, not string keys over 16 floats (dk-034, dk-038, fam-012, F2), one option name
   for it across packages; quality levels (D9); off values (dk-011); the public overrides of `common` listed as frozen,
   their WGSL defaults equal to the TS ones, with one builder for snippet users (dk-030, dk-005's aureole part:
   `DK_AUREOLE_SHARE` is 0.0 in `common.wgsl:22`, 0.05 in `DEFAULT_AUREOLE` [code]); `skyRequirements` limits right
   (dk-026: the sky pass binds 9 entries in group 0 and 5 sampled textures [code, `sky.comp.wgsl:12-22`], the
   function promises 8 and 3 [code, `requirements.ts:39-41`]).
7. **Docs and the lock**: README in G2's order with the quick start and the bgra8unorm trap (dk-045), stale facts
   (dk-046), references (dk-044), JSDoc on every export (dk-047), a statement that only documented WGSL names are API
   (as rb-034), the export-list and d.ts snapshot test (dk-040, as sternzeit's `tests/surface.spec.ts`), validation and
   destroy tests (dk-041), rebuild tests (dk-042). No package has a `CHANGELOG.md` yet [code]; the entry waits for
   rel-022's changesets, as for the three packages before.
8. **The site, the hero, the benches and the other packages follow** (section 4), in the same pass, as a commit of
   its own.

### After the freeze, additive (does not break a user)

co-038's depth input and tile dispatch (M3, with co-016 to co-019); dk-035 and co-039, the aureole table, if D1 is (a)
(the picture changes, the API does not); co-040's tolerance of the turn; co-029, the air table built on the GPU or
stepped by height (8.8 ms per new height on the CPU [measured]); dk-032 and co-013, the sky radiance snippet and the
fused part `dkSkyAt`; the cube a face per call (R9.4); `report()`, `memoryBytes` and `timing` (fam-018, E8); dk-051, the
default color matrix baked (fam-015); dk-024, the hashes to `reisszeug`; dk-043 tests; dk-048 and dkc-021, the numbers
after an idle rerun; sh-074, the Milky Way sampled by the sky pass, if Q-35 ever moves it.

### Obsolete or answered

dk-014 (the meter's shader is internal since dk-001), dk-023 (`scatteringWithQuality` is gone [code]), dk-019 (answered:
fixed exposure), dk-021 (D3), dk-012 (D4, D5), dk-031 (D2, co-038), dk-050 (D8), dk-020 and dk-029 (fam-020, fam-011),
dk-033 (in place and MSAA: the composing pass of FRAME section 3 takes over the apply step; R6.1 excludes MSAA).

### Larger than it looks

- **D6 and the CPU keys.** Moving the camera into one object touches every rebuild key, the veil's `inFrame`, the
  aerial apply pass and all 20 files that call `createSkyPass` [code, grep].
- **Scene output's values.** Pre-exposed `rgba16float` changes every golden value in `tables.spec.ts` that reads
  pixels, and the hero, which runs the sky unexposed in `rgba32float` today (FRAME R3 "Today" [doc]).
- **D4's meter.** It turns a camera-free meter into a camera-dependent one and needs the Moon's sky metered from its
  own table; the stars' reference pictures (the quality bar) were made with the site's meter, so they must not move.
- **The lights' layout** is read by gewoelk (`params.ts`), sternenheer's reference test, and four site renderers
  [code, grep]; all change together.
- **Removing the hd re-exports from `./wgsl`** is small in dunstkreis, but `stages.ts` and `refraction.ts` on the site
  build shaders on `wgsl.tonemap` from it [code].

## 3. Risks: expensive to change after 1.0, not yet a task

1. **`DkAtmosphere` and `AtmosphereModel`.** The 192 B uniform (`atmosphereUniformData`) is public ABI through the
   `atmosphere`, `common`, `lut`, `sampling`, `raymarch` snippets, which gewoelk bundles [code]. Four wavelengths and a
   `mat4x3f` matrix are fixed in it; `Spectral` is a 4-tuple. A fifth wavelength, a new layer kind or a temperature
   profile later breaks users who build a model as a literal. Proposed rule for the pass: any later model field is
   optional; state the four wavelengths as fixed for 1.x.
2. **The air table's layout.** 256 x 5 `rgba32float`, rows fixed by `DK_AIR_ROW_*` and their meaning, entries spaced by
   the fourth power, radians in row 4 [code, `air.ts:17`, `air.wgsl:16-20`], read by sternenheer's passes and by
   nachtgestirn once R5.2 holds. A GPU builder (co-029) must write the same; any change of resolution or rows breaks.
   Freeze it deliberately, with a test that pins it.
3. **The aerial volume's encoding.** Besides D10's `uv`: luminance times 2^alpha with the exponent in alpha, reach in
   the transmittance's alpha, slices at the square of their number [code, `pass.ts:182-190`]. All public.
4. **Public WGSL functions.** `common` alone has 25 top-level functions, `lut` 15, `raymarch` 11 [code, counted]; with
   no list of the documented ones (G1), every signature freezes, including `dkHash*` in `seeing.wgsl`. Name the public
   functions in the pass.
5. **The snippets from space.** `atmosphere.wgsl` says of `Rt`: "The observer must stay below the top" [code]. The sky
   pass handles space by its own march, but whether `raymarch`, `sampling` and `aerial` hold for a snippet user above
   100 km is not tested. Either test it or document their range.
6. **Defaults as behavior.** `sunDirection` [0, 0, 1], `moonDirection` [0, 0, -1] [code, `sky.ts:197-208`] against
   `API.md` D8's "one value, in the default view"; changing a default after 1.0 changes pictures. Settle with fam-004.
7. **`Seeing` and `DkSeeing`** (32 B, `seeingUniformData`) are public ABI through sternenheer [doc: `API.md` C8];
   sternenheer takes it as a `Float32Array` today, against C8.

### The height range, 0 to 408 km, per function

| Function | Takes the height as | Verified where | Not verified |
|---|---|---|---|
| `airTable` | `observerHeightM` | `air.spec.ts` at 1 m, 300 m, 2, 10, 50, 99, 101 and 408 km [code] | 0 m; below 1 m it differs from the pass (dk-004) |
| `apparentHorizon` | `observerHeightM` | same heights, -19.95° at 408 km [code] | 0 m |
| `refractionAngle`, `airTransmittance` | `observerHeightM` | same heights, against the table [code] | 0 m |
| `apparentDirection` | `observerHeightM` (third argument) | same heights [code] | 0 m |
| `lightThroughAir` | `observerHeightM` (third argument) | 10 m and 300 km [code, `refraction.spec.ts:112-113`] | **1 m, 408 km, 0 m** |
| `airAt`, `liftedDirection`, `unbentDirection`, `airShows` | through the table | at 1 m, 10 km, 408 km [code, `air.spec.ts:142, 223`] | |
| `scintillation`, seeing via the table | through the table | limb from 408 km [code, `seeing.spec.ts:126`] | |
| `turbulenceStrength`, `turbulenceWind` | height above sea level, not the observer | to 40 km [code] | none needed |
| `ShimmerPass` | through the table | 1 m, 1 km, 408 km [code, `shimmer.spec.ts`] | |
| `SkyPass.update`, the sky image | `observerHeightM`, clamped 1 m to 408 km [code] | GPU tests at 10 m, 100 m, 227 m, 300 km, 400 km (eclipse) [code, grep] | **408 km itself, and its cost** (dk-039) |
| the meter, `meteredEV100` | through `update` | 10 m and 300 km golden values [code, `tables.spec.ts:78, 105`] | 408 km |
| the aerial volume and apply pass | through `update` | 0.5 km only [code, `aerial.spec.ts:209`] | **from 2 km up, and from space**, where the default reach of 32 km meets no ground |
| the sky cube | through `update` | 227 m only [code] | **in space** |
| moonlight, the Moon's table | through `update` | 100 m only [code]; in space no Moon table is built (`sky.ts:680`) | **whether the moonlit sky is drawn from space** |
| public snippets (`raymarch`, `sampling`, `aerial`) | radii in `DkAtmosphere` | not tested from space | **above 100 km** (risk 5) |
| hz `cameraData` (to build) | `originKm` and `position` | n/a | to clamp to 1 m and 408 km (FRAME R2.2) |

So: `lightThroughAir`, the sky pass at 408 km, the aerial perspective above 0.5 km, the cube, moonlight from space and
the public snippets are not verified across the range. The pass adds tests for each; the per-pixel march from space
needs its cost measured before 1.0 (the 408 km rule makes it a supported case, not an edge).

## 4. What the site must follow

The site imports dunstkreis' source through aliases (`site/astro.config.mjs:48-49` [code]); the raster bench imports
the built `dist` [doc]. 66 files outside the package import it, some 25,700 lines in all [code, grep]; I expect 35 to 45
of them touched, a few hundred lines changed, the larger share in the first four groups:

| Where | Files | Lines | What changes |
|---|---|---|---|
| `site/src/components/dunstkreis/` | 22 | about 9,500 | camera object (D6), `display` group, readbacks to `readLights`, `clampObserverHeight`, research helpers by source path |
| the hero: `hero/hero.ts`, `sternenheer/renderer.ts`, `sternenheer/meter.ts`, `dunstkreis/atmosphere.ts` | 4 | 624, 749, 208, 408 | scene output pre-exposed, the lights, the meter moved into dunstkreis (D4) |
| other renderers: `nachtgestirn/renderer.ts`, `gewoelk/clouds.ts`, `gewoelk/lab/lab.ts`, `scene/scene.ts`, `rundbild/lighting.ts`, `webgpu.ts` | 6 | 805, 736, 646, 250, 327, 153 | `meteredEV100()`, `sunIlluminance()` readbacks, cube pass, requirements |
| "Grading the day" | `dunstkreis/grading.ts` | 530 | D5: the ramp's tint and compensation outside the pass |
| ground grid and debug overlay | 4 and 4 | | the grid pass as site code (141 + 108 lines moved), the overlay as a post pass |
| chapter `dunstkreis.mdx` | 1 | 764, 7 code blocks | quick start (lines 99-118), the `toneMap: false` example (401-471), the shimmer (588), exposure text (348-367) |
| chapters `nachtgestirn.mdx`, `sternenheer.mdx` | 2 | | their dunstkreis examples (air table) |
| benches: `site/scripts/raster/frame.mjs`, `gpu.mjs`, `bench-hero.mjs`, `stars-fit.mjs` | 4 | 598, 222, 259, 1132 | built `dist`: everything unexported breaks them |
| `site/tests/dunstkreis.spec.ts` | 1 | | |
| packages: gewoelk `params.ts` and 7 tests, sternenheer `light.ts`, `stars.ts`, 2 tests, nachtgestirn `moon.ts`, `orientation.ts`, `umbra.ts`, a test | 16 | | argument order of `lightThroughAir` and `apparentDirection`, the lights' layout, `camera` from hz in their `./wgsl` |

## 5. Brief for the implementing agent

To send once Daniel has answered D1 to D11.

**Goal.** Freeze `@himmelszelt/dunstkreis`'s public API in one breaking pass: every open P0 of `tasks/dunstkreis.md`,
the frame contract (co-007: R2, R3, R4, R6, R7, R8, R9 as they concern the sky), `API.md`'s rules and freeze checklist,
and the answers to D1 to D11 of `leitstand/reviews/2026-11-29-dunstkreis-freeze-plan.md`. The site, the hero, the
benches and the other packages follow in the same pass. Pictures stay as they are, except where an answer changes
them on purpose (D1, D4).

**Read first.** `CLAUDE.md`, `leitstand/API.md`, `FRAME.md`, `DECISIONS.md` (newest first), this plan, the dunstkreis task
file, `reviews/2026-11-29-raster-benchmark.md`, and helldunkel's `display.ts`, `autoexposure.ts` and `gpufloat.ts`,
which dunstkreis' display group and exposure follow.

**Order.** As section 2: (0) `hz` in `reisszeug` (fam-020), on its own; (1) baselines measured; (2) removals; (3) the CPU
air functions; (4) the contract; (5) the lights; (6) lifecycle and family rules; (7) docs, the surface snapshot test;
(8) the site, the hero, the benches, gewoelk, sternenheer and nachtgestirn. Steps 1 to 7 may be one commit for the
package, step 8 another, as rundbild and helldunkel did.

**Limits.**
- No commit, no staging without Daniel's word in the moment; `leitstand/` only may be committed by Claude. Check the
  index before committing: another agent may have staged files.
- Additive work stays out: the depth input and its tile dispatch, the GPU air table, the fused part, `report()`, the
  timer. Reserve their shapes (the `inputs` object of `encode`, `clearDepth` and `unitKm` in the camera); do not build them.
- Keep the stars with the Milky Way exactly as the reference pictures show them (the quality bar): D4's meter must
  reproduce the site's meter on the 21 reference views before the site switches.
- dunstkreis may deviate from Hillaire and Bruneton where it improves; it takes true directions; TypeScript in degrees,
  WGSL in radians; lengths with `Km` or `M`; every observer function holds from 0 to 408 km.
- Compute passes only; no `writeBuffer` in `encode`; nothing at module scope beyond literals.
- No em dashes, one-line comments where they fit 120 columns, comments only where the code cannot say it.
- GPU work under the lock (`flock <scratchpad>/gpu.lock ...`); numbers quoted only from an idle GPU, under 15 %
  between runs is noise. Render on demand on the site; no continuous loops. Stop any dev server you start, and only those.
- Nothing about the project to outside services.

**Verification.**
- `pnpm typecheck`, `pnpm lint`, `pnpm -C packages/dunstkreis test` and `test:gpu` (after every WGSL change), the
  `dist-types` spec, the new surface snapshot; the same for gewoelk, sternenheer and nachtgestirn.
- Height tests at 0 m, 1 m and 408 km for every row of section 3's table that is not verified yet.
- `pnpm -C site check` and `pnpm build`; the dunstkreis chapter's figures and the hero compared as pictures before and
  after, in display output; no `rgba32float` left in a frame outside the precise mode.
- `pnpm bench:raster` and `pnpm bench:hero` before and after: the sky pass, the aerial apply pass and the whole frame
  per setting, the 400 km case, `update()`'s CPU time with the Sun moving.
- Report into `leitstand/reviews/`: what changed in the surface (the snapshot's diff), the measured numbers, what was
  left for after the freeze; tick the tasks; update `status.json`'s dunstkreis cells.

**Model.** The three freezes before were done by Fable 5.2 (their commits' co-author lines [code]); this one is the
largest and defines the contract's first adoption, so Fable 5.2 at medium fits the standing rule for hard problems.
Opus 5.5 at medium would do for steps 2, 3, 7 and 8 alone.

## Not determined

- Whether `passes.spec.ts` exercises the sky at 1 m: it sets no height and calls no `update` I could see; the default
  is 1 m [code], not checked test by test.
- The cost of the per-pixel march from 400 km, of D4's meter on the GPU, of `update()` on the CPU under a moving Sun,
  and of D1's table: none measured.
- Whether dunstkreis' and nachtgestirn's shimmer passes give the same picture (D7).
- Whether a struct passed by value (`HzCamera`, 128 B) costs scratch registers under RADV (FRAME R2, "unverified").
- The raster benchmark's numbers are from one run with other agents' uncommitted `dist` and are to be rerun on an idle
  GPU (co-037) [doc].
- The unexplained 0.10 to 0.13 ms of the sky pass by night in covered pixels of the valley view (raster benchmark,
  item 9) [doc]: not looked at here.
