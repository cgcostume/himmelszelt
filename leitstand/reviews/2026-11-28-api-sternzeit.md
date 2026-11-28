# API review: @himmelszelt/sternzeit, 2026-11-28

Package `packages/sternzeit`, version 0.1.0, entries `.` and `./approx`. Read: all of `src/*.ts`, README, package.json,
rolldown config, `dist/*.d.ts`, tests, the chapter's code examples and every site/package consumer. Tests: 108 passed,
typecheck clean. Earlier reviews (2026-09-26, 2026-10-15) not re-derived. Settled calls, not re-raised: `siderealTime`
as the mean one, `heightM` vs dunstkreis' `observerHeightM`, no optional Observer. `julianDay` in the 1582 gap now
returns NaN, not 0 (time.ts:57), so that leftover is gone.

## 1. Surface inventory

Both entries export the same names (`./approx` swaps implementations). Counts are per entry.

### Top level: math (math.ts)

| Name | Kind | What |
|---|---|---|
| `angularSeparation` | fn | great-circle separation of two (lon, lat) points, 4 positional numbers |
| `positionAngle` | fn | bearing from point 1 to 2, from "north" through "east" |
| `normalizeDegrees` | fn | to [0, 360) |
| `DEG_TO_RAD`, `RAD_TO_DEG` | const | conversion factors |
| `ASTRONOMICAL_UNIT_KM` | const | 149,598,000 |

### Top level: coordinates (coords.ts)

| Name | Kind | What |
|---|---|---|
| `EquatorialCoords`, `EclipticalCoords`, `HorizontalCoords` | type | `{rightAscension, declination}`, `{longitude, latitude}`, `{azimuth, altitude}` |
| `Observer` | type | `{latitude, longitude, heightM?}` |
| `Direction` | type | readonly ENU tuple |
| `RefractionConditions`, `ViewDistanceOptions` | type | `{heightM?, temperatureC?}`, `{heightM?, refractionCorrected?}` (from earth.ts) |
| `eclipticalToEquatorial` | fn | (ecl, obliquity) |
| `equatorialToHorizontal` | fn | (equ, Greenwich sidereal time, observer) |
| `equatorialToTopocentric` | fn | (equ, parallax, sidereal time, observer) |
| `horizontalToDirection` | fn | az/alt to ENU unit vector |

### Top level: time (time.ts, siderealTime.ts)

| Name | Kind | What |
|---|---|---|
| `AstronomicalTime`, `JulianDay`, `JulianCenturies` | type | calendar record with `utcOffsetSeconds`; two `number` aliases |
| `J2000`, `J2050`, `B1900`, `B1950`, `STANDARD_EQUINOX` | const | epochs (JD, TT) |
| `julianDay` | fn | JD of the fields as given, offset ignored |
| `julianDayUT` | fn | JD after applying the offset |
| `julianDay0UT` | fn | JD at 0h UT of the UT date |
| `modifiedJulianDay` | fn | MJD, offset applied |
| `julianEphemerisDay` | fn | JDE from a time or a JD (UT) |
| `deltaT` | fn | TT - UT in s, from a JD (UT) |
| `fromJulianDay` | fn | JD (UT) to AstronomicalTime in a zone |
| `fromDate`, `toDate` | fn | Date to/from AstronomicalTime |
| `julianDayFromDate`, `dateFromJulianDay` | fn | Date to/from JD (UT) |
| `toUT` | fn | AstronomicalTime to offset 0 |
| `julianDaysSinceStandardEquinox`, `julianCenturiesSinceStandardEquinox` | fn | d and T since J2000 |
| `siderealTime` | fn | Greenwich mean sidereal time, deg (alias of `meanSiderealTime`) |
| `apparentSiderealTime` | fn | Greenwich apparent sidereal time, deg |

### `earth` (17)

| Name | Kind | What |
|---|---|---|
| `MEAN_RADIUS_KM`, `EQUATORIAL_RADIUS_KM` | const | 6371, 6378.14 |
| `ATMOSPHERE_THICKNESS_KM`, `ATMOSPHERE_THICKNESS_NON_UNIFORM_KM` | const | 7.994, 85 (osgHimmel) |
| `APPARENT_MAGNITUDE_LIMIT` | const | 6.5 (osgHimmel) |
| `PRESSURE_SCALE_HEIGHT_M` | const | 8434.5 |
| `airPressureRatio` | fn | p/p0 at heightM |
| `atmosphericRefraction` | fn | R from true altitude (16.4) |
| `atmosphericRefractionFromApparent` | fn | R from apparent altitude (16.3) |
| `apparentAltitude` | fn | true altitude + refraction + horizon dip |
| `horizonDip` | fn | dip at heightM |
| `orbitEccentricity` | fn | e(t) |
| `longitudeNutation`, `obliquityNutation` | fn | Δψ, Δε |
| `meanObliquity`, `trueObliquity` | fn | ε0, ε |
| `viewDistanceWithinAtmosphere` | fn | km through a uniform shell (osgHimmel) |

### `sun` (15)

| Name | Kind | What |
|---|---|---|
| `MEAN_RADIUS_KM` | const | 696,000 |
| `meanAnomaly`, `meanLongitude`, `equationOfCenter`, `trueAnomaly`, `trueLongitude`, `apparentLongitude` | fn (t) | orbital chain, deg |
| `apparentEclipticalPosition`, `apparentPosition` | fn (t) | geocentric apparent |
| `equatorialHorizontalParallax`, `distance`, `apparentAngularDiameter` | fn (t) | deg, km, deg |
| `topocentricPosition`, `horizontalPosition`, `direction` | fn (time, observer) | topocentric equ, az/alt, ENU |

### `moon` (29)

| Name | Kind | What |
|---|---|---|
| `MEAN_RADIUS_KM`, `MEAN_SYNODIC_MONTH`, `MEAN_NEW_MOON` | const | 1737.1 km, days, JDE |
| `meanLongitude`, `meanElongation`, `meanAnomaly`, `meanArgumentOfLatitude`, `meanAscendingNodeLongitude` | fn (t) | mean elements |
| `position`, `apparentEclipticalPosition`, `apparentPosition` | fn (t) | geometric ecl, apparent ecl, apparent equ |
| `equatorialHorizontalParallax`, `distance`, `apparentAngularDiameter` | fn (t) | geocentric |
| `opticalLibrations`, `librations`, `positionAngleOfAxis` | fn (t) | geocentric orientation |
| `phaseAngle`, `illuminatedFraction`, `earthshine` | fn (t) | phase, k, relative glow |
| `topocentricPosition`, `horizontalPosition`, `direction`, `topocentricAngularDiameter` | fn (time, observer) | observer's Moon |
| `topocentricLibrations`, `topocentricPositionAngleOfAxis`, `parallacticAngle`, `brightLimbAngle` | fn (time, observer) | observer's orientation |
| `sunDirection` | fn (time, observer) | Moon-to-Sun ENU vector |
| `MoonLibration` | type | `{longitude, latitude}` (top level) |

### `eclipse` (2)

| Name | Kind | What |
|---|---|---|
| `solar` | fn (time, observer) | `SolarEclipseState` |
| `lunar` | fn (t) | `LunarEclipseState` |
| `SolarEclipseState`, `LunarEclipseState` | type | top level |

### `stars` (11)

| Name | Kind | What |
|---|---|---|
| `precessionAngles`, `precessionMatrix` | fn (t) | ζ, z, θ; J2000 to mean of date |
| `properMotion`, `apparentPosition` | fn (star, t) | J2000 moved; mean place of date |
| `horizontalPosition` | fn (star, time, observer) | az/alt |
| `equatorialToHorizontalMatrix` | fn (sidereal time, observer) | equ of date to ENU |
| `horizontalMatrix` | fn (time, observer) | J2000 to ENU, one per frame |
| `equatorialToVector`, `vectorToEquatorial` | fn | unit vector conversions |
| `multiplyMatrix3`, `applyMatrix3` | fn | 3x3 column-major math |
| `CatalogStar`, `Matrix3` | type | top level |

**Count per entry:** 31 top-level values + 5 namespace objects holding 74 members + 15 types = 105 callable or
constant names and 15 types (120 in all). `observerGeocentric` is exported from coords.ts but not from either entry.

## 2. Entry points and quick start

Fewest lines (the chapter's own, sternzeit.mdx:82-90):

```ts
import { fromDate, sun } from "@himmelszelt/sternzeit";
const toSun = sun.direction(fromDate(new Date()), { latitude: 52.39, longitude: 13.09 });
```

Required: a moment (`AstronomicalTime`) and `{latitude, longitude}`. Optional: `heightM` (0). No options objects on the
hot calls. Two friction points:

- A renderer frame mixes two time kinds: `sun.direction(time, observer)` but `sun.apparentAngularDiameter(jde)`, so
  every consumer writes `julianEphemerisDay(time)` alongside (dunstkreis/sky.ts:228, sternenheer/renderer.ts:77-78).
- Consumers hold a JD (UT), not an `AstronomicalTime`, and convert on every frame: `fromJulianDay` appears ~90 times
  across site and tests (e.g. nachtgestirn/renderer.ts:198, dunstkreis/sky.ts:225, sternenheer/renderer.ts:77).
- The README has no quick start at all (section 8).

## 3. Conventions

- Naming: precise and approx share names, approx implementations are `xApprox` internally and renamed in approx.ts.
  Units in names for constants/params/fields (`_KM`, `heightM`, `axisOffsetKm`); function units in docstrings.
  `topocentric*` for observer-dependent variants of geocentric functions. Consistent.
- Angles: degrees everywhere in the public API. Internal radians only (moon.ts:52). Consistent.
- Lengths: km for bodies and shadows, m for observer height. Consistent.
- Directions: ENU, compass azimuth, right-handed (coords.ts:129-141). `Direction` is a readonly tuple; stars' vectors
  are mutable `[number, number, number]` (stars.ts:52, 62, 69), a different type for the same shape.
- Time: functions of a moment take `AstronomicalTime` (UT); functions of a bare JD take JDE. Both are plain `number`
  in the types; the only hint is the parameter name (`t` vs `jd`).
- Pairing: names mirrored, enforced by a runtime test for earth/sun/moon/eclipse (earth.spec.ts:28), not for `stars`
  or top level, and not for signatures.
- Return shapes: coordinate objects, `Direction` tuples, `Float32Array` matrices, plain numbers. Consistent.

Inconsistencies:

1. time.ts:39 `julianDay` ignores `utcOffsetSeconds`; its siblings `julianDayUT` (64), `julianDay0UT` (126),
   `modifiedJulianDay` (131), `julianEphemerisDay` (120) and `toDate` (200) apply it. The plain name is the trap.
2. README.md:41 "functions of a bare Julian Day take ephemeris time" is false for `deltaT` (time.ts:76),
   `julianEphemerisDay` (120), `fromJulianDay` (137) and `dateFromJulianDay` (195), which take a JD in UT.
3. earth.ts:266 `apparentAltitude` means "above the visible horizon, dip included", while earth.ts:185
   `atmosphericRefractionFromApparent(apparentAltitude)` uses the textbook meaning (true + refraction only). Same word,
   two quantities, one namespace; above sea level they differ by the dip (1° at 1000 m).
4. stars.ts:124 `stars.apparentPosition` is the mean place of date (no nutation, no aberration, as its docstring says),
   while `sun.apparentPosition` (sun.ts:127) and `moon.apparentPosition` include both.
5. eclipse.ts:22-25 `SolarEclipseState.positionAngle` runs clockwise from up; moon.ts:488 `brightLimbAngle` runs
   counterclockwise from up; both are angles on a disc in the observer's view that one renderer composes.
6. sun.ts:91 `trueLongitude` and sun.ts:81 `trueAnomaly` are not normalized (range about -2 to 362); sun.ts:98
   `trueLongitudeApprox` is. Same name, different range per entry.
7. Angle ranges undocumented or mixed: `parallacticAngle` (moon.ts:478) is atan2, -180 to 180; `brightLimbAngle`
   0-360; `positionAngleOfAxis` asin, -90 to 90; libration longitude -180 to 180.
8. earth.ts:226 `viewDistanceWithinAtmosphere` in `./approx` takes `Omit<ViewDistanceOptions, "refractionCorrected">`:
   switching the import path is not always a no-op, against README/chapter's "switching is a change of import path".
9. eclipse.ts:64 vs 162: `eclipse.solar(time, observer)` and `eclipse.lunar(jde)` in one namespace take different
   time kinds. Follows the rule, but it is the most common place a caller gets it wrong.
10. Coordinate conversions split: `horizontalToDirection` top level (coords.ts:136), `equatorialToVector`,
    `vectorToEquatorial`, `equatorialToHorizontalMatrix` in `stars` (stars.ts:62, 69, 154), though not star-specific.
11. math.ts:43, 60 `angularSeparation`/`positionAngle` take four positional numbers (lon1, lat1, lon2, lat2), the only
    functions that do not take coordinate objects; the site passes `ra, dec` and `az, alt` into them.

## 4. Scope

Does not belong / dead (no use outside the package's own tests, verified by grep over site and packages):

- `earth.APPARENT_MAGNITUDE_LIMIT` (unused everywhere), `ATMOSPHERE_THICKNESS_NON_UNIFORM_KM` (tests only),
  `ATMOSPHERE_THICKNESS_KM` and `viewDistanceWithinAtmosphere` (tests only, one site mention): osgHimmel's uniform
  shell air mass, atmosphere modelling that dunstkreis owns (`airTransmittance`).
- `B1900`, `B1950`, `STANDARD_EQUINOX`, `julianDaysSinceStandardEquinox`, `julianCenturiesSinceStandardEquinox`: no
  use outside src; no function takes a Besselian epoch. `J2050` only in tests.
- `stars.multiplyMatrix3`, `stars.vectorToEquatorial`, `stars.precessionMatrix`: unused outside; the first is generic
  linear algebra.
- `ASTRONOMICAL_UNIT_KM`, `DEG_TO_RAD`, `RAD_TO_DEG`, `normalizeDegrees`: generic, harmless, used by the site.

Duplicates: none at the function level. `moon.earthshine` (relative factor, moon.ts:725) and nachtgestirn's
`earthshineIlluminance` (lux) share a word for different quantities.

Missing for 1.0 (all additive, none blocks the freeze):

- Geocentric Moon direction in ENU: nachtgestirn's `EarthShadow.moonCenterKm` needs it, the site rebuilds it as
  `equatorialToHorizontal(moon.apparentPosition(jde), apparentSiderealTime(time), observer)`
  (site/src/components/nachtgestirn/renderer.ts:205).
- Elongation, signed or as waxing/waning: internal at moon.ts:627; the chapter tests `illuminatedFraction(jde + 0.5)`
  to tell waxing (sternzeit.mdx, Moon example).
- Refracted (visible) direction from a true one: the site has `liftedDirection` for nachtgestirn.

Site helpers that are library candidates (the chapter deliberately shows them as user code):

- Rise/set/twilight crossings: site/src/components/sternzeit/suntimes.ts:13, chapter example.
- Lunation phase times by Newton on the elongation: site/src/components/sternzeit/lunation.ts:17.
- Eclipse search: site/src/components/sternzeit/eclipsesearch.ts:76, chapter example.
- A per-frame bundle of everything a renderer feeds dunstkreis/nachtgestirn/sternenheer: built by hand in
  nachtgestirn/renderer.ts:192-252 and sternenheer/renderer.ts:77-128 (about 15 calls, each re-entering the chain).

Exports only the site uses: `julianDay0UT`, `modifiedJulianDay`, `toUT` (tables only). Keep, they are standard.

## 5. Defaults and simplicity

- Good: one required observer object, height 0 by default, refraction defaults to Meeus' 10 °C at sea level, no option
  bags on the hot calls, directions are true (what dunstkreis wants, pass.ts:39-44).
- `sun.direction`/`moon.direction` are unrefracted: a renderer without its own refraction draws the Sun about 0.5° low
  at the horizon. Document it on `direction`, or add a refracted helper (section 4).
- `moon.librations` and `moon.positionAngleOfAxis` are geocentric; the observer's ones need the `topocentric*` names.
  The consumers disagree: nachtgestirn's renderer uses topocentric, sternenheer/renderer.ts:121-122 geocentric. The
  short name gives the less correct value for a renderer (up to about 1° of libration).
- `julianDay` vs `julianDayUT` (section 3.1): the short name should be the safe one.
- `earthshine` returns a relative strength with Jensen's albedo 0.19 baked in, not a physical quantity; nachtgestirn
  computes lux from `180 - phaseAngle` and `distance` itself. Its role in 1.0 is unclear (section 11).
- `moon.MEAN_RADIUS_KM` is 1737.1 (moon.ts:36, from osgHimmel); nachtgestirn has 1737.4 (orientation.ts), which is the
  volumetric mean radius on the NSSDC sheet the docstring cites.

## 6. Scalability

- Per-frame cost is negligible (chapter: about 2 µs per precise Sun call). Single-entry caches for nutation
  (earth.ts:36-40) and the Moon's series (moon.ts:178-184) absorb the chain's repeated calls at one instant.
- `stars.horizontalMatrix` is O(1) per frame and the right tool for a catalog. `stars.horizontalPosition` and
  `stars.apparentPosition` rebuild the precession matrix, JDE and sidereal time per star (stars.ts:125, 135); a 9k
  loop is wasteful but documented.
- The redundant work is in the composite calls: `horizontalPosition` computes `apparentSiderealTime` twice (sun.ts:153
  and 169, moon.ts:288 and 304); `brightLimbAngle` runs the topocentric chain three times (moon.ts:493-496).
  Harmless at this cost.
- Tree-shaking, measured with rolldown on `dist` (minified): `sun.direction` alone 10.3 KB, everything 23.5 KB, but
  `fromDate` + `julianDayUT` alone 5.3 KB because all three data tables stay in. Cause: module-level
  `flatTable(...)` calls (earth.ts:34, moon.ts:148-149) that the bundler cannot prove pure; `sideEffects: false` does
  not help inside the one shared chunk. Namespaces as object literals tree-shake well enough otherwise (moon tables
  dropped from the `sun.direction` bundle).
- Namespace objects are plain mutable objects (index.ts:53-147): any importer can reassign `sun.direction` for all.

## 7. Composability

What the other packages take as plain inputs, and how many calls produce it:

| Consumer input | From sternzeit | Calls |
|---|---|---|
| dunstkreis `sunDirection` (true) | `sun.direction(time, obs)` | 1 |
| dunstkreis `sunAngularDiameter` | `sun.apparentAngularDiameter(julianEphemerisDay(time))` | 2 |
| dunstkreis/gewoelk `moonDirection` | `moon.direction(time, obs)` | 1 |
| dunstkreis `moonAngularDiameter` | `moon.topocentricAngularDiameter(time, obs)` | 1 |
| nachtgestirn `MoonOrientationInput` | `direction`, `topocentricLibrations`, `topocentricPositionAngleOfAxis`, `parallacticAngle` | 4 |
| nachtgestirn light | `moon.sunDirection`, `moon.phaseAngle(jde)`, `moon.distance(jde)` | 3 + JDE |
| nachtgestirn `EarthShadow` | `eclipse.lunar(jde)` radii, axis from `sun.direction`, `moonCenterKm` needs the geocentric Moon direction | 3 + a hand-built direction |
| sternenheer sky rotation | `stars.horizontalMatrix(time, obs)` | 1 |
| sternenheer local sidereal time | `apparentSiderealTime(time) + observer.longitude` | 1 + arithmetic |

Gaps: the geocentric Moon direction (section 4); no one-call frame bundle; JD (UT) in hand but `AstronomicalTime`
required (section 2). Decoupling holds: no package imports sternzeit at runtime; dunstkreis, nachtgestirn and
sternenheer list it as a dev dependency for tests and docs only.

## 8. Docs

README against code:

- No install line, no quick start, no API overview. The README is status, conventions and references; the chapter
  carries all the examples. An npm reader gets no usage.
- README.md:41 time rule is wrong for the four UT-taking time functions (section 3.2).
- README.md:23 "see `.` vs. `./approx` in `package.json#exports`": fine but the only pointer to the second entry.
- No stale names found; conventions (`heightM`, `temperatureC`, `axisOffsetKm`, `Observer`, ENU) match the code.

Chapter examples (sternzeit.mdx): checked the six `ts` blocks; all names and signatures match the current API.

JSDoc coverage: every exported function has a docstring. Missing: 7 types (`EquatorialCoords`, `EclipticalCoords`,
`HorizontalCoords` coords.ts:4-18, `JulianDay` time.ts:18, `MoonLibration` moon.ts:372, `SolarEclipseState`
eclipse.ts:19, `LunarEclipseState` eclipse.ts:95) and the 5 namespace objects (index.ts and approx.ts, `//` comments
only): 12 public names. In `dist/index.d.ts` the 10 namespace constants are emitted as bare `number` with no
docstring (e.g. `MEAN_RADIUS_KM: number;`), so their docs and literal values are lost for consumers.

Source citations: consistent "Meeus 47.1", "Meeus ch. 47", "Meeus table 22.A", "Jensen et al. 2001" as README.md:51
defines. Deviations: bare "(ch. 22)" without "Meeus" (earth.ts:100, sun.ts:51), "(ch. 25)" (moon.ts:131); no source
on `sun.apparentAngularDiameter` (sun.ts:209), `moon.apparentAngularDiameter` (moon.ts:345) or
`ATMOSPHERE_THICKNESS_KM` (earth.ts:12, the README cites Nishita/Bruneton); NSSDC links are `http://`.

## 9. Tests

108 tests, all pass in 3.6 s, no browser.

- Golden values: Meeus' worked examples for ch. 7, 12, 13, 21, 22, 25, 40, 47, 48, 53 (time, sun, moon, earth, stars
  specs). Real eclipses: 2024-04-08, 2026-08-12, 2022-11-08 and canon diameter ratios (eclipse.spec.ts).
- Cross-check: astronomia over nutation, sidereal time, Sun, Moon, topocentric, phase, librations, refraction, JD in
  both calendars, ΔT (astronomia.spec.ts).
- Sweeps: approx vs precise for Sun (J2000 to J2050), Moon, phase angle, nutation over a century; lunation stepping.
- Not covered: export list (nothing pins the 1.0 surface); approx/precise parity of `stars` and top level, and of
  signatures (earth.spec.ts:28-38 checks keys of four namespaces only); the built `dist` through the `exports` map
  (tests import `src`); polar observers (latitude ±90, where `equatorialToHorizontal`'s azimuth degenerates); far
  dates (before -500, after 2150) for NaN or jumps; ΔT continuity at 1962 and at the polynomial joins;
  `parallacticAngle` beyond astronomia; `vectorToEquatorial` at the poles.

## 10. Findings, ranked

P0: must change before 1.0, any later change breaks callers silently.

1. time.ts:39: `julianDay` ignores `utcOffsetSeconds`, unlike every sibling. Fix: make `julianDay` apply the offset
   (today's `julianDayUT`), keep `julianDayUT` as an alias or drop it, and the raw one internal.
2. earth.ts:266: `earth.apparentAltitude` includes the horizon dip, contradicting `atmosphericRefractionFromApparent`'s
   `apparentAltitude`. Fix: rename to `altitudeAboveHorizon` (or `visibleAltitude`), keep the dip there.
3. stars.ts:124: `stars.apparentPosition` is the mean place of date. Fix: rename to `positionOfDate` (approx likewise),
   or add nutation and aberration so the name is true.
4. eclipse.ts:22: `SolarEclipseState.positionAngle` is clockwise from up, `brightLimbAngle` (moon.ts:488)
   counterclockwise. Fix: make the solar one counterclockwise from up, as the Moon's angles are.

P1: should change before 1.0.

5. earth.ts:34, moon.ts:148-149: module-level `flatTable` keeps all tables in every bundle. Fix: `/* @__PURE__ */`
   on the calls, or build lazily on first use.
6. earth.ts:12-18, 215-231; time.ts:25-32, 210-218; stars.ts:40: trim the unused surface (`APPARENT_MAGNITUDE_LIMIT`,
   both `ATMOSPHERE_THICKNESS_*`, `viewDistanceWithinAtmosphere`, `B1900`, `B1950`, `J2050`, `STANDARD_EQUINOX`, the
   two `...SinceStandardEquinox`, `multiplyMatrix3`). Fix: remove now; adding back later is not breaking.
7. sun.ts:81, 91: precise `trueAnomaly`/`trueLongitude` unnormalized, approx normalized. Fix: `normalizeDegrees` in
   both entries.
8. index.ts:53-147, approx.ts:58-152: namespaces are mutable literals; constants lose docs and literal types in d.ts.
   Fix: per-namespace modules re-exported with `export * as sun` (frozen, documented), or `Object.freeze(... as const)`.
9. README.md:41: time rule wrong for `deltaT`, `julianEphemerisDay`, `fromJulianDay`, `dateFromJulianDay`. Fix: "a
   bare Julian Day is TT, except in the time conversions, which take UT".
10. README.md: no install, no quick start. Fix: add the chapter's two-call example and the `./approx` line.
11. tests: no pinned export list and no signature parity. Fix: a snapshot of `Object.keys` per entry and namespace, and
    approx.ts members typed with `satisfies typeof precise.<ns>` (would have caught finding 3.8).
12. earth.ts:226: approx `viewDistanceWithinAtmosphere` signature differs (moot if 6 removes it). Fix: accept and ignore
    `refractionCorrected`, or apply refraction.

P2: nice.

13. time.ts:18: one `JulianDay` alias for UT and TT. Fix: add `type JulianEphemerisDay = number`, name params `jde`.
14. sun.ts:151 and all `(time, observer)` functions: accept `AstronomicalTime | Date` (additive), sparing the ~90
    `fromJulianDay` conversions.
15. moon.ts:678: no geocentric Moon direction. Fix: `moon.geocentricDirection(time, observer)` for nachtgestirn's shadow.
16. moon.ts:627: elongation is internal. Fix: export `moon.elongation(t)`, signed 0-360, which also gives waxing.
17. coords.ts / stars.ts:62-69, 154: move `equatorialToVector`, `vectorToEquatorial`, `equatorialToHorizontalMatrix`
    to the top level next to `horizontalToDirection`; type vectors as a shared readonly `Vector3`.
18. math.ts:43, 60: four positional numbers. Fix: overloads taking two coordinate objects.
19. moon.ts:478-505, 524: document every returned angle's range; normalize `parallacticAngle` or state -180 to 180.
20. stars.ts:178: `horizontalMatrix` could include nutation, once per frame, for free.
21. moon.ts:36: 1737.1 vs nachtgestirn's 1737.4 and NSSDC's volumetric mean. Fix: align on one value.
22. earth.ts:100, sun.ts:51, moon.ts:131, sun.ts:209, moon.ts:345, earth.ts:12: citation format and missing sources.
23. coords.ts:4-18, time.ts:18, moon.ts:372, eclipse.ts:19, 95, index.ts namespaces: add docstrings.
24. package.json: keyword `webgpu` for a package with none; NSSDC links to https.
25. Composite calls recompute sidereal time and topocentric chains (sun.ts:153/169, moon.ts:493-496): share them
    internally.
26. tests: polar observer, far dates, ΔT joins, a test against `dist`.

Count: P0 4, P1 8, P2 14.

## 11. Open questions for Daniel

1. Time arguments: keep the two-kinds rule (moment = UT record, bare JD = TT), or let every function take a moment
   too (`AstronomicalTime | Date`), so a frame needs no `julianEphemerisDay`? Widening is additive; a bare number
   meaning UT anywhere but the time conversions would not be.
2. `julianDay` (finding 1): make the short name apply the offset and drop `julianDayUT`, or keep both and rename the
   raw one?
3. Scope of `earth`: drop osgHimmel's air mass and magnitude constants for 1.0 (dunstkreis owns the air), or keep them
   for the port's completeness?
4. `earthshine`: keep the relative factor in 1.0, rename it (`earthshineFactor`), or leave earthshine to nachtgestirn?
5. Geocentric or topocentric as the default for `librations`/`positionAngleOfAxis`: swap the short names to the
   observer's (breaking, now or never), or keep them and steer consumers in the docs?
6. Rise/set, lunation phases, eclipse search: library functions after 1.0, or stay chapter code by design?
7. A per-frame bundle (`sky(time, observer)` returning every renderer input): in sternzeit, or in the showpiece?
8. ΔT data (`src/data/deltat.json`) changes results when refreshed: patch release, or minor?
9. `stars.apparentPosition`: rename (cheap) or make it truly apparent (nutation, aberration)?
