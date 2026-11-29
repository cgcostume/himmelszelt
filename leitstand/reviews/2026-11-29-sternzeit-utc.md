# sternzeit: a `Date` is UTC once leap seconds end (sz-055, Q-65)

2026-11-29. The claim behind Q-65 is confirmed at its source, and (a) is built: before 20 May 2027 everything as it
was, from that day a moment is UTC, TT = UTC + 69.184 s, UT1 = TT - ΔT. No export added, removed or renamed. Numbers
are marked **quoted** (from a source), **measured** (run here, on the built package) or **derived** (by hand from both).

## 1. The sources

**CGPM Resolution 5 (2026)**, 28th meeting of the General Conference on Weights and Measures, Versailles, 13 to 15
October 2026: "On the technical actions needed to ensure the continuity of UTC". Read on 2026-11-29 at
https://www.bipm.org/en/cgpm-2026/resolution-5 (DOI https://doi.org/10.59161/CGPM2026RES5E, which redirects there; the
list of the meeting's seven resolutions at https://www.bipm.org/en/committees/cg/cgpm/28-2026). The page notes that the
French text is the official one. **Quoted**, the whole of what it decides:

> decides that
> continuous UTC will become effective on 20 May 2027,
> the maximum value for the difference |UT1-UTC| will be 3 600 seconds (1 hour), ensuring the long term continuity for
> UTC for several centuries,

What it does and does not say:

- The date is 20 May 2027. No hour is given; the code takes 0h UTC. Nothing depends on the hour, since no leap second
  can fall between 31 December 2026 and 30 June 2027.
- The words "leap second" are not in the decision. "Continuous UTC" is the term; the recitals name the risk of a
  negative leap second (30 % by 2035, from a CCTF and IERS workshop of March 2025) and welcome the IERS changing "its
  operational provision for, and its announcement of, leap seconds according to the CGPM resolutions".
- A maximum for |UT1 - UTC| is set, not deferred: 3,600 s. How UTC is corrected when that is reached is not said.
- It states no value of TAI - UTC. It recalls Resolution 2 (2018): UTC differs from TAI by a whole number of seconds.
- The earlier Resolution 4 (2022), "by or before 2035", is recalled as what this one carries out.
- The day of adoption is not on the page. 15 October, the meeting's last day, is from the press only (not verified at
  the source); the report and the code say "2026" and the date it takes effect.

**IERS Bulletin C 72**, Paris, 6 July 2026, https://datacenter.iers.org/data/latestVersion/bulletinC.txt. **Quoted**:
"NO leap second will be introduced at the end of December 2026." and "from 2017 January 1, 0h UTC, until further
notice : UTC-TAI = -37 s". The end of December 2026 is the last date a leap second could fall on before 20 May 2027,
so TAI - UTC = 37 s holds from the switch on, and TT - UTC = 32.184 + 37 = 69.184 s. **Confirmed.**

**IERS Bulletin D 147**, 12 October 2026 (`bulletinD.txt`, same place): DUT1 = -0.1 s from 29 October 2026.

**IERS Bulletin A**, Vol. XXXIX No. 48, 26 November 2026 (`bulletinA.txt`, same place). **Quoted**: UT1 - UTC =
-0.0859 s on 27 November 2026 (observed), -0.1227 s predicted for 1 January 2027, **-0.2759 s predicted for 20 May
2027**. Its own error estimate, 0.00025 (MJD - 61370)^0.75 s, gives 0.012 s for that day (**derived**).

**JPL Horizons**, queried 2026-11-29 (Sun from 0° E, 51.4779° N, airless): TDB - UT = 69.1852 s on 19 to 21 May 2027
and 69.1849 s on 1 June 2030 (**quoted**). An independent system reads future UTC the same way: no further leap
second, TT 69.184 s ahead. Its EOP file predicts UT1 - UTC to 22 February 2027 and holds it after.

## 2. The design

One fork, in `packages/sternzeit/src/time.ts`, between the clock and the Julian Day. A `JulianDay` stays what its
name and Meeus say, a day count in UT1, at every date. What changes is how a moment (`Date` or `AstronomicalTime`)
becomes one, and back:

| | before 2027-05-20 0h | from then on |
|---|---|---|
| `julianDay(moment)`, `julianDayFromDate` | the day count as it stands (UT1 taken as the clock) | TT less ΔT, ΔT at the UT1 moment |
| `julianEphemerisDay(moment)` | day count + ΔT | day count + 69.184 s, exactly, no ΔT |
| `fromJulianDay`, `dateFromJulianDay` | the day count as it stands | UT1 day + ΔT - 69.184 s |
| `fromDate`, `toDate`, `toUT` | clock to clock, no fork | clock to clock, no fork |

Three constants, three small private functions (`clockJulianDay`, `universalOf`, `clockOf`), 80 changed lines. In
`events.ts` one line: a search's start goes from `AstronomicalTime` to `Date` by `toDate`, clock to clock.

**Every function taking a moment is covered**, because all of them reach Earth's turn and the orbits through exactly
two calls. Checked by grep over `src/`: `julianEphemerisDay(time)` (Sun, Moon, planets, stars, eclipses)
and `julianDay(time)` (the four sidereal times, the searches' starts). The approximate entry shares `time.ts`. Nothing
reads `Date.getTime()` for astronomy; `events.ts` uses it only to compare two `Date`s. The planets of d521f79 take
`julianEphemerisDay(time)` and `planet.chain.siderealTime(time)`: covered.

**Searches do not jump.** They step in Julian Days (UT1), which is continuous across the day, and turn the result
into a `Date` at the end. The two conversions are made monotonic at the switch, whatever sign the step has: where UT1
steps forward (today's table, +0.048 s), the 48 ms of UT1 that no clock time reaches map to the switch itself; where
it would step back (a refreshed table, section 3), the overlap goes to the side after the switch. A Julian Day to a
moment and back is exact outside that sliver, as the searches need (`at(jd)`).

**Before 1972, far past, far future.** Before the switch nothing changes at any date: a moment is UT1, as in Meeus,
back to antiquity (there was no UTC before 1960, and its seconds were elastic until 1972; the package never modeled
either). After it a moment is continuous UTC for good, and UT1 is as good as ΔT's forecast: the package's UT1 - UTC is
-0.07 s in 2030, -0.59 s in 2035, -4.75 s in 2050, -97.9 s in 2100, -1,390 s in 2500 (**measured**), and passes the
resolution's hour in 2894 (**measured**), where the real UTC will have been corrected in a way nobody has decided.
`julianDay`'s docstring says both in two sentences.

**Not done on purpose:** the leap second era, 1972 to 2027, could be made exact the same way (UT1 = UTC + TAI - UTC
+ 32.184 - ΔT from the table of 27 leap seconds). The decision says "before that day, everything as today", it would
move every reference value by up to 0.9 s, and the table's yearly values would not carry it. Left.

## 3. The step at the switch, measured

| | UT1 - UTC on 2027-05-20 | |
|---|---|---|
| package, table ending 1 January 2026 | +0.048 s | measured (`deltaT` = 69.136 s) |
| IERS Bulletin A, 26 November 2026 | -0.276 s | quoted |
| package against the IERS | 0.32 s, 4.9" of Earth's turn | derived |
| before the switch, a `Date` as UT1 against the IERS | 0.28 s, 4.1" | derived |
| the sky's step on that day | 0.048 s, 0.72" | measured (apparent sidereal time 1 ms apart) |

So the step is small, 0.72", a 2,600th of the Moon's width, and under the old promise by a factor of 19. But it goes
the wrong way: the table's last five years fall (69.36 to 69.11 s) and the forecast continues the fall, while Earth
has slowed again since March 2026 (C04: +0.074 s on 1 January, -0.053 s on 29 October, **quoted**). The package is
0.32 s off the IERS on the day after, against 0.28 s the day before. Both are a third of the old 0.9 s.

**Keeping ΔT current.** `pnpm data:deltat` (`scripts/deltat-from-iers.mjs`) exists and remakes the table from the
IERS' C04 series and USNO's `tai-utc.dat`, one value per 1 January. Run today it changes nothing, since the last
1 January is in. Run in January 2027 it adds 69.31 s (from Bulletin A's prediction), and the package's UT1 - UTC at
the switch becomes about -0.15 s, 0.12 s off the IERS (**derived**, by hand). Proposals, none built:

1. Run `pnpm data:deltat` every January and before each release; put it on the release checklist. Enough for 1.0.
2. Let the script append the last observed day as a final point, so the trend starts from now and not from the last
   New Year: 69.27 s at the end of November 2026 (**derived** from Bulletin A). Needs a fractional last
   year in `deltat.json` and three lines in `deltaT`.
3. Extrapolate from Bulletin A's one-year prediction instead of the five-year trend. More machinery; not for 1.0.

The script's `tai-utc.dat` lookup needs no change: no entry follows 2017.

After the day, what a stale table costs is the forecast's error and no longer UT1 - UTC itself. The blend pulls
towards Espenak and Meeus' parabola, which stands 6.8 s above the observations at 2027 (**derived**: 75.93 against
69.14 s), by 1 % a year.

## 4. Against JPL Horizons, both sides (measured)

Sun from Greenwich, and apparent sidereal time, precise entry. Horizons takes UTC and has its own UT1 - UTC.

| UTC | sidereal time, ours less theirs | azimuth | altitude | TT less the clock |
|---|---|---|---|---|
| 2026-11-29 09:00 | 0.069 s | 0.95" | 0.26" | 69.124 s (ΔT) |
| 2027-05-19 09:00 | 0.140 s | 2.11" | 1.41" | 69.136 s (ΔT) |
| 2027-05-19 23:59:59 | 0.140 s | 1.82" | 0.19" | 69.136 s (ΔT) |
| 2027-05-20 00:00:01 | 0.188 s | 2.54" | 0.19" | 69.184 s |
| 2027-05-21 09:00 | 0.188 s | 2.85" | 1.81" | 69.184 s |
| 2030-06-01 15:00 | 0.037 s | 0.78" | -0.41" | 69.184 s |

The 0.048 s between the two rows around midnight is the step. The rest is Horizons' held UT1 - UTC, which the
package reads as 0 before the day.

## 5. Tests

227 pass (223 before, 4 new in `tests/time.spec.ts`): the chain on both sides (exact day count and ΔT before; 69.184 s,
all round trips to the millisecond and the three ways to TT agreeing within 0.1 ms after, to the year 2999); the step
(under 0.1 s, within 0.4 s of Bulletin A's -0.276 s, the sky's turn equal to it, no conversion running back in steps
of 7 ms over four seconds); the table above within 0.25 s, 4" and 3" (12" and 9" for the approximate entry); searches
across the day (sunrise, transit and the full moon of 2027-05-20 10:59 UTC found alike from before and after, the
day-to-day change of sunrise smooth within 3 s).

Three existing tests touched. None of what they assert for dates before the switch changed, and **no reference value
moved**:

- `events.spec.ts`, lunar eclipses 2001 to 2100: it used `julianDayFromDate` on a `Date` holding the catalog's TT as a
  bare day count. Now a local `dayCount`. Same assertion, same numbers.
- `events.spec.ts`, solar eclipses 2001 to 2100: it compared the found `Date` with NASA's TD less NASA's ΔT, which is
  UT1. From the day on the `Date` is UTC, so the comparison is made in UT1 (`julianDayFromDate` of the result): the
  same quantity as before, same 180 s. As a `Date` the eclipse of 2074-01-27 would differ by 188 s: that is the
  decision at work: the forecast's ΔT for 2074 less 69.184 s, on top of the old difference.
- `time.spec.ts`, consecutive Julian Days as consecutive calendar days: its third run, from 2099-12-01, cannot hold
  any more, because a day of UT1 is 8.5 ms shorter than one of UTC in 2100 by the forecast. Replaced by 1799-12-01
  (1800, a century year without a leap day, as 2100), and 2100-02-28 to 03-01 is checked on the clock in the new test.

The Horizons tests to the year 3000 pass unchanged: they feed Julian Days in UT1.

Verified: `pnpm --filter @himmelszelt/sternzeit test` 227 passed; `pnpm typecheck` 0 errors; `pnpm lint` no finding in
the files touched (23 warnings elsewhere, as before); `pnpm --filter @himmelszelt/sternzeit build` fine; `biome check
--write` on the files. Cost not timed: `julianDay` after the day takes two `deltaT` calls where it took none,
`julianEphemerisDay` none where it took one.

## 6. The words

- README, conventions: the moment's sentence now holds on both sides, with -0.6 s, -5 s, -98 s for 2035, 2050, 2100.
  Sources: Resolution 5 and Bulletin C 72 added.
- `time.ts`: `AstronomicalTime`, `JulianDay`, `julianDay`, `julianEphemerisDay`, `julianDayFromDate`,
  `dateFromJulianDay`, `toUT`.
- Chapter, "Counting time the astronomer's way": one paragraph after the ΔT one, with `<Cite id="cgpm2026" />`; the
  reference in `site/src/data/references.ts` and the frontmatter. No glossary entry: UTC is not a `<Term>` there.
- `site/FACTS.md`: four rows. The row with 2035 and 2050 moves when the table is remade.

Not seen in a browser: no dev server may be started here. `astro check` passes.

## 7. What is left

- `leitstand/tasks/sternzeit.md`: sz-055 to be ticked by the caller (outside this task's files).
- The site keeps its page moment as a Julian Day and converts with the same pair of functions, so it follows. For a
  date after the switch the URL's `jd` is UT1 and `date` is UTC, 48 ms apart today. Nothing to do.
- `pnpm data:deltat` in January 2027, then the FACTS row and the README's three numbers.

## 8. Questions

For the caller, with a recommendation:

1. **`toUT`** returns the moment at offset 0, which from the day on is UTC, not UT. Misnamed after 2027-05-20. The
   docstring says so now. Recommended: keep the export for 1.0, as "UT" is also the loose word that covers UTC in
   Meeus and in Horizons' column header; or add `toUTC` as an alias and deprecate `toUT`.
2. **`julianDay0UT`, `modifiedJulianDay`** stay right: they are in UT1. But `modifiedJulianDay` of a moment after the
   day is not the MJD (UTC) the IERS prints, by UT1 - UTC. Recommended: one sentence in its docstring, no rename.
3. **`utcOffsetSeconds`** is an offset from UT1 before the day, in the strict reading. Recommended: leave, nobody
   reads it otherwise.
4. **ΔT's last point** (proposal 2 in section 3): build it before 1.0? Recommended: yes, small, and it halves the
   error at the switch.

For the owner only:

5. The package is today 0.32 s off the IERS on the day after the switch, 0.28 s the day before: (a) gains nothing
   in 2027 and pays off from about 2035, if the table is remade yearly. With a table never remade, the forecast
   drifts towards a parabola 6.8 s too high. Is a yearly `pnpm data:deltat` an accepted duty of the package, written
   down where releases are made?
6. Whether the leap second era, 1972 to 2027, should be made exact too (section 2, last paragraph). It contradicts
   "before that day as today" and moves reference values by up to 0.9 s. Recommended: no.
