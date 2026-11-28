# @himmelszelt/sternzeit

Sidereal time and astronomical position math (sun, moon, stars) for sky
rendering. A TypeScript port of the astronomy core of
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
elongation, earthshine, eclipses, atmospheric refraction in both directions),
each with a precise (Meeus) and a cheaper approximate (Jensen et al.) variant.
Stars too: where a catalog star stands at a date (proper motion, then the
precession from J2000.0, Meeus ch. 21), its azimuth and altitude, and the one
rotation, `stars.horizontalMatrix`, that turns a whole J2000 catalog into the
observer's ENU frame for a renderer, with the precession and the nutation. The
catalog itself, its colors and its light in lux are
[`@himmelszelt/sternenheer`](../sternenheer)'s, which draws them.

## Units and conventions

- Angles are in degrees, everywhere: inputs, results and fields. Each function's docstring gives the range of what it
  returns.
- Other units are part of the name wherever a value is held without its docs at hand: constants
  (`MEAN_RADIUS_KM`), parameters (`heightM`, `temperatureC`) and fields (`axisOffsetKm`). A function's
  docstring gives the unit of what it returns (`moon.distance`, in kilometers).
- A place is an `Observer`: `{ latitude, longitude, heightM? }`, latitude positive north, longitude positive east,
  the height above sea level in meters. Whatever takes conditions at the observer (`apparentAltitude`) takes an
  `Observer` as is. Azimuths are compass azimuths, from north through east.
- Directions are unit vectors in the observer's ENU frame: x east, y north, z up. A y-up engine takes them as
  `(x, z, -y)`. They are true directions, without refraction: near the horizon the Sun and the Moon appear up to
  about half a degree higher.
- A moment is an `AstronomicalTime` (a date and time with its offset from UTC) or a JavaScript `Date`. A bare Julian
  Day is ephemeris time (TT, a `JulianEphemerisDay`, named `jde`), except in the time conversions (`deltaT`,
  `julianEphemerisDay`, `fromJulianDay`, `dateFromJulianDay`), which take one in UT. `julianEphemerisDay` converts
  either to TT.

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
- G. G. Bennett, "The Calculation of Astronomical Refraction in Marine Navigation" (Journal of Navigation,
  1982), and Þorsteinn Sæmundsson, "Atmospheric Refraction" (Sky and Telescope, 1986): atmospheric refraction.
  Meeus gives both directions as separate empirical fits: Bennett's (16.3) takes the apparent altitude
  (`atmosphericRefractionFromApparent`, what a renderer warping a camera ray needs), Sæmundsson's (16.4) the
  true one (`atmosphericRefraction`). They differ by ~5' at the horizon and are not interchangeable.
  `apparentAltitude` adds the latter to a true altitude and lowers the horizon by its dip, for rising and setting.
- J. Laskar (Astronomy and Astrophysics 157, 1986): the mean obliquity, by way of Meeus 22.3.
- F. Espenak, J. Meeus, [*Five Millennium Canon of Solar Eclipses*](https://eclipse.gsfc.nasa.gov/SEpubs/5MCSE.html)
  (NASA TP-2006-214141), fitted to L. V. Morrison, F. R. Stephenson (2004): ΔT before 1962 and after the last
  observation; since 1962 the IERS' observed values (`src/data/deltat.json`).
- H. C. van de Hulst, *Multiple Light Scattering* (1980): earthshine.
- Daniel Müller (now Limberger), Juri Engel, Jürgen Döllner,
  ["Single-Pass Rendering of Day and Night Sky Phenomena"](https://diglib.eg.org/items/0b9332fd-d155-452a-b9e0-1c605d557730)
  (VMV 2012): lunar eclipse phase parameterization (`eclipse.ts`).

The tests cross-check the implementation against [astronomia](https://github.com/commenthol/astronomia), an
independent JavaScript implementation of Meeus (`tests/astronomia.spec.ts`, a dev dependency only).

## License

MIT, see [LICENSE](LICENSE).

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

