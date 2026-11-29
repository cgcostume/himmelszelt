# The aureole from a table: a prototype, pictures and numbers (2026-11-29)

Study for freeze plan decision D1 (`2026-11-29-dunstkreis-freeze-plan.md`), co-039 and dk-035: can the Sun's aureole
come from a table instead of the march the sky pass runs for every pixel within 20° of the Sun? The decision is to be
taken by eye, so the pictures come first. No file under `packages/`, `site/` or `reisszeug/` was changed; nothing was
committed or staged.

**Marks.** (M) measured here; (C) computed from the code or from other numbers; (R) recalled from a report or the
code's comments, not rerun.

**Setup.** A fork of dunstkreis with its own build in the scratchpad (`aureole/packages/dunstkreis`, its diff in
`fork.diff`), Dawn/Vulkan in Node (`webgpu` 0.6.1) on the RX 7900, timestamp quantization off. Every GPU command under
the shared lock. Pictures at 1280x720, timings at 2560x1440 and 3840x2160. Display renders as the sky figures show the
sky: the neutral tone curve, metered with the site's photo ramp, the lens' veil, no dither; white balance left at
none (the site's `skyWhite` was not reproduced). Linear renders without disc and veil, beside a pass with
`aureole: false`, so that the aureole's own light is the difference. The Sun in the west (azimuth 250°), setting.
"Hazy day": 20 times the default aerosols, an optical depth of 0.08 at their 1.2 km scale height (C); the default's is
0.004 (C), a very clear day.

## 1. What the march integrates, and the design

`dkAureoleOf` (`sky.comp.wgsl`) is `column(view, sun) * HG(view . apparentSun, g 0.98) * share * fade`, where the
column is `dkRaymarchAerosol` (`raymarch.wgsl`): 24 steps along the same bent path as the sky, the integral of
aerosol scattering times the air's transmittance in front times the transmittance to the Sun, at the four
wavelengths (R, code). The phase function, the only sharp part (half its peak about 1.2° out at g 0.98, C), is not in
the column. The column depends on the view's zenith angle (with a jump at the horizon, where the ray meets the
ground), on its azimuth from the Sun only through the Sun's light along the path (smooth), on the Sun's altitude, the
observer's height and the model; nothing from space (`dkInSpace`). These are exactly the sky-view table's
coordinates.

Designs weighed:

- **Fold the whole aureole into the sky-view table at a finer resolution near the Sun.** Rejected: the lobe is about a
  degree wide, the table's columns are about 0.9° apart at the Sun and its rows near a high Sun are coarser (C); it
  would take some ten times the texels near the Sun, and the lobe would still be filtered.
- **A 2D table in the Sun's frame** (angle from the Sun, position angle), the whole aureole with its phase. Rejected:
  at sunset the horizon runs through it, and the column jumps there; filtered across the horizon the glow would smear
  onto the ground or stop short of it. It also needs its own resolution for the lobe, which the column does not.
- **Chosen: the column alone, a table in the sky-view layout, the phase function per pixel.** The lookup reuses the
  sky view's mapping (`dkSkyViewUvToward`), with its horizon split, so sky and ground never blend; the lobe stays exact
  per pixel and centred where the Sun shows. Stored times `solarIlluminance` and `skyViewScale` in rgba16float, as the
  sky view is. Built by its own dispatch running the existing 24-step `dkRaymarchAerosol` per texel, rebuilt with the
  sky view (whenever the Sun, the observer's height or the model changes; today that key is exact, so there is never a
  stale table). Its pass is new: `aureoletable.comp.wgsl`, option `aureoleTable: { width, height }`, binding 9 and the
  override `DK_AUREOLE_TABLE` in the sky shader.
- **Size: 32x512.** Columns hardly matter, rows do (M, on groups A and C): 32x256 and 128x256 give the same errors,
  so do 64x512 and 128x512, and 512 rows cut the worst errors at the horizon and below it by three to ten times
  against 256. 32x64 and 64x128 are visibly off (up to 13 and 5 display steps, M). 32x512 is 128 KiB (C).
- **Tried and dropped:** a row layout whose outermost rows sit on the horizon itself instead of half a texel off it.
  Worse (M): the march's column is ill-conditioned for rays within a few hundred-thousandths of a radian of the bent
  horizon, so a sample there does not represent its neighbours.

## 2. The pictures

Contact sheets, one per group; each row a case, columns: today's march, the table, the display difference in 8-bit
steps times 32 (one step is dark gray, eight are white), and the linear difference as a share of the pixel's light
(1 % white). The labels carry each case's numbers.

- `/home/daniel/.claude/projects/-mnt-data-Development-himmel/keep/aureole/sheet-A.png`: Sun at 60°, 20°, 5°, 0°, -2°, fields 90°, 45°, 10°
  centred on the Sun (default haze, ground, disc).
- `/home/daniel/.claude/projects/-mnt-data-Development-himmel/keep/aureole/sheet-B.png`: the Sun at the frame's right edge, 60° field.
- `/home/daniel/.claude/projects/-mnt-data-Development-himmel/keep/aureole/sheet-C.png`: the hazy day, fields 45° and 10°.
- `/home/daniel/.claude/projects/-mnt-data-Development-himmel/keep/aureole/sheet-D.png`: observer at 10 km and 408 km.
- `/home/daniel/.claude/projects/-mnt-data-Development-himmel/keep/aureole/sheet-E.png`: without the Sun's disc.
- `/home/daniel/.claude/projects/-mnt-data-Development-himmel/keep/aureole/sheet-F.png`: a sunset, fixed camera, the Sun from 4° to -2° in
  half degrees (13 frames).

The single frames (61 cases, four PNGs each, `<case>-march.png`, `-table.png`, `-diff-steps-x32.png`,
`-diff-linear-1pc-white.png`) are in `/home/daniel/.claude/projects/-mnt-data-Development-himmel/keep/aureole/frames/`. Scripts, the
fork's source and diff are in `aureole-prototype.tar.gz` beside them, the raw numbers in `results-<size>.json` and
`timing.json`, the full per-case table in `table-32x512.md`.

## 3. The numbers

### Error, table 32x512 against the march (M)

Display steps: the largest difference in any channel of the 8-bit codes, anywhere in the frame. Mean: the summed
difference of the aureole's luminance over the frame, weighted by solid angle, as a share of the aureole's light.
"Max % of aureole": the largest per-pixel difference where the aureole is at least 1 % of its peak in the frame.
"Max % of pixel": the largest per-pixel difference as a share of the pixel's whole light. Kept: the aureole's light
in the frame by the table over the march's.

| group (cases) | max steps | mean % of aureole, worst case | max % of pixel | energy kept |
|---|---|---|---|---|
| A, altitudes x fields (15) | 1 | 0.33 | 0.87 | 0.9977 to 1.0000 |
| B, Sun at the edge (5) | 1 | 0.71 | 0.31 | 0.9970 to 0.9996 |
| C, hazy day (10) | 4 | 0.61 | 6.4 | 0.9946 to 1.0000 |
| D, 10 km and 408 km (8) | 1 | 0.17 | 0.10 | 1.0000 |
| E, no disc (10) | 1 | 0.33 | 0.87 | 0.9977 to 1.0000 |
| F, sunset sequence (13) | 1 | 0.46 | 0.46 | 0.9969 to 1.0000 |

59 of 61 cases differ by at most one display step anywhere (M). The two that do not are the hazy day with the Sun on
the horizon (0°), at 45° and at 10°: 4 steps, on one pixel row only, the row the horizon crosses (77 and 356 pixels
of 2 steps or more, M). A profile through the Sun there (fov 2°, M) shows the table within 0.2 to 0.5 % of the march
everywhere above and below, and 14 % high on the last row above the horizon and 10 % low on the first row below. The
largest "% of aureole" values (up to 25 %, A at -2°) sit where the aureole is a sliver of a dark pixel near the
horizon; as a share of the pixel they are under 0.9 % (M). At 408 km both give no aureole (zero difference, M). The
sunset sequence shows no step from frame to frame beyond one display step: the table is rebuilt with every move of
the Sun, as the sky view is (C, code), so there is nothing stale to jump.

Other sizes, worst over groups A and C (M):

| size | max steps | mean % of aureole | max % of pixel |
|---|---|---|---|
| 32x64 | 13 | 11.9 | 24.6 |
| 64x128 | 5 | 3.1 | 10.7 |
| 32x256 | 6 | 1.0 | 9.3 |
| 128x256 | 6 | 0.9 | 9.3 |
| 32x512 | 4 | 0.7 | 6.4 |
| 64x512 | 4 | 0.6 | 6.4 |
| 128x512 | 4 | 0.6 | 6.4 |

### Time (M)

Medians of 21 interleaved rounds (each round every variant in turn, every other round backwards), each the median of
24 frames back to back. GPU load 2 % before the run, 83 to 85 % during it, all of it the bench's own. Camera centred
on the Sun, display output with disc, veil and metering. Differences under 15 % are noise.

| target | Sun | field | march | table 32x512 | table 128x256 | no aureole |
|---|---|---|---|---|---|---|
| 2560x1440 | 1° | 90° | 0.31 | 0.18 | 0.21 | 0.20 |
| 2560x1440 | 1° | 60° | 0.45 | 0.17 | 0.21 | 0.19 |
| 2560x1440 | 1° | 45° | 0.63 | 0.18 | 0.20 | 0.18 |
| 2560x1440 | 1° | 10° | 1.56 | 0.23 | 0.24 | 0.20 |
| 2560x1440 | 35° | 90° | 0.18 | 0.16 | 0.17 | 0.17 |
| 2560x1440 | 35° | 60° | 0.33 | 0.15 | 0.17 | 0.16 |
| 2560x1440 | 35° | 45° | 0.57 | 0.16 | 0.17 | 0.15 |
| 2560x1440 | 35° | 10° | 1.50 | 0.21 | 0.23 | 0.19 |
| 3840x2160 | 1° | 90° | 0.38 | 0.30 | 0.32 | 0.32 |
| 3840x2160 | 1° | 60° | 0.75 | 0.29 | 0.30 | 0.29 |
| 3840x2160 | 1° | 45° | 1.24 | 0.29 | 0.30 | 0.27 |
| 3840x2160 | 1° | 10° | 3.27 | 0.36 | 0.37 | 0.31 |
| 3840x2160 | 35° | 90° | 0.38 | 0.25 | 0.26 | 0.26 |
| 3840x2160 | 35° | 60° | 0.72 | 0.25 | 0.25 | 0.25 |
| 3840x2160 | 35° | 45° | 1.25 | 0.25 | 0.25 | 0.24 |
| 3840x2160 | 35° | 10° | 3.30 | 0.35 | 0.34 | 0.29 |

With the table the sky pass costs what it costs without the aureole, within noise, at every field; the march costs
up to 7 times that at a 10° field (M). Its cost follows the cone's pixels, so a telephoto view is its worst case: 1.5
ms at 2560x1440 and 3.3 ms at 4K (M). The march at 45° and 2560x1440 matches the raster benchmark's 0.57 ms (R).
The "no aureole" times are higher than the benchmark's 0.06 to 0.10 ms because this camera looks at the Sun: disc,
veil and the horizon's supersampling are in every frame here (C, not separated).

Build, per rebuild of the sky view (Sun moved): the table 0.036 ms at 32x512, 0.049 ms at 128x256; the sky view with
the meter beside it 0.20 to 0.22 ms (M). Memory: 128 KiB at 32x512, 256 KiB at 128x256 (C, 8 bytes a texel). A second
table for the Moon would cost the same again (C; not built).

## 4. Verdict

**Indistinguishable:** every case but one kind, by the numbers and by the sheets: the Sun from 60° to -2°, every
field from 90° to 10°, the Sun at the frame's edge, the default and the hazy day, 10 km and 408 km, with and without
the disc, and through a sunset. At most one 8-bit step anywhere, under 0.9 % of any pixel's light, the aureole's light
kept within 0.5 % in the frame (M). In time the aureole becomes free: 0.18 instead of 0.63 ms at 45° and 2560x1440,
0.29 instead of 1.24 ms at 4K, 0.23 instead of 1.56 ms at a 10° field (M), for 0.036 ms whenever the Sun moves.

**Not indistinguishable:** with heavy haze and the Sun on the horizon, the one pixel row the horizon crosses below the
Sun is up to 4 steps off, 6 % of its light (M). The cause is the column's jump at the horizon: the march evaluates
each pixel's centre ray exactly, the table holds its outermost sky row half a texel above the horizon and the
filter cannot follow the jump. More rows did not remove it (64x512 and 128x512 the same, M). Whether 4 steps on one
row of a sunset in haze shows is for the eye: look at sheet C, rows "Sun 0°".

**What an "ultra" march would still be for:** that horizon row; a solar eclipse, which the table does not model
(the prototype marches no eclipse shadow in the table; the sky view's mirrored eclipse would have to be copied, or
the pass falls back to the march while the Moon stands before the Sun); and a reference for tests. Not for quality
in any ordinary view: there it buys nothing visible. Being critical of the plan: with numbers like these an "ultra"
level is optional, and the simplest honest API is the table always, the march kept as the reference
(`dkRaymarchAerosol` stays exported in `wgsl.raymarch` anyway) and as the eclipse fallback.

**What it takes to put it in the package:**

- Files: a new `wgsl/aureoletable.comp.wgsl` (or an entry point in `skyview.comp.wgsl`), `wgsl/internal.ts`;
  `wgsl/sky.comp.wgsl` (binding 9, the lookup in `dkAureoleOf`, the override); `sky.ts` (the texture, the pipeline,
  its bind group, the dispatch in `update` when the sky view is rebuilt, in the same compute pass, and a second table
  with the Moon's when `moonlight` is on); `quality.ts` (the size and the option, if a quality level keeps the march);
  the README's Sun section and cost numbers, the chapter's aureole passage and its cost paragraph ("two thirds of it
  is the aureole"), `requirements.ts` if it counts texture memory; a GPU test of table against march.
- Options: none needed by default. If D9's quality levels keep the march, one switch (`aureole: { ..., exact: true }`
  or the level), not a new top-level name.
- Risks: the eclipse (above); the cube-map pass reads the same lookup and was not tested; the Moon's table not built;
  half floats in deep twilight (the table is scaled by `skyViewScale` like the sky view; tested only to -2°); the
  extra binding (six sampled textures in the sky pass, well under the limit of 16, C); the sky view's rebuild key
  must stay the table's key, and if a rebuild tolerance comes (D1's note), both follow it together.
- Not chosen and why: folding the column into the sky view's own march would be nearly free to build (same path,
  same integrand), but the sky view has 256 rows, and 256 rows were measurably worse near the horizon (above).

## What is unverified

- One GPU, one driver (RX 7900, Dawn/Vulkan in Node); no browser, no integrated GPU.
- White balance as the site applies it was left out; tone curve, metering and veil were as the site's.
- The hazy day is my choice of 20 times the aerosols, not a preset of the site.
- The Moon's aureole stays marched in the prototype; the cube map's aureole from the table and the eclipse were not
  tested.
- Pictures at 1280x720; the step counts at 2560x1440 or 4K may differ slightly (the horizon row stays one row).
- The "no aureole" pass cost here includes disc, veil and supersampling near the Sun; how they split was not measured.
