# nachtgestirn before 1.0: correctness, state of the art, quality, scale, tests, sources

Study of `@himmelszelt/nachtgestirn`, 2026-11-29, on the working tree at 0e2ca69, before its freeze pass
(`2026-11-29-nachtgestirn-freeze-plan.md`). Read and report only: no source file was changed. Every statement carries
its origin: **read** (in the named source, opened during this work), **derived** (computed here from formulas),
**measured** (here, by running the built `dist`), **recalled** (from memory, not checked: a pointer, not a fact), or
**read via search** (a search tool's summary of a page I could not open myself: weaker than read).

Run, not quoted: the package's `dist` under Dawn (RADV, RX 7900 XT) under the GPU lock, the GPU idle before (0 to 4 %):
a bench of 45 cases, 7 rounds of 40 frames each after warm up, medians, the passes timed by timestamp queries with
quantization off; 25 pictures rendered through the pass for the defects named in the task; `pnpm test:gpu` (30 passed);
`npm pack --dry-run`; one-function imports bundled and minified by rolldown. On the CPU: Hapke's 2012 model written
again from the book's formulas and integrated over the disc (400x400 points) against ROLO and Allen; the umbra's table
over dunstkreis' default air of today; the air's table from 1 m to 408 km against dunstkreis' own `liftedDirection`;
the Moon's and earthlight's colors through the CIE's matching functions; the color map's values at 13 named places.
Scripts, numbers and pictures are in
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/ng-sota/` (`hapke.mjs`,
`cpu.mjs`, `cpu2.mjs`, `color.mjs`, `albedo.mjs`, `bench.mjs`, `bench.json`, `render.mjs`, `pics/*.png`), which a
reboot clears.

Not done: no run in Chromium (decode times and RADV's shader statistics are quoted from `FACTS.md`, not rerun); the
chapter's figures were not opened in the owner's server, the pass was rendered directly instead; Hapke's book, Link's
book, Kieffer and Stone's paper, Thejll's and Yapo and Cutler's were not opened, only their abstracts or the package's
own copies of their numbers; Mallama's page of eclipse magnitudes gave a 404.

Severity: **wrong** (a number or a picture is off by more than an eye or a meter forgives), **weak** (right in kind,
short in degree, or unproven), **missing**, **fine**. Size: S under an hour, M half a day, L more. Errors in stops,
log2 of the ratio; 0.1 stops is 7 %.

## Verdicts

| Criterion | Verdict | In one line |
|---|---|---|
| Correctness | **not yet** | The law, its constants, the geometry, the colors and the air hold. Three levels do not: the disc is 0.36 stops under the measured Moon at every phase one sees, earthshine is about a stop over the measured Earth, and a crescent past 150° falls stops under the only law there is |
| State of the art | **ahead** | No renderer read here has Hapke's 2012 model, marched soft shadows, a displaced limb, an integrated umbra or per-ray air. The gaps are in data newer than the constants, not in method |
| Quality | **good** | 25 rendered views from 9 to 5,200 px show no aliasing, acne, banding or seams. Module scope defeats tree-shaking (26 KB for `phaseLaw`) |
| Scalability | **good, three known costs** | 0.03 ms for a Moon in a sky at 1080p, under 1 ms filling 2160p. The whole target is dispatched, `encode` costs more CPU than the pass costs GPU, and the README's air recipe costs 3 ms a frame |
| Tests | **weak** | 30 pass. One GPU test renders, at 64 px, without maps; CI runs none of the GPU tests; no reference picture exists; the brightness test pins the level finding 1 calls wrong |
| Sources | **good, two to renew** | Every constant traces to a source that says it. Two sources are themselves superseded: the fact sheet's 0.434, and 0.12 as the albedo at a phase angle of 0 |

## Ranked findings

| # | Sev. | Finding | Proof | Fix, size | API |
|---|---|---|---|---|---|
| 1 | wrong | The disc is 0.36 stops (22 %) darker than the measured Moon from 1.5° to 60°, 0.2 to 0.3 to 120°. The map is scaled so the disc averages 0.12 at a phase angle of exactly 0, where the law's surge peaks; 0.12 is the albedo without the surge | derived: disc integral of the law against ROLO's absolute reflectance, section 1.1; NASA's own sheet lists V(1,0) -0.08, an albedo of 0.16 (read) | Scale to 0.155 to 0.16 at 0° (one constant and the default of `geometricAlbedo`), tests and FACTS rows after. S, pictures move by 0.4 stops | yes: what `MOON_GEOMETRIC_ALBEDO` and `geometricAlbedo` mean |
| 2 | wrong | The sky's moonlight and the disc disagree: `moonIlluminance`, `meanLuminance`, `moonEV100` are Allen's law over 0.12, the disc is Hapke's. The disc is 0.35 to 0.49 stops under them from 5° to 60° | derived, section 1.1: 0.200 lux drawn against 0.265 metered at 7° | With 1 fixed, within 0.1 stops to 120°. Better: the meter follows the disc (ROLO to 97°, the law's integral as a table beyond). S to M | yes: freeze plan risk 7, now measured |
| 3 | wrong | Earthshine is 0.9 to 1.4 stops too bright. 0.434 is a V(1,0) extrapolated from EPOXI at 57.7° with a model since found in error; the newest work gives 0.226 in V, 0.242 visual, and two lines of measurement agree on it | read: Mallama and Hilton 2018; Robinson 2026 (PSJ 7, 12); section 1.3 | `EARTH_GEOMETRIC_ALBEDO` 0.24 with Lambert's phase, or Robinson's two-number fit. S | yes: a constant's value; Q-28 reopens (owner) |
| 4 | weak | Past 120° the law falls away from Allen: 1.1 stops under at 150°, 3.0 at 165°, 4.6 at 170°; the meter still exposes by Allen, so a thin crescent comes out dark, with its horns cut short | derived, section 1.1; picture `pics/11-crescent175-ev6.png` | A gain over the phase angle past 120° that holds the disc's integral on the meter's law. S to M, with pictures | no |
| 5 | weak | The umbra is at the bright end: 9.9 mag under the full Moon at the 2028 eclipse's middle, 11.0 on the axis, where a standard prediction and one measurement sit 1.1 to 1.5 mag fainter. The two tables the package has disagree by 2.7 stops on the axis | measured and read via search, section 1.4 | Hold the default table against observed mid-eclipse magnitudes; one default, not two. M | yes: the default of `refracted`, risk 9 |
| 6 | weak | Earth's shadow takes the Sun as an evenly bright disc: the penumbra's inner part, lit by the Sun's limb alone, is up to a stop too bright and not reddened. The air's ring is counted twice in the penumbra, by at most 2 % | read (`moon.comp.wgsl:349`, `umbra.ts`), derived | Limb darkening in `ngEarthShadow` and in `refractedSunlight` (dunstkreis has the law); N13's effective radius set to the table's `topKm`. M | no, if N13 is done as planned |
| 7 | missing | No reference picture, no test that draws with maps, shadows, displacement, an eclipse or a background; CI runs no GPU test | read (`tests/`, `ci.yml`), section 4 | Reference pictures as dunstkreis' `tests/reference.ts`, 8 to 10 views; a value test of the law on the CPU at fixed angles. M | no |
| 8 | weak | The pass dispatches the whole target: 0.07 to 0.12 ms at 2160p for a Moon of 20 px or for none at all, against 0.012 ms for its box | measured, section 3.2 | N7 as planned; skip the pass when the box is empty. M | yes, already N7 |
| 9 | weak | `encode` costs 0.12 to 0.16 ms of CPU every frame (1,250 rays of `planShadows`, three bind groups), more than the pass' 0.03 ms of GPU for a Moon in a sky | measured, section 3.2 | Plan in `update` and only when camera, Moon or Sun changed; cache the bind groups (ng-027). S, in the freeze's lifecycle step | no |
| 10 | weak | The README's and the chapter's air recipe traces dunstkreis' rays in callbacks: 2.6 to 3.0 ms per `refractionTable`, every frame the Moon moves. From dunstkreis' `airTable` the same table takes 0.04 ms | measured, section 3.2 | N6's air texture; until then the recipe reads `airAt(table, a)`. S, text | no |
| 11 | weak | The color map is NASA's picture, "optimized for aesthetics, not science" (read): highlands over maria come out 2.3 to 3.1 as drawn, and the hue between two maria differs by 20 % in blue over green | measured, section 1.2; recalled: measured normal albedos span about a factor of 2 | Hold the map's values against the WAC mosaic's own reflectance at a dozen places; a tone curve in `scripts/maps.mjs` if they differ. M | no (the mean stays) |
| 12 | weak | A one-function import pulls 26 KB minified (`phaseLaw` 26,039 B, `MOON_MAPS` 25,973 B) | measured | `/* @__PURE__ */` on the shader compositions, the default umbra lazy (ng-044), the URLs lazy (ng-040), as dunstkreis' hardening did. S | no |
| 13 | weak | 645 KB of the 1.43 MB tarball are roughness maps for a feature that is off by default and shows only past the 4K maps' texels | measured (`npm pack --dry-run`) | Ship the roughness on request like the 2K maps. S | yes: which files ship, risk 1 |
| 14 | weak | The umbra's numbers in the chapter and `FACTS.md` are of an older default air: the axis is now 7.6e-6 of the green and 3.0e-5 of the luminance (-15.0 stops), where the text has 1.0e-5 and -14.6 | measured, section 1.4 | Text and FACTS after 5. S | no |
| 15 | weak | The README's "within a fifth of a stop of ROLO" and "4,900 cd/m², as measured" hold for the curve's shape and for 0° only | derived, section 1.1 | Text after 1. S | no |
| 16 | missing | No `maps/LICENSE.md`; the notice that ships names NASA's studio and Rosenburg, not the camera team whose mosaic the color is | read (`maps/README.md`, svs.gsfc.nasa.gov/4720) | ng-038, with the credit "NASA/GSFC/Arizona State University" beside the studio's. S | no |
| 17 | fine | Hapke's model and Sato's constants as implemented; the Moon's color; earthlight's tint; the orientation; the air from 0 to 408 km; the heights' encoding; the shadows' reach | sections 1.1, 1.2, 1.5 | none | no |

Findings 1 to 3 are one decision: which measured level the Moon and the Earth are held to. They move every picture
with a Moon in it, the three constants are public, and N8 of the freeze plan makes earthshine a default, so they
belong before the freeze and before the reference pictures of finding 7 are taken.

## 1. Correctness

### 1.1 Hapke's law and the Moon's brightness

**What the package does (read).** `reflectance.wgsl`: Hapke's model in its 2012 form without coherent backscatter and
with porosity 1: single scattering by a two-lobed Henyey-Greenstein function, the shadow hiding surge
`BS0 / (1 + tan(g/2) / hS)`, multiple scattering by the H function in the 2002 approximation, the rough surface of
1984. One set of parameters for the whole Moon: w 0.3231, b 0.2366, c 0.3344, BS0 1.75, hS 0.05309, mean slope
23.657°. The law is then divided by its own value at normal incidence, emission and zero phase (`NG_H12_NORM`), and the
color map is scaled so its near side mean is 0.12 (`maps.ts:136`, `albedoScale = geometricAlbedo / meanReflectance`).

**The constants (derived, read).** Written again from the formulas, my copy gives a radiance factor of 0.18666 at
i = e = g = 0, whose inverse is 5.35743: `NG_H12_NORM` to the last digit. chi, the two exponents' factors, r0 and the
tangent follow from 23.657° and w as the file says. c follows from b by Hapke's hockey stick relation
(3.29 exp(-17.4 b²) - 0.908 = 0.334), which is how Sato's fit ties them. The fixed slope of 23.657°, the fixed
coherent backscatter and filling factor, 1° tiles and 70° N to 70° S are in the PDS readme of `WAC_HAPKEPARAMMAP`
(read via search; the same the chapter's FACTS row cites). The two branches of the roughness correction match the
book's cases i <= e and i > e (recalled against the 1984 paper's form, not opened).

**The disc over the phase angle (derived).** The law integrated over a sphere of even albedo, as disc-equivalent
reflectance A, so that the Moon's illuminance at Earth is A (R/d)² times the Sun's. "Package" is the law as normalized,
with a mean normal albedo of 0.12. ROLO is Kieffer and Stone's fit at 553.8 nm with the coefficients of the site's
`measured.ts`, in absolute terms, the libration and longitude terms left out. Allen is `phaseLaw` over 0.12, which is
what `moonIlluminance` returns.

| Phase angle | Package A | ROLO A | Allen A | Package to ROLO | Package to Allen | Lux at 384,400 km: drawn, ROLO, metered |
|---|---|---|---|---|---|---|
| 0° | 0.1192 | 0.1555 (carried on below 1.55°) | 0.1200 | -0.38 | -0.01 | 0.312, 0.407, 0.314 |
| 1.55° | 0.1035 | 0.1337 | 0.1156 | -0.37 | -0.16 | 0.271, 0.350, 0.302 |
| 5° | 0.0837 | 0.1072 | 0.1065 | -0.36 | -0.35 | 0.219, 0.280, 0.278 |
| 7° | 0.0766 | 0.0982 | 0.1015 | -0.36 | -0.41 | 0.200, 0.257, 0.265 |
| 10° | 0.0689 | 0.0885 | 0.0944 | -0.36 | -0.46 | 0.180, 0.232, 0.247 |
| 30° | 0.0422 | 0.0533 | 0.0583 | -0.34 | -0.47 | 0.110, 0.139, 0.153 |
| 60° | 0.0206 | 0.0253 | 0.0272 | -0.29 | -0.40 | 0.054, 0.066, 0.071 |
| 90° | 0.0088 | 0.0102 | 0.0109 | -0.22 | -0.31 | 0.0230, 0.0267, 0.0286 |
| 97° | 0.0069 | 0.0079 | 0.0085 | -0.19 | -0.29 | 0.0182, 0.0208, 0.0222 |
| 120° | 0.0026 | (0.0030, past its range) | 0.0032 | -0.19 | -0.28 | 0.0068, 0.0078, 0.0083 |
| 150° | 0.00025 | not valid | 0.00051 | | -1.06 | 0.00064, none, 0.00134 |
| 165° | 0.000019 | not valid | 0.00015 | | -3.00 | 0.000049, none, 0.00039 |
| 170° | 0.000004 | not valid | 0.00009 | | -4.58 | 0.000010, none, 0.00025 |

The shape is as the chapter says: against ROLO the law drifts by 0.19 stops from 1.55° to 97°. The level is not. The
package pins 0.12 at a phase angle of exactly 0, under a law whose surge more than doubles the single scattering there.
0.12 is the albedo that Allen's law, linear in magnitude and without a surge, extrapolates to (0.12 corresponds to
V(1,0) = +0.24 by the Sun's -26.74, derived; Allen's own +0.21). With the surge the Moon's albedo at 0° is about 0.16:
ROLO carried to 0° gives 0.1555 (derived), NASA's Moon sheet lists V(1,0) = -0.08 beside its 0.12 (read; -0.08 is an
albedo of 0.161, derived), and Sato's own parameters without the renormalization give 0.185 for the near side's
medians at 566 nm (derived). A real full Moon stands 5° to 7° from opposition: the package draws a disc of 3,100 to
3,400 cd/m² there, where ROLO and Allen have 4,000 to 4,350, and lights Earth with 0.20 to 0.22 lux for the standard
0.26 to 0.28. ROLO itself is taken to run 3 to 8 % low against newer models (read via search: LIME 3 to 5 % above it,
ACP 24, 3649; a reviewer's 3 to 8 % for SLIMM), so the gap is not smaller than stated.

**The fix.** Scaling the map to 0.158 at 0° lifts every row by 0.40 stops: then +0.02 to +0.21 against ROLO from 1.55°
to 97°, -0.06 to +0.12 against Allen to 120°. `MOON_GEOMETRIC_ALBEDO` either becomes that number, or stays 0.12 as the
meter's (Allen's) constant beside a second one for the disc: the freeze must say which. The GPU test's expectation
(`passes.spec.ts:213`, the center within 5 % of 0.12 E / π) and the FACTS rows on 4,900 cd/m² follow.

**The thin crescent (derived, recalled).** Past 120° the law's integral leaves Allen's. Sato's fit has no data there,
the weak forward lobe and the shadowing of a 24° surface take the grazing light away, and the crescent's horns end
some 60° from its middle at 175° (picture `pics/11-crescent175-ev6.png`). The chapter says nobody has measured how the
Moon fades there; Allen's law rests on Rougier's photometry, which reached about 150° (recalled, not checked), so at
150° the package is 1.1 stops under a measurement, not under a guess. Since `moonEV100` meters by Allen, a crescent of
165° is drawn 3 stops under what its own exposure expects.

**The opposition surge.** Shadow hiding alone, as Sato fitted it: coherent backscatter is held at zero in the fit and
in the package, which is consistent (read). From 5° to 0° the disc brightens by 0.51 stops, ROLO carried on by 0.54
(derived): the surge is right in size, only its top is pinned to the wrong number.

**Limb darkening.** None at full Moon, as measured: the disc of even albedo is 0.989 as bright at 0.9 radii as at
the center and 0.983 at 0.995 (derived; the GPU test pins 5 %), and the disc's integral at 0° is 0.993 of the normal albedo (derived).

### 1.2 The albedo map and the Moon's color

**What the map is (read, svs.gsfc.nasa.gov/4720).** The color of December 2025 is adapted from the LROC WAC Hapke
normalized mosaic, bands 643, 566 and 415 nm, "gamma corrected, white balanced, and range adjusted to better match
human vision"; the page calls its maps "optimized for aesthetics, not science" and says nothing of reflectance. Past
70° of latitude it is filled from LOLA's monochrome albedo. The package decodes it as sRGB and scales its near side
mean, 0.396, to the albedo. The mean I measure with the disc's own weights is 0.3976 (measured): the scale is right.

**Contrast (measured).** As drawn, in normal albedo with the mean at 0.12: Oceanus Procellarum 0.054, Mare
Tranquillitatis 0.057, Mare Serenitatis 0.074, the highlands near Descartes 0.168, Aristarchus 0.185, Proclus 0.212,
Tycho's floor 0.237. Highlands over maria 2.3 to 3.1. Photometry of the Moon gives maria about 0.07 to 0.10 and
highlands 0.11 to 0.18 on a mean of 0.12, a factor near 2 (recalled, Pohn and Wildey 1970, not opened). The map's
range may be stretched by a third; unproven without the source mosaic. Hue: blue over green is 0.90 in Mare
Serenitatis and 1.085 in Mare Tranquillitatis, a spread of 20 % where the mosaic's band ratios differ by about half
that (recalled). The titanium blue of Tranquillitatis is real, its strength is the artist's.

**The Moon's color (derived).** A reflectance rising as wavelength to the power 1.166 makes sunlight 0.27 mag redder
in B-V; through the CIE's matching functions that is 1.200, 1, 0.777 in linear sRGB over green. `MOON_COLOR` is 1.21,
1, 0.79: confirmed within 2 %. B-V 0.92 and 0.65 are Allen's (recalled; the chapter's FACTS row read them).

### 1.3 Earthshine

**What the package does (read).** `earthshineIlluminance`: 0.434 times Lambert's phase function times the Sun's
illuminance times (6371 / d)², 15.26 lux for a full Earth. The pass lights the Moon from Earth's center with the same
law as for sunlight, tinted by `NG_EARTHLIGHT`.

**What 0.434 is (read).** NASA's Earth sheet of 15 November 2024: "Geometric albedo 0.434", "Bond albedo 0.294",
"V(1,0) -3.99". The V(1,0) is Mallama et al. 2017's, "based upon an analysis of spectrophotometry from the EPOXI
spacecraft", carried to zero phase by a spline through Tinetti et al.'s modeled phase curve; "The V1(0) magnitude from
Mallama et al. corresponds to an albedo of 0.434 while that of Tinetti et al. [...] is 0.358" (Mallama and Hilton
2018, section 3.3, read in the arXiv PDF). So it is an extrapolation from observations at 57.7° to 76.6°, not a
measurement near full Earth, and the sheet's own pair of numbers shows the trouble: with Lambert's phase integral of
1.5, as the package uses it, an albedo of 0.434 means a spherical albedo of 0.65, more than twice the 0.294 printed
beside it (derived).

**What it should be (read).** Robinson, "Inferring and Interpreting the Visual Geometric Albedo and Phase Function of
Earth", Planetary Science Journal 7(1), 12 (2026), arXiv 2507.22258: from 531 earthshine measurements, DSCOVR, EPOXI,
Galileo and LCROSS, Earth's visual geometric albedo is 0.242 (+0.005, -0.004), 0.226 ± 0.004 in V, 0.277 in B, the
phase integral 1.22, the spherical albedo 0.294. On 0.434 it says the adopted spectral model had an azimuth error that
inflates the full phase, and that corrected models give "much nearer to 0.24"; on 0.367, the old sheet's value, that
it comes from Danjon's work without the Moon's opposition effect. It gives a two-number fit: a Henyey-Greenstein
function of 180° minus the phase angle with g = -0.33, scaled to 0.23 at full (read through a summarizing fetch: the
equation must be checked in the paper before it is coded).

**The package against it (derived).**

| Earth's phase (Moon's) | Package, lux | Robinson's fit | Lambert of Bond 0.297 | Mallama's own curve | Package over Robinson |
|---|---|---|---|---|---|
| 0° (new) | 15.26 | 8.09 | 6.96 | 15.26 | +0.92 stops |
| 30° (150°) | 13.44 | 6.18 | 6.13 | 13.25 | +1.12 |
| 60° (120°) | 9.29 | 3.54 | 4.24 | 8.19 | +1.39 |
| 90° (quarter) | 4.86 | 2.08 | 2.22 | 3.60 | +1.22 |

The third column is what the Big Bear earthshine program's apparent albedo of about 0.30 means for a Lambert sphere
(its definition read via search; the value recalled): an independent line that lands on Robinson's at 30°. The owner's
decision of 2026-11-28 followed the sheet as it reads, and the sheet reads so today. The evidence against it is a
dedicated paper published after the sheet's last edit, which names the sheet's number and its error.

**With finding 1 together.** A night side under a crescent of 150°: the package draws 0.49 cd/m²; with Earth at 0.24
and the Moon at 0.158 it is 0.36. The crescent beside it is 1.1 stops too dark (finding 4), so the contrast of
earthshine to crescent is off by about 1.5 stops today, the earthshine too visible.

**Color (read, derived).** "The earthlit dark side of the Moon is observed to be 0.150 ± 0.005 mag bluer in B-V than
the sunlit bright side" (Thejll et al. 2014, abstract via search). As a power law through the matching functions I get
0.912, 1.010, 1.158 at luminance 1; `NG_EARTHLIGHT` is 0.943, 1.005, 1.115: the same tint, 4 % weaker in blue,
within the method. It is applied to the night side against the day side, which is what was measured.

**Geometry.** Earth is taken as a point at its center; seen from the Moon it is 1.9° wide, so the surge is averaged
over phase angles up to about a degree in truth. At 1° the surge's term is 1.50 against 1.75 at 0° (derived): under
10 % in the light, far inside the factor above. The observer is taken on the ground (`moon.ts:354`), 0.06° off from
408 km: nothing.

### 1.4 Lunar eclipses

**The model (read).** Per point of the Moon: the share of the Sun's disc a sphere of 6,371 km leaves uncovered
(`ngLens`, two circles), plus a table over the distance from the shadow's axis. `refractedSunlight` fills the table
after Link: rings of air from 2 km (`cloudsKm`) to 80 km, each ray landing nearer the axis by the distance times its
deflection, dimmed by a double grazing transmittance, spread over the Sun's disc. Without a table the pass takes
`typicalUmbra`, hand-set.

**The table over today's default air (measured, 384,400 km, radii 4,600 and 8,200 km).**

| From the axis | Linear sRGB share | Luminance, stops | Red over green |
|---|---|---|---|
| 0 km | 1.17e-4, 7.6e-6, 0 | 3.0e-5, -15.0 | 15 |
| 2,000 | 2.0e-4, 3.2e-5, 6e-9 | 6.6e-5, -13.9 | 6.3 |
| 3,000 | 3.4e-4, 9.5e-5, 9.5e-6 | 1.4e-4, -12.8 | 3.6 |
| 4,000 | 6.2e-4, 3.5e-4, 2.1e-4 | 4.0e-4, -11.3 | 1.8 |
| 4,400 | 9.7e-4, 8.1e-4, 8.7e-4 | 8.5e-4, -10.2 | 1.2 |
| 4,600 | 3.3e-3, 3.2e-3, 3.5e-3 | 3.2e-3, -8.3 | 1.0 |

The grazing ray at the ground is turned by 1.245°, at 2 km by 0.95° (the chapter's 1.2° holds). Blue is exactly zero
inside 2,000 km: dunstkreis' matrix takes the deep red out of sRGB's gamut and the clamp leaves none, which is right
for sRGB and belongs to helldunkel's gamut mapping. The ozone's blue shows as blue over green of 1.07 to 1.13 in a band
from 4,400 to 4,700 km, where the direct light already returns: a tint, as the chapter says. The chapter's "a hundred
thousandth of the sunlight's green at the axis" is now 7.6e-6, and FACTS' luminance of -14.6 stops is -15.0: the air's
default changed under them (finding 14). The integral took 14 ms here with the air cached, not 200.

**Against observed eclipses (derived, read via search).** The table's mean over the disc: 4.1e-5 with the Moon on the
axis, 1.06e-4 at 2,135 km (New Year's Eve 2028), 2.5e-4 at 2,900 km: 11.0, 9.9 and 9.0 mag under the same Moon outside
the shadow, an eclipsed Moon of about -1.7 to -3.7. Mallama's page of computed magnitudes, which he gives as agreeing
with observations within half a magnitude, predicted -1.5 for 9 December 1992 (umbral magnitude 1.27, recalled), where
the package's table gives about -2.6; the eclipse of 15 May 2022 was measured at -0.8 ± 0.3 at its middle (Sky and
Telescope), where the table gives about -2.3. Both are via search summaries, and 2022 followed an eruption. The
direction is plausible all the same: `cloudsKm` 2 lets every ray above 2 km through clear air, where real limbs carry
cloud tops to 10 km and more. The chapter's own check, Yapo and Cutler's frames within half a stop, speaks for the
level; I could not weigh the two against each other. `umbraLight` is the dial; the question is the default.

**Two defaults.** `typicalUmbra` has 4.5e-6 of the luminance at the axis and 1.9e-4 at 4,500 km (measured): 2.7 stops
under the integral at the axis, about as much at the edge. A pass given `eclipse` without `refracted` draws an eclipse
six times darker than the site's figures.

**The penumbra (read, derived).** The uncovered share is an area: the Sun's limb darkening is left out. Just outside
the umbra only the limb shows, at about half the disc's mean brightness in green and redder, so the inner penumbra is
up to a stop too bright and too neutral, fading to no error at its outer edge. dunstkreis has the Sun's limb darkening
per channel for its solar eclipse.

**Double counting and the enlargement (read, derived).** The direct term lets sunlight pass above 6,371 km as if
there were no air; the table then adds the light of the rings from 2 to 80 km. `refractedSunlight`'s comment says it
"gives back what the pass' direct term counted for that ring"; the code subtracts nothing. In the penumbra the ring's
light is counted twice: the table holds 1.5 to 1.9 % of the sunlight from 5,200 to 6,000 km, so the error is under
2 %, invisible. N13 of the freeze plan (Earth's effective radius from sternzeit's enlarged radii) removes it exactly
when the radius the direct term blocks to is the height the table integrates to: Danjon's 1/85 is 75 km, `topKm` is
80. Say so in N13, or the two will be tuned apart.

**Danjon's scale.** Cited for the dust of volcanoes and left to `umbraLight`: fair. A mapping from L to a factor is
not offered and not needed.

### 1.5 The terminator, the orientation, the air, the height range

- **Shadows (read, measured).** 24 steps growing by 1.26 from three quarters of a texel reach 152 texels, 407 km on
  the 4K maps (derived; the comment's 450). The band ends 6.9° past the terminator; a peak of 10.8 km sees the Sun
  to 6.4° (derived). The march skips points where the Sun stands more than 25.8° up: crater walls reach 30° to 35°
  over short baselines (recalled), but at the 2.7 km texels of the 4K maps, and the 1.3 km of the 8K, slopes that
  steep over a whole texel are rare. No acne, no banding and no stairs in the views at 1,303, 2,600 and 5,200 px
  (`pics/16` to `18`). `NG_PEAK_SHARE` 0.5 is set by eye against photographs, said so in the code.
- **Orientation and libration (read).** Taken from the caller; the tests pin east on the right, the pole at the axis'
  angle minus the parallactic angle, and the libration at the center. The photo fit of the memory notes stands for the
  rest; not rerun.
- **The air over the disc (measured).** Through dunstkreis' default air of today from 1 m: the zenith lets 0.831 of
  the luminance through, 0.20 mag, a clear sea level night; 0.69 at 30°, 0.36 at 10°, 0.16 at 5°. Refraction 37.4' on
  the horizon. A disc with its lower limb on the horizon shows 0.83 as high as wide (the chapter's four fifths).
- **0 to 408 km (measured).** `refractionTable` and `liftedDirection` with dunstkreis' `refractionAngle` at 1 m, 1 km,
  10 km, 100 km and 408 km, the Moon from 3° over the geometric horizon to 0.3° under it: the lifted center agrees
  with dunstkreis' `liftedDirection(airTable, direction)` within 0.0001° in all 25 cases, the true altitude rises
  along every table, the bisection's 5° suffice. From 408 km the disc with its lower limb on the horizon shows 0.41 as
  high, 0.3° lower 0.275 (the chapter's quarter). The freeze plan's "recalled, not checked" is hereby checked.
  `shimmerOf` takes Kasten and Young's airmass and Bennett's bend from sea level whatever the height: it leaves with
  N3. Parallax and size are the caller's.

## 2. State of the art

**How others draw the Moon.**

| Renderer | Law | Relief | Earthshine, eclipse | Units | Origin |
|---|---|---|---|---|---|
| nachtgestirn | Hapke 2012, Sato's lunar fit | heights, marched soft shadows in a shadow map, displaced limb | both, the umbra integrated through a model air | lux and cd/m² | read |
| takram three-atmosphere `MoonNode` (WebGPU, 0.19) | Oren-Nayar, roughness 1 | the CGI Moon Kit's heights as a bump, faded at the limb | neither | the Sun's light times 2.5e-6 over the disc | read (source file) |
| Stellarium 25 | Oren-Nayar | a normal map | an Earth shadow uniform | not physical | read via search |
| Celestia | Lambert; Lommel-Seeliger and a lunar-Lambert blend discussed | none found | not found | not physical | read via search (a forum) |
| NASA SVS, Moon phase and libration 2025 | not stated | LOLA heights | not mentioned | frames, an EXR set | read (svs.gsfc.nasa.gov/5415) |
| Game engines' sky lights | a lit texture or a plain disc | none | none | an illuminance | recalled |

Nothing read here does more in any row. The closest in kind is takram's, which uses the same kit and stops at a bump
map with Oren-Nayar, the law the chapter shows to be a stop off at the quarters.

**Newer or better data.**

- **Earth's albedo and phase function: Robinson 2026.** Better and free to adopt: finding 3.
- **The Moon's irradiance: LIME (ACP 24, 3649, 2024), SLIMM.** ROLO's successors, 3 to 8 % above it (read via
  search). They do not change finding 1's direction and are not needed to fix it.
- **Sato's maps themselves** (1° tiles, 7 bands, 70° N to 70° S, PDS). The package takes one median for the whole
  Moon; highlands and maria differ in w and in their surge. A texture of 360 by 140 by five numbers is small. Whether
  an eye sees the difference is unshown; the law's signature (freeze plan risk 2) is what it would break. After 1.0.
- **The WAC Hapke normalized mosaic**, the kit's source, in reflectance: the calibration finding 11 asks for.
- **LOLA.** The kit's heights are LOLA's gridded products "as of spring 2019" at 64 pixels per degree (read), 5.6
  times finer than the 4K maps. SLDEM2015 (LOLA with Kaguya's terrain camera, 512 pixels per degree, 60° N to 60° S,
  public domain by the USGS' listing, credit to both teams; read via search) matters only past the site's 8K maps.
  No LOLA release of the 2020s that would change a 64 pixel per degree grid was found.
- **LOLA's 1,064 nm normal albedo** (recalled, Lucey et al. 2014): an absolute normal albedo at zero phase without
  shadows, poles included, at another wavelength. A second check for finding 11.
- **Kaguya's and Chang'e's albedo products.** JAXA asks for an acknowledgement (read via search); Chang'e's terms were
  not found. Neither is better than LROC's for this use.

**Licenses, read at the source unless marked.** NASA's media guidelines: its content is "generally not subject to
copyright in the United States", NASA "should be acknowledged as the source", no implied endorsement, third-party
material excluded. The kit's page asks for the credit "NASA's Scientific Visualization Studio" and names the color's
source as Arizona State University's mosaic. The PDS' roughness files: public domain (recalled; `assets.json` says so,
the PDS' own statement not opened). The mirror's files carry their hashes in `assets.json`.

## 3. Quality and scalability

### 3.1 Pictures

No reference pictures exist in the package, so I rendered 25 views through the built pass, tone mapped to rgba8unorm
(`pics/`): discs of 9, 20, 80, 160 and 440 px; full, gibbous, quarter, crescents of 150°, 165° and 175°; earthshine at
two exposures; a partial eclipse at two exposures and a total one with and without dither; the terminator at 160,
440, 1,303, 2,600 and 5,200 px; the limb at full Moon, in grazing light and at the pole; the edge of the seen maps
under the largest libration.

- **The limb.** Smooth at every size, the small discs included; no stairs in the 440 px disc magnified four times.
- **Texture filtering.** The limb and the pole at 2,600 px are sharp, without the smear of an isotropic level and
  without seams at the map's edge.
- **Shadows.** No acne, no bands; craters' shadows keep their shape from 160 to 5,200 px.
- **The eclipse.** The edge of the umbra is a smooth ramp, the total phase shows no banding in 8 bits without dither.
  It is more orange than copper under the Neutral curve at EV 1, the level of finding 5.
- **Earthshine.** Clean, no noise (there is no stochastic term in the pass).
- **The thin crescent.** At 175° a hairline with shortened horns, finding 4.
- **The seen maps.** At a libration of 8° and -6.8° no edge of the fill shows.
- Dark dashes along the limb near the pole at 30° (`pics/21`) are shadowed crater floors or the facing clamp
  (`NG_FACING`); I could not tell which. Minor.

### 3.2 Cost and memory (measured, Dawn, idle GPU, medians of 7 rounds)

| Target, disc on screen, maps | Defaults, ms | Everything on, ms | Pass' own memory |
|---|---|---|---|
| 1080p, 9 to 80 px, 512 | 0.033 to 0.034 | 0.043 (20 px) | 0 |
| 1080p, 160 px, 512 | 0.046 | 0.130 | 0.13 MiB |
| 1080p, 325 px, 1K | 0.063 | 0.196 | 0.5 MiB |
| 1080p, 650 px, 4K | 0.105 | 0.231 | 1.5 MiB |
| 1080p, 1,000 px, 4K | 0.216 | 0.373 | 6 MiB |
| 1080p, 1,303 px, 4K | 0.550 | | 6 MiB |
| 1080p, 2,600 px, 4K | 0.203 | 0.157 | 9 MiB |
| 1080p, 1440p, 2160p, the disc as tall as the target, 4K | 0.47, 0.59, 0.96 | | 6 MiB |
| 1080p, 1440p, 2160p, 20 px | 0.023, 0.037, 0.071 | | 0 |
| 1080p, 2160p, the Moon behind the camera | 0.032, 0.116 | | 0 |
| A target the size of the disc's box: 9, 20, 80, 160, 325 px | 0.009, 0.013, 0.018, 0.028, 0.045 | | |

Two instances of one case differ by up to 30 % at these sizes (0.023 and 0.034 for the same 20 px disc), so only
factors count.

- **The whole target.** A Moon of 20 px costs what the target has in pixels: 0.07 to 0.12 ms at 2160p, with or
  without a Moon in view. Its box costs 0.013 ms. A bounded dispatch saves four fifths of the pass at 2160p, all of
  it for an empty frame, and about 0.02 ms at 1080p.
- **The 1,303 px anomaly (ng-028) is real on an idle GPU**: 0.55 ms, 2.5 times the 1,000 px disc and 2.7 times the
  2,600 px one. It is where the 4K maps are near one texel to a pixel, displacement is on and the terminator band
  takes four rays.
- **Rays.** At 650 px: 0.055 ms with one ray everywhere, 0.105 with four along the terminator (the default), 0.150
  with four everywhere, 0.63 with sixteen. No shadows 0.075, no relief 0.045.
- **The shadow map.** Remade when the Sun moves: 0.035 ms at 160 px, 0.05 at 325, 0.11 at 650, 0.40 from 1,303 on.
  It is rgba8unorm for one channel, 4 bytes a texel, up to 16 MiB by the default budget.
- **Maps on the GPU.** 2 MiB for the 512 set, 8 for 1K, 128 for 4K, of which the relief in rgba16float is two
  thirds. `createMoonMaps` blocks for 17 ms the first time (its pipelines) and 8 ms for 1K, 37 ms for 4K after
  (measured under Dawn with decoded bytes; the freeze plan's N14 asked): small enough to stay synchronous.
- **CPU.** `update` 0.006 ms. `encode` 0.16 ms with shadows, 0.12 ms for a 20 px disc that needs none, recorded and
  not submitted: `planShadows` casts 1,250 rays and three bind groups are made, every frame, changed or not.
  `refractionTable` with dunstkreis' traced `refractionAngle` and `airTransmittance` as the README and the chapter
  show it: 2.6 to 3.0 ms a call. The same from `airTable` and `airAt`: 0.04 ms, the table itself 9 ms once per height.
- **Bytes.** The tarball is 1,434,787 B, 1,634,453 unpacked, 21 files: maps 1,341,456 B, of which roughness 645,260;
  `dist/index.js` 175,137. Decode and upload in a browser are in FACTS (1K: 7.4 + 5.5 ms; 4K: 80 + 33 ms), not rerun.
- **Tree-shaking.** One function imported and minified: `phaseLaw` 26,039 B, `moonOrientation` 26,857,
  `refractedSunlight` 26,655, `MOON_MAPS` 25,973; `createMoonPass` 126,789.

## 4. Tests and sources

**What the tests pin (read, run: 30 passed, 10 of them only with a GPU).** The orientation's conventions; the meter's
numbers; the air table's span, horizon and lift against Bennett from the ground; every shader compiling from its
declared fragments; the uniforms' layout; one render at 64 px without maps: the full Moon's center within 5 % of
0.12 E / π, the limb as bright, the colors under three white balances, earthshine's level and tint, the squeeze by a
made-up refraction, per-ray transmittance, the quarter against Allen under both laws within windows of 10 %.

**What would get through.**

- Any change to the law's constants that keeps the center at normal incidence and the quarter within 0.76 to 0.86 of
  Allen: there is no value test of `ngReflectance` at fixed angles against a CPU copy.
- Everything that needs maps: decoding LOLA's two bytes, the slopes' signs, the mip levels' maxima, BC1, the color's
  scale and tint, the anisotropic and B-spline paths, the detail strip.
- The shadow map, the displaced limb, the roughness, the shimmer at run time, the eclipse's shading, the background's
  compositing and tone mapping, alpha as coverage.
- `refractedSunlight`, `typicalUmbra`, `umbraLightAt` (ng-030), `planShadows`, `shadowsHold` (ng-029): no value test.
- Heights above the ground: nothing above 10 km.
- The public surface: no snapshot (planned in the freeze).
- CI runs `pnpm test` without `NACHTGESTIRN_GPU`: the ten GPU tests are skipped there. The site's four Playwright
  tests of the chapter need the dev server and WebGPU and check for errors, not pictures.
- The brightness test holds the level finding 1 calls wrong: it must move with the fix, not block it.

**Citations.** Each checked against what the source says where I could reach it.

| Claim | Source cited | Does it say so |
|---|---|---|
| Hapke 2012 with Sato's parameters, the slope fixed at 23.657°, 1° tiles | hapke2012, hapke1984, sato2014 | yes for the fixed values and tiles (PDS readme via search); the medians are the package's own reduction of the maps |
| ROLO from 1.55° to 97°, "over a thousand nights" | kieffer2005 | the range yes (recalled; FACTS read the abstract); FACTS has "over 1000 observations per wavelength", which is not nights: reword |
| Within a fifth of a stop of ROLO | README, chapter | in shape only, each curve over its own value at 0°; in level 0.19 to 0.38 under (finding 15) |
| Geometric albedo 0.12 | nssdc | yes; the same sheet's V(1,0) -0.08 is 0.16 |
| Earth's geometric albedo 0.434 | nssdc | yes; superseded (finding 3) |
| Earthshine's phase law | vandehulst1980 | the Lambert sphere's phase function is older than the book (recalled); harmless, Jensen cites it the same way |
| Night side 0.15 mag bluer | thejll2014 | yes (abstract via search) |
| The umbra after Link | link1969 | not opened |
| Within half a stop of Yapo and Cutler's photographs | yapo2009 | the site's own measurement, not rerun |
| The maps, their bands, 100,000 images, December 2025 | svs4720 | yes (read) |
| Heights from 9.2 km under to 10.8 km over | smith2010 | not opened |
| Roughness: median slope over 57 m, Hurst exponent | rosenburg2011 | not opened; the file names in `assets.json` match |
| Allen's phase law, B-V 0.92 and 0.65 | cox2000 | not opened; no URL in the reference |
| "How fast the Moon fades there, nobody has measured" | none | Rougier measured to about 150° (recalled): soften, or cite |

Uncited in the code: Allen's law in `orientation.ts` names Allen without the edition; Kasten and Young, and Bennett,
in `moon.ts` by name only. In the package's README the sources are named in prose without links: the chapter carries
them.

**Third-party notices.** `maps/README.md` ships and credits NASA's studio and Rosenburg et al. with the PDS. Missing:
a `maps/LICENSE.md` (ng-038), the camera team's credit, and a line in the package's `LICENSE` or README that the maps
are not MIT.

## 5. For the freeze plan

The approved plan stands. Four things should enter it before the pass starts:

1. **The levels (findings 1 to 3).** The values and meanings of `MOON_GEOMETRIC_ALBEDO`, `createMoonMaps`'
   `geometricAlbedo` and `EARTH_GEOMETRIC_ALBEDO`, and what `moonIlluminance`, `meanLuminance`, `phaseLaw` and
   `moonEV100` follow. Risk 7 proposed to "test it against the disc's integral": the integral is in section 1.1, and
   the two differ by up to half a stop. N8 makes `earthshine: "auto"` the default, so Earth's albedo becomes a default
   picture.
2. **N13 with `topKm`.** The effective radius the direct term blocks to and the height `refractedSunlight` integrates
   to are one number, or the ring is counted twice or not at all.
3. **One default umbra.** N10 unexports `typicalUmbra` and keeps it as the default: it is 2.7 stops under the
   integral. Bake the integral over the default air at the mean distance, at the level finding 5 settles, as the
   default table.
4. **What ships (finding 13).** If the roughness leaves the tarball, `MOON_ROUGHNESS`' "shipped" keys change before
   the file names freeze (risk 1).

Already covered by the plan and confirmed by measurement: N7's box (finding 8), the plan in `update` (finding 9),
N6's air texture (finding 10), N14 staying synchronous, the height range.

## 6. Questions

**The caller can decide by recommendation.**

1. The disc's level: 0.158 at 0°, and `MOON_GEOMETRIC_ALBEDO` renamed in meaning to "at zero phase, with the surge",
   the meter following the disc. Recommended. It moves every Moon by 0.4 stops; the figures meter by `moonEV100`, so
   on screen the Moon gets brighter by that much.
2. The crescent past 120°: a gain that holds the integral on the meter's law. Recommended, after pictures.
3. The roughness maps out of the tarball. Recommended.
4. Reference pictures for nachtgestirn in the hardening pass, taken after 1 to 3 are settled. Recommended.

**Only the owner.**

1. Q-28 again: Earth's albedo 0.434 by the fact sheet, or 0.24 by Robinson 2026, which names the sheet's number as an
   error. Earthshine halves. Pictures to judge by: the chapter's earthshine figure at both values, to be made by
   whoever takes the fix; mine of today's level are `pics/09-crescent165-earthshine-ev9.png` and
   `pics/10-crescent165-earthshine-ev1.png` in the folder above.
2. The umbra's default level: clear air above 2 km as now, which matched Yapo and Cutler's frames, or one to two
   stops darker, where the two observed magnitudes I found sit. Today's look: `pics/14-eclipse-total-ev1.png`,
   `pics/13-eclipse-partial-ev4.png`.
