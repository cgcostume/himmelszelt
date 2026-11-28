# The hero, whole: per-stage GPU times at 2560x1440 (co-001)

Measured 2026-11-28 by `pnpm bench:hero --write` (`site/scripts/bench-hero.mjs`), results in
`site/src/components/hero/bench.json`. Chromium 153 headless, Vulkan on the RDNA 3 GPU, timestamp quantization off,
the canvas at exactly 2560x1440 device pixels (a CSS pixel to a pixel), the figure playing at its clock's speed. Every
case 3 rounds, interleaved (every other round backwards), 150 frames of warm-up and 120 timed frames each round, so 360
frames a case. Times are medians over those frames, with the 10th and 90th percentiles; all in ms.

GPU load: 5 to 12 % before the run (the three idle desktop browsers, about 6 % at rest, which trips the runner's 5 %
warning), no other headless Chromium; after the run 43 % for the first sample (the bench's own teardown), then 5 to 8 %.

## How it is measured

- Marks: an empty compute pass carrying one timestamp, written between the stages (`lab.timer.mark`). A stage lasts from
  its mark to the next; the whole frame is the first mark to the last. One query set, one resolve per frame, up to
  three frames in flight. Inside a stage, passes that take `timestampWrites` are timed as well (rows "pass ...").
- The marks cost nothing measurable: the day case with all eleven marks and the timed passes, 9.82 [9.77, 9.87], against
  the same frame with the first and last mark alone, 10.04 [9.74, 10.14].
- The stages, in the encoder's order: **air tables** (dunstkreis' sky-view and Moon tables, its own meter and the aerial
  volume, recorded into the frame's encoder while timed), **sky** (the sky pass and the ground grid), **stars** (binning,
  lines, spread, then the compose pass with the Milky Way), **moon** (nachtgestirn's pass, which also composes the whole
  exposed frame), **aircraft**, **clouds update** (sunlight table, high sheet, deep layer, and the voxels' rebuild or the
  layers' bakes), **clouds march**, **finish** (the site's tone or compose pass), **meter** (helldunkel's histogram, in
  an encoder of its own), then the timer's own submission with the "end" mark.
- CPU: `performance.now()` around the whole `draw`, around `renderer.draw` (without the `over` callback) and around
  `over` (aircraft and clouds). Chromium rounds `performance.now()` to 0.1 ms on a page that is not cross-origin
  isolated, so the CPU numbers are good to 0.1 ms only.

## The cases

| case | what |
|---|---|
| day | (a) and (d) voxel: a morning, Sun at 35°, "front ahead", the voxel model at its default dials, default view (fov 85°) |
| night | (b) a clear night, Moon high and more than half lit, the view on the Moon at fov 30°, weather "clear", voxels |
| sparse | (c) the same night, fov 85° (a Moon of some 9 pixels), no clouds: the renderer without `over`, its Moon pass tone maps |
| layered | (d) the layered model at its default dials, by day |
| layeredLowest | (e) layered at its lowest dials (1/3 frame, 64 steps, maps 256, sheet 512, march 60 km, clear at 40 km, no change), "cirrus": one low layer and the high sheet |

## Stages, GPU, ms (median [p10, p90])

| stage | day | night | sparse | layered | layeredLowest |
|---|---|---|---|---|---|
| air tables | 0.278 | 0.272 | 0.272 | 0.278 | 0.278 |
| sky | 0.634 | **2.107** | 0.452 | 0.634 | 0.634 |
| stars | 0.485 | 0.482 | 0.522 | 0.490 | 0.488 |
| pass stars compose | 0.257 | 0.252 | 0.287 | 0.257 | 0.256 |
| moon | 0.182 | 0.183 | 0.251 | 0.182 | 0.182 |
| pass moon disc | 0.172 | 0.174 | 0.231 | 0.173 | 0.173 |
| aircraft | 0.003 | 0.003 | | 0.003 | 0.003 |
| clouds update | **4.114** | **3.741** | | 0.132 | 0.132 |
| clouds march | 3.229 | 0.593 | | 1.847 | 1.049 |
| pass march | 2.626 | 0.414 | | 1.285 | 0.562 |
| pass high (sheet read) | | | | 0.423 | 0.355 |
| pass layers compose | | | | 0.104 | 0.103 |
| finish | 0.131 | 0.127 | | 0.184 | 0.188 |
| meter | 0.772 | 0.680 | 0.665 | 0.767 | 0.768 |
| **frame, GPU** | **9.82** [9.77, 9.87] | **8.19** [8.15, 8.23] | **2.14** [2.10, 2.20] | **4.52** [4.46, 4.57] | **3.72** [3.67, 3.77] |
| **frame, CPU** (draw) | 1.7 [1.6, 2.0] | 1.8 [1.7, 2.1] | 1.8 [1.6, 2.1] | 1.8 [1.6, 2.1] | 1.8 [1.6, 2.1] |
| CPU renderer / over | 1.1 / 0.1 | 1.1 / 0.1 | 1.1 / 0 | 1.1 / 0.1 | 1.1 / 0.1 |

The layered model's bakes run on their schedule, not every frame: where they ran, the layers' maps took 0.37 (default)
and 0.08 (lowest), the sheet's map 0.73 and 0.79. A second run of day and night with a timestamp on the voxels'
rebuild (`--only day,night`, not written) puts it at 4.15 by day and 3.80 by night: nearly all of "clouds update".

## Shares by library, GPU

| library | day | night | sparse | layered | layeredLowest |
|---|---|---|---|---|---|
| gewoelk (update, march) | 75 % | 53 % | | 44 % | 32 % |
| dunstkreis (air tables, sky) | 9 % | 29 % | 34 % | 20 % | 25 % |
| helldunkel (meter) | 8 % | 8 % | 31 % | 17 % | 21 % |
| sternenheer (stars) | 5 % | 6 % | 24 % | 11 % | 13 % |
| nachtgestirn (moon) | 2 % | 2 % | 12 % | 4 % | 5 % |
| site (aircraft, finish) | 1 % | 2 % | | 4 % | 5 % |

## The three largest costs

1. **The voxels are rebuilt every frame while the figure plays**: 4.1 ms by day, 3.8 by night, at the default dials,
   with "change" at 2 s, which is meant to keep the voxels' shape. One pass inside gewoelk's `update` (volume, flood,
   light, ambient, deck), so which key changes every frame (the light's, by the moving Sun, is the likely one) needs a
   look inside the package.
2. **The voxel march**: 2.6 ms of its 3.2 ms stage by day, under the front. By night under a clear sky 0.4.
3. **helldunkel's meter**: some 0.7 ms in every case, and a third of the sparse sky. See the caveat below: part of it
   may be the gap before the timer's own submission.

Also notable: at night the **sky pass** costs 2.1 ms at fov 30° against 0.45 at fov 85° on the same night, and 0.63 by
day. Unexplained; worth a look in dunstkreis (the Moon's light per pixel near the disc?).

## Against the targets

- The sparse sky: **2.14 ms**, against under 1 ms. Meter 0.67, stars 0.52, sky 0.45, air tables 0.27, Moon 0.25.
- A small Moon: **0.25 ms** (its pass 0.23), against 0.05. The pass covers the whole target and composes the frame
  (co-012).
- The stars: **0.52 ms** (binning and spread 0.24, compose 0.29), against 0.05.
- The air tables cost 0.27 ms every frame while playing: the Sun moves, so the sky-view table is rebuilt each frame.

## What could not be separated

- **The Milky Way**: it is summed in the stars' compose pass. With `milkyWay: false` the sparse frame is unchanged
  (2.16 against 2.14, compose 0.289 against 0.287): the switch only scales its light, the pass still reads the map.
- **Exposure**: applied inside the Moon pass (the exposed frame) and the finish; no pass of its own.
- **Presentation**: in Chromium the canvas takes rgba16float, `lab.present()` is a no-op and the compositor's work is
  outside the queue. Where the canvas is rgba8unorm (Firefox) the copy pass gets a "present" mark.
- **Inside "air tables"** and **inside the voxels' rebuild**: one compute pass each in the packages, several pipelines.
- **Gaps between submissions** count to the stage before them: "moon" or "finish" runs to the meter's encoder, "meter"
  to the timer's encoder. They should be microseconds, but the meter's 0.7 ms deserves a check with its own
  `timestampWrites` (helldunkel's `encode` takes none today).

## Changes in the site

- `site/src/components/gewoelk/lab/lab.ts`: the timer has `mark`, `finish`, `last` and `endsOnly`, three readback
  buffers in flight instead of one frame at a time; `present` takes a mark for its copy pass.
- `site/src/components/sternenheer/renderer.ts`: an optional `timer` in `StarsFrame`; when given, it marks the stages,
  times the stars' compose and the Moon's pass, and records the sky's tables into the frame's encoder.
- `site/src/components/hero/hero.ts`: the marks in `over`, CPU times, the status line "frame x ms on the GPU, y ms on
  the CPU", the stages and the CPU split as its title; `benchhook.ts`, the bench's hook under `import.meta.env.DEV`.
- `site/scripts/bench-hero.mjs`, `pnpm bench:hero`.

The dev server served a 504 for its optimized zdog at the time (the deps folder on disk had been rewritten by another
process at 20:55, the server's memory still pointed at the old file). The bench answers that one request from zdog's
own browser build; a restart of `pnpm dev` would cure it for every page.
