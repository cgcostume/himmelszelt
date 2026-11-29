# gewoelk freeze, pass 1: the measure (2026-11-29)

Pass 1 of `2026-11-29-gewoelk-freeze-plan.md`. Nothing in `packages/gewoelk/src` changed; what was added are tests and
two scripts. Everything GPU ran under the lock on the RX 7900 XT (RADV, Mesa 26.2.6) under Dawn; the GPU's load before
the timed run read 0 to 3 %.

## What was added

| File | What |
|---|---|
| `packages/gewoelk/tests/surface.ts`, `surface.spec.ts` | the export list of `.` and `./wgsl` as `dist` builds it, values and types one name to a line, and both declaration files kept verbatim in `tests/surface/index.d.ts.txt`, `wgsl.d.ts.txt` (`.txt`, because Biome reformats a `.d.ts` under `tests/`). `GEWOELK_SURFACE=update pnpm test` rewrites them; later passes show their diff there |
| `tests/reference.ts` | the views, the renderer (both models from `dist`, over dunstkreis' sky), the files, the comparison |
| `tests/reference.spec.ts` | makes the references (`pnpm reference [--force]`), and with `GEWOELK_GPU=1` one test per picture: bit for bit equal half floats, otherwise the 8-bit difference with `.now.png` and `.diff.png` beside the reference |
| `tests/bench.ts`, `tests/baseline.spec.ts` | GPU time by timestamps around every compute pass a frame records, memory as reported and as counted at the device; `pnpm baseline [--sheets dir]` writes `tests/reference/baseline.json` and D1's pictures and sheets |
| `tests/png.ts` | an 8-bit PNG writer and reader, since the package has no `sharp`; the sheets are laid out by Playwright's Chromium |
| `tests/reference.mjs` | the runner of both scripts |
| `package.json` | scripts `reference`, `baseline` |
| `.gitignore` (new, the package's) | `tests/reference/*` but `manifest.json` |

## The surface, as counted

`.`: 96 names, 49 values and 47 types, as the plan has it. `./wgsl`: **7 values, not 9**: `aerial`, `airLookup`,
`camera`, `corona`, `noise`, `phase`, `rainbow`, and no types. The target of section 2 (5 names) means two leave and none
joins: `camera`, `aerial`, `airLookup` go, `hz` comes. Declarations: `dist/index.d.ts` 1,551 lines; `dist/wgsl.d.ts`
inlines dunstkreis' `dist/wgsl.d.ts`, so the kept text changes with dunstkreis too (pass 2 removes that).

## The reference set

32 pictures at 1200x675, 20 MB on disk (the PNGs, and the half floats of the two linear ones). Each is drawn by a pass
made for it, updated once and encoded once. The manifest keeps the commit, whether `src` was clean, the SHA-256 of
gewoelk's, dunstkreis' and helldunkel's `dist/index.js`, and per picture the SHA-256 of the output's half floats and of
the 8-bit pixels.

- D1's 24: fair, scattered, towering, overcast x layered, voxel x noon (Sun 35° at azimuth 180), Sun 3° (azimuth 235),
  full Moon (0.25 lux at azimuth 160, altitude 30, the Sun 30° down); display output.
- 8 more: scattered at noon in linear output in both models; showers, frontAhead, cirrus (layered), frontAhead (voxel)
  at noon; altocumulus at Sun 3°; fair with six contrails.

How they are drawn, the same for both models: the hero's start view (azimuth 205°, pitch 20°, fov 85°, 20 m up), its
wind (from 250° at 12 m/s, shear 0.3), static clouds (evolution 0) at `timeS` 3600, quality "medium" as `cloudQuality`
gives it, keyframes off. The sky is dunstkreis' pass in cd/m² (`moonlight` on, the disc held at twice white); the cloud
pass composes over it with its own display output, "neutral", headroom 1, at a fixed EV100 per moment (14.5, 13, -5:
dunstkreis' meter at noon and Sun 3° rounded, the Moon's from the raster bench's moon case plus a stop). The light is
the sky pass' reading at the observer (`sunIlluminance`, `skyIrradiance`; ground a fifth of the light on it; horizon
sky/π); by the Moon the same reading with the Sun where the Moon stands, times 0.25/128,000, the corona off, as the hero
does. Neither model gets the Sun's light aloft (no `atmosphere`, no `sunlightAt`): the hero gives the layered one a
stand-in of the site's, which a package test cannot import. The voxel model gets the high sheet and the deep layer, the
deep layer only for a front, no middle place: as the hero makes it. No stars, no Moon disc, no night vision, no
meter's cloud darkening: the hero's frame has them, these pictures do not.

**Deterministic.** Drawn twice in one process every picture came out the same to the bit; `test:gpu` run twice in a row
passed all 32 both times, in parallel workers. But the picture **depends on how often the pass was updated**: the
frame counter in the uniform moves the march's jitter, so a pass updated three times with the same params gives three
different pictures (checked on scattered at noon in both models). The references are therefore always drawn by a fresh
pass with one update; a later pass that compares otherwise has to keep that.

## Baselines

The clouds' GPU frame at 2560x1440, from the first pass' start to the last pass' end, update and encode of a frame in
which nothing is rebuilt; median of 41 after 10 warm-up frames, p10 to p90 within about 0.3 ms. "build" is the update
that set the weather, timed in its own frame. MiB: what `memoryBytes` reports / what the device holds for the pass after
the first frame (textures and buffers it created, the march targets included).

### D1, quality "medium"

| Weather | Model | noon ms | Sun 3° ms | full Moon ms | build ms | MiB reported / held |
|---|---|---|---|---|---|---|
| fair | layered | 1.13 | 1.18 | 1.14 | 3.7 | 61.5 / 61.5 |
| fair | voxel | 1.10 | 1.12 | 1.11 | 22 | 153.5 / 167.5 |
| scattered | layered | 1.18 | 1.23 | 1.20 | 3.1 | 65.5 / 65.5 |
| scattered | voxel | 1.45 | 1.43 | 1.44 | 21 to 25 | 157.5 / 171.5 |
| towering | layered | 3.27 | 3.17 | 3.27 | 3.5 | 61.5 / 61.5 |
| towering | voxel | 1.44 | 1.43 | 1.44 | 22 to 26 | 153.5 / 167.5 |
| overcast | layered | 1.00 | 1.00 | 1.00 | 2.4 | 65.5 / 65.5 |
| overcast | voxel | 1.66 | 1.66 | 1.67 | 22 to 25 | 157.5 / 171.5 |

### gw-087: every weather at every level, noon, ms

One pass per model and level, the weathers set in turn.

| layered | clear | fair | scattered | towering | overcast | mackerel | cirrus | altocumulus | showers | frontAhead | underFront | MiB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| low | 0.22 | 0.79 | 0.82 | 1.59 | 0.51 | 0.46 | 0.50 | 0.71 | 1.25 | 1.63 | 1.81 | 46 / 46 |
| medium | 0.22 | 1.19 | 1.14 | 3.29 | 0.86 | 0.69 | 0.70 | 1.54 | 2.92 | 3.46 | 3.71 | 66 / 66 |
| high | 0.22 | 3.06 | 2.90 | 11.08 | 2.36 | 1.80 | 1.80 | 5.59 | 11.09 | 12.82 | 13.45 | 154 / 154 |
| ultra | 0.22 | 3.55 | 3.59 | 11.84 | 2.64 | 2.15 | 2.18 | 6.47 | 12.12 | 13.57 | 14.52 | 226 / 226 |

| voxel | clear | fair | scattered | towering | overcast | mackerel | cirrus | altocumulus | showers | frontAhead | underFront | MiB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| low | 0.30 | 0.76 | 0.79 | 0.74 | 0.80 | 0.34 | 0.40 | 0.45 | 0.62 | 1.61 | 3.16 | 51 to 65 / 57 to 71 |
| medium | 0.36 | 1.13 | 1.39 | 1.36 | 1.59 | 0.37 | 0.45 | 0.42 | 1.05 | 2.18 | 3.85 | 158 to 172 / 172 to 186 |
| high | 0.57 | 2.01 | 2.98 | 3.51 | 4.96 | 0.66 | 0.80 | 0.72 | 2.42 | 3.21 | 5.13 | 186 to 200 / 242 to 256 |
| ultra | 0.70 | 3.34 | 5.78 | 6.53 | 8.96 | 0.80 | 1.02 | 0.89 | 4.79 | 4.33 | 6.18 | 439 to 453 / 495 to 509 |

A weather's build, voxel: 10 to 21 ms at medium, 10 to 27 at high, 40 to 60 at ultra, 1.4 to 3.9 at low; layered:
0.1 to 3 ms at medium, up to 18 at ultra.

### The extras, noon, medium

| Frame | layered ms | voxel ms |
|---|---|---|
| fair | 1.22 | 1.10 |
| fair + six contrails | 1.21 | 1.17 |
| cirrus | 0.90 | 0.58 |
| cirrus, corona off | 0.89 | 0.58 |
| scattered, linear output | 1.24 | 1.42 |
| voxel scattered: as made / no high sheet / no deep layer / neither | | 1.45 / 1.28 / 1.45 / 1.30, at 158 / 120 / 152 / 114 MiB |
| voxel frontAhead (with its deep front) | | 2.17, 172 MiB |

Contrails and the corona cost nothing measurable (under 15 %, noise). The high sheet costs the voxel pass 0.17 ms and
38 MiB; the deep layer, unused outside a front, 6 MiB and no time.

### `bench:raster`, `bench:hero`

Run without `--write`, GPU idle before (0 to 3 %, but 30 % in the first sample of the raster run).

`pnpm bench:raster --sizes 2560x1440` (Dawn, `dist`, "scattered", medium, the hero's light): the clouds' stage 1.00 ms
layered and 1.04 ms voxel by day under a horizon at 45 % of the frame (0.82 and 0.89 skipping covered pixels), 0.91
and 0.87 at 90 %; the whole frame 1.45 and 1.48 ms. At sunset layered 1.01. Within noise of each other, and of the
D1 table's scattered row.

`pnpm bench:hero` (Chromium on the owner's server at 4321, 3 rounds): day (voxel, its default weather frontAhead) frame
4.73 ms, clouds march 2.93 (the pass' march 2.49), voxels rebuilt 18.9 ms on the frames that rebuild (the median frame
rebuilds nothing); night (voxel, clear, the Moon locked) frame 3.75, march 0.39, but **voxels rebuilt 16.7 ms as the
median**: by the Moon the voxel pass rebuilds its light nearly every frame while the clock runs, the Moon moving past
the light's tolerance (to check: whether the hero's Moon as key light defeats `lightTolerance`). layered (day) frame
3.72, clouds march 1.84 (march 1.28, maps 0.38, high map 0.74, high 0.42, compose 0.10); layeredLowest 2.93. The
plan's 9.82 ms for the voxel hero is not reproduced: 4.73 now (gw-063's tolerance since).

## What the plan did not know

1. `./wgsl` has 7 names, not 9.
2. **The picture depends on the number of updates** (the frame counter's jitter), see above. Pass 4's "two encodes
   before one submit draw the same" holds, but "the same params give the same picture" does not; for a still picture
   and for `settle` this matters.
3. **The voxel pass' steady frame is cheaper than the plan assumed**: at medium 1.1 to 1.7 ms against layered 1.0 to
   3.3, and towering costs the layered model twice the voxel one (3.27 against 1.44: the deep towers' march). The
   plan's 4.52 against 9.82 ms are the hero's whole frames with a running clock; what makes the voxel model dear is the
   build, 10 to 27 ms per change of shape or Sun past the tolerance, and the memory, 2.4 to 2.6 times the layered at
   medium. For D1 that moves the argument from frame time to rebuild and memory.
4. **`memoryBytes` misses the voxel pass' march targets**: 14 MiB at medium and 56 at high, 2560x1440 (gw-071 knew it,
   now measured). The layered pass' count is exact.
5. **The layered pass' memory depends on history**: made fresh for fair it holds 61.5 MiB, after another weather 65.5,
   and it keeps it. A map is made on first use and never freed (F3's "made on use" without "released"). The voxel
   pass holds 14 MiB more for weathers with a front.
6. **The ground differs between the models** for the same weather, the shade the pass lays on the background: at noon
   scattered the layered ground is a light gray, the voxel one near black; in towering both are dark. Visible on every
   sheet; G12 should look at it with these pictures before freezing display output's ground shadow.
7. The voxel model's overcast has no middle deck and its towering no deep towers (the hero passes the deep layer for
   fronts only, the middle place does not exist in the voxel frame): D1's overcast and towering rows compare unequal
   skies. Section 2's item 1 and G2 are about exactly this.
8. At the default `boxFilter` off the layered march's dot raster shows on near clouds at "medium" (scattered, noon:
   the right-hand cloud). The hero's "smooth" switch turns it on; G4 makes it always on. The references keep today's
   default.
9. Fair with six contrails barely shows them in this view: the reference proves little about contrails.

## Not done

- G3's, G10's and G16's measurements (section 6 of the plan lists them for pass 1; the caller's brief did not). None
  needs API; they need a scene like this one with the Sun at -4° to -8° under a full Moon, sunset at cloud tops of 2 and
  10 km with and without the lift, and a difference picture of the sheet's softness in km.
- The tasks in `tasks/gewoelk.md` are not ticked (outside this pass' scope): gw-087 is measured above, gw-079 is
  `pnpm reference` plus `test:gpu`.
- 11 weathers x 2 models x 3 moments x 2 outputs (the plan's 132) were cut to 32 as asked.

## D1's pictures

`site/public/leitstand/Q-60/`: `sheet-noon.png`, `sheet-sun3.png`, `sheet-fullMoon.png` (2400 px wide, rows the
weathers, columns the models, each cell with its ms and MiB) and the 24 single pictures `<moment>-<weather>-<model>.png`.
