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

## Files

- Sheets: `/mnt/data/Development/himmel/site/public/leitstand/Q-69/twilight-metered.png`,
  `.../Q-69/twilight-fixed.png`, `.../Q-70/haze.png`.
- Branch `proto/twilight`: `packages/dunstkreis/src/wgsl/multiscattering.comp.wgsl`, this report.
