# sternzeit's row: sources, assets, licenses, npm, docs, composable (2026-12-05)

Task `sz-row`, Opus 5.5, in the shared main tree. Scope: `packages/sternzeit/**` and `leitstand/tasks/sternzeit.md`.
The public surface is unchanged: `tests/surface.spec.ts` and `tests/parity.spec.ts` pass as they were, no export
added, removed or renamed.

## Verification

| What | Result |
|---|---|
| `pnpm --filter @himmelszelt/sternzeit build` | builds, rolldown 1.2.9 |
| `pnpm --filter @himmelszelt/sternzeit test` | 239 passed (186 at the hardening; 231 before this work, 5 new in `treeshake.spec.ts`, the dist ones need the build) |
| `pnpm typecheck` (root) | clean |
| `pnpm lint` (root) | exit 0, the 23 known warnings in the site's CSS; `biome check packages/sternzeit` clean |
| `pnpm --filter @himmelszelt/dunstkreis test` | 61 passed, 92 skipped (GPU, not run) |
| `pnpm --filter @himmelszelt/nachtgestirn test`, `sternenheer test` | 34 and 44 passed, 38 and 52 skipped (GPU, not run) |
| `npm pack --dry-run --json` | 72 files, 138 kB packed, 654 kB unpacked: `LICENSE`, `README.md`, `package.json`, `dist/**` only |
| `pnpm publish --dry-run --no-git-checks` | ok, nothing sent |

The GPU suites were not run: the change to `dist` is the module layout only, and `tests/dist.spec.ts` shows the built
entries compute what the source does; ΔT moved by at most 0.13 s, from January 2026 on.

## Files changed

- `packages/sternzeit/rolldown.config.ts`: namespace modules as entries, external to their importers; a small plugin
  that puts the namespaces' docs back into the declarations.
- `packages/sternzeit/tsconfig.json`: `types: ["node"]` (the config and the new test import `node:*`; `@types/node` is
  the root's) and `dist` excluded, as dunstkreis has it.
- `packages/sternzeit/scripts/deltat-from-iers.mjs`: the last observed day, sources and terms in the header, fetch
  errors thrown, the date fetched in the table.
- `packages/sternzeit/src/data/deltat.json`: regenerated (yearly values unchanged, `last` added).
- `packages/sternzeit/src/time.ts`: `deltaT` interpolates to the last observed day and trends from there; data credit.
- `packages/sternzeit/src/earth.ts`, `src/moon.ts`: the cache switches removed (sz-065).
- `packages/sternzeit/src/events.ts`: one docstring reflowed to 120 columns.
- `packages/sternzeit/src/data/README.md`, `README.md`: ΔT's sources and terms, a data table under License, the three
  forecast numbers, a note on bundlers.
- `packages/sternzeit/tests/time.spec.ts`: the switch test for a negative step; `tests/treeshake.spec.ts` new.
- `leitstand/tasks/sternzeit.md`: sz-065, sz-067, sz-070 ticked; sz-066 with a recommendation; sz-073 to sz-076 new.

## 1. Sources

Checked: every exported function and constant of `src/*.ts`, `src/precise`, `src/approximate`, and the headers of the
data tables, for a citation at the place of use.

Found in order. Each algorithm names its source where it is used: Meeus by chapter or equation (7.1, 12.4, 13.1 to
13.6, 14.1, 16.3, 16.4, 17, 21.2, 21.4 to 21.7, 22.2, 22.3, table 22.A, ch. 23, 25.2, 25.4, ch. 32, 33, 40.1 to 40.3,
41.1, ch. 45, 47.1 to 47.7, tables 47.A and 47.B, 48.1 to 48.5, 49.1, ch. 53); Jensen et al. 2001 for each
approximate twin; VSOP87D with Bretagnon and Francou 1988 and IMCCE's URL in each table; Standish's tables 2a and 2b;
Mallama and Hilton 2018; Archinal et al. 2011 and 2018; USSA76, Bouguer's invariant, Edlén; Danjon after NASA's
shadow page; Espenak and Meeus with NASA's URL; the CGPM's resolution; Robinson 2026; Limberger et al. 2012 for the
eclipse phase. Data tables carry a `source` field each. No invented citation found.

Changed: one docstring over 120 columns (`events.ts` sunRising) reflowed; ΔT's data now names its product, URLs and
fetch date (step 2).

Not verified (recalled only, not opened): Meeus' book itself (the hardening's note stands: the library reproducing
his examples is the evidence); that Jensen et al. 2001 holds `positionAngleOfAxisApprox`'s form (its docstring says
"per Jensen et al." and has no other source); that NSSDC's Earth fact sheet lists 0.01671022 as the eccentricity
(`earth.orbitEccentricityApprox` cites it; Standish's table 2a has the same number).

SOTA leftovers of 2026-11-29 (section 10), each checked in the source: the three "0.9 s" sentences are reworded by
Q-65 (sz-055) and now hold until 20 May 2027 only; `events.ts` -50' now -50.2' to -50.7'; `earth.ts` "within 2'" now
1.5' and 2.2' with their conditions; `stars.ts` diurnal aberration says it is for an observer turning with Earth and
names the 5.3" of one in orbit. Closed. sz-056 to sz-059 and sz-068 stay as after-1.0 tasks.

## 2. Assets and licenses (as-013)

What `npm pack` ships: `dist/**`, `LICENSE` (MIT), `README.md`, `package.json`. The data ships inlined in `dist`'s
JavaScript. The README now has a table under "License" with each table's origin and terms; `src/data/README.md` and
the head of `time.ts` and of the script say the same for ΔT.

| Table inlined | What, where from | Terms read at the source (2026-12-05) | Verdict |
|---|---|---|---|
| ΔT 1962 to 2026, yearly, and 2026-11-04 | IERS EOP 20 C04, UT1 - UTC, Earth Orientation Center at Paris Observatory, consistent with ITRF 2020, https://hpiers.obspm.fr/iers/eop/eopc04/eopc04.1962-now; TAI - UTC from USNO https://maia.usno.navy.mil/ser7/tai-utc.dat; fetched 2026-12-05 | C04 readme (hpiers.obspm.fr/eoppc/eop/eopc04/readme): no terms, license or citation request. iers.org imprint: "© 2026 Federal Agency for Cartography and Geodesy" for the site, no terms for data. USNO: "Distribution Statement A. Approved for public release: distribution unlimited." | Measurements, freely published, redistributed by many libraries. **IERS terms: not stated anywhere I found.** Credited. |
| ΔT polynomials | Espenak and Meeus, NASA TP-2006-214141, via eclipse.gsfc.nasa.gov/SEhelp/deltatpoly2004.html | 5MCSE page: "Permission is freely granted to reproduce any portion of this NASA Reference Publication." and "All uses and/or publication of this material should be accompanied by an appropriate acknowledgment of the source." | Fine with credit, which the README and docstring give. |
| VSOP87D terms, Earth and seven planets, truncated | IMCCE's files, ftp.imcce.fr/pub/ephem/planets/vsop87/VSOP87D.* | IMCCE's README of the directory: no terms. | Coefficients of a published theory. **No terms stated.** Credited. |
| Moon's periodic terms (tables 47.A, 47.B), nutation (22.A) | Meeus, *Astronomical Algorithms*, 2nd ed. 1998 (the nutation is the IAU 1980 series) | Book not at hand; no statement for the tables. | The book is copyrighted; the coefficients are those of published theories, shipped by astronomia (MIT) and others. **Unclear in law in the strict sense (a selection in a copyrighted book), customary in practice.** |
| Standish's Keplerian elements | ssd.jpl.nasa.gov/planets/approx_pos.html | "published here with permission from the author"; footer links JPL's privacy and image policies only. | Numbers of a paper. No terms for them. |
| Mallama and Hilton's magnitude coefficients | Astronomy and Computing 25 (2018); Ap_Mag on SourceForge | SourceForge lists no license for the project. | Numbers from the paper, not its code. No terms stated. |

May they ship under MIT? The MIT license covers the code; the tables are third-party numbers with credit given. None
of the sources asks for more than credit; three state nothing. I did not find a source that forbids it. Whether the
owner wants a lawyer's word on Meeus' tables is the one open point (owner question below).

## 3. sz-070, ΔT from the last observed day

`pnpm data:deltat` rerun (public downloads, both reachable). The yearly values are unchanged; `last` is 2026-11-04,
69.24 s. `deltaT` interpolates from 2026-01-01 (69.11 s) to that day and trends from there: the slope of the five years
before it (now slightly negative, -0.012 s a year), blended over a century into Espenak and Meeus' parabola.

| | before | after |
|---|---|---|
| ΔT at 2027-05-20 | 69.13 s | 69.27 s |
| UT1 - UTC at the switch | +0.05 s | -0.09 s (IERS Bulletin A: -0.276 s), off by 0.19 s instead of 0.32 |
| README: UT1 - UTC in 2035, 2050, 2100 | -0.6, -5, -98 s | -0.93, -5.34, -97.5 s, written as -0.9, -5, -97 |

The step is now negative, so UT1 runs back by 0.09 s at the switch, as a leap second repeats one. Searches across the
switch still find the same moment (their test passes), and `dateFromJulianDay` stays monotonic; only `julianDay` of a
`Date` runs back by the step. The switch test now allows exactly that. sz-071 stays the release duty: `site/FACTS.md`
line 122 (-0.59 s at 2035.0, -4.75 s at 2050.0) needs -0.93 s and -5.34 s, outside my scope.

Finding (sz-073): the five-year trend misses ΔT turning upwards this year (+0.13 s since January). A one-year trend
would give about -0.13 s at the switch; Bulletin A's own prediction would give -0.276 s. Left for a decision.

## 4. sz-067, tree shaking from `dist`

Measured with `scratchpad/sz-row/measure/measure.mjs`: a consumer file with one import, bundled and minified by
esbuild 0.28.2 and rolldown 1.2.9, once from `@himmelszelt/<pkg>` through its `exports` map and once from
`src/index.ts`. Bytes, minified, not compressed.

| sternzeit, one import | rolldown dist before | rolldown dist after | rolldown src | esbuild dist after | esbuild src |
|---|---|---|---|---|---|
| `julianDay` | 2,700 | 2,663 | 2,663 | 2,794 | 2,709 |
| `moon.eclipticalPosition` | 32,352 | 4,085 | 4,085 | 32,364 | 32,595 |
| `sun.direction` | 21,858 | 17,067 | 17,067 | 21,945 | 22,057 |
| `planets.mars.direction` | 108,006 | 39,229 | 39,229 | 107,982 | 108,114 |
| `stars.horizontalMatrix` | 18,801 | 6,756 | 6,756 | 18,878 | 19,001 |
| `earth.horizonDip` | 4,935 | 103 | 103 | 5,000 | 5,007 |

Cause: rolldown turns every `export * as moon` it bundles into an object built at load (`__exportAll`), whose getters
keep every member. `output.preserveModules` does not help: each namespace module still builds its object.

Fix (applied, sternzeit only): each module an entry re-exports as a namespace (`precise/*`, `approximate/*`, and the
planets' seven each) is an entry of its own and external to its importer, so `dist/index.js` reads
`import * as moon from "./precise/moon.js"; export { moon }` over a real module. The public API is identical:
`import { moon } from "@himmelszelt/sternzeit"` and `moon.eclipticalPosition(...)`, the namespace frozen as before
(`dist.spec.ts`), a strict consumer typechecks (`dist-types.spec.ts`, `skipLibCheck` off, Bundler and NodeNext).
`tests/treeshake.spec.ts` pins five imports: from `dist` no larger than from the source plus 64 bytes, and under a cap
(`moon.eclipticalPosition` under 4.5 kB, `earth.horizonDip` under 200 bytes, `planets.mars` under 45 kB).

esbuild keeps a whole namespace either way, from the source too: it does not shake members of a namespace reached
through a re-export. It does shake a direct `import * as moon from ".../precise/moon.js"` (4,183 bytes). Subpath
exports per namespace would serve esbuild users (sz-074, additive, not done: a surface decision).

The family, measured the same way, unchanged (their `dist` as built 2026-11-29, helldunkel's older than its source and
rundbild's of today, both being edited by others):

| package, one import | rolldown dist | rolldown src | esbuild dist | esbuild src |
|---|---|---|---|---|
| dk `visualRangeKm` | 2,072 | 1,093 | 2,248 | 1,174 |
| dk `createSkyPass` | 254,512 | 208,003 | 255,427 | 211,721 |
| gw `mixWeather` | 54,957 | 3,377 | 57,700 | 4,731 |
| gw `createCloudPass` | 272,737 | 269,674 | 275,319 | 270,589 |
| hd `ev100FromLuminance` | 950 | 68 | 1,091 | 69 |
| hd `createDisplayPass` | 32,652 | 33,222 | 32,842 | 33,402 |
| ng `selenographicPoint` | 2,536 | 138 | 3,168 | 137 |
| ng `createMoonPass` | 140,346 | 140,352 | 140,931 | 141,422 |
| rb `decodeRgbe` | 2,247 | 2,247 | 2,284 | 2,246 |
| rb `createPanoramaPass` | 15,253 | 15,191 | 15,392 | 15,300 |
| sh `starTierFor` | 3,748 | 899 | 10,942 | 1,396 |
| sh `createStarsPass` | 150,729 | 150,730 | 151,894 | 152,534 |

None of the six has a namespace, so sternzeit's problem is its own. Their gap is module-scope work: from the source,
`sideEffects: false` drops whole unused modules; in a bundled `dist` the same code shares a chunk with what is used,
and a call at module scope is kept. What stays, read from the unminified bundles: helldunkel's color matrices
(`SCALE = apply(inverse(UNSCALED), ...)`, `SRGB_TO_XYZ`, `SRGB_TO_LMS`), inlined into dk, ng, sh and gw; gewoelk's
`prefixed(phase, "gw")` and its WGSL strings (hash, noise, phase, cells); sternenheer's `TIER_CUTS` and friends. dk's
`createSkyPass` is 46 kB larger from `dist`: not traced, possibly its `dist` inlining helldunkel and rundbild where the
source build shares them, or a stale `dist`.

Recipe for the family (API.md A7):

1. Namespaces: never let the bundler build them. Every `export * as x from "./m.js"` target is its own entry and
   `external` to its importer (sternzeit's `rolldown.config.ts`, 15 lines). If the declarations should keep the
   namespace's docs, the small `renderChunk` plugin there puts them back.
2. Module-scope work: mark each call `/* @__PURE__ */` (`const SCALE = /* @__PURE__ */ apply(...)`), or make the table
   lazy; or emit one file per source module (`output.preserveModules: true`, `preserveModulesRoot: "src"`), so that
   `sideEffects: false` drops unused modules from `dist` as it does from the source. The second needs no change to the
   source and is the cheaper first step; check that WGSL chunks and their declarations survive it (A8).
3. Pin it: a `treeshake.spec.ts` per package, one small import from `dist` against the source.

## 5. Docs

README against the code and declarations: the forecast numbers updated, ΔT's sources and the data table added, a note
on bundlers. The two code blocks run as tests (`readme.spec.ts`). "Namespace docs do not survive into the
declarations": fixed in this package's build. `dist/index.d.ts` and `dist/approx.d.ts` now carry each namespace's
JSDoc on `export * as`, and so do `dist/*/planets.d.ts` for the seven planets. Left: the generated API reference
(TypeDoc to Markdown) does not exist; that is the site's.

## 6. Composable

For a library of pure functions, composable means: plain inputs (a `Date` or an `AstronomicalTime`, an `Observer` of
degrees and meters, a Julian Ephemeris Day), plain outputs (degrees, kilometers, unit vectors in ENU, x east, y north,
z up, a column-major `Float32Array` for a GPU), no state a caller must hold (the two last-result caches are invisible),
no dependency at runtime (`dependencies` is empty), and every renderer input the family takes available from one call.
The packages take sternzeit's outputs as plain vectors; none of their `src` imports it (only tests and scripts do).

Built by hand what sternzeit offers (grep of `packages/*/src`, `packages/*/tests`, `site/src`; nothing changed):

- `site/src/components/nachtgestirn/renderer.ts:215-216`: `equatorialToHorizontal(moon.apparentPosition(jde), ...)`
  then `horizontalToDirection`, which is `moon.geocentricDirection(time, observer)`; used at 217 and for
  `moonCenterKm` at 238-242.
- Julian Day to `Date` as `(jd - 2440587.5) * 86_400_000`: `site/src/components/figure-info.ts:50`,
  `site/src/components/sternzeit/state.ts:164`, `site/src/components/dunstkreis/generator.ts:43`. Equal to
  `dateFromJulianDay` until 20 May 2027; after it the library's is UT and these read the clock.
- `site/src/components/sternzeit/parallax.ts:53-58`: the geocentric horizontal place by hand (no direct twin exists as
  coordinates; `moon.geocentricDirection` gives it as a vector) and the observer's distance as
  `fromCenter / (1 + sin(altitude) sin π)`, an approximation of what `topocentricAngularDiameter` computes exactly
  (no public topocentric distance exists). The chapter's own figure; the other agent's area.

Packages: none. nachtgestirn's `tests/reference.ts` builds a synthetic shadow, not sternzeit's.

## 7. sz-065 and sz-066

- sz-065: done. `CACHE_NUTATION` and `CACHE_SERIES` were constants `true`; removed, the caches stay. Same results bit
  for bit (no test moved).
- sz-066: left, with a recommendation. Geometry keeps the height as given (it is exact at any height). The air should
  follow the U.S. Standard Atmosphere below sea level too, as it is defined down to -5 km: at the Dead Sea (-430 m) the
  density is 1.04, refraction 4 % more, some 1.5' on the horizon. The dip stays clamped at 0, since the terrain is
  unknown. It changes results below sea level, so it waits for Daniel.

## Proposed states

| Cell | State | Note |
|---|---|---|
| sota | check | The leftovers of 2026-11-29 are closed (section 10's statements, Q-65 as sz-055); the P2 items stay after 1.0. |
| compose | check | Pure functions, plain inputs and ENU outputs, no runtime dependency; the site's hand-built geocentric Moon direction and JD conversions are sz-075, outside the package. |
| sources | check | Every algorithm cites its source where it is used; ΔT's data names product, URL and fetch date. |
| docs | wip | README matches the code and the namespaces' docs now reach the declarations; the generated API reference does not exist yet. |
| license | check | MIT for the code; each inlined table credited with its terms in the README; Meeus' tables customary, not cleared by a lawyer. |
| assets | check | ΔT from IERS EOP 20 C04 and USNO, fetched 2026-12-05, sources and terms stated in code, data README and README (as-013 for sternzeit). |
| npm | wip | Tarball is dist, LICENSE, README; a one-namespace import from dist now shakes as from the source (pinned); publish dry run ok; no CHANGELOG (rel-022). |

## Outside my scope

- `site/FACTS.md:122`: -0.59 s and -4.75 s become -0.93 s at 2035.0 and -5.34 s at 2050.0 (sz-071).
- The site's hand-built places of section 6 (sz-075).
- The family's tree shaking (section 4's recipe): dk, gw, hd, ng, sh `rolldown.config.ts` or their module-scope code;
  a task per package or fam-015.
- `leitstand/status.json` cells: proposed above, not written.

## Questions

Caller can decide (recommendation first):

- sz-073: keep the five-year trend, or take the last year's? Recommend the last year's slope from the last observed
  day, or simply pinning the slope to Bulletin A's prediction, since it is the forecast the switch depends on.
- sz-074: subpath exports per namespace for esbuild users? Recommend yes after 1.0 if anyone asks; additive.

Only the owner:

- sz-066: may results below sea level change (the air below 0 m by USSA76)?
- Meeus' tables 47.A, 47.B and 22.A ship as numbers in an MIT package with credit, as astronomia does: is that enough,
  or does he want it cleared?

## 8. sz-066 built (owner's decision, 2026-12-05)

The rule, as recommended: below sea level refraction follows the U.S. Standard Atmosphere 1976, its first layer run on
down to -5 km, where it is defined to, and held there below; the horizon's dip is 0 (the horizon is the terrain's);
the parallax and every geometric use take the height as given, as before.

Changed: `packages/sternzeit/src/earth.ts` (`airDensityRatio` clamps at -5 km instead of 0; `atmosphericRefractionFromApparent`
and `atmosphericRefraction` scale their sea-level fits by the density below 0 m, on a branch that heights of 0 and up
never take; `refractedHorizonDip`, `horizonDip` unchanged and documented as 0 below sea level), the docs of
`Observer.heightM` (`src/coords.ts`) and `RefractionConditions.heightM`, and the README's height convention. Both
entries share these functions, so precise and approx follow the same rule.

Evidence:

- At and above sea level, identical to the last bit: 33,810 values of the eight height-dependent `earth` functions
  (heights undefined, 0, -0, 1 mm to 1,000 km, three temperatures, 200 altitudes from -25° to 94°) against HEAD's
  `earth.ts`, none differs (`scratchpad/sz-row/bits.ts`). The existing tests are untouched and pass.
- New `tests/below.spec.ts`, 10 tests, both entries: the Dead Sea's density 1.043, equal to USSA76's first layer in
  closed form (independent of the library's layered loop) to 12 digits; refraction from apparent and from true
  altitude 1.043 times sea level's at seven altitudes; 1.47' more on the horizon; the clamp at -5 km (1.60) for
  -5,000.001 m to -1,000 km; dip 0 and the visible horizon the horizontal from -1 m to -20 km; the Dead Sea's sunrise
  on 2026-03-20 5 to 10 s earlier than at sea level; the Moon's parallax and disc follow 430 m of height within 2 %
  of the simple geometry.
- `pnpm --filter @himmelszelt/sternzeit test`: 249 passed. `pnpm typecheck` clean, `biome check` clean.

The site: no chapter sentence and no `site/FACTS.md` row speaks of negative heights. The site cannot reach them: the
sternzeit chapter's state clamps the height to 1 m to 408 km (`site/src/components/sternzeit/state.ts:56`, `:102`,
`controls.ts:206`), and the other figures through dunstkreis' `clampObserverHeight`
(`site/src/components/dunstkreis/height.ts`).
