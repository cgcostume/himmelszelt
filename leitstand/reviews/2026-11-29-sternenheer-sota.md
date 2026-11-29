# sternenheer before 1.0: correctness, state of the art, quality, scalability, tests, sources

Study for M5 (Harden) of `@himmelszelt/sternenheer`, 2026-11-29, on the main tree at 8844ccf (clean), its `dist` as
built at 18:54. Read and report only: no source was changed. The API is being frozen on another branch, so names are
left alone here and only substance is judged; findings that touch the public surface are marked. Every statement
carries its origin: **read** (in the named source, opened during this work), **computed** (here, from the package's
files or its built `dist`), **measured** (on the GPU under the lock), **derived** (arithmetic from read or computed
numbers), **recalled** (from memory, not checked: a pointer, not a fact).

Run: the package's tests without the GPU, as CI runs them (36 passed, 42 skipped), and with it under the lock (77
passed, 1 skipped, the 21 references unchanged); a recount of all 2,557,763 stars of the four tiers, the two CSVs and
the map's cells; a benchmark of the built pass under Dawn (RADV, RX 7900 XT, timestamps unquantized), 96 rows; 16
comparison pictures for finding 1. Scripts, logs and pictures are in
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/sh-sota/` (S below:
`counts.mjs`, `isl.mjs`, `find.mjs`, `dup.mjs`, `air.mjs`, `cells2.mjs`, `pictures.mjs`, `bench.mjs`, `bench-6.5.json`,
`gpu-tests.log`, `swap-*.png`, `masana/m.txt`, `dlr/p.txt`), which a reboot clears.

Web sources read today: Masana et al. 2021 (arXiv 2101.01500, the PDF's text); Schneegans, Kreskowski and Gerndt,
"Rendering Millions of Stars in Real-Time", Eurographics 2025 short papers (the PDF's text); Stellarium's
`StelSkyDrawer.cpp` on master (through a summarizing fetch, so its constants are second hand); NASA SVS 4851; ESA's
pages for the Hipparcos and Tycho catalogues and for Gaia's license; d3-celestial's readme; hnsky.org's star counts
(Gaia EDR3 with Tycho-2, Johnson V computed). Search results only, not the sources themselves: Tycho-2's
completeness (the ReadMe of I/259 as quoted), Stellarium 25.1's release notes, Gaia Sky's documentation, Unity HDRP's
sky reference. Not found: the talks on Red Dead Redemption 2's and Horizon's night skies; what is said of them and of
Unreal, Celestia, KStars and Space Engine's rendering is recalled.

## Verdicts

| Criterion | Verdict | In one line |
|---|---|---|
| Correctness | **one thing wrong, the rest holds** | The stars are right to a few percent in number, light and color. The Milky Way's ledger is not: the sky's starlight is a quarter short, and with the tiers the map is black over 60 % of the sky (finding 1) |
| State of the art | **at, ahead of engines, behind planetaria in one thing** | The architecture is the one a 2025 Eurographics paper arrives at. Twinkling, the knee and the units are ahead of Stellarium. No sky floor (airglow, zodiacal light), which Stellarium has |
| Quality | **good, three weak spots** | No seams, no banding in the 16-bit references. Weak: a star's brightest pixel swings by 0.74 stops with its place on the grid, the map is soft below 40°, 8-bit targets are not dithered by default |
| Scalability | **fine on a desktop to 4K, heavy in memory** | 0.18 ms at 1080p to 1.5 ms at 4K with every tier. 24 to 200 MiB besides the map. Stops at 11.2 megapixels on default limits. CPU per frame as long as the GPU's floor |
| Tests | **thorough where they run, and CI runs half** | 78 tests, over half skip in CI: the 41 that want a GPU, and the tiers' until they are published. Nothing pins the calibration against a number from outside the package |
| Sources | **mostly sound, one misread, two credits missing** | Masana's 75 nW is at the ground, not above the air. NASA asks for a credit to ESA/Gaia/DPAC that the package does not give. The lines' origin is the IAU's charts |

## Ranked findings

Severity: **wrong** (a number or a picture is false), **weak** (true but fragile, stale or misleading), **missing**,
**fine** (checked, holds). Size: S under an hour, M half a day, L more. API: whether the public surface is touched.

| # | Severity | Finding | Proof | Fix | Size | API |
|---|---|---|---|---|---|---|
| 1 | wrong | The Milky Way's ledger credits the map with stars it never held. NASA's layer omits the Hipparcos and Tycho stars (to 11.5), yet the calibration treats it as everything Yale and Hipparcos lack. So the swap takes Tycho-2's light out of a map that never had it | Whole sky: the package shows 75 S10 (23.09 mag/arcsec²), Gaia's counts give 105 S10 (22.73) (computed, section 1.2). With tiers to 11.5 the map's factor over the sky is 0.42 and 615 of 1,024 cells are black (computed, measured). sh-085 is this | The calibration's stars per cell become all of Tycho-2 from 6.5 to 11.5 (`cells.mjs` reads the tiers). Factor 1.06 with the tiers, 2.02 with tier 1 alone, no cell black. Pictures: S/`swap-*.png` | M | no export; `MILKY_WAY_BAND` changes meaning (internal by S2), the file gets version 2 |
| 2 | wrong | Masana's 75 nW/m²/sr is the starlight's share of the zenith brightness seen from the ground, through an air of aerosol optical depth 0.2, averaged over the hours of astronomical night. Script, README, `milkyway.ts` and chapter use it as the light above the air, over a band uniform in right ascension, and the pass then dims it again | Table 4 and sections 7 and 8.2 (read): "Mean contributions to zenith natural night sky brightness", equation 10 sums observed radiances, the zenith is a circle of 10°. Direct transmittance of that air at the zenith 0.74 at sea level, 0.83 at 1,000 m (derived) | Say what the number is. Keep it as a check after finding 1: the band then holds 139 % of today's anchor, Masana's above his air 120 to 135 % (derived) | S | no |
| 3 | missing | No sky floor: no airglow, no zodiacal light (dk-062, P2 in dunstkreis). Starlight is 21.7 % of a natural zenith (Masana, read), so the package's dark sky is 1.7 magnitudes darker than a real one, and the Milky Way stands on black | At 1080p and 120° a star whose peak equals a 21.5 mag/arcsec² sky is V 6.2; the pass draws to 10.75 there at EV100 -6.5 (computed). The real floor would expose to 2 % of white, 42 times the cut-off | dunstkreis' to add; raise dk-062 to P1. Here nothing but the wording of finding 4 | L there | no |
| 4 | weak | `limitingMagnitude` is the cut-off under the display's threshold, not what an eye or a camera reaches: 4 to 5 magnitudes deeper than the sky's floor allows at any field | Same numbers: 10.75 against 6.2 at 120°, 13.1 against 8.6 at 60°, 17.2 against 12.7 at 10° (computed) | Say so in its doc and in `depth().camera`, or name it for what it is before the freeze | S | **yes** |
| 5 | wrong | Yale's catalog draws T Coronae Borealis at V 2.0, as bright as the star beside it: a nova's maximum. Mira at 3.04 and χ Cygni at 4.23 are maxima too | `brightstars.csv` (computed); the tiers have them at 10.06, 6.47 and 7.94. Both `loadCatalog` and `loadStars({ catalog: "yale" })` | A short list of magnitudes applied at load, the file stays unaltered; or T CrB alone | S | no |
| 6 | weak | Credits. NASA's page asks to credit "Gaia DR2: ESA/Gaia/DPAC" beside its studio; `data/LICENSE.md`, the script's notice and `site/LICENSE.md` name NASA alone. d3-celestial's readme gives the IAU's constellation pages as the lines' source, with "some line modifications" | SVS 4851, d3-celestial's readme (read) | Two credit lines | S | no |
| 7 | weak | The shipped map is a picture of Gaia DR2, and ESA's page now puts Gaia's data under CC BY-NC 3.0 IGO. The terms review of 2026-11-28 looked at catalogs, not at the map. `milkyway-cells.bin` holds sums of ESA's stars per 40 square degrees | Gaia's license page (read); SVS states no license of its own and links NASA's guidelines | The owner's call (question 2) | none | no |
| 8 | weak | Numbers of the air are stale since today's change of dunstkreis' default air: README, chapter and FACTS say 87 % and 77 % at the zenith, a quarter and a sixteenth at 5°, 4 % of the red on the horizon, a lift of 34 (README) or 35 (chapter) arcminutes | `airTransmittance` today: zenith 0.872, 0.829, 0.723; 5°: 0.261, 0.141, 0.029; horizon 0.0007 in red; `refractionAngle` on the horizon 37.4 arcminutes (computed, S/`air.mjs`) | Text, and the FACTS rows redated | S | no |
| 9 | weak | A star's brightest pixel depends on where it sits on the grid: 1.0 centred, 0.60 on a corner at the default 0.7 pixels, 0.50 at the floor of 0.6. The sum holds to 0.03 % and 0.3 %; the peak does not, and the knee and the tone curve act on the peak. Bright stars shimmer as the sky turns | Derived (S/`air.mjs`); the README's claim is about the sum, which is true | A default of 1 pixel halves it (0.78). To decide on pictures in motion, not here | S | default only |
| 10 | weak | `dither` is off by default and the quick start writes rgba8unorm | README and `stars.ts:540`; not measured, the references are 16 bit | Default it by the format, in the display group the freeze makes (S5) | S | default only |
| 11 | weak | Three exported constants pin one number, and it is typed out five more times: `SUN_ILLUMINANCE`, `SUN_MAGNITUDE`, `MAGNITUDE_ZERO_ILLUMINANCE`; `SH_MAGNITUDE_ZERO_LUX` in `params.wgsl`, `MAGNITUDE_ZERO_LUX` in three scripts. The Sun's numbers are dunstkreis' to own | `light.ts:5-9`, `params.wgsl:104`, `milkyway.mjs:45`, `cells.mjs:22`, `stars.mjs:59` | Export the zero point alone; the shader takes it by an override or the build | S | **yes** |
| 12 | weak | CI runs no GPU test and, until the tiers are published, no tier test: 41 of 78 want a device. The reference pictures are neither in git nor in CI | `ci.yml` runs `pnpm test`; `gpu.ts` wants `STERNENHEER_GPU=1` (read); run here | A job with a software adapter for the tests that need no timing, or the manifest's totals as numbers in git (with sh-079) | M | no |
| 13 | weak | Nothing tests the calibration against a number from outside the package. The cells' test checks the file against `MILKY_WAY_BAND`, the tiers' test against the same anchor: finding 1 passed every test | `milkyway.spec.ts:176`, `tiers.spec.ts:444` | Two pins: counts per magnitude against a table (section 1.3), the sky's total against 100 S10 within a tenth | S | no |
| 14 | weak | Docs of the color path overstate it: Ballesteros' formula is "good to a few percent from 2,500 K to 30,000 K". It gives Spica 14,400 K for 22,000 to 25,000 (recalled), B-V -0.3 16,600 K. The color moves little: x 0.265 against 0.253 | `color.ts:10` (read); computed | One sentence | S | doc |
| 15 | weak | The map is read between texels in logarithms: the geometric mean, up to 6 % dark between two texels a factor 2 apart. The mipmaps are right. Shows only magnified | `compose.comp.wgsl:120-124` (derived) | Four fetches decoded before the blend, or leave it | S | no |
| 16 | weak | Limits nobody states: the deep stars' sums are 12 bytes a pixel in one binding, over the default 128 MiB past 11.2 megapixels (5120 by 2880 fails); the deep pass dispatches blocks along one dimension, 65,535 at most, 4.2 million stars in view; `createStarsPass` asks the device for nothing | `stars.ts:780, 1393` (derived); the device's limits (measured) | A sentence in the README and an error that names the limit | S | no |
| 17 | weak | CPU time per frame is 0.20 to 0.29 ms for `update` and `encode` under Node and Dawn, as much as the GPU's 0.18 ms floor at 1080p. Bind groups made per frame (sh-038), the view's cone and the cells' loop per encode | Measured, section 3.2 | sh-038; cache by the camera | M | no |
| 18 | weak | Small slips: `S10_LUMINANCE`'s doc says 0.83 millionths, it is 0.846; `light.ts` says 2.5 millionths of a lux, the README and chapter 2.6, it is 2.58; "every star the naked eye can see" for Yale's 8,403 within 6.5, where the tiers hold 8,887 | Computed | Text | S | no |
| 19 | missing | Citations: Moffat 1969 (sh-045), the B-V of a spectral type (sh-070), Tycho-2's completeness (Høg et al. give 99 % to 11.0 and 90 % to 11.5, the package says complete to 11.5; its own counts support that, section 1.3) | As named | Text | S | no |
| 20 | fine | Zero point, surface brightness, star counts, bright stars' light and colors, the Planckian fit, proper motion, extinction and reddening per airmass, the tiers' photometry, duplicates | Section 1 | none | | |

Findings 1 and 2 are one error seen from two sides, and the only one that changes pictures. Nothing in this list
needs an export that the freeze plan does not already move; 4 and 11 are the two that should be settled while it runs.

## 1. Correctness

### 1.1 What was checked, and how

| Claim or constant | Where | Check | Origin | Result |
|---|---|---|---|---|
| A star of V 0 gives 2.5775e-6 lx above the air | `light.ts:9` | 128,000 lx times 10^(-0.4 · 26.74). Schneegans et al. 2025 and Stellarium's guide use L = 10.8e4 · 10^(-0.4 S) cd/m² for S in mag/arcsec², which is 2.538e-6 lx | derived; the law read in the paper | holds, 1.5 % above that law |
| 21.5 mag/arcsec² is 0.28 mcd/m² | `light.ts:48` | 2.755e-4 against 2.713e-4 by the same law | derived | holds, the same 1.5 % |
| An S10 is 0.83 µcd/m² | `light.ts:44` | 8.46e-7 | computed | value right, doc off (18) |
| Sirius 9.9e-6 lx, Vega 2.5e-6, the rest | README, chapter | `illuminanceFromMagnitude` over Yale's rows: Sirius 9.89e-6, Canopus 5.00e-6, Arcturus 2.67e-6, Vega 2.51e-6, Betelgeuse 1.63e-6 | computed | holds; "some 1e-5 lx for Sirius" is the textbook's (recalled) |
| B-V to temperature | `color.ts:12` | Ballesteros' formula as published (recalled): Sun 5,778 K, Vega 10,125 (9,600 measured), Betelgeuse 3,333 (3,600), Rigel 10,516 (12,100), Spica 14,354 (22,000 to 25,000) | computed; the measured ones recalled | holds between 3,500 and 10,000 K; hot stars too cool (14) |
| Temperature to chromaticity | `color.ts:26` | Kang's fit at 2,000, 6,504, 10,000 K: 0.5269 0.4133, 0.3134 0.3236, 0.2807 0.2883, the locus' values to the fourth digit (recalled); FACTS read the paper | computed | holds |
| Chromaticity to linear sRGB at luminance 1 | `color.ts:42` | IEC 61966-2-1's matrix; V is close to the photopic curve, so a V magnitude is a luminance to a few percent for any color (recalled) | read | holds |
| V and B-V from Tycho's bands | `stars.mjs:245` | V = VT - 0.090 (BT - VT), B-V = 0.850 (BT - VT), ESA SP-1200 1.3.20 as the ReadMe of I/259 quotes it; good to about 0.05 in B-V, Bessell 2000 has a table that is better (recalled). Hipparcos' own V and B-V where the number is unique | read in the script; the formula recalled | holds; the chapter says B-V is uncertain by 0.2 at V 11, which is the photometry's, not the formula's |
| Proper motion and epochs | `stars.wgsl:76-93`, `stars.mjs:208, 267` | Linear in right ascension over cos δ and in declination, from J2000.0; the tiers' places moved to 2000 from each coordinate's own epoch, the supplement's and Hipparcos' from 1991.25. Stars past V 6.5 have no motion: Barnard's star, V 9.56, stands 4.6 arcminutes off in 2026 | read, computed | holds; fine for a sky, wrong for a zoom on a fast star |
| Refraction on the horizon | dunstkreis' | 37.4 arcminutes for Bennett's 34.5: the dunstkreis study's finding 5, P2 | computed | dunstkreis'; the texts here are stale (8) |
| Extinction and reddening per airmass | dunstkreis' air table | Today's default air: zenith 0.872, 0.829, 0.723, so 0.148, 0.204, 0.352 magnitudes an airmass; 0.148 between blue and green. Textbook at sea level: 0.2 to 0.25 in V, 0.10 to 0.15 between B and V (recalled). At 10° 1.15 magnitudes for 5.6 airmasses times 0.204 | computed | holds |
| Scintillation: 8 %, 17 %, 39 % at 90°, 30°, 10° | dunstkreis' seeing | Not rechecked here; the test of the pass pins the uniform's packing only. For weak turbulence and a small aperture the variance goes with the airmass to the 11/6 (recalled): 8 % to 15 % at 30°, the rest the longer correlation time | read in README | dunstkreis'; no GPU test of the drawn flicker (4.1) |
| The eye's glare | `spreadWeights` | A Moffat profile of β 3/2 falls with the cube of the distance, as the first term of CIE's equation, 10/θ³ (recalled). The paper of 2025 fits a sum of Gaussians on a mip pyramid to the same curves (read) | read, derived | holds |
| The cut-off | `limitingMagnitude` | 1.5 magnitudes a doubling of the scale and 0.75 a stop (tested). Against a sky: finding 4 | computed | holds as a cut-off |
| Counts per magnitude | the tiers | Section 1.3 | computed | holds to 2.3 % |
| Double stars | the tiers | 149 pairs within 1 arcsecond among V 9 and brighter, 3 within 0.3. Arcturus is two entries, V 0.00 and 3.33, 0.7 arcseconds apart: Hipparcos' own (spurious, recalled) companion; together -0.05, the star's accepted magnitude. δ Orionis likewise, 2.53 and 3.88, together 2.26 | computed (S/`dup.mjs`) | holds: the light adds up |
| Variable stars | both catalogs | Yale: finding 5. Tiers: Hipparcos' median magnitudes, Betelgeuse 0.45 with B-V 1.50 and Canopus -0.62, as decided (Q-36): Betelgeuse 3,794 K where Yale's 1.85 gives 3,333 K, Canopus 0.1 faint | computed | tiers as decided |
| Constellation lines | `data/README.md` | d3-celestial, BSD 3-Clause; upstream the IAU's pages (6). 743 lines, all matched within half an arcminute (tested) | read | holds; credit thin |
| The Milky Way's calibration | `milkyway.mjs`, `cells.mjs` | Sections 1.2 | read, computed | **wrong** (1, 2) |

### 1.2 The Milky Way's ledger

**What the source says** (Masana et al. 2021, read). Table 4, "Mean contributions to zenith natural night sky
brightness for a latitude equal to 40° N": airglow 165 nW/m²/sr (47.7 %), zodiacal light 95 (27.5 %), integrated
starlight 75 (21.7 %), diffuse galactic light 10 (2.9 %), extragalactic 0.8. These are the model's observed
radiances (equation 10, each term through the atmosphere), averaged within 10° of the zenith, run "in one hour
intervals during the astronomical night", with the air of its section 7: Rayleigh optical depth 0.00879 λ^-4.09, an
aerosol optical depth of 0.2 at 550 nm, Ångström exponent 1. Table 2's reference radiance, 143.1685 W/m²/sr for
0 mag/arcsec² in V, is what the script uses, correctly: 75 nW is 23.20 mag/arcsec², and the five together 21.54.
The chapter's "a fifth of the natural night sky's light" is right.

**What the package makes of it.** `milkyway.mjs` takes 23.20 mag/arcsec² as the starlight above the air along the
band of declination 35° to 45°, uniform in right ascension, subtracts Yale's and the Hipparcos stars' light there
(55.8 %) and scales NASA's layer to the rest. Two things are off:

- The 75 nW is under the air. That air passes 0.74 of a star's light at the zenith from sea level and 0.83 from
  1,000 m (derived: exp(-0.101 - 0.2) and the same with scale heights of 8 and 1.5 km); scattered starlight comes
  back in, so the truth above the air lies between 1.1 and 1.35 times 75 nW. The pass then applies dunstkreis'
  0.83 again.
- The hours of astronomical night at 40° N are not uniform over the year: June has under half of December's
  (recalled), so the mean leans to the winter sky. Not quantified here.

**What the layer holds.** NASA (read): "Hipparcos-2 provided the data for stars brighter than magnitude 8.0. The
completeness of Tycho-2, used for stars with visual magnitudes between 8.0 and 11.5, was assumed", and the layer
"omits the bright (Hipparcos and Tycho) stars". So the map is the stars past about 11.5, as the package's own
README says. The calibration, though, counts it as everything Yale and the Hipparcos file lack, which includes
Tycho-2's stars between Hipparcos' ragged limit (7.3 to 9) and 11.5. The swap then takes those stars' light out of
the map as the tiers draw them.

**An independent total** (computed, S/`isl.mjs`). Cumulative counts in Johnson V from Gaia EDR3 with Tycho-2 at
the bright end (hnsky.org, read today), counts taken log-linear within each magnitude, the tail past 17
extrapolated: all stars together are 434 stars of magnitude 0, magnitude -6.59, a mean of 105 S10 over the sky,
22.73 mag/arcsec². Stars brighter than V 6 are 21.0 % of it. Masana's own sentence agrees (read): "In terms of
flux, the Hipparcos stars account for around 20 per cent of the total", his Hipparcos stars being those Gaia DR2
lacks, the brightest. Stars to 11.5: 62 %. Fainter: 38 %, 39.7 S10.

**The package's total** (computed, S/`counts.mjs`), as means over the whole sky:

| Part | Package | By the counts |
|---|---|---|
| Yale's catalog | 23.3 S10 | |
| Hipparcos stars Yale lacks | 14.6 | |
| Tycho-2's stars neither holds, to 11.5 | 24.9, drawn with the tiers, taken out of the map | |
| All stars to 11.5 (the tiers) | 62.8 | 65 |
| The map as calibrated | 37.5 | 39.7 (stars past 11.5) |
| Shown with Yale and Hipparcos | 75.3 (23.09 mag/arcsec²) | 105 |
| Shown with the tiers to 11.5 | 62.8 + 37.5 - 24.9 = 75.3, where no cell clamps | 105 |

So the two errors cancel in the map's own scale: 37.5 S10 for a layer that should hold 39.7, within the 10 to 15 %
this estimate is good for. They do not cancel in the ledger. With Yale and Hipparcos the sky lacks the 24.9 S10 of
Tycho-2's stars nobody draws. With the tiers those stars are drawn and their light is taken from a map that never
held it: the map's factor over the sky is 0.421 (measured, `pass.depth().milkyWay`), 615 of 1,024 cells go black
(computed), and the 1.4 % and 6.4 % "excess" of sh-085 are the clamps of a subtraction that should not happen below
11.5. The swap report read it as "the anchor is a little low"; it is low by a quarter, and its own table showed it:
Tycho-2 to 11.5 holds 95 % of the anchor (computed here too: 5.457e-5 of 5.745e-5 cd/m² in the band), which would
leave 5 % for every star fainter than 11.5, where the counts put 38 %.

**The fix, tried without touching the source** (S/`cells2.mjs`, `pictures.mjs`). A second cells file whose
calibration stars are all the tiers' stars from V 6.5 to 11.5, the map's own luminance unchanged; the same `dist`,
the same stars, `createMilkyWay(device, image, undefined, cells)`:

| Stars drawn | Map's factor over the sky, today | With the second file | Cells black |
|---|---|---|---|
| tiers 1 to 3, to 11.5 | 0.421 | 1.062 (the last half magnitude fades, so the map carries a little) | 615, then 0 |
| tier 1 alone, to 7 | 1.347 | 2.016 | 0, 0 |

The sky's total is then 100 S10 for the counts' 105. In the calibration's band it is 7.998e-5 cd/m², 22.84
mag/arcsec², 139 % of today's anchor, where Masana's 75 nW carried back above his air gives 120 to 135 %: three
lines of evidence within a tenth of each other. Tier 4, past 11.5, is in the map too, so there the subtraction is
right and stays; it no longer clamps except in the emptiest cells (tier 4 holds 4.0 S10 against the map's 37.5).

Pictures, today on the left, the second file on the right, no night vision, neutral tone curve, 960 by 540 each:
S/`swap-<view>-ev<-6.5|-9>-<tiers123|tier1>.png` for `cygnus-85`, `winter-85`, `center-60`, `pole-85`. The winter
band at EV100 -9 is the plainest: today it is a thinning of stars, with the fix a band. Mean green byte of the
frame, today against the fix: Cygnus 18.3 to 27.8 at -9 and 2.05 to 3.08 at -6.5; the galactic center 33.1 to 43.0;
the galactic pole 7.1 to 10.1 (measured).

What the fix costs: `cells.mjs` reads the tiers in place of the two CSVs (the build already has them), the file's
version and its test move, `MILKY_WAY_BAND` becomes a record of the check or goes, FACTS and three paragraphs of
the chapter are rewritten ("the catalog gives a third", "nineteen twentieths", "the map goes black"). The 21
references draw Yale and Hipparcos with no depth, so they do not move. Not covered: diffuse galactic light, 13 %
of the starlight by Masana's table, which nobody draws.

### 1.3 Counts and light against tables

Cumulative counts over the whole sky (computed from the four tiers, S/`counts.mjs`) against Johnson V computed from
Gaia EDR3 with Tycho-2 (hnsky.org, read):

| V up to | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|
| tiers | 5,057 | 15,752 | 47,440 | 135,308 | 368,977 | 974,442 | 2,115,473 |
| Gaia with Tycho-2 | 5,173 | 16,064 | 47,405 | 136,017 | 373,520 | 973,888 | 2,426,684 |
| ratio | 0.978 | 0.981 | 1.001 | 0.995 | 0.988 | 1.001 | 0.872 |

Complete to 11 within 2.3 %, 87 % at 12. At 11.5 the tiers hold 1,540,836; the table's log-linear midpoint is
1,537,000. So "complete to 11.5" holds by number, though Høg et al. claim only 90 % there (search result of the
ReadMe). Yale holds 5,079 to V 6.0 and 8,403 to 6.5, where the tiers hold 8,887: Yale lacks one star in eighteen
of those within 6.5.

Light by galactic latitude, tiers to 11.5 (computed): 115 S10 within 10° of the plane, 79, 62, 42, 39 and 30 S10
in the zones to 20°, 30°, 50°, 70° and 90°. The map's cells run from 26.0 to 20.8 mag/arcsec² as means over 40
square degrees. At the poles stars past 6.5 and map together give some 25 S10, where Pioneer 10's background
starlight has 24 to 28 (recalled, Toller): the poles are right either way, since stars past 11.5 are few there.
The error of finding 1 lies at low and middle latitudes.

### 1.4 What a dark sky's 21.5 implies

The package's sky between the stars is the map alone: 23.85 mag/arcsec² as a mean, 26 at the poles, with dunstkreis
adding nothing at night without a Moon. A natural zenith is 21.5 (Masana's five parts; 21.6 to 22 at the darkest
sites). So:

- The background is 1.7 magnitudes, 4.6 times, darker than nature's on average, and 60 times at the poles.
- The Milky Way's contrast is unbounded. In nature the brightest patch, 20.3 mag/arcsec², is 3 times the floor, and
  the fainter stretches of the band a fraction of it. Here both stand on black, and any exposure that shows them
  shows them starkly.
- The cut-off never meets a floor. In a view of 120° on 1080 pixels a pixel spans 11 arcminutes, and the floor in
  one pixel equals a star of V 6.2 at its peak (computed). That is why the naked eye stops near 6.5 at that scale;
  the package draws to 10.75 at the same exposure, and to 13.6 by the corner's scale, which `depth()` reports.

It is a camera above an airless floor, and the pictures read as long exposures for that reason. The remedy is the
floor, in dunstkreis (dk-062), not a limit in sternenheer.

## 2. State of the art

| Part | sternenheer | Others | Verdict |
|---|---|---|---|
| Architecture | Compute: stars binned into tiles and summed per pixel; millions more added atomically to per-pixel sums; the light past the knee into a half-size grid, halved and added back up | Schneegans et al. 2025 (read): a compute-shader rasterizer with a spin-lock, each star over 2 by 2 pixels by its distance to their centers, luminance in cd/m² from the magnitude and the solid angle, glare as weighted Gaussians on a mip pyramid fitted to CIE's and Stiles-Holladay's curves, exposure after Pattanaik, a filmic curve. "Outperforms these classic rendering techniques in almost all cases" | **at**: the same design, arrived at independently |
| Units | Lux over the image's solid angle, cd/m², one exposure with sky and Moon | The same paper; Stellarium works in an eye-adaptation model of its own with a magnitude offset of 12.12 (read, second hand) | **at**, ahead of planetaria |
| Point spread | A Gaussian of 0.7 pixels whose peak stops at display white, the rest moved into a profile that falls with the cube | Stellarium: a sprite whose radius comes from the adapted luminance, never under 1.2 pixels (dimmed by r³ below), compressed by a square root past 8, a halo sprite for the brightest (read, second hand). The paper: 2 by 2 pixels, whose peak swings 1 to 0.25 with the star's place | **ahead** in energy; the shimmer of finding 9 is smaller than the paper's |
| Glare's cost | 0.047 ms at 1080p, 0.13 at 4K (measured, spread pass) | 0.34 and 0.74 ms on an RTX 4070 Super (read) | **ahead** |
| Stars per millisecond | 2.5 million held, the deep pass 0.59 to 0.84 ms for a 120° view | 22 million in view in 8 ms at 4K (read) | **at**: the same order per star |
| Twinkling | Lognormal by the turbulence along the ray, colors decorrelating low down, the eye's or a camera's integration | Stellarium: luminance times 1 - factor · 0.3 · a random number per draw (read, second hand) | **ahead** |
| Colors | B-V through Ballesteros and the Planckian locus, 512 entries | Stellarium: a table of 128 colors over B-V (read, second hand). The paper: effective temperature | **at** |
| Night | Three models of the eye from helldunkel; a star's tint follows its pixel, not its lux (sh-067) | Stellarium keeps star colors and has no rods (recalled) | **ahead**, with sh-067 open |
| Catalog | Tycho-2 with Hipparcos, 2.56 million, complete to 11.5 | Stellarium 25.1: Gaia DR3, over 220 million stars, bright stars with full astrometry (search result). Gaia Sky: an octree over Gaia (search result). Space Engine: Hipparcos and procedural stars (search result) | **at** for a sky; a planetarium goes deeper |
| Level of detail | Four files by magnitude, 384 cells culled by the view's cone, the cut-off by exposure and zoom | Octrees and zones by magnitude (recalled) | **at**; no streaming within a file (sh-078) |
| The Milky Way | A map in cd/m² that gives up the light of the stars drawn | Stellarium: one texture times an intensity, "modulated by intensity, light pollution and atmospheric extinction" (search result of its docs). Nobody keeps a ledger | **ahead** in design, wrong in its numbers today (1) |
| Sky floor | None | Stellarium: Schaefer's sky brightness with airglow, and zodiacal light (search result of its guide) | **behind** (3) |
| Game engines | | Unity HDRP: a cube map as the sky's "space emission texture" (search result). Unreal: a star texture on the sky dome, no catalog (recalled). Red Dead Redemption 2, Horizon: not found; textures on a dome (recalled) | **ahead** |

**Gaia DR3 for this package.** Not for 1.0. Its license is no better: ESA's page reads "Gaia data are distributed
under the CC BY-NC 3.0 IGO license" (read today; the terms review of 2026-11-28 found the change). It lacks the
brightest stars and is incomplete to about G 6 (the terms review), so Hipparcos stays in any case. Its G, BP and RP
turn into V and a color by the polynomials of Riello et al. 2021, their table C.2, with separate fits for dwarfs
and giants in later work (search result; the coefficients not read). What it would buy: an even depth past 11.5 in
place of tier 4, which shows Hipparcos' scan pattern, and a map's ledger computed from the same stars the map was
drawn from. Additive, P2.

**Cheap to adopt.** Nothing from the engines. From the paper: nothing the package lacks. From Stellarium: the sky's
floor, which is dunstkreis'. From the counts table: a test (13).

**Licenses, read at the source today.**

| Data | Terms | Where read | In the package |
|---|---|---|---|
| Hipparcos and Tycho (Tycho-2 under the same page) | "distributed under the CC BY-NC 3.0 IGO licence", "Credit: ESA", ESA's terms and conditions for commercial use | cosmos.esa.int/web/hipparcos/catalogues | stated as such; the files are made or fetched, not shipped. `hipparcos.csv` is in git (sh-050) |
| Gaia | "Gaia data are distributed under the CC BY-NC 3.0 IGO license" | cosmos.esa.int/web/gaia-users/license | not used as a catalog; the map derives from it (7) |
| NASA's Deep Star Maps 2020 | No license on the page; "Please give credit for this item to": NASA/Goddard Space Flight Center Scientific Visualization Studio, "Gaia DR2: ESA/Gaia/DPAC", and for the constellation figures the IAU's by Alan MacRobert of Sky and Telescope | svs.gsfc.nasa.gov/4851 | "public domain, credit NASA's SVS": the Gaia credit is missing (6) |
| Yale's catalog | Not read again: the terms review stands (unclear; unaltered only, Q-11) | | `brightstars.csv` and both `.bin.gz` are still in `package.json` `files`, against Q-11 (the freeze plan's step 2) |
| Constellation lines | d3-celestial "Released under BSD License"; the lines from the "IAU Constellation page" with "name positions and some line modifications" | d3-celestial's readme | BSD notice shipped; the IAU's and Sky and Telescope's charts are CC BY (recalled), no credit given (6) |

## 3. Quality and scalability

### 3.1 The reference pictures, read at full size

The 21 PNGs are 16 bit, 1920 by 1080, made today at 18:44. Read: the contact sheet, and at full size crops of 01,
05, 07, 12, 13 and 15 (S/`crop-*.png`).

- **Seams.** None: no tile edge in the star fields, no cell edge in the map, no line where the map's mip level
  changes, no edge at right ascension 0.
- **Banding.** None in 16 bit. An 8-bit target was not rendered here; with `dither` off by default it is the
  likely place for it (10).
- **Stars.** Cores are two to three pixels across and, at the knee, all alike: in the galactic center at 10° and
  EV100 -9 hundreds of stars are the same white dot, since everything brighter than the knee is drawn as a point
  of display white and tells its brightness only by a glow that is a few pixels wide for all but the brightest. A
  design choice, and at that exposure the hierarchy of magnitudes is flat. The glow around the two brightest stars
  of 05 is round and smooth.
- **Under motion.** Not seen in stills; derived (9): the peak pixel of a star at the knee is display white when
  the star sits on a pixel's center and 0.60 of it on a corner. The paper of 2025 shows the same artefact for
  single-pixel stars and settles for 2 by 2.
- **The map against the field.** At 60° and 1080 pixels a pixel is 3.7 arcminutes, the 4K map's texel 5.3: grain
  shows in 13 as fine noise, which reads as stars. At 10° a texel is 17 pixels: the clouds are soft shapes under
  sharp stars (15), acceptable there because the tiers carry the detail. Below some 5° the map is a gradient.
- **Color.** Every figure and hero picture is one blue: Jensen's rods and the Moon's white balance, the looks the
  references were made with. No star shows a color, Betelgeuse included. Known (sh-066, sh-067), and the default
  model is Wanat and Mantiuk's now. The comparison pictures of finding 1, without night vision, show the stars'
  colors as the catalog has them, orange and blue-white, plausibly.
- **The horizon.** Stars thin out and redden towards it and stop at the air's own horizon without a line (07, 12).
  Below it black, as intended.

### 3.2 Cost, measured

Under the lock, one process, Dawn, 30 frames a row, the first 6 dropped, medians; EV100 -6.5 for the display, scene
output (`toneMap: false`, no background), the 4K map, air on, spread on, `capacity` 256. With the sky's rotation
the identity, so the celestial pole is the zenith: "Cygnus" is the band 40° up, the densest view the air leaves;
"pole" the north galactic pole 27° up. Differences under 15 % are noise. All rows: S/`bench-6.5.json`.

Milliseconds a frame, Cygnus (the pole in brackets where it differs by more than noise):

| Tiers | Size | 120° | 60° | 10° | 2° |
|---|---|---|---|---|---|
| 1 (to V 7) | 1080p | 0.18 | 0.19 | 0.19 | 0.18 |
| | 1440p | 0.26 | 0.29 | 0.28 | 0.28 |
| | 2160p | 0.52 | 0.58 | 0.57 | 0.56 |
| 1-2 (to 9.5) | 1080p | 0.31 (0.25) | 0.30 (0.24) | 0.24 | 0.23 |
| | 1440p | 0.42 (0.36) | 0.42 (0.36) | 0.35 | 0.34 |
| | 2160p | 0.72 (0.63) | 0.73 (0.63) | 0.65 | 0.62 |
| 1-3 (to 11.5) | 1080p | 0.60 (0.41) | 0.63 (0.34) | 0.28 | 0.23 |
| | 1440p | 0.79 (0.56) | 0.80 (0.47) | 0.39 | 0.34 |
| | 2160p | 1.24 (1.01) | 1.21 (0.79) | 0.70 (0.48) | 0.62 (0.47) |
| 1-4 (to 13.9) | 1080p | 0.80 (0.51) | 0.80 (0.41) | 0.28 | 0.23 |
| | 1440p | 1.06 (0.67) | 0.92 (0.53) | 0.34 | 0.31 |
| | 2160p | 1.53 (1.15) | 1.44 (0.97) | 0.64 (0.45) | 0.48 |

By pass at 1440p and 60°, Cygnus, tiers 1-3: bin 0.055, deep 0.478, spread 0.068, compose 0.198. The floor is
compose and spread, which go with the pixels: 0.09 and 0.05 ms at 1080p, 0.38 and 0.13 at 4K. The deep pass goes
with the stars in view: 0.04 ms zoomed in, 0.39 to 0.84 wide. This agrees with the cost study of this morning
(0.33 ms at 1440p for one star) within its noise.

Memory on the GPU besides the map (2K 10.7 MiB, 4K 42.7 measured, 8K 171) and the target, in MiB (measured as the
sum of the buffers and textures the pass holds):

| Tiers | 1080p | 1440p | 2160p |
|---|---|---|---|
| 1 | 24.3 | 40.9 | 88.0 |
| 1-2 | 51.3 | 86.5 | 186.3 |
| 1-3 | 58.9 | 94.0 | 193.8 |
| 1-4 | 65.0 | 100.1 | 199.9 |

The step from tier 1 to 1-2 is the deep stars' sums, 12 bytes a pixel: 23.7, 42.2 and 94.9 MiB. The stars
themselves are small: 7.6 MiB for tier 3, 6.1 for tier 4.

CPU, `update` and `encode` together, no submit's wait, Node 22 and Dawn (measured): 0.20 to 0.24 ms with tier 1,
0.24 to 0.29 ms with deep stars, at every size. A browser's bindings differ; not measured there.

Load, Node (measured, medians of 5 and 3): gunzip and byte planes per tier 6, 6, 43 and 30 ms for 0.25, 1.0, 6.4
and 5.2 MB; `starsPassOptions` for the tiers held so far 17, 46, 198 and 333 ms, on the main thread (sh-081);
`createStarsPass` 56, 74, 232 and 351 ms, of which some 40 ms are the pipelines; the 4K map decodes in 227 ms by
sharp, in a browser by `createImageBitmap`, not measured.

### 3.3 Where it stops scaling

- **Target size.** The deep stars' sums are one storage binding of 12 bytes a pixel: 99.5 MB at 4K, over the
  default `maxStorageBufferBindingSize` of 128 MiB past 11.2 megapixels. 5120 by 2880 fails with deep stars unless
  the device was asked for more; the pass asks for nothing and says nothing (derived; the default limits measured
  on this device: 134,217,728, 8 storage buffers a stage, 8,192 texels).
- **Stars.** A tile entry holds 24 bits of index; the deep pass dispatches its blocks along one dimension, 65,535
  at most, 4.2 million stars in view. The four tiers are some 40,000 blocks. A Gaia catalog to 13 would need a second
  dimension (derived).
- **The map.** 8,192 texels are the default `maxTextureDimension2D` exactly; NASA's 16K needs tiles or a cube.
- **A 4K target** works: 1.5 ms and 243 MiB with every tier and the 4K map.
- **A mobile-class budget**, estimated, not measured: tier 1, the 2K map and 1080p are 35 MiB and 0.18 ms here; a
  phone's GPU at a tenth to a twentieth of this card's throughput gives 2 to 4 ms, and the deep path's atomic adds
  are the part most likely to fall off a cliff on a tiler. The low level the freeze plans (tier 1, no deep pass,
  no spread grid) is the right mobile default. rgba16float storage and atomics are core; nothing optional is
  needed.

## 4. Tests and sources

### 4.1 What the tests pin, and what they let through

Pinned well: the catalogs' bytes and layouts, compact against full on the GPU, the tiers' counts, order and
well-known rows against the catalogues, the tiles' determinism, the spread light's energy to a percent at two
resolutions, the deep stars' sums, the swap rule's continuity and floor, the air's lift and dimming of one star
against dunstkreis' table, the uniform's packing, the lines costing nothing when off, 21 pictures to the pixel.

Would pass with a real regression:

1. **The calibration.** Every check is against the package's own anchor (13). Finding 1 is the proof.
2. **The zero point.** `light.spec.ts` checks 128,000 lx at -26.74 against itself; the shader's literal
   `2.5775e-6` and the scripts' copies are checked against nothing (11).
3. **Twinkling as drawn.** The seeing's packing is tested; the flicker's variance, its correlation in time and
   between channels on the GPU are not. A sign error in the hash's time would pass.
4. **The sky's rotation and proper motion against sternzeit.** The 500-year test compares the two layouts with
   each other, both through the same shader code; no star is checked against `stars.meanPosition` or an almanac.
   The references would catch a change, not an error present since the start.
5. **Night vision, the veil (`glare`), `occluder`, the tone curves, `background: false`'s alpha, two encodes before
   a submit, the lines as drawn**: sh-043 and sh-044, still open.
6. **Colors.** Ballesteros at three stars; `planckianLocus` and the sRGB matrix at none.
7. **Stability under motion.** Nothing draws a star at several sub-pixel places (9).
8. **Limits.** No test at a size or a count near a device limit (16).

CI (`.github/workflows/ci.yml`, read): `pnpm test` at the root, so `STERNENHEER_GPU` is unset and every test that
wants a device skips: 41 of the 78, the 21 pictures among them. `pnpm assets` fetches no star tier yet (sh-083),
so the tiers' tests skip there as well, and Yale's unless its file is fetched. Locally today, with all files
present: 36 passed and 42 skipped without the GPU, 77 passed and 1 skipped with it. The pictures live only on
this machine, 652 MB (sh-079).

### 4.2 Citations

| Citation | Claim | Does the source say it | Origin |
|---|---|---|---|
| Masana et al. 2021 | The integrated starlight at the zenith of 40° N averages 23.2 mag/arcsec² over a year, a fifth of the natural night sky | The numbers yes (75 of 345.8 nW/m²/sr, 21.7 %). Not above the air, and over the night's hours (2) | read |
| NASA SVS 4851 | 1.7 billion stars, Hipparcos, Tycho and Gaia DR2, a layer without the bright stars, J2000 plate carrée, right ascension to the left | Yes. "Reach down to magnitude 11.5" is Tycho-2's range there, 8.0 to 11.5 | read |
| ESA 1997 | 118,218 entries; the Tycho conversion | Count and formula as the catalogue's documents have them | recalled; FACTS read them |
| Høg et al. 2000 | 2.5 million stars | Yes; completeness 99 % to 11.0 and 90 % to 11.5, where the package says complete to 11.5 (19) | search result |
| Cox 2000 | Sun -26.74, Sirius -1.46, a magnitude 0 star 2.6 µlx | -26.74 is Allen's (recalled); 2.6 µlx is derived here from 128,000 lx, Allen's own figure for magnitude 0 is 2.54 (recalled). Cite it for the magnitudes, derive the lux | recalled |
| Ballesteros 2012, Kang et al. 2002, Jensen et al. 2001 | The three formulas | Kang read by FACTS; the other two as published | recalled |
| CIE 2002 | The glare of a point falls with the cube of the angle | The first term of the equation, below some 2° | recalled |
| Dravins et al. 1998, Osborn et al. 2015 | A quarter of the light from millisecond to millisecond; 8 %, 17 %, two fifths after the eye's integration | Not read here; dunstkreis' chapter owns them | not checked |
| IAU | 88 constellations in 1922, boundaries in 1928, no figures defined | Yes (recalled); the lines shipped do come from the IAU's own charts by way of d3-celestial (6) | recalled, read |
| Uncited | The Moffat profile (sh-045); B-V by spectral type (sh-070); the 2.5 times median rule (the package's own, said so); pbrt's equal-area square in `milkyway.ts` (named in code, not in the chapter) | | read |

FACTS holds 122 rows for the chapter, one open (the bench, provisional). Rows to redo after this study: the air's
transmittances and the lift (8), and every row of the Milky Way's calibration once finding 1 is decided.

## 5. For the freeze in progress

- **Finding 4**: `limitingMagnitude`, `StarView` and `depth().camera` promise a camera's limit. Either the doc
  says "the magnitude at which a star's peak falls under the display's threshold, with no sky behind it", or the
  name does.
- **Finding 11**: one exported zero point; the Sun's two numbers are not this package's.
- **Finding 1** changes no export, but S2 should take `MILKY_WAY_BAND` out before anyone reads its two numbers,
  and the JSDoc of `MILKY_WAY_LUMINANCE` should stop naming Masana as what the texel was matched to.
- **Findings 9 and 10** are defaults (`psfPixels`, `dither`): cheaper to move before 1.0 than after.
- **Finding 16**: if the freeze adds `report()`, the bytes of the sums belong in it.

## 6. Questions

For the caller, by recommendation:

1. Do finding 1 in the hardening pass, after the owner has seen the pictures (owner's question 1). Recommended:
   yes, as tried here.
2. T CrB, Mira and χ Cygni at load for Yale (5): recommended, three rows with their sources.
3. The two credit lines (6) and the stale numbers (8, 14, 18): recommended, with the hardening's text pass.
4. dk-062 from P2 to P1: recommended, it decides how every night picture reads.
5. The two test pins of finding 13: recommended, they are an hour.

For the owner:

1. The Milky Way a third brighter with the tiers, and twice with tier 1 alone, as the counts say it should be:
   pictures S/`swap-winter-85-ev-9-tiers123.png`, `swap-cygnus-85-ev-6.5-tiers123.png`,
   `swap-center-60-ev-9-tiers123.png`,
   `swap-pole-85-ev-9-tier1.png` (today left, the fix right). You found the night's stars a tint too bright; this
   moves the glow, not the stars.
2. The map in the MIT package is NASA's picture of Gaia DR2, and ESA now licenses Gaia's data CC BY-NC 3.0 IGO.
   NASA published it in 2020 under Gaia's old "free with credit" wording. Keep shipping it with the credit added,
   or move it to the assets with the tiers?
