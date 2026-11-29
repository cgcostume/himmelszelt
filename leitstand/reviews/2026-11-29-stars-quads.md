# The stars as additive quads: the reference pictures and the worst cases

Study of 2026-11-29, following `2026-11-29-stars-cost.md`, for the owner's question whether the stars are drawn as
additive quads in one render pass (B4) instead of today's tile binning and per-pixel compose. No library source was
changed. Every number is marked **M** measured here or **C** computed or estimated from measured ones; **R** recalled.

Setup: RX 7900 XT (Navi 31, RADV) under Dawn/Vulkan in Node (`webgpu` 0.6.1), timestamp quantization off, everything
under the GPU lock. The GPU showed 14 to 15 % load before the timing runs (M), not the bench's own, so absolute times
drift by up to some 15 % between runs (A at Cygnus 85° with all tiers: 1.33 ms in one run, 1.16 in the next, M):
compare only within a table. Timings: every case interleaved in one process, every other round backwards, 15 rounds of 3
frames back to back with the last timed, medians. Scripts, fork and results:
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/quads/` (`ref.mjs`,
`render.mjs`, `check.mjs`, `bench.mjs`, the fork in `fork/`, `log-*.txt`, `check-*.json`, `bench-*.json`), kept in
`~/.claude/projects/-mnt-data-Development-himmel/keep/stars-quads-prototypes.tar.gz`.

## The variants

- **A**: today's pass, `packages/sternenheer/dist` as is.
- **B4**: the study's prototype as it was: the stars' cores as quads, each skirt a quad from per-skirt tables of the
  spread grid's three exact levels, cut where its widest level falls to an eighth of the threshold, at most 24 pixels, 8
  neighbours, 8,192 skirts; no deep stars. The Milky Way in a stand-in sky pass before it, the finish after it.
- **B4t**: B4 tuned after the failures below: cut at a 64th of the threshold, at most 48 pixels, 32 neighbours, a fourth
  level as a Gaussian, the bin pass within 8 storage buffers, the deep stars as quads. **B4t2** adds quads exactly as
  large as their radius (not one pixel larger) and the sky test only for quads near the horizon or the occluder.
- **B4g**: cores and deep stars as quads as in B4t2, but the skirts from today's spread grid (bin splat, the grid's five
  dispatches), added by one draw over the whole target inside the same render pass, the spread curve per pixel as the
  compose pass applies it.

- **C1, C2**: compute only, section 5: the cores summed into fixed-point sums by atomics, no tiles; C2 composes in place
  over the touched tiles only.

For the pictures, B4 is run as the reference test runs A (`tests/reference.ts`, ported to `ref.mjs`; the port renders A
to all 21 references within the test's tolerance, M): the stand-in sky writes the Milky Way (no dark sky under it), the
quads add the stars, and a finish pass (`finish.comp.wgsl` in the fork, the compose pass' `shFinish` over light back in
cd/m²) applies the dark-adapted eye, the white balance and the tone curve. Into rgba32float with `float32-blendable`
(the same target format as the references) unless "half" is said; half means rgba16float, every frame drawn exposed.

## 1. The 21 reference pictures

**The test's own verdict: every B variant fails every picture, and so does A drawn into a half-float target** (M). The
tolerance (2 steps of 16 bits, totals within 1e-9) is the repeat of the same pass, a determinism check: A into
rgba16float ("A16") moves 9 to 97,790 pixels and every total by 0.035 % (M). So below, the measure that matters: per
cell, the largest display difference in **8-bit steps** (16-bit steps / 257), the **pixels whose 8-bit value changes**
after rounding, and the **stars' total light**, in %. "exact" is A with its spread grid in full floats (a fork flag), see
below why. All **M**.

| picture | A vs ref (test) | A16 vs ref | B4 vs ref | B4 vs exact | B4t vs exact | B4g vs ref | B4g half vs A16 |
|---|---|---|---|---|---|---|---|
| 01-figure-default120 | pass | 0.12 / 2559 / -0.035 | 0.48 / 563 / -0.008 | 0.48 / 441 / -0.013 | 0.05 / 99 / -0.001 | 0.05 / 66 / 0.000 | 0.19 / 3047 / -0.012 |
| 02-figure-zenith100 | pass | 0.12 / 4633 / -0.035 | 0.44 / 903 / -0.009 | 0.40 / 684 / -0.015 | 0.08 / 144 / -0.001 | 0.08 / 81 / 0.000 | 0.23 / 5054 / -0.011 |
| 03-figure-orion60 | pass | 0.12 / 5938 / -0.035 | 0.39 / 1396 / -0.010 | 0.39 / 996 / -0.018 | 0.19 / 264 / -0.002 | 0.19 / 193 / 0.000 | 0.19 / 5664 / -0.011 |
| 04-figure-orion40 | pass | 0.12 / 7123 / -0.035 | 0.46 / 2239 / -0.011 | 0.47 / 1495 / -0.022 | 0.26 / 230 / -0.002 | 0.26 / 139 / 0.000 | 0.27 / 6046 / -0.012 |
| 05-figure-orion10 | pass | 0.12 / 3098 / -0.036 | 0.56 / 3315 / -0.015 | 0.57 / 1647 / -0.044 | 0.32 / 158 / -0.003 | 0.32 / 26 / 0.000 | 0.30 / 2105 / -0.021 |
| 06-figure-pole40 | pass | 0.12 / 5767 / -0.036 | 0.41 / 1570 / -0.014 | 0.41 / 1204 / -0.021 | 0.24 / 312 / -0.002 | 0.24 / 213 / 0.000 | 0.26 / 5085 / -0.010 |
| 07-figure-horizon60 | pass | 0.12 / 2923 / -0.036 | 0.34 / 585 / -0.007 | 0.27 / 379 / -0.013 | 0.14 / 158 / -0.001 | 0.14 / 147 / 0.000 | 0.15 / 2868 / -0.008 |
| 08-hero-85 | pass | 0.12 / 3055 / -0.036 | 0.34 / 447 / -0.007 | 0.30 / 284 / -0.013 | 0.05 / 34 / -0.001 | 0.05 / 20 / 0.000 | 0.18 / 2989 / -0.011 |
| 09-hero-60 | pass | 0.12 / 3827 / -0.036 | 0.36 / 772 / -0.012 | 0.25 / 483 / -0.019 | 0.15 / 131 / -0.002 | 0.15 / 93 / 0.000 | 0.18 / 3473 / -0.011 |
| 10-hero-30 | pass | 0.12 / 2851 / -0.035 | 0.44 / 1044 / -0.013 | 0.36 / 428 / -0.026 | 0.09 / 25 / -0.002 | 0.09 / 10 / 0.000 | 0.17 / 2461 / -0.014 |
| 11-manual-gc100-summer | pass | 0.12 / 18535 / -0.035 | **1.08** / 3877 / -0.014 | **1.08** / 3442 / -0.022 | 0.23 / 582 / -0.002 | 0.23 / 353 / 0.000 | 0.27 / 16048 / -0.016 |
| 12-manual-gc60-summer | pass | 0.12 / 24691 / -0.035 | 0.54 / 6331 / -0.016 | 0.54 / 5575 / -0.028 | 0.54 / 1189 / -0.002 | 0.54 / 857 / 0.000 | 0.52 / 21451 / -0.017 |
| 13-manual-gc60-summer-vacuum | pass | 0.12 / 85446 / -0.035 | **1.31** / 29718 / -0.017 | **1.30** / 27051 / -0.017 | 0.79 / 5402 / -0.003 | 0.79 / 3507 / 0.000 | 0.75 / 70745 / -0.021 |
| 14-manual-gc40-summer-tycho | pass | 0.12 / 42256 / -0.030 | **251** / 717412 / -59.2 | **251** / 717131 / -59.2 | (deep: 0.46) | 0.46 / 7399 / 0.000 | 0.96 / 64483 / -0.061 |
| 15-manual-gc10-summer-tycho | pass | 0.12 / 97790 / -0.034 | **252** / 390961 / -80.2 | **252** / 390372 / -80.2 | (deep: 0.22) | 0.22 / 2465 / 0.000 | 0.27 / 77804 / -0.026 |
| 16-manual-figure120 | pass | 0.12 / 17102 / -0.035 | 0.61 / 6489 / -0.011 | 0.61 / 5724 / -0.019 | 0.23 / 951 / -0.001 | 0.23 / 542 / 0.000 | 0.26 / 17912 / -0.021 |
| 17-manual-zenith100 | pass | 0.12 / 30713 / -0.035 | 0.71 / 12544 / -0.013 | 0.71 / 11128 / -0.022 | 0.27 / 1771 / -0.002 | 0.27 / 910 / 0.000 | 0.29 / 29608 / -0.018 |
| 18-manual-zenith100-yale | pass | 0.12 / 22804 / -0.036 | 0.71 / 12722 / -0.025 | 0.71 / 11287 / -0.043 | 0.27 / 1775 / -0.004 | 0.27 / 912 / 0.000 | 0.29 / 20669 / -0.019 |
| 19-camera-zenith100-night | pass | 0.12 / 83 / -0.036 | 0.06 / 2 / -0.005 | 0.01 / 0 / -0.006 | 0.00 / 0 / 0.000 | 0.00 / 0 / 0.000 | 0.13 / 97 / -0.004 |
| 20-camera-zenith100-twilight | pass | 0.07 / 13 / -0.034 | 0.00 / 0 / 0.000 | 0.00 / 0 / 0.000 | 0.00 / 0 / 0.000 | 0.00 / 0 / 0.000 | 0.07 / 14 / -0.002 |
| 21-camera-horizon60-twilight | pass | 0.12 / 9 / -0.035 | 0.15 / 1 / -0.031 | 0.00 / 0 / -0.040 | 0.00 / 0 / -0.003 | 0.00 / 0 / 0.000 | 0.14 / 8 / -0.011 |

B4t's 14 and 15 are with its deep quads (0.46 and 0.22 steps against the reference, M). The per-picture logs also hold
the totals, the darkest change and the aperture light of every catalog star brighter than V 8 (`log-*.txt`).

What breaks the prototype as it was, and why (all **M**, found by pixel and by switching one thing at a time):

- **The deep stars are missing** (14, 15): B4 draws no tier 2 or 3; 59 and 80 % of the stars' light gone. Fixed by the
  deep quads of section 4.
- **The skirts' cut** (11, 13, and every picture below 1 step): each skirt is cut where its widest level falls to an
  eighth of the threshold, at most 24 pixels. Hundreds of tails under the threshold add up in dark pixels: B4 is darker
  by up to 1.08 steps (11) where the reference has 1.4e-4 of display white and B4 none. A cut at a 64th and 48 pixels
  (B4t) takes it to 0.05 to 0.3 steps.
- **The 8-neighbour limit** (13, the vacuum picture): 19 of its 2,612 skirts overlap 9 to 13 others; their spread curve
  is applied to a partial sum: 1.3 steps, one star's aperture light 12.5 % off. 32 neighbours fix it at 1080p.
- **The three exact levels**: enough at 1080p (three levels at a 30° viewer field), but 3840x2160 has four. B4 ignored
  the fourth; with it as a Gaussian, per-star skirts still miss at 4K: up to **21 steps** (08), 8 (11), 18 (17), with
  48 or 96 pixels and 32 or 64 neighbours alike (M). Cause not isolated (the fourth level's Gaussian, or the windows).
- **The 8,192 skirts**: never reached by the 21 pictures (at most 2,722), but the figure's slider goes to EV100 -14
  (`Stars.astro`, min -20 to max 14 as minus EV): at EV -12 the zenith at 100° has 11,053 skirts and up to 55
  neighbours, at -14 26,080 and 105. Per-star skirts there: up to **184 steps** off, a bright star's light -66 % (M).
- **What is left in B4t and B4g is not the stars.** Against the reference, B4t and B4g differ by up to 0.54 (12) and
  0.79 (13) steps; their stars planes match A's to 1e-7 of the total (B4g, M), and the largest differences sit in dark
  lanes of the Milky Way with no star: **the stand-in sky's Milky Way differs from the compose pass' by up to 1.9 % per
  pixel** (13), sum equal. Same formulas, another shader module; the cause is not found (I suspect the compiled atan2 and
  asin, not verified). It belongs to sh-074, the Milky Way in the sky pass, which B4 presupposes. At EV -14 it reaches
  2.6 steps (17, M).
- **The reference's own spread grid is half floats**: A with the grid in full floats differs from the reference by up to
  0.47 steps at bright skirts (M), and B4t lies within 0.05 to 0.3 steps of that one, B4 nearer the exact skirt than A.
- **Half floats**: A16 and every half B lose 0.035 % of all light in the target's stores (rounding towards zero, inferred
  from the sign, not verified). B4g half against A16 stays under 1 step everywhere (0.96 at 14) but loses up to 0.061 %
  of the stars at 14: the deep stars' faint light added to a Milky Way already in half floats rounds away (M).

So: **B4 as it was fails 11, 13, 14 and 15 by a display step or more; B4t passes all 21 at 1080p under one step; B4g
passes all 21, at 4K and at EV -12 and -14 with its stars equal to A's**, the only remaining difference the Milky Way's
in the stand-in sky.

## 2. Fill rate and blending

Whole frame, stand-in sky included (A over a sky without the Milky Way, B with the Milky Way in it), ms, **M**; quad
pixels shaded per frame counted with atomic counters in a separate untimed pass (**M**). Core pixels "study" are B4's
quads, one pixel larger than the radius; "tight" B4t2's.

1920x1080, the 21 views:

| case | EV100 | A | B4 | B4t2 | B4g | core px (study / tight) | skirt px (B4 / B4t2) | skirts | most neighbours (B4 / B4t2) |
|---|---|---|---|---|---|---|---|---|---|
| 01-figure-default120 | -6.5 | 0.302 | 0.209 | 0.209 | 0.259 | 0.73 M / 0.28 M | 0.02 M / 0.04 M | 69 | 2 / 2 |
| 02-figure-zenith100 | -6.5 | 0.298 | 0.186 | 0.189 | 0.238 | 0.83 M / 0.34 M | 0.04 M / 0.07 M | 133 | 2 / 2 |
| 03-figure-orion60 | -6.5 | 0.271 | 0.185 | 0.189 | 0.234 | 0.49 M / 0.22 M | 0.06 M / 0.12 M | 197 | 5 / 5 |
| 04-figure-orion40 | -6.5 | 0.256 | 0.185 | 0.192 | 0.234 | 0.30 M / 0.14 M | 0.10 M / 0.19 M | 367 | 7 / 10 |
| 05-figure-orion10 | -6.5 | 0.242 | 0.195 | 0.199 | 0.235 | 0.04 M / 0.02 M | 0.21 M / 0.36 M | 620 | 6 / 6 |
| 06-figure-pole40 | -6.5 | 0.255 | 0.185 | 0.190 | 0.234 | 0.30 M / 0.14 M | 0.06 M / 0.14 M | 329 | 2 / 3 |
| 07-figure-horizon60 | -6.5 | 0.241 | 0.169 | 0.173 | 0.220 | 0.30 M / 0.13 M | 0.02 M / 0.05 M | 113 | 3 / 5 |
| 08-hero-85 | -6.5 | 0.252 | 0.171 | 0.175 | 0.225 | 0.50 M / 0.21 M | 0.03 M / 0.05 M | 96 | 3 / 3 |
| 09-hero-60 | -6.5 | 0.255 | 0.176 | 0.178 | 0.225 | 0.40 M / 0.18 M | 0.04 M / 0.09 M | 166 | 6 / 6 |
| 10-hero-30 | -6.5 | 0.250 | 0.183 | 0.190 | 0.235 | 0.17 M / 0.09 M | 0.09 M / 0.18 M | 344 | 6 / 7 |
| 11-manual-gc100-summer | -9 | 0.255 | 0.174 | 0.182 | 0.220 | 0.55 M / 0.25 M | 0.10 M / 0.20 M | 480 | 4 / 6 |
| 12-manual-gc60-summer | -9 | 0.236 | 0.190 | 0.199 | 0.225 | 0.33 M / 0.16 M | 0.18 M / 0.35 M | 786 | 5 / 7 |
| 13-manual-gc60-summer-vacuum | -9 | 0.259 | 0.263 | **0.332** | 0.232 | 0.65 M / 0.33 M | 0.67 M / 1.32 M | 2612 | 13 / 17 |
| 14-manual-gc40-summer-tycho | -9 | 0.565 | (0.193) | 0.391 | 0.416 | 0.21 M / 0.11 M | 0.23 M / 0.45 M | 966 | 6 / 8 |
| 15-manual-gc10-summer-tycho | -9 | 0.371 | (0.200) | **0.433** | 0.326 | 0.03 M / 0.02 M | 0.29 M / 1.33 M | 2722 | 8 / 21 |
| 16-manual-figure120 | -9 | 0.313 | 0.243 | 0.246 | 0.271 | 1.04 M / 0.48 M | 0.16 M / 0.32 M | 564 | 6 / 9 |
| 17-manual-zenith100 | -9 | 0.306 | 0.225 | 0.241 | 0.255 | 1.12 M / 0.53 M | 0.28 M / 0.55 M | 1101 | 9 / 12 |
| 18-manual-zenith100-yale | -9 | 0.242 | 0.178 | 0.197 | 0.214 | 0.12 M / 0.06 M | 0.28 M / 0.55 M | 1046 | 9 / 12 |
| 19-camera-zenith100-night | -2.5 | 0.266 | 0.176 | 0.179 | 0.227 | 0.27 M / 0.08 M | 0 | 2 | 0 / 0 |
| 20-camera-zenith100-twilight | 0 | 0.239 | 0.161 | 0.165 | 0.226 | 0.05 M / 0.01 M | 0 | 0 | 0 / 0 |
| 21-camera-horizon60-twilight | 0 | 0.232 | 0.165 | 0.168 | 0.221 | 0.04 M / 0.01 M | 0 | 2 | 0 / 0 |

B4 at 14 and 15 draws no deep stars and is not comparable. Of B's whole frame, the stand-in sky with the Milky Way is
0.046 to 0.093 ms (M, the study's caveat stands: the real sky pass shares the air lookup).

3840x2160 (B4 and B4t2 draw these pictures wrongly, section 1; their times are given for the fill rate):

| case | EV100 | A | B4 | B4t2 | B4g | core px | skirt px (B4 / B4t2) | skirts | most neighbours |
|---|---|---|---|---|---|---|---|---|---|
| 03-figure-orion60 | -6.5 | 0.510 | 0.247 | 0.290 | 0.432 | 0.60 M / 0.30 M | 0.48 M / 1.48 M | 978 | 11 / 12 |
| 08-hero-85 | -6.5 | 0.470 | 0.219 | 0.232 | 0.404 | 0.64 M / 0.30 M | 0.21 M / 0.66 M | 455 | 8 / 11 |
| 11-manual-gc100-summer | -9 | 0.446 | 0.247 | 0.340 | 0.414 | 0.66 M / 0.33 M | 0.85 M / 2.63 M | 1935 | 9 / 17 |
| 16-manual-figure120 | -9 | 0.553 | 0.397 | 0.529 | 0.515 | 1.26 M / 0.63 M | 1.23 M / 3.73 M | 2396 | 17 / 26 |
| 17-manual-zenith100 | -9 | 0.571 | 0.449 | 0.695 | 0.519 | 1.33 M / 0.68 M | 2.18 M / 6.71 M | 4560 | 20 / 30 |

Crowded fields, 1920x1080, tiers to Hipparcos (Sirius and Orion and the Pleiades from the reference's place in winter, Crux
and Centaurus from 30.2° S at the hour Crux stands highest):

| case | EV100 | A | B4 | B4t2 | B4g | skirt px (B4 / B4t2) | skirts | most neighbours |
|---|---|---|---|---|---|---|---|---|
| Sirius and Orion 10° | -6.5 | 0.244 | 0.190 | 0.197 | 0.239 | 0.16 M / 0.29 M | 586 | 6 / 6 |
| Sirius and Orion 10° | -9 | 0.245 | 0.210 | 0.227 | 0.248 | 0.46 M / 0.71 M | 1004 | 6 / 10 |
| Sirius and Orion 2° | -9 | 0.242 | 0.175 | 0.177 | 0.232 | 0.03 M / 0.04 M | 38 | 0 / 0 |
| Pleiades 10° | -9 | 0.244 | 0.202 | 0.219 | 0.239 | 0.40 M / 0.60 M | 779 | 8 / 10 |
| Pleiades 2° | -9 | 0.242 | 0.176 | 0.179 | 0.231 | 0.08 M / 0.10 M | 54 | 1 / 1 |
| Crux and Centaurus 10° | -6.5 | 0.246 | 0.198 | 0.210 | 0.243 | 0.25 M / 0.46 M | 893 | 5 / 6 |
| Crux and Centaurus 10° | -9 | 0.246 | 0.255 | 0.284 | 0.248 | 0.81 M / 1.25 M | 1688 | 6 / 8 |
| Crux and Centaurus 2° | -9 | 0.245 | 0.180 | 0.183 | 0.234 | 0.07 M / 0.09 M | 81 | 2 / 2 |

(the 2° views at -6.5 are within 0.003 ms of those at -9, M; all rows in `md-crowded.txt`). Narrow fields cost nothing:
at 2° a handful of quads.

Long exposures, where the skirts are largest (1920x1080, the slider reaches EV100 -14):

| case | EV100 | A | B4 | B4t2 | B4g | skirt px (B4 / B4t2) | skirts | most neighbours |
|---|---|---|---|---|---|---|---|---|
| zenith 100° | -9 | 0.272 | 0.194 | 0.208 | 0.230 | 0.28 M / 0.55 M | 1101 | 9 / 12 |
| zenith 100° | -12 | 0.270 | **0.767** | **1.297** | 0.228 | 3.30 M / 6.46 M | **11053** | **41 / 51** |
| zenith 100° | -14 | 0.275 | **0.977** | **2.157** | 0.216 | 11.93 M / 20.93 M | **26080** | **100 / 105** |
| Orion 10° | -14 | 0.181 | 0.208 | 0.236 | 0.189 | 1.30 M / 1.61 M | 1181 | 11 / 11 |
| Sirius 10° | -14 | 0.203 | 0.202 | 0.208 | 0.201 | 0.99 M / 1.23 M | 1033 | 11 / 11 |

Where it breaks (M): the skirt tables overflow (more than 8,192 skirts) at EV -12 and -14 on wide fields, the
neighbour limit (8 for B4, 32 for B4t) at 13 (B4) and at EV -12 and -14 and at 4K (both), and per-star skirts cost 5 to
8 times A at EV -12 and -14. The neighbour search alone is quadratic in the skirts: B4t2's prepare dispatch takes 0.30
ms at 11,053 skirts (M).

What the numbers say:

- **Fill rate and blending are not the problem for the cores.** At most 1.53 M core pixels a frame (M); the tight quads
  halve them (0.73 to 0.28 M at 01) at no measurable gain. The render pass with cores and few skirts takes 0.04 to 0.06
  ms at 1080p (M).
- **The skirts are.** Per-star skirts scale with their count times their area times their neighbours; the spread grid
  costs the same whatever (B4g at zenith 100°: 0.230, 0.228, 0.216 ms from EV -9 to -14, M).
- **B4 and B4t2 save 0.06 to 0.13 ms at 1080p where skirts are few** (25 to 35 %, M), and lose where they are many.
- **B4g, the variant that keeps the picture everywhere, saves little without deep stars**: 0.003 to 0.05 ms, 1 to 17 %
  at 1080p, under the 15 % noise bar in most views; 7 to 16 % at 4K (M). Its spread grid (0.042 to 0.067 ms at 1080p) and
  its draw over the target bring back most of the fixed cost B4 removed.
- **No second GPU.** `vulkaninfo --summary` lists the RX 7900 XT and llvmpipe (a software rasterizer); no integrated GPU
  to repeat on. The fill and blend rates of a laptop GPU are not measured.

## 3. The limit of storage buffers

The prototype's bin pass bound 9 storage buffers (the tile counts, the spread grid's sums and the marks it does not
need in raster mode). Restructured (`lean` in the fork): the quads' bin pass is compiled from the bin code with the
tile counting and the unused branch of the skirt splat removed, since WGSL counts a binding a function names even in a
branch an override folds away. Per stage now (C, from the bind groups; layouts are `auto`):

| pipeline | storage buffers |
|---|---|
| bin (quads) | 6: catalog, splats, faint stars, their colors, skirts, skirt count (B4g: 5, the grid's sums instead of the two skirt buffers) |
| deep images (section 4) | 6: colors, deep stars, deep blocks, skirts, skirt count, records (B4g: 5) |
| skirt tables | 3 |
| render: vertex / fragment | 1 / at most 2 (core: splats; skirt: skirts and tables; deep: records) |

**Verified on a device asking for no limits** (8 a stage): all 21 pictures with B4g, and B4t with deep quads on 08, 14
and 15, rendered without a validation error (M). **Cost: none measurable**, B4 against B4 lean 0.000 to 0.012 ms
either way over the 21 views (M; `B4l` in `bench-views-v2.json`).

Compatibility mode is a further step, not done: Dawn's compatibility defaults are 0 storage buffers in the vertex stage
and 4 in the fragment stage (M, `limits.mjs`), and all three vertex shaders read their quad from a storage buffer. They
would need the splats, skirts and deep records as instance-stepped vertex buffers; I expect no cost from it but did not
measure it (C).

## 4. The deep stars

**As quads** (`deepquads.wgsl` in the fork): a compute pass draws each deep star's image exactly as `shDeepSplat` does
(the same air, projection, Gaussian and its sum over the pixels it reaches, the four pixels of a faint one) and writes
one record of 32 bytes per slot of the drawn blocks, no atomics; the render pass draws one quad per slot. A star near the
horizon or the occluder (within its reach and 0.02 rad) is flagged and only its fragments test the sky; without any sky
test, 14 is off by 4 steps where deep light falls on the ground below the horizon (M).

Picture: 14 and 15 against the reference 0.46 and 0.22 steps, stars' total equal to 1e-7 (M, B4g columns above). Half
floats: up to 0.96 steps and -0.061 % of the stars against A16 at 14 (M), the faint light lost against the Milky Way
already in the target; an accumulation target of its own would avoid that, not tried.

Time, all tiers, EV100 -6.5, whole frame, ms, **M** (one run; the deep columns are their own passes):

| case | A whole | A deep pass | B4t2 whole | B4g whole | B deep images | render pass (B4t2) | deep quad slots | deep px shaded / kept |
|---|---|---|---|---|---|---|---|---|
| Cygnus 120°, 2560x1440 | 1.211 | 0.771 | 0.897 | 1.104 | 0.101 | 0.589 | 1.13 M | 23.8 M / 7.3 M |
| Cygnus 85°, 2560x1440 | 1.157 | 0.717 | 0.745 | 0.877 | 0.085 | 0.490 | 0.92 M | 19.8 M / 6.9 M |
| Cygnus 30°, 2560x1440 | 0.840 | 0.448 | 0.580 | 0.635 | 0.049 | 0.360 | 0.47 M | 9.5 M / 3.3 M |
| Cygnus 10°, 2560x1440 | 0.471 | 0.117 | 0.387 | 0.379 | 0.020 | 0.168 | 0.15 M | 1.4 M / 0.7 M |
| hero 85°, 1920x1080 | 0.636 | 0.396 | 0.448 | 0.497 | 0.061 | 0.274 | 0.65 M | 10.3 M / 3.3 M |
| hero 30°, 1920x1080 | 0.460 | 0.206 | 0.346 | 0.413 | 0.035 | 0.182 | 0.29 M | 3.4 M / 1.2 M |
| hero 85°, 2560x1440 | 0.966 | 0.544 | 0.604 | 0.701 | 0.070 | 0.368 | 0.65 M | 11.5 M / 3.9 M |
| hero 85°, 3840x2160 | 1.627 | 0.705 | 0.935 | 1.015 | 0.083 | 0.548 | 0.65 M | 14.2 M / 4.9 M |

What it says:

- **The deep stars as quads are 24 to 38 % faster than today's at 85°** (B4g, the variant that keeps the picture: 0.877
  against 1.157 ms at 1440p, 0.497 against 0.636 at 1080p, 1.015 against 1.627 at 4K, M). Here, and only here, B4g wins
  clearly.
- **Today's deep pass is its atomics.** The same per-star work without them takes 0.085 ms of A's 0.717 at Cygnus 85°
  (M), so some 88 % of the deep pass is the 147 atomic adds a star (C).
- **The quads cost per quad, not per pixel.** Quads exactly as large as each star's cut halve the pixels shaded (19.8 to
  8.8 M) and are slower (0.823 against 0.745 ms whole, M): about 0.45 ms for 0.92 M small quads in the render pass (C,
  the render pass minus its cores and skirts), the rasterizer's rate for tiny triangles, not fill or blending.
- At 10° the deep stars are few and neither structure wins (0.379 against 0.471, under 1 star in 6 of A's frame).

Not tried: deep stars as one point each into a half-resolution target, the empty slots compacted away before the draw,
an accumulation target of their own, their light below the cut handed to the map per tile (picture changes).

## 5. Compute only, side by side with the quads

The owner prefers one compute path and expects quads to hit fill rate when zooming in. Two compute-only structures were
built in the fork and run over the same pictures and views as the quads:

- **C1, core WebGPU**: no tiles. The bin pass (one thread a star, as today, without the tile counting) adds each drawn
  star's core straight into fixed-point sums by atomic adds, the same sums and step (2^-18 of display white) the deep
  stars use today, with a hashed rounding so the sums lose no light. Skirts on today's spread grid, deep stars as today.
  Today's compose pass then reads and clears the sums at every pixel, with the Milky Way in it as today. This is the
  study's B3 idea fixed for tier 1: the cores keep their own buffers (proper motion, magnitudes in hundredths), so the
  places and the light are A's; only their summing changes. `scatter.wgsl` in the fork.
- **C2, needs `texture-formats-tier2`**: C1's sums, composed only over the tiles a star, a skirt or a deep star marked
  (a compacted tile list and an indirect dispatch, the study's B1), in place over a target that holds the sky and the
  Milky Way (read-write rgba16float storage is not core WebGPU).
- Tried and dropped: C1 with one workgroup a star instead of one thread (0.07 ms for the scatter alone at 08, M: 66,000
  groups, most for stars not drawn), and a separate scatter pass instead of one fused into the bin pass (0.244 against
  0.211 ms of passes at 08, M); C2 with each skirt scattered per star into its own sums (B2's skirts, B4t's cut and cap):
  0.312 against C2's 0.270 ms at 08 (M), and per-star skirts carry the 4K and long-exposure failures of section 1, so
  the grid stays.

**Pictures** (M, `log-c1-*.txt`, `log-c2-ref.txt`): **C1 is the nearest to the references of everything tried**. Largest
difference 2 to 10 steps of 16 bits on all 21 (at most 0.04 of an 8-bit step), totals within 3e-6, on a device with
default limits; at 3840x2160 against A at most 8 steps of 16 bits, at EV -12 and -14 at most 6. It still fails the
test's 1e-9 on the totals (the fixed-point steps), and a faint star's aperture light moves by up to 0.85 % at the
twilight exposures (19 to 21), where a core is a few hundred steps: a finer step (2^-22 still holds 1,024 times display
white a pixel, C) would take that down; not run. C2's pictures equal C1's but for the stand-in sky's Milky Way
(section 1), up to 0.79 steps at 13.

**Time**, whole frame, ms, one run, all five variants interleaved (M, `bench-*-v4.json`; this run's A is within 2 % of
the earlier runs'):

| case | size | EV100 | A | C1 | C2 | B4t2 | B4g |
|---|---|---|---|---|---|---|---|
| 01-figure-default120 | 1080p | -6.5 | 0.300 | 0.304 | 0.318 | 0.206 | 0.254 |
| 08-hero-85 | 1080p | -6.5 | 0.250 | 0.264 | 0.263 | 0.175 | 0.224 |
| 10-hero-30 | 1080p | -6.5 | 0.250 | 0.267 | 0.263 | 0.191 | 0.235 |
| 13-manual-gc60-summer-vacuum | 1080p | -9 | 0.259 | 0.292 | 0.294 | 0.332 | 0.234 |
| 17-manual-zenith100 | 1080p | -9 | 0.304 | 0.330 | 0.341 | 0.240 | 0.253 |
| 20-camera-zenith100-twilight | 1080p | 0 | 0.239 | 0.252 | 0.227 | 0.164 | 0.222 |
| Sirius and Orion 10° | 1080p | -9 | 0.246 | 0.264 | 0.272 | 0.227 | 0.243 |
| Sirius and Orion 2° | 1080p | -9 | 0.239 | 0.254 | 0.222 | 0.176 | 0.225 |
| Pleiades 2° | 1080p | -9 | 0.244 | 0.258 | 0.227 | 0.177 | 0.226 |
| Crux and Centaurus 10° | 1080p | -9 | 0.247 | 0.266 | 0.275 | 0.285 | 0.256 |
| Crux and Centaurus 2° | 1080p | -9 | 0.241 | 0.259 | 0.228 | 0.181 | 0.233 |
| zenith 100° | 1080p | -12 | 0.314 | 0.355 | 0.388 | 1.730 | 0.269 |
| zenith 100° | 1080p | -14 | 0.330 | 0.381 | 0.424 | 2.907 | 0.281 |
| Orion 10° | 1080p | -14 | 0.242 | 0.259 | 0.268 | 0.292 | 0.241 |
| 08-hero-85 | 4K | -6.5 | 0.449 | 0.617 | 0.532 | 0.217 | 0.389 |
| 17-manual-zenith100 | 4K | -9 | 0.564 | 0.752 | 0.856 | 0.650 | 0.504 |
| hero 85°, all tiers | 1080p | -6.5 | 0.627 | 0.604 | 0.665 | 0.461 | 0.501 |
| Cygnus 85°, all tiers | 1440p | -6.5 | 1.123 | 1.169 | 1.261 | 0.807 | 0.894 |
| hero 85°, all tiers | 4K | -6.5 | 1.650 | 1.677 | 1.578 | 0.788 | 0.974 |

All 21 views, 12 crowded fields, 9 long exposures and 8 deep cases are in the JSON; the rows above are representative.
Over the 21 views at 1080p (M): C1 is 0 to 13 % slower than A, C2 -5 to +12 %, B4t2 -35 to +28 %, B4g -6 to -17 %.

Work per frame:

| | per star | per pixel of the frame | grows with |
|---|---|---|---|
| A | tile counting and placing (0.04 ms at 1080p, M) | compose over every pixel with the tile loop, Milky Way and finish (0.08 to 0.15 ms, M) | stars per tile |
| C1 | 3 atomic adds a core pixel (bin with scatter 0.04 to 0.16 ms, M) | compose over every pixel plus reading and clearing 12 bytes of sums (99.5 MB a frame at 4K, C) | the frame's size |
| C2 | as C1 | only the marked tiles: 0.017 to 0.020 ms at 2°, 0.19 to 0.43 ms at 4K where most tiles are marked (M) | marked tiles |
| B4t2 | a quad a core (at most 0.82 M pixels shaded), a quad a skirt (up to 20.9 M pixels at EV -14), M | none | skirts' count, area and neighbours |
| B4g | a quad a core; skirts on the grid | the grid's draw over the target, discarding where it is zero | the frame's size (grid) |

Memory (C, from the buffers' sizes; the study measured A at 40.2 MiB at 1440p without deep stars: tiles 14.1 MiB, spread
grid 25.4 MiB, and 42.2 MiB of sums with deep stars): C1 and C2 drop the tiles but always hold the sums (42.2 MiB at
1440p, 24.9 MB at 1080p, 99.5 MB at 4K), about 68 MiB at 1440p without deep stars, more than A. B4g drops tiles and sums
and adds deep records (some 46 MB for all tiers, 32 bytes a slot), about 26 MiB without deep stars. B4t2 drops the grid
as well and adds the skirt tables (20 MB at 8,192 skirts).

What it says:

- **Zooming in does not hit the quads' fill rate.** At 2° the quads shade 0.03 to 0.10 M skirt pixels and almost no
  core pixels, and B4t2 is the fastest of all there (0.176 to 0.181 ms against A's 0.239 to 0.244, -26 %, M). A core's
  radius is bounded by the knee (its peak stops at 2,048 times the threshold: at most some 2.7 pixels at σ 0.7, C),
  whatever the zoom. What does hit the quads is **long exposures over wide fields** with per-star skirts: 6.5 and 20.9
  M skirt pixels, 1.7 and 2.9 ms at EV -12 and -14 (M). With the skirts on the grid (B4g) no case measured comes near
  the fill rate.
- **Compute only does not cost by the stars drawn in core WebGPU.** C1's per-star work is small, but a core-WebGPU
  compute pass cannot read and write the same rgba16float target, so it keeps a pass over every pixel, and reading and
  clearing the sums there makes it 5 to 10 % slower than A at 1080p and up to 37 % at 4K (M). Never faster than A
  beyond noise.
- **With `texture-formats-tier2`, compute costs by the stars drawn only where few tiles are touched**: C2 is 7 to 8 %
  faster than A at 2° (under the noise bar) and up to 52 % slower at 4K wide fields (17), where nearly every tile is
  marked (M).
- **The deep stars stay the cost in every compute variant**: their atomics (88 % of their pass, section 4) are untouched
  by C1 and C2. Only the quads removed them.

**Optional features**, as reported on this machine (M, `chromium-features.mjs` with Playwright's bundled Chromium 153,
`--enable-unsafe-webgpu` and Vulkan; `limits.mjs` with Dawn in Node): `subgroups`, `subgroup-size-control`,
`texture-formats-tier1` and `-tier2`, `float32-blendable`, `float32-filterable`, `shader-f16`, `timestamp-query`; WGSL
language features include `readonly_and_readwrite_storage_textures` and `subgroup_id`. The compatibility adapter reports
the same features; Dawn's compatibility device defaults are 0 storage buffers in the vertex stage and 4 in the fragment
stage. Whether these features are on by default in released Chrome, Firefox and Safari I did not check (R, not
verified: subgroups in Chrome since 2025, the texture tiers later). Core-WebGPU fallbacks: C2 falls back to C1 with the
same picture (C1 is nearer the references); B4 needs no optional feature (rgba16float blending is core;
`float32-blendable` served only to compare in full floats). **Subgroups were used in no variant**: I found no place where
they cut a measured cost (the cores' atomics hit different pixels per thread; the costs are fixed per-pixel passes and
the deep stars' atomics); not measured.

## Recommendation

The numbers, not a default for quads:

1. **One compute path with an equal picture exists: C1**, the cores summed by atomics instead of tiles. It is the
   closest to today's picture of anything tried (at most 0.04 display steps everywhere, M) and core WebGPU within 8
   storage buffers, but **it is not faster** (0 to 13 % slower at 1080p, up to 37 % at 4K, M) and holds more memory.
   Its case would be simplicity (no tiles, no capacity), not speed.
2. **Compute that costs by the stars drawn needs `texture-formats-tier2`** (C2, in place) and pays only at narrow fields
   (-8 %, noise) while losing at 4K. Not worth an optional path on these numbers.
3. **Quads are faster where the frame is mostly empty, zooming in included**: B4t2 -26 % at 2°, about -30 % on most
   1080p views. Their weakness is not fill rate at narrow fields but per-star skirts at long exposures, in crowded
   overlaps and at 4K, which break picture and time. Do not adopt B4 or B4t2 as they are. Quads for cores and deep stars
   with the grid's skirts (B4g) keep the picture in every case tested and save 6 to 17 % at 1080p without deep stars
   (near the noise bar) and 20 to 41 % with all tiers at 85°.
4. **The one large gain on the table is the deep stars**: today's deep pass is 88 % atomics, and only the quads remove
   them (B4g at 4K with all tiers 0.974 against 1.650 ms, M). No compute structure tried touches it. If the owner keeps
   one compute path, the next thing to try is the deep stars' sums in a cheaper form, not the cores: accumulation in
   workgroup memory for deep stars binned by tile (they already come in cells), or subgroup reductions where a block's
   stars land on the same pixels. Not built; I do not know whether either beats the quads.
5. Whatever the path, two things the picture depends on are not the stars: the Milky Way leaving the stars pass (sh-074)
   does not yet sample as the compose pass does (up to 1.9 % a pixel); and B4g's skirt draw is a triangle over the
   whole target, which the shader rule ("compute passes, no fullscreen triangles") excludes.

## What I did not get to, and what is unverified

- No integrated GPU on this machine (only llvmpipe): every number is one RDNA 3 card; a laptop GPU's small-triangle,
  blend and atomic rates may change the order.
- Compatibility mode (vertex buffers instead of storage in the vertex stage) not built or timed.
- Why per-star skirts miss at 4K, and why the stand-in sky's Milky Way differs from the compose pass', not found.
- Not built: the hybrid skirt switch, C1 with a finer fixed-point step, workgroup-memory or subgroup accumulation for
  the deep stars.
- Released browsers' feature status not checked; only Playwright's Chromium 153 with the unsafe flag and Dawn in Node.
- The stand-in sky is not dunstkreis' sky pass (as in the study).
- The GPU carried 14 to 15 % load from elsewhere before each timing run: comparisons within a table hold, absolute
  times between runs drift by up to 15 %.
- The deep pixel counters of the second deep run failed to compile for the non-tight quads (a harness bug); section 4's
  pixel counts for those come from the first run with the same quads.
