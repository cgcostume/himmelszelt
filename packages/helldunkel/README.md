# @himmelszelt/helldunkel

From light to pixels: how bright a scene in cd/m² is shown, how its range is folded into the display's, and how the
result is written. Plain functions, binding-free WGSL and three small WebGPU passes, the light meter, auto exposure and
the display pass, with no dependency on any other package.

*Helldunkel* is the German word for *clair-obscur* and *chiaroscuro*, the interplay of light and shadow.

## Install

```sh
pnpm add @himmelszelt/helldunkel
```

## Quick start

A frame drawn pre-exposed into an rgba16float texture, shown on a canvas:

```js
import { createDisplayPass, displayCanvasConfiguration } from "@himmelszelt/helldunkel";

context.configure(displayCanvasConfiguration(device));
const display = await createDisplayPass(device);

const encoder = device.createCommandEncoder();
// ... draw the scene into `scene`, cd/m² times the camera's exposure ...
display.encode(encoder, scene, context.getCurrentTexture());
device.queue.submit([encoder.finish()]);
```

Or the tone curve alone, in a shader of your own:

```js
import { exposureFromEV100 } from "@himmelszelt/helldunkel";
import * as wgsl from "@himmelszelt/helldunkel/wgsl";

const exposure = exposureFromEV100(15);
const code = `${wgsl.tonemap}
fn show(luminance: vec3f, exposure: f32) -> vec3f {
    return hdToneMapNeutral(luminance * exposure);
}`;
```

## What it does

- **Exposure** in EV100, the convention of cameras, Frostbite and Unreal (Lagarde & de Rousiers 2014):
  `exposureFromEV100(ev100)`, what luminance in cd/m² is multiplied by, 1 / (1.2 · 2^EV100), so 1 is the luminance that
  just saturates a camera's sensor by ISO 12232's saturation-based speed, not the display: SDR white lies at 1 / 1.728
  of it through clip, see below. About 15 for a sunny day, 0 in twilight. `ev100FromLuminance(luminance)`, what a light
  meter reads for an average luminance, log2(L · 100 / 12.5), held at -29 from 2^-32 cd/m² down. `hdExposureFromEV100`
  and `hdEV100FromLuminance` in `wgsl.exposure` are the same two on the GPU. `lowLightCompensation(luminance)`: the
  stops a dim scene is exposed darker than metered, so night stays dark rather than lifted to day, Krawczyk et al.'s
  (2005) key over middle gray, 0 from about 1.25 cd/m² up, -2.6 at night; `hdLowLightCompensation` on the GPU.
  `localAdaptation(sceneEV100, objectEV100, strength)`: the stops an object far brighter than its scene is drawn darker,
  as the eye adapts to what it looks at, the Moon's disc in a night sky.
- **A light meter**, `createMeterPass`: every texel counted on the GPU by the solid angle or the area it covers into a
  histogram of luminance and averaged, for a loaded HDRI, or thinned to 256 texels across for auto exposure each frame.
- **Auto exposure on the GPU**, `createExposurePass`: from a metered EV100 to the camera's exposure float, compensated,
  limited and adapted over time, with no readback in the frame.
- **White balance**, the 3x3 matrix over linear sRGB that shows a reference white as D65 at its own luminance, by the
  linear Bradford transform (Lam 1985) as ICC profiles (ICC.1:2022, Annex E) and raw converters adapt, fully as a camera
  or partly as an eye, by CIECAM02's degree of adaptation.
- **Night vision** in three models: Wanat and Mantiuk's (2014), the rods' measured input to the cones and the measured
  loss of saturation, by default; Kirk and O'Brien's (2011) as Filament ships it, gated to the mesopic range; Jensen et
  al.'s blend towards one blue (2000). Below some 10 cd/m² the rods join the cones and colors fade.
- **Tone curves** into a display's range with their sRGB encoding, SDR and HDR: after Khronos PBR Neutral, AgX, Filmic
  (Narkowicz's fit of ACES 1.0) and none.
- **The display pass**, `createDisplayPass`: the one finish of a frame, white balance, night vision, tone curve,
  headroom and dither, pre-exposed light in, the canvas out.
- **The eye's veil** around a bright point source, CIE's disability glare equation (CIE 146:2002).
- **Dither** by blue noise (Ulichney 1993), interleaved gradient noise (Jimenez 2014) or Bayer's matrix.

## Use

### Tone curves

`wgsl.tonemap`, from `@himmelszelt/helldunkel/wgsl`: exposed, scene-linear Rec. 709 to sRGB-encoded values, by
`hdToneMapNeutral` (after Khronos PBR Neutral, see below), `hdToneMapAgx` (Sobotka's AgX in Wrensch's minimal fit),
`hdToneMapFilmic` (Narkowicz's fit of ACES 1.0's SDR output, per channel; "Filmic" as Filament names it, since it is
neither ACES 1.3 nor 2.0) or `hdToneMapClip`, none. `hdToneMapNeutralHdr` and `hdToneMapClipHdr` compress into a
display's headroom, for a float canvas with extended tone mapping; AgX and Filmic are SDR only and ignore a headroom.
`hdToneMap(exposed, curve, headroom)` takes a curve by its id, `HD_TONE_NEUTRAL`, `HD_TONE_AGX`, `HD_TONE_FILMIC` or
`HD_TONE_CLIP`, numbered as `TONE_CURVE_IDS` numbers the `ToneCurve` names in TypeScript, for a uniform.

**One middle gray for every curve.** Exposed by its own EV100, a metered average lands at 1 / 9.6 of saturation, the
meter's calibration K = 12.5 over ISO 100 times 1.2. Each curve's reference expects the scene's middle gray at 0.18, so
every curve multiplies by `MIDDLE_GRAY_GAIN`, 1.728 (`HD_MIDDLE_GRAY_GAIN` in WGSL), first, and Filmic then by
Narkowicz's 0.6, which his fit of pre-exposed light asks for ACES' own middle gray. A metered average shows at 105 of
255 through Neutral and Filmic, 127 through AgX, and 118 through clip, 18 % in linear light. That is helldunkel's choice
of gain, not a standard's: ISO 12232's standard output sensitivity puts 118 of 255 at an exposure of 10 / S, while a
meter of K = 12.5 exposes at some 8.1 / S, so a camera by those two standards would show the average at 14.6 %, 107 of
255, 0.3 stops darker, within the standard's own tolerance of a third of a stop. Clip cuts off at SDR white, 1 / 1.728
of saturation, 0.79 stops below it. So a scene exposed at the same EV100 is stored the same as in Frostbite, Filament or
Unreal, but shown through the same curve it is 0.79 stops brighter than in an engine that feeds exposed light to its
curve as it is.

**Neutral is after Khronos PBR Neutral**, with two changes, both for a sky: the offset in the blacks is taken by the
brightest channel and applied as a scale, not subtracted by the darkest, so adding light to one channel never dims
another, and `hdToneMapNeutralHdr` moves the curve's asymptote to a display's headroom, where Khronos specifies SDR
only. Grays show exactly as through Khronos' reference code.

**Every curve is the curve and the sRGB encoding in one function**, AgX by the construction of its fit, whose reference
decodes with a power of 2.2, so about sRGB. Write their values to a plain `*unorm` or float target: a canvas or a view of
a `*-srgb` format encodes them again. A renderer that must write one decodes first, by the sRGB curve.

`hdEncodeSrgb(linear)` and `hdEncodeSrgbExtended(linear, headroom)` are the encodings alone. `hdDitherBlue(color,
pixel, levels, noise)` adds a step of blue noise before an 8-bit target rounds, tiled from the texture
`blueNoiseTexture(device)` makes: 64x64 r8unorm, made once per device and shared, from 4 KB of ranks carried in the code
(`blueNoiseData()`, `BLUE_NOISE_SIZE` texels a side; made by the repository's `scripts/bluenoise.mjs` from a fixed seed,
helldunkel's own, which `pnpm data:bluenoise` reruns to the same bytes). A package that bundles helldunkel keeps its own cache, 4 KB
on the device per copy. `hdBlueNoise(noise, pixel, frame)` reads it, moved along by the golden ratio each frame;
`hdDither(color, pixel, levels)` adds interleaved gradient noise instead, no texture and cheaper, but its diagonal order
shows in dark, flat areas; `hdDitherBy(color, noise, levels)` takes noise of your own, and `hdBayer(pixel)` gives
Bayer's 8x8 thresholds. The three dithers shape their noise to a triangular distribution two steps wide, and within half
a step of black or white fades it to uniform noise one step wide, as Gjoel (2016) does: clamped there, the triangle's
tail would lift black to code 1 in an eighth of the pixels, where now black stays black and the mean stays within 0.03
of a step of the signal.

### The display pass

`createDisplayPass(device, { format })` makes the finish of a frame, `format` the target's: "rgba8unorm" by default,
"rgba16float" for an HDR display, "bgra8unorm" on a device with "bgra8unorm-storage". `displayCanvasConfiguration(device,
{ headroom })` is the canvas configuration it writes: rgba16float with extended tone mapping above a headroom of 1,
storage usage, opaque. `encode(encoder, source, target, options)` reads pre-exposed scene-linear light, cd/m² times the
camera's exposure, any float format, and writes opaque pixels of the same size. The options, `DisplayOptions`, grow
without a break:

| Option | Default | |
|---|---|---|
| `toneMap` | "neutral" | the `ToneCurve` |
| `headroom` | 1 | times SDR white the display shows; above 1 only on "rgba16float" |
| `dither` | on for 8 bits, off for float | blue noise, moved along by `frame` |
| `whiteBalance` | `NO_WHITE_BALANCE` | from `whiteBalance(white, degree)` |
| `nightVision` | false | the eye at night: `true` for Wanat and Mantiuk's model, a model by name, or `{ model, strength, range }`; works on cd/m² and so needs `exposure` |
| `exposure` | 1 | what the source holds cd/m² multiplied by: a number, or the camera's float on the GPU |
| `precise` | false | the source holds cd/m² as they are, in `rgba32float` say, and the pass multiplies it by `exposure` itself |
| `frame`, `timestampWrites` | 0, none | |

The steps, in this order: white balance and night vision in one step, then the tone curve with its encoding and
headroom, then dither and the store. A white balance models the adaptation of the eye's cones, or of a camera, to the
light's color; night vision models the rods joining them, which have no color and do not adapt to one. So the cones'
share is balanced and the rods' is not: `nightVision(rgb, model, { balance })`. Night vision first and the balance after
would balance the rods' share as well, and a balance on the Moon's warm white would push its blue further, up to twice
in blue over red in Jensen's model. The veil of the Sun and the Moon is not drawn yet.

### The light meter

`createMeterPass(device, { source, histograms, cubified })`: `source` "cube", "equirectangular" or "2d"; `histograms`
"luminance" by default, or "all" to count red, green, blue and the brightest channel too, for a figure that draws them;
`cubified` for a cube map laid out by rundbild's `rbSphereFromCube`, as dunstkreis' and rundbild's `cubify` write it.
`encode(encoder, source, reading)` takes:

- `focus`: where it looks on a "cube" or "equirectangular" source, center-weighted or spot, `{ direction, innerRadius,
  outerRadius }` in degrees, or `meterFocusFromFov(direction, fov, "center" | "spot")` for a view of `fov` degrees, as a
  camera meters;
- `mask`: what counts how much, the red channel of a texture stretched over a "2d" or "equirectangular" source; a focus
  on a "2d" source or a mask on a "cube" throws;
- `rangeStops` (10) or `percentiles`: how it averages, a floor below the brightest percent or a filter;
- `maxSize`: about how many texels across it counts, one in each cell anywhere in the cell, and `frame`, which moves
  that texel each frame, so no small bright place is missed for long;
- `exposure`: what the source holds cd/m² multiplied by, for pre-exposed light the camera's exposure, as a number or
  its float on the GPU, so the reading is absolute;
- `lowLight`: lowers a dim scene's EV100 by `lowLightCompensation`, so night stays dark as to an eye; on by default, off for a camera's meter;
- `adapt`: `{ seconds, toBrighter, toDarker }`, following the last reading in `result`'s `adapted`.

A renderer binds `result`, 16 bytes declared by `wgsl.meterResult` as `HdMeterResult`, in its own shader, with no round
trip; `ev100` points at its EV100, for `createExposurePass`. `counts` holds the histograms in a fixed-point weight,
`METER_BINS` (2048) bins each, `METER_BINS_PER_STOP` (32) to a stop, bin 0 centered on `METER_LOWEST_STOP` (-32).
`readHistogram()`, `readLuminance(options?)` and `readEV100(options?)` read it back, each averaging as it is told rather
than as the reading did, overlapping reads fine. `meteredLuminance(histogram, average)` is the average on the CPU, and
`adaptEV100(current, target, seconds, adaptation)` the following, by `DEFAULT_ADAPTATION`, 0.4 s towards brighter and
1.5 s towards darker. Several readings before one submit, up to 64, each keep their own options.

### Auto exposure

`createExposurePass(device, { ev100 })`, off unless made: an application with its own exposure writes the camera's
float itself. Each frame, in one encoder:

```js
exposure.apply(encoder, { buffer: camera, offset: 96 });          // after the CPU wrote the camera
// ... draw the scene, pre-exposed by the camera's float ...
meter.encode(encoder, scene, { maxSize: 256, frame, exposure: { buffer: camera, offset: 96 } });
exposure.encode(encoder, meter.ev100, { seconds, exposureCompensation });
```

`encode` follows its source, an EV100 as a number or a float on the GPU, another package's analytic value for one;
`exposureCompensation` in stops, `minEV100` and `maxEV100` (-29 and 35, the meter's range), `adapt` and `seconds` (0,
at once). `readExposure()` reads the state back late, a hint for the CPU: `ev100`, `target`, `exposure`, and `pending`
while the EV100 shown lies more than 1/32 stop from its target, so a renderer that draws on demand draws again.

### White balance

`whiteBalance(white, degree)` builds the matrix, column-major for WGSL's `mat3x3f`; apply it before the exposure by
`applyWhiteBalance(rgb, balance)` or `hdApplyWhiteBalance(rgb, balance)` in `wgsl.whitebalance`, and build it on the GPU
for a white metered there by `hdWhiteBalanceMatrix(white, degree)`. The whites, all at unit luminance:
`whiteFromChromaticity([x, y])`, `planckianWhite(kelvin)` (Kang et al. 2002), `daylightWhite(kelvin)` (the CIE daylight
locus, D65 at 6,504 K), `D65_WHITE`, whose balance is `NO_WHITE_BALANCE`, the identity, and the CIE's standard white
points A, D50, D55, D65, D75 and E as chromaticities, `WHITE_POINTS` (CIE 15:2018). For a sky, `SUN_WHITE`, the Sun
above the air, about 6,000 K, a camera's daylight, and `MOON_WHITE`, the Moon above the air, about 4,750 K, on which the
Moon is a neutral gray high in the sky. `adaptationDegree(luminance, surround)` is CIECAM02's degree of adaptation, 1 by
day and about two thirds for the Moon in a night sky.

### Night vision and the veil

`nightVision(rgb, option, { balance, exposure })`, and `hdNightVision(rgb, exposure, vision)`,
`hdNightVisionBalanced(rgb, balance, exposure, vision)` in `wgsl.vision`: linear sRGB in cd/m² as the eye sees it at
night, by one of three models. `option` is what a pass' `nightVision` takes: `false`, off, the light as it is, as a
camera, which has no rods, sees it; `true` or `{}` for the default model; a model by name; or `{ model, strength, range }`,
`strength` from 0 to 1, how much of the model's change is applied, and `range` the luminances in cd/m² across which it
goes from the rods' night to the cones' day, each model's own by default (`NIGHT_VISION_RANGES`).
`nightVisionParams(option)` fills WGSL's `HdNightVision` from it, and throws for what cannot take effect.

| Model | What it models | Range, cd/m² | Source | When to pick it |
|---|---|---|---|---|
| "wanat-mantiuk", the default | the rods' signal added to the cones' by gains Cao et al. measured at 10, 0.62 and 0.1 cd/m², read back by the cones alone, then the loss of saturation measured in a matching experiment, s(Y) = Y / (Y + 0.108) | 0.1 to 10 for the gains; the saturation reaches up to 100, its display | Wanat and Mantiuk 2014, sec. 6, eq. 22 to 26 | the eye as measured: colors fade to gray, a faint blue only between 0.03 and 0.6 cd/m², the moonlit night nearly gray |
| "kirk-obrien" | the rods' signal into the cones' opponent channels by Cao et al.'s pathway, regulated by Cao's gain, as Filament ships it, on the exposed light times 380; gated by the pixel's luminance | 0.005 to 5, CIE 191:2010's mesopic range, the gate | Kirk and O'Brien 2011, after Cao et al. 2008; Filament's `ColorGrading.cpp` | a blue night that keeps some hue in bright colors; follows the exposure, so it is a look as much as a model |
| "jensen" | the cones' share by a smoothstep over log10 of the luminance; the rods' share at chromaticity 0.25, 0.25 and 0.4468 of Larson et al.'s scotopic luminance | 0.01 to 10^0.6, some 4 | Jensen et al. 2000, sec. 3.1; Larson, Rushmeier, Piatko 1997 | the painters' night: every color one pale blue, red darker than blue (the Purkinje shift in brightness) |

Wanat and Mantiuk interpolate the gains linearly in luminance and give none below 0.1 cd/m², where they are held; the
receptors' responses to Rec. 709 are Filament's, integrated over D65, where the paper uses Smith and Pokorny's cone
fundamentals and CIE's scotopic curve on the same footing. Filament's Kirk and O'Brien follows the exposure, not cd/m²:
ungated it turns a sky at a Sun of -4°, some hundreds of cd/m², deep blue. The gate fades its strength by a smoothstep
over log10 of the pixel's luminance, all of it at 0.005 cd/m² and below, none from 5 up. Jensen's hue is a painter's
convention, the bluest of the ten paintings his report averaged, not a measurement.

`veilingGlare(angle, age, pigment)` and its twin `hdVeilingGlare` in `wgsl.glare`: the eye's veil around a bright point
source, in cd/m² per lux at the eye, to add before the exposure, at an angle in degrees; `hdVeil(direction,
sourceDirection, illuminance, age, pigment)` takes the source by its direction. The equation is measured on eyes; a
camera lens veils by a flare of its own that no one equation fits, and the eye's veil scaled down, as dunstkreis'
`LENS_VEIL` takes a two-hundredth of it, only stands in for it, at a strength no measurement here gives.
`meanVeilingGlare(radius, sourceRadius, age, pigment)`: that veil on average over a field around the source, for
metering a frame with the Sun or the Moon in it.

## Types

Every option object and pass has its type, exported for TypeScript: `DisplayPass`, `DisplayPassOptions`, `DisplayFormat`,
`DisplayOptions` and `DisplayEncodeOptions` for the display pass; `MeterPass`, `MeterPassOptions`, `MeterReading`,
`MeterReadOptions`, `MeterAverage`, `MeterFocus`, `MeterAdaptation`,
`MeterHistogram`, `MeterHistograms` and `MeterHistogramOf` for the meter; `ExposurePass`, `ExposurePassOptions`,
`ExposureEncodeOptions` and `ExposureState` for auto exposure; `NightVision`, `NightVisionModel`, `NightVisionOption`
and `NightVisionParams` for night vision; `ToneCurve`, `WhiteBalance` and `GpuFloat`.

## Units and conventions

Luminance in cd/m², illuminance in lux, exposure in EV100 with K = 12.5, linear sRGB (Rec. 709 primaries, D65),
directions ENU. Angles are in degrees, in TypeScript and in WGSL alike: the meter's focus, `meterFocusFromFov`'s field
of view, the veil's angle in `veilingGlare` and `hdVeilingGlare`. "Exposed" light is cd/m² times `exposureFromEV100`, 1 where it
saturates; a pass that reads pre-exposed light takes the exposure it was drawn with as `exposure`. One float on the
GPU is a `GpuFloat`, `{ buffer, offset }`, copied rather than bound, so the buffer needs `COPY_SRC` to be read and
`COPY_DST` to be written. Every WGSL identifier is prefixed `hd`/`Hd`/`HD_`; `./wgsl` holds binding-free snippets only.
Only helldunkel exports them: other `@himmelszelt/*` packages inline them into their own passes' shaders at build time
and export none, so a shader of yours includes each once, from `@himmelszelt/helldunkel/wgsl`, and since every package
is released at one version, the copies inside them are the same as yours.

## Quality and cost

Measured under Dawn on an RX 7900 XT, GPU timestamps, medians of 41 runs, quantization off; rechecked on 2026-12-05:

| | ms |
|---|---|
| meter, 1920x1080, every texel | 0.057 |
| meter, 1920x1080 to 3840x2160, `maxSize` 256 | 0.016 to 0.019 |
| meter, 4096x2048 panorama, every texel | 0.17 |
| meter, cube of 6 x 512, every texel | 0.058 |
| exposure step | 0.004 |
| display pass, 1920x1080 / 2560x1440 / 3840x2160, rgba8unorm with dither | 0.046 / 0.078 / 0.177 |

A thinned reading at `maxSize` 256, moved by `frame`, lands within 0.001 stops of counting every texel on average over
frames and spreads by 0.006 stops from frame to frame, on a frame with 1.4 % of small lamps 14 stops over the sky.
`histograms: "all"` counts five histograms in global atomics instead of one in each workgroup's memory, for `counts`
and readbacks of 40 KB instead of 8. The counts are integers, a share of 1 worth 2^31 over the texels counted: above
some 16K by 8K texels, a focus or mask weight under 1/32 rounds to nothing, above 8K by 4K one under 1/128. Thin such a
source with `maxSize`.

## Device requirements

WebGPU's default limits. The meter binds a cube as a `2d-array` view, which compatibility mode does not allow.
"bgra8unorm-storage" for a display pass writing "bgra8unorm"; a canvas configured "rgba8unorm" needs none.

## References

- Lagarde, de Rousiers 2014, Moving Frostbite to Physically Based Rendering 3.0: EV100 and saturation-based exposure.
- ISO 12232: saturation-based speed, 18 % gray at 12.7 % of saturation, and the standard output sensitivity, 18 % at
  118 of 255. ISO 2720: the reflected light meter's calibration K.
- Krawczyk, Myszkowski, Seidel 2005, Perceptual effects in real-time tone mapping: the low-light key and the rods'
  time constant of 0.4 s.
- Khronos PBR Neutral, 2024, reference code under the Apache License 2.0.
- Sobotka, AgX; Wrensch 2023, Minimal AgX implementation, its code under the MIT License (2024). Both notices are in
  `LICENSE`.
- Narkowicz 2016, ACES filmic tone mapping curve: the Filmic curve.
- Lam 1985, Metamerism and colour constancy; ICC.1:2022 Annex E: the linear Bradford transform. CIE 159:2004,
  CIECAM02. Kang et al. 2002, Design of advanced color temperature control system for HDTV applications: the Planckian
  locus. CIE 15:2018: the daylight locus and the white points. IEC 61966-2-1: sRGB.
- Wanat, Mantiuk 2014, Simulating and compensating changes in appearance between day and night vision, section 6:
  the default night vision. Cao, Pokorny, Smith, Zele 2008, Rod contributions to color perception: the rods' gains.
  Kirk, O'Brien 2011, Perceptually based tone mapping for low-light conditions; Filament's `ColorGrading.cpp`,
  `scotopicAdaptation`, its code under the Apache License 2.0, the notice in `LICENSE`. CIE 191:2010: the mesopic
  range. Jensen et al. 2000, Night Rendering, section 3.1: the blue shift; Larson, Rushmeier, Piatko 1997, A visibility
  matching tone reproduction operator for high dynamic range scenes: scotopic luminance. Thejll et al. 2014, The colour
  of the dark side of the Moon: the Moon's color.
- CIE 146:2002, CIE equations for disability glare; Vos 2003, On the cause of disability glare and its dependence on
  glare angle, age and ocular pigmentation.
- Ulichney 1993, The void-and-cluster method for dither array generation; Jimenez 2014, Next generation post
  processing in Call of Duty: Advanced Warfare: interleaved gradient noise; Bayer 1973, An optimum method for two-level
  rendition of continuous-tone pictures; Gjoel 2016, Banding in Games: triangular dither, uniform at black and white.

## License

MIT. Code by others in it keeps its own terms, its notices and the Apache License's text in `LICENSE`: Khronos' PBR
Neutral and Filament's night adaptation (Apache License 2.0), Wrensch's AgX (MIT). The blue noise is helldunkel's own.
Part of the [himmelszelt monorepo](https://github.com/cgcostume/himmelszelt).

## Development

`pnpm build`, `pnpm test`, and `pnpm test:gpu` for the tests that run on a GPU under Dawn.
