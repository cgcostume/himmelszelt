# dunstkreis against the state of the art

Review for the "state of the art" criterion of `@himmelszelt/dunstkreis`, 2026-11-29, on the working tree over 2a62e4e
on the day its API was frozen, while another agent was hardening the package: line numbers are of that moment and may
have moved. Read and report only: no source was changed. Every statement carries its origin: **read** (in the named
source, opened during this work), **computed** (here, by running the package or its formulas against a reference), or
**recalled** (from memory, not checked; treat as a pointer, not as a fact).

Run, not quoted: the package's `dist` under Dawn (RADV, RX 7900 XT) under the GPU lock, its sky-view table read back
for seven Suns from 30° up to 12° down; a Monte Carlo reference of the same model written for this review, on the CPU
in double precision (the view ray marched, every order beyond the first by random walks with next-event estimation
and null collisions, tallied by order, 20,000 walks per direction and wavelength, 200,000 at -12°); Hillaire's
multiple scattering term again on the CPU without tables, with 8x8 to 32x32 directions; the CPU air functions of
`dist`; the package's GPU tests (116 passed, 1 failed: `tests/surface.spec.ts:39`, the declarations' snapshot, the
hardening agent's work in progress, not looked into). Scripts and outputs are in
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/dk-sota/` (`gpu.mjs`,
`mc.mjs`, `compare.mjs`, `hillaire.mjs`, `consts.mjs`, `solar.mjs`, `mc.json`, `mc12.json`, `hillaire.txt`,
`hillaire2.txt`), which a reboot clears.

Verdicts: **at** the state of the art for what the package promises; **ahead** of what engines ship; **inside** (a
correction inside: pictures change, the API does not); **additive** (can come after 1.0 without a break);
**breaks** (only if it matters much); **text** (words only). Priorities: P0 before 1.0, P1 soon after, P2 some day.
Errors are in stops, log2 of the ratio to the reference; 0.1 stops is 7 %, about what an eye sees side by side.

## Ranked findings

| # | Part | Finding | Gap, and who sees it | Verdict | Priority |
|---|---|---|---|---|---|
| 1 | Multiple scattering, deep twilight | The table sums second-order light over 8x8 directions (`multiscattering.comp.wgsl:16`), Hillaire's own count. With the Sun 9° and more below the horizon the light left is a thin band on the solar horizon, and 64 directions miss most of it | Against the reference, straight rays: the zenith 0.2 stops dark at -6°, 1.4 at -9°, 2.8 to 3.6 at -12°; 22° up opposite the Sun 0.9, 2.5 and 3.9 to 4.1. The glow towards the Sun stays within 0.2. Nautical twilight goes black overhead two to three degrees early; the sky's light on ground and clouds falls with it | inside: 16x16 directions bring the zenith to 0.2 stops at -9°, 24x24 to 0.1 to 0.2, for about 3 and 6 ms once per model in place of 0.7 | P0 |
| 2 | Default aerosols | 3e-3 per km over 1.2 km, the same at every wavelength (`model.ts:122-128`): an optical depth of 0.004, a visual range of 232 km, a Sun on the horizon of 3,600 lux and 35,000 lux at 5°. No helper from an optical depth, an Ångström exponent or a visual range | Air cleaner than any real day by a factor of 10 to 30: the horizon too blue and too sharp, the low Sun about a stop too bright and too yellow, the aureole some 50 times fainter than a measured clear day's. Everyone sees a sunset | additive: `aerosols({ opticalDepth, angstrom, scaleHeightKm })`; the default itself is the owner's call, with pictures | P1 |
| 3 | Night | No airglow, no zodiacal light, no light pollution: without the Moon the sky falls with the Sun and has no floor | The natural zenith is about 2e-4 cd/m², two thirds of it airglow, a quarter zodiacal light; sternenheer's starlight carries the rest. A long exposure of a moonless night shows black between the stars. Q-57 declined the ground's light, not the sky's own glow | additive: a van Rhijn layer of a given luminance | P2 |
| 4 | Rayleigh column | Bruneton's 1.24062e-3 / λ⁴ per km over 8 km (`spectral.ts:42`) | 9 to 13 % more optical depth than Bodhaine et al. 1999 at the four wavelengths: the sky some 0.15 stops bright, nobody sees it | inside (a constant) or text | P2 |
| 5 | Refraction at the horizon | One scale height of 8 km for the refractivity (`common.wgsl:67`) | 37.4' at the horizon for Bennett's 34.5', within 3 % above 1°; the Sun on the horizon 0.80 as high as wide for the textbook's 0.83. The sunset 10 to 20 s late | at, ahead of every engine; a lapse rate would be additive | P2 |
| 6 | From above the air | Per-pixel march, 0.64 ms at "low", 0.92 at "medium", 1.79 at "ultra" at 1080p (freeze report) | 3 to 9 times the lookup from the ground; over the frame's budget of 1 ms above "low". Unreal says to switch its fast tables off from space, Bevy offers a raymarched mode: nobody has a table there | at; additive: half resolution with a depth-aware upsample, or the march ended at the limb's far side | P2 |
| 7 | Aureole's cost | Marched per pixel within 20° of Sun and Moon; 0.57 ms at 1440p with a 45° field (raster benchmark) | The largest cost left in the pass. The 32x512 table is within 1 display step (aureole report) | additive, as planned (dk-035) | P1 |
| 8 | Volumetric shadows | The aerial volume takes all air as lit but for the planet's shadow; the README's difference of two lookups is the only handle | No crepuscular rays, no dark air under a cloud deck or in a valley. Unreal traces shadow maps per pixel, takram's three-atmosphere samples a shadow length epipolarly since April 2026 | additive: an occluder distance or a shadowed share per froxel | P2 |
| 9 | Limb darkening's comment | `sun.wgsl:82` says the law is within a hundredth of Allen's quadratic | True down to μ 0.4; 0.035 off at μ 0.2 and 0.08 at 0.1 | text | P2 |
| 10 | Solar illuminance | 128,000 lux (`model.ts:113`); the model's own spectrum under ȳ gives 132,600 | 0.05 stops | text, or inside | P2 |
| 11 | Wavelengths and color | Four, chosen and converted by a fit to sky spectra, 0.57 % mean and 1.6 % worst | Unreal, Bevy and takram compute three as RGB, 12 % mean by the package's own measure; Bruneton 2017 needs 15 for the same | ahead | none |
| 12 | Tables | Transmittance 256x64 by the true direction under refraction, multiple scattering 128x64 as log2, sky view 128x256 split at the bent horizon, altitudes in place of radii | Bevy 0.20: 256x128, 32x32, 400x200, 40/20/16 samples. By day the package is 0.01 to 0.09 stops dark against the reference, Hillaire's known bias | ahead by day | none |
| 13 | Sun's disc, corona, eclipse | Limb darkening per channel, supersampled rim, a disc squeezed by the air, corona, a solar eclipse through the march | No engine or web library read here has any of the last three | ahead | none |
| 14 | Moonlight | A second sky-view table, aureole and veil for the Moon | takram: "preliminary" since April 2026; Unreal two lights (recalled) | at | none |
| 15 | Metering | The whole sky's geometric mean, the view's reading beside it in the lights | A log average is what Reinhard's key and the engines' histogram meters reduce to; view-free is steadier, view-bound is what a camera does. Q-68 holds the choice | at | none |
| 16 | Polarization, mirages, green flash | Left out | Prague's model carries polarization; no real-time engine has any of the three | at | none |

One P0. It is the only place where the package is wrong by stops, the cause is a count and not the method, and the
correction moves every twilight picture and the golden values of `tests/tables.spec.ts`, so it belongs before the
reference pictures of 1.0 are taken.

## 1. Multiple scattering and twilight

**What dunstkreis does.** Hillaire's term as published: per texel of altitude and Sun angle, 64 directions spread
evenly over the sphere (`multiscattering.comp.wgsl:16, 100-107`), each marched in 40 even steps with the isotropic
phase function, the second order and the transfer factor summed and the series closed as `L2 / (1 - f)`
(`:110-121`). Its own additions: the table holds log2 of its values (`lut.wgsl:86`), 128x64 texels, one workgroup
per texel. The research notes measured the table's size and sample count against finer tables of the same method
(`research/README.md`), never the method against the transport equation.

**The reference, computed.** The default model with `refractivity: 0` and `aureole: false`, the observer at 10 m, per
unit of solar irradiance at each of the four wavelengths, at texels of the sky-view table: the zenith, 22° up towards
the Sun, at 90° from it and opposite it, and 4.2° up towards the Sun. Luminance through the package's matrix.

| Sun | zenith | 22° up, to the Sun | 22° up, 90° off | 22° up, opposite | 4° up, to the Sun | noise of the reference |
|---|---|---|---|---|---|---|
| 30° | -0.01 | -0.04 | -0.06 | -0.07 | -0.07 | under 0.1 % |
| 5° | -0.03 | -0.07 | -0.09 | -0.08 | -0.06 | under 0.1 % |
| 0° | -0.03 | -0.07 | -0.09 | -0.07 | -0.08 | 0.2 % |
| -3° | -0.05 | -0.08 | -0.10 | -0.11 | -0.09 | 0.5 % |
| -6° | -0.23 | -0.17 | -0.34 | -0.90 | -0.09 | 1 to 4 % |
| -9° | -1.40 | -0.63 | -1.66 | -2.50 | -0.10 | 3 to 19 % |
| -12° | -2.8 to -3.6 | -3.1 to -3.4 | -2.8 to -2.9 | -3.9 to -4.1 | -0.2 | 9 to 22 % at 200,000 walks |

Stops, the package's sky-view table against the reference; at -12° the two runs of the reference. By day the
package is 1 to 7 % dark, which is the bias Hillaire reports for his approximation (**recalled**, the paper's
comparison with a path tracer; his slides say it "will slowly diverge" as the phase function becomes anisotropic,
**read**). The absolute level of the reference is plausible: its zenith times π gives 2.9 lux at -6° and about
0.01 lux at -12°, against the 3.4 and 0.008 lux of the standard twilight tables (**recalled**).

**Where the light is lost, computed.** Hillaire's term again in double precision without tables, the view ray as in
the reference. With 8x8 directions it reproduces the package's multiple scattering within 2 % in eight of nine
cases, so the package is a faithful Hillaire and the table's filter is not the cause. In the ninth, 22° up towards
the Sun at -12°, the package is lower still, 0.16 of the reference for the replica's 0.28: the table's texels or the
30 steps of the view ray, not separated here. Multiple scattering as a share
of the reference's, at 580 and 440 nm:

| case | 8x8, as shipped | 12x12 | 16x16 | 24x24 | 32x32 | 32x32, true inner phase |
|---|---|---|---|---|---|---|
| Sun 30°, 22° up at 90° | 0.89, 0.88 | 0.92, 0.90 | 0.94, 0.90 | 0.95, 0.91 | 0.95, 0.91 | 0.95, 0.91 |
| Sun -6°, zenith | 0.60, 0.75 | 0.77, 0.85 | 0.89, 0.90 | 0.96, 0.91 | 0.96, 0.91 | 1.16, 1.06 |
| Sun -6°, opposite | 0.39, 0.56 | 0.47, 0.59 | 0.55, 0.62 | 0.62, 0.64 | 0.62, 0.64 | 0.76, 0.74 |
| Sun -9°, zenith | 0.31, 0.39 | 0.63, 0.68 | 0.85, 0.83 | 0.94, 0.86 | 0.93, 0.85 | 1.24, 1.12 |
| Sun -9°, opposite | 0.18, 0.19 | 0.30, 0.27 | 0.44, 0.33 | 0.54, 0.37 | 0.54, 0.37 | 0.72, 0.48 |
| Sun -12°, zenith (refined reference) | 0.14, 0.13 | | | | 0.91, 0.66 | 1.25, 0.90 |

More steps per direction change nothing (160 for 40: the same to three digits). So three things are mixed in the
shipped error and they separate cleanly:

- **The direction count, most of it.** Eight polar rings put no direction within 7° of the horizon, where the whole
  source of twilight's second order lies. 16x16 recovers the zenith to 0.2 stops at -9°, 24x24 is converged. This is
  a property of the published method's default, and every implementation with 64 directions has it: Bevy's
  `multiscattering_lut_dirs: 64` (**read**), Unreal's "high quality" 64 against its default of two (**read**,
  Hillaire's slides). With the workgroup of 64 the package already has, 256 directions are four per invocation.
- **The isotropic inner phase, a fifth to a third.** The first scattering towards a point in the shadow is at a small
  angle from the Sun, where Rayleigh's lobe is 1.5 times the isotropic one. Taking the true phase functions there
  costs nothing and stays independent of the view, but overshoots the zenith by 6 to 24 %: the transfer factor is
  still local. Not recommended without a second look.
- **What is inherent.** Opposite the Sun 0.37 to 0.54 of the reference is left at -9° with any count: the light
  there has crossed the whole sky, and a local series cannot know. That is 0.9 to 1.4 stops in Earth's shadow, the
  dark band under the Belt of Venus, which the package draws too dark and so too contrasty.

**State of the art.** Bruneton's 4D tables carry every order with its angular shape and are the more exact at
twilight (**recalled**, Bruneton 2017's evaluation of eight models); takram's three-atmosphere moved the other way
in April 2026, from the stepwise orders to Hillaire's table (**read**, its changelog). Haber, Magnor and Seidel 2005
is still the reference for twilight: neither single scattering nor diffusion describe it (**read**, a search's
summary of the paper). The Prague model (Wilkie et al. 2021) is fitted to a brute-force simulation and covers
post-sunset skies (**read**, its abstract); its lower bound, a Sun 4.2° down, is **recalled**. No later real-time
paper that repairs Hillaire's term for twilight was found in two searches. Planned in the package and still open:
Bruneton's table as another sky-view filler (decision 7 of the tasks file).

**With refraction, the default.** The reference has straight rays, so it cannot judge the bent sky. Measured, the
package's bent table over its straight one: 1.00 by day, 1.03 to 1.06 at 0°, at -6° 1.13 (440 nm) to 1.78 (630 nm)
at the zenith and 2.63 at 630 nm opposite the Sun, at -9° 1.14 to 2.02. Refraction carries red light deeper into
the shadow, and the dilution the owner chose to leave out (2026-10-02) would take part of it back; this review does
not reopen that. It bears on finding 1 only in this: at 440 nm the bent default is still 0.45 of the straight
reference at the zenith at -9°.

**Verdict.** Inside, P0: `DK_MS_DIRECTIONS` to 16 or 24, the table's cost from 0.7 ms to about 2.8 or 6.3 ms once
per model (**computed** from the README's figure, linear in the directions, not measured). Pictures by day move by
about 1.5 % (multiple scattering from 0.88 to 0.94 of the reference), twilight below -5° by up to 3 stops overhead.
`tests/tables.spec.ts`' three golden texels and gewoelk's references move with it.

## 2. The model of the air

**Rayleigh.** Bruneton's fit, 5.8e-3, 1.35e-2 and 3.31e-2 per km at 680, 550 and 440 nm over a scale height of 8 km
(`spectral.ts:42`, `model.ts:118`). The column's optical depth against Bodhaine et al. 1999 for 1013.25 hPa
(**computed** from their formula as **recalled**; Hansen and Travis 1974 agrees with it within 0.3 %): 0.0630 for
0.0558 at 630 nm, 0.0877 for 0.0782 at 580, 0.1467 for 0.1322 at 510, 0.2648 for 0.2426 at 440. 9 to 13 % too
much, more in the red: λ⁻⁴ leaves out the dispersion of the air's refractive index, and 8 km times the coefficient
is more than the real column. Every sky on Bruneton's numbers shares it (Hillaire, Unreal, Bevy, takram:
**recalled**). Nobody sees 0.15 stops; a model that claims physical units could take Bodhaine's column. P2.

**Aerosols.** Scattering 3e-3 per km, a single scattering albedo of 0.9, scale height 1.2 km, Cornette-Shanks with
g 0.8, no dependence on the wavelength (`model.ts:122-128`). **Computed**: optical depth 0.004, extinction on the
ground at 550 nm 0.0169 per km of which the aerosols are a fifth, Koschmieder's visual range 232 km; through
`lightThroughAir` the Sun at an apparent 0° gives 3,585 lux, at 5° 34,800, at 30° 97,100. Bruneton 2017 has 0.0053
and Hillaire 0.0048 (**recalled** constants), so all three are nearly aerosol-free, the package most of all. Real
air: 0.05 to 0.15 at 550 nm on a clear day over land, with an Ångström exponent near 1.3 (**recalled**); the
Prague model's range is a visibility of 20 to 131 km (**recalled**; its figures at 30 and 60 km **read**), so the
package's default lies outside the clear end of the one measured-data model in the field. The aureole report calls
20 times the default "a hazy day": at 0.08 that is an ordinary clear one.

State of the art beyond a coefficient: Schneegans et al. 2024 compute phase function, scattering and absorption from
a particle size distribution and a complex refractive index by Mie theory, per wavelength, and feed Bruneton's
precomputation; for Earth's haze a bimodal log-normal mixture; they name the port to Hillaire's tables as future
work and wonder whether the isotropic higher orders survive a strong forward lobe (**read**, the paper). Costa et
al. 2021 use Ångström's turbidity formula for the wavelength (**read**, in Schneegans). Jendersie and d'Eon 2023 fit
Mie's function for water droplets of 5 to 50 µm by a Henyey-Greenstein lobe plus Draine's, with a supplement down to
0 (**read**, the abstract): made for fog and cloud, so gewoelk's to take, not the dry haze of a clear sky, whose
particles are under a micrometer.

The model's interface already takes all of it: four scattering and four extinction coefficients, a scale height and
g. What is missing is the way in. Verdict: additive, P1: a function from an optical depth at 550 nm, an Ångström
exponent and a scale height (or from a visual range) to the `mie` block, and two or three named airs. Whether the
default moves to a real clear day (about 0.05) is the owner's call and needs pictures; it would redden every sunset
and soften every horizon in the chapter.

**Ozone.** A tent from 10 to 40 km, 300 Dobson units, the cross-sections of Bruneton's 2017 code after Serdyuchenko
et al. (`spectral.ts:20-29`). The same data Schneegans et al. reuse (**read**); Unity's physically based sky got an
ozone layer only with HDRP 17 (**read**, its release notes). A real profile peaks nearer 22 km and the column runs
from 250 to 450 units with season and latitude (**recalled**); both are parameters here. At. The zenith's blue at
dusk comes out: at -6° the package's zenith chromaticity is 0.165, 0.248, 0.587 for the reference's 0.162, 0.250,
0.588 (**computed**).

**The Sun's light.** `solarIlluminance` 128,000 lux; the package's own tabulated spectrum under the ȳ of Wyman,
Sloan and Shirley times 683 gives 132,583 (**computed**), the usual solar illuminance constant is 133,100
(**recalled**). 0.05 stops. The comment's "1361 W/m² times 94 lm/W" should name where 94 comes from, or the number
should follow the spectrum. P2.

**Wavelengths and RGB.** Four wavelengths chosen by a search and converted by a matrix fitted to sky spectra, 0.57 %
mean and 1.6 % worst, against 12 % and 35 % for three taken as RGB (**read**, `research/README.md`), with a
desaturation for colors outside sRGB. Bruneton's 2017 code integrates 15 wavelengths in batches of three or uses
three with fixed factors (**read**, in Schneegans; the package measured those factors as worse than plain samples).
Unreal and Bevy compute RGB coefficients (**recalled**). Spectral upsampling work (Jakob and Hanika 2019 and after)
goes from RGB to spectra for reflectances and does not replace sampling the sky's own spectrum (**recalled**). The
fit's training set assumes this model's air (`spectral.ts:101-113`): a model with other aerosols is fitted on
spectra of the default's kind, which is fine for a flat or Ångström haze and would need a look for Mars. Display P3
or Rec. 2020 output would keep the low Sun's color that sRGB clips; helldunkel's task. Ahead.

**Polarization.** Left out. A scalar transport is off by up to about 10 % in single directions of a pure Rayleigh
sky (**recalled**, Mishchenko et al. 1994); the Prague model ships polarization (**read**), no real-time engine
does. None.

## 3. The tables

| | dunstkreis (**read**) | Hillaire 2020, Unreal (**recalled**) | Bevy 0.20 (**read**, `bevy_pbr` source) |
|---|---|---|---|
| transmittance | 256x64, 100 samples, by the true direction | 256x64, 40 | 256x128, 40 |
| multiple scattering | 128x64 as log2, 64 directions, 40 | 32x32, 64 directions, 20 | 32x32, 64, 20 |
| sky view | 128x256, 30, quadratic steps, split at the bent horizon | 192x108 (Unreal 192x104), 30 | 400x200, 16 |
| aerial volume | 32x32 columns marched once through all slices | 32x32x32 over 32 km (Unreal 16 slices, 96 km **read**) | 32x32x32 over 32 km, 10 |
| from space | per-pixel march | per-pixel march, fast tables off (**read**, Unreal's docs) | a raymarched mode (**read**) |

The parameterizations are at or ahead: the horizon's rows measured from the horizon itself and kept to their half,
log2 in the multiple scattering table, altitudes for radii, the scale that keeps half floats in range from noon to
deep twilight. Unity's limits for comparison: a volume of at most 128 km and the Sun's dimming on objects taken as
on the ground (**read**). Fitted and neural skies (Hosek-Wilkie 2012, Prague 2021 and its wide-spectral successor of
2022, **recalled**) give a ground observer's radiance from a 100 MB class dataset and no medium to march; they do
not compete with a table one can fly through and are not an option for an npm package's size.

Earth's shadow and the Belt of Venus come from the transmittance table's cut at the horizon through single
scattering, which is right; their contrast is too high by what finding 1's last bullet measures.

## 4. From 408 km

Above the air the sky-view table is not built and every pixel marches from where its ray enters
(`sky.comp.wgsl:111-129`, `raymarch.wgsl:313`), 20, 30 or 64 steps by quality: 0.64, 0.92 and 1.79 ms at 1080p
against 0.19 to 0.22 from the ground (**read**, the freeze report). A table fails there because the limb is a few
pixels thick and the terminator, the planet's shadow and the ground's light all change along it. Unreal says so and
switches the tables off (**read**), Bevy added a raymarched mode (**read**), Schneegans et al. keep Bruneton's 4D
tables precisely because their viewer lives in space, and note artifacts in dense air (**read**). So: at. What the
field does for the cost and the package does not: half or quarter resolution with a depth-aware upsample for the
planet's disc, where the picture is smooth, keeping full resolution in the limb's band; and steps bound to the
chord through the air, which the march already does. Additive, P2. The tests above 100 km that the freeze report
lists as missing (dk-058) matter more than the milliseconds.

## 5. The Sun

**Limb darkening.** Hestroffer and Magnan's power law per channel, normalized to keep the disc's light, held at μ
0.1 (`sun.wgsl:84-89`). Against Allen's quadratic at 550 nm (**computed**): 0.893 for 0.897 at μ 0.8, 0.628 for
0.635 at 0.4, 0.442 for 0.477 at 0.2, 0.311 for 0.391 at 0.1: the comment's "within a hundredth" holds to μ 0.4.
Neckel and Labs 1994 (and Neckel 2005) give fifth-order polynomials per wavelength, which the power law fits within
a percent or two except at the extreme limb (**recalled**). On a disc of 0.53° no viewer tells them apart. Text, P2.

**The disc's light.** Illuminance through the air over the disc's solid angle, 1.88e9 cd/m² above the air
(**computed**), with the ceiling in display white for a scene layer (`sky.comp.wgsl:229-232`). Unreal draws the disc
from the light's illuminance likewise (**recalled**); nothing to add. The squeezed disc at the horizon, 0.80 as
high as wide (**computed** from `refractionAngle`), is drawn by bending each pixel's ray, which no engine does; the
textbook's figure is about 0.83 (**recalled**).

**Aureole.** A narrow second lobe, 5 % of the aerosols' scattering at g 0.98, marched per pixel and taken out of
the tables' single scattering (`common.wgsl:20-21`, `raymarch.wgsl:219`, `sky.comp.wgsl:276`). The idea is ahead:
engines carry one lobe at g 0.8, whose forward peak the sky-view table then blurs. Its strength follows the
aerosols: with the default air the light within 2.5° of an overhead Sun is about 2e-4 of the direct beam
(**computed** by hand from the two lobes), where clear-sky circumsolar ratios are 0.5 to 5 % (**recalled**, the
range of the measurements behind Buie's sunshape model). That is finding 2 again, not a fault of the lobe. A lobe
from Mie theory over a size distribution, as Schneegans et al. have it, is the next step after finding 2; two
Henyey-Greenstein lobes are what one can afford per pixel. The table (dk-035) is P1 as planned.

**Veil.** CIE's glare function at lens strength, by the Sun's and the Moon's illuminance, moving to helldunkel's
display pass (dk-055). Engines offer an image-space bloom instead; a physically scaled veil from a known source is
the better concept. At.

## 6. Refraction

Traced by the ray equation through the model's own density, the transmittance table by the true direction, the
sky-view rows storing their bend (**read**). Against Bennett from 2 m (**computed**): 37.35' for 34.48' at 0°
(+8 %), 30.2' for 28.8' at 0.5°, 25.1' for 24.3' at 1°, 9.75' for 9.88' at 5°, 0.95' for 0.99' at 45°, the last the
difference between 15 °C and Bennett's 10 °C. The excess at the horizon is the isothermal profile: the real density
falls more slowly near the ground, by the lapse rate. A second parameter, a lapse rate or a refractivity scale
height apart from Rayleigh's, would close it. No engine or library read here bends rays at all; Schneegans et al.
call refraction "simply ignored by most renderers" (**read**). Ahead; P2.

Mirages need a temperature profile with an inversion and rays traced per pixel through it; the green flash needs
the disc drawn per wavelength with the air's dispersion, which the package has for the shimmer
(`AIR_CHANNEL_DISPERSION`) and does not apply to the disc's rim. Both are showpieces, not what a renderer's sky
needs. Additive, P2, the green flash the cheaper one. Refractive dilution: see section 1; left as the owner decided.

## 7. Aerial perspective and shadows

One march per column through all slices, slices at the square of their number, stored in linear sRGB with a shared
exponent, the Moon as a second light (`aerialvolume.comp.wgsl`). Cheaper and smoother than a march per froxel; the
apply pass costs 0.063 ms at 1440p (**read**, raster benchmark). The volume does not know occluders. What others
do: Unreal traces per pixel with shadow maps when asked and Hillaire proposes shadow maps of Beer's law for clouds
(**read**, slides); takram's three-atmosphere has an epipolar `ShadowLengthNode` since 0.19.0 (**read**). The
package's README offers the difference of two lookups for a stretch known to be dark. For gewoelk's clouds over a
landscape this will be asked for. Additive, P2: a per-froxel lit share, written by whoever has the shadow.

## 8. Moonlight and the night

A second sky-view table for the Moon at its share of the Sun's light, its aureole and veil, its light in the aerial
volume: complete for what scatters. Missing, all of it additive: airglow (about 65 % of the natural zenith's
220 S10 units, 21.9 mag/arcsec², some 2e-4 cd/m², brighter towards the horizon by van Rhijn's factor), zodiacal
light (27 %), scattered starlight (7 %) (**read**, the breakdown as a search returned it; the conversion
**computed**), and light pollution, which for most observers on Earth is the brightest of all (**recalled**).
Today the package's zenith at -12° is 3.6e-4 cd/m², already near the airglow's level, where the reference has 2.6e-3
to 4.3e-3 (**computed**): corrected by finding 1, the air's own light meets the airglow some degrees later.
The owner declined a ground lit by the night sky (Q-57); the sky's own glow in a long exposure is another matter
and costs a constant and a secant. Zodiacal light belongs with sternenheer's maps. P2.

## 9. Metering

The geometric mean of the whole sky's luminance, with the view's reading written beside it (`meter.comp.wgsl`). A
log average is the classic key (Reinhard 2002, **recalled**) and what engines' histogram meters approximate over
the frame; over the whole sky it holds still as the camera turns, which a lone sky wants, and ignores what is in
view, which a camera would not. Under the frame contract helldunkel meters the composed frame, so this meter is the
lone sky's and the source of the lights. Defensible; the choice is Q-68's.

## 10. Performance

| | dunstkreis, RX 7900 XT (**read**, freeze report and raster benchmark) | others |
|---|---|---|
| sky pass, 1080p, from the ground | 0.19 to 0.22 ms; at dusk 0.29 to 0.31 | Hillaire: 0.14 ms at 720p on a GTX 1080 (**read**, slides) |
| sky-view rebuild with meter | 0.07 to 0.14 ms, skipped under `rebuildTolerance` | Hillaire: all tables 1.03 ms on the same (**read**) |
| model tables | 0.9 + 0.7 ms once | rebuilt every frame in Unreal, time-sliced (**recalled**) |
| aerial apply, 1440p | 0.063 ms | |
| from 408 km, 1080p | 0.64 to 1.79 ms | |

Where the field has moved since 2020 is not the sky but what lies over it: temporal reuse and upsampling for
clouds, which is gewoelk's. For the sky itself a table lookup per pixel leaves nothing to amortize; the two costs
left are the aureole's march (finding 7) and the march from space (finding 6). Tile dispatch against depth is
planned (co-038) and saves 13 to 35 % of the sky pass in a rasterized frame (**read**, the benchmark's "skip"
column).

## 11. Engines and libraries

| | method | what it has that dunstkreis lacks | what it lacks |
|---|---|---|---|
| Unreal 5 SkyAtmosphere (**recalled**, docs **read**) | Hillaire | shadowed per-pixel march, cloud shadow maps, time-sliced tables, an artist's Mie and absorption scale | spectral color, refraction, limb's squeeze, aureole lobe, eclipse |
| Unity HDRP 17 (**read**, docs) | Bruneton-like tables, ozone since 17 | shared planet for fog and clouds | refraction, spectral color |
| Bevy 0.20 (**read**, source) | Hillaire, compute | a raymarched mode with shadows (**recalled**), an environment map generator | the same as Unreal's row |
| Godot 4 (**read**, docs) | Preetham's analytic model | nothing | a medium at all |
| takram three-atmosphere 0.19 (**read**, changelog) | Bruneton's 4D tables, Hillaire's multiple scattering since April 2026, WebGPU through TSL | epipolar shadow length, stars and a Moon in the same package | spectral, refraction, a sky-view table |
| O3DE (**read**, docs' stub) | Hillaire | not determined | not determined |
| Babylon.js, three.js core | not determined: two searches returned nothing on Babylon's addon; three.js core has Preetham's sky (**recalled**) | | |
| CosmoScout VR (**read**, Schneegans et al.) | Bruneton with Mie theory | aerosols from particle data, Mars, rainbows | a ground observer's precision, refraction |

For the promise "a sky dropped into a WebGPU renderer, from the ground to orbit, in physical units" nothing read
here does more, and the only WebGPU competitor with comparable physics is takram's, which is tied to three.js.

## What to do

1. **P0, inside.** Raise the multiple scattering table's directions to 16x16 or 24x24, measure the cost, remake the
   golden values and the twilight pictures. Before any reference picture of 1.0.
2. **P1, additive, with a question for the owner.** An aerosol helper and named airs; pictures of the chapter's
   sunset at optical depths 0.004, 0.05 and 0.15 to decide the default.
3. **P1, additive.** The aureole's table (dk-035), as planned.
4. **P2.** Airglow, a shadowed share for the aerial volume, Rayleigh's column, a lapse rate for the horizon's
   refraction, the two comments (limb darkening, solar illuminance), a cheaper view from space.
