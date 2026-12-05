# sternzeit chapter: last pass before Daniel's own reading, 2026-12-05

Task `sz-chapter`. Scope: `site/src/content/chapters/sternzeit.mdx`, `site/src/components/sternzeit/**`, the sternzeit
rows of `site/FACTS.md`, sternzeit's glossary entries, `leitstand/tasks/chapters.md` (sternzeit). The library
(`packages/sternzeit`) was being edited by another agent meanwhile and was not touched. Design was not changed, only
noted. Scratch scripts and pictures: `/tmp/claude-1000/s/835310421528/scratchpad/sz-chapter/` (S below; a reboot clears it).

## What was checked, and how

1. Text, sentence by sentence against `site/WRITING.md`: regex scans (em-dashes 0, lines over 120 in prose 0, code
   lines over 80 0, units with a plain space 3, found and fixed) and a full read for voice, terms, citations and
   structure. Term tooltips: 52 glossary entries resolve, none twice in the body.
2. Facts: every number in the opening, the sections and the captions has a FACTS.md row; the rows touched by the
   library's changes since 2026-11-29 were rerun (ΔT forecast, costs, bundle sizes). Citations: 18 frontmatter ids,
   18 cited, all 18 in `references.ts`, none uncited.
3. Code examples: all seven TypeScript examples run against the library's dist (`S/examples.mjs`, rerun against the
   dist rebuilt 2026-12-05 11:28) at Potsdam, Tromsø (polar night, every crossing null as the comment says), Sydney and
   408 km. Every comment holds: `julianDay(same)` 2461305.25; `CIVIL_TWILIGHT` -6; the next total lunar eclipse from
   late 2026 is 2028-12-31, u2 16:16:20, u3 17:27:41 UTC; `moon.elongationInLongitude`, `topocentricLibrations`,
   `topocentricPositionAngleOfAxis` and `sun as fast` from `/approx` exist and return what the text says.
4. API tables: opened in the browser in both variants (`S/tables.mjs`). `earth` 16, `sun` 22, `moon` 39 and `eclipse` 6
   names, exactly `tests/surface.ts`; no cell reads error, NaN, Infinity or undefined. Not listed: `stars`, `planets`,
   the top-level conversions and the time helpers (szc-006).
5. Figures: `S/page.mjs` loads http://localhost:4321/sternzeit/ in Chromium 153 with real WebGPU at 1440 and 390 px, dark
   and light (`colorScheme`), scrolls every figure into view, clicks every button and moves every slider and select in
   each figure, saves every download, counts `requestAnimationFrame` calls over 5 s at the top and 3 s at each figure.
   Reports and screenshots: `S/1440-dark/`, `S/390-dark/`, `S/1440-light/`, `S/390-light/`, `S/costs-*.png`.
6. Benchmark: built (below) and run three times, within 1 %.
7. Verification: `pnpm typecheck` 0 errors; `npx biome check` on my files clean but for the old
   `sternzeit.css:526` warning; root `pnpm lint` fails on three format errors in `packages/sternenheer` (another
   agent's); site tests `site.spec.ts` "/sternzeit/ loads without errors" and `nachtgestirn.spec.ts` "sternzeit's Moon
   view, textured" pass under `flock`.

## Results

Figures. All 12 draw at both widths and themes (11 before, plus the costs figure). Every control changes its figure.
The two that seemed not to were checked by hand: the Moon view's Annotations toggle a class, and the calendar's month
buttons are disabled while it is locked. No idle loop: 0 animation frames over every idle window, every figure. No
console error in use at any width or theme. One artifact: after the controls were used, a Playwright full-page
screenshot (the viewport set page-tall) made the Zdog layers of Fig. 1's panels, Fig. 4 and Fig. 7 write NaN and
Infinity, 52 console errors (szc-008, P3). Window resizes from 390 to 5000 px were clean.

szc-004: at 390 px the Moon reads beside the Sun, a little smaller, in the sphere and in both panels
(`S/390-dark/armillary-sphere.png`).

Downloads, all saved and non-empty at 1440 px: Fig. 1 three SVGs (sphere, sun-locked, moon-locked), Fig. 2 one, Fig. 3
one, Fig. 4 one, Fig. 7 two (analemma, sun path), Fig. 8 one, Fig. 9 two (Moon, parallax), Fig. 10 two (solar, lunar),
Fig. 11 one. Figs. 5 and 6 are HTML diagrams without a download. Fig. 12 has Copy, whose JSON holds the measured rows.
What would help and is missing: the data behind Fig. 2 (ΔT by year), Fig. 8 (the year's crossings) and Fig. 11 (a
month of Moons) as CSV or JSON; a copy of an API table's values for the moment, for developers comparing their own
port; a PNG of the textured Moon view.

Sources the status called unseen. CGPM 2022 Resolution 4, read at bipm.org: "is predicted to approach 0.9 seconds, a
leap second is applied" (FACTS row updated). Meeus' -0.8333° for sunrise: still from memory, now backed by NOAA's
calculator after Meeus ("we assume 0.833° of atmospheric refraction"). van de Hulst 1980 and the Lambert sphere's law:
still not seen, as archive.org only lends the book and refuses its search inside. The row stays open (szc-009).

Chapter against library: no disagreement left. One number moved with the library's uncommitted ΔT table (IERS to
November 4, 2026, fetched today by the other agent): UT and UTC apart -0.93 s in 2035 and -5.34 s in 2050 (were
-0.59 and -4.75), so "half a second in 2035" became "about a second". If that table is not committed, revert line 124.

## Changes

`site/src/content/chapters/sternzeit.mdx`
- 29: imports `Costs`.
- 46-48: "computes the Sun's, the Moon's and the planets' part of them". The library has had the planets since
  2026-11-29; the opening did not say so, and the new costs figure shows them.
- 58: U+202F in "60 Hz"; "a few microseconds" links to `#what-it-costs`.
- 124: "about a second apart in 2035" (was "half a second"), see above.
- 364: U+202F in "384,000 km". 580: U+202F in "21 cm".
- 551-563: new section "What it costs" with `<Costs />` (Fig. 12). It replaces the cost paragraph that closed
  "Precise and approximate". New numbers: Chromium, not node, as the other chapters measure in the browser. Bundle
  sizes remeasured: Sun 6.8 kB, Sun and Moon 8.2, whole library with the planets 39.7 (was 14.2), approx Sun 2.6.

Captions, cut to at most 4 lines at 1440 px in Chromium (szc-003). What was dropped, so it can be put back:
- `Scene.astro:50-53` (Fig. 1, 622 to 491 characters): "each held at the center while the horizon moves" became
  "held on the Sun and on the Moon"; the scale line was compressed.
- `Orbits.astro:35-40` (Fig. 3, 849 to 491): dropped "fainter still the Moon's own path along the Sun", "the chosen
  place a dot on it with its zenith as a short line", "the direction Earth stands in at the September equinox", "and
  grow as the zoom brings them in"; the experiment's "in the northern winter" is now "in northern winter".
- `DayArc.astro:34-38` (Fig. 7, 725 to 491): dropped "in horizontal coordinates", "its ends blending", "fading from
  the Moon itself", "half a month either way".
- `MoonView.astro:74-79` (Fig. 9, 612 to 503): dropped "the Moon between perigee and apogee"; (a) reworded.
- `MoonCalendar.astro:37-40` (Fig. 11, 494 to 436): dropped "after the arrow" and "which the slider below sets",
  which says how to use the figure.
- `Eclipse.astro:54` (Fig. 10, 457 to 367): dropped "The sliders move the moment up to two hours either way under
  (a), and three under (b).", which also says how to use it.
- Figs. 2, 4 and 8 measured 4 lines already and were left as they are.

New: `site/src/components/sternzeit/bench.ts` (the runner's `bench(options)`: per case, precise and approximate,
`frames` distinct moments of 2026 at 52.39° N, timed with `performance.now()`, through `interleaved` from
`../bench`), `cost-rows.ts` (the twelve rows), `Costs.astro` (the shared `Costs` with two panels in µs) and
`bench.json` (`pnpm -C site bench sternzeit --write --frames 20000`). Medians, µs a call, precise and approximate:
sidereal time 0.03 and 0.03, Sun 6.4 and 1.1, Moon 6.2 and 1.5, Mercury 14.7, Venus 16.6, Mars 35.7, Jupiter 29.1,
Saturn 33.8, Uranus 26.9, Neptune 15.6 (approximate 2.9 to 3.0 each), the stars' matrix 3.0 and 1.1, all of it in one
frame 144 and 24. The same dist in node 24 runs 1.8 times faster (Sun 3.5, Moon 3.8), with a `Date` or a converted
moment alike: the old FACTS figures came from node.

`site/FACTS.md` (sternzeit): rows 64 to 68 (costs in Chromium, the planets' series, bundle sizes, the planets in the
opening), 79 (NOAA for -0.833°), 82 (van de Hulst, tried again, open), 121 (Resolution 4 read), 124 (ΔT forecast).

`site/src/data/glossary.json`: U+202F before units in Apogee, Arcsecond, Horizon dip, Parallax, Perigee and
Umbra / penumbra; Argument of latitude, Julian Day and Mean anomaly lose a contraction or a long parenthesis each
(WRITING: no contractions, no long parentheses in an entry).

`leitstand/tasks/chapters.md`: szc-002 to szc-005 ticked; new szc-006 to szc-010.

## Arguable sentences left alone

| Line | Sentence | Rule | Suggestion |
|---|---|---|---|
| 99 | "in 1582 ten days were simply skipped" | no "simply" | here it means "merely", not "easy". Could be "were skipped outright" |
| 104 | "Most formulas then don't count in days" | contractions are banned in glossary entries only | "do not" |
| 74-77 | "They are set beside the text, ... so there is no need to scroll back up here." | one idea per sentence; 60 words | split: "On a narrow screen, the controls sit folded under every figure and every unfolded table, so there is no need to scroll back up here." |
| 208 | parallax "not at all for the stars" | simplification, allowed | "too little to matter for the stars" (Proxima 0.77″) |
| 440-443 | "The total solar eclipse of August 12, 2026, ... was followed by ..." | present tense | true as past; leave |
| 535-538 | "_approx_ in any table's heading switches all of them, and hovering ... shows how far off it is" | text explaining controls | acceptable in the one place that introduces the toggle |
| glossary | Parallactic angle: "Relevant for orienting how a crescent ..." | full sentences | "It turns a crescent or terminator to the tilt a given observer sees." |
| glossary | Sidereal time: "i.e.," and "about 4 minutes" | small counts in words | "four minutes" |
| WRITING.md | example "the Sun never sets from May 18 to July 24" | the chapter says July 26, checked | fix WRITING.md's example (outside my scope) |

## Design observations, for the design pass

- Fig. 1 at 1440 px: a Sun drawn near the stage's lower edge is cut by the time slider (`S/1440-light/armillary-sphere.png`).
  At 390 px the label "celestial equator" runs off the left edge (`S/390-dark/armillary-sphere.png`).
- Fig. 11 at 390 px shows only the dates; the compass point and altitude the caption names beside the date are not
  drawn there (`S/390-dark/moon-calendar.png`).
- Figures 3, 4, 6, 8 to 11 at 1440 px and all of them at 390 px have `scrollWidth` above `clientWidth` (an absolutely
  placed label or button group, no scroll bar seen). Worth one look for an accidental horizontal scroll on phones.
- Fig. 12: the shared `Costs` legend ("the defaults", "for comparison") does not fit a CPU table, so no row is hatched;
  "all of them" stands out by length alone. Each panel has its own axis (200 µs and 40 µs).
- `sternzeit.css:526` keeps biome's noDescendingSpecificity warning.

## What is left

- szc-006: tables for `stars` and `planets` (or the note in status.json corrected). A table needs a paragraph.
- szc-007: how far the chapter follows the library to the planets (summary, a table, a figure), or not.
- szc-008 (P3): guard the Zdog layers' `onResize` against a zero or page-tall size.
- szc-009: the van de Hulst row.
- szc-010: Fig. 1's clipping, for the design pass.
- If the other agent's ΔT table does not land, line 124 and FACTS row 124 go back to "half a second" and -0.59.

## Proposed states

| Cell | State | Note |
|---|---|---|
| figures | check | 12 built, none planned; all draw and respond at 1440 and 390 px in both themes, no idle loop, no console error in use; szc-008 (P3) open. |
| bench | check | "What it costs" measured 2026-12-05 in Chromium on the Ryzen 7 7800X3D, CPU only, so an idle GPU does not matter. |
| text | check | Read whole against WRITING.md, every number in FACTS.md and rerun where the library moved; one source row open (szc-009) and the planets question (szc-007). |
| design | wip | UX redesign partly migrated; Fig. 1's clipping and the phone calendar listed above. |
| downloads | check | Every drawn figure offers SVG and all 16 downloads work; data files (ΔT, the year, the month) would help. |

## Reading guide for Daniel

1. "What it costs" (mdx 551-563) and Fig. 12: new text in your voice, measured in Chromium. Twice the node numbers the
   old paragraph gave. Is "all of them, a frame's whole sky" the row you want, and are the planets wanted there?
2. The six cut captions (list under Changes): what was dropped is listed so any piece can come back.
3. The opening's "and the planets'" (46-48) and szc-007: the chapter's first mention of the planets.
4. Line 124, "about a second apart in 2035": rests on the ΔT table fetched today, not committed yet.
5. The API tables (szc-006): complete for `earth`, `sun`, `moon` and `eclipse`, silent on `stars` and `planets`,
   though status.json says every function.
