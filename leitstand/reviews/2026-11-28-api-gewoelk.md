# API review: @himmelszelt/gewoelk (2026-11-28)

Scope: `packages/gewoelk` at `147ad72` (package 0.1.0), read-only. Typecheck passes. No GPU tests or benchmarks were run: every cost below is from the code, the perf review of 2026-11-23 (F1 to F8, L1 to L6, RX 7900 XT under RADV) or `research/noise/README.md`, and estimates are marked as such. Memory figures are computed from texture sizes and formats (MiB = 2^20 bytes).

Verdict in one line: two factories grew in parallel and now share one param type by `Omit`, with three quality systems, two preset tables for the low place, the old sheets switched on by default, and the uniform layout exported. None of that can be frozen. Underneath, the layered model plus the high sheet is the part to build 1.0 on: it already has the two-level presets and the dials the owner wants.

---

## 1. Surface inventory

104 named exports from `src/index.ts` (49 types, 55 values) plus the `wgsl` namespace (28 members). Grouped by model:

### Voxel model (clouds.ts, params.ts, weather.ts): 33

| Name | Kind | What |
|---|---|---|
| `createCloudPass` | async factory | voxel cloudscape pass, optional `high` sheet and `deep` layer from the layered model |
| `CloudPass` | type | `update`, `encode`, `destroy`, `keyframes`, 6 textures for inspection, `memoryBytes` |
| `CloudPassOptions` | type | 19 creation options |
| `EncodeOptions` | type | `background`, `aerialPerspective`, `timestampWrites` |
| `GridOptions` | type | voxel grid `size`, `layers` |
| `Keyframes`, `KeyframeOptions` | types | 4-call keyframe protocol (`begin`, `advance`, `promote`, `blend`) |
| `SunlightAtmosphere` | type | dunstkreis LUTs for the GPU sunlight table |
| `AerialPerspective` | type | dunstkreis' froxel volume |
| `CloudParams` | type | per-frame params, 30 keys (also the base of the layered params) |
| `CloudscapeParams` | type | 36 keys |
| `SheetParams`, `SheetNoise` | types | old sheets: 19 + 12 keys |
| `SunlightRow` | type | one row of the sunlight table |
| `LayerMotion` | type | wind/evolution with offsets |
| `DEFAULT_CLOUD_PARAMS`, `DEFAULT_CLOUDSCAPE`, `DEFAULT_SHEET`, `DEFAULT_SHEET_NOISE` | consts | defaults |
| `EVOLUTION_PERIOD`, `DRIFT_PERIOD_KM`, `MAX_SHEETS` | consts | wrap periods, sheet count |
| `PARAMS_SIZE`, `SUNLIGHT_SIZE`, `SUNLIGHT_ENTRIES` | consts | uniform byte sizes, table width |
| `paramsData`, `sunlightData`, `sunlightRows` | functions | uniform packers |
| `drift`, `evolutionAt`, `continuedMotion` | functions | motion math |
| `sizedCloudscape`, `slabHeightKm` | functions | cloudscape helpers |
| `CLOUDSCAPE_TYPES`, `CloudscapeType`, `CloudscapeTypeName` | const, types | 5 voxel kinds (humilis, mediocris, congestus, stratocumulus, stratus) |

### Layered model (layered.ts, layers.ts, layerpass.ts, highsheet.ts, contrails.ts): 39

| Name | Kind | What |
|---|---|---|
| `createLayeredCloudPass` | async factory | 3 marched layers + high sheet + compose |
| `LayeredCloudPass` | type | `update`, `encode`, `destroy`, `sky`, `layers`, `high`, `memoryBytes` |
| `LayeredCloudPassOptions` | type | 11 creation options |
| `LayeredCloudParams` | type | per-frame, about 45 keys (CloudParams minus 2, plus LayeredParams minus 2, plus 6) |
| `LayeredUpdateOptions`, `LayeredEncodeOptions` | types | timestamps, background |
| `LayeredQuality`, `LAYERED_QUALITY` | type, const | scale, maxSteps, mapSize, highMapSize; low/medium/high |
| `CloudLayer`, `DeepLayer`, `HighSheet` | types | 10, 16, 32 keys |
| `LayeredSky`, `LayeredParams` | types | 4 places (68 numbers); 13 keys |
| `Sky`, `SkyDials` | types | a kind per place; coverage, density |
| `DEFAULT_LOW_LAYER`, `DEFAULT_DEEP_LAYER`, `DEFAULT_MIDDLE_LAYER`, `DEFAULT_HIGH_SHEET`, `DEFAULT_LAYERED_SKY`, `DEFAULT_LAYERED_PARAMS` | consts | defaults |
| `CLOUD_TYPES` | const | kinds per place: low 5, deep 6, middle 5, high 5 |
| `layeredSky`, `mixLayeredSky` | functions | resolve a Sky with dials; blend two |
| `createLayerMarch`, `LayerMarch`, `LayerMarchOptions`, `LayerMarchSettings`, `LayerUpdateOptions`, `LayerEncodeOptions`, `DEFAULT_LAYER_MARCH` | sub-pass | the march alone, takes the voxel `GwParams`/`GwSunlight` buffers |
| `createHighSheet`, `HighSheetPass`, `HighSheetOptions`, `HighSheetUpdateOptions`, `HighSheetEncodeOptions` | sub-pass | the sheet alone, same buffers |
| `Contrail`, `Aircraft`, `ContrailAir`, `contrailBehind`, `MAX_CONTRAILS` | contrails | streaks in the high sheet |

### Shared (weather.ts, quality.ts, corona.ts, rainbow.ts, wgsl): 32 + namespace

| Name | Kind | What |
|---|---|---|
| `WEATHER`, `Weather`, `WeatherName`, `mixWeather` | presets | 11 weathers, each with voxel `cloudscape`, old `sheet`, layered `layers` |
| `cloudQuality`, `CloudQuality`, `QualityLevel`, `ResolvedQuality` | quality | 3 dials x 4 levels to both models' numbers |
| `Corona`, `DEFAULT_CORONA`, `CORONA_WAVELENGTHS`, `diffractionLobe`, `coronaShare` | corona | 5 |
| `Rainbow`, `RainbowTable`, `DEFAULT_RAINBOW`, `RAINBOW_FROM`, `RAINBOW_TO`, `rainbowTable`, `rainbowPhase`, `waterIndex`, `bowRadius`, `bowTop`, `bowDirection`, `antisolarAngle`, `rainDropRadius`, `rainExtinction` | rainbow optics | 14 |
| `wgsl` | namespace | 19 shader strings (13 with bindings), `params`, `noise`, `phase`, `airLookup`, `cloudOutput`, bundled `camera`, `aerial`, `tonemap`, `whitebalance` |

### Tunables a caller can set

| Type | Keys | Notes |
|---|---|---|
| `CloudPassOptions` | 19 (+2 grid, +3 deep) | quality mixed with output format and features |
| `CloudParams` | 30 | 8 of them are layered-model passthroughs (`high`, `highWind`, `highEvolution`, `highSeed`, `observerKm`, `contrails`, `deep`, `deepSeed`, `deepSinceS`) |
| `CloudscapeParams` | 36 | 12 optional; at least 10 are solver internals (`sdfRangeKm`, `stepMinKm`, `stepGrowth`, `profileDepthKm`, `octaves`, `cells`, `noiseScaleKm`, `extentKm`, `size`, `offset`) |
| `SheetParams` + `SheetNoise` | 19 + 12 | old sheets |
| `LayeredCloudPassOptions` | 11 (+4 quality, +8 march) | |
| `LayeredCloudParams` | about 45 top level | inherits voxel keys it ignores |
| `LayeredSky` | 68 numbers | `CloudLayer` 10, `DeepLayer` 16, `HighSheet` 32 |
| `LayerMarchSettings` | 8 | creation and update both |
| `HighSheetOptions` | 3 | |

A caller of the layered pass can set about 140 numbers; of the voxel pass about 110. The owner's target is five dials.

## 2. Entry points and quick start

**Voxel, fewest lines:**

```js
const clouds = await createCloudPass(device, { format: "rgba8unorm" });
clouds.update({ sunDirection, sunIlluminance, skyIrradiance, groundIrradiance, horizonLuminance,
    inverseViewProjection, ev100, timeS, sheets: [] });            // without sheets: [] the old sheet draws
clouds.encode(encoder, target, { background: sky });               // throws without a background (clouds.ts:1083)
```

A weather needs a manual spread: `cloudscape: { ...DEFAULT_CLOUDSCAPE, ...WEATHER.scattered.cloudscape }`, since `update` replaces `cloudscape` whole and has no `weather` key. Required: `format`, and a background unless `background: false`. Everything in `update` has a default, but the defaults are a fixed sun and an identity-like camera looking north (params.ts:293).

**Layered, fewest lines:**

```js
const clouds = await createLayeredCloudPass(device, { format: "rgba8unorm" });
clouds.update({ weather: "scattered", sunDirection, sunIlluminance, skyIrradiance, groundIrradiance,
    horizonLuminance, inverseViewProjection, ev100, timeS }, encoder);   // encoder required here
clouds.encode(encoder, target, { background: sky });                  // no background: reads a 1x1 texture out of bounds
```

Required: `format` and an encoder for `update`. Default weather is `"fair"` (layered.ts:221).

**Concepts a newcomer must learn today:** voxel: about 12 (CloudParams, cloudscape, sheets, weather spread, exposure in EV100, background in cd/m², dunstkreis camera convention with `projectionDistance`, sky/ground irradiance, horizon luminance, sunlight table or atmosphere, keyframes, quality options). Layered: about 9 (weather or Sky, dials, the five light numbers, camera, exposure, background, quality, `sunlightAt`, march settings). Plus `cloudQuality`, which returns a struct the caller must split across creation options and update params by hand (see hero.ts:207 and README "Kinds, quality and contrails").

## 3. Conventions

| Aspect | Voxel | Layered | Verdict |
|---|---|---|---|
| Factory | `createCloudPass(device, options)` async | `createLayeredCloudPass(device, options)` async | consistent; sub-passes `createLayerMarch`, `createHighSheet` also async |
| update | `update(params, encoder?, options?)`, submits its own encoder if none (clouds.ts:178) | `update(params, encoder, options?)`, encoder required (layered.ts:125) | inconsistent |
| Merge | shallow; nested `cloudscape` replaced, must be a full `CloudscapeParams` | shallow; `march` merged inside the march; `weather` resolved | inconsistent |
| encode | `encode(encoder, target, options)` | same | consistent |
| Options vs params vs quality | quality is loose creation options (`scale`, `maxSteps`, `grid`, `mapSize`, `detailSize`, `nearLightSamples`, `nearDetailKm`) | `quality: name or LayeredQuality`; reach lives in update `march.reachKm`; clearing in params | inconsistent, plus `cloudQuality` on top |
| Units | km, m for `observerHeightM`, m/s for wind (unsuffixed), changes per hour for `evolution`, s for `evolutionEveryS`, radians for elevations | km, degrees for `bandAngle`, `frontBearing` (unsuffixed), mm/h for `rain`, `billowSpeed` in m/s (unsuffixed) | layers.ts:5 says "angles in degrees", params/sunlight are radians, rainbow degrees, contrails `headingDeg` |
| Formats | target rgba8unorm/bgra8unorm(feature)/rgba16float/rgba32float as storage; internal rgba16float clouds + distance | same target check, duplicated (clouds.ts:209, layered.ts:152); march out rgba16float, high map rgba8unorm, high out rgba16float | consistent behavior, duplicated code |
| Ownership | owns all textures, recreates targets on resize; shares helldunkel's cached blue noise; `detail` shareable | same | fine; `cloudsTexture` may be destroyed on resize, undocumented for CloudPass (documented for HighSheetPass) |
| Sun light aloft | `sunlight` table, or `atmosphere` (GPU table from dunstkreis LUTs), or a cut-off `sunIlluminance` | `sunlight` table, or `sunlightAt` CPU callback (128 calls per update, layered.ts:257), no `atmosphere` | three mechanisms, model-dependent |
| Sky light | `skyIrradiance`, `groundIrradiance`, `horizonLuminance` RGB numbers | same | fine, but the site derives them from dunstkreis SH by hand |
| Aerial perspective | `EncodeOptions.aerialPerspective` (dunstkreis volume) or `horizonFadeKm` 60 | none; `march.fadeKm` 90 | inconsistent: the two models fade into different air (also in the blended frame) |
| Observer motion | `cloudscape.driftOffsetKm` (hero.ts passes `-flown`) | `observerKm` | two mechanisms in one frame |
| WGSL prefix | `gw`/`GW_` everywhere | same | consistent |

Inconsistencies, file:line:

1. `LayeredCloudParams extends Partial<Omit<CloudParams, "cloudscape" | "sheets">>` (layered.ts:78): accepts `high`, `deep`, `deepSeed`, `deepSinceS`, `highEvolution`, `highSeed`, `jitter`, `horizonFadeKm`; `deep*`/`highSeed` are ignored, `high` silently moves a sunlight row (spread into `light`, layered.ts:244, then `sunlightRows`, params.ts:433).
2. The layered pass packs its uniforms through a fake voxel `CloudParams` with a disabled cloudscape and sheet (layered.ts:244-256): the layered model depends on the voxel layout.
3. Defaults differ: `createCloudPass` scale 1, grid 256x256x32 (clouds.ts:199, 204) vs `cloudQuality("medium")` scale 0.5, grid 256x256x64 (quality.ts:49).
4. `LAYERED_QUALITY` has low/medium/high (layered.ts:40), `QualityLevel` has low/medium/high/ultra (quality.ts:10); `cloudQuality().layered` duplicates `LAYERED_QUALITY` with an extra level.
5. `background` true by default in both, but voxel throws without one (clouds.ts:1083) and layered reads `textureLoad` on a 1x1 texture at every pixel (layered.ts:324 binds `noBackground`, layered.comp.wgsl:87).
6. "reach" means three things: `HighSheet.reachKm` (thinning, layers.ts:55), `LayerMarchSettings.reachKm` (march length, layerpass.ts:43), `cloudQuality` dial `reach` (clearing plus march).
7. Tile length has five names: `extentKm`, `tileKm`, `scaleKm`, `noiseScaleKm`, `noiseKm`. Height: `heightKm` (cloudscape) vs `depthKm` (layer, layers.ts:15). `size` is a multiplier (params.ts:148), `sizeKm` a length.
8. `detail` is a 0..1 erosion (CloudscapeParams), a 0..1 heaping (CloudLayer), a fiber erosion (SheetParams), and a `GPUTexture` (LayerMarchOptions, LayeredCloudPassOptions); `detailTexture` on CloudPass vs `detail` on LayerMarch.
9. Wind: per layer object in voxel (`cloudscape.wind`, `sheet.wind`), top level in layered (`wind`, `highWind`) with hard-coded shares 0.6 and 1.8 (layerpass.ts:133).
10. Voxel caches its encode bind groups (clouds.ts:1121); layered makes two per `encode` (layered.ts:333, 348).
11. Duplicated constants: `TONE_CURVES` (clouds.ts:188, layered.ts:131), the "not there" threshold 0.005 (layered.ts:133, clouds.ts:963/987, layerpass.ts:372).
12. WGSL duplicates: pixel ray x3 (sheet.wgsl:8, layers.comp.wgsl:85, highsheet.comp.wgsl:116), sunlight row lookup x3 (sheet.wgsl:20, layers.comp.wgsl:102, highsheet.comp.wgsl:130), tone map switch x2 (compose.comp.wgsl:48, layered.comp.wgsl:22).
13. `memoryBytes`: layered counts its march output, voxel does not count `clouds` + `cloudsDepth` (clouds.ts:895).

## 4. Scope

**Drop before 1.0**
- Old sheets: `SheetParams`, `SheetNoise`, `DEFAULT_SHEET`, `DEFAULT_SHEET_NOISE`, `MAX_SHEETS`, `CloudParams.sheets` (required, params.ts:224), `Weather.sheet` (required, weather.ts:17), the fiber code in `sheet.wgsl` (about 270 of its 369 lines; the rest, `gwOver`, `gwAirAt`, `gwGround`, `gwGroundShadow`, is shared and moves to its own file). Worse than dead: `DEFAULT_CLOUD_PARAMS.sheets` is `[DEFAULT_SHEET]` enabled (params.ts:309), so the README quick start draws the cirrus the owner called bad.
- Adaptive stride: measured no gain, 3 to 12 % slower; `adaptiveStride`, `pyramids`, `layerpyramid.comp.wgsl`, `GW_LAYER_ADAPTIVE` branches.
- God rays: +0.04 to 0.1 ms, picture "hardly changes" because the march has no in-scattered air light to shade (memory note 2026-11-23). Remove, or keep the code unexported until the air light exists.
- Exported internals: `PARAMS_SIZE`, `SUNLIGHT_SIZE`, `SUNLIGHT_ENTRIES`, `paramsData`, `sunlightData`, `sunlightRows`, `SunlightRow`, `EVOLUTION_PERIOD`, `DRIFT_PERIOD_KM`, `evolutionAt`, `drift`, `sizedCloudscape`, `slabHeightKm`. Used by no site code except `SUNLIGHT_ENTRIES` (clouds.ts site) and `continuedMotion`.
- Sub-passes `createLayerMarch`, `createHighSheet` and the `.uniforms` buffers: they take the frame's `GwParams`/`GwSunlight` buffers, freezing the uniform layout. Unused by the site. Unstable subpath or internal.
- `wgsl` pass shaders with bindings (`clouds`, `compose`, `layers`, `layermap`, `highmap`, `highsheet`, `layered`, `voxel`, `light`, `morph`, `godrays`, `sunlight`, `cloudmap`, `layerpyramid`): binding layouts would be frozen. Keep only binding-free snippets (`noise`, `phase`, `params`, `corona`, `rainbow`, perhaps `layerread`).

**Undecided scope**
- Rainbow optics (14 exports) and corona (5) are figure-grade physics, used mostly by the site's chapter figures and dunstkreis' glows figure (site/src/components/dunstkreis/glows.ts). Fine to keep, but a subpath (`@himmelszelt/gewoelk/rainbow`) keeps the core small.
- Keyframes: a four-call per-frame protocol (README "Change over time") for the voxel model only. Either internalize behind the `motion` dial or keep as advanced.

**Missing for 1.0**
- One entry point for the decided frame (voxel low clouds + layered fronts and high sheet). Today it is `createCloudPass({ high, deep })` plus site glue; the layered middle place cannot be drawn in it at all, and the weather has to be split by hand (site clouds.ts:310-317, hero.ts:324-387).
- `weather` input for the voxel pass.
- `atmosphere` (GPU sunlight table) and `aerialPerspective` for the layered pass.
- Scene depth input, a distance output, a cloud shadow map (section 7).
- Moonlight on the clouds.
- Temporal reprojection or any history hook (section 6).

**Dead or duplicate**
- `CLOUD_TYPES.deep.congestus`, `deep.storms`, `CLOUDSCAPE_TYPES.stratus` are named by no weather.
- `CLOUDSCAPE_TYPES` and `CLOUD_TYPES.low` describe the same place twice with different numbers (`humilis` vs `fair`, `stratocumulus` vs `deck`).
- `rainbowTable()` is always made with default drops (layerpass.ts:287), although `rain` varies in mm/h and `rainDropRadius(rate)` exists.

**Lab code duplicating the library** (site/src/components/gewoelk/lab)
- `formation.comp.wgsl` (523 lines) and `formation.ts` re-implement `layermap.comp.wgsl` + `layers.comp.wgsl` (Fig. 11).
- `cirrus.comp.wgsl` (270 lines) and `cirrus.ts` re-implement `highmap.comp.wgsl` + `highsheet.comp.wgsl` (Fig. 12).
- The chapter still says "none of what they try is the library's yet" (gewoelk.mdx:359): stale. Delete both figures or port them onto the library passes.
- `composite.ts` reaches into `LayeredCloudPass.layers.uniforms` and `wgsl.layerread`: the reason the sub-pass internals are public.
- The hero (hero.ts:207-230) rebuilds `ResolvedQuality` field by field from its own controls instead of calling `cloudQuality`.

**Site helpers that should be library functions**

| Helper | Where | Belongs in |
|---|---|---|
| `irradianceAt`, `horizonLuminance` from SH | site clouds.ts:79, 125 | dunstkreis (`skyIrradiance(sh)`), or gewoelk accepts the SH buffer |
| `lifted` (apparent elevation table for `SunlightAtmosphere.apparentElevation`) | site clouds.ts:95-123 | dunstkreis, or default inside gewoelk |
| `aerialReach` (froxel reach for cloud tops) | site clouds.ts:67 | gewoelk (`aerialReachKm(heightM)`) |
| `sunlightAt` stand-in air | site lab/weather.ts:49 | obsolete once the layered pass takes `atmosphere` |
| key light swap Sun/Moon (`SUN_GONE`, `MOON_GONE`) | site lab/weather.ts:26, 336-339 | gewoelk (moonlight) |
| cloud metering `brightest`, `cloudStops` | site lab/weather.ts:63 | gewoelk (`cloudLuminanceEstimate`) feeding helldunkel's meter |
| pre-exposed inputs with `UNIT_EV100` to get linear exposed output over an exposed sky | site hero.ts:436-448 | fix the output contract (P0-5) |

## 5. Defaults and simplicity

### State of the weather presets

| Weather | layered places | voxel cloudscape | old sheet | State |
|---|---|---|---|---|
| clear | high: inline numbers (veil, 0.15) | inline | yes | stub |
| fair | low fair, middle patches, high mackerel | humilis | yes | partly worked |
| scattered | low heaps, middle few, high puffsAndVeil | mediocris | yes | partly worked |
| towering | low heaps, deep towers (rain 4), middle few, high mackerel | congestus | yes | partly worked |
| overcast | low deck, middle deck, high veil | stratocumulus | yes | partly worked |
| mackerel | low few, high mackerel | inline | yes | stub |
| cirrus | low few, high ribbed | inline | yes | stub |
| altocumulus | low few, middle altocumulus, high ripples | inline | yes | stub |
| showers | low few, deep showers | inline | yes (0) | partly; no middle/high |
| frontAhead | low scattered, deep frontAhead, middle fields, high veil | inline | yes | time-coupled: the front moves with `timeS - deepSinceS` |
| underFront | low deck, deep frontOverhead, middle deck, high veil | inline | yes | time-coupled |

None is fully worked: no weather carries wind, shear, evolution or clearing; the voxel and layered low places disagree; 7 of 11 voxel cloudscapes are inline numbers rather than kinds; `mixWeather` snaps the layered sky at t = 0.5 (weather.ts:221) instead of using `mixLayeredSky`.

### Proposed public API

One factory over both models, places fixed at creation (they decide memory), everything else per frame:

```ts
const clouds = await createClouds(device, {
    format: "rgba16float",
    quality: "medium",               // QualityLevel | { reach, sampling, motion }, nothing else about quality
    low: "layered",                  // "layered" | "voxel" | false: which model draws the low place
    output: "composed",              // "composed" (over background, exposed, tone mapped) | "clouds" (linear, premultiplied, + distance)
});

clouds.update(encoder, {
    weather: "scattered",            // WeatherName | Sky: a kind name (or numbers) per place
    coverage: 1, density: 1,         // dials over the weather
    wind: [8, 2],                    // m/s at the low clouds; other places by fixed shares
    timeS,
    camera: { inverseViewProjection, projectionDistance, heightM, atKm },
    light: { sunDirection, sunIlluminance, moonDirection, moonIlluminance, skyIrradiance, groundIrradiance, horizonLuminance },
    ev100,                           // only for output "composed"
});
clouds.encode(encoder, target, { background, aerialPerspective, atmosphere, depth });
clouds.destroy();
```

Two levels of presets:
- `CLOUD_TYPES.low | deep | middle | high`: each low kind carries both models' numbers (merge `CLOUDSCAPE_TYPES` into it: `fair` = humilis, `heaps` = mediocris, `deck` = stratocumulus, add `stratus`; `congestus` moves to deep). A kind is `Partial<CloudLayer>` (layered) plus an optional `voxel` shape.
- `WEATHER.<name>`: `{ low, deep, middle, high }` kind names only, plus optional suggested `wind` and `evolution`. No numbers. `mixWeather` resolves and blends.

Levels of the surface:
- **Core (about 20 exports):** `createClouds`, its types, `WEATHER`, `WeatherName`, `CLOUD_TYPES`, `Sky`, `QualityLevel`, `CloudQuality`, `mixWeather`, `resolveSky` (today `layeredSky`), `contrailBehind` and contrail types, `Corona`, `DEFAULT_CORONA`.
- **Advanced (documented, stable):** numbers per place in a `Sky` (`CloudLayer`, `DeepLayer`, `HighSheet`, trimmed), `march` settings (`stepKm`, `stepGrowth`, `multiScatter`, `ambient`), `toneMap`, `whiteBalance`, `dither`, `sunlight` table, `contrails`, `corona`, `keyframes` (voxel only, paced by `motion`), `timestampWrites`.
- **Internal:** packers and sizes, sub-passes, `.uniforms`, pass shaders, `jitter`, `planetRadiusKm` (from dunstkreis' model or a constant), `octaves`, `cells`, `sdfRangeKm`, `stepMinKm`, `profileDepthKm`, `noiseScaleKm`, `extentKm`, `size`, `offset`, `seed` per layer (one `seed`), `highEvolution`, `highSeed`, `deepSeed`, `observerKm` vs `driftOffsetKm` (one `camera.atKm`), `evolutionOffset`/`driftOffsetKm` (the pass keeps continuity itself when wind or evolution change, replacing `continuedMotion`).
- **Deleted:** old sheets, adaptive stride, god rays (unless kept), `LAYERED_QUALITY`, `ResolvedQuality`.

Trim of `HighSheet` (32 keys): kinds already set 20 of them; the shape keys (`elongation`, `rows`, `grain`, `softness`, `curve`, `striation`, `stretch`, `combing`, `trails`, `trailBend`, `relief`, `edge`, `flakes`, `flakeKm`) stay reachable through a kind's numbers but drop out of the documented surface.

Defaults to set: box filter on, blue noise jitter on (both pending), toneMap off when output is "clouds", default weather `fair` for both models, `sheets` gone.

## 6. Scalability

### Quality levers

| Lever | Voxel | Layered | When |
|---|---|---|---|
| march share of frame | `scale` | `quality.scale` | creation |
| steps | `maxSteps` (override const) | `quality.maxSteps` | creation |
| light samples | `nearLightSamples` | fixed 6 sun samples (L4 proposes 4) | creation |
| near detail | `nearDetailKm` | none | creation |
| volume/map size | `grid`, `mapSize`, `detailSize` | `mapSize`, `highMapSize` | creation |
| deep layer | `deep: { mapSize, scale, maxSteps }` | via quality | creation |
| reach | `clearingKm`, `horizonFadeKm` | `march.reachKm`, `clearingKm`, `HighSheet.reachKm` | per frame |
| change | `evolution`, `keyframes` + `stepsPerFrame` | `evolution`, `evolutionEveryS` | per frame |
| upsampling | bilinear | 4-tap or box filter | per frame |
| sheet resolution | always target size (clouds.ts:1105) | always target size (layered.ts:318) | none |
| temporal | none | none | none |

### GPU memory per configuration (2560x1440 target)

Voxel volumes: flood A + B and shape r32uint (build scratch, held for life), modeling rgba8unorm, light rgba16float, ambient rgba16float at half across, map rgba16float x3 layers, detail rgba8unorm. Targets: `clouds` + `cloudsDepth` rgba16float at the scaled size, not counted by `memoryBytes`.

| Voxel config | volumes + maps | of which build scratch | targets | total |
|---|---|---|---|---|
| factory defaults (256x256x32, map 512, detail 128, scale 1) | 66 MiB | 24 MiB | 56.3 MiB | 122 MiB |
| cloudQuality low (128x128x32, 256, 64, 1/3) | 15.5 MiB | 6 MiB | 6.3 MiB | 22 MiB |
| cloudQuality medium (256x256x64, 512, 128, 0.5) | 118 MiB | 48 MiB | 14.1 MiB | 132 MiB |
| cloudQuality high (same, scale 1) | 118 MiB | 48 MiB | 56.3 MiB | 174 MiB |
| cloudQuality ultra (384x384x96, 1024, 128, 1) | 383 MiB | 162 MiB | 56.3 MiB | 439 MiB |
| + keyframes (3 more sets of map, modeling, light, ambient) | +102 MiB at default grid | | | |

Layered: maps rgba16float x3, march output and distance rgba16float at the scaled size, own detail 128³ rgba8unorm, high map rgba8unorm with mips (4/3), combing scratch once combing, high sheet output rgba16float at full target size (28.1 MiB at 1440p).

| Layered config | maps | march out | detail | high map (+comb) | high out | total |
|---|---|---|---|---|---|---|
| low (1/3, 64, 256, 512) | 1.5 | 6.3 | 8 | 1.3 (+1) | 28.1 | 45 to 46 MiB |
| medium (0.5, 128, 512, 1024) | 6 | 14.1 | 8 | 5.3 (+4) | 28.1 | 62 to 66 MiB |
| high (1, 256, 1024, 2048) | 24 | 56.3 | 8 | 21.3 (+16) | 28.1 | 138 to 154 MiB |
| ultra via cloudQuality (1, 384, 2048, 2048) | 96 | 56.3 | 8 | 21.3 (+16) | 28.1 | 210 to 226 MiB |
| + god rays | +1 MiB at 512, +16 at 2048 | | | | | |
| + adaptive stride | +2 MiB at 512, +32 at 2048 | | | | | |

The decided blended frame at medium (voxel + high 1024 + deep 512 at 0.5): 118 + 14.1 + 9.3 + 28.1 + 6 + 14.1, about 190 MiB.

Note: the perf review's "high map 74.7 MiB" is stale against the code: commit d4c2b55 already bakes it rgba8unorm, 21.3 + 16 MiB at 2048 today. At low quality the full-size high sheet output (28 MiB) is 62 % of the layered pass' memory.

### Costs

Baked once: detail noise (2.31 ms at 128³, per pass that owns one: voxel and layered each make their own unless shared), rainbow table on first rain (about 50 ms on the CPU, inside `update`, gewoelk.mdx:332).

Baked on change: voxel map, voxels, flood, modeling, light, ambient, deck (about 24 ms at 256x256x64); layer maps 0.14 to 0.36 ms each at 512²; high map 3.62 ms at 2048² (research README; review says 6.2 ms before), 0.135 ms per combing step.

Per frame: uniforms, the march (layered 0.8 to 1.9 ms at 960x540 rays; sun samples 27 to 40 %, rain up to 43 %), sheet read (0.08 to 0.115 ms at 1140x642; about 0.4 to 0.6 ms at 2560x1440 by pixel count, estimated), compose (4 taps).

Traps that turn a bake into a per-frame cost:
- Any `evolution` > 0 with `evolutionEveryS` 0 re-bakes all maps every frame (F1, 89 % of GPU time). `cloudQuality` motion "ultra" sets exactly that (quality.ts:60) and, for the voxel model, `keyframes: false`, so the whole voxel rebuild (about 24 ms) runs every frame.
- The voxel light key holds the exact `sunDirection` (clouds.ts:749): with a running clock the light grid is rebuilt every frame. Quantize like `steppedHeightM`.
- Medium motion bakes every 2 s: a 7 to 10 ms spike every 2 s, not spread (F1 round robin).
- 128 steps reach only 26 to 50 km, not `reachKm` 160 to 200 (review): the reach dial promises more than the steps deliver.

### A background tier, sub 0.3 ms at 1440p

Target: one layer plus cirrus as part of a whole sky.

| Need | Hook today | Gap |
|---|---|---|
| one layer only | layered: coverage 0 skips a layer, `there.layers` skips the march | fine |
| quarter-res march (640x360, 230k rays) | `quality.scale` accepts any share | fine; estimated 0.35 ms at 128 steps from the review's 0.8 ms at 518k rays |
| fewer steps, deferred lighting (L1 -24 to 32 %), 4 sun samples (L4) | `maxSteps` only | L1 and L4 not built |
| depth-aware up-rez | march writes a distance texture (`LayerMarch.depth`) | compose ignores it; box filter only |
| temporal reprojection (march 1/4 or 1/16 of pixels per frame) | none: no history, no previous view matrix, jitter frame counter internal | missing; needed to get under 0.3 ms |
| cheap sheet | none: sheet read at full size, separate 28 MiB target | add a sheet scale (F8: half res 4x faster, fine for veil kinds) or fold the read into compose; F4/F5 |
| no bakes in steady state | `evolution: 0` | F1 quantization for when it changes |
| 2.5D layer (read once like the sheet, no march) | none | a "flat" layer kind on the sheet path would be the cheapest far layer |

Estimate without temporal: march about 0.25 ms (quarter res, L1) + sheet at half res about 0.1 to 0.15 ms + compose about 0.03 ms, about 0.4 ms. Sub 0.3 ms needs temporal reprojection or a 2.5D layer. Scaling up to the full simulation is there (voxel ultra, keyframes), at 440 MiB.

## 7. Composability

**Inputs**

| Input | Voxel | Layered | Source |
|---|---|---|---|
| Sun direction, illuminance (lux) | yes | yes | sternzeit, dunstkreis `sunIlluminance()` |
| Sun aloft | table, `atmosphere` (dunstkreis LUTs, GPU) | table, `sunlightAt` (CPU) | dunstkreis |
| Moon | `moonDirection`, `moonIlluminance`: corona only | same | the clouds are lit by the Sun alone; the site swaps the Moon into `sunDirection` at night (lab/weather.ts:339) |
| Sky, ground irradiance, horizon luminance | 3 RGB | 3 RGB | site derives from dunstkreis SH by hand |
| Aerial perspective | dunstkreis volume | none | |
| Background | cd/m² float texture, required by default | optional (but read regardless) | dunstkreis sky pass |
| Camera | `inverseViewProjection`, `projectionDistance`, `observerHeightM`, `driftOffsetKm` | same + `observerKm` | dunstkreis convention |
| Scene depth | none | none | |
| Exposure, white balance | `ev100`, `whiteBalance` applied to clouds and background | same | helldunkel |

**Outputs**

- `background: true`: the composed frame, white balanced, exposed, tone mapped unless `toneMap: false`, dithered if asked, corona added.
- `background: false`: "the clouds alone, premultiplied, transmittance in alpha", but still exposed, white balanced, with the corona, and tone mapped by default (`toneMap` defaults to "neutral" independent of `background`, clouds.ts:38-51, layered.ts:52): a tone-mapped premultiplied color cannot be composited over a linear sky. The hero works around it with pre-exposed inputs and `UNIT_EV100` (hero.ts:436-448).
- Distance: written internally (voxel `cloudsDepth`, layered `LayerMarch.depth` at march size), not exposed at target size from either facade.
- Cloud shadow on the ground: only on the background's own ground pixels; no shadow map for a scene. The deck's mean transmittance (`deck` buffer) is internal.

**(a) Compute full-sky frame over dunstkreis, stars and Moon behind:** works with `output` composed over a background that already holds sky, stars and Moon in cd/m², provided the background is unexposed (rgba16float caps at 65504 cd/m²; the Moon's disc fits, the Sun's does not, and the pass holds far fades below a few times `horizonLuminance` for that). Blockers: the layered model's air differs from dunstkreis' (no aerial perspective), no moonlight, exposure is forced on the background (the hero composes itself to avoid it).

**(b) Rasterizing renderer with a depth buffer:** blocked. Needs: (1) depth input, the march ending at the scene's depth (clouds behind a mountain, an aircraft inside cloud); (2) linear, unexposed premultiplied output plus a distance or a froxel-free "transmittance at depth" for the renderer's own fog; (3) a top-down cloud shadow map (the layered maps are already top-down: a transmittance map over the observer is one compute pass away) and the deck transmittance for the scene's sun and sky light; (4) a documented y-up conversion `(x, z, -y)` for the camera matrix (the project rule; README does not mention it).

## 8. Docs

- README describes the voxel model only. `createLayeredCloudPass` appears once, inside the `cloudQuality` paragraph; `CLOUD_TYPES`, `layeredSky`, `Sky`, dials, `mixLayeredSky`, rain (`DeepLayer.rain`), the rainbow exports, `createLayerMarch`, `createHighSheet` and the `deep` option are not described. The `high` option appears only in an example.
- README quick start draws the old sheet (no `sheets: []`), and calls `WEATHER` presets "the sheet's included".
- README "Status" says clouds do not cast shadows on the ground, while its own text says they shadow the background's ground; halos and birds are listed as "not yet" though the plan has them elsewhere.
- `package.json` description: voxel cloudscape and sheets only; no layered model, no rain.
- JSDoc: 22 of 104 exports have no docstring of their own (20 if a group comment counts): `createCloudPass` (the main entry), `CloudPassOptions`, `EncodeOptions`, `LayeredCloudPassOptions`, `LayeredUpdateOptions`, `LayeredEncodeOptions`, `DEFAULT_LOW_LAYER`, `DEFAULT_DEEP_LAYER`, `DEFAULT_MIDDLE_LAYER`, `DEFAULT_HIGH_SHEET`, `DEFAULT_LAYERED_SKY`, `DEFAULT_LAYERED_PARAMS`, `DEFAULT_SHEET_NOISE`, `DEFAULT_CLOUDSCAPE`, `DEFAULT_SHEET`, `DEFAULT_CLOUD_PARAMS`, `MAX_SHEETS`, `QualityLevel`, `CloudscapeTypeName`, `WeatherName`, and `SUNLIGHT_SIZE`, `RAINBOW_TO` under a group comment. `headroom` is undocumented in both option types. Field-level docs are otherwise thorough.
- Sources in code: Nubis3 cited in clouds/params/voxel/light/detail; Wrenninge and Hillaire in params and clouds.comp; thesis in cloudmap/voxel/layermap; Abramowitz and Stegun, Airy, Marshall and Palmer, Wyman in rainbow/corona; Jimenez in cells. Missing: the layered model names "Horizon Zero Dawn and Red Dead Redemption 2" (layers.comp.wgsl:3) with no citation (Schneider 2015 is in the README, Bauer 2019 for RDR2 is not); god rays (epipolar shadow table) and contrails cite nothing; the two-stream approximation in the README is uncited.

## 9. Tests

| Spec | Covers | CI |
|---|---|---|
| params.spec | `paramsData` layout against params.wgsl, drift and evolution wrap, `continuedMotion`, sunlight rows, `cloudQuality` | runs |
| layers.spec | `layeredSky` places, defaults, dials, every weather names existing kinds, `mixLayeredSky`, towers before front | runs |
| rainbow.spec | optics (10 tests: index, Descartes angles, bows, Alexander's band, supernumeraries, Marshall-Palmer) | runs, plus 1 GPU |
| corona.spec | lobe normalization, Airy rings, share | runs, plus 1 GPU |
| highsheet.spec | contrail geometry | runs; bake test GPU |
| passes, layered, layerpass, highover, deepover, whitebalance | compile, no validation errors, sanity (clouds over background, clearing patch, god rays, blue noise and stride, anvils, aerial input, keyframes, white balance identity) | skipped in CI (`GEWOELK_GPU=1` only) |

Useful: the layout test guards the one thing that breaks silently. Not covered: the facades' merge semantics and defaults, `mixWeather`, `CLOUDSCAPE_TYPES`, `LAYERED_QUALITY` resolution, `memoryBytes` against the real allocations, resize, `background: false` output semantics, destroy, any image or perf budget. Effectively no GPU coverage in CI.

## 10. Findings, ranked

### P0: breaks callers later, change before 1.0

1. **Old sheets on by default and in required types** (params.ts:224, 309; weather.ts:17). Fix: delete `SheetParams`, `SheetNoise`, `sheets`, `Weather.sheet`, the fibers in sheet.wgsl; split the shared helpers out.
2. **Layered params inherit voxel params** (layered.ts:78, 244-256): ignored and misapplied keys, uniforms packed through a fake cloudscape. Fix: a shared `light` + `camera` type, disjoint model params, a layered-own uniform packer.
3. **Three quality systems, mismatched defaults** (clouds.ts:197-204, layered.ts:40-50, quality.ts:47-83). Fix: `quality: QualityLevel | CloudQuality` on every factory; drop `LAYERED_QUALITY`, `ResolvedQuality` and the loose voxel quality options from the public surface.
4. **The low place has two preset tables and a weather describes it twice** (weather.ts:32, 108; layers.ts CLOUD_TYPES.low); the voxel pass takes no `weather`. Fix: merge `CLOUDSCAPE_TYPES` into `CLOUD_TYPES.low`, `Weather` = kind names per place, `weather` accepted by every pass.
5. **Output contract undefined** (clouds.ts:38-51, layered.ts:52-62, layered.comp.wgsl:78-104): with `background: false` the clouds are still exposed, white balanced, corona'd and tone mapped by default. Fix: `output: "composed" | "clouds"`, where "clouds" is linear, unexposed, premultiplied, plus a distance texture.
6. **Uniform layout and sub-passes exported** (index.ts:7-27, 50-58; LayerMarch.uniforms, HighSheetPass.uniforms; wgsl pass shaders). Fix: internal or an `/unstable` subpath; public WGSL only binding-free snippets.
7. **Names and units frozen as they are** (layers.ts:5, 15, 18, 40, 55, 59; params.ts:100-148; highsheet.ts:14). Fix: one name for tile length, `depthKm` everywhere, `detail` only for 0..1 amounts, `reach` only for one meaning, one angle unit with a suffix (`Deg`/`Rad`), `Mps` on speeds.
8. **update/encode signatures and merge semantics differ** (clouds.ts:178-182, layered.ts:125). Fix: `update(encoder, params)` with an encoder always required, every nested object merged, `null` to clear, same for both.

### P1: should change

1. **Remove adaptive stride** (layerpass.ts:65-71, layerpyramid.comp.wgsl). Fix: delete option, pyramids and shader branches.
2. **God rays** (layerpass.ts:56-59, godrays.comp.wgsl): no visible gain. Fix: remove or unexport until the march has in-scattered air light.
3. **Box filter and blue noise off by default** (layered.ts:91, layerpass.ts:48). Fix: default both on (pending decision), drop the box filter flag if it stays on.
4. **Layered model lacks dunstkreis' air** (no `atmosphere`, no `aerialPerspective`; `sunlightAt` makes 128 CPU calls per update, layered.ts:257). Fix: share the voxel's GPU sunlight table and aerial lookup; one `fadeKm`.
5. **No raster hooks**: depth input, distance output, cloud shadow map, deck transmittance. Fix: `encode(..., { depth })`, `distanceTexture`, `shadowTexture(centerKm, sizeKm)`.
6. **No moonlight** (params.ts:196): the site swaps the Moon into `sunDirection` (site lab/weather.ts:339). Fix: light by the brighter of Sun and Moon inside the library, or both.
7. **Per-frame rebuild traps**: evolution re-bakes every frame (F1); motion "ultra" rebuilds voxels every frame (quality.ts:60); voxel light rebuilt on any sun move (clouds.ts:749). Fix: quantize evolution and sun in the keys, round robin bakes, ultra with keyframes.
8. **Background tier has no hooks**: sheet always at full size (clouds.ts:1105, layered.ts:318), no temporal history, compose ignores the distance. Fix: sheet scale or sheet read in compose, a history/reprojection option, depth-aware up-rez; apply L1, F2, F4, F5 (F2 changes what `softness` means per map size: before the freeze).
9. **Voxel build scratch held for life** (flood A/B, shape: 24 MiB default, 162 MiB ultra; clouds.ts:227-228). Fix: create for a build and release, or alias with keyframe sets.
10. **`memoryBytes` undercounts** (clouds.ts:895): omits `clouds`, `cloudsDepth`. Fix: include targets in both models.
11. **`mixWeather` snaps the layered sky at 0.5** (weather.ts:221). Fix: resolve both and `mixLayeredSky`.
12. **Keyframes protocol is caller-driven** (clouds.ts:96-111). Fix: pace inside `update` from the `motion` dial; keep the four calls as advanced.
13. **Encode without a background**: voxel throws (clouds.ts:1083), layered reads a 1x1 texture out of bounds (layered.ts:324, layered.comp.wgsl:87). Fix: both treat a missing background as black, or both throw.
14. **README and package.json describe the voxel model only**, quick start draws the old sheet, status contradicts itself. Fix: rewrite around the proposed facade; add the layered model, presets, rain.
15. **Site helpers that are library work** (site clouds.ts:67, 79-130; lab/weather.ts:26-72; hero.ts:207-230, 436-448). Fix: SH to irradiance and refraction lift into dunstkreis; aerial reach, key light, cloud metering into gewoelk; hero calls `cloudQuality`.
16. **Rain table ignores the rain rate and costs 50 ms in `update`** (layerpass.ts:287). Fix: `rainbowTable({ dropRadiusMm: rainDropRadius(rain) })` built off the frame, or a shipped table per rate band.
17. **Steps cap the reach** (128 steps, 26 to 50 km vs `reachKm` 160 to 200). Fix: derive step growth from reach and steps, or name the dial for what it does.

### P2: nice

1. WGSL and TS duplicates (section 3, items 11 and 12). Fix: one `gwPixelRay`, one `gwSunAt(row)`, one tone switch, shared TS helpers.
2. Layered `encode` creates bind groups every frame (layered.ts:333, 348). Fix: cache as the voxel pass does.
3. 22 exports without JSDoc, `createCloudPass` first. Fix: document what remains after the trim.
4. Unused exports (`EVOLUTION_PERIOD`, `DRIFT_PERIOD_KM`, `CORONA_WAVELENGTHS`, `slabHeightKm`, `sizedCloudscape`). Fix: unexport.
5. Lab duplicates and stale chapter text (formation.comp.wgsl, cirrus.comp.wgsl, gewoelk.mdx:359). Fix: delete Fig. 11 and 12 or port them to the library passes.
6. Kinds no weather uses (`deep.congestus`, `deep.storms`, voxel `stratus`). Fix: a weather each, or drop.
7. Rainbow and corona in the core export. Fix: `@himmelszelt/gewoelk/rainbow` subpath.
8. GPU tests never run in CI, no goldens. Fix: a CPU-side facade test for merge and defaults; a small image golden run locally before release.
9. Missing citations for the layered model (Bauer 2019), god rays, contrails. Fix: add to README references and shader headers.
10. Two detail noises (8 MiB each, 2.31 ms each) when both passes run. Fix: share one per device, as blue noise is.
11. Hard-coded wind shares 0.6 and 1.8 (layerpass.ts:133). Fix: document in `wind`, or per place wind as advanced.

Count: P0 8, P1 17, P2 11.

## 11. Open questions for Daniel

1. One facade over both models (`createClouds` with `low: "voxel" | "layered"`), or two factories with disjoint params?
2. Delete the old sheets for 1.0? (Recommended: yes.)
3. Does the cloud pass keep composing (exposure, white balance, tone map, dither, corona), or output linear clouds by default with the composition as a helper?
4. Box filter and blue noise on by default? Adaptive stride out? God rays out or parked?
5. In the blended frame, when the voxel model draws the low place, does the layered middle layer still draw (it cannot today), and is the layered low place then off?
6. Moonlight: the library picks the key light (Sun or Moon), or lights by both?
7. Keyframes: public protocol, or internal behind the `motion` dial?
8. Are `createLayerMarch`, `createHighSheet` and the pass shaders public in 1.0 (freezing the uniform layout), or unstable?
9. Rainbow optics and corona: core export or subpath?
10. The background tier: on which GPU is "sub 0.3 ms" meant, and is temporal reprojection (with its ghosting) acceptable, or must it hold in a single frame?
11. One angle unit for the package: degrees (the presets', rainbows', contrails') or radians (sunlight rows, `sunlightAt`)?
12. Should weathers carry wind and evolution, or stay shape only?
