# Compositing the whole sky: as-is, blockers, design

Study of 2026-11-28, read-only on `/mnt/data/Development/himmel` at commit 147ad72. Nothing was run: no GPU tests, no
benchmarks, no dev server. Every millisecond below is either an existing measurement (marked **M**, with its source) or
my estimate from one (marked **E**, with the assumption). Paths are relative to the repo root. Line numbers are those of
the working tree on that day.

How it was read: `site/src/components/hero/*`, `site/src/components/sternenheer/renderer.ts`,
`site/src/components/scene/*`, the lab shaders, `camera.wgsl`, helldunkel's and rundbild's surfaces and
`gewoelk/src/wgsl/compose.comp.wgsl` by me; the four large packages (dunstkreis, gewoelk, sternenheer, nachtgestirn) and
the cost inventory by four read-only sub-agents whose file:line findings I spot-checked where they carry a conclusion.
Where a claim rests on a sub-agent's reading alone it says "(reported)".

## 0. Summary

- The hero is a chain of seven to nine full-frame compute passes that hand a full-size float texture from one to the
  next: sky, ground grid, stars, Moon, aircraft, clouds, tone curve. The order, the exposure, the clouds' light and the
  tone curve are all decided in site code (`sternenheer/renderer.ts`, `hero/hero.ts`, `gewoelk/lab/weather.ts`), not in
  any library.
- Four different passes "finish the frame" depending on the figure, with three camera layouts and two meanings of alpha.
  That is the inconsistency to remove.
- Nothing but dunstkreis' aerial apply pass can read a depth buffer. There is no rasterizer anywhere on the site.
- Recommended: a written frame contract that every pass follows (breaking, before 1.0), a small umbrella package
  `@himmelszelt/himmelszelt` that owns the cross-package glue and two composers, and inside it a fused "fast" path built
  from the packages' WGSL snippets.
- Sub-millisecond at 2560x1440: realistic for air, stars and a small Moon (about 0.35 to 0.45 ms **E**); at risk with
  clouds, which today cost more than the whole budget alone. It needs a cloud path that does not exist yet.

## 1. As-is pipelines

### 1.1 The hero (`site/src/components/hero/hero.ts`, drawn through `createStarsRenderer`)

W x H is the canvas in device pixels. "UNIT" is EV100 = -log2(1.2), where the exposure is 1 and a pass writes plain cd/m²
(`renderer.ts:61-62`, `hero.ts:42-43`).

```
CPU per frame
  skyAt(jd, place, model)           sternzeit + dunstkreis ray traces + nachtgestirn orientation   renderer.ts:72-133
  exposure policy                   guess, veiling glare, low light, adaptation                     renderer.ts:499-534
  refractionTable(moon, bend, through)                                                              renderer.ts:583-585
  layeredSky(weather), routeTrails, aircraft projection, stand-in cloud light                       hero.ts:321-405

GPU, encoder "sternwarte:stars"
  [on Sun, Moon or height change]  dk skyView 128x256 rgba16f, moonView 128x256, metering buffer   sky.ts:676 (reported)
  P1 dk sky            -> background  rgba32float WxH   cd/m2, linear, alpha 1                      renderer.ts:351-363, 610
  P2 dk ground grid    -> its own texture (optional)                                                renderer.ts:611-620
  P3 sh lines*, bin (3 dispatches), deep*, halo down/up, compose
                       -> composed    rgba32float WxH   cd/m2, background added                     renderer.ts:638
  P4 ng moon           -> exposed     rgba16float WxH   exposed (ev100), white balanced, linear     renderer.ts:640
  over(encoder, exposed, target, light)                                                             hero.ts:366
  P5 site planes       -> staged      rgba16float WxH   exposed, linear                             hero.ts:398-423
  P6a voxel model:   gw update (maps, voxels on change), high sheet WxH rgba16f, deep march 0.5,
                     march at `scale` -> clouds + cloudsDepth rgba16f, compose over `staged`
                       -> marched     rgba16float WxH   exposed, linear, alpha 1                    hero.ts:439-468
  P6b layered model: gw update (map bakes on change), [god rays], layers march at `scale`,
                     high sheet WxH, compose without background
                       -> marched     rgba16float WxH   exposed, premultiplied, alpha = transmittance  hero.ts:470-495
  P7 site tone       voxelTone(marched) or weatherCompose(staged * a + marched), x 2^-darker, tone curve
                       -> target      rgba16float canvas (or an offscreen one)                      hero.ts:498-521
  submit
  P8 [no half float canvas] copy offscreen -> rgba8unorm canvas, own submit                         lab.ts:548-566

GPU, after the frame
  P9  hd meter on `composed` (stride to 256 texels) + readHistogram mapAsync, result used next frame   renderer.ts:646-661
  P10 dk meteredEV100 mapAsync, when jd, height or the Moon switch changed                             renderer.ts:662-671

* lines only with constellations (none in the hero), deep only below a 30 degree field of view.
```

Per pass:

| Pass | Owner | Reads | Writes | Format, size | Units | Re-runs |
|---|---|---|---|---|---|---|
| skyView, moonView, metering | dunstkreis | transmittance, multiscattering | 2 tables, 1 buffer | rgba16f 128x256 each | cd/m² (scaled) | on Sun, Moon, height change |
| sky | dunstkreis | skyView, moonView, metering rows | background | rgba32f WxH | cd/m², EV UNIT | every frame |
| ground grid | dunstkreis | background | own texture | float WxH | cd/m² | every frame, optional |
| bin, halo, compose | sternenheer | catalog, air texture, Milky Way, background | composed | rgba32f WxH; tiles, splats, halo chain | cd/m², EV UNIT | every frame (rebinned every frame, reported `stars.ts:1116-1272`) |
| moon | nachtgestirn | maps, tables, composed | exposed | rgba16f WxH | cd/m² x exposure | every frame, whole frame dispatched (reported `moon.ts:843`) |
| planes | site | exposed, photo | staged | rgba16f WxH | exposed | every frame |
| clouds (voxel) | gewoelk | voxel grids, maps, staged | clouds, cloudsDepth at scale; marched WxH | rgba16f | exposed by CPU-dimmed inputs, `ev100: UNIT` | every frame; rebuild on change |
| clouds (layered) | gewoelk | layer maps, high map | layers, layerDepth at scale; highSheet WxH; marched WxH | rgba16f | exposed by `ev100` | every frame; bakes on change |
| tone | site | marched (+ staged) | canvas | rgba16f WxH | display | every frame |
| meter | helldunkel | composed | histogram buffer, readback | 2048 bins | cd/m² | every metered frame |

Who owns what: the two rgba32float textures and `exposed` belong to `createStarsRenderer` (`renderer.ts:478-493`), `staged`
and `marched` to the hero (`hero.ts:306-309, 398-401`), `clouds`, `cloudsDepth`, `highSheet` to gewoelk. At 2560x1440
that is 2 x 56 MiB + 4 x 28 MiB = about 225 MiB of full-frame intermediates (**E**, computed from the formats), before
sternenheer's halo chain and tiles.

What the hero does not do, although the libraries could: the clouds are lit by a stand-in, not by dunstkreis.
`sunlightAt`, `OVERHEAD`, `PALE`, `GROUND_ALBEDO`, `lit` come from `site/src/components/gewoelk/lab/weather.ts`
(`hero.ts:20-32, 378-385`); no `atmosphere`, no aerial perspective volume and no environment reach the cloud pass. The
meter reads the frame before the clouds, so the hero darkens the frame by a guessed number of stops (`hero.ts:386-396`).
The Sun's veil is drawn by the sky pass behind the clouds, where dunstkreis' own documentation says to turn it off and
add it after whatever hides the Sun (reported `sky.ts:82`).

### 1.2 The other multi-package figures

| Figure | Chain | Who exposes | Who tone maps | Clouds' light | Exposure from |
|---|---|---|---|---|---|
| dunstkreis figures | sky -> canvas | sky pass | sky pass | n/a | GPU metering buffer, no readback |
| gewoelk chapter (`gewoelk/clouds.ts:204-262, 480-570`) | sky (rgba32f, with aerial volume) -> ground grid -> voxel clouds -> canvas | cloud pass | cloud pass (`toneMap: display.toneCurve`) | dunstkreis: `atmosphere` (transmittance table), aerial volume, ambient from the cube map's SH read back (`clouds.ts:674-675`) | `sky.meteredEV100()` + `sunIlluminance()` readbacks (`clouds.ts:526`) |
| sternenheer Stars | sky -> stars -> moon -> canvas | Moon pass | Moon pass | n/a | helldunkel meter readback + site policy |
| nachtgestirn Moon (`nachtgestirn/renderer.ts:736-764`) | sky -> [ground] -> moon -> canvas | Moon pass | Moon pass | n/a | `meteredEV100()` readback |
| scene (`scene/scene.ts`) | cube map + SH + Sun -> ray traced solids -> canvas | scene shader | scene shader (own `toneMap`, own blue noise, own veil, own god rays) | n/a | caller |
| hero | 1.1 | Moon pass (sky and stars at UNIT), cloud pass a second time | site shader (`labToneMap`) | site stand-in | meter readback + site policy + `darker` |

The differences are the inconsistency:

1. **The last pass differs per figure**: sky, cloud, Moon, scene or a site shader finishes the frame. So every pass
   carries `toneMap`, `headroom`, `dither`, `whiteBalance`, and the caller must know which one is last.
2. **Exposure is applied at different points**: at the sky (dunstkreis figures), at the Moon (stars and hero), at the
   clouds (gewoelk chapter), and in the hero twice in two ways: the voxel model gets `ev100: UNIT` with every
   illuminance multiplied by the exposure on the CPU (`hero.ts:436-448`), the layered model gets `ev100` itself
   (`hero.ts:491`).
3. **The clouds' light has two sources**: dunstkreis in the gewoelk chapter, a hand-tuned stand-in in the hero.
4. **Three camera descriptions**: `inverseViewProjection` + `projectionDistance` inside each pass' own uniform
   (dunstkreis, gewoelk, sternenheer, nachtgestirn), `LabView` (`gewoelk/lab/view.wgsl:6-33`), and eye, forward, right,
   up, tan(fov/2) in the scene (`scene.comp.wgsl:13-21`).
5. **Float formats**: the sky and stars go through rgba32float because cd/m² of the Sun's disc does not fit a half
   float; everything after the Moon is rgba16float.

## 2. Implicit contracts today

`!` marks a mismatch with the others.

| Contract | dunstkreis | sternenheer | nachtgestirn | gewoelk voxel | gewoelk layered | helldunkel | rundbild | site scene |
|---|---|---|---|---|---|---|---|---|
| Pixel to ray | `dkProjectRay(ivp, ndc, d)`, pixel centers, y down (`sky.comp.wgsl:431-440` reported) | same, bundled (`stars.wgsl:130-134` reported) | same, bundled (`moon.comp.wgsl:696-700` reported) | same, bundled | same | n/a | cube directions | ! own basis and fov |
| Camera storage | in `DkSkyParams` | in `shParams` | in `ngParams` | in `GwParams` | in `GwParams` | n/a | n/a | in `Params` |
| Projections | rectilinear to stereographic, no orthographic | same | same | same | same | n/a | n/a | ! rectilinear only |
| Eye position | height only | none | none | height + `observerKm` drift | height + `observerKm` | n/a | n/a | ! eye in scene units |
| View translation | must be left out (`camera.wgsl:5-7`) | same | same | same | same | n/a | n/a | has one |
| Units out | cd/m² x exposure | cd/m² x exposure | cd/m² x exposure | cd/m² x exposure | cd/m² x exposure | exposed in | cd/m² (cube) | cd/m² x exposure |
| Exposure default | `ev100` 14 | ! `ev100` -6, plus `displayEV100` | `ev100` 14, plus `exposureCompensation` on the disc | `ev100` 14 | `ev100` 14 | helpers | n/a | caller |
| Color space | linear Rec.709 | same | same | same | same | same | same | same |
| `toneMap` default | "neutral" | "neutral" | ! `false` | "neutral" | "neutral" | n/a | n/a | "neutral" |
| `format` default | required | required | ! rgba16float | required | required | rgba16float only (bloom) | rgba16float | by target |
| Reads a background | ! no, writes every pixel | yes, adds it (`background` default true) | yes, adds it (! default false) | yes, `bg * T + L` (default true, throws without one) | yes or no | n/a | n/a | optional |
| Alpha without background | 1, or disc coverage with `discAlpha` | ! 0 | ! coverage of the disc | transmittance | ! transmittance times ground shadow, murk and rain (`layers.comp.wgsl:580-610` reported) | n/a | n/a | 1 |
| Air on light from behind | owns it: `airTable`, `airTransmittance`, `refractionAngle` on the CPU | reads dunstkreis' air texture (256x5 rgba32float) per star, Milky Way without the bend | ! reads a CPU `refractionTable` of 32 entries made by the caller from dunstkreis' CPU traces | none: the caller's background is already through the air | none | n/a | n/a | n/a |
| Air in front (aerial) | froxel volume + lookup + apply pass with depth | n/a | n/a | volume if passed, else `exp(-d/60 km)` into the background | ! `exp(-d/90 km)` into `horizonLuminance`, no volume option | n/a | n/a | own haze |
| Depth or distance in | ! apply pass only (`texture_depth_2d`) | none | none | none | none | none | n/a | traces its own |
| Distance out | n/a | n/a | n/a | internal `cloudsDepth`, no getter | `layers.depth` | n/a | n/a | n/a |
| Hidden by | n/a | `horizonZ`, one `occluder` cone, air's `shows` | `horizonZ`, refraction horizon | planet sphere | planet sphere | n/a | n/a | n/a |
| Dither | blue noise, only when tone mapped | blue noise | ! `hdDither`, not blue noise (reported) | blue noise, only when tone mapped | same | n/a | n/a | ! own blue noise texture |
| HDR out | `headroom` with a float target | `headroom` + `knee` | `headroom` | `headroom` | `headroom` | curves take `headroom` | n/a | `headroom` |
| `update` | `update(params, encoder?)` writes at once | ! `update` only assigns, written at `encode` | writes at once | `update(params, encoder?)` | ! `update(params, encoder)` required | n/a | n/a | n/a |
| `encode` extras | ! none (no `timestampWrites`) | `{ background, timestampWrites }` | `{ background, timestampWrites }` | `{ background, aerialPerspective, timestampWrites }` | `{ background, timestampWrites: { march, high, compose } }` | `(encoder, source, target)` | `(encoder, source)` | `(encoder, target, options)` |
| Quality | none, one texture config | `tileSize`, `capacity` | `samples`, thresholds | flat dials | ! `quality: "medium"` | n/a | n/a | n/a |
| `/wgsl` subpath | yes | (reported: entry file exists) | (reported: entry file exists) | ! no, `wgsl` namespace in "." (`package.json:25-30`) | same | yes | yes | n/a |

What is consistent and good: one ray function, ENU everywhere, cd/m² and lux everywhere, one exposure formula
`1 / (1.2 * 2^EV100)`, binding-free prefixed snippets, storage-texture compute passes with the same accepted formats.
The contract is 80 % there. It is unwritten, and the remaining 20 % (who exposes, who finishes, what alpha means, where
the camera lives, depth) is exactly what composition needs.

## 3. Blockers and smells

### 3.1 Duplicated work per frame

1. **The ray, five to seven times per pixel.** sky, ground grid, stars compose, Moon, voxel or layered compose, high
   sheet and the site's `weatherCompose` (`weather.comp.wgsl:26`) each unproject the same pixel; with a bent projection
   that is two unprojections, a square root and a normalize each (`camera.wgsl:19-35`).
2. **A full-size float read and write per stage.** Stars compose, Moon, planes, cloud compose and tone each do little
   more for most pixels than `textureLoad` the previous frame and `textureStore` it again. The Moon pass dispatches the
   whole frame and copies the background through for every pixel off the disc (reported `moon.comp.wgsl:729-732, 835`).
   A tone curve as a pass of its own is 0.023 ms at 1080p (**M**, `helldunkel/bench.json`), so each such stage is of
   that order plus its own work; six of them at 1440p is roughly 0.25 to 0.4 ms of pure copying (**E**).
3. **rgba32float twice at full size** (`renderer.ts:436-444`), needed only because the Sun's disc in plain cd/m²
   overflows a half float. Pre-exposed light fits rgba16float, as the frame after the Moon pass already shows.
4. **The air towards the Moon is traced on the CPU every frame.** `skyAt` calls `through` and `bend` several times
   (`renderer.ts:85-94`), the hero again (`hero.ts:376-377`), and `refractionTable` up to 32 bends and 32
   transmittances, each a 200-step trace (reported `refraction.ts:180-198`, `orientation.ts:187-262`). From the measured
   8.8 ms for the 256 rays of `airTable` (**M**, `FACTS.md:217`), that is roughly 1 to 3 ms of CPU per frame (**E**),
   more than the GPU frame. The stars read the same air from a texture; the Moon should too.
5. **Stars are rebinned every frame**, although the bins change only with the camera, the time and the catalog; and by
   day the whole pass runs for stars far below the threshold.
6. **Bind groups made per frame** in the hero (`hero.ts:411-420, 514-517`), in the layered compose (reported
   `layered.ts:331-352`) and in sternenheer and nachtgestirn (reported).
7. **The high sheet at full resolution with 15 trilinear samples per pixel**, into its own full-size rgba16float
   (reported `highsheet.comp.wgsl`, perf review memory).

### 3.2 Ordering constraints nobody states

- The sky must be first (it reads no background), the Moon must come after the stars (it adds over them and the stars
  need its `occluder` cone to leave a hole, `renderer.ts:568`), clouds after both, the tone curve last.
- The Sun's veil belongs after the clouds, with the clouds' transmittance towards the Sun. Today it is under them.
- The meter must see the clouds. Today it cannot, hence `darker`.
- White balance must be applied exactly once, "by the pass that finishes the frame" (`clouds.ts:541-542`,
  `renderer.ts:226-228`): a rule the caller has to know.
- `update()` before `encode()`, and for the sky pass either in the frame's encoder or it submits on its own.

### 3.3 What cannot work with a depth buffer

- **Clouds**: no march takes a depth or a per-pixel far distance; rays end at the planet (reported
  `clouds.comp.wgsl:381`, `layers.comp.wgsl:415`). A mountain cannot stand in front of a cloud. The up-rez is one
  bilinear tap or four, not depth aware (`compose.comp.wgsl:68`), so a low-resolution march would bleed over geometry
  edges.
- **Stars and Moon**: no depth mask. Over a rendered scene they would add their light onto the geometry.
- **Sky**: writes every pixel, cannot skip geometry, cannot be the background of a scene without a mask.
- **Eye position**: the passes know a height and a drift in km, not a world position. A scene needs a stated mapping
  from its units and origin to "km east, north, up of the ground under the origin". Only the aerial apply pass has
  `metersPerUnit` (reported `sky.ts:868`).
- **Aerial volume**: froxel rays ignore `projectionDistance` (reported `aerialvolume.comp.wgsl:33-40`). Fine for a
  rasterizer, wrong under the hero's bent projection.
- **Shadows and light out**: no cloud shadow is exported for geometry; the voxel compose darkens "the ground" of the
  background itself, and the layered model folds its ground shadow into alpha. The Sun's and Moon's illuminance at the
  ground exist on the GPU (`SkyPass.lightBuffer`, `pass.ts:247`), but its layout is not a documented contract and the
  site reads it back instead.
- **IBL**: dunstkreis' cube pass and rundbild's irradiance exist and work (`dunstkreis/atmosphere.ts:331-359`), but the
  cube holds the clear sky only: no clouds, no Moon. Specular prefiltering is pending.
- **Compute only**: every pass needs a storage-bindable target. A rasterizer's HDR target can have that usage once
  resolved (no MSAA), but a `bgra8unorm` canvas needs a device feature. That is fine for the sky if one finish pass ends
  in a render pass or a copy.

### 3.4 What forces full resolution

- The Sun's disc edge, the horizon line and stars need full resolution; the sky's gradient does not (it is one table
  lookup either way, so there is little to gain).
- The high sheet and the voxel model's `sheets` are read at full size in their own pass or in compose.
- Nothing is reused over time. There is no history, no reprojection (reported `layers.comp.wgsl:92`), so every frame
  pays the full march.

### 3.5 Readbacks

`readHistogram` each metered frame, `meteredEV100`, `sunIlluminance`, `ibl.readSH` on change. Each is a submit, a
`mapAsync` and a frame of latency, and each makes a second frame necessary (`requestRender` after the promise). The GPU
already holds all of these values in buffers (`lightBuffer`, the meter's `result`, `ibl.sh`).

### 3.6 Coupling hidden in the site

| What | Where | What it really is |
|---|---|---|
| `skyAt` | `sternenheer/renderer.ts:72-133` | the bridge from sternzeit to every pass' inputs: the missing "ephemeris to frame" function |
| exposure policy | `renderer.ts:499-534`, `hero.ts:386-396` | auto exposure with glare, low light, adaptation, clouds |
| stand-in cloud light | `gewoelk/lab/weather.ts`, `hero.ts:366-405` | the missing link from dunstkreis' light to gewoelk's inputs |
| `labToneMap`, `voxelTone`, `weatherCompose` | `gewoelk/lab/*.wgsl` | the missing finish pass |
| `LabView`, `cameraBasis`, `project` | `gewoelk/lab/view.wgsl`, `dunstkreis/skycamera.ts` | the missing shared camera |
| pass rebuild keys, "keep drawing the old pass until the new one is made" | `renderer.ts:346-435`, `hero.ts:232-273` | pass lifecycle management |
| maps by zoom (`moonMapsForDisc`, `mapForPixel`) | `renderer.ts:143-173` | level of detail policy |

Around 700 lines of renderer plus 560 of hero are what a user would have to write today to get the whole sky.

## 4. Cost budget

### 4.1 Today, from existing measurements

All measured on the RX 7900 XT under RADV, Chromium, timestamp queries, 2026-11-21 unless noted. The dunstkreis,
helldunkel, rundbild and sternenheer files are marked provisional in `site/FACTS.md` (GPU not idle). Passes of a quarter
millisecond vary twofold, differences under 15 % are noise (`packages/dunstkreis/research/README.md:272-276`).

Scaling assumption for the extrapolation: a pass that touches every pixel scales with the pixel count, 2560x1440 being
1.78 times 1920x1080. Where two resolutions were measured I interpolate between them. Table builds do not scale.

| Pass | Measured | At | Source | At 2560x1440 |
|---|---|---|---|---|
| dk tables (transmittance + multiscattering) | 0.99 ms | once per model | **M** `dunstkreis/bench.json` | 0.99, once |
| dk skyView + meter | 0.21 ms | 128x256, on Sun change | **M** bench.json | 0.21 on change; twice with moonlight **E** |
| dk sky pass (aureole, dither, auto exposure) | 0.175 / 0.670 ms | 1080p / 2160p | **M** bench.json | 0.30 **E** |
| dk sky pass, `aureole: false` | 0.061 ms | 1080p | **M** bench.json | 0.11 **E** |
| dk aerial volume / apply | 0.10 to 0.13 / 0.036 to 0.046 ms | 32³ / 1080p | **M** `FACTS.md:214` | 0.10 to 0.13 on camera change / 0.07 **E** |
| dk cube map, all mips, 8 samples | 0.36 ms | 512 a face | **M** bench.json | 0.36 on change |
| sh chapter sky (two catalogs, halo, 2K map, air) | 0.218 ms | 2560x1440 | **M** `FACTS.md:467` | 0.218 **M** |
| sh of which bin / halo / compose | 0.028 / 0.029 / 0.077 ms | 1080p | **M** `FACTS.md:466` | 0.04 / 0.05 / 0.14 **E** |
| sh catalog alone, no halo | 0.044 ms | 1080p | **M** `sternenheer/bench.json` | 0.07 **E** |
| sh deep stars added | 0.65 ms | 1080p, 2.42 M stars | **M** bench.json | about 0.7 **E** |
| ng Moon, defaults, disc 162 px | 0.057 ms | 1080p | **M** `nachtgestirn/bench.json` | 0.10 **E** |
| ng Moon in the stars figure | 0.032 to 0.038 ms | figure size not stated | **M** `FACTS.md:510` | n/a |
| ng Moon, disc 1303 px | 0.37 to 0.42 ms | 1080p | **M** bench.json | not a sparse case |
| gw voxel march | 1 to 2 ms; "about 0.3" at half scale | resolution not stated | **M** memory notes of 11-21 and 11-04 | unknown |
| gw voxel rebuild | 21 to 27 ms | 256x256x64 | **M** `gewoelk/README.md:146` | on change |
| gw layered march | 0.8 to 1.9 ms | 960x540 rays | **M** perf review 11-23 | 1.4 to 3.4 at half size (1280x720 rays) **E** |
| gw high sheet read | 0.08 to 0.115 ms | 1140x642 | **M** perf review | 0.40 to 0.58 **E** |
| gw high sheet bake / layer maps bake | 6.2 / 2.4 ms | 2048² / 3 maps | **M** perf review | on change; every frame while it evolves (finding F1) |
| gw god rays | +0.04 to 0.1 ms | not stated | **M** plan memory | n/a |
| gw compose, up-rez | not measured | | | 0.06 to 0.10 **E** (two float reads, one write) |
| hd tone curve as a pass | 0.023 / 0.168 ms | 1080p / 2160p | **M** `helldunkel/bench.json` | 0.06 **E** |
| hd bloom | 0.065 / 0.436 ms | 1080p / 2160p | **M** bench.json | 0.16 **E** |
| hd meter, every texel | 0.44 ms | 512 cube | **M** bench.json | about 0.02 at 256² **E** |
| rb SH + irradiance | 0.029 ms | 512 cube | **M** `rundbild/bench.json` | on change |
| site planes, site tone | not measured | | | 0.05 each **E** |

The hero at 2560x1440 with the layered model at half size, summed: sky 0.30 + stars 0.22 + Moon 0.10 + planes 0.05 +
march 1.4 to 3.4 + sheet 0.4 to 0.6 + compose 0.08 + tone 0.06 + meter 0.02 = **about 2.6 to 4.8 ms (E)**. The clouds
are 70 to 85 % of it. There is no measurement of the hero as a whole; its status line shows the march only
(`hero.ts:281-284`).

Memory at 2560x1440 (**E** from formats, except where measured): frame intermediates about 225 MiB (section 1.1);
sternenheer 58 MiB at that size (**M** `FACTS.md:467`); dunstkreis tables under 1 MiB (**M**); the Moon's 512 maps
2.1 MiB (**M** `FACTS.md:354`); gewoelk's high sheet 74.7 MiB at a 2048 map (**M** perf review), the voxel model 118 MB
or 292 MB with keyframes (**M** memory of 11-21). Roughly 400 to 500 MiB for a sky. The perf review's F2 + F4 + F5 take
the sheet from 74.7 to 5.3 MiB.

### 4.2 A sparse tier under 1 ms at 2560x1440

Configuration: air, one 2.5D cloud layer plus cirrus, the bright star catalog, a small Moon, no deep stars, no relief
shadows, no shimmer, no bent rays per pixel.

| Pass | Budget | What it must do | Basis | Risk |
|---|---|---|---|---|
| Tables on change (skyView, moonView, air texture, cloud light) | 0.02 amortized | rebuild only when the Sun has moved by more than a threshold; at a clock's speed that is every few seconds | skyView 0.21 **M**; amortization **E** | low; **fails under time lapse**, where it is 0.2 to 0.4 every frame |
| Star bin | 0.04, 0 by day | skip when the brightest star times the exposure is under the cut-off; rebin only on camera or time change | 0.028 at 1080p **M** | low |
| Clouds, one layer | 0.30 | march at a quarter of the width and height (640x360, a sixteenth of the pixels), one layer, at most 32 steps, the Sun's light from a baked light map (one read instead of six sun samples), no rain, no detail noise far away | layered march scaled to 640x360: 0.36 to 0.84 as it is (**E** from **M**); L1 gives 24 to 32 %, one layer instead of three and baked light the rest (**E**) | **high**: unbuilt, and a quarter-size march needs a careful up-rez |
| One fused full-size pass: ray, sky lookup (+ Moon's), Sun disc, stars from tiles, Milky Way, Moon disc by a cone test, cirrus from a lit map (1 or 2 taps), cloud up-rez (4 taps), air in front of the clouds, exposure, tone curve, dither, write the canvas | 0.40 | one ray, no intermediate texture, one write | sky without aureole 0.11 + stars compose 0.14 + Moon about 0.03 + tone 0.06, minus three redundant read and write stages (**E** from **M**) | medium: the aureole march within 20 degrees of the Sun cost 0.11 of 0.175 ms at 1080p (**M**) and must become a lookup |
| Halo | 0 or 0.05 | off in this tier, or only at night | 0.029 at 1080p **M** | low |
| Meter | 0 | the sky's analytic metering buffer on the GPU, corrected by the clouds' mean transmittance; no readback | exists in dunstkreis | low |
| **Sum** | **0.76 to 0.81** | | | |

Honest verdict:

- **Air + stars + small Moon: realistic.** Even as three separate passes today they sum to 0.43 ms without the aureole
  (0.11 **E** + 0.218 **M** + 0.10 **E**). Fused, 0.35 to 0.45 ms is a safe estimate.
- **Cirrus: realistic if its light is baked** into the map when the Sun moves. As it is (15 samples per pixel at full
  size) it alone costs 0.4 to 0.6 ms (**E**). At half size with F4 and F5 it is about 0.1 ms (**E** from the review's
  measured factors).
- **The cloud layer is the risk.** The layered march costs 0.8 to 1.9 ms for 0.52 M rays (**M**), which is 1.5 to
  3.7 µs per thousand rays; 0.30 ms buys 230,000 rays at half that cost. That means a quarter-size march and a march
  about twice as cheap per ray. Both are plausible, neither is measured. A third way out is to reuse rays over time
  (march a quarter of the low-resolution pixels a frame and reproject), as Nubis does; that halves the budget again but
  adds a history texture and conflicts with "render on demand" unless a static view is allowed to converge over a few
  frames.
- **Time lapse breaks the amortization.** At "an hour a second" the tables are rebuilt every frame. The budget then
  needs a cheaper skyView (smaller table for this tier) or a statement that the 1 ms holds at a clock's speed.
- **Per-frame CPU must go first.** The CPU traces in section 3.1 item 4 cost more than this whole GPU budget.
- My expectation for a first fused version: **0.8 to 1.2 ms** with clouds, under 0.5 ms clear or at night. Under 1 ms
  with clouds after the cloud work, not before.

## 5. Design options

Common to all: the two integrations.

**Ray-marched frame** (everything is sky): tables on change -> sky and bodies -> clouds -> finish. Output a storage
texture or the canvas.

**Rasterized frame**: the engine owns color (rgba16float, scene-linear, resolved) and depth.

```
on change   tables, aerial volume (camera), cloud shadow map (Sun or clouds), sky cube + SH (amortized)
engine      opaque geometry, lit by lights.sun / lights.moon (lux, apparent direction), IBL from the cube and SH,
            times cloud shadow from a snippet in its own fragment shader
sky fill    where depth is the clear value: air, Sun, stars, Moon
aerial      where depth is geometry: color * T + inscatter                         (exists: createAerialPerspectivePass)
clouds      march at low size with each ray ended at the scene's depth, depth-aware up-rez, color * T + L
engine      transparents, then finish: bloom, veil, white balance, tone curve, dither
```

The three middle steps can be one full-size compute pass that reads color, depth and the low-size clouds.

### (a) Conventions only

A document `FRAME.md` (and a site page) fixes: the camera uniform layout, pre-exposed scene-linear rgba16float as the
frame's format, units, alpha, order, one finish. No new package; two recipes on the site.

```ts
import { precomputeAtmosphere, createSkyPass, cameraData, createAirTexture } from "@himmelszelt/dunstkreis";
import { createStarsPass, loadCatalog } from "@himmelszelt/sternenheer";
import { createMoonPass } from "@himmelszelt/nachtgestirn";
import { createLayeredCloudPass } from "@himmelszelt/gewoelk";
import { createDisplayPass } from "@himmelszelt/helldunkel";
import { sun, moon, stars as catalogMath } from "@himmelszelt/sternzeit";

const luts = await precomputeAtmosphere(device);
const frame = { camera: device.createBuffer({ size: 128, usage: UNIFORM | COPY_DST }), ev100: 14 };
const sky = await createSkyPass(device, { luts, output: "scene" });
const starsPass = await createStarsPass(device, { catalog: await loadCatalog(), output: "scene" });
const moonPass = await createMoonPass(device, { output: "scene" });
const clouds = await createLayeredCloudPass(device, { quality: "low", output: "scene", atmosphere: luts });
const display = await createDisplayPass(device, { format: canvasFormat, toneMap: "neutral" });

function draw(time: Date, place: Place, view: View) {
    device.queue.writeBuffer(frame.camera, 0, cameraData(view));
    const sunDirection = sun.direction(time, place), moonDirection = moon.direction(time, place);
    sky.update({ ...frame, sunDirection, moonDirection, observerHeightM: place.heightM });
    starsPass.update({ ...frame, skyRotation: catalogMath.horizontalMatrix(time, place), air: sky.air });
    moonPass.update({ ...frame, direction: moonDirection, air: sky.air /* orientation, phase: 6 more lines */ });
    clouds.update({ ...frame, sunDirection, lights: sky.lightBuffer, weather: "fair" });
    const encoder = device.createCommandEncoder();
    sky.encode(encoder, hdr);                 // writes every pixel
    starsPass.encode(encoder, hdr);           // adds in place
    moonPass.encode(encoder, hdr);            // adds in place, its bounding box only
    clouds.encode(encoder, hdr, { aerialPerspective: sky.aerialPerspective });   // over, in place
    display.encode(encoder, hdr, context.getCurrentTexture(), { veil: sky.veil });
    device.queue.submit([encoder.finish()]);
}
```

- For: no new package, the independence rule untouched, every recipe line is visible and teachable (a chapter in itself).
- Against: the user still writes 40 to 80 lines and the ephemeris glue; tiers are the user's problem; the passes stay
  separate, so the copy-through cost stays and the sparse tier misses 1 ms. A rasterized scene still needs depth support
  in each pass. "In place" needs read-write storage, which WebGPU does not have for rgba16float, so each pass still
  ping-pongs between two textures or blends in a render pass.

### (b) Umbrella package `@himmelszelt/himmelszelt`

Depends on all seven, the only place with cross dependencies. Owns the glue that sits in the site today.

```ts
import { createSky } from "@himmelszelt/himmelszelt";

const sky = await createSky(device, {
    quality: "fast",                 // "fast" | "balanced" | "full", or dials per part
    clouds: "layered",               // "layered" | "voxel" | false
    stars: true, moon: true,
    display: { format: navigator.gpu.getPreferredCanvasFormat(), toneMap: "neutral", headroom: 1 },
});

function frame() {
    sky.update({
        time: new Date(),                                   // or a Julian day
        place: { latitude: 52.4, longitude: 13.06, heightM: 40 },
        weather: "fair",                                    // a preset name, or gewoelk's weather object
        camera: { inverseViewProjection, projectionDistance: 0 },
        exposure: "auto",                                   // or { ev100: 14 }
    });
    const encoder = device.createCommandEncoder();
    sky.encode(encoder, context.getCurrentTexture());       // the ray-marched integration: all of the frame
    device.queue.submit([encoder.finish()]);
    if (sky.pending) requestAnimationFrame(frame);          // adapting, loading, converging
}

// The rasterized integration, same object:
sky.update({ time, place, weather, camera: { inverseViewProjection, positionM: eye, metersPerUnit: 1 } });
scene.render(encoder, color, depth, { sun: sky.lights.sun, moon: sky.lights.moon, environment: sky.environment,
                                      cloudShadow: sky.cloudShadow });
sky.encodeOver(encoder, { color, depth });                  // sky fill, aerial perspective, clouds against depth
sky.encodeDisplay(encoder, color, context.getCurrentTexture());
```

- For: the simple API the owner asks for; tiers, level of detail, pass lifecycles and exposure policy have one home;
  the hero shrinks to its controls.
- Against: if it only chains today's passes, it inherits their cost and the sparse tier misses 1 ms. It is the largest
  API to keep stable, and a tempting place for everything.

### (c) Fused path from WGSL building blocks

Each package exports, besides its pass, a **part**: its GPU resources, a WGSL chunk of binding declarations generated
for a given group and first binding, and one binding-free function with a fixed signature. A composer concatenates the
parts into one or two compute shaders.

```ts
import { skyPart, precomputeAtmosphere } from "@himmelszelt/dunstkreis";
import { starsPart } from "@himmelszelt/sternenheer";
import { moonPart } from "@himmelszelt/nachtgestirn";
import { cloudLayerPart, cirrusPart } from "@himmelszelt/gewoelk";
import { displayPart } from "@himmelszelt/helldunkel";
import { composeFrame } from "@himmelszelt/himmelszelt";    // or 60 lines of one's own

const luts = await precomputeAtmosphere(device);
const parts = [
    skyPart(device, { luts, aureole: "table" }),             // dkSkyAt(ray) -> radiance, transmittance to space
    starsPart(device, { catalog, halo: false }),             // shStarsAt(pixel, ray) -> radiance behind the air
    moonPart(device, { maps: "512" }),                       // ngMoonAt(ray) -> radiance, coverage
    cirrusPart(device, { mapSize: 1024 }),                   // gwCirrusAt(ray) -> radiance, transmittance, distance
    cloudLayerPart(device, { scale: 0.25 }),                 // own low-size march; gwLayerAt(uv) for the up-rez
    displayPart({ toneMap: "neutral", dither: true }),       // hdDisplay(exposed) -> encoded
];
const frame = await composeFrame(device, parts, { format: canvasFormat, depth: false });

frame.update({ camera, ev100, sunDirection, moonDirection, skyRotation, weather });   // plain inputs, as today
const encoder = device.createCommandEncoder();
frame.prepare(encoder);        // what each part must rebuild: tables, bins, bakes, the low-size march
frame.encode(encoder, context.getCurrentTexture());        // one full-size pass
```

The generated full-size shader is, in essence:

```wgsl
let ray = dkCameraRay(camera, pixel);
var light = dkSkyAt(ray);                                   // .rgb inscatter, .a unused
let air = dkAirTowards(ray);                                // transmittance and bend for what lies behind the air
light.rgb += air.rgb * (shStarsAt(pixel, ray) + ngMoonAt(ray).rgb + dkSunDisc(ray));
light = hzOver(gwCirrusAt(ray), light);
light = hzOver(gwLayerAt(uv, depthKm), light);              // with the air in front of the cloud
textureStore(target, pixel, hdDisplay(light.rgb * camera.exposure));
```

- For: one ray, one write, no intermediates: the only way to the sparse budget. The raster variant is the same shader
  with `depth: true` (reads color and depth, writes color). Packages stay independent: a part has no import of another
  package, only a signature.
- Against: shader permutations to compile and test (parts x tiers x depth); a WGSL "linker" contract (binding
  numbering, prefixes, a shared camera struct) that is harder to keep stable than a TypeScript API; full-quality paths
  (voxel march, Moon with relief shadows, deep stars) do not fuse well and stay separate passes anyway.

### (d) My proposal: contract first, composer in the umbrella, fused where it pays

The three are not alternatives but layers:

1. **The frame contract** of (a), written down and followed by every pass. This is the breaking part.
2. **Passes keep existing** and gain `output: "scene"`, a depth input and a shared camera buffer. They are the
   "full" tier and what a single-package user takes.
3. **Parts** of (c) for the cheap things only: sky lookup, air towards a body, stars from tiles, a small Moon, cirrus,
   cloud up-rez, display. Seven functions, not a general linker.
4. **The umbrella** of (b) owns `createSky`, the ephemeris bridge, exposure policy, level of detail, and one composer
   that picks per tier: "fast" builds the fused pass from parts; "balanced" and "full" put separate passes for clouds,
   deep stars and a large Moon before the same fused final pass, which then reads their layers. So there is always
   exactly one full-size composing pass, and it is the only one that knows about depth and display.

Tiers:

| | fast | balanced | full |
|---|---|---|---|
| Air | skyView lookup, aureole from a table | + aureole march, refraction rows | + supersampled horizon, aerial volume |
| Stars | bright catalog, no halo | + faint catalog, halo, Milky Way 2K | + deep stars, twinkle, 4K or 8K map |
| Moon | fused, 512 maps, 1 ray | pass in its bounding box, 1K, 4 rays | relief, shadows, shimmer |
| Clouds | one layer at 1/4, baked light, cirrus baked | layered x3 at 1/2 or voxel at 1/2 | voxel at 1, god rays, keyframes |
| Finish | tone curve, dither | + veil, auto exposure | + bloom |

Weather and time: the packages keep plain inputs. `sky.update({ time, place, weather })` in the umbrella calls
sternzeit (today's `skyAt`), reads dunstkreis' light buffer for the clouds, and resolves a weather name through
gewoelk's `WEATHER` and `layeredSky`. A user who has their own ephemeris passes `sunDirection` and the rest instead of
`time` and `place`.

## 6. Recommendation

**Option (d).** Reasons:

- The sub-millisecond tier needs fusion (section 4.2), so (a) and a pass-chaining (b) cannot meet the goal alone.
- "Simple API with reasonable defaults" needs one object that owns time, place, weather, exposure and lifecycle, so (c)
  alone does not meet it either.
- The contract is needed by every option and is the only part that breaks existing APIs, so it goes first and decides
  what 1.0 means.
- The independence rule holds: packages gain no runtime dependency. Parts follow a signature; the shared camera struct
  is bundled from dunstkreis at build time as `camera.wgsl` already is.
- The site's 1,300 lines of glue become the umbrella's first version almost as they are, with tests.

### The frame contract (v1, proposed)

1. **Camera**: one uniform struct, owned by dunstkreis' `camera.wgsl`, bundled by the others: inverse view-projection
   without translation, `projectionDistance`, the eye as km east, north and height over the ground, target size, pixel
   angle, jitter, frame index, exposure. `dkCameraRay(camera, pixel)`. One TypeScript `cameraData(view)` to fill it.
   Every pass accepts `camera: GPUBuffer` in place of its own fields.
2. **Light**: scene-linear Rec.709, **pre-exposed** (cd/m² times `1 / (1.2 * 2^EV100)` of the frame), in rgba16float.
   No rgba32float in a frame.
3. **Layer**: premultiplied light in rgb, **transmittance of what lies behind in alpha**, for every package. A second
   small target for the mean distance in km where the layer has one.
4. **Order**: air; bodies behind the air times the air's transmittance; clouds over, with the air in front of them;
   geometry's aerial perspective; then finish.
5. **Depth**: optional `depth` texture with `clearValue` and `metersPerUnit`; a pass leaves geometry pixels alone or
   ends its rays there.
6. **Finish**: exactly once, by helldunkel: veil, bloom, white balance, tone curve, dither, canvas format.
7. **Lights out**: one documented GPU buffer from dunstkreis: Sun and Moon illuminance at the observer and their
   apparent directions, sky irradiance, metered luminance.
8. **API shape**: `create*(device, options)` async, `update(params, encoder?)`, `encode(encoder, target, inputs?)` with
   `timestampWrites`, `destroy()`, `memoryBytes`; `quality` as a level or dials, the same words in every package.

### Changes per package

**B** = breaking, before 1.0. **A** = additive.

**dunstkreis**
- **B** `output: "display" | "scene"` replaces `toneMap: false` plus `ev100: UNIT`; "scene" is pre-exposed rgba16float.
- **B** the lens veil off in "scene" output; the veil moves to the finish (it needs the clouds' transmittance).
- **A** `DkCamera`, `dkCameraRay`, `cameraData`; `camera` buffer accepted by `update`.
- **A** `depth` input on the sky pass (skip geometry), `timestampWrites` on `encode`.
- **A** `skyPart`: `dkSkyAt(ray)`, `dkSunDisc(ray)`, `dkAirTowards(ray)` with their bindings; the aureole as a small
  table instead of a march, for the fast tier.
- **A** the air texture built on the GPU (or cached per height and model) and exposed as `sky.air`; today the caller
  makes it on the CPU in 8.8 ms.
- **A** `lightBuffer`'s layout documented and typed; a WGSL struct for it in `/wgsl`.
- **A** aerial volume honoring `projectionDistance`; a cheaper air-in-front lookup for clouds in the fast tier.
- **A** cube pass: one face per call, so an environment can be spread over frames.

**gewoelk**
- **B** one `update(params, encoder?)` for both models; one `quality` option for both (the voxel model takes flat dials
  today).
- **B** alpha is the clouds' transmittance only; the layered model's ground shadow, murk and rain leave alpha.
- **B** `output` as above; `background` becomes the `encode` input alone, not also a creation flag that throws.
- **B** light inputs as one group with stated units, from a `lights` buffer or plain numbers; `atmosphere` and
  `aerialPerspective` for the layered model too (the voxel model has them).
- **A** `depth` input on both marches and the high sheet; depth-aware up-rez; the distance texture public.
- **A** cloud shadow for geometry: a texture of transmittance towards the Sun plus `gwCloudShadow(positionKm)`.
- **A** the Moon as the clouds' light when the Sun is gone (today the corona only; the hero scales the Sun's light).
- **A** a `/wgsl` subpath like the others.
- **A** `cloudLayerPart` and `cirrusPart`: the one-layer march with baked light, the cirrus with baked light.
- **A** the perf review's F1 to F5 and L1; an optional history for reuse over time.

**sternenheer**
- **B** `output` as above; `ev100` and `displayEV100` become the frame's exposure plus a `cutoff` derived from it.
- **B** alpha 1 = nothing in front, as everywhere (today 0 without a background).
- **A** `starsPart`: `shStarsAt(pixel, ray)` reading the tiles; the bin pass as its `prepare`.
- **A** rebin only when camera, time or catalog changed; skip everything when no star reaches the cut-off.
- **A** `depth` input (no stars on geometry).

**nachtgestirn**
- **B** `output` as above; alpha as transmittance of what lies behind (today coverage); the pass no longer finishes a
  whole frame (`ngFinish` over every pixel goes).
- **B** `air` as dunstkreis' air texture, like the stars; `refractionTable` stays for a caller without one.
- **A** dispatch over the disc's bounding box.
- **A** `moonPart`: `ngMoonAt(ray)` for a small disc, 512 maps, one ray.
- **A** `depth` input.

**helldunkel**
- **A** `createDisplayPass` and `displayPart`: pre-exposed scene-linear in, canvas out; veil with an occlusion input,
  optional bloom, white balance, tone curve, blue-noise dither; a render-pass ending for a `bgra8unorm` canvas.
- **A** `autoExposure(...)`: the policy in `renderer.ts:499-534` as a function, and the meter's `result` buffer as the
  no-readback way.
- **B** nothing.

**rundbild**
- **A** specular prefilter (already planned); irradiance from a cube updated one face at a time; `sh` buffer documented
  as the IBL contract for engines.
- **B** nothing.

**sternzeit**
- **A** nothing required. Optional: one `sky(time, observer)` returning the directions, diameters, phase and rotation
  that every integration needs, so the umbrella's bridge is ten lines.

**reisszeug**: the layer algebra (`hzOver`) and the frame's struct helpers if two packages need them.

**site**: `createStarsRenderer`, `skyAt`, the lab's `view.wgsl` tone and compose shaders and the hero's light code move
into the umbrella or disappear; the chapters' figures keep using single passes with `output: "display"`.

## 7. Plan for the two reference examples on the moep page

### What each consists of

**Example 1, ray-marched ("the whole sky")**: the hero as it is in function, drawn by `createSky(...).encode(...)`.
Controls: time, place, weather, tier, model, HDR; a readout of GPU ms per stage and of memory.

**Example 2, rasterized ("a scene under the sky")**: a small depth-buffered scene (a terrain patch of a few km with
hills that reach into a low cloud layer, and a few lit objects) rendered with render pipelines into rgba16float +
depth32float; the Sun and the Moon as directional lights from the light buffer; IBL from the sky cube and SH; cloud
shadows on the terrain; sky fill, aerial perspective and clouds against depth by `sky.encodeOver`; one finish.

### What exists and what is missing

| Piece | Exists | Missing |
|---|---|---|
| Sky, stars, Moon, both cloud models as passes | yes | `output: "scene"`, shared camera |
| Ephemeris bridge, exposure policy | in the site | as library code |
| Finish pass | tone curve snippets, bloom, meter | `createDisplayPass` |
| Aerial perspective against depth | `createAerialPerspectivePass` | nothing |
| Sky cube, SH, irradiance | yes | clouds in the cube, specular |
| Lights on the GPU | `lightBuffer` | documented layout |
| Any rasterizer | no (`createRenderPipeline` appears only in the bench files) | the whole scene: meshes, pipelines, shading |
| Clouds against depth | no | depth input, depth-aware up-rez |
| Cloud shadow on geometry | no | texture and snippet |
| Stars and Moon masked by depth | no | depth input |
| Fused fast pass | no | parts and composer |
| Whole-frame timing | the lab's timer, march only | per-stage readout |

### Build order

Each step ends in something to look at or to measure. Steps 1 to 6 change no library API.

1. **Measure the hero whole.** Per-stage timestamps (sky, stars, Moon, planes, sheet, march, compose, tone) and CPU
   time in its status line, and a `bench.json` row at 2560x1440. Check: the numbers of section 4.1 confirmed or
   corrected. Everything after is judged against this.
2. **Remove the per-frame CPU traces.** Cache `skyAt`'s air terms per (height, model, altitude step) and the Moon's
   refraction table until the Moon has moved. Check: CPU time per frame under 0.2 ms, same picture.
3. **Light the hero's clouds from dunstkreis** as the gewoelk chapter does (`atmosphere`, light buffer values,
   optional aerial volume), replacing the stand-in. Check: the hero and the chapter figure agree at one moment.
4. **Write `FRAME.md`** from section 6 and get it approved. No code.
5. **helldunkel `createDisplayPass`**, used by the hero in place of `voxelTone` and `weatherCompose`. Check: picture
   unchanged, one site shader gone.
6. **The umbrella, chaining today's passes**: move `skyAt`, the exposure policy and `createStarsRenderer`'s lifecycle
   into `packages/himmelszelt` as `createSky` with `encode`. The hero becomes controls plus `createSky`. Check: picture
   unchanged; the hero file under 200 lines. This is Example 1, tier "balanced" and "full".
7. **Contract in the passes, one package at a time** (dunstkreis, sternenheer, nachtgestirn, gewoelk): `output:
   "scene"`, pre-exposed rgba16float, shared camera, alpha. Check per package: its chapter figures unchanged, its GPU
   tests green, the two rgba32float textures gone from the umbrella.
8. **The Moon in its bounding box, stars rebinned on change.** Check: step 1's readout drops by the predicted amounts.
9. **Parts and the fused final pass**, without clouds: sky, air, stars, Moon, display in one pass. Check: under 0.5 ms
   at 2560x1440, picture within a small difference of the chained one. This is tier "fast" at night and on clear days.
10. **Cirrus with baked light** as a part (with F2, F4, F5). Check: 0.1 ms or less added.
11. **The one-layer cloud part** at a quarter size with baked light and a careful up-rez. Check: the sparse tier's
    total against 1 ms. Decide here whether reuse over time is needed.
12. **Example 2, scene only**: terrain and objects with a depth buffer, lit by constants. Check: it draws.
13. **Lights and IBL in**: Sun and Moon from the light buffer, irradiance and cube from rundbild. Check: the scene's
    light follows the time slider.
14. **Sky fill with depth, then aerial perspective** by the existing apply pass. Check: hills fade into the right air.
15. **Clouds against depth**: depth input in the layered march first, depth-aware up-rez, then the voxel model. Check:
    a hill top stands in front of a cloud and inside one without halos.
16. **Cloud shadows on the terrain.** Check: shadows drift with the clouds and match the clouds' own ground shadow.
17. **Clouds into the environment cube**, a face a frame. Check: an overcast sky dims and whitens the scene.
18. **Both examples on moep**, side by side, with tier switches and the cost readout; the fast tier's numbers into
    `FACTS.md`.

## 8. Open questions for Daniel

1. **Is the umbrella package wanted, and under which name?** Recommended: yes, `@himmelszelt/himmelszelt`, the only
   package with cross dependencies, and the only one a newcomer installs.
2. **Pre-exposed rgba16float as the frame format, dropping rgba32float?** Recommended: yes. It halves the frame's
   memory and is what most engines use. The price: an exposure change needs a redraw (it already does), and the Sun's
   disc keeps its ceiling.
3. **May the "fast" tier reuse rays over time (a history texture, a static view converging over a few frames)?** It
   bends "render on demand, idle otherwise". Recommended: allow it as an option of the cloud part only, with the
   figure rendering until converged and then idling; decide after step 11 shows whether it is needed.
4. **What does "under 1 ms" include?** Recommended: steady state at a clock's speed at 2560x1440, GPU time of the
   passes, tables amortized, not time lapse and not the frame a weather changes. State it so in the chapter.
5. **Is the fast cloud path a third model, or the layered model at low dials?** Recommended: the layered model's maps
   and look with a different march (one layer, baked light). No third model to design and keep alike.
6. **One finish pass in helldunkel, and `toneMap` off the other passes' options?** Recommended: keep a convenience
   `output: "display"` on every pass for the single-package user (default, so the simplest use still works), with
   "scene" for composition. Remove the separate `toneMap`, `headroom`, `dither`, `whiteBalance` options in favor of one
   `display` group that is the same object in every package.
7. **Compute only, also for the rasterized example's sky?** A fragment pass with a depth test would skip geometry
   pixels for free and write any canvas format. Recommended: stay with compute passes that read depth, as the
   convention says, and let only the finish end in a render pass where the canvas cannot be a storage texture.
8. **The scene's world for the rasterized example**: units and origin. Recommended: meters, z up, ENU, the origin on
   the ground under the camera's start, `metersPerUnit` and an origin offset in the camera struct; a y-up engine
   converts as CLAUDE.md already says.
9. **Should stars and the Moon appear in the IBL cube, and the clouds?** Recommended: clouds yes (they change the
   light most), the Moon as a light only, stars no.
10. **Engine adapters (three.js, Babylon)** for the rasterized path: in scope? Recommended: not before 1.0; the raster
    example on moep is the reference, written against plain WebGPU.
11. **Is the hero's stand-in cloud light a deliberate look?** If the physically lit clouds of step 3 look worse, the
    difference is a finding about gewoelk's inputs, not a reason to keep two light paths. Recommended: one path, tune
    the library.
12. **Which GPU features may the fast tier require?** `timestamp-query` only for the readout; `bgra8unorm-storage`,
    `float32-filterable` and subgroups optional. Recommended: the fast tier runs on core WebGPU with rgba16float.

## Not verified

- Line numbers marked "(reported)" come from sub-agents' readings; I did not open each.
- The hero's total cost is a sum of estimates; no whole-frame measurement exists (step 1).
- The voxel march's cost per resolution: the only numbers have no stated resolution.
- gewoelk's compose and up-rez cost, the site's planes and tone passes: never measured.
- The CPU cost of the per-frame air traces is derived from `airTable`'s 8.8 ms, not profiled.
- Whether sternenheer still copies a uniform struct in WGSL: the memory index says yes, the reading of today's source
  found only a matrix copy (`stars.wgsl:138`, reported).
- Four of the five `bench.json` files are marked provisional (GPU not idle when measured).
