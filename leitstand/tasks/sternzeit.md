# sternzeit tasks

From `reviews/2026-11-28-api-sternzeit.md`; the number in brackets at a task's end is the finding there.

**State, 2026-11-28:** every task but the four that wait for the correctness audit (sz-002, sz-003, sz-015, sz-016) is done
in the working tree, by an Opus agent, each correctness change after a fact check. 129 tests pass (109 before), the
root typecheck and the site's 19 browser tests too. Decided by Daniel the same day: D1 (a `Date` is accepted), D2
(`julianDay` applies the offset), D3 (osgHimmel's surface goes), D6 (rise and set, lunation phases and eclipse search
become library functions; their API is proposed by the audit), D7 (the per-frame bundle lives in the composing entry
point), D8 (a refresh of the ΔT data is a patch release). What moved: the solar eclipse's position angle runs
counterclockwise; the Moon's mean radius is 1737.4 km; the stars' matrix and horizontal position include nutation,
up to 18.9 arc seconds; sz-009 is moot with sz-005. A one-function import shrank from 5.3 to 1.2 kB. One claim of
the review did not hold: `satisfies` alone does not catch a signature mismatch between the entries (sz-022), a strict
type identity check does. Open from it: `sun.MEAN_RADIUS_KM` and `ASTRONOMICAL_UNIT_KM` against their sources, and
namespace docs that do not survive into the declarations.

## API

- [x] **sz-001** [P0] Make `julianDay` apply `utcOffsetSeconds` like all its siblings (`time.ts:39`) (10.P0.1)
      Today's `julianDayUT` behavior under the short name; keep `julianDayUT` as an alias or drop it, raw one internal.
      Breaks callers silently if done after 1.0. Needs decision D2.
- [x] **sz-002** Replaced by sz-047: [P0] Rename `earth.apparentAltitude` to `altitudeAboveHorizon` or `visibleAltitude`, dip kept (`earth.ts:266`) (10.P0.2)
      Same word as the textbook apparent altitude in `atmosphericRefractionFromApparent` (`earth.ts:185`), which has no
      dip; the two differ by 1° at 1000 m.
- [x] **sz-003** Replaced by sz-048: [P0] Rename `stars.apparentPosition` to `positionOfDate` in both entries, or add nutation and aberration (`stars.ts:124`) (10.P0.3)
      It is the mean place of date, unlike `sun.apparentPosition` and `moon.apparentPosition`. Needs decision D9.
- [x] **sz-004** [P0] Make `SolarEclipseState.positionAngle` counterclockwise from up, as `brightLimbAngle` is (`eclipse.ts:22`) (10.P0.4)
      One renderer composes both angles on the same disc (`moon.ts:488`).
- [x] **sz-005** [P1] Remove osgHimmel's air mass and magnitude surface from `earth` (`earth.ts:12-18, 215-231`) (10.P1.6)
      `APPARENT_MAGNITUDE_LIMIT`, both `ATMOSPHERE_THICKNESS_*`, `viewDistanceWithinAtmosphere`: tests only, dunstkreis
      owns the air. Adding back later is not breaking. Needs decision D3.
      Decided 2026-11-28 (D3): drop them, and with them everything of osgHimmel that nothing uses. Daniel also wants
      the reference clone `./osghimmel` deleted; it is a clean clone of his public repository.
- [x] **sz-006** [P1] Remove unused epochs and helpers: `B1900`, `B1950`, `J2050`, `STANDARD_EQUINOX`, `...SinceStandardEquinox`, `multiplyMatrix3` (10.P1.6)
      `time.ts:25-32, 210-218`, `stars.ts:40`. No use outside src or tests; adding back later is not breaking.
- [x] **sz-007** [P1] Normalize precise `sun.trueAnomaly` and `sun.trueLongitude` with `normalizeDegrees` (`sun.ts:81, 91`) (10.P1.7)
      Precise returns about -2 to 362, approx is normalized: same name, different range per entry.
- [x] **sz-008** [P1] Turn the five namespaces into per-namespace modules re-exported with `export * as sun` (`index.ts:53-147`) (10.P1.8)
      Same in `approx.ts:58-152`. Today they are mutable literals any importer can reassign, and constants lose their
      docs and literal types in `dist/index.d.ts`. Alternative: `Object.freeze(... as const)`.
- [x] **sz-009** [P1] Make approx `viewDistanceWithinAtmosphere` accept and ignore `refractionCorrected` (`earth.ts:226`) (10.P1.12)
      Switching the import path is not a no-op today. Moot if sz-005 removes the function.
- [x] **sz-010** [P2] Add `type JulianEphemerisDay = number` and name TT parameters `jde` (`time.ts:18`) (10.P2.13)
- [x] **sz-011** [P2] Accept `AstronomicalTime | Date` in every `(time, observer)` function (`sun.ts:151` and siblings) (10.P2.14)
      Additive; spares the ~90 `fromJulianDay` conversions in site and tests. Needs decision D1.
- [x] **sz-012** [P2] Export `moon.elongation(t)`, signed 0 to 360, which also tells waxing from waning (`moon.ts:627`) (10.P2.16)
      The chapter tests `illuminatedFraction(jde + 0.5)` to tell waxing today.
- [x] **sz-013** [P2] Move `equatorialToVector`, `vectorToEquatorial`, `equatorialToHorizontalMatrix` to the top level (`stars.ts:62-69, 154`) (10.P2.17)
      Next to `horizontalToDirection`; type the vectors as one shared readonly `Vector3` instead of mutable tuples.
- [x] **sz-014** [P2] Add overloads of `angularSeparation` and `positionAngle` taking two coordinate objects (`math.ts:43, 60`) (10.P2.18)
- [x] **sz-015** Decided: the names stay, see sz-043: [P2] Swap `moon.librations`/`positionAngleOfAxis` to the observer's values, or steer consumers in the docs (sec. 5)
      The short names give the geocentric value, up to about 1° off for a renderer; sternenheer uses them
      (`sternenheer/renderer.ts:121-122`). Swapping is breaking: now or never. Needs decision D5.
- [x] **sz-016** Replaced by sz-049: [P2] Rename `moon.earthshine` to `earthshineFactor`, or drop it in favor of nachtgestirn (`moon.ts:725`) (sec. 5)
      A relative factor with Jensen's albedo 0.19 baked in, while nachtgestirn's `earthshineIlluminance` is lux.
      Needs decision D4.

## Correctness

- [x] **sz-017** [P2] Include nutation in `stars.horizontalMatrix`, once per frame (`stars.ts:178`) (10.P2.20)
- [x] **sz-018** [P2] Align `moon.MEAN_RADIUS_KM` (1737.1) with nachtgestirn and NSSDC's volumetric mean 1737.4 (`moon.ts:36`) (10.P2.21)

## Composable

- [x] **sz-019** [P2] Add `moon.geocentricDirection(time, observer)` for nachtgestirn's `EarthShadow.moonCenterKm` (`moon.ts:678`) (10.P2.15)
      The site rebuilds it by hand (`site/src/components/nachtgestirn/renderer.ts:205`).

## Scalable

- [x] **sz-020** [P2] Share sidereal time and the topocentric chain inside composite calls (`sun.ts:153/169`, `moon.ts:288/304, 493-496`) (10.P2.25)
      `horizontalPosition` computes `apparentSiderealTime` twice, `brightLimbAngle` runs the chain three times.

## Tests

- [x] **sz-021** [P1] Add a snapshot test of `Object.keys` per entry and per namespace, pinning the 1.0 surface (10.P1.11)
- [x] **sz-022** [P1] Type the `approx.ts` namespace members with `satisfies typeof precise.<ns>` for signature parity (10.P1.11)
      `earth.spec.ts:28-38` checks keys of four namespaces only; this would have caught the sz-009 mismatch.
- [x] **sz-023** [P2] Add edge-case tests: polar observers, dates before -500 and after 2150, ΔT continuity at 1962 and joins (10.P2.26)
      Also `parallacticAngle` beyond astronomia and `vectorToEquatorial` at the poles (sec. 9).
- [x] **sz-024** [P2] Add a test that imports the built `dist` through the `exports` map (10.P2.26)

## Sources

- [x] **sz-025** [P2] Fix citation format and add missing sources (`earth.ts:12, 100`, `sun.ts:51, 209`, `moon.ts:131, 345`) (10.P2.22)
      Bare "(ch. 22)" and "(ch. 25)" lack "Meeus"; both `apparentAngularDiameter` and `ATMOSPHERE_THICKNESS_KM` cite
      nothing.
- [x] **sz-026** [P2] Switch the NSSDC links from `http://` to `https://` (10.P2.24)

## Docs

- [x] **sz-027** [P1] Fix the README time rule: a bare JD is TT, except in the time conversions, which take UT (`README.md:41`) (10.P1.9)
      Wrong today for `deltaT`, `julianEphemerisDay`, `fromJulianDay`, `dateFromJulianDay`.
- [x] **sz-028** [P1] Add an install line, the chapter's two-call quick start and the `./approx` line to the README (10.P1.10)
- [x] **sz-029** [P2] Document every returned angle's range; normalize `parallacticAngle` or state -180 to 180 (`moon.ts:478-505, 524`) (10.P2.19)
- [x] **sz-030** [P2] Add docstrings to the 7 undocumented types and the 5 namespace objects (`coords.ts:4-18`, `index.ts`) (10.P2.23)
      `JulianDay` (`time.ts:18`), `MoonLibration` (`moon.ts:372`), `SolarEclipseState`, `LunarEclipseState`
      (`eclipse.ts:19, 95`).
- [x] **sz-031** [P2] Document that `sun.direction` and `moon.direction` are unrefracted, or add a refracted helper (sec. 5)
      Without its own refraction a renderer draws the Sun about 0.5° low at the horizon; the site has `liftedDirection`.

## npm

- [x] **sz-032** [P1] Mark the module-level `flatTable(...)` calls `/* @__PURE__ */` or build them lazily (`earth.ts:34`, `moon.ts:148-149`) (10.P1.5)
      `fromDate` + `julianDayUT` alone bundle to 5.3 KB because all three data tables stay in.
- [x] **sz-033** [P2] Drop the `webgpu` keyword from `package.json`, the package has no WebGPU (10.P2.24)

## From the correctness audit

From `reviews/2026-11-28-sternzeit-correctness.md` (Fable, 2026-11-29): names against the Explanatory Supplement, IAU usage
and Meeus, accuracy against JPL Horizons at 18,478 moments from 1900 to 2100 and NASA's eclipse catalogs, observer heights
from 0 to 408 km by a ray trace through the standard atmosphere. The number in brackets is its row in section 7. Meeus'
book itself was not at hand: its example values are from memory, the library reproducing them is the evidence.

- [x] **sz-034** [P0] Refraction and dip over height: the refracted dip by Bouguer, refraction below the horizontal by symmetry about the ray's lowest point, density as the scale (2)
      Done 2026-11-29. USSA76 density, the refracted dip by Bouguer (`earth.refractedHorizonDip`), symmetry about the ray's lowest point. Worst error against the ray trace 2.6' at 408 km; sea level unchanged.
      Today refraction is scaled to nothing with height, while a ray to the visible horizon passes the low air twice:
      `apparentAltitude` is 0.65° off at 10 km and 1.08° at 408 km, a sunset 3.7 and 6.6 minutes early.
- [x] **sz-035** [P0] The precise Sun by Meeus' higher accuracy method, the truncated VSOP87 (4)
      Done 2026-11-29. VSOP87D from IMCCE's file, 209 of 2,425 terms. Longitude 37" to 0.55" against JPL over 1900 to 2100. `sun.direction` grows from 6.9 to 16.1 kB minified.
      Today it is the low accuracy formula: up to 37.1" in longitude with a mean of +7.4", no better than approx,
      and every eclipse and phase 18 s late on average.
- [x] **sz-036** [P0] Lunar eclipses with Danjon's enlargement of the shadow by 1/85, the geometric radii kept beside it (5)
      Done 2026-11-29. NASA's formula. All 228 eclipses of 2001 to 2100 of the right kind (11 wrong before), magnitudes within 0.0025.
      Magnitudes are 0.020 below NASA's and 11 of 228 eclipses of this century change kind, 2021-05-26 among them;
      with the enlargement all 228 agree within 0.004. nachtgestirn's drawn shadow must use the same.
- [x] **sz-037** [P0] `sun.MEAN_RADIUS_KM` 695,700 and `ASTRONOMICAL_UNIT_KM` 149,597,870.7, as their sources have them (8)
      Done 2026-11-29. Both set; the diameter is 0.026" off JPL.
- [x] **sz-038** [P0] Topocentric librations and angular diameter take the observer's height: 0.058° and 2.8" off at 408 km (12)
      Done 2026-11-29. Meeus ch. 53 on the topocentric place, the diameter by asin. At 408 km: 0.0087° and 0.24".
- [x] **sz-039** [P0] False statements in docstrings: the Moon's light time is in the series, the lunation swings 7 hours, the approx phase angle and precession bounds, `horizonDipApprox` (10)
      Done 2026-11-29. Fixed, with the synodic month's range and the nutation sums.
- [x] **sz-040** [P0] The site's figures at height: keep the refracted altitude and lower the horizon by the dip; rise and set, daylight and the calendar take the height (1)
      From the second pass: `suntimes.ts` is 20 min off at 10 km and 119 min at 408 km against `sun.rising`; `eclipsesearch.ts` ignores the height.
      `tables.ts` needs calls for the event and stars functions: their rows show garbage. Blocks the push of the second pass.
      At 408 km the Sun path diagram draws every body 20° too high, and the sunrise example reads the same time at
      every height, 119 minutes off.
      Figures and events done 2026-11-29: bodies at `earth.apparentAltitude`, the horizon lowered by `refractedHorizonDip`, sunrise at 52.39° N on 2026-03-20 at 05:10 (1 m), 04:47 (10 km), 02:50 UTC (408 km); `eclipsesearch.ts` is gone. Done with the tables 2026-11-29 (Q-23): every new function has its row, dates in UTC, an eclipse's contacts one a row, checked against the library over 600 moments in both variants; a folded table computes nothing and a found eclipse stands until the moment passes it. Q-24, Q-25 and Q-27 answered the same day: sz Fig. 4 shows the plain frame, sz Fig. 11 the altitude over the visible horizon, the experiments set 5 m. Tromsø's caption was two days short: midnight sun to July 26.
- [x] **sz-041** [P0] The chapter's twenty corrections, and `FACTS.md` lines 34, 56 and 66 reopened (11)
      Made wrong by the second pass too: `sternzeit.mdx` lines 173-177, 233-235, 267, 279, 310-312, 516-517, 357-359, 436, 498, 564, 586, 590; `sternenheer.mdx` 389.
      Done 2026-11-29: every number computed with the library, the examples use the event functions, `FACTS.md` rechecked with six new rows. Open in `FACTS.md`: whether van de Hulst's book holds the Lambert sphere's phase law; Meeus' -0.8333° is recalled, not seen.
- [x] **sz-042** [P0] Rise, set, transit and twilight, lunar phases, eclipse search as library functions, after the audit's section 6 (17)
      Done 2026-11-29. `sun.rising/setting/transit/altitudeCrossing`, `moon.` the same plus `nextPhase` and `lunation`, `eclipse.nextLunar/previousLunar/nextSolar/previousSolar`, in both entries. Within 1 s of IMCCE at mid-latitudes, phases within 49 s of NASA, every eclipse of the century found. The site still uses its own (sz-040).
      Decided by Daniel (D6). They need sz-034's numbers.
- [x] **sz-043** [P1] The frame rule in the README, each geocentric docstring opening with "Geocentric" and naming its twin; sternenheer's renderer and the calendar example use the observer's librations (14)
      Package part done 2026-11-29: the rule is in the README and the docstrings. Left: sternenheer's renderer and the calendar example.
      Decided with D5: Meeus' names stay, the short name is geocentric, the observer's is `topocentric*`.
      Done 2026-11-29: the renderer and the calendar (figure and example) use `topocentricLibrations` and `topocentricPositionAngleOfAxis`.
- [x] **sz-044** [P1] Say UT1 where UT is meant, and that a `Date` is UTC, within 0.9 s of it (15)
      Done 2026-11-29. Done in docstrings and the README.
- [x] **sz-045** [P1] State the approx entry's range: an arc minute of the Sun and 7' of the Moon within two centuries of 2000 (16)
      Done 2026-11-29. Stated in `approx.ts` and the README.
- [x] **sz-046** [P2] `moon.elongation`'s docstring: in longitude, not the separation (19)
      Done 2026-11-29. Done.

Names, each breaking. Answered by Daniel on 2026-11-29, yes to all: for earthshine the ratio by nachtgestirn's math, which
nachtgestirn then inlines; the solar angle's new name only once the term is verified in a source. In the second pass.

- [x] **sz-047** [P0] `earth.apparentAltitude` to `altitudeAboveVisibleHorizon`, and `apparentAltitude` the textbook's true plus refraction (3, replaces sz-002)
      Done 2026-11-29. Done, with `visibleHorizonTrueAltitude` and `airDensityRatio`.
- [x] **sz-048** [P0] `stars.apparentPosition` to `meanPosition`, a true `apparentPosition`, and `stars.aberration(time, observer)` for a shader (7, replaces sz-003)
      Done 2026-11-29. Done; annual aberration within 0.06" of Ron and Vondrak. `stars.horizontalPosition` now includes it.
      Aberration, 20.5", cannot be in the matrix; it shows only against the Moon and the Sun.
- [x] **sz-049** [P0] `moon.earthshine` goes, or becomes `earthshineRatio` by nachtgestirn's math, inlined there (6, replaces sz-016)
      Done 2026-11-29. `moon.earthshineRatio` and the import-free `earthshineRatioOf`, equal to nachtgestirn's within 2e-7 at the same albedo. Peak about 1.2e-4. The albedo itself is ng-045.
      Jensen's 0.19 is an irradiance in W/m², not Earth's albedo; against a Lambert sphere it is 28 % low near new
      Moon and 2 to 3.5 times high near full.
- [x] **sz-050** [P1] The eclipses' angles by what they count from: `vertexAngle` for the solar one, `eclipticPositionAngle` for the lunar one (9)
      The lunar field is `eclipticPositionAngle` (2026-11-29). `vertexAngle` is not a term any source uses: NASA calls V a position angle from the zenith point. Kept as `positionAngle`; `zenithPositionAngle` is the candidate. Needs a decision.
      The term "vertex angle" is recalled, not verified.
      Done 2026-11-29 (Q-29): `zenithPositionAngle` in the library, the figure and the tables, which say what it counts from.
- [x] **sz-051** [P1] `moon.position` to `eclipticalPosition`, without "geometric" (13)
      Done 2026-11-29. Done.
- [x] **sz-052** [P2] `apparentAngularDiameter` to `angularDiameter` (20)
      Done 2026-11-29. Done, in sun and moon.
- [x] **sz-053** [P1] Open choices of the second pass: `airPressureRatio` and `PRESSURE_SCALE_HEIGHT_M` are unused; `transit` is the meridian's; refraction jumps 4' below -1 deg at sea level
      Also: the Sun's 695,700 km against the eclipse canon's 696,000 km moves contacts by about 1.6 s. Not verified: the FK5 correction and Edlen's constant at their sources.
      Done 2026-11-29: the two pressure exports removed (Q-31), `transit` stays the meridian's (Q-30). The refraction's step of 4' below -1° at sea level is left as documented.
- [x] **sz-054** [P1] `packages/nachtgestirn/src/orientation.d.ts` is a stray file a sternzeit test's build wrote; it fails lint. Daniel removes it
      Done 2026-11-29: Daniel deleted it (Q-22). What wrote it is not found yet: watch for it after sternzeit's tests.

## Decisions for Daniel

1. Keep the two-kinds time rule (moment is UT, bare JD is TT), or let every function also take a moment? Recommended:
   keep the rule and widen to `AstronomicalTime | Date` additively, since a bare number meaning UT would not be.
2. Make `julianDay` apply the offset and drop `julianDayUT`, or keep both and rename the raw one? Recommended: the short
   name applies the offset and the raw one goes internal, since the short name should be the safe one.
3. Drop osgHimmel's air mass and magnitude constants from `earth` for 1.0, or keep them for completeness? Recommended:
   drop them, since nothing outside the tests uses them, dunstkreis owns the air, and adding back is not breaking.
4. `earthshine`: keep the relative factor, rename it `earthshineFactor`, or leave earthshine to nachtgestirn?
   Recommended: rename it, since the clash with nachtgestirn's lux quantity is the real problem and renaming is cheap.
5. Swap `librations`/`positionAngleOfAxis` to the observer's values, or keep geocentric and steer in the docs?
   Recommended: swap now, since the short name gives the less correct value for a renderer and later it is breaking.
6. Rise/set, lunation phases, eclipse search: library functions after 1.0, or chapter code by design? Recommended:
   chapter code for 1.0, since the chapter shows them as user code on purpose and adding them later is additive.
7. A per-frame bundle `sky(time, observer)` returning every renderer input: in sternzeit or in the showpiece? No
   recommendation; the report only notes two renderers building it by hand with about 15 calls.
8. Refreshing the ΔT data changes results: patch release or minor? No recommendation.
9. `stars.apparentPosition`: rename it, or make it truly apparent with nutation and aberration? Recommended: rename to
   `positionOfDate`, since it is cheap and its docstring already says it is the mean place.

## Hardening (2026-11-29)

State of the art check: `reviews/2026-11-29-sternzeit-sota.md`. Hardening report: `reviews/2026-11-29-sternzeit-hardening.md`.

- [x] **sz-055** [P0] The three sentences promising "UTC within 0.9 s of UT1" reworded, and what a `Date` means after leap seconds end (Q-65)
      Q-65, Daniel 2026-11-29: (a). From the day leap seconds end a `Date` is UTC: TT = UTC + 69.184 s, UT1 = TT - ΔT; before it, as today. The resolution's date and wording to be read at the source and cited. Starts once the planets are in (same files).
- [ ] **sz-056** [P2] The Moon from a longer ELP/MPP02 table: 1.6" against 16.9", eclipse times 3 s against 19 s, some 2 to 5 kB; after 1.0, if "close to Meeus" may stretch
- [ ] **sz-057** [P2] The lunar eclipse's shadow after Herald and Sinnott 2014 in place of Danjon's: 10 to 30 s on umbral contacts (estimated)
- [ ] **sz-058** [P2] ΔT before 1600 after Stephenson, Morrison and Hohenkerk 2016: 404 s at -500, 104 s at 1000
- [ ] **sz-059** [P2] Stars: parallax and radial velocity in the proper motion, 0.8" a century for α Centauri (additive)
- [x] **sz-060** [P0] Planets in 1.0 (Daniel, 2026-11-29, Q-58): a `planets` namespace, Mercury to Neptune, precise and fast, with their magnitudes; additive to the frozen surface: done, 18 names per planet in both entries, against JPL Horizons 1900 to 2100 within 1.7" (Mercury to Saturn), 2.6" (Uranus), 3.7" (Neptune), magnitudes within 0.017; `reviews/2026-11-29-sternzeit-planets.md`
- [x] **sz-061** [P0] Hardening pass: `angularSeparation` without NaN (Vincenty's form), the star and precession matrices chained in double precision (0.19" gained), `fromJulianDay` for negative days, 15 stated accuracies measured against JPL Horizons and corrected, the README's examples run as tests; 177 tests
      Done 2026-11-29. sternenheer's reference pictures remade: two pixels of picture 01 moved with the more precise matrix.
- [x] **sz-062** [P1] Observer functions throw on a latitude beyond 90° and on an infinite search window, as `API.md` D5 has it (Q-66); today latitude 95 behaves as 85 on the far side
- [x] **sz-063** [P2] A golden test for the topocentric librations at 408 km
- [x] **sz-064** [P2] `nextLunar` walks its whole window on an invalid moment; `solarEclipseState` computes one chain three times a call
- [x] **sz-065** [P2] Decide whether the cache-measurement switches stay
      Done 2026-12-05: removed, the caches stay always on; bit for bit the same, 239 tests pass.
- [x] **sz-066** [P2] A negative height clamps to 0 for refraction and the dip but is used as given for the parallax: one rule
      Recommended 2026-12-05 (`reviews/2026-12-05-sternzeit-row.md`): geometry takes the height as given; the air follows USSA76 down to -5 km, where it is defined (4 % more refraction at the Dead Sea); the dip stays clamped, as the terrain is unknown. Decided by Daniel as recommended and built 2026-12-05: refraction by USSA76 down to -5 km, held there; dip 0; parallax as given. Bit for bit the same at and above sea level (33,810 values against HEAD, the old tests untouched); `tests/below.spec.ts`, 10 tests: the Dead Sea 1.043 against USSA76 in closed form, 1.5' more on the horizon, sunrise 5 to 10 s earlier, the clamp, both entries.
- [x] **sz-067** [P1] From `dist` a namespace does not tree-shake: the bundler turns each `export * as` into an object, so one planet costs all seven (32 kB) and `moon` 11 kB against 4 kB from the source. Measure for every package and fix the build for the family (`API.md` A7), with a test that pins the bytes of one import
      Done 2026-12-05 for sternzeit: every namespace module is an entry of its own and external to its importer, so `dist` keeps `export * as`; rolldown from `dist` now equals the source (`moon.eclipticalPosition` 4.1 kB, was 32.4; `planets.mars` 39 kB, was 108), pinned by `tests/treeshake.spec.ts`. The other packages have no namespaces; their module-scope work is in the report.
- [ ] **sz-068** [P2] Planets, left for after 1.0 unless asked: greatest elongations as events (Meeus ch. 36), the bright limb angle, Saturn's ring geometry as a public function, the Sun's bending of light (1.75" at the limb)
- [x] **sz-069** [P0] `elongation`: one meaning for the Moon and the planets, and the right name for each of the two quantities (Q-76)
      Done 2026-11-29: `elongation` is the separation, 0 to 180, `elongationInLongitude` the longitude difference, for the Moon and the planets in both chains; checked against Meeus' example (0.00001° off), astronomia, JPL Horizons and four greatest elongations of 2020. The Explanatory Supplement is cited by name only: section not read
- [x] **sz-070** [P1] The ΔT script appends the last observed day, so the forecast starts from now (69.27 s) and not from last New Year (69.11 s): the step on 2027-05-20 comes closer to the IERS' forecast (today 0.32 s off)
      Done 2026-12-05: `deltat.json` carries the last observed day (2026-11-04, 69.24 s). The step at the switch is -0.09 s, 0.19 s from the IERS' -0.276 s (0.32 before). README: UT1 - UTC -0.9 s in 2035, -5 s in 2050, -97 s in 2100.
- [ ] **sz-071** [P1] Release duty: `pnpm data:deltat` every January and before each release, then the FACTS row and the README's three numbers rechecked; left alone the forecast drifts (Q-79)
- [x] **sz-072** [P0] `toUT` gives UTC from 2027-05-20 on: the right name (Q-78): renamed to `toUTC`
- [x] **sz-073** [P2] The forecast's trend is the five years before the last observed day, which misses ΔT turning upwards in 2026 (+0.13 s since January): the step at the switch is -0.09 s against the IERS' -0.276 s; a one-year trend or Bulletin A's prediction would come closer
      Done 2026-12-05: the rate of the 365 days before the last observed day (`yearBefore` in `deltat.json`) plus Bulletin A's seasonal UT2 - UT1. Against Bulletin A of 3 December 2026 over its 365 days: 0.037 s RMS, 0.062 s at most (five-year trend 0.154 and 0.209); the step at the switch -0.224 s against its -0.279 (was -0.085). Hindcasts from every week since 1980 against C04: 0.040 s RMS half a year ahead, 0.091 s a year ahead (five-year trend 0.093 and 0.183), better at every horizon to 15 years. UT1 - UTC now -2.2 s in 2035, -8.2 s in 2050, -101 s in 2100 (was -0.9, -5.3, -97). `reviews/2026-12-05-sternzeit-fixes.md`
- [x] **sz-074** [P2] esbuild keeps a whole namespace from `dist` (`moon` 32 kB for one function) but shakes a direct `import * as moon` of the module (4.2 kB): subpath exports per namespace (`@himmelszelt/sternzeit/moon`) would serve it, additive
      Done 2026-12-05: 26 subpaths, `./<namespace>` and `./planets/<planet>`, the same under `./approx/`, each the very namespace its entry exports (`tests/dist.spec.ts`), typechecked by `dist-types.spec.ts`. esbuild, one import: `moon.eclipticalPosition` 32,705 to 4,183 bytes, `planets.mars` 108,540 to 39,875, `sun.direction` 22,286 to 17,478, equal to the source; rolldown unchanged. Departs from `API.md` A1 (`.` and `./approx` only): the owner confirms or it goes.
- [ ] **sz-075** [P2] Built by hand in the site what sternzeit offers: the geocentric Moon direction (`site/src/components/nachtgestirn/renderer.ts:215`, `moon.geocentricDirection`), Julian Day to `Date` (`site/src/components/figure-info.ts:50`, `sternzeit/state.ts:164`, `dunstkreis/generator.ts:43`, `dateFromJulianDay`, which differs after 20 May 2027)
- [ ] **sz-076** [P1] No CHANGELOG yet: waits for rel-022 (changesets), then the 1.0.0 entry
- [x] **sz-077** [P2] Each precise planet ran its whole VSOP87D series twice, once only for the light time: the first distance now comes from the terms of 1e-5 and up (`LIGHT_TIME_FLOOR`, 747 of 3,076), within 0.003" of the whole series' over 1000 to 3000 (`tests/lighttime.spec.ts`); the seven planets 118 to 81 µs in Chromium (Daniel, 2026-12-05: not after 1.0, right away)
- [ ] **sz-078** [P3] sz Fig. 9 (a): the lines of azimuth are an odd choice (Daniel, 2026-12-06). Draw N, E, S and W, and the 45° between them muted.
- [ ] **sz-079** [P2] `scripts/deltat-check.mjs`: the ΔT forecast against the IERS' own year of predictions, to run with `pnpm data:deltat` (sz-071); the comparison lives only in the scratchpad today
- [ ] **sz-080** [P3] The hardening's item on proper motion near the poles was never filed: read it there and fix or close (`reviews/2026-12-06-library-sync-audit.md`, A14)
