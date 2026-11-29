# nachtgestirn: the plan for its freeze pass (2026-11-29)

Read-and-plan, no code changed. Prepares M2's nachtgestirn step: every open P0, the frame contract (co-009) and the
family rules in one breaking pass, after dunstkreis and sternenheer, as helldunkel (66c6416), rundbild (0a531bb) and
sternzeit (d643921) had theirs. The model is `2026-11-29-dunstkreis-freeze-plan.md`.

**What I read.** `CLAUDE.md`, `ROADMAP.md`, `API.md`, `FRAME.md`, `DECISIONS.md`, `REVIEW-QUEUE.md` and the cards Q-43 to
Q-53, `tasks/nachtgestirn.md`, `family.md`, the Moon's tasks in `compositing.md`, `sternenheer.md` and `helldunkel.md`,
`reviews/2026-11-28-api-nachtgestirn.md`, the ng parts of the illustration audit and of the night metering review, the
dunstkreis plan. Code read whole: `packages/nachtgestirn/src/index.ts`, `moon.ts`, `orientation.ts`, `maps.ts`,
`wgsl/index.ts`, `wgsl/internal.ts`; in part: `moon.comp.wgsl` (the declarations, 336-362, 780-823), `shimmer.comp.wgsl`
(1-115), `umbra.ts`, the tests, helldunkel's `display.ts` (1-60), dunstkreis' `shimmer.ts` (1-160), and the `hz` source
being built (`reisszeug/hz.ts`, `hz.wgsl`, uncommitted). Greps over the site for every import of the package.

**Marks.** [code] checked in today's working tree (nachtgestirn has two uncommitted lines, Q-54's "aces" to "filmic" in
comments); [doc] taken from a leitstand document unchecked; [measured] a number from a report, not rerun. No GPU run.

**Counts.** 45 open tasks: 7 P0, 13 P1, 25 P2 [code, counted]. Of the P0s, ng-039 and ng-003 are done, ng-002 half done;
eight more tasks are answered or obsolete (section 2).

## 1. The decision list, renewed

### Already answered by a later decision

The review's seven questions (`tasks/nachtgestirn.md`, "Decisions for Daniel"):

- **Old 1, one default contract with sternenheer.** Answered against the old recommendation (compositor first): Q-04,
  2026-11-28, "`output: "display" | "scene"` on every pass, and one `display` option group [...] The default is
  "display", for now". Settles ng-001 as an adoption task (`format`, `toneMap`, `headroom`, `dither`, `whiteBalance`,
  `darkAdapted` into helldunkel's `DisplayOptions` [code, `display.ts:27`]).
- **Old 2, true or shown directions.** Answered as recommended: Q-19, "only a pass that draws a body at its place
  refracts". Settles ng-005: `direction` is always the true one, the pass lifts (today shown without `refraction`,
  `moon.ts:158-160` [code]).
- **Old 3, the air input.** Answered: Q-19 "the air in dunstkreis"; `API.md` open choice 10, "both sh and ng accepting
  dk's `AirTable` and air texture"; `FRAME.md` R5.2 and section 5, "The air comes from dunstkreis' air texture;
  `refractionTable` stays as a fallback, in degrees; `transmittance` goes". Settles ng-023, and ng-006 by the units.
- **Old 4, the Moon pass as the frame's finisher.** Answered: Q-04 and `FRAME.md` R7.1, a frame is finished once by
  helldunkel's display pass, built in 66c6416 [code]. Settles ng-022. `ngFinish` over every pixel goes in scene output
  (`moon.comp.wgsl:787-809` [code]).
- **Old 5, `./internals` or unexported.** Answered: Q-19, "internals and research helpers are not exported at all".
  `PARAMS_SIZE`, `paramsData`, `TABLES_SIZE`, `tablesData` are off the index already [code, `index.ts`];
  `REFRACTION_SAMPLES` and `UMBRA_SAMPLES` are still public [code].

Decided today and since the review:

- **Q-46**: dunstkreis' shimmer pass stays, nachtgestirn's copy goes, once both are shown to give the same picture.
  How it goes is N3 below.
- **Q-28**: Earth's geometric albedo 0.434, done (ng-045, `orientation.ts:114` [code]).
- **Q-47's rule** (worded for dunstkreis, applied here): figure-only things leave the public API, the site imports them
  from source; what others will use stays. Sets N10.
- **Q-45's shape for the camera** (`update({ camera })`, a shared buffer at creation) and **Q-18** (exposure on the GPU,
  passes never meter) set N4 and N8.
- **2026-11-28, "A small Moon is drawn as a small disc only: the pass covers the disc's bounding box"** (co-012): ng-025
  is decided, its contract is N7.
- **fam-006 and E5**: two encodes before one submit both hold; ng writes its uniform in `encode` (`moon.ts:772`
  [code]): ng-020 is decided, not optional.

### Still open

Numbered N1 to N18 here, to file under the next free Q numbers (Q-58 on today).

#### (a) Claude can decide, each with a recommendation

- **N1 (old 6), the whole 512 to 4K maps on the mirror.** Publish them built. An npm user otherwise falls back to a
  590 MB NASA download and `sharp` [doc]; the mirror already holds the seen 2K to 8K and the whole 8K.
- **N2 (old 7), `"8k"` in `MOON_MAPS` and `MOON_MAPS_WHOLE`.** Yes, made on request, not shipped. `API.md` B3 keys sets up
  to `"8k"`, and the site keeps its own `FINE_MAPS` (`site/.../nachtgestirn/renderer.ts:82` [code]).
- **N3, how the shimmer leaves (Q-46).** All of it leaves nachtgestirn: `MoonParams.shimmer`, `Shimmer`, `shimmerScales`,
  the `NG_LAYER` path, `shimmer.comp.wgsl`. A shimmering Moon is ng's scene output, the Moon alone, through dunstkreis'
  `createShimmerPass`, then composed. Not inlining dk's snippet into ng's pass: that would put dk's `Seeing` into ng's
  params and keep two passes that do it. Cost: a single Moon pass in display output has no shimmer; it is a camera's
  effect for close views. Condition: dk's pass adopts R4's alpha (transmittance) for its input layer in dk's freeze,
  since it takes coverage today (`dunstkreis/src/shimmer.ts`, `encode`'s doc [code]).
- **N4, the camera.** Q-45's shape: `update({ camera })` takes `hz`'s `Camera` in place of `inverseViewProjection`,
  `projectionDistance` and `ev100`; `camera?: GPUBuffer` at creation reads a shared one. The CPU needs the camera
  anyway: `planShadows` replicates the ray on a 24x24 grid, and the box (N7) and the shimmer check do too.
- **N5, the lights.** nachtgestirn binds no `HzLights`: everything it needs at the Moon (the Sun above the air, the
  Earth) is a param, and its light at the observer is dunstkreis' to write. ng's `moonIlluminance()` stays the scalar
  dk's `moonIlluminance` input takes (Q-50).
- **N6, the air.** An `air` texture input, dunstkreis' air table as `createAirTexture` makes it, in the shape sternenheer
  freezes before (stars.ts:95 today [code]); `refraction: RefractionTable | null` stays as the fallback without
  dunstkreis, in degrees (ng-006); the `transmittance` and `horizonZ` params go (the horizon from the air table, or from
  `camera.positionKm.z`); ng's `liftedDirection` and `horizonZ()` leave the public surface (ng-004: dk's
  `liftedDirection(table, direction)` is the one name). Reason: one air, and no param that a caller sets beside it.
- **N7, the box (co-012).** In scene output without a background the pass writes its disc's box only and reports it
  from `update` (`pass.box`, pixels, or null); outside it the target is not written, and the composer takes it as
  `(0, 0, 0, 1)`. With a background, or in display output, it covers the target as today, the pixels outside the box
  taking a plain copy path with no rays. Reason: no usage flags (`COPY_SRC`, `COPY_DST`) enter the API, and the sparse
  case pays for its box only.
- **N8, light as RGB (Q-19, `API.md` C6).** `sunIlluminance: Rgb` replaces `sunIlluminance` plus `sunColor`, default
  `SUN_ILLUMINANCE` times `SUN_COLOR`; `earthshine: Rgb | "auto"`, default `"auto"` from `direction`, `sunDirection`
  and `distanceKm` (ng-012); `earthshineIlluminance(moonPhaseAngle, distanceKm)` takes the Moon's phase angle and
  returns `Rgb` with Earth's color (`NG_EARTHLIGHT`, `moon.comp.wgsl:688` [code], becomes `EARTH_COLOR`). Settles ng-013.
- **N9, the display group.** `output` and `display: DisplayOptions` as dunstkreis has them; night vision and white
  balance in display output only (R7.4; today the linear layer is balanced too, `moon.ts:189-194` [code]); dither by
  helldunkel's blue noise (ng-015); no veil in ng's display output, the Moon's veil being the sky pass' or the display
  pass' (hd-041). `exposureCompensation` stays, the named offset on the disc's own light (R3.3).
- **N10, the figure-only surface leaves** (Q-47's rule), the site importing it from `src`: the `reflectance` option and
  `wgsl.hapke1963` (laws figure, ng Fig. 5; next to Lambert and Oren-Nayar in `site/.../nachtgestirn/laws/`); `filter`
  (no caller passes anything but "anisotropic" [code, grep]); `mapColor` (ng Fig. 7); the detail strip (no user,
  ng-043); `typicalUmbra`, `umbraLightAt`, `UMBRA_SAMPLES`, `REFRACTION_SAMPLES` (the default umbra made lazily,
  ng-044); `mapWidthFor` behind a new `moonMapsFor(discPixels)` (ng-010); `ev100FromLuminance` (helldunkel's; one floor
  question less, hd-047). Stay: `wgsl.reflectance` and `surface`, the orientation and selenographic functions,
  `surfacePoint`, `surfaceCircle` (labels, picking), `refractedSunlight`, the metering functions, the constants. Being
  critical: `hapke1963` is osgHimmel's law, and Q-47 let osgHimmel's air go too; Daniel's veto costs nothing.
- **N11, quality levels (ng-016, F1).** `quality` sets `samples`, `terminatorSamples`, `shadowsFrom`,
  `displacementFrom`, `softShadowsFrom`, `shadowMapTexels`; "medium" is exactly today's defaults, so no default picture
  moves; the raw numbers stay as advanced overrides. Maps stay data the caller picks (`moonMapsFor`).
- **N12, roughness.** One param `roughnessMap: GPUTexture | null` through `update`; `setRoughness` (outside the
  lifecycle, fam-005) and the boolean param `roughness` (a second meaning of the option's name, B4) go.
- **N13, Earth's shadow as given.** The pass takes `umbraKm` and `penumbraKm` from sternzeit's `eclipse.lunar` as they
  are, Danjon's enlargement included, and derives Earth's effective radius from them, so both packages agree by
  construction (ng-046). Today `umbraKm` is never read (D5) and the JSDoc says `penumbraKm` is not read, while it is
  (`moon.ts:87-90` against `:327`, `:403`, `moon.comp.wgsl:351` [code]).
- **N14, `createMoonMaps`.** `meanReflectance` and `meanColor` default to the CGI Moon Kit's 0.396 and its color
  (ng-008, `maps.ts:64` [code]); `loadMoonMaps` closes its bitmaps (ng-026); the URLs built lazily (ng-040, 25
  `new URL` [code]). It compiles its mip, relief and BC1 pipelines blocking (`maps.ts`, `compute()` [code]): stays sync
  per B1 if measured small, else async now, since that change breaks.
- **N15, defaults in the default view (ng-011).** One family value with fam-004 and dunstkreis' risk 6, set in
  dunstkreis' freeze; ng follows. Today the Moon sits at the zenith and the camera looks north at the horizon
  (`moon.ts:287, 298` [code]).
- **N16, `moonEV100`'s `compensation = 1`** becomes `stopsOverMidGray = 1` (ng-014): the site passes 2
  (`sternenheer/renderer.ts:178` [code]), so the parameter is used and only its name misleads.
- **N17, `encode`.** `encode(encoder, target, { background?, timestampWrites? })`, target a texture or a view with its
  size (ng-007, E9); the `background` creation flag goes (R4.4, B4: today a boolean option and a texture in encode,
  `moon.ts:34, 237` [code]); the `depth` slot reserved by the inputs object (co-038, ng-024, M3).
- **N18, the Moon's local adaptation on the GPU.** Today the site computes the disc's `exposureCompensation` from the
  frame's EV100 by helldunkel's `localAdaptation` (`sternenheer/renderer.ts:660` [code]); with the exposure on the GPU
  (Q-18) the CPU only has a late hint. Add later, additive: a strength param, the disc's gain derived in the shader
  from `camera.exposure` and the Moon's own EV100. Nothing reserved now.

#### (b) Only Daniel can decide

- **B1, the disc under night vision in a composed frame** (add to Q-53, which is "preparing"). Today ng shifts the
  composed light by its true luminance and then applies the disc's gain, so a locally adapted full Moon keeps its
  colors (`moon.comp.wgsl:794-798` [code]). In the frame, helldunkel's display pass sees the disc's light after the gain:
  a disc dimmed by local adaptation reads as mesopic and turns bluish. Options: accept it; or keep a Moon in scene output
  without the gain under night vision. Pictures: the hero's night with the gibbous Moon 27° up (sh-063's reference
  moment) and ng Fig. 15 at a quarter Moon zoomed, each (i) today, (ii) through helldunkel's display pass with the gain,
  (iii) without the gain.
- **B2, the shimmer's look, only if dunstkreis' and nachtgestirn's passes differ** (Q-46's condition). The two take
  different inputs: ng `r0`, `aperture`, `wind` with Kasten and Young's airmass and Bennett's bend (`moon.ts:134-145`
  [code]), dk `Seeing` and its air table. If, with matched inputs, they differ visibly, which is right is a question of
  the look. Pictures: dk's Shimmer figure (from `dunstkreis.mdx:47`) and ng Fig. 2 at the Moon 2°, 10° and 40° up, r0
  0.1 m, aperture 0.1 m, one clock, both passes side by side and a difference image.

## 2. The freeze pass' scope

### Prerequisites, outside nachtgestirn

1. **fam-020, the `hz` source** (P0): being built now, uncommitted: `reisszeug/hz.ts` (270 lines: `Camera`, `Lights`,
   `cameraData`, `lightsData`, `skyCamera`, `cameraRay`, `projectDirection`), `hz.wgsl` (120 lines: `HzCamera`,
   `HzLights`, `hzProjectRay`, `hzCameraRay`), `dunstkreis/tests/hz.spec.ts` [code]. ng's `./wgsl` re-exports dk's
   `camera` today (`wgsl/index.ts`, A4 [code]); it becomes `hz`, and `planShadows` takes `cameraRay`.
2. **dunstkreis' freeze** (Q-40 to Q-50): the air table's layout frozen (dk plan, risk 2), which ng's shader then
   bundles; the shimmer pass with E3's target, the camera and R4's alpha (N3); the default directions (N15).
3. **sternenheer's freeze** (next in M2): the shape of the `air` and `seeing` inputs, `background` as an encode input
   (sh-004) and the occluder's fate (sh-005, sh-028). With R4's alpha (1 minus coverage) and the composing pass'
   `moon.rgb + moon.a * stars.rgb` the stars behind the disc are dimmed exactly, so ng-021's `behind` input is not
   needed and the occluder is redundant in a composed frame [doc, FRAME R5]. ng follows whatever sternenheer freezes.
4. **helldunkel**: `DisplayOptions` and `DisplayFormat` exist [code, `display.ts:12, 27`]; hd-047's floor is moot if
   ng's `ev100FromLuminance` leaves (N10).

### In the one breaking pass, in this order

1. **Measure and picture before** (idle GPU, under the lock): ng's bench (`bench.json` is of 2026-11-21, with the 1303 px
   anomaly, ng-028 [doc]), the hero's sparse frame (the Moon 0.25 ms [measured, co-001]); reference pictures of ng Figs.
   1, 2, 11, 13, 14, 15, dk's Shimmer figure and the hero by night; B2's shimmer comparison; the blocking compile of
   `createMoonMaps` (N14).
2. **Removals**: N10's list; N3's shimmer; `liftedDirection`, `horizonZ` (N6); `setRoughness` (N12); the `background`
   flag (N17); dk's `camera` from `./wgsl`; `console.warn` (`moon.ts:464`, E10 [code]). The empty `research/` is
   untracked, a local delete (ng-019).
3. **Units and light**: `RefractionTable` in degrees (ng-006; today radians, `orientation.ts:187-199`, and the pass
   takes `Math.sin(refraction.horizon)`, `moon.ts:361` [code]); N8's RGB light; N16's name.
4. **The contract, co-009**: `output` and `display` (N9); alpha 1 minus coverage (R4.3; coverage today, `ngFinish`
   [code]); no white balance, night vision, tone map or dither in scene output; the camera (N4), exposure read from
   `camera.exposure` in the shader (today packed on the CPU from `ev100`, `moon.ts:360` [code]); true directions (ng-005);
   the air texture with the fallback table (N6); the box (N7).
5. **Lifecycle**: `update(params, encoder?): boolean`, everything written there, nothing in `encode` (ng-020); the
   shadow plan and the detail move from `encode` into `update` (they need `camera.size`); N17's `encode`; `destroy()`
   idempotent, later calls throwing (E7); bind groups cached (ng-027, cheap with the rest); N11's quality;
   `nachtgestirnRequirements` (E11; the inputs layout binds 14 entries with 9 sampled textures and 3 samplers,
   `moon.ts:507-525` [code], within the default limits of 16 textures, fewer once the detail strip and shimmer go).
6. **Maps**: N1, N2, N14; `maps/LICENSE.md` (ng-038, rel-038); the formats stated (risk 1).
7. **Docs and the lock**: README in G2's order, Quick start on defaults, "up to three passes" (ng-035), `onReady`; one
   orientation recipe (ng-036); JSDoc on every export (ng-037, ng-033); the surface snapshot test (as sternzeit's
   `tests/surface.spec.ts`; ng has `dist-types.spec.ts` only [code]); `planShadows` and `shadowsHold` tests (ng-029); GPU
   contract tests for alpha, two encodes, the box, `destroy` (part of ng-031).
8. **The site, the benches and the chapters follow** (section 4), a commit of its own.

### After the freeze, additive

The fused part `ngMoonAt` (co-013, M3); the depth input (co-038, ng-024, M3); N18's local adaptation on the GPU;
`report()`, `memoryBytes`, the timer (fam-018); the rest of ng-031 and ng-032's GPU tests; ng-030's value tests; the bench
rerun on an idle GPU (ng-028, ngc-001); the packed-tarball CI job (ng-041, a release task); the Moon chapter's
renderer reading the air table instead of tracing (co-030, co-036; the site, not the package).

### Obsolete or answered

ng-039 (fam-014, 551cacb: no d.ts imports a chunk, `tests/dist-types.spec.ts` [code]); ng-003 (renamed, 54f4732
[code]); ng-019 (untracked, empty [code]); ng-021 (R4, R5); ng-022 (R7, 66c6416); ng-023 (Q-19, R5.2); ng-013 (N8);
ng-034 (N3); ng-043 (N10); ng-045 (done); ng-002 (N10 finishes it).

### Larger than it looks

- **The finisher's role on the site.** Every ng figure and the stars' and hero's frames end in ng's pass with
  `background: true` (`nachtgestirn/renderer.ts:479-492`, `sternenheer/renderer.ts:459-465`, `sternenheer/passes.ts:220-226`
  [code]). Scene output moves their finish to helldunkel's display pass (hd-045), in every figure at once.
- **Night vision with the gain** (B1): it changes the hero's and ng Fig. 15's night pictures unless decided.
- **The stars' quality bar.** The reference views include a gibbous Moon [doc, sh-063]: with R4's alpha the stars at the
  disc's limb are dimmed by coverage, not cut by the hard occluder (sh-028), so that reference picture changes at the
  limb. Wanted, but compared and shown, not silent.
- **The air in the shader.** `ngBend`, `ngUnbend`, `ngTransmittance` read ng's own 32-entry table
  (`moon.comp.wgsl:294-323` [code]); the GPU path bundles dk's air lookups, and the fallback keeps the old one: two code
  paths, one result, to be tested against each other at 0.5°, 2°, 10° and from 408 km.
- **The shadow plan in `update`.** `planShadows` takes the target's size and runs in `encode` (`moon.ts:740-748`
  [code]); moving it needs `camera.size` and changes when the shadow map is remade.
- **The shimmer leaving** touches dk's chapter (its Shimmer figure runs ng's pass, `dunstkreis.mdx:47`, and its code
  example at 585-599), ng's `shimmerThrough` (`nachtgestirn/renderer.ts:111`) and the photo figure.

## 3. Risks: expensive to change after 1.0, no task yet

1. **The map files as public surface.** File names `moon-{color,height,roughness}[-seen]-{512,1k,2k,4k}.webp`, the keys
   of `MOON_MAPS`, `MOON_MAPS_WHOLE`, `MOON_ROUGHNESS` [code]; the heights' encoding (LOLA's 16-bit half meters offset by
   20,000, red the high byte, green the low, `maps.ts:37-38` [code]); the roughness' (median slope in tenths of a
   degree, Hurst 0.5 to 1 over 0 to 255); the calibration 0.396 and the mean color (`maps.ts:47-50`); the CLI
   `data maps --size --whole --out`; `assets.json` and the mirror's URLs. Anyone hosting their own maps depends on them.
   A move to KTX2 or BC7 files, finer heights or another layout after 1.0 breaks. Proposed: the README's Data section
   states them as API, a test decodes known texels, a new format is a new key, refreshed data a minor (Q-19).
2. **The reflectance law's signature.** `fn ngReflectance(mu0: f32, mu: f32, cosG: f32) -> f32`, luminance over
   illuminance for normal albedo 1, scalar [code, `reflectance.wgsl:43`]. A law by wavelength, or with Hapke's
   parameters from a map per texel, needs other inputs. If the `reflectance` option stayed public, its signature would
   freeze; with N10 only `wgsl.reflectance` freezes. Its JSDoc says "gray, per normal albedo", and any later law is a
   new name.
3. **The fast and the precise path as one API.** The pass, the fused part of M3, the quality levels and R12's precise
   mode must all take one `MoonParams`. The part's input block becomes public ABI when it comes (A6). A param the part
   cannot honor (shadows, displacement, the eclipse's table) would be silently ignored there (D5). Proposed: the
   freeze marks each param "pass only" or "both" in its JSDoc, and the part, when it comes, throws on a pass-only one.
   The GPU air and the CPU fallback (N6) are the second pair: one test that they agree.
4. **The camera and the lights.** A pass made with a shared `camera` buffer still needs the camera on the CPU (N4); if
   that is not in `update`'s type from the start, adding it later is a break. ng reads no lights (N5): if a later
   feature needs them (the Moon's light from dunstkreis' moon table for the earthshine's own sky, say), a `lights`
   input is additive, but only if nothing in the params duplicates what lights hold.
5. **The display step.** ng's display output inlines helldunkel's finish at build time. Q-53 (the rods) and helldunkel's
   gamut mapping change ng's display pictures on rebuild; one version for all (Q-12) keeps them in step, but ng's
   display output must stay exactly helldunkel's finish minus the veil, tested by one picture through both.
6. **The shimmer's owner.** dunstkreis (Q-46). If dk freezes its shimmer pass with coverage in alpha, a Moon in scene
   output (transmittance in alpha) cannot feed it without a conversion pass: decide R4 for dk's input layer in dk's
   freeze (prerequisite 2).
7. **Metering.** `moonEV100`, `meanLuminance`, `phaseLaw`, `moonIlluminance` are Allen's phase law over the geometric
   albedo; the disc is Hapke's law over the maps [code]. dk's moonlit sky takes `moonIlluminance` (Q-50), so sky and
   disc may disagree, by an amount not measured. Changing either after 1.0 moves pictures.
   Proposed: state `moonIlluminance` as the reference for the light and test it against the disc's integral.
8. **`EarthShadow`.** `moonCenterKm` geocentric in ENU, the radii as sternzeit gives them (N13), `refracted` 64 entries
   of four floats from `refractedSunlight` [code]; with `UMBRA_SAMPLES` unexported, the table is opaque: say so.
9. **Defaults as behavior.** `earthshine: "auto"` (N8) and the default directions (N15) set pictures; changing them later
   changes users' frames.

### The height range, 0 to 408 km

ng has one observer function, `horizonZ(heightM)`, tested at 1 m and 10 km only (`orientation.spec.ts:109-111` [code]);
it leaves with N6. `refractionTable` and `liftedDirection` are tested with Bennett's refraction from the ground only
(`orientation.spec.ts:127-162` [code]), never from orbit; `refractionTable`'s bisection searches 5° above the true
altitude, which should hold for a ray grazing the air from orbit, bent about twice what it is on the ground (recalled, not checked). The pass
assumes the observer on Earth's surface for earthshine's direction (`moon.ts:348` [code]), 0.06° off from 408 km:
take `camera.positionKm.z`. The freeze adds the fallback table, the air texture path and the box at 1 m, 10 km and
408 km to the tests.

## 4. What the site must follow

The site imports the package's source through aliases (`site/astro.config.mjs:72-73` [code]); the raster bench imports
the built `dist` [doc]. 29 files outside the package import it [code, grep], plus the figures that reach it through the
Moon chapter's renderer:

| Where | Files | Lines | What changes |
|---|---|---|---|
| `site/src/components/nachtgestirn/renderer.ts` | 1 | 805 | the camera, `output` and `display`, alpha, air texture, laws and filter from `src`, no shimmer |
| the frames: `sternenheer/renderer.ts`, `sternenheer/passes.ts` (hero, stars, photos, gewoelk labs, grading) | 2 | 772, 457 | scene output, helldunkel's display pass as the finish, `moonMapsFor`, dk's `liftedDirection` |
| the shimmer: `nachtgestirn/shimmer.ts`, `dunstkreis.mdx` | 2 | 416, 764 | dk's shimmer pass on ng's scene output |
| figure files importing the package: `rising`, `orientale`, `tycho`, `umbralight`, `globe`, `laws`, `configurator`, `shadow`, `surface`, `earthshine`, `softshadows`, `moonface`, `photo`, `tiles`, `measured`, `phases`, `maps`, `bench`, `dunstkreis/grading` | 19 | some 5,000 | renamed or unexported names (`horizonZ`, `liftedDirection`, `mapWidthFor`, `ev100FromLuminance`, `typicalUmbra`, `umbraLightAt`), `moonEV100`'s parameter, the configurator's code listing |
| `.bench/` (bench, bspline, budget, check) | 4 | 315 | as above; `check.mjs` reads `wgsl/internal.ts` |
| chapter `nachtgestirn.mdx` | 1 | 627 | the quick start (`createMoonPass` at 104), the examples with `refractionTable` and `earthshineIlluminance` |
| bench `site/scripts/raster/frame.mjs` | 1 | 598 | built `dist`: `refractionTable` in degrees, `SUN_ILLUMINANCE` with color, the camera |
| `site/tests/nachtgestirn.spec.ts` | 1 | 65 | not read; names no import of the package |

## 5. Brief for the implementing agent

To send once dunstkreis and sternenheer are frozen, `hz` is committed, and Daniel has answered B1 (B2 only if raised).

**Goal.** Freeze `@himmelszelt/nachtgestirn`'s public API in one breaking pass: every open P0 of
`leitstand/tasks/nachtgestirn.md`, the frame contract as it concerns the Moon (co-009: R1 to R5, R7, R11), `API.md`'s
rules and freeze checklist, and N1 to N17 and B1 of `leitstand/reviews/2026-11-29-nachtgestirn-freeze-plan.md`. The site,
the benches and both chapters that use it follow in the same pass. Pictures stay as they are, except where an answer
changes them on purpose (B1, the limb of the stars' gibbous Moon reference).

**Read first.** `CLAUDE.md`; `leitstand/API.md`, `FRAME.md`, `DECISIONS.md` (newest first); this plan; the ng task file;
the dunstkreis and sternenheer freeze commits and their reports, whose shapes ng follows (camera, air, `background`,
`display`); `reisszeug/hz.ts` and `hz.wgsl`; helldunkel's `display.ts`; dunstkreis' `shimmer.ts` and `air.ts`.

**Order.** As section 2: (1) baselines and pictures, the shimmer comparison; (2) removals; (3) units and light; (4) the
contract; (5) lifecycle; (6) maps; (7) docs, the surface snapshot test; (8) the site, the benches, the chapters. Steps 1
to 7 may be one commit for the package, step 8 another.

**Limits.**
- No commit, no staging without Daniel's word in the moment; only `leitstand/` may be committed by Claude. Check the
  index first: other agents stage files too.
- Additive work stays out: the fused part, the depth input, the local adaptation on the GPU, `report()` and the timer.
  Reserve their shapes (the inputs object of `encode`, "pass only" in the params' JSDoc); do not build them.
- The stars with the Milky Way are the quality bar: their 21 reference views may change only at the Moon's limb, shown.
- True directions in, degrees in TypeScript, radians in WGSL, lengths with `Km` or `M`; observer functions hold from 0
  to 408 km. Compute passes only; no `writeBuffer` in `encode`; nothing at module scope beyond literals.
- No em dashes; one-line comments where they fit 120 columns, only where the code cannot say it.
- GPU work under the lock (`flock <scratchpad>/gpu.lock ...`), numbers from an idle GPU only, under 15 % is noise.
  Render on demand on the site. Stop any dev server you start, and only those; never the owner's on 4321.
- Nothing about the project to outside services.

**Verification.**
- `pnpm typecheck`, `pnpm lint`, `pnpm -C packages/nachtgestirn test` and `test:gpu` after every WGSL change, the
  `dist-types` spec and the new surface snapshot; sternenheer's and dunstkreis' GPU tests (the shimmer, the stars'
  references).
- New tests: two encodes before one submit, the box with and without a background, alpha as 1 minus coverage,
  `destroy` twice and a call after it, the GPU air against the fallback table at 1 m, 10 km and 408 km, `planShadows`.
- `pnpm -C site check`; ng Figs. 1, 2, 11, 13, 14, 15, dk's Shimmer figure and the hero by night compared as pictures
  before and after, at the same moments.
- ng's bench before and after: the Moon at 8, 162, 651 and 2607 px at 2560x1440, defaults and "high", the box's saving.
- Report into `leitstand/reviews/`: the surface snapshot's diff, the numbers, what was left; tick the tasks; update
  `status.json`'s nachtgestirn cells.

**Model.** Fable 5.2 at medium: the contract's adoption runs through the shader (alpha, exposure, air, the box) and
the earlier freezes were Fable's (their co-author lines [code]). Opus 5.5 at medium would do for steps 2, 6, 7 and 8 alone.

## Not determined

- Whether dunstkreis' and nachtgestirn's shimmer give the same picture (Q-46's condition, B2): not run.
- The blocking compile time of `createMoonMaps`' pipelines (N14) and the box's saving (N7): not measured.
- Whether helldunkel's display pass on the composed frame turns a locally adapted disc blue (B1): argued from the code,
  not pictured.
- The 1303 px anomaly of the bench (ng-028) [doc], and whether the bench's numbers hold on an idle GPU.
- `refractionTable` and `liftedDirection` from orbit with dunstkreis' `refractionAngle`: untested.
- How sternenheer freezes `air`, `seeing` and the occluder: ng's N6 and N17 follow it, so they may shift.
- Which of the site's figures reach the pass through `nachtgestirn/renderer.ts` beyond those importing it directly: I
  counted the importers, not every figure's code path.
