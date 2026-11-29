# sternzeit against the state of the art

Review for the "state of the art" criterion of `@himmelszelt/sternzeit`, 2026-11-29, on the working tree at 9655c20
(the source as bundled at 11:20; another agent was hardening the package meanwhile). Read and report only: no source
was changed. Every statement carries its origin: **read** (in the named source, opened during this work), **computed**
(here, by running the package's source against a reference), or **recalled** (from memory, not checked).

References run, not quoted: JPL Horizons (DE441), the 18,478 geocentric moments of 1900 to 2100 the correctness review
of 11-28 downloaded; ERFA 2.0.1 (SOFA of 2023-10-11) through pyerfa for time scales, precession, nutation, star places
and refraction; NASA's Five Millennium catalogs, 2001 to 2100; ELP/MPP02 as astronomia 4.2.0 ships it; Astronomy
Engine 2.1.19 and suncalc 2.1.4 from npm; a ray trace of my own through the U.S. Standard Atmosphere 1976. Scripts and
outputs are in `/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/sz-sota/`,
which a reboot clears.

Verdicts used: **at** the state of the art for what the package promises; **inside** (a correction inside: numbers
change, the API does not); **additive** (can be added after 1.0 without a break); **breaks** (only if it matters
much); **simpler on purpose** (left out, with the reason that holds). Priorities: P0 before 1.0, P1 soon after, P2 some day. What a renderer sees is given in pixels at two views: a
wide one, 60° on 1080 pixels, 200" a pixel, and a telescope's, 1° on 1000 pixels, 3.6" a pixel.

## Ranked findings

| # | Part | Finding | Gap, and who sees it | Verdict | Priority |
|---|---|---|---|---|---|
| 1 | Time scales | "UTC keeps within 0.9 s of UT1" ends on 20 May 2027: the CGPM voted on 15 October 2026 to stop leap seconds and let UT1 - UTC grow to an hour. The package reads a `Date` as UT1 | nothing for some years, then 15" of Earth's turn for every second: 9" by 2035 and 71" by 2050 by the package's own ΔT, 20 px in the telescope view, 5 s of a sunrise | inside, and three sentences are dated | P0 the words and the decision, P1 the code |
| 2 | Moon | Meeus' 120 terms: 16.9" in longitude, 5.1" in latitude, 12 km in distance against JPL. A truncated ELP/MPP02 of 529 terms holds 1.6", 1.1" | 4.7 px in the telescope view, 0.08 px in the wide one; eclipses 19 s against 3 s | inside, if "close to Meeus" may stretch | P2 |
| 3 | Planets | none. Venus and Jupiter outshine every star, and Astronomy Engine, Stellarium and Skyfield all have them | a night sky without its brightest points | additive | P1 for the family, not for this freeze |
| 4 | Lunar eclipses | Danjon's shadow, as NASA's catalog of 2009. Espenak's canons since 2014 and EclipseWise since 2022 use Herald and Sinnott's: an oblate Earth under 87 km of air | some 0.004 of umbral magnitude and 10 to 30 s on the umbral contacts | inside | P2 |
| 5 | ΔT before 1600 | Espenak and Meeus 2006. Stephenson, Morrison and Hohenkerk 2016 is the current fit | 404 s at -500, 104 s at 1000, 92 s at 1500: 0.4° of Earth's turn | inside | P2 |
| 6 | Precession, nutation, sidereal time | the IAU's system of 1976, 1980 and 1982, consistent in itself. J2000 to the ground against IAU 2006/2000A: 0.14" from 1900 to 2100, 0.27" from 1800 to 2200, 1" to 4" out to the years 0 and 3000, 13" at -1000 | nobody inside two centuries; at -1000 ΔT's own doubt is a thousand times larger | at; inside for the far range | P2 |
| 7 | Stars | proper motion is linear in right ascension and declination, without parallax and radial velocity: 0.8" for α Centauri over a century, 81" over a millennium | nobody within 1900 to 2100; 22 px in the telescope view at the year 1000 | additive (two optional fields) | P2 |
| 8 | Earthshine | a Lambert sphere. Against the Astronomical Almanac's phase law for Earth it is 1 % high at a phase of 30°, 13 % at 60°, 35 % at 90° | a sixth of a stop at most where earthshine shows; Earth's weather changes it as much | at | P2 |
| 9 | Refraction | Bennett's fit runs 1.0' above a ray traced through the standard atmosphere on the horizon, 2.2' on the horizon from 10 km up, 3 % above ERFA's model higher up | 4 to 10 s of a sunrise; real sunrises scatter by one to five minutes | at | none |
| 10 | Sun | truncated VSOP87: 0.55" and 300 km against JPL, better than Astronomy Engine's 2.5" | nobody | at | none |
| 11 | Rise, set, twilight; solar eclipses for a place; librations | the definitions are the almanacs', the methods exact for the ephemerides under them | sunrise 2 to 4 s before a 34' almanac's | at | none |
| 12 | Docs | five statements overstate or are dated (section 10) | readers | text | P0 for the first, else with the next pass |

One thing the correctness review of 11-28 got wrong and this review corrects: the Moon's distance is not 48 km off
but 12 km. Horizons' range is taken along the light's path between the Moon then and Earth now, in the barycentric
frame, which differs from the geometric distance by up to 38 km (section 3).

## 1. Time scales and Earth rotation

**What sternzeit does.** A `Date` or an `AstronomicalTime` is read as UT1 (`time.ts:5`, `time.ts:18`, README line 86).
`deltaT` (`time.ts:72`) gives TT - UT1 from the IERS' yearly values since 1962, Espenak and Meeus' polynomials before,
and after the last value the trend of five years blended over a century into their long parabola. TT is UT1 plus
that. Mean sidereal time is Meeus 12.4 on the UT1 day (`siderealTime.ts:7`), which is the IAU's GMST of 1982; the
apparent one adds Δψ cos ε.

**State of the art.**

- Since 2003 the IAU defines Earth's turn by the Earth rotation angle, linear in UT1, and sidereal time as that angle
  plus a polynomial in TT that carries the precession of the equinox (**read**, in ERFA's `era00` and `gmst06`).
  Astronomy Engine computes it that way (**read**, its `sidereal_time`).
- UT1 is not predictable; the IERS publishes UT1 - UTC, and software that needs the arc second reads its bulletins
  (Skyfield does, **recalled**). A browser library cannot. Astronomy Engine and suncalc take UTC for UT1 as sternzeit
  does (**read**, Astronomy Engine's README: "approximates UT1 and UTC as being the same thing").
- **The leap second ends.** Resolution 5 of the 28th CGPM, 15 October 2026: "continuous UTC will become effective on
  20 May 2027" and "the maximum value for the difference |UT1-UTC| will be 3 600 seconds" (**read**, bipm.org, the
  resolution's page). From that day TAI - UTC stays 37 s, so TT is UTC plus 69.184 s exactly, and it is UT1 that has
  to be estimated.
- For ΔT in history the current fit is Stephenson, Morrison and Hohenkerk 2016, a spline through eclipse records from
  720 BC (**read**, its table at hpiers.obspm.fr). Espenak and Meeus 2006 is fitted to Morrison and Stephenson 2004.

**Gaps, computed.**

| Quantity | sternzeit | Reference | Difference |
|---|---|---|---|
| GMST, 1900 to 2100 | Meeus 12.4 | ERFA `gmst82` | 0.0005" |
| GMST, 1900 to 2100 | | ERFA `gmst06` | 0.29", by design: the equinox of 1976 against that of 2006 |
| GAST, 1900 to 2100 | | ERFA `gst94`, `gst06a` | 0.004", 0.29" |
| ΔT at 2026.5 | 69.12 s | IERS, in the table | Astronomy Engine has 75.36 s, 6 s or 3" of the Moon |
| ΔT at -500, 0, 500 | 17,204, 10,584, 5,710 s | SMH 2016: 16,800 ± 150, 10,570 ± 90, 5,600 ± 40 | 404, 14, 110 s |
| ΔT at 1000, 1500, 1600 | 1,574, 198, 120 s | SMH 2016: 1,470, 290, 90, each ± 15 | 104, -92, 30 s |
| ΔT ahead | 69.3 s in 2030, 70.7 in 2040, 73.9 in 2050, 167 in 2100 | nobody knows | |

The 0.29" of sidereal time is not an error of the sky: it cancels against the same shift in the precession, and what
is left of the whole chain is 0.14" (section 2). So the Earth rotation angle would buy nothing by itself.

**What the end of the leap second does to the package.** Today reading a `Date` as UT1 costs at most 0.9 s, 13.5".
From 20 May 2027 the difference is 69.184 s less ΔT and has no bound short of an hour. By the package's own ΔT it is
+0.05 s then, -0.6 s in 2035, -1.5 s in 2040, -4.8 s in 2050 and -98 s in 2100 (**computed**); the last years' trend
points the other way, so nobody knows the sign either. Every second is 15" of hour angle for the Sun, the stars and
the Moon alike: 71" in 2050 is a third of a pixel in the wide view, 20 px in the telescope view and 5 s of a sunrise.
Nothing a picture shows for a decade. But the README's sentence and two docstrings promise 0.9 s, and a library
published in 2027 says so for a few months only.

The correct chain after that date is the reverse of today's: TT from the `Date` exactly, UT1 as TT less ΔT. It fits
inside the frozen API. `julianEphemerisDay(time)` and the sidereal time are the only two places where a `Date`
becomes a time scale, and events go back through one inverse. The yearly `pnpm data:deltat` then keeps Earth's turn
right, where today it only keeps the Moon right. What changes in meaning: "a moment is read as UT1" becomes "a
moment is UTC; UT1 is derived from it, exactly until 20 May 2027 to within 0.9 s, by ΔT after". A user who has
UT1 - UTC from the IERS can still shift the `Date` by it.

**Verdict.** Sidereal time and ΔT since 1962: **at**. ΔT before 1600: **inside**, P2, the spline's table for the
polynomials; the README already says ΔT's doubt outweighs everything else out there. The reading of a `Date`:
**inside**, P1 for the code, **P0 for the decision and the words**, as the meaning of "time" freezes with 1.0.

## 2. Precession and nutation

**What sternzeit does.** Precession by Meeus 21.2, which is Lieske's IAU 1976 (`stars.ts:74`); nutation by Meeus'
table 22.A, the 63 largest terms of the IAU 1980 series (`earth.ts:27`); the mean obliquity after Laskar 1986
(`earth.ts:106`). Matrices are `Float32Array`s.

**State of the art.** IAU 2006 precession (Capitaine et al. 2003) with the IAU 2000A nutation of 1,365 terms, or
2000B of 77 terms for 0.001" (**read**, ERFA). For dates far from J2000 Vondrák, Capitaine and Wallace 2011, which
Stellarium uses with IAU 2000B, the nutation only between 1500 and 2500 (**read**, Stellarium's release notes and
guide as a search returned them, not opened). Astronomy Engine: IAU 2006 precession and five terms of 2000B
(**read**, its `iau2000b`).

**Gaps, computed against ERFA.**

| Quantity | 1900 to 2100 | 1800 to 2200 | Far |
|---|---|---|---|
| Δψ against IAU 1980 in full | 0.002" | 0.003" | |
| Δψ, Δε against IAU 2000A | 0.018", 0.008" | 0.018", 0.008" | 0.017" at -1000 |
| Astronomy Engine's Δψ, Δε against IAU 2000A | 0.25", 0.07" | | |
| the approx entry's Δψ, Δε against IAU 2000A | 0.31", 0.08" | | |
| mean obliquity against IAU 2006 | 0.07" | 0.10" | 1.1" at -1000, 0.3" at 3000 |
| precession matrix against ERFA's IAU 1976 | 0.0004" | 0.0006" | 0.008" |
| precession against IAU 2006 with the frame bias | 0.30" | 0.62" | |
| precession against Vondrák 2011 | 0.30" | 0.62" | 1.3" at 0, 2.0" at 1000, 3.9" at 3000, 13" at -1000, 52" at -3000 |
| **J2000 to the Earth-fixed frame, the whole of `stars.horizontalMatrix`** | **0.14"** | **0.27"** | 1.0" from 0 to 1000, 1.5" to 3000, 9.6" at -1000 |
| of that, about the pole, which is time | 0.014" | 0.015" | |
| a star's apparent place against ERFA's `atci13` | 0.33" away from the Sun, 0.47" near it | | |

The chain is better than its parts: the old precession and the old sidereal time are wrong by the same turn about
the pole and cancel, and what remains is where the pole points. Sixty-three terms of the 1980 series are within
0.018" of the 2000A series, fourteen times closer than Astronomy Engine's five. `Float32Array` costs about 0.01" in
the matrix and nothing a GPU does not lose again.

**Does a renderer see it?** 0.14" is a twenty-fifth of a pixel in the telescope view. No.

**Verdict: at** for 1900 to 2100, and for what "an arc minute or two for three millennia" promises. **Inside**, P2:
the three polynomials of Meeus 21.2 for the IAU 2006 ones, or for Vondrák's periodic form, would take the far range
from 13" to under 2" at the same size, and the sidereal time's polynomial has to move with them or the cancellation
is lost. It leaves Meeus, which the owner's standing choice weighs against; nothing visible is gained.

## 3. Sun and Moon positions

**What sternzeit does.** The Sun: Earth's VSOP87D, 209 of 2,425 terms, turned around, FK5 correction, nutation,
aberration as 20.4898" / R (`sun.ts:120` to `:190`). The Moon: Meeus ch. 47, 60 terms for longitude and distance, 60
for latitude, three additive terms (`moon.ts:195`). The approx entry: Jensen et al.'s short forms.

**State of the art.** The JPL ephemerides DE440 and DE441 (Park et al. 2021) are the reference: the Moon's orbit to
a few meters over the years of laser ranging (**read**, the abstract as a search returned it). They are numerical,
100 MB and more, and no browser library carries them; Skyfield reads the files (**recalled**). The analytic theories
fitted to them: VSOP87 (1988), 1" for 4,000 years, its successor VSOP2013 (Simon et al. 2013, **recalled**: 0.1" to
1" over 1500 to 2500 for the inner planets, far larger tables); ELP/MPP02 for the Moon (Chapront and Francou 2003),
fitted to DE405. What ships compact: Astronomy Engine truncates VSOP87 and takes the Moon from Montenbruck and
Pfleger; SOFA's and ERFA's own Moon, `moon98`, is Meeus' algorithm, with "RMS errors of 2.9 arcsec" and a "worst
case" of 18.3" against ELP/MPP02 over 1950 to 2100 (**read**, ERFA's documentation).

**Gaps, computed against JPL Horizons, 18,478 moments, 1900 to 2100.**

| Body, source | Longitude: max, rms | Latitude: max | Distance: max | Table, brotli | Time per position |
|---|---|---|---|---|---|
| Sun, sternzeit precise | 0.55", 0.14" | 0.26" | 303 km | 3.2 kB | 2.5 µs |
| Sun, Astronomy Engine | 2.5", 0.62" | | | in 38 kB | |
| Sun, sternzeit approx | 36", 12" | 1.3" | 11,900 km | none | |
| Moon, sternzeit precise | 16.9", 2.7" | 5.1" | 12 km | 0.95 kB | 3.0 µs |
| Moon, Astronomy Engine | 5.4", 1.2" | 1.8" | 16 km | in 38 kB | 6.1 µs |
| Moon, sternzeit approx | 388", 86" | 260" | 736 km (the review of 11-28) | none | |
| Moon, ELP/MPP02, 104 terms | 25", 6.5" | 28" | | 3.0 kB | 4.9 µs |
| Moon, ELP/MPP02, 151 terms | 12.9", 2.7" | 11" | | 4.3 kB | 6.6 µs |
| Moon, ELP/MPP02, 250 terms | 6.8", 1.2" | 3.3" | | 6.8 kB | 10 µs |
| Moon, ELP/MPP02, 529 terms | 1.6", 0.33" | 1.1" | | 13.2 kB | 19 µs |
| Moon, ELP/MPP02, 1,036 terms | 0.63", 0.16" | 0.34" | | 23.6 kB | 34 µs |
| Moon, ELP/MPP02 as astronomia has it, 4,862 terms | 0.30", 0.13" | 0.08" | | 82 kB | 166 µs |

The ELP sizes are of a naive encoding, six numbers a term; as integer multiples of the four arguments, the way
Meeus' table is stored at 8 bytes a term, they would be about a third (**estimated**, not built). The last row's 0.3"
is the floor of this comparison, the frames' difference, not ELP's error.

Three things follow.

1. **Meeus' Moon is on the frontier for its size.** 151 terms of ELP cut by amplitude do no better than Meeus' 120,
   and his latitude is twice as good: he chose his terms well. Halving the error costs twice the terms.
2. **The whole precise entry is 13.8 kB** minified and compressed by brotli; the Sun's direction alone 5.9 kB, the
   Moon's 3.8 kB, the star matrix 2.4 kB, the approx entry 8.3 kB (**computed**, rolldown and brotli). Astronomy
   Engine is 37.8 kB, suncalc 7.7 kB.
3. **The distance.** The review of 11-28 has "48 km in distance against JPL". Horizons' `delta` is the range between
   the Moon at the light's departure and Earth at its arrival in the barycentric frame; the Moon moves 38 km in that
   1.3 s there, as Earth does. Against the geometric distance Meeus is within 12.3 km, 2.9 km rms (**computed**; the
   correction with the other sign gives 88 km). ERFA's 31.7 km is of the position, not the range.

**What a better Moon would buy, computed against NASA's catalogs, 2001 to 2100.** Greatest eclipse of the 224 solar
eclipses: sternzeit 17 s at most, 6.2 s rms; with the 529 terms and the same Sun 2.4 s, 0.8 s. Of the 228 lunar
ones: 19 s, 7.1 s rms, against 2.7 s, 0.9 s. On the sky: 16.9" is 4.7 px in the telescope view and 0.08 px in the
wide one, a hundred and tenth of the Moon's width, 31 s of a star's occultation.

**Verdict.** Sun: **at**. Moon: **at** for a renderer and equal to what SOFA itself ships; **inside**, P2, a longer
table of the same form (250 to 500 terms, some 2 to 5 kB more, three to six times the time of what is 3 µs today)
would bring eclipses and occultations from 20 s to 3 s. It is the largest error left in the package, and the first
place to spend bytes if a user ever asks for the second. JPL's files: **simpler on purpose**, no browser library has
them. VSOP2013: no gain over 0.55" worth its tables.

## 4. Refraction and the horizon from height

**What sternzeit does.** At sea level Bennett's fit from the apparent altitude and Sæmundsson's from the true one
(`earth.ts:180`, `:252`), scaled by pressure and temperature as Meeus does. With height: the fit scaled by the
standard atmosphere's density for rays that go up, twice the horizontal refraction at the lowest point less the part
above the observer for rays that go down, the lowest point by Bouguer's invariant (`earth.ts:225`), and the dip
refracted the same way (`earth.ts:203`). One wavelength, about 550 nm.

**State of the art.** For an arc second above 10° of altitude: A tan z + B tan³ z with A and B from pressure,
temperature, humidity and wavelength, as ERFA's `refco` after Stone 1996, checked there against a ray trace
(**read**, ERFA's documentation). For the horizon: numerical integration through a model atmosphere after Auer and
Standish 2000 (**recalled**; the trace here follows it), which is what dunstkreis does per ray. On what any model is
worth near the horizon: Wilson's dissertation of 2018 set three refraction models against 514 sunsets and 251
sunrises and found "an uncertainty of one to five minutes" at mid latitudes, and that a more complex model "did not
yield significantly better results" (**read**, the abstract as a search returned it).

**Gaps, computed at 15 °C and 1013.25 hPa, a trace through the U.S. Standard Atmosphere 1976 at 2.778e-4.**

| Height | Apparent altitude | sternzeit | Traced | ERFA `refco` |
|---|---|---|---|---|
| 0 | 0° | 33.99' | 32.98' | not valid there |
| 0 | 1°, 2°, 5° | 23.99', 17.96', 9.74' | 23.54', 17.78', 9.66' | |
| 0 | 10°, 20°, 45° | 5.32', 2.67', 0.98' | 5.22', 2.60', 0.95' | 5.21', 2.60', 0.95' |
| 1 km | on the horizon, -0.93° | 45.7' | 44.0' | |
| 10 km | on the horizon, -3.01° | 63.2' | 61.0' | |
| 10 km | 0°, 2° | 11.5', 6.1' | 12.4', 6.3' | |
| 30 km | on the horizon, -5.39° | 67.8' | 65.8' | |
| 100 km and above | on the horizon | 68.0' | 65.9' | |

Bennett's fit is to the almanacs' table, which stands 1.0' above this trace on the horizon and 3 % above it and
above ERFA at every altitude: 6" at 10°, 2" at 45°. On the visible horizon from 10 km up the package is 2.1' to 2.2'
above the trace, twice Bennett's own excess, where the docstring says "within 2'" (`earth.ts:219`). Bennett's and
Sæmundsson's fits invert each other within 3.7" (**computed**). The dip is exact for a sphere under layered air; the
ellipsoid moves it by 0.05° at 408 km (the review of 11-28), under a pixel in the wide view.

**Does a renderer see it?** 2' is 0.6 px in the wide view and 8 to 12 s of a sunrise at mid latitudes. The weather
moves the same horizon by several arc minutes.

**Verdict: at.** A ray trace inside sternzeit would cost the size of the Moon's table to gain what no observation
could confirm, and dunstkreis has it where pixels need it. Left out and rightly so: humidity (under 1 % of the
refraction, **recalled**), and the color of refraction, 0.6' between red and blue on the horizon (**recalled**),
which belongs to the package that draws the Sun's limb.

## 5. Rise, set and twilights

**What sternzeit does.** The upper limb against the visible horizon at any height, found by stepping no further than
the altitude can change and then bisecting to 9 ms; twilights at -6°, -12°, -18° of the center's true altitude
(`events.ts`).

**State of the art.** The almanacs' definition: 34' of refraction and the semidiameter, which the Astronomical
Almanac and Astronomy Engine take as constants (**read**, Astronomy Engine's README: "a correction of 34
arcminutes"). No library models more; Astronomy Engine alone takes a height above the ground, as a dip
with a coefficient of terrestrial refraction, and states it valid to 100 km (**read**, its source and README).

**Gaps, computed over 2026 at four places against Astronomy Engine.**

| Event | 52.5° N | Equator | 33.9° S | 66° N |
|---|---|---|---|---|
| sunrise, sternzeit less Astronomy Engine | -3.5 s | -2.0 s | -2.4 s | -8.8 s mean, 76 s at most |
| moonrise | -4.3 s | -2.3 s | -2.8 s | -9.4 s mean, 30 s at most |
| civil dawn | within 0.23 s | 0.14 s | 0.13 s | 0.29 s |
| Sun's transit | within 0.14 s | 0.14 s | 0.19 s | 0.14 s |
| sunrise, the approx entry less the precise one | within 1.8 s | 2.2 s | 2.8 s | 3.6 s |
| moonrise, the approx entry less the precise one | within 40 s | 18 s | 16 s | 192 s |
| sunrise, suncalc less sternzeit | +3.6 s | +2.8 s | +3.2 s | +7.1 s mean |

The steady few seconds are the horizon's value: Bennett's 34.5' at 10 °C and 1010 hPa against the almanacs' 34'.
Twilights and transits, which have no refraction in them, agree to a fifth of a second. So the docstring's "the
almanacs' -50'" is -50.2' to -50.8' with the season, and a sunrise is 2 to 4 s before a 34' almanac's: it changes the
printed minute on one day in twenty.

**Verdict: at**, and beyond any other library at height. No change; say the 34.5' in the docstring.

## 6. Eclipses

**What sternzeit does.** Solar, for one place: the topocentric separation of the two discs, its minimum and the
contacts where the discs touch (`eclipse.ts:66`, `events.ts:603`). Lunar: the Moon against a shadow of radii
1.01008 π_M ∓ s_S + π_S after Danjon (`eclipse.ts:123`), contacts where the magnitudes cross 0 and 1. The Sun's
radius is the IAU's nominal 695,700 km, the Moon's 1737.4 km.

**State of the art.**

- **Besselian elements** are a way to compute, not a better model: they put the shadow's axis on a plane through
  Earth's center so that circumstances anywhere, the path and its limits follow from seven slowly changing numbers.
  For one place, the direct topocentric method is the same geometry and exact for the ephemerides under it. They are
  needed for what sternzeit says it does not do: the eclipse anywhere on Earth, with its path.
- **The lunar shadow.** Herald and Sinnott 2014 analysed 22,539 crater timings of 94 eclipses and found the umbra
  "consistent with an oblate spheroid", enlarged by a layer of "87 kilometers"; the 21st Century Canon of Lunar
  Eclipses uses it and "beginning in 2022" EclipseWise does (**read**, eclipsewise.com as a search returned it).
  Danjon's is what the Five Millennium Catalog of 2009 used, which sternzeit cites and matches. Astronomy Engine adds
  88 km to the mean radius (**read**, its source).
- **Contacts to the second** need the Moon's limb profile from LRO's heights, which moves second and third contact
  by 1 to 3 s, and a Sun's radius fitted to eclipses, 959.95" against the nominal 959.2" (**recalled**, Quaglia et
  al. 2021). No real-time library has either.

**Gaps, computed.**

| Quantity | Against | Result |
|---|---|---|
| lunar eclipses 2001 to 2100, kind | NASA's catalog, 228 | all agree |
| umbral, penumbral magnitude | the same | within 0.0025, 0.0024 |
| greatest eclipse | the same | 19 s at most, 7.1 s rms, +1.1 s mean |
| greatest eclipse, 2000 to 2060 | Astronomy Engine, 136 | 15 s at most, 5.8 s rms; one kind differs |
| length of the partial phase, half | Astronomy Engine, 87 | 28 s shorter on average, 130 s at most on a grazing one |
| solar eclipses 2001 to 2100, least separation | NASA's greatest eclipse, 224 | 17 s at most, 6.2 s rms, +0.9 s mean |
| solar eclipse at a place, maximum, Sun above 10° | Astronomy Engine, 100 at three places | 45 s at most, 14 s rms, +9 s mean |
| first contact | the same | 38 s at most, 13 s rms |

The 28 s against Astronomy Engine is the shadow: 88 km on the mean radius is 1.0126 of the equatorial one against
Danjon's 1.0101, 9" at the Moon. Herald and Sinnott's at 45° of latitude is 1.0120 (**computed** from their 87 km),
6.5" wider than Danjon's: about 0.004 of umbral magnitude and 10 to 30 s earlier and later umbral contacts, more on
a grazing eclipse; a handful of shallow eclipses a century change their kind (**estimated**, not run). The +9 s mean
at a place is not explained: sternzeit's means against JPL and against NASA are under 1 s, so it is more likely
Astronomy Engine's (its phases run 40 s late, see section 9), but it was not traced.

**Does a renderer see it?** The umbra's edge is a gradient several arc minutes wide; nachtgestirn draws it from
dunstkreis' air. 6" of its radius is invisible. The seconds matter only to someone timing contacts.

**Verdict.** Solar eclipses for a place: **at**, limited by the Moon's series (section 3). Lunar: **at** a named
convention, and the README says which; **inside**, P2, Herald and Sinnott's shadow as the default would follow the
newer canons, and the tests against the 2009 catalog would then need its magnitudes recomputed or the newer canon.
Global circumstances and paths: **additive**, with obscuration (the share of the Sun's area covered, which a
renderer dims the daylight by and Astronomy Engine returns) the one small thing worth adding first.

## 7. Librations, the Moon's brightness, earthshine

**Librations.** Meeus ch. 53 after Eckhardt 1981, the topocentric ones along the observer's own line of sight. The
reference is the orientation integrated with DE440. Against Horizons: 0.010° in longitude, 0.028° in latitude, of
which 0.022° is the constant between Eckhardt's frame and the mean Earth frame; 0.010° and 0.031° for an observer
(the review of 11-28, **computed** there, not rerun). 0.03° moves a crater at the disc's center by 0.5": invisible
in any view. **At.**

**Brightness and phase law.** sternzeit has none, on purpose: it gives the phase angle, the lit fraction and the
distance, and nachtgestirn owns the light (Hapke's law over the maps). The disc-integrated reference would be
ROLO's irradiance model (Kieffer and Stone 2005, **recalled**), which is nachtgestirn's to be judged against, not
this package's. No finding.

**Earthshine.** `earthshineRatioOf` (`earthshine.ts:14`): p Φ(α) (R / Δ)² with p = 0.434 and Lambert's Φ. The
albedo is current: Mallama and Hilton 2018, who compute the Astronomical Almanac's magnitudes, write that Mallama
et al.'s V(1,0) of -3.99 "corresponds to an albedo of 0.434", and give Earth's phase law as
V = 5 log(r d) - 3.99 - 1.060e-3 α + 2.054e-4 α², a fit to Tinetti et al.'s model with realistic clouds (**read**,
arXiv 1808.01973, eq. 5 and the text under it). Lambert's law against it (**computed**):

| Earth's phase angle, the Moon's elongation | 15° | 30° | 45° | 60° | 90° | 120° |
|---|---|---|---|---|---|---|
| Lambert | 0.968 | 0.881 | 0.755 | 0.609 | 0.318 | 0.109 |
| Mallama and Hilton | 0.972 | 0.869 | 0.712 | 0.537 | 0.236 | 0.074 |
| Lambert is high by | 0 % | 1 % | 6 % | 13 % | 35 % | 48 % |

Earthshine shows on a crescent, at elongations up to some 60°, where Lambert is within 13 %, a sixth of a stop. The
real Earth's reflectance changes by about that with its clouds from day to day (**recalled**, Goode et al. 2001).
At a half moon and beyond the ratio is 35 % and more high, where the lit part outshines it by four orders of
magnitude. **At.** **Inside**, P2: the polynomial is one line and no larger, but the docstring and the name promise
"a Lambert sphere", and nachtgestirn inlines this function, so both would move together.

## 8. Stars

**What sternzeit does.** Proper motion linear in right ascension and declination (`stars.ts:114`), precession and
nutation as one rotation, annual aberration as Earth's velocity over light from the Sun's motion by a central
difference, diurnal aberration from the observer's turn with Earth (`stars.ts:137` to `:218`). Left out by its own
word: parallax, the bending of light, radial velocity.

**State of the art.** ERFA's `atci13`: space motion with parallax and radial velocity, light deflection by the Sun,
aberration from the barycentric velocity, bias, precession and nutation of 2006 and 2000A. Stellarium does the same
for Hipparcos and Gaia stars (**recalled**).

**Gaps, computed against ERFA.**

| What | Size |
|---|---|
| apparent place, 3,000 random places and dates of 1900 to 2100, no motion | 0.33" away from the Sun, 0.47" within 20° of it; 0.30" of it is the precession of section 2 |
| the approx entry's apparent place | 2.0" |
| aberration alone, as the docstring has it against Ron and Vondrák | 0.06" (not rerun) |
| annual parallax, left out | 0.75" for α Centauri, 0.38" for Sirius, under 0.1" for all but some 60 naked-eye stars (**recalled**) |
| linear proper motion against rigorous space motion, 1900 or 2100 | α Centauri 0.82", 61 Cygni 1.4", Groombridge 1830 1.0", Sirius 0.03", Arcturus 0.04", Barnard's star 6.4" |
| the same at the year 1000 or 3000 | α Centauri 81" to 83", 61 Cygni 135", Arcturus 3.8", Sirius 3.2", Polaris 0.4" |
| the same at -1000 | α Centauri 713", 61 Cygni 1,190", Arcturus 35", Polaris 3.8" |
| light bending by the Sun | 0.004" at 90° from it, 1.75" at its limb (**recalled**) |
| an observer in orbit | `aberration` takes the observer as turning with Earth; at 7.7 km/s the true velocity adds 5.3" |

Most of the far error is the radial velocity: a star coming closer speeds up across the sky. For α Centauri 62" of
the 81" at the year 1000.

**Does a renderer see it?** Within two centuries nothing: 0.8" is a fifth of a pixel in the telescope view. At the
year 1000, α Centauri is 22 px off there and 0.4 px in the wide view. The package claims three millennia for the
Sun and the Moon; for the nearest bright stars it holds one.

**Verdict: at** for 1900 to 2100. **Additive**, P2: optional `parallax` and `radialVelocity` on `CatalogStar` and
the motion as a vector in space; both are in the catalogs sternenheer reads. The shader side is sternenheer's, which
moves its stars itself.

## 9. Against other libraries

| | sternzeit | Astronomy Engine 2.1.19 | astronomia 4.2 | suncalc 2.1.4 | ERFA / SOFA | Skyfield, Stellarium |
|---|---|---|---|---|---|---|
| Sun, against JPL | 0.55" | 2.5" | 0.12" (full VSOP87, the review of 11-28) | 44" from sternzeit in altitude | 0.01" class (`epv00`) | JPL's files |
| Moon | 16.9" | 5.4" | 0.3" with ELP, 82 kB | 38" from sternzeit in altitude | 18.3" (`moon98` is Meeus) | JPL's files, ELP |
| Nutation against 2000A | 0.018" | 0.25" | IAU 1980 | none | exact | 2000A, 2000B |
| Precession | IAU 1976 | IAU 2006 | IAU 1976 | none | IAU 2006 | IAU 2006, Vondrák |
| ΔT | IERS since 1962, then E&M | E&M only: 6 s off in 2026 | table | a constant offset | none, by design | IERS files, SMH 2016 |
| Refraction | Bennett, any height, below the horizontal | 34' for rising, Sæmundsson at the ground | Bennett, Sæmundsson | one formula | `refco` above 10° | Bennett, Sæmundsson |
| Height of the observer | 0 to 408 km in every function | to 100 km, geometric | no | a dip only | parallax only | yes |
| Rise, set, twilight | yes | yes | yes | yes | no | yes |
| Phases | within 25 s of Meeus ch. 49 | 40 s late: the Sun's aberration is left out | yes | lit fraction only | no | yes |
| Lunar eclipses | Danjon | 88 km | Meeus ch. 54 | no | no | yes |
| Solar eclipses | for a place | for a place and global | Meeus ch. 54 | no | no | yes |
| Librations, topocentric | yes | geocentric | geocentric | no | no | yes |
| Stars: precession, nutation, aberration | yes, as one matrix and one vector | per vector | yes | no | all of it | all of it |
| Planets | **no** | yes, 1' | yes | no | Earth only, and approximate planets | yes |
| Seasons, perigee and apogee, nodes | no | yes | yes | no | no | yes |
| Size, brotli | 13.8 kB, tree-shaken to 3.8 kB for the Moon | 37.8 kB, one file | megabytes of tables | 7.7 kB | a C library | not for a browser |

All **computed** here for sternzeit, Astronomy Engine and suncalc; the others **read** or **recalled** as marked
above. On Astronomy Engine's phases: `MoonPhase` takes both longitudes from `GeoVector(body, time, false)`, without
aberration (**read**), which leaves the Sun 20.5" ahead, 40 s of the Moon's catching up; sternzeit's phases are
39.5 s earlier on average over 2,400 of them (**computed**), and the almanacs define the phases by apparent
longitudes.

What others have and this package lacks, by what a sky renderer misses:

1. **Planets.** The one visible gap. Mercury to Saturn to an arc minute are some 1 to 2 kB of orbital elements with
   their rates (Standish's "approximate positions", **recalled**: 15" to 10' over 1800 to 2050), or a truncated
   VSOP87 like the Sun's for 10 to 20 kB. Their light is sternenheer's. **Additive**, a `planets` namespace, P1 for
   the family. Nothing in the frozen API stands in its way.
2. **Seasons, perigee and apogee**, and the equation of time, which the chapter explains: each a few lines on what
   exists. **Additive**, P2.
3. **Obscuration** and the eclipse anywhere on Earth (section 6). **Additive**, P2.
4. **Polar motion, UT1 from the IERS, satellites**: what Skyfield is for. **Simpler on purpose.**

## 10. Statements that overstate or are dated

| Where | Says | Is |
|---|---|---|
| README line 86, `time.ts:5`, `time.ts:18` | UTC keeps within 0.9 s of UT1 | until 20 May 2027 (section 1) |
| `events.ts:220` | the horizon is "the almanacs' -50'" | -50.2' to -50.8': Bennett's 34.5' and the day's semidiameter; 2 to 4 s before a 34' almanac |
| `earth.ts:219` | on the horizon from height "within 2' of a ray traced through the same air" | 2.1' to 2.2' from 10 km up at 15 °C and 1013.25 hPa, 1.7' at 1 km (**computed**) |
| `stars.ts:229` | diurnal aberration 0.32", "more at height" | for an observer turning with Earth; one in orbit moves at 7.7 km/s, 5.3" |
| the review of 11-28, 2.1 | the Moon's distance 48 km off | 12 km; no doc repeats the number, so nothing to fix but the record |

Right as stated, **computed** again: the Sun "within 0.6" of JPL" (0.55") and "within 300 km" (303 km), the Moon
"within 17"" (16.9"), the approx entry's 37" and 6.5', lunar eclipses "of the catalog's kind" with magnitudes
"within 0.003" (0.0025) and greatest eclipse "within 20 s" (19.4 s), nutation "18.9"" and "9.95"".

## 11. Not verified

- Meeus' book, Capitaine et al. 2003, Vondrák et al. 2011, Chapront and Francou 2003, Park et al. 2021, Stone 1996,
  Auer and Standish 2000, Herald and Sinnott 2014, Stephenson et al. 2016 and Wilson 2018 were not opened themselves:
  each is cited through ERFA's implementation or documentation, a table that quotes it, or an abstract.
- VSOP2013's accuracy and size, ROLO, the limb profile's seconds, the Sun's eclipse radius, humidity's and color's
  share of refraction, Skyfield's and Stellarium's internals: recalled.
- Herald and Sinnott's shadow was not implemented: its effect on magnitudes and contacts is an estimate from the
  radius.
- The +9 s mean of local solar eclipse maxima against Astronomy Engine was not traced to its cause.
- The compact size of a longer Moon table is an estimate from Meeus' bytes per term, not a built table.
- Nothing was run above 100 km in the ray trace; from there on the air is too thin to change the 65.9'.
- The site's chapter was not read for this review; the correctness review of 11-28 covers it.
