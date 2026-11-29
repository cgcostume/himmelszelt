# The Milky Way's ledger, fixed

sh-086 with sh-085, Q-85 ("as recommended, go", Daniel, 2026-11-29). Work tree `.claude/worktrees/sh-ledger`, branch
`work/sh-ledger`, two commits on b3f1954 and this report, nothing pushed. Every number carries its origin: **read** (in
the named source, fetched during this work), **computed** (here, from the package's files or its `dist`), **measured**
(on the GPU under the lock, or on NASA's file), **derived** (arithmetic from the former), **recalled** (from memory,
not checked). S below is
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/sh-ledger/`, which a
reboot clears: scripts in S/`src/`, downloads in S/`dl-*`, logs beside them.

## 0. Short answer

- The cells' stars are now all the tiers' stars from V 6.5 to 11.5 (`scripts/cells.mjs` reads `stars-1..3.bin.gz`),
  the map's unit unchanged. The sky's starlight is 100.1 S10 whatever tiers are drawn, was 75.2; no cell goes black,
  were 514 of 1,024 with tiers 1 to 3.
- The check's three lines hold when redone, each within a tenth of its numbers. A fourth line, new, measured on
  NASA's own file, settles what the map holds: Gaia's stars from G 11.5 on, a sharp cut, and none of Tycho-2's.
- Tier 4, decided from that measurement: its stars are in the map only in part (58 % of their light), so a star of
  tier 4 takes from the map the share the map holds of it, per quarter magnitude. With all four tiers 101.9 S10, no
  cell black, the map times 0.94.
- `MILKY_WAY_LUMINANCE` keeps its value, 1.1554e-3. It is right to about a tenth and more likely low than high; that
  is a question for Daniel (section 8). `MILKY_WAY_BAND`, internal, is removed.
- The 21 references do not move. The bench does not move.
- Denied: writing the pictures into the main tree's `site/public/leitstand/Q-98/`. They are in the work tree's
  `site/public/leitstand/Q-98/` (git-ignored) and copied to S/`Q-98/`.

## 1. The three lines, redone

| Line | The check | Redone here | Origin |
|---|---|---|---|
| What NASA's layer holds | the stars past about 11.5, none of Hipparcos' and Tycho's | the same, by the page's words; by measurement the cut is Gaia's G 11.5 (section 2) | read, measured |
| Gaia's counts, the whole sky | 105 S10; to 11.5 65; past 11.5 39.7 | 104.3 S10, between 97.1 and 106.8; to 11.5 63.9; past 11.5 40.5, between 33.2 and 43.0 | read, computed |
| The package | 75.3 S10 today, 100 with the fix; 615 cells black | 75.2 and 100.1; 514 black at the limit the pass reaches, 610 if it drew past its fade | computed |
| Masana's 75 nW/m²/sr | the zenith under an air of aerosol optical depth 0.2; above it 1.1 to 1.35 times | the same; above the air 1.16 to 1.35 times; the band here 1.39 times | read, derived |

**NASA** (svs.gsfc.nasa.gov/4851, fetched, S/`dl-svs/4851.txt`, read): "Hipparcos-2 provided the data for stars
brighter than magnitude 8.0", "The completeness of Tycho-2, used for stars with visual magnitudes between 8.0 and
11.5, was assumed", and of the layer shipped: "This is a version of the star map that omits the bright (Hipparcos and
Tycho) stars". The page does not say in which magnitude Gaia's stars begin, nor that the layers share one scale.

**The counts** (hnsky.org/star_count.htm, Han Kleijn, dated 2023-4-12, fetched, S/`dl-hnsky/star_count.txt`, read):
the table "Gaia eDR3 extended with Tycho2 for the bright stars", Johnson V calculated, cumulative from 1 star at V 0
to 120,447,322 at 17. Summed in S/`src/isl.mjs` with the counts exponential within a magnitude and the stars to V 6
taken from the tiers, since a handful of stars carry that light (20.3 S10). To V 17: 97.1 S10. The tail is the
uncertainty: nothing past 17 gives 97.1, the slope of the counts falling on as it does from 13 to 17 gives 104.3,
the last slope kept to 22 gives 106.8. The tiers against the table: 0.981, 1.001, 0.995, 0.988, 1.001 to V 7, 8, 9,
10 and 11, and 0.872 to 12 (computed, by the stars' own magnitudes where the files hold them).

**Masana et al. 2021** (arXiv 2101.01500, the PDF's text, fetched, S/`dl-masana/masana.txt`, read): table 4, "Mean
contributions to zenith natural night sky brightness for a latitude equal to 40° N": airglow 165, zodiacal light 95,
integrated starlight 75 (21.7 %), diffuse galactic light 10, extragalactic 0.8 nW/m²/sr. "We refer here as zenith
values to the average radiance in a circular region of radius 10 degrees around the zenith". "The model was run in
one hour intervals during the astronomical night", "averaged ... over a year", with "the atmospheric conditions
given in Section 7": Rayleigh 0.00879 λ^-4.09, "τ0A(550 nm) = 0.2 and α = 1", scale heights 8 and 1.54 km. Table 2:
143.1685 W/m²/sr for V. "In terms of flux, the Hipparcos stars account for around 20 per cent of the total
integrated star light". The table gives no height; the section's figures are for 1,000 m. Derived (S/`src/band.mjs`):
that air's optical depth at the zenith is 0.301 from sea level and 0.194 from 1,000 m, so a star keeps 0.74 or 0.82
of its light, and diffuse light 0.80 or 0.87 by the effective depth of 0.75 the paper quotes from Duriscoe. Above the
air the starlight is 1.16 to 1.35 times the table's, 23.04 to 22.87 mag/arcsec². The package's band of declination
35° to 45° is now 7.991e-5 cd/m², 22.84, 1.39 times Masana's 5.745e-5: stars to 6.5 1.866e-5, from 6.5 to 11.5
3.577e-5, the map 2.549e-5 (computed). **Not read:** the paper's own map above the air, its table 3, "available
online": not on VizieR's mirror at CfA, the model's site is an application, the journal's supplement was not tried.

## 2. A fourth line: what the map holds, measured on the map

The check and the swap report both reasoned from NASA's words. NASA's file itself answers, and more exactly.

**Method.** Around each star of a list, the light of 5 by 5 texels of `milkyway_2020_4k.exr` over the mean of the
ring 5 and 6 texels out, times the texel's solid angle and `MILKY_WAY_LUMINANCE`, against the star's own light. A
star's light lies within 3 by 3 texels (measured, S/`src/profile.mjs`). Away from the Milky Way, where a texel holds
few stars.

**By Gaia's own stars** (S/`src/gaia.mjs`; Gaia DR2 from ARI Heidelberg's public service, `gaiadr2.gaia_source`, two
fields of 8° radius at RA 190° Dec +30° and RA 15° Dec -30°, G 9.5 to 14.6, 49,600 stars, the globular cluster NGC
288 cut out; measured):

| G from | Stars | Found, of the star's light in V | ± |
|---|---|---|---|
| 9.5 to 11.0 | 2,936 | 0.01, 0.02, 0.02 | 0.02 |
| 11.0 | 1,993 | -0.01 | 0.02 |
| 11.5 | 2,904 | 0.82 | 0.03 |
| 12.0 | 3,930 | 0.86 | 0.04 |
| 12.5 | 5,449 | 0.90 | 0.05 |
| 13.0 | 7,070 | 0.77 | 0.07 |
| 13.5 | 9,725 | 0.86 | 0.10 |
| 14.0 | 12,346 | 1.26 | 0.14 |

The cut is at G 11.5 and it is sharp: nothing below, everything above. Over 11.5 to 14.0 the weighted mean is 0.84 ±
0.02, flat within the errors, so the layer is linear in a star's light. V from G, BP and RP by the relation of Gaia
DR2's documentation, G - V = -0.0176 - 0.00686 (BP - RP) - 0.1732 (BP - RP)²; **recalled**, ESA's archive was down
on the day ("temporarily unavailable due to preparations for DR4"), so the 0.84 leans on it (a tenth of a magnitude
in that relation is a tenth in the number). A third field at RA 250° Dec +45° was dropped: with it the stack read
3.4 at G 13.5, as clustered stars would make it, and the globular cluster M92 lies in that field (its place, and NGC
288's, recalled).

**By the tiers' stars** (`pnpm data:cells --shares`, the same method inside the package, on the tiers past 30° of
galactic latitude; measured):

| V from | 7 to 11 | 11.0 | 11.25 | 11.5 | 11.75 | 12.0 | 12.25 | 12.5 | 12.75 | 13.0 |
|---|---|---|---|---|---|---|---|---|---|---|
| Found, of the star's light | 0.00 to 0.02 | 0.017 | 0.070 | 0.303 | 0.592 | 0.756 | 0.863 | 0.958 | 1.19 | 1.38 |

So none of the tiers' stars to 11.0 is in the map, which is the ledger's premise. Past 11.5 the map takes over
gradually in the tiers' V, because NASA cut by Gaia's G, which runs a little brighter than V by a star's color, and
because Tycho-2's magnitudes are uncertain by a few tenths there. Past 12.75 the stars' light in the map exceeds
their catalog light: Tycho-2's faintest magnitudes run faint.

**The other layer is no yardstick.** `hiptyc_2020_4k.exr` shows its stars at 0.04 to 0.11 of their light on the
map's unit, the brighter the more (measured, S/`src/patch.mjs`): scaled for looks, as the chapter already says of
Deneb. NASA's composite adds the two with the background halved. Nothing follows from it for the map's unit.

## 3. The ledger as built

For a cell c of the 1,024 and a frame's limit m:

```
factor(c, m) = max(0, 1 + (R(c) - D(c, m)) / M(c))
```

M is the map's mean luminance in the cell, unchanged. R is the light of the tiers' stars with V past 6.5 up to 11.5
there, as the pass tallies them with tiers 1 to 3 drawn in full (to the sixteenth of a magnitude 11.5 rounds to).
D is what the stars drawn take: the light of each star past 6.5, faded over its last half magnitude, and for a star
the cells did not count, one past 11.5 or of tier 4, the share of it the map holds (`MAP_SHARES`: 0.30, 0.59, 0.76,
0.86, 0.96 per quarter magnitude from 11.5, 1 from 12.75). With tiers 1 to 3 drawn in full D equals R to the last
float, and the factor is 1.

Means over the sky in S10 (computed, S/`src/ledger.mjs`, from the shipped cells and the library's own depth table):

| | Stars to 6.5 | Stars 6.5 to 11.5 | Tier 4, past 11.5 | The map | Together |
|---|---|---|---|---|---|
| What there is | 23.16 | 39.45 | 4.17 | 37.49 | |
| Before, as the cells counted | | 14.56 (Yale's and Hipparcos') | | | 75.2 |
| After | | 39.45 | of which the map holds 2.41 | | 100.1 |

| Stars drawn | Sky's light, before | After | Map's factor, before | After | Cells black, before | After |
|---|---|---|---|---|---|---|
| tier 1, to 7 | 75.2 | 100.1 | 1.35 | 2.01 | 0 | 0 |
| tiers 1 to 2, to 9.5 | 75.2 | 100.1 | 0.85 | 1.51 | 0 | 0 |
| tiers 1 to 3, to 11.5 | 76.2 | 100.1 | 0.42 | 1.06 | 514, 50.2 % (54.5 % of the band) | 0 |
| tiers 1 to 4, to 13.875 | 78.7 | 101.9 | 0.32 | 0.94 | 709, 69.2 % (74.9 % of the band) | 0 |

The 1.06 with tiers 1 to 3 is the last half magnitude fading: the pass draws to 11.5 and fades from 11.0, and the
map carries what the fade leaves out. The Yale catalog alone: its stars past 6.5 are 0.37 S10, the map times 2.04.

**Tier 4, and why by shares.** A swap of all of tier 4's light would take 11.1 % of the map over the sky, 17 % in
the median cell, 25 % past 60° of galactic latitude, and no cell would go black. But the map holds only 2.41 of
tier 4's 4.17 S10, so 1.76 S10 of that would come out of a map that never had it: the error this task fixes, a tenth
its size. By shares the map gives up 6.4 % over the sky, 9.8 % in the median cell, 19.4 % at most, 14.7 % at the
poles (computed, S/`src/tier4.mjs`). The shares are measured in the map's own unit, so they are what the swap needs
whatever Tycho-2's magnitudes are worth out there.

**What remains.**

- Between Tycho-2's 11.5 and Gaia's G 11.5 lie stars that are in neither: some 3.3 S10, 3 % of the sky's light
  (derived: 2.1 S10 a quarter magnitude by the counts, times what the map lacks of each). Tier 4 brings 1.76 S10 of
  it back; the rest stays missing. I did not put tier 4's share of it into the cells: Tycho-2 past 11.5 follows
  Hipparcos' scan pattern, which would show as a pattern in the glow of every frame that draws no tier 4.
- The cells count the tiers' stars from 11.0 to 11.5 in full, and the map holds 1.7 % and 7 % of their light: 0.2
  S10 counted twice.
- Diffuse galactic light, 13 % of the starlight by Masana's table, and the sky's floor (dk-062): not drawn, as
  before.
- The total is 100.1 against the counts' 104.3 (97.1 to 106.8). The gap of 4 is the 3.3 of the first point and the
  map's unit (section 8).

## 4. Constants and the surface

`tests/surface.ts` and the declarations' snapshot are untouched; the surface test passes.

| Name | Before | After |
|---|---|---|
| `MILKY_WAY_LUMINANCE` (public) | 1.1554e-3, "as `scripts/milkyway.mjs` calibrated them against the integrated starlight" | 1.1554e-3, the same meaning, a texel of value 1 in cd/m²; its doc says how it is known and that it is good to a tenth. `scripts/common.mjs` holds the same number for the scripts, and a test holds the two equal |
| `MILKY_WAY_BAND` (internal, `dist-internal` only) | `{ starlight, stars }`, the old calibration's band | **removed**: the calibration it recorded does not exist any more. Nothing on the site used it |
| `CELL_TO`, `mapShare` (internal) | | new: 11.5, and the map's share of a star past it |
| `milkyway-cells.bin` | version 1, 16-byte header, 8,208 bytes | **version 2**, a fifth word, the magnitude the stars are counted to; 8,212 bytes. `createMilkyWay` refuses a version 1 file or one counting to another magnitude |
| `milkyway.json` (shipped) | `source`, `luminance` 0.0011554317, `stops`, `magnitudesPerArcsecond`, `bandDeclination` | `source`, `luminance` 0.0011554, `stops`: the two fields of the old calibration are gone |
| `report().counts.milkyWay` | 0.42 with tiers 1 to 3 | 1.06: the same field, another number |

The scripts: `milkyway.mjs` no longer derives the unit and no longer reads `brightstars.csv` and `hipparcos.csv`; it
records `MILKY_WAY_LUMINANCE` and prints the map's light over the sky as a check (37.4 S10). `stars.mjs` and
`tycho.mjs` took Masana's number from `milkyway.json`; they take it from `common.mjs` now, `ZENITH_STARLIGHT`, the
same double, named as what it is, so `stars.json` comes out byte for byte (its `band.starlight` is that yardstick).
Their changed dates make `pnpm data:stars` and `data:tycho` rebuild once, to the same bytes; not run here.

**How the cells file was made:** `pnpm data:cells --force` in `packages/sternenheer`, from `data/milkyway-4k.webp`
(SHA-256 ad0b2943..., in git), `data/milkyway.json` and the git-ignored `data/stars-1.bin.gz` (a1e3374c...),
`stars-2.bin.gz` (ef3d2e71...) and `stars-3.bin.gz` (cccfae4e...), the files of `assets.json`'s tag
`sternenheer-stars-2026-11-29b` and of `stars.json`. Result 80ab7dea..., 8,212 bytes; a second run into a scratch
folder gives the same bytes. Without the tiers the script keeps the shipped file and says so, so `pnpm assets --all`
does not fail where the mirror has no tiers.

**Why the unit is recorded, not derived.** The old derivation matched map, Yale and Hipparcos to Masana's number
read as above the air: the anchor a quarter low, the map credited with a quarter too many stars, and the two nearly
cancelled. No sound derivation the build could redo gives a better number today: the counts need a tail past
magnitude 17, the photometry needs Gaia's stars. So the script states the number and the two checks it stands on.

## 5. Tests

- `tiers.spec.ts`, "the ledger" (the hardening pass' skipped pin, enabled and widened): for tiers 1, 1 to 2, 1 to 3
  and 1 to 4, every cell at all 60 limits by the pass' own rule. Map and what the stars took add up to what the cell
  held within 1e-5; the least factor is 1 with tiers 1 to 3 and above 0.75 with the fourth; the sky's total is within
  a tenth of Gaia's 105 S10 and rounds to 100, 100, 100 and 102.
- `milkyway.spec.ts`, "the shipped cells": version 2, 6.5 and 11.5, no cell without light, the map 37.5 and the stars
  39.4 S10, the scripts' unit equal to the library's, a version 1 file refused.
- "the tiers' light along declination 35° to 45°" keeps its numbers (44.9, 68.8, 94.8, 101.5 %) and names its
  yardstick as Masana's zenith starlight under his air.
- `tests/bench.mjs` passed the cells by the pre-freeze signature, so since the freeze it timed a pass without
  cells. Fixed.

Results: root `pnpm build` clean, `pnpm typecheck` 0 errors, `pnpm lint` the 23 known CSS warnings, root `pnpm test`
under the lock all green (sternenheer 40 passed, 54 skipped), `pnpm test:gpu` under the lock 90 passed, 4 skipped
(89 and 5 before: the pin). `/sternenheer/` and `/moep` on this tree's server, port 4334, Chromium with WebGPU: no
console error; the two aborted HEAD requests the hardening report explains. The server is stopped.

## 6. References, cost, pictures

**The 21 references: none moves.** They draw the old catalogs without a depth table, so the pass uses the one texel
of 1 and never reads the cells: light moved by 8.5e-11 at most against a tolerance of 1e-9, the display pictures by
one step in a pixel at most and none beyond the tolerance, as before (measured, S/`gpu-test.log`).

**The bench** (`node tests/bench.mjs`, Dawn, 2560 by 1440, two rounds, GPU milliseconds, before with the old cells
and after; S/`bench-before.txt`, `bench-after.txt`; measured):

| | 85°, EV100 -6.5 | 85°, -2.5 | 30°, -6.5 | 30°, -2.5 | 10°, -6.5 | 10°, -2.5 |
|---|---|---|---|---|---|---|
| tier 1, before | 0.256 | 0.252 | 0.288 | 0.280 | 0.281 | 0.278 |
| tier 1, after | 0.256 | 0.252 | 0.288 | 0.280 | 0.281 | 0.278 |
| tiers 1 to 3, before | 0.743 | 0.514 | 0.530 | 0.446 | 0.357 | 0.341 |
| tiers 1 to 3, after | 0.738 | 0.516 | 0.529 | 0.449 | 0.359 | 0.344 |

Within 1 %. The pass' code did not change but for a table's numbers. CPU per frame 0.23 to 0.31 ms, both.

**Pictures**, before on the left (the package at b3f1954 built into S/`before/`, with its cells), after on the right,
960 by 540 a side for the four views of Q-85 at their exposures, 1440 by 720 a side for the whole sky as a plate
carrée from six faces; no air, the neutral curve, no night vision. Under each: the frame's mean luminance over its
solid angle in S10 and the map's part of it, the black cells of the frame and of the sky, the map's factor, the
magnitude drawn to (measured, S/`pictures.log`):

| File | Frame's light, before, after | The map's part | Black cells of the frame |
|---|---|---|---|
| `swap-winter-85-ev-9-tiers123.png` | 52.9, 77.8 | 4.3, 29.2 | 60 %, 0 |
| `swap-cygnus-85-ev-6.5-tiers123.png` | 69.5, 99.4 | 16.8, 46.7 | 39 %, 0 |
| `swap-center-60-ev-9-tiers123.png` | 115.9, 146.6 | 63.1, 93.8 | 2 %, 0 |
| `swap-pole-85-ev-9-tier1.png` | 28.9, 39.3 | 18.3, 28.7 | 0, 0 |
| `sky-tier1.png` | 62.6, 86.9 | 49.4, 73.8 | of the sky 0, 0 |
| `sky-tiers123.png` | 58.2, 81.6 | 15.5, 38.9 | of the sky 50 %, 0 |
| `sky-tiers1234.png` | 59.7, 82.4 | 11.7, 34.4 | of the sky 69 %, 0 |

The map's part over the whole sky agrees with the ledger within 2 % (73.8 for 75.4, 38.9 for 39.6, 34.4 for 35.1).
The frames' totals are lower than the ledger's because the stars' part is: see section 7.

**Denied.** The command that wrote the pictures into `/mnt/data/Development/himmel/site/public/leitstand/Q-98/` was
refused by the permission system. They are in
`/mnt/data/Development/himmel/.claude/worktrees/sh-ledger/site/public/leitstand/Q-98/` and in S/`Q-98/`, seven files.

## 7. sh-094 and what else was found

**sh-094, the old catalogs.** Nothing in the ledger reads `brightstars.csv` or `hipparcos.csv` any more: the cells
come from the tiers, whose variables are at Hipparcos' usual magnitudes, so Yale's maxima no longer reach the Milky
Way (R And at 7.39 in the old band was the case the hardening report named). What still holds the old files: the 21
references and the published site's figures, which draw them through `src/internal.ts`, and the scripts
`catalog.mjs`, `hipparcos.mjs` and `tycho.mjs`. Those pictures are now the last place where the old ledger shows:
drawn without a depth table, their sky is the map at factor 1 over Yale and Hipparcos, 75 S10, a quarter short, and
the two with the old Tycho-2 stars count the stars past 11.5 twice. Remade on the tiers (sh-091, sh-099) every one
of them moves: the map by 1.06 to 2 times with the depth drawn. The old files can go the moment those are remade;
`scripts/catalog.mjs` and `data catalog` with them. Not deleted here, as told.

**Found on the way.**

1. A whole-sky frame shows less star light than the stars hold. Tier 1 alone, no map, six faces of 1,024 pixels at
   90°, scene output, the frame's mean over its solid angle (measured, S/`src/starlight.mjs`): 13.1 S10 at EV100 -9,
   16.9 at -6.5, 19.3 at -2, where the stars drawn hold 23.9. With `spread: 0` 9.6, with the knee out of reach 20.6.
   So at a long exposure the spread light returns only part of what the knee takes, and some 14 % is missing even
   without a knee, which may be how a star's lux becomes luminance away from the middle of a wide view. Not the
   ledger's, not looked into further. The energy test of the spread passes in its own setup.
2. `pnpm data:milkyway` gives the 2K map byte for byte and a 4K map that differs from the shipped one, up to 10
   steps of 255 in a fifth of its bytes: WebP, known since 2026-11-21 (FACTS). The shipped maps were left alone.
3. `milkyway-cells.bin` now holds, per 40 square degrees, the summed light of Tycho-2's and Hipparcos' stars from
   6.5 to 11.5: 1,024 numbers derived from ESA's catalogues, in the MIT package. It held Hipparcos' sums before.
   `data/LICENSE.md` says so now. Belongs to Q-86.
4. The chapter's sentence on the photographs ("adds within 0.4 magnitudes of what two of the photographs show") was
   measured before the fix. It still describes what that figure draws by default, the old catalogs. With the tiers
   the band is brighter; to be measured again with sh-099.
5. The chapter said `pnpm data:milkyway` needs ImageMagick; the script uses sharp and its own reader. Corrected.

## 8. Questions

For the caller, by recommendation:

1. sh-085 can close with sh-086: the black cells are gone, and the 1.4 % and 6.4 % were their clamps.
2. A task for finding 1 of section 7, the star light a frame loses at long exposures (P1: it is a third to a half of
   the bright stars' light at EV100 -9).
3. The pin "within a tenth of 105 S10" stays as it is. Recommended: yes; by the counts' own bracket it could not be
   tighter.

For Daniel:

1. **The map's unit.** Kept at 1.1554e-3 as decided. Two checks say it is right to a tenth and lean the same way:
   the counts give the map's stars 39.0 S10 where the map has 37.5 (4 % low, between 18 % high and 10 % low by the
   tail), and the map shows its own stars of G 11.5 to 14 at 0.84 of their light in V (19 % low, on a relation I
   could not re-read, and for stars of average color; redder stars come out brighter in Gaia's G, so over the whole
   map less). A raise of 5 to 10 % would be defensible and would move the Milky Way in all 21 references by that
   much. Pictures to judge by: the after halves of the seven above show today's unit; I made none at a raised one.
   Recommended: leave it until the references are remade anyway (sh-091), then decide on pictures.
2. **The gap at 11.5 to 11.7**, 3 % of the starlight in no picture: accept (recommended), or fill it from tier 4's
   stars at the price of Hipparcos' scan pattern in the glow.
