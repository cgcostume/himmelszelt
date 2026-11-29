# Twilight and haze: the pictures behind Q-69 and Q-70

Prototype for findings 1 and 2 of `2026-11-29-dunstkreis-sota.md`, 2026-11-29, in the work tree `proto/twilight` over
8c5eb14. The branch holds the fix of Part 1 as it would be written (`multiscattering.comp.wgsl`) and this report;
nothing else. Scripts and raw outputs: `S/twilight/` (`probe.mjs`, `mc.mjs`, `compare.mjs`, `lights.mjs`,
`capture.mjs`, `compose.mjs`, `airs.mjs`), which a reboot clears. Stops are log2 of the ratio to the reference.

## Part 1, the twilight (Q-69)

**What was built.** The direction sum of the multiple-scattering table as rings and azimuths, with a power that crowds
the rings towards the horizon (the cosine of the polar angle as `sign(u) |u|^p`, each ring weighted by `p |u|^(p-1)`,
the band it stands for, so the sum stays an unbiased quadrature), looped over the workgroup's 64 invocations, so any
count is possible without touching the workgroup sum. Variants: Hillaire's 8x8 (today), 16x16, 24x24, 32x32, 64x64,
the same 8x8 with rings at the horizon (p = 2 and 3), 8 azimuths by 16 rings at the horizon, 12x12 at the horizon, a
count raised only where the Sun is low (24x24 below a Sun sine of 0.1, 8x8 above), and as the converged sum 64
azimuths by 256 rings at the horizon (16,384 directions).

**Against the Monte Carlo reference.** The review's reference (`mc.mjs`, unchanged): the default model with
`refractivity: 0`, the aureole off, observer at 10 m, per unit of solar irradiance at each wavelength, 20,000 walks per
direction and wavelength, 100,000 at -9°, 400,000 at -12° and -15°. The package's sky-view table at its texels: the
zenith (row 0), 45.3° up towards and away from the Sun (row 37, columns 0 and 127), the row next to the horizon opposite
the Sun (row 127). Luminance through the package's matrix.

| Sun | view | 8x8 today | 16x16 | 24x24 | 8x8 horizon | 8x16 horizon | 16,384, converged | MC noise |
|---|---|---|---|---|---|---|---|---|
| 30° | zenith | -0.01 | +0.01 | +0.01 | +0.01 | +0.01 | +0.01 | 0.0 % |
| 30° | 45 to Sun | -0.04 | -0.02 | -0.02 | -0.02 | -0.02 | -0.02 | 0.0 % |
| 30° | 45 away | -0.05 | -0.02 | -0.02 | -0.01 | -0.02 | -0.02 | 0.1 % |
| 30° | horizon away | -0.10 | -0.09 | -0.08 | -0.08 | -0.08 | -0.08 | 0.0 % |
| 3° | zenith | -0.03 | -0.01 | -0.00 | +0.00 | -0.00 | -0.00 | 0.1 % |
| 3° | 45 to Sun | -0.06 | -0.04 | -0.04 | -0.03 | -0.04 | -0.04 | 0.0 % |
| 3° | 45 away | -0.06 | -0.04 | -0.04 | -0.03 | -0.04 | -0.04 | 0.0 % |
| 3° | horizon away | -0.18 | -0.17 | -0.17 | -0.17 | -0.17 | -0.17 | 0.1 % |
| 0° | zenith | -0.03 | -0.01 | -0.01 | -0.00 | -0.01 | -0.01 | 0.1 % |
| 0° | 45 to Sun | -0.06 | -0.04 | -0.04 | -0.03 | -0.04 | -0.04 | 0.1 % |
| 0° | 45 away | -0.06 | -0.04 | -0.04 | -0.03 | -0.04 | -0.04 | 0.1 % |
| 0° | horizon away | -0.61 | -0.62 | -0.64 | -0.63 | -0.64 | -0.64 | 0.4 % |
| -3° | zenith | -0.05 | -0.02 | -0.02 | -0.01 | -0.01 | -0.02 | 0.2 % |
| -3° | 45 to Sun | -0.07 | -0.05 | -0.05 | -0.04 | -0.05 | -0.05 | 0.1 % |
| -3° | 45 away | -0.07 | -0.04 | -0.04 | -0.03 | -0.04 | -0.04 | 0.1 % |
| -3° | horizon away | -0.42 | -0.43 | -0.44 | -0.45 | -0.45 | -0.45 | 1.2 % |
| -6° | zenith | -0.21 | -0.06 | -0.03 | -0.01 | -0.03 | -0.03 | 1.2 % |
| -6° | 45 to Sun | -0.20 | -0.12 | -0.11 | -0.10 | -0.10 | -0.11 | 0.8 % |
| -6° | 45 away | -0.38 | -0.20 | -0.17 | -0.15 | -0.16 | -0.17 | 1.7 % |
| -6° | horizon away | -0.85 | -0.79 | -0.82 | -0.84 | -0.84 | -0.84 | 6.6 % |
| -9° | zenith | -1.56 | -0.29 | -0.18 | -0.16 | -0.18 | -0.19 | 5.7 % |
| -9° | 45 to Sun | -1.45 | -0.62 | -0.55 | -0.54 | -0.55 | -0.56 | 4.0 % |
| -9° | 45 away | -1.94 | -0.61 | -0.48 | -0.43 | -0.47 | -0.49 | 5.5 % |
| -9° | horizon away | -1.45 | -1.05 | -1.06 | -1.14 | -1.11 | -1.12 | 13.2 % |
| -12° | zenith | -2.84 | -0.30 | -0.24 | -0.30 | -0.23 | -0.26 | 9.7 % |
| -12° | 45 to Sun | -3.15 | -0.72 | -0.68 | -0.77 | -0.68 | -0.71 | 9.2 % |
| -12° | 45 away | -3.38 | -0.76 | -0.66 | -0.68 | -0.65 | -0.68 | 10.5 % |
| -12° | horizon away | -2.88 | -1.57 | -1.45 | -1.45 | -1.47 | -1.49 | 27.1 % |
| -15° | zenith | -2.54 | +0.06 | -0.11 | -0.50 | -0.16 | -0.16 | 31.6 % |
| -15° | 45 to Sun | -2.94 | -0.58 | -0.78 | -1.21 | -0.82 | -0.82 | 24.7 % |
| -15° | 45 away | -3.81 | -0.92 | -1.03 | -1.36 | -1.09 | -1.08 | 29.8 % |
| -15° | horizon away | -12.75 | -5.36 | -4.34 | -3.67 | -4.22 | -4.15 | 96.0 % |

The noise column is a bound: the reference's standard errors summed per channel. Below -12° on the horizon opposite
the reference is noise. Three things show:

- **The count fixes the zenith and the sky towards the Sun.** 16x16 brings the zenith from -1.56 to -0.29 stops at
  -9° and from -2.84 to -0.30 at -12°; 24x24 is within 0.05 stops of the converged sum everywhere but on the horizon
  at -15°; 8 azimuths by 16 rings at the horizon is within 0.03 of it down to -12° and within 0.06 at -15°.
- **What is left is Hillaire's, not the count's.** The converged sum is still 0.19 stops dark overhead at -9°, 0.26 at
  -12°, and a stop or more on the horizon opposite: light that crossed the whole sky, which a local series cannot know
  (the review's "inherent" part). It is what any count leaves.
- **By day the count barely matters**: 0.01 to 0.05 stops between 8x8 and the converged sum, the opposite horizon 0.1
  to 0.6 stops dark with any count.

**Smoothness over the Sun's angle.** A sweep every 0.5° from -18° to +2° against the converged sum (`S/twilight/sweep.txt`):
8x8 runs 1.0 to 2.9 stops dark from -8° down; 16x16 swings from -0.10 at -9° to +0.65 at -18° (rings passing the lit
band); 24x24 stays within 0.12; 8x8 at the horizon is right to -11° and falls off to -1.8 at -18°; 8 azimuths by 16 rings
at the horizon is within 0.03 down to -14°, 0.06 at -16°, 0.12 to 0.25 at -18° (where the model, without airglow, has
no night sky to show anyway).

**Cost.** The table pass alone by timestamps, Dawn on the RX 7900 XT, all variants in one process, interleaved, 41 runs,
median, medium quality (128x64 texels, 40 steps per direction), under the lock:

| variant | directions | straight rays | refraction (the default) |
|---|---|---|---|
| 8x8, today | 64 | 0.46 ms | 1.07 ms |
| 8x8 at the horizon | 64 | 0.47 ms | 1.07 ms |
| 8 x 16 at the horizon | 128 | 0.91 ms | 1.70 ms |
| 16x16 | 256 | 1.74 ms | 2.95 ms |
| 24x24 | 576 | 3.86 ms | 6.09 ms |
| 24x24 only with the Sun low | 64 or 576 | 2.33 ms | 3.91 ms |

The table is made once per model: `precomputeAtmosphere`, which the site runs on loading, on a change of the model,
the quality or refraction, and in the few figures that make tables of their own (a sky with an ingredient of the air
switched off, the wavelengths and clocks figures). Never per frame and never when the Sun or the observer moves. `pnpm
bench:raster` measures the per-frame passes only and does not run the table, so it cannot move; it was not run.

**Pictures.** dk Fig. 1 under `pnpm dev` (a server of the work tree), with the source switched between the variants:
display output, the site's meter and day ramp, the neutral tone curve, refraction on, Potsdam on 2026-04-06, 2 m up,
the grid off; toward the sunset (10° up, a 70° field) and opposite (45° up, a 90° field, from the horizon to near the
zenith). Columns 8x8, 16x16, 24x24 and 8 by 16 at the horizon; each cell with its zenith error against the reference.

- `site/public/leitstand/Q-69/twilight-metered.png`: metered as the reader sees it. The package's exposure range
  (`autoExposureRange: [4, 20]`) holds the exposure at EV100 4 from about -8°, so the rows at -9° and -12° are already
  at one exposure: what shows there is what the reader sees, the glow on the horizon and black overhead.
- `site/public/leitstand/Q-69/twilight-fixed.png`: each view at the EV100 the view's own meter reads for today's 8x8
  (9.9 and 8.5, 6.0 and 3.3, 0.9 and -2.7, -4.9 and -7.7), so the brightening shows.

**What else moves**, measured with the recommended variant against today's:

- The lights, `skyIrradiance` on the ground (default model, refraction on, 2 m): +0.02 stops by day and at sunset,
  +0.03 at -3°, +0.11 at -6° (7.65 to 8.25 lux), +0.56 at -9° (0.198 to 0.292 lux), +1.54 at -12° (0.0057 to 0.0166),
  +2.1 at -15°. The whole sky's metered luminance moves by 0.16, 0.98, 2.15 and 2.27 stops at -6°, -9°, -12° and -15°.
  16x16 and 24x24 give the same within 0.1 stops but at -15°. Clouds, ground and anything a renderer lights by the sky
  brighten with it at nautical twilight.
- dk Fig. 1: the view meter reads +0.07 to +0.2 EV at -6°, +0.4 and +1.3 at -9°, +1.7 and +2.6 at -12° (toward the
  sunset and opposite); the shown exposure moves only at -3° and -6° (0.03 and 0.16 EV), since below the floor of EV100
  4 it stays put. The reader sees the sky above the glow turn from black to a deep blue at -9° and -12°.
- gewoelk's reference pictures (`pnpm --filter @himmelszelt/gewoelk test:gpu`, references of the main tree): all 32
  differ, none by more than 3 8-bit steps: 2 at noon, 2 to 3 at a Sun of 3° and under the full Moon, on 52 to 78,000
  pixels each; bit for bit with today's tables (93 passed). By day it is the 0.01 to 0.03 stops above, not twilight.
- sternenheer's (`test:gpu`): no change, 70 passed with both, the same 0 to 1 steps either way: its pictures are the
  stars over their own background, not dunstkreis' table.
- dunstkreis' own GPU tests: 116 passed, one failed as expected, `tests/tables.spec.ts:48`, the golden values.
- The hero: not captured. It draws the same tables, so its dusk brightens as dk Fig. 1 does and its clouds by the
  sky irradiance above.

**Recommendation: 8 azimuths by 16 rings at the horizon** (`DK_MS_AZIMUTHS 8`, `DK_MS_RINGS 16`, the cosine squared).
It is as close to the converged sum as 24x24 (within 0.03 stops to -14°, where 24x24 is within 0.05) at a sixth of its
cost, 0.4 to 0.6 ms more than today once per model; 16x16 costs twice as much and is less smooth. The count raised only
with the Sun low saves little against it and leaves a seam in the table. It does not make the sky right: Hillaire's own
bias of 0.2 to 0.3 stops overhead and a stop or more in Earth's shadow stays, as the review said; that is Bruneton's
table's to fix (decision 7). Not taken: the true inner phase (the review: overshoots without a second look).

**What the real change touches.** `packages/dunstkreis/src/wgsl/multiscattering.comp.wgsl` (in this branch);
`packages/dunstkreis/README.md` (the table's cost, the count) and `research/README.md` (0.7 ms once, the timing table);
`tests/tables.spec.ts`' golden texels; `site/src/content/chapters/dunstkreis.mdx` where it names the table's cost or
Hillaire's 64 directions (to check); gewoelk's reference pictures (all 32, to remake) and the review queue's frozen pictures that show twilight; the leitstand's
frozen-sky notes. No API.

## Part 2, the default air (Q-70)

**The airs.** Set through the model's `mie` block only (`airs.mjs`): extinction `τ / H · (λ / 550)^-α` at the four
wavelengths, scattering 0.9 of it, scale height 1.2 km, g 0.8, so that only the amount and the color of the haze
change. Sources: τ 0.05 and 0.15 are the review's clear-day range; α 1.3 lies between OPAC's 1.10 (0.35 to 0.5 µm) and
1.42 (0.5 to 0.8 µm) for continental aerosols (Hess, Koepke and Schult 1998, BAMS 79, Table 3, **read**) and is
Ångström's own standard value (**recalled**); 1.2 km is the package's, Elterman's and Bruneton's (**recalled**), and
about the mean height of OPAC's continental mixed layer of 2 km (Table 5, **read**). Visual range by Koschmieder (3.912
over the ground's extinction at 550 nm), the Sun's illuminance on the ground by `lightThroughAir` at 2 m, true
altitudes:

| air | τ at 550 nm | visual range | Sun at 44° (noon) | at 5° | at 0° |
|---|---|---|---|---|---|
| today | 0.004 | 232 km | 104,900 lux | 34,800 | 3,600 |
| τ 0.05, α 1.3 | 0.050 | 71 km | 98,300 | 21,600 | 267 |
| τ 0.15, α 1.3 | 0.150 | 28 km | 85,500 | 7,700 | 1 |

The Sun on the horizon falls so far because a layer of 1.2 km is some 90 airmasses thick there (**computed**,
Chapman's sqrt(πR / 2H)) against about 38 for the air (**recalled**): at 0.15 the Sun on the horizon is 12.8
magnitudes below its light above the air, about what a lowland horizon has (**recalled**: 0.2 to 0.3 magnitudes per
airmass).

**The sheet**, `site/public/leitstand/Q-70/haze.png`: dk Fig. 1 under the work tree's `pnpm dev`, metered, the
recommended tables of Part 1; rows noon looking north (4° up, 40° field), the Sun at 5° and at 0° looking into it
(40°), the afterglow at -3° (70°); columns the three airs. What shows: today's horizon at noon is blue to the ground
and razor sharp, 0.05 lays a pale gray band over the lowest 5°, 0.15 grays the lower third. At 5° the aureole grows
from a small glow to a wide cream-colored halo (0.05) and an orange sky around the Sun (0.15). At 0° the disc goes
from yellow-white to orange (0.05) to a tiny red point (0.15), a darker band forms on the horizon. The afterglow at
-3° loses its orange: brown at 0.05, a gray-brown band at 0.15.

**A named set of airs**, proposed from OPAC's aerosol types (Table 3 at 80 % humidity, Table 5 for heights,
**read**); the scale heights as exponentials for OPAC's layers; visual ranges are OPAC's own, with 3.0 in place of
Koschmieder's 3.912, so a fifth shorter than the column above would give:

| name | OPAC type | τ at 550 nm | α (0.5 to 0.8 µm) | single scattering albedo | g | scale height | visual range |
|---|---|---|---|---|---|---|---|
| `pristine` | none, today's | 0.004 | 0 | 0.9 | 0.8 | 1.2 km | 232 km (Koschmieder) |
| `clear` | continental clean | 0.064 | 1.42 | 0.972 | 0.709 | 1.2 km | 79 km |
| `average` | continental average | 0.151 | 1.42 | 0.925 | 0.703 | 1.2 km | 35 km |
| `hazy` | continental polluted | 0.327 | 1.45 | 0.892 | 0.698 | 1.2 km | 16 km |
| `maritime` | maritime clean | 0.096 | 0.08 | 0.997 | 0.772 | 1 km (OPAC's) | 30 km |
| `desert` | desert | 0.286 | 0.17 | 0.888 | 0.729 | 2 km (OPAC's, a 6 km layer) | 19 km |

OPAC's optical depths include the free troposphere and the stratosphere; its g is the asymmetry parameter, which
Cornette-Shanks' g only approximates (**recalled**), to be checked against the aureole report before adopting.

**The helper, a proposal** (to check against `leitstand/API.md`): additive, nothing else changes.

```ts
/** An air's haze: an optical depth at 550 nm, Ångström's exponent, a scale height and what the particles do. */
export interface Haze { opticalDepth: number; angstrom?: number; scaleHeightKm?: number; albedo?: number; g?: number }
/** The `mie` block of a model at its wavelengths; defaults 1.3, 1.2 km, 0.9 and 0.8. */
export function haze(wavelengths: readonly number[], air: Haze): AtmosphereModel["mie"];
/** OPAC's aerosol types and today's air, by name. */
export const HAZES: Readonly<Record<"pristine" | "clear" | "average" | "hazy" | "maritime" | "desert", Haze>>;
/** Koschmieder's visual range at 550 nm at `heightM`, in km. */
export function visualRangeKm(model: AtmosphereModel, heightM?: number): number;

const model = { ...DEFAULT_ATMOSPHERE_MODEL, mie: haze(DEFAULT_ATMOSPHERE_MODEL.wavelengths, HAZES.clear) };
```

**Recommendation.** Move the default to a clear day: τ 0.05 at 550 nm, α 1.3, 1.2 km, the rest as today: the middle
column. It keeps a blue sky, gives the horizon the haze and the Sun the aureole every real clear day has, and the
sunset its orange disc of a few hundred lux instead of a white one of 3,600. 0.15 is an ordinary summer day over
land, but as a default it browns every sunset of the chapter. OPAC's `clear` (0.064, 1.42, albedo 0.97, g 0.71) is the
sourced form of the same choice; albedo and g are not in the pictures, so the switch to them wants its own look. The
owner decides the look (Q-70).

**What the real change would touch.** `packages/dunstkreis/src/model.ts` (the default `mie`, and the helper with its
names), `index.ts`, the README's model section and quick start; `tests/model.spec.ts`, `tests/tables.spec.ts`' golden
values and `tests/surface.d.ts.txt` for the new exports; the spectral fit's training spectra, which assume the
default's air (`spectral.ts:101-113`, per the review): check that the fit holds for the new default; the chapter's air
figures and text (`AirTable`, the numbers of the Sun on the horizon); the reference pictures of gewoelk again, and
every frozen picture with a low Sun.

## The table at altitude

2026-11-29, on `proto/twilight` over 0bd7c43. Part 1's check was the sky from the ground only. The table's golden texel
"half way up" (50 km, the Sun on the horizon) had moved by 0.8 stops with the prototype, and nobody had measured which
value was right. This section measures the whole table and the sky from the ground to orbit, and replaces the
prototype's directions. Scripts and outputs: `S/dk-twilight/` (`lib.mjs`, `tables.mjs`, `analyze.py`, `sky.mjs`,
`mc.mjs`, `compare.mjs`, `times.mjs`, `golden.mjs`), which a reboot clears. All numbers **measured** unless marked.

**The reference.** The same integral, the shipped march along each direction (40 steps), on the GPU in single
precision through Dawn, summed over 128 azimuths over half a turn by 512 rings split at the limb (65,536 directions).
Converged: 64 by 256 of the same differs by at most 0.01 stops anywhere with the Sun above -18°, and 128 by 512 rings
spread evenly, a different scheme, by at most 0.02. The table stores log2 in half floats, steps of 0.004 to 0.008
stops, which bounds what can be told apart.

**A finding on the way: half of Hillaire's directions are mirror images.** The Sun lies in the plane the azimuth is
counted from, so a direction and its mirror image across that plane gather the same light. 4 azimuths over half a turn
give bit for bit the table of 8 over the whole turn (`limb-4hx16` and `limb-8x16` below agree in every digit). Every
count below that says "over half a turn" is worth twice its number.

**The whole table against the reference**, worst of the four wavelengths in stops, by the Sun's altitude at the texel
and the texel's altitude; straight rays, the default air (bent rays, the default: worst 21.3, 5.62, 5.70, 0.71, 0.17, 0.16 and 0.05 in the
table's order; an air with an aerosol optical depth of 0.15: the prototype 5.61, the limb schemes within 0.04 of their
values here). Cells: ground row, to
10 km, 10 to 50 km, 50 to 100 km.

| scheme | directions | Sun up | 0° to -6° | -6° to -12° | -12° to -18° | worst | mean |
|---|---|---|---|---|---|---|---|
| 8 by 8 even, today's on main | 64 | 0.09 0.32 0.71 0.95 | 0.16 1.12 2.50 2.60 | 1.38 3.89 10.3 11.0 | 2.70 13.7 21.1 18.9 | 21.1 | 0.94 |
| 8 by 16 at the horizontal, the prototype | 128 | 0.01 0.05 0.16 0.17 | 0.01 0.15 0.92 1.51 | 0.03 0.30 1.44 5.15 | 0.04 0.39 2.93 5.69 | 5.69 | 0.19 |
| 24 by 24 even | 576 | 0.02 0.08 0.11 0.24 | 0.04 0.35 1.00 1.21 | 0.19 1.10 2.21 2.66 | 0.21 1.81 4.59 5.73 | 5.73 | 0.17 |
| 8 by 16 split at the limb, squared, 8 above | 128 | 0.01 0.02 0.03 0.04 | 0.01 0.03 0.27 0.27 | 0.03 0.09 0.44 0.58 | 0.04 0.13 0.50 0.48 | 0.58 | 0.034 |
| 4 over half a turn by 16 at the limb, cubed, 12 above | 64 | 0.02 0.02 0.02 0.02 | 0.00 0.00 0.02 0.04 | 0.02 0.02 0.04 0.12 | 0.02 0.03 0.16 0.20 | 0.20 | 0.013 |
| 4 over half a turn by 32 at the limb, cubed, 20 above | 128 | 0.00 0.00 0.00 0.00 | 0.00 0.00 0.01 0.01 | 0.02 0.02 0.02 0.03 | 0.02 0.02 0.16 0.09 | 0.16 | 0.003 |
| **5 over half a turn by 24 at the limb, cubed, 18 above: built** | **120** | 0.01 0.01 0.01 0.01 | 0.00 0.00 0.01 0.01 | 0.00 0.01 0.02 0.03 | 0.01 0.02 0.02 0.05 | **0.05** | **0.005** |

What the numbers say:

- **The prototype is right on the ground and wrong aloft.** Its ground row holds to 0.04 stops, as Part 1 found; above
  10 km it is off by 1.4 to 5.7 stops in twilight, as bad as 24 by 24 even. From altitude the limb lies below the
  horizontal (7° at 50 km, 10° at the top), and the rings crowd at the wrong place.
- **The golden texel**: at (64, 32) the reference is 3.08, 2.98, 3.75, 4.25; the old 8 by 8 had 3.81, 3.60, 4.34, 4.73
  (0.73 too bright in red: one ring sat on the limb by chance), the prototype 2.99, 2.92, 3.78, 4.36 (within 0.11). At
  that texel the prototype's move was the improvement; a few rows on it is not.
- **Splitting at the limb is what counts**, the proposal: no ring straddles the jump from long paths through the air
  to short ones onto the ground, and the lit air of twilight lies just above it at every altitude. The top of the
  atmosphere, where every upward direction is empty, and the ground's bounce (the rows with the Sun up) are covered
  by the same split: 0.01 stops.
- **Then azimuths, then the share above the limb.** With 4 over half a turn 0.16 stops stay at 10 to 50 km below -12°
  whatever the rings (16, 24 or 32); 5 bring it to 0.05, 2 and 3 are not enough (5 and 0.9 stops). Three quarters of
  the rings above the limb and the cube instead of the square halve the rest. Neighbors of the built one (16 to 20
  rings above, the cube or the fourth power, 5 by 25) all stay within 0.03 to 0.08: nothing is tuned to a peak.
- The weights are the midpoint rule's in the ring's coordinate (3 t² dt of the span). The exact band of the sphere
  per ring, tried first, is worse: 0.012 mean against 0.005.

Pictures, the error at 550 nm over the table, one per candidate (blue too bright, red too dark, ±1 stop, white where
the reference is under the table's floor): `/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/dk-twilight/error-even-8x8-bent.png`, `/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/dk-twilight/error-horiz-8x16-bent.png`,
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/dk-twilight/error-even-24x24-bent.png`, `/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/dk-twilight/error-limb-8x16-bent.png`, `/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/dk-twilight/error-limb-5hx24-bent.png`, and the same with
`-straight`.

**Build time**, the table pass alone by timestamps, Dawn on the RX 7900 XT, all in one process, interleaved, medians
of 41 runs, medium quality, under the lock (a Monte Carlo run held 13 CPU threads meanwhile; the values repeat Part
1's within 3 %):

| scheme | directions | straight rays | refraction, the default |
|---|---|---|---|
| 8 by 8 even | 64 | 0.47 ms | 1.10 ms |
| 8 by 16 at the horizontal | 128 | 0.92 ms | 1.73 ms |
| 24 by 24 even | 576 | 3.83 ms | 6.20 ms |
| 8 by 16 at the limb | 128 | 0.89 ms | 1.71 ms |
| 4 over half a turn by 16 at the limb | 64 | 0.48 ms | 1.10 ms |
| 5 over half a turn by 24 at the limb, as built | 120 | 0.89 ms | 1.71 ms |

The transmittance table beside it: 0.03 ms straight, 0.40 ms bent, so both tables 2.1 ms once per air.

**What the sky shows.** The sky pass itself (scene output, no aureole, no veil, no disc, straight rays), one narrow
pixel per view, per table; heights 1 m, 2, 10 and 50 km: the zenith and 1° above the geometric horizon towards the Sun
and away from it; from 408 km the limb away from the Sun at tangent heights of 5, 25 and 60 km, the Sun's altitude
given at the tangent point. Worst over the Suns at 30°, 0°, -6°, -9° and -12°, in stops against the sky of the
converged table (no noise in this comparison):

| height | 8 by 8 even | prototype | 24 by 24 even | 8 by 16 at the limb | 64 at the limb | 120 at the limb, built |
|---|---|---|---|---|---|---|
| 1 m | 2.58 | 0.03 | 0.10 | 0.06 | 0.01 | 0.00 |
| 2 km | 2.68 | 0.03 | 0.29 | 0.06 | 0.02 | 0.00 |
| 10 km | 3.84 | 0.12 | 0.39 | 0.08 | 0.02 | 0.00 |
| 50 km | 14.5 | 0.50 | 0.24 | 0.17 | 0.02 | 0.01 |
| 408 km, the limb | 0.04 | 0.01 | 0.01 | 0.00 | 0.00 | 0.00 |

So the table's 5.7 stops of the prototype aloft show as 0.12 stops on the horizon opposite the Sun from 10 km and 0.5
overhead from 50 km with the Sun 12° down (a zenith of 0.0001 cd/m², black), because the texels that are wrong hold
little light. The limb from the station is the single scattering's, any table within 0.04. Today's 8 by 8 on main is
the one that is badly off: 2.6 stops overhead on the ground, 14 on the horizon from 50 km.

Against the reference march, Part 1's Monte Carlo extended to any height and to a start outside the air (`mc.mjs`;
32,000 walks per view and wavelength by day, 80,000 at -6°, 240,000 at -9°, 640,000 at -12°), the twilight rows and
one of the day per height (all 75: `/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/dk-twilight/compare.md`):

| height | Sun | view | march cd/m² | noise | 16,384, converged | 8x8 even | 8x16 horizontal | 24x24 even | 8x16 limb | 64 at the limb | 120 at the limb, built |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 m | 30° | zenith | 1.15e+3 | 0.0 % | 0.01 | -0.01 | 0.01 | 0.01 | 0.01 | 0.01 | 0.01 |
| 1 m | -6° | zenith | 0.912 | 0.7 % | -0.05 | -0.23 | -0.04 | -0.05 | -0.05 | -0.05 | -0.05 |
| 1 m | -6° | horizon to Sun | 51.0 | 0.2 % | -0.12 | -0.14 | -0.12 | -0.12 | -0.12 | -0.12 | -0.12 |
| 1 m | -6° | horizon away | 1.62 | 2.9 % | -0.70 | -0.80 | -0.69 | -0.71 | -0.70 | -0.70 | -0.70 |
| 1 m | -9° | zenith | 0.0303 | 3.7 % | -0.20 | -1.57 | -0.19 | -0.20 | -0.19 | -0.21 | -0.20 |
| 1 m | -9° | horizon to Sun | 6.36 | 0.3 % | -0.10 | -0.13 | -0.10 | -0.10 | -0.10 | -0.10 | -0.10 |
| 1 m | -9° | horizon away | 0.114 | 8.5 % | -1.18 | -1.70 | -1.17 | -1.20 | -1.17 | -1.18 | -1.18 |
| 1 m | -12° | zenith | 0.00252 | 7.6 % | -0.21 | -2.79 | -0.18 | -0.18 | -0.15 | -0.20 | -0.21 |
| 1 m | -12° | horizon to Sun | 0.645 | 0.5 % | -0.10 | -0.14 | -0.10 | -0.10 | -0.10 | -0.10 | -0.10 |
| 1 m | -12° | horizon away | 0.00823 | 22.5 % | -1.75 | -3.47 | -1.72 | -1.85 | -1.72 | -1.74 | -1.75 |
| 2 km | 30° | zenith | 918 | 0.0 % | 0.01 | -0.02 | 0.01 | 0.01 | 0.01 | 0.00 | 0.00 |
| 2 km | -6° | zenith | 0.881 | 0.5 % | -0.03 | -0.22 | -0.03 | -0.03 | -0.03 | -0.03 | -0.03 |
| 2 km | -6° | horizon to Sun | 56.4 | 0.2 % | -0.12 | -0.15 | -0.12 | -0.12 | -0.12 | -0.12 | -0.12 |
| 2 km | -6° | horizon away | 1.87 | 3.0 % | -0.84 | -1.02 | -0.84 | -0.89 | -0.84 | -0.84 | -0.84 |
| 2 km | -9° | zenith | 0.0280 | 3.1 % | -0.17 | -1.69 | -0.16 | -0.17 | -0.16 | -0.18 | -0.17 |
| 2 km | -9° | horizon to Sun | 7.49 | 0.2 % | -0.10 | -0.13 | -0.10 | -0.10 | -0.10 | -0.10 | -0.10 |
| 2 km | -9° | horizon away | 0.120 | 8.0 % | -1.09 | -1.79 | -1.09 | -1.19 | -1.08 | -1.09 | -1.09 |
| 2 km | -12° | zenith | 0.00254 | 7.2 % | -0.25 | -2.94 | -0.22 | -0.22 | -0.19 | -0.24 | -0.26 |
| 2 km | -12° | horizon to Sun | 0.871 | 0.4 % | -0.09 | -0.14 | -0.09 | -0.09 | -0.09 | -0.09 | -0.09 |
| 2 km | -12° | horizon away | 0.00849 | 17.1 % | -1.54 | -3.60 | -1.53 | -1.82 | -1.51 | -1.52 | -1.54 |
| 10 km | 30° | zenith | 357 | 0.0 % | -0.00 | -0.01 | -0.01 | -0.00 | -0.00 | -0.01 | -0.01 |
| 10 km | -6° | zenith | 0.766 | 0.3 % | -0.00 | -0.17 | 0.00 | 0.01 | -0.00 | -0.00 | -0.00 |
| 10 km | -6° | horizon to Sun | 156 | 0.1 % | -0.07 | -0.11 | -0.07 | -0.08 | -0.07 | -0.07 | -0.07 |
| 10 km | -6° | horizon away | 1.93 | 2.5 % | -0.75 | -1.41 | -0.71 | -0.88 | -0.74 | -0.75 | -0.75 |
| 10 km | -9° | zenith | 0.0174 | 2.1 % | -0.03 | -1.93 | -0.02 | 0.07 | -0.02 | -0.03 | -0.03 |
| 10 km | -9° | horizon to Sun | 23.9 | 0.1 % | -0.06 | -0.10 | -0.06 | -0.07 | -0.06 | -0.06 | -0.06 |
| 10 km | -9° | horizon away | 0.166 | 5.8 % | -0.99 | -2.67 | -0.92 | -1.24 | -0.98 | -0.99 | -0.99 |
| 10 km | -12° | zenith | 0.00173 | 4.5 % | -0.06 | -2.83 | -0.04 | 0.10 | 0.02 | -0.04 | -0.06 |
| 10 km | -12° | horizon to Sun | 3.12 | 0.2 % | -0.06 | -0.10 | -0.06 | -0.06 | -0.06 | -0.06 | -0.06 |
| 10 km | -12° | horizon away | 0.0136 | 14.1 % | -1.26 | -5.10 | -1.14 | -1.65 | -1.22 | -1.25 | -1.26 |
| 50 km | 30° | zenith | 2.48 | 0.0 % | -0.03 | 0.04 | -0.04 | -0.02 | -0.03 | -0.03 | -0.03 |
| 50 km | -6° | zenith | 0.469 | 0.0 % | 0.00 | 0.02 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| 50 km | -6° | horizon to Sun | 2.12e+3 | 0.0 % | -0.03 | -0.05 | -0.03 | -0.03 | -0.03 | -0.03 | -0.03 |
| 50 km | -6° | horizon away | 1.56 | 0.8 % | -0.20 | -0.42 | -0.20 | -0.20 | -0.20 | -0.20 | -0.20 |
| 50 km | -9° | zenith | 0.00169 | 0.3 % | 0.04 | 0.48 | 0.19 | -0.02 | 0.06 | 0.04 | 0.04 |
| 50 km | -9° | horizon to Sun | 427 | 0.0 % | -0.04 | -0.06 | -0.04 | -0.03 | -0.04 | -0.04 | -0.04 |
| 50 km | -9° | horizon away | 0.0524 | 5.6 % | -0.98 | -7.19 | -1.04 | -0.99 | -0.94 | -0.97 | -0.98 |
| 50 km | -12° | zenith | 0.0000940 | 1.3 % | 0.05 | 1.19 | 0.55 | -0.19 | 0.21 | 0.05 | 0.04 |
| 50 km | -12° | horizon to Sun | 74.6 | 0.0 % | -0.04 | -0.06 | -0.03 | -0.03 | -0.03 | -0.04 | -0.04 |
| 50 km | -12° | horizon away | 0.00501 | 10.4 % | -0.82 | -15.30 | -0.91 | -1.05 | -0.73 | -0.80 | -0.81 |
| 408 km | 30° | limb 5 km | 1.09e+4 | 0.0 % | -0.03 | -0.05 | -0.03 | -0.03 | -0.03 | -0.04 | -0.03 |
| 408 km | -6° | limb 5 km | 849 | 0.0 % | -0.02 | -0.03 | -0.02 | -0.02 | -0.02 | -0.02 | -0.02 |
| 408 km | -9° | limb 5 km | 180 | 0.0 % | -0.04 | -0.05 | -0.04 | -0.04 | -0.04 | -0.04 | -0.04 |
| 408 km | -12° | limb 5 km | 22.8 | 0.0 % | -0.02 | -0.04 | -0.02 | -0.02 | -0.02 | -0.02 | -0.02 |
| 408 km | 30° | limb 25 km | 3.11e+3 | 0.0 % | -0.04 | -0.02 | -0.04 | -0.04 | -0.04 | -0.04 | -0.04 |
| 408 km | -6° | limb 25 km | 346 | 0.0 % | -0.01 | -0.02 | -0.01 | -0.01 | -0.01 | -0.01 | -0.01 |
| 408 km | -9° | limb 25 km | 66.2 | 0.0 % | -0.03 | -0.03 | -0.03 | -0.03 | -0.03 | -0.03 | -0.03 |
| 408 km | -12° | limb 25 km | 7.60 | 0.0 % | -0.02 | -0.03 | -0.02 | -0.02 | -0.02 | -0.02 | -0.02 |
| 408 km | 30° | limb 60 km | 67.0 | 0.0 % | -0.04 | -0.00 | -0.05 | -0.04 | -0.04 | -0.04 | -0.04 |
| 408 km | -6° | limb 60 km | 28.9 | 0.0 % | -0.01 | 0.00 | -0.01 | -0.01 | -0.01 | -0.01 | -0.01 |
| 408 km | -9° | limb 60 km | 6.32 | 0.0 % | -0.01 | 0.01 | -0.01 | -0.01 | -0.01 | -0.01 | -0.01 |
| 408 km | -12° | limb 60 km | 0.724 | 0.0 % | -0.02 | 0.01 | -0.02 | -0.02 | -0.02 | -0.02 | -0.02 |

The built sum sits on the converged one in every row; what is left against the march is Hillaire's own, as Part 1
said: 0.2 stops overhead at -9° and -12° from the ground, 0.7 to 1.8 on the horizon opposite the Sun, and next to
nothing from 10 km up overhead and at the station's limb (0.01 to 0.04).

**The Moon as the light** (a pass with `moonlight`, the Sun underfoot, the Moon of 0.3 lux where the Sun was, all 75
views): the moonlit sky is the sunlit one times 2.344 × 10⁻⁶ in the 53 views where it is brighter than about 10⁻⁷
cd/m², and each scheme's error there is the Sun's within 0.003 stops. In the other 22, deep twilight of the Moon, the
Sun underfoot adds the table's floor (10⁻¹² of the Sun's light, some 10⁻⁸ to 10⁻⁷ cd/m²), three orders under any
night sky: not the directions', noted only.

**Chosen and built: 5 azimuths over half a turn by 24 rings split at the limb, 18 above and 6 below, crowded towards
it by the cube: 120 directions.** Worst 0.05 stops over the whole table to a Sun 18° down, against 5.7 for the
approved prototype, at the prototype's cost (1.71 ms against 1.73). It differs from what Q-69 approved ("8 by 16 at
the horizon") in where the rings crowd and in the count, not in cost or in the look from the ground, where both are
within 0.03 stops of each other. The 64 at the limb would do the same at today's cost within 0.2 stops (0.02 in the
sky): the alternative if 0.6 ms per air ever matters.

**The golden values** (`tests/tables.spec.ts`), old on main, new, and the reference's (16,384 directions):

| value | old, 8 by 8 | new | reference |
|---|---|---|---|
| table (64, 0), the Sun on the horizon, ground | 3.2227, 3.0215, 3.3164, 3.0664 | 3.2754, 3.0176, 3.2363, 3 | 3.2734, 3.0156, 3.2363, 3 |
| table (127, 0), the Sun overhead, ground | 7, 7.0977, 7.332, 7.5742 | 7.0391, 7.1289, 7.3438, 7.5664 | 7.0469, 7.1367, 7.3516, 7.5703 |
| table (64, 32), half way up | 3.8105, 3.6035, 4.3359, 4.7266 | 3.0781, 2.9824, 3.752, 4.2461 | 3.0781, 2.9824, 3.752, 4.2461 |
| sky view (10, 127) | 37056, 24576, 11904, 3016 | 37152, 24624, 11888, 2960 | the same |
| sky view (100, 200) | 307.75, 286.75, 324.75, 332 | 310.25, 289.75, 328.75, 334.75 | the same |
| sky view (64, 128) | 785.5, 766, 837, 711.5 | 793.5, 771.5, 833, 696 | 793.5, 772, 833.5, 696 |
| metered, as EV100 | 12.8891 | 12.9125 | 12.9125 |
| sky irradiance | 1804.5, 2456.7, 3429.8 | 1832.8, 2498.2, 3464.8 | 1832.9, 2498.3, 3464.1 |
| pixel (100, 540) | 0.43652, 0.48608, 0.3999 | 0.44385, 0.4939, 0.40161 | the same |
| pixel (960, 100) | 0.075623, 0.11389, 0.1825 | 0.077087, 0.11627, 0.18481 | 0.077148, 0.11627, 0.18469 |
| pixel (960, 1000) | 0.038116, 0.032867, 0.034485 | 0.038391, 0.033264, 0.034821 | the same |
| metered from 300 km, as EV100 | 12.3397 | 12.3624 | 12.3624 |

Every move is towards the reference and ends on it within the table's own steps; the Sun's illuminance does not move.

**Tests.** dunstkreis: 58 passed without the GPU; with it 136 passed and the reference pictures differ, all 12, as
they must (8-bit steps, worst and mean over the picture): noon 2 and 0.81, morning 2 and 0.84, sunset 2 and 0.60,
civil 4 and 1.16, nautical 15 and 6.35, moonlit 2 and 0.63, limb 1 and 0.009, orbit 1 and 0.80, noon-scene 1 and 0.61,
sunset-scene 10 and 0.76, moonlit-scene 1 and 0.49, limb-scene 1 and 0.012. gewoelk: 61 passed, all 32 reference
pictures differ by 2 to 3 steps at most (`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/dk-twilight/gewoelk-refs.txt`), as with the prototype. sternenheer: 70 passed.
nachtgestirn: 30 passed. None remade. Typecheck clean; lint as before (23 warnings, none in these files).

**Texts.** The chapter's "Resolution and sampling" names the 120 directions and what Hillaire's 64 cost in twilight;
the tables' cost is "some 2 ms" and "about two milliseconds" where it said 0.6 ms and about a millisecond (2.1 ms
measured; the 0.6 was older than refraction's default); the tables' settings say 120 rays; `site/FACTS.md` has both
rows; `research/README.md` the comparison.

**Left.**

- Remake on main after landing: dunstkreis' 12 reference pictures and gewoelk's 32; the frozen pictures of twilight
  in the review queue.
- Q-69's wording in `leitstand/DECISIONS.md` and the queue: "8 by 16 at the horizon" is now "120 at the limb".
- Hillaire's count of 64 is **recalled**, as the shader's comment had it; FACTS marks it to read.
- Not measured: the site's browser tests; the hero; qualities other than medium (the directions do not depend on
  them); a view from the station at a limb in full night, where the limb at a tangent Sun of -12° is still lit by
  the air nearer the Sun.
- `pnpm bench dunstkreis` will show the tables at about 1.7 to 2.1 ms where FACTS' cost row says 1.08: provisional
  there until the bench runs again.

**On the clear day's air** (after merging main at 9c69cc7, whose default air has an aerosol optical depth of 0.05,
Ångström 1.3, g 0.65, albedo 0.97; everything above this paragraph was measured in the air before it, 0.004). The
table against 128 by 512 again, the merged build, **measured**: the built sum worst 0.05 stops and mean 0.004, straight
and bent, and 0.05 and 0.003 at an optical depth of 0.15; 8 by 8 even 21.3 (0.95), the prototype 5.64 (0.19), 24 by 24
5.78 (0.17), 8 by 16 at the limb 0.62 (0.036), the 64 at the limb 0.21 (0.012); 64 by 256 within 0.01 of 128 by 512.
The sky against the converged table's, worst per height (1 m, 2, 10, 50, 408 km): 8 by 8 2.41, 2.65, 3.76, 14.6,
0.03; the prototype 0.03, 0.05, 0.08, 0.51, 0.01; built 0.00, 0.00, 0.00, 0.01, 0.00. The zenith from the ground with
8 by 8: 1.17 stops dark at -9° (1.37 in the old air), 2.41 at -12°: the chapter now says 1.2. The Monte Carlo march
was not run again in the new air. The golden values, old (main, 8 by 8), new, reference (16,384 directions):

| value | old | new | reference |
|---|---|---|---|
| table (64, 0) | 3.1602, 2.8711, 3.0918, 2.8457 | 3.0977, 2.7813, 2.9922, 2.8027 | 3.0977, 2.7793, 2.9922, 2.8027 |
| table (127, 0) | 7.1445, 7.2305, 7.4297, 7.625 | 7.1758, 7.25, 7.4297, 7.6094 | 7.1797, 7.2539, 7.4375, 7.6133 |
| table (64, 32) | 3.9297, 3.6699, 4.375, 4.7695 | 3.1816, 3.0488, 3.7988, 4.293 | the same |
| sky view (10, 127) | 32576, 20992, 10056, 2514 | 32576, 20976, 9992, 2470 | the same |
| sky view (100, 200) | 267.75, 252.5, 295, 310.75 | 270.5, 255.38, 298.25, 312.5 | 270.5, 255.38, 298.25, 312.25 |
| sky view (64, 128) | 1169, 1028, 991.5, 789 | 1172, 1020, 963.5, 764.5 | 1172, 1020, 963.5, 764 |
| metered, as EV100 | 12.9076 | 12.9268 | 12.9268 |
| sky irradiance | 2263.9, 2597, 3283.3 | 2299.4, 2631.5, 3304.3 | 2299.3, 2631.4, 3303.5 |
| pixel (100, 540) | 0.37134, 0.37207, 0.28833 | 0.37939, 0.37695, 0.28711 | the same |
| pixel (960, 100) | 0.08429, 0.11774, 0.18005 | 0.086304, 0.11987, 0.18164 | 0.086304, 0.11987, 0.18152 |
| pixel (960, 1000) | 0.032959, 0.029449, 0.032318 | 0.033295, 0.02977, 0.032501 | 0.033295, 0.02977, 0.032471 |
| metered from 300 km, as EV100 | 12.3887 | 12.4115 | 12.4114 |

**Tests on the merged tree** (reference pictures main's, of 9c69cc7, none remade). Build, typecheck and lint as on
main (23 old warnings); every package's tests pass without the GPU. With it: sternenheer 67 passed, nachtgestirn 30,
gewoelk 61 and dunstkreis 139, and the reference pictures differ. dunstkreis, all 12, 8-bit steps worst and mean:
noon 2 and 0.74, morning 2 and 0.68, sunset 2 and 0.46, civil 3 and 1.02, nautical 12 and 5.60, moonlit 2 and 0.53,
limb 2 and 0.008, orbit 1 and 0.81, noon-scene 1 and 0.55, sunset-scene 4 and 0.69, moonlit-scene 1 and 0.41,
limb-scene 1 and 0.011. gewoelk, all 32: 30 by 1 to 3 steps at most, the two linear ones by their hash. One test's
bound moved: `tests/energy.spec.ts` held air that only scatters to 2 % of the two-stream estimate; main's 8 by 8 sat
at 1.95 %, the converged sum and the built one give 2.06 % (the Sun overhead, blue), so the bound is 2.5 % now.

## Files

- Sheets: `/mnt/data/Development/himmel/site/public/leitstand/Q-69/twilight-metered.png`,
  `.../Q-69/twilight-fixed.png`, `.../Q-70/haze.png`.
- Branch `proto/twilight`: `packages/dunstkreis/src/wgsl/multiscattering.comp.wgsl`, this report.
