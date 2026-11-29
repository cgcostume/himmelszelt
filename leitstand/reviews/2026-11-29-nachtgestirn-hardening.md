# Hardening: @himmelszelt/nachtgestirn, the light and the tests, 2026-11-29

First hardening pass after the state of the art check (`2026-11-29-nachtgestirn-sota.md`), on the branch
`work/ng-harden`: the light's level (ng-047, ng-048, ng-050), the tests (ng-052), the pictures for Q-89 and Q-90, and the
text that the new light made stale. The public surface is unchanged: no export added, removed or renamed, no option
changed, the pass' output and its alpha untouched. What moved is values: one constant, what three functions return,
and the law past 132° of phase. S below is the session's scratchpad; my scripts are in `S/ng-harden/` (`law.mjs`,
`decompose.mjs`, `measure.mjs`, `fitgain.mjs`, `lib.mjs`, `q89.mjs`, `q90.mjs`, `pages.mjs`), which a reboot clears.

Commits: `b60df52` the albedo, the meter and the crescent's gain (steps 2 to 4 in one, as the meter's table is made from
the law with the gain in it and the tests hold all three together); `b6575d3` the reference pictures and the drawn
golden values; then the text and this report.

**Verification.** In the work tree, GPU runs under the lock. nachtgestirn: 50 GPU tests pass (30 before), 1 skipped,
the maker of the references; 23 without a GPU. dunstkreis 151 pass, 1 skipped: its twelve reference pictures held.
sternenheer 67 pass, 11 skipped (the maker, and ten tests of source data the work tree does not hold, the EXR sources
and the catalogs' tiers): its references held. gewoelk 101 pass, 2 skipped (the makers): its references held. So no
other package's reference picture moved and none was remade: their tests light by lux written out, not by
`moonIlluminance` (section 3). dunstkreis' and gewoelk's pictures were not in the work tree; I copied them in from the
main tree, the manifests being the same. `pnpm build` and `pnpm typecheck` clean, `pnpm lint` the site's 23 CSS
warnings and nothing else, `pnpm test` passes in every package. nachtgestirn's references were made after steps 2 to
4 and drawn alike in every run since; the last `pnpm reference --force`, for the final `dist`'s hash, changed no
picture.

## 1. The sources, read

Each opened and read here, the passages quoted. Files in `S/ng-harden/src-*`.

**Robinson, "Inferring and Interpreting the Visual Geometric Albedo and Phase Function of Earth"**, arXiv 2507.22258v2
of December 17, 2025, "Submitted to PSJ", read as the PDF's text; the arXiv page gives the DOI 10.3847/PSJ/ae2ec6. The
volume and page, "7, 12", stand in neither and stay as cited.

- The value: "this work arrives at a definitive value for the visual geometric albedo of our planet: 0.242 +0.005
  -0.004. This albedo constraint is up 30-40% smaller than earlier, widely-quoted values."
- By band: "constraints derived on Earth's geometric albedo in B (0.4-0.5 µm), V (0.5-0.6 µm), and R (0.6-0.7 µm) bands
  are, respectively, 0.277 +0.005 -0.004, 0.226 +0.004 -0.004, and 0.221 +0.004 -0.004." With it "a visual spherical
  albedo (Equation A19) of 0.294 +0.002 -0.002 and a phase integral (Equation A22) of 1.22 +0.02 -0.03."
- The data: "A total of 531 phase-dependent, broadband visual Earthshine measurements were provided by earlier
  works", with DSCOVR, EPOXI, Galileo and LCROSS. DSCOVR alone, near full phase: "yields a visual geometric albedo of
  0.23, averaged over the entire dataset."
- On 0.434: "Another Earth geometric albedo estimate that appears in fact sheets is 0.434, which is even larger than
  the Danjon (1928, 1954) value and comes from solar system photometry work in Mallama et al. (2017). This particular
  value, which is V-band, was determined by extrapolating optical EPOXI photometry from 57.7° to full phase using a
  sophisticated model. Unfortunately, the adopted spectral model (Tinetti et al. 2006a) is known to have an error where
  the azimuthal angle in the underlying plane-parallel radiative transfer calculations is flipped by 180°, effectively
  swapping forward and backward scattering (Robinson et al. 2011). As cloud forward scattering is generally strong than
  backward scattering, this error presents as an over-estimation of Earth's full-phase brightness. Adopting the
  bespoke, high-fidelity EPOXI models described in Robinson et al. (2011) and extrapolating to full phase yields a
  value for Earth's visual geometric albedo much nearer to 0.24."
- On 0.367, the older sheet's: it "derives from historical Earthshine observations in Danjon (1928, 1954)", needed an
  extrapolation from 18°, and "ignorance of the Lunar opposition effect leads to an over-estimation of Earth's
  reflectivity."
- The two-number fit, equation 14: the apparent brightness is f / π times P_HG(Θ; g) over P_HG(Θ(0°); g), "an angle
  conversion of Θ = 180° - α", the best fit "f = 0.23, g = -0.33", and "the parameter f is also equal to the geometric
  albedo". As a phase function, 1 at full Earth: ((1 + g)² / (1 + g² + 2 g cos α))^1.5. The check's table of it holds
  (0.764 at 30°).
- New to the check: "The analysis above finds no evidence for Earth having a Moon-like opposition surge", and Lambert's
  phase integral "turns out to be an adequate approach" (1.5 for the measured 1.22). So 0.24 with Lambert's law is 8 %
  over Robinson's own curve at an Earth phase of 15° and 21 % over at 30°.

The check's summary of this paper was right in every number.

**Mallama and Hilton 2018**, "Computing Apparent Planetary Magnitudes for The Astronomical Almanac", section 3.3, and
**Mallama, Krobusek and Pavlov 2017** (the check's saved texts, `S/ng-sota/mallama.txt`, `mallama17.txt`):

- "Mallama et al. (2017) established a value of V1(0) = -3.99 based upon an analysis of spectrophotometry from the
  EPOXI spacecraft as reported by Livengood et al. (2011). Meanwhile, Tinetti et al. (2006) modeled the albedo of the
  Earth as a function of α for a variety of cloud conditions and terrain types. Mallama et al. fit the albedos of the
  'realistic clouds' case in figure 7 of Tinetti et al. with a spline function."
- "The V1(0) magnitude from Mallama et al. corresponds to an albedo of 0.434 while that of Tinetti et al. for the
  'realistic cloud' case and wavelengths from 0.5 to 0.9 μm is 0.358. These values bracket the albedo derived from the
  V1(0) magnitude quoted in Tholen et al. (2000). The Earth's apparent magnitude probably cannot be predicted as
  accurately as those for most of the other planets given these uncertainties."
- The 2017 paper's table of geometric albedos has Earth at 0.688, 0.512, 0.434, 0.418, 0.430 in U, B, V, R, I, and its
  appendix: "The illumination phase curve was a spline fit to the synthetic phase curve of the Earth for the 'realistic
  clouds' case plotted in Figure 7 of Tinetti et al. (2006)."

So 0.434 is a V band magnitude from EPOXI at 57.7° and more, carried to 0° along a modeled curve, and its own authors
call it uncertain.

**NASA's fact sheets**, fetched as HTML: the Moon's (last updated January 11, 2024) lists "V-band magnitude V(1,0)
-0.08", "Geometric albedo 0.12", "Bond albedo 0.11" and "Apparent visual magnitude -12.74" at opposition; Earth's
(November 15, 2024) "Geometric albedo 0.434", "Bond albedo 0.294", "V-band magnitude V(1,0) -3.99". The Moon's two
numbers disagree with each other: -0.08 against the Sun's -26.74 is an albedo of 0.161 (derived), and -12.74 at
opposition is a V(1,0) of +0.21, Allen's, which is 0.12. The sheet carries the surge in one row and not in the other.

**ROLO, Kieffer and Stone 2005**, The Astronomical Journal 129, 2887, read as the PDF's text from the Wayback Machine's
copy of NASA's ocean color site (the live address now serves a web page):

- Equation 10, the disc-equivalent reflectance: a cubic in the phase angle, the Sun's longitude and the libration,
  and "d1 e^(-g/p1) + d2 e^(-g/p2) + d3 cos((g - p3)/p4)"; "the first two represent the opposition effect".
- Table 4 at 553.8 nm: 2.12504, 1.65970, 0.38409, 0.20655, 0.37206, 0.10745, 0.00347 (the text copy drops the signs),
  p1 4.06, p2 12.88, p3 30.59, p4 16.75 degrees: the site's `measured.ts` to the digit.
- The range: "Data were constrained to 1.55° < g < 97° (the lower limit is slightly conservative before the onset of
  eclipse)". The data: "ROLO observational data were collected for more than 6 years", "Over 1000 lunar observations
  are fitted at each wavelength; the average residual is less than 1%", "This process leaves about 1200 observations
  for each filter."
- Carried to 0°: exp(-2.12504 + 0.37206 - 0.10745 + 0.00347 cos(30.59 / 16.75)) = 0.1555 (derived). The paper gives no
  value at 0° itself: it is its fit, evaluated a degree and a half past its data.

The chapter's "over a thousand nights" stood in no source: it is "more than six years" now.

**The two eclipse magnitudes.** Both are corrected against the check.

- Mallama's page "Lunar eclipses with computed magnitudes" (amsmeteors.org/mallama/lunarecl/mags.html, a 404 today,
  read in the Wayback Machine's copy of July 12, 2026): "The magnitudes at mid-eclipse were computed with the author's
  eclipse model. The computed and observed magnitudes of total eclipses usually agree to about 0.5 magnitude. However,
  when the Earth's atmosphere contains large quantities of volcanic aerosols, total eclipses can be significantly
  fainter. This occurred during the 9 December 1992 eclipse which followed the huge eruption of Mt. Pinatubo. The
  predicted magnitude for this eclipse was -1.5 while the observed magnitude was +3.0." Its table has **31 December
  2028: -1.5** and **16 May 2022: -0.5**. The check compared with 1992, the one eclipse the page names as the
  exception; the right row is 2028's own.
- 16 May 2022, **-0.8 ± 0.3**: not Sky and Telescope's, but Helio Vital's page of the Brazilian observers
  (geocities.ws/lunissolar2003/A202205F.htm): "Preliminary means for Danjon and magnitude estimates made by Brazilian
  observers consistently indicated a relatively dark eclipse. They were: L=2.0 (± 0.5) and m= -0.8 (± 0.3)", nine
  observers named. The same page: "A correlation derived by the author provides the mid-totality visual magnitude of
  the Moon for a given umbral eclipse magnitude. It is: m(U) = -2.0765 U² + 10.334 U - 11.70 [...] Based on data from 11
  observed eclipses with clean stratosphere (r² = 0.999). For the umbral magnitude U=1.415 of the eclipse, it yields
  m=-1.23", and "Tony Mallama's prediction was m=-0.5, for this eclipse." A second observation, in Astronomy magazine's
  report: "Harvard University astronomer Dan Green, observing in St. Louis, Missouri, found the eclipse at
  mid-totality to be about magnitude -1.5".

**Not reached.** Rougier 1933, on which Allen's law past ROLO's 97° rests: a NASA report of 1966 confirms the method ("He
pointed a photocell, without a telescope, toward the moon") and not the range. That Allen's law is a measurement up to
150° stays recalled; ng-050's gain rests on it. Hapke's own table of his roughness correction was not opened either:
my copy of the law gives 0.990, 0.962, 0.900, 0.597, 0.130 of a smooth surface's disc at 10°, 90°, 120°, 150°, 170° for
a slope of 10°, which is the table as I recall it to three digits.

## 2. The disc's level (ng-047)

`MOON_GEOMETRIC_ALBEDO` is 0.158, the albedo at 0° of phase with the surge; `createMoonMaps`' `geometricAlbedo` takes
it as its default, and so does the disc without maps (a 0.12 written out in `paramsData`). Nothing else held the number.

The law summed over a sphere of even albedo in doubles (`scripts/phase.mjs`, 400 by 400 points over the lit lune),
as disc-equivalent reflectance A, against ROLO in absolute terms and Allen's law over 0.12. Stops.

| Phase | A before | A after | ROLO | Before to ROLO | After to ROLO | Before to Allen | After to Allen |
|---|---|---|---|---|---|---|---|
| 1.55° | 0.1035 | 0.1362 | 0.1338 | -0.37 | +0.03 | -0.16 | +0.24 |
| 5° | 0.0837 | 0.1102 | 0.1074 | -0.36 | +0.04 | -0.35 | +0.05 |
| 7° | 0.0766 | 0.1009 | 0.0985 | -0.36 | +0.04 | -0.41 | -0.01 |
| 10° | 0.0689 | 0.0907 | 0.0889 | -0.37 | +0.03 | -0.46 | -0.06 |
| 30° | 0.0422 | 0.0556 | 0.0537 | -0.35 | +0.05 | -0.47 | -0.07 |
| 60° | 0.0207 | 0.0272 | 0.0252 | -0.29 | +0.11 | -0.40 | 0.00 |
| 90° | 0.0088 | 0.0116 | 0.0102 | -0.21 | +0.19 | -0.31 | +0.08 |
| 97° | 0.0070 | 0.0091 | 0.0079 | -0.19 | +0.21 | -0.29 | +0.11 |
| 120° | 0.0026 | 0.0034 | past its range | | | -0.28 | +0.12 |
| 135° | 0.00101 | 0.00135 | | | | -0.46 | -0.04 |
| 150° | 0.00025 | 0.00052 | | | | -1.06 | +0.02 |
| 160° | 0.000055 | 0.00023 | | | | -2.07 | -0.01 |
| 165° | 0.000019 | 0.00012 | | | | -3.01 | -0.31 |

From 135° on "after" includes the gain of section 4; without it the last four rows are -0.06, -0.66, -1.67 and -2.61.

**As the pass draws it** (`measure.mjs`, rgba32float, a disc of 400 px, the Sun to the Moon's east, medians not needed:
it is a sum). The disc of even albedo follows the sum within 0.8 % from 1.5° to 120°; a share of 0.45 % of that is the
Sun's color times the Moon's tint, whose luminance is 1.0045 of the two luminances' product. A thin crescent's few
pixels lose light at their edges: -1.7 % at 150° at 256 px, -3 % at 400 px before the gain. With the 1K maps the waxing
Moon is brighter than the even sphere and the waning one darker, the maria lying west: +0.02 stops at 30°, +0.08 at
60°, +0.09 at 90°, +0.13 at 120° and +0.18 at 150° waxing, -0.06, -0.12, -0.19, -0.13 and +0.14 waning (at 150° either
limb is highland). ROLO has that as its terms in the Sun's longitude; the meter does not: it follows the even
sphere, and the Moon as mapped strays from it by up to a fifth of a stop.

| Phase | Drawn before, even disc | Drawn after, even disc | Drawn after, 1K maps, waxing | After, maps, to ROLO | to Allen |
|---|---|---|---|---|---|
| 1.55° | 0.1042 | 0.1372 | 0.1371 | +0.04 | +0.25 |
| 7° | 0.0772 | 0.1016 | 0.1015 | +0.04 | 0.00 |
| 30° | 0.0425 | 0.0559 | 0.0568 | +0.08 | -0.04 |
| 60° | 0.0207 | 0.0273 | 0.0288 | +0.19 | +0.08 |
| 90° | 0.0088 | 0.0116 | 0.0123 | +0.28 | +0.18 |
| 120° | 0.0026 | 0.0034 | 0.0037 | | +0.24 |
| 150° | 0.00024 | 0.00051 | 0.00058 | | +0.18 |
| 165° | 0.000017 | 0.00011 | 0.00014 | | -0.12 |

One trap for whoever measures next: `MoonParams.orientation` defaults to the face for a Moon in the zenith. With
`direction` set and no orientation the pass shows the highlands near the pole, and the disc reads a third brighter.

## 3. One law for the sky and the disc (ng-048)

`meanLuminance`, and through it `moonEV100` and `moonIlluminance`, follow the law the pass draws by: `discLaw` in
`orientation.ts`, not exported, reads `src/disclaw.ts`, 32 phase angles from 0° to 179° and at each the light of a
sphere of even albedo in stops under a flat disc lit and seen straight on. `scripts/phase.mjs` makes the table from a
copy of `reflectance.wgsl`'s law in doubles (`pnpm data:phase`, part of `pnpm data`). Between the entries a cubic in
stops: within 0.02 stops of the sum itself from 0° to 177° (tested every quarter degree to 12°, every 1.3° beyond), 0 at
180°. `phaseLaw` stays Allen's law, exported as before: the site's figures plot it as the measured Moon past ROLO,
and the tests hold the disc against it.

What holds the chain together, each a test in `tests/phase.spec.ts`: the table is what the script makes (to the last
digit); the script's law is the shader's (`ngReflectance` run on the GPU at 14 fixed angles, within 0.5 %); the pass
draws the even disc as bright as the table says at 7°, 30°, 90°, 120° and 150° (golden to 0.5 %, and within 3 % of the
sum); the disc is 0 to 0.23 stops over ROLO from 1.55° to 97° and within 0.15 stops of Allen's law from 5° to 160°.

**Which values move.** The functions' results, above the air at 384,400 km:

| Phase | `moonIlluminance` before, lux | after | stops | `meanLuminance` before, cd/m² | after |
|---|---|---|---|---|---|
| 0° | 0.314 | 0.410 | +0.39 | 4,889 | 6,393 |
| 1.55° | 0.302 | 0.356 | +0.24 | 4,711 | 5,550 |
| 5° | 0.278 | 0.288 | +0.05 | 4,338 | 4,490 |
| 7° | 0.265 | 0.264 | -0.01 | 4,136 | 4,111 |
| 30° | 0.153 | 0.145 | -0.07 | 2,376 | 2,264 |
| 50° | 0.093 | 0.091 | -0.03 | 1,443 | 1,423 |
| 90° | 0.0286 | 0.0302 | +0.08 | 446 | 471 |
| 120° | 0.0083 | 0.0090 | +0.12 | 129 | 140 |
| 150° | 0.00134 | 0.00136 | +0.02 | 20.9 | 21.2 |
| 165° | 0.00039 | 0.00031 | -0.31 | 6.1 | 4.9 |

`moonEV100` moves by the same stops. So the meter hardly moves from 5° to 160°: what changes on screen is the disc,
which was drawn 0.35 to 0.47 stops under its own exposure from 5° to 120°, a stop under at 150° and three at 165°, and
now sits on it. Inside 5° both rise, the meter by up to 0.39 stops: the surge, which Allen's law does not have. That is
where every lunar eclipse stands (0.3° to 1°), so the uneclipsed part of an eclipse figure is exposed 0.3 stops
tighter and the umbra, whose light is a share of the same Moon, shows 0.3 stops darker at the same `umbraLight`.

Every caller, found by grep over `site/` and `packages/*/tests`, `packages/*/src`:

- **nachtgestirn's figures** (`site/src/components/nachtgestirn/`): `renderer.ts` (the exposure of the Moon figure
  and every tile, `moonEV100`; the moonlit sky behind it, `moonIlluminance` into dunstkreis' `moonIlluminance`),
  `configurator.ts`, `laws.ts`, `orientale.ts`, `softshadows.ts`, `globe.ts`, `surface.ts`, `rising.ts`, `shadow.ts`,
  `earthshine.ts`, `bench.ts` and the files in `.bench/` (all `moonEV100`); `earthshine.ts` also reads
  `MOON_GEOMETRIC_ALBEDO` for its readout of the night side, which rises by a third (0.49 to 0.65 cd/m² for 12.9 lux).
  `measured.ts` and `phases.ts` plot `phaseLaw` as Allen's law: unchanged.
- **sternenheer's figures** (`site/src/components/sternenheer/renderer.ts`, `skyAt`): `moonIlluminance` for the sky's
  moonlight and for `moonAtEye`, the glare that hides stars, and `moonEV100(phase, lit, 1, 2)` for the eye's local
  adaptation on the disc. Through `skyAt` the same values reach **the hero** (`hero/hero.ts`, the clouds' light as
  `seen.moonIlluminance / SUNLIGHT`) and **gewoelk's labs** (`gewoelk/lab/voxel.ts`, `weather.ts`).
- **The raster bench** (`site/scripts/raster/frame.mjs`): `moonIlluminance(50)` 0.093 to 0.091 lux, `moonEV100(50,
  0.82)` -0.03 stops.
- **Other packages' tests and reference pictures: none.** dunstkreis' tests and references light their moonlit skies
  with 0.25, 0.3 and 0.2 lux written out; gewoelk's references take `m.moon?.lux` from their own table; sternenheer's
  take no Moon light from here. sternzeit has no function for the Moon's illuminance (its `earthshineRatio` is Earth's
  light on the Moon, with its own copy of 0.434, which `tests/moon.spec.ts` holds against nachtgestirn's). The runs
  under Verification confirm it: none of their reference pictures moved.
- dunstkreis' README says "some 0.3 lux at full Moon" twice (lines 239, 281): still a fair round number between 0.26
  at 7° and 0.41 at 0°; left, as another package's.

## 4. Past 120° of phase (ng-050)

**Why.** It is the rough surface, alone. Summing the law in parts: without the roughness (a slope of 0°) the disc at
150° is 1.8 stops over Allen and at 165° 1.5 over; Hapke's shadowing function for a mean slope of 23.657° then leaves
0.19 of that light at 150°, 0.094 at 160°, 0.057 at 165° and 0.027 at 170°, and with slopes of 15° or 10° it would leave
0.37 and 0.60 at 150°. The phase function and the multiple scattering change little out there. The copy of the law is
faithful: at a slope of 10° it reproduces Hapke's table of the correction as I recall it. So the model is doing what
it says. Its roughness term treats every shadow as black and assumes small slopes, and Sato's fit, which fixed the
slope at 23.657°, has no data past the phase angles the camera reached. The maps are not the cause (the even disc
shows the same), and neither is the terminator's marched relief (the mapped disc with and without `relief` differs by
1 % at 150°).

**The correction, built.** In `reflectance.wgsl`, past 132° the law's result is multiplied by exp(4.8 (g - 132°)²): 1.0
at 132°, 1.6 at 150°, 3.1 at 160°, 4.9 at 165°, 8.3 at 170°, bounded by 29 at 180°. One branch, an acos and an exp,
only for phases past 132°. Fitted by least squares so the disc of 0.158 holds 0.12 times Allen's law: within 0.06 stops from
120° to 160° (the table of section 2), then falling under it, 0.3 stops at 165°, 1.2 at 170°, 3.5 at 175°. Past 160°
Allen's polynomial is an extrapolation that never reaches zero, and the eye loses the crescent at 173° anyway, so
the gain is not made to follow it there. The site's copy of the law (`lobes.ts`) has the same line.

It is a gain over the phase angle, the same for every point of the disc: the crescent keeps the model's shape, its
horns and its limb, and only its level moves. Pictures, same exposure left and right, 1K maps:
`/mnt/data/Development/himmel/site/public/leitstand/Q-89/crescent-gain.png` (150° at EV100 11, 165° at 9.5).

Why I built it and did not only propose it: it is six lines; without it the meter, which now follows the disc, would
carry the model's missing light into `moonIlluminance` (0.00085 lux at 150° where 0.0013 is measured); and Q-89's
pictures compare the night side with the crescent beside it, which would be 0.7 and 2.6 stops too dark. What it rests
on is Allen's law being a measurement to 150°, which I could not read at its source (section 1). If the owner would
rather have Hapke's model as published, `NG_H12_THIN = 0.0` is the switch, then `pnpm data:phase` and `pnpm reference
--force`. See question C1.

## 5. Pictures for Q-89 and Q-90

Neither default changed: `EARTH_GEOMETRIC_ALBEDO` is 0.434 and the umbra's tables are as they were. The switches are in
the picture scripts (`S/ng-harden/q89.mjs`, `q90.mjs`), which draw through the built pass under Dawn, with the albedo
of 0.158 and the crescent's gain.

**Q-89**, in `/mnt/data/Development/himmel/site/public/leitstand/Q-89/`:

- `earthshine-dark-sky.png`: crescents of 165° and 150° over black, above the air; per row a pair exposed for the
  crescent (`moonEV100`, 10.2 and 10.3) and a pair for the night side (1.6 and 1.4), each pair at 0.434 and at 0.24.
- `earthshine-dusk.png`: the same over dunstkreis' sky through its air, the Moon 3.5° up with the Sun 11° down (165°)
  and 15° up with the Sun 10° down (150°).
- `crescent-gain.png`: section 4's.

In numbers: the night side at 0.74 cd/m² (165°) and 0.68 (150°) at 0.434, 0.41 and 0.37 at 0.24, 0.85 stops less;
by Robinson's own phase curve 0.38 and 0.31. The crescent's lit part beside it has 290 to 316 cd/m², so the night
side lies 8.6 to 8.9 stops under it today and 9.5 to 9.7 at 0.24. At the crescent's exposure the night side is black
at either value, as in a photograph. At the night side's exposure the difference is plain but small, under a stop. At
dusk at 165° the sky over the sunset outshines the night side at either albedo; the choice shows at 150°.

Recommendation: 0.24. The evidence is one-sided now that the paper is read: the sheet's number is an extrapolation
whose model had forward and backward scattering swapped, and its own authors called it uncertain; DSCOVR alone, at
full phase without any model, gives 0.23. With Lambert's phase law kept the change is one constant, and Robinson
himself calls Lambert's integral adequate. His two-number curve would be more exact (8 % to 21 % less light at the
crescents that show earthshine) and is a function's body, not an API change; I would take it with the freeze, not
now. sternzeit's `GEOMETRIC_ALBEDO` is the same number and a test holds the two together: they move as one.

**Q-90**, `/mnt/data/Development/himmel/site/public/leitstand/Q-90/umbra-levels.png`: three rows, the total eclipse
of December 31, 2028 at its middle (the Moon's center 2,135 km from the axis), a central one as May 16, 2022
(1,420 km), and a partial one exposed for the umbra (4,300 km); four columns, the table the site's figures draw with
today (`refractedSunlight` over dunstkreis' default air, clear above 2 km), the same one and two stops darker
(`umbraLight` 0.5, 0.25), and `typicalUmbra`, the pass' own default. One exposure per row. The magnitudes under each
tile are measured from the pass' linear output against the Sun's -26.74.

| Mid eclipse | Today | One stop darker | Two stops darker | `typicalUmbra` | Observed and computed elsewhere |
|---|---|---|---|---|---|
| As December 31, 2028 (umbral magnitude 1.21 with these radii) | -3.2 | -2.4 | -1.7 | -1.0 | Mallama's computed -1.5; Vital's fit to 11 clean-air eclipses -2.2 |
| As May 16, 2022 (1.42) | -2.7 | -1.9 | -1.2 | -0.5 | observed -0.8 ± 0.3 (Vital's group) and about -1.5 (Green); Mallama's computed -0.5; Vital's fit -1.2 |

The same Moon outside the shadow is drawn at -12.97 (0.396 lux at 0.4° of phase). Today's default is 1 to 2
magnitudes, 1.3 to 2.9 stops, brighter than what is observed and computed elsewhere, some 0.4 magnitudes more than
the check had it: 0.3 of that is the albedo of section 2, which brightened the eclipsed Moon with the rest.
`typicalUmbra` is 2.9 stops under the table and a little under the observations.

Recommendation: two stops darker for the table, and then one default. At `umbraLight` 0.25 the two rows land at -1.7
and -1.2: between Vital's fit and Mallama's computed value for 2028, and on Vital's fit and inside the observations
for 2022. The honest way to get there is not the dial but the cause the check named: `cloudsKm`, clear air from 2 km
up, where real limbs carry cloud to 10 km and more. Whoever takes ng-051 should find the `cloudsKm` (and an aerosol
term in the stratosphere) that gives two stops, bake that table as the one default and drop `typicalUmbra`'s hand-set
curve. In the pictures two stops darker also looks the most like photographs: copper, not orange.

## 6. The tests (ng-052)

`pnpm test:gpu`: 30 before, 50 now and 1 skipped (the maker of the references); `pnpm test` without a GPU: 23 pass, 28
skipped. New:

- **Reference pictures**, `tests/reference.ts`, `reference.spec.ts`, `reference.mjs`, as dunstkreis': `pnpm reference
  [--force]` makes them from `dist` under Dawn, `test:gpu` compares bit for bit and on a difference writes
  `<name>.now.png` and the 8-bit steps apart. Pictures git-ignored by `packages/nachtgestirn/.gitignore`, the manifest
  tracked. Fifteen views at 256 by 256:

  | View | Pins |
  |---|---|
  | `full`, `quarter`, `gibbous-512` | the 1K and 512 maps, their scale and tint, the law at 7°, 50° and 90°, the relief's shading |
  | `libration` | the orientation, the seen maps' edge at 7.5° and -6.5°, a tilted Sun |
  | `terminator` | a disc of 900 px: the shadow map, soft shadows, four rays along the terminator |
  | `limb` | a disc of 1,400 px at the south limb in grazing light: the displaced limb |
  | `crescent` | 150°: the gain, the horns |
  | `earthshine` | 165° exposed for the night side: Earth's light, its tint, its direction |
  | `eclipse-partial` | the penumbra's lens and `refractedSunlight` over a model air in closed form |
  | `eclipse-total` | `typicalUmbra`, the pass' default |
  | `small` | a disc of 20 px: coverage and the mip levels |
  | `horizon` | the air's table (Bennett, Kasten and Young, in closed form): the squeeze, each ray's dimming and reddening, the horizon's cut, a background behind |
  | `daylight` | the Moon by day over a sky of thousands of cd/m² |
  | `plain-linear`, `quarter-linear` | the linear, premultiplied layer in rgba16float, without and with maps |

  The air and the umbra's air are closed forms in the test file, so the views do not move with dunstkreis' atmosphere.
  A view counts once the pass draws it alike twice in a row: its first frames come from the pipeline for every frame,
  the later ones from the one fixed to the frame's flags, made in the background, and nothing tells a caller when it
  takes over. Stable in three runs. Display views compare RGB only, the linear layer all four channels: the alpha
  behind a tone mapped picture is what `work/sh-freeze` changes, and comparing it here would break at the merge. Once
  that commit is in, `compared()` in `reference.ts` can take the alpha too.
- **The law's values**: `ngReflectance` on the GPU against the script's copy at 14 angles; the table against the
  script; the drawn disc at five phases, golden; five golden sums in doubles; ROLO and Allen as windows.
- **The brightness test** that pinned 0.12 now reads the constant, and the earthshine's level is a ratio (Earth's
  center stands a degree off the line of sight, which the surge shows: 0.87 of the peak).

Not pinned by any view or test still: the roughness maps and their noise, the shimmer, `nightVision`, BC1, the
detail strip, `filter` other than the default, heights above the ground, `umbraLightAt`, `planShadows` and
`shadowsHold` by value. CI still runs no GPU test (there is no GPU there); the CPU tests of the law, the table and the
measured Moon run in CI.

## 7. Passed by (ng-053, ng-054, ng-051)

- `dist/index.js` is 177.9 KB now (175.1): the table and the gain.
- The first frames of a pass come from another pipeline than the later ones and differ in their last bits (the
  references had to wait for it): one more reason for the freeze to give the pass a way to say it is settled, or to
  make `createMoonPass` await the fixed pipeline of the default flags.
- For ng-054: the meaning of `MOON_GEOMETRIC_ALBEDO` is settled here (at 0°, with the surge) and `meanLuminance`'s
  `geometricAlbedo` means the same. `phaseLaw` is now a law the package itself no longer uses: the freeze should say
  whether it stays (the site's figures need it) or whether `discLaw` is exported beside or in place of it.
- For ng-051: section 5's numbers; the level moved by 0.3 stops with the albedo.
- Not rerun: the dispatch box, the 1,303 px anomaly, `encode`'s CPU time, the tarball.

## 8. The text

- **Chapter** (`nachtgestirn.mdx`): the geometric albedo's paragraph (16% at the surge's peak, the two sources, the
  sheet's 0.12 named for what it is, 6,400 cd/m² at the peak and about 4,300 for a full Moon); ROLO's "more than six
  years"; the thin crescent's paragraph (the model a stop and three under Allen, the gain, the meter on the pass'
  law, "nobody has measured" gone); earthshine against the Moon's light (almost forty times, almost three times as
  bright), the night side at 0.7 cd/m², almost nine stops under the crescent beside it (the old "thirteen" was
  against a full Moon's luminance); moonlight a quarter of a lux, a five hundred thousandth.
- **Glossary**: geometric albedo 0.16 for the Moon, with its surge.
- **Fig. phases' experiment** (ng Fig. phases): "three quarters of a stop under Allen, held there".
- **README**: the level, the gain, what the meter follows, the tests and `pnpm reference`.
- **`FACTS.md`**: eleven rows corrected and dated, one added.
- Left as they are and still true: "within a fifth of a stop" of ROLO (now also in absolute light, +0.03 to +0.21),
  "around 14, looney 11" (`moonEV100(7, 1)` = 14.0), "some 15 lux" for a full Earth (until Q-89).

**The pages.** On a dev server of the work tree (port 4337, stopped again), Playwright's Chromium on Vulkan (amd
rdna-3), over Berlin at the full Moon of November 24, 2026, 22:00 UTC and at the crescent of November 12, 16:30 UTC,
each page scrolled through: `/nachtgestirn/` with 20 canvases, `/sternenheer/` with 14, `/moep` with 1. No exception,
no console error, no failed request, no WebGPU message on any of the six loads. The Moon figure meters EV100 13.7 at
that full Moon, inside the 13.3 to 14.3 the site's own test asks for. The hero's exposure did not move: EV100 -0.5 at
the full Moon and -0.1 at the crescent, on the owner's server with the code from before and on mine alike. At 6.4° of
phase the Moon's lux moved by a hundredth of a stop; the hero would show the change only within 5° of opposition, by
up to 0.4 stops of moonlight. Screens: `S/ng-harden/page-*.png`.

## 9. Tasks

Done: ng-047, ng-048, ng-050, ng-052 (but for CI, which has no GPU). Pictures made for ng-049 (Q-89) and ng-051
(Q-90); both stay open with the owner. Left: ng-051's table and single default, ng-053, ng-054. To tick in
`tasks/nachtgestirn.md` by the caller.

## 10. Questions

The caller can decide (my recommendation first):

- **C1. The thin crescent's gain stays.** Recommended: it puts the disc where the one law for that range has it, and
  the meter and Q-89's pictures stand on it. Against: it rests on Allen's law past 97°, whose measurements I did not
  reach, and it makes "Hapke 2012" in the package a model with one departure, said in the snippet's header, the README
  and the chapter.
- **C2. `phaseLaw` in the freeze**: keep it as Allen's law and export `discLaw` beside it. The site's two figures
  need Allen's; a renderer that lights something by the Moon wants the disc's.
- **C3. The references' alpha**: compare it in the display views once `work/sh-freeze`'s coverage commit is merged,
  then `pnpm reference --force`.
- **C4. dunstkreis' README**, "some 0.3 lux at full Moon": leave.

Only the owner:

- **Q-89.** Earth's albedo 0.434 or 0.24: pictures above, recommendation 0.24 with Lambert's law.
- **Q-90.** The umbra's default: pictures above, recommendation two stops darker, reached through `cloudsKm`, and one
  default table.
