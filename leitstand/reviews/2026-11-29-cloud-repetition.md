# The cloudscape repeats: what shows, why `variation` broke, and four ways out measured

Study of 2026-11-29 for the owner's question (Q-77): how to break the visible repetition of the voxel cloudscape
cheaply, "some kind of Wang tiling", after `variation` made tracing and marching errors. Prototypes sit behind shader
overrides that are off by default; with them off all 32 reference pictures are drawn bit for bit (**M**,
`tests/reference.spec.ts`, 14 of them the voxel model's), and the package's declarations are unchanged. Nothing here
is a landing. Every claim is marked **M** measured here, **V** read at the source named, **C** computed
from the code's own numbers, **R** recalled and not checked.

Setup: branch `proto/gw-tiling`, RX 7900 XT under Dawn/Vulkan in Node (`webgpu`), under the GPU lock. Pictures
1200 x 675 at scale 1, volume 256 x 256 x 64, 256 steps, over dunstkreis' sky, no high sheet, no clearing, no aerial
perspective volume (`horizonFadeKm` 60). Times: 2560 x 1440 at scale 0.5 (1280 x 720 rays), all cases interleaved in
one process, medians of 41 frames after 6 warm ones; the march and the composition are one compute pass, so a time is
the frame's. Scripts: `packages/gewoelk/research/repetition/` (`today.mjs`, `variation.mjs`, `light.mjs`,
`census.mjs`, `ideas.mjs`, `timing.mjs`, `sheet.py`; views and ideas in `shots.mjs`).

Pictures, in `site/public/leitstand/Q-77/`: `above.png` (the field from 10 km, nine panels), `horizon.png` (from a
rooftop, 75°), `deck.png` (stratocumulus from above and below), `sunset.png` (Sun 5°, with the light's error),
`variation.png` (the reproduced error).

## 1. The facts

**The domain (C, from `params.ts`, `clouds.ts`, `quality.ts`).** The cloudscape is one slab `extentKm` = 16 km east
and north, 2.4 km tall (3.6 with mediocris' towers), 256 x 256 voxels across at every quality but low (128) and ultra
(384), 32 to 96 levels: voxels 62.5 m across. It holds 114.0 MiB at 256 x 256 x 64 (**M**, the pass' own count: 24
bytes a voxel for flood, shape, modeling and light, plus ambient, detail noise and map).

**Where it wraps (V, the shaders).** In the march `gwVolumeCoordinate` takes `fract((ground - drift) / extent)`
(`ray.wgsl`), and the volume's sampler repeats east and north. The distance field wraps with it: the flood's jumps and
`gwVoxelDistance` take the shorter way around (`voxel.comp.wgsl`), 2 km of range in 8 bits rounded down. The summed
light wraps too: `gwSummedToSun` reads `fract(start + shift)` for 64 growing steps, 400 km, so a cloud is shaded by
the copies of its neighbours, each voxel for itself up to steps of 8 voxels (some 4.5 km out), by its layer's
statistics beyond (`light.comp.wgsl`). The map is periodic by construction (`gwFbm` with `cells` = 4 lattice cells
across), the billows too.

**What a tile holds (M, `census.mjs`).** Few clouds, and one of them dominates:

| kind, coverage | clouds | columns covered | largest cloud's share of them | reaches around |
|---|---|---|---|---|
| humilis 0.32 | 14 | 0.18 | 0.43 | no |
| mediocris 0.34 | 13 | 0.20 | 0.43 | no |
| mediocris 0.42 | 16 | 0.32 | 0.39 | no |
| mediocris 0.53 | 11 | 0.53 | 0.85 | no |
| mediocris 0.63 | 3 | 0.75 | 1.00 | yes |
| congestus 0.40 | 10 | 0.29 | 0.40 | no |
| stratocumulus 0.85 | 1 | 0.99 | 1.00 | yes |

With `cells` 4 the first octave makes four blobs across 16 km, so the eye has one large, distinctive shape per tile to
find again. That, more than the period itself, is what reads as "the same cloud in rows".

**From where the period shows (C, flat geometry, base 1.2 km).** From the ground the first copy ends 16 km out, at
4.3° over the horizon; the second lies between 4.3° and 2.1°, the third down to 1.2°, and the base meets the horizon
at 123 km. So from the ground every repeat is squeezed into a band of 4° over the horizon: 39 px tall at 675 px and a
75° field, 83 px at 1440 px. Sideways a tile spans 57° at 16 km, 28° at 32 km, 14° at 64 km, so a 75° field shows two
to five copies side by side in that band: rows (`horizon.png`, first panel, subtle; **M**). From 10 km up, looking
14° down, the deck is met 35 km out and the copies fill the frame from 29° below the horizon (16 km) to 4° (126 km):
the repetition is plain (`above.png`, first panel; **M**). The medium quality's clearing (from 40 to 150 km) and the
fade (1/e at 60 km) thin the far copies but leave the second and third whole.

**The layered model (V, `layers.ts`, `layerread.wgsl`; no picture made).** Its maps repeat too, `fract((g - drift) /
tile)`: low 24 km, middle 28 km, deep 112 km (towers; a front is placed, not tiled). Its low layer has clouds 2.5 km
across, so some 90 per tile and no dominant one. It has no distance field and no baked light: density comes from the
map at every sample, and the light is marched live.

**The high sheet (V, `highsheet.comp.wgsl`).** Its map tiles every 32 km (`tileKm`), but the same map is read again,
turned and stretched, 4 x `patchKm` = 240 km across, as the patches' field, a third time for the flakes, and the
sheet thins out patch by patch towards `reachKm` 140: "Far out the patches go one by one, long before the horizon,
where a tile would repeat in rows". It is idea b in two dimensions, and it works there because nothing is baked.

## 2. What `variation` does, and why it broke

**What it does (V, `clouds.comp.wgsl` `gwThinning`, `params.ts`).** In the march only: the map's raw field is read a
second time, turned 37° and stretched to `variationKm` (40), and raises the map's threshold by up to `variation`
where it is up, as the clearing does. A cloud's profile is then cut along a smaller mound. `cloudscapeData` scales it
down above half coverage. The voxels, the distance field, the light grid and the ambient grid are built without it.

**The error reproduced (M, `variation.mjs`, `variation.png`).** Against a march that ignores the distance field
(16,384 steps of the inside size), from above with `variation` 0.8:

| | mean difference of 255 | pixels off by more than 2 |
|---|---|---|
| no variation (the floor) | 0.70 | 11.4 % |
| variation 0.8 | 1.23 | 11.0 % |

The floor is far clouds' grain at the horizon. What `variation` adds is not grain: the near edges of thinned clouds
are missing, in bands (blue in the difference). **The cause:** inside a cloud the distance field still holds, the
march has no distance to go by, so where the thinning left nothing it strides `max(voxel, 4 x step)` "or a ray would
creep through what is not there until its steps run out". That stride is not covered by anything: it lands inside or
beyond what is left of the cloud and cuts its near face away. Your guess holds, with this precision: the density
changes without the distance field knowing, and the visible marching error is the workaround for that, not the
mismatch itself. Two more errors of the same root show in the same picture: shadows on the ground of clouds that are
gone (the ground reads the light grid, which holds them all), and the remnants' light, which the grid sums through
their removed neighbours and themselves, patched by one factor `kept` for all of it.

**Two floors of today's passes found on the way (M), not caused by anything here.** The light grid against the
density summed along the ray at every step (`light.mjs`): mean 0.56 from above, 1.96 at a 5° Sun, the lit rims darker
in the grid, as its sums are smeared into the edge voxels by the trilinear read (`sunset.png`, first error panel). And
0.03 to 0.14 % of rays run out of 256 steps along the horizon.

## 3. The state of the art

- **Nubis3 does not tile its voxels at all (V, slides with notes, advances.realtimerendering.com/s2023, "Nubis
  Cubed").** One box: "The DLC area was about 4km by 4km and we needed about 500 meters of vertical space", 512 x
  512 x 64 at 8 m; the ray "ends where it intersects the voxel grid bounding box". Several boxes were tried and
  dropped: "multiple voxel grid boxes bounded us both figuratively and literally. Keeping them in memory and switching
  between them in the inner loop of a ray-march was not ideal and lead to slow performance." The sky beyond is the
  2.5D system of 2015 to 2022, whose 2D fields "were mapped over a 16km area of our world" and are decompressed per
  sample. Whether those repeat beyond 16 km the slides do not say.
- **Frostbite repeats and breaks it by noise (V, Hillaire 2016, course notes 5.3.1,
  media.contentapi.ea.com/content/dam/eacom/frostbite/files/s2016_pbs_frostbite_sky_clouds.pdf).** "Artists create a
  weather texture having a world space size and extent over the world. That texture is scaled and repeated all over
  the world if necessary", and "A low frequency noiseL is first used to give a base shape to clouds and break down
  the repeatability of the weather texture". Density per sample from maps and noise at unrelated scales, nothing
  baked, so it is consistent by construction: what the layered model and the high sheet do here.
- **Hex and stochastic tiling (V for Mikkelsen 2022, jcgt.org/published/0011/03/05; Heitz and Neyret 2018 by its
  abstract and Mikkelsen's summary only).** A triangle lattice, each vertex a hex tile with "a random offset", the
  texture "queried three times" and blended, with an operator that keeps the histogram or, simpler, the contrast; a
  tile may also be turned. For a 2D map of heights it applies directly (Mikkelsen treats a normal map as the slopes
  of a height map and blends those). For this volume it means three reads of everything per sample, blends of density at the seams (two half
  clouds through each other), and a turned tile's baked light is wrong. Idea b below is its relative: two reads, a
  sum instead of a blend, no turn.
- **Wang tiles, corner tiles, Wang and corner cubes (R, with search summaries of Cohen 2003, Lagae and Dutré 2006,
  Sibley 2004; none read at the source).** They need a set of different tiles with matching edges or corners: 16
  corner tiles over two colours in 2D, 256 corner cubes in 3D. Each is a volume with distance field and light of its
  own, so memory times the set's size. It is the judgement of round 7 again, and it stands.
- **Unreal's volumetric cloud (search summaries of Epic's documentation and forum threads, not read in full).** The
  density is a material evaluated per sample from tiling textures at several scales; users report the repetition and
  no anti-tiling switch turned up.
- **Unigine** documents a tiling reduction for its coverage textures (search summary only; the page did not load).
- **Flight simulators (press and forum reports, not primary).** Microsoft Flight Simulator draws its clouds from a
  weather model's fields over the whole globe, so there is no tile to repeat. **Red Dead Redemption 2 (Bauer 2019):**
  the slides were not found; nothing claimed.

The pattern: nobody repeats a baked volume. Either the density is made per sample from maps and noise at unrelated
scales (Frostbite, Unreal, Nubis' 2.5D, our layered model), or the voxels are one finite place and something else
draws the horizon (Nubis3). gewoelk's voxel model tiled to the horizon is the unusual one.

## 4. The ideas

Costs are for 1280 x 720 rays, today's frame 1.03 to 1.25 ms (**M**). "March error" is the mean difference against the
march without the distance field, "light error" against the light summed along the ray, both of 255, with today's
floor in brackets. Under 15 % a time is noise.

### a. Whole clouds left out or made smaller per copy (`drop`): works with limits

Prototype: a label per column (the cloud's number, the distance to the nearest other cloud, where its copy counts
from so a cloud across the tile's edge stays one cloud), 256 x 256 rgba8, 0.25 MiB. In the march, inside a cloud of
the distance field: four texel loads and one integer hash of (cloud, copy) decide whether it is there, and how far its
threshold is raised if it stays (the clearing's own mechanism). A cloud that is gone lets the ray stride by the stored
distance to the nearest other cloud: covered, unlike `variation`'s stride. Built with 0.4 left out, up to 0.25
shrunk, coverage times 1.1.

- **Picture (M):** the rows are gone from above and the tile is no longer found at a glance; the largest cloud still
  comes back in six copies of ten, shrunk by different amounts (`above.png` a).
- **March (M):** conservative. Error 0.64 from above (floor 0.70), 0.35 at sunset (0.41). Steps 15.7 a ray (14.7).
- **Cost (M):** 1.01x to 1.10x in three views, 1.38x towards the horizon, where rays cross many clouds that are not
  there.
- **Light (M):** the grid still sums through the clouds left out. Error 0.94 from above (0.56), 2.37 at sunset (1.96):
  small at these Suns, because a cloud mostly shades itself; it is shadows without a caster on neighbours' flanks.
- **Ground shadows: unsolved.** The prototype drops a shadow where the cloud nearest to the light's way in is gone.
  At a low Sun that is not the caster, and the ground shows straight-edged patches (`sunset.png`, a and a + b).
  Without the patch, clouds that are gone cast shadows.
- **Limits:** only where the sky is separate clouds. From coverage 0.5 up one cloud is most of the tile, and a deck
  is one cloud that reaches around and cannot be left out: nothing changes (`deck` and `overcast`, same picture as
  today). And with 16 clouds a tile, one of them 40 % of the cloud, each copy is a coarse draw.
- **To build properly:** the labels on the GPU after the flood (label propagation with pointer jumping and a second
  flood for the nearest other cloud, some 30 passes over 256 x 256, small against the 24 ms of the volume); the light
  split into a cloud's own sum and the others', the others' taken by their odds, which costs either a second light
  volume (33.5 MiB) or the crisp cloud-on-cloud shadows everywhere; a ground shadow that knows the caster.

### b. The volume read twice (`twice`): works

Prototype: a second reading 1.37 times larger in every length and shifted by (0.37, 0.61) of its tile, never turned.
Densities add. The distance is the smaller of the two, the second's times 1.37. The light is the sum of both
readings' grid values, the second's times 1.37, each read at the point's place in its reading: exact, because optical
depths add and the Sun's direction is the same in both. The slab is 1.37 times taller for the second's tops. Each
built at 0.72 of the coverage, so the two together cover about as much.

- **Picture (M):** from above no row and no tile to find: the two lattices never line up again within 2192 km (137 x
  16), and clouds of the two readings run into each other and make shapes neither has (`above.png` b). One lane
  towards the horizon is left at the upper left. From the ground the sky simply looks different (`horizon.png` b).
  A deck closes: its holes need both readings clear, and their pattern is gone (`deck.png` b).
- **March (M):** conservative: 0.62 (floor 0.70), 0.33 at sunset (0.41). Steps 17.5 (14.7).
- **Light (M):** as good as today's: 0.57 from above (0.56), 1.45 at sunset (1.96), 0.74 over the deck (0.45, the
  second reading's far statistics count wider gaps).
- **Cost (M):** 1.40x to 1.61x, +0.45 to +0.66 ms a frame at this size. 0 bytes. Per step outside a cloud two modeling
  reads for one; per lit sample one more light and one more ambient read, and the near samples of the second reading
  where its cloud is within a voxel.
- **Limits:** the look changes with it. Coverage has to be recalibrated (two sparse fields make one), clouds come in
  two sizes, 1.37 apart, and they interpenetrate. The deck's mean transmission (`gwDeck`) is still one reading's.
- **Does the eye find each layer's period?** Not in these pictures at 16 and 21.9 km from above. I would not promise
  it for a sky of very few, very large clouds.

### a + b (`both`): works, but the light needs care

Each reading leaves clouds out on its own. First try: light error 3.13 from above, because a cloud of one reading that
stands inside a gone cloud of the other was lit as if deep inside it. Leaving the gone cloud's reading out of the sum
at that point brought it to 1.34 (floor 0.56), 3.11 at sunset (1.96). Cost 1.42x to 1.77x. It adds little to b's
picture and brings all of a's open ends.

### c. Rigid variants per tile (mirrors, quarter turns, shifts): fails on paper

A mirror or a turn changes the Sun's direction in the volume's frame, so each of the 8 orientations needs a light
volume of its own (33.5 MiB each at 256 x 256 x 64). Shifts keep the light, but neighbours no longer meet at the
seams, so every tile needs clear borders: lanes of clear sky every 16 km, a new period the eye finds faster than the
old one, and impossible for a deck. Idea a does what shifts would, without seams.

### d. A wider domain (`wide`): works, and the first step is free

No shader change: `extentKm` and `cells` grow together, so the clouds keep their size.

| volume | voxels across | memory | picture (M) |
|---|---|---|---|
| 32 km, 256 voxels | 125 m | 120 MiB (map 1024) | four times the clouds per tile; from the ground no copy above 2.1°; from above the period still shows, two copies across; near clouds hold up |
| 64 km, 256 voxels | 250 m | 144 MiB (map 2048) | no repetition in any view; near clouds fray and flatten, the billows (0.5 km) are under two voxels |
| 64 km, 512 voxels | 125 m | about 456 MiB (C) | no repetition and clouds as at 32 km |

Cost (M, for 64 km): 0.92x to 1.21x, noise but for the horizon view. March and light as today's in kind; the light
error grows with the voxels, from above 0.95 at 125 m and 1.19 at 250 m against 0.56. A clipmap, a fine volume around the camera in a coarse one from one
aperiodic map, would give 64 km's reach with today's near detail: a second set of volumes (+114 MiB), a second read
where the two meet, and a rebuild of the fine one whenever the window moves (24 ms as the README has it, spread by
the keyframes that exist). Not built. It is what Nubis3 does in spirit: fine voxels near, something coarser beyond.

### d + b (`wideTwice`): the best picture for the cost

32 km and 43.8 km, 256 voxels, 120 MiB: no repetition found in any view (`above.png`, last panel, `horizon.png`,
last panel), near clouds as at 32 km. March 0.63 (0.70), light 0.71 from above (0.56), 2.17 at sunset (1.96). Cost
1.27x to 1.42x.

### e. Variation where it is consistent, in the map: collapses into d for the voxels, works for the layers

Whatever goes into the map before the voxels are built is consistent, but the volume is the thing that repeats, so an
aperiodic map only pays over a wider volume: that is d. For the layered model and the high sheet it is right as it
stands: a broad field raising the threshold per sample is consistent there, since nothing is baked (the high sheet
does it already). Not prototyped for the low layers.

### f. Perceptual help only

`bend` (my addition): the volume read on a lattice bent by three sine waves across their headings, which keeps
areas; distances are divided by the bend's largest stretch (1.35 here), so the march stays conservative (M: 0.75
against 0.70), and the light is wrong by the local turn (M: 0.60 against 0.56, 2.39 against 1.96 at sunset). Cost
1.04x to 1.12x, 0 bytes. **Fails as a fix:** the rows curve, the same clouds still stand in them (`above.png`,
second panel). The fade and the clearing exist and help from the ground only. A height or thickness per tile cuts
clouds at the tile's edge unless it is as smooth as the bend, and then it is as weak.

### The numbers together (M)

| | march error above / sunset | light error above / sunset | steps above | frame, 4 views | bytes |
|---|---|---|---|---|---|
| today | 0.70 / 0.41 | 0.56 / 1.96 | 14.7 | 1.03 to 1.25 ms | 114.0 MiB |
| variation 0.8 | 1.23 / not run | not run | 15.4 | not run | 0 |
| bend | 0.75 / 0.42 | 0.60 / 2.39 | 18.8 | 1.04x to 1.12x | 0 |
| a. drop | 0.64 / 0.35 | 0.94 / 2.37 | 15.7 | 1.01x to 1.38x | +0.25 MiB |
| b. twice | 0.62 / 0.33 | 0.57 / 1.45 | 17.5 | 1.40x to 1.61x | 0 |
| a + b | 0.58 / 0.27 | 1.34 / 3.11 | 18.3 | 1.42x to 1.77x | +0.25 MiB |
| d. 64 km, 250 m | 0.75 / 0.58 | 1.19 / 1.97 | 16.4 | 0.92x to 1.21x | +30 MiB (map) |
| d. 32 km, 125 m | 0.67 / 0.42 | 0.95 / 2.01 | 15.3 | not run | +6 MiB (map) |
| d + b, 32 km | 0.63 / 0.36 | 0.71 / 2.17 | 17.5 | 1.27x to 1.42x | +6 MiB (map) |

Towards the horizon from the rooftop, march error and light error: today 0.19 and 0.29, bend 0.18 and 0.37, drop 0.20
and 0.57, twice 0.19 and 0.25, a + b 0.20 and 0.84, 64 km 0.28 and 1.13, 32 km 0.20 and 0.59, 32 km twice 0.23 and
0.54. No ray ran out of steps there in any of them. The wider volumes' larger light error is the coarser grid's own:
its voxels are two and four times as wide.

## 5. Recommendation

1. **Widen the tile first: 32 km by default.** It costs nothing a frame, no API, and removes every copy above 2.1°
   from the ground. It makes voxels 125 m: look at `above.png` and `horizon.png`, panels "32 km", against "today"
   before deciding; the kinds' `grid` and `billowKm` may want a second look at that size. `cells` has to follow
   `extentKm`, which today is the caller's business: one number, the clouds' size in km, would be the honest input.
2. **Build b as the named dial.** A creation option, as it is compiled into the march: `readings: 1 | 2`, off by
   default and on in `cloudQuality` from `sampling: "high"`, where half a millisecond is affordable; the scale 1.37 and the
   shift stay inside. It is the one idea that keeps the distance field conservative and the light exact with no new
   memory, and it also works for decks. With 32 km it gave the best pictures here.
3. **Leave a for later, if at all.** It needs labels on the GPU, a split light and a ground shadow that knows its
   caster, for a result that only holds below half coverage. b does more for less.
4. **Retire `variation` in the voxel model** when b lands: it is the source of the errors, and nothing else fixes its
   stride short of a's stored distance. For the layered model the same idea is sound and unbuilt.

**What building b properly takes:** the overrides become the option; `coverage` recalibrated so the sky's share stays
what the number says (the census' "columns covered" gives the curve); the deck's means for two readings; the sunlight
table's top row raised to the second reading's tops (`sunlightRows` takes the slab's own top today); one noise read
shared by both readings where a point is in both (it is read twice now); the keyframes and the morph are untouched,
since the volumes are the same; reference pictures change only with the option on; a GPU test that holds the march
against the brute one and the grid against the summed light, as `ideas.mjs` does.

## 6. Open, and not checked

- No picture or timing of the layered model was made; its numbers are read from the code.
- No aerial perspective volume and no high sheet in any picture; the hero has both, and both hide far copies a little.
- Times are for one size and one volume; the low quality (128 voxels, 1/3 scale) was not run.
- The labels come from the CPU in the prototype (`labels.mjs`); the GPU build of a is an estimate.
- Wind and evolution were not run: both readings drift with the one `drift`, so they move as one sky; with
  keyframes the second reading morphs with the first.
- The 24 ms rebuild is the README's number, not measured again.
- Whether b's two sizes of cloud read as natural for every kind is a question of taste, and needs your eye.

## 7. Built

Decided by the owner on 2026-11-29 (Q-77): the tile 32 km by default and its size configurable, the volume read twice
from the quality high on, no dropping of clouds, `variation` retired in the voxel model. Built on the same branch
after a merge of main (5b2386b); the study's overrides, the bend, the drop and the labels are gone from `src`.

**The tile.** `extentKm` is 32 by default and `update` refuses a value outside 16 to 64 with a `RangeError` that names
the bounds, before it takes anything over. The lower bound is the owner's "down to 16 km"; by the code the first thing to break below it
is the distance field, whose 2 km must fit a quarter of the tile, at 8 km (**C**, not tried). The upper one is where the finest grid
(ultra, 384 voxels) reaches the size at which near clouds fray. The clouds keep their size whatever the tile's:
`cellKm`, 4, a lattice cell of the map, takes the place of `cells`, and a tile holds `extentKm / cellKm` of them,
rounded. Voxels across, by quality (**C**), and what was seen from under the nearest clouds at 256 voxels
(`built-fray.png`, **M**): they hold their shape to 156 m and fray at 188 m and beyond.

| quality | voxels | 16 km | 32 km | 64 km |
|---|---|---|---|---|
| low | 128 | 125 m | 250 m | 500 m |
| medium, high | 256 | 62.5 m | 125 m | 250 m |
| ultra | 384 | 42 m | 83 m | 167 m |

So medium and high hold up to some 40 km, ultra to 64, and low is past the limit at the default already. At low's
third of the frame that hardly shows (`built-low.png`, **M**), so its grid is left at 128; 192 voxels would cost 30.8
MiB for 14.5.

**Read twice.** `readTwice`, a creation option, false by default, true in `cloudQuality` from `sampling: "high"`. The
plainest name I found: it is what the owner called it, it says what the march does, and it is a boolean beside
`keyframes`, `dither` and `high`; `readings: 1 | 2` would promise a third reading nobody plans. The second reading is
1.37 times larger in every length and shifted by (0.37, 0.61) of its tile, constants in `params.wgsl`, documented
there and in the README. The deck's mean transmission now counts both readings.

- **March conservative (M, test):** against a march without the distance field, mean difference 0.296 of 255 read
  once and 0.295 read twice.
- **Light exact (M, test):** against the density summed along the ray, 0.698 read once and 0.703 read twice: the
  floor is the grid's own, the second reading adds nothing.
- **Coverage recalibrated (M, `covered.mjs`):** the share of the sky's columns a volume covers was measured for
  coverage 0 to 1 in twentieths, four seeds, on the default cloudscape, and kept as a table of 21 numbers; each of two
  readings is built at the coverage whose share f' gives 1 - (1 - f')² = f. Checked on the five kinds over 40 tiles
  each way, read once against read twice: humilis 0.166 and 0.168, mediocris 0.334 and 0.333, congestus 0.284 and
  0.281, stratocumulus 0.992 and 0.992, stratus 1 and 1. It is the covered share that is kept; the second reading's
  clouds are 1.37 times taller, so the water is not.

**Retired.** `variation` and `variationKm` are gone from `CloudscapeParams`, the uniform and the march, and the stride
through thinned cloud with them. The clearing used the same stride; under the medium clearing the march without it is
nearer the brute one (**M**: 0.58 against 0.88 from above, 0.18 against 0.21 towards the horizon) for 8 to 10 % of a
frame, which is noise. The layered model never had a `variation` and shares none of this code: nothing changed there.

**Names (surface snapshot updated on purpose).** Came: `CloudPassOptions.readTwice`, `CloudscapeParams.cellKm`,
`readTwice` in `ResolvedQuality.voxel`. Went: `CloudscapeParams.cells`, `.variation`, `.variationKm`. No exported value
came or went.

**What a tile holds now (M, `census.mjs`):** at 32 km 45 to 62 clouds for the kinds at their own coverage, the largest
11 to 22 % of the cloud, where 16 km had 10 to 22 with one of 40 %.

**What follows the tile by itself:** the light's tolerance (0.57° at 35° now), the billows' cells, the flood's reach,
the ground's shadow, the keyframes' keys, the presets and the site's figures and hero, none of which name a tile size.
`cellKm` scales with `size` as the extent does.

**Tests.** `tests/tile.spec.ts`: the default, the cells, the quality's default, the coverage's mapping, the bounds, and
the two GPU checks above, for one reading and two. The brute march needs nothing from the package: a distance field
of a meter's reach and 16,384 steps. The light summed along the ray is `tests/direct.ts`, which rewrites the march's
shader as the pass makes it. All of gewoelk's tests under the GPU: 85 pass, and the 14 voxel references differ.

**References that move, not remade:** all 14 of the voxel model, `noon-`, `sun3-` and `fullMoon-` each `-fair-voxel`,
`-scattered-voxel`, `-towering-voxel`, `-overcast-voxel`, and `noon-scattered-voxel-linear`,
`noon-frontAhead-voxel`: at medium the tile is 32 km, so every one draws other clouds (mean 8 to 51 of 255). The 18 of
the layered model are bit for bit.

**Timings (M).** Main's `dist` against the built one in one process, interleaved, medians of 41, each quality's own
steps, volume and readings at a scale of 1, so the size is the rays'. Memory is the same: 14.5 MiB low, 114.0 MiB
medium and high.

| rays | view | low | medium | high |
|---|---|---|---|---|
| 1280 x 720 | horizon | 0.57 to 0.58 ms, 1.02x | 1.06 to 1.06, 1.01x | 1.00 to 1.47, 1.47x |
| | above | 0.25 to 0.28, 1.10x | 0.91 to 0.80, 0.88x | 1.05 to 1.60, 1.52x |
| | overcast | 0.77 to 0.76, 0.99x | 1.28 to 1.22, 0.96x | 1.52 to 2.38, 1.56x |
| | sunset | 0.38 to 0.39, 1.04x | 1.13 to 1.12, 0.99x | 1.14 to 1.53, 1.34x |
| 2560 x 1440 | horizon | 1.66 to 1.68, 1.01x | 2.71 to 2.66, 0.98x | 2.53 to 3.58, 1.41x |
| | above | 0.76 to 0.91, 1.20x | 2.38 to 2.35, 0.99x | 2.73 to 4.01, 1.47x |
| | overcast | 2.56 to 2.55, 0.99x | 4.02 to 3.91, 0.97x | 3.98 to 5.90, 1.48x |
| | sunset | 1.18 to 1.35, 1.15x | 2.47 to 2.47, 1.00x | 2.49 to 3.35, 1.34x |

Low and medium are within the noise but for low from above at the larger size, 1.20x, 0.15 ms: its voxels are 250 m
now. High pays for the second reading, 1.34x to 1.56x.

**Site.** `/gewoelk/` and `/moep` loaded on port 4335 under Chromium with WebGPU on the RX 7900 XT, every figure
scrolled into view: no console error or warning. The figure's `variation` slider line is gone; the chapter's two
passages and the README say 32 km and 125 m, a paragraph in "From a map" tells of the two readings, and `site/FACTS.md`
has three rows for it. The pages were loaded at night, so their clouds were not looked at there.

**Pictures:** `site/public/leitstand/Q-77/built-horizon.png`, `built-above.png`, `built-deck.png`, `built-sunset.png`,
each main at medium, the build at medium and at high, and 16 km at high; `built-fray.png`; `built-low.png`.

**Scripts.** `research/repetition/` keeps `covered.mjs`, `pictures.mjs`, `timing.mjs`, `census.mjs` with `lib.mjs`,
`labels.mjs`, `shots.mjs` and `sheet.py`, all run on the built code. `today.mjs`, `variation.mjs`, `light.mjs` and
`ideas.mjs` needed the overrides and are removed; they are in the branch's history at 918ea25.

**Left.**
- The layered model's low and middle layers still repeat every 24 and 28 km; a broad field over their threshold
  would be consistent there and is not built.
- Wind: the drift wraps at 8192 km, a multiple of 16 and 32 km but not of the second reading's 43.84 km nor of a tile
  such as 40 km, so those clouds jump once when the drift wraps, every twelve days at 8 m/s, as the layered model's
  layers and the detail noise already do. A fix needs a drift per period, in f64 on the CPU.
- Change over time was not run: with keyframes both readings morph together, as they read the same volumes.
- The sunlight table's rows and the light grid's span still end at one reading's top; the second's tops stand 1.37
  times higher and take the top row's light.
- The noise is read once per reading where a point is in both clouds; one read could serve both.
- The figure that sets tile size against resolution (gw-115) is not built; `built-fray.png` is its material.
- The 14 voxel references want remaking once the look is approved.

**After main's fix to clouds through clouds (0e2ca69), merged in.** The references were copied in again: the 18 of the
layered model are bit for bit, the same 14 of the voxel model move. All other tests pass, 87 under the GPU.
`tests/throughover.spec.ts` now runs with the cloudscape read once and read twice, and passes both with its bound
untouched. Its scene is pinned to the 16 km tile it was laid out on: on the new default of 32 km the same scene draws
other clouds and measures a mean error of 3.6 % read once and 4.4 % read twice against the bound of 3 % (**M**), so
the order's approximation depends on the scene more than the bound allows for; that is the fix's to judge (Q-82), not
changed here. `tests/direct.ts` finds the march's group by other bindings, as the deep layer's light left it. The
timings and the `built-*.png` pictures above were made against main at 5b2386b; the fix touches the march only where
a deep layer is on, which none of them has. `/gewoelk/` and `/moep` loaded again without console errors.
