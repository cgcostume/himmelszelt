# @himmelszelt/dunstkreis

The sky as a WebGPU compute pass: Hillaire's atmosphere on Bruneton's model, with the air's refraction, four
wavelengths, the Sun's disc and glows, moonlight, aerial perspective, and the lights a scene is lit by.

## Install

```sh
npm install @himmelszelt/dunstkreis
```

ESM only, with its types. Nothing else to install: what it takes of `@himmelszelt/helldunkel` and
`@himmelszelt/rundbild` is bundled into `dist` at build time.

## Quick start

```js
import { createSkyPass, precomputeAtmosphere, skyCamera } from "@himmelszelt/dunstkreis";

// A canvas a compute pass can write: rgba8unorm with STORAGE_BINDING. getPreferredCanvasFormat() is bgra8unorm on
// Windows and macOS, which needs the "bgra8unorm-storage" feature.
const context = canvas.getContext("webgpu");
const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
context.configure({ device, format: "rgba8unorm", usage });

const luts = await precomputeAtmosphere(device);          // once per atmosphere
const sky = await createSkyPass(device, { luts });        // once

// Each frame: where the Sun is, and the camera. Looking east, 20 degrees up, 70 degrees high.
const size = [canvas.width, canvas.height];
const view = skyCamera({ forward: [0.94, 0, 0.34], fovY: 70, aspect: size[0] / size[1] });
const encoder = device.createCommandEncoder();
sky.update({ sunDirection: [0.94, 0, 0.34], camera: { ...view, size } });
sky.encode(encoder, context.getCurrentTexture());
device.queue.submit([encoder.finish()]);
```

Every option and parameter has a default. The exposure is the camera's, EV100 14, a sunny day: at dusk give the camera
an `ev100`, some 4 at the end of civil twilight, or make the pass with `autoExposure: true`.

## What it does

Not a renderer: a render component. It never creates a device, a canvas or a context. You hand it a `GPUDevice`, and
it records compute passes into your command encoder, the sky written straight into your target as the background, no
rasterization involved. Or take the WGSL and inline it yourself. The Sun's and the Moon's directions come in as plain
vectors, from [`@himmelszelt/sternzeit`](https://github.com/cgcostume/himmelszelt/tree/main/packages/sternzeit) or
from your engine's own light: no himmelszelt package depends on another at runtime.

The sky follows Hillaire 2020 on the model osgHimmel took from Bruneton & Neyret 2008:

| table | size | computed |
|---|---|---|
| transmittance | 256x64 | once per model, `precomputeAtmosphere()` |
| multiple scattering | 128x64 | once per model, `precomputeAtmosphere()` |
| sky view | 128x256 | whenever the Sun or the observer moves, by the pass from `createSkyPass()` |

Hillaire's multiple-scattering term is infinite-order under an isotropic assumption, where Bruneton's is a fixed number
of orders; for Earth's air the two look nearly alike. Bruneton's four-dimensional inscatter table (32x128x32x8,
osgHimmel's) holds every sun position at once and gives aerial perspective between any two points; dunstkreis does
without it.

It grew out of [osgHimmel](https://github.com/cgcostume/osghimmel)'s atmosphere, whose model it keeps. The
[himmelszelt site](https://github.com/cgcostume/himmelszelt) explains every term, right where it is used.

## Use

### Output, camera and lifecycle

`createSkyPass(device, options)` resolves once its pipelines are compiled, without blocking. Every option has a
default. Given no `luts`, the pass makes its own tables from `model`, `aerosols` and `quality`, frees them with itself
and shows them as `sky.luts` for other passes to share; tables handed in stay the caller's, and `model` or `aerosols`
beside them throw.

- `output: "display"`, the default, writes a finished image: white balanced, tone mapped, sRGB encoded and dithered
  by the `display` group, helldunkel's display options (`toneMap`, "neutral" by default, after Khronos PBR Neutral,
  "agx", "filmic" or "clip"; `headroom`; `dither`, on for an 8-bit target; `whiteBalance`; `nightVision`), with the
  lens' veil, into "rgba8unorm", "bgra8unorm" or, for an HDR canvas, "rgba16float". Nothing composes over it.
- `output: "scene"` writes the frame's layer: light in cd/m² times the camera's exposure, linear and nothing else, in
  "rgba16float", with what of each pixel is sky in alpha, 0 where the ground hides what lies behind. Stars, a Moon
  and clouds compose over it, and helldunkel's display pass finishes the frame once. A value above 65504 is scaled
  down to it, color kept. "rgba32float" with the camera's `ev100` at -log2(1.2), an exposure of 1, holds cd/m².

`update(params)` takes any part of the parameters, any number of times: the true `sunDirection` and `moonDirection`,
unit ENU vectors, and the frame's `camera`, the same object every himmelszelt pass takes: `inverseViewProjection`
(rotation and projection, no translation), the target's `size`, `projectionDistance` for a fisheye, the eye's height
through `position`, `originKm` and `metersPerUnit`, and `ev100`. `skyCamera` builds the matrix from a direction and a
field of view, `cameraRay` and `projectDirection` are its rays on the CPU. It only stores them: the next `encode`, of
the sky pass or of a cube or aerial perspective pass made from it, rebuilds what they need first, into its encoder, and
only past `rebuildTolerance`, 0.01° of the Sun's or the Moon's way and a thousandth of the height by default, 0 for
exact. `await sky.prepare()` does it ahead, submitted on its own, and resolves to whether it rebuilt a table or the
volume another output reads; `sky.dirty` is true while there is such work left. A pass made with `camera: GPUBuffer`
reads a camera shared by a frame's passes, `cameraData(camera)` in 128 bytes, and never writes it.

`encode(encoder, target, { timestampWrites })` writes no buffer but after an `update`, so several encodes before one
submit hold; its timestamps span the rebuild it records first, where it records one.
`destroy()` is idempotent, any later call throws, and it takes the cube and aerial perspective passes made from the
sky pass with it. Errors read `dunstkreis: <what was given>; <what is allowed>`. `memoryBytes`, on every pass and on
the tables, is the GPU memory it owns, 0 once destroyed: 418 KiB for a sky pass on shared tables, 192 KiB more for
tables of its own, 896 KiB more with `moonlight` and the default aerial perspective volume.

### Exposure and the lights

A single sky pass exposes by the camera's `ev100`. `autoExposure: true` is the fallback for a sky drawn alone, in
display output: the pass meters itself on the GPU and exposes by the whole sky's mean, which holds still as the camera
turns, less `exposureCompensation`, held
within `autoExposureRange`, [4, 20] by default, whose floor keeps the night dark. A ramp over the day, darker towards
the night, is a function of the Sun's altitude an application sets as `exposureCompensation`.

`sky.lights` is a GPU buffer of 80 bytes laid out as `HzLights` in `wgsl.hz`, written on the GPU by `encode` or
`prepare()` and valid in the same frame after it, for an engine to bind as a uniform or read-only storage;
`readLights()` reads it back, a frame late, as `lightsFromData` unpacks it:

| | |
|---|---|
| `sunIlluminance`, `moonIlluminance` | lux per channel at the observer, through the air; 0 once the planet hides the body |
| `sunDirection`, `moonDirection` | where each shows, lifted by the air |
| `skyIrradiance` | lux on a surface facing up, the sky alone, with `groundLight`; 0 above the atmosphere |
| `meteredLuminance` | cd/m², the geometric mean of the whole sky the Sun lights |
| `meteredEV100` | the view's reading, raw: the sky under a center weight, the Moon's beside the Sun's, and the veil both lay in the eye |
| `exposure` | the camera's, or with `autoExposure` what the pass resolved |
| `environmentScale` | what a cube map made with `scaled` holds cd/m² multiplied by |

The whole sky is read in 4096 directions spread evenly above the horizon and as many, apart, below it; no direction
counts more than 10 stops below the brightest of its half. Above the atmosphere the meter raymarches its directions
and so reads the lit planet. Compensation, limits, low light and adaptation over time are an exposure policy's,
helldunkel's `createExposurePass`, which writes the camera's exposure on the GPU.

### The air and its haze

`DEFAULT_ATMOSPHERE_MODEL` is Earth's air on a clear day over land: Bruneton's molecules and ozone, and aerosols of an
optical depth of 0.05 at 550 nm with an Ångström exponent of 1.3 in a layer of 1.2 km, a visual range of 71 km on the
ground. The haze changes far more from place to place and day to day than the air does, so `aerosolLayer(wavelengths,
aerosols)` makes the model's `mie` block from what a measurement gives: the column's optical depth at 550 nm, the
Ångström exponent, and optionally the scale height, the single scattering albedo and the Cornette-Shanks `g`, each left
out the default's. `AEROSOL_TYPES` holds five named airs from the cleanest to the dirtiest: `polar`, polar air in
summer, 0.03 (Tomasi et al. 2007); `clear`, the default; and OPAC's `continentalAverage` 0.151, `continentalPolluted`
0.327 and `urban` 0.643, with OPAC's exponents, albedos and asymmetries (Hess, Koepke and Schult 1998).
`visualRangeKm(model, observerHeightM)` reads a model back as Koschmieder's visual range, 3.912 over the extinction at
550 nm. A new model means new tables:

```js
import { AEROSOL_TYPES, aerosolLayer, DEFAULT_ATMOSPHERE_MODEL, precomputeAtmosphere, visualRangeKm } from "@himmelszelt/dunstkreis";

const { wavelengths } = DEFAULT_ATMOSPHERE_MODEL;
const model = { ...DEFAULT_ATMOSPHERE_MODEL, mie: aerosolLayer(wavelengths, AEROSOL_TYPES.urban) };
visualRangeKm(model);                                     // 10.6 km
const luts = await precomputeAtmosphere(device, { model });
```

Where only the haze differs, the tables take it themselves, by a type's name or by its values, as a config file
holds them; what the values leave out is `AEROSOL_TYPES.clear`'s:

```js
await precomputeAtmosphere(device, { aerosols: "urban" });
await precomputeAtmosphere(device, { aerosols: { opticalDepth: 0.2 } });
```

A sky pass without tables takes the same, so one plain part of a config makes it: `createSkyPass(device, { aerosols:
"urban" })`.

The nearly clean air the package had by default before, after Hillaire's coefficients, is `aerosolLayer(wavelengths,
{ opticalDepth: 0.004, angstromExponent: 0 })`, a visual range of 232 km.

### Observer altitude and refraction

The observer can be anywhere from 1 m above the ground, eye level give or take, up to the International Space Station's
408 km: every pass and function holds a height within that itself, `MIN_OBSERVER_HEIGHT_M` and
`MAX_OBSERVER_HEIGHT_M`. Inside the atmosphere the sky pass looks the sky up in the sky-view table; above it,
where that table does not reach, it raymarches every pixel from where its ray enters the atmosphere, and the planet
shows, lit by the Sun.

Atmospheric refraction is part of the model: the air's refractive index follows its density, `refractivity` times
the Rayleigh layer's, and every ray bends towards the denser air below it, the view rays as well as the sunlight
reaching each point. No fit is involved, so one model covers the observer on the ground, high up looking down and in
space looking through the limb. Bouguer's invariant (n r sin z stays constant along a ray) decides where the ground
starts, which also lifts the visible horizon by terrestrial refraction; the bending itself is traced, in the same steps
that integrate the scattering. The sky-view table is indexed by the apparent direction and stores how far each ray
bent, the transmittance table by the true direction light arrives from, so the sky pass looks both up and bends
nothing. Bodies stay visible while geometrically below the horizon, and the Sun flattens there, without either being
special-cased. Near the ground the result lands within a few percent of Bennett's fit (Meeus 16.3), some 10% above it
at the horizon, where the model's single scale height makes the lowest air denser than the real one.

Set `refractivity: 0` to turn it off, which means recomputing the tables and making the passes anew; they then compile
the straight march (`DK_REFRACTION` off), which skips the bending's two exponentials per step and aims each step once. `airRefractivity(temperatureC, pressureHPa)`
gives the value for other air, and `apparentDirection(model, observerHeightM, direction)` traces where a body shows on the CPU, `refractionAngle` how far
a ray seen at an apparent altitude bends, `apparentHorizon` how high the horizon shows, which whoever draws over the sky ends its rays at too, and `airTransmittance` what the air lets through along it, per channel, the
CPU twin of the transmittance table, for the Moon's disc or a planet; with `passes` 2, sunlight grazing the ground in and
out again, as into Earth's shadow, its spectrum dimmed twice before it becomes a color. Feed the true sun direction: an already
refracted one would be lifted twice.

### The Sun in the picture

The Sun is drawn per pixel over the sky, never stored in a table, and in parts a renderer can take or leave:

- The disc, `sunDisc`, dimmed and reddened by the air in front of it, supersampled where its rim or the horizon crosses
  a pixel. `sunDiscCeiling` stops its brightest channel at a multiple of display white, the stored value 1, for
  scene output a later pass tone maps: without it every pixel of the rim lies far above white there and the rim comes
  out hard. 2 by default in an rgba16float scene layer, 0, none, in display output, which curves sky and disc apart.
  `moonAngularDiameter` hides it behind the Moon's disc at `moonDirection`, a solar eclipse; 0 by default, no Moon.
  `limbDarkening`, on by default, darkens and reddens it towards its limb by Hestroffer and Magnan's power law (1998),
  mu^alpha with alpha = -0.023 + 0.292 / wavelength in micrometers, at 610, 550 and 465 nm, over its mean across the
  disc: the limb shows a third of the center's light, and the disc's light stays what it was. It shows once the exposure
  is short enough for the disc not to burn out, some EV100 32.
- The corona and the chromosphere, `solarCorona`, the Sun's own light beyond its limb, on by default with the disc:
  Baumbach's fit to the corona (1937), 0.0532 / r^2.5 + 1.425 / r^7 + 2.565 / r^17 millionths of the disc's center, r
  in solar radii, out to 40 of them, and under it the chromosphere, a thin pink shell. Five millionths of the
  disc at the limb, some 9,000 cd/m²: lost in the sky by day and, above the air, in a lens's veil, some forty times
  brighter there, as in any camera. It shows from above the air with `veil: 0`, close in or at a long exposure. Behind
  the air, the ground and the Moon as the disc is, and in a total eclipse it shows, from above the air and under it:
  the veil, the sky and the aureole all dim with the covered Sun. In the image only, not in a cube map.
- A solar eclipse, with `moonDirection` and `moonAngularDiameter`, wherever the Moon stands within 1.6° of the Sun. The
  Sun's light at the observer, the lights' `sunIlluminance`, falls by the share of the disc the Moon covers, `discUncovered` on
  the CPU, and the sky's by what each point of the air sees of the Sun, the Moon's distance taken from its diameter:
  the sky-view table, the aureole, the aerial perspective and the lit ground are all marched through the Moon's
  shadow, the aureole per pixel while the Moon stands within a tenth of a degree of the Sun's disc or on it. Under it the Sun's own light is gone, and what lights the sky is light scattered more than once, in from the
  sunlit air around: three quarters of it from close by, the rest from 60, 150 and 300 km out, a rough kernel. With the
  Sun 60° up the zenith comes out at about a three-thousandth of the day's, some 0.6 cd/m², under a glow all round the
  horizon. The disc is drawn behind the Moon's limb by the share of each pixel it leaves, so a sliver thinner than a
  pixel keeps its light. Within 20 arcseconds of a total or annular eclipse's inner contacts, most of a minute
  either side, the limb is an uneven one, four waves of 2.5 km at most standing in for the Moon's true profile, and the
  Sun shows through its valleys as Baily's beads; at no other time is anything computed for them. The veil then sits
  on the last of the Sun rather than on its center. Not modeled: off the shadow's center line the two sides of the
  Sun's meridian differ, and the table holds their mean; the Sun's limb darkening in the covered share; the Moon's own
  limb profile.
- The aureole, `aureole`, the air's glow of about a degree around it: aerosols scatter sunlight far more sharply forward
  than the tables' one Cornette-Shanks lobe says, so a share of their scattering, `DEFAULT_AUREOLE`'s 5 % at g 0.98,
  goes into a narrow Henyey-Greenstein lobe the tables leave out and the sky pass adds per pixel where the lobe is above
  a five-thousandth of its peak, within 20° of the Sun at g 0.98, less for a sharper lobe, never more: the lobe exact
  per pixel, centered on where the Sun shows, times the aerosols' sunlit scattering along the same bent path as the
  sky, dimmed by the air in front. That column is smooth, so it comes from a table of its own in the sky-view
  table's layout, 32 by 512 half floats, 128 KiB, built with it in some 0.04 ms; marched per pixel instead, it was
  two thirds of the sky pass and seven times its cost in a 10° view. Against that march, the tests' reference, the
  table stays within one 8-bit step and 1 % of any pixel's light, the Sun from 90° to 6° down, fields from 120° to
  2°, heights to 408 km and a city's haze, OPAC's urban. In a solar eclipse, which the table leaves out, the pass
  marches again. The Moon's aureole has a table too, and the cube map reads them. `false` for Bruneton's one lobe
  alone.
- The veil, `veil`, the glow an eye or a lens lays around the Sun: CIE's equation (CIE 146:2002) from the Sun's
  illuminance at the observer, which the light meter writes. Its strength is `LENS_VEIL` by default, a two-hundredth,
  for a camera's lens: it burns out about a degree around the disc at a day's exposure, a good quarter more with every
  stop the exposure opens, and keeps the disc from standing as a bare white circle on black above the haze. 1 is the
  eye's own, which washes out some 10° around the Sun by day, 0 none. A lens or an eye veils only of what it looks at:
  the veil fades as the Sun leaves the frame and is gone 40 % of the image's half extent beyond its edge. With
  `moonlight` around the Moon as well, from its illuminance at the observer: a faint glow around a full Moon high at
  night, next to none around a crescent or a low Moon, lost in the sky by day. From `@himmelszelt/helldunkel`'s
  `glare.wgsl`, bundled.

God rays need something that casts a shadow, which the sky alone has not. The rest add up without counting each other
twice: the aureole is light in the air, the corona the Sun's own, the veil what the eye or the lens spreads of all that
reaches it. The veil knows of nothing in front of the Sun but the planet and the Moon, so it belongs to the frame's
finish: display output draws it, scene output leaves it to whoever composes clouds or terrain over the sky and adds
helldunkel's `hdVeil` with the light that gets through, unless `veil` is given there outright. `wgsl.sun` holds
the disc, `dkSunLimbDarkening`, `dkSunCorona` and `dkSunChromosphere` binding-free, `wgsl.raymarch` the aureole's
march, `dkRaymarchAerosol`, and `wgsl.common` its lobe, for a renderer's own sky.

### Moonlight

`createSkyPass(device, { ..., moonlight: true })` lights the sky by the Moon too: `update({ moonDirection,
moonIlluminance })` takes the Moon's true direction and its illuminance above the air in lux, some 0.3 at full Moon, as
`@himmelszelt/nachtgestirn`'s `moonIlluminance` gives it. A second sky-view table, the same march from the Moon's
direction at its share of the Sun's light, is rebuilt when the Moon moves and read beside the Sun's, and the aureole
glows around the Moon as well, centered on where it shows, and so does the eye's `veil`. The sky by full moon comes
out blue at around EV100 −3, as a camera sees it. The disc itself is not drawn: that is nachtgestirn's. The light
meter writes the Moon's light at the observer, the lights' `moonIlluminance`, for lighting a scene by it, and reads
the moonlit sky into the view's `meteredEV100`; the whole sky's `meteredLuminance` and the ground's light from the sky
stay the Sun's, and the aerial perspective volume takes the Moon's light too. A
camera sees the moonlit sky as the day's, only dimmer; the eye does not, its rods join the cones and its colors fade.
`display: { nightVision: true }` draws it so, by helldunkel's `hdNightVision`, bundled: Wanat and Mantiuk's model by
default, the sky nearly gray, or "kirk-obrien", "jensen" for a bluer night.

### The ground, its grid and the sky grid

Below the horizon the sky-view table shows the ground, in its albedo `groundAlbedo` (linear RGB, 0.15 by default, land
without snow, where Bruneton and Hillaire used 0.1), lit by the Sun and by the sky: after the table's upper half is
built, the sky's irradiance on the ground is integrated over it texel by texel, each texel's luminance times the
cosine-weighted solid angle it covers, and the lower half is built with it. `groundLight: false` on `createSkyPass`
leaves the Sun alone, for a rebuild of 0.12 ms instead of 0.16 on a desktop GPU. The sky is read from the observer's
altitude, which is close enough near the ground and too dark high up; above the atmosphere `skyIrradiance` is 0.

For a view one flies through, `await createGroundGridPass(device, { format })` draws a grid on that ground, for
orientation, speed and height: thin lines every 10 km, 1 km, 100 m and on down to 1 mm, each level fading in once its
cells are a few pixels across, and at most three at once, the coarsest fading out as a finer one comes in. `update({ camera, planetRadiusKm, flown })` takes the sky pass' camera and how far the
observer has flown, `encode(encoder, source, target)` brightens the sky pass' picture along the lines, and
`textureLike(target)` lends a texture for the sky to be drawn into first. How far the observer has flown is worked out
per level in doubles (`groundGridOffsets`), so a millimeter still shows 100 km out. A renderer with terrain of its own
calls `dkGroundGrid` from `wgsl.groundgrid` in its shader instead.

Its twin over the sky is the sky grid, `skyGrid: true` on `createSkyPass`: altitude lines every 10°, the eight compass
directions, finer lines of both every 5°, 1° and 0.1° as the view zooms in, and a symbol where the Sun truly is,
unbent by the air, in `skyGridInk`. `wgsl.skygrid` holds it binding-free, `dkSkyGrid`, for a view of your own.

### Lighting a scene

The Sun and the sky light a scene apart, the usual split for image-based lighting:

- The Sun as a directional light, from where it shows, with the lights' `sunDirection` and `sunIlluminance`: the
  sunlight that reaches the observer through the air, per channel in lux, measured by the light meter on the GPU.
  `lightThroughAir(model, observerHeightM, sunDirection)` gives the same on the CPU, and `apparentDirection` the
  direction, for the same frame without a round trip.
- The sky's irradiance on the ground with `skyIrradiance`, without the Sun, from the table with `groundLight`.
- The Moon the same way with `moonlight`: its light through the air, in sunlight's color, some 0.3 lux at full Moon
  high up. The cube map holds the moonlit sky too.
- The sky as a cube map, from a cube pass made once, `await sky.createCubePass()`, then `encode(encoder, cube)`
  whenever `prepare()` resolved to true: the six faces of a square texture with six layers, in cd/m², linear, indexed by
  ENU directions, so a y-up engine samples it with (x, -z, y). Without the Sun's disc by default: some 10^9 cd/m² in a
  few texels would outshine the whole sky in every filtered lookup. With `sunDisc: true`, for a background, it needs
  rgba32float, being far beyond what rgba16float holds. `samples` per texel, spread by the R2 sequence, smooth the
  edges a texel straddles, the horizon's and the Sun's disc's. Mip levels, each the mean of four texels above by
  rundbild's mip pass, need `TEXTURE_BINDING` usage too. In deep twilight cd/m² fall below what rgba16float holds
  finely; with `scaled: true` the cube map holds them times `sky.environmentScale`, a power of two that follows the
  Sun: divide by it, as read when encoding, for cd/m², and the irradiance from it too.

What to do with that cube map is [`@himmelszelt/rundbild`](https://github.com/cgcostume/himmelszelt/tree/main/packages/rundbild)'s:
it takes any cube map as a plain texture, for the sky's diffuse light as nine spherical harmonics coefficients and an
irradiance cube map (`createIrradiancePass`), its specular light as a cube map prefiltered for GGX
(`createSpecularPass`), and to lay it out as a panorama (`createPanoramaPass`).

### Aerial perspective

Distant mountains fade into the sky and take its color: the air between the camera and a point adds its own light and
lets only part of the point's through. `createSkyPass(device, { ..., aerialPerspective: true })` builds Hillaire's
aerial perspective volume for that, whenever the camera, the Sun, the Moon or the observer moved since it was last
resolved: froxels over the camera's frustum, 32x32 across the screen in 32 slices out to 32 km, or
`{ width, height, depth, maxDistanceKm }`. Slice k lies `maxDistanceKm * ((k + 0.5) / depth)²` away, thin near the
camera. One invocation per column of froxels marches its ray once through all slices, some 130 steps, rather than each
froxel its own, in 0.17 ms on a desktop GPU. A column whose ray meets the ground marches on past it, along the ground:
nothing on that ray lies beyond, but a far point just over the horizon is read between that row and the one above, and
a row stopped at the ground would make it jump as the rows slide over the horizon with the camera.

The volume is made for a shader that knows nothing else of dunstkreis. `sky.aerialPerspective` holds two 3D
rgba16float textures in linear sRGB, and they describe themselves: `luminance` is the light the air adds, rgb times
2^alpha in cd/m², a shared exponent that follows the Sun and the Moon, so half floats hold noon and a moonlit night
alike; `transmittance` is what the air lets through per channel, with the reach in km in alpha. A renderer binds the
two with a linear, clamping sampler (`luts.sampler` is one) and pastes `wgsl.aerial` in front of its shader, which
needs no other snippet, no uniform and no scale handed along. In a fragment shader as in a compute shader:

```wgsl
// uv on the screen from the top left, the point's distance from the camera in km, its lit color in cd/m².
let air = dkAerialPerspective(airLuminance, airTransmittance, airSampler, uv, distanceKm);
let seen = color * air.transmittance + air.luminance;
```

A renderer that would rather not touch its shaders lays the air over its finished frame, by the depth buffer:

```ts
const air = await sky.createAerialPerspectivePass();
// Each frame, after the scene is drawn over the sky: color and depth in, the frame seen through the air out.
air.encode(encoder, target, { color, depth });
```

It finds each pixel's distance by the camera the sky pass has, any perspective, and adds the air's light times the
camera's exposure: `color * transmittance + light * exposure`, on pre-exposed scene-linear color as the sky pass'
scene output holds it, with no white balance, which is the finish's. The camera's `clearDepth` is the depth where
nothing was drawn, 1 by default and 0 for a reversed depth buffer: those pixels keep the sky as it is. Its
`metersPerUnit` is 1 by default, a scene in meters. Color and depth are not multisampled. Some 0.04 ms for a full HD
frame.

What to know when shading by it:

- The camera. The froxels follow the camera's `inverseViewProjection` given to `update()`, the matrix alone, not the
  fisheye of `projectionDistance`, and `uv` is that view's. Screen froxels and this lookup are frozen for 1.x. The lookup takes no direction, so a y-up scene in meters is as good
  as any: only that matrix has to end in ENU. A second view, a reflection or a shadow map, needs a sky pass of its
  own, or `dkRaymarchAerialPerspective` from `wgsl.raymarch`, which marches one segment from any altitude and takes
  the tables and the `DkAtmosphere` uniform.
- Units. Distances are km. The light is cd/m²: a renderer that shades in other units multiplies `air.luminance` by its
  exposure, as the pass does with the sky pass' own.
- The reach. Beyond `maxDistanceKm` a point takes the last slice's air, too little: make the volume reach as far as
  the geometry does, the far plane or the horizon, √(2 · 6360 km · height) from the camera plus the same for the
  highest thing in sight. It costs no more: the steps per slice stay, and since the slices spread by the square of
  their number, the first is 8 m in at 32 km and 100 m at 400 km. Short of the first slice the air fades to nothing.
- The sky behind. Pixels without geometry keep the sky pass' own, which holds all of the air along its ray; a point
  where the ray's air ends, far beyond the horizon, comes out as that sky, without the Sun's disc and its aureole,
  which the froxels are too coarse for.
- Shadows. The volume takes the air along a ray as lit, but for the planet's own shadow. The air's light between two
  distances is the difference of two lookups, so a stretch known to lie in shadow, under a cloud deck or in a valley,
  gives a share of it back. `@himmelszelt/gewoelk` shades the air under its clouds that way, and takes the volume as
  it is for the air in front of them.
- The Moon. With `moonlight` the volume holds the Moon's light in the air as well, the same march from its direction
  at its share of the Sun's light, so a night scene fades into the moonlit sky.

### Light from beyond the air

A star, the Moon, a planet, a satellite, the Sun's disc: whatever lies outside the atmosphere reaches the eye through
it, and the air does the same to all of them. It bends the light, dims and reddens it, bends blue more than red, and
stirs it with its turbulence. dunstkreis draws none of these bodies; it has the air for them, as one kit: a table,
lookups for it in TypeScript and in WGSL, a seeing model, and a pass.

**The air table.** The atmosphere is the same all round, so for one observer height everything depends on a ray's
apparent altitude alone. `airTable(model, observerHeightM)` traces 256 rays through the model's air, from the horizon
the air shows up to the zenith, or from above the atmosphere up to the ray that touches its top, crowded towards the
horizon by the fourth power, and holds for each what `airAt(table, altitude)` reads back:

| | |
|---|---|
| `bend` | how far the air turned the ray down, in degrees |
| `transmittance` | what it lets through of sunlight, per channel of linear sRGB |
| `airmass` | the air crossed, in columns of it straight up from sea level |
| `dilution` | how much the air squeezes the sky there, 1 / (1 - d bend / d altitude): a point's light is multiplied by it |
| `seeing` | the turbulence along the ray for an image's motion: its amount, distance and wind |
| `scintillation` | the same for a point's flicker, each part weighed by its distance to the power 5/6 |

Row 3 of the table's five holds the inverse of the bend, the lift over the true altitude: `liftedDirection(table, direction)` is
where a body shows, `unbentDirection(table, view)` where a ray came from, and the two agree to a hundredth of an
arcsecond. No iteration: from orbit the bend falls nine degrees per degree at the limb, and iterating on it diverges.
Below the true horizon a body sinks on behind the ground at the horizon's rate, and `airShows` or a `null` from
`airAt` says the ground hides it. Between its entries the table reads the traced bend to half an arcsecond and the
transmittance to 0.4% at any height from the ground to 408 km, which a test pins.

The table is traced on the CPU on purpose: 9 ms in JavaScript, only when the observer's height or the model changes,
in double precision, and the CPU needs it anyway, to aim a camera at the Moon or to meter, without a round trip.
`createAirTexture(device, table)` makes the texture the shaders read, 256 by 5 texels of rgba32float (20 KiB), and
`writeAirTexture` refills it. Its layout is documented at the top of `src/air.ts` and `src/wgsl/air.wgsl`, and
`airTableFrom` fills it from any function of the altitude, for an air that is not dunstkreis' own.

**The lookups in WGSL.** `wgsl.air` reads the table with `textureLoad`, so it needs no sampler and no device feature,
and takes the texture as an argument: bind it wherever you like, as an unfilterable float texture.

```wgsl
${wgsl.air}
${wgsl.seeing}
@group(0) @binding(4) var airTable: texture_2d<f32>;
@group(0) @binding(5) var<uniform> seeing: DkSeeing;      // seeingUniformData(), 32 bytes

// A star: lifted, dimmed, diluted, twinkling. Nothing if the ground hides it.
let shown = dkAirLifted(airTable, trueDirection);
let air = dkAirTowards(airTable, shown);
let light = select(vec3f(0.0), illuminance * air.transmittance * air.dilution
    * dkScintillation(seeing, air, starIndex, time), air.shows);

// A pixel's ray into a star map or onto the Moon: where it came from.
let beyond = dkAirUnbent(airTable, viewRay);
```

`dkAirLight` and `dkAirLift` take altitudes in radians instead of directions, `dkAirAt` gives the whole `DkAir` for
one, and `DK_AIR_DISPERSION` holds how much more or less than green the air bends red and blue, by Edlén's formula.
The functions need nothing of the atmosphere model, so a package that draws such a body can bundle `air`, `seeing`
and `shimmer` alone, at build time, and take the texture as a plain input.

**Seeing.** One model of the turbulence for an image's motion and for a point's flicker: the Hufnagel-Valley 5/7
profile of Cn² over the height, carried by Bufton's wind, summed along each of the table's bent rays and scaled by
Fried's parameter. `Seeing` is `{ r0, wind, speed, aperture, exposure }`: `r0` in meters at 550 nm straight up from
sea level, 0.1 by default; the wind up high in m/s, 21; the observer's own speed across the line of sight, 0, 7700
in orbit; the lens' width, 0.007, the eye's pupil; the exposure in seconds, 0.1, the eye's.
`scintillation(seeing, air.scintillation)` a star's variance and how long its flicker stays alike, with the aperture
and the exposure averaged over; `scintillationIndex` the standard deviation of the logarithm of its light. On the GPU
`dkScintillation(seeing, air, seed, time)` in `wgsl.seeing` is the star's factor for the moment, lognormal, per
channel: the air's dispersion parts the colors' paths, and low stars flicker in colors. Because the turbulence is
summed along the traced ray, it holds looking down from a plane, where an airmass of 1 / sin has no answer, and from
orbit, where the turbulence lies 2,300 km away on the limb.

**The shimmer pass.** `createShimmerPass(device, { format })` makes a compute pass over any layer of the frame, light
linear and premultiplied, and in alpha what it lets through of what lies behind, 1 where it holds nothing: the Moon,
a planet's disc, a satellite, the Sun. It writes the layer as a camera takes it in one
short exposure, moved about by eight octaves of Kolmogorov's waves, blurred by those the pixels cannot follow, its
colors spread by the dispersion, and nothing of it below the horizon. The turbulence's amount and the bend are read
from the table per pixel, so a disc half inside the limb from orbit trembles only there.

```js
const table = airTable(model, observerHeightM);          // when the height changes
const airTexture = createAirTexture(device, table);
const shimmer = await createShimmerPass(device);          // once

const shown = liftedDirection(table, moonDirection);
shimmer.update({ direction: shown, seeing: { r0: 0.1, aperture: 0.1 }, timeS, camera });
shimmer.encode(encoder, moonLayer, shimmered, { air: airTexture });
```

`shimmerShows(seeing, air, pixel)` tells whether any of it would move the image by a tenth of a pixel, to leave the
pass out otherwise, and `shimmerReach` how far around the body it has to work, for `reach`. A pass of your own that
would rather shimmer its layer and finish the pixel in one go calls `dkShimmerLayer` from `wgsl.shimmer` instead, with
its own layer, sampler and camera.

### Composing the shaders

The shaders are authored as real `.wgsl` files under `src/wgsl/`, and the binding-free ones are exported as strings from
`@himmelszelt/dunstkreis/wgsl`, so they can be pasted into a shader of yours instead of going through this package's
passes: `atmosphere`, `common`, `lut`, `sampling`, `raymarch` and all five joined as `scattering`, `aerial`, `air`,
`seeing`, `shimmer`, `sun`, `skygrid`, `groundgrid` and `hz`, the frame's camera and lights, the same snippet in every
himmelszelt package. Only the functions, structs and overrides a snippet's own header names as public are API; the
rest may change with any release. helldunkel's `glare`, `tonemap`, `vision`, `whitebalance` and rundbild's `cube`,
which the passes inline, come from their owners' `./wgsl` alone. The passes' own shaders, bindings and overrides stay
inside the package:

```js
import { atmosphereUniformData, shaderConstants, DEFAULT_ATMOSPHERE_MODEL } from "@himmelszelt/dunstkreis";
import * as wgsl from "@himmelszelt/dunstkreis/wgsl";

const module = device.createShaderModule({ code: `
${wgsl.scattering}                                        // DkAtmosphere + the functions that take it
@group(2) @binding(0) var<uniform> sky: DkAtmosphere;     // your binding, your indices

@fragment fn fs(@location(0) ray: vec3f) -> @location(0) vec4f {
    let mu = dot(normalize(ray), up);
    let horizon = dkHorizonMu(sky, h);   // altitude in km, not the radius
    ...
}` });

device.queue.writeBuffer(buffer, 0, atmosphereUniformData(DEFAULT_ATMOSPHERE_MODEL)); // 192 bytes
// A pipeline on that module: the overrides of `common`, as a sky pass with the same aureole sets them.
const constants = shaderConstants(DEFAULT_ATMOSPHERE_MODEL);
```

Three properties make this composable:

**No bindings are declared.** `common.wgsl`'s functions take the `DkAtmosphere` struct by value as their
first argument rather than reading a `var<uniform>`, so nothing here can collide with your group or binding
indices, and you decide where the data lives.

**Parameters are a uniform block, not string substitution.** `atmosphereUniformData()` packs a model into the
192-byte layout `atmosphere.wgsl` declares. A test parses that struct, walks it applying WGSL's uniform layout
rules, and checks the packer writes the right value at every offset, since nothing in the toolchain would
otherwise catch the two drifting apart.

**Quality is specialized with `override`s, not uniforms.** The passes' sample counts and switches are
pipeline-overridable constants of their own shaders, so integration loop bounds stay compile-time constants and a
disabled feature leaves no code behind rather than branching per pixel. `common.wgsl` declares three public ones,
`DK_REFRACTION`, `DK_AUREOLE_SHARE` and `DK_AUREOLE_G`, whose defaults are the TypeScript ones and which
`shaderConstants(model, { aureole })` sets. The uniforms keep only what changes per frame.

Every identifier is prefixed `dk`/`DK_` so several `@himmelszelt/*` fragments can share one shader module.
Rolldown inlines the `.wgsl` files at build time, so `dist` reads nothing from disk and stays browser-safe.

### The rest of the root entry

Values not named above, each documented in its JSDoc:

- The model: `DEFAULT_WAVELENGTHS`, the four wavelengths in nm, 630, 580, 510 and 440; `spectrumToRgb(model)`, the
  matrix from them to linear sRGB; `atmosphereTopRadiusKm(model)`; `DEFAULT_TEXTURE_CONFIG`, `TEXTURE_CONFIGS.medium`;
  `ATMOSPHERE_UNIFORM_SIZE`, 192.
- The frame: `CAMERA_SIZE` 128 and `LIGHTS_SIZE` 80 bytes, `CAMERA_OFFSETS` and `LIGHTS_OFFSETS` of their fields, and
  `lightsData(lights)`, the packer `lightsFromData` reverses.
- The air: `AIR_TABLE_WIDTH` 256, `AIR_TABLE_ROWS` 5 and `AIR_TABLE_FORMAT` "rgba32float" of its texture;
  `AIR_CHANNEL_DISPERSION`, red's, green's and blue's bend as shares of green's; `airLift(table, trueAltitude)`, the
  lift in degrees; `turbulenceThrough(airmass)`, the turbulence of a flat Earth's path where no traced one is known;
  `SEEING_UNIFORM_SIZE`, 32; `shimmerExtent(seeing, air)`, how far the shimmer moves anything, in degrees.
- `GROUND_GRID_STRENGTH`, 0.3, how much a grid line brightens the ground; `readTexture(device, texture)`, one layer
  of an rgba16float or rgba32float texture back as floats, `TexturePixels`.

Types: of the passes, `SkyPass`, `SkyPassOptions`, `SkyParams`, `SkyEncodeOptions`, `SkyPassDebug`, `SkyCubePass`,
`SkyCubePassOptions`, `AerialPerspectivePass`, `AerialPerspectivePassOptions`, `AerialPerspectiveEncodeOptions`,
`AerialPerspectiveScene`, `AerialPerspectiveVolume`, `AerialPerspectiveVolumeOptions`, `ShimmerPass`,
`ShimmerPassOptions`, `ShimmerParams`, `ShimmerEncodeOptions`, `ShimmerParts`, `GroundGridPass`,
`GroundGridPassOptions`, `GroundGridParams`, `GroundGridEncodeOptions`, `GroundGridFlown`; of the tables and the model,
`AtmosphereLUTs`, `PrecomputeOptions`, `PrecomputedTextureConfig`, `QualityLevel`, `AtmosphereModel`,
`PlanetGeometry`, `ExponentialLayer`, `TentLayer`, `Spectral`, `Aureole`, `AerosolType`, `RequirementOptions`,
`DeviceRequirements`; of the air, `AirTable`, `Turbulence`, `PathTurbulence`; the frame's `Camera`, `Lights`,
`SkyView`, `Vec3`, `Rgb`; and helldunkel's `DisplayFormat`, `DisplayOptions`, `ToneCurve`, `WhiteBalance`, which the
display options take.

## Units and conventions

- Directions are unit vectors in ENU at the eye, x east, y north, z up, and true, geometric: the pass bends them by
  the air. A y-up engine converts with (x, z, -y).
- Angles are degrees in TypeScript and radians in WGSL; lengths carry their unit, `Km` or `M`; the observer's height
  is held within 1 m and 408 km by every function that takes one.
- Light is linear sRGB against D65: luminance in cd/m², illuminance and irradiance in lux per channel. The one
  exception is the parameter `moonIlluminance`, one number in lux above the air: the moonlit sky is marched at the
  model's four wavelengths as a share of the Sun's light, which a color could not be put into.
- `solarSpectrum` is the Sun's spectrum, `solarIlluminance` its illuminance above the atmosphere, 128 000 lx by
  default: the solar constant of 1361 W/m² (Kopp & Lean 2011) times sunlight's luminous efficacy of about 94 lm/W.
  `atmosphereUniformData` packs the spectrum scaled to it (`luminanceScale(model)`), so the tables hold cd/m².
- Exposure is in EV100, the convention of cameras, Frostbite and Unreal (Lagarde & de Rousiers 2014): what a stored
  value is multiplied by is 1 / (1.2 · 2^EV100). About 15 for a sunny day, 0 in twilight, -6 by moonlight.
- The frozen layouts are `HzCamera` and `HzLights` of `wgsl.hz`, `DkAtmosphere` (`atmosphereUniformData`, 192 bytes,
  four wavelengths fixed for 1.x), `DkSeeing` (`seeingUniformData`, 32 bytes), the air table's texture, 256 by 5 of
  rgba32float as `src/air.ts` documents it, and the aerial perspective volume. `sky.debug` is outside them.

## Quality and cost

`quality` takes "low", "medium", the default, "high" or "ultra", on `precomputeAtmosphere`, where it sets the tables'
sizes and sample counts (`TEXTURE_CONFIGS`), and on `createSkyPass`, which takes the tables' level over: "low" leaves
out the supersampling of the disc's and the horizon's pixels, "ultra" is a reference. For the sky the four are nearly
the same below orbit, in picture and in cost: at 1080p on a desktop GPU the sky pass takes 0.20, 0.22, 0.22 and 0.22
ms at noon, "low" a seventh of an 8-bit step from "medium" on average, where it leaves the horizon's and the disc's
pixels rougher, and "medium" and "high" are the same. They differ from 408 km, where the sky is marched per pixel:
0.64, 0.92, 0.92 and 1.79 ms. The names stay the family's, so one word sets every package.
Each dial stays an option of its own, `supersample`, `groundLight`, a `config` of sizes, the cube pass' `samples`. The
defaults hold the luminance within a fraction of a percent of references with far more of either, for well under a
millisecond per sky-view rebuild on a desktop GPU. What each costs and gains, how the defaults were chosen, and the
experiments behind the four wavelengths, the table shapes and the rest are in [research/](research/README.md).

## Device requirements

Everything stays within WebGPU's default limits; only bgra8unorm output needs a feature, "bgra8unorm-storage", for
`getPreferredCanvasFormat()` on Windows and macOS (or configure the canvas as rgba8unorm). `dunstkreisRequirements(options)`
gives the features and limits to request a device with, `unmetRequirements(adapterOrDevice, options)` what one lacks,
in words:

```js
const options = { format: "rgba8unorm", outputSize: 4096, cube: {}, aerialPerspective: true };
const unmet = unmetRequirements(adapter, options);
if (unmet.length) throw new Error(unmet.join("; "));
// With the adapter, also "subgroups" and "float32-filterable" where it has them.
const device = await adapter.requestDevice(dunstkreisRequirements(options, adapter));
```

The limits fit WebGPU's compatibility mode too. The passes that sum over a workgroup, the multiple-scattering table
(one workgroup of 64 per texel), and the light meter, use subgroup operations where the device
has "subgroups", and a tree in workgroup memory where it has not. Pass creation is asynchronous throughout (`createComputePipelineAsync`), so compiling never blocks a frame.

## References

osgHimmel itself originated as [Daniel Limberger](https://daniellimberger.de)'s (né Müller) master's thesis at
HPI: ["Photorealistisches Rendering atmosphärischer Effekte in geovirtuellen 3D-Umgebungen in
Echtzeit"](https://daniellimberger.de/resources/2012%20%E2%80%93%20Mueller%20%28now%20Limberger%29%20%E2%80%93%20Photorealistisches%20Rendering%20atmosphaerischer%20Effekte%20in%20geovirtuellen%203D-Umgebungen%20in%20Echtzeit.pdf)
(2012, German).

- E. Bruneton, F. Neyret, ["Precomputed Atmospheric Scattering"](https://inria.hal.science/inria-00288758)
  (EGSR 2008): the model osgHimmel's atmosphere is built on.
- S. Hillaire, ["A Scalable and Production Ready Sky and Atmosphere Rendering
  Technique"](https://sebh.github.io/publications/egsr2020.pdf) (EGSR 2020): the tables and the sky pass, and the
  ozone layer's profile and absorption coefficients.
- T. Nishita, T. Sirai, K. Tadamura, E. Nakamae, "Display of the Earth Taking into Account Atmospheric
  Scattering" (SIGGRAPH 1993): atmosphere thickness constant.
- K. Riley, D. S. Ebert, M. Kraus, J. Tessendorf, C. Hansen, "Efficient Rendering of Atmospheric Phenomena"
  (EGSR 2004): the Rayleigh scattering coefficients, by way of Bruneton & Neyret.
- G. G. Bennett, "The Calculation of Astronomical Refraction in Marine Navigation" (1982): the fit the traced
  refraction is tested against.
- B. Edlén, "The Refractive Index of Air" (Metrologia, 1966): the refractivity of air, and its dispersion.
- D. L. Fried, "Optical Resolution Through a Randomly Inhomogeneous Medium for Very Long and Very Short Exposures"
  (JOSA, 1966), and "Anisoplanatism in adaptive optics" (JOSA, 1982): the parameter r0 the seeing is set by, and the
  isoplanatic distance of the turbulence.
- G. C. Valley, "Isoplanatic degradation of tilt correction and short-term imaging systems" (Applied Optics, 1980):
  the Hufnagel-Valley profile of the turbulence.
- J. L. Bufton, "Comparison of vertical profile turbulence structure with stellar observations" (Applied Optics,
  1973): the wind that carries it.
- M. Sarazin, F. Roddier, "The ESO differential image motion monitor" (Astronomy and Astrophysics, 1990): how far an
  image moves for a given r0.
- D. Dravins, L. Lindegren, E. Mezey, A. T. Young, "Atmospheric Intensity Scintillation of Stars" I to III (PASP,
  1997 to 1998): a star's scintillation and how apertures and exposures average it.
- L. C. Andrews, R. L. Phillips, "Laser Beam Propagation through Random Media" (SPIE Press, 2nd ed. 2005): the
  aperture averaging factor.
- S. Baumbach, "Strahlung, Ergiebigkeit und Elektronendichte der Sonnenkorona" (Astronomische Nachrichten, 1937): the
  corona's brightness around the disc.
- D. Hestroffer, C. Magnan, "Wavelength dependency of the Solar limb darkening" (Astronomy and Astrophysics, 1998):
  the disc's limb darkening.
- CIE 146:2002, "CIE equations for disability glare": the veil around the Sun and the Moon.
- L. G. Henyey, J. L. Greenstein, "Diffuse radiation in the Galaxy" (Astrophysical Journal, 1941): the aureole's lobe.
- W. M. Cornette, J. G. Shanks, "Physically reasonable analytic expression for the single-scattering phase function"
  (Applied Optics, 1992): the aerosols' lobe.
- A. Ångström, "On the Atmospheric Transmission of Sun Radiation and on Dust in the Air" (Geografiska Annaler, 1929):
  the haze's optical depth over the wavelength, `aerosolLayer`'s exponent.
- M. Hess, P. Koepke, I. Schult, "Optical Properties of Aerosols and Clouds: The Software Package OPAC" (Bulletin of
  the American Meteorological Society, 1998): the named airs `continentalAverage`, `continentalPolluted` and `urban`,
  and the default's particles.
- C. Tomasi et al., "Aerosols in polar regions: A historical overview based on optical depth and in situ
  observations" (Journal of Geophysical Research, 2007): the named air `polar`.
- O. Dubovik et al., "Variability of Absorption and Optical Properties of Key Aerosol Types Observed in Worldwide
  Locations" (Journal of the Atmospheric Sciences, 2002): AERONET's haze over cities, to check the named airs against.
- H. Koschmieder, "Theorie der horizontalen Sichtweite" (Beiträge zur Physik der freien Atmosphäre, 1924): the
  visual range, `visualRangeKm`.
- C. Wyman, P.-P. Sloan, P. Shirley, "Simple Analytic Approximations to the CIE XYZ Color Matching Functions" (JCGT,
  2013): the eye's response the four wavelengths are fitted to.
- E. Bruneton, ["Precomputed Atmospheric Scattering: a New Implementation"](https://ebruneton.github.io/precomputed_atmospheric_scattering/)
  (2017): the spectral data, and the luminance from a few wavelengths.
- A. Serdyuchenko, V. Gorshelev, M. Weber, W. Chehade, J. P. Burrows, "High spectral resolution ozone absorption
  cross-sections" (Atmospheric Measurement Techniques, 2014): the ozone's absorption.
- G. Kopp, J. L. Lean, "A new, lower value of total solar irradiance" (Geophysical Research Letters, 2011): the
  solar constant.
- S. Lagarde, C. de Rousiers, "Moving Frostbite to Physically Based Rendering" (SIGGRAPH course, 2014): EV100 and the
  light meter's calibration.
- R. Ulichney, "The void-and-cluster method for dither array generation" (SPIE 1913, 1993): the blue noise, the dither.
- M. Jarzynski, M. Olano, ["Hash Functions for GPU Rendering"](https://jcgt.org/published/0009/03/02/) (JCGT 9(3),
  2020): the PCG hash a star's flicker is drawn by.
- G. E. P. Box, M. E. Muller, "A Note on the Generation of Random Normal Deviates" (Annals of Mathematical Statistics,
  1958): the flicker's normal variates.
- A. N. Kolmogorov, "The local structure of turbulence in incompressible viscous fluid for very large Reynolds
  numbers" (Doklady Akademii Nauk SSSR, 1941): the turbulence's spectrum the seeing and the shimmer follow.
- F. Kasten, A. T. Young, "Revised optical air mass tables and approximation formula" (Applied Optics, 1989): an air
  `airTableFrom` can be filled from in place of the traced one.
- J. Meeus, "Astronomical Algorithms" (2nd ed., 1998), chapter 16: Bennett's refraction as the tests use it.
- M. Abramowitz, I. A. Stegun, "Handbook of Mathematical Functions" (1964), 9.8.1 and 9.8.2: the Bessel function of
  the meter's glare.
- P. Nowell, "Mapping a Cube to a Sphere" (2005): the cubified cube map's directions.
- M. Roberts, ["The Unreasonable Effectiveness of Quasirandom
  Sequences"](https://extremelearning.com.au/unreasonable-effectiveness-of-quasirandom-sequences/) (2018): the R2
  sequence, the cube map's samples per texel.
- H. Vogel, "A better way to construct the sunflower head" (Mathematical Biosciences, 1979): the spiral the ground's
  light is gathered on.
- T. Sobotka, [AgX](https://github.com/sobotka/AgX) (2023), in B. Wrensch's minimal fit,
  ["Minimal AgX Implementation"](https://iolite-engine.com/blog_posts/minimal_agx_implementation) (2023): a display
  tone curve.
- Khronos Group, ["PBR Neutral"](https://github.com/KhronosGroup/ToneMapping/tree/main/PBR_Neutral) (2024): the default.
- K. Narkowicz, ["ACES Filmic Tone Mapping Curve"](https://knarkowicz.wordpress.com/2016/01/06/aces-filmic-tone-mapping-curve/)
  (2016): the third.
- Maxime Heckel, ["On rendering the sky, sunsets and
  planets"](https://blog.maximeheckel.com/posts/on-rendering-the-sky-sunsets-and-planets/): a WebGL/three.js
  single-scattering raymarcher, and a fine introduction to the topic.
- Daniel Müller (now Limberger), Juri Engel, Jürgen Döllner,
  ["Single-Pass Rendering of Day and Night Sky Phenomena"](https://diglib.eg.org/items/0b9332fd-d155-452a-b9e0-1c605d557730)
  (VMV 2012).

## License

MIT.

## Development

Part of the [himmelszelt monorepo](https://github.com/cgcostume/himmelszelt); run these from the repository root.

```sh
pnpm install     # everything, once
pnpm build       # rolldown -> dist/*.js + dist/*.d.ts, for every package
pnpm typecheck
pnpm lint        # biome, repo-wide
pnpm test        # playwright
pnpm dev         # the site, where this library's chapter lives: http://localhost:4321/dunstkreis/
```

Inside `packages/dunstkreis`:

```sh
pnpm test:gpu    # the tests plus the WGSL ones, which execute real shaders via Dawn
pnpm reference   # draws the sky's reference pictures, which test:gpu then holds to the bit (--force to remake them)
```

The reference pictures, a dozen views from noon to a moonlit night and from the station's orbit, in display and in
scene output, stay on the machine that drew them (`tests/reference/`, git-ignored); their manifest, with each
picture's hash, is kept.

The `webgpu` package needs its install script to run, which is approved in the root `pnpm-workspace.yaml`.

The WGSL is tested by executing it, against the TypeScript twins, via Dawn in-process (`tests/gpu.ts`), not
in a browser. Those tests are opt-in (`pnpm test:gpu`), since a CI runner has no GPU, so the pure-TypeScript
tests carry the baseline there; run them when touching WGSL. The crashes and deadlocks they used to suffer were not
the binding's: the GPU instance from `create()` went unreferenced and was collected, taking the device with it.
