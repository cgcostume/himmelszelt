# @himmelszelt/helldunkel

From light to pixels: how bright a scene in cd/m² is shown, how its range is folded into the display's, and how the
result is written. Plain functions, binding-free WGSL and a small WebGPU pass, the light meter, with no dependency on
any other package.

*Helldunkel* is the German word for *clair-obscur* and *chiaroscuro*, the interplay of light and shadow.

- `exposureFromEV100(ev100)`: what luminance in cd/m² is multiplied by, 1 / (1.2 · 2^EV100), the convention of cameras,
  Frostbite and Unreal (Lagarde & de Rousiers 2014). About 15 for a sunny day, 0 in twilight.
- `ev100FromLuminance(luminance)`: what a light meter reads for an average luminance, log2(L · 100 / 12.5).
  `hdExposureFromEV100` and `hdEV100FromLuminance` in `wgsl.exposure` are the same two on the GPU.
- `localAdaptation(sceneEV100, objectEV100, strength)`: the stops an object far brighter than its scene is drawn darker,
  as the eye adapts to what it looks at: the Moon's disc in a night sky. 0 for a camera, the whole difference for the eye.
- `lowLightCompensation(luminance)`: the stops a dim scene is exposed darker than metered, so night stays dark rather than
  lifted to day: Krawczyk et al.'s (2005) key over middle gray, 0 from about 1.25 cd/m² up, -2.6 at night. Subtract it
  from a metered EV100; `hdLowLightCompensation` in `wgsl.exposure`, and the meter's `lowLight` reading applies it.
- `whiteBalance(white)`: a camera's white balance, the 3x3 matrix over linear sRGB that shows a reference white as D65,
  the working white of linear sRGB, at its own luminance, by the linear Bradford transform (Lam 1985), as ICC profiles
  (ICC.1:2022, Annex E) and raw converters adapt, column-major for WGSL's `mat3x3f`. Apply it before the exposure, by
  `applyWhiteBalance(rgb, balance)` or `hdApplyWhiteBalance(rgb, balance)` in `wgsl.whitebalance`;
  `hdWhiteBalanceMatrix(white, 1.0)` builds the same matrix on the GPU, for a white metered there. The whites:
  `whiteFromChromaticity([x, y])`, `planckianWhite(kelvin)` (Kang et al. 2002), `daylightWhite(kelvin)` (the CIE
  daylight locus, D65 at 6,504 K), all at unit luminance, `D65_WHITE`, whose balance is `NO_WHITE_BALANCE`, the
  identity, which changes nothing, and the CIE's standard white points A, D50, D55, D65, D75 and E as chromaticities,
  `WHITE_POINTS` (CIE 15:2018). For a sky,
  `SUN_WHITE`, the Sun above the air, about 6,000 K, a camera's daylight, and `MOON_WHITE`, the Moon above the air,
  about 4,750 K, on which the Moon is a neutral gray high in the sky and only the air colors it lower down.
  `whiteBalance(white, degree)` goes only part of the way, as an eye does: `adaptationDegree(luminance, surround)` is
  CIECAM02's degree of adaptation, 1 by day and about two thirds for the Moon in a night sky, and
  `hdWhiteBalanceMatrix(white, degree)` its matrix on the GPU.
- `wgsl.tonemap`, from `@himmelszelt/helldunkel/wgsl`: exposed, scene-linear Rec. 709 to sRGB-encoded values, by
  `hdToneMapNeutral` (Khronos PBR Neutral), `hdToneMapAgx` (Sobotka's AgX in Wrensch's fit), `hdToneMapAces` (Narkowicz's
  ACES fit) or `hdToneMapClip`, none. `hdToneMapNeutralHdr` and `hdToneMapClipHdr` compress into a display's headroom,
  for a float canvas with extended tone mapping; AgX and ACES are SDR only. `hdToneMap(exposed, curve, headroom)` takes
  a curve by its id, `HD_TONE_NEUTRAL`, `HD_TONE_AGX`, `HD_TONE_ACES` or `HD_TONE_CLIP`, numbered as `TONE_CURVE_IDS`
  numbers the `ToneCurve` names in TypeScript, for a uniform. Every curve returns sRGB-encoded values, AgX by the
  construction of its fit: write them to a plain `*unorm` or float target, since a `*-srgb` one encodes them again. `hdDitherBlue(color, pixel, levels, noise)` adds a step of blue noise
  (Ulichney's void and cluster, 1993) before an 8-bit target rounds, tiled from the texture `blueNoiseTexture(device)`
  makes; dunstkreis' sky pass and gewoelk's and sternenheer's compose dither by it. `hdBlueNoise(noise, pixel, frame)`
  reads it, moved along by the golden ratio each frame for a pass whose grain may change. `hdDither(color, pixel,
  levels)` adds interleaved gradient noise (Jimenez 2014) instead: no texture and cheaper, but its diagonal order shows
  in dark, flat areas. `hdDitherBy(color, noise, levels)` takes noise of your own, and `hdBayer(pixel)` gives Bayer's
  8x8 thresholds. Every identifier is prefixed `hd`/`HD_`.
- `blueNoiseTexture(device)`: the blue noise as a 64x64 r8unorm texture, made once per device and shared, from 4 KB of
  ranks carried in the code (`blueNoiseData()`, `pnpm data:bluenoise` regenerates them).

```js
import { exposureFromEV100 } from "@himmelszelt/helldunkel";
import * as wgsl from "@himmelszelt/helldunkel/wgsl";

const exposure = exposureFromEV100(15);
const code = `${wgsl.tonemap}
fn show(luminance: vec3f, exposure: f32) -> vec3f {
    return hdToneMapNeutral(luminance * exposure);
}`;
```

- `createMeterPass(device, { source, histograms })`: a light meter over a cube map, an equirectangular panorama or an
  image. On the GPU it counts every texel, by the solid angle it covers, into a histogram of luminance, and averages it.
  `histograms: "all"` counts red, green, blue and the brightest channel too, for a figure that draws them, and
  `readHistogram()` then returns all five; by default they are absent from its type. Measured under Dawn on an RX 7900
  XT, "all" takes 0.860 ms against 0.435 at 1920x1080, 2.605 against 0.889 on a 4096x2048 panorama and 0.472 against
  0.336 on a cube of 6 x 512, and `counts` and each readback take 40 KB instead of 8. `encode` takes where it looks (`focus`, center-weighted or spot), a `mask`, how it
  averages (a floor of `rangeStops`, or `percentiles`) how fast it follows (`adapt`) and how many texels it counts (`maxSize`). A renderer binds `result` in its
  own shader, with no round trip; `readHistogram()`, `readLuminance(average?)` and `readEV100(average?)`, whose
  average may also ask for `lowLight`, read it back, each averaging as it is told rather than as the reading did, and
  overlapping reads are fine. Several
  readings before one submit, up to 64, each keep their own options; each writes `result` and `counts` in turn.
- `adaptEV100(current, target, seconds, { toBrighter, toDarker })`: the same following on the CPU.
- `veilingGlare(angle, age, pigment)` and `hdVeil` in `wgsl.glare`: the eye's veil around a bright point source, CIE's
  general disability glare equation (CIE 146:2002), in cd/m² per lux at the eye, to add before the exposure. The Sun's
  veil in a sky, computed from the source itself rather than blurred out of the image. At a two-hundredth of its strength it is a camera lens's.
- `meanVeilingGlare(radius, sourceRadius, age, pigment)`: that veil on average over a field around the source, for
  metering a frame with the Sun or the Moon in it; finite where the equation at the source is not.
- `darkAdaptedEye(rgb)` and `hdDarkAdaptedEye` in `wgsl.vision`: linear sRGB in cd/m² as the eye sees it at night, Jensen et
  al.'s blue shift (Night Rendering, 2000) on Larson et al.'s scotopic luminance. Below 0.01 cd/m² the rods see alone,
  above 4 the cones, `coneShare` between; the rods' light takes the chromaticity (0.25, 0.25), so colors fade and the
  moonlit night turns blue. Per pixel, before the exposure; a camera, which has no rods, sees none of it.

Gamut mapping and Display P3 are planned. `@himmelszelt/dunstkreis` bundles this package's curves for its sky pass, so
installing it needs nothing else. Part of the [himmelszelt monorepo](https://github.com/cgcostume/himmelszelt).
