# API review: @himmelszelt/helldunkel, 2026-11-28

Package `packages/helldunkel`, version 0.1.0, entries `.` and `./wgsl`. Read: `src/*.ts`, `src/wgsl/*`, README,
package.json, rolldown config, tests, the chapter's code examples (`site/src/content/chapters/helldunkel.mdx`), every
consumer in `site/src` and in dunstkreis, gewoelk, sternenheer, nachtgestirn, and `site/src/components/helldunkel/bench.json`.
Typecheck clean. Tests not run: `pnpm test` rebuilds `dist`, which the read-only rule excludes.

Consumers bundle helldunkel as a dev dependency (dunstkreis, gewoelk, sternenheer, nachtgestirn). They take not only
`/wgsl` but TS too: `blueNoiseTexture`, `exposureFromEV100`, `whiteBalance`, `NO_WHITE_BALANCE` and the types
`ToneCurve`, `WhiteBalance`. dunstkreis re-exports six of them (`packages/dunstkreis/src/index.ts:43-52`). So the
helldunkel 1.0 surface is also part of four other packages' surfaces.

## 1. Surface inventory

### `.` (41 exports: 31 values, 10 types)

| Name | Kind | What |
|---|---|---|
| `exposureFromEV100` | fn | 1 / (1.2 · 2^EV100) |
| `ev100FromLuminance` | fn | log2(L · 100 / 12.5); -Infinity at 0 |
| `lowLightCompensation` | fn | Krawczyk key over middle gray, stops, <= 0 |
| `localAdaptation` | fn | stops an object brighter than its scene is drawn darker |
| `WhiteBalance` | type | 9 numbers, column-major mat3x3f |
| `whiteBalance` | fn | (white, degree = 1) to matrix, linear Bradford |
| `adaptationDegree` | fn | CIECAM02 D from adapting luminance and surround |
| `applyWhiteBalance` | fn | TS twin of `hdWhiteBalance` |
| `whiteFromChromaticity` | fn | xy to linear sRGB at Y = 1 |
| `planckianWhite` | fn | Kang 2002 locus, 1667 to 25000 K |
| `daylightWhite` | fn | CIE daylight locus, 4000 to 25000 K |
| `D65_WHITE` | const | [1, 1, 1] |
| `SUN_WHITE` | const | Sun above the air, about 6000 K |
| `MOON_WHITE` | const | Moon above the air, about 4750 K |
| `NO_WHITE_BALANCE` | const | identity |
| `WHITE_POINTS` | const | A, D50, D55, D65, D75, E as xy |
| `ToneCurve` | type | "neutral" \| "agx" \| "aces" \| "clip" |
| `createMeterPass` | async fn | GPU histogram meter over "cube", "2d", "equirectangular" |
| `MeterPass` | type | encode, result, counts, readHistogram, readLuminance, readEV100, destroy |
| `MeterPassOptions` | type | `{ source }` |
| `MeterReading` | type | per-encode: focus, mask, maxSize, lowLight, adapt, rangeStops, percentiles |
| `MeterAverage` | type | rangeStops or percentiles |
| `MeterFocus` | type | direction, innerAngle, outerAngle (radians) |
| `MeterAdaptation` | type | toBrighter, toDarker seconds |
| `MeterHistogram` | type | 5 Float64Array of 2048 bins |
| `meteredLuminance` | fn | geometric mean of a histogram |
| `adaptEV100` | fn | exponential follow on the CPU |
| `METER_BINS`, `METER_BINS_PER_STOP`, `METER_LOWEST_STOP` | const | 2048, 32, -32 |
| `veilingGlare` | fn | CIE 146:2002, cd/m² per lux, angle in degrees |
| `meanVeilingGlare` | fn | veil averaged over a field |
| `coneShare` | fn | cone share 0 to 1 by luminance |
| `darkAdaptedEye` | fn | Jensen blue shift |
| `BLUE_NOISE_SIZE` | const | 64 |
| `blueNoiseData` | fn | shared 64x64 Uint8Array |
| `blueNoiseTexture` | fn | r8unorm texture, cached per device |
| `createBloomPass` | async fn | Jimenez chain over rgba16float |
| `BloomPass`, `BloomPassOptions` | type | encode(encoder, source, target, strength?), destroy; levels, radius, ceiling, karis |
| `wgsl` | namespace | same as `./wgsl` |

### `./wgsl` (9 exports)

| Name | Kind | Binding-free | Identifiers |
|---|---|---|---|
| `exposure` | string | yes | `hdLowLightCompensation` |
| `whitebalance` | string | yes | `hdWhiteBalance`, `hdWhiteBalanceFor`, `hdWhiteBalanceBy`, `HD_SRGB_TO_LMS`, `HD_LMS_TO_SRGB`, `HD_D65_LMS` |
| `tonemap` | string | yes | `hdToneMapNeutral`, `hdToneMapNeutralHdr`, `hdToneMapAgx`, `hdToneMapAces`, `hdToneMapClip`, `hdToneMapClipHdr`, `hdEncodeSrgb`, `hdEncodeSrgbExtended`, `hdDitherBlue`, `hdBlueNoise`, `hdDither`, `hdDitherBy`, `hdBayer`, `HD_MIDDLE_GRAY_GAIN` |
| `glare` | string | yes | `hdVeilingGlare`, `hdVeil` |
| `vision` | string | yes | `hdConeShare`, `hdDarkAdaptedEye`, `HD_SRGB_TO_XYZ`, `HD_XYZ_TO_SRGB`, `HD_NIGHT_BLUE` |
| `bloom` | string | no (pass) | 4 entry points, bindings 0, 1, 3, 4 |
| `meter` | string | no (pass) | `HdMeterParams`, `HdMeterResult`, bindings 1, 2, 4, `hdMeterResolve` |
| `bloomOutput(format)` | fn | no | binding 2 declaration |
| `meterSource(kind)` | fn | no | binding 0 (+3), `hdMeter` entry |

28 binding-free WGSL identifiers (21 functions, 7 constants), all `hd`/`HD_` prefixed. No collisions inside the package.

### Use outside the package

| Used by other packages | Site only | Nowhere outside tests |
|---|---|---|
| `blueNoiseTexture`, `exposureFromEV100`, `ev100FromLuminance`, `whiteBalance`, `NO_WHITE_BALANCE`, `SUN_WHITE`, `MOON_WHITE`, `localAdaptation`, `ToneCurve`, `WhiteBalance`; WGSL `tonemap`, `whitebalance`, `vision`, `glare`, `exposure` | `createMeterPass`, `createBloomPass`, `meteredLuminance`, `adaptEV100`, `lowLightCompensation`, `meanVeilingGlare`, `veilingGlare`, `coneShare`, `darkAdaptedEye`, `daylightWhite`, `planckianWhite`, `WHITE_POINTS`, `METER_BINS_PER_STOP`, `METER_LOWEST_STOP`, `Meter*` types, `BloomPass` | `adaptationDegree`, `applyWhiteBalance`, `whiteFromChromaticity`, `D65_WHITE`, `METER_BINS`, `BLUE_NOISE_SIZE`, `blueNoiseData`, `MeterPassOptions`, `MeterReading`, `BloomPassOptions`; WGSL `bloom`, `meter`, `bloomOutput`, `meterSource` |

## 2. Entry points and quick start

- Tone curve, 3 lines (README:43-51): `exposureFromEV100(ev)`, `${wgsl.tonemap}`, `hdToneMapNeutral(l * e)`. The
  caller still writes the whole pass that reads an HDR texture and writes the canvas. The site's version of that pass is
  70 lines (`site/src/components/scene/display.ts:5-81`).
- Bloom, 3 lines: `await createBloomPass(device)`, `encode(encoder, src, dst)`, submit. Needs a second full-size
  rgba16float texture with `STORAGE_BINDING`.
- Meter, 4 lines: `await createMeterPass(device, { source })`, `encode`, submit, `await readEV100()`.

Required: `MeterPassOptions.source` (meter.ts:88). Everything else is optional: `BloomPassOptions` (bloom.ts:6-21),
bloom `strength` (0.04), `MeterReading` (meter.ts:102-116), `whiteBalance` degree, glare age and pigment.

## 3. Conventions

- Factories: `createXPass(device, options)`, async through `createComputePipelineAsync`, return `{ encode, destroy }`.
  Consistent across both passes. `blueNoiseTexture` is sync and cached.
- Running: `encode(encoder, ...)` records its own compute pass into the caller's encoder; reads back through
  `read*()`, which submit their own copy. Consistent.
- Ownership: meter owns `result`, `counts`, staging; bloom owns its chains and resizes them on size change; the blue
  noise texture belongs to a module-level cache and must never be destroyed. Consistent and documented.
- Units: cd/m² into the meter and glare, exposed (1 saturates) into bloom and the curves, EV100 throughout. Angles:
  `MeterFocus` in radians (meter.ts:94-99), `veilingGlare` in degrees (glare.ts:9). Mixed inside one package.
- Formats: bloom only rgba16float in and out (bloom.ts:3, 88). Meter reads any float format through `textureLoad`.
- Inconsistencies:
  - Name inversion: TS `whiteBalance` builds a matrix (white.ts:87), WGSL `hdWhiteBalance` applies one
    (whitebalance.wgsl:18). The TS applier is `applyWhiteBalance` (white.ts:110). The WGSL builder has two names,
    `hdWhiteBalanceFor` and `hdWhiteBalanceBy` (whitebalance.wgsl:24, 30), for one TS function with a default.
  - Per-encode parameters: bloom takes `strength` positionally (bloom.ts:32), the meter a `reading` object
    (meter.ts:125). Pick one.
  - Uniforms are written with `queue.writeBuffer` inside `encode` (bloom.ts:93, meter.ts:216). Two encodes into one
    encoder before a submit both run with the last call's parameters. Silent.
  - The meter compiles the same module twice (meter.ts:149, 157).
  - `readLuminance` and `readEV100` average with the options of the last `encode` (meter.ts:172-173, 203, 276):
    hidden state between two calls.
  - `readHistogram` shares one staging buffer, "one read at a time" (meter.ts:134, 179). The site serializes by hand
    (`site/src/components/environment/hdri.ts:261-300`).
  - Curves differ in their middle gray: Neutral and AgX multiply by `HD_MIDDLE_GRAY_GAIN` 1.728 (tonemap.wgsl:11, 46,
    89), ACES and clip do not (tonemap.wgsl:26, 70). The same EV100 shows 0.79 stops brighter on two curves.
  - HDR variants exist for Neutral and clip only (tonemap.wgsl:30, 43). AgX and ACES ignore a headroom.
  - All curves return sRGB-encoded values. A renderer on a `*-srgb` target double-encodes; nothing says so in the TS docs.
  - WGSL pass strings (`bloom`, `meter`) sit next to binding-free snippets under the same kind of name, nothing marks
    which declares bindings (wgsl/index.ts:14).

## 4. Scope

Belongs: exposure, metering, white balance, tone curves, dither, bloom, eye glare, night vision. All "light to pixels".

Does not belong, or doubtful:
- `SUN_WHITE`, `MOON_WHITE` (white.ts:32, 40): data derived from dunstkreis' and nachtgestirn's spectra. Fine as
  presets, but their owner is elsewhere; keep them only if those packages read them from here.
- WGSL pass strings `bloom`, `meter`, `bloomOutput`, `meterSource` (wgsl/index.ts:14-80): implementation of the TS
  passes, used by nobody outside. Public, they freeze binding numbers and struct layouts.
- `blueNoiseData`, `BLUE_NOISE_SIZE`, `METER_BINS`: unused outside tests. Harmless; drop or keep as documented ABI.

Missing for 1.0:
- A display pass. The package is "from light to pixels" and ends one step short: tone curve, dither, write to the canvas
  format. The site carries it (`site/src/components/scene/display.ts`), and HDR canvas setup too
  (`site/src/components/dunstkreis/atmosphere.ts:59-99`, format, `toneMapping: "extended"`, headroom detection).
- A runtime counterpart of `ToneCurve`. The map `{ neutral: 1, agx: 2, aces: 3, clip: 4 }` and the WGSL `switch` over
  it are copied: 13 id maps and about 14 WGSL switches. Maps: dunstkreis `quality.ts:101` (switch `sky.comp.wgsl:48`), gewoelk `clouds.ts:188`, `layered.ts:131`,
  nachtgestirn `moon.ts:269`, sternenheer `stars.ts:221`, site `display.ts:58`, `hdri.ts:623`, `scene.ts:214`,
  `refraction.ts:118`, `storedark.ts:14`, `bowview.ts:19`, `lab.ts:32`. Wants `TONE_CURVE_IDS` and
  `hdToneMap(exposed, curve: u32, headroom: f32)`.
- WGSL exposure math: `exposure.wgsl` holds only `hdLowLightCompensation`. dunstkreis re-derives 1 / (1.2 · 2^EV) in
  WGSL (`dunstkreis/src/wgsl/sky.comp.wgsl:42`, `aerialapply.comp.wgsl:27`). Add `hdExposureFromEV100`,
  `hdEV100FromLuminance`.
- A binding-free declaration of the meter's result struct, for a renderer that binds `result` (meter.ts:127). Today
  `HdMeterResult` exists only in the pass string.
- A meter source scale: a renderer that stores pre-exposed light (any sky in f16 must, the Sun is 1.6e9 cd/m²) gets a
  relative EV100. `MeterReading.scale` would make `result` absolute.
- Cubified cube maps in the meter: its cube solid angle (wgsl/index.ts:45-47) is the plain cube's; rundbild and
  dunstkreis write cubified ones.
- Site helpers that are library material: `meterFocus` from a camera's FOV for center-weighted and spot
  (`hdri.ts:243-257`); `skyWhite`/`autoWhite`, the Sun-to-Moon white by sun altitude (`site/src/components/white.ts:93-117`),
  arguably dunstkreis' rather than helldunkel's.
- Gamut mapping and Display P3 (README:71), planned.

Overlap: dunstkreis has its own sky meter and auto exposure (`dunstkreis/src/wgsl/exposure.comp.wgsl`), reading its
sky-view table. Different input, same job; the result convention (log2 luminance + 3) is re-derived there. rundbild:
the meter's cube face table and equirectangular layout duplicate `wgsl.cube` and `wgsl.panorama` by design (no
dependency); keep a test that pins them to each other.

## 5. Defaults and simplicity

Physical and sensible: EV100 convention K = 12.5, glare age 30 and pigment 1, bloom strength 0.04 (energy preserving
mix), ceiling 1024, 6 levels, meter floor 10 stops below the brightest percent, `whiteBalance` degree 1 (camera).

Findings:
- `createMeterPass` cannot be called without options (meter.ts:143). "2d" would be a defensible default; the required
  choice is also defensible, since a wrong default silently mis-weights a panorama. Keep required.
- `lowLight` off by default (meter.ts:113): right for a camera, wrong for the "night stays dark" goal the README sells.
  Decision for Daniel.
- `ev100FromLuminance(0)` is -Infinity (exposure.ts:15). The site guards (`hdri.ts:295`). Clamp or document.
- `blueNoiseData()` returns a shared, writable `Uint8Array` (bluenoise.ts:13). Type it `Readonly`.
- `adapt` needs `seconds`, `toBrighter`, `toDarker` all at once (meter.ts:115). No defaults for the time constants.
- The bloom's final mix clamps the image to 1e4 exposed (bloom.comp.wgsl:124), undocumented in TS.

## 6. Scalability

Measured on RDNA 3, Chromium 153 (`site/src/components/helldunkel/bench.json`, 2026-11-21):

| Row | ms (median) | GPU memory |
|---|---|---|
| tone curve 1080p | 0.023 | 4 KB (blue noise) |
| tone curve 2160p | 0.168 | 4 KB |
| bloom 1080p | 0.065 | 11.1 MB |
| bloom 2160p | 0.436 | 44.2 MB |
| meter, cube 512 per face | 0.436 | 41 KB (+40 KB staging, not counted) |
| meter, HDRI 4096x2048 | 1.178 | 41 KB |

Levers:
- Bloom: `levels` (memory and cost), `radius`, `karis`. Memory is two half-float chains of half resolution with mips,
  about 10.7 bytes per source pixel. Cheapest: `levels: 3`; full: defaults.
- Meter: `maxSize` (stride), unmeasured; `focus` and `mask` do not cut cost. Cost is 5 atomics per texel into global
  memory; a flat sky contends on few bins. Every texel at 4K costs 1.2 ms, so the meter is for occasional readings, as
  documented. A cheap per-frame variant (luminance only, workgroup-local histogram of 2048 u32 = 8 KB, then merge) is
  the missing scale step. Resolve is one invocation looping 2048 bins up to three times.
- Tone curves: inline, no state. The 7.4x step from 1080p to 2160p for 4x the pixels is worth a second look in the bench.
- Precision limit: the meter's fixed-point weight is 2^31 / texels (meter.ts:225). At 16K x 8K it is 16 levels, so
  focus or mask weights below 1/32 round to nothing. Use `maxSize` for big sources, or say so.

## 7. Composability

Inputs: exposed rgba16float (bloom), any float texture in cd/m² or a known scale of it (meter), linear sRGB in cd/m²
(vision, white balance), exposed linear Rec. 709 (curves). Outputs: rgba16float (bloom), a 12-byte storage buffer
`{ luminance, ev100, adapted }` and 40 KB of counts (meter), sRGB-encoded values in [0, 1] or [0, headroom] (curves).

(a) Compute, ray-marched full-sky frame: binding-free snippets inline into the compose pass, as dunstkreis, gewoelk,
sternenheer and nachtgestirn do. Bloom then needs the compose to stop at exposed linear light, a separate display pass
after it, which helldunkel does not provide. The meter reads the sky cube map; with a cubified cube it mis-weights.

(b) Rasterizer with a depth buffer: curves, dither, white balance, vision work in a fragment shader. Bloom is compute
and needs `STORAGE_BINDING` on an rgba16float copy; fine on core WebGPU. Depth is not needed anywhere. The meter's
"cube" view is `2d-array` of a cube texture (meter.ts:246): invalid in compatibility mode, where a texture has one view
dimension.

Blockers: no display pass; the meter result struct has no public binding-free declaration; same-encoder double
`encode` uses the last parameters; version skew of inlined snippets (dunstkreis 1.0 ships helldunkel 1.0's
`hdToneMapAgx`, a user on helldunkel 1.1 concatenating both modules gets duplicate `hd` definitions or must pick one).

## 8. Docs

README against code:
- Accurate on names and signatures it lists.
- Omits: `BloomPassOptions` (levels, radius, ceiling, karis), `meteredLuminance`, `METER_*`, `counts`, `lowLight`,
  `coneShare`, `hdEncodeSrgb`, `hdEncodeSrgbExtended` (used by 4 consumer files), that curve output is sRGB-encoded,
  and that AgX and ACES have no HDR variant.
- README:3 "two small WebGPU passes" matches.

JSDoc: 2 TS exports without a docstring, `MeterPassOptions` (meter.ts:83) and `BloomPassOptions` (bloom.ts:6); 7
WGSL string exports covered only by the module comment (wgsl/index.ts:1-5). `MeterPass.destroy`, `BloomPass.destroy`
and `MeterHistogram.red/green/blue/luminance` have none. Every WGSL function has a comment.

Sources cited in code: Lagarde & de Rousiers 2014, Krawczyk et al. (no year in exposure.ts:21, 2005 in README), CIE
146:2002, Vos and van den Berg, Jensen et al. 2000, Larson et al. 1997, ICC.1:2022 Annex E, CIECAM02, Kang et al. 2002,
CIE 15:2018, IEC 61966-2-1, Thejll et al. 2014, Khronos PBR Neutral 2024, Narkowicz 2016, Sobotka and Wrensch (AgX),
Ulichney 1993, Jimenez 2014, Karis, Bayer. Licence of the AgX fit and of Khronos' reference code not stated; check.

## 9. Tests

Covered (CPU, always): EV100 convention, low-light key, local adaptation, CIE glare and its field mean, cone share and
blue shift, every white balance property incl. loci and CIECAM02 degree, blue noise rank statistics, `meteredLuminance`
floor and percentiles, `adaptEV100`. Covered (GPU, opt-in): bloom energy and falloff, meter on even images and cubes,
solid angle, thinning, panorama, mask, adaptation, low light parity, Neutral's monotonicity, WGSL twins of vision and
white balance, `hdDitherBlue` mean.

Not covered: AgX, ACES, clip and both HDR variants numerically; `hdDither`, `hdDitherBy`, `hdBayer`, `hdBlueNoise`'s
frame offset; bloom options (`levels`, `radius`, `ceiling`, `karis`) and odd sizes; meter `focus` on a cube, `2d` with
`percentiles` on the GPU, two encodes in one encoder; `hdVeil` against `veilingGlare`; a pin of the meter's cube and
panorama layout to rundbild's. Useful as is: the tests check physics and twins, not snapshots.

## 10. Findings, ranked

P0
1. wgsl/index.ts:6-80: pass strings `bloom`, `meter`, `bloomOutput`, `meterSource` are public and unused outside. Fix: move them out of `./wgsl` (internal import), so 1.0 does not freeze binding numbers.
2. white.ts:87, 110 and whitebalance.wgsl:18, 24, 30: `whiteBalance` builds in TS, `hdWhiteBalance` applies in WGSL, the builder has two WGSL names. Fix: WGSL `hdApplyWhiteBalance(rgb, m)` and one `hdWhiteBalanceMatrix(white, degree)`, TS keeps `whiteBalance` and `applyWhiteBalance`.

P1
1. index.ts:31: `ToneCurve` has no runtime ids; 13 copies of the id map, about 14 of the switch. Fix: export `TONE_CURVE_IDS` and WGSL `hdToneMap(exposed, curve, headroom)` with `HD_TONE_*` constants.
2. No display pass (site `scene/display.ts`). Fix: `createDisplayPass(device)`, `encode(encoder, exposed, target, { toneCurve, headroom, dither })`, any storage format.
3. bloom.ts:93, meter.ts:216: params via `queue.writeBuffer` in `encode`; two encodes per submit share the last. Fix: a small uniform ring per pass, or document "one encode per submit" and throw on a second.
4. meter.ts:102-116: no source scale for pre-exposed input. Fix: `MeterReading.scale` (source units per cd/m²), applied in resolve and `readEV100`.
5. wgsl/index.ts:24-48: cube meter assumes plain cube maps. Fix: `MeterPassOptions.cubified`, weight by `rbSphereFromCube`'s Jacobian.
6. meter.comp.wgsl:31-35: result struct only inside the pass. Fix: export a binding-free `meterResult` snippet declaring `HdMeterResult`, padded to 16 bytes.
7. exposure.wgsl:5: no WGSL `hdExposureFromEV100`; dunstkreis re-derives it twice. Fix: add it and `hdEV100FromLuminance`.
8. tonemap.wgsl:68, 76: AgX and ACES have no headroom variant, silently SDR on HDR. Fix: add `hdToneMapAgxHdr`/`hdToneMapAcesHdr` or document SDR-only in `ToneCurve`.
9. meter.ts:134, 179: concurrent `readHistogram` fails. Fix: chain reads internally.
10. meter.ts:172-173: reads use the last encode's averaging. Fix: return the averaging in the reading or take `MeterAverage` in `readLuminance(average?)`.
11. bloom.ts:32 vs meter.ts:125: positional `strength` vs options object. Fix: `encode(encoder, source, target, { strength })` before freeze.
12. tonemap.wgsl:1-2: curves return sRGB-encoded values, undocumented in TS; double encoding on `*-srgb` targets. Fix: state it in `ToneCurve` JSDoc and README, or add linear-output variants.

P2
1. meter.ts:149, 157: same module compiled twice. Fix: one module, two entry points.
2. meter.ts:246: `2d-array` view of a cube breaks compatibility mode. Fix: accept a cube view or document core-only.
3. exposure.ts:15: `ev100FromLuminance(0)` = -Infinity. Fix: clamp at a floor (e.g. METER_LOWEST_STOP) or document.
4. bluenoise.ts:13: shared array is writable. Fix: return `Readonly<Uint8Array>`.
5. bloom.ts:62-65: resizing destroys chains a pending encoder may still use; alternating sizes thrash. Fix: defer destroy, or cache per size.
6. bloom.comp.wgsl:124: image clamped to 1e4 exposed. Fix: document in `BloomPass` JSDoc.
7. meter.ts:94 vs glare.ts:9: radians vs degrees. Fix: document the rule (CIE in degrees) or offer radians.
8. meter.ts:225: fixed-point weight degrades past ~8K x 4K. Fix: document `maxSize` for large sources.
9. README: omits bloom options, `meteredLuminance`, `hdEncodeSrgb*`, `coneShare`, `lowLight`. Fix: add them.
10. meter.ts:83, bloom.ts:6: interfaces without JSDoc. Fix: one line each.
11. Each bundling package keeps its own `blueNoiseTexture` cache (4 KB per copy). Fix: none needed; document.
12. Per-frame meter: atomics on global memory, 1.2 ms at 4K. Fix: workgroup-local luminance histogram variant.
13. Site `hdri.ts:243-257` meterFocus from FOV. Fix: `meterFocusFromFov(direction, fov, "center" | "spot")`.

Counts: P0 2, P1 12, P2 13.

## 11. Open questions for Daniel

1. Pass WGSL out of the public `./wgsl` for 1.0, or keep it as a documented, frozen layout?
2. One middle gray for every curve (apply `HD_MIDDLE_GRAY_GAIN` to ACES and clip too), or keep ACES on the camera convention?
3. Do the curves stay "curve plus sRGB encoding" in one function, or split into curve (linear display) and encode? AgX's fit is encoded by construction.
4. Should helldunkel own a display pass and the HDR canvas setup (touches `GPUCanvasContext`), or stay shader-only for display?
5. `lowLight` default: camera (off) or eye (on)?
6. `SUN_WHITE` and `MOON_WHITE`: here, or in dunstkreis and nachtgestirn? And the Sun-to-Moon auto white of the site: library, and whose?
7. Version skew of inlined snippets: rule for a user who installs helldunkel and dunstkreis at different versions and concatenates both (include once, whose wins)?
8. Is 1.0 blocked on gamut mapping and Display P3, or are they 1.x additions?
9. A cheap per-frame meter in 1.0, or leave per-frame metering to dunstkreis' sky meter?
