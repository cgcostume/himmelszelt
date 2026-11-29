# Hardening: @himmelszelt/sternzeit, 2026-11-29

Scope `packages/sternzeit` only. The public surface is unchanged: `tests/surface.spec.ts` and `tests/parity.spec.ts`
pass as before, no export added, removed or renamed, no signature changed. Read before this: the correctness review
of 11-28 and `tasks/sternzeit.md` (not repeated here). The state of the art check is a separate report
(`2026-11-29-sternzeit-sota.md`); three of its doc corrections are folded in (end of section 1).

Verification: 177 tests pass (148 before), in 4.8 s. `pnpm typecheck` clean, `pnpm lint` exit 0 (23 warnings, all in
the site's CSS, outside scope). The package builds. The site's chapter at http://localhost:4321/sternzeit/ loaded under
the GPU lock with Playwright: no console errors. A one-function import, rolldown minified, before and after:
`julianDay` 473 and 474 B, `sun` 20.4 and 20.3 kB, `moon` 30.5 and 30.5 kB, `stars` 17.8 and 17.8 kB. Module scope did not
change.

New reference: `tests/data/jpl-horizons.json` (176 kB), from JPL Horizons (DE441), generic places only. It holds Sun
and Moon geocentric every 97 days from 1900 to 2100 (apparent RA/Dec, and geometric distance from vectors), every 8887
days from -1000 to 3000, and the topocentric sky every 89 hours through 2026 from 45° N 0° E at 0 m and at 408 km, from
33.9° S on the date line, and from 80° S 120° W at 1 km. To set the bounds I sampled more densely in scratch (3 days
from 1900 to 2100, 7 days from 1400 to 2200, 11 days for -1000 to -500 and 2500 to 3000); those files were not checked
in.

## 1. Found and fixed

Bugs:

- **`angularSeparation` returned NaN for equal points** (4 % of random equal pairs: the cosine rounds past 1) and lost
  all precision under 0.01". It is now Vincenty's atan2 form, exact at every separation. It sits under the solar
  eclipse search's separation and every cross-check. I found it when it broke a measurement against astronomia.
- **The precession and star matrices were chained in single precision.** `Matrix3` is a `Float32Array`, and every
  intermediate product was stored as one: `stars.meanPosition` was 0.19" off Meeus 21.4's rigorous precession
  (astronomia) at far dates. The chain is now double precision, and only the matrices handed out (`precessionMatrix`,
  `horizontalMatrix`, `equatorialToHorizontalMatrix`) are rounded once. Now within 1e-9" of astronomia from -1000 to
  3000. An internal `horizonRotation` holds the double version of `equatorialToHorizontalMatrix`.
- **`fromJulianDay` gave negative hours for negative Julian Days** (JD -10 became hour -12). Meeus' INT is now the floor
  in `julianDay` and `fromJulianDay`. That is identical for every argument Meeus' formulas see from JD 0 on, and keeps
  both valid before -4712. The docstring said "valid for years from -4712 on"; it now holds for any year. Dead
  `toInt`/`frac` removed.
- **The README and approx.ts accuracy claims for the approximate entry were wrong** against JPL. "Moon within 6.5'" is
  7.06' (1900 to 2100). "Within 41" and 4' from 1400 to 1900" is 72.5" and 9.0'. Now: Sun 37" and Moon 7.2' from 1900
  to 2100, 75" and 9.1' from 1400 to 2200, drifting by 0.3° and 2.5° at -1000. For the precise entry, "an arc minute
  or two for three millennia" is now the measured Sun 2.1" and Moon 2.6' from -1000 to 3000. "Moon within 17"" is
  17.6" with 3-day sampling: now 18".

Wrong or loose docstrings, each number checked by a test now:

| Where | Said | Is |
|---|---|---|
| moon.ts `eccentricityCorrection` | "unrelated to `earth.orbitEccentricity`" | it is exactly e(T)/e(J2000), Meeus 47.6 |
| moon.ts `physicalTerms`, `librationsApprox` | physical libration "below 0.04°" | each term is; together up to 0.06° |
| moon.ts `MoonLibration.longitude` | within ±8 | ±8.2 (8.14 seen) |
| moon.ts `topocentricAngularDiameter` | 1.7 %, 1.8 % from 408 km | 1.8 %, 1.9 % at the closest perigees |
| moon.ts `phaseAngleApprox` | 0.7°, 2.8°, 5° | 0.71°, 2.9°, 5.1° |
| moon.ts `sunDirection` | up to ~0.15° | 0.16° (0.156 seen) |
| sun/moon `direction`, README | "about 0.5° higher" near the horizon | 0.57° at sea level, up to 1.15° from high up |
| sun.ts `angularDiameter` | at most a 23,000th larger from the observer | a 21,600th from 408 km |
| sun.ts `distance` | within 300 km of JPL | 303 km by the state of the art check's sampling: 310 |
| earth.ts nutation | 18.9", 9.95" | 18.95", 9.957": 19.0", 9.96" |
| earth.ts `airDensityRatio` | 5e-6 at 86 km | 5.7e-6 |
| stars.ts `aberration` | "a twentieth of a Moon's radius" | 20.5" is a ninetieth of the Moon's diameter |
| stars.ts nutation matrix and `meanPosition` | up to 17", 18.9" | 19.0" |
| stars.ts `precessionMatrixApprox` | 1.0" at 1900 | 1.03": 1.1" |
| events.ts `nextPhase` | 25 s of Meeus ch. 49 | 25 s for 2000 to 2030, 36 s from 1900 to 2100: 40 s |
| events.ts `nextPhaseApprox` | some 13 minutes | 9.2 minutes from 1900 to 2100: 10 |

Quality:

- moon.ts: the total librations and the axis' position angle were written out twice, geocentric and topocentric. They
  are now `totalLibrations` and `axisOfDate`, so `positionAngleOfAxis` no longer computes the physical terms twice. The
  Moon's equator inclination is in degrees like everything in TS (it was a radian constant without a unit in its
  name).
- events.ts: `crossing` had a `backwards` branch no caller used. Removed, along with a docstring that did not parse.
- earth.ts: `horizonDip` and `horizonDipApprox` used their own copy of the radius in meters. Some comments over 120
  columns were reflowed.
- sun/moon `topocentricPosition`: the docstrings named source files and "below"; they now state the shift, the source
  (Meeus 40.2, 40.3) and the twin. `equatorialToTopocentric` says it is rigorous at any height. `properMotion` cites
  Meeus ch. 21 and says the motion is linear.

From the state of the art check (section 10), each number checked here:

- events.ts `sunRising`: "the almanacs' -50'" is -50.2' to -50.7' with the day's semidiameter (34.48' plus 15.76' to
  16.26'). Computed.
- earth.ts `atmosphericRefractionFromApparent`: "within 2' of a traced ray" is 1.5' at Meeus' 10 °C and 1010 hPa
  (against the 11-28 trace in `earth.spec.ts`) and 2.2' at 15 °C and 1013.25 hPa. The second number is the SOTA
  check's trace; I could not rerun it.
- stars.ts `aberration`: the diurnal part is for an observer turning with Earth, 0.34" at 408 km. One in orbit at
  7.7 km/s has up to 5.3" of its own, which the function leaves out. 7.7 / 299,792 rad = 5.3", computed.
- The three "UTC within 0.9 s of UT1" sentences (README, time.ts:5, :18) are untouched, as asked.

## 2. Tests added

- `horizons.spec.ts`: both entries against JPL. Geocentric place and distance from 1900 to 2100. Far bands from -1000 to
  3000. Topocentric place, true azimuth and altitude, and the Moon's size from the four sites, 408 km included, from
  UTC moments through the library's own ΔT. Measured: precise Sun 0.44", Moon 9.6" (sparse), distance 270 km and
  11.5 km; topocentric precise Moon within 7.7" in the horizon at every site, 408 km as good as sea level; the Moon's
  size within 0.21".
- `readme.spec.ts`: runs the README's two code blocks against the entries. The quick start's `toSun` is a unit vector.
- `edges.spec.ts`: Meeus 17.a, and equal, 0.001" apart and opposite points. Meeus 13.a. `normalizeDegrees`. East and
  west of the date line give the same result for every observer function of both entries. A NaN latitude gives no
  finite number. Pole at 408 km stays finite. The Moon's topocentric place and size rebuilt from vectors on the
  ellipsoid, at 0 m, 1 m and 408 km, at the equator, near the south pole and at 179.9° E, within 0.01".
- `time.spec.ts`: approximate sidereal times within 0.12 s from 1900 to 2100, the equation of the equinoxes under 1.2 s.
  Negative Julian Days (JD -365 is -4713 Jan 1.5). Consecutive days across 1900, 2000, 2100. The last and first
  millisecond of a year. The Sun and the Moon move smoothly across midnight and year and century ends.
- `earth.spec.ts`: nutation maxima, dip-approx bounds, the refracted dip's share, density at 86 km, refraction on the
  visible horizon at 0, 10 and 408 km, the constants pinned to their sources.
- `moon.spec.ts`: phase-angle bands, ranges of both diameters, librations, P and the physical part from 1900 to 2100.
  Topocentric size against the geometry. `sunDirection`'s 0.16°.
- `stars.spec.ts`: approximate precession over the whole sky at 1900, 2000 and 2100. `meanPosition` against
  astronomia's rigorous precession from -1000 to 3000. The handed-out matrices are orthonormal Float32Arrays. (The old
  "within an arcsecond over this century" test used one star and contradicted the docstring's 2.1".)
- `astronomia.spec.ts`: the mean node (47.7). The principal phases against Meeus ch. 49 from 1900 to 2100, precise
  under 40 s, approx under 10 min.
- `events.spec.ts`: greatest lunar eclipse tightened from 25 s to the docstring's 20 s (19.4 s seen).

## 3. Exports against tests

P = precise, A = approx. "golden" is an independent value (Meeus example, JPL, NASA, IMCCE, astronomia); "prop" is a
property or consistency check only.

| Export | Test that fails if its numbers drift |
|---|---|
| `julianDay`, `fromJulianDay`, `julianDay0UT`, `modifiedJulianDay`, `toUT` | golden: Meeus 7.a, 7.b, astronomia; prop: round trips, negative JD |
| `fromDate`, `toDate`, `julianDayFromDate`, `dateFromJulianDay` | prop: instants kept, across the reform |
| `deltaT`, `julianEphemerisDay` | golden: IERS, astronomia; prop: joins |
| `siderealTime`, `apparentSiderealTime` | golden: Meeus 12.a, 12.b, astronomia (P); A against P |
| `angularSeparation`, `positionAngle` | golden: Meeus 17.a; prop: parallactic angle, edges |
| `eclipticalToEquatorial`, `equatorialToHorizontal`, `equatorialToTopocentric` | golden: Meeus 13.a, 13.b, 40.a |
| `equatorialToVector`, `vectorToEquatorial`, `horizontalToDirection`, `equatorialToHorizontalMatrix` | prop |
| `normalizeDegrees`, `DEG_TO_RAD`, `RAD_TO_DEG`, `ASTRONOMICAL_UNIT_KM`, `J2000` | prop, constants |
| `earth.*Nutation`, `meanObliquity`, `trueObliquity`, `orbitEccentricity` | golden: Meeus 22.a, 25.a, astronomia (P); A against P |
| `earth` refraction, dip, `airDensityRatio`, `visibleHorizonTrueAltitude`, `altitudeAboveVisibleHorizon` | golden: USSA76, ray trace, astronomia 16.3/16.4 |
| `earth.MEAN_RADIUS_KM`, `EQUATORIAL_RADIUS_KM`, `GEOMETRIC_ALBEDO` | constants |
| `sun.apparentPosition`, `apparentLongitude`, `trueLongitude`, `distance`, `apparentEclipticalPosition` | golden: JPL (P, A), VSOP87 via astronomia |
| `sun.meanAnomaly`, `meanLongitude`, `equationOfCenter`, `trueAnomaly` | golden: Meeus 25.a, astronomia (P); A: chain only |
| `sun.topocentricPosition`, `horizontalPosition`, `direction` | golden: JPL four sites, IMCCE rise and set |
| `sun.equatorialHorizontalParallax`, `angularDiameter` | golden: Meeus 40.1; range |
| `sun.rising`, `setting`, `transit`, `altitudeCrossing`, twilight constants | golden: IMCCE, ray trace at height |
| `moon.mean*` elements | golden: Meeus 47.a, astronomia node (P); A: through positions only |
| `moon.eclipticalPosition`, `apparentEclipticalPosition`, `apparentPosition`, `distance`, `equatorialHorizontalParallax` | golden: Meeus 47.a, astronomia, JPL |
| `moon.topocentricPosition`, `horizontalPosition`, `direction`, `geocentricDirection` | golden: JPL four sites, astronomia 40.2; prop: vectors |
| `moon.angularDiameter`, `topocentricAngularDiameter` | golden: JPL, NASA canon ratios; prop: vectors, range |
| `moon.opticalLibrations`, `librations`, `positionAngleOfAxis` | golden: Meeus 53.a, astronomia (P); range |
| `moon.topocentricLibrations`, `topocentricPositionAngleOfAxis` | prop: frame geometry (sea level only) |
| `moon.parallacticAngle`, `brightLimbAngle`, `sunDirection` | golden: astronomia 14.1; prop: vectors |
| `moon.phaseAngle`, `illuminatedFraction`, `elongation` | golden: Meeus 48.a, 49.a, 49.b, astronomia; A: bands |
| `moon.earthshineRatio`, `earthshineRatioOf` | golden: nachtgestirn's formula; A against P |
| `moon.nextPhase`, `lunation` | golden: NASA 2001 to 2030, Meeus ch. 49 1900 to 2100 |
| `moon.rising`, `setting`, `transit`, `altitudeCrossing` | golden: IMCCE |
| `moon.MEAN_SYNODIC_MONTH`, `MEAN_NEW_MOON`, `MEAN_RADIUS_KM` | constants, the stepping test |
| `eclipse.solar`, `lunar` | golden: NASA catalogs, canon ratios, 2022-11-08 |
| `eclipse.nextLunar`, `previousLunar`, `nextSolar`, `previousSolar` | golden: NASA catalogs, 2001 to 2100 |
| `stars.properMotion`, `precessionAngles`, `meanPosition`, `precessionMatrix` | golden: Meeus 21.b, astronomia 21.4 |
| `stars.apparentPosition`, `aberration`, `horizontalPosition`, `horizontalMatrix`, `applyMatrix3` | golden: Meeus 23.a, Ron and Vondrák via astronomia; prop |

Weak spots left: the approximate mean elements of Sun and Moon are tested only through the positions built from them.
`moon.topocentricLibrations` has no golden value and its geometry test runs at sea level only. `stars.properMotion`
has a golden value at one star and one date.

## 4. Left, as tasks

- sternzeit: test `moon.topocentricLibrations` and `topocentricPositionAngleOfAxis` at 408 km against the frame
  geometry, and against Horizons' sub-observer point (quantity 14) at the four sites.
- sternzeit: `stars.properMotion` is linear in RA and Dec, so a star near the pole drifts wrong over centuries and its
  declination can pass 90°. Space motion as a vector (Meeus ch. 63's rigorous form) would fix it. Results change for
  polar stars only.
- sternzeit: out-of-range inputs (latitude 95, `withinDays: Infinity`) are taken silently. Latitude 95 behaves as 85
  on the other side, and an infinite search never ends. API.md D5 asks for a throw. That is a behavior change, see Q
  below.
- sternzeit: an invalid moment makes `eclipse.nextLunar` walk all 1,240 lunations of its window before it returns
  null. An early return on a NaN Julian Day would save the time.
- sternzeit: `solarEclipseState` computes the sidereal time and the Moon's chain three times per call (horizontal
  positions plus the topocentric diameter). It could share them as `brightLimbAngle` does. Measure first.
- sternzeit: the CACHE_NUTATION and CACHE_SERIES switches exist "to measure what the cache saves". Decide whether they
  stay, or go now that the measurement is done.

## 5. Questions

The caller can decide (my recommendation first):

- Is a 176 kB JSON of JPL values acceptable in `tests/data`? It is not in the npm tarball. Recommend yes; it backs every
  accuracy claim of the README.
- Should `README.md` say where its accuracy numbers come from, as it now does by naming `tests/horizons.spec.ts`?
  Recommend yes.

Only the owner:

- Should observer functions throw on |latitude| > 90 and on non-finite `withinDays`/`withinYears` (API.md D5), or keep
  NaN in, NaN out? The signatures would not change, but behavior would.

## 6. Leftovers (sz-062 to sz-064)

The surface is unchanged (`surface.spec.ts` passes as it was). 186 tests pass (177 before), in 4.5 s. `pnpm typecheck`
clean, `pnpm lint` exit 0 (the 23 CSS warnings of the site), the package builds.

**sz-062, impossible input throws.** One check, `src/checks.ts`, internal. A latitude beyond ±90° throws a `RangeError`
naming the value and the public function (`sternzeit: a latitude of 95° is beyond the pole (sun.direction takes -90°
to 90°)`), so does a `withinDays` or `withinYears` that is infinite or negative (`sternzeit: a withinDays of Infinity
is no window to search (sun.rising takes a finite one from 0 on)`). NaN passes in both and gives NaN, an invalid
`Date` or null as before; 0 is an empty window and finds nothing. Longitudes of any size still wrap. The 30 functions
of an observer and the 10 searches were taken from the export list: `tests/invalid.spec.ts` finds them there by their
parameter names, in both entries, and pins both lists, so a new one cannot slip by. The README's conventions say how
invalid input is treated.

Heights, left as they are (none silently wrong as far as I can see, but one inconsistency for the owner):

- Parallax and every geometric use (`observerGeocentric`, the Moon's size, librations, aberration) take any height
  as is, below the ellipsoid too, and stay rigorous far above 408 km (the frame test runs at 408 km).
- Refraction and the dip (`earth.*`, rising and setting, the solar eclipse's horizon) clamp a negative height to 0:
  a place below sea level gets sea level's air and no dip. Defensible (the dip is to the terrain, which the library
  does not know), but the same `Observer` is then below sea level for parallax and at it for the air. Not decided.
- Above 86 km the standard atmosphere is isothermal, so refraction fades smoothly; the dip is geometric plus a
  vanishing share. Nothing breaks up to the Moon's distance; an infinite height gives NaN.

The site: no caller passes a latitude beyond 90° or an infinite or negative window. The sternzeit chapter's state
clamps the latitude to ±90 (`site/src/components/sternzeit/state.ts`, `placeOnEarth`); its windows are 0.5 days, a
day's length (`mooncalendar.ts`) and 20 years (`eclipse.ts`, nachtgestirn's `shadow.ts`). Every other place in the
site is a fixed one inside ±90°.

The chapter: the owner's server on 4321 serves stale `sun.ts` and `moon.ts` (without this work's changes, while
`eclipse.ts` is fresh), so the page there throws `moon.horizontalAndDiameterAt is not a function` until it is
restarted. A second `astro dev --ignore-lock` on port 4417, stopped after, loaded `/sternzeit/` under the GPU lock
with Playwright, scrolled through, nothing dragged: no console errors.

**sz-063, the topocentric librations at 408 km.** JPL Horizons' sub-observer point (quantity 14, ObsSub-LON east
positive and ObsSub-LAT, frame MOON_ME) and the north pole's position angle (quantity 17, NP.ang) from 45° N 0° E,
33.9° S 180° E and 80° S 120° W, each at 408 km, every 89 hours through 2026, and from Earth's center at the same
moments; added to `tests/data/jpl-horizons.json` under `librations`, with a note on the query. The test in
`horizons.spec.ts` checks the whole value and the diurnal part alone (from the place less from Earth's center, which
takes out how Meeus' mean axis and physical libration differ from JPL's MOON_ME frame). Measured, worst of the three
places:

| | l | b | P | diurnal l | diurnal b | diurnal P |
|---|---|---|---|---|---|---|
| precise | 0.0088° | 0.0276° | 0.0074° | 0.0001° | 0.0001° | 0.0005° |
| approx | 0.091° | 0.083° | 0.052° | 0.0014° | 0.0012° | 0.0008° |

The bounds are 0.012°, 0.03°, 0.01° and 0.0003°, 0.0003°, 0.001° (precise). The geometry is right at 408 km to under
half an arc second; the 0.03° in latitude is the geocentric model's, not the observer's. The weak spot of section 3
("no golden value") is closed.

**sz-064.** The four eclipse searches return null at once on a moment that is not a number: `nextLunar` took 196 ms to
walk its 1,240 lunations, `nextSolar` 118 ms; now 0.1 ms each (node, under the lock). `eclipse.solar` and its
approximation take the sidereal time once and the Moon's apparent place, parallax and distance once (internal
`moon.horizontalAndDiameterAt`), instead of three sidereal times and two chains. 6.22 against 5.92 µs a call under
the lock, two runs interleaved: under the 15 % noise line, since the series and nutation caches already caught most of
it. Bit for bit: a test composes the state from the public parts over 400 moments and three places in both entries,
and 7,500 values of the built package against HEAD's, outside the tests, differ in none.
