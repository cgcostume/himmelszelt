# gewoelk tasks

From `reviews/2026-11-28-api-gewoelk.md`; the number in brackets at a task's end is the finding there.

## API

- [ ] **gw-001** [P0] Build one facade `createClouds` over both models, places fixed at creation, as section 5 proposes (5)
      `low: "layered" | "voxel" | false` picks the low place's model; the layered middle place must draw in the blended
      frame, which it cannot today. Replaces `createCloudPass({ high, deep })` plus site glue (clouds.ts:310-317,
      hero.ts:324-387). Needs decision D1 and D5.
- [x] **gw-002** [P0] Drop the old sheets from the types: `SheetParams`, `SheetNoise`, `DEFAULT_SHEET*`, `MAX_SHEETS`, `sheets` (10.P0.1)
      Done 2026-11-28 (3a44e87): types, defaults, `Weather.sheet` and the uniform's sheets block are gone;
      `PARAMS_SIZE` 624 to 368, `dist/index.js` 315 to 298 kB.
      `CloudParams.sheets` is required (params.ts:224) and `DEFAULT_CLOUD_PARAMS.sheets` is `[DEFAULT_SHEET]` enabled
      (params.ts:309), so the README quick start draws the bad cirrus; `Weather.sheet` is required (weather.ts:17).
      Needs decision D2.
- [ ] **gw-003** [P0] Split `LayeredCloudParams` from `CloudParams`: a shared `light` + `camera` type, disjoint model params (10.P0.2)
      `extends Partial<Omit<CloudParams, ...>>` (layered.ts:78) accepts `deep*`, `highSeed` and ignores them; `high`
      silently moves a sunlight row (layered.ts:244, params.ts:433). Breaks callers that pass voxel keys.
- [ ] **gw-004** [P0] Take `quality: QualityLevel | CloudQuality` on every factory, drop `LAYERED_QUALITY` and `ResolvedQuality` (10.P0.3)
      Also drop the loose voxel options (`scale`, `maxSteps`, `grid`, `mapSize`, `detailSize`, `nearLightSamples`,
      `nearDetailKm`) and align defaults: `createCloudPass` scale 1, grid 256x256x32 vs `cloudQuality("medium")` 0.5,
      256x256x64 (clouds.ts:197-204, quality.ts:47-83); `LAYERED_QUALITY` lacks "ultra".
- [ ] **gw-005** [P0] Accept `weather` in the voxel pass, default `"fair"` in both models (10.P0.4)
      Today a weather needs `{ ...DEFAULT_CLOUDSCAPE, ...WEATHER.x.cloudscape }` by hand, since `update` replaces
      `cloudscape` whole.
- [ ] **gw-006** [P0] Add `output: "composed" | "clouds"`; "clouds" is linear, unexposed, premultiplied, tone map off (10.P0.5)
      With `background: false` the clouds are still exposed, white balanced, corona'd and tone mapped by default
      (clouds.ts:38-51, layered.ts:52-62, layered.comp.wgsl:78-104); the hero works around it with `UNIT_EV100`
      (hero.ts:436-448), which then goes. Needs decision D3.
- [ ] **gw-007** [P0] Unexport the packers and sizes: `PARAMS_SIZE`, `SUNLIGHT_*`, `paramsData`, `sunlightData`, `sunlightRows` (10.P0.6)
      Partly done 2026-11-28: `PARAMS_SIZE`, `SUNLIGHT_SIZE`, `paramsData`, `sunlightData` are internal. Left public,
      since the public `sunlight` input needs them: `SUNLIGHT_ENTRIES`, `sunlightRows`, `SunlightRow`.
      Also `SunlightRow`, `EVOLUTION_PERIOD`, `DRIFT_PERIOD_KM`, `evolutionAt`, `drift`, `sizedCloudscape`,
      `slabHeightKm`, `CORONA_WAVELENGTHS` (index.ts:7-27, P2.4). The site uses only `SUNLIGHT_ENTRIES` and
      `continuedMotion`.
- [ ] **gw-008** [P0] Make `createLayerMarch`, `createHighSheet` and their `.uniforms` internal or an `/unstable` subpath (10.P0.6)
      They take the frame's `GwParams`/`GwSunlight` buffers and freeze the uniform layout (index.ts:50-58). Site
      `composite.ts` reaches into `LayeredCloudPass.layers.uniforms` and `wgsl.layerread`; move it onto the facade.
      Needs decision D8.
- [x] **gw-009** [P0] Export only binding-free WGSL snippets from `wgsl` (`noise`, `phase`, `params`, `corona`, `rainbow`) (10.P0.6)
      Done 2026-11-28: public snippets through `./wgsl` only, the rest in `src/wgsl/internal.ts`. `params` went internal too: it is the passes' uniform.
      The 14 pass shaders with bindings (`clouds`, `compose`, `layers`, `layermap`, `highmap`, `highsheet`, `layered`,
      `voxel`, `light`, `morph`, `godrays`, `sunlight`, `cloudmap`, `layerpyramid`) would freeze binding layouts.
      Needs decision D8.
- [ ] **gw-010** [P0] Give tile length one name, height `depthKm` everywhere, and `size` a name that says it is a multiplier (10.P0.7)
      Five names today: `extentKm`, `tileKm`, `scaleKm`, `noiseScaleKm`, `noiseKm`; `heightKm` (cloudscape) vs
      `depthKm` (layers.ts:15); `size` multiplier (params.ts:148) vs `sizeKm` length.
- [ ] **gw-011** [P0] Keep `detail` for 0..1 amounts only, rename the `GPUTexture` options and `detailTexture` (10.P0.7)
      `detail` is erosion (CloudscapeParams), heaping (CloudLayer), fiber erosion (SheetParams) and a texture
      (LayerMarchOptions, LayeredCloudPassOptions).
- [ ] **gw-012** [P0] Give `reach` one meaning: rename `HighSheet.reachKm` (thinning) or `LayerMarchSettings.reachKm` (march length) (10.P0.7)
      The `cloudQuality` dial `reach` means clearing plus march (layers.ts:55, layerpass.ts:43).
- [ ] **gw-013** [P0] Use one angle unit with a `Deg`/`Rad` suffix across the package (10.P0.7)
      layers.ts:5 says degrees (`bandAngle`, `frontBearing`), params and sunlight rows use radians, contrails
      `headingDeg`. Needs decision D11.
- [ ] **gw-014** [P0] Suffix speeds with `Mps`: `wind`, `highWind`, `billowSpeed` (10.P0.7)
- [ ] **gw-015** [P0] Make `update(encoder, params)` the one signature, encoder required, every nested object merged, `null` clears (10.P0.8)
      Voxel `update(params, encoder?)` submits its own encoder (clouds.ts:178-182), layered requires it
      (layered.ts:125); voxel replaces `cloudscape` whole, layered merges `march`.
- [ ] **gw-016** [P1] Default the box filter and blue noise jitter on; drop the box filter flag if it stays on (10.P1.3)
      2026-12-06 (Q-136): both on by default, in the tree, uncommitted with gewoelk's fixes; the flag stays; the layered references move with it
      layered.ts:91, layerpass.ts:48. Needs decision D4.
- [ ] **gw-017** [P1] Pace keyframes inside `update` from the `motion` dial; keep the four calls as advanced (10.P1.12)
      The voxel model's `begin`, `advance`, `promote`, `blend` protocol is caller-driven (clouds.ts:96-111).
      Needs decision D7.
- [ ] **gw-018** [P1] Move solver internals out of the documented `CloudscapeParams` and layer types (5)
      `jitter`, `planetRadiusKm`, `octaves`, `cells`, `sdfRangeKm`, `stepMinKm`, `stepGrowth`, `profileDepthKm`,
      `noiseScaleKm`, `extentKm`, `size`, `offset`; one `seed` instead of `seed` per layer, `highSeed`, `deepSeed`;
      `highEvolution` internal.
- [ ] **gw-019** [P1] Replace `cloudscape.driftOffsetKm` and `observerKm` by one `camera.atKm` (5)
      Two mechanisms for observer motion in one frame (section 3; hero.ts passes `-flown`).
- [ ] **gw-020** [P1] Keep motion continuity inside the pass when wind or evolution change; drop `continuedMotion` and the offsets (5)
      `evolutionOffset`, `driftOffsetKm` become internal.
- [ ] **gw-021** [P2] Move rainbow optics and corona to a `@himmelszelt/gewoelk/rainbow` subpath (10.P2.7)
      19 exports of figure-grade physics, used mostly by chapter figures and dunstkreis' glows figure.
      Needs decision D9.
- [ ] **gw-022** [P2] Document the fixed wind shares 0.6 and 1.8 in `wind`, or offer per place wind as advanced (10.P2.11)
      Hard-coded in layerpass.ts:133.
- [ ] **gw-023** [P2] Drop the `HighSheet` shape keys from the documented surface, reachable through a kind's numbers only (5)
      `elongation`, `rows`, `grain`, `softness`, `curve`, `striation`, `stretch`, `combing`, `trails`, `trailBend`,
      `relief`, `edge`, `flakes`, `flakeKm`: kinds already set 20 of the 32 keys.

## Weather presets

- [ ] **gw-024** [P0] Merge `CLOUDSCAPE_TYPES` into `CLOUD_TYPES.low`, each low kind carrying both models' numbers (10.P0.4)
      `fair` = humilis, `heaps` = mediocris, `deck` = stratocumulus, add `stratus`, `congestus` moves to deep. A kind
      is `Partial<CloudLayer>` plus an optional `voxel` shape (weather.ts:32, 108; layers.ts).
- [ ] **gw-025** [P0] Make `WEATHER.<name>` kind names per place `{ low, deep, middle, high }`, no numbers (10.P0.4)
      Plus optional suggested `wind` and `evolution`. Today a weather describes the low place twice, voxel and layered,
      with different numbers. Needs decision D12.
- [ ] **gw-026** [P1] Resolve both skies in `mixWeather` and blend with `mixLayeredSky` instead of snapping at 0.5 (10.P1.11)
      weather.ts:221.
- [ ] **gw-027** [P1] Work out `clear`: a stub, high place as inline numbers (veil, 0.15), voxel cloudscape inline (5)
      Lacks kinds per place, wind, evolution, clearing. Needs decision D12.
- [ ] **gw-028** [P1] Finish `fair`: partly worked, lacks wind, shear, evolution, clearing; voxel humilis and layered low disagree (5)
      Needs decision D12.
- [ ] **gw-029** [P1] Finish `scattered`: partly worked, lacks wind, shear, evolution, clearing; voxel and layered low disagree (5)
      Needs decision D12.
- [ ] **gw-030** [P1] Finish `towering`: partly worked, lacks wind, shear, evolution, clearing; voxel congestus vs layered heaps (5)
      Needs decision D12.
- [ ] **gw-031** [P1] Finish `overcast`: partly worked, lacks wind, shear, evolution, clearing; voxel and layered decks disagree (5)
      Needs decision D12.
- [ ] **gw-032** [P1] Work out `mackerel`: a stub, voxel cloudscape inline, only low few and high mackerel (5)
      Lacks a voxel kind, wind, evolution, clearing. Needs decision D12.
- [ ] **gw-033** [P1] Work out `cirrus`: a stub, voxel cloudscape inline, only low few and high ribbed (5)
      Lacks a voxel kind, wind, evolution, clearing. Needs decision D12.
- [ ] **gw-034** [P1] Work out `altocumulus`: a stub, voxel cloudscape inline, low few, middle altocumulus, high ripples (5)
      Lacks a voxel kind, wind, evolution, clearing. Needs decision D12.
- [ ] **gw-035** [P1] Finish `showers`: partly worked, no middle or high place, voxel cloudscape inline, old sheet at 0 (5)
      Needs decision D12.
- [ ] **gw-036** [P1] Decouple `frontAhead` from the clock: the front moves with `timeS - deepSinceS`; voxel cloudscape inline (5)
      Needs decision D12.
- [ ] **gw-037** [P1] Decouple `underFront` from the clock: the front moves with `timeS - deepSinceS`; voxel cloudscape inline (5)
      Needs decision D12.
- [ ] **gw-038** [P2] Give `deep.congestus`, `deep.storms` and voxel `stratus` a weather each, or drop them (10.P2.6)

## Quality

- [x] **gw-039** [P0] Delete the fiber code in `sheet.wgsl`; move `gwOver`, `gwAirAt`, `gwGround`, `gwGroundShadow` to their own file (10.P0.1)
      Done 2026-11-28 (3a44e87): `sheet.wgsl` deleted, the shared helpers are in `ray.wgsl`. Rendered under Dawn
      before and after, with and without a high sheet: identical in every channel.
      About 270 of its 369 lines go. Needs decision D2.
- [ ] **gw-040** [P0] Give the layered pass its own uniform packer instead of a fake voxel `CloudParams` (10.P0.2)
      layered.ts:244-256 packs through a disabled cloudscape and sheet: the layered model depends on the voxel layout.
- [x] **gw-041** [P1] Remove adaptive stride: `adaptiveStride`, `pyramids`, `layerpyramid.comp.wgsl`, `GW_LAYER_ADAPTIVE` (10.P1.1)
      Measured no gain, 3 to 12 % slower (layerpass.ts:65-71). Needs decision D4.
- [x] **gw-042** [P1] Remove god rays, or unexport them until the march has in-scattered air light (10.P1.2)
      +0.04 to 0.1 ms, picture hardly changes (layerpass.ts:56-59, godrays.comp.wgsl). Needs decision D4.
- [ ] **gw-043** [P1] Make the hero call `cloudQuality` instead of rebuilding `ResolvedQuality` field by field (10.P1.15)
      site hero.ts:207-230.
- [ ] **gw-044** [P2] Deduplicate WGSL: one `gwPixelRay`, one `gwSunAt(row)`, one tone map switch (10.P2.1)
      Pixel ray x3 (sheet.wgsl:8, layers.comp.wgsl:85, highsheet.comp.wgsl:116), sunlight row x3, tone switch x2
      (compose.comp.wgsl:48, layered.comp.wgsl:22).
- [ ] **gw-045** [P2] Deduplicate TS: `TONE_CURVES`, the 0.005 threshold, the target format check (10.P2.1)
      clouds.ts:188/209/963/987, layered.ts:131/133/152, layerpass.ts:372.
- [ ] **gw-046** [P2] Delete lab Fig. 11 and 12 (`formation`, `cirrus`) or port them onto the library passes (10.P2.5)
      They re-implement layermap/layers and highmap/highsheet; gewoelk.mdx:359 "none of what they try is the
      library's yet" is stale.

## Correctness

- [ ] **gw-047** [P1] Treat a missing background the same in both models: black, or throw (10.P1.13)
      Voxel throws (clouds.ts:1083); layered binds a 1x1 `noBackground` and reads it out of bounds at every pixel
      (layered.ts:324, layered.comp.wgsl:87).
- [ ] **gw-048** [P1] Build the rainbow table for the rain rate: `rainbowTable({ dropRadiusMm: rainDropRadius(rain) })` (10.P1.16)
      Always made with default drops (layerpass.ts:287) although `rain` varies in mm/h.
- [ ] **gw-049** [P1] Derive step growth from reach and steps, or name the reach dial for what it delivers (10.P1.17)
      128 steps reach only 26 to 50 km, not `reachKm` 160 to 200.

## Composable

- [ ] **gw-050** [P1] Feed the layered pass dunstkreis' GPU sunlight table (`atmosphere`) instead of `sunlightAt` (10.P1.4)
      `sunlightAt` is 128 CPU calls per update (layered.ts:257); share the voxel's table.
- [ ] **gw-051** [P1] Take `aerialPerspective` in the layered pass and use one `fadeKm` for both models (10.P1.4)
      Voxel fades into dunstkreis' volume or `horizonFadeKm` 60, layered into `march.fadeKm` 90: different air in
      one blended frame.
- [ ] **gw-052** [P1] Take a scene depth input in `encode(..., { depth })`, the march ending at the scene's depth (10.P1.5)
      Clouds behind a mountain, an aircraft inside cloud.
- [ ] **gw-053** [P1] Expose a distance texture at target size from both facades (10.P1.5)
      Written internally today (voxel `cloudsDepth`, layered `LayerMarch.depth` at march size).
- [ ] **gw-054** [P1] Add a top-down cloud shadow map `shadowTexture(centerKm, sizeKm)` (10.P1.5)
      The layered maps are already top-down: a transmittance map over the observer is one compute pass away.
- [ ] **gw-055** [P1] Expose the deck's mean transmittance for a scene's sun and sky light (10.P1.5)
      The `deck` buffer is internal.
- [ ] **gw-056** [P1] Light the clouds by the Moon inside the library; drop the site's Sun/Moon swap (10.P1.6)
      The site swaps the Moon into `sunDirection` (lab/weather.ts:26, 336-339; params.ts:196). Needs decision D6.
- [ ] **gw-057** [P1] Take dunstkreis' SH for sky and ground irradiance and horizon luminance, or have dunstkreis export it (10.P1.15)
      Site `irradianceAt`, `horizonLuminance` (clouds.ts:79, 125).
- [ ] **gw-058** [P1] Default the apparent elevation table of `SunlightAtmosphere` inside gewoelk or dunstkreis (10.P1.15)
      Site `lifted` (clouds.ts:95-123).
- [ ] **gw-059** [P1] Add `aerialReachKm(heightM)` to gewoelk, replacing the site's `aerialReach` (10.P1.15)
      site clouds.ts:67.
- [ ] **gw-060** [P1] Add a cloud luminance estimate for helldunkel's meter, replacing the site's `brightest`, `cloudStops` (10.P1.15)
      site lab/weather.ts:63.

## Scalable

- [ ] **gw-061** [P1] Quantize evolution in the bake key and bake layer maps round robin (10.P1.7)
      Any `evolution` > 0 with `evolutionEveryS` 0 re-bakes all maps every frame (F1, 89 % of GPU time); medium
      motion spikes 7 to 10 ms every 2 s.
- [ ] **gw-062** [P1] Make motion "ultra" use keyframes instead of a full voxel rebuild every frame (10.P1.7)
      quality.ts:60 sets `keyframes: false`, about 24 ms per frame.
- [x] **gw-063** [P0] Quantize the sun direction in the voxel light key, like `steppedHeightM` (10.P1.7)
      clouds.ts:749 holds the exact direction: with a running clock the light grid rebuilds every frame.
      Confirmed 2026-11-28 as the hero's per-frame rebuild: the light's key ends in the Sun's exact floats
      (`clouds.ts:734`), so a running clock relights the whole volume and the deck every frame, 2.0 to 3.8 ms at
      medium. Key it by a tolerance of half a voxel of shadow displacement (0.58 degrees at 35 degrees, floor
      0.05): the light is then redone every 12 s to 5 min in real time. Expected in the hero: day 9.8 to about
      5.7 ms, night 8.2 to about 4.5. Half a day of work. `reviews/2026-11-28-cloud-updates-research.md`.
      Done 2026-11-28, uncommitted: `lightTolerance: number | "auto"` in degrees at creation, auto by default
      (0.589 at 35 degrees, 0.054 at 10, floor 0.05), 0 for exact. The hero: day 9.82 to 6.25 ms, night 8.19 to
      4.27. A held light against an exact one differs by 5/255 at most on some 140 edge pixels at 35 degrees, 1/255
      at 10. Also fixed: the march read a held light volume with the current Sun's elevation span. 59 GPU tests.
- [ ] **gw-064** [P1] Reapply the high sheet's early outs from `reviews/patches/2026-11-23-gewoelk-highsheet-early-outs.patch` (10.P1.8)
      F5 of the perf review: bit identical, veil kinds 23 to 57 % faster, ripples 20 to 40 %. Made against an older
      base of highsheet.comp.wgsl: reapply by hand, verify bit identity and remeasure.
- [ ] **gw-065** [P1] Add a sheet scale, or read the sheet in compose, instead of a full-size 28 MiB sheet target (10.P1.8)
      clouds.ts:1105, layered.ts:318; F8: half res is 4x faster, fine for veil kinds.
- [ ] **gw-066** [P1] Add a history and reprojection option for the march (10.P1.8)
      No history, no previous view matrix, jitter frame counter internal; needed for sub 0.3 ms. Needs decision D10.
- [ ] **gw-067** [P1] Make the up-rez in compose depth aware, using the march's distance texture (10.P1.8)
- [ ] **gw-068** [P1] Apply deferred lighting in the march (L1, -24 to 32 %) (10.P1.8)
- [ ] **gw-069** [P1] Measure the high sheet's softness blur in km, not texels (F2), before the freeze (10.P1.8)
      Changes what `softness` means per map size; a 1024 map then reproduces the 2048 picture.
- [ ] **gw-070** [P1] Create the voxel build scratch (flood A/B, shape) per build and release it, or alias with keyframe sets (10.P1.9)
      24 MiB at defaults, 162 MiB at ultra, held for life (clouds.ts:227-228).
- [ ] **gw-071** [P1] Count `clouds` and `cloudsDepth` in the voxel `memoryBytes` (10.P1.10)
      clouds.ts:895; the layered pass counts its march output.
- [ ] **gw-072** [P1] Build the rainbow table off the frame, or ship a table per rain band, not 50 ms inside `update` (10.P1.16)
- [ ] **gw-073** [P2] Cache the layered pass' encode bind groups as the voxel pass does (10.P2.2)
      layered.ts:333, 348 make two per `encode`.
- [ ] **gw-074** [P2] Share one detail noise per device between both passes, as blue noise is (10.P2.10)
      8 MiB and 2.31 ms each.
- [ ] **gw-075** [P2] Cut the march's sun samples from 6 to 4 (L4) (6)
- [ ] **gw-076** [P2] Add a flat 2.5D layer kind on the sheet path for the cheapest far layer (6)

## Tests

- [ ] **gw-077** [P2] Add CPU tests of the facades' merge semantics and defaults, `mixWeather` and quality resolution (10.P2.8)
      Not covered today: merge, `mixWeather`, `CLOUDSCAPE_TYPES`, `LAYERED_QUALITY` resolution.
- [ ] **gw-078** [P2] Add GPU contract tests: "clouds" output semantics, resize, destroy, `memoryBytes` against allocations (9)
- [ ] **gw-079** [P2] Add a small image golden, run locally before release (10.P2.8)
      GPU tests are skipped in CI (`GEWOELK_GPU=1` only).

## Sources

- [ ] **gw-080** [P2] Cite Bauer 2019 for the layered model, and sources for god rays, contrails and the two-stream approximation (10.P2.9)
      layers.comp.wgsl:3 names Horizon Zero Dawn and RDR2 uncited; README references and shader headers.

## Docs

- [ ] **gw-081** [P1] Rewrite the README around the facade: layered model, presets, `CLOUD_TYPES`, dials, rain, `deep`, `high` (10.P1.14)
      Quick start draws the old sheet; "Status" contradicts itself on ground shadows; halos and birds listed as
      "not yet".
- [ ] **gw-082** [P1] Document the y-up camera conversion `(x, z, -y)` in the README (10.P1.5)
- [ ] **gw-083** [P2] Write JSDoc for the exports left after the trim, `createCloudPass` first, and `headroom` (10.P2.3)
      22 of 104 exports lack a docstring; `headroom` undocumented in both option types.
- [ ] **gw-084** [P2] Document that `cloudsTexture` may be destroyed on resize for `CloudPass` (3)

## npm

- [ ] **gw-085** [P1] Rewrite the `package.json` description: layered model and rain, not voxel and sheets only (10.P1.14)

## Sampling per kind

- [ ] **gw-086** [P1] Sampling as part of a kind of cloud: steps, stride, detail and light samples per kind, scaled by the quality level
      Decided 2026-11-28 (Q-06): no third model; a dense deck is sampled otherwise than small puffs. Work out which
      dials a kind may set. Proposed: march dials free per kind, texture sizes fixed by the quality level, so that a
      change of weather neither reallocates nor re-bakes at another size, and two weathers can blend.
- [ ] **gw-087** [P1] Measure each weather's cost at each quality level, and state which weathers the sparse tier's budget holds for
      With sampling per kind the cost depends on the weather, so "under 1 ms" is a statement per weather.

## Extras

Decided 2026-11-28: an extra is in 1.0 only if it is really cheap when on, free when off, and light on resources.

- [ ] **gw-090** [P1] Hold every extra to a budget, or move it out: rainbow, cloud corona, god rays, contrails
      Audit: `reviews/2026-11-28-gewoelk-extras-cost.md`. Off must leave no binding, buffer, table or branch; on, a
      few hundredths of a millisecond at 1440p. What does not fit moves to a subpath that costs nothing unless
      imported (gw-021), or out of 1.0. Covers gw-048 and gw-072 (the rainbow table's 50 ms in `update`).
      Audited 2026-11-28, measured at 2560x1440 under Dawn, medium quality. Corona: under 0.003 ms, keep; give
      it a droplet radius per kind of cloud and none on the ice sheet. Rainbow: free on the GPU, 47 to 72 ms of
      CPU in `update`, so ship tables per drop size and move the optics to a subpath. God rays: 0.07 ms at medium,
      0.4 to 0.6 at high, no visible gain, cut (gw-042, Q-09). Contrails: 0.006 ms per trail, 0.10 ms at 16
      trails with a sheet, up to 0.18 ms without one, 4 to 7 times over budget: gw-091.
- [ ] **gw-091** [P1] Rework contrails: Daniel finds them not good enough yet
      Daniel, 2026-11-28: it is the look. Check their scale against real ones (width behind the aircraft and
      after minutes, length, height, speed across the sky); their puffiness (the wake's Crow instability breaks a
      young trail into puffs) and how spread and puffiness vary along a trail and between trails. They belong to
      the high sheet: carried by its wind, sheared and widened over time, eroded by the same noise, and lasting
      only where the sheet's air is moist enough for cirrus, so they move and change with the rest of that sheet.
      And all of it within gw-090's budget.
      Audit's findings: drawn at the sheet's 7 km where cruise is 9 to 12 km, so 1.5 times too large and too
      fast across the sky; no Crow puffs, only noise scaled to the width; every trail the same recipe; never
      sheared, not eroded or shaded by the sheet, lifetime a caller's number; lit as a flat patch, so too dense
      near the horizon. Proposed: aged capsules splatted into a trail map of two cascades that moves with the
      sheet's wind and joins its density before erosion; puffs from the span, widening by shear, the sheet's
      broad field as moisture mask, a flight level of its own. Estimated 0.01 to 0.02 ms to bake, under 0.01 ms
      to read, 5 to 21 MiB, nothing when off; 3 to 5 days.
      Fact checked 2026-11-28, the corrected numbers are the table at the report's end. Not as the audit said: a
      young airliner trail is two lines some 12 m wide and a vortex spacing apart, 40 to 60 m in all, not 30 m;
      flight level 10 to 12 km; spreading is depth times shear, 0.3 to 2.3 m/s in the first hour; Crow puffs
      400 m apart for a wide body and 230 m for an A320, linking after 1 to 3.5 min; persistent only in
      ice-supersaturated layers 300 to 1300 m deep; optical depth 0.1 to 0.4. Often only the curtain left at
      flight level survives, the sinking vortices sublimate.

## Updates over frames

From `reviews/2026-11-28-cloud-updates-research.md`, the direction agreed with Daniel on 2026-11-28. Measured at
medium (256x256x64): a whole rebuild 11.4 to 13.5 ms, of it the distance field's flood 55 %, ambient 30 %, light
17 %; keyframes spread it over 14 frames but the largest step is still 3.4 ms.

- [ ] **gw-094** [P1] Refresh the light in place, an eighth of the voxels a frame, no second volume: experiment 1
      Estimated 0.25 to 0.47 ms a frame at medium. Compare against a full relight at 35, 10 and 3 degrees, look
      for lattice noise in motion; frame time at a day in a minute. 1 to 1.5 days.
- [ ] **gw-095** [P1] Liveliness without rebuilds: the detail noise moves against the shape in the march, in all three models; a constant lean for the voxel model
- [ ] **gw-096** [P2] Light as prefix sums in the Sun's sheared space: 8 to 64 times fewer samples, an estimated 0.05 to 0.5 ms for a full relight
- [x] **gw-097** [P1] Shape in two sets, live and next, next built off screen in slabs under a budget, then blended in place: 92 MiB at medium against 288 with today's keyframes
      And the distance field at half size, rounded down: the flood from 6.3 to an estimated 0.8 ms.
- [ ] **gw-098** [P1] A budget in milliseconds for upkeep, spent by a cost model; modes static, slow, live; `update()` paces everything and reports `rebuilt`, `pending`, `stale`, `upkeepMs`; `settle()`; the four keyframe calls internal
      With it (Q-63, G17): the clearing as one object, `clearBeyond: { fromKm, toKm, centerKm }`, in place of `clearingKm`, `clearingFromKm`, `clearingCenterKm`
      Static must cost nothing after the first build: key the sunlight table's pass, and the CPU leftovers at
      `clouds.ts:1074` and `1084`.
- [ ] **gw-099** [P2] The layered maps and the high sheet: tolerances and round-robin bakes, one spare map for the sheet, swapped
- [ ] **gw-100** [P2] With "change 2 s" the voxel clouds never change shape: the hero passes `evolution: 0` and the voxel pass has no `evolutionEveryS`

## Research

- [x] **gw-088** [P2] `research/noise` still reads the deleted `sheet.wgsl`: drop the sheets' benches from its scripts, keep its numbers as history
      `models.mjs` (`sheetBench`), `passes.mjs`, `examples.mjs`; the README's rows on the sheets' noise describe
      what was measured then. Not run by any build or test.
- [ ] **gw-089** [P2] The sunlight table keeps a fourth row that now repeats the cloudscape's top: drop it when the table's layout is settled
      Left by the removal of the old sheets, since the table's length is public (`SUNLIGHT_ENTRIES`, gw-007).

## Decisions for Daniel

1. One facade over both models (`createClouds` with `low: "voxel" | "layered"`), or two factories with disjoint params?
   Recommended: one facade, as section 5 proposes, since the decided frame mixes both models and today needs site glue.
2. Delete the old sheets for 1.0? Recommended: yes, they are on by default and draw the cirrus you called bad.
3. Does the cloud pass keep composing, or output linear clouds by default with the composition as a helper? Recommended:
   both through `output: "composed" | "clouds"`, with "clouds" linear and unexposed, since a tone-mapped premultiplied
   color cannot be composited.
4. Box filter and blue noise on by default, adaptive stride out, god rays out or parked? Recommended: both on, stride
   out (no measured gain), god rays parked unexported until the march has in-scattered air light.
5. In the blended frame with voxel low clouds, does the layered middle layer still draw, and is the layered low place
   off? Recommended: yes and yes, as the facade's `low` option implies.
6. Moonlight: does the library pick the key light (Sun or Moon), or light by both? No recommendation.
7. Keyframes: public protocol, or internal behind the `motion` dial? Recommended: paced internally by `motion`, the four
   calls kept as advanced.
8. Are `createLayerMarch`, `createHighSheet` and the pass shaders public in 1.0, or unstable? Recommended: unstable or
   internal, since public they freeze the uniform layout.
9. Rainbow optics and corona: core export or subpath? Recommended: subpath `@himmelszelt/gewoelk/rainbow`, to keep the
   core small.
10. The background tier: on which GPU is "sub 0.3 ms" meant, and is temporal reprojection with its ghosting acceptable?
   No recommendation; the report estimates 0.4 ms without temporal reprojection or a 2.5D layer.
11. One angle unit for the package: degrees or radians? No recommendation.
12. Should weathers carry wind and evolution, or stay shape only? Recommended: optional suggested `wind` and
   `evolution`, as the two-level design proposes, since no weather carries them today.

## Figure-only cost

Audit: `reviews/2026-11-28-illustration-only-features.md`. Not acted on yet.

- [x] **gw-092** [P1] God rays and adaptive stride leave text, bindings 7 and 9, placeholder textures and a dead variable in every march
      Both are compiled out by overrides but concatenated in; with Q-09 they go entirely (gw-042).
      Measured 2026-11-28: no frame time (1.688 against 1.687 ms), 7.5 ms of 96 ms cold compile.
- [x] **gw-093** [P2] `COPY_SRC` on every texture for inspection: measure whether it costs, and set it only for a debug pass
      Measured 2026-11-28 on RADV: free, 0.2 to 0.4 % in both models. Left as it is; other drivers unmeasured.

## The freeze block (2026-11-29)

Plan: `reviews/2026-11-29-gewoelk-freeze-plan.md`, six passes. Pass 1's report: `reviews/2026-11-29-gewoelk-pass1.md`.

- [x] **gw-096** [P0] Pass 1, the measure: a surface snapshot (96 names on `.`, 7 on `./wgsl`), 32 reference pictures compared bit for bit, baselines, the sheets for Q-60
      Done 2026-11-29. `pnpm --filter @himmelszelt/gewoelk reference` and `baseline`; the pictures are git-ignored, 20 MB.
- [x] **gw-097** [P0] Pass 2, out: god rays, adaptive stride, unexports, foreign WGSL; pictures bit identical
      Done 2026-11-29: `.` from 96 to 50 names, `./wgsl` from 7 to 4, 1,060 lines deleted, all 32 pictures bit identical. Left for pass 3: the `contrails` field, `sunlight`, the getters. Report: `reviews/2026-11-29-gewoelk-pass2.md`.
- [ ] **gw-098** [P0] Pass 3, one description: one factory with `low`, one params type, one quality, kinds and weathers merged, names and units
      Q-60, Daniel 2026-11-29: no default model; `low` is a required creation option, both models equals.
- [ ] **gw-099** [P0] Pass 4, upkeep: `motion`, pacing, tolerances, resources on use, shipped rainbow tables
- [ ] **gw-100** [P0] Pass 5, the contract: hz camera and lights, `output` and `display`, alpha, the key light (needs dunstkreis frozen)
- [ ] **gw-101** [P0] Pass 6, docs and the lock
- [ ] **gw-102** [P1] A pass updated twice with the same params draws another picture: a frame counter in its settings moves the sampling noise on every update
- [ ] **gw-103** [P1] By the full Moon the voxel pass rebuilds nearly every frame (median 16.7 ms)
- [ ] **gw-104** [P1] `memoryBytes` misses the voxel march's targets (14 MiB at medium, 56 at high); the layered pass' history grows from 61.5 to 65.5 MiB and is never released
- [ ] **gw-105** [P0] The same weather gives unequal skies in the two models: the ground's shade (scattered at noon: light gray against near black), no middle deck in the voxel overcast, no deep towers in its towering (with pass 3)
- [x] **gw-106** [P0] The cloudscape's period shows: the same clouds repeat in rows towards the horizon (Daniel, 2026-11-29, "some kind of Wang tiling, cheaply"). The earlier `variation` made marching errors. A study with prototypes and pictures runs on `proto/gw-tiling`: clouds dropped per tile, two readings of one volume at unequal periods, rigid variants with seams in clear sky, a domain that does not repeat, variation in the map before the voxels (Q-77 when its pictures are there)
      Q-77, Daniel 2026-11-29: the tile 32 km by default and configurable from 16 km up; "read twice" as an option, on from "high"; dropping clouds per copy not built; the old `variation` retired in the voxel model. Being built on `proto/gw-tiling`.
- [x] **gw-107** [P1] One softness over both models, 0 to 1, in place of `sharpness` and `detail` (layered) and `profileDepthKm` and `detail` (voxel): the references' cloud edges are two to three times softer than the presets' (0.24° to 0.47° against 0.05° to 0.08° by day), and today the same look takes different keys per model (Q-73; `reviews/2026-11-29-clouds-against-references.md`)
      Built 2026-11-29 on `work/gw-softness`, landed 2026-12-06 (1b31172): one dial in both models within 6 % from 0.25 up, cost and picture as today at 0; softer costs, 7 to 24 % at presets of 0.3 and 20 to 64 % at 0.5 (Q-97)
      Presets at the 0.3 set (Q-97), the 0.5 set times 0.6 as on the card's sheet: heaps 0.3, towers 0.18 to 0.24, decks 0.36 to 0.42, the default cloudscape 0.24. Against softness 0 at 2560 x 1440: 9 to 25 %, the voxel overcast deck 53 %; references remade; `reviews/2026-12-06-gewoelk-softness-landing.md`
- [ ] **gw-127** [P1] A cheaper soft edge: in the voxel model by softening where the detail erodes the profile, the march's steps as today; in the layered model nothing found that keeps the picture. The stretch through thin cloud broke two accuracy tests
- [ ] **gw-108** [P0] Deep towers in the voxel frame are unlit and brown at dusk, their rainbow over-bright (Q-73, sheet 6)
- [ ] **gw-109** [P1] Rain is not lit from the side by a low Sun: the shower's wall stays dark where it should glow (Q-73, sheet 6)
- [ ] **gw-110** [P1] `forwardG`, or a silver lining's amount, in the layered model too: backlit rims need it (Q-73, sheet 2)
- [ ] **gw-111** [P1] M4, weathers to add or retune: "fair" without the mackerel sheet and with softer heaps, a broken sky for the golden hour, an overcast rain without the front, `showers` larger and closer
- [ ] **gw-112** [P2] Outside the clouds' pass, for M3 or after 1.0: light in the air in front of clouds and its shafts, fog and cloud against the scene's depth, lightning, rain streaks (Q-73, sheets 2, 3, 5)
- [ ] **gw-113** [P1] Soft settings in the layered model at night leave a bright outline around clouds (Q-73, sheet 7, the best layered panel)
- [ ] **gw-114** [P1] M6: gw Fig. 11 and gw Fig. 12 stay as the designers for clouds and presets (Q-62). Refine them and keep them usable by others; try one figure with a choice of cloud type in place of two. Their 1,700 lines of own shaders: port onto the library where it does not cost the designing
- [ ] **gw-115** [P1] M6: a figure that sets the tile's size against its resolution (16 to 64 km, the voxel count), with the repeats, the detail near the camera, memory and cost read out (Q-77)
- [x] **gw-116** [P0] Clouds show through clouds: in the rain shaft views of Q-73 (sheet 6, layered model, low Sun) a tower or deck in front lets the clouds behind it show through, as if blended and not occluding (Daniel, 2026-11-29, with two crops). Find the cause first (the order the places are composited in, their transmittance against each other, or the tower drawn as its own layer), then a test view that pins it
      Fixed 2026-11-29, in the voxel frame, not the layered model: the deep layer's light was mixed into the sky the cloudscape's air fades into (a heap carried 10 to 28 % of the tower behind it), and the two marches' order was blended whenever their distances were within 50 % (now 10 %). Pixels more than 20 % off a depth-ordered reference: 9.4 % before, 0.45 % after; cost unchanged; `tests/throughover.spec.ts`; `reviews/2026-11-29-clouds-through-clouds.md`
- [x] **gw-117** [P0] Far clouds pop: standing still and tilting the camera slightly up and down, the light scattered in front of the far clouds near the horizon switches between two states, a brown band that comes and goes over the clouds and the strip of sky under them (Daniel, 2026-11-29, six screenshots; also black patches with blue horizontal stripes in the cloud above). Reproduce, find the cause, pin it with a test
      Fixed 2026-11-29, in dunstkreis: the aerial volume's columns stopped where their centre ray met the ground, so a far cloud just over the horizon was blended with a row holding almost no air, drifting and jumping every 2.7° of tilt (gw Fig. 1, "in-scattering", Sun near or under the horizon). The columns now march on along the ground. A lookup changes by under 1 % per 0.05° of tilt (`tests/aerial.spec.ts`); cost unchanged; no reference moved; `reviews/2026-11-29-far-clouds-pop.md`
- [x] **gw-118** [P0] At night the clouds' coloring from below is off in gw Fig. 1 and gw Fig. 11 and right in the other figures (Daniel, 2026-11-29): find what the two wire differently (night vision, the ramp's tint, the light from below, the compose order) and make them treat night as the others do. With the ramp's removal (Q-80) on `work/site-ramp`
      Done 2026-11-29: both figures draw through the stars' site renderer, the clouds in its `over` step, lit by the Moon once the Sun is gone; the site alone changed (Q-93)
      Cause found 2026-11-29: both are `clouds.ts`, the only cloud figure drawn over dunstkreis' sky pass alone: no moonlight, no stars, exposure floored at EV100 4, so they are black at night, while the designers and the hero draw through sternenheer's renderer (down to EV100 -6.5, the Moon as the clouds' light). Fix: `clouds.ts` onto that renderer, as the hero. After sternenheer's freeze lands, since it changes that renderer.
- [ ] **gw-119** [P1] Where a heap and a tower truly interleave along one ray the voxel frame stays approximate: two marches with one distance each per pixel. The structural fix is one march that reads and lights the deep layer at its steps (an estimated 1 to 1.5 ms more, the deep pass gone). Measured since: the order test's scene on the 32 km tile is 3.6 % off read once and 4.4 % read twice against its 3 % bound (the test is pinned to a 16 km tile), so the error depends on the scene
- [ ] **gw-120** [P2] In the layered model the rain is composited in front of low clouds that are nearer than it: wrong in principle, not visible in the views checked
- [ ] **gw-121** [P1] The layered model's low and middle layers still repeat, at 24 and 28 km (Q-77 covered the voxel tile only)
- [ ] **gw-122** [P2] The wind's drift wraps at 8192 km: the second reading (43.84 km) and tiles that do not divide it, such as 40 km, jump once every twelve days at 8 m/s, as the layered layers already do
- [ ] **gw-123** [P2] The voxel tile as built, left open: change over time with two readings not run, the sunlight's rows end at one reading's top, low quality's 250 m voxels at the default tile (Q-87)
- [ ] **gw-124** [P1] A black patch with blue horizontal stripes inside a cloud near the horizon at dusk (Daniel's screenshots of 2026-11-29, zoomed in): not reproduced. A lead, unchecked: the sky's darkening by the deck's shadow in `compose.comp.wgsl` clamps to zero and the high sheet's streaks show through
- [ ] **gw-125** [P2] gw Fig. 1 builds the sky-view table twice a Sun change, in the stars' renderer and in its own sky pass for the lights, the environment and the air's volume: the renderer hands out its sky pass, or the figure's goes
- [ ] **gw-126** [P1] `hero.ts` sets `corona: false` at night only and the cloud pass keeps its last settings: after a night the corona may stay off by day until a reload. Unchecked in the browser
- [ ] **gw-128** [P0] Where clouds overlap in the hero some are darker than they should be (Daniel, 2026-11-29, two screenshots of `/moep`): round dark patches at the base of clouds near the horizon under the Moon, and dark smudges before a lighter deck at sunset. Perhaps gw-124's black patch seen again
      Found 2026-11-29, a WIP commit on `work/gw-dark`, not landed. At night (site): the hero took the clouds' sky and horizon light from the Sun's sky alone, 56 and 106 times too little under the Moon. At sunset (library): the cloudscape was removed under a front only between column values that mean an optical depth of 13.5 to 81, so clouds stood under a closed front; now by optical depth 1 to 8. Not gw-124. Left: verify, remove the debug hooks, pictures, report; then what only the hero's missing aerial volume explains (co-045)
- [ ] **gw-129** [P1] To check later (Daniel, 2026-11-29): the red of clouds lit from below by a Sun at or behind the horizon has become less, in gw Fig. 1 even with the clearing set. Two screenshots of today kept at `keep/afterglow/`. Suspects, unchecked, all of 2026-11-29: the default air's haze (Q-81: sunlight at 0° from 3,600 to 267 lux), the Moon taking over as the clouds' light once the Sun is gone (`SUN_GONE`), the twilight table (Q-69), the ramp off by default (Q-80). Compare against a commit of 2026-11-28 at the same moment before changing anything
- [ ] **gw-130** [P2] gw Fig. 2 (`lab/voxel.ts`) lights its clouds by the stand-in (`sunlightAt`, PALE) where gw Fig. 1 reads dunstkreis' lights; gw-050 covers Figs. 3 to 7 only. Some 20 lines (`reviews/2026-12-06-gewoelk-figures-compositing.md`)
- [ ] **gw-131** [P2] gw Fig. 1 is the newest compositing but not on the frame contract: no shared camera (R2), exposure metered before the clouds plus a fixed stop (R3.6), a site shader unexposing the background, two sky passes a frame (gw-125), the Moon's light aloft by a stand-in (`reviews/2026-12-06-gewoelk-figures-compositing.md`)
- [ ] **gw-132** [P0] Softness breaks the voxel clouds' sampling (Daniel, 2026-12-06, gw Fig. 1, scattered, from 1.3 km at sunrise): at softness 1 the clouds at the horizon come out as coarse bright blocks where softness 0 draws them smooth
      Found 2026-12-06: the eroded soft fringe uses up a horizon ray's 256 steps (`clouds.comp.wgsl:260`), and its unmarched rest is drawn opaque in its last step's light (`:395`). Patch ready, empty steps `edgeScale` times longer, softness 0 bit for bit, 5 to 13 % cheaper, moves all 13 voxel references' grain (`reviews/2026-12-06-gewoelk-softness-billows.md`)
      Round 3, 2026-12-06: gw-132 broke `tile.spec.ts:84` (0.535 of 0.5) and `deepover.spec.ts`; a long empty step that lands in cloud now steps back and marches on plainly, both pass unloosened (0.326, deep test as before), blocks still gone, +7 to 11 %, 13 voxel references' grain moves (`reviews/2026-12-06-gewoelk-round3.md`)
- [ ] **gw-133** [P0] Billows carve holes into the voxel clouds (Daniel, 2026-12-06, gw Fig. 1, scattered from 6.9 km, size 3, density 75): at billows 1 the cloud is torn into fragments with holes through it, at 0 it is whole; the erosion should eat the edge, not the body
      Found 2026-12-06: heaps up to 1.2 layer heights deep on billows 0.5 km wide came loose as crumbs (`voxel.comp.wgsl:70`), older than today. Fixed in the tree: no deeper than 1.2 billows are wide, every reference bit for bit; the dial now ends at about 0.25 (`reviews/2026-12-06-gewoelk-softness-billows.md`)
      Round 3, 2026-12-06 (Q-131): `billows` is now 0 to 1 of the deepest heap, 1.2 billows wide; presets converted by heightKm / 0.6 (0.12 to 0.48 at 2.4 km), all 11 weathers and 32 references bit for bit, site sliders default 0.48 (`reviews/2026-12-06-gewoelk-round3.md`)
- [ ] **gw-134** [P0] Shadows on the ground are counted once per cloud pass (Daniel, 2026-12-06, gw Fig. 1, "front ahead" from 734 m): under a full deck the small low puffs still throw dark shadows of their own. The voxel compose (`compose.comp.wgsl:65`, `gwGroundShadow`), the layers pass (`layers.comp.wgsl:457`) and the high sheet (`highsheet.comp.wgsl:297`, `GW_HIGH_SHADOW`) each multiply the ground by their own shadow, so two full shadows leave 0.3 x 0.3 of the light where 0.3 is right. One contribution for all layers: the optical depths towards the Sun add, and the Sun's share of the ground's light is dimmed once by their product. Build it as gw-054's top-down shadow map, which an engine's terrain needs anyway; after gw-132 and gw-133, same files
      Done in the tree 2026-12-06, as (a): each pass hands over its transmittance towards the Sun at the ground (layers in their depth's z / w, the high sheet in a new r32float `shadow`), the last compose dims the Sun's share once by the product; a puff under the deck 0.083 to 0.149 (expected 0.158), +1 to 4 %, layered references move at the horizon; (b), the top-down map, written down in `reviews/2026-12-06-gewoelk-one-ground-shadow.md`
      Round 3, 2026-12-06: the harder line in the layered model is no seam: every ground row is shadowed (w at least 0.5); before, the half-size alpha smeared the shadow two rows up into the sky; the bright band is the clear sky's horizon, as gw-135 (`reviews/2026-12-06-gewoelk-round3.md`)
- [ ] **gw-135** [P0] Small puffs under or at the edge of the flat front are lit wrong (Daniel, 2026-12-06, gw Fig. 1, "front ahead" from 779 m, Sun 58° high): the voxel puffs stand near black against the lighter deck above them, and at the horizon far puffs turn into blue striped patches. Suspects, unchecked: the puffs take the deck's shadow on the Sun but little of the light the deck scatters down, while the deck's base is lit by its own model; the far fade goes to a clear sky's blue under an overcast. Kin: gw-128, gw-105, gw-134
      Found 2026-12-06: the deep layer's diffuse light was lit as the Sun's beam, self-shadowed; fixed in the tree (beam and diffuse split, puff 1,593 to 2,456 cd/m² under a 4,411 deck). The blue: far puffs fade into dunstkreis' clear sky under the front, not fixed, proposal in `reviews/2026-12-06-gewoelk-one-ground-shadow.md`
      Round 3, 2026-12-06: built, the air under a deep layer takes its shade as the layers pass has it (`layerread.wgsl` shared), far puffs fade towards gray, b/r 1.07 to 1.04 by the deck's 1.00; no deep layer, bit for bit; far puffs now show as gray specks at the horizon, a look question (`reviews/2026-12-06-gewoelk-round3.md`)
- [ ] **gw-136** [P1] gw Fig. 1 with a low Sun, air "in-scattering": the far clouds at the horizon stand as a dark brown band with a hard lower edge, where "blend" shows them pale in haze (pictures of Q-136, 2026-12-06, 15:30 in December). Unchecked: whether the aerial volume lacks light far out, or the clouds' own light there is too low (kin: gw-129, gw-105)
- [x] **gw-137** [P1] (Dropped 2026-12-13: moot after Q-149, voxel and 2.5D never in one frame.) One march through both cloud sources (Daniel, 2026-12-06: overlapping voxel clouds and deep layer still do not compose right). Today the cloudscape and the deep layer are marched apart, one color, transmittance and mean distance a pixel each, and `compose.comp.wgsl` orders them by their middles, wrong by construction where they reach through one another (gw-128, gw-124, gw-116). Design first: one loop sampling the voxel volume and the layers' densities at each step, against baking all into one volume (Q-137)
- [ ] **gw-138** [P2] gw Fig. 14: the bar's play ran the page's moment only, the clouds hung on a hidden "animate"; one play now, the figure's clock, on the right (site, 2026-12-06). Open: whether the time of day should run with it as in the designers
- [ ] **gw-139** [P0] A synthetic cloud set as a figure of the chapter (Daniel, 2026-12-06, on Q-134): voxel puffs and deep layer towers alone, side by side, one shadowing the other, one inside the other, in front and behind, with debug views, to check shadow casting, occlusion and merging before any more fixes by eye. His observation: puffs merged with towers differ in density or do not take the tower's shadow
- [ ] **gw-140** [P1] Readability of gewoelk's source (Daniel, 2026-12-06: the WGSL and the TypeScript are hardly readable). Review first, no rewrite: where it is hard to follow and why (`clouds.ts` at over a thousand lines in one factory, dense one-liners, comments that tell history instead of intent, names), with before and after samples of two or three places for him to judge, then a plan by file. Belongs before the freeze (gw-015), since a rewrite after it costs twice.
- [x] **gw-141** [P0] Black stripe at the horizon in gw Fig. 1 (Daniel, 2026-12-06): the last pass finds the ground by a straight ray, the sky pass by the horizon the air lifts; in the band between, ground is treated as sky and goes black. Reproduced, gone with refraction off. Fix: Q-138 answered 2026-12-13, a horizon input on gewoelk's air, dunstkreis exposes its value. Done 2026-12-14 on the branch `regress`: `horizonAltitude` on the cloud passes' params, dunstkreis exports `apparentHorizon`, `tests/horizon.spec.ts`
- [ ] **gw-142** [P0] The red light under the clouds at sunrise and sunset is gone (Daniel, 2026-12-06, with an old render of the library and a photo of his): undersides stay grey and brown with the sun on the horizon, though `clearingFromKm` and `clearingKm` were made for exactly this. Not the high sheet's shadow: with the sheet off it looks the same. To check next: the sunlight table by apparent elevation, the way to the sun through the slab towards the clearing, the ground's shade and the ambient share, against the commit the old picture came from (2026-11-04). Reference pictures first, his photo as the goal
- [ ] **gw-143** [P0] Far clouds drawn black in front of a near one (Daniel's screenshot in the test scene, 2026-12-12, against the Sun at sunrise): copies of the puff some 30 km off show as black blobs over the near cloud's thin lower fringe, while those beside it are lit. Suspect the composition by one mean distance a pixel, or the cloudscape's light beyond its grid; to reproduce with the scene's clearing off and its debug views
- [x] **gw-144** [P1] Shadows on the ground differ in color by their source (Daniel's screenshot of the test scene's case "shadows", 2026-12-12): the puff's bluish and light, the tower's near black. `compose.comp.wgsl` dims the air in front of the ground (`airKept`) by the deep layer and the high sheet only, as if all air along the ray lay in their shadow; the cloudscape's shadow leaves the air's light. One rule for all sources: at least the same term, better the air shaded only where the ray runs through the shadow (the layered model's epipolar shadow table)
- [ ] **gw-145** [P1] The layered model takes dunstkreis' aerial perspective in place of its own `fadeKm` (the rest of Q-141, 2026-12-13): today fronts in gw Fig. 1 and the hero, the layered designers and gw Fig. 14 fade by their own haze, not by the volume the voxel clouds use.
- [ ] **gw-146** [P1] Sky light on a tower's flank (Q-143, 2026-12-13): the deep layer takes the sky's light down to the nearest upper surface along the top's slope, not only from straight up; the voxels' ambient matched to it later.
- [ ] **gw-147** [P1] Softness after Q-122 (2026-12-14): the layered low layer to about 0.2 (the near heaps keep their inner texture), the voxel overcast deck held at 0.2 until the cheaper soft edge (gw-127) exists.
