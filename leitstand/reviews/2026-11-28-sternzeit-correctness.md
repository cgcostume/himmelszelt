# Correctness audit: @himmelszelt/sternzeit and its chapter, 2026-11-28

Read-only audit of `packages/sternzeit` (working tree after the API tasks: namespaces as modules, `julianDay` with the
offset, nutated star matrix, `moon.elongation`, `moon.geocentricDirection`, radius 1737.4) and of
`site/src/content/chapters/sternzeit.mdx`. It does not repeat `2026-11-28-api-sternzeit.md`; where a finding there bears
on names or accuracy it is checked here.

How each claim is marked: **computed** means a script of mine ran it against the library's source; **read** means I
read it in the source named; **recalled** means from memory, not verified. The scripts and the downloaded references are
in `/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/sternzeit-audit/`
(a reboot clears that folder).

References used: JPL Horizons (DE441) for the Sun and the Moon, 18,478 moments from 1900 to 2100 geocentric, 56 moments
at four generic sites (Greenwich, the equator at 0° E, 45° N 0° E at sea level and at 408 km), 36 far moments from
-1000 to 3000; NASA's Five Millennium catalogs of lunar and solar eclipses, 2001 to 2100 (228 and 224 eclipses);
`astronomia` 4.2.0 (VSOP87 Sun, Meeus ch. 23 and 49); the IAU 2006 precession, obliquity and sidereal time
polynomials (recalled coefficients, so those rows are a cross-check, not a proof); Jensen et al. 2001 (the PDF, read);
NSSDC's fact sheets (read); a ray trace of my own through the standard atmosphere for the heights.

## Summary

What is fine. Every formula I could set against Meeus reproduces his worked examples to the last printed digit (JD,
sidereal time 12.a and 12.b, the star of 21.b and 23.a). The Moon is as good as Meeus' series gets: 17" in longitude,
5" in latitude, 48 km in distance against JPL over two centuries. Parallax is exact at any height: the topocentric
Moon at 408 km is as accurate as at sea level (4.7" in altitude). Librations, the axis' position angle, the parallactic
angle, the bright limb and the new counterclockwise solar position angle are right, the last three to the last digit
against a vector construction. The radii of Earth and the Moon match their sources.

What is wrong, most important first.

1. **Above a few hundred meters the horizon functions are wrong, and the figures show it.** `earth.apparentAltitude`
   scales refraction down with height, while a ray to the visible horizon passes the low air twice: on the horizon
   refraction grows from 34' at the ground to 63' at 10 km and 68' from 30 km up, where the code gives 12' and 0'.
   Rise and set from it are 3.7 minutes off at 10 km and 6.6 minutes at 408 km. Worse for a reader: three figures add
   the dip to every altitude, so at 408 km every body is drawn 20° too high all over the dome, and three other
   outputs ignore the height altogether and disagree with them by two hours.
2. **The precise Sun is Meeus' low accuracy formula.** Against JPL it is off by up to 37" in longitude with a mean of
   +7", twice the Moon's error and no better than the approximate entry (36"). It is what limits everything timed:
   eclipses and lunar phases come out 18 s late on average, up to 65 s and 76 s.
3. **Lunar eclipses use the geometric shadow.** Umbral and penumbral magnitudes are 0.020 below the catalogs', and 11
   of the 228 eclipses of this century change their kind: five total ones become partial (May 26, 2021 among them),
   three partial ones penumbral, three penumbral ones vanish. With Danjon's enlargement all 228 agree.
4. **`moon.earthshine` is mislabeled.** Jensen's 0.19 is not Earth's albedo: it is the full earthshine's irradiance in
   W/m² (read in the paper). The docstring and the chapter both say albedo.
5. **Four statements of fact in docstrings and chapter are false** (the Moon's light time is not left out, the
   interval between new moons does not swing half a day, two accuracy claims of the approx entry are off by two to
   three times), and the Sun's radius contradicts the source it cites (696,000 against NSSDC's 695,700).
6. **Names:** `stars.apparentPosition` is a mean place and its docstring recommends a wrong pairing, three different
   zero directions hide behind `positionAngle`, and `earth.apparentAltitude` is not the apparent altitude.

## 1. Terminology

### 1.1 Wrong or loose uses

| Name, where | What it is | Correct term or fix |
|---|---|---|
| `stars.apparentPosition` (stars.ts:135) | proper motion and precession only: the mean place of date | see 1.2 |
| `earth.apparentAltitude` (earth.ts:213) | altitude above the visible horizon, dip included | see 1.3 |
| `SolarEclipseState.positionAngle` (eclipse.ts:26) | counted from the zenith, not from celestial north | a position angle is from north by definition. Eclipse tables call the zenith one the vertex angle, V (recalled): `vertexAngle` |
| `LunarEclipseState.positionAngle` (eclipse.ts:110) | counted from ecliptic north | `eclipticPositionAngle`, or convert to celestial north and keep the name |
| `moon.position` (moon.ts:195) | ecliptical, of the mean equinox of date, light time included, while its siblings `apparentPosition` are equatorial | `moon.eclipticalPosition`; drop "geometric" from the docstring (see 2.3) |
| `moon.elongation` (moon.ts:701) | the excess of the Moon's apparent longitude over the Sun's, 0 to 360 | astronomy's elongation is the separation, 0 to 180 (Meeus' ψ, 48.2). The name is defensible as the true counterpart of `meanElongation` (D is the same difference of mean longitudes); the docstring must say "in longitude, not the separation". Internally `separationFromSun` is already called "elongation (ψ)" |
| `moon.brightLimbAngle` (moon.ts:521) | χ - q | Meeus calls it the zenith angle of the bright limb (recalled, ch. 48); keep the name, cite the term |
| `sun.apparentAngularDiameter`, `moon.apparentAngularDiameter` | geocentric angular diameter | "apparent" is the package's own prefix for "with nutation and aberration"; here it means "as it looks". Loose, not wrong (NSSDC says "apparent diameter"). `angularDiameter` would be exact |
| `siderealTime` | Greenwich mean sidereal time | settled as the mean one; by IAU nomenclature it is GMST, and the name says neither Greenwich nor mean. Loose, documented |
| "UT" everywhere | UT1 | `deltaT` is TT - UT1 (deltat.json: read), sidereal time needs UT1, and a `Date` is UTC. They differ by under 0.9 s, 13.5" of hour angle at worst, 0.5" of the Moon. Say "UT1, a `Date` being UTC, within 0.9 s" once in the README and on `AstronomicalTime` |
| `Observer.heightM` "above sea level" (coords.ts:50) | height above the ellipsoid in the formula | the geoid is within 100 m of it: 0.003" of parallax. Say "above the ellipsoid, sea level to within 100 m" |
| `earth.atmosphericRefraction(altitude)` | takes the true altitude | name the parameter `trueAltitude`, as its twin names `apparentAltitude` |
| glossary "Mean elongation" | "angular separation of the Moon from the Sun" | the difference of their mean longitudes |
| chapter "ecliptic longitude, l" (mdx:187, glossary, WRITING.md) | the library and Meeus write λ; l is the libration in longitude in ch. 53 and in `MoonLibration` | λ |

Checked and correct as astronomy defines them: mean, true and apparent longitude and anomaly of the Sun; mean and
true obliquity; nutation in longitude and in obliquity; equation of the center; equatorial horizontal parallax;
geocentric against topocentric in every docstring; true altitude ("without refraction") on `horizontalPosition`;
parallactic angle with Meeus' sign (computed: it is the position angle of the zenith, north through east); optical,
physical, total and topocentric libration; phase angle and illuminated fraction; ΔT, Julian Ephemeris Day; mean
against apparent sidereal time and which one an apparent place needs; `positionAngle` in math.ts from north through
east. The equation of time is explained in the chapter but the library has no function for it.

### 1.2 `stars.apparentPosition`: firm recommendation

**Rename what exists to `stars.meanPosition`, and make `stars.apparentPosition` truly apparent by adding nutation and
annual aberration.**

- "Mean place of date" is the exact term (mean equator and equinox of date, proper motion applied; the classical chain
  is mean place, true place with nutation, apparent place with aberration). The name should say "mean": it is the
  package's own first step of mean, true, apparent. "Of date" need not be in the name, because everything in the
  package is of date unless it says J2000, and the docstring says it.
- What is missing, in arc seconds (computed with astronomia's ch. 23 over 18.6 years and the whole sky): nutation up to
  18.9", aberration up to 20.8", both together up to 39.1". Also left out and negligible: parallax (0.75" for the
  nearest star), light bending (1.75" at the Sun's limb, 0.004" at 90°), diurnal aberration (0.3").
- The docstring's recipe is wrong: a mean place with the apparent sidereal time is off by up to 18.9" (computed), with
  the mean sidereal time by up to 9.9". Only a true or apparent place goes with the apparent sidereal time.
- `stars.horizontalMatrix` now holds precession, nutation and the apparent sidereal time, which is right and complete
  for a rotation (Meeus 23.a reproduced through it: +15.840", +6.221" against his +15.843", +6.218"). Aberration
  cannot be in a rotation: it moves every star towards Earth's apex.
- What a renderer needs at a 1° field of view: within the star field nothing, as aberration differs by only 0.36" per
  degree across it. Against the Moon and the Sun it matters: the Moon's place has no annual aberration and the stars
  have 20.5", a ninetieth of the Moon's disc, 5.7 px at 1000 px per degree, 40 s of an occultation. So add
  `stars.aberration(time, observer)`, Earth's velocity over the speed of light as an ENU vector (length 1e-4), which
  the star shader adds before normalizing: `normalize(M * s + a)`. One uniform, exact to 0.001".

### 1.3 `earth.apparentAltitude`: firm recommendation

**Rename to `earth.altitudeAboveVisibleHorizon`, and let `earth.apparentAltitude(trueAltitude, conditions)` return the
textbook quantity, true altitude plus refraction, without dip.**

Apparent altitude is defined against the astronomical horizontal, in Meeus and in navigation alike: the navigator's
chain is sextant altitude, minus dip gives apparent altitude, minus refraction gives observed altitude. The angle above
the visible horizon has no astronomical name; navigation calls it the sextant altitude, which names an instrument, and
German has the exact word, Kimmabstand. "Visible horizon" is the established term for the line itself, against the
astronomical or sensible horizon. `altitudeAboveHorizon` would leave open which horizon. Reusing `apparentAltitude` for
the textbook meaning is safe now (all callers are in the repository and switch in the same change) and gives
`atmosphericRefractionFromApparent` the forward function it lacks.

The quantity is an angle above the horizon line, not a coordinate: the site feeds it to `horizontalToDirection` as an
altitude (section 3.5).

### 1.4 Geocentric or the observer's: one rule

Today's surface already follows a rule, with one inversion: `librations` is geocentric and `topocentricLibrations` the
observer's, but `direction` is the observer's and `geocentricDirection` the geocentric one.

**Recommended rule, no renames.** A quantity of the body itself, or in a frame fixed to the sky (position, distance,
size, orientation, phase), is geocentric under Meeus' name and takes `jde`; its observer's twin is prefixed
`topocentric` and takes `(time, observer)`. A quantity that only exists in the observer's own frame
(`horizontalPosition`, `direction`, `parallacticAngle`, `brightLimbAngle`, `sunDirection`, `eclipse.solar`) is the
observer's and unprefixed; if a geocentric value is expressed in that frame, it is prefixed `geocentric`
(`geocentricDirection`). Every name then reads right without its signature, and every name means what an almanac means
by it. Checked across all namespaces: all 16 observer-taking functions already comply.

**The alternative, the observer's value under the short name,** is what a renderer wants by default (using the
geocentric one costs up to 0.96° of libration, 0.31° of the axis and 1.8 % of the diameter, computed against JPL). It
would rename: `moon.librations` to `geocentricLibrations` and `topocentricLibrations` to `librations`;
`moon.positionAngleOfAxis` to `geocentricPositionAngleOfAxis` and `topocentricPositionAngleOfAxis` to
`positionAngleOfAxis`; `moon.apparentAngularDiameter` to `geocentricAngularDiameter` and `topocentricAngularDiameter`
to `angularDiameter`; `sun.apparentAngularDiameter` likewise; `sun.topocentricPosition` and `moon.topocentricPosition`
to `position`, which collides with today's `moon.position`. Seven to nine renames in both entries.

Weighed: stay with Meeus. The short names then mean two different frames depending on the function (`moon.distance`
and `moon.phaseAngle` stay geocentric), "librations" would no longer be what every reference tabulates, and the cross
checks against Meeus, astronomia and JPL would each need a translation. The trap is real but it is closed better by
three small things: each geocentric docstring opens with "Geocentric" and links its twin; the consumers that mix
frames are fixed (sternenheer's renderer, the chapter's calendar example, section 4); and the per-frame bundle of the
API review's question 7 returns only observer's values. Functions without a twin whose observer's value differs
measurably should say so: `phaseAngle`, `illuminatedFraction`, `elongation` (up to 1°, 0.009 of the fraction).

## 2. Accuracy

### 2.1 Largest errors against JPL Horizons, 1900 to 2100 (computed)

| Family | Precise | Approx | Docs claim |
|---|---|---|---|
| Sun, ecliptic longitude | 37.1" max, 12.2" rms, +7.4" mean | 36.4" max, +7.2" mean | none; Jensen: "about one arc minute within five centuries" (read) |
| Sun, right ascension, declination | 36.4", 13.1" | 35.4", 13.6" | |
| Sun, latitude (returned as 0) | 1.26" | same | "below 1.2"": true to rounding |
| Sun, distance | 11,890 km max, +238 km mean | 11,930 km | none |
| Sun, diameter | +0.80" throughout | same | radius 696,000 against 695,700 |
| Moon, ecliptic longitude | 16.9" max, 2.7" rms, -0.12" mean | 388" max, 86" rms | Meeus: 10", 4" (recalled); Jensen: "better than eight arc minutes" (read): 6.5' |
| Moon, latitude | 5.1" | 260" | |
| Moon, distance | 48 km | 736 km | |
| Moon, phase angle, illuminated fraction | 0.012°, 0.00011 | 5.0°, 0.0034 | approx: see 2.4 |
| Moon, librations (total) | 0.010° lon, 0.028° lat | 0.134°, 0.097° | none |
| Moon, position angle of the axis | 0.009° | 0.060° | none |
| Sun, topocentric altitude, four sites | 26" | 26" | |
| Moon, topocentric altitude, four sites | 7.1" (4.7" at 408 km) | 252" | chapter: "almost a tenth of a degree": true |
| Moon, topocentric librations | 0.010°, 0.031° at sea level; 0.058°, 0.037° at 408 km | 0.095°, 0.087° | |
| Moon, topocentric diameter | 0.66" at sea level, 2.8" at 408 km | | |
| Mean sidereal time against IAU 2006 | 0.019 s (0.3") | 0.11 s (1.6") at 1900, 0.09 s at 2100 | |
| Nutation Δψ, Δε against the precise | | 0.32", 0.09" | "within 0.5"", "within 0.1"": true |
| Precession against IAU 2006 | 0.31" | 2.1" against Meeus at 2100 | approx: "within an arcsecond": false |

The libration latitude carries a constant +0.022°: Horizons reports in the mean Earth frame of the DE ephemeris,
Meeus in Eckhardt's; it is a convention, invisible, not an error.

Lunar phases from `moon.elongation` against Meeus ch. 49 (astronomia), 1,488 phases 2000 to 2030: 76 s max, +17 s mean.
Eclipses against NASA's catalogs, 2001 to 2100: time of greatest lunar eclipse 65 s max, +18 s mean (approx 372 s);
least geocentric separation of solar eclipses against the catalog's greatest eclipse 65 s max, +18.5 s mean (approx
253 s). The +18 s is the Sun's +7".

### 2.2 The precise Sun is not precise

`sun.apparentLongitude` is Meeus ch. 25's low accuracy method (stated as 0.01°, recalled). It leaves out Earth's
wobble about the Earth-Moon barycenter (6.4"), the pulls of Venus and Jupiter and a long-period term. Full VSOP87
(astronomia) is within 0.12" and 11 km of JPL (computed); five perturbation terms from Meeus' older "Astronomical
Formulae for Calculators" (recalled, then tested) already bring the library to 17" max and 4.7" rms. The precise entry
should take Meeus' higher accuracy method, the truncated VSOP87 Earth of his Appendix III, about 1" (his claim,
recalled), which costs a table of some 180 terms. Until then the chapter's "that is what the precise variant is for,
along with the exact moment of sunset" does not hold for the Sun: precise and approx are the same 36" from the truth
and 0.0005° from each other.

### 2.3 Far dates

| Years | Precise Sun lon | Precise Moon lon | Approx Sun lon | Approx Moon lon | GMST precise, approx | Precession Meeus, approx |
|---|---|---|---|---|---|---|
| -1000 to -500 | 30" | 134" | 1000" | 8200" (2.3°) | 1.5 s, 82 s | 12" against IAU 2006, 814" |
| 0 to 1000 | 15" | 57" | 442" | 3300" (0.9°) | 0.13 s, 37 s | 2", 316" |
| 1500 to 1800 | 16" | 3" | 41" | 235" | 0.07 s, 1.5 s | 1.3", 29" |
| 2500 to 3000 | 22" | 4" | 139" | 1070" | 0.23 s, 9 s | 3.9", 201" |

Few samples each (8 to 12), so these are orders of magnitude. The precise entry holds to an arc minute or two for
three millennia either way; the approximate entry is good for about two centuries around 2000 and has no stated range.
Jensen states five centuries; my sample at 1500 to 1800 supports it for the Moon (3.9') and the Sun (41"). ΔT's own
uncertainty (some 430 s at -500 after Espenak and Meeus, recalled) outweighs all of this for anything topocentric.
`earth.meanObliquity` agrees with the IAU 2006 polynomial to 0.07" from 1900 to 2100 and to 0.002° at -3000.

ΔT: matches Horizons within 0.84 s from 1900 to 2026 (0.07 s in 2026). The joins of the polynomial pieces jump by at
most 0.25 s (at 1600), the join to the IERS table at 1962 by 0.01 s. After 2026 the library extrapolates (72 s in
2045, 167 s in 2100) while Horizons freezes 69.2 s: the Moon's altitude then differs by up to 63", which is the
future's uncertainty, not an error.

### 2.4 Statements that are false or loose

| Where | Says | Is |
|---|---|---|
| moon.ts:257, mdx:266 | the Moon's light time (0.7") is left out | It is in. Meeus' mean longitude carries it (recalled: "including the constant term of the effect of the light-time, -0.70""), and the mean residual against JPL, which includes light time, is -0.12" over 18,478 moments (computed); left out it would be +0.70" |
| moon.ts:776, mdx:358, mdx:590 | 0.19 is Earth's albedo, after Jensen | "the intensity of the full earthshine, which is 0.19 W/m²" (read). The result is an irradiance in W/m², peaking at 0.095 |
| moon.ts:40 | "The true interval swings about half a day either side" | The interval between new moons varies by about 7 hours (the table tooltip and the glossary say so); it is the true phase that strays up to about 14 hours from the mean one |
| moon.ts:675 | approx phase angle "within half a degree" away from 0 and 180 | 0.69° between 30° and 150°, 1.1° between 15° and 30°, 2.8° between 6° and 15°, 5.0° inside (computed) |
| moon.ts:789 | approx earthshine "within ~3 %" | within 0.003, 3 % of the peak; 20 % of the value where it is above 0.01 |
| stars.ts:91 | approx precession "within an arcsecond over a century" | 1.0" at 1900, 2.1" at 2100 |
| earth.ts:58, 75 | nutation "within about ±0.005 (17.2")", "±0.003 (9.2")" | the largest terms; the sums reach 18.9" and 9.95" (computed, 1900 to 2100) |
| earth.ts:224 | `horizonDipApprox` "within 0.01 % anywhere within the atmosphere" | 0.007 % at 1 km, 0.07 % at 10 km, 0.65 % at 100 km, 2.6 % (0.53°) at 408 km |
| earth.ts:125 | "refraction vanishes at the top of the atmosphere" | only for rays that go up; towards the limb it doubles (section 3) |
| earth.ts:174 | rays below the horizontal are "within ~1° of the horizon" for an elevated observer | the horizon is 3° down at 10 km and 20° at 408 km |
| stars.ts:132 | mean place plus the apparent sidereal time "puts the star in the sky" | off by up to 18.9" (1.2) |

### 2.5 Constants, settled from the sources

| Constant | Value | Source | Verdict |
|---|---|---|---|
| `sun.MEAN_RADIUS_KM` | 696,000 | docstring cites NSSDC | NSSDC's sheet (read, updated May 9, 2024) and Horizons (read) have 695,700, the IAU 2015 nominal radius. 696,000 is the eclipse canons' 959.63" at 1 au (computed: 695,997 km). Change to 695,700; the disc is 0.80" too wide today. If eclipse contacts should match the canons to the second, say so and keep 959.63" there |
| `ASTRONOMICAL_UNIT_KM` | 149,598,000 | docstring: "mean distance from Earth to Sun" | The au is 149,597,870.7 km exactly (IAU 2012; read in Horizons' header). 129 km too long, and the au is a defined unit, not a mean distance. Change both |
| `earth.MEAN_RADIUS_KM` | 6371.0 | NSSDC | 6371.000 (read). Correct |
| `earth.EQUATORIAL_RADIUS_KM`, axis ratio | 6378.14, 0.99664719 | IAU 1976, Meeus ch. 11 | recalled for Meeus; 1 - 1/298.257 = 0.99664719 (computed); NSSDC has WGS 84's 6378.137. Correct |
| `moon.MEAN_RADIUS_KM` | 1737.4 | NSSDC | 1737.4 (read); Horizons the same. Correct; the Moon's diameter is now within 0.26" of JPL |
| `earth.orbitEccentricityApprox` | 0.01671022 | NSSDC | read. Correct |
| `PRESSURE_SCALE_HEIGHT_M` | 8434.5 | R T0 / (M g) at 288.15 K | 8434.7 with CODATA's R (computed). Correct to rounding, but it is the wrong scale for refraction (section 3.3) |
| `MEAN_SYNODIC_MONTH`, `MEAN_NEW_MOON`, I = 1.54242°, 20.4898", 385,000.56 km, 1.000001018 | | Meeus 49.1, ch. 53, 25, 47 | recalled; all consistent with the examples and with JPL. 20.49552" (1 - e²) = 20.4898" (computed) |
| nachtgestirn's `EARTH_GEOMETRIC_ALBEDO` | 0.367 "after NASA's fact sheet" | NSSDC | the sheet now has 0.434 (read, updated November 15, 2024). Outside sternzeit, but it sets the earthshine |

## 3. Observer heights from 0 to 408 km

Method for refraction: Bouguer's invariant (n r sin z constant) and Auer and Standish's integral through the US
Standard Atmosphere's layers, ground at 10 °C and 1010 hPa as Meeus' fits assume. At the ground it gives 33.7' on the
horizon against Bennett's 34.5' and agrees within 3 % at all altitudes, so the model is sound to about an arc minute.

### 3.1 Parallax: exact

`observerGeocentric` adds the height along the ellipsoid's normal, which is exact, and Meeus 40.2 and 40.3 are
rigorous. Against JPL at 45° N and 408 km the Moon's topocentric altitude is within 4.7" and the Sun's within 13", the
same as at sea level. The Moon's parallax there is 6.4 % larger and the code has all of it. Nothing to fix.

Two functions built on small-angle forms do not take the height:

- `moon.topocentricLibrations` and `topocentricPositionAngleOfAxis` use Meeus' π (sin z + 0.0084 sin 2z), a sea level
  formula: at 408 km they are off by up to 0.058° in longitude and 0.029° in the axis (0.010° and 0.017° at sea
  level). Invisible on a disc, but fixable exactly: take the shift from `equatorialToTopocentric`'s own vector.
- `moon.topocentricAngularDiameter` uses s (1 + sin h sin π): 0.66" off at sea level, 2.8" at 408 km. Exact is
  2 asin(r / Δ') with the topocentric distance, which the parallax formula already yields.

### 3.2 Dip

`horizonDip` is the exact geometric dip of a sphere of 6371 km. The refracted dip follows exactly from Bouguer for any
spherically layered air: cos(dip) = (n0 / n(h)) R / (R + h), with n0 = 1.00028 at the ground.

| Height | Geometric (code) | `horizonDipApprox` | Refracted |
|---|---|---|---|
| 100 m | 0.321° | 0.321° | 0.292° |
| 1 km | 1.015° | 1.015° | 0.926° |
| 10 km | 3.208° | 3.210° | 3.009° |
| 30 km | 5.549° | 5.560° | 5.383° |
| 100 km | 10.086° | 10.152° | 9.995° |
| 408 km | 19.980° | 20.505° | 19.935° |

The docstring's "refraction lifts the horizon by roughly a tenth" holds up to 1 km (9 %), is 6 % at 10 km and 0.2 % at
408 km. The sphere against the ellipsoid: the radius of curvature runs from 6335 to 6400 km, which moves the dip by
0.007° at 10 km and 0.05° at 408 km. The approx entry's 0.53° at 408 km is its largest error anywhere.

### 3.3 Refraction over height

For a ray that leaves the observer upwards, refraction scales with the air's density at the observer (computed: the
traced ratio at 10 km is 0.33 at 10° and 45°, the density ratio 0.330). The code scales with exp(-h / 8434.5 m), the
pressure of an isothermal atmosphere: 0.306 at 10 km (7 % low), 0.0285 at 30 km (twice too high). Small in arc
seconds, but the wrong quantity.

For a ray below the horizontal, the path dips to a lowest point and climbs out again, and by symmetry about that point

    R(h, a < 0) = 2 R(h_p, 0) - R(h, |a|)

where h_p is the height of the lowest point (from Bouguer) and R(h_p, 0) the horizontal refraction there. On the
visible horizon h_p is 0, so refraction there is twice the ground's horizontal value less the part above the observer.
The code instead clamps the fit at -1° and scales it down.

| Height | On the visible horizon: traced | Closed form above, with Bennett | Code | Code's `apparentAltitude` there (should be 0) | Rise or set at 15°/h |
|---|---|---|---|---|---|
| 1 m | 34.0' | 34.9' | 34.7' | +0.014° | 3 s |
| 100 m | 37.3' | 38.3' | 37.5' | +0.032° | 8 s |
| 1 km | 45.1' | 46.4' | 34.5' | -0.087° | 21 s |
| 3 km | 52.4' | 54.0' | 27.2' | -0.278° | 1.1 min |
| 10 km | 62.6' | 64.2' | 11.9' | -0.646° | 2.6 min |
| 30 km | 67.3' | 68.8' | 1.1' | -0.938° | 3.8 min |
| 100 km | 67.5' | 69.0' | 0.0' | -1.033° | 4.1 min |
| 408 km | 67.5' | 69.0' | 0.0' | -1.080° | 4.3 min |

Above the horizon the error dies away quickly, faster the higher the observer, because the dense air is a thin band on
the limb: at 10 km it is 13' at +2° and gone at +10°; at 408 km it is 22' at +0.25°, 4' at +0.5° and nothing from +1°
up. So a body within about a degree of the limb is drawn up to 1.08° too low, and a disc on the limb, which really is
squashed to about a third of its height (93' of true altitude show within 30'), is not.

A real sunset at 45° N on March 20, 2026 (computed, upper limb): at 1 km the code is 0.5 min early, at 10 km 3.7 min,
at 408 km 6.6 min.

**What sternzeit should do: model it.** The closed form needs nothing sternzeit lacks and stays within 2' of the trace
at every height and altitude I tried (table above, and 1' to 3' between 0.25° and 5° above the horizon). Three
changes: the refracted dip from Bouguer beside the geometric one; refraction below the horizontal by the symmetric
form; the density of the standard atmosphere's layers instead of the isothermal pressure as the scale. Cost: a
bisection for h_p, a few dozen evaluations. The inverse, from the true altitude, is a bisection on it. Leaving it to
dunstkreis is the right answer for pixels (it traces every ray and has `apparentDirection` and `apparentHorizon` on
the CPU), but sternzeit's rise and set, which the owner wants as library functions, need the true altitude of the
visible horizon at any height, and that is exactly this number. If it is not modeled, limit and document: both fits
and `apparentAltitude` are valid below about 500 m (0.05°, 12 s).

### 3.4 Earth's shape

The ellipsoid (IAU 1976) is used where it matters, in the parallax; the zenith is the ellipsoid's normal, as it should
be, and the agreement with JPL at 408 km confirms the mix. A sphere of 6371 km is used for the dip (0.05° at 408 km,
above) and for Earth's shadow, where the catalogs also use a mean radius (Danjon's 0.99834 of the equatorial one, 6367.5
km: 3.5 km or 0.0005 of magnitude apart). Mixing them does not matter at these heights.

### 3.5 What a reader sees at the highest setting

Seen on the running page at 45° N, 0° E, March 20, 2026, 18:20 UTC, heights 1 m, 10 km and 408 km:

- **The sun path diagram, the armillary scene's two sky views and the observer's frame** replace each body's altitude
  by `apparentAltitude`, dip included, and place it by `horizontalToDirection` (dayarc.ts:114, scene.ts:397,
  localframe.ts:236). At 408 km the Sun, 2° below the horizontal, is drawn 18° up, and every body in the sky is 20°
  too high; one at 75° would be drawn past the zenith. At 10 km it is 3.2°. The angle above the visible horizon is not
  an altitude: the body should stay at its refracted altitude and the horizon ring should sink by the dip.
- **The run sunrise example, the year of daylight and the moon calendar** use -0.833° against the horizontal and
  ignore the height (suntimes.ts, daylight.ts, mooncalendar.ts). The page read "sunset 19:13" at all three heights
  while the diagram beside it had the Sun up. Against the truth: 20 minutes early at 10 km, 119 minutes at 408 km.
  Their controls hide the height field, but the height is page-wide.
- **The Earth table**: `atmosphericRefraction` and `apparentAltitude` for a Sun near the horizon are off as in 3.3
  (0' shown, 68' true at 408 km).
- The chapter's own invitation, "raise the height to 10 km", leads straight into the first two.

I did not see the scene, the frame, the moon view and the eclipse panel at height, only their code.

## 4. The chapter

Read whole, with WRITING.md. Line numbers are the mdx's. Each number below was checked against the library or a source
unless it says otherwise.

| # | Line | Says | Correction |
|---|---|---|---|
| 1 | 173 | the table "holds the constants the atmosphere needs: ... the thickness of the atmosphere" (Nishita, Bruneton) | Those constants left the library. The sentence is stale, and `nishita1993` and `bruneton2008` are then cited for nothing |
| 2 | 266 | "For the Moon ... the shift is under an arcsecond, and sternzeit leaves it out" | It is in Meeus' mean longitude (2.4). Say "is under an arcsecond and already part of the series" |
| 3 | 358 | earthshine "scaled by Earth's albedo" (Jensen) | Jensen's 0.19 is W/m², the full earthshine's irradiance (read) |
| 4 | 435, glossary "Eclipse magnitude" | the magnitude is "the number the catalogs give" | For lunar eclipses the library's is 0.020 lower, and 11 of 228 change their kind (2.1, 6.3). True once the shadow is enlarged |
| 5 | 574 | Sun and Moon "under 6 kB", the whole library "under 7 kB" | Now 6.1 and 7.7 kB (rolldown minified, brotli 11; 7.0 and 8.7 by gzip). The Sun alone is 3.3 kB |
| 6 | 562 | "that is what the precise variant is for, along with the exact moment of sunset" | True for the Moon. The precise Sun is as far from the truth as the approximate one (2.2). Also "within 0.002°" is 0.0005° (45° N, 2026) |
| 7 | 289 | `const [sunrise, sunset] = crossings(-0.833)` | Takes the first crossing for the rise. Near the start and end of the midnight sun, and of the white nights for -6°, the first crossing after local midnight is a setting one (the site's own suntimes.ts sorts them by direction). Against WRITING.md's "correct for every place" |
| 8 | 309 | "-0.833 degrees every almanac uses", run on the page | Right at sea level; the page's height is ignored (3.5) |
| 9 | 383 | `moon.illuminatedFraction(jde + 0.5) > lit` tells waxing | `moon.elongation(jde) < 180` exists now; WRITING.md asks for the library's call |
| 10 | 528 | `libration: moon.librations(jde)`, `north: moon.positionAngleOfAxis(jde) - q` under "which way the Moon is turned where you are" | Geocentric values with the observer's q: up to 0.96° and 0.31° from the observer's. Use the `topocentric` twins, which line 345 has just introduced |
| 11 | 46 | sternzeit "leaves the stars to sternenheer" | The library has a `stars` namespace the chapter never mentions. Say what it keeps: where the stars stand, not what they look like |
| 12 | 182 | "Astronomy has four such systems" | It has more (galactic among them). "Four of them matter here" |
| 13 | 187 | ecliptic longitude "l" | λ, as the library and Meeus write it (1.1) |
| 14 | 265 | aberration "moves the start and end of an eclipse by some 40 seconds" | True (20.5" over 0.51"/s). Beside it the library's Sun moves them by 18 s on average and up to 65 s (2.1): the sentence promises more than the Sun keeps |
| 15 | 343 | "over time we see 59% of its surface" | No citation; Jensen has it (read: "about 59% of the lunar surface can be seen from the Earth") |
| 16 | 343 | libration from "its tilted orbit and varying speed" | The latitude part comes from the tilt of the Moon's axis to its orbit; the glossary has "orbit and axis" |
| 17 | 351 | a half moon is a tenth of the full "as the shadows of its craters grow longer" | The tenth is right. The cause is mostly the regolith's own shadows and the opposition surge; unsourced as written |
| 18 | 279 | "there is no `sunrise()` ... on purpose" | Stale once the events are library functions (section 6) |
| 19 | 498 | totality on 2028-12-31 "from 16:18 UTC" | The library's value (16:17:56, computed). The catalog's totality begins at 16:17:36 TD, about 16:16 UTC: the geometric umbra again |
| 20 | 427 | "every eclipse of the Sun has one of the Moon about two weeks before or after it" | True in the catalogs; the library's geometric penumbra loses three of them this century |

Twenty corrections: ten errors or stale statements (1 to 10), ten loose ones.

Checked and right (computed or read): the Julian Day 2461305.25; "a fiftieth of its width today, by half in the year
1000" (ΔT 69 s and 1574 s at 0.55"/s); 23 h 56 min, 366 turns; nutation under 20", a hundredth of the Moon, half a
minute; 10 km and more than 3°; parallax 8.8" and up to a degree; 8 min 20 s, 15,000 km, 20.5", a ninetieth; 0.0167 and
3 %; 14 % wider; 0.16° for `sunDirection` (0.157°); 400 times; 600 million years from the tables (613); the phase's
0, 0.5 and 1; August 12 and August 28, 2026 (catalog: partial, 0.930); Burgos at 18:29 UTC, magnitude 1.012, the Sun 8°
up; the year 1000's 26 minutes and 6.5°; the glossary's umbra and penumbra radii, perigee, apogee, dip and lunation
numbers.

Citations: `jensen2001` supports the approximations (every appendix constant read and matched to the code) but not
"albedo"; `nssdc` supports the radii but not the Sun's value in the library; `saemundsson1986`, `vandehulst1980`,
`dickey1994` (3.8 cm), `meeus1998`, `espenak2006`, `espenak2009`, `yapo2009`, `mueller2012vmv`, `rasc2003`,
`rasc2213`, `helgadottir2023`, `hovenier2001`, `anderson2025` and `iers` I could not open and did not verify; what
they are cited for is plausible from memory. Captions not checked against a source: Tromsø's dates, Berlin's 312°,
Sydney, Quito, the perihelion of January 3, 2026.

## 5. Earthshine

`moon.earthshine(jde)` is 0.19 x 0.5 x Φ(ψ), with Φ the phase function of a Lommel-Seeliger sphere and ψ the Moon's
elongation, which is Earth's phase angle seen from the Moon. In Jensen it is an irradiance in W/m² (read): 0.095 at
full Earth. nachtgestirn's `earthshineIlluminance` is p Φ(α) E_sun (R_earth / Δ)², Earth as a Lambert sphere of
geometric albedo 0.367, in lux.

Over a lunation (computed; sternzeit's value read as W/m² and divided by 1361, nachtgestirn's lux by 128,000):

| Elongation | sternzeit / sunlight | nachtgestirn / sunlight | Ratio |
|---|---|---|---|
| 13° (near new moon) | 6.7e-5 | 9.3e-5 | 0.72 |
| 27° | 6.1e-5 | 8.2e-5 | 0.75 |
| 65° | 4.0e-5 | 5.1e-5 | 0.80 |
| 104° | 1.9e-5 | 2.0e-5 | 0.96 |
| 147° | 3.9e-6 | 2.2e-6 | 1.8 |
| 165° | 8.9e-7 | 2.6e-7 | 3.5 |

The two differ in level and in shape. The level: physics fixes the full Earth's light at the Moon at p (R / Δ)² of
sunlight, 1.0e-4 for p = 0.367 and 1.2e-4 for NSSDC's current 0.434; Jensen's 0.095 W/m² is 0.7e-4, so it is 28 to
40 % low, and read as a "relative strength" it has no meaning at all. The shape: the Lommel-Seeliger sphere keeps 38 %
of its light at a half Earth, the Lambert sphere 32 %, and Earth itself about 24 % by Mallama's magnitudes (recalled,
not verified): the Lambert sphere is the closer of the two, and near full moon, where sternzeit's is 2 to 9 times
higher, there is nothing to see anyway. nachtgestirn's definition is the physically right one; its albedo wants a look.
The approx fit (`earthshineApprox`) is within 0.003 of the precise one.

**Recommendation: one definition, nachtgestirn's; one name, `earthshineIlluminance`; nachtgestirn owns it; drop
`moon.earthshine` from both entries of sternzeit.** It is photometry, with an albedo, a phase law and the Sun's
illuminance in it, none of which is sternzeit's, and sternzeit already supplies its two inputs, `moon.phaseAngle` and
`moon.distance`. The site may import both, so the chapter's figures and its two examples become a two-line bridge:
`earthshineIlluminance(180 - moon.phaseAngle(jde), moon.distance(jde))`. No runtime dependency arises.

If sternzeit should keep a number of its own, built on the same math: `moon.earthshineRatio(jde)`, the earthshine's
share of direct sunlight at the Moon, p Φ_Lambert(180° - i) (R_earth / Δ)², dimensionless and about 1e-4, which times
any renderer's sunlight is nachtgestirn's lux. Then nachtgestirn inlines that one function at build time rather than
keeping a second copy. I recommend the drop.

## 6. Events: a design proposal

### 6.1 Conventions

Plain functions in the body's namespace, precise and approx as a pair with the same names. They take
`AstronomicalTime | Date` like every observer function. They return a `Date`, or null: an event is a moment for a
clock, a `Date` cannot be mistaken for TT, and `julianDay(date)` leads back into the library. Returning a bare Julian
Day in UT would be the one place outside the time conversions where a number is not TT. Each searches forward from the
moment given, so "today's sunset" is `sun.setting(midnight, observer)` and no function has to decide what a day is.

### 6.2 Rise, set, transit, twilight

```ts
sun.rising(after, observer, options?): Date | null
sun.setting(after, observer, options?): Date | null
sun.transit(after, observer): Date                       // upper culmination, greatest altitude
sun.altitudeCrossing(after, observer, altitude, direction: "rising" | "setting"): Date | null
sun.CIVIL_TWILIGHT = -6; sun.NAUTICAL_TWILIGHT = -12; sun.ASTRONOMICAL_TWILIGHT = -18
moon.rising, moon.setting, moon.transit, moon.altitudeCrossing   // the same
interface RiseSetOptions { limb?: "upper" | "center"; temperatureC?: number; pressureHPa?: number; withinDays?: number }
```

- **Rise and set:** the first moment after `after` at which the body's upper limb crosses the observer's visible
  horizon, upwards or downwards. In the library's terms: the topocentric true altitude of the center equals
  -(refracted dip + refraction on the visible horizon + topocentric semidiameter). At sea level that is the almanacs'
  -50' for the Sun (34' and 16') within 0.5', and -(34' + s) for the Moon, parallax being in the topocentric altitude
  already. With height it is section 3.3's number; this is why the height model belongs in sternzeit.
- **Twilights:** the center's true altitude against the astronomical horizontal, no refraction, no dip, no
  semidiameter, as the almanacs define -6°, -12° and -18° (recalled). `altitudeCrossing` is that rule for any angle
  (golden hour, blue hour) and takes the altitude as given.
- **No event:** null when there is none within `withinDays` (default 366 for the Sun, which finds the one sunrise of a
  polar year, 30 for the Moon). Whether the body is up meanwhile is `altitudeAboveVisibleHorizon(...) > 0`. At the
  poles the azimuth is undefined but the altitude is not, so nothing special happens.
- **Method and cost:** bracket by hourly altitudes, refine by bisection or Brent to a second: 25 + 12 positions, about
  0.1 ms for the Sun and 0.2 ms for the Moon, against 3 ms for the chapter's 1441 samples. It handles two moonrises in
  a day and none.
- **Accuracy to state:** computed to the second; the position errors are worth 3 s for the Sun and 1 s for the Moon at
  mid latitudes; real refraction on the horizon varies by several arc minutes, so no rise or set is meaningful to
  better than about a minute, more near the poles.

### 6.3 Lunar phases

```ts
moon.nextPhase(after, phase?: "new" | "firstQuarter" | "full" | "lastQuarter"): { phase, time: Date }
moon.lunation(at): { newMoon: Date; firstQuarter: Date; fullMoon: Date; lastQuarter: Date; nextNewMoon: Date }
```

Definition: the moments `moon.elongation` reaches 0°, 90°, 180° and 270°, the excess of the Moon's apparent geocentric
longitude over the Sun's, as Meeus ch. 49 and the almanacs define them. Found as the site does, by Newton's method on
the mean rate from the mean phase: five or six steps, about 50 µs. Accuracy today 76 s max and +17 s mean against
Meeus ch. 49 (computed), about 30 s once the Sun is fixed; the approx entry about 13 minutes. Finding them on the
library's own elongation, rather than by ch. 49's series, keeps the marks exactly where the drawn phase turns.

### 6.4 Eclipses

```ts
eclipse.nextLunar(after, options?: { least?: "penumbral" | "partial" | "total" }): LunarEclipse | null
eclipse.previousLunar(before, options?)
eclipse.nextSolar(after, observer): SolarEclipse | null      // as seen from the place
eclipse.previousSolar(before, observer)
interface LunarEclipse { kind: "penumbral" | "partial" | "total"; greatest: Date; umbralMagnitude: number;
    penumbralMagnitude: number; contacts: { p1: Date; u1: Date | null; u2: Date | null; u3: Date | null; u4: Date | null; p4: Date } }
interface SolarEclipse { kind: "partial" | "annular" | "total"; maximum: Date; magnitude: number;
    contacts: { c1: Date; c2: Date | null; c3: Date | null; c4: Date }; sunAltitudeAtMaximum: number }
```

- **Lunar:** greatest eclipse is the least distance of the Moon's center from the shadow's axis; the contacts are
  where the magnitudes cross 0 and 1. **The shadow must be the catalogs':** Earth's radius enlarged by 1/85 (Danjon),
  which brings the magnitudes within 0.003 of NASA's and every one of the 228 kinds of 2001 to 2100 into agreement
  (computed); `eclipse.lunar` should return these, with the geometric radii kept as fields for nachtgestirn. The
  default `least` is "partial", as the site searches.
- **Solar:** for one place, `maximum` the least topocentric separation while the Sun's upper limb is above the visible
  horizon, the kind from the two discs then. An eclipse somewhere on Earth, with its path, needs Besselian elements and
  is a later, separate function.
- **Method and cost:** one candidate per lunation from `MEAN_NEW_MOON`; rule it out by the Moon's argument of latitude
  at the mean phase (Meeus ch. 54: no eclipse when |sin F| exceeds 0.36, recalled) before any position is computed;
  then a minimum search to the second, about 60 positions or 0.5 ms a candidate. Twenty years are 250 lunations and
  about 60 candidates of each kind. Null when none within `withinYears` (default 100).
- **Accuracy today:** greatest eclipse 65 s max, +18 s mean; contacts the same plus the shadow's edge. With the Sun
  fixed, about 20 s.

### 6.5 The three site implementations

- **suntimes.ts** is right for sea level and sorts crossings by direction. It reports the minute after the crossing
  (30 s late on average), uses the fixed -0.833° at any height (3.5), and keeps only the first rising and the first
  setting of a day.
- **lunation.ts** is right: the elongation of apparent longitudes, converging in under ten steps to a second (the rate
  varies by 15 %, so each step gains a factor of about seven). Its accuracy is the library's, 76 s.
- **eclipsesearch.ts** is right in structure. Its window of a day either side of the mean phase covers the 14 hours
  the true one strays. The solar search counts the Sun as up above 0° true altitude: it drops the last minutes before
  a sea level sunset and, at height, everything the dip adds (20° at 408 km). The lunar search inherits the geometric
  umbra and so misses the century's three shallowest partial eclipses. It walks minute grids where a minimum search
  would be exact and about ten times cheaper.
- The chapter's example (mdx:446) is right; its "began within the hour" holds, as totality never lasts 107 minutes or
  more.

## 7. Changes, ranked

Each is one task. B marks a breaking change to a name or a result's meaning.

| # | Name | What | Why | B |
|---|---|---|---|---|
| 1 | figures at height | Sun path, scene and frame: keep the refracted altitude, lower the horizon by the dip. SunTimes, daylight and calendar: take the height | bodies 20° too high at 408 km, 3° at 10 km; sunset two hours apart on one page | no |
| 2 | refraction and dip over height | refracted dip by Bouguer; refraction below the horizontal by 2 R(h_p, 0) - R(h, \|a\|); the standard atmosphere's density as the scale | 0.65° at 10 km, 1.08° at 408 km on the horizon; 4 to 7 minutes of rise and set | results change |
| 3 | `earth.apparentAltitude` | rename to `altitudeAboveVisibleHorizon`; give `apparentAltitude` the textbook meaning | the name states another quantity | B |
| 4 | precise Sun | Meeus' higher accuracy method (truncated VSOP87) | 37" and +7" today; 18 s on every timed event | results change |
| 5 | lunar shadow | Danjon's 1/85 in `eclipse.lunar`, geometric radii kept beside it | 11 of 228 eclipses of the wrong kind, magnitudes 0.020 low | results change |
| 6 | `moon.earthshine` | drop; nachtgestirn's `earthshineIlluminance` is the one | not an albedo, not a physical quantity as documented | B |
| 7 | `stars.apparentPosition` | rename to `meanPosition`; add a true `apparentPosition` and `stars.aberration(time, observer)`; fix the docstring's pairing | mean place under an apparent name; 18.9" by the docstring's recipe; 20.5" against the Moon | B |
| 8 | `sun.MEAN_RADIUS_KM`, `ASTRONOMICAL_UNIT_KM` | 695,700 and 149,597,870.7, docstrings to match | contradict their sources | results change slightly |
| 9 | eclipse angles | `SolarEclipseState.positionAngle` to `vertexAngle`, the lunar one to `eclipticPositionAngle` or to celestial north | three zero directions under one word | B |
| 10 | docstrings, false | moon.ts:40, 257, 675, 776, 789; stars.ts:91, 132; earth.ts:58, 75, 125, 174, 224 | section 2.4 | no |
| 11 | chapter | the twenty corrections of section 4, FACTS.md lines 34, 56 and 66 reopened | section 4 | no |
| 12 | topocentric librations and diameter | exact forms that take the height | 0.058° and 2.8" at 408 km | no |
| 13 | `moon.position` | rename to `eclipticalPosition`, drop "geometric" | equatorial siblings; light time is in it | B |
| 14 | frame rule | write the rule of 1.4 into the README; open each geocentric docstring with "Geocentric" and link its twin; fix sternenheer's renderer and the calendar example | up to 0.96° from using the wrong twin | no |
| 15 | UT | say UT1, and that a `Date` is UTC within 0.9 s | "UT" is two things today | no |
| 16 | approx entry | state its range (two centuries around 2000 for an arc minute of the Sun, 7' of the Moon; Jensen: five centuries) | no validity stated; 2.3° at -1000 | no |
| 17 | events | the functions of section 6 | decided | additive |
| 18 | nachtgestirn's Earth albedo | 0.367 against the sheet's 0.434: decide and cite | sets the earthshine by 18 % | no |
| 19 | `moon.elongation` docstring | "in longitude, not the separation ψ" | the word means the separation elsewhere | no |
| 20 | angular diameter names | `angularDiameter` for `apparentAngularDiameter`, if names are being broken anyway | "apparent" is the package's prefix for something else | B |

## 8. Not verified

- Meeus' book itself: I had no copy. His worked examples and equation numbers are from memory, and the library
  reproducing every remembered digit is the evidence. The same for "Astronomical Formulae for Calculators".
- The IAU 2006 coefficients for precession, obliquity and sidereal time are recalled; agreement to 0.3" at 1900 and
  2100 makes a wrong coefficient unlikely.
- Nutation against IAU 2000A directly; it is covered only through the comparison with JPL.
- Earth's real phase law (Mallama) and the almanacs' twilight and vertex angle definitions: recalled.
- Fourteen of the chapter's sources (section 4), the people's biographies, five captions' experiments.
- The figures at height other than the sun path diagram and the run sunrise example: read in code only.
- The far dates rest on 8 to 12 moments each.
