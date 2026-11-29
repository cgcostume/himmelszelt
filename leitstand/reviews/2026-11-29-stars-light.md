# The stars' light between the catalog and the frame

sh-103, after finding 1 of `2026-11-29-milkyway-ledger.md`, section 7. Work tree `.claude/worktrees/sh-light`, branch
`work/sh-light`, one fix commit on 32b6b85 and this report, nothing pushed. Every number carries its origin:
**measured** (on the GPU under the lock, Dawn, a Radeon RX 7900 XT), **computed** (on the CPU from the package's files
by the shader's own rules), **derived** (arithmetic from the former). Nothing here is recalled. S below is
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/sh-light/`, which a
reboot clears: scripts in S/`src/`, logs beside them, pictures in S/`pictures/`.

## 0. Short answer

- The number is reproduced: tier 1 over the whole sky, six faces of 1,024 pixels at 90°, scene output, shows 13.14 S10
  at EV100 -9, 16.90 at -6.5, 19.26 at -2 and nothing at 14, where the stars drawn hold 24.71 (measured, computed).
- Three things take the light, and a model of each star on the CPU reproduces every measured frame within 0.01 S10:
  1. **The pixel's solid angle, a defect, fixed.** A star's luminance was set from the pixels a radian spans across
     the line to the view's center, squared. A rectilinear view stretches along that line by one over the cosine
     more, so a star off the axis showed the cosine of its angle of its light: 16.5 % of the sky's star light over a
     cube's faces, 14 % in an 85° view, 0.3 % at 10°. The same at every exposure.
  2. **The spread light's curve, not conserving, a proposal with pictures.** The light beyond a core's knee goes into
     the spread grid whole and comes out through `SH_SPREAD_KNEE * log(1 + x / SH_SPREAD_KNEE)`, one line of
     `compose.comp.wgsl`. It takes 30 % of the sky's star light at EV100 -9, 15 % at -6.5, 1.4 % at -2, and 45 to
     89 % in a 10° field at -9. It is all of the dependence on the exposure at long exposures. With the curve out
     the grid returns what it gets within 0.1 %.
  3. **The threshold, a documented approximation, left.** A star drawn through the tiles loses the skirt of its
     Gaussian under the threshold, the threshold over its exposed peak: nothing at EV100 -9, 4 to 6 % of the sky's
     star light at -2, where the whole sky's starlight is itself under the threshold.
- What the limit and the fade leave out, 7 % of tier 1, is wanted: the Milky Way's map carries it.
- No star is lost to the tiles' capacity, the kernel adds up to 1 within 0.03 % at the default width, the deep sums
  lose nothing, the half floats of the default scene format lose 0.04 %.
- **The ledger's balance was off, yes.** The ledger counts the swapped stars, V 6.5 to 11.5, at full catalog light.
  A frame drew them at 77.7 % over a wide view or the whole sky; with the fix at 93.4 %, and the 6.5 % missing are
  the fade the map carries. The map's own light and `MILKY_WAY_LUMINANCE` do not pass through this and stand.
- Built: the fix for 1, one commit, a test. All 21 reference pictures move, the stars' light by +0.3 to +47 %, the
  Milky Way's by nothing. The bench moves by 3 % at most.
- Not built: 2, since it changes how a bright star looks. Twenty sheets, before and after, are in S/`pictures/`.

## 1. The measurement and its proof

**How a frame's light becomes lux.** Scene output into `rgba32float`, the camera's exposure 1 (`ev100` of
-log2 1.2), `displayEV100` naming the exposure shown at: the texture holds cd/m². A pixel of a rectilinear view at
image plane coordinates a, b (tangents, the plane at distance 1) spans

```
Ω = (2 tx / W) (2 ty / H) (1 + a² + b²)^-3/2
```

steradians, and the frame's light at the eye is the sum of Rec.709 luminance times Ω over the pixels, in lux. Over
that sum's solid angle and `S10_LUMINANCE` it is S10. Six faces of 90° add up to 12.5664 sr, 4π (computed). This is
the script's own geometry (S/`src/lib.mjs`), not the library's projection. The catalog's side: each star's
`illuminanceFromMagnitude`, times the luminance of its color as the shader clamps it, summed over the stars whose
place falls on the target. No air, no map, no twinkling, no night vision, `quality: "high"`.

**One star, catalog lux in, frame lux out** (S/`src/single.mjs`, S/`single.log`; measured). The knee and the
threshold out of reach (`knee: 1e12`, `threshold: 1e-12`), the star on the axis, 1920 by 1080:

| Star | Field | Place on the pixel grid | EV100 -9 | EV100 -2 |
|---|---|---|---|---|
| V 0, 2.5776e-6 lx | 10° | 0, 0 | 0.9998 | 0.9998 |
| | | 0.5, 0 | 1.0001 | 1.0001 |
| | | 0.5, 0.5 | 1.0003 | 1.0003 |
| | | 0.25, 0.37 | 1.0001 | 1.0001 |
| | 90° | the same four | 0.9999, 1.0002, 1.0004, 1.0000 | the same |
| V 6, 1.0261e-8 lx | 10° | the same four | 0.9998, 1.0001, 1.0003, 1.0001 | the same |
| | 90° | the same four | 0.9999, 1.0002, 1.0004, 1.0000 | the same |

So the measurement returns a star's lux within 0.04 %, bright or faint, at either exposure. The same star off the
axis of a 90° view, before the fix: 0.9393 at 20° (the cosine is 0.9394), 0.7656 at 40° (0.7657), 0.6425 at 50°
(0.6425). As shipped, on the axis, before the fix (the fix does not change the axis):

| Star | Field | EV100 -9 | -6.5 | -2 | 14 |
|---|---|---|---|---|---|
| Sirius, V -1.46 | 10° | 0.0030 | 0.0086 | 0.049 | 0.93 |
| | 90° | 0.049 | 0.143 | 0.767 | not drawn |
| V 0 | 10° | 0.0068 | 0.018 | 0.110 | 0.62 |
| | 90° | 0.112 | 0.324 | 0.9994 | not drawn |
| V 4 | 10° | 0.054 | 0.158 | 0.811 | not drawn |
| | 90° | 0.816 | 0.9994 | 0.973 | not drawn |
| V 6 | 10° | 0.169 | 0.464 | 0.9995 | not drawn |
| | 90° | 0.9994 | 0.992 | 0.902 | not drawn |

Read along a row: a star past the knee shows a small part of its light (left), a star near the threshold loses its
skirt (right), and between them it is whole. With the knee out of reach the left side is 1.0000; with `spread: 0`
the frame holds the core's share exactly, 0.0096 of a V 0 star at 90° and EV100 -9.

**The kernel** (S/`src/kernel.mjs`; measured): the sum over the catalog light at five places on the grid is 0.9998
to 1.0003 at `psfPixels` 0.7, 0.9967 to 1.0033 at the floor of 0.6, 1.0000 at 1 and 2, 0.9998 at 4. The spread's
shares add up to 1 (the package's own test).

## 2. The budget

A model on the CPU follows each star by the shader's rules (S/`src/budget.mjs`): limit and fade, colors, the peak,
the knee, the excess, the threshold's radius, tiles or deep sums. Three frames are measured against it: as shipped,
with `spread: 0`, and with the knee out of reach. Model and measurement agree within 0.01 S10 in every row below
(S/`budget-1-sky.log`, `budget-1-narrow.log`, `budget-123.log`), but for Cygnus, where a star just outside the frame
adds 0.5 S10.

**Before the fix, the whole sky, six faces at 90°** (measured and computed; S10, and the share of the catalog light
in view):

| Stage | Tier 1, EV100 -9 | -6.5 | -2 | Tiers 1 to 3, -9 | -6.5 | -2 |
|---|---|---|---|---|---|---|
| Catalog, stars in view | 26.57 | 26.57 | 26.57 | 62.62 | 62.62 | 62.62 |
| Past the limit and faded | 1.86, 7.0 % | 1.86 | 1.86 | 2.16, 3.4 % | 2.16 | 18.20, 29.1 % |
| The pixel's solid angle | 4.08, 15.4 % | 4.08 | 4.08 | 10.23, 16.3 % | 10.23 | 7.46, 11.9 % |
| Under the threshold | 0.01 | 0.05, 0.2 % | 1.02, 3.9 % | 0.03 | 0.16, 0.3 % | 3.59, 5.7 % |
| The spread's curve | 7.49, 28.2 % | 3.69, 13.9 % | 0.35, 1.3 % | 7.49, 12.0 % | 3.69, 5.9 % | 0.35, 0.6 % |
| **The frame** | **13.14, 49.4 %** | **16.90, 63.6 %** | **19.26, 72.5 %** | **42.71, 68.2 %** | **46.39, 74.1 %** | **33.03, 52.7 %** |

At EV100 14 the limit is V -2.41 at this size and nothing is drawn. The frames drew to V 7.00 (tier 1) and 11.50,
9.63 at EV100 -2 (tiers 1 to 3). 3,611 of 15,227 stars are past the knee at -9, 446 at -6.5, 7 at -2. No tile entry
is over the capacity, at "high" or at "medium" (64).

Of what tier 1 can draw, 24.71 S10, the frame showed 53 %, 68 % and 78 %: the 45 % missing of the ledger's report.

**Before the fix, 10° high, 1920 by 1080** (measured; the frame's share of the catalog light in view):

| Field | Catalog, S10 | EV100 -9 | -6.5 | -2 | The curve's part at -9 |
|---|---|---|---|---|---|
| Orion's belt, tier 1 | 78.3 | 5.6 % | 15.8 % | 56.7 % | 89.4 % |
| Cygnus at Sadr, tier 1 | 37.2 | 8.9 % | 24.6 % | 74.3 % | 80.3 % |
| North galactic pole, tier 1 | 15.4 | 10.4 % | 28.7 % | 87.1 % | 80.4 % |
| Orion's belt, tiers 1 to 3 | 125.6 | 27.9 % | 44.9 % | 74.2 % | 70.2 % |
| Cygnus at Sadr, tiers 1 to 3 | 125.3 | 50.2 % | 71.4 % | 90.6 % | 44.9 % |
| North galactic pole, tiers 1 to 3 | 30.8 | 37.9 % | 61.3 % | 95.2 % | 59.2 % |

At 10° and EV100 -9 every star brighter than V 10.3 is past the knee (derived), 149 of the 150 of tier 1 in Orion's
belt. The solid angle costs 0.2 to 0.5 % there, the threshold nothing, the fade 1.5 to 8.7 %. At EV100 14 a 10°
field draws to V 1.84, and Orion's belt shows nothing: its stars are past the limit or under the threshold.

**The spread's curve is the whole of that stage** (S/`budget-1-linear-spread.log`; measured on a build with the one
line of `shSpreadAt` replaced by `light / shDisplayExposure()`): the spread light not shown falls from 7.49 to 0.009
S10 over the sky at -9, from 70.0 to 0.07 in Orion's belt, and the frame's light no longer depends on the exposure:
20.62, 20.58, 19.61 S10 over the sky (the last less the threshold's 1.0), 74.35, 74.35, 74.36 in Orion's belt.

## 3. Each loss: wanted, approximation or defect

| Stage | Light lost | What it is |
|---|---|---|
| Stars past the limit, and the last half magnitude fading | 7.0 % of tier 1, 3.4 % of tiers 1 to 3, more at short exposures | **Wanted, documented.** The cut-off of the drawing, `cutoffMagnitude`. With the map and its cells the Milky Way carries the light of every star past V 6.5 the frame leaves out (measured, section 4). Stars to 6.5 past the limit, by day, go nowhere: they are under the threshold |
| The pixel's solid angle | 1 - cos θ of a star θ off the axis of a rectilinear view: 16 % over a cube's faces, 14 % at 85°, 3 % at 30°, 0.3 % at 10° | **Defect, fixed** (section 5). No reading of the README has a star dimmer for standing off the axis, and the deep stars' comment said "a pixel's solid angle is 1 / pixelsPerRadian²", which holds on the axis only |
| The tiles' capacity | none: 0 entries over it in every frame measured | Wanted, and without effect here |
| The kernel's sum | within 0.03 % at 0.7 pixels, 0.33 % at the floor of 0.6 | Approximation, bound stated in the sota check (finding 9) |
| The threshold | per star drawn through the tiles the threshold over its exposed peak, all of it under a peak of 1: 0.0 % of the sky's star light at EV100 -9, 0.2 % at -6.5, 3.9 % (tier 1) to 5.7 % (tiers 1 to 3) at -2 | **Approximation, documented** as the cut-off in display white. Depends on the exposure by its nature. At the exposures where it takes a few percent the sky's whole starlight is under the threshold itself (100 S10 at EV100 -2 are 2.8e-4 of display white against 4.9e-4; derived), so no picture shows it. A deep star keeps all its light, its weights add up to 1: at EV100 -2 in a 90° view at 1080p a star of V 8 in the tiles shows 30 % of its light (measured), a deep star just past 8 all of it |
| The core's knee | none: what the core gives up goes into the spread grid, 41.6 % of the sky's catalog light at -9 | Wanted, documented, conserving up to here. It needs the display's exposure in scene output, which `displayEV100` names |
| The spread's curve | 28 % of tier 1's catalog light over the sky at -9, 14 % at -6.5, 1.3 % at -2; 45 to 89 % in a 10° field at -9 | **Display behavior in the linear path.** Wanted as a look and commented in the shader ("a brighter star's spread grows wider rather than whiter"), not documented as a loss: the README says the spread "moves light and adds none", `spread: 1` is documented as "all of it", and only `StarImage`'s doc says that light is "not drawn". Proposal 6.1, not built |
| The spread grid itself | 0.1 %, light past the target's edges | Wanted |
| The grid's half floats, `SH_SPREAD_MOST` 6e4 | none today, under the curve. With the curve out: Sirius 0.9992 at 10° and EV100 -9, 0.77 at -12, 0.26 at 2° and -9 (measured) | A clamp that proposal 6.1 would uncover |
| The deep sums | none: model and frame agree with every deep star's weights at 1 | Their range, 16,384 times display white a pixel, is never reached under the knee |
| The scene format's half floats, the ceiling of 65504 | 0.04 %: 15.047 against 15.053 S10 | Wanted |
| The air | not in these numbers: measured without it | Wanted where it is on |

Nothing else in the scene path depends on the exposure: with the curve out and the knee in, the frame's light is the
same at -9 and -6.5 within 0.2 % (65.5 and 65.3 S10 in Cygnus at 85°, 123.56 and 123.57 in Orion's belt).

## 4. The ledger and the references

**The swapped stars, drawn alone** (tiers 2 and 3, V 7 to 11.5, no map; S/`src/swap.mjs`, S/`swap-before.log`,
`swap-after.log`; measured; the frame over their catalog light, of which the fade from 11.0 leaves 6.5 % to the map):

| View | Before, EV100 -9 | -6.5 | After the fix, -9 | -6.5 |
|---|---|---|---|---|
| Whole sky, six faces | 77.7 % | 77.5 % | 93.4 % | 93.2 % |
| Cygnus, 85° | 77.7 % | 77.6 % | 93.2 % | 93.1 % |
| Cygnus, 30° | 88.6 % | 89.4 % | 91.8 % | 92.8 % |
| Cygnus, 10° | 69.2 % | 89.9 % | 69.4 % | 90.4 % |

**With the map and its cells, the whole sky** (measured; S10; the ledger says 100.1 whatever is drawn):

| | Before, EV100 -9 | -6.5 | -2 | After the fix, -9 | -6.5 | -2 |
|---|---|---|---|---|---|---|
| Tier 1: stars and map | 13.1 + 73.8 = 86.9 | 90.7 | 93.1 | 15.1 + 73.8 = 88.8 | 93.7 | 97.0 |
| Tiers 1 to 3: stars and map | 42.7 + 38.9 = 81.6 | 85.2 | 33.0 + 54.5 = 87.6 | 50.8 + 38.9 = 89.6 | 94.4 | 40.3 + 54.5 = 94.9 |

So, to the question:

- The ledger counts a star the map gives up at its full catalog light. The frame drew it at the cosine of its angle
  from the axis: a wide picture with tiers 1 to 3 was 16 % short in the stars it took out of the map, 53 % short in
  the corner of an 85° view, and the more tiers were drawn the darker the sky got, 86.9 against 81.6 S10. **That was
  so, and the fix removes it:** the swapped stars now come to 99.9 % with the fade the map carries.
- What is left of the gap to 100 is the spread's curve acting on the bright stars, 9.6 S10 over the sky at -9 and
  4.8 at -6.5, and at 10° and -9 on the swapped stars too, which show 69 % there. The map is luminance and passes no
  knee, so in a long exposure of a narrow field the stars still lose against it. That is proposal 6.1.
- The map's part matches the ledger within 2 % before and after (73.8 for 75.4, 38.9 for 39.6), and at EV100 -2 it
  takes back what the limit leaves out, the factor 1.49. The handover works.
- `MILKY_WAY_LUMINANCE` and the cells were derived on the CPU and on NASA's file, not through a frame: they stand.
- The 21 references draw the old catalogs with no depth and the map at factor 1. Their stars were short by the same
  cosine, so their balance of stars against the Milky Way moves with the fix by the numbers of section 5.
- The chapter's sentence on the photographs, "within 0.4 magnitudes", was measured on frames before this. Not
  remeasured here; it belongs to sh-099.

## 5. Built: the pixel's solid angle

Commit 59ef5d1, `src/wgsl/stars.wgsl` and `src/wgsl/bin.comp.wgsl`. `shPixelsPerRadian` is `shPixelsPerSteradian`:
the area between the images of two turns of a milliradian at right angles, across the line to the view's center and
along it. The image's peak and the deep stars' sums take it. One more `hzCameraProject` a star. In any projection:
the stereographic one was right before, being conformal.

**After** (S/`src/offaxis.mjs`; measured; one star, knee and threshold out of reach, frame over catalog): 0.9987 to
0.9998 anywhere in a 90° face, 0.9980 in the corner of an 85° view at 1080p and at 4K, 0.9964 at 73° off the axis
of a 120° view, 0.9996 at 10°. The shortfall is the step along the radius being one-sided, the tangent of the angle
times a milliradian. The whole sky, tier 1, the knee out of reach: 24.69 of 24.71 S10.

**The test**, `tests/conservation.spec.ts`: one star in six views (a 90° face on the axis, at an edge and in a
corner, 85° by 16:9 far out, a half bent 150°, a stereographic 180° with the star 80° out), three places on the
pixel grid by the camera's jitter, three exposures. The knee and the threshold out of reach at EV100 -9, -6.5 and
-2: the frame's lux within 1 % of the catalog's. As shipped, at the exposures that put the star's peak at 1/2, 1/8
and 1/32 of the knee: within 1 % of all its light less the threshold over the peak. The frame's lux by the camera's
own rays at each pixel's corners, so it holds in any projection. It fails on the build before, by 0.234 at 40°.

**The 21 references: all move** (S/`moves-fix1.txt`, from `pnpm test:gpu`; measured; `manifest.json` untouched):

| Picture | Stars' light | Milky Way's | Whole | Display steps of 65,535: most, mean | Pixels beyond 1 step |
|---|---|---|---|---|---|
| 01-figure-default120 | +20.6 % | 0 | +11.1 % | 30,988, 63.1 | 236,631 |
| 02-figure-zenith100 | +28.9 % | 0 | +15.0 % | 27,310, 123.6 | 326,769 |
| 03-figure-orion60 | +10.8 % | 0 | +5.7 % | 14,471, 40.5 | 200,374 |
| 04-figure-orion40 | +5.7 % | 0 | +3.0 % | 7,776, 20.7 | 154,446 |
| 05-figure-orion10 | +0.3 % | 0 | +0.2 % | 601, 0.5 | 32,117 |
| 06-figure-pole40 | +7.1 % | 0 | +3.7 % | 8,015, 23.1 | 154,239 |
| 07-figure-horizon60 | +13.3 % | 0 | +6.2 % | 12,611, 22.2 | 106,368 |
| 08-hero-85 | +18.6 % | 0 | +9.6 % | 20,756, 51.9 | 176,934 |
| 09-hero-60 | +11.0 % | 0 | +5.9 % | 13,769, 30.7 | 153,185 |
| 10-hero-30 | +3.4 % | 0 | +2.2 % | 4,715, 7.9 | 81,377 |
| 11-manual-gc100-summer | +27.9 % | 0 | +7.0 % | 27,004, 144.3 | 360,127 |
| 12-manual-gc60-summer | +11.6 % | 0 | +2.4 % | 14,082, 44.5 | 267,459 |
| 13-manual-gc60-summer-vacuum | +10.4 % | 0 | +2.2 % | 14,975, 143.9 | 1,044,723 |
| 14-manual-gc40-summer-tycho | +5.8 % | 0 | +1.8 % | 8,055, 82.8 | 790,807 |
| 15-manual-gc10-summer-tycho | +0.4 % | 0 | +0.1 % | 497, 3.1 | 279,566 |
| 16-manual-figure120 | +19.0 % | 0 | +9.7 % | 27,076, 216.3 | 534,590 |
| 17-manual-zenith100 | +26.0 % | 0 | +12.8 % | 27,789, 375.7 | 894,298 |
| 18-manual-zenith100-yale | +21.5 % | 0 | +7.2 % | 25,118, 102.1 | 561,506 |
| 19-camera-zenith100-night | +38.5 % | 0 | +18.6 % | 18,997, 5.3 | 68,842 |
| 20-camera-zenith100-twilight | +46.9 % | 0 | +17.6 % | 16,352, 0.7 | 13,041 |
| 21-camera-horizon60-twilight | +17.3 % | 0 | +8.2 % | 7,037, 0.2 | 6,031 |

The stars brighten from the middle outwards, by one over the cosine: 1.15 times at the corner of a 30° view, 2.1
times at the corner of an 85° one. Nothing darkens but a channel of the white middle pixel of a few of the brightest
stars off the axis, by 1.8 % of white at most (1 to 8 pixels a picture, S/`src/darker.mjs`): more of such a star is
past the knee now, its core whiter, and the 7 by 7 pixels around each got brighter.

**The bench** (`node tests/bench.mjs`, 2560 by 1440, GPU milliseconds, the build before and after interleaved, two
runs each; S/`bench-before.txt`, `bench-before2.txt`, `bench-after.txt`, `bench-after2.txt`; measured):

| | 85°, EV100 -6.5 | 85°, -2.5 | 30°, -6.5 | 30°, -2.5 | 10°, -6.5 | 10°, -2.5 |
|---|---|---|---|---|---|---|
| Tier 1, before | 0.257, 0.257 | 0.252, 0.252 | 0.288, 0.289 | 0.280, 0.280 | 0.282, 0.282 | 0.279, 0.279 |
| Tier 1, after | 0.257, 0.258 | 0.252, 0.252 | 0.288, 0.289 | 0.280, 0.280 | 0.282, 0.282 | 0.279, 0.279 |
| Tiers 1 to 3, before | 0.738, 0.742 | 0.516, 0.512 | 0.528, 0.526 | 0.446, 0.447 | 0.360, 0.361 | 0.339, 0.341 |
| Tiers 1 to 3, after | 0.759, 0.762 | 0.530, 0.529 | 0.530, 0.527 | 0.448, 0.448 | 0.362, 0.360 | 0.340, 0.341 |

Plus 2.8 % and 3.0 % at 85° with the deep stars, nothing elsewhere: noise by the rule, though it repeats.

**Left as it was, on purpose.** The frame's limit is still the magnitude whose peak reaches the threshold by the
scale across the radius at the farthest corner. A star there is now brighter than that says, by one over the cosine,
2.1 times at 85°, so the limit could lie up to 0.8 magnitudes deeper in a wide view. It does not: the fade ends at
the limit, so no star pops, the map keeps the light of what is not drawn, and a deeper limit costs deep stars.

**Pictures**, the build before on the left, the fix on the right, tiers 1 to 3 over the 4K map with its cells, no
air, the neutral curve, 1280 by 720 a side, and under each a sixteenth of it four times enlarged; over each the
stars' light in the scene frame (measured, S/`raw/*/numbers.json`):

| File in S/`pictures/` | Stars' light, before, after, S10 |
|---|---|
| `fix-solid-angle-orion-100-ev-9.png`, `-ev-6.5.png` | 45.4, 57.2; 48.9, 61.8 |
| `fix-solid-angle-cygnus-85-ev-9.png`, `-ev-6.5.png` | 50.0, 59.6; 52.4, 63.1 |
| `fix-solid-angle-orion-60-ev-9.png`, `-ev-6.5.png` | 54.2, 60.7; 60.4, 67.9 |
| `fix-solid-angle-cygnus-30-ev-9.png`, `-ev-6.5.png` | 74.5, 77.0; 82.9, 85.9 |

**Checks with the commit.** Root `pnpm build` clean, `pnpm typecheck` 0 errors, `pnpm lint` the 23 known CSS
warnings, root `pnpm test` under the lock all green (sternenheer 40 passed, 55 skipped), `pnpm test:gpu` in
`packages/sternenheer` under the lock 70 passed, 4 skipped, 21 failed: the 21 references above and nothing else.

## 6. Proposals, not built

### 6.1 The spread light linear in the scene's frame

**What.** `shSpreadAt` returns the grid's light as it is, `light / shDisplayExposure()`, in scene output, and the
curve becomes what it is, a tone curve for a star's glare: applied in display output as today, or named as a dial,
`spreadKnee` say, 0.25 for today's look and none for a frame that conserves. One line and a parameter.

**Effect on the light** (measured, on the patched build over the fix): the stars' light in the scene frame is the
same at every exposure and equals the catalog's less limit and threshold. Cygnus at 85°: 65.5 and 65.3 S10 at EV100
-9 and -6.5, were 59.6 and 63.1. Orion at 60°: 82.1 and 82.0, were 60.7 and 67.9. Orion's belt at 10°: 123.6 and
123.6, were 44.3 and 65.9. The Pleiades at 10°: 60.8 and 60.8, were 27.3 and 40.6.

**Effect on the pictures.** A frame finished by a tone curve shows the stars past the knee whiter and fatter: the
curve holds the spread light of Sirius at 60° and EV100 -9 near 2 times display white where the grid holds some 450
(derived). At 60° and EV100 -6.5 it is the few brightest stars, a pixel wider; at 10° and -9, where nearly every
star is past the knee, the whole field (seen on the sheets). The sheets: the fix on the left, the fix with the curve
out on the right, both through the pass' own display output and the neutral curve, as a scene frame finished by
helldunkel's display pass would come out.

| File in S/`pictures/` | Stars' light, with the curve, without, S10 |
|---|---|
| `proposal-linear-spread-orion-100-ev-9.png`, `-ev-6.5.png` | 57.2, 67.7; 61.8, 67.4 |
| `proposal-linear-spread-cygnus-85-ev-9.png`, `-ev-6.5.png` | 59.6, 65.5; 63.1, 65.3 |
| `proposal-linear-spread-orion-60-ev-9.png`, `-ev-6.5.png` | 60.7, 82.1; 67.9, 82.0 |
| `proposal-linear-spread-cygnus-30-ev-9.png`, `-ev-6.5.png` | 77.0, 97.7; 85.9, 97.6 |
| `proposal-linear-spread-belt-10-ev-9.png`, `-ev-6.5.png` | 44.3, 123.6; 65.9, 123.6 |
| `proposal-linear-spread-pleiades-10-ev-9.png`, `-ev-6.5.png` | 27.3, 60.8; 40.6, 60.8 |

**Cost.** None: a logarithm a pixel less.

**What comes with it.** The grid's levels are half floats held to 6e4 times display white. Without the curve that
clamp shows: Sirius keeps 0.9992 of its light at 10° and EV100 -9, 0.77 at -12, 0.26 at 2° and -9 (measured). A
conserving frame at a telescope's zoom needs the grid in another scale or the clamp moved; not designed here. And
the docs of `spread` ("all of it") and the README's "moves light and adds none" become true, where today they leave
the curve out.

**Why not built.** It changes how the brightest stars look in every picture a chain finishes, the site's figures
among them: a matter of how much glare, which is the owner's to decide on pictures.

### 6.2 The threshold's skirt for the stars in the tiles

A star in the tiles could keep all its light as a deep star does, its Gaussian drawn out to an eighth of the
threshold and scaled to add up to 1. It would end the step at V 8 between the two paths and the 4 to 6 % at EV100
-2. Cost: wider images in the tiles, not measured. Not recommended: no picture shows the light it restores.

### 6.3 The limit by the corner's solid angle

See section 5. Up to 0.8 magnitudes deeper in an 85° view, for the corners alone, at the cost of deep stars. Not
recommended.

## 7. Not determined

- How the fix and proposal 6.1 look in the site's own chain, with the air, the Moon, night vision and a headroom of
  4: no page was loaded, the pictures here are the pass alone.
- The photographs' comparison in the chapter after the fix (sh-099).
- The cost of 6.2, and a design for the grid's range under 6.1.
- The bench's 3 % at 85° with the deep stars: whether it is the second projection or the wider images of stars that
  now pass a third of the threshold. Under the rule either is noise.
- Timings on any other GPU.

## 8. Questions

For the caller, by recommendation:

1. Land the fix and remake the 21 references with it. Recommended: yes. It is the light the catalog says, the
   swapped stars now balance the map, and every move is a brightening away from the middle of a wide view.
2. The threshold (6.2) and the limit (6.3) stay as they are. Recommended: yes.
3. A task for the grid's range if 6.1 is taken.

For Daniel:

1. **The spread's curve (6.1).** It is the one place left where a frame's star light depends on the exposure, and it
   holds the bright stars against the Milky Way: 9.6 S10 of the sky's 100 at EV100 -9, most of a 10° field. Out of
   the scene's frame the stars conserve their light and get fatter where they pass the knee. The twelve
   `proposal-linear-spread-*.png` sheets show both. Recommended: linear in scene output, the curve a named dial for
   display output, decided on the sheets at 60° and 10°.
