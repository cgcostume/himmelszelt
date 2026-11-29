# Planets in @himmelszelt/sternzeit, 2026-11-29

Task sz-060 (Q-58: planets are in 1.0). Scope `packages/sternzeit` only; nothing outside it changed except this file.
The public surface only grows: `tests/surface.spec.ts` gains `planets` and its seven namespaces, nothing else moved,
and the Sun's numbers are bit for bit what they were (its VSOP87 helpers moved into `src/vsop87.ts` unchanged).

Verification: 223 tests pass (186 before), in 5.6 s. `pnpm typecheck` exit 0, `pnpm lint` exit 0 (the site's 23 CSS
warnings, outside scope), `pnpm --filter @himmelszelt/sternzeit build` clean, `dist.spec`, `dist-types.spec` and the
README's examples run against the build.

## 1. Surface added

`planets.mercury`, `.venus`, `.mars`, `.jupiter`, `.saturn`, `.uranus`, `.neptune`, in both entries, each with the same
18 names and the same signatures in `.` and `./approx`:

| Name | Takes | Gives | Mirrors |
|---|---|---|---|
| `EQUATORIAL_RADIUS_KM`, `POLAR_RADIUS_KM` | | IAU 2015 radii, as Horizons takes them | `earth.EQUATORIAL_RADIUS_KM` |
| `apparentEclipticalPosition` | `jde` | λ, β of the true equinox, Meeus ch. 33 | `sun.`, `moon.` |
| `apparentPosition` | `jde` | α, δ of the true equinox | `sun.`, `moon.` |
| `distance` | `jde` | km, along the light's path (Meeus' Δ, Horizons' delta) | `sun.`, `moon.` |
| `equatorialHorizontalParallax` | `jde` | degrees, Meeus 40.1 | `sun.`, `moon.` |
| `topocentricPosition`, `horizontalPosition`, `direction` | `(time, observer)` | the observer's place, true altitude, ENU unit vector | `sun.`, `moon.` |
| `angularDiameter` | `jde` | the equator's, degrees | `sun.`, `moon.` |
| `phaseAngle`, `illuminatedFraction` | `jde` | i in degrees, k (Meeus 41.1) | `moon.` |
| `elongation` | `jde` | apparent longitude less the Sun's, 0 to 360 | `moon.elongation` |
| `apparentMagnitude` | `jde` | V, Mallama and Hilton 2018, geocentric | new |
| `rising`, `setting`, `transit`, `altitudeCrossing` | as the Sun's | `Date` or null | `sun.`, `moon.` |

Every observer function throws on a latitude beyond the pole, naming itself (`planets.mars.direction`), and the three
searches on an infinite or negative window, as `src/checks.ts` has it; `tests/invalid.spec.ts` now walks the planets'
namespaces too and pins the 49 observer functions and 21 searches. No new types.

Files: `src/planets.ts` (the chains, laws and generic functions, internal), `src/vsop87.ts` (VSOP87 loading and
summing, now shared with the Sun), `src/precise/planets.ts` and `src/approximate/planets.ts` (the namespaces),
`src/precise/planets/*.ts` and `src/approximate/planets/*.ts` (one module per planet, the functions bound to its data,
each with its own docstrings and numbers), `src/data/vsop87-<planet>.json` (7), `scripts/vsop87-planets.mjs`
(`pnpm data:planets`), `tests/planets.spec.ts`; edited `src/sun.ts`, `src/events.ts` (four helpers exported
internally), `src/index.ts`, `src/approx.ts`, `README.md`, `src/data/README.md`, `package.json`, and the tests
`surface.ts`, `parity.spec.ts`, `invalid.spec.ts`, `edges.spec.ts`, `dist.spec.ts`, `data/jpl-horizons.json`.

## 2. Accuracy against JPL Horizons (DE441)

Measured on 3-day tables, 24,350 moments a planet from 1900 to 2100 (the test file holds every 79th), 165 moments
from -1000 to 3000, and from four places through 2026 (45° N at 0 m and 408 km, 33.9° S on the date line, 80° S at
1 km). "Place" is the apparent α, δ in arc seconds; the bounds the docstrings state and the tests hold are the numbers
below, rounded up.

Precise (truncated VSOP87D):

| Planet | Place 1900-2100 | -1000 to 3000 | Topocentric / horizontal | Distance | Magnitude | Phase angle |
|---|---|---|---|---|---|---|
| Mercury | 1.58" | 2.5" | 0.9" / 2.6" | 840 km | 0.0024 | 0.007° |
| Venus | 1.58" | 3.5" | 0.9" / 2.6" | 370 km | 0.0013 | 0.003° |
| Mars | 1.39" | 10.9" | 0.5" / 2.6" | 600 km | 0.0037 | 0.011° |
| Jupiter | 1.64" | 10.5" | 1.2" / 2.7" | 3,400 km | 0.0005 | 0.008° |
| Saturn | 1.67" | 30.2" | 0.9" / 2.5" | 9,500 km | 0.0059 | 0.008° |
| Uranus | 2.54" | 53.4" | 2.1" / 3.2" | 19,900 km | 0.0015 | 0.007° |
| Neptune | 3.64" | 55.0" | 2.2" / 4.2" | 18,300 km | 0.0164 | 0.007° |

Approximate (Standish's elements):

| Planet | Place 1900-2100 | -1000 to 3000 | Topocentric / horizontal | Distance | Magnitude | Phase angle |
|---|---|---|---|---|---|---|
| Mercury | 70" | 61" | 54" / 56" | 15,100 km | 0.003 | 0.017° |
| Venus | 170" | 198" | 64" / 65" | 31,000 km | 0.003 | 0.046° |
| Mars | 433" | 339" | 81" / 80" | 139,000 km | 0.007 | 0.086° |
| Jupiter | 802" | 910" | 17" / 18" | 1,154,000 km | 0.007 | 0.037° |
| Saturn | 1411" | 1177" | 349" / 349" | 4,548,000 km | 0.019 | 0.048° |
| Uranus | 710" | 1412" | 331" / 334" | 6,037,000 km | 0.009 | 0.018° |
| Neptune | 354" | 599" | 134" / 134" | 3,496,000 km | 0.019 | 0.008° |

What it means on a screen (the hardening report's two views): the precise planets are within half a telescope pixel
(3.6") for Mercury to Saturn, 0.7 px for Uranus and 1 px for Neptune, and invisible in the wide view (200" a pixel).
The approximate ones are 0.4 px (Mercury) to 7 px (Saturn) off in the wide view.

Where the error comes from:

- **VSOP87 itself.** The whole series against DE441 from 1900 to 2100, through the same chain with the package's Earth:
  Mercury 0.62", Venus 1.29", Mars 1.01", Jupiter 1.52", Saturn 1.62", Uranus 2.13", Neptune 3.58"; more than 2° from
  the Sun 0.62", 1.29", 0.80", 0.63", 0.57", 1.55", 2.57". VSOP87 was fitted to DE200, and for Uranus and Neptune DE441
  has moved on; from -1000 to 3000 the whole series is 30" (Saturn), 53" (Uranus) and 54" (Neptune) off. Venus' 1.3"
  and part of Mars' are the Sun's own truncated Earth (0.3" heliocentric, seen from 0.27 au), which I did not touch.
- **The bending of light by the Sun**, which Horizons applies and Meeus does not: the outer planets' worst moments are
  all within 0.4° of the Sun (up to 1.75" at its limb, 0.47" a degree away, 0.09" at 5°). Left out, as Meeus does.
- **Horizontal against topocentric**: the 2" more are the package's sidereal time and UT1 reading, as for the Sun
  (its bound is 4" in the horizon against 1" on the sky).
- **Distances**: Horizons' delta is the light's path, as Meeus' Δ; the precise outer planets' tens of thousands of km
  are the radius series' truncation at ε times the planet's distance, a millionth of the distance.
- **Magnitudes**: Horizons takes Mallama and Hilton 2018, so the differences are the geometry's, except Neptune: after
  2000 Horizons adds eq. 17's phase term beyond 1.9° (0.016 at once, a step), as MH's Fortran does; the paper says the
  phase is to be ignored from Earth, and so does the package. Uranus, beyond 3.1°, Horizons does not.

Meeus' worked examples: 33.a, Venus on 1992 Dec 20 by the whole VSOP87: within 0.15" (approx 5.6"). 41.a: Δ 0.910948
(Meeus 0.910947), r 0.724604, cos i 0.29312, k 0.647. 45.a: Saturn's B 16.4419° (16.442), B' 14.6783° (14.679;
Meeus also moves the Sun by its aberration seen from Saturn, 0.0007°, which the magnitude does not need). Mallama and
Hilton's own test cases for all seven laws, within the phase angles Earth sees: within 0.001. Rising, transit and
setting of Venus, Mars and Jupiter at 45° N against Horizons' minute-step events: within 62 s, the minute Horizons
rounds to (test bound 75 s); at a rising the upper limb sits on the visible horizon within 1" at 0 m and at 408 km.
The approximate entry stays within its own bound plus the precise one's of the precise entry, every 9.7 days from
1900 to 2100.

Tests: `tests/planets.spec.ts` (37 tests, 1.6 s), plus the planets in `edges.spec.ts` (poles, far dates, the date
line, NaN, 408 km), `invalid.spec.ts`, `parity.spec.ts`, `surface.spec.ts`, `dist.spec.ts`.

How the data were fetched: Horizons API, 2026-11-29, `EPHEM_TYPE='OBSERVER'`, `ANG_FORMAT='DEG'`, `EXTRA_PREC='YES'`,
`CSV_FORMAT='YES'`, `CAL_FORMAT='JD'`. Geocentric `CENTER='500@399'`, `TIME_TYPE='TT'`, 1900-01-01 to 2100-01-02 every
3 days, `QUANTITIES='2,9,10,13,19,20,23,24'` for the centers 199 to 899; far the same every 8887 days from JD 1355807.5,
for Mercury, Venus and the barycenters 4 to 8 (Horizons has no planet centers before 1600); topocentric
`CENTER='coord@399'`, `COORD_TYPE='GEODETIC'`, `APPARENT='AIRLESS'`, `TIME_TYPE='UT'`, every 89 hours through 2026,
`QUANTITIES='2,4,20'`; events with `R_T_S_ONLY='TVH'`, `APPARENT='REFRACTED'`, a 1-minute step. The test file keeps
every 79th geocentric row (237 days), every 4th topocentric one and the first 45 events; the note in its `notes` says
so. The raw answers and the scripts are in the scratch directory under `planets/`, which a reboot clears.

## 3. Bytes

Data per planet, minified and compressed by brotli: Mercury 1.1 kB (133 terms), Venus 1.6 (193), Mars 5.8 (779),
Jupiter 4.2 (575), Saturn 5.3 (723), Uranus 3.9 (507), Neptune 1.3 (166): 23.3 kB for all seven.

Bundles, rolldown minified, brotli, from the source (as the site and a monorepo bundler see it):

| Import | Before | After |
|---|---|---|
| `julianDay` | 289 B | 289 B |
| `sun.direction` | 6,458 B | 6,458 B |
| `moon.direction` | 4,338 B | 4,338 B |
| `stars.horizontalMatrix` | 2,799 B | 2,799 B |
| `planets.mars.direction` + `apparentMagnitude` | | 13,265 B |
| the same of Mercury, Venus, Jupiter, Saturn, Uranus, Neptune | | 8,130, 8,586, 11,122, 12,296, 11,042, 8,339 B |
| all seven, direction and magnitude | | 32,362 B |
| approx, one planet, direction and magnitude | | 3,537 to 3,973 B |
| approx, all seven | | 7,374 B |
| the whole precise entry | 14,598 B | 39,336 B |
| the whole approx entry | 8,894 B | 12,387 B |

A no-planet import pays no byte. A one-planet import pays its data and the chain under it (about 6.9 kB of it is the
Sun's VSOP87 Earth, nutation and sidereal time, shared with `sun`).

`dist`: JS 169.5 kB before, 446.4 kB after (37 and 75 kB brotli); declarations 86.4 kB before, 174.4 kB after (the
seven namespaces' docstrings, twice).

**From `dist`, one planet carries all seven.** The build turns every `export * as` namespace into a getter object
(rolldown's `__exportAll`), which a consumer's bundler keeps whole: `sun.direction` from `dist` is 8,061 B (6,458 from
the source), `moon.direction` 11,311 B (4,338), and `planets.mars.direction` 32,470 B, all planets' data in. This was
so before (HEAD's `dist`: `sun` 8,064 B, `moon` 11,237 B); `preserveModules` does not change it (tried). No-planet
imports from `dist` stay free of planets. See Q below.

Time per call (node, under the lock, a new moment each call): precise `direction` and `apparentMagnitude` at two
moments 16 µs (Mercury) to 38 µs (Mars), approx 3.2 to 3.8 µs; `sun.direction` 3.7 and 0.7 µs. All seven precise
planets in a frame: under 0.2 ms.

## 4. Choices

- **Truncation bound.** Per planet the ε of Earth's script, with radius terms scaled by the planet's distance and each
  number rounded to what its term needs (a thirtieth of ε over 3,000 years; about 40 % fewer bytes than the source digits).
  ε is about the largest that keeps the planet within 1.8" (half a telescope pixel) of JPL from 1900 to 2100, or within
  0.5" of the whole series where VSOP87 itself is further off (Uranus, Neptune). A 1-pixel bound (3.6") would have
  saved 9 kB of the 23; a 1" bound is not reachable for Venus, Mars, Uranus and Neptune without a longer Earth, which
  would change the Sun.
- **Approx: Standish's long-span table (2a, 2b), not his 1800-2050 table 1 nor Meeus ch. 31.** Measured on the
  geometric geocentric place against the whole VSOP87, 1900-2100 and -1000 to 3000: table 1 is better inside its span
  (Mercury 48", Saturn 1324") but runs off outside it (Saturn 18° at -1000) and would jump at its edges; Meeus 31's mean
  elements are good for the inner planets (Venus 108") and poor for the outer ones (Saturn 3000", no great
  inequality); table 2 holds 70" to 1411" over the whole range in 112 numbers, about 0.6 kB. Earth is the barycenter
  of table 2 less the approximate Moon's share (worth 12" for Venus), and the J2000 ecliptic goes to the date's by
  Meeus 21.5.
- **Chain**: Meeus ch. 33 as written: Earth at t, the planet at t - τ with τ from a first pass, FK5 (32.3) on the
  geocentric λ, β, the aberration of 23.2 with Earth's eccentricity, the nutation. The light's bending is left out.
- **`distance` is the light's path** (Meeus' Δ, Horizons' delta), not the geometric distance at one instant as the
  Sun's and the Moon's are. Up to 75,000 km apart (Jupiter), a ten-thousandth; it is what the magnitude law takes.
- **`elongation` keeps the Moon's meaning** (apparent longitude less the Sun's, 0 to 360, east below 180), by API.md
  B4's one meaning per name. The almanacs' elongation is the separation, 0 to 180 with E or W; the docstring gives it
  as `angularSeparation(apparentPosition(jde), sun.apparentPosition(jde))`. See Q.
- **`apparentMagnitude`**: "apparent magnitude" is the IAU's and Mallama and Hilton's term; the Astronomical Almanac
  says "visual magnitude", Astronomy Engine `VisualMagnitude`, Horizons `APmag`. It is geocentric, as the almanac's:
  from 408 km it differs by 5 log of a ten-thousandth.
- **Magnitude laws**: MH eq. 2 (Mercury), 3 and 4 (Venus), 6 with L(λe) and L(Ls) (Mars; its rotation and pole of IAU
  2009, its face's longitude checked against Horizons' sub-observer points through the magnitude, 0.004), 8 (Jupiter),
  10 with the rings (Saturn; B and B' from Meeus 45's ring plane), 14 with eq. 13 (Uranus; IAU 2015 pole), 16
  (Neptune). Left out: the supplementary laws for phase angles Earth never sees (7, 9, 11, 12, 15, 17), Saturn's globe
  without rings, Mars' dust storms (0.12) and Jupiter's band changes (a few hundredths). MH's Fortran interpolates
  Mars' tables with its last first difference left at 0 (a loop to 2 for 3); the package interpolates as Stirling's
  formula has it, which moves Mars by at most 0.0005 against their test values.
- **Radii**: IAU 2015 (Archinal et al. 2018) equatorial and polar, as Horizons takes them, and `angularDiameter` is the
  equator's, as almanacs give it; the Sun and the Moon have `MEAN_RADIUS_KM`, spheres both.
- **Rise, set, transit**: the event functions generalized as they were (`body`, `riseOrSet`, `transitOf`,
  `altitudeCrossingOf`, now exported inside the package); a drift of 0.1° an hour bounds Mercury's, a window of 366
  days as the Sun's. No new machinery.
- **One module per planet, written by a generator**: the 14 modules are thin and alike; I wrote them with a one-shot
  script (scratch, `planets/genwrap/gen.mjs`) from one template and the measured numbers, and they are ordinary source
  now. A later change to the template means editing 14 files or rerunning that script.
- **Colors** are not sternzeit's business and are left out (section 6).
- Names checked against IAU and almanac usage: `apparentPosition`, `equatorialHorizontalParallax`, `phaseAngle`,
  `illuminatedFraction`, `angularDiameter`, `EQUATORIAL_RADIUS_KM`, `POLAR_RADIUS_KM` as Meeus, the IAU's WGCCRE and the
  almanac name them; the choices are `distance`, `elongation` and `apparentMagnitude` above.

## 5. Left

- Mercury's and Venus' greatest elongations as events (Meeus ch. 36): the quantity is there, the search is not.
- A planet's bright limb angle and parallactic angle (Venus' crescent in a telescope view), and Saturn's ring geometry
  as a public function (B, B', P and the ellipse's axes, Meeus 45; B and B' exist inside for the magnitude).
- The light's bending by the Sun (Horizons' 1.75" at the limb).
- Uranus and Neptune are limited by VSOP87 itself (2.1" and 3.6" from 1900 to 2100, 53" and 54" at -1000 and 3000).
  VSOP2013 or a fit to DE441 would be the fix; not Meeus.
- Per-planet tree-shaking from `dist` (Q-a).
- The task file's sz-060 is not ticked here (outside my scope).

## 6. What sternenheer needs to draw them

Per frame, per planet, from plain inputs (sternzeit stays a dependency of the caller, not of sternenheer):

- `direction(time, observer)`: the true ENU unit vector, which sternenheer lifts by refraction itself as for stars.
- `apparentMagnitude(jde)`: V, to lux by sternenheer's own `illuminanceFromMagnitude`, as for the catalog's stars,
  per channel by the color below.
- `angularDiameter(jde)`: in the telescope view the disc (2.2" to 63") outgrows the point spread; with
  `POLAR_RADIUS_KM` for Jupiter's and Saturn's flattening.
- For a resolved disc, later: `phaseAngle` or `illuminatedFraction`, and the bright limb angle (section 5).

Colors, proposed: B - V from Mallama, Krobusek and Pavlov 2017 ("Comprehensive wide-band magnitudes and albedos for the
planets", Icarus 282, table 3, reference magnitudes at phase 0, **read**): Mercury 0.97, Venus 0.70, Mars 1.36, Jupiter
0.86, Saturn 1.07 (globe and rings as photometered), Uranus 0.50, Neptune 0.39; the Sun's 0.65 from their table 6. As
these are reflected sunlight, sternenheer could take each as the Sun's spectrum tilted by B - V less 0.65.

## 7. Questions

The caller can decide (my recommendation first):

- (a) The test file `tests/data/jpl-horizons.json` grows from 201 kB to 499 kB (the planets add 298 kB, most of it
  JSON's indentation). Keep it: it is not in the npm tarball and backs every number in the docstrings. Recommend yes.
- (b) Tick sz-060 in `leitstand/tasks/sternzeit.md` and file the follow-ups of section 5 as tasks. Recommend yes.

Only the owner:

- **Q-a (dist).** From the built package one planet costs all seven (32 kB brotli instead of 8 to 13 kB), and `moon`
  costs 11 kB instead of 4 kB, because rolldown's library output turns `export * as` namespaces into getter objects.
  This predates the planets. Options: leave it (the site bundles the source and is unaffected); emit `dist` with `tsc`
  or another tool that keeps `export * as`; or give the planets a subpath each. Recommend leaving the API and fixing
  the build for the whole family later (API.md A7), since it is a build question, not sternzeit's.
- **Q-b (elongation).** `planets.*.elongation` means what `moon.elongation` means (0 to 360 in longitude), not the
  almanacs' separation (0 to 180, E or W). Keep it, or rename one of them before the freeze.
