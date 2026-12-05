# The bright stars' square centers: sh-108

Built in the main tree, nothing committed. Every number is **measured** on the GPU under the lock (Dawn, Radeon RX
7900 XT) unless it says otherwise. S below is `/tmp/claude-1000/s/835310421528/scratchpad/star-squares/`, which a
reboot clears: `squares.ts` (the views and crops), `ab.ts` (time and memory, two builds in one process), `views.ts`
(sh-106's, the conserved light, here with tiers 1 to 3), the builds `dist-internal-before` and `dist-internal-after2`,
logs `testgpu*.log`, `ab-final.txt`. Pictures for the owner in `site/public/leitstand/Q-117/` (git-ignored).

## 0. Short answer

- Cause: the spread grid's finest level. A star past the knee puts its excess light into the grid as a point, split
  bilinearly into the four texels around it (2 by 2 pixels each); the compose pass reads it back bilinearly. That
  kernel is separable and ends at ±4 pixels, so its iso-contours turn square as the level drops: the extent along the
  diagonal over the extent along an axis is 1.19 at a tenth of the peak, 1.33 at a hundredth, 1.39 at a thousandth
  (a circle 1, a square 1.41). With nearly all of the spread in that level (`viewerFov` 30 makes the spread 0.04 to
  0.08 pixels wide, so the finest level takes 97.7 % of it), a star whose spread peaks 10 to 1000 times above white
  shows a white square some 6 pixels wide: 12 on a 2x display, the owner's 15 to 20 in a zoomed screenshot.
- Not the clip's fault: the square is in the linear scene frame. helldunkel's display pass (neutral curve, headroom 1)
  and the library's display output only cut it at white, where the contour is square. It exists with `spreadKnee:
  0.25` too, smaller and dimmer (the log curve lowers the level that is cut), and in the 21 reference pictures made
  before today's linear default (05-figure-orion10 shows 6 by 8 pixel rectangles).
- Fix: the finest level's share is drawn per star as a radial Gaussian of the level's own width (1.155 pixels, the
  same variance), in the compose pass for the stars in tiles and in the deep pass for the deep ones; the grid carries
  the coarser shares alone. Light kept: the share moves, none is added.
- Cost: no memory (no buffer or texture added or grown; 30.7 to 94.4 MiB as before). GPU time in wide views within
  3 %, noise; in Orion's belt at 10° and EV100 -9, where nearly every star passes the knee, +0.03 ms (+12 to +16 %).

## 1. What was built

- `params.wgsl`: `SH_SPREAD_SIGMA` (1.1547 pixels, `spreadLevelWidth(0)`), `SH_DEEP_SPREAD_REACH` (4 pixels);
  `ShSplat.light` is now the star's light before the knee (its core's is `mix(brightest, light, core)`, computed
  where needed), so the compose pass can split the excess as the bin pass does without a wider splat.
- `bin.comp.wgsl`: `shStarImage` returns the finest share's light and how far its peak passes the threshold; `shBin`
  widens a star's radius to where that Gaussian falls to the threshold, so the tiles hold it; `shDeepImage` (new, from
  the old body of `shDeepSplat`) draws a deep star's core and, past the knee, its finest share in one loop, out to an
  eighth of the threshold, four pixels at most, weights normalized, `spreadKnee`'s curve per pixel.
- `compose.comp.wgsl`: `shStarsAt` returns the cores and the finest share apart; `shSpreadAt` adds that share to the
  grid's light before `spreadKnee`'s curve, as before.
- `spread.comp.wgsl`: the up pass leaves out the finest level's own share (the down pass still halves from all of
  it), and no longer binds the sums or the camera.
- `stars.ts`: without the grid (`quality: "low"`) the uniform's `spread` is 0, so no share is drawn around stars
  either (before, the bin pass splatted into a 16 byte dummy); `readStars` takes the core's light from the star's;
  the up pass' bind group; `SpreadLevel`'s doc says the finest level's sum lacks its own share.
- `tests/spread.spec.ts`: the finest level holds the coarser shares, 1 less the finest weight (was: all).

Tried and dropped: the deep share as a second call (deep pass 0.052 to 0.099 ms in the belt), and the deep share's
normalization in closed form (10 %, inexact for small ratios). One loop for both: 0.080 ms.

## 2. Pictures (in `site/public/leitstand/Q-117/`)

1440 by 900, tiers 1 to 3 over the 4K map with its cells, no air, quality high, finished by helldunkel's display pass
(neutral, headroom 1, no dither). Crops: 40 by 40 pixels around the brightest stars, 6x nearest neighbour, before on
top, after below.

| File | What |
|---|---|
| `belt-10-ev-9-before.png`, `-after.png` | Orion's belt, 10°, EV100 -9, 1:1 |
| `belt-10-ev-9-crops.png` | the belt's three stars and one more |
| `belt-10-ev-9-crops-spreadknee-0.25.png` | the same with `spreadKnee: 0.25` |
| `orion-60-ev-6.5-before.png`, `-after.png` | Orion, 60°, EV100 -6.5 (the night's exposure), 1:1 |
| `orion-60-ev-6.5-crops.png`, `-crops-spreadknee-0.25.png` | its four brightest |
| `reference-05-figure-orion10-crops.png` | reference 05 (figure look, air, metered): its reference over the new frame |
| `reference-13-manual-gc60-summer-vacuum-crops.png` | reference 13, the same |

What shows: the squares are round discs of about the same size; the halo around them (the coarser levels and the
veil) is unchanged; stars that do not pass the knee are bit for bit the same (their cores' code path is unchanged,
the deep stars' hashes included).

## 3. The conserved light

Tier 1, the conservation test (`tests/conservation.spec.ts`, one star past the knee 8, 64 and 512 times, six views,
within 1 %): passes. Tiers 1 to 3 in Orion's belt at 10°, 1920 by 1080, by sh-106's method (S/`views.ts`, frame
against the same with the knee out of reach):

| EV100 | Before | After |
|---|---|---|
| -9 | 99.89 % | 99.95 % |
| -6.5 | 99.88 % | 99.93 % |
| -2 | 99.92 % | 99.94 % |

## 4. GPU time and memory

S/`ab.ts`: both builds in one process, interleaved, two rounds, medians of 40 frames per pass from the pass' own
timestamps (`debug`, quantization off), the air, the 4K map; "medium" with tiers 1 and 2, "high" with 1 to 3. Round
2, ms, before → after (round 1 agrees within 0.01 ms; both in S/`ab-final.txt`):

| View | bin | deep | spread | compose | total | memory |
|---|---|---|---|---|---|---|
| medium 1440x900, belt 10° -9 | 0.043 → 0.043 | 0.044 → 0.072 | 0.038 → 0.033 | 0.071 → 0.077 | 0.196 → 0.226 | 30.7 MiB, same |
| medium 1440x900, Orion 60° -6.5 | 0.041 → 0.042 | 0.076 → 0.078 | 0.038 → 0.035 | 0.083 → 0.090 | 0.238 → 0.246 | 30.7 MiB |
| medium 1440x900, south 85° -6.5 | 0.042 → 0.041 | 0.084 → 0.086 | 0.038 → 0.034 | 0.086 → 0.092 | 0.249 → 0.254 | 30.7 MiB |
| medium 2560x1440, belt 10° -9 | 0.059 → 0.059 | 0.045 → 0.073 | 0.078 → 0.068 | 0.193 → 0.210 | 0.374 → 0.410 | 76.1 MiB |
| medium 2560x1440, Orion 60° -6.5 | 0.060 → 0.059 | 0.092 → 0.093 | 0.077 → 0.068 | 0.228 → 0.248 | 0.456 → 0.468 | 76.1 MiB |
| medium 2560x1440, south 85° -6.5 | 0.059 → 0.058 | 0.100 → 0.103 | 0.078 → 0.068 | 0.232 → 0.244 | 0.468 → 0.473 | 76.1 MiB |
| high 1440x900, belt 10° -9 | 0.044 → 0.043 | 0.052 → 0.080 | 0.039 → 0.034 | 0.072 → 0.077 | 0.207 → 0.235 | 42.3 MiB |
| high 1440x900, Orion 60° -6.5 | 0.043 → 0.043 | 0.324 → 0.327 | 0.038 → 0.035 | 0.084 → 0.091 | 0.489 → 0.496 | 42.3 MiB |
| high 1440x900, south 85° -6.5 | 0.042 → 0.042 | 0.353 → 0.357 | 0.039 → 0.034 | 0.086 → 0.093 | 0.521 → 0.527 | 42.3 MiB |
| high 2560x1440, belt 10° -9 | 0.059 → 0.061 | 0.060 → 0.087 | 0.076 → 0.067 | 0.204 → 0.214 | 0.399 → 0.428 | 94.4 MiB |
| high 2560x1440, Orion 60° -6.5 | 0.066 → 0.065 | 0.402 → 0.406 | 0.072 → 0.063 | 0.276 → 0.289 | 0.815 → 0.822 | 94.4 MiB |
| high 2560x1440, south 85° -6.5 | 0.063 → 0.063 | 0.443 → 0.460 | 0.071 → 0.064 | 0.258 → 0.274 | 0.835 → 0.861 | 94.4 MiB |

Spread -10 to -13 % everywhere (one weighted texel read fewer per finest texel), compose +4 to +9 % (a mix and a
branch per star, a wider radius for bright ones), totals within 3 % but in the belt at -9, where the deep pass draws a
4 pixel Gaussian for each of its many deep stars past the knee: +0.028 to +0.036 ms, +12 to +16 %. Memory: identical
by `memoryBytes` in every row.

## 5. Tests and reference pictures

`pnpm --filter @himmelszelt/sternenheer test`: 45 passed. `test:gpu` under the lock: 78 passed, 1 skipped, 20 failed,
the 20 reference pictures below. The references were not remade. All 21 passed against the build of before (checked
by putting `dist-internal-before` in place for one run), so every move below is this change. The test wrote `.now.png`
and `.diff.png` beside the references in `tests/reference/` (git-ignored), as it does on any failure.

Display in steps of 65,535; light moved: the totals of the linear planes against the reference.

| Picture | Most | Mean | Pixels beyond 1 step | Most darker | Light moved |
|---|---|---|---|---|---|
| 01-figure-default120 | 59,150 | 5.1 | 5,238 | 22,482 | 0.003 % |
| 02-figure-zenith100 | 56,040 | 9.5 | 9,575 | 23,930 | 0.007 % |
| 03-figure-orion60 | 54,137 | 10.7 | 12,291 | 23,522 | 0.017 % |
| 04-figure-orion40 | 59,723 | 18.3 | 20,345 | 24,425 | 0.040 % |
| 05-figure-orion10 | 59,714 | 39.2 | 29,170 | 26,432 | 0.016 % |
| 06-figure-pole40 | 56,285 | 12.4 | 16,325 | 25,113 | 0.004 % |
| 07-figure-horizon60 | 58,151 | 4.2 | 4,263 | 23,863 | 0.021 % |
| 08-hero-85 | 59,653 | 5.8 | 5,767 | 24,809 | 0.012 % |
| 09-hero-60 | 55,137 | 7.8 | 8,819 | 23,841 | 0.019 % |
| 10-hero-30 | 59,860 | 14.2 | 15,364 | 28,683 | 0.028 % |
| 11-manual-gc100-summer | 58,551 | 24.1 | 29,348 | 26,302 | 0.017 % |
| 12-manual-gc60-summer | 58,629 | 25.8 | 29,029 | 24,172 | 0.017 % |
| 13-manual-gc60-summer-vacuum | 55,282 | 130.1 | 156,775 | 25,163 | 0.019 % |
| 14-manual-gc40-summer-tycho | 55,805 | 24.5 | 29,356 | 27,752 | 0.019 % |
| 15-manual-gc10-summer-tycho | 49,826 | 35.3 | 38,635 | 25,494 | 0.028 % |
| 16-manual-figure120 | 58,858 | 39.4 | 41,603 | 26,284 | 0.008 % |
| 17-manual-zenith100 | 57,525 | 77.2 | 85,404 | 26,075 | 0.012 % |
| 18-manual-zenith100-yale | 57,525 | 74.9 | 70,154 | 26,075 | 0.021 % |
| 19-camera-zenith100-night | 9,268 | 0.1 | 271 | 9,268 | 0.001 % |
| 21-camera-horizon60-twilight | 13,421 | 0.1 | 58 | 9,578 | 0.008 % |

20-camera-zenith100-twilight did not move. Why they move: the squares' corners go dark and the discs' rims light up,
hence a large most and most darker on a few pixels, a small mean; 13 (no air, many stars past the knee) moves most.
The light moves by 0.04 % at most: the Gaussian's cut at the threshold against the grid's ±4 pixels.

## 6. Left

- The references, to be remade (`pnpm reference --force`) once the owner accepts the look.
- `CHANGELOG.md` and the README are outside this task's scope: an entry wants "bright stars' spread centers round".
- The site, not edited: `site/src/components/sternenheer/passes.ts` draws the grid's levels, whose finest sum now
  lacks its own share, so its picture of the finest level shows less than the frame; `starpatch.ts` takes the spread
  light from the frame's pixels and is unaffected.
- Seen in passing, not changed: in display output with night vision, the deep stars' light is judged twice, by
  `shStarSeen` in the deep pass and again in `shFinish` as part of the rest, since `light.stars` holds the tiled stars
  only. The deep stars' finest spread share now joins that path (before, it was in the grid and judged once). Scene
  output, which the site uses, has no night vision in the pass and is not affected.
- The 2 by 2 blocks of the faint stars' cores (sigma 0.6 pixels), the task's second question, are untouched.

## 7. Questions

For the caller, by recommendation:

1. Remake the 20 references after the owner has seen Q-117. Recommended: yes.
2. A P3 task for the deep stars' double night vision in display output (section 6). Recommended: yes, to check first.

For Daniel (Q-117): the bright stars' centers round instead of square (pictures in Q-117), at no memory and some
0.03 ms in narrow views at long exposures. Keep?
