# Illustration-only features in the libraries (2026-11-28)

Read-only audit: what exists in `packages/*` only because a chapter figure (or a test) uses it, and what it costs a user who never turns it on. Judged from the code, no benchmarks (the GPU was busy). Working tree of 2026-11-28 with another agent's uncommitted renames (`hdToneMap`, `hdApplyWhiteBalance`, `hdWhiteBalanceMatrix`), so functions are named, lines are approximate. Figures are named by id or by caption order where the chapter's order is clear.

## Short answer

Not a large issue. The packages already compile almost every figure switch out: dunstkreis through `DK_*` overrides, nachtgestirn through its `NG_FIXED_FLAGS` variant, sternenheer's lines through a variant of their own, rundbild through `RB_*` overrides and separate passes, helldunkel's curves through each consumer's `*_TONE_MAP` override. Only two things put figure-only work on a default user's GPU every frame: the meter's four extra histograms, and gewoelk's god rays and adaptive stride. The god rays and stride cost bindings and textures, and their code is spliced into the march. The rest is shader text compiled for nothing, uniform words, idle bindings, and public API that would freeze at 1.0.

## Per package

### helldunkel (6 candidates)

| Candidate | Used by | Off: compiled out or always there | Cost | Remedy |
|---|---|---|---|---|
| Meter's red, green, blue and peak histograms (`hdMeterCount` in `meter.comp.wgsl`, `MeterHistogram.red/green/blue/peak`) | Range figure (`range.ts`), `environment/hdri.ts`; resolve, `readLuminance`, `readEV100` use luminance only | **Always there, per texel:** a 5-channel loop of global `atomicAdd`, 4 of them unused | 4 of 5 atomics per texel; 32 KB of the 40 KB `counts` buffer and of each staging readback. The meter takes 1.18 ms on a 4K HDRI (bench.json); the share of the extra channels needs a measurement | Override `HD_METER_CHANNELS` (1 or 5) behind an option such as `histograms: "luminance" \| "all"`; the site asks for all |
| `hdWhiteBalanceMatrix` (GPU builder) | Tests only (`whitebalance.spec.ts`) | Dead text in every consumer's shader and in 4 dists | ~12 lines | Move to the tests or a lab snippet, unless GPU-metered white is planned |
| `hdBayer` (ordered dither) | Banding figure (`banding.ts`) | Dead text in 4 dists | ~11 lines | Move into `site/src/components/helldunkel/banding.ts` |
| `blueNoiseData`, `BLUE_NOISE_SIZE` exports | Tests | Tree-shakeable | API only | Unexport |
| Unused white-point helpers (`whiteFromChromaticity`, `adaptationDegree`, `applyWhiteBalance`, `D65_WHITE`) | Tests only | Tree-shakeable | API only | Drop or unexport before 1.0 |
| Meter compiled as two shader modules from the same text | Every meter user | Always | Compile time | One module, two entry points (not figure-made, found on the way) |

Fine as they are: the tone curves, including "clip", "aces" and "agx" (each consumer picks one by override, the rest is dead text of 8.3 KB per dist); night vision (`hdDarkAdaptedEye`, override-gated in every consumer); glare; meter `focus`, `mask`, `percentiles`.

### rundbild (1 candidate)

| Candidate | Used by | Off | Cost | Remedy |
|---|---|---|---|---|
| BC6H encoder (`createBc6hPass`, `bc6h.comp.wgsl` `rbEncodeBc6h`, 502 lines) | Only `site/src/components/rundbild/projections.ts` | Separate factory and module, tree-shakeable; nothing on the GPU | 18.7 KB of the 55.7 KB `dist/index.js` for an unbundled import | Move to a lab module the site imports from source, or its own subpath |

Fine: octahedral, fisheye and sphere projections (`RB_PROJECTION` override; dunstkreis' Generator exports them, a real tool), fading environments, ground and lifted horizon, IBL. Each is an override or its own pass.

### dunstkreis (9 candidates)

| Candidate | Used by | Off | Cost | Remedy |
|---|---|---|---|---|
| `debugGrid`, `gridInk`, `pixelRatio`; `grid.wgsl` (`dkGridOverlay` and friends), `dkDebugOverlay` | Figs sky (1), sky-parts (4), refraction (5); sternenheer and nachtgestirn renderers | Branch compiled out by `DK_DEBUG_GRID`, but `skySource()` always appends `grid.wgsl` | 102 lines (5.7 KB) parsed and compiled into every sky and cube pipeline (compile time, not frame time). The 2 uniform words sit in alignment slack, 0 B | Append `grid.wgsl` only with `debugGrid`; group as `debug: { grid, ink, pixelRatio }`, or move the overlay to a site post pass |
| `scattering: { single, multiple }` (`DK_SINGLE_SCATTERING`, `DK_MULTIPLE_SCATTERING` in `dkRaymarchStep`) | Fig sky-parts (4), tests | Compiled out | 0 at runtime; two override names frozen in the public `common` snippet | Keep the overrides, mark the option `@internal` or move it under a lab options object |
| Ground grid pass (`createGroundGridPass`, `groundgrid.wgsl`, `groundgridlayer.comp.wgsl`) | Site only (the rail's ground grid in four chapters), tests | Separate, lazy | ~12 KB of dist; blocking `createComputePipeline` when used | Move to `site/src/components/scene/` |
| Shimmer pass (`createShimmerPass`, `shimmer.wgsl`, `shimmerlayer.comp.wgsl`) | Tests and an mdx code sample; the Shimmer figure uses nachtgestirn's own copy | Separate, lazy | ~17 KB of dist, a duplicate | Keep one copy: drop it here or have nachtgestirn build on it |
| `OSGHIMMEL_ATMOSPHERE_MODEL`, `RGB_ATMOSPHERE_MODEL`, `colorConversion: "samples"` | Model choice in Figs sky (1) and generator (16), tests | No WGSL | A few hundred bytes; one `earthAt` at import | `./research` subpath or the site |
| `MULTI_SCATTERING_LOG2_OFFSET` | Table previews (Figs 7, 16) | None | Leaks an encoding | A decode helper, or lab |
| Seeing helpers (`scintillationIndex`, `SEEING_WAVELENGTH_M`, `turbulence*`, `zenith*`) | Fig flicker (13), tests | None | Small dist | `@internal` or `./research` |
| `skyIrradiance()`, `moonIlluminance()` | Tests only | Nothing until called | API | One `readLight()` |
| `discAlpha` | Fig refraction (5) only | Compiled out, one select | 0 | Keep (a compositing feature); add a test |

Correction to the API review: `spectral.ts` (`fitSpectrumToRgb`, the 85 training spectra) is not research code, it runs for every user on the first `spectrumToRgb`. Baking the default matrix would save that CPU time (a CPU measurement, likely milliseconds).

### gewoelk (6 candidates)

| Candidate | Used by | Off | Cost | Remedy |
|---|---|---|---|---|
| God rays (`godRays` option; `godrays.comp.wgsl` `gwGodRays*`; `GW_GOD_RAYS` in `gwLayers`) | Weather lab (`lab/weather.ts`), hero toggle, one test; not in the README | Reads compiled out, table pipelines lazy. **Always there:** `godrays.comp.wgsl` concatenated into every march module (`layerpass.ts` `march = [...]`), binding 7 `gwGodRaysTable`, two 1x1 textures; `gwGodRaysWay` evaluated per pixel as a dead value | 183 lines (~10.4 KB) in the march; 1 binding; 16 B textures. Whether the binding or dead call changes the march's registers needs an A/B | Drop (gw-042), or splice the file and binding in only when on |
| Adaptive stride (`adaptiveStride`, `GW_LAYER_ADAPTIVE`, `gwLayerClear`, `layerpyramid.comp.wgsl`, getter `pyramids`) | Weather lab, one test; its own JSDoc says it measured no faster | Loop branch compiled out, pyramid pipeline lazy. **Always there:** binding 9 `gwLayerPyramids`, a 1x1x3 texture, `gwLayerClear` text, a dead `stride` variable in the step loop | ~4.1 KB WGSL in the march + 1.5 KB module; 1 binding | Drop all of it |
| Inspection getters (`mapTexture`, `modelingTexture`, `lightTexture`, `ambientTexture`, `LayerMarch.maps`, `HighSheetPass.map`) and `COPY_SRC` on every texture | Fig clouds' texture panels, designer labs, test readback | Getters free; `COPY_SRC` always set | May cost a driver its compression or layout; needs a measurement | Internal accessor; `COPY_SRC` only under a creation flag |
| Sub-pass uniforms and factories on the index (`LayerMarch.uniforms`, `HighSheetPass.uniforms`, `createLayerMarch`, `createHighSheet`, `DEFAULT_LAYER_MARCH`) | Only `lab/composite.ts` | No runtime cost | Freezes uniform layouts as API | Unexport; source-only internal module |
| Rainbow and corona optics helpers (`bowRadius`, `bowTop`, `bowDirection`, `rainbowPhase`, `diffractionLobe`, `coronaShare`, ...) | Rainbow figures, dunstkreis Fig glows (14), tests | Tree-shakeable; but `rainbowTable`'s Airy code always ships and runs 47 to 72 ms on the first rain | ~23 KB source | `./rainbow` subpath or source-only; precomputed tables (gw-048, gw-072) |
| `firstKeyframe` and step names from `Keyframes.advance` | Fig clouds-change (`change.ts`) | Free | API | Internal; keyframes themselves are a real feature, fully lazy |

Unused by anything, not even the site: `EVOLUTION_PERIOD`, `DRIFT_PERIOD_KM`, `sizedCloudscape`, `slabHeightKm`, `LAYERED_QUALITY`, `mixWeather`, `CORONA_WAVELENGTHS`, `CloudPass.cloudsTexture`.

### sternenheer (3 candidates)

| Candidate | Used by | Off | Cost | Remedy |
|---|---|---|---|---|
| `debug`, `inspect()`, `timings()`, `StarsInspection`, `fromHalf`, the clock query set | Fig passes (`passes.ts`), `gewoelk/lab/lab.ts`, `spread.spec.ts` | GPU cost zero (no query set, no extra `COPY_SRC`) | ~140 TS lines in the `createStarsPass` closure, about 3 KB minified, not tree-shakeable | Separate inspector module, or keep as the documented debug API until the unified report |
| `readStars()`, `StarImage`, `ShSplat.whole/spread` | Figs onestar and loupe (`starpatch.ts`), tests | Two 4 B stores per star in `shBin`; struct stays 48 B by alignment | Negligible | Move with `inspect` |
| Spread exports (`spreadWeights`, `spreadLevelWidth`, `spreadGrid`, `spreadLevels`, `deepStarBlocks`) | Tests only | Tree-shakeable | API | Unexport; tests import source as they already do for `paramsData` |

Constellation lines verified free when off: no module, pipeline, buffer or binding unless `drawsLines`; their fields live in their own 48 B `ShLineParams`. Left over: ~7.5 KB of WGSL strings in dist, and the two line pipelines compile synchronously inside `encode` on first use (a hitch, needs a measurement; not a cost to a user who never turns them on).

### nachtgestirn (5 candidates)

The generic `ngCompose` pipeline reads `ngParams.flags` per pixel, then `fixedFor` compiles an `NG_FIXED_FLAGS` variant in the background that drops the branches. So a flag feature costs per-pixel work only for the frames before its variant is ready, plus compile time, uniform words and bindings.

| Candidate | Used by | Off | Cost | Remedy |
|---|---|---|---|---|
| Detail strip (`MoonMapsOptions.detail`, `ngDetailUv`, `ngInDetail`, `NG_DETAIL`) | Nobody: no figure, test or shipped file | Compiled out | ~45 lines in the main shader; bindings 5 and 6 bound blank; 16 B uniform | Drop for 1.0, or test it |
| `filter` "nearest", "bilinear", "trilinear" (`NG_MAP_BSPLINE`, extra sampler) | Nobody; everyone passes "anisotropic" | Override | ~15 TS lines | Drop |
| Eclipse's default umbra table | Figs shadow (11), umbra-light (12), eclipse-photos (13) | Flag, compiled out in the variant | 1024 B of the 1664 B tables buffer always written; `typicalUmbra()` at module load; 36 B uniform | Keep the feature; make the default table lazy, unexport `umbraLightAt`, `UMBRA_SAMPLES` |
| `wgsl.hapke1963` on `./wgsl` | Fig laws (5) via site `renderer.ts`, a test | Unused string, tree-shakeable | 36 lines, ~1.3 KB | Move next to Lambert and Oren-Nayar in `site/.../laws/` |
| Shimmer and roughness bindings 9 to 13 | Figs moon (15), photo (2), globe (1) | Pipelines and textures lazy; bindings always bound blank | 5 idle bindings of 14, 32 B uniform | Keep; fold into layout variants if bind group churn measures |

Fine: `reflectance` (a snippet, another pipeline), `mapColor` (CPU matrix), `softShadowsFrom`, `albedoMap`/`relief`/`shadows` flags, `darkAdapted`.

### sternzeit (2 candidates)

Constants shown only in the chapter's tables (`APPARENT_MAGNITUDE_LIMIT`, `ATMOSPHERE_THICKNESS_*`, `viewDistanceWithinAtmosphere`), and helpers with no user outside the package (`stars.multiplyMatrix3`, `vectorToEquatorial`, `precessionMatrix`, `B1900`, `B1950`, `J2050`, `julian*SinceStandardEquinox`). Namespaces are object literals, so their members do not tree-shake one by one; the amount is small. Remedy: drop the dead helpers, keep the table constants as documentation values.

## Already drawn well: figure code in the site

- nachtgestirn: Lambert and Oren-Nayar laws (`laws/*.wgsl`), the comparison stripes (`stripes.comp.wgsl`, textures only while comparing), `lobes.ts`.
- gewoelk: formation and cirrus research shaders, designer labs (`lab/`), false-color `SHOW` modes (`textures.ts`), keyframe pacing (`change.ts`), the bow view.
- dunstkreis: turning ingredients off (`without()`), GPU timing (`clocks.ts`), table previews, Stages and Lookup shaders built on public snippets.
- sternenheer: tile heatmaps (`passes.ts` from `inspect().tiles`), star patch and loupe, color plots, benches.
- helldunkel: dither comparison (`banding.ts`), tone graphs, range plots; per-pixel uniform curve switches live only in site shaders.
- rundbild: storage format emulation and error maps, ground math copies, SH by hand.
- The pattern for a lab module exists already: several figures import `packages/*/src/wgsl/internal.js` from source, absent from `dist`.

## Debug and inspection APIs today (to be replaced by the unified report)

- **dunstkreis:** `debugGrid`, `gridInk`, `pixelRatio`; `skyViewTexture`, `skyViewScale`, `aerialPerspective`, `lightBuffer`; `meteredEV100()`, `sunIlluminance()`, `moonIlluminance()`, `skyIrradiance()`; `readTexture()`; `MULTI_SCATTERING_LOG2_OFFSET`; `skyRequirements()`, `unmetRequirements()`. No timings.
- **gewoelk:** texture getters on `CloudPass`, `LayerMarch`, `HighSheetPass`; `LayeredCloudPass.sky`; `memoryBytes` on all passes; `timestampWrites` on creation, update, encode and keyframes; `Keyframes.stale/pending/ready`; `update()` returning whether it rebuilt.
- **sternenheer:** `debug`, `inspect()`, `timings()`, `readStars()`, `EncodeOptions.timestampWrites`.
- **nachtgestirn:** `EncodeOptions.timestampWrites`, `onReady`; CPU readers (`surfacePoint`, `selenographicPoint`, `umbraLightAt`, `shimmerScales`, `mapWidthFor`).
- **helldunkel:** `MeterPass.readHistogram()`, `readLuminance()`, `readEV100()`, `counts`, `result`. No timings.
- **rundbild:** `IrradiancePass.readSH()` only.

## The ten worst, by cost to a user who uses none of it

1. **helldunkel meter's four extra histograms**: 4 global atomics per texel, 32 KB buffer plus readback, for one figure. The only figure-only work in a hot loop that is never compiled out (for meter users).
2. **gewoelk god rays**: 183 lines in every march module, binding 7, two textures, a dead per-pixel call.
3. **gewoelk adaptive stride**: binding 9, a texture, `gwLayerClear` text, a dead variable in the step loop; measured no faster.
4. **dunstkreis `grid.wgsl`** compiled into every sky and cube pipeline (102 lines of compile time).
5. **nachtgestirn detail strip**: ~45 lines in the main shader, two blank bindings, 16 B uniform, used by nobody.
6. **gewoelk `COPY_SRC` on every texture** for inspection (possible lost compression, unmeasured).
7. **nachtgestirn default umbra table**: 1 KB written to every pass and computed at module load.
8. **gewoelk rainbow optics**: Airy code always shipped, 47 to 72 ms CPU on first rain (shared with a real feature).
9. **rundbild BC6H encoder**: 18.7 KB of dist for one figure.
10. **sternenheer `inspect`/`timings`/`readStars`**: ~3 KB minified that cannot be tree-shaken.

Runner-ups with API cost only: dunstkreis' ground grid and duplicate shimmer pass, gewoelk's exported sub-pass uniforms, the test-only exports in helldunkel, sternenheer and sternzeit.

## Where a measurement would be needed

The meter with 1 against 5 channels; the gewoelk march with the god rays text and bindings 7 and 9 stripped (registers, occupancy); `COPY_SRC` on 3D storage textures; dunstkreis sky pipeline compile time with and without `grid.wgsl`; nachtgestirn's generic against its fixed pipeline for the frames before the variant is ready.

## Measured

Measured 2026-11-28 under Dawn in Node (`webgpu` 0.6.1, instance created with `disable-dawn-features=timestamp_quantization`, timestamp queries around each pass), on an AMD Radeon RX 7900 XT (RDNA 3, Navi 31) that Dawn reports as "radv: Mesa 26.2.6". A is each package built from the working tree as it stood (other agents' uncommitted changes included), B a copy of its `src` with one change, built to a scratch `dist` with the package's own `rolldown.config.ts`; nothing in the repository was edited. Both builds were loaded into one process and device, taken in turn round after round, the order flipped each round, every frame submitted and waited on, after a warm-up of 50 to 100 frames each. Medians and percentiles are over all frames; the difference is the median of the rounds' B/A ratios, with the lowest and highest round in brackets. One more check rendered one frame of every A and B at 640x360 and compared them: bit for bit identical in all four cases, and the meters' results identical. Every run waited for no `scripts/bench.mjs` to run and held the shared GPU lock. GPU load over the 2 s before each run: 0 to 2 %, apart from a single first sample of 16 to 90 % in some runs, the end of the run before it (it fell to 0 within 0.2 s).

### 1. helldunkel's meter: five histograms against one

Default reading (`encode(encoder, source)`), rgba16float sources filled on the GPU with a scene of eight stops of gradient, three of cloudy noise, grain and a small bright spot, so neighboring texels share bins as in a real image. The timed pass holds the counting and the one-thread resolve; the `clearBuffer` before it is outside.

| Source | Variant | Median | p10 | p90 | Rounds | Frames |
|---|---|---|---|---|---|---|
| 2D 1920x1080 | A, 5 histograms | 0.860 ms | 0.839 | 0.885 | 9 | 2700 |
| 2D 1920x1080 | B, luminance only | 0.435 ms | 0.413 | 0.464 | 9 | 2700 |
| Equirectangular 4096x2048 | A | 2.605 ms | 2.582 | 2.627 | 9 | 2700 |
| Equirectangular 4096x2048 | B | 0.889 ms | 0.866 | 0.915 | 9 | 2700 |
| Cube 6 x 512 | A | 0.472 ms | 0.449 | 0.530 | 9 | 2700 |
| Cube 6 x 512 | B | 0.336 ms | 0.313 | 0.367 | 9 | 2700 |

B against A: 2D -49.5 % (-49.7 to -49.1), -0.43 ms; equirectangular -65.9 % (-66.0 to -65.8), -1.72 ms; cube -28.7 % (-33.7 to -27.7), -0.14 ms. **Real**, far beyond the 15 % threshold and the rounds' spread. Memory: `counts` 40960 B to 8192 B, 32 KB less, and as much less for each staging buffer `readHistogram` creates. The absolute numbers depend on how the scene spreads over the bins (contention on the atomics); the site's 1.18 ms on a 4K HDRI in Chromium is another scene.

### 2. gewoelk's layered march without the god rays and adaptive stride leftovers

`createLayeredCloudPass` with `quality: "medium"`, `background: false`, weather "towering" (deep towers at 0.3), into a 2560x1440 rgba16float target, so the march runs at 1280x720; `godRays` and `adaptiveStride` off in A. B: `godrays.comp.wgsl` no longer concatenated, bindings 7 and 9 gone from the shader and the bind group, `gwLayerClear`, `GW_LAYER_ADAPTIVE` and the `stride` variable removed.

| Pass | Variant | Median | p10 | p90 | Rounds | Frames |
|---|---|---|---|---|---|---|
| `gewoelk:layers` (march) | A | 1.688 ms | 1.587 | 1.797 | 9 | 1350 |
| `gewoelk:layers` (march) | B | 1.687 ms | 1.580 | 1.797 | 9 | 1350 |

Frame time: 0.0 % (-0.6 to +0.5). **Noise**: the dead code and idle bindings cost the march nothing. RADV's statistics agree: A and B both 72 VGPRs, 20 waves per SIMD, no scratch, 33504 against 33516 B of code (A spills 10 SGPRs, B 8). The high sheet and the composition were unchanged too (-0.9 % and -1.2 %, inside their spread).

Cold pipeline creation of the march alone, 16 repetitions, each on a fresh device after a throwaway pipeline, the source salted with a unique comment so Dawn's module and pipeline dedup cannot hit, and `MESA_SHADER_CACHE_DISABLE=true RADV_DEBUG=nocache` so neither of the driver's caches can (the same source compiled twice on one device took 0.4 ms for the module the second time, and the full 87 ms for the pipeline, so no driver cache was in play):

| Step | Variant | Median | p10 | p90 | Repetitions |
|---|---|---|---|---|---|
| Shader module (Tint parse) | A, 1534 lines, 80.0 KB | 8.6 ms | 8.3 | 8.8 | 16 |
| Shader module | B, 1248 lines, 64.0 KB | 6.1 ms | 6.1 | 6.4 | 16 |
| Pipeline | A | 87.7 ms | 87.4 | 88.7 | 16 |
| Pipeline | B | 82.5 ms | 81.9 | 83.0 | 16 |
| Total | A | 96.2 ms | 95.8 | 97.4 | 16 |
| Total | B | 88.7 ms | 88.1 | 89.4 | 16 |

Total -8.0 % (-13.1 to -6.8), -7.5 ms, consistent in every repetition but under 15 %: **small but real**, 7.5 ms once per pass creation, nothing per frame.

### 3. `COPY_SRC` on gewoelk's textures

B drops `COPY_SRC` from the `usage` of `clouds.ts`, `layerpass.ts` and `highsheet.ts` (maps, voxel volumes, detail noise, outputs, depth); the keyframe copies keep it. Both at 2560x1440: the layered pass as in 2, the voxel pass with the medium sampling's options (`scale` 0.5, 256 steps, grid 256 x 64, keyframes off), timed over its march and composition.

| Pass | Variant | Median | p10 | p90 | Rounds | Frames |
|---|---|---|---|---|---|---|
| `gewoelk:layers` (layered march) | A | 1.679 ms | 1.586 | 1.798 | 9 | 1350 |
| `gewoelk:layers` (layered march) | B | 1.679 ms | 1.597 | 1.801 | 9 | 1350 |
| `gewoelk:clouds` (voxel march + compose) | A | 1.377 ms | 1.172 | 1.519 | 9 | 1350 |
| `gewoelk:clouds` (voxel march + compose) | B | 1.375 ms | 1.162 | 1.503 | 9 | 1350 |

Layered -0.2 % (-1.1 to +1.0), voxel -0.4 % (-1.5 to +0.9). **Noise**: on RADV the flag costs nothing. Another driver (a tiled mobile GPU, Metal, D3D12) may lay textures out differently; this measurement cannot speak for those.

### 4. dunstkreis' sky pipeline with and without `grid.wgsl`

B leaves `grid.wgsl` out of `skySource()` and drops `dkDebugOverlay` and the `DK_DEBUG_GRID` branch from `sky.comp.wgsl` (the override itself stays in `features.wgsl`). Descriptors captured from `createSkyPass` and `createCubePass` with default options, then compiled alone, 12 repetitions, caches defeated as in 2.

| Pipeline | Variant | Median total | p10 | p90 | Repetitions |
|---|---|---|---|---|---|
| `dunstkreis:sky` | A, 2253 lines | 299.1 ms | 296.6 | 304.2 | 12 |
| `dunstkreis:sky` | B, 2140 lines | 295.4 ms | 293.4 | 299.5 | 12 |
| `dunstkreis:skyCube` | A | 238.4 ms | 236.8 | 240.8 | 12 |
| `dunstkreis:skyCube` | B | 235.3 ms | 232.6 | 237.1 | 12 |

Sky -1.4 % (-13.7 to +6.3), -3.7 ms, of which 0.6 ms in the module; cube -1.7 % (-3.4 to +0.3), -3.2 ms. **Noise** by the 15 % rule; even taken at face value, about 3 ms of a 300 ms compile.

Frame time of the sky pass at 2560x1440, default options:

| Variant | Median | p10 | p90 | Rounds | Frames |
|---|---|---|---|---|---|
| A | 0.372 ms | 0.354 | 0.404 | 9 | 1800 |
| B | 0.368 ms | 0.350 | 0.390 | 9 | 1800 |

-1.8 % (-6.1 to +2.9): **unchanged**, and the images were identical.

### Worth acting on

Only the meter. Counting luminance alone halves the pass on a 1080p frame and cuts it by two thirds on a 4K panorama (1.7 ms saved per reading here), plus 32 KB of buffer and of every readback, so the `histograms: "luminance" | "all"` option the audit proposes pays off for every meter user. gewoelk's god rays and adaptive stride leftovers cost no frame time, no registers and no occupancy; removing them saves about 7.5 ms of cold compile per layered pass, which is a reason to drop them as planned (gw-042) but not an urgent one. `COPY_SRC` measured free on RADV, and `grid.wgsl` costs about 3 ms of a 300 ms sky compile and nothing per frame: neither is worth a change for performance, only for tidiness or API reasons.
