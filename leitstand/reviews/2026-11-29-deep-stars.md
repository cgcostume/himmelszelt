# The deep stars' cost in compute: tiles in workgroup memory, subgroups, packing

Study of 2026-11-29 for the owner's follow-up to `2026-11-29-stars-quads.md`: the quads are dropped, today's compute pass
stays for the bright stars, and the deep stars' cost (tiers 2 and 3, about 147 atomic adds a star) is to be attacked in
compute. No library source was changed. Marks: **M** measured here, **C** computed from measured numbers or buffer
sizes, **R** read in documentation, not tested.

Setup: RX 7900 XT (RADV) under Dawn in Node (`webgpu` 0.6.1), timestamp quantization off, every GPU command under the
lock. **Pinned build**: every variant, A included, runs from the scratch fork's own `dist` (today's pass is the fork with
no prototype flag, which renders all 21 references within the test's tolerance, M); the package's `dist`, which another
task rebuilds, is never loaded. The GPU showed 12 to 15 % load from elsewhere before the runs (M), so compare within a
table; one run's A was 30 % slower than the next's at the same case. Timings: all variants interleaved in one process,
every other round backwards, 15 rounds of 3 frames back to back with the last timed, medians; each pass has its own
timestamps. View towards Cygnus' Milky Way (2026-08-12 21:00 UTC, the reference place), all tiers, the air on, the site's
params. Scripts and results: `/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/quads/`
(`fork/src/wgsl/deeptiles.wgsl`, `bench.mjs` suite `deep2`, `bench-deep2-d4.json`, `log-dp-*.txt`), archived in
`~/.claude/projects/-mnt-data-Development-himmel/keep/stars-deep-prototypes.tar.gz`.

## The variants

- **A**: today. `shDeepSplat`, one thread a deep star: its image, the Gaussian's weights over at most 7 by 7 pixels (or
  the four pixels of a faint one), 3 atomic adds a pixel into a fixed-point sum per pixel channel; the compose pass takes
  and clears the sums.
- **Tiled, gather (Dga8 / Dgs8)**: four passes, no global atomics on pixels.
  1. *Images*: each deep star's image as A computes it, one record of 32 bytes a slot of the drawn blocks (the deep quads'
     compute pass of the earlier study).
  2. *Binning*: each record into every screen tile of 8 by 8 pixels its footprint reaches, by one atomic add on that
     tile's count; up to 192 entries a tile, the rest into an overflow list (up to 1,048,576 entries).
  3. *Accumulation*: one workgroup of 64 invocations a tile; the tile's records are copied into workgroup memory in
     chunks of 64; each invocation sums the light of all of them at its own pixel in a register and stores it once.
     Dgs8 adds one `subgroupAny` test per star, so a subgroup skips a star none of its pixels see.
  4. *Overflow*: the overflow entries added by global atomics, within their tile only.
  The compose pass is unchanged: it takes the same sums.
- **Tiled, scatter (Dsc8, Dsc16)**: as gather, but in pass 3 each invocation takes a star and adds its pixels into the
  tile's sums in workgroup memory by workgroup atomics, then one store a pixel after a barrier.
- **Dgs16, Dsc16**: as Dgs8 and Dsc8 with tiles of 16 by 16 and 256 entries a tile.
- **Dp2 (packing)**: A with red and green in one 32-bit word (16 bits each, steps of 2^-14 of display white) and blue in
  the next: 2 atomic adds a pixel instead of 3.
- **B4g**: the deep quads of the earlier study, the known lower bound.

## Pictures

Measured against A at 1080p, 1440p and 4K and at EV100 -6.5, -9 and -12 on 08 (hero 85°, all tiers added for this),
14 and 15 (M, `log-dp-*.txt`), and against the reference files for 14 and 15 at 1080p, EV -9 (M). The cells give the
largest difference in display steps of 8 bits (16-bit steps / 257) and the stars' total light:

| variant | worst over the 27 cases | stars' total | against the references (14, 15) |
|---|---|---|---|
| Dgs8 and Dga8 (identical pictures) | 0.07 steps (18 of 16 bits) | within 7e-7 | 0.05 / 0.03 steps |
| Dsc16 | | | 0.09 / 0.06 steps (Dsc16 at 1080p only) |
| **Dp2** | **1.18 steps** (302 of 16 bits, 08 at 1080p, EV -6.5) | within 1e-5 | 0.75 / 0.41 steps |

- The tiled variants keep the picture. Each pixel's sum is rounded once instead of once a star, so they are, if
  anything, closer to the exact sum than A. The overflow path keeps the picture exact when a tile is full.
- **Dp2 fails the bar.** Steps of 2^-14 of display white are 16 times A's. The dithered rounding keeps the light on
  average but leaves noise of up to 1.18 display steps, and a faint star's aperture light moves by up to 5.4 %. Finer
  steps would overflow the 16-bit fields at long exposures. Dismissed.
- First runs with too little room failed silently: an overflow list of 65,536 entries lost 454,000 entries at 120°
  (1080p, 16 by 16 tiles). The capacity must cover the worst case, or the pass must detect the overflow and fall back.

## Time

Whole frame, then the deep passes alone, in ms (all M, one run, `bench-deep2-d4.json`). The tiled deep time splits into
images + binning + accumulation + overflow. Entries are tile entries; overflow counts the entries past 192.

| fov | size | EV100 | A whole / deep | Dp2 | Dga8 | Dgs8 whole / deep (images + bin + accumulate + overflow) | entries / fullest tile / overflow | Dgs16 whole | B4g whole |
|---|---|---|---|---|---|---|---|---|---|
| 120 | 1920x1080 | -6.5 | 0.616 / 0.379 | 0.493 / 0.256 | 0.680 / 0.396 | 0.671 / 0.386 (0.091 + 0.083 + 0.155 + 0.058) | 1,925,586 / 783 / 272,796 | 0.846 | 0.598 |
| 85 | 1920x1080 | -6.5 | 0.608 / 0.395 | 0.477 / 0.265 | 0.572 / 0.327 | 0.561 / 0.312 (0.070 + 0.071 + 0.155 + 0.017) | 1,525,114 / 382 / 36,216 | 0.751 | 0.503 |
| 40 | 1920x1080 | -6.5 | 0.497 / 0.313 | 0.408 / 0.225 | 0.404 / 0.190 | 0.401 / 0.182 (0.046 + 0.046 + 0.084 + 0.006) | 809,186 / 97 / 0 | 0.489 | 0.350 |
| 10 | 1920x1080 | -6.5 | 0.229 / 0.066 | 0.209 / 0.050 | 0.219 / 0.053 | 0.227 / 0.054 (0.014 + 0.011 + 0.023 + 0.006) | 85,575 / 15 / 0 | 0.234 | 0.208 |
| 120 | 2560x1440 | -6.5 | 0.995 / 0.604 | 0.754 / 0.370 | 0.932 / 0.505 | 0.915 / 0.489 (0.154 + 0.096 + 0.202 + 0.037) | 2,063,690 / 527 / 124,063 | 1.120 | 0.666 |
| 85 | 2560x1440 | -6.5 | 0.985 / 0.557 | 0.767 / 0.359 | 0.878 / 0.400 | 0.861 / 0.378 (0.117 + 0.083 + 0.168 + 0.011) | 1,587,707 / 236 / 591 | 1.024 | 0.632 |
| 40 | 2560x1440 | -6.5 | 0.742 / 0.363 | 0.639 / 0.259 | 0.777 / 0.296 | 0.778 / 0.292 (0.075 + 0.075 + 0.136 + 0.006) | 870,869 / 79 / 0 | 0.818 | 0.480 |
| 10 | 2560x1440 | -6.5 | 0.376 / 0.078 | 0.349 / 0.060 | 0.458 / 0.115 | 0.459 / 0.112 (0.018 + 0.020 + 0.067 + 0.007) | 85,791 / 10 / 0 | 0.487 | 0.286 |
| 120 | 3840x2160 | -6.5 | 2.045 / 1.019 | 1.677 / 0.621 | 1.681 / 0.686 | 1.683 / 0.677 (0.152 + 0.122 + 0.391 + 0.011) | 2,200,886 / 276 / 3,125 | 1.844 | 1.079 |
| 85 | 3840x2160 | -6.5 | 1.818 / 0.731 | 1.649 / 0.572 | 1.625 / 0.606 | 1.621 / 0.603 (0.123 + 0.117 + 0.357 + 0.007) | 1,743,927 / 135 / 0 | 1.730 | 1.016 |
| 40 | 3840x2160 | -6.5 | 1.699 / 0.621 | 1.562 / 0.489 | 1.536 / 0.511 | 1.530 / 0.512 (0.070 + 0.131 + 0.305 + 0.006) | 901,830 / 47 / 0 | 1.573 | 0.895 |
| 10 | 3840x2160 | -6.5 | 0.795 / 0.106 | 0.792 / 0.088 | 0.985 / 0.168 | 0.997 / 0.174 (0.019 + 0.022 + 0.126 + 0.007) | 85,471 / 8 / 0 | 1.070 | 0.508 |
| 85 | 2560x1440 | -9 | 1.172 / 0.754 | 0.891 / 0.482 | 0.899 / 0.422 | 0.883 / 0.404 (0.119 + 0.091 + 0.182 + 0.012) | 1,945,051 / 283 / 5,899 | 1.064 | 0.644 |
| 85 | 2560x1440 | -12 | 1.321 / 0.912 | 1.053 / 0.634 | 0.905 / 0.432 | 0.896 / 0.415 (0.125 + 0.091 + 0.186 + 0.013) | 2,001,113 / 298 / 9,840 | 1.080 | 0.674 |

Scatter into workgroup memory loses to gather everywhere it was run (M, earlier runs, `bench-deep2-d1.json`,
`bench-deep3-d3.json`): at 85° and 1440p the accumulation takes 0.426 ms with 16 by 16 tiles and 0.803 ms with 8 by 8,
against gather's 0.168. A few invocations walk many pixels while the others wait, and the workgroup atomics are no
cheaper than the global ones they replace.

What it says:

- **Dgs8 wins at wide fields and long exposures: its deep passes are 21 to 55 % cheaper than A's** (M). 85° at 1440p:
  0.378 against 0.557 ms (-32 %); at EV -9 0.404 against 0.754 (-46 %); at EV -12 0.415 against 0.912 (-55 %). 120° at
  4K: 0.677 against 1.019 (-34 %). The whole frame saves 13 to 32 % (0.861 against 0.985, 0.896 against 1.321) (M).
- **It costs the same where few tiles are full**: 120° at 1080p is even (0.386 against 0.379), because the overflow
  carries 273,000 entries past the cap of 192 and costs 0.058 ms by global atomics. A larger cap does not fit at 4K
  (below).
- **It loses at narrow fields**: at 10° it is 0.112 against 0.078 ms at 1440p and 0.174 against 0.106 at 4K (M). The
  accumulation dispatches a group for every tile, 129,600 at 4K, whether it holds a star or not. The CPU knows the drawn
  block count each frame (`deepBlocks`), so a switch to A below some count costs nothing to decide: about 10 entries a
  tile on average from these numbers (C). With the switch, the tiled path never costs more than A.
- **A gets dearer with exposure, the tiled path does not**: A's deep pass goes from 0.557 to 0.912 ms between EV -6.5
  and -12 at 85° and 1440p, Dgs8's from 0.378 to 0.415 (M). Brighter exposures widen each star's footprint (more atomic
  adds) but add few tile entries.
- **The binning is a third of the tiled cost**: 0.046 to 0.131 ms, one atomic add a star and tile (1.0 to 1.4 entries a
  drawn star at 8 by 8, C). The images pass, A's per-star work without the atomics, is another 0.07 to 0.15 ms. So today
  some 75 to 88 % of A's deep pass is its atomics (C: A's deep time minus the images pass).
- **8 by 8 beats 16 by 16**: Dgs16 is slower than A almost everywhere (1.024 against 0.985 at 85° and 1440p). Each pixel
  sums over four times as many stars, and the overflow grows (454,000 entries at 120° and 1080p).
- **The lower bound stays far below**: the deep quads (B4g) take 0.632 against Dgs8's 0.861 ms for the whole frame at
  85° and 1440p (M). Compute closes about 35 % of the gap between A and the quads there, and 64 % at EV -12.

## Subgroups

- **Measured: nothing beyond noise.** Dgs8 against Dga8, the same pass with and without one `subgroupAny` test a star,
  accumulates 0 to 9 % faster (0.168 against 0.184 ms at 85° and 1440p; 0.391 against 0.399 at 120° and 4K; M), under
  the 15 % noise bar. The whole frame differs by 0.2 to 2 %.
- **Fallback**: without the feature the pass is Dga8, the same picture to the bit in every case measured (M).
- **Where else a reduction could cut work, and why not here**:
  - A's atomics: one thread a star, so the lanes of a subgroup add to different pixels with nothing to reduce. The deep
    stars of a block share a cell, not a pixel.
  - The binning's tile counts: the stars of one block reach mostly different tiles, so an aggregated add would rarely
    merge.
  Neither was measured.
- **Validation**: Dawn requires `diagnostic(off, subgroup_uniformity)` for `subgroupAny` inside a loop over a
  workgroup-memory array (M). The WGSL spec makes that diagnostic an error by default where uniformity cannot be proven
  (R).
- **Availability on this machine** (M): Playwright's bundled Chromium 153 (with `--enable-unsafe-webgpu`) reports
  `subgroups`, `subgroup-size-control`, `texture-formats-tier1` and `-tier2` in `adapter.features`, and so does Dawn in
  Node.
- **Documentation** (R, read 2026-11-29):
  - The current WebGPU candidate recommendation (16 November 2026) and editor's draft list `"subgroups"`,
    `"texture-formats-tier1"` and `"texture-formats-tier2"` as features. The WGSL draft has the `subgroups` enable
    extension and the `subgroup_uniformity` diagnostic.
  - Chrome's "What's New in WebGPU" for Chrome 134 (published 26 February 2025) says the subgroups feature "is now
    available"; the texture-format tiers came with Chrome 142 (22 October 2025).
  - MDN marks the feature list "Limited availability", not Baseline. I could not read Firefox's or Safari's support from
    it (the compatibility table did not render).

## Other ways to remove the atomics

- **Fewer, wider adds (Dp2)**: measured above. It is 20 to 40 % cheaper than A in the deep pass (0.359 against 0.557 at
  85° and 1440p, M) but breaks the picture by up to 1.18 steps. Dismissed. Packing with headroom (two channels of 16 bits
  at A's step) holds at most a quarter of display white a pixel and would overflow at long exposures (C). Not run.
- **A lower-resolution deep buffer, upsampled**: dismissed without a run. Deep stars above the threshold are points of
  1 to 7 pixels, and summing them at half resolution moves their light by up to a pixel and blurs them, a visible change
  for stars that show. The share under the threshold could go there, but that is the earlier study's "handed to the
  map" idea, a different picture.
- **The deep quads**: still the cheapest by far (see Time), but dropped by the owner.
- **Not tried**:
  - Sorting the deep stars by tile once per view (they are static on the sky between frames when only time moves),
    which would remove the binning atomics.
  - Pre-binned cells, where cells smaller than today's 384 would bound which tiles a block can reach.
  - An indirect dispatch over the non-empty tiles only, which would fix the 10° loss without the CPU switch.

## Memory

All C, from the buffers' sizes.

| | 1920x1080 | 2560x1440 | 3840x2160 |
|---|---|---|---|
| A: the sums (12 bytes a pixel) | 24.9 MB | 44.2 MB | 99.5 MB |
| Dgs8, added: records (22,751 deep blocks of 64 slots, 32 bytes each) | 46.6 MB | 46.6 MB | 46.6 MB |
| Dgs8, added: tile lists (8 by 8, 192 entries) | 24.9 MB | 44.2 MB | 99.5 MB |
| Dgs8, added: overflow list (1,048,576 entries) and counts | 8.5 MB | 8.6 MB | 8.9 MB |

The tiled path adds 80 to 155 MB to A's 25 to 100 MB.

## What it would take in the package

- **Files.**
  - `src/wgsl/bin.comp.wgsl`: the images entry (from `deepquads.wgsl`), the tile binning, the gather and the overflow
    entries (from `deeptiles.wgsl`).
  - `src/stars.ts`: the four buffers, the four dispatches in place of `shDeepSplat`, and the CPU switch to today's path
    for few blocks.
  - `params.wgsl`: the tile size and caps.
  - Tests: the GPU tests' deep pictures (14, 15) and a test that a full tile spills into the overflow without losing
    light.
  - Compose and the sums' layout stay as they are.
- **Limits.**
  - Storage buffers a stage: images 5, binning 5, gather 4 and overflow 4 (C, from the bind groups). These passes were
    not run on a device with default limits, because the fork's other pipelines exceed 8.
  - The tile list at 4K is 99.5 MB, under WebGPU's default `maxStorageBufferBindingSize` of 128 MiB (R), but a cap of
    256 or a larger target would pass it: 8 by 8 tiles at 192 entries do not scale past 4K without splitting the list.
  - Workgroup memory: 2 KB a group (64 records of 32 bytes).
  - Subgroups stay optional, with a fallback equal to the bit.
- **Risks.**
  - The overflow must be sized for the worst view, or its count read back and the cap raised. Overflowed entries cost
    global atomics again (0.058 ms at 120° and 1080p).
  - The memory: 80 to 155 MB more.
  - The binning's atomics are contended, and on another GPU they may cost more than here.
  - A fixed group per tile costs at narrow fields (hence the switch).
  - A rewrite of the deep path is a larger change than its gain at the hero's 85° (13 % of the frame at 1440p).

## Which wins, and by how much

**Dgs8, gather over tiles of 8 by 8 with the overflow and a switch to today's path below about 10 entries a tile.** Its
picture is equal: at most 0.07 display steps against A, closer than A's own rounding. Its deep passes cost 21 to 55 %
less than A's at 85° and 120° from EV -6.5 to -12 (M), the whole frame 13 to 32 % less. It ties at 120° and 1080p, and
the switch keeps A's numbers at 10°. The subgroup test is not worth its feature check (0 to 9 %, noise), so the core
version, Dga8, is the one to build. It stays 25 to 35 % above the dropped deep quads at the hero's views (M).

## Unverified

- No other GPU was measured, so the binning's contended atomics and the gather's arithmetic may rank differently on an
  integrated GPU.
- The tiled passes were not run on a device with default limits.
- The switch threshold is estimated (C), not measured.
- Not built: the per-view sort, the indirect dispatch over non-empty tiles, packing with headroom.
- The pictures at 4K and at EV -12 were checked against A only; no references exist there.
- Firefox's and Safari's feature support could not be read.
- The GPU carried 12 to 15 % load from elsewhere: comparisons hold within a table, absolute times drift up to 30 %
  between runs.
