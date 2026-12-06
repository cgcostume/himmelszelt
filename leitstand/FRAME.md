# The frame contract (v1, draft)

Draft of 2026-11-28 for Daniel's approval (co-004), from `reviews/2026-11-28-compositing.md`, sections 2 and 6, checked
against the working tree of that day. "Proposed here" marks what the study did not say, **[open n]** a rule that hangs
on choice n of section 4. A "Today" line says what exists; all else is still to build.

## 1. Purpose and scope

A frame is one image of the sky for one camera at one moment: layers that passes of different packages write, one pass
composes and one pass finishes. The contract fixes what every pass may assume of the others. It buys three things: any
pass composes with any other without site glue, the sky composes with an engine's color and depth, and the one entry
point of section 3 is a thin layer over passes that already agree. It is the breaking part before 1.0. Option names,
defaults, lifecycle signatures and what `./wgsl` exports are not covered: see `API.md` (co-005, `tasks/family.md`).

## 2. The contract

### R1 Frame of reference and units

1. Directions must be unit vectors in ENU at the eye: x east, y north, z up, right-handed. Azimuths are compass ones.
2. A body's direction passed in must be the true one. The pass that draws it through the air bends it.
3. Lengths must be km on the GPU and in names ending `Km`, meters in names ending `M`; angles in public types degrees.
4. Light must be linear Rec.709 against D65: luminance in cd/m², illuminance and irradiance in lux, per channel.

Today: all comply on ENU, cd/m², lux, Rec.709. Deviate: sternenheer's `occluder` takes the lifted direction
(`stars.ts:81-83`), nachtgestirn's `RefractionTable` is in radians (`moon.ts:216`).
Task: sh-005, ng-005, ng-006, fam-008, gw-013, gw-014.

### R2 The camera

1. A frame has one camera uniform of 128 bytes, alignment 16. Every pass must accept it as `camera: GPUBuffer` and
   read ray, eye, size and exposure from nowhere else. Plain fields remain for a pass used alone. **[open 4, 13]**

```wgsl
struct HzCamera {                    // offset size
    inverseViewProjection: mat4x4f,  //   0   64  clip space to ENU directions, the view's translation left out
    positionKm: vec3f,               //  64   12  the eye: km east and north over the ground's origin, km above ground
    projectionDistance: f32,         //  76    4  0 the matrix's own perspective, 1 stereographic
    size: vec2f,                     //  80    8  the full-size target, in pixels
    jitter: vec2f,                   //  88    8  subpixel offset in pixels, 0 by default
    exposure: f32,                   //  96    4  1 / (1.2 * 2^EV100), see R3; 1 in the precise mode
    pixelAngle: f32,                 // 100    4  radians one pixel spans at the image's center
    unitKm: f32,                     // 104    4  km per unit of the space the matrix projects from
    clearDepth: f32,                 // 108    4  the depth where nothing was drawn: 1, or 0 reversed
    frame: u32,                      // 112    4  counts drawn frames, for jitter and noise
    reserved0: f32,                  // 116    4
    reserved1: vec2f,                // 120    8
}
// The unit ENU ray through a pixel of the full-size target: centers at +0.5, y down, jitter added.
fn hzCameraRay(camera: HzCamera, pixel: vec2f) -> vec3f
// Proposed here: how far geometry at a depth value lies from the eye, in km. Rectilinear only.
fn dkCameraDistanceKm(camera: HzCamera, pixel: vec2f, depth: f32) -> f32
```

```ts
export interface Camera {
    inverseViewProjection: ArrayLike<number>;      // 16 numbers, column-major, rotation and projection only
    size: readonly [number, number];               // the full-size target, in pixels
    projectionDistance?: number;                   // 0
    position?: readonly [number, number, number];  // the eye in the engine's units, ENU axes; [0, 0, 0]
    metersPerUnit?: number;                        // 1
    originKm?: readonly [number, number, number];  // the engine's origin: km east, north, above ground; [0, 0, 0.001]
    ev100?: number;                                // 14; ignored where the exposure is metered (R3.6)
    clearDepth?: number; jitter?: readonly [number, number]; frame?: number;   // 1, [0, 0], 0
}
export const CAMERA_SIZE = 128;
export function cameraData(camera: Camera, target?: Float32Array): Float32Array;
```

2. `cameraData` sets `positionKm = originKm + position * metersPerUnit / 1000`, z held within 1 m and 408 km: `.xy` is
   where the eye stands over the ground the weather is laid out on, `.z` its height.
3. An engine's world must come in ENU axes; a y-up engine converts with `(x, z, -y)`. It is taken as the tangent
   plane at the eye: no curvature, 8 m of error 10 km out. **[open 8]**
4. Supported: any perspective matrix (depth in [0, 1] or [-1, 1], reversed, infinite far plane), bent towards
   stereographic by `projectionDistance` in [0, 1]. Not orthographic. With a depth input the bend must be 0.
5. A pass that works below full size must build its rays from `camera.size`, not from its own target's size.

Today: one ray function everywhere, `dkProjectRay(ivp, ndc, d)` (`camera.wgsl:19`), bundled by `stars.wgsl:133`,
`moon.comp.wgsl:699`, `layers.comp.wgsl:88`. Deviate: each pass keeps the camera in its own uniform
(`frame.wgsl:11-17`, `stars.ts:455-469`, `moon.ts:339-357`, `params.ts:208-209`). The eye is a height in dunstkreis,
absent in sternenheer and nachtgestirn, height plus `observerKm` in gewoelk (`params.ts:206, 232`). `metersPerUnit`
and `clearDepth` are creation options of the aerial apply pass alone (`pass.ts:198-199`). No `HzCamera`, no
`cameraData`. A struct passed by value costs no scratch under RADV: by value and field by field compile alike (measured 2026-11-29).
Task: co-007 to co-010, dk-029, dk-020, fam-011, fam-003, gw-019, sh-007, ng-007.

### R3 Exposure

1. The frame's exposure lives in one place, `camera.exposure = 1 / (1.2 * 2^EV100)`.
2. Pre-exposed means: a stored value is cd/m² times `camera.exposure`, so 1.0 is the luminance that just saturates.
   Every pass must multiply its light by it exactly once, where it stores.
3. A pass must not have an exposure of its own in scene output. An artistic offset is a named parameter in stops on
   that pass' own light (the Moon's `exposureCompensation`, `starCompensation`). A star's cutoff, knee and spread
   (its point spread, `halo` until fam-017) must derive from `camera.exposure`.
4. A pass must store finite values: where a channel would exceed 65504, the largest half float, it scales the pixel
   down to it, color kept. Proposed here; the study says pre-exposed light fits, but the Sun's disc at 1.6e9 cd/m²
   fits only from EV100 14.3 up. Light above the ceiling is lost to the meter; the precise mode (R12) keeps it.
5. `sunDiscCeiling` stays a sky pass option, for a smooth disc edge, in display white. **[open 15]**
6. The meter must read the composed scene layer after the clouds and before the finish, strided to at most 256 texels
   a side, divided by `camera.exposure`. A strided reading counts another texel of each cell every frame (`frame`),
   so no place is missed for long. Its reading sets the next drawn frame's exposure, never its own frame's.
   dunstkreis' analytic sky meter is valid in the same frame and gives the first frame's exposure.
7. Auto exposure is a policy outside the passes (metered luminance, low light, glare, adaptation, range), run at most
   once per drawn frame; it sets `pending` while it adapts (R11.3). **[open 14]**

Today: one formula (`helldunkel/src/exposure.ts:7`, `sky.ts:620`, `stars.ts:457`, `moon.ts:361`). Deviate: each pass
has its own `ev100`, 14 by default but -6 in sternenheer, which adds `displayEV100` (`stars.ts:241-243`). The site runs
sky and stars unexposed in rgba32float and exposes at the Moon (`renderer.ts:354, 376, 549, 563-564, 596`), the hero
again at the clouds in two ways (`hero.ts:436-448, 491`). The meter reads before the clouds, so the hero guesses stops
(`renderer.ts:646-661`, `hero.ts:386-396`). The ceiling is in cd/m², set by the site (`renderer.ts:547`).
Task: co-007 to co-010, dk-027, dk-011, dk-012, dk-019, hd-021, hd-023, gw-060, fam-004.

### R4 The layer

1. A layer between passes must be `rgba16float`, pre-exposed scene-linear, not white balanced, tone mapped or dithered.
2. rgb must be premultiplied light: what the layer itself sends to the eye. Alpha must be the transmittance of what
   lies behind it, 0 to 1, and nothing else. `over(front, back) = (front.rgb + front.a * back.rgb, front.a * back.a)`.
3. Proposed here, to make 2 exact: alpha is gray. The air dims a body per channel in the pass that draws the body
   (R5.2), not through the sky layer's alpha, which is 1 where the sky shows and 0 where the ground hides it. A body's
   alpha is 1 minus its coverage. A cloud's alpha is the clouds' own transmittance: no ground shadow, no air, no rain.
4. A `background` is an input of `encode` only: with one a pass writes `over(layer, background)`, without one the
   layer. WebGPU cannot read and write one `rgba16float` texture, so targets alternate.
5. A layer may carry a distance target of its own size, `rgba16float`: r the sum of weight times distance from the eye
   in km, g the sum of weights; the mean is r / g, no cloud where g is 0. It must be public where it exists.
6. A layer may be smaller than the frame. Only the package that made it brings it to full size: in its own compose
   step, or by its part function called from the composing pass (section 3), weighted by distance over depth (R6.4).

Today: gewoelk's marches write premultiplied light, transmittance and the two sums (`clouds.comp.wgsl:399-400`,
`layers.comp.wgsl:612-613`). Deviate: alpha is 1 for the sky or the disc's coverage with `discAlpha`
(`sky.comp.wgsl:601`), 0 for stars without a background (sternenheer `compose.comp.wgsl:177-180`), coverage for the
Moon (`moon.comp.wgsl:832`), transmittance times ground shadow and murk for the layered clouds
(`layers.comp.wgsl:602-610`). The voxel compose darkens the background's ground (gewoelk `compose.comp.wgsl:73-85`).
`background` is a creation flag with three defaults (`stars.ts:48`, `moon.ts:448`, `clouds.ts:51`). No up-rez is
distance aware (`compose.comp.wgsl:67`, `layered.comp.wgsl:65-69`); the voxel distance target has no getter.
Task: co-008 to co-010, gw-047, gw-053, gw-065, gw-067, ng-021, sh-033, sh-004, ng-001, and gw-006, to be reworded:
its "clouds" output is unexposed, against the decision of 2026-11-28.

### R5 Order of composition

1. The sky layer (the air's light, the Sun's disc, the lit ground) must be the backmost layer.
2. Bodies behind the air (stars, Milky Way, Moon, later planets) must each dim their light per channel by the air's
   transmittance and bend their rays by its refraction, both from dunstkreis' air texture. Nearer hides farther.
3. The clouds' layer must hold the air in front of the clouds, from one source for both models.
4. Geometry follows R6, then the finish, R7. After the finish only display overlays (a debug grid). Constellation
   lines are not one: they are light in the stars' layer, through the air like the stars, in either output.

```
Ray marched: the whole frame is sky
on change   dk tables, sky view, moon view, air texture, lights | sh bins | gw maps and light | rb cube, SH
low size    gw march              -> cloud layer + distance, at 1/4 to 1/1 of the frame
full size   one composing pass    behind = sky.rgb + sky.a * (moon.rgb + moon.a * stars.rgb)
                                  scene  = clouds.rgb + clouds.a * behind                -> scene, rgba16float
finish      hd display pass       veil, white balance, tone curve, dither                -> canvas
after       hd meter on scene, strided: the next frame's exposure

Rasterized: an engine owns color and depth
on change   as above, and the aerial volume (camera), the cloud shadow map, the environment cube and SH
engine      opaque geometry       -> color (pre-exposed rgba16float) + depth, lit by lights, environment, cloud shadow
low size    gw march, each ray ended at the scene's distance
full size   one composing pass    d      = dkCameraDistanceKm(camera, pixel, depth)
            color, depth in       behind = depth == clearDepth ? sky and bodies as above
                                         : color.rgb * airTransmittance(d) + airLight(d) * exposure
                                  scene  = clouds.rgb + clouds.a * behind                -> a second rgba16float
engine      transparents over scene, then the finish and the meter as above
```

Today: the site keeps this order by convention (`renderer.ts:610-643`, `hero.ts:366-521`); stars read the air texture
(sternenheer `compose.comp.wgsl:150-155`). Deviate: the Moon reads a CPU `refractionTable` made per frame
(`renderer.ts:584`); stars need an `occluder` since the Moon adds over them (`renderer.ts:568`); voxel clouds fade into
the aerial volume or `horizonFadeKm` 60, layered ones into `fadeKm` 90; the hero lights its clouds by a stand-in.
Task: ng-023, ng-005, sh-005, sh-028, gw-050, gw-051, co-002, co-003, co-012, co-013.

### R6 Depth

1. The depth input is the engine's depth texture: `depth32float`, `depth24plus` or a depth-stencil's depth aspect, the
   frame's size, not multisampled. Reversed or not, any near and far: `camera.clearDepth` and `camera.unitKm` suffice.
2. The color input must be opaque geometry, pre-exposed scene-linear `rgba16float`, resolved; its alpha is ignored.
3. At a geometry pixel (depth is not `clearDepth`): sky and bodies must leave it alone; the aerial perspective must
   apply `color * transmittance + light * exposure` for its distance; a cloud ray must end at that distance.
4. An up-rez of a low-size layer over a depth input must weigh its taps by distance: no cloud bleeds over an edge.
5. Passes stay compute passes that read depth. Only the finish may end in a render pass. **[open 7]**

Today: only dunstkreis' aerial apply pass complies (`aerialapply.comp.wgsl:15-50`), its `clearDepth` and
`metersPerUnit` fixed at creation (`sky.ts:869`), with a white balance R7 forbids (line 50). The aerial volume ignores
the bend (`aerialvolume.comp.wgsl:33`). No other pass takes depth; the sky writes every pixel.
Task: co-018, co-019, gw-052, gw-067, sh-032, ng-024, dk-031, dk-033.

### R7 The finish

1. A frame is finished exactly once, by helldunkel's display pass: pre-exposed scene-linear in, the canvas out.
2. Its steps in order: the veil of Sun and Moon (`hdVeil` of R8's illuminances, times what stands in front of them,
   times exposure); white balance and, if asked, night vision on cd/m² (`nightVision`, one of three models, Q-53), in
   one step: the cones' share is balanced, the rods' is not, since a balance after night vision would balance the
   rods' blue too; tone curve with sRGB encoding
   and `headroom`; blue-noise dither; store. Both are options of the pass and off by default; this is the order of
   the default finish, and a renderer that wants another one calls the exported snippets itself.
3. Output: `rgba8unorm`, which every canvas takes with storage usage; `bgra8unorm` only on a device with
   "bgra8unorm-storage", else the pass throws; `rgba16float` configured
   `toneMapping: { mode: "extended" }` for a `headroom` above 1.
4. No other pass may white balance, tone map, dither or veil in scene output. There is no bloom: removed 2026-11-28,
   the veil is the glow of every known source, and glow on an engine's geometry is the engine's.
5. `output: "display"` on a single pass means: the pass runs steps 2 to 4 itself as its last step, from helldunkel's
   snippets bundled at build time, under one `display` option group, and writes a finished image with alpha 1. Nothing
   composes over it. `output: "scene"` writes R4's layer. **[open 1]**

Today: no display pass. Four passes finish a frame, each with `toneMap`, `headroom`, `dither`, `whiteBalance`
(`sky.comp.wgsl:570-601`, sternenheer `compose.comp.wgsl:185-192`, `moon.comp.wgsl:801-823`, gewoelk
`compose.comp.wgsl:132-140`), the hero by a site shader. `toneMap` defaults to "neutral" but to `false` in nachtgestirn
(`moon.ts:446`), which dithers without blue noise (`moon.comp.wgsl:818`). The sky pass draws the veil under the clouds.
Task: co-006, hd-004, hd-003, hd-005, hd-002, fam-010, fam-004, ng-022, sh-006, sh-026.

### R8 Lights out

1. dunstkreis must expose one GPU buffer of 80 bytes, bound by an engine as uniform or read-only storage and read by
   the clouds too. Written by `update()`, valid in the same frame. All values are without clouds (R10).

```wgsl
struct HzLights {                // offset size
    sunIlluminance: vec3f,       //   0  12  lux at the observer, through the air; 0 once the planet hides the Sun
    meteredLuminance: f32,       //  12   4  cd/m², the geometric mean of the whole sky the Sun lights
    sunDirection: vec3f,         //  16  12  where the Sun shows: apparent, unit ENU
    meteredEV100: f32,           //  28   4  the EV100 the view meters, raw: the sky under a center weight, the veils
    moonIlluminance: vec3f,      //  32  12  lux at the observer; 0 without moonlight
    exposure: f32,               //  44   4  the frame's exposure as resolved, equal to camera.exposure (proposed here)
    moonDirection: vec3f,        //  48  12  apparent, unit ENU
    environmentScale: f32,       //  60   4  what the environment holds cd/m² multiplied by, R9 (proposed here)
    skyIrradiance: vec3f,        //  64  12  lux on a surface facing up, the sky alone
    reserved: f32,               //  76   4
}
```

```ts
export interface Lights {        // on SkyPass: readonly lights: GPUBuffer; readLights(): Promise<Lights>
    sunIlluminance: Rgb; sunDirection: Vec3; moonIlluminance: Rgb; moonDirection: Vec3; skyIrradiance: Rgb;
    meteredLuminance: number; meteredEV100: number; exposure: number; environmentScale: number;
}
```

Today: done in dunstkreis' freeze, 2026-11-29 (`reviews/2026-11-29-dunstkreis-freeze.md`): `SkyPass.lights` in this
layout, written on the GPU, and `readLights()`. Compensation, limits and adaptation are not in `meteredEV100`: they
are helldunkel's exposure pass'. gewoelk still takes plain numbers, until its own freeze.
Task: dk-027, dk-028, dk-006, co-017, hd-022.

### R9 The environment for image-based lighting

1. The environment is dunstkreis' sky cube: cd/m² times `environmentScale`, linear, not exposed, `rgba16float`, indexed
   by ENU directions, without the Sun's and the Moon's discs, which are R8's directional lights.
2. It must hold the clouds. It holds no stars and no Moon. **[open 9]**
3. rundbild derives the diffuse part from it (9 SH coefficients in 144 bytes, an irradiance cube), later the specular.
4. It must be rebuilt only when the sky view or the clouds were (R11), and may be spread over frames, a face a frame.

Today: the cube pass complies on units and discs (`sky.ts:754-866`), rundbild's `sh` and irradiance exist
(`ibl.ts:86-90`). Deviate: clear sky only, six faces per call, no specular, `sh` without `UNIFORM` usage.
Task: co-021, dk-036, rb-020, rb-022, rb-025.

### R10 Cloud shadows on geometry

1. gewoelk must export the clouds' transmittance towards the Sun as a top-down texture around the eye, with a
   binding-free `gwCloudShadow(positionKm) -> f32`. The engine multiplies `sunIlluminance` by it in its own shader.
2. gewoelk must expose the deck's mean transmittance, for the sky's light under it.
3. No cloud pass may darken a background or a color input to stand for a shadow (R4.3).

Today: nothing is exported; both models shade the ground of what lies behind them (R4). Task: co-020, gw-054, gw-055.

### R11 Rebuilds and render on demand

1. Tables, maps, bins and grids must rebuild on change past a stated tolerance, never per frame without need.
2. `update()` must report what it rebuilt. `encode()` must not write a buffer, so two encodes before one submit hold.
3. A pass must not own a clock or a frame loop. What is unfinished (loading, adapting, converging) shows as one
   boolean, `pending`, and the caller draws again. A still frame with nothing pending draws nothing. **[open 6]**

Today: dunstkreis rebuilds on exact float keys (`sky.ts:676, 684`); sternenheer rebins every frame and writes uniforms
in `encode` (`stars.ts:1116-1122`), as do nachtgestirn (`moon.ts:773`), helldunkel's meter (`meter.ts:216`) and
rundbild's blend; the site traces the air on the CPU per frame.
Task: fam-012, fam-006, dk-034, dk-036, gw-061, gw-063, sh-025, ng-020, hd-017, rb-016, co-002, co-012.

### R12 The precise mode

1. An option of the composing layer, not a second contract: `rgba32float` layers with `camera.exposure` 1, so values
   are cd/m². R4.2 to R6 hold, R3.4's ceiling does not apply, the finish takes the EV100 and exposes.
2. No pass may need to filter `rgba32float`, so the mode runs without "float32-filterable".

Today: how the site runs sky and stars (`renderer.ts:354, 376`), and the cube with `sunDisc` (`sky.ts:334`).
Task: co-028.

## 3. The one entry point

Decided 2026-11-28: one consolidated, simple entry point, designed on `site/src/pages/moep.astro` first, name and
publishing later (co-011). It owns what no single package can: time and place through sternzeit (the site's `skyAt`),
weather (gewoelk's presets), the exposure policy (R3.7), level of detail (maps by zoom, tiers), pass lifecycles, the
camera buffer, and the single full-size composing pass of R5, the only shader that knows depth. It is the only code
with dependencies across packages. All names below are working names; `createSkyPass` is taken by dunstkreis.

```ts
const himmel = await createHimmelszelt(device, {
    tier: "balanced",                                    // "fast" | "balanced" | "full", or dials per package
    clouds: "layered", stars: true, moon: true,          // clouds: "layered" | "voxel" | false
    display: { format: navigator.gpu.getPreferredCanvasFormat(), toneMap: "neutral", headroom: 1, dither: true },
    depth: false,                                        // true for the rasterized integration
    precise: false,                                      // R12
});

// 1. Ray marched: the whole frame.
himmel.update({
    time: new Date(), place: { latitude: 52.4, longitude: 13.06, heightM: 40 },   // or sunDirection, moonDirection, ...
    weather: "fair",                                     // a preset's name or gewoelk's weather object
    camera: { inverseViewProjection, size: [width, height] },                     // R2's Camera
    exposure: "auto",                                    // or { ev100: 14 }
}, encoder);
himmel.encode(encoder, context.getCurrentTexture());     // composing pass and finish
if (himmel.pending) requestRender();                     // R11.3

// 2. Rasterized: the engine owns color and depth. Created with depth: true.
himmel.update({ time, place, weather, exposure: "auto",
    camera: { inverseViewProjection, size, position: eye, metersPerUnit: 1, clearDepth: 0 } }, encoder);
scene.render(encoder, color, depth, {                    // the engine's own code
    lights: himmel.lights,                               // GPUBuffer, R8
    environment: himmel.environment,                     // { cube, sh, irradiance }, R9
    cloudShadow: himmel.cloudShadow,                     // { texture, wgsl }, R10
});
himmel.encodeScene(encoder, scene2, { color, depth });   // sky fill, aerial perspective, clouds: R5, R6
// the engine's transparents over scene2
himmel.encodeDisplay(encoder, scene2, context.getCurrentTexture());               // R7
```

What each tier turns on, after the study's section 6 (d); the rundbild and sternzeit rows are proposed here.

| | fast | balanced | full |
|---|---|---|---|
| dunstkreis | sky-view lookup, aureole from a table | + aureole march, moonlight | + supersampling, aerial volume |
| sternenheer | bright catalog from tiles, no spread | + faint catalog, spread, Milky Way 2K | + deep stars, twinkle, 4K |
| nachtgestirn | fused part, 512 maps, 1 ray | pass over its box, 1K, 4 rays | + relief, shadows, shimmer |
| gewoelk | low quality, each kind's own sampling (gw-086) | layered x3 or voxel, at 1/2 | voxel at 1, god rays, keyframes |
| helldunkel | tone curve, dither | + veil, auto exposure by the meter | + night vision |
| rundbild | SH from the sky's cube | + irradiance cube, clouds in the cube | + specular |
| sternzeit | `./approx` | precise | precise |

"fast" fuses everything into the composing pass from each package's part, a binding-free function with a fixed
signature (`dkSkyAt`, `dkAirTowards`, `shStarsAt`, `ngMoonAt`, `gwCirrusAt`, `gwLayerAt`, `hdDisplay`). The other tiers
run separate passes for clouds, deep stars and a large Moon before the same composing pass, which reads their layers.
The study's section 4.2 has the Milky Way in the fast pass, its tier table does not: undecided.

## 4. Open choices

1. **Q-04, `output` and one `display` group, and the default.** Decided 2026-11-28: both outputs, one group,
   "display" the default everywhere, for now. Sets R7.5.
2. **Q-05, what "under 1 ms at 1440p" includes.** Decided 2026-11-28: continuous rendering in steady state after a
   warm-up, GPU time; tables and maps are not assumed to change every frame. Small parts get budgets of their own
   (co-031). Changes no rule, only how the fast tier is judged.
3. **Q-06, the fast cloud path.** Decided 2026-11-28: no third model. Both models cover more weathers, and a kind of
   cloud may bring its own sampling (gw-086). The gewoelk row of the tiers follows from that work.
4. **Q-07, the family rules, above all "uniform layouts internal".** This contract needs two exceptions: `HzCamera`
   and `HzLights` are public, frozen layouts. Decided 2026-11-28: yes, the rules plus these two. Without them R2.1 and R8.1 fall
   back to plain fields and readbacks.
5. **The entry point's name and package.** Decided 2026-11-28: designed on the moep page first, name and publishing
   later. Changes section 3's names only.
6. **May a pass reuse rays over time?** A history texture, a still view converging over frames. Recommended: as an
   option of the cloud part only, shown as `pending`; decide after co-015. Would add a history target to R4.
7. **Compute only, also over a rasterizer?** Or a fragment pass with a depth test for the sky fill. Recommended:
   compute only for 1.0. Sets R6.5 and dk-031.
8. **The engine's world.** Recommended: meters, ENU axes, origin on the ground under the camera's start, folded into
   `positionKm`; a tangent plane. A curved world from an ECEF position would add a rotation to R2.
9. **What the environment holds.** Recommended: clouds yes, the Moon as a light only, stars no. Sets R9.2.
10. **GPU features of the fast tier.** Recommended: core WebGPU with `rgba16float`; the rest optional. Sets R7.3.
11. **Q-15, the hero's hand-tuned cloud light.** Recommended: one physically lit path from R8; tune the library.
    Keeping it would need a second light input beside `lights`.
12. **Q-08, constellation lines.** Decided 2026-11-28: they stay in the stars pass, free when off (sh-035), as light
    in the sky: bent and colored by the air, through the frame's white balance and tone curve. So R5.4.
13. **Who owns the camera struct.** Decided 2026-11-28: neither dunstkreis nor a core package. The camera, the
    lights and the timer are a neutral shared source in `reisszeug` under the prefix `hz`, not renamed per package:
    every package exports the same snippet and the same packer, and a fused shader includes it once. Until this
    document's rules are rewritten for it, read `HzCamera`, `HzLights` and `hzCameraRay` as that source (fam-020).
14. **Auto exposure without a readback.** Decided 2026-11-28: on the GPU from the start. The exposure is one float
    in the camera buffer; passes only read it and never meter, so an application's own exposure simply writes it.
    Sources, each ending in a 4-byte buffer copy into the camera: dunstkreis' analytic value in `HzLights`, which
    costs no pass; helldunkel's image meter on a downsampled frame, off by default, for clouds and scenes. The CPU
    gets a late copy only as a hint (how deep the stars read, a readout). Whatever depends on exposure is derived
    in the shader. Sets R3.6, R3.7.
15. **The Sun's disc ceiling (proposed here).** R3.4's clamp alone, or a default of twice `headroom` in display white
    as the site sets today. Decided 2026-11-28: twice `headroom`. Sets R3.5.
16. **`discAlpha` (proposed here).** It puts the disc's coverage into alpha, against R4.2. Decided 2026-11-28: dropped;
    the refraction figure marks the disc another way.

## 5. What breaks

- **dunstkreis**: `toneMap`, `headroom`, `dither`, `whiteBalance` give way to `output` and one `display` group.
- `toneMap: false` with `ev100: -log2(1.2)` is gone: scene output is pre-exposed `rgba16float`.
- `inverseViewProjection`, `projectionDistance`, `observerHeightM`, `ev100` move into `camera`.
- Scene output has no veil, `moonVeil`, `nightVision` or `discAlpha`; its alpha is 0 on the ground.
- `lightBuffer` becomes `lights` in R8's layout; the four readbacks become one `readLights()`.
- The aerial apply pass takes `clearDepth` and `metersPerUnit` from the camera and applies no white balance.
- `sunDiscCeiling` changes unit, from cd/m² to display white. **[open 15]**
- **sternenheer**: `ev100` (default -6) and `displayEV100` go; cutoff, knee and spread derive from the frame's exposure.
- Alpha without a background is 1, not 0; `background` is an `encode` input, not a creation flag.
- The display options and the camera fields as in dunstkreis; `nightVision` leaves scene output.
- `occluder.direction` is the true direction; `encode()` writes no buffer.
- **nachtgestirn**: alpha is 1 minus coverage; `format`, `toneMap`, `background` take the family's defaults.
- The pass no longer finishes a whole frame (`ngFinish` over every pixel goes); it covers the disc's bounding box.
- The air comes from dunstkreis' air texture; `refractionTable` stays as a fallback, in degrees; `transmittance` goes.
- `direction` is always the true one; the camera fields and `ev100` move into `camera`; `exposureCompensation` stays.
- **gewoelk**: one `update(params, encoder?)` for both models (gw-015 asks for `update(encoder, params)`: see `API.md`).
- Alpha is the clouds' transmittance only: ground shadow, murk and rain leave it, the voxel compose no longer darkens
  the background's ground, and both return as R10's outputs.
- Scene output is pre-exposed, not unexposed as gw-006 has it; `background` is an `encode` input only.
- `sunIlluminance`, `skyIrradiance`, `groundIrradiance`, `horizonLuminance`, `sunlightAt` give way to `lights` and
  `atmosphere`; plain numbers stay for use without dunstkreis.
- `observerHeightM`, `observerKm`, the camera fields and `ev100` move into `camera`; `horizonFadeKm` and
  `march.fadeKm` give way to `aerialPerspective` in both models; the display options as in dunstkreis.
- **helldunkel**: the bloom pass is gone (removed 2026-11-28); the meter's `encode` writes no buffer (hd-017) and
  takes the source's `scale`. `createDisplayPass`, the exposure policy and the tone curve ids are added.
- **rundbild**, **sternzeit**: nothing breaks. `sh` gains `UNIFORM` usage; blend's `t` moves into options (rb-007).
- **site**: `createStarsRenderer`, `skyAt`, the hero's `over` hook and light code and the lab's tone and compose
  shaders give way to the entry point and the display pass. Chapter figures keep single passes, `output: "display"`.
