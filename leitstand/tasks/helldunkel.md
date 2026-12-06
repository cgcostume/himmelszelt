# helldunkel tasks

From `reviews/2026-11-28-api-helldunkel.md`; the number in brackets at a task's end is the finding there.

## API

- [x] **hd-001** [P0] Move the pass strings `meter` and `meterSource` out of `./wgsl` (`wgsl/index.ts:6-80`) (10.P0.1)
      Done 2026-11-28: public snippets through `./wgsl` only, the rest in `src/wgsl/internal.ts`.
      Import them internally; public, they freeze binding numbers and struct layouts that nobody outside uses.
      Needs decision D1.
- [x] **hd-002** [P0] Rename WGSL `hdWhiteBalance` to `hdApplyWhiteBalance`, merge `hdWhiteBalanceFor`/`By` into `hdWhiteBalanceMatrix` (10.P0.2)
      Done 2026-11-28 (54f4732): `hdApplyWhiteBalance`, `hdWhiteBalanceMatrix(white, degree)`; eleven users renamed in dk, gw, ng, sh and the site.
      `whitebalance.wgsl:18, 24, 30`. TS keeps `whiteBalance` (builds) and `applyWhiteBalance` (`white.ts:87, 110`), so
      both languages use one meaning per name. Breaks dunstkreis, gewoelk, sternenheer, nachtgestirn shaders.
- [x] **hd-003** [P1] Export `TONE_CURVE_IDS` and WGSL `hdToneMap(exposed, curve, headroom)` with `HD_TONE_*` constants (`index.ts:31`) (10.P1.1)
      Done 2026-11-28 (d16cbe3): `TONE_CURVE_IDS`, WGSL `hdToneMap` and `HD_TONE_*`. The copies elsewhere are not replaced yet (fam-010).
      Replaces 13 copies of the id map and about 14 WGSL switches across dunstkreis, gewoelk, nachtgestirn, sternenheer
      and the site (sec. 4 lists them).
- [x] **hd-004** [P1] Add `createDisplayPass(device)` with `encode(encoder, exposed, target, { toneCurve, headroom, dither })` (10.P1.2)
      Done 2026-11-29 (66c6416): `createDisplayPass`, white balance and night vision as one step, the cones' share
      balanced and the rods' not, then curve, dither, store. The veil (hd-041) waits for the `hz` camera (fam-020).
      Any storage format; lifts `site/src/components/scene/display.ts`. Whether HDR canvas setup
      (`site/src/components/dunstkreis/atmosphere.ts:59-99`) comes along is part of the decision. Needs decision D4.
- [x] **hd-005** [P1] Add `hdToneMapAgxHdr` and `hdToneMapAcesHdr`, or document AgX and ACES as SDR only (`tonemap.wgsl:68, 76`) (10.P1.8)
      Done 2026-11-28 (d16cbe3): no HDR variants exist, AgX and ACES documented as SDR only; `hdToneMap` ignores the headroom for them.
      Today they silently ignore a headroom on HDR output.
- [x] **hd-006** [P1] Make meter reads independent of the last encode: return the averaging, or take `readLuminance(average?)` (10.P1.10)
      Done 2026-11-28 (d16cbe3): `readLuminance(average?)`, `readEV100(average?)` with `lowLight`; no state from the last encode.
      `meter.ts:172-173, 203, 276`: hidden state between two calls.
- [x] **hd-007** [P1] Dropped, bloom removed: Change bloom to `encode(encoder, source, target, { strength })` like the meter's options object (`bloom.ts:32`) (10.P1.11)
      Must happen before the freeze; breaks positional callers.
- [x] **hd-008** [P2] Clamp `ev100FromLuminance(0)` at a floor such as `METER_LOWEST_STOP`, or document -Infinity (`exposure.ts:15`) (10.P2.3)
      The site guards by hand (`hdri.ts:295`).
      The floor is 2^-32 here since the freeze, in TypeScript and WGSL; what is left is nachtgestirn's 1e-6 (hd-047).
- [x] **hd-009** [P2] Return `Readonly<Uint8Array>` from `blueNoiseData()` (`bluenoise.ts:13`) (10.P2.4)
      Done 2026-11-29 in the hardening pass (f237629).
- [x] **hd-010** [P2] Document the angle rule (CIE glare in degrees, meter focus in radians) or offer radians for glare (10.P2.7)
      `meter.ts:94` vs `glare.ts:9`.
      Done 2026-11-29 in the hardening pass (f237629).
- [x] **hd-011** [P2] Add `meterFocusFromFov(direction, fov, "center" | "spot")`, lifted from the site (`hdri.ts:243-257`) (10.P2.13)
      Done 2026-11-29 in the hardening pass (f237629).
- [x] **hd-012** [P2] Apply one middle gray to every curve, or document ACES and clip on the camera convention (`tonemap.wgsl:26, 70`) (sec. 3)
      Neutral and AgX multiply by `HD_MIDDLE_GRAY_GAIN` 1.728, ACES and clip do not: 0.79 stops apart.
      Needs decision D2.
      Closed 2026-11-29: settled by the freeze, the one gain on every curve.
- [x] **hd-013** [P2] Keep `SUN_WHITE` and `MOON_WHITE` here or move them to dunstkreis and nachtgestirn (`white.ts:32, 40`) (sec. 4)
      Includes where the site's Sun-to-Moon auto white (`site/src/components/white.ts:93-117`) goes. Needs decision D6.
      Closed 2026-11-29: settled by the freeze, the whites stay here.
- [x] **hd-014** [P2] Set the meter's `lowLight` default to the chosen camera or eye convention (`meter.ts:113`) (sec. 5)
      Off is right for a camera, wrong for the "night stays dark" goal the README sells. Needs decision D5.
- [x] **hd-015** [P2] Give `MeterReading.adapt` defaults for `toBrighter` and `toDarker` (`meter.ts:115`) (sec. 5)
      Done 2026-11-29 in the hardening pass (f237629).
- [x] **hd-049** [P0] Night vision before 1.0: model-neutral public names, and the rod model against Jensen's blend on the night pictures (Q-53)
      State of the art check 2026-11-29, finding 1. The fade of color is defensible; the single blue and the names tied to it are not.
      Done 2026-11-29 (Q-53): `nightVision` with "wanat-mantiuk" (default), "kirk-obrien" (gated to CIE's mesopic range), "jensen"; through dk, sh, ng and the site. Report: `reviews/2026-11-29-night-vision-built.md`.
- [x] **hd-050** [P1] The tone curve `"aces"` renamed, if Q-54 says so; "after Khronos" for the neutral curve with its two deviations (finding 2)
      Done 2026-11-29 (Q-54): `"filmic"`, no alias; Neutral "after Khronos PBR Neutral" with its two departures.
- [x] **hd-051** [P1] Dither: black stays black (12.5 % of black pixels land on code 1 today), after Gjoel 2016; the README's and docstrings' overstated claims corrected (findings 3 to 5)
      Given to the hardening pass 2026-11-29.
      Done 2026-11-29 in the hardening pass (f237629).
- [ ] **hd-052** [P2] After 1.0, additive: dither levels for a 10-bit float target, gamut mapping off by default, GT7's curve, an HDR AgX once one exists (findings 2, 4, 6)
- [x] **hd-053** [P1] The meter ignores `focus` on a 2d source and `mask` on a cube without a word: throw, as the family rule has it (found in hardening; a behavior change)
      Done 2026-11-29, one GPU test for both.
- [x] **hd-054** [P2] A named type for a focus in degrees, as `meterFocusFromFov` returns it (additive)
      Done 2026-12-05: `MeterFocus` is that type since `MeterFocusRadians` left; `meterFocusFromFov` now returns `MeterFocus` by name. Typecheck and dist-types test clean.
- [ ] **hd-055** [P2] AgX's fit tops out at 0.9986, not white: Wrensch's polynomial as published, now pinned by a test; leave or correct
      Recommended 2026-12-05: leave. White tops out at 0.99841, 0.99863, 0.99864 (codes 254.59 to 254.65), stored as 255 without dither; with dither some 36 to 41 % of saturated pixels show 254. Report `reviews/2026-12-05-helldunkel-fixes.md`.

## Quality

- [x] **hd-016** [P2] Compile the meter's module once with two entry points (`meter.ts:149, 157`) (10.P2.1)
      Done 2026-11-29 in the hardening pass (f237629).

## Correctness

- [x] **hd-017** [P1] Stop two encodes per submit sharing the last params: a uniform ring per pass, or throw on a second (10.P1.3)
      Done 2026-11-28 (d16cbe3): a ring of 64 uniform slots bound by dynamic offset, never restarted; bind groups cached by source and mask, so a reading a frame creates no objects. Tested with four readings before one submit and 70 across the wrap.
      `meter.ts:216` writes uniforms with `queue.writeBuffer` inside `encode`.
- [x] **hd-018** [P1] Add `MeterPassOptions.cubified` and weight by `rbSphereFromCube`'s Jacobian (`wgsl/index.ts:24-48`) (10.P1.5)
      Done 2026-11-29 (66c6416).
      The cube meter assumes plain cube maps; rundbild and dunstkreis write cubified ones.
- [x] **hd-019** [P1] Chain concurrent `readHistogram` calls internally on the shared staging buffer (`meter.ts:134, 179`) (10.P1.9)
      Done 2026-11-28 (d16cbe3): a pool of staging buffers, each call copies the counts at once and reads its own.
      The site serializes by hand (`site/src/components/environment/hdri.ts:261-300`).
- [x] **hd-020** [P2] Dropped, bloom removed: Defer destroying bloom chains on resize, or cache them per size (`bloom.ts:62-65`) (10.P2.5)
      A pending encoder may still use the old chains; alternating sizes thrash.

## Composable

- [x] **hd-021** [P1] Add `MeterReading.scale` (source units per cd/m²), applied in resolve and `readEV100` (`meter.ts:102-116`) (10.P1.4)
      Done 2026-11-29 (66c6416). As `MeterReading.exposure`, one name with the display pass.
      A renderer storing pre-exposed light, as any f16 sky must, gets a relative EV100 today.
- [x] **hd-022** [P1] Export a binding-free `meterResult` snippet declaring `HdMeterResult`, padded to 16 bytes (`meter.comp.wgsl:31-35`) (10.P1.6)
      Done 2026-11-29 (66c6416).
- [x] **hd-023** [P1] Add WGSL `hdExposureFromEV100` and `hdEV100FromLuminance` to `exposure.wgsl` (10.P1.7)
      Done 2026-11-28 (d16cbe3): tested against the TypeScript functions from EV100 -6 to 20.
      dunstkreis re-derives 1 / (1.2 · 2^EV) twice (`sky.comp.wgsl:42`, `aerialapply.comp.wgsl:27`).
- [x] **hd-024** [P2] Accept a cube view in the meter, or document core only: a `2d-array` view of a cube fails compat mode (10.P2.2)
      `meter.ts:246`.
      Recommended by the hardening pass: document "core only" for 1.0, a cube view as a later addition.
      Done 2026-12-05 as documented: `MeterPass.encode`'s JSDoc and the README's device requirements say it; a cube view stays a 1.x addition.
- [x] **hd-025** [P2] State the rule for inlined `hd` snippets when helldunkel and a bundling package differ in version (sec. 7)
      dunstkreis 1.0 ships helldunkel 1.0's curves; concatenating with helldunkel 1.1 duplicates `hd` definitions.
      Needs decision D7.
      Done 2026-12-05: the README's "Units and conventions" states D7's rule (only helldunkel exports its snippets, the others inline them, one version for all).

## Scalable

- [x] **hd-026** [P2] Add a per-frame meter variant: luminance only, workgroup-local 2048-bin histogram, then merge (10.P2.12)
      The current meter costs 1.2 ms at 4K from 5 global atomics per texel. Needs decision D9.
      Closed 2026-11-29: superseded by the fast meter of the freeze, 0.016 ms.
- [x] **hd-027** [P2] Check the tone curve bench: 7.4x the time from 1080p to 2160p for 4x the pixels (sec. 6)
      Explained 2026-11-29: no fault of the pass. Run back to back on one source, 1080p is served from the GPU's cache (0.019 ms) and 2160p is not (0.151 ms); with a ring of six sources it is 0.039 and 0.152 ms, 3.9 times for 4 times the pixels. The site's bench should rotate its sources or say what it measures.

## Tests

- [x] **hd-028** [P2] Test AgX, ACES, clip and the HDR variants numerically, and `hdDither`, `hdDitherBy`, `hdBayer`, `hdBlueNoise` (sec. 9)
      Done 2026-11-29 in the hardening pass (f237629).
- [x] **hd-029** [P2] Dropped, bloom removed: Test bloom options (`levels`, `radius`, `ceiling`, `karis`) and odd source sizes (sec. 9)
- [x] **hd-030** [P2] Test meter `focus` on a cube, `2d` with `percentiles` on the GPU, and two encodes in one encoder (sec. 9)
      Done 2026-11-29 in the hardening pass (f237629).
- [x] **hd-031** [P2] Test `hdVeil` against `veilingGlare` (sec. 9)
      Done 2026-11-29 in the hardening pass (f237629).
- [x] **hd-032** [P2] Pin the meter's cube face table and equirectangular layout to rundbild's `wgsl.cube` and `wgsl.panorama` (sec. 4)
      The cubified layout is pinned to rundbild's already; the face table and the equirectangular layout once rundbild exports them.
      Done 2026-12-05: the panorama's direction moved into `hdMeterPanoramaDirection`, and a GPU test runs it and `hdMeterCubePoint` against rundbild's `rbPanoramaDirection(RB_EQUIRECTANGULAR, ...)` and `rbCubePointAt` at 66 points, within 1e-6. 74 GPU tests pass.

## Sources

- [x] **hd-033** [P2] Add the year to the Krawczyk et al. citation (`exposure.ts:21`; README has 2005) (sec. 8)
      Done 2026-11-29 in the hardening pass (f237629).

## Docs

- [x] **hd-034** [P1] State in the `ToneCurve` JSDoc and README that curves return sRGB-encoded values (`tonemap.wgsl:1-2`) (10.P1.12)
      Done 2026-11-28 (d16cbe3). Finding: AgX is display-encoded by its fit, whose reference decodes with a power of 2.2, so only about sRGB; the docs say so.
      A renderer on a `*-srgb` target double-encodes. Linear-output variants instead need decision D3.
- [x] **hd-035** [P2] Dropped, bloom removed: Document the bloom's clamp of the image to 1e4 exposed in the `BloomPass` JSDoc (`bloom.comp.wgsl:124`) (10.P2.6)
- [x] **hd-036** [P2] Document `maxSize` for large meter sources: fixed-point weight degrades past ~8K x 4K (`meter.ts:225`) (10.P2.8)
      Done 2026-11-29 in the hardening pass (f237629).
- [x] **hd-037** [P2] Add to the README: `meteredLuminance`, `METER_*`, `counts`, `lowLight`, `coneShare`, `hdEncodeSrgb*` (10.P2.9)
      Also that AgX and ACES have no HDR variant.
      Done 2026-11-29 in the hardening pass (f237629).
- [x] **hd-038** [P2] Add JSDoc to `MeterPassOptions`, its `destroy`, `MeterHistogram` fields, WGSL exports (10.P2.10)
      `meter.ts:83`; the WGSL string exports have only the module comment (`wgsl/index.ts:1-5`).
      Done 2026-11-29 in the hardening pass (f237629).
- [x] **hd-039** [P2] Document that each bundling package keeps its own `blueNoiseTexture` cache, 4 KB per copy (10.P2.11)
      Done 2026-11-29 in the hardening pass (f237629).

## Licenses

- [x] **hd-040** [P2] Check and state the licenses of the AgX fit and of Khronos' PBR Neutral reference code (sec. 8)
      Done 2026-11-29 in the hardening pass (f237629).

## Glows

- [ ] **hd-041** [P0] The display pass draws the veil for a list of sources: direction, illuminance at the eye, and what stands in front
      Q-67, Daniel 2026-11-29: the Moon's disc keeps its color in a composed frame. The same list of sources carries each one's local dimming, and night vision judges a pixel by its light before that dimming (the disc cannot be written undimmed: at a night's exposure it would pass a half float's range). FRAME R7 gets the sentence. After the night vision models land.
      Sun and Moon today, any bright source later. Today dunstkreis' sky pass applies `hdVeil` itself, under the
      clouds and without knowing what hides the source; in scene output it no longer does (FRAME.md R7, co-007).
      What stands in front: the clouds' transmittance towards the source (gw-055), geometry by a depth test, the
      Moon over the Sun in an eclipse. A single pass with `output: "display"` keeps drawing its own veil.

## Decisions for Daniel

**Answered by Daniel on 2026-11-28 and 29**, with the word that it must behave correctly and the same everywhere:
1 was done with fam-001 (pass shaders are internal). 2 yes: one middle gray for every curve. 3 yes: curve and sRGB
encoding stay one function, and the docs say so. 4 yes (co-006): helldunkel owns the display pass. 5 waits for the
night metering (sh-064). 6 yes: the whites stay here, the blend between them moves to the composing entry point. 7: a
snippet is exported only by its owner, the others inline it into internal pass shaders only; with one version for all
packages no skew is left; the rule goes into `API.md` and the freeze checks it. 8: gamut mapping and Display P3 are
1.x additions. 9 is replaced by hd-043 and hd-044.

1. Take the pass WGSL out of the public `./wgsl` for 1.0, or keep it as a documented, frozen layout? Recommended: take
   it out, since nobody outside uses it and public it freezes binding numbers and struct layouts.
2. One middle gray for every curve, or keep ACES on the camera convention? Recommended: one middle gray, since today the
   same EV100 shows 0.79 stops brighter on two of the four curves.
3. Keep curves as "curve plus sRGB encoding" in one function, or split curve and encode? Recommended: keep them combined
   and document it, since AgX's fit is encoded by construction.
4. Should helldunkel own a display pass and the HDR canvas setup, or stay shader-only for display? Recommended: own the
   display pass, since the package ends one step short of pixels.
5. `lowLight` default: camera (off) or eye (on)? No recommendation; the report finds each right for one of two goals.
6. `SUN_WHITE` and `MOON_WHITE` here or in dunstkreis and nachtgestirn, and whose is the site's auto white? Recommended:
   keep the whites here, since those packages already read them from helldunkel; the auto white is arguably dunstkreis'.
7. Version skew of inlined snippets: which copy wins when a user concatenates helldunkel and dunstkreis at different
   versions? No recommendation.
8. Is 1.0 blocked on gamut mapping and Display P3, or are they 1.x additions? No recommendation.
9. A cheap per-frame meter in 1.0, or leave per-frame metering to dunstkreis' sky meter? Recommended: leave it for 1.x,
   since the report ranks it P2 and the meter is documented for occasional readings.

## Figure-only cost

- [x] **hd-042** [P0] The meter counts five histograms a texel and resolves one: an override `HD_METER_CHANNELS`, the site asking for all five
      Four of five atomic adds per texel and 32 of the 40 KB of counts serve two figures. Audit: `reviews/2026-11-28-illustration-only-features.md`.
      Measured 2026-11-28 under Dawn, A/B in one process: one histogram is 49.5 % faster at 1920x1080 (0.860 to
      0.435 ms), 65.9 % at 4096x2048 (2.605 to 0.889 ms), 28.7 % on a cube of 6 x 512; pictures and readings equal.
      Done 2026-11-28 (2c1086e): `histograms: "luminance" | "all"`, default luminance, compiled in by an
      override; counts and readbacks 8 KB in place of 40; the type forbids reading channels that were not counted;
      the site's HDRI and Range figures ask for all. One shader module with two entry points. 34 GPU tests.

## Exposure on the GPU

Decided 2026-11-28: passes read one exposure float from the camera and never meter; helldunkel owns how it gets
there. Off by default: an application with its own exposure writes the float itself.

- [x] **hd-043** [P0] An exposure step: from a metered value on the GPU to the camera's float, by a 4-byte buffer copy
      Done 2026-11-29 (66c6416): `createExposurePass`, 0.004 ms, by buffer copies; `GpuFloat` names a float in a buffer.
      Compensation in stops, limits, adaptation over time, all on the GPU; sources are the image meter's `result`
      or dunstkreis' analytic value in the lights. No readback in the frame; a late copy for the CPU as a hint.
- [x] **hd-044** [P0] The image meter for auto exposure must be very fast: a budget of some 0.02 ms, on a downsampled frame
      Done 2026-11-29 (66c6416): 0.016 to 0.019 ms at 256 cells across for 1080p to 2160p, 0.057 ms for every
      texel of 1080p where it took 1.14; a texel jittered per frame, 0.006 stops of noise frame to frame.
      Measured 2026-11-28: 0.435 ms for 1920x1080 with one histogram, some 0.2 ns a texel, so a source of 256
      texels across would be near 0.01 ms plus the resolve; to measure. A stride over a full frame misses small
      bright things and flickers: meter a mip or jitter the stride. Goes with the one-histogram option.

## After the freeze pass

- [x] **hd-045** [P0] The site adopts the pass of 66c6416: meter focus in degrees, the clip markers by the new gray, the eclipse photos on clip checked, the text on ACES and clip, the display pass in place of the site's finishes
      Done 2026-11-29. Figures that finish inside dunstkreis' pass options follow in its freeze. Report: `reviews/2026-11-29-helldunkel-site-adoption.md`.
- [x] **hd-046** [P0] dunstkreis, gewoelk and sternenheer stop re-exporting helldunkel's snippets; five site files import them from their owner
      Done 2026-11-29: the three packages keep the snippets in `wgsl/internal.ts`.
- [ ] **hd-047** [P1] One floor for `ev100FromLuminance` in every package: 2^-32 cd/m² here, 1e-6 in nachtgestirn
      helldunkel's side done (2^-32 in TypeScript and WGSL, pinned by `exposure.spec.ts`). Left: nachtgestirn's internal copy, `orientation.ts:230-234`: delete it and import `ev100FromLuminance` from `@himmelszelt/helldunkel`, which nachtgestirn already bundles (`moon.ts`); its only caller is `orientation.ts:249`.
- [x] **hd-048** [P1] `FRAME.md` R7.2 reworded: white balance with night vision as one step before the curve; R3.6: a strided reading is jittered per frame
      Done 2026-11-29 (Q-34): R7.2 says the order of the default finish and that both steps are options; R3.6 names the moving texel.
- [ ] **hd-056** [P2] The veil with faint radial streaks, the eye's ciliary corona: the veil's light modulated by a fixed fine pattern over the angle around the source, barely discernible, off by default or very low; pictures at three strengths first (Daniel, 2026-11-29, with hd-041)

## Release row 2026-12-05

From `reviews/2026-12-05-helldunkel-row.md`.

- [x] **hd-057** [P1] `LICENSE` credits Filament: the Kirk and O'Brien model ports `scotopicAdaptation`, and its cone and rod responses serve Wanat and Mantiuk's too (Apache-2.0); the Apache License's text added for it and Khronos'
      Done 2026-12-05. The blue noise stated as helldunkel's own in `LICENSE`, `bluenoise-data.ts` and the README (as-013).
- [x] **hd-058** [P2] A test pins the README: every export named, the examples' imports exist, the WGSL example compiles
      Done 2026-12-05, `tests/readme.spec.ts`.
- [x] **hd-059** [P2] The exposure pass has no `pending` while it adapts (FRAME R11.3): a hint from the late readback, or documented as the caller's (additive)
      Done 2026-12-05: `ExposureState.pending`, the EV100 shown more than 1/32 stop (a meter bin) from its target, from `readExposure()`; pinned in `display.spec.ts`.
- [x] **hd-060** [P2] The precise mode (FRAME R12.1): the finish must expose cd/m² itself; the display pass only takes pre-exposed light, an additive option would expose it
      Done 2026-12-05: `DisplayEncodeOptions.precise`, the source in cd/m² multiplied by `exposure` in the pass; a GPU test shows it within one code of the pre-exposed path.
- [x] **hd-061** [P2] "bgra8unorm" without "bgra8unorm-storage" through a render pass (FRAME R7.3), or R7.3 reworded to what the pass does: it throws
      Recommended 2026-12-05: reword R7.3 (the sentence in `reviews/2026-12-05-helldunkel-fixes.md`); every canvas takes "rgba8unorm" with storage usage, so a fragment pipeline would buy nothing a caller needs. Waits for the owner's edit of FRAME.md.
      Done 2026-12-06 (Q-124): R7.3 reworded, no render pass.
- [x] **hd-062** [P2] `MeterFocusRadians`' JSDoc says it leaves the union once the site uses degrees: against the API freeze (nothing removed); keep it for 1.0 or remove it before the freeze, the owner's call
- [x] **hd-063** [P2] The veil's pigment 1.2 for light blue eyes is unverified: CIE 146:2002's constants were checked through Bará and Bao-Varela 2023, which give 0, 0.5 and 1 only
- [ ] **hd-064** [P1] hd-041's design questions to the owner (the report's section 5 lists them with a recommendation): camera binding, the sources' form, what stands in front, strength, Q-67's dimming
- [ ] **hd-065** [P1] Chapter: explain HDR from the ground up (Daniel, 2026-12-06). Paragraphs and figures for: the range of the light outdoors and of the eye, how small the window of a screen is in it, what SDR and HDR each do with that window, what peak white, reference white and headroom mean, and how a reader finds their own display's headroom. Use the sky as the ruler: its moments from starlight to the Sun's disc mark the stops. Proposed: one ladder figure (log luminance, the eye's range and its adapted window, the SDR and HDR windows slid by the exposure) and one calibration figure (patches beyond white that merge at the display's peak). Lean site code; the page cannot read a display's peak in cd/m², only the headroom over white.
- [x] **hd-066** [P2] hd Fig. 8, the chromaticity diagram, makes no sense to Daniel (2026-12-06): the canvas is sRGB and Display P3 is pending, so it shows what the library does not do. Decide by Q-120: drop it, or keep it for when P3 lands.
- [ ] **hd-067** [P2] hd Fig. 10, one sky end to end, is too complicated (Daniel, 2026-12-06): simplify, a proposal with pictures first.
- [ ] **hd-068** [P1] E8 and E11: the display, meter and exposure passes have no `memoryBytes`, and there is no `helldunkelRequirements`; every other GPU package has both (`reviews/2026-12-06-library-sync-audit.md`, A10). Additive
