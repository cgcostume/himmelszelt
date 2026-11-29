# The sky under a rasterized scene: a benchmark against the site's setting (co-037)

Measured 2026-11-29 by `pnpm bench:raster --rounds 5 --frames 32 --write` in `site/`, results in
`site/scripts/raster/bench.json`; the rows with the Sun or the camera moving and their still twins again with 7 rounds.
All times are GPU time in ms, medians over every timed frame of a case (160 frames, 224 for the moving rows), measured by
timestamps around every pass.

**Conditions.** AMD Radeon RX 7900 XT (Navi 31, RDNA 3) through Vulkan (RADV), Dawn of the `webgpu` package 0.6.1 in
node 24.18, timestamp quantization off. The packages' built `dist` as it stood when the run started (00:58), built by
other agents from uncommitted sources in `rundbild`, `sternzeit` and `sternenheer`; rundbild's irradiance pass compiled.
The GPU lock was held for the run; the kernel's load was 0 to 2 % before it, 72 % right after (the bench's own teardown,
as in the hero report), then 0 to 3 %. All cases of a size were measured in turn, round after round, every other round
backwards, after 8 untimed frames each and one untimed pass over all cases. Spread: the 10th to 90th percentile spans a
median 8 % of the median at 1920x1080, 6 % at 2560x1440 and 4 % at 3840x2160, at most 89 %, 59 % and 32 % in single
cases with stray frames. Differences under 15 % between separate runs are noise on this machine; within one run they are
not, but treat differences under 5 % as equal.

## The setups

**Rasterized.** A pinhole camera with reversed depth and an infinite far plane, 16:9, its field of view vertical (as
three.js and Babylon take it: 90° vertical is 121° across). A compute pass (`raster/scene.comp.wgsl`) leaves what a
rasterizer would: depth32float and pre-exposed rgba16float color of a terrain in meters, hills of some 50 m everywhere,
ridges of 950 m either side of a valley from 2 km north and a range of 1800 m at 30 km, six houses, a 45 m tower and
eight trees, lit by the Sun and the sky as dunstkreis reads them. Four views at 45°, 60° and 90°:

| view | eye | look | sky in the frame (45 / 60 / 90°) |
|---|---|---|---|
| horizon | 1.7 m over the ground | west-southwest, level | 42 / 45 / 47 % |
| down | 45 m | south-southeast, 15° down | 18 / 27 / 37 % |
| up | 1.7 m | southeast, 60° up | 100 % |
| valley | 120 m | north along the valley, 2° down | 39 / 41 / 45 % |

**The site's setting.** The same passes with nothing but sky in the frame, at three of the site's cameras: the hero's
(fov 85°, 20° up, rectilinear: the hero is a pinhole too), a chapter figure zoomed out (150°, bent half way to
stereographic) and the whole sky as a disc (200°, stereographic, looking up). The sky pass draws the planet's ground below
the horizon there, as on the site.

**The moments.** Day: the Sun 35° up, scattered clouds, the layered model at "medium". Sunset: the Sun 1° up in the
west, in the horizon view. A moonless night with the stars and the Milky Way (2K). A night with a gibbous Moon in view,
a fifth of the field below the top edge. At 2560x1440 also the day with the voxel model. EV100 14, 11, -9 and -6.

**The frame**, per package with today's API: dunstkreis' sky pass (moonlight on, aerial volume out to 64 km) into a
layer; sternenheer's stars pass and nachtgestirn's Moon pass, each without a background into layers of their own;
a composing step of the harness that takes the sky and the bodies where the depth is clear and the engine's color
elsewhere ("merge"); dunstkreis' aerial perspective pass over that with the depth (rasterized only); the clouds without
a background; a second harness step that lays the clouds over ("over"); helldunkel's meter (256 texels a side) and its
display pass to rgba8unorm. All layers rgba16float, pre-exposed. "Library" below is the sum of the packages' passes,
without the two harness steps, which the composing pass of FRAME.md section 3 would replace.

## The comparison

Library passes per frame, median ms, still camera and Sun (nothing rebuilt). Rasterized views at fov 60, and the range
over all four views and three fields:

| size | moment | site hero | site wide | site dome | horizon | down | up | valley | rasterized, all |
|---|---|---|---|---|---|---|---|---|---|
| 1920x1080 | day | 0.92 | 0.83 | 0.82 | 0.81 | 0.68 | 0.78 | 0.80 | 0.63 to 0.83 |
| 1920x1080 | sunset | 0.97 | 0.85 | 0.85 | 0.92 | 0.69 | 0.68 | 0.83 | 0.54 to 1.08 |
| 1920x1080 | night | 0.17 | 0.19 | 0.19 | 0.19 | 0.19 | 0.20 | 0.27 | 0.18 to 0.27 |
| 1920x1080 | Moon | 0.30 | 0.31 | 0.32 | 0.34 | 0.35 | 0.35 | 0.43 | 0.29 to 0.51 |
| 2560x1440 | day | 1.45 | 1.27 | 1.20 | 1.21 | 1.02 | 1.24 | 1.19 | 0.92 to 1.32 |
| 2560x1440 | sunset | 1.49 | 1.30 | 1.25 | 1.45 | 1.01 | 1.03 | 1.21 | 0.88 to 1.71 |
| 2560x1440 | night | 0.26 | 0.31 | 0.31 | 0.32 | 0.30 | 0.34 | 0.45 | 0.29 to 0.45 |
| 2560x1440 | Moon | 0.45 | 0.43 | 0.44 | 0.61 | 0.60 | 0.62 | 0.75 | 0.49 to 0.89 |
| 2560x1440 | day, voxel | 1.32 | 1.21 | 1.27 | 1.21 | 1.11 | 0.95 | 1.34 | 0.88 to 1.34 |
| 3840x2160 | day | 2.95 | 2.50 | 2.34 | 2.53 | 2.14 | 2.68 | 2.49 | 1.91 to 2.84 |
| 3840x2160 | sunset | 3.01 | 2.56 | 2.41 | 3.07 | 2.12 | 2.27 | 2.49 | 1.91 to 3.60 |
| 3840x2160 | night | 0.60 | 0.70 | 0.68 | 0.81 | 0.79 | 0.85 | 1.10 | 0.78 to 1.11 |
| 3840x2160 | Moon | 1.02 | 0.96 | 0.89 | 1.47 | 1.46 | 1.49 | 1.77 | 1.21 to 2.10 |

Per pass at 2560x1440: the site's three cameras, and the mean and range of the twelve rasterized cases; "skip" is the
mean of the same twelve with the per-pixel passes returning at once where the scene covers the pixel (see below).

| pass | moment | site hero / wide / dome | rasterized mean | range | skip |
|---|---|---|---|---|---|
| sky | day | 0.315 / 0.173 / 0.160 | 0.159 | 0.103 to 0.353 | 0.138 |
| sky | sunset | 0.348 / 0.187 / 0.192 | 0.170 | 0.101 to 0.571 | 0.111 |
| sky | night | 0.103 / 0.128 / 0.142 | 0.131 | 0.097 to 0.236 | 0.088 |
| sky | Moon | 0.243 / 0.176 / 0.186 | 0.378 | 0.227 to 0.625 | 0.275 |
| stars | night | 0.116 / 0.137 / 0.123 | 0.109 | 0.091 to 0.130 | 0.106 |
| Moon | Moon | 0.046 / 0.069 / 0.074 | 0.047 | 0.046 to 0.048 | 0.041 |
| aerial apply | all | none | 0.063 to 0.072 | 0.059 to 0.086 | the same |
| clouds, layered | day | 1.081 / 1.047 / 0.987 | 0.882 | 0.651 to 1.005 | 0.787 |
| clouds, layered | sunset | 1.090 / 1.066 / 1.008 | 0.893 | 0.665 to 1.028 | 0.805 |
| meter | all | 0.011 | 0.010 to 0.011 | | |
| display | all | 0.034 to 0.040 | 0.034 to 0.038 | | |
| harness steps | day | 0.127 / 0.124 / 0.130 | 0.194 | 0.163 to 0.216 | 0.169 |
| library | day | 1.446 / 1.270 / 1.196 | 1.152 | 0.918 to 1.317 | 1.030 |
| library | Moon | 0.454 / 0.428 / 0.439 | 0.651 | 0.495 to 0.891 | 0.537 |

The three largest differences between the settings:

1. **The sky pass near the Sun and the Moon.** It marches the aureole for every pixel within 20° of each
   (`dkAureoleOf`, `sky.comp.wgsl:273`), so its cost follows how many pixels that cone covers, which grows with the
   focal length: at 2560x1440 with the Sun in the horizon view at sunset, 0.183, 0.342 and 0.571 ms at 90°, 60° and
   45°, against 0.10 with neither in view; with the Moon in view 0.231, 0.341, 0.497; at 3840x2160 1.28 ms at 45° by
   sunset. The ratio between 45° and 90° (5.7 by sunset) is the ratio of the cone's pixels, (tan 45° / tan 22.5°)² =
   5.8. The site's wide figures see the cone small; a rasterized view at a usual focal length sees it large. This also
   explains co-033 (the hero's night sky 2.1 ms at fov 30 against 0.45 at 85, the view locked on the Moon).
2. **The aerial perspective and the composition exist only here**: dunstkreis' apply pass costs 0.033, 0.063 and
   0.247 ms at the three sizes, every pixel, and the harness' merge reads color and depth too (0.19 against 0.13 ms for
   both harness steps at 2560x1440). At night they make the rasterized frame dearer than the site's (0.29 to 0.45
   against 0.26 to 0.31 ms).
3. **The clouds pay for the whole frame, but the frame's cost sits at the horizon.** Today they march every pixel and
   draw over the terrain (the tower in the sunset view is cut by them). Below the horizon a ray is cheap, so a view
   that is half terrain costs 0.9 to 1.0 ms at 2560x1440, close to the site's 1.0 to 1.1. Per pixel of sky the
   horizon band is 4 to 6 times dearer than the sky overhead (table below), and a rasterized view shows mostly that
   band.

## Your questions

**Is the sky sampled more uniformly under a pinhole camera?** Not by itself. A pixel's solid angle varies over the
frame by the factor in the table below: a pinhole of 45° or 60° is far more even than the site's wide and dome figures,
but a pinhole of 90° (vertical, at 16:9) is as uneven as the hero's 85°, since a rectilinear projection magnifies its
corners by 1/cos³ of their angle. What changes more is the scale: at 45° a pixel spans a third of the sky a pixel of
the hero spans and a tenth of the dome's, and a rasterized view holds 0.15 to 2.7 sr of sky against 2.5 to 9.1 on the
site.

| camera | a pixel's solid angle, largest over smallest | mean, µsr at 2560x1440 | sky in view, sr |
|---|---|---|---|
| pinhole 45° | 2.2 | 0.24 | 0.15 to 0.92 |
| pinhole 60° | 3.7 | 0.38 | 0.36 to 1.47 |
| pinhole 90° | 11.6 | 0.70 | 0.87 to 2.66 |
| site hero, 85° rectilinear | 9.4 | 0.67 | 2.45 |
| site wide, 150°, d 0.5 | 37 | 1.59 | 5.87 |
| site dome, 200°, stereographic | 47 | 2.48 | 9.15 |

Where that changes the cost, at 2560x1440:

- **The stars' tiles.** Loads are small everywhere: 1.05 to 1.23 stars a tile of 16 pixels on average in the
  rasterized views, at most 8, against 1.18, 1.65 and 2.28 (at most 13) in the site's; no tile comes near its
  capacity of 64. The stars drawn fall from 1,249 to 4,382 (site) to 114 to 2,085 (rasterized), yet the pass stays at
  0.09 to 0.13 ms in both: its cost is the binning of the whole catalog and the compose over the frame, not the load.
- **The clouds' march towards the horizon.** Layered clouds per million pixels of sky: 0.18 ms looking up at 45° (the
  frame's lowest ray 37° up), 0.27 at 90° up (15° up), 0.52 to 0.70 in the horizon and valley views and 1.08 in the
  sliver of the down view at 45°, against 0.27 to 0.29 per million pixels of frame on the site.
- **The sky-view table where it is magnified.** Its 128x256 texels give some 1.4° a texel in azimuth: 19 pixels a
  texel at the hero's center at 2560x1440, 42 in a 45° pinhole there, 64 at 3840x2160. A lookup costs the same either way, so
  the cost does not change; whether the gradients hold up so magnified is a question of the picture, not looked at here.
- **The Moon at a longer focal length.** Its disc is 7 pixels across in the hero and a 90° pinhole at 2560x1440, 16 at
  45°, 24 at 3840x2160 and 45°. The pass costs 0.046 to 0.048 ms in every rasterized view and 0.046 in the hero:
  its four rays a pixel on the disc are lost in the pass over the whole frame. Its supersampling does not matter here;
  the aureole the sky pass marches around it does (difference 1).

**Which passes get cheaper, which dearer per pixel of sky?** Cheaper in the rasterized setting: the clouds (0.65 to
1.01 against 0.99 to 1.08 ms at 2560x1440) and the stars a little. Dearer per pixel of sky: the sky pass wherever the Sun
or the Moon is in view at a usual focal length, and every pass that writes the whole frame, since only 18 to 47 % of it
is sky: the Moon pass at 0.047 ms is 0.03 ms per million sky pixels in the horizon view and 0.07 in the down view,
against 0.012 on the site. New:
the aerial apply pass and the composition with color and depth.

**Which budgets look different, at 2560x1440?**

- The whole sky in 1 ms: met by night in both settings (rasterized 0.29 to 0.45, site 0.26 to 0.31). With the Moon in
  view rasterized 0.49 to 0.89 against 0.43 to 0.45 on the site: the sky pass' aureole around the Moon takes 0.23 to
  0.63 of it. By day with the layered clouds at "medium" 0.92 to 1.32 against 1.20 to 1.45: the clouds decide it in
  both, and at sunset at 45° the Sun's aureole adds 0.47 (1.71 in all).
- The stars in 0.05 ms: not met in either, 0.09 to 0.13; skipping covered pixels saves 0.005 to 0.014.
- A small Moon in 0.05 ms: 0.046 to 0.048 in both, with the pass over the whole frame. Skipping saves up to 0.021 where
  the terrain covers most of the frame and costs 0.013 where it covers nothing; the bounding box of co-012 is the fix
  in either setting.

**What a depth input would save.** The per-pixel entry points of the sky, stars compose, Moon and the clouds' passes
(nine pipelines) were patched in the harness to return at once where a mask of the faked depth, widened by 4 pixels,
says the scene covers the pixel. At 2560x1440 at 45°:

| view (sky) | sky pass | clouds, day | stars | Moon pass |
|---|---|---|---|---|
| horizon (42 %) | 0.571 to 0.254 (sunset), 0.497 to 0.360 (Moon) | 1.005 to 0.829 | 0.106 to 0.101 | 0.048 to 0.037 |
| down (18 %) | 0.428 to 0.181 (Moon), 0.103 to 0.050 (day) | 0.706 to 0.605 | 0.091 to 0.079 | 0.047 to 0.026 |
| valley (39 %) | 0.625 to 0.338 (Moon), 0.236 to 0.075 (night) | 1.000 to 0.722 | 0.105 to 0.096 | 0.048 to 0.035 |
| up (100 %) | 0.464 to 0.478 (Moon), 0.353 to 0.379 (day) | 0.651 to 0.686 | 0.127 to 0.137 | 0.047 to 0.060 |

Over all twelve rasterized cases the library frame falls by 11 % by day (1.152 to 1.030), 13 % at sunset and by night,
18 % with the Moon (0.651 to 0.537). Two caveats: the check itself costs 3 to 28 % where nothing is covered (the "up"
row), as a depth read would, so a dispatch over the tiles that hold sky (or the Moon's box) beats an early return; and
the clouds' saving is a lower bound, since their rays in front of the terrain were dropped rather than ended at its
depth. The sky pass also spends 0.10 to 0.13 ms more in the valley view by night than in any other view, all of it in
pixels the terrain covers (0.236 to 0.075 skipped); its cause is not known, worth a look with co-033.

**When the Sun or the camera moves**, at 2560x1440 in the horizon view at 60° (the site's hero alike within 5 %):

| per frame | day | Moon |
|---|---|---|
| Sun moved: sky-view table, meter, aerial volume (and the Moon's table) | 0.192 | 0.210 |
| Sun moved: the sky cube 128 a face and rundbild's irradiance and SH | 0.051 | 0.050 |
| camera moved: the aerial volume | 0.088 | 0.118 |

A Sun that moves past a tolerance once a second at 60 fps costs 0.004 ms a frame amortized. The camera is another
matter: a rasterized application moves it nearly every frame, and dunstkreis rebuilds the aerial volume on every move,
0.09 to 0.12 ms, which the still frame of the comparison leaves out.

**Memory**, live bytes on the GPU after the run at each size (the passes keep their size's buffers):

| | 1920x1080 | 2560x1440 | 3840x2160 |
|---|---|---|---|
| dunstkreis tables | 0.2 MB | 0.2 MB | 0.2 MB |
| dunstkreis sky pass with the aerial volume | 1.1 MB | 1.1 MB | 1.1 MB |
| sternenheer stars pass (tiles, spread grid) | 18.4 MB | 31.1 MB | 66.6 MB |
| sternenheer Milky Way 2K with mips | 11.2 MB | 11.2 MB | 11.2 MB |
| nachtgestirn Moon pass, maps 512 | 2.1 MB | 2.1 MB | 2.1 MB |
| gewoelk layered, "medium" | 49.4 MB | 68.7 MB | 124.0 MB |
| gewoelk voxel, "medium" | 119.5 MB | 134.3 MB | 134.3 MB |
| rundbild cube 128 and irradiance | 1.1 MB | 1.1 MB | 1.1 MB |
| helldunkel meter and display | 0.05 MB | 0.05 MB | 0.05 MB |
| one rgba16float layer of the frame's size | 16.6 MB | 29.5 MB | 66.4 MB |

Today's frame holds seven such layers (sky, stars, Moon, merged, aerial, clouds, scene), 206 MB at 2560x1440 besides
the engine's color and depth (44 MB); the one composing pass of FRAME.md would need two or three.

**Is a separate rasterized benchmark worth keeping?** Yes. The two settings move the same passes in opposite
directions (the sky pass up with the focal length, the clouds and the stars down with the sky in view), it is the only
place that measures the aerial apply pass, the composition with depth and the aerial volume's rebuild on camera moves,
and it is the test bed co-016 to co-022 need: the scene is deterministic and plain, its depth and color come from one
compute pass, and `--images` shows every case measured. It runs in 2.5 minutes for all 359 cases without a browser or
the dev server. A few rows belong on the site and in the READMEs, all at 2560x1440 in the horizon view at 60°:

- dunstkreis: the sky pass with neither body in view (0.10) and with the Sun or the Moon in view at 45° (0.50 to 0.57),
  the aerial apply pass (0.06) and the aerial volume's rebuild per camera move (0.09).
- gewoelk: the layered clouds at "medium" in the horizon view (0.99) beside the site's hero (1.08) and the view up
  (0.81).
- sternenheer and nachtgestirn: one row each, the same in both settings (0.11 and 0.047), so the README can say so.
- helldunkel: the meter at 256 and the display pass (0.011 and 0.036). rundbild: the cube and irradiance per Sun move
  (0.05).

## What the libraries are missing for this setting

1. **A depth input in the sky, stars, Moon and cloud passes**, and the clouds' rays ended at the scene's distance: today
   only the aerial apply pass reads depth, and the clouds draw over the terrain. Measured above: 11 to 18 % of the
   library frame, up to 0.29 ms of the sky pass and 0.28 of the clouds at 2560x1440.
2. **Skipping by dispatch, not by an early return**: a list of 8x8 tiles that hold sky (or the Moon's box, co-012), so
   a view that is all sky pays nothing for the check, which costs 3 to 28 % per pass as an early return.
3. **The aureole from a table** (the fast tier's line in FRAME.md section 3): its 20° march around the Sun and the Moon
   is the largest cost that grows in this setting, 0.4 ms at 2560x1440 and 1.2 ms at 3840x2160 at 45°.
4. **The aerial volume past a tolerance of the camera's turn**, or laid over directions rather than the screen, since a
   rasterized camera moves nearly every frame (0.09 to 0.12 ms each time).
5. **The camera struct**: the harness hands the matrix and the bend to five passes, the eye's height to four in three
   forms (`observerHeightM`, the air table traced per height on the CPU for the stars and the Moon, `horizonZ`), and
   the aerial pass' `clearDepth` and `metersPerUnit` at creation.
6. **Lights for the scene on the GPU**: lighting the terrain and the clouds took `sunIlluminance()` and `skyIrradiance()`
   readbacks, and the clouds take five light values as CPU numbers (R8).
7. **One exposure and one alpha convention**: `ev100` set on four passes and a disc ceiling on the sky; alpha 0 for the
   stars without a background, coverage for the Moon, transmittance for the clouds, so the composing step has to know
   each package (R3, R4).
8. **The composing pass itself** (co-011): the harness' two steps cost 0.13 to 0.22 ms at 2560x1440 and 0.30 to 0.53 at
   3840x2160 and hold seven full-size layers; the aerial apply pass, which copies every sky pixel too, belongs in it.
9. **An unexplained 0.10 to 0.13 ms of the sky pass by night** in the pixels below the horizon with the eye 120 m up (the valley
   view), for dunstkreis with co-033.

## The harness

`site/scripts/bench-raster.mjs` (`pnpm bench:raster` in `site/`) and its modules in `site/scripts/raster/`: `gpu.mjs`
(Dawn, the loaders' shims for node, the timer, a device that counts each pass' memory), `camera.mjs` (views, matrices,
solid angles), `scene.comp.wgsl`, `mask.comp.wgsl` and `depth.frag.wgsl` (the faked scene; the one render pass writes
depth, which only a render pass can), `frame.mjs` and `frame.comp.wgsl` (the frame and its two composing steps),
`skip.mjs` (the patched entry points for the skip variant). It sits beside `bench-hero.mjs` because it needs all six
packages, which the site depends on; it runs under Dawn in node, as the packages' GPU tests do, so it needs neither the
dev server nor a browser. It imports the packages' `dist`: run `pnpm build` after a change.

```
pnpm bench:raster [--sizes 1920x1080,2560x1440,3840x2160] [--rounds 3] [--frames 24] [--warmup 8]
                  [--only text,text] [--images dir] [--write]
```

Every GPU command under the lock: `flock <scratchpad>/gpu.lock pnpm bench:raster ...`. `--only` with `--write` replaces
the rows of the same name in `bench.json`; `bench.json` keeps every run's sizes, rounds and the GPU's load in `runs`.
No existing source was changed besides the `bench:raster` line in `site/package.json`, and no hook was needed.
