# @himmelszelt/sternenheer

The stars for a WebGPU sky, as they look tonight: the stars of Tycho-2 in tiers, or the Yale Bright Star Catalogue,
and the Milky Way behind them, drawn by compute passes in physical light, lifted, dimmed and twinkling in the air.

*Sternenheer* is the old poetic German word for the host of stars.

## Install

```sh
npm install @himmelszelt/sternenheer
npx @himmelszelt/sternenheer data stars milkyway    # the stars and the Milky Way: ESA's data, non-commercial, see Data
```

ESM only, with its types. Nothing else to install: what it takes of `@himmelszelt/dunstkreis` and
`@himmelszelt/helldunkel` is bundled into `dist` at build time. The package ships the constellations' lines; the
stars and the Milky Way come by a command, since their terms are not the package's MIT license. For a commercial
product there is the Yale catalog, shipped as its unaltered file, `loadStars({ catalog: "yale" })`, which draws without
a Milky Way.

## Quick start

```js
import { createStarsPass, loadMilkyWay, loadStars, skyCamera } from "@himmelszelt/sternenheer";

// A canvas a compute pass can write: rgba8unorm with STORAGE_BINDING.
const context = canvas.getContext("webgpu");
const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
context.configure({ device, format: "rgba8unorm", usage });

const stars = await loadStars();                 // tier 1, to V 7: what the eye sees
const milkyWay = await loadMilkyWay(device);     // the 2K map and its cells
const pass = await createStarsPass(device, { stars, milkyWay });

// Each frame: the camera at a night's exposure. Looking south, 40 degrees up, 70 degrees high.
const size = [canvas.width, canvas.height];
const view = skyCamera({ forward: [0, -0.77, 0.64], fovY: 70, aspect: size[0] / size[1] });
const encoder = device.createCommandEncoder();
pass.update({ camera: { ...view, size, ev100: -6.5 } });
pass.encode(encoder, context.getCurrentTexture());
device.queue.submit([encoder.finish()]);
```

Every option and parameter has a default. The camera's default exposure is EV100 14, a sunny day, at which no star
shows: a moonless night wants some -6.5. The sky stands as at the equinox on the equator until `skyRotation` turns it
to a moment and a place.

## What it does

- **The stars**, each at its illuminance at the eye in lux, `illuminanceFromMagnitude`: a magnitude 0 star gives some
  2.6 millionths of a lux, five magnitudes are a factor of a hundred. The light is spread over the star's image, a
  Gaussian of `psfPixels`, so a pixel holds the luminance that makes the exposure right: a faint star is a dim point,
  a star brightens as the view zooms in, as it does in a telescope.
- **As deep as the camera shows.** A frame draws to the magnitude its display cuts off at, `cutoffMagnitude`, from the
  camera's exposure and field of view, the last half magnitude faded in, never past what the stars held are complete
  to. That cut-off is the drawing's, not a real sky's: the package draws no floor of airglow and zodiacal light.
- **Their colors**, from the color index B-V by way of a temperature and the Planckian locus, `colorFromColorIndex`
  after Ballesteros (2012), or `colorFromColorIndexApprox` after Jensen et al. (2001).
- **Points, not discs.** A star's core stops at the `knee`, display white, and the light beyond is spread around it:
  a brighter star grows a wider spread, never a fatter core. The spread moves light and adds none; its profile is a
  Moffat profile of β 3/2 (Moffat 1969), which falls with the cube of the distance as CIE's glare equation does.
- **The Milky Way**, NASA's Deep Star Maps 2020, the light of Gaia's stars from G 11.5 on, in cd/m², a unit known to
  about a tenth. With the package's maps it swaps light with the stars direction by direction: in each of 1,024 cells
  of the sky the map carries the light of Tycho-2's stars from V 6.5 to 11.5, which it lacks, until a frame draws them.
  The sky's starlight is 100 S10 whatever tiers are drawn, where counts of Gaia's stars give 105, and no cell goes
  black. A star of tier 4, past 11.5, takes from the map the share of its light the map holds.
- **The air**, `air`: dunstkreis' air table. Refraction lifts every star, some 37 arcminutes on the horizon;
  extinction dims and reddens it; where the bend squeezes the sky a point's light is spread thinner; below the lowest
  ray that reaches space nothing is drawn. With `seeing` the stars twinkle, each by the turbulence along its ray.
- **Points of the frame's own**, `points`: planets, satellites, drawn as the stars are.
- **The constellations' lines**, the 88 of the IAU after d3-celestial's figures, between the stars held at their
  ends, free when off.
- **The eye at night**, `display.nightVision`: each star judged by its own light over the eye's point spread, so a
  bright star keeps its color at any exposure and a faint one goes to the rods.

## Use

### The stars

```js
const one = await loadStars();                          // tier 1
const deeper = one.with(await loadStars({ tier: 2 }));  // tiers add up
pass.setStars(deeper);                                  // drawn from the next encode on
const yale = await loadStars({ catalog: "yale" });      // the Yale catalog, read whole from its unaltered file
const own = starsFromList([{ magnitude, rightAscension, declination, properMotionRightAscension,
    properMotionDeclination, color: colorFromColorIndex(0.65), colorIndex: 0.65 }]);
```

`loadStars` returns data and uploads nothing: a tier is appended to what a running pass holds. Four tiers, cut at
V 7.0, 9.5 and 11.5: 27,840 stars in 0.25 MB, 203,008 in 1.0 MB, 1,282,752 in 6.4 MB, and the 1,044,163 past 11.5,
where Tycho-2 is no longer complete, in 5.2 MB. The pass never fetches. `pass.report().counts.cutoffMagnitude` says
how deep the last frame's camera reached, and `starTierFor(cutoff, { margin: 0.5, quality })` names the tier that
needs, half a magnitude early, never deeper than the quality level's. `from` takes a URL, a `Response` or the bytes,
for files an application serves itself, which is the usual way: `STAR_FILES` resolves next to the installed package.

### The pass

`createStarsPass(device, options)`, all optional:

| Option | Default | |
|---|---|---|
| `output` | `"display"` | a finished image for a canvas, alpha 1; `"scene"` the frame's layer, light times the camera's exposure, linear, alpha 1 |
| `format` | `"rgba8unorm"`, scene `"rgba16float"` | display also `"bgra8unorm"` (with "bgra8unorm-storage") and `"rgba16float"` for HDR; scene also `"rgba32float"` |
| `display` | `{}` | helldunkel's display options: `toneMap` "neutral", `headroom` 1, `dither` on for 8 bits, `whiteBalance`, `nightVision` off |
| `blueNoise` | helldunkel's | the texture to dither by |
| `camera` | none | the frame's camera on the GPU, 128 bytes of `HzCamera`, shared by a frame's passes |
| `stars` | `null` | `loadStars`, `starsFromList`, `starsFromYale` |
| `constellations` | `null` | `loadConstellations()` |
| `milkyWay` | `null` | `loadMilkyWay(device, { size, from })`, `createMilkyWay(device, image)` |
| `quality` | `"medium"` | `STARS_QUALITY`: `"low"`, `"medium"`, `"high"`, `"ultra"` |
| `tileSize`, `capacity`, `threshold` | the level's | advanced: the tiles in pixels, the stars a tile holds, the cut-off in display white |

`pass.update(params)` takes any part of the frame's parameters, any number of times, and holds them for every
`encode` until the next. It only stores them:

| Param | Default | |
|---|---|---|
| `camera` | north, 90°, EV100 14, the target's size | the frame's `Camera`: `inverseViewProjection`, `size`, `projectionDistance`, `ev100` |
| `skyRotation` | identity | J2000 equatorial into ENU, nine numbers, sternzeit's `stars.horizontalMatrix` |
| `years` | 0 | years since J2000.0, for the proper motions |
| `displayEV100` | `null` | for an `"rgba32float"` frame in cd/m², whose camera's exposure is 1: the EV100 it is shown at |
| `whiteBalance` | the display's | display output only |
| `horizonZ`, `observerHeightM` | `null`, `null` | the z below which a ray hits the ground, or the eye's height in meters it follows from where `horizonZ` is null; neither, -1, the whole sphere; both, `horizonZ` wins |
| `air` | `null` | `{ texture, table }`: dunstkreis' `airTable` and `createAirTexture(device, table)`, the object nachtgestirn takes |
| `seeing` | `null` | dunstkreis' `Seeing`, `{}` for a fair night and the eye; with `air` only |
| `scintillation`, `timeS` | 1, 0 | the twinkling's strength and its clock in seconds |
| `psfPixels` | 0.7 | the core's standard deviation in device pixels, 0.6 at least |
| `knee` | the display's `headroom`, 1 in scene output | where a core stops brightening, in display white |
| `spread` | 1 | the share of the light beyond the knee shown around a star; 0 frees the spread grid |
| `spreadKnee` | Infinity | `null` the same, as JSON writes it; a look: the spread rises logarithmically towards it, in display white, and loses light; 0.25 the look of before |
| `spreadWidth` | 0.1 | the spread's width in arcminutes of the viewer's field: 0.1 a camera's, a bright star a small disc; some arcminutes an eye's glare, a point in a soft halo |
| `glare`, `viewerFov` | 0, 30 | the viewer's eye's veil by CIE's glare equation, and the degrees the target's height spans for the viewer |
| `pixelRatio` | 1 | device pixels per CSS pixel, for the lines' width |
| `drawStars`, `drawMilkyWay` | true | |
| `starCompensation`, `milkyWayCompensation` | 0 | artistic offsets in stops |
| `magnitudeLimit` | Infinity | leaves fainter stars out on purpose; `null`, as JSON writes Infinity, for no limit |
| `constellations` | `false` | `{ names, opacity, color, widthPixels, gapPixels }`, any part; `names: null` all 88 |
| `points` | `[]` | `{ direction, illuminance, color }`, 64 at most |

`pass.encode(encoder, target, { background, timestampWrites })` records the frame. The target is a texture of the
pass' format with `STORAGE_BINDING` usage, or `{ view, width, height }` for a cube map's face. With a `background`,
the frame's layer behind the stars as a sky pass in scene output writes it, the pass writes the stars over it. Several
encodes before one submit each keep their own parameters, 64 different ones at most. The constellations' lines compile
their pipelines when params first draw them: `pass.dirty` is true until then, and `await pass.prepare()` compiles them
ahead without blocking, where the next `encode` would compile them blocking, a hitch of one frame. `prepare()` resolves
to false: the stars keep no table. `pass.memoryBytes` is what it holds on the GPU now, its buffers and textures, 0 once
destroyed. `pass.destroy()` is idempotent, and every later call throws.

### A frame of several passes

The stars lie behind the air and the Moon. In scene output the layer composes as `FRAME.md` has it,
`sky.rgb + sky.a * (moon.rgb + moon.a * stars.rgb)`, and helldunkel's display pass finishes the frame once. The stars
read the frame's exposure from the camera: given the camera's buffer (`camera`), an exposure metered on the GPU moves
their cut-off, knee and spread in the same frame, and the `ev100` given to `update` is a hint by which the CPU picks
the cells of deep stars, a magnitude deeper than it says.

### Planets

```js
import { planets } from "@himmelszelt/sternzeit";    // the application's dependency, not this package's
pass.update({ points: [{ direction: planets.direction("venus", time, observer),
    illuminance: illuminanceFromMagnitude(planets.apparentMagnitude("venus", jde)), color: colorFromColorIndex(0.7) }] });
```

A point takes the true direction, which the pass lifts by the air, and does not twinkle.

### Light and color on the CPU

`illuminanceFromMagnitude`, `magnitudeFromIlluminance` and `MAGNITUDE_ZERO_ILLUMINANCE`, the one zero point;
`luminanceFromSurfaceBrightness`, `surfaceBrightnessFromLuminance`, `S10_LUMINANCE` for diffuse light;
`cutoffMagnitude(view)`; `temperatureFromColorIndex`, `planckianLocus`, `linearSrgbFromChromaticity`,
`colorFromColorIndex` and their `Approx` pairs.

### WGSL

`@himmelszelt/sternenheer/wgsl` holds `hz`, the frame's camera and lights, the same snippet in every himmelszelt
package. The stars have no snippet of their own yet.

### Every export

- The pass: `createStarsPass`, `StarsPass`, `StarsPassOptions`, `StarsParams`, `StarsEncodeOptions`, `StarsReport`,
  `StarsTexture`, `StarPoint`, `ConstellationStyle`, `STARS_QUALITY`, `StarsQuality`, `QualityLevel`.
- The stars: `loadStars`, `STAR_FILES`, `starTierFor`, `starsFromBuffer`, `starsFromList`, `starsFromYale`, `Stars`,
  `StarTier`, `Star`, `YaleStar`.
- Light and color: `illuminanceFromMagnitude`, `magnitudeFromIlluminance`, `MAGNITUDE_ZERO_ILLUMINANCE`,
  `cutoffMagnitude`, `StarView`, `luminanceFromSurfaceBrightness`, `surfaceBrightnessFromLuminance`, `S10_LUMINANCE`,
  `colorFromColorIndex`, `colorFromColorIndexApprox`, `temperatureFromColorIndex`, `temperatureFromColorIndexApprox`,
  `planckianLocus`, `linearSrgbFromChromaticity`.
- The constellations: `loadConstellations`, `constellationsFromBuffer`, `CONSTELLATION_LINES`, `CONSTELLATIONS`,
  `ZODIAC`, `ConstellationLines`.
- The Milky Way: `loadMilkyWay`, `createMilkyWay`, `MILKY_WAY_MAPS`, `MILKY_WAY_CELLS`, `MILKY_WAY_LUMINANCE`,
  `MILKY_WAY_STOPS`, `MilkyWay`, `MilkyWayImage`, `MilkyWayOptions`.
- The device: `sternenheerRequirements`, `DeviceRequirements`, `StarsRequirementOptions`.
- The frame's camera and lights, the family's one source: `Camera`, `cameraData`, `cameraRay`, `projectDirection`,
  `skyCamera`, `SkyView`, `CAMERA_SIZE`, `CAMERA_OFFSETS`, `Lights`, `lightsData`, `lightsFromData`, `LIGHTS_SIZE`,
  `LIGHTS_OFFSETS`, `Rgb`, `Vec3`; and the types the options name, dunstkreis' `AirTable` and `Seeing`, helldunkel's
  `DisplayFormat` and `DisplayOptions`.

## Units and conventions

Directions are unit vectors in ENU: x east, y north, z up; azimuths are compass azimuths. A y-up engine converts with
`(x, z, -y)`. Directions passed in are true: the pass lifts by the air. Angles are degrees in TypeScript, right
ascension too, and radians in WGSL. Light is linear Rec.709 against D65: luminance in cd/m², illuminance in lux.
Exposure is EV100 with `1 / (1.2 * 2^EV100)`. Lengths on the screen are device pixels. Time for the twinkling is in
seconds, `timeS`; the stars' epoch in years since J2000.0.

## Quality and cost

| Level | Deepest tier | A tile holds | Besides | GPU ms at 85° | at 30° |
|---|---|---|---|---|---|
| `"low"` | 1, to V 7 | 64 stars | no spread grid: the light beyond the knee is not drawn | 0.16 | 0.19 |
| `"medium"` | 2, to V 9.5 | 64 | | 0.43 | 0.37 |
| `"high"` | 3, to V 11.5 | 256 | | 0.74 | 0.53 |
| `"ultra"` | 4, all of Tycho-2 | 256 | images drawn out to half the threshold | 1.01 | 0.65 |

Measured at 2560 by 1440 on a Radeon RX 7900 XT, a moonless night at EV100 -6.5, each level with the tiers it stops
at, the Milky Way's 4K map and the air, into an rgba32float layer. Tier 1 alone at "high" takes 0.25 ms at 85° and 0.28
at 30° and 10°; tiers 1 to 3 0.36 at 10°. `update` and `encode` together take 0.13 to 0.27 ms of the CPU with the camera
turning. On the GPU the pass holds the stars (12 bytes a bright star, 6 a faint one), 48 bytes a star for its image, the
tiles, the spread grid of some 25 MiB at that size, and with deep stars 12 bytes a pixel.

## Device requirements

`sternenheerRequirements({ format, outputSize, milkyWayWidth })` gives the features and limits to request a device
with. Every limit is within WebGPU's defaults; only `"bgra8unorm"` output needs a feature, "bgra8unorm-storage". A
target past 3840 by 2160 with deep stars, 11.2 megapixels at 12 bytes each, needs a larger
`maxStorageBufferBindingSize`, which the function then names and `encode` throws without. The deep stars in one view
are dispatched as blocks of 64 along one dimension, 65,535 blocks or 4.2 million stars at most; tiers 2 to 4 hold
39,724 blocks over the whole sky.

## Data

`data/README.md` says where each file comes from, `data/LICENSE.md` its terms.

- **The star tiers**, `stars-1.bin.gz` to `stars-4.bin.gz`: Tycho-2 with its supplement 1 and the Hipparcos
  catalogue, ESA's, CC BY-NC 3.0 IGO, credit "ESA", for non-commercial use only. Not shipped:
  `npx @himmelszelt/sternenheer data stars [--tier 1|2|3|all] [--out <dir>]` fetches them, printing the terms.
- **The Yale Bright Star Catalogue**, 5th revised edition (Hoffleit and Warren 1991), for who may not use ESA's data:
  its unaltered `catalog.gz` and `ReadMe`, shipped (`npx @himmelszelt/sternenheer data yale` fetches them anew),
  parsed at load, 9,082 stars. The catalog lists some large-amplitude variables near a maximum, Mira at V 3.04 and
  T CrB at its outburst of 1946, V 2.0: the loader sets 13 to Hipparcos' V, their usual brightness, and leaves out 14
  whose usual V lies past 7.96, its faintest.
- **The Milky Way**, NASA's Deep Star Maps 2020 at 2048 and 4096 texels around, `MILKY_WAY_MAPS["2k"]` and `["4k"]`,
  with `milkyway-cells.bin`, the map per cell of the sky, which holds sums of the tiers' stars, ESA's, CC BY-NC 3.0
  IGO; credit "NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC.". Not
  shipped: `npx @himmelszelt/sternenheer data milkyway [--size 8k] [--out <dir>]` fetches them with
  `milkyway-LICENSE.txt`, their terms, printing them; `--size 8k` the 8192 map. Served from elsewhere, the map is
  `loadMilkyWay(device, { from, cells })`.
- **The constellations' lines**, shipped: 743 lines by the places of their stars, from d3-celestial (Olaf Frohn, BSD
  3-Clause), whose figures follow the IAU's constellation charts by Sky & Telescope (Alan MacRobert, Roger Sinnott and
  Rick Fienberg; CC BY 4.0), "with some line modifications".

A refreshed catalog or map is a minor release. The tier files' layout is versioned in their header; the loader reads
version 1.

## References

- Abramowitz, M. and Stegun, I. A. (1964). *Handbook of Mathematical Functions*, 7.1.26, the error function.
- Ballesteros, F. J. (2012). New insights into black bodies. *EPL* 97, 34008.
- ESA (1997). *The Hipparcos and Tycho Catalogues*. ESA SP-1200.
- Høg, E. et al. (2000). The Tycho-2 catalogue of the 2.5 million brightest stars. *A&A* 355, L27.
- Hoffleit, D. and Warren, W. H. (1991). *The Bright Star Catalogue*, 5th revised edition.
- Jensen, H. W. et al. (2001). A physically-based night sky model. *SIGGRAPH 2001*.
- Kang, B. et al. (2002). Design of advanced color temperature control system for HDTV applications. *Journal of the
  Korean Physical Society* 41, 865.
- Kleijn, H. (2023). Counting stars: the number of stars down to a magnitude, Gaia EDR3 with Tycho-2.
  hnsky.org/star_count.htm.
- Masana, E. et al. (2021). A multiband map of the natural night sky brightness. *MNRAS* 501, 5443. Its zenith
  starlight of 75 nW/m²/sr is under the air, aerosol optical depth 0.2: a check here, not the calibration.
- Moffat, A. F. J. (1969). A theoretical investigation of focal stellar images in the photographic emulsion. *A&A*
  3, 455.
- Pharr, M., Jakob, W. and Humphreys, G. (2023). *Physically Based Rendering*, 4th edition: the octahedral equal-area
  square of the Milky Way's cells.
- Vos, J. J. (1984). Disability glare, a state of the art report. *CIE Journal* 3, 39.

## License

MIT for the code. The data keeps its own terms, `data/LICENSE.md`.

## Development

`pnpm test` runs the tests without a GPU, `pnpm test:gpu` with one. The look is guarded by 21 reference pictures,
`pnpm reference`, 650 MB made from ESA's data and kept on the machine that made them, never in the repository or CI:
after any change to a shader, compare them, by `pnpm test:gpu`, before anything else. `tests/surface.ts` and
`tests/surface.d.ts.txt` hold the public surface; `UPDATE_SURFACE=1` takes a deliberate change over. `tests/bench.mjs`
times the pass.
