# Far clouds pop as the camera tilts (gw-117)

Investigation for gw-117, 2026-11-29, branch `work/gw-flicker`. Pictures in `site/public/leitstand/Q-83/`. GPU work under
the lock on the RX 7900 XT; Chromium for the site, Dawn for the tests.

## The figure and the conditions

**gw Fig. 1, the clouds figure on `/gewoelk/` (`figure#clouds`), not the hero.** Matched by the screenshots: weather
"scattered" (big grey-blue heaps, the high sheet's streaks), the figure's ground grid and compass, an observer 1 m up, a
brighter exposure than the hero's, and the owner's word "in-scattering", the label of the figure's air choice. The
hero (`/moep`) composes its voxel clouds with `background` only, no aerial volume, and showed no pop in a 0.25° sweep
(EV100 held at 11.5 throughout).

- **Air: in-scattering** (the default, dunstkreis' aerial perspective volume) pops; **blend** does not.
- Clouds off (cloudscape and sheet): no pop. With the cloudscape off, nothing in gewoelk reads the volume.
- Voxel model, default quality "medium". The layered model is not in this figure.
- Any Sun below about 0° gives it; strongest at dusk, where the far air is bright and coloured against dark clouds.
  Measured at the Sun 2° down (2026-06-21 19:46 UTC) and 3.5° down (2026-11-29 15:20 UTC), Potsdam, looking south.
- **It follows the pitch in a sawtooth, not the time**: the air in front of the far clouds drifts down by up to 10 %
  over 2.7° of pitch, then jumps back at a threshold, every 2.7° at a 75° field of view (one row of froxels). A still
  camera keeps its state: the volume is rebuilt per camera matrix and has no history.
- The exposure is not involved: this figure meters the whole sky, which does not turn with the camera.
- **Not from today's sky changes.** The column stopping at the ground dates from 43abda0 (2026-10-18), and b1ecc74 has
  the same code and the same default air: by reading the code, so no second build was made.

Mean of the picture's rows from 1° to 2° over the horizon, 0 to 255, gw Fig. 1 at the Sun 3.5° down:

| pitch | 3.00 | 3.25 | 3.50 | 3.75 | 4.00 | 4.25 | 4.50 | ... | 6.50 | 6.75 | 7.00 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| before | 83.6 | 81.6 | 80.1 | 78.3 | 76.6 | **83.7** | 83.9 | | 77.5 | 75.8 | **84.1** |
| after | 85.1 | 84.2 | 84.6 | 84.7 | 84.7 | 83.7 | 83.9 | | 83.8 | 83.9 | 84.1 |

## The cause

dunstkreis' aerial perspective volume is 32 x 32 columns over the screen, each marched once along the ray through its
center, and a column whose ray meets the ground stopped there, so its slices beyond hold the air of a few hundred meters
only. A far cloud just over the horizon is read bilinearly between the row above it and the row below; while the row
below points into the ground, the cloud gets a share of almost no air, growing as the rows slide up with the pitch, and
when that row's center rises over the horizon the cloud jumps to the horizon's full air.

The evidence, the volume's lookup (green, cd/m², `dkAerialPerspective`) for two fixed directions due south at 120 km, a
camera 1 m up, 75° field of view, the Sun 2° down in the north west, the pitch in 0.05° steps:

| pitch | row 17's center | 0.3° over | 1.5° over |
|---|---|---|---|
| 3.50 | -0.61° | 18.0 | 41.1 |
| 3.80 | -0.31° | 12.5 | 35.4 |
| 4.00 | -0.11° | 9.4 | 31.9 |
| 4.05 | -0.06° | 9.5 | 31.4 |
| **4.10** | **-0.01°** (over the dipped horizon) | **51.0** | **52.0** |
| 4.30 | 0.19° | 51.2 | 52.0 |
| after the fix, 3.50 to 4.60 | | 51.0 to 51.6 | 51.98 to 52.48 |

Row 16, whose center lies 2.1° to 3.2° up, is the same before and after; only the ground-bound row differs. The pixels of
sky beside the far clouds jump with them: compose.comp.wgsl darkens the sky by the deck's shadow on the air, from the
same volume, which is the brown band over the strip of sky in the screenshots.

## The fix

`packages/dunstkreis/src/wgsl/aerialvolume.comp.wgsl`, one line, 105 (plus a comment above it): `hitsGround` is `false`,
so a column marches on past the ground, along it, where `dkPathAltitude` and the densities already stop at altitude 0.
Nothing on that ray lies beyond the ground, so no geometry on it changes; what changes is what its neighbours read
between rows and slices. Next to the horizon the row now holds about the horizon's air, and the lookup is continuous in
the pitch. Hillaire's own volume (his sample code's camera volume pass) moves froxels under the ground up onto it, for
the same reason.

A side effect, for the better: a point nearer than the first slice is read as a share of it, and a first slice that
stopped at the ground 2 m away gave a ground pixel looking down far too little air; it now holds the ground's air over
the slice's whole depth. Geometry looked down on from high up reads a little more air where a neighbouring column's
ground lies nearer than its own: a neighbour's air past its ground is now ground-level air instead of none.

Cost: the loop takes the same steps either way (steps of no length before). The sky pass' update with the volume
rebuilt each call, two dists interleaved in one Dawn process, 480 calls each: 0.303 ms before, 0.297 ms after, medians.

No API change. gewoelk is untouched: it bundles dunstkreis' lookup (`aerial.wgsl`), not the volume's pass. The site's
dev-only hooks used to drive the figures were removed before the commit.

## Tests

- `packages/dunstkreis/tests/aerial.spec.ts`: new test "a far point just over the horizon reads the volume smoothly as
  the camera's pitch steps across a row": the lookup at 0.3° and 1.5° over the horizon, 120 km, may move by under 1 % per
  0.05° step from 3.5° to 4.6°. Fails on the old shader (5 % a step on the way down, then 65 % and 440 %), passes now
  (at most 0.2 %).
- The froxel test ("agrees with the raymarch at its froxels", and the reach and moonlight tests that share it): three of
  its seven froxels lay past the ground, where the raymarch to a point stops and the column now goes on. They were
  moved short of the ground at both reaches the tests use: [16,16,31] to [16,10,31], [16,16,8] to [16,16,4],
  [16,30,31] to [16,30,1], [8,26,12] to [8,26,2].
- dunstkreis `pnpm test:gpu`: 152 passed, 1 skipped (making references), with the main tree's reference pictures copied
  in: all 13 bit for bit, so **no dunstkreis reference moves** (they draw no aerial volume).
- gewoelk `GEWOELK_GPU=1`: 61 passed, 1 skipped outside the references. Its reference pictures cannot move (its dist
  does not contain the volume's pass, and its references build the sky without one); the copies from the main tree fail
  their manifest's SHA-256 already, because main remade them at 19:30 after this branch's base, before any rendering.
- `pnpm typecheck` clean; `pnpm lint` 23 warnings, none in dunstkreis.

Reference pictures that move: none. Figures that change on the site: those with the aerial volume, gw Fig. 1 with air
"in-scattering" (fixed), and dunstkreis' aerial perspective over geometry near and below the horizon (slightly).

## The black patch with blue stripes

Not reproduced: I did not find the owner's moment, and none of the dusk sweeps showed it. It does not change with the
pitch the way the brown band does (the same in all four of 18 to 21, moving with the clouds), so **it is a second
defect**. A lead, not checked: the stripes look like the high sheet's streaks, and the black around them like sky that
compose.comp.wgsl darkened to zero, `behind - (air - airUnderDeck)` clamped at 0, where the deck's shadow on the air
reads more air from the volume than the sky pixel has. Worth a task of its own, with the owner's moment and place.

## Pictures

`site/public/leitstand/Q-83/`, gw Fig. 1 at the Sun 3.5° down (2026-11-29 15:20 UTC, Potsdam, 1 m), looking south, 75°
field of view, the band from 5° over to 0.8° under the horizon, scaled 2x:

- `1-before-two-states.png`: pitch 4.00 and 4.25, and their difference x4, before the fix: the far clouds' air comes and
  goes in a band along the horizon.
- `2-before-strip.png`: pitch 3.25 to 4.50 in 0.25° steps, before.
- `3-after-two-states.png`: the same two pitches after the fix; what is left of the difference is the march's jitter and
  the edges moving by a pixel.
- `4-after-strip.png`: the same strip after the fix.
