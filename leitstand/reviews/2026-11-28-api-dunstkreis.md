# API review: @himmelszelt/dunstkreis (2026-11-28)

Scope: `packages/dunstkreis` at main 147ad72, version 0.1.0, entries `.` and `./wgsl`. Read-only review; `pnpm typecheck` passes. Usage counts come from grepping `site/src`, `site/scripts` and `packages/{gewoelk,sternenheer,nachtgestirn,rundbild,helldunkel,sternzeit}`. S = used by the site, O = used by another package (src or tests), "-" = not used outside dunstkreis.

## 1. Surface inventory

### TypeScript, entry `.` (116: 78 values including the `wgsl` namespace, 38 types)

| Name | Kind | Use | One line |
|---|---|---|---|
| AtmosphereModel | type | S | physical model: planet, 4 wavelengths, spectra, layers, refractivity |
| ExponentialLayer, TentLayer, PlanetGeometry | types (3) | - | parts of the model |
| PrecomputedTextureConfig | type | S | table sizes and sample counts |
| Spectral | type | S | 4-tuple at the model's wavelengths |
| DEFAULT_ATMOSPHERE_MODEL | const | S, O | Earth at 630/580/510/440 nm, fitted to RGB |
| RGB_ATMOSPHERE_MODEL, OSGHIMMEL_ATMOSPHERE_MODEL | consts (2) | S | Bruneton's 3 wavelengths; osgHimmel verbatim |
| DEFAULT_TEXTURE_CONFIG | const | S | 256x64, 128x64, 128x256; 100/40/30 samples |
| atmosphereTopRadiusKm | fn | - | ground radius plus thickness |
| luminanceScale | fn | - | spectrum scale to `solarIlluminance` |
| spectrumToRgb | fn | S | 3x4 matrix, cached per wavelength set |
| DEFAULT_WAVELENGTHS | const | S | [630, 580, 510, 440] |
| fitSpectrumToRgb | fn | S | least-squares fit to sky spectra |
| luminanceOf | fn | S | Rec. 709 luminance |
| ozoneAbsorptionAt, rayleighAt, solarIrradianceAt, reflectanceAt | fns (4) | S (3), - (reflectanceAt) | spectral data per nm |
| rgbOfSpectrum, skySpectrum | fns (2) | S | research helpers |
| AutoExposureKey, Tint | types (2) | S | exposure ramp key and grade |
| autoExposureCompensation, autoExposureTint | fns (2) | S | ramp evaluated on the CPU |
| ev100FromLuminance, exposureFromEV100 | fns (2), helldunkel re-export | - | EV100 math |
| WhiteBalance, ToneCurve | types (2), helldunkel re-export | S (via helldunkel) | |
| NO_WHITE_BALANCE, whiteBalance | values (2), helldunkel re-export | - (site imports helldunkel) | |
| ATMOSPHERE_UNIFORM_SIZE, atmosphereUniformData | const, fn | - | `DkAtmosphere` packing, 192 B |
| Aureole, QualityConstants | types (2) | - | |
| aureoleConstants, pipelineConstants | fns (2) | - | override records for own pipelines |
| DEFAULT_AUREOLE, DEFAULT_QUALITY, LENS_VEIL | consts (3) | S (2), - (DEFAULT_QUALITY) | |
| DeviceRequirements, RequirementOptions | types (2) | - | |
| skyRequirements, unmetRequirements | fns (2) | S | device features and limits |
| PrecomputeOptions | type | - | `{ model?, config? }` |
| precomputeAtmosphere | async fn | S | transmittance and multiple-scattering tables |
| MULTI_SCATTERING_LOG2_OFFSET | const | S | encoding of the MS table |
| SkyPassOptions | type | S | options of the sky pass (19 fields) |
| createSkyPass | async fn | S | the sky pass |
| SkyPass, SkyParams, AtmosphereLUTs | types (3) | S | pass, per-frame params, tables |
| SkyCubeOptions, SkyCubePass | types (2) | S | cube map pass |
| AerialPerspectiveOptions, AerialPerspectivePass, AerialPerspectivePassOptions, AerialPerspectiveScene, AerialPerspectiveVolume | types (5) | - | aerial perspective |
| clampObserverHeight, MIN_OBSERVER_HEIGHT_M, MAX_OBSERVER_HEIGHT_M | fn, consts (2) | S (fn, 12 files), - | 1 m to 408 km |
| airRefractivity, airTransmittance, apparentDirection, apparentHorizon, lightThroughAir, refractionAngle | fns (6) | S, O (lightThroughAir), - (apparentHorizon) | CPU twins of the traced air |
| discUncovered | fn | S | eclipse disc share |
| Air, AirTable | types (2) | S | |
| AIR_TABLE_FORMAT, AIR_TABLE_ROWS, AIR_TABLE_WIDTH | consts (3) | S (WIDTH) | |
| airAt, airLift, airShows, airTable, airTableFrom, liftedDirection, unbentDirection | fns (7) | S, O (airAt, airTable, liftedDirection) | air table and lookups |
| createAirTexture, writeAirTexture | fns (2) | S, O (create) | |
| PathTurbulence, Seeing, Turbulence | types (3) | S (Seeing) | |
| SEEING_UNIFORM_SIZE, SEEING_WAVELENGTH_M | consts (2) | S (WAVELENGTH) | |
| scintillation, scintillationIndex, seeingUniformData, shimmerScales, turbulenceStrength, turbulenceThrough, turbulenceWind, zenithScintillation, zenithTilt | fns (9) | S (2), O (seeingUniformData), - (6) | seeing model |
| ShimmerParams, ShimmerParts, ShimmerPass, ShimmerPassOptions | types (4) | - | |
| AIR_CHANNEL_DISPERSION, AIR_DISPERSION | consts (2) | S | dispersion, twice |
| createShimmerPass | async fn | S | shimmer over a layer |
| shimmerExtent, shimmerReach, shimmerShows | fns (3) | - | |
| GroundGridPass, GroundGridView | types (2) | S | |
| createGroundGridPass, GROUND_GRID_STRENGTH, groundGridOffsets | fn, const, fn | S only | flight grid |
| TexturePixels, readTexture | type, async fn | S | readback |
| wgsl | namespace | S (7 files) | the whole `./wgsl` entry again |

### WGSL, entry `./wgsl` (37)

| Name | Kind | Bindings | Use | One line |
|---|---|---|---|---|
| atmosphere | snippet | none | O (gewoelk), S | `DkAtmosphere`, `dkToRgb` |
| common | snippet | none, 5 overrides | O (gewoelk), S | geometry, bent path, densities, phases |
| lut | snippet | none | O (gewoelk), S | table parameterizations |
| sampling | snippet | none | O (gewoelk), S | table lookups |
| raymarch | snippet | none | - | march, eclipse, aureole, aerial segment |
| scattering | joined | none | - | atmosphere + common + lut + sampling + raymarch |
| scatteringWithQuality | joined | none | - | plus `quality`; unused |
| quality | overrides | - | - | 4 sample counts |
| features | overrides | - | - | 18 pass switches |
| frame | structs | - | - | `DkSkyParams`, `DkMetering` (internal layouts) |
| aerial | snippet | none | O (gewoelk), S | `dkAerialPerspective` lookup |
| air | snippet | none | O (sternenheer), S | air table lookups |
| seeing | snippet | none | O (sternenheer), S | `DkSeeing`, scintillation, own hashes |
| shimmer | joined | none | S | turbulence + `dkShimmerLayer` |
| sun | snippet | none | S | disc, limb, corona, chromosphere |
| camera | snippet | none | O (gewoelk, sternenheer, nachtgestirn), S | `dkUnproject`, `dkProjectRay` |
| grid | snippet | - | S | debug overlay |
| groundgrid | snippet | none | - | ground grid |
| spiral | snippet | - | S | Vogel spiral |
| sky, skyview, exposure, transmittance, multiscattering, aerialvolume, aerialapply, mipmap, groundgridlayer, shimmerlayer | entry points (10) | yes | - | the passes' own shaders |
| skyOutput, skyCubeOutput | fn (2) | yes | - | output binding by format |
| workgroupSum | fn | none | - | `dkWorkgroupSum`, reisszeug renamed |
| glare, tonemap, vision, whitebalance | re-export (4) | none | S | helldunkel's |
| cube | re-export | none | S | rundbild's |

## 2. Entry points and quick start

Fewest lines to a sky on screen (7, the chapter has this at `site/src/content/chapters/dunstkreis.mdx:98`; the README has none):

```ts
context.configure({ device, format: "rgba8unorm", usage: GPUTextureUsage.STORAGE_BINDING });
const luts = await precomputeAtmosphere(device);
const sky = await createSkyPass(device, { luts, format: "rgba8unorm", autoExposure: true });
sky.update({ sunDirection, inverseViewProjection });
const encoder = device.createCommandEncoder();
sky.encode(encoder, context.getCurrentTexture());
device.queue.submit([encoder.finish()]);
```

- Required: `device`, `luts`, `format`. Every `SkyParams` field is optional (`Partial`, defaults at `sky.ts:195`).
- Concepts to learn: 7. Tables vs pass; `update` vs `encode`; ENU true sun direction; inverse view-projection without translation; EV100 or the meter; a storage-capable target format; `observerHeightM` in meters.
- Traps: `getPreferredCanvasFormat()` is bgra8unorm on Windows and macOS and throws without "bgra8unorm-storage" (`sky.ts:291`). Without `autoExposure` the fixed `ev100: 14` (`sky.ts:200`) shows twilight as black. `dither` is off by default on an 8-bit target.

## 3. Conventions

- Factories: `create*Pass` async everywhere except `createGroundGridPass`, which is sync and compiles with blocking `createComputePipeline` (`groundgrid.ts:54`, `:66`). `precomputeAtmosphere` is async and resolves before the GPU work is done (documented, `luts.ts:42`).
- Ownership: the caller owns the device, targets, cube texture and `luts`; `SkyPass.destroy` frees its own resources and not the tables (good). `SkyCubePass` and `AerialPerspectivePass` have no `destroy` and die silently with their parent (`pass.ts:151`, `:216`). `ShimmerPass` and `GroundGridPass` do have one.
- Running: every pass records into a caller's encoder, except `SkyPass.update`, which submits on its own unless given an encoder (`sky.ts:692`, `:728`), and the readbacks (`sky.ts:587`), each with its own staging buffer and submit.
- Per-frame update, three patterns: `SkyPass.update(Partial<SkyParams>, encoder?)` stateful merge (`pass.ts:254`); `ShimmerPass.update(Partial<ShimmerParams>)` with no encoder (`shimmer.ts:96`); `GroundGridPass.encode(..., view)` per call (`groundgrid.ts:45`).
- encode signatures: target second for sky, cube and aerial (`pass.ts:157`, `:218`, `:289`), last for shimmer (`shimmer.ts:104`), optional and returned for the grid (`groundgrid.ts:45`).
- CPU argument order, three orders: `apparentDirection(direction, model, heightM)` (`refraction.ts:505`); `refractionAngle(model, heightM, altitude)` (`:431`), `airTransmittance(model, heightM, altitude, passes)` (`:449`); `lightThroughAir(model, direction, heightM, illuminance)` (`:478`); `airTable(model, heightM)` (`air.ts:127`).
- Off values, three spellings: `false` (`aureole`, `toneMap`), `null` (`sunDiscCeiling`, `pass.ts:114`), `0` (`veil`, `moonIlluminance`, `moonAngularDiameter`).
- Defaults disagree across layers. `dither`: TS option false (`sky.ts:287`), `DEFAULT_FEATURES` true (`quality.ts:79`), `DK_DITHER` true (`features.wgsl:14`). Aureole: `DEFAULT_AUREOLE` 0.05 (`quality.ts:149`), `DK_AUREOLE_SHARE` 0.0 (`common.wgsl:22`), so a shader composed from `wgsl.scattering` has none.
- Types: `SkyPassOptions.format: GPUTextureFormat` is checked at runtime (`sky.ts:38`, `:290`), while cube and aerial use literal unions (`pass.ts:126`, `:195`); `ShimmerPassOptions.format` is unchecked (`shimmer.ts:86`). Camera matrix: `Float32Array` (`pass.ts:53`, `shimmer.ts:36`) vs `ArrayLike<number>` (`groundgrid.ts:22`).
- Defaults of the camera: the sky pass defaults to a valid camera and says zeros give NaN (`sky.ts:198`); the shimmer pass defaults to zeros (`shimmer.ts:139`).
- Units: heights in m (`observerHeightM`), planet and aerial reach in km (`maxDistanceKm`), scene in `metersPerUnit`; CPU angles in degrees (`AirTable`, `refractionAngle`, `sunAngularDiameter`, shimmer `reach`), `shimmerScales` in radians, WGSL in radians. Directions ENU throughout (consistent). Naming: `observerHeightM` vs `heightM` and a duplicated `radiusKm` (`groundgrid.ts:24`).
- Textures: tables rgba16float; air table rgba32float; aerial volume 2x rgba16float 3D; sky target rgba8unorm, bgra8unorm, rgba16float, rgba32float; cube rgba16float or rgba32float.
- `lightBuffer` mixes RGB lux (sun at 16, Moon at 32) with spectral sky irradiance at 48, needing `dkToRgb` (`pass.ts:241`), and holds the meter's raw log2 luminance, not the exposure the pass applied.
- WGSL prefixing: every top-level identifier is `dk`/`Dk`/`DK_` (checked). `seeing.wgsl:30-49` has its own `dkHash*`, although hashes belong in reisszeug (CLAUDE.md).

## 4. Scope

Does not belong, or should not be public:
- Ground grid (`groundgrid.ts`, `wgsl.groundgrid`, `wgsl.groundgridlayer`): only the site's flight figure uses it. Move it to the site.
- The 10 entry-point shaders plus `frame`, `features`, `quality`, `grid`, `spiral` in `wgsl` (`wgsl/index.ts:63-89`): internal layouts. Exporting them freezes `DkSkyParams`, the bindings and 22 override names.
- `export * as wgsl` on the main entry (`index.ts:152`) duplicates `./wgsl` and pulls every shader string into a CPU-only import (PLAN: tree-shaking).
- Value re-exports of helldunkel and rundbild (`index.ts:43-47`, `wgsl/index.ts:58-59`): no site or package imports them from dunstkreis. A user with helldunkel installed gets two copies. Keep only the types the options need (`ToneCurve`, `WhiteBalance`).
- Research and figure helpers: `fitSpectrumToRgb`, `rgbOfSpectrum`, `skySpectrum`, `rayleighAt`, `ozoneAbsorptionAt`, `solarIrradianceAt`, `reflectanceAt`, `luminanceOf`, `turbulenceStrength`, `turbulenceWind`, `zenithTilt`, `zenithScintillation`, `SEEING_WAVELENGTH_M`, `MULTI_SCATTERING_LOG2_OFFSET`: site only or unused. Put them on a `./research` subpath or mark them `@internal`.
- Dead or duplicate exports: `scatteringWithQuality` (unused); `AIR_DISPERSION` equals `AIR_CHANNEL_DISPERSION[2] - [0]` (`shimmer.ts:10-12`), and both repeat `DK_AIR_DISPERSION` (`air.wgsl:25`); `DEFAULT_QUALITY` repeats `DEFAULT_TEXTURE_CONFIG`; `wgsl.exposure` is the meter, not exposure.
- Air kit, seeing and shimmer: used by sternenheer and nachtgestirn, and nothing in them needs the sky. It is a coherent second library inside this one (question 1).

Missing for 1.0:
- The exposure the sky pass applied, on the GPU. The site's Moon and star renderers read `meteredEV100()` back a frame late to match it (`site/src/components/nachtgestirn/renderer.ts:773`, `sternenheer/renderer.ts:666`).
- One readback for all light values instead of four promises.
- What `update()` rebuilt, so a caller re-encodes the cube map only then. The site keeps its own key for this (`site/src/components/dunstkreis/sky.ts:286`).
- The apparent Sun and Moon directions the pass already traced (`sky.ts:584`). The site traces them again (`site/src/components/dunstkreis/sky.ts:240`).
- A camera helper. The site has 5 copies of `inverseViewProjection` (`site/.../dunstkreis/sky.ts:152`, `grading.ts:281`, `gewoelk/clouds.ts:163`, `sternenheer/renderer.ts:698`, `nachtgestirn/renderer.ts:799`) and a CPU `project` (`skycamera.ts`) that mirrors `inFrame` (`sky.ts:166`) and `dkProjectRay`.
- A rebuild tolerance for the sky-view and aerial keys (exact float match, `sky.ts:676`, `:684`).
- An exported `refractionConstants` and `scatteringConstants`, or one `shaderConstants(model, options)`. `common.wgsl` declares their overrides, and only `aureoleConstants` and `pipelineConstants` are exported (`quality.ts:122-155`).
- An API surface test (export names, d.ts snapshot) to hold the freeze.

## 5. Defaults and simplicity

- Every option and parameter can be omitted except `luts` and `format`. Good.
- Physical and sensible: the model (128,000 lx, albedo 0.15, ozone, Edlén refractivity), the tables, `observerHeightM` 1 m, aerial 32 cubed to 32 km (Hillaire), `sunAngularDiameter` 0.533, `Seeing` defaults (r0 0.1, pupil, 0.1 s).
- Questionable:
  - `autoExposure: false` with `ev100: 14`: a newcomer's dusk is black. The default `autoExposureRange` [4, 20] (`sky.ts:201`) keeps a moonlit sky from ever being metered, even with `moonlight: true`, and the site uses [-10, 20] (FACTS:254). README 119-122 ("Night is yet to come") is stale since moonlight.
  - `dither: false` on rgba8unorm bands. Default it to on for 8-bit formats, off for float formats, as the site does.
  - `veil: LENS_VEIL` and `solarCorona`/`limbDarkening` on: a look choice, cheap, fine. `supersample` and `groundLight` on: fine.
  - `SkyParams` carries debug-only fields (`pixelRatio`, `gridInk`) next to physics; `SkyPassOptions` has 19 flags. Group debug under `debug: { grid, ink, pixelRatio }`.
  - `sunDiscCeiling: null` is the one nullable switch.

## 6. Scalability

Levers:

| Lever | Where | Effect |
|---|---|---|
| table sizes, integral samples | `PrecomputedTextureConfig` | tables once per model; sky-view rebuild linear in `skyView` samples |
| `aureole: false` | sky pass | sky pass 0.175 to 0.061 ms at 1080p (FACTS:250) |
| `supersample` | sky pass | 16 rays on disc and horizon edge pixels only |
| `groundLight: false` | sky pass | one sky-view dispatch and one gather fewer per rebuild |
| `veil`, `solarCorona`, `limbDarkening`, `sunDisc`, `darkAdapted`, `debugGrid` | overrides | compiled out when off |
| `moonlight` | sky pass | second sky-view table (+256 KiB), rebuilt when the Moon moves, second aureole per pixel |
| eclipse | params | keys the rebuild on the eclipse geometry; no option, free when the Moon is away |
| `scattering.single/multiple` | sky pass | teaching switch, not a cost lever |
| `refractivity: 0` | model | straight march, no exponentials per step |
| `aerialPerspective` and its shape | sky pass | volume rebuilt on every camera change |
| cube `samples`, size, mips | cube pass | 0.36 ms at 512, 8 samples |
| `autoExposure` | sky pass | meter runs on every rebuild whatever this says (veil and readbacks need it) |

Measured (FACTS:250, RX 7900 XT, marked provisional, GPU not idle): sky pass 0.175 ms at 1080p and 0.670 at 4K; 0.061 ms without aureole; sky-view rebuild including meter 0.214 ms; tables 0.99 ms; cube 0.36 ms; aerial volume plus apply 0.103 ms. The chapter still says 0.05 ms (`dunstkreis.mdx:290`) and the `PrecomputedTextureConfig.skyView` JSDoc 0.07 ms per rebuild (`model.ts:188-195`), which leaves out the meter and the ground gather.

At 2560x1440 (1.78 times 1080p):
- Cheapest (`aureole: false, supersample: false, groundLight: false, veil: 0`, static Sun): about 0.11 ms per frame. With the Sun moving every frame, plus 0.21 ms of rebuild: about 0.33 ms. Meets "well under a millisecond".
- Default: about 0.31 ms, plus 0.21 ms when the Sun moves.
- Full (moonlight, aerial, cube every update, eclipse): about 1.1 ms with everything changing each frame. Above the atmosphere every pixel is raymarched (`sky.comp.wgsl:124`); that case is not measured.

Cost drivers per frame: the aureole's per-pixel march, 24 steps within 20 degrees of the Sun and again for the Moon (`raymarch.wgsl:211`, `sky.comp.wgsl:286`), two thirds of the pass; edge supersampling; the space march. Per update: a 256 B uniform write, string keys over 16 matrix floats (`sky.ts:635-684`), and `apparentDirection`'s 40 bisection steps of 200 trace samples on a Sun or height change.

Recomputed per model: transmittance and MS tables, and every pass (they hold the tables and are specialized on refractivity). Per Sun, height or eclipse change: sky-view table, meter, ground gather. Per Moon change: Moon table, meter. Per camera change: aerial volume, the veil's in-frame factors. Per frame: the sky pass. Any height change, including a camera bobbing by a centimeter, rebuilds the sky view.

GPU memory held: tables 0.19 MiB; sky pass 0.29 MiB (sky view 256 KiB, metering 34 KiB, params 256 B); Moon table +0.25 MiB; aerial volume 0.5 MiB; air texture 20 KiB; blue noise 4 KiB shared; the cube is the caller's (16 MiB at 512 rgba16float with mips).

## 7. Composability

Inputs: true ENU Sun and Moon directions, Moon illuminance and diameter, observer height, inverse view-projection without translation, projection distance, exposure or the meter's settings, white balance. No dependency on sternzeit (good).

Outputs: the sky image (tone mapped, or exposed linear light, optionally disc coverage in alpha); a cube map in cd/m² or scaled; the aerial volume (self-describing, needs only `wgsl.aerial`); the apply pass; `lightBuffer`; the readbacks; the CPU twins (`lightThroughAir`, `airTransmittance`, `apparentDirection`); the air table; the LUTs with `atmosphereBuffer` and the snippets to sample them.

(a) Compute, ray-marched full-sky frame with stars and Moon behind the air and clouds in it. This works today: sternenheer and nachtgestirn take the air table, gewoelk the volume and the transmittance table, and the sky pass turns off its disc and veil for clouds to put back. Blockers:
- No GPU exposure value: every later pass has to redo the meter's clamp and compensation, or read it back a frame late.
- `lightBuffer` layout undocumented as a contract and partly spectral.
- No sky-radiance-per-direction snippet over the sky-view table, with its scale, bend and sun azimuth frame. A cloud march or a reflection in one's own shader has to use the cube map or march.
- The air's light is not shadowed by clouds (documented).

(b) Rasterizer with a depth buffer. Sky as background, then geometry with `loadOp: "load"`, then the apply pass, then IBL via cube pass and rundbild. Blockers:
- The sky is compute only, into a storage texture. No render-pass or fragment variant, and no depth-aware variant that skips covered pixels: at 1440p with most of the frame covered, about 0.2 ms are wasted with the aureole on.
- The apply pass needs separate color and target textures (no in place), no MSAA.
- Aerial perspective is for the sky pass' camera only; a reflection or a shadow view needs a second sky pass or `dkRaymarchAerialPerspective`.
- The camera's height moves the whole sky (a rebuild per change).
- The directional sunlight comes from an async readback or from a CPU twin that differs from it by a few percent near the horizon (`refraction.ts:476`).
- Specular IBL is pending in rundbild.

## 8. Docs

README against the code:
- No quick start; the chapter has one.
- "176 bytes for the sky" (`README.md:487`); `SKY_PARAMS_SIZE` is 256 (`sky.ts:154`).
- "A fifth row holds the inverse of the bend" (`README.md:324`); the lift is row 3, the fourth of five (`air.ts:16`).
- "Night is yet to come ... the floor stays" (`README.md:119-122`) predates moonlight.
- "Off by default" at `README.md:139` reads as the disc being off; it refers to `sunDiscCeiling`.
- The Status section (`README.md:421-447`) is a file list with "Bruneton's table ... follows".
- The site link (`README.md:19`) points to the repository, not the site.
- `package.json` description: "Bruneton precomputed model". The core is Hillaire's tables on Bruneton's model.
- Signatures named in the README match the code (`dkHorizonMu`, `dkRaymarchAerialPerspective`, `dkShimmerLayer`, `hdVeil`, rundbild's passes all exist).

JSDoc: 12 public exports have none: `AIR_TABLE_WIDTH`, `AIR_TABLE_ROWS`, `writeAirTexture` (`air.ts:30`, `:31`, `:244`); `GroundGridView` (`groundgrid.ts:20`); `PrecomputeOptions` and its fields (`luts.ts:24`); `DEFAULT_ATMOSPHERE_MODEL` (`model.ts:142`; its doc is orphaned above `earthAt`, `model.ts:97-102`); `DEFAULT_TEXTURE_CONFIG` (`model.ts:213`); `DEFAULT_AUREOLE` (`quality.ts:149`); `TexturePixels` (`readback.ts:19`); `ShimmerPassOptions` (`shimmer.ts:84`); `SkyPassOptions` (`sky.ts:31`, the interface and `luts`); `luminanceOf` (`spectral.ts:93`). Members without docs include `ShimmerPass.update`, `AerialPerspectiveOptions.height` and every `destroy`.

Sources in code: Hillaire in 15 files, Bruneton in 7; Edlén, Bennett, Hufnagel-Valley, Fried, Baumbach, Hestroffer, CIE, Henyey-Greenstein, Cornette-Shanks, Wyman, Fritsch-Carlson, Vogel and Roberts are all cited where used. Missing from the README's reference list: Baumbach 1937, Hestroffer and Magnan 1998, CIE 146:2002, Henyey and Greenstein 1941, Cornette and Shanks 1992, Wyman, Sloan and Shirley 2013, Bruneton's 2017 implementation (cited in `spectral.ts:11`), Serdyuchenko et al. (ozone).

## 9. Tests

- 18 spec files, about 92 tests. About 50 need `DUNSTKREIS_GPU`, so CI runs about 40: model, exposure ramp, refraction, air table (10 of 11), seeing (8 of 9), uniform packing and override names (pinned to the WGSL by parsing), eclipse share, shimmer reach, grid offsets.
- Useful: golden values for tables, sky view, meter and pixels (`tables.spec.ts`); WGSL against TypeScript twins (air, seeing, eclipse, common); physical checks (Bennett, Edlén, Baumbach, Allen, CIE veil, Hillaire volume against the march).
- Not covered:
  - `skyRequirements`/`unmetRequirements`. A test would have caught the wrong limits (P1-1).
  - Option validation errors.
  - The rebuild keys in `update()` (when it rebuilds what).
  - Cube mip levels.
  - `headroom`/HDR output.
  - The fisheye `projectionDistance` vs the CPU `inFrame`.
  - `readTexture`'s half decode.
  - The space march's cost.
  - `destroy` and leaks.
  - The public export list.

## 10. Findings, ranked

P0 (7)
1. `wgsl/index.ts:63-89`: 15 internal shaders and layouts are public. Export only the binding-free snippets (atmosphere, common, lut, sampling, raymarch, scattering, aerial, air, seeing, shimmer, sun, camera) and keep the passes' own shaders private.
2. `index.ts:152`: `export * as wgsl` on the main entry. Remove it; WGSL only from `./wgsl` (the site's 7 files switch).
3. `refraction.ts:431`, `:449`, `:478`, `:505`, `air.ts:127`: three argument orders. Make it `(model, observerHeightM, ...)` everywhere, and clamp the height inside as the pass does.
4. `sky.ts:287`, `quality.ts:79`, `features.wgsl:14`, `common.wgsl:22`: defaults disagree (dither, aureole). Pick one default per switch and derive the WGSL default and `DEFAULT_FEATURES` from it.
5. `pass.ts:241-275`, `sky.ts:587-752`: light outputs. Fix a documented `lightBuffer` layout (final exposure, EV100, Sun, Moon and sky irradiance all in RGB lux) and replace the four promises with one `readLight()` over one staging buffer.
6. `groundgrid.ts`, `index.ts:144-146`: site-only feature in the package. Move it to the site before the freeze.
7. `index.ts:43-47`, `wgsl/index.ts:58-59`: re-exported helldunkel and rundbild values. Decide now (question 2); dropping them after 1.0 is breaking.

P1 (16)
1. `requirements.ts:205-210`: limits understated. Bindings per group 9 (`sky.comp.wgsl:22`), sampled textures 5, storage textures 2 (`aerialvolume.comp.wgsl:19-20`). Add a test.
2. `sky.ts:676`, `:684`: exact-float rebuild keys. Add `rebuildTolerance` (angle, height share), so an animated clock or a bobbing camera does not rebuild every frame.
3. `sky.comp.wgsl:286-300`: per-pixel aureole march, two thirds of the pass. Tabulate it in a small Sun-centered table built with the sky view; fix the chapter's 0.05 ms (`dunstkreis.mdx:290`) and the skyView JSDoc's 0.07 ms.
4. `sky.ts:584`: expose `apparentSunDirection` and `apparentMoonDirection` on `SkyPass`.
5. Site, 5 copies: export `skyCamera({ forward, right, up, fovY, aspect, fisheye })`, returning `{ inverseViewProjection, projectionDistance }`, and `projectDirection`, the CPU twin of `dkProjectRay`.
6. `refraction.ts`, `air.ts`: CPU twins do not clamp to 1 m like the pass. Clamp inside; `clampObserverHeight` then rarely needed (site calls it in 12 files).
7. `quality.ts:122-155`: only some override builders are exported. One `shaderConstants(model, { aureole, scattering, config })` for composed shaders.
8. README: add the quick start; fix 176 bytes, "fifth row", the night paragraph, the Status section, the site link and the reference list.
9. JSDoc on the 12 exports listed in section 8; move the orphan doc in `model.ts:97-102` to `DEFAULT_ATMOSPHERE_MODEL`.
10. `sky.ts:38`, `shimmer.ts:86`: narrow `format` to a literal union like the cube's; validate the shimmer's.
11. `pass.ts:80`, `:106`, `sky.ts:66`: move debug fields into `debug: { grid, ink, pixelRatio }`.
12. `pass.ts:114`: one off value per kind (`false` for features, `0` for quantities); `sunDiscCeiling: 0` for none.
13. `pass.ts:254`: have `update()` return `{ skyView, moonView, aerial }` booleans.
14. `sky.ts:201`: the default `autoExposureRange` floor of 4 hides moonlight. Lower it with `moonlight` or by default, as PLAN's exposure curve suggests.
15. `shimmer.ts:139`: default camera of zeros gives NaN rays. Use the sky pass' default.
16. `tests/`: add an export-list and d.ts snapshot test, so the 1.0 surface cannot drift.

P2 (13)
1. `shimmer.ts:10-12`, `air.wgsl:25`: dispersion stated three times. Keep `AIR_CHANNEL_DISPERSION`, derive the rest.
2. `wgsl/index.ts:98`: drop `scatteringWithQuality`.
3. `wgsl/index.ts`: rename `exposure` (the meter's shader) to `meter`, if it stays public at all.
4. `seeing.wgsl:30-49`: move the hashes to reisszeug, prefixed `dk` at build.
5. `luts.ts:19`: `MULTI_SCATTERING_LOG2_OFFSET` leaks an encoding. Decode in `readTexture` or a `decodeMultiScattering` helper.
6. `model.ts`: no presets. Add `TEXTURE_CONFIGS.fast/default/reference` from research/README.md's numbers.
7. `sky.ts:635-684`: per-update string keys over 16 floats. Compare numbers.
8. `pass.ts:218`, `shimmer.ts:104`: target position in `encode`. Keep target second everywhere.
9. `pass.ts:151`, `:216`: give child passes `destroy()`, or document that they die with the sky pass.
10. Spectral and seeing research functions: a `./research` subpath or `@internal`.
11. Raster use: a render-pass or depth-aware sky variant for renderers with mostly covered frames.
12. `package.json:4`: description to "Hillaire's sky on Bruneton's model".
13. `site/src/components/dunstkreis/bench.ts`: add a case from 400 km (per-pixel march) and rerun on an idle GPU (FACTS:250 is provisional).

PLAN.md items folded in: tree-shaking (P0-2 removes the biggest part), WGSL comments (strip at build, unchanged), wavelengths and color options (not 1.0 API blockers if added as optional model fields), exposure curve (P1-14 depends on it).

## 11. Open questions for Daniel

1. Air kit, seeing and shimmer: stay in dunstkreis for 1.0, or become their own package (the light from beyond the air), which sternenheer and nachtgestirn would bundle without the sky?
2. Re-exports of helldunkel and rundbild (EV100, white balance, tone curves, cube layout): keep them as a convenience, or keep only the types and require helldunkel for the functions?
3. Default exposure: `autoExposure` on by default for a first sky, or the fixed EV100 that engines expect?
4. The aureole: tabulate it (P1-3, changes the result slightly) or keep it exact per pixel and document the cost?
5. Research exports: keep them public (they back the chapter's figures), move them to `./research`, or make them site-only?
6. Is a raster or depth-aware sky pass in scope for 1.0, or explicitly compute-only?
7. Does Bruneton's 4D table remain a planned filler? If so, reserve the option name now (for example `skyView: "hillaire" | "bruneton"`).
