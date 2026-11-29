# What the stars cost, and a structure that costs by the stars drawn

Study of 2026-11-29 for the owner's questions on the stars pass' fixed cost, a series by star count, encodings by
cluster and a level of detail that follows the zoom. No library source was changed. Every claim is marked **M**
measured here, **V** verified in a source, **C** computed from the catalog or the pass' own formulas, **R** recalled.

Setup: RX 7900 (Navi 31) under Dawn/Vulkan in Node (`webgpu` 0.6.1), timestamp quantization off, 2560x1440, EV100
-6.5, the site's params (`tests/reference.ts` FIXED: knee 1, spread 1, glare 0, psf 0.7, threshold 1/2048, no
twinkle), the air on, view towards Cygnus' Milky Way (RA 305, Dec 40, 2026-08-12 21:00 UTC, Potsdam), capacity 256,
tiles 16. Every case interleaved in one process (every other round backwards), medians of 21 rounds (series) or 15
rounds of 3 frames back to back, the last timed (prototypes, floor). GPU load: 1 to 3 % before each run, 62 to 76 %
during it, all of it the bench's own; nothing else ran on the GPU. All scripts and results are in
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/stars-cost/`
(`series.mjs`, `proto.mjs`, `floor.mjs`, `pop.mjs`, `lod.mjs`, `enc.mjs`, `decode.mjs`, the fork of the package in
`fork/`, the CSV `series.csv`); that folder does not survive a reboot, so the scripts, results and the fork are kept in
`~/.claude/projects/-mnt-data-Development-himmel/keep/stars-cost-prototypes.tar.gz`.

## 1. The series

The brightest N stars of the three tier files (sorted by their magnitude code, then by file order), routed as
`starsPassOptions` routes them today: side records to V 8.23 as the compact catalog, the rest of tier 1 as faint stars
in tiles, tiers 2 and 3 as deep stars summed. "Whole" is the encode from a first to a last timestamp mark and includes
the buffer clears between the passes; the stage columns are the pass' own timestamps. Display pass (neutral tone
curve, dark-adapted eye, white balance). File: one file in today's tier layout holding exactly those N stars, written
and gzipped (-9) in scratch. GPU memory: everything the pass allocates, without the Milky Way map (the 8k map with its
mips is some 179 MB, C). All **M**.

| N | faintest V | file raw / gz | GPU MiB | whole 120° | 85° | 30° | 10° | bin 85° | deep 85° | spread | compose 85° |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 10,000 | 6.63 | 353 KB / 113 KB | 40.2 | 0.428 | 0.353 | 0.349 | 0.346 | 0.033 | | 0.068 | 0.205 |
| 20,000 | 7.23 | 390 / 196 | 41.0 | 0.436 | 0.359 | 0.351 | 0.348 | 0.034 | | 0.067 | 0.209 |
| 40,000 | 7.88 | 511 / 319 | 42.4 | 0.449 | 0.372 | 0.357 | 0.355 | 0.039 | | 0.067 | 0.217 |
| 80,000 | 8.50 | 755 / 526 | 85.2 | 0.518 | 0.456 | 0.408 | 0.414 | 0.042 | 0.047 | 0.068 | 0.249 |
| 160,000 | 9.19 | 1,231 / 929 | 85.7 | 0.588 | 0.512 | 0.424 | 0.415 | 0.043 | 0.097 | 0.067 | 0.252 |
| 320,000 | 9.88 | 2,196 / 1,728 | 86.6 | 0.708 | 0.616 | 0.488 | 0.421 | 0.043 | 0.197 | 0.068 | 0.256 |
| 640,000 | 10.56 | 4,114 / 3,322 | 88.5 | 0.880 | 0.772 | 0.550 | 0.435 | 0.043 | 0.351 | 0.067 | 0.257 |
| 1,280,000 | 11.31 | 7,954 / 6,498 | 92.3 | 1.163 | 1.029 | 0.695 | 0.465 | 0.043 | 0.599 | 0.068 | 0.256 |
| 1,501,268 | 11.50 | 9,283 / 7,596 | 93.5 | 1.249 | 1.104 | 0.729 | 0.472 | 0.043 | 0.675 | 0.067 | 0.256 |

Baselines at 85° (whole, ms, **M**): no catalog (the Milky Way alone) 0.184; one star 0.330; N = 40,000 0.372; its
Milky Way off (flag) 0.311, compiled out 0.292; twinkle on 0.374 (no change); skirt (spread grid) off 0.259; air off
0.334. The same at 120° / 30° / 10° are in `series.csv`, which also holds per case the tile stars drawn, the stars with
a skirt, the tiles holding a star, the deep blocks drawn and the memory by buffer.

What the numbers say:

- Up to tier 1 the pass costs 0.35 ms at 85° whatever N: 0.33 ms of it is there with one star (**M**). Tier 1 alone,
  the owner's 0.365, sits between the 40,000 and 80,000 rows, as yesterday's bench had it.
- From 80,000 on, the deep (sum) pass grows with the stars in view: 1.27 ns a star at 85°, 533,000 stars in 8,331
  blocks for 0.675 ms (**M**, C).
- The file costs 40.5 bits a star gzipped for all tiers, 90 bits for the first 10,000 (whose side records dominate)
  (**M**).
- Memory: 40 MiB with no deep stars, of which the star data is 0.6 MiB; the rest is the tiles' entries (14.1 MiB at
  capacity 256), the spread grid (25.4 MiB) and with deep stars their sums (42.2 MiB) (**M**). The stars are the
  smallest item on the GPU.

## 2. Where the floor goes

The compose pass, parts patched out one at a time in the library's own shader (`floor.mjs`, 10,000 stars, 85°, **M**,
spread p10 to p90 under 3 %):

| compose pass, adding | ms | step |
|---|---|---|
| the store alone (29.5 MB rgba16float) | 0.037 | 0.037 |
| the finish: background read, dark-adapted eye, white balance, tone curve | 0.055 | 0.018 |
| the pixel's ray, the air table's lookup, the sky test | 0.099 | 0.044 |
| the tile loop (the stars) | 0.128 | 0.029 |
| the spread grid's read | 0.140 | 0.012 |
| the Milky Way without the two extra rays its mip level takes | 0.189 | 0.049 |
| the two extra rays (full pass) | 0.203 | 0.014 |

At 120° the ray, air and Milky Way steps are larger (0.071, 0.049, 0.063), the bent projection's math (**M**). Around
the compose pass: the spread grid's five dispatches 0.067 ms whatever the stars, the bin pass' three dispatches 0.017
ms for one star (about 6 µs per dispatch and its barrier on this GPU), and 0.046 ms of clears and gaps between the
passes (the spread grid's 12.6 MB of sums cleared every frame; 0.026 without the spread grid, 0.018 with no catalog)
(**M**). One star at 85°: 0.200 + 0.067 + 0.017 + 0.046 = 0.330.

The Milky Way in a pass that fills the sky anyway (a stand-in sky pass that writes every pixel, `sky.comp.wgsl` in the
fork, **M**): writing alone 0.035 ms; with the Milky Way 0.114 at 85° and 10°, 0.191 at 120°. Of the 0.079: the air
lookup 0.037 (shared with a real sky pass that already looks the air up), the two extra rays 0.009, the stops decode
0.007, the texture read nothing measurable, the rest (the rotation, atan2, asin) about 0.026. Read at half resolution
0.079, at a quarter 0.050, but neither equals the reference: a quarter changes 0.72 million pixels by at least one
display step at 85° (max 14 steps) (**M**).

**What the visible stars alone need**: prototype B4 below, the same picture, 0.020 ms for one star and 0.048 ms for
10,000 at 85° (**M**). The rest of today's 0.35 ms is the Milky Way, the per-pixel finish, the spread grid and the
passes' fixed overhead, none of which depends on the stars.

## 3. Structures that cost by the stars drawn, prototyped

Copies of the package in `fork/`, compared against the library's own pass in the same frame sequence. To be fair to
both, each runs after the stand-in sky pass: A (today) composes over the stand-in's sky as the hero's stars pass does
over dunstkreis' (linear output, background on); the B variants find the sky with the Milky Way already in the target.
Picture: the exposed linear frame read back, compared pixel by pixel through 1 - e^-x and sRGB in 8-bit steps.

| variant | what | 1 star 85° | 10,000: 120° / 85° / 30° / 10° | 40,000 85° | 160,000 85° | 1.5 M 85° | memory |
|---|---|---|---|---|---|---|---|
| A | today | 0.242 | 0.329 / 0.260 / 0.250 / 0.246 | 0.283 | 0.430 | 0.915 | 40 to 94 MiB |
| B1 | A's tiles, compose only over the tiles a star or skirt reaches, in place; Milky Way in the sky pass | 0.093 | 0.146 / 0.141 / 0.148 / 0.122 | 0.170 | 0.332 | 0.855 | same |
| B2 | B1, the spread grid replaced by each skirt drawn exactly per star into fixed-point sums | 0.030 | 0.135 / 0.133 / 0.182 / 0.159 | 0.171 | 0.400 | 0.920 | +19 MiB |
| B4 | no tiles, no compose: each drawn star a quad with additive blending, each skirt a quad from per-skirt tables | 0.020 | 0.045 / 0.048 / 0.062 / 0.045 | 0.060 | tier 1 only | | 26 to 29 MiB |
| B-MW | add to B: the Milky Way's cost in the sky pass | +0.079 at 85°, +0.156 at 120° (0.042 at 85° with the air shared) | | | | | |

Stars' passes summed, ms, **M** (the whole including clears and barriers is 0.026 to 0.035 higher for every B variant;
most of that is the tile clears B4 no longer needs). B3, every star scattered into sums with no tiles at all, failed the
picture in a first run (up to 78 steps around bright stars): the deep layout has no proper motion, so the bright stars
move by up to two pixels at 10°, and its magnitudes are sixteenths. It was dropped.

Pictures against A (**M**), all N and views of the table: B1, B2 and B4 change no pixel by a display step; the largest
difference is 0.08 (B1) and 0.20 (B2, B4) of a step; 0 to 656 pixels move by more than the cut-off (1/2048 of display
white). The total light of stars and Milky Way is 0.03 to 0.3 % higher, the sky's half floats rounded once more. "A
again" is bit-equal.

How the skirts stay equal: the spread grid is linear and each of its levels' paths (the splat, the halvings, the tents,
the last bilinear read) is separable, so one star's response is the sum over levels of its share times a product of two
1D chains. `skirtkernel.wgsl` in the fork evaluates it exactly for three levels (what 1440 pixels at a 30° viewer field
need, `spreadLevels`), Gaussians beyond. A first version with Gaussians for the coarser levels missed by up to 9
steps at 4 to 16 pixels from bright stars (**M**). Where skirts overlap, the spread curve belongs to their sum: each
skirt's quad computes the sum of its neighbours' skirts (found per skirt, up to 8) and adds its share of the curve of
the sum, so the quads add up to the curve of the sum. Without that, 302 pixels at 30° were off by up to 23 steps
(**M**).

What reaches 0.05 ms for a naked-eye sky (10,000 stars, V 6.6): B4, the stars alone, 0.045 to 0.062 ms over 120° to
10°, three passes (a bin dispatch writing each star's image, a dispatch preparing the skirts' tables, one render pass
with two draws) (**M**). What does not: anything that still runs per pixel (B1's sparse compose still visits 21 % of the
tiles for 10,000 stars at 85° and 55 % for 40,000, and takes 0.043 to 0.068 ms for it), the spread grid (0.067 fixed),
and the Milky Way, which costs 0.04 to 0.08 ms at 85° wherever it runs (**M**). Its cost is ALU, not the texture read:
a cube map of the Milky Way in the frame of the observer (rundbild's layout) would replace atan2 and asin by the
hardware's lookup; not measured.

Not solved: the deep stars. Tiers 2 and 3 at 85° cost 0.58 to 0.60 ms in every variant (**M**). Their sums need a
read and a clear per pixel they touch, and at 85° they touch most tiles.

## 4. Encoding by cluster

Today (**C**, from the layout): a record is 48 bits (place 16 + 16 bits in one of 384 cells, magnitude 8 bits in
sixteenths from -2, B-V 8 bits in hundredths from -0.5), plus a cell word per 64 stars, plus the side records of 64
bits (proper motions, V and B-V in hundredths) for the 25,024 stars to V 6.5, plus the empty slots of each cell's last
block. The position step is at most 0.79" (a cell's 11.25° over 65,536 at a face's middle, half that at its corners).
On the GPU: blocks of 97 words, 48.5 bits a star; the compact catalog 96 bits a star; the tile path's splats 384 bits
per slot.

Designs written on the real catalog (`enc.mjs`, sizes **M**, precision **C**): the stars to V 6.5 kept as today; the
others in bands of a magnitude, each band in tiles of a quadtree on the cube's faces (level 4 for V 6.5 to 8, 5 to V 10,
6 to 11.5), positions in 15, 14 or 13 bits a coordinate local to their tile (the same step as today: lossless against
today's places, 0.006" off, which is rounding of the tile corner), the magnitude 4 bits within the band (sixteenths, as
today), per nonempty tile 32 bits of header, byte planes sorted by tile and y with y as a delta, gzip -9.

| | bits a star raw | gzipped | precision kept | GPU |
|---|---|---|---|---|
| today's files | 49.5 | 40.5 | 0.79" step, 1/16 mag, 0.01 B-V | 48.5 bits (blocks) |
| D1: tiles by band, 8-bit B-V | 41.1 | 37.0 | as today | 41 bits (a word of 13 + 13 + 4 bits and a color byte per star, a tile word per 64) |
| D2: D1 with 32 B-V classes (quantiles) | 38.1 | 35.0 | B-V rms 0.025, but up to 0.49 in the reddest class, RGB up to 25 % off | 37 bits |

Field entropies, the floor for any coder of today's values: magnitude code 5.5 bits, B-V 7.5 bits, 32 classes 5.0
(**C**). D2's color loss is visible for the reddest stars; 6 bits uniform in B-V would be the next thing to try (not
measured). The gain over today's gzipped files is 9 % (D1) to 13 % (D2): gzip over byte planes already takes most of
what local offsets give.

Time: a kernel reading 1.5 million stars, decoding direction, magnitude and color and summing them takes 0.0687 ms in
today's blocks (6.06 bytes a star), 0.0685 ms packed (5.13 bytes) and 0.0684 ms as four floats (16 bytes) (**M**,
`decode.mjs`). Neither the decode nor the bandwidth shows. A tighter encoding gains size only; on the GPU the packed form
can be kept (it is what the shader reads today), saving 1.3 MiB of 94 at 1.5 million stars.

Other projects: Stellarium's current `Star.hpp` (master, Gaia era) has Star1 of 48 bytes, Star2 of 32 and Star3 of 16
bytes with absolute positions (Star3: RA and Dec in 24 bits of 0.1", magnitude 8 bits in 0.02 from 16, B-V 8 bits)
(**V**, github.com/Stellarium/stellarium `src/core/modules/Star.hpp`). Its older catalogs stored positions relative to
the zone's center of a geodesic grid, levels by magnitude, Star2 of 10 and Star3 of 6 bytes with 5-bit magnitudes within
a file's range (**R**, not verified). Gaia Sky streams an octree whose nodes hold the brightest stars of their volume,
loaded by the solid angle a node spans; Celestia keeps all stars in memory in an octree sorted by brightness for culling
(both **R**; Gaia Sky's documentation pages I tried returned 404).

## 5. A number of stars that follows the zoom

The pass' own cut-off (the formula of `starTierFor`): a star shows where its exposed peak, (pixels per radian)² /
(2π σ²) times its illuminance times the exposure, reaches the threshold. At 2560x1440, σ 0.7 px, threshold 1/2048:

    m_cut = 12.26 + 5 log10(ppr / 786 px/rad) + 0.753 (-6.5 - EV100)      (C, before the air's extinction)

with ppr = H / (2 tan(fov/2)) at the view's middle. Counted on the real catalog in the Cygnus view (`lod.mjs`, **C**):

| fov | m_cut at EV -6.5 | stars above it | at EV -2.5 | above it | drawn to m_cut + 0.5 | cells | blocks (KiB) at -2.5 |
|---|---|---|---|---|---|---|---|
| 120° | 11.21 | 417,748 | 8.20 | 19,966 | 34,232 | 142 | 664 (249) |
| 85° | 12.26 | 382,422 (all) | 9.25 | 39,279 | 65,840 | 89 | 1,266 (475) |
| 60° | 13.26 | 270,615 (all) | 10.25 | 75,840 | 126,098 | 62 | 2,526 (947) |
| 30° | 14.93 | 109,732 (all) | 11.92 | 109,732 (all) | 109,732 | 27 | 2,617 (981) |
| 10° | 17.36 | 16,492 (all) | 14.35 | 16,492 (all) | 16,492 | 8 | 721 (270) |
| 1° | 22.36 | 193 (all) | 19.35 | 193 (all) | 193 | 2 | 198 (74) |

The answers:

- **The pop.** At the site's night exposure the cut-off at 85° is V 12.3, past the catalog's 11.5: tiers 2 and 3 are
  needed already at 85°, not from 30° on as the hero loads them. Measured with the library's display pass (`pop.mjs`,
  **M**): adding tiers 2 and 3 to tier 1 at 85° changes 1.0 million pixels by at least one display step, 174,000 by
  ten or more, the brightest by 120 steps, and lifts the frame's mean display value from 2.9 to 4.7 (with the Milky Way;
  1.2 to 2.3 without). At 120° 0.7 million pixels, at 30° 1.0 million. That is the strong pop the owner sees. Part of the
  added light is counted twice, as the Milky Way's calibration holds the Tycho-2 light already (the design's 146 %).
- **Constant count while zooming.** With a catalog that ends at 11.5 it cannot stay constant: at EV -6.5 every star of
  the view is above the cut-off from 85° down, and the count falls with the area, from 382,000 at 85° to 16,000 at 10°.
  Constant counts need stars to about V 17 at 10°, Gaia's depth (C). At brighter exposures (moonlight, EV -2.5) the
  limit does follow the zoom down to about 30°.
- **Without a pop.** A star entering at m_cut has its peak at the threshold, 1/2048 of display white, and brightens
  continuously as the view narrows (the peak grows with ppr²): nothing pops as long as the magnitude drawn to is at least
  m_cut and moves continuously. Drawing to m_cut + 0.5 with the light faded in by smoothstep over that last half
  magnitude also keeps the sum path's glow continuous, and the Milky Way's scale follows the same magnitude (the
  design's section 5.2 rule). Light moves from the map into the stars, the total stays.
- **What today's layout allows.** On the GPU, already: `deepStarBlocks` draws a prefix of each cell's blocks to a
  magnitude by `cellDepths` in quarter magnitudes, so a continuous limit is a parameter (`magnitudeLimit`, `deepStars`)
  and a fade, no new encoding. What it does not allow is fetching a prefix: byte planes over the whole file inside one
  gzip stream mean a file is read whole. Streaming needs per-cell runs of blocks compressed each on its own with an index
  of offsets, fetched by range requests into one file or one file per face and tier. Whether GitHub Pages answers range
  requests is recalled, not checked (**R**); a file per face and tier (18 files) avoids the question.
- **A zoom from 85° to 10° over two seconds** (60 fps, geometric, nothing evicted, **C**): at EV -6.5 the 85° view needs
  2.7 MB of blocks (90 cells, 7,120 blocks) before it starts, and nothing more afterwards. At EV -2.5 it needs 475 KB to
  start, then new blocks in 29 of the 120 frames, 30 to 80 KB each, 1.6 MB in all, 2.1 MB resident at the end. 80 KB is
  one `writeBuffer` per frame; its upload was not measured (PCIe does 80 KB in some 10 µs, R). The largest GPU frame of
  the zoom is its first, the 85° view with all tiers: 1.10 ms today (series, **M**), 0.47 ms at its end.

## 6. Recommendation

In steps, each keeping the reference pictures unless named.

1. **Load to the cut-off, continuously.** Draw to m_draw = min(m_cut + 0.5, what is loaded) with the fade over the last
   half magnitude, the Milky Way scaled by m_draw. Load tier 2 for 85° views at night, not from 30°. This fixes the pop;
   it is a wanted difference against today's 85° reference (the hero at 85° gains V 9 to 12 stars) and needs the
   owner's yes, and the Milky Way's anchor checked first (design question 1). Cost at 85° with all tiers: 1.1 ms today.
2. **The Milky Way out of the stars pass**, into the sky pass that fills every pixel anyway, sharing its ray and air.
   Equal picture (B1, M). Saves 0.05 to 0.06 ms in the stars pass, costs about 0.04 ms in the sky pass at 85° (M,
   stand-in). Then a cube map of the map in the observer's frame to drop atan2 and asin (not measured).
3. **The skirts per star**, exactly, by the separable kernel; the spread grid, its 25 MiB and its 0.067 ms fixed cost
   go. Equal picture (B2, B4, M). Risks: exact for three levels only (more levels at higher resolutions or a narrower
   viewer field fall back to Gaussians, which missed by up to 9 steps), 8 neighbours and 8,192 skirts per frame in the
   prototype.
4. **The tile-path stars as additive quads** (B4): 0.045 to 0.064 ms for 10,000 stars, 0.060 to 0.079 for 40,000, over
   120° to 10° (M), equal picture, 27 MiB instead of 40. Tier 1 (57,536 stars) expected near 0.07 (C, between the
   measured 40,000 and the slope). A render pass with blending into rgba16float needs no optional feature. It needs the
   frame's sky in the target first and a finish pass after (the hero has both: dunstkreis' sky, nachtgestirn's finish);
   the stars figure would need a finish of its own. It departs from the compute-first rule for one pass: the owner's
   call.
5. **The deep stars** stay the cost at wide views (0.6 ms at 85° for tiers 2 and 3). Next to try: the same quads for
   them (one quad of 3x3 pixels a star, a million quads), or their light below the cut-off handed to the map per tile.
   Not prototyped; I do not know which wins.
6. **The file**: per-cell block runs, each compressed alone, with an index, for streaming (step 1 at brighter exposures).
   Re-encoding by quadtree bands (D1) saves 9 % and can wait; keep 8-bit B-V. No GPU time to gain from it.

Expected, stars alone at 85° night, 2560x1440: a naked-eye sky (10,000) 0.05 ms (B4, M); tier 1 about 0.07 (C);
tiers 1 and 2 about 0.2 and all tiers about 0.65, the deep pass dominating (C from the series); plus the Milky Way's
0.04 in the sky pass. The whole stars stage of a sparse night would go from 0.35 to about 0.1 ms with tier 1.

## What I am unsure of

- The stand-in sky pass is not dunstkreis' sky pass: the Milky Way's cost inside the real one, and whether it shares the
  air lookup (0.037 of the 0.079), is estimated.
- B4's quads were compared on four views and five star counts of one moment and place, not on the 21 reference pictures
  of `tests/reference` (those are 1920x1080 with Yale and Hipparcos); running them is the next check.
- The prototypes raise `maxStorageBuffersPerShaderStage` to 16: the bin module binds 9 storage buffers with the
  prototype's additions, over the default of 8 that browsers grant. A real build must stay at 8 or ask for more.
- All timings are one GPU (RDNA 3) under Dawn on Vulkan; dispatch overheads (about 6 µs) and blending throughput differ
  elsewhere.
- "Visible" in section 5 is the cut-off and display steps on the linear-to-sRGB curve; the dark-adapted eye and the
  tone curve shift it a little.
