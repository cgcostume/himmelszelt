# sternzeit: library fixes before the freeze (2026-12-05)

Task `sz-fixes`, Opus 5.5, in the shared main tree, nothing committed. Scope: `packages/sternzeit/**`,
`leitstand/tasks/sternzeit.md`. Fixed: sz-073 (the ΔT forecast), sz-074 (subpaths per namespace), the README for `docs`.

## Verification

| What | Result |
|---|---|
| `pnpm --filter @himmelszelt/sternzeit test` | 259 passed (256 before: 1 new in `dist.spec.ts`, 2 new in `readme.spec.ts`) |
| `pnpm --filter @himmelszelt/sternzeit build` | builds; 26 new subpath files were already in `dist` |
| `pnpm typecheck`, `pnpm lint` (root) | clean; lint exit 0 with the 23 known warnings in the site's CSS |
| `npx biome check packages/sternzeit` | clean |
| dunstkreis, sternenheer tests (CPU) | 62 and 45 passed |
| nachtgestirn tests (CPU) | 33 passed, 1 failed: `tests/api.spec.ts:39`, its surface snapshot, from another agent's edits to `packages/nachtgestirn/src` in progress; not touched |

## Files changed

- `src/time.ts`: `deltaT` after the last observed day runs at the last year's rate plus Bulletin A's seasonal term
  (`seasonalDeltaT`, private); docstring.
- `scripts/deltat-from-iers.mjs`: also writes `yearBefore`, the C04 day 365 days before the last; `pnpm data:deltat`
  rerun: `last` is now 2026-11-05, 69.24 s; `yearBefore` 2025-11-05, 69.09 s; yearly values unchanged.
- `src/data/deltat.json`, `src/data/README.md`: regenerated, described.
- `package.json`: 26 subpath exports.
- `README.md`: subpaths with an example, an API section naming every export, the forecast's numbers and source.
- `tests/time.spec.ts`: two tests changed (below), continuity at the last observed day added.
- `tests/dist.spec.ts`: every subpath is the very namespace its entry exports.
- `tests/readme.spec.ts`: examples run with `import * as` from subpaths too; the examples typecheck strictly against
  `dist` (NodeNext, `skipLibCheck` off); the README names every export and type of the entries.
- `leitstand/tasks/sternzeit.md`: sz-073, sz-074 ticked.

## sz-073: the ΔT forecast

The five-year trend missed ΔT turning upwards in 2026. Measured with Python reproductions of the rules on the C04
series and the USNO's `ser7.dat` (Bulletin A of 3 December 2026), then the library itself from `dist`
(`scratchpad/sz-fixes/work/`: `hindcast.py`, `seasonal.py`, `step.ts`; HEAD's `time.ts` bundled for the "before").

Hindcasts: forecasts made from every week since 1980 with only the data up to that day, against what C04 then
observed. RMS of the error, seconds; the century blend into Espenak and Meeus kept in all.

| rule | 0.25 y | 0.5 y | 1 y | 2 y | 5 y | 10 y |
|---|---|---|---|---|---|---|
| 5 years' rate (before) | 0.050 | 0.093 | 0.183 | 0.405 | 1.225 | 2.347 |
| 2 years' rate | 0.036 | 0.061 | 0.114 | 0.274 | 1.004 | 2.211 |
| 1 year's rate | 0.032 | 0.051 | 0.091 | 0.226 | 0.906 | 2.169 |
| 1 year's rate, least squares | 0.037 | 0.055 | 0.098 | 0.237 | 0.923 | |
| 1 year's rate + seasonal term (now) | 0.020 | 0.040 | 0.091 | 0.226 | 0.906 | 2.169 |
| held at the last value | 0.124 | 0.244 | 0.477 | 0.935 | 2.195 | |

The one-year difference cancels the seasonal swing in the rate itself; Bulletin A's UT2 - UT1 (0.022 sin 2πT -
0.012 cos 2πT - 0.006 sin 4πT + 0.007 cos 4πT, T in Besselian years) then puts the swing back along the way. A blend
by the square of the century's share instead of linear changed nothing under 2 years; kept linear.

Against the IERS' own prediction, Bulletin A of 3 December 2026, its 365 daily values:

| | before | now |
|---|---|---|
| UT1 - UTC at the switch, 2027-05-20 (Bulletin A: -0.279 s) | -0.085 s | -0.224 s |
| RMS over the year | 0.154 s | 0.037 s |
| largest | 0.209 s | 0.062 s |
| at its end, 2027-12-03 | -0.167 s | +0.016 s |
| UT1 - UTC at 2035.0, 2050.0, 2100.0 | -0.93, -5.34, -97.5 s | -2.16, -8.24, -100.7 s |

Not taken: Bulletin A's prediction itself in the data. It would match it by construction, but adds a product that
changes weekly; the measured rule is within 0.06 s of it over its year.

Tests changed with the fix: `time.spec.ts` "at the switch UT1 steps..." pinned |step| < 0.15 s, the old forecast's
size; now |step| < 0.4 s and within 0.08 s of Bulletin A's -0.279 s (was within 0.25 s of -0.276). "sidereal time
and the Sun at Greenwich are JPL Horizons'..." failed at 2030-06-01 by 0.79 s of time: Horizons holds UT1 - UTC at
the IERS' value for the end of February 2027 (-0.18 s), sternzeit's forecast runs on (-0.93 s then). After the
switch the test now compares at Horizons' UT1 (the `Date` moved by the difference of the two UT1 - UTC); the
tolerances are unchanged.

## sz-074: a subpath per namespace

`@himmelszelt/sternzeit/{earth,sun,moon,eclipse,stars,planets}` and `/planets/{mercury,...,neptune}`, the same under
`/approx/`, explicit keys (the root's `scripts/dist-types.mjs` reads each key's `types` and `import`, so no `*`
patterns). Each is the module the entry re-exports, the same object (`dist.spec.ts`). Bytes, minified, one import
(`scratchpad/sz-fixes/measure/`, esbuild 0.28.2, rolldown 1.2.9; rollup is not installed, rolldown is what sz-067
measured):

| one import | esbuild `.` | esbuild subpath | esbuild source | rolldown `.` | rolldown subpath |
|---|---|---|---|---|---|
| `moon.eclipticalPosition` | 32,705 | 4,183 | 4,230 | 4,085 | 4,085 |
| `planets.mars.direction` | 108,540 | 39,875 | 39,984 | 45,880 | 39,703 |
| `sun.direction` | 22,286 | 17,478 | 17,567 | 17,346 | 17,346 |
| `stars.horizontalMatrix` | 19,161 | 7,202 | 7,260 | 7,033 | 7,033 |
| `earth.horizonDip` | 5,102 | 203 | 217 | 103 | 103 |
| approx `moon.direction` | 16,892 | 6,630 | 6,826 | 6,491 | 6,491 |

Before the change the subpaths did not resolve; the `.` columns are the same before and after. Public surface:
additive, nothing renamed. It departs from `API.md` A1 ("sz exports `.` and `./approx`. No other subpath without an
owner's decision"): A1 needs the owner's yes and its line updated, or the 26 keys go again.

## Docs

The README now names every export of both entries and every exported type, in an API section, pinned by a test that
fails on a name the README misses. Its four code blocks run (`readme.spec.ts`) and typecheck strictly against `dist`
under NodeNext. The bundler note, the forecast's numbers and the ΔT reference follow the code. Left for `docs`: the
generated API reference (TypeDoc to Markdown) is the site's.

## After 1.0 by decision, for the owner to pull forward

Numbers from `reviews/2026-11-29-sternzeit-sota.md` (computed there unless marked), not rerun.

- sz-056, the Moon from ELP/MPP02, 529 terms: 16.9" to 1.6" in longitude, eclipse times 19 s to 3 s rms 7 s to 1 s.
  13 kB brotli naively, some 4 to 5 kB packed as Meeus' table is (estimated); 3 to 19 µs a position. Changes results.
  250 terms halve the cost for 6.8".
- sz-057, Herald and Sinnott's oblate shadow for lunar eclipses: umbral contacts 10 to 30 s, magnitudes 0.004
  (estimated, not built). Bytes and time negligible. Changes results and needs a new reference (the 2009 catalog is
  Danjon's).
- sz-058, ΔT before 1600 after Stephenson, Morrison and Hohenkerk 2016: 404 s at -500, 104 s at 1000, 92 s at 1500.
  A spline of some 50 segments, about 1 kB (estimated), no time. Changes results before 1600, and leaves Meeus' canon.
- sz-059, parallax and radial velocity in the proper motion: 0.8" for α Centauri over a century, 81" at the year
  1000, 6.4" for Barnard's star in 2100. Some 30 lines, a few µs a star on the CPU. Additive: two optional fields.
- sz-068, the planets' extras: greatest elongations as events (Meeus ch. 36), the bright limb angle, Saturn's ring
  geometry (computed today for its magnitude): additive, under 1 to 2 kB each (estimated). The bending of light,
  1.75" at the Sun's limb and 0.004" at 90°: changes results, tiny.

## Not mine, listed

- sz-075, the site builds by hand what sternzeit offers (lines as of today):
  - `site/src/components/nachtgestirn/renderer.ts:215-216`: `equatorialToHorizontal(moon.apparentPosition(jde), ...)`
    then `horizontalToDirection`, which is `moon.geocentricDirection(time, observer)`.
  - Julian Day to `Date` as `(jd - 2440587.5) * 86_400_000`: `site/src/components/figure-info.ts:50`,
    `site/src/components/sternzeit/state.ts:164`, `site/src/components/dunstkreis/generator.ts:43`; and the inverse
    `site/src/components/nachtgestirn/place.ts:6`, `site/src/components/hero/benchhook.ts:48`,
    `site/src/components/nachtgestirn/shadow.ts:261`. Equal to `dateFromJulianDay` and `julianDay` until
    20 May 2027 only.
  - `site/src/components/sternzeit/parallax.ts:51-58`: the observer's distance to the Moon by an approximation of
    what `topocentricAngularDiameter` computes.
- sz-071, release duty: `pnpm data:deltat` every January and before each release, then recheck `site/FACTS.md:124`,
  the chapter's sentence and the README's numbers (now also its Bulletin A comparison: fetch `ser7.dat`, rerun
  `scratchpad/sz-fixes/work/step.ts`, or tell me where the script should live).
- sz-076, release duty: no CHANGELOG; waits for rel-022 (changesets), then the 1.0.0 entry.

New values for others' files:

- `site/FACTS.md:124`: -0.93 s at 2035.0 and -5.34 s at 2050.0 become -2.16 s and -8.24 s, IERS table to
  5 November 2026 (`pnpm data:deltat` of 2026-12-05, one-year rate and Bulletin A's seasonal term).
- `site/src/content/chapters/sternzeit.mdx:123-124`: "about a second apart in 2035 and five seconds in 2050" becomes
  "about two seconds apart in 2035 and eight in 2050".
- The `<DeltaT />` figure draws `deltaT`: its curve after November 2026 bends up at 0.15 s a year instead of running
  flat; not looked at.

## Proposed states

| Cell | State | Note |
|---|---|---|
| docs | check | The README names every export and type, pinned by a test; its examples run and typecheck against `dist`. The generated API reference is the site's. |
| npm | wip | A one-namespace import from `dist` is as small as from the source with rolldown, and with esbuild from the namespace's own subpath (`moon` 4.2 kB, 32.7 before). No changelog (rel-022). |
| correct | check | Note added: the ΔT forecast runs at the last year's rate with Bulletin A's seasonal term, within 0.06 s of the IERS' own year of predictions (0.21 s before). |

## Questions

Caller can decide: whether the Bulletin A comparison becomes a repo script beside `deltat-from-iers.mjs`
(recommended: yes, `scripts/deltat-check.mjs`, run with sz-071).

Only the owner: the 26 subpaths against `API.md` A1 (recommended yes: additive, cheap now, pinned by two tests).
