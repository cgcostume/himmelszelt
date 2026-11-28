# gewoelk: updating clouds over frames, research and design (2026-11-28)

Research for the question "what is a smart way to update the voxel clouds over several frames, is a three tier scheme
meaningful, and is it only the optimization structures that need updates". No source file was changed. The tree read
and measured is `118e0e1` with gewoelk's `dist` as built at 20:40.

**Labels:** **M** measured here, **H** measured in `2026-11-28-hero-whole.md`, **E** estimated from the code or from
measured parts, **S** from a source read for this report (section 4).

## 0. Short answers

1. **Is it only the optimization structures?** No. Only the distance field is a pure acceleration structure, and it is
   needed only when the shape changes. The other caches are shape (the modeling volume's profile, the cloud map), and
   precomputed light (the light volume, the ambient volume, the deck's means). The Sun moving touches the light volume
   and the deck's means and nothing else. In the layered model and the high sheet there is no cached light and no
   acceleration structure at all, only shape maps, so the Sun is free there.
2. **Where is the main performance problem?** Not where three tiers help. The hero's 4.1 ms is the light volume rebuilt
   every frame because its key holds the Sun's exact direction (`clouds.ts:734`). The second problem is that this
   rebuild is brute force: up to a billion texture samples for 4.2 million voxels. The third is that a shape rebuild is
   55 % jump flooding and 30 % ambient light, in steps of 1 to 3.4 ms that cannot be spread finer today.
3. **Is the three tier scheme meaningful?** It exists already (`Keyframes`: from, to, one being built, plus the blended
   set the march reads, so four sets). It works for shape, at 2.5 times the memory and 0.28 ms a frame for the blend.
   For light it is the wrong tool: light should follow the Sun and the shape continuously, in place, a share of the
   voxels a frame, with no second copy. For shape two sets suffice with an in-place blend.
4. **Wind is solved**: in all three models it is an offset in a uniform. A frame in which only the time moved rebuilds
   nothing (0.002 ms, **M**).

## 1. How it was measured

- Dawn through the `webgpu` package in Node, `disable-dawn-features=timestamp_quantization`, RADV (Mesa 26.2.6) on the
  RX 7900 XT. `packages/gewoelk/dist/index.js` as it is, no edits.
- Marks: an empty compute pass with one timestamp before and one after whatever is recorded into the encoder, one
  submission per measurement, `onSubmittedWorkDone` awaited between them. So copies are timed as well as passes.
- Per stage: a pass with `keyframes: true`, `begin()`, then `advance(1)` once per mark. 12 repetitions after 2 warm
  ones, each with another seed. Medians, with p10 and p90 where it matters.
- The cloudscape is the hero's: `DEFAULT_CLOUDSCAPE` over `WEATHER.frontAhead.cloudscape`, clearing 150 km from 40 km,
  Sun azimuth 120°, elevation 35° and 5°.
- GPU load (`gpu_busy_percent`) before the runs: 7 %. All runs under the shared lock. One process per model.
- Isolated passes on an otherwise idle GPU: an absolute number may differ from the same pass inside a frame. The light
  at 35° is 2.0 ms here and 4.1 ms inside the hero's frame under Chromium (**H**); that factor is unexplained, the
  candidates are the hero's Sun and observer height, memory contention with the march, and the driver's clock state.
  Shares between stages are what to trust.
- Scripts and logs, cleared by a reboot:
  `/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/cloud-updates/bench.mjs`,
  `voxel.txt` and `layered.txt` in the same directory.

## 2. What is updated today, when and why

### 2.1 Voxel model (`clouds.ts`)

Sizes for the medium quality, 256 x 256 x 64 voxels, map 512, detail 128.

| what | size, format | MiB | made by | rebuilt when its key changes: |
|---|---|---|---|---|
| cloud map | 512², rgba16float | 2 | `gwCloudMap` | coverage, sharpness, seed, octaves, cells, towers, **evolution x time** |
| shape (scratch) | 256²x64, r32uint | 16 | `gwShape` | map key, offset, extent, height, profile depth, SDF range, billows, tower scale |
| flood A, B (scratch) | 2 x 256²x64, r32uint | 32 | `gwFloodInit`, 6 x `gwFloodJump` | as shape |
| modeling: profile, type, density scale, **distance** | 256²x64, rgba8unorm | 16 | `gwModeling` | as shape |
| coverage statistics | 8 x 64 bytes | 0 | `gwCoverageMean` | as shape |
| ambient: sky and ground openness | 128²x64, rgba16float | 8 | `gwAmbient` | shape, base, planet radius, extinction, forward g |
| light: density summed to the Sun at 4 elevations | 256²x64, rgba16float | 32 | `gwLight` | shape, base, extinction, planet radius, observer height in steps of √2, **the Sun's exact direction** |
| deck means | 16 bytes | 0 | `gwDeck` | with light or ambient |
| detail noise | 128³, rgba8unorm | 8 | `gwDetail` | never, once at creation (5.4 ms **M**) |
| sunlight table | 2112 bytes uniform | 0 | `gwSunlightTable` | not keyed: every `update` with an `atmosphere` |
| uniforms (`params`, `cloudscape`) | 368 + 112 bytes | 0 | CPU | every `update` |

Total 114 MiB (`memoryBytes` 119.5 MB **M**), of which 48 MiB is build scratch held for life (gw-070).

Which input touches what:

| input | touches | cost today |
|---|---|---|
| wind drift, the clock without evolution | `cloudscape.drift` uniform | nothing rebuilt, 0.002 ms **M** |
| the observer's position (`observerKm`, `driftOffsetKm`) | uniforms | nothing |
| the Sun's color and strength, sky and ground light, exposure | uniforms, sunlight table | nothing |
| **the Sun's direction** | light, deck | 2.0 to 3.8 ms **M**, 4.1 **H**, every frame while the clock runs |
| the Moon as the light | the same: the site passes the Moon as `sunDirection` | as the Sun |
| observer height | light, when the height crosses a √2 step (the span of elevations) | as the Sun |
| evolution > 0 | map, then everything | 11.4 to 13.5 ms **M** every frame |
| weather (coverage, towers, billows, heights) | map or shape, then everything | 11.4 to 13.5 ms **M** once |
| extinction, forward g | light, ambient, deck, not the shape | 5.5 to 7.2 ms **E** from the stages |
| shear | not in the voxel model | |
| quality | the pass is made anew | everything, plus pipelines |

So: the distance field is the only pure acceleration structure, and it changes with the shape and with nothing else.
Shape and light need updates in their own right.

### 2.2 Layered model (`layerpass.ts`, `layered.ts`)

| what | size, format | MiB | rebuilt when |
|---|---|---|---|
| maps, low, deep, middle | 512² x 3, rgba16float | 6 | per layer, when a bit of its model differs: kind, seed, cells, coverage, sharpness, lumps, extent, anvil reach (the wind's heading, deep only), **evolution at the stepped time** |
| max pyramids (adaptive stride only) | a third of the maps | 2 | with their map |
| detail noise | 128³, rgba8unorm | 8 | once (own or the voxel pass's) |
| rainbow table | row, rgba16float | 0 | on the first rain, about 50 ms of CPU (gw-072) |
| `GwLayered` uniform | 272 bytes | 0 | every `update` |

Light is not cached: the march takes six samples towards the Sun per lit step. Wind, shear, the observer, the Sun and the
Moon are uniforms. Only shape rebuilds anything, and `evolutionEveryS` already quantizes it.

### 2.3 High sheet (`highsheet.ts`)

| what | size, format | MiB | rebuilt when |
|---|---|---|---|
| map with mips | 1024², rgba8unorm | 5.3 | tile, seed, puff and ripple and rib shape, striation, stretch, trails, combing count, **evolution at the stepped time** |
| combing scratch | 1024², rgba8unorm | 4 | made once a sheet is combed |
| `GwHighSheet`, contrails uniforms | 120 bytes and the trails | 0 | every `update` |

Coverage, patches, bands, softness, billows (their creep is a uniform, `billowSpeed`), veil, relief, wind, the Sun: all
read per pixel. The sheet is lit at read with one sunward sample.

### 2.4 The cause of the per-frame rebuild in the hero

- `hero.ts:323`: while the figure plays, every frame moves the page's moment, so `skyAt` gives a new Sun direction
  (`hero.ts:326, 402`), passed to `pass.voxel.update` (`hero.ts:477`).
- `clouds.ts:734`: the light's key is
  `` `${volume},${c.baseKm},${c.extinction},${steppedHeightM(p.observerHeightM)},${p.planetRadiusKm},${p.sunDirection.join(",")}` ``.
  The exact floats of the direction: any change is a new key.
- `clouds.ts:1017`: `rebuildLight = rebuilt && keys.light !== lightKey`, true every frame. `clouds.ts:1038-1039`: the
  whole light volume is swept and the deck's means are summed.
- The shape is not rebuilt: with "change 2 s" the hero passes `evolution: 0` to the voxel pass (`hero.ts:488`, evolution
  only when `evolutionEveryS === 0`), so the map's and the volume's keys hold. The side effect: with "change 2 s" the
  voxel clouds never change shape at all. The voxel pass has no `evolutionEveryS`, only the layered one has.
- The hero creates the pass with `keyframes: false` (`hero.ts:252`). With keyframes the same exact key would make
  `keyframes.stale` true every frame, and every keyframe would copy three volumes and rebuild the light.
- At night the Moon's direction takes the same path (`hero.ts:401`): 3.7 ms **H** for a clear sky with hardly a cloud.

This is gw-063. `MOTION.ultra` (`quality.ts:60`) and any `evolution > 0` without keyframes rebuild everything per frame
(gw-062).

## 3. What a rebuild costs, by stage

### 3.1 Voxel model, ms, medians (**M**)

| stage | low 128²x32 | factory default 256²x32 | medium, high, hero 256²x64 | ultra 384²x96 |
|---|---|---|---|---|
| cloud map | 0.11 | 0.14 | 0.11 | 0.37 |
| shape | 0.07 | 0.17 | 0.27 | 0.94 |
| flood init | 0.01 | 0.02 | 0.03 | 0.12 |
| flood jumps, each [p10, p90] | 0.27 [0.15, 0.30] | 0.57 [0.21, 0.90] | 1.06 [0.56, 1.17] | 3.42 [1.96, 3.62] |
| flood jumps, all (count) | 1.37 (5) | 3.4 (6) | 6.3 (6) | 20.5 (6) |
| modeling | 0.01 | 0.03 | 0.04 | 0.40 |
| coverage | 0.04 | 0.07 | 0.07 | 0.23 |
| ambient | 0.55 | 1.36 | 3.41 | 19.5 |
| light, Sun at 35° | 0.38 | 0.91 | 1.98 | 9.0 |
| light, Sun at 5° | 0.83 | 1.50 | 3.79 | 16.1 |
| deck | 0.05 | 0.10 | 0.09 | 0.24 |
| **everything in one frame**, 35° / 5° | 2.4 / 2.9 | 5.9 / 5.5 | **11.4 / 13.5** | 49.6 / 57.3 |
| the Sun moved, without keyframes (light, deck) | 0.35 | 0.88 | **2.1** | 9.3 |
| the Sun moved, as a keyframe (3 copies, light, deck), 35° / 5° | 0.47 / 0.91 | 1.06 / 1.64 | 2.24 / 4.0 | 9.5 / 16.5 |
| keyframe blend, per frame while blending | 0.03 | 0.13 | 0.28 | 1.06 |
| time only (wind) | 0.003 | 0.002 | 0.002 | 0.002 |
| detail noise, once | 0.76 (64³) | 5.2 | 5.4 | 5.4 |

Shares at medium, Sun at 35°: flood 55 %, ambient 30 %, light 17 %, all else 5 %. The README's "some 24 ms" is twice
what the code costs now.

### 3.2 Keyframes as they are

| | low | medium | ultra |
|---|---|---|---|
| steps of a full keyframe | 13 | 14 | 14 |
| frames at `stepsPerFrame` 1 (motion medium) / 4 (high) | 13 / 4 | 14 / 4 | 14 / 4 |
| the largest single step | ambient 0.55 ms | ambient 3.4 ms, light up to 3.8 | ambient 19.5 ms |
| blend each frame | 0.03 ms | 0.28 ms | 1.06 ms |
| memory, without / with keyframes (**M**, `memoryBytes`) | 14.5 / 37 MiB | 114 / 288 MiB | 367 / 958 MiB |

So "spread over frames" still spikes by 3.4 ms at medium and by 19.5 ms at ultra: a step is a whole pass over the whole
volume. A steady frame time needs steps of a slab of a pass, not of a pass.

### 3.3 Layered maps and the high sheet, ms (**M**)

| layered maps | 256 | 512 | 1024 | 2048 |
|---|---|---|---|---|
| low or middle layer | 0.08 | 0.27 | 0.82 to 0.99 | 2.3 to 2.9 |
| deep layer, towers / front | 0.21 / 0.21 | 0.75 / 0.68 | 2.2 / 1.7 | 6.7 / 5.2 |
| low, front and middle together | 0.37 | 0.97 | 2.9 | 8.9 |
| time moved (wind, shear, Sun) | | 0.002 | | |

| high sheet map | 512 | 1024 | 2048 |
|---|---|---|---|
| kinds without much combing | 0.42 to 0.44 | 1.5 to 1.7 | 4.5 to 4.9 |
| the kind with 16 combing steps | 0.55 | 2.6 | 5.6 |

Inside the hero's frame the same bakes read lower (0.37 for its maps at 512, 0.73 for the sheet at 1024, **H**), the
other way round than the light. Both models have no cost for light: nothing is cached.

## 4. The state of the art

What was read is listed at the end. Slide numbers are those of the decks with speaker notes.

| renderer | density | distance field | light | motion | amortization |
|---|---|---|---|---|---|
| Nubis 2015, 2017 (2.5D) | procedural per sample from cloud maps and noise | none | marched per sample | wind offsets on noise and maps, weather blended by a scheduler | 1 of 16 pixels a frame, reprojected: 16 ms to 2 ms |
| Nubis 2022, 2023 (voxels) | **authored offline**, 512x512x64 at 8 m, BC6 | **offline**, BC1 by a compressor that never overestimates | summed density in a 256x256x32 grid, **0.1 to 0.2 ms, amortized over 8 frames**; the first two samples still marched | **detail noise scrolls, the base is static** ("pseudomotion only") | none for the march: two sizes instead of temporal upscaling |
| Frostbite 2016 | procedural per sample | none | 4 samples per view sample | wind offsets | jitter, reprojection, moving average |
| Unreal | material per sample | none | cloud shadow map, base 512, per frame; its temporal filter is off by default and marked experimental (secondary source) | material | trace at quarter size, reconstruct |
| RDR2 2019 | cloud map 512² composed at runtime, 0.04 ms | none | shadow map 768², **1 ray of each 4x4 tile a frame**, "directional light shadows don't change rapidly" | wind offsets on noise | half size, 1 ray per 2x2, 4 frames |
| Ghost of Tsushima 2021 | | | clouds in three paraboloid textures: two blended, **one updated over 60 frames** | scroll by blending two | round robin with a cross-fade |
| Lumen's global distance field 2022 | | sparse bricks, only modified bricks rebuilt, far clipmaps less often | | | time-sliced |

What follows from it (**S**):

- Nobody found rebuilds a 3D density grid or a 3D distance field at runtime. Guerrilla names both as unsolved for them:
  "you will not only need to solve real-time voxel-based cloud evolution itself, but also generate signed distance
  fields on the fly" (Nubis Cubed, conclusions). gewoelk already does it in 9.4 ms. That is a real distinction, and the
  reason its cost lands where no shipped renderer has one.
- The one 3D cache that shipped renderers update at runtime is the summed light, at a coarser grid than the density,
  on a cadence of 8 frames (Nubis), 16 (RDR2's shadow map) or 60 (Tsushima). None rebuilds it whole per frame.
- Motion in shipped voxel clouds is scrolling noise over static data.
- 2D maps are cheap enough to compose per frame (RDR2).
- Not found: any statement on a distance field kept conservative by a margin under animation, numbers on ghosting under
  animated clouds, a technical source for Flight Simulator's clouds. Not read, known by their abstracts or from memory
  only: deep opacity maps (Yuksel and Keyser 2008), Fourier opacity maps (Jansen and Bavoil 2010), half-angle slicing
  (Kniss 2003). The design below does not lean on their details.

## 5. The candidates, judged

### 5.1 Classes with their own keys and tolerances: keep, it is the base of everything

Three classes: **shape** (map, modeling profile), **derived from shape alone** (distance, coverage statistics, ambient),
**light** (shape and the Sun's direction). The code has the keys already, but the light's is exact.

The tolerance for the Sun should be a shadow's displacement, not an angle: a caster of height h moves its shadow by
h Δe / sin² e. For half a voxel (31 m at medium) and h = 1 km:

| Sun's elevation | tolerance | at the Sun's real speed (0.25° a minute at most) |
|---|---|---|
| 60° | 1.3° | every 5 min |
| 35° | 0.58° | every 2.3 min |
| 10° | 0.054° | every 13 s |
| 5° | 0.014°, held at 0.05° | every 12 s |

Near the horizon the light is mostly the layers' statistics anyway, so the floor of 0.05° is safe (**E**). In real time
the light is then rebuilt once every 12 s to 5 min instead of 60 times a second. That alone takes the hero's day from
9.8 to about 5.7 ms (**E** from **H**).

Also to key: the sunlight table's pass, which runs on every `update` although its inputs rarely change.

### 5.2 Three buffers: keep for shape with two sets, reject for light

- It exists, as four sets. Memory per quality in 3.2: 2.5 times the pass.
- A cross-fade of densities is not a morph: a cloud only one keyframe has fades in through the erosion, it does not
  travel. For evolution of the same noise field with keyframes close together that is right. For a change of weather it
  reads as one sky dissolving into another, which is what a change of air mass looks like from far. Acceptable. For wind
  it would be wrong, and wind needs none of it.
- **Two sets suffice for shape**: the live set and `next`. `next` is built off screen in slabs. Then the live set is
  blended towards it in place, `live = mix(live, next, dt / (1 - t))`, which lands on `next` exactly at t = 1. The
  distance during the blend is `min(live, next)`, as `morph.comp.wgsl` has it. The live profile is 8 bits, so the
  in-place steps round: to be checked in the prototype, the fallback is a third set for the blend's start.
- **Light gets no second set.** It is recomputed from the live density, a share of the voxels a frame. During a shape
  blend the shadows then belong to the blended clouds, which a blend of two light volumes does not give.
- Memory, MiB, **E** from the formats:

| | low | medium | ultra |
|---|---|---|---|
| today, no keyframes | 14.5 | 114 | 367 |
| today, keyframes | 37 | 288 | 958 |
| proposed, static: live set, detail, no scratch | 8.5 | 66 | 205 |
| proposed, slow and live: plus `next` (map, modeling, ambient) | 12 | 92 | 294 |
| while a shape build runs: plus scratch (flood A and B, shape) | 18 | 140 | 456 |

### 5.3 Wind without rebuild: done already, do not build toroidal edge updates

The grid is periodic east and north and sampled with `repeat`; the drift is a uniform. Nothing enters at an edge, so
there is no edge to make new. The price is the 16 km period, which the broad variation in the map's third channel
hides. A clipmap with new slabs at the entering edge would buy non-periodic clouds at the cost of a partial flood and
partial light on every step: not worth it unless the period shows.

**Shear** is missing in the voxel model. A constant lean s (km east per km up) as an offset per height in the march's
read is free and keeps the distance field valid if distances are scaled by the shear's smallest singular value:

| lean s | scale of the stored distance |
|---|---|
| 0.3 (the layered model's default) | 0.86 |
| 0.5 | 0.78 |
| 1.0 | 0.62 |

The light volume is read at the same leaned position and built for the Sun's direction taken through the inverse
shear, with the path length rescaled: no rebuild (**E**, to be checked). A shear that grows with time has no bound and
must be folded into the shape at the slow cadence. I would not build that: real clouds do not lean ever further, they
form and decay.

### 5.4 Liveliness without rebuilds: keep, it is what shipped voxel clouds do

Today the detail noise moves with the shape (`local = ground - drift`, `clouds.comp.wgsl:191`), so it does not move
against it. A velocity of the noise relative to the shape, a few m/s along the wind and upwards, costs nothing: two
floats in a uniform (`detailShiftKm` is there for the vertical). The erosion only removes cloud, so the distance field
stays conservative. The high sheet has this (`billowSpeed`); the layered march needs the same two floats.

Limit: fast scrolling through a fixed envelope reads as crawling. Keep it under about 3 m/s relative (**E**), and let
the base shape change on the slow cadence under it.

### 5.5 Light that needs no rebuild as the Sun moves: reject the stores, improve the build

- **Keyframes of light along the day's arc**: 32 MiB each at medium, one every 0.5° at a middling Sun: hundreds of MiB
  for something a rebuild delivers in 2 ms. Reject.
- **Optical depth along a few fixed directions, interpolated**: shadows do not interpolate between directions tens of
  degrees apart, they cross-fade. Reject.
- **Refresh in place, a share a frame** (as Nubis and RDR2 do): keep. An eighth of the voxels a frame on a 2x2x2
  lattice: 0.25 ms a frame at 35°, 0.47 at 5°, at medium (**E** from **M**). Lag 8 frames.
- **My own, and the one I expect most from: build the light as prefix sums in the Sun's sheared space.** The slab is
  flat and periodic. Along the Sun's ray, the density summed from a voxel to the top of the slab is a running sum over
  the layers above, each layer read at an offset of (layer height / tan e) along the Sun's heading. So one thread per
  column walks the layers from the top down, adds one sample per layer and writes one texel per layer. That is the
  slab's own deep opacity map, with the layers as its depths. The march reads it at its position shifted by the
  layer's offset: a change of texture coordinate, no more.

  | | today | prefix sums |
  |---|---|---|
  | samples for one relight at medium, 4 elevations | up to 1.07 billion (4.2 M voxels x 4 x up to 64 steps) | 17 million at a high Sun, up to 134 million with 8 sub-steps a layer at a low one |
  | cost | 2.0 to 3.8 ms **M** | 0.05 to 0.5 ms **E**, to be measured |

  Open points, which the prototype must settle: the far stretches' statistics (they depend on the distance from the
  voxel; a second running sum delayed by k layers gives "exact for the next k layers, statistics beyond"); the four
  elevations for the planet's curve; a Sun under the local horizon, where the walk runs from the base up; and the
  limit near 0°, where the offset per layer diverges and only the statistics are left, as today.

  If it holds, the light is rebuilt whole in any frame the Sun moved past its tolerance, in live mode every frame, and
  amortization of light is not needed at all.

**Twilight and the Moon.** The light volume holds summed density only; the Sun's color and strength come from the
sunlight table at read. So twilight colors, the Moon's color and its phase cost nothing. The handover from Sun to Moon
is a jump of direction: a full relight at once, in a frame where the light is near zero, so a lag of 8 frames hides in
the dark. Two lights at once (decision D6) would need a second light volume, 32 MiB at medium; with prefix sums its
build is cheap enough to consider, with today's light it is not.

### 5.6 A distance field that stays conservative by a margin: reject as a general tool

A margin needs a bound on how far a surface moves. Evolution of a thresholded noise has none: where the field's
gradient vanishes a cloud appears from nothing, an unbounded jump of the distance. No source was found that uses the
idea for clouds. Where a bound exists it is used or proposed above: `min` of both during a blend, the factor for a
lean, and erosion, which only removes.

What the distance field needs instead is to be cheaper, since it is 55 % of a shape rebuild:

- Flood at half size (128 x 128 x 32 for medium) and store the distance rounded down by half a coarse voxel's diagonal:
  6.3 ms to about 0.8 ms (**E**, an eighth of the voxels). It only steers empty-space steps; the profile inside the
  cloud would need its own short-range pass at full size (3 to 4 voxels deep, **E** 0.3 ms).
- Or cut the flood's first jumps: the stored range is 2 km, 32 voxels across, so the jumps of 32 and 16 could go with
  a seed spacing argument. Smaller gain, same picture.

### 5.7 Dirty regions: reject for now

Nothing local changes. The cloudscape is one periodic tile whose coverage is a global threshold, so a change of
weather touches every voxel. A front moving in is the deep layer, a map moved by an offset. A clearing is analytic in
the march. Dirty bricks would only pay for painted, local edits, which the library does not have.

What does pay is its cheap cousin, **skipping what is empty**: light and ambient are computed for every voxel, cloud or
not. Voxels farther from any cloud than the march ever reads, except the base layer the ground's shade is read from,
could be skipped by the stored distance. At 30 % coverage in the lower half of the slab that is most of the volume:
ambient 3.4 ms to about 1 ms (**E**). It also ends the 3.7 ms a clear night costs today.

### 5.8 A budget instead of a cadence: keep, with one honest caveat

The library cannot measure GPU time in general: `timestamp-query` is optional and coarse in browsers. So the budget is
spent by a cost model: work units (voxel samples) per step, with a rate per unit that is a constant for a reference
GPU and may be corrected where timestamps are granted. The application's number is a target, not a guarantee, and
`report()` says so.

The scheduler: every stale thing has a visibility rank (light after a Sun jump, light drift, shape `next`, ambient,
blend), steps are slabs of a pass sized to about 0.1 ms, and each frame takes steps until the budget is used.

Modes are then three budgets and one flag:

| mode | budget | blend | for |
|---|---|---|---|
| static | none after the first build; a change past a tolerance is rebuilt at once, in that frame | no | almost every application |
| slow | about 0.3 ms a frame while something is stale, else zero | yes | weather that changes, the Sun in real time |
| live | about 1 ms a frame | yes | the showcase, a day in a minute |

### 5.9 The layered model and the high sheet: tolerances, round robin, one spare map for the sheet

They need none of the machinery. Light and wind are free. What they need:

- Evolution quantized by a tolerance, not by seconds, and the bakes round robin, one map a frame (gw-061): 0.27 ms
  instead of 0.97 in one frame at 512. In live mode a layer bakes every fourth frame, so no step shows.
- No blend for the layers' maps: at one bake every four frames the steps are below what the eye sees (**E**; if they
  show at a slow cadence, a blend pass over a 512² map is about 0.02 ms).
- The high sheet's bake is the largest single piece (1.5 to 2.6 ms at 1024, 4.5 to 5.6 at 2048) and cannot be tiled
  simply, since combing and mips read the whole map. Bake into a spare map (5.3 MiB at 1024) in tiles over frames,
  comb and mip in later frames, then swap. Sheets change slowly; with a tolerance the swap is under a visible step.

## 6. The design I recommend

### 6.1 In ten lines

1. Three classes with keys by tolerance: shape, derived from shape, light. The Sun never touches shape or distance.
2. The Sun's tolerance is a shadow's displacement of half a voxel, with a floor of 0.05°.
3. Wind stays an offset. Add a constant lean to the voxel model (distance scaled), no growing shear.
4. Liveliness is the detail noise moving against the shape, in the march, in all three models. Free.
5. Light: one volume, no copy. First refreshed in place, an eighth of the voxels a frame; then rebuilt whole by prefix
   sums in the Sun's sheared space, if that prototype holds.
6. Shape: two sets, live and `next`. `next` is built off screen in slabs under a budget, then the live set blends
   towards it in place. Scratch is allocated for a build and released (gw-070).
7. Distance field at half size, rounded down; ambient and light skip empty space.
8. A budget in ms as a target, spent by a cost model on the most visible staleness first. Modes static, slow, live.
9. Layered maps and the sheet: tolerances and round robin; a spare map for the sheet, swapped.
10. `update()` paces everything and returns a report; the four keyframe calls go internal (gw-017).

### 6.2 Per model and mode

Voxel model at medium. Upkeep per frame, on top of the march (2.6 ms **H** by day, 0.4 at night). All **E** from the
measured stages unless marked.

| | static | slow | live |
|---|---|---|---|
| upkeep when nothing changes | 0 (0.002 **M**) | 0 | 0 |
| the Sun moving in real time | 2.0 to 3.8 ms in one frame every 12 s to 5 min | 0.25 to 0.47 ms for 8 frames every 12 s to 5 min | the same |
| the Sun in a time lapse | not its use | budget bound, light lags | 0.25 to 0.47 ms every frame; with prefix sums 0.05 to 0.5 |
| a change of weather | 9.4 ms in one frame, a pop | 0.3 ms for about 32 frames, then a blend of 0.28 ms a frame, or in slabs | chain of keyframes: 0.3 build + 0.28 blend |
| steady upkeep in a day-night time lapse with evolving shape | | | about 0.9 to 1.1 ms |
| memory | 66 MiB | 92, 140 while building | 92, 140 while building |
| lag, the Sun | none | 8 frames | 8 frames, 0.8° at a day in a minute |
| lag, the weather | none | build 0.5 s, then the blend's length, a few seconds by choice | build 0.5 s, then the blend |

With the cheaper distance field and skipped empty space the shape build falls from 9.4 to about 2.5 ms (**E**), and the
live column to about 0.6 ms.

Artifacts and how they are hidden:

| artifact | where | hidden by |
|---|---|---|
| pop at a swap | static mode on a change; the sheet's swap | tolerance below a visible step; static means the inputs are not expected to move |
| dissolve instead of a morph | shape blend | keyframes close together for evolution; for weather it is the right look; the detail's motion keeps the eye busy |
| lattice noise in shadows | light refreshed by an eighth, where the Sun moves fast and stands low | trilinear reads average the lattice; each refresh aims at the Sun as predicted for the cycle's middle; gone with prefix sums |
| shadows lagging the Sun | time lapse | at most 8 frames; the displacement is under a voxel above about 30° at a day in a minute |
| shadows not matching a blending shape | shape blend | light is computed from the live blend, not blended itself |
| steps too long after a blend began | distance during a blend | `min` of both, so steps are short, never past a surface: a cost of some march steps while blending, not a picture error |
| crawling | detail moving too fast against the shape | a cap on the relative speed |

Layered model at medium, and the high sheet at 1024 (**E** from **M**):

| | static | slow | live |
|---|---|---|---|
| the Sun, wind, shear, observer | 0 | 0 | 0 |
| shape or evolution | up to 0.97 ms (maps) and 1.5 to 2.6 ms (sheet) in one frame | one map a frame, 0.27 to 0.75 ms on that frame; the sheet in tiles of about 0.2 ms | 0.27 ms on three frames of four, sheet tiles on the fourth |
| memory beyond today's | none | 5.3 MiB spare sheet map | the same |
| lag | none | 4 frames for the layers, some 10 to 15 for the sheet | the same |
| artifact | a pop | a step under the tolerance | none expected |

### 6.3 Against the two extremes

- **A static sky costs nothing but the march.** Holds for the GPU once the keys have tolerances and the sunlight
  table's pass is keyed. Left on the CPU today: `update` writes three uniforms every call, `encode` makes a bind group
  per call (`clouds.ts:1074`) and writes a buffer (`clouds.ts:1084`, against R11.2). Small, but "nothing" should be
  nothing: skip the writes when the packed bytes are equal, cache the group.
- **A day-night time lapse holds a steady frame time.** Holds if no step is larger than the budget, which is why steps
  must be slabs of a pass. Today's largest step at medium is 3.4 ms. With slabs of about 0.1 ms the upkeep is flat at
  the budget, and what moves instead is lag, which `report()` states.

### 6.4 Public API

- `motion: "static" | "slow" | "live"` replaces the four levels of the motion dial (it is what the levels meant). An
  advanced `upkeepMs` overrides the mode's budget. `evolutionEveryS` and `stepsPerFrame` go.
- `update(encoder, params)` (gw-015) does all pacing. It returns the report, which is also `clouds.report()`:
  `{ rebuilt: string[], pending: boolean, stale: { shape: number, light: number, maps: number }, upkeepMs: number }`,
  with `stale.shape` as the share of the blend still to go, `stale.light` as the angle in degrees between the Sun the
  light was made for and the Sun now, and `upkeepMs` as the cost model's estimate for this frame. `pending` is R11.3's
  boolean: a figure that renders on demand draws again while it is true.
- `settle(encoder)`: finish everything stale now, for a still image, a test or a screenshot.
- `Keyframes` and `KeyframeOptions` leave the public surface (decision D7, gw-017).
- New inputs: the detail's velocity against the shape (a speed along the wind and one upwards), and `lean` for the
  voxel model with the layered model's `shear` under one name.
- The Sun's tolerance is not an option. It follows from the voxel size.

### 6.5 What I would not build

- Keyframes of light, or any store of light for several Sun directions.
- A second or third copy of the light volume.
- Clipmaps or toroidal edge updates for wind, while the tile is periodic.
- Dirty bricks.
- A conservative margin on the distance field for evolving shapes.
- Shear that grows over time.
- The three or four sets for the layered model or the sheet.
- Temporal reprojection of the march as part of this. It is its own decision (gw-066, D10): animated detail and
  changing light are what make a history ghost, Nubis dropped it for its voxel clouds, and it conflicts with render on
  demand.

## 7. Experiment plan

Before any experiment, the fix that needs none: the light's key by tolerance (gw-063) and the sunlight table keyed.
Half a day. Expected: the hero's day from 9.8 to about 5.7 ms, its night from 8.2 to about 4.5 (**E** from **H**).

| # | prototype | measure | compare | size |
|---|---|---|---|---|
| 1 | Light refreshed in place: a lattice offset in a uniform, the light pass dispatched over an eighth of the voxels a frame. Variants: a quarter, a sixteenth, and slabs in z instead of a lattice | ms a frame in the hero at a day in a minute; the frame time's p99 against its median | the same frames with a full relight every frame as the reference, at 35°, 10° and 3°: difference pictures, and a look for lattice noise and banding in motion | 1 to 1.5 days |
| 2 | Detail moving against the shape in all three marches, and a constant lean in the voxel march with the scaled distance | march time unchanged within noise; step counts with and without the lean | a clip of 20 s against the same clip with the shape evolving by rebuilds: does it read as alive, from which speed does it crawl | 0.5 to 1 day |
| 3 | Light by prefix sums in the Sun's sheared space, as a second pipeline beside `gwLight` | ms for a full relight at 60°, 35°, 10°, 2° and -2° | the summed density against today's volume, voxel by voxel, and rendered pictures at the same Suns; the far statistics and a Sun under the horizon are the cases to watch | 2 to 3 days |
| 4 | Shape in slabs under a budget: every pass of the build split in z, a cost model, two sets with the in-place blend; the flood at half size and empty space skipped as switches | upkeep per frame, p99 against median, during a change of weather and during a time lapse with evolution; the build's total with each switch | the in-place blend against today's keyframe morph (rounding of the 8 bit profile); march step counts and pictures with the half-size distance | 3 to 4 days |

Order: 1 settles whether amortized light is good enough to ship now. 2 settles whether the showcase needs shape
evolution at all. 3 may make 1 obsolete for light, but 1's lattice dispatch carries over to ambient. 4 is the largest
and is only worth its size if 2 says the base shape must change in view.

## 8. Sources read

Read for this report by a research pass on the web; decks with speaker notes were read in their notes.

- Schneider, "Nubis Cubed" (SIGGRAPH 2023, Advances in Real-Time Rendering): slides and speaker notes, in full.
- Schneider, "Nubis, Evolved" (SIGGRAPH 2022): speaker notes, filtered by keyword.
- Schneider, "Nubis: Authoring Real-Time Volumetric Cloudscapes with the Decima Engine" (2017) and "The Real-time
  Volumetric Cloudscapes of Horizon Zero Dawn" (2015): the PDFs with notes, filtered by keyword.
- Bauer, "Creating the Atmospheric World of Red Dead Redemption 2" (SIGGRAPH 2019): speaker notes.
- Hillaire, "Physically Based Sky, Atmosphere and Cloud Rendering in Frostbite" (SIGGRAPH 2016): the course notes'
  cloud sections.
- Unreal Engine's documentation on the volumetric cloud component: thin on updates. The shadow map's temporal filter:
  a secondary source quoting the engine's console variables.
- Hoegfeldt, "Convincing Cloud Rendering" (Chalmers 2016): in full. Olajos (Lund 2016): searched. Toft et al.,
  arXiv 1609.05344: read.
- Wright et al., "Lumen" (SIGGRAPH 2022): the global distance field's pages with notes.
- Patry, the Ghost of Tsushima talk in Advances in Real-Time Rendering (SIGGRAPH 2021): the cloud pages.
- Rong and Tan, "Variants of Jump Flooding Algorithm" (2007): sections 3 to 5.
- Microsoft Flight Simulator: press only, no technical source found.
- Not read: Yuksel and Keyser 2008 (abstract only), Jansen and Bavoil 2010, Kniss 2003, Haggstrom 2018.
