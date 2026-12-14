# @himmelszelt/nachtgestirn

The Moon for a WebGPU sky, as it looks tonight: a compute pass draws its disc along every pixel's ray, in physical
light, shaded by Hapke's reflectance model over NASA's maps of its color and relief, lit by the Sun and by earthshine,
bent and dimmed by the air, and darkened and reddened in Earth's shadow.

*Nachtgestirn* is the German word for a luminary of the night, above all the Moon.

## Install

```sh
npm install @himmelszelt/nachtgestirn
```

ESM only, with its types. Nothing else to install: what it takes of `@himmelszelt/dunstkreis` and
`@himmelszelt/helldunkel` is bundled into `dist` at build time. The package ships the maps for a Moon as a sky shows
it, up to a disc of some 320 pixels; finer ones come by a command, see Data.

## Quick start

```js
import { createMoonPass, loadMoonMaps, moonEV100, skyCamera } from "@himmelszelt/nachtgestirn";

// A canvas a compute pass can write: rgba8unorm with STORAGE_BINDING.
const context = canvas.getContext("webgpu");
const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
context.configure({ device, format: "rgba8unorm", usage });

const maps = await loadMoonMaps(device);         // the shipped 1K maps
const pass = await createMoonPass(device, { maps });

// Each frame: the camera on the Moon, which by default stands in the north on the horizon, half lit from the east,
// two degrees of sky high, exposed for its lit half.
const size = [canvas.width, canvas.height];
const view = skyCamera({ forward: [0, 1, 0], fovY: 2, aspect: size[0] / size[1] });
const encoder = device.createCommandEncoder();
pass.update({ camera: { ...view, size, ev100: moonEV100(90, 0.5) } });
pass.encode(encoder, context.getCurrentTexture());
device.queue.submit([encoder.finish()]);
```

## What it does

- **The disc**, antialiased at its limb, as a sphere at the Moon's apparent angular diameter, so its size follows the
  month and the hour.
- **The light**: the Sun's illuminance at the Moon in lux per channel times the surface's reflectance. Hapke's 2012
  model with Sato et al.'s 2014 parameters (a two-lobed phase function, a shadow hiding surge, multiple scattering and
  the shadows of a rough surface) follows the measured Moon (ROLO, Kieffer & Stone 2005) within a fifth of a stop from
  full to 97°, and keeps the full Moon as bright at its edge as in its middle. A Moon of geometric albedo 0.158 in
  128,000 lux is some 6,400 cd/m² at the peak of its surge, and 4,100 to 4,500 as a full Moon shows, 5° to 7° from
  it, before the air, as measured. Past 132° of phase, where the model's rough surface shades a thin crescent stops
  under Allen's phase law, a gain over the phase angle holds the whole disc on that law to 160°.
- **Earthshine**, Earth's illuminance at the Moon, on its night side: by default from the Moon's phase and distance,
  `earthshineIlluminance`, some 8.5 lux for a full Earth, a little bluer than sunlight: Earth's geometric albedo in
  visible light, `EARTH_GEOMETRIC_ALBEDO`, is 0.242 (Robinson 2026), not the fact sheets' 0.434.
- **Earth's shadow**, a lunar eclipse: per point of the surface, the share of the Sun's light Earth leaves uncovered,
  its limb darker and redder (Hestroffer & Magnan 1998), which is the penumbra, plus the sunlight Earth's atmosphere
  bends into the umbra, deep red in the middle and brighter towards the rim, from a table over the shadow's radius. The shadow's edges fall where the radii you give put them,
  as `eclipse.lunar` of sternzeit computes them.
- **The air**: every ray is turned down by the air's bend before it meets the Moon, and dimmed and reddened by what
  the air lets through, from dunstkreis' air table: the disc shows lifted and squeezed near the horizon, to some four
  fifths of its height from the ground and to a quarter from orbit, its lower limb darker and redder than its upper,
  and sinks smoothly behind the horizon.
- **The relief**: the surface's slope from LOLA's heights for its shading, and its shadows, marched through the
  heights towards the Sun into a shadow map of the band around the terminator: the share of the Sun's half degree
  above the terrain's horizon, so the penumbra widens with the distance from what casts it. From a larger disc on, the
  rays near the limb are marched through the heights, so the limb shows its mountains.
- **The color**: the map scaled to normal albedo and tinted to the Moon's own color, `MOON_COLOR`, a quarter of a
  magnitude redder in B-V than the sunlight it reflects. Above the air the Moon is a tan gray of about 4,750 K.
- **For a frame or for a canvas**: the frame's layer, light times the camera's exposure with what the disc leaves of
  what lies behind it in alpha, or a finished image, tone mapped, with helldunkel's night vision if asked.

## Use

### The pass

```ts
const pass = await createMoonPass(device, {
    output: "display",            // or "scene", the frame's layer in rgba16float
    format: "rgba8unorm",         // "bgra8unorm" with the feature, "rgba16float" for HDR
    display: { toneMap: "neutral", headroom: 1, dither: true, nightVision: false },
    maps,                         // without: a disc of even albedo
    quality: "medium",            // "low" | "medium" | "high" | "ultra", see Quality and cost
});
```

Everything is optional. `update(params)` takes any part of the frame's parameters, any number of times, and holds them
for every `encode` until the next; `encode(encoder, target, { background, behind, timestampWrites })` records the pass
into your encoder, the target a texture or a view with its size; `destroy()` frees what the pass made, and `memoryBytes`
counts it. Several encodes before one submit each keep their own parameters. The pass is up to three compute passes: the
Moon, and, only when needed, the relief's shadow map, remade when the Sun or the view has moved past what it holds, and
once the roughness' noise. `update` only stores; the next `encode` makes what is due, blocking where it compiles the
noise's pipeline. `await pass.prepare()` does it ahead: compiles without blocking, also the Moon's pipeline fitted to
the frame's flags, which otherwise comes in the background, and submits the shadow map and the noise itself; it resolves
to true when it remade either. `pass.dirty` is true while there is such work left.

### The Moon tonight

The astronomy comes in as directions and angles. With [`@himmelszelt/sternzeit`](../sternzeit), `time` and `observer`
as its functions take them:

```ts
import { moonOrientation } from "@himmelszelt/nachtgestirn";
import { moon } from "@himmelszelt/sternzeit";

const direction = moon.direction(time, observer);         // true, topocentric: the pass lifts it by the air
pass.update({
    direction,
    angularDiameter: moon.topocentricAngularDiameter(time, observer),
    sunDirectionFromMoon: moon.sunDirection(time, observer),
    // The face as the observer sees it, an Earth radius off the line to Earth's center.
    orientation: moonOrientation({
        direction,
        libration: moon.topocentricLibrations(time, observer),
        positionAngleOfAxis: moon.topocentricPositionAngleOfAxis(time, observer),
        parallacticAngle: moon.parallacticAngle(time, observer),
    }),
    distanceKm: moon.topocentricDistance(time, observer),
});
```

`sunIlluminance` is `sunlight()` by default, 128,000 lux a little warmer than D65; `earthshine` is `"auto"`.
`exposureCompensation` draws the disc's own light brighter or darker by stops and leaves what lies around it alone: an
eye adapts to the Moon it looks at, helldunkel's `localAdaptation`.

### The air

```ts
import { airTable, createAirTexture } from "@himmelszelt/dunstkreis";

const table = airTable(model, observerHeightM);           // once per height, some 9 ms
const air = { texture: createAirTexture(device, table), table };
pass.update({ air });
```

The texture is the one dunstkreis' sky and sternenheer's stars read; the table on the CPU tells the pass where the
disc shows, for its box and its shadow map. Without dunstkreis, `refraction: refractionTable(direction,
angularDiameter, bend, transmittance)` does the same from any refraction formula, made anew when the Moon has moved.
Without either there is no air and no ground: the Moon shows where it truly stands.

### A frame of several passes

In scene output the pass writes the frame's layer: premultiplied light times the camera's exposure, and in alpha what
the disc leaves of what lies behind it. Without inputs it writes the disc's box alone, `pass.box`, and leaves the
rest of the target as it is, to be read as the empty layer, (0, 0, 0, 1): a small Moon costs a small dispatch. A
composing shader lays the layers as the frame orders them, `sky.rgb + sky.a * (moon.rgb + moon.a * stars.rgb)`: the
sky's light is the air's, in front of the Moon, so it is added whole; only what lies behind the Moon, the stars, is
hidden by its disc. The pass does the same itself over layers you hand it:

```ts
pass.encode(encoder, target, { background: skyLayer, behind: starsLayer });
```

A frame is finished once, by helldunkel's display pass. Its veil around the Moon takes what you already hold: the
Moon's direction as the air lifts it, its illuminance at the eye (`moonIlluminance` through the air, or dunstkreis'
lights), and the disc's own gain, 2 to the `exposureCompensation`.

### A lunar eclipse

```ts
const shadow = eclipse.lunar(jde);                        // sternzeit
pass.update({
    eclipse: {
        axis: sunDirection.map((c) => -c),
        moonCenterKm: geocentricMoonDirection.map((c) => c * distanceKm),
        umbraKm: shadow.umbraRadiusKm,
        penumbraKm: shadow.penumbraRadiusKm,
    },
});
```

The umbra's light is a table over the shadow's radius. By default it is `refractedSunlight` over dunstkreis' default
air at the Moon's mean distance; your own air or eclipse makes its own, some 15 ms:

```ts
const refracted = refractedSunlight({
    deflection: (heightKm) => 2 * (refractionAngle(model, heightKm * 1000, 0) ?? 0),
    transmittance: (heightKm) => airTransmittance(model, heightKm * 1000, 0, 2) ?? [1, 1, 1],
    umbraKm, penumbraKm, distanceKm,
});
```

`umbraLight` scales it: more after a clear stratosphere, less after a volcano. It is 0.25 by default, two stops for the
clouds along Earth's limb and the stratosphere's dust that a table of clear air leaves out, which puts real eclipses
within the magnitudes observed; 1 draws the table as it is.

### Light on the CPU

`moonEV100(phaseAngle, illuminatedFraction)` meters the lit part a stop over mid gray, the photographer's "looney 11",
EV100 14 at full Moon before the air. `moonIlluminance(phaseAngle, distanceKm)` is the Moon's light above the air, a
quarter of a lux at full Moon, for lighting a sky by it, as dunstkreis' `moonIlluminance` takes it. Both follow
`discPhaseLaw`, the law the pass draws by summed over the disc, so the sky, the clouds and the disc are lit alike;
`phaseLaw` is Allen's law, the measured Moon to hold them against. `surfacePoint` and `surfaceCircle` place craters,
maria and landing sites on the disc, for labels and picking.

### WGSL

`@himmelszelt/nachtgestirn/wgsl` holds binding-free snippets: `reflectance`, the law as one function,
`ngReflectance(mu0, mu, cosG)`; `surface`, where a point lies on the Moon and in its maps; and `hz`, the frame's camera
and lights, the same in every himmelszelt package.

## Units and conventions

- Directions are unit vectors in ENU, x east, y north, z up, and true, geometric: the pass lifts by the air. A y-up
  engine converts with `(x, z, -y)`.
- Angles in degrees, lengths in km (`Km`) or meters (`M`), light in lux per channel of linear sRGB (Rec. 709, D65),
  luminance in cd/m², exposure as EV100.
- `orientation` is nine numbers, column major, from ENU into the Moon's own frame: x towards 0° longitude, y towards
  90° east, z towards its north pole.
- Each `MoonParams` field acts in the pass alone; a part of the Moon fused into another shader, when it comes, will
  say which it honors.

## Quality and cost

`quality` sets the rays per pixel, from which disc size the relief casts shadows and is displaced, and the shadow
map's budget; each is an option too, and `shadows`, `displacement` and `softShadows` take true for always, false for
never, or the disc's size in pixels they start from. GPU milliseconds of the Moon's pass on an AMD RX 7900 XT under Dawn, scene output,
the disc's box alone:

| Disc at 2560 by 1440 | 8 px | 162 px | 651 px | 2,607 px |
|---|---|---|---|---|
| `"low"`: 1 ray, no shadows, no displacement | 0.009 | 0.010 | 0.038 | 0.30 |
| `"medium"`, the default: 4 rays along the terminator, shadows from 128 px, displaced from 1,024 | 0.017 | 0.030 | 0.12 | 0.79 |
| `"high"`: 4 rays, 8 along the terminator, shadows from 64 px, displaced from 512 | 0.021 | 0.057 | 0.60 | 1.3 |
| `"ultra"`: 16 rays, shadows and displacement always | 0.044 | 0.21 | 0.83 | 4.2 |

With the maps `moonMapsFor` picks, the Moon near first quarter. Over a `background` or `behind`, or in display output,
the pass writes every pixel, those outside the box without a ray: 0.019 ms more at 1920 by 1080, 0.027 at 2560 by
1440, 0.06 at 3840 by 2160. The shadow map is remade when the Sun or the view moved past what it holds: 0.04 ms at
160 px, 0.12 at 650, 0.39 from 1,300 on. On the CPU a frame whose parameters did not change costs 0.01 ms, one whose
camera moved 0.04 ms for a small Moon and 0.15 where the relief casts shadows.

The maps are yours to pick: `moonMapsFor(discPixels)` names the smallest set that gives the disc a texel to a pixel.
On the GPU the 512 set takes 2 MiB, 1K 8, 4K 128; `compress` holds the color map as BC1, an eighth of its share.

## Device requirements

`nachtgestirnRequirements({ format, outputSize, mapWidth, compress })` gives the features and limits to request a
device with. Every limit is within WebGPU's defaults; only `"bgra8unorm"` output needs a feature,
"bgra8unorm-storage", and `compress` uses "texture-compression-bc" where the adapter has it.

## Data

`maps/README.md` says how each file is made and encoded, `maps/LICENSE.md` whose data it is.

The maps come from NASA's [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720): the color map of December 2025, from the LROC
wide angle camera's Hapke-normalized mosaic, as WebP, and a height map from the LOLA elevation map at 64 texels per
degree, LOLA's 16-bit half meters in a lossless WebP's red and green. An optional roughness map comes from Rosenburg et
al. 2011's LOLA slope and Hurst exponent maps. All equirectangular, centered on 0° longitude, east to the right, north
up. The seen maps hold only what Earth ever sees, the far side filled with its mean, a third smaller as files; the
whole maps keep the far side, for a globe or a camera that orbits the Moon.

| | Seen | Whole |
|---|---|---|
| Color and heights | `MOON_MAPS`: `"512"` 142 KiB, `"1k"` 537 KiB shipped; `"2k"` 2.0 MiB, `"4k"` 7.4 MiB, `"8k"` 27 MiB made on request | `MOON_MAPS_WHOLE`: `"512"` 207 KiB to `"8k"` 40.5 MiB, made on request |
| Roughness | `MOON_ROUGHNESS`: `"512"` to `"4k"`, made on request | `MOON_ROUGHNESS_WHOLE`: `"512"` to `"4k"` (7.7 MiB), made on request |

```sh
npx @himmelszelt/nachtgestirn data maps --size 2k,4k          # the seen color and heights
npx @himmelszelt/nachtgestirn data maps --size 4k --whole     # the whole ones
npx @himmelszelt/nachtgestirn data roughness --size 1k
npx @himmelszelt/nachtgestirn data maps --size 8k --whole --out public/moon   # yours to host
```

They are made next to the package's own files, where the sets' URLs point, or into `--out`; maps the asset mirror
(github.com/cgcostume/himmelszelt-assets) holds built are fetched from there, checked against their SHA-256, the
others built from NASA's files (590 MB, the 8K 240 MB more, the roughness 41 MB), which needs `sharp`. The files'
names, layout and encodings are part of the package's API: a set of your own laid out the same way loads by
`loadMoonMaps(device, { color, heights })`. Refreshed data comes with a minor release.

## References

- Hapke, B. (2012). *Theory of Reflectance and Emittance Spectroscopy*, 2nd ed. Cambridge University Press.
- Sato, H. et al. (2014). Resolved Hapke parameter maps of the Moon. JGR Planets 119, 1775.
- Kieffer, H. H. & Stone, T. C. (2005). The spectral irradiance of the Moon. Astronomical Journal 129, 2887.
- Cox, A. N. (2000). *Allen's Astrophysical Quantities*, 4th ed.: the lunar phase law.
- Rosenburg, M. A. et al. (2011). Global surface slopes and roughness of the Moon from LOLA. JGR 116, E02001.
- Thejll, P. et al. (2014). The colour of the dark side of the Moon. Astronomy & Astrophysics 563, A38.
- Robinson, T. D. (2026). Inferring and interpreting the visual geometric albedo and phase function of Earth. Planetary
  Science Journal 7, 12: Earth's geometric albedo, 0.242.
- Link, F. (1969). *Eclipse Phenomena in Astronomy*. Springer: the refracted light in Earth's shadow.
- Hestroffer, D. & Magnan, C. (1998). Wavelength dependency of the Solar limb darkening. Astronomy & Astrophysics
  333, 338: the Sun's limb in the penumbra.
- Danjon, A. (1951). Les éclipses de Lune par la pénombre en 1951. L'Astronomie 65, 51: the shadow's enlargement.
- NASA's Scientific Visualization Studio, [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720) (SVS 4720).

## License

MIT for the code. The maps keep their sources' terms, `maps/LICENSE.md`.

## Development

`pnpm test` runs the tests without a GPU, `pnpm test:gpu` with one, under Dawn: the shaders, the law against the
script's copy, the drawn disc against its table, the frame's contract, and fifteen reference views, bit for bit.
`pnpm reference [--force]` makes those on your machine; they are git-ignored, their manifest is kept. `tests/api.ts`
and `tests/api.d.ts.txt` hold the public surface; `UPDATE_SURFACE=1` takes a deliberate change over. `pnpm data:phase`
makes the meter's table from the law, `pnpm data:umbra` the default umbra from dunstkreis' air, `pnpm data:maps` and
`pnpm data:roughness` the maps.
