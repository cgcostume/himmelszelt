# @himmelszelt/sternzeit

Sidereal time and astronomical position math (sun, moon, planets, stars) for
sky rendering. A TypeScript port of the astronomy core of
[osgHimmel](https://github.com/cgcostume/osghimmel), with no rendering or
DOM dependencies, usable from Node, a worker, or any renderer.

Part of the `@himmelszelt/*` family (see [dunstkreis](https://github.com/cgcostume/himmelszelt/tree/main/packages/dunstkreis)
for atmosphere rendering). Modules are intentionally decoupled: consumers
compute positions here and pass plain vectors/angles into the rendering
packages themselves.

New to terms like nutation, obliquity, or libration? The [himmelszelt site](https://himmelszelt.dev) explains every one of them, right where it is used.

## Install

```sh
pnpm add @himmelszelt/sternzeit
```

Each namespace (`moon`, `planets.mars`) is a module of its own in `dist`, so a bundler that shakes namespace imports,
rolldown for one, keeps only the members used: `moon.eclipticalPosition` alone is 4 kB minified. esbuild keeps a whole
namespace that an entry re-exports (`moon` 33 kB, one planet 109 kB with all seven), but not one imported from its own
subpath, which every namespace has, the approximate ones under `/approx/`:

```ts
import * as mars from "@himmelszelt/sternzeit/planets/mars";
import * as moon from "@himmelszelt/sternzeit/approx/moon";

const place = moon.eclipticalPosition(2461000.5);
const magnitude = mars.apparentMagnitude(2461000.5);
```

From a subpath the namespace is the same object as from the entry; esbuild then keeps 4.2 kB for
`moon.eclipticalPosition` and 40 kB for `mars`.

## Quick start

```ts
import { fromDate, sun } from "@himmelszelt/sternzeit";

const toSun = sun.direction(fromDate(new Date()), { latitude: 52.39, longitude: 13.09 });
```

`toSun` is the unit vector towards the Sun in the observer's ENU frame, x east, y north, z up. A `Date` works in place
of `fromDate(...)` too. The approximate variants, after Jensen et al., have the same names and signatures on a second
entry, so switching is a change of the import path:

```ts
import { sun } from "@himmelszelt/sternzeit/approx";
```

## What it does

Julian Day conversions, ΔT (IERS observations since 1962, Espenak & Meeus'
polynomials around them), mean and apparent sidereal time, and Sun/Moon/Earth
position math (coordinates, orbital elements, nutation, apparent position,
distance, optical and physical libration, parallactic angle, phase and
elongation, earthshine as a share of sunlight, eclipses, atmospheric refraction
in both directions and the horizon's dip at any height), each with a precise
and a cheaper approximate (Jensen et al.) variant. The precise Sun is VSOP87,
truncated, by Meeus' higher accuracy method: within 0.6" of JPL from 1900 to
2100; the precise Moon is Meeus' series, within 18".
Moments too: rising, setting, transit and twilight (`sun.rising`, `moon.setting`,
`sun.altitudeCrossing`), the Moon's phases (`moon.nextPhase`, `moon.lunation`), and
eclipses of the Moon and, for one place, of the Sun (`eclipse.nextLunar`,
`eclipse.nextSolar`), each a `Date` or null.
Stars too: where a catalog star stands at a date (proper motion, then the
precession from J2000.0, Meeus ch. 21: `stars.meanPosition`; with the nutation
and the aberration, ch. 23: `stars.apparentPosition`), its azimuth and altitude,
and the one rotation, `stars.horizontalMatrix`, that turns a whole J2000 catalog
into the observer's ENU frame for a renderer, with `stars.aberration` the vector a
shader adds per star. The catalog itself, its colors and its light in lux are
[`@himmelszelt/sternenheer`](../sternenheer)'s, which draws them.
The planets too, Mercury to Neptune, each its own namespace (`planets.mars`):
the apparent place, distance and size, phase angle, illuminated fraction,
elongation, the apparent visual magnitude, where it stands in the observer's
sky, and its rising, setting and transit. A bundle carries only the planets it
uses.

```ts
import { julianEphemerisDay, planets } from "@himmelszelt/sternzeit";

const now = new Date();
const toJupiter = planets.jupiter.direction(now, { latitude: 45, longitude: 7 });
const magnitude = planets.jupiter.apparentMagnitude(julianEphemerisDay(now));
```

The precise planets are VSOP87, truncated to half a pixel of a telescope's
view (3.6" a pixel) where VSOP87 itself is that close to JPL's ephemeris, placed
as Meeus ch. 33 has it: within 1.5" to 1.7" of JPL from 1900 to 2100 for
Mercury to Saturn, 2.6" and 3.7" for Uranus and Neptune, where VSOP87 itself
strays by 2.1" and 3.6"; from -1000 to 3000 within 2.6" (Mercury) to 56"
(Neptune). The approximate ones are Standish's Keplerian elements for 3000 BC to
3000 AD: within 75" (Mercury) to 1,420" (Saturn) from 1900 to 2100. The
magnitudes are Mallama and Hilton's of 2018, as the Astronomical Almanac and
JPL's Horizons take them, Saturn's rings in, within 0.017 of Horizons' (0.02
from the approximate entry; each planet's docstrings give its own numbers). A planet's color is not a position's:
it is [`@himmelszelt/sternenheer`](../sternenheer)'s.

## API

Both entries export these names with the same signatures; each docstring gives the units, the range and the source.

- Time: `julianDay`, `julianDayFromDate`, `julianDay0UT`, `julianEphemerisDay`, `modifiedJulianDay`, `fromDate`,
  `fromJulianDay`, `toDate`, `toUTC`, `dateFromJulianDay`, `deltaT`, `J2000`; types `AstronomicalTime`, `JulianDay`,
  `JulianEphemerisDay`, `JulianCenturies`.
- Sidereal time: `siderealTime` (mean), `apparentSiderealTime`.
- Coordinates: `eclipticalToEquatorial`, `equatorialToHorizontal`, `equatorialToTopocentric`, `horizontalToDirection`,
  `equatorialToVector`, `vectorToEquatorial`, `equatorialToHorizontalMatrix`; types `EclipticalCoords`,
  `EquatorialCoords`, `HorizontalCoords`, `Observer`, `Direction`, `Vector3`, `Matrix3`.
- Angles: `angularSeparation`, `positionAngle`, `normalizeDegrees`, `DEG_TO_RAD`, `RAD_TO_DEG`, `ASTRONOMICAL_UNIT_KM`.
- `earth`: `EQUATORIAL_RADIUS_KM`, `MEAN_RADIUS_KM`, `GEOMETRIC_ALBEDO`, `orbitEccentricity`, `meanObliquity`,
  `trueObliquity`, `longitudeNutation`, `obliquityNutation`, `airDensityRatio`, `atmosphericRefraction`,
  `atmosphericRefractionFromApparent`, `apparentAltitude`, `altitudeAboveVisibleHorizon`, `visibleHorizonTrueAltitude`,
  `horizonDip`, `refractedHorizonDip`; type `RefractionConditions`.
- `sun`: `MEAN_RADIUS_KM`, `meanLongitude`, `meanAnomaly`, `equationOfCenter`, `trueLongitude`, `trueAnomaly`,
  `apparentLongitude`, `apparentEclipticalPosition`, `apparentPosition`, `distance`, `angularDiameter`,
  `equatorialHorizontalParallax`, `topocentricPosition`, `horizontalPosition`, `direction`, `rising`, `setting`,
  `transit`, `altitudeCrossing`, `CIVIL_TWILIGHT`, `NAUTICAL_TWILIGHT`, `ASTRONOMICAL_TWILIGHT`.
- `moon`: `MEAN_RADIUS_KM`, `MEAN_SYNODIC_MONTH`, `MEAN_NEW_MOON`, `meanLongitude`, `meanElongation`, `meanAnomaly`,
  `meanArgumentOfLatitude`, `meanAscendingNodeLongitude`, `eclipticalPosition`, `apparentEclipticalPosition`,
  `apparentPosition`, `distance`, `angularDiameter`, `topocentricAngularDiameter`, `equatorialHorizontalParallax`,
  `topocentricPosition`, `horizontalPosition`, `direction`, `geocentricDirection`, `opticalLibrations`, `librations`,
  `topocentricLibrations`, `positionAngleOfAxis`, `topocentricPositionAngleOfAxis`, `parallacticAngle`,
  `brightLimbAngle`, `sunDirection`, `phaseAngle`, `illuminatedFraction`, `elongation`, `elongationInLongitude`,
  `earthshineRatio`, `earthshineRatioOf`, `rising`, `setting`, `transit`, `altitudeCrossing`, `nextPhase`, `lunation`;
  type `MoonLibration`.
- `eclipse`: `solar`, `lunar`, `nextSolar`, `previousSolar`, `nextLunar`, `previousLunar`; types `SolarEclipseState`,
  `LunarEclipseState`, `SolarEclipse`, `SolarEclipseKind`, `LunarEclipse`, `LunarEclipseKind`,
  `EclipseSearchOptions`.
- `stars`: `properMotion`, `precessionAngles`, `precessionMatrix`, `meanPosition`, `apparentPosition`, `aberration`,
  `horizontalPosition`, `horizontalMatrix`, `applyMatrix3`; type `CatalogStar`.
- `planets`: `mercury`, `venus`, `mars`, `jupiter`, `saturn`, `uranus`, `neptune` (`planets.mars`), each:
  `EQUATORIAL_RADIUS_KM`, `POLAR_RADIUS_KM`, `apparentEclipticalPosition`, `apparentPosition`, `distance`,
  `angularDiameter`, `equatorialHorizontalParallax`, `phaseAngle`, `illuminatedFraction`, `elongation`,
  `elongationInLongitude`, `apparentMagnitude`, `topocentricPosition`, `horizontalPosition`, `direction`, `rising`,
  `setting`, `transit`, `altitudeCrossing`.
- Events, for the `rising`, `nextPhase` and `nextLunar` above: types `RiseSetOptions`, `CrossingDirection`,
  `MoonPhase`, `Lunation`.

## Units and conventions

- Angles are in degrees, everywhere: inputs, results and fields. Each function's docstring gives the range of what it
  returns.
- Other units are part of the name wherever a value is held without its docs at hand: constants
  (`MEAN_RADIUS_KM`), parameters (`heightM`, `temperatureC`) and fields (`axisOffsetKm`). A function's
  docstring gives the unit of what it returns (`moon.distance`, in kilometers).
- A place is an `Observer`: `{ latitude, longitude, heightM? }`, latitude positive north, longitude positive east,
  the height in meters above the ellipsoid, which is sea level to within 100 m. Whatever takes conditions at the
  observer (`earth.apparentAltitude`) takes an `Observer` as is. Every function that takes an observer or a height
  holds from sea level to orbit: refraction and the dip follow the standard atmosphere, parallax the ellipsoid. Below
  sea level the parallax takes the height as given, refraction the standard atmosphere's denser air down to -5 km
  (4 % more at the Dead Sea, -430 m) and held there below, and the dip is 0: the horizon is the terrain's.
  Azimuths are compass azimuths, from north through east.
- Altitudes: the true altitude (`horizontalPosition`) is without refraction; `earth.apparentAltitude` adds it, both
  against the astronomical horizontal; `earth.altitudeAboveVisibleHorizon` counts from the horizon line, which sinks
  by `earth.refractedHorizonDip` with height. Rising and setting are where it crosses 0 for the upper limb.
- Directions are unit vectors in the observer's ENU frame: x east, y north, z up. A y-up engine takes them as
  `(x, z, -y)`. They are true directions, without refraction: on the horizon the Sun and the Moon appear 0.57° higher
  at sea level and up to 1.15° from high up.
- Geocentric or the observer's: a quantity of the body itself or in a frame fixed to the sky (position, distance,
  size, orientation, phase) is geocentric under Meeus' name and takes a `jde`, and its docstring opens with
  "Geocentric" and names its twin; the observer's twin is prefixed `topocentric` and takes `(time, observer)`
  (`moon.librations`, `moon.topocentricLibrations`). A quantity that only exists in the observer's frame
  (`horizontalPosition`, `direction`, `parallacticAngle`, `brightLimbAngle`, `eclipse.solar`) is unprefixed, and a
  geocentric value in that frame is prefixed `geocentric` (`moon.geocentricDirection`). For the Moon on a renderer's
  disc, take the `topocentric` twins: the geocentric librations are up to 0.96° off.
- A moment is an `AstronomicalTime` (a date and time with its offset from UTC) or a JavaScript `Date`. Before
  20 May 2027 it is read as UT1, which UTC keeps within 0.9 s of until then: 13.5" of Earth's turn, half an arc second
  of the Moon. From that day on UTC runs without leap seconds (CGPM Resolution 5, 2026), and the moment is read as UTC:
  TT is exactly 69.184 s ahead of it, and UT1 is TT less `deltaT`, as good as its forecast, which has UT1 - UTC at
  -0.22 s on that day (the IERS' Bulletin A of 3 December 2026: -0.28 s), -2.2 s in 2035, -8 s in 2050 and -101 s in
  2100, with the IERS' values to 5 November 2026. Moments before that day, back to antiquity, are read as before.
  A bare Julian Day is ephemeris time (TT, a `JulianEphemerisDay`, named `jde`), except in the time conversions
  (`deltaT`, `julianEphemerisDay`, `fromJulianDay`, `dateFromJulianDay`), which take one in UT. `julianEphemerisDay`
  converts either to TT. Events return a `Date`.
- Impossible input throws a `RangeError` that names the function and the value: a latitude beyond ±90°, a search
  window (`withinDays`, `withinYears`) that is infinite or negative. A NaN is a missing value, not a wrong one, and
  gives NaN, an invalid `Date` or null, without a throw. Longitudes of any size wrap.
- The approximate entry holds the Sun within 37" and the Moon within 7.2' of JPL from 1900 to 2100, within 75" and
  9.1' from 1400 to 2200; further out it drifts, by 0.3° for the Sun and 2.5° for the Moon at -1000. The precise one
  holds the Sun within 2.1" and the Moon within 2.6' from -1000 to 3000 (`tests/horizons.spec.ts`). The planets'
  bounds are in `tests/planets.spec.ts`; the bending of light by the Sun, up to 1.75" at its limb, is left out.

## References

osgHimmel itself originated as [Daniel Limberger](https://daniellimberger.de)'s (né Müller) master's thesis at
HPI: ["Photorealistisches Rendering atmosphärischer Effekte in geovirtuellen 3D-Umgebungen in
Echtzeit"](https://daniellimberger.de/resources/2012%20%E2%80%93%20Mueller%20%28now%20Limberger%29%20%E2%80%93%20Photorealistisches%20Rendering%20atmosphaerischer%20Effekte%20in%20geovirtuellen%203D-Umgebungen%20in%20Echtzeit.pdf)
(2012, German).

The sources cited throughout the code. The docstrings cite them short: `Meeus 47.1` is equation 47.1, `Meeus ch. 53`
chapter 53 and `Meeus table 22.A` a table of the 2nd edition; `Jensen et al. 2001` is the night sky model, and so on.

- Jean Meeus, *Astronomical Algorithms* (2nd ed., Willmann-Bell, 1998): the precise variants' main source.
- H. Wann Jensen, F. Durand, J. Dorsey, M. M. Stark, P. Shirley, S. Premože,
  ["A Physically-Based Night Sky Model"](https://graphics.cs.yale.edu/publications/physically-based-night-sky-model)
  (SIGGRAPH 2001): the approximate variants' main source.
- NSSDC planetary fact sheets: [Earth](https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html),
  [Moon](https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html),
  [Sun](https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html): mean radii and similar constants.
- P. Bretagnon, G. Francou, "Planetary theories in rectangular and spherical variables: VSOP87 solutions" (Astronomy
  and Astrophysics 202, 1988): the precise Sun and planets, from the VSOP87D series as IMCCE distributes them
  (`src/data/vsop87.json`, `pnpm data:vsop87`; `src/data/vsop87-<planet>.json`, `pnpm data:planets`).
- E. M. Standish, J. G. Williams, "Orbital Ephemerides of the Sun, Moon, and Planets" (Explanatory Supplement to the
  Astronomical Almanac, 1992), as JPL's ["Approximate Positions of the Planets"](https://ssd.jpl.nasa.gov/planets/approx_pos.html)
  lists it: the approximate planets, from the Keplerian elements for 3000 BC to 3000 AD (tables 2a, 2b).
- A. Mallama, J. L. Hilton, "Computing apparent planetary magnitudes for The Astronomical Almanac" (Astronomy and
  Computing 25, 2018), and their Ap_Mag program and test cases
  ([planetary-magnitudes](https://sourceforge.net/projects/planetary-magnitudes/)): the planets' magnitudes.
- B. A. Archinal et al., "Report of the IAU Working Group on Cartographic Coordinates and Rotational Elements: 2015"
  (Celestial Mechanics and Dynamical Astronomy 130, 2018), and its 2009 report (ibid. 109, 2011): the planets'
  radii, Uranus' pole, Mars' pole and rotation.
- G. G. Bennett, "The Calculation of Astronomical Refraction in Marine Navigation" (Journal of Navigation,
  1982), and Þorsteinn Sæmundsson, "Atmospheric Refraction" (Sky and Telescope, 1986): atmospheric refraction at sea
  level. Meeus gives both directions as separate empirical fits: Bennett's (16.3) takes the apparent altitude
  (`atmosphericRefractionFromApparent`, what a renderer warping a camera ray needs), Sæmundsson's (16.4) the
  true one (`atmosphericRefraction`). With height, Bennett's is carried by the density of the U.S. Standard
  Atmosphere 1976, and rays below the horizontal by Bouguer's invariant through their lowest point.
- B. Edlén, "The Refractive Index of Air" (Metrologia 2, 1966): air's refractivity, for the refracted dip.
- F. Espenak, NASA's [Five Millennium Catalog of Lunar Eclipses](https://eclipse.gsfc.nasa.gov/LEcat5/LEcatalog.html)
  (NASA TP-2009-214173) and its [shadow enlargement](https://eclipse.gsfc.nasa.gov/LEcat5/shadow.html): Danjon's
  enlarged shadow in `eclipse.lunar`; with the solar catalog and the phase tables, what the tests check against.
- J. Laskar (Astronomy and Astrophysics 157, 1986): the mean obliquity, by way of Meeus 22.3.
- F. Espenak, J. Meeus, [*Five Millennium Canon of Solar Eclipses*](https://eclipse.gsfc.nasa.gov/SEpubs/5MCSE.html)
  (NASA TP-2006-214141), fitted to L. V. Morrison, F. R. Stephenson (2004): ΔT before 1962, and where the forecast
  heads over the century after the last observation.
- IERS Earth Orientation Center (Paris Observatory), [EOP 20 C04](https://hpiers.obspm.fr/eoppc/eop/eopc04/), UT1 - UTC
  daily since 1962, and the U.S. Naval Observatory's [tai-utc.dat](https://maia.usno.navy.mil/ser7/tai-utc.dat):
  the observed ΔT since 1962, on January 1 of each year, on the last observed day and on the day a year before it
  (`src/data/deltat.json`, `pnpm data:deltat`). The forecast runs on at that year's rate with the seasonal term
  UT2 - UT1 of the IERS' [Bulletin A](https://maia.usno.navy.mil/ser7/ser7.dat): over the 365 days Bulletin A of
  3 December 2026 predicts, within 0.07 s of it (0.21 s with the five years' rate it replaced); in hindcasts from every
  week since 1980, 0.04 s RMS half a year ahead and 0.09 s a year ahead, against 0.09 s and 0.18 s.
- General Conference on Weights and Measures, [Resolution 5 of the 28th CGPM](https://doi.org/10.59161/CGPM2026RES5E)
  (2026), "On the technical actions needed to ensure the continuity of UTC": continuous UTC from 20 May 2027 and
  |UT1 - UTC| up to 3,600 s, from when a moment is read as UTC. TAI - UTC = 37 s until then by the IERS'
  [Bulletin C 72](https://datacenter.iers.org/data/latestVersion/bulletinC.txt), so TT - UTC = 69.184 s.
- T. D. Robinson, ["Inferring and Interpreting the Visual Geometric Albedo and Phase Function of
  Earth"](https://doi.org/10.3847/PSJ/ae2ec6) (Planetary Science Journal 7, 12, 2026): Earth's geometric albedo in
  visible light, 0.242, for the earthshine of a Lambert sphere. NSSDC's fact sheet has 0.434, an extrapolation from
  EPOXI along a model with forward and backward scattering swapped, as the paper shows.
- Daniel Müller (now Limberger), Juri Engel, Jürgen Döllner,
  ["Single-Pass Rendering of Day and Night Sky Phenomena"](https://diglib.eg.org/items/0b9332fd-d155-452a-b9e0-1c605d557730)
  (VMV 2012): lunar eclipse phase parameterization (`eclipse.ts`).

The tests cross-check the implementation against [astronomia](https://github.com/commenthol/astronomia), an
independent JavaScript implementation of Meeus (`tests/astronomia.spec.ts`, a dev dependency only).

## License

MIT, see [LICENSE](LICENSE). The package carries tables of numbers from published sources, credited above:

| Table | What and from where | Terms at the source |
|---|---|---|
| ΔT since 1962 | IERS EOP 20 C04 (UT1 - UTC) and USNO tai-utc.dat (TAI - UTC), fetched 2026-12-05 | IERS: free to download, no terms of use stated; USNO: "Approved for public release: distribution unlimited" |
| ΔT before 1962 and ahead | Espenak and Meeus' polynomials, NASA TP-2006-214141 | "Permission is freely granted to reproduce any portion", with an acknowledgment of the source |
| The Sun and the planets | VSOP87D's terms, truncated, from IMCCE's files (Bretagnon and Francou 1988) | none stated at IMCCE |
| The Moon and the nutation | Meeus' tables 47.A, 47.B and 22.A (the IAU 1980 nutation) | none stated; the book is copyrighted, the coefficients are the published theories' |
| The approximate planets | Standish's Keplerian elements, as JPL lists them | published by JPL with the author's permission; no terms for the numbers |
| Magnitudes | Mallama and Hilton 2018's coefficients | from the paper; no terms stated for the numbers |

None of these sources asks more than credit. Where no terms are stated, that is said here plainly, not read as a
license.

## Development

Part of the [himmelszelt monorepo](https://github.com/cgcostume/himmelszelt); run these from the repository root.

```sh
pnpm install     # everything, once
pnpm build       # rolldown -> dist/*.js + dist/*.d.ts, for every package
pnpm typecheck
pnpm lint        # biome, repo-wide
pnpm test        # playwright
pnpm dev         # the site, where this library's chapter lives: http://localhost:4321/sternzeit/
```

