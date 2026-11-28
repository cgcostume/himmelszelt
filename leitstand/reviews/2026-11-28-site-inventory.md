# Site inventory, 2026-11-28

An inventory of sternwarte (`site/`) before publishing all chapters with 1.0.0: facts, counts and gaps, no rewrite.
Repo state: main at 147ad72. During this inventory other work changed the tree (not this review): first an untracked
status page (`site/src/lib/status.ts`, `site/src/pages/status/`), then, at the end, `leitstand/`,
`site/src/lib/leitstand.ts`, `site/src/pages/leitstand/` untracked and `CLAUDE.md` modified.

Method. MDX read and scanned by script (line numbers are MDX lines). Figures counted on the pages the running dev server
renders (`http://localhost:4321/<chapter>/`, base path `/`), from `figure.fig` elements with their
`data-astro-source-file`. Caption length is the caption's text without tooltips, in characters; at the 46rem measure
and the 12px caption size a line holds some 110 characters, so more than about 440 characters is over the 4-line
maximum (an estimate, not measured in a browser). Code examples type-checked with the site's TypeScript 6 against
`packages/*/src` (scratch tsconfig outside the repo): "free" names are the reader's own variables and expected;
only missing imports, missing exports and type errors are listed. Writing checks are regex scans of the MDX prose
outside code blocks; captions live in the components and were scanned separately where said.

Legend for figure tables: kind as detected from the component and its script (WebGPU, Zdog, SVG, canvas2d, img, HTML);
C = `<Controls />` follows the figure in the MDX; downloads: svg (export.ts via `data-export`), png (figure-actions.ts
`savePng` via `data-actions="png"`), own (a figure script's own download), hdr (Radiance, dunstkreis/download.ts);
copy = the shared Copy button (figure-info.ts).

---

## Part A: chapters

### sternzeit (published)

1. Frontmatter: title sternzeit, summary "Astronomy for sky renderers: the Sun and the Moon, accurate, anywhere, any time."
   80 characters (ok), order 3, no `draft`, 18 references. 595 lines, some 4,200 words of prose, 24 min read (rail).
2. Skeleton:
   opening without heading 44-63 ok; hero `<Scene />` 67 ok; quick start 76-91 ok (install 78, two calls 82);
   concept sections 94-501 ok; capstone "A month of Moons" 502 ok; variants "Precise and approximate" 555 ok;
   "What it costs" missing (cost only in the opening, line 55, measured in FACTS.md:64; the skeleton keeps sternzeit's
   content as is); end showcase partial (the capstone's moon calendar, 547, is the last figure); people 577 ok;
   references generated.
   Headings: Counting time the astronomer's way (94), Earth, the platform we observe from (153), Coordinates on the sky
   (179), The Sun (237), The Moon (327), Eclipses (396), A month of Moons (502), Precise and approximate (555), The
   people behind the numbers (577).
3. Figures 11, tables 5 (time, earth, sun, moon, eclipse), all tables followed by Controls. No `<Planned>`.

   | Fig | id | component | kind | caption | Try | C | downloads | copy |
   |---|---|---|---|---|---|---|---|---|
   | 1 | armillary-sphere | sternzeit/Scene.astro | Zdog/SVG | 625 ch, over | y | C | svg | y |
   | 2 | delta-t | sternzeit/DeltaT.astro | SVG | 400 ch | y | - | svg | y |
   | 3 | orbits | sternzeit/Orbits.astro | Zdog/SVG | 853 ch, over | y | C | svg | y |
   | 4 | local-frame | sternzeit/LocalFrame.astro | Zdog/SVG | 484 ch, over | y | C | svg | y |
   | 5 | pipeline-inputs | sternzeit/Inputs.astro | HTML diagram | 269 ch | n | - | - | - |
   | 6 | coordinate-pipeline | sternzeit/Pipeline.astro | HTML diagram | 224 ch | n | - | - | - |
   | 7 | sun-path | sternzeit/DayArc.astro | Zdog/SVG | 622 ch, over | y | C | svg | y |
   | 8 | daylight | sternzeit/Daylight.astro | SVG | 474 ch, over | y | C | svg | y |
   | 9 | moon-view | sternzeit/MoonView.astro | WebGPU/SVG | 616 ch, over | y | C | svg | y |
   | 10 | eclipse-views | sternzeit/Eclipse.astro | SVG | 457 ch, over | y | C | svg | y |
   | 11 | moon-calendar | sternzeit/MoonCalendar.astro | SVG | 479 ch, over | y | C | svg | y |

   Captions: 8 of 11 over the 4-line estimate (sternzeit's captions predate the rule of 2026-11-21).
4. Code examples: 8 (1 sh, 7 ts). All imports exist in `packages/sternzeit/src/index.ts` (and `/approx` for
   `sun as fast`, 567); no type errors beyond free variables. All lines within 80 columns.
5. Writing rules: `###` 0, bold 0, bullets 0, "Note:" 0, em-dash 0, question headings 0, first person 0 ("us" at 63,
   263, 342 is humanity). Hype/hedge words: "simply" 96 ("ten days were simply skipped"), "just" 213, 254, 415, all
   literal. Typed figure numbers 0. ISO dates in prose 0. Units with a plain space: 2 (55 "60 Hz", 354 "384,000 km");
   U+202F used 8 times. Pointers to controls: 72-73 ("set beside the text ... unfold the controls right under the
   figure"), accurate for the rail and the narrow layout.
6. Terms 44, Cite 31 (all in the MDX). Uncited frontmatter ids 0, unknown ids 0, missing glossary names 0.
7. FACTS.md: 85 rows (text, captions, glossary), 0 open, 0 PROVISIONAL.
8. Benchmarks: no "What it costs" section, no bench.json; the opening's "a few microseconds" is FACTS.md:64 (measured
   2026-10-16, node, Ryzen 7 7800X3D).
9. No draft statement.

### helldunkel (draft)

1. Summary "From light to pixels: how bright a scene is shown, and what becomes of the rest." 80 characters (ok),
   order 1, draft, 22 references. 385 lines, some 3,200 words, 16 min read.
2. Skeleton: opening 50-63 partial (draft line 50, Goethe quote 52, two paragraphs; no hero before the first
   heading); hero partial (`<Hdri />` 72 sits under the first heading, 65); quick start partial (code 76 inside the
   first section, no install line anywhere); concept sections 65-344 ok; capstone and end showcase "One sky, end to
   end" 358 (`<Stages />` 368) ok; variants n/a; "What it costs" 345 ok (6 rows); people 372 ok.
   Headings: A photograph of the whole sky (65), Numbers for light, numbers for the eye (88), High dynamic range (97),
   Exposing an image (109), A sky that moves (154), White balance (181), Tone curves (227), Banding and dither (250),
   Bloom (288), The veil (307), Beyond white (326), What it costs (345), One sky, end to end (358), The people behind the
   numbers (372). "The veil" (307) has no figure.
3. Figures 11, tables 0. Inline HDRI pickers `<Environments />` at 74, 138, 248 (not figures).

   | Fig | id | component | kind | caption | Try | C | downloads | copy |
   |---|---|---|---|---|---|---|---|---|
   | 1 | hdri | helldunkel/Hdri.astro | WebGPU | 265 ch | n | - | png | y |
   | 2 | ramps | helldunkel/Ramps.astro | canvas2d | 181 ch | n | - | - | - (no bar) |
   | 3 | range | helldunkel/Range.astro | WebGPU/SVG | 378 ch | n | - | png | y |
   | 4 | sky | dunstkreis/Sky.astro | WebGPU | 154 ch | n | C | own png | y |
   | 5 | curves | helldunkel/ToneGraph.astro | WebGPU/canvas2d/SVG | 239 ch | n | - | svg | y |
   | 6 | tones | helldunkel/ToneCurves.astro | WebGPU | 160 ch | n | - | png | y |
   | 7 | banding | helldunkel/Banding.astro | WebGPU | 322 ch | n | - | png | y |
   | 8 | glow | helldunkel/Bloom.astro | WebGPU | 162 ch | n | - | png | y |
   | 9 | chromaticity | helldunkel/Chromaticity.astro | SVG | 265 ch | n | - | png | y |
   | 10 | costs | Costs.astro | HTML bars | 334 ch | n | - | - | y |
   | 11 | stages | dunstkreis/Stages.astro | WebGPU/SVG | 363 ch | y | C | png | y |

   Planned (204): "One night, three whites": the same moonlit frame balanced on D65, on the Sun and on the Moon through
   the air. Plan: from dunstkreis' sky and nachtgestirn's Moon. Only 1 of 11 figures has a Try.
4. Code examples: 6 (5 ts, 1 wgsl). All imports exist in `packages/helldunkel/src/index.ts`; no type errors. Within 80
   columns. No install line.
5. Writing rules: all structural counts 0. "just" 112 (literal). Units with a plain space: 10 (106 "cd", 335 "6500 K",
   348-352 "ms", "MiB"); U+202F used 0 times in the whole MDX. No control pointers. Draft line 50.
6. Terms 2 (far too few for a chapter introducing EV100, HDR, tone curves, dither, bloom), Cite 35. Uncited ids 0,
   unknown 0.
7. FACTS.md: 24 rows, 3 open: 133 (Bayer 1973 title and venue, second hand), 138 (CIECAM02 degree of adaptation,
   second hand), 147 (the cost figures, PROVISIONAL).
8. "What it costs" 345, data `components/helldunkel/bench.json` (via cost-rows.ts into Costs.astro; written by
   `pnpm -C site bench helldunkel --write`, scripts/bench.mjs and helldunkel/bench.ts). Dated 2026-11-21, last commit
   9f995dc 2026-11-22. Marked PROVISIONAL in FACTS.md:147 only, not on the page.
9. 50: "This chapter is being written. Its order and its figures stand; the text between them is still a first draft."

### rundbild (draft)

1. Summary "Environment maps in any projection, as sky and as light." 56 characters (ok), order 2, draft, 12
   references. 338 lines, some 3,100 words, 16 min read.
2. Skeleton: opening 38-53 ok in shape, but it promises the pre-filtered specular levels (42-43) and the horizon band
   (45-47), both still `<Planned>`; hero `<Sky primary />` 55 (dunstkreis' sky, not an HDRI) ok; quick start missing
   (no install line, first code 199); concept sections: three, 62-318; capstone missing (Planned section "A sky of
   your own" 315); variants n/a; "What it costs" 319 ok (6 rows); end showcase missing; people 332 ok.
   Headings: Lighting a scene (62), Flattening the sky (145), From one to the other (189), What it costs (319), The
   people behind the numbers (332).
3. Figures 10, tables 0.

   | Fig | id | component | kind | caption | Try | C | downloads | copy |
   |---|---|---|---|---|---|---|---|---|
   | 1 | sky | dunstkreis/Sky.astro | WebGPU | 180 ch | n | C | own png | y |
   | 2 | harmonics | rundbild/Harmonics.astro | WebGPU/canvas2d/SVG | 406 ch | y | C | png | y |
   | 3 | environment | rundbild/Environment.astro | WebGPU | 298 ch | n | - | hdr/png | y |
   | 4 | lighting | rundbild/Lighting.astro | WebGPU | 309 ch | n | - | png | y |
   | 5 | ground-geometry | rundbild/GroundGeometry.astro | WebGPU/Zdog/SVG | 407 ch | n | - | svg, png | y |
   | 6 | grounded | rundbild/Grounded.astro | WebGPU | 415 ch | n | - | png | y |
   | 7 | projections | rundbild/Projections.astro | WebGPU | 231 ch | n | - | png | y |
   | 8 | projection-errors | rundbild/Projections.astro | WebGPU | 358 ch | n | - | png | y |
   | 9 | storage | rundbild/Storage.astro | HTML bars | 315 ch | n | - | - | y |
   | 10 | costs | Costs.astro | HTML bars | 321 ch | n | - | - | y |

   Planned: 141 figure "Specular image-based lighting" (plan: the pre-filtered levels are not built yet); 311 section
   "The horizon band" (from the thesis, osgHimmel's band); 315 section "A sky of your own" (dunstkreis' sky,
   sternenheer's stars and nachtgestirn's Moon baked into a cubified hemicube).
4. Code examples: 2 (1 ts at 199, 1 wgsl at 289). Imports exist in `packages/rundbild/src/index.ts`; the only checker
   complaint is `Float16Array` (a lib setting, not the example). Within 80 columns.
5. Writing rules: structural counts 0. Units with a plain space: 13 (182, 184 "bits", 252-253 and 321-324 "MiB"); U+202F
   3 times. "above it" 272 is about mip levels, not controls. Draft line 38 is stale: "Its figures still show only the
   computed sky of dunstkreis", while Figs. 3 to 8 load HDRIs from Poly Haven.
6. Terms 6, Cite 13. Uncited ids 0, unknown 0.
7. FACTS.md: 36 rows, 1 open: 190 (the cost paragraph, PROVISIONAL).
8. "What it costs" 319, data `components/rundbild/bench.json` (HDRI golden_gate_hills), dated 2026-11-21, last commit
   9f995dc 2026-11-22, PROVISIONAL in FACTS.md only.
9. 38 (above), plus three `<Planned>` boxes.

### dunstkreis (draft)

1. Summary "Why the sky is blue and the sunset red, computed on the GPU." 60 characters (ok), order 4, draft, 19
   references. 767 lines, some 7,900 words, 39 min read.
2. Skeleton: opening 51-72 ok; hero `<Sky primary full />` 74 ok; quick start 92-125 ok; concept sections 132-682 ok
   (physics 132-227, technique 228-682); capstone "A sky to take home" 683 (`<Generator />` 700) ok; variants
   "Precise and approximate" 704 partial (Planned "Bruneton and Hillaire" 715); "What it costs" 719 ok (6 rows); end
   showcase missing (the rundbild Lighting figure at 679 sits before the costs); people 741 ok.
   Headings: Why the sky is blue (132), Bent light (192), Through the air, from the ground to orbit (218), Tables instead
   of raymarching (228), What to compute when (270), Four wavelengths (305), From light to pixels (330), Aerial
   perspective (371), Light from beyond the air (493), The restless air (562), The Sun in the picture (621), A sky to
   take home (683), Precise and approximate (704), What it costs (719), The people behind the numbers (741).
   "Through the air, from the ground to orbit" (218) has no figure of its own; "Aerial perspective" (371) has none
   (Planned 488).
3. Figures 17, tables 0.

   | Fig | id | component | kind | caption | Try | C | downloads | copy |
   |---|---|---|---|---|---|---|---|---|
   | 1 | sky | dunstkreis/Sky.astro | WebGPU | 387 ch | y | C | own png | y |
   | 2 | scattering | dunstkreis/Scattering.astro | SVG | 345 ch | n | - | svg | y |
   | 3 | blue-sky | dunstkreis/BlueSky.astro | SVG | 457 ch, over | n | - | svg | y |
   | 4 | sky-parts | dunstkreis/Sky.astro | WebGPU | 284 ch | y | C | own png | y |
   | 5 | refraction | dunstkreis/Refraction.astro | WebGPU/SVG/photo | 364 ch | n | - | png | y |
   | 6 | lookup | dunstkreis/Lookup.astro | Zdog/canvas2d/SVG | 400 ch | n | C | png | y |
   | 7 | tables | dunstkreis/Tables.astro | WebGPU/canvas2d | 422 ch | y | C | hdr/png | y |
   | 8 | clocks | dunstkreis/Clocks.astro | WebGPU/canvas2d/SVG | 361 ch | n | - | svg | y |
   | 9 | wavelengths | dunstkreis/Wavelengths.astro | WebGPU/SVG | 362 ch | n | - | svg | y |
   | 10 | grading | dunstkreis/Grading.astro | WebGPU/SVG | 342 ch | n | - | png | y |
   | 11 | air-table | dunstkreis/AirTable.astro | SVG | 324 ch | n | - | svg | y |
   | 12 | shimmer | nachtgestirn/Shimmer.astro | WebGPU/SVG | 217 ch | n | - | own png | y |
   | 13 | flicker | dunstkreis/Flicker.astro | SVG | 386 ch | n | - | png | y |
   | 14 | glows | dunstkreis/Glows.astro | WebGPU/SVG | 484 ch, over | y | C | svg | y |
   | 15 | lighting | rundbild/Lighting.astro | WebGPU | 203 ch | n | C | png | y |
   | 16 | generator | dunstkreis/Generator.astro | WebGPU | 295 ch | y | C | hdr, f32, wgsl, json | y |
   | 17 | costs | Costs.astro | HTML bars | 343 ch | n | - | - | y |

   Planned: 488 "Ridges in the air" (terrain or ridges with the air on and off, by day, at sunset, under the Moon; plan:
   a small terrain through the aerial perspective pass); 715 "Bruneton and Hillaire" (both skies side by side and their
   difference; only once Bruneton's table is built).
4. Code examples: 7 (1 sh, 5 ts, 1 wgsl). Imports all exist in `packages/dunstkreis/src/index.ts`. Problems: 400-425
   `const { luminance, transmittance } = sky.aerialPerspective;` (MDX 417) fails strict mode: the property is
   `AerialPerspectiveVolume | null`; 465-477 has no imports (continues the block before, uses `sky`, `device`). Within 80
   columns.
5. Writing rules: structural counts 0. Hedge words: "simply" 165 ("a ray that crosses the shadow simply finds"),
   "just" 80, 127, 159, 239 literal. Units with a plain space: 38 (80, 134, 137-138 "nm", 142, 149, 151, 220-226, 279,
   290, 508-510, 566 ...); U+202F 10 times. Control pointer 71-72 "set the moment and the place under it" (on a wide
   screen they are in the rail). Contradiction: 290 "the sky pass ... 0.05 ms for a full HD frame" against 722 "some
   0.17 ms at 1920 by 1080" and FACTS.md:250; 58 "in a quarter of a millisecond" for the sky view against FACTS.md:250
   "a fifth of a millisecond". Draft lines 51-52.
6. Terms 17, Cite 39. Uncited ids 0, unknown 0.
7. FACTS.md: 58 rows, 1 open: 250 (the cost paragraph, PROVISIONAL).
8. "What it costs" 719, data `components/dunstkreis/bench.json` (rounds 9, frames 1000), dated 2026-11-21, commit
   9f995dc 2026-11-22, PROVISIONAL in FACTS.md only.
9. 51-52: "This chapter is being written. The sky below is live, and it grows with the chapter; the dashed boxes are the
   figures still to come."

### nachtgestirn (draft)

1. Summary "The Moon as it looks tonight: its phase, its face, earthshine and Earth's shadow, on the GPU." 93 characters,
   over 90. Order 5, draft, 27 references. 627 lines, some 5,400 words, 29 min read.
2. Skeleton: opening 60-90 ok; hero `<Globe />` 82 ok; quick start 93-130 ok; concept sections 134-479 ok; capstone
   "The Moon tonight" 480 (`<Moon />` 486) ok; variants and costs merged as "Cheap and full" 550 partial (no "What it
   costs" heading; Budget 5 rows plus the Configurator; an open decision of 2026-11-22); end showcase "The Eastern Sea"
   581 (`<Orientale />` 602) ok; people 604 ok.
   Headings: One face, almost (134), Sunlight on dust (186), Maps and relief (247), Shadows along the terminator (294),
   Earthshine (326), Earth's shadow (359), Through the air (434), The Moon tonight (480), Cheap and full (550), The
   Eastern Sea (581), The people behind the numbers (604).
3. Figures 18, tables 0, no `<Planned>`.

   | Fig | id | component | kind | caption | Try | C | downloads | copy |
   |---|---|---|---|---|---|---|---|---|
   | 1 | globe | nachtgestirn/Globe.astro | WebGPU/SVG | 196 ch | n | C | own png | y |
   | 2 | photo | nachtgestirn/Photo.astro | WebGPU/SVG/photo | 311 ch | n | - | own png | y |
   | 3 | lobes | nachtgestirn/Lobes.astro | SVG | 283 ch | n | - | svg | y |
   | 4 | phases | nachtgestirn/Phases.astro | SVG | 318 ch | y | - | svg | y |
   | 5 | laws | nachtgestirn/Laws.astro | WebGPU | 349 ch | y | - | own png | y |
   | 6 | maps | nachtgestirn/Maps.astro | img | 309 ch | n | - | own png | y |
   | 7 | color | nachtgestirn/Color.astro | WebGPU | 211 ch | n | - | png | y |
   | 8 | surface | nachtgestirn/Surface.astro | WebGPU/SVG | 272 ch | n | - | svg, own png | y |
   | 9 | soft-shadows | nachtgestirn/SoftShadows.astro | WebGPU/SVG | 307 ch | y | - | own png | y |
   | 10 | earthshine-crescent | nachtgestirn/Earthshine.astro | WebGPU | 246 ch | n | - | own png | y |
   | 11 | eclipse-row | nachtgestirn/Shadow.astro | WebGPU/SVG | 349 ch | n | - | png | y |
   | 12 | umbra-light | nachtgestirn/UmbraLight.astro | SVG | 336 ch | n | - | png | y |
   | 13 | photo-eclipse | nachtgestirn/EclipsePhotos.astro | WebGPU/SVG/photo | 341 ch | n | - | own png | y |
   | 14 | rising | nachtgestirn/Rising.astro | WebGPU/SVG | 234 ch | n | - | png | y |
   | 15 | moon | nachtgestirn/Moon.astro | WebGPU | 240 ch | y | C | own png | y |
   | 16 | budget | nachtgestirn/Budget.astro | HTML bars | 336 ch | n | - | - | y |
   | 17 | configurator | nachtgestirn/Configurator.astro | WebGPU | 238 ch | n | - | own png | y |
   | 18 | orientale | nachtgestirn/Orientale.astro | WebGPU/SVG | 229 ch | n | - | png | y |

   Captions all within the estimate. Most figures follow the moment alone and carry a lunation slider (no Controls by
   WRITING.md's exception).
4. Code examples: 8 (1 sh, 7 ts). Imports exist in nachtgestirn, sternzeit and dunstkreis indexes. Problem: 410-423
   calls `moon.distance(jde)` (MDX 420) without importing `moon` (imports only `eclipse` from sternzeit). Within 80
   columns.
5. Writing rules: structural counts 0. "just" 220, 392 literal. Units with a plain space: 2 (572 "1080 px", 573
   "600 mm"); U+202F 20 times. Control pointer 85-87 ("the moment beside the text ... unfold it right under this
   figure"), accurate. Summary over 90 characters. Stale comment `Configurator.astro:10` "Figure 18's measures" (the
   budget is Fig. 16). Draft line 60.
6. Terms 29, Cite 43 in MDX, 47 on the page. Uncited ids 0, unknown 0.
7. FACTS.md: 80 rows, 1 open: 354 ("Cheap and full" claims, PROVISIONAL).
8. Costs in "Cheap and full" 550: `components/nachtgestirn/bench.json` (frameTimes, loads), via budget-rows.ts into
   Budget.astro (its own design, not Costs.astro). Dated 2026-11-21, commit 9f995dc 2026-11-22, PROVISIONAL in
   FACTS.md only.
9. 60: "This chapter is being written. The figures are live, the text still settles."

### sternenheer (draft)

1. Summary "The nine thousand stars you can see without a telescope, and the Milky Way behind them, on the GPU." 99
   characters, over 90. Order 6, draft, 20 references. 892 lines, some 9,900 words, 48 min read (the longest).
2. Skeleton: opening 48-90 ok; hero `<Stars />` 77 ok; quick start 96-133 ok; concept sections 136-624 ok; capstone "A
   frame, pass by pass" 625 (`<Passes />` 714) ok; "What it costs" 723 ok (6 rows); extra section "The data and its
   scripts" 745 (not in the skeleton: 2 code blocks, the Sizes table 857); variants "Precise and approximate" 859 after
   the costs (order swapped); end showcase missing; people 869 ok.
   Headings: Nine thousand stars (136), The colors of the stars (189), Points of light (244), The eye at night (324), The
   sky turning (379), Through the air (407), Lines between the stars (448), The Milky Way (479), Twelve stops in eight
   bits (576), A frame, pass by pass (625), What it costs (723), The data and its scripts (745), Precise and approximate
   (859), The people behind the numbers (869). No figure in "Nine thousand stars", "The sky turning", "Through the
   air", "Lines between the stars".
3. Figures 11, tables 1 (sizes).

   | Fig | id | component | kind | caption | Try | C | downloads | copy |
   |---|---|---|---|---|---|---|---|---|
   | 1 | stars | sternenheer/Stars.astro | WebGPU | 315 ch | y | C | own png | y |
   | 2 | colorindex | sternenheer/ColorIndex.astro | SVG | 323 ch | n | - | svg | y |
   | 3 | star-colors | sternenheer/ColorHistogram.astro | SVG | 262 ch | n | - | svg | y |
   | 4 | onestar | sternenheer/OneStar.astro | WebGPU | 316 ch | y | C | - | y |
   | 5 | loupe | sternenheer/Loupe.astro | WebGPU/SVG | 336 ch | n | - | png | y |
   | 6 | night-blue | sternenheer/NightBlue.astro | SVG | 355 ch | n | - | - | - (no bar) |
   | 7 | starred | sternenheer/Starred.astro | WebGPU/SVG | 356 ch | n | - | png | y |
   | 8 | photos | sternenheer/Photos.astro | WebGPU/SVG/photo | 279 ch | n | - | own png | y |
   | 9 | store-dark | sternenheer/StoreDark.astro | WebGPU/SVG | 286 ch | n | - | png | y |
   | 10 | passes | sternenheer/Passes.astro | SVG | 280 ch | n | C | png | y |
   | 11 | costs | Costs.astro | HTML bars | 257 ch | n | - | - | y |

   Planned (536): "Where the starlight comes from": the stars' light by magnitude as bars, the catalog, Hipparcos and the
   map's stars, counting stars against adding light. Plan: CPU, magnitudes binned into a small JSON and milkyway.json's
   numbers.
4. Code examples: 13 (2 sh/txt at 96, 152; 1 sh at 812; 10 ts). Imports exist in sternenheer, sternzeit, dunstkreis,
   helldunkel indexes. Problems: 357-366 calls `createStarsPass` (MDX 363) without importing it (imports only
   `darkAdaptedEye`); 687-698 has no imports (`createStarsPass`, `sky`, `moon`); 287-293 a fragment (`pass.update`).
   Within 80 columns.
5. Writing rules: structural counts 0 (823 "# Where ..." is a shell comment inside a code block). "easy" 332, 718
   ("easy to mix up", "easy to count"), "just" 533, 656 literal. Units with a plain space: 13 (168, 226, 428, 593,
   596, 727 ...); U+202F 34 times. Control pointers: 74 "set the moment and the place under it", 87-88 "set beside the
   text or, on a narrow screen, in the controls under it" (the second is accurate). Summary over 90. Draft line 48.
6. Terms 18, Cite 42 in MDX, 46 on the page. Uncited ids 0, unknown 0.
7. FACTS.md: 120 rows, 1 open: 477 (the cost figure claims, PROVISIONAL).
8. "What it costs" 723, data `components/sternenheer/bench.json` (rounds 21, frames 128, warmup 16, as the handoff
   asked), via cost-rows.ts and budget-bench.ts. Dated 2026-11-21, commit 9f995dc 2026-11-22, PROVISIONAL in FACTS.md
   only.
9. 48: "This chapter is being written. The sky below is live, and it grows with the chapter."

### gewoelk (draft, outside the approved skeleton)

1. Summary "Clouds you can fly through, built and lit on the GPU after Nubis3, over dunstkreis' sky." 88 characters (at
   the limit). Order 7, draft, 17 references. 406 lines, some 4,000 words, 20 min read.
2. Skeleton: opening 41-66 ok; hero `<Clouds />` 67 ok; quick start missing (no install line, no code in the opening;
   the only code is at 336); concept sections 77-355 ok (three of them only Planned boxes for figures); capstone partial
   ("A kind of cloud for each place" 210, six designers); variants missing; "What it costs" missing (costs only as
   text in "Marching by the distance field" 186-191 and live on the figure's line; no bench.json); end showcase
   missing; "Research figures" 356 (dev-only figures, but its heading and prose 356-385 are not gated by
   `import.meta.env.DEV` and would publish without their figures); people 388 ok.
   Headings: Two skies, three models (77), From a map to a volume (93), Billows and wisps (118), Light in a cloud (137),
   Marching by the distance field (178), A kind of cloud for each place (210), Rainbows (273), Research figures (356),
   The people behind the numbers (388).
3. Figures 14 under `pnpm dev`, 10 in a build (11 to 14 are DEV-only), tables 0.

   | Fig | id | component | kind | caption | Try | C | downloads | copy |
   |---|---|---|---|---|---|---|---|---|
   | 1 | clouds | gewoelk/Clouds.astro | WebGPU | 396 ch | y | C | own png | y |
   | 2 | design-voxel | gewoelk/Designer.astro | Zdog/SVG | 649 ch, over | n | C | - | - (no bar) |
   | 3 | design-low | gewoelk/Designer.astro | Zdog/SVG | 538 ch, over | n | C | - | - (no bar) |
   | 4 | design-towers | gewoelk/Designer.astro | Zdog/SVG | 417 ch | n | C | - | - (no bar) |
   | 5 | design-front | gewoelk/Designer.astro | Zdog/SVG | 532 ch, over | n | C | - | - (no bar) |
   | 6 | design-middle | gewoelk/Designer.astro | Zdog/SVG | 273 ch | n | C | - | - (no bar) |
   | 7 | design-high | gewoelk/Designer.astro | Zdog/SVG | 542 ch, over | n | C | - | - (no bar) |
   | 8 | raindrop | gewoelk/rainbow/Drop.astro | SVG | 424 ch | n | - | svg | y |
   | 9 | rain-phase | gewoelk/rainbow/Phase.astro | canvas2d/SVG | 347 ch | n | - | svg | y |
   | 10 | bow-place | gewoelk/rainbow/BowPlace.astro | SVG | 720 ch, over | n | - | png | y |
   | 11 | clouds-change | gewoelk/Clouds.astro (lab) | WebGPU | 206 ch | n | - | own png | y |
   | 12 | formation-lab | gewoelk/lab/Formation.astro | WebGPU | 231 ch | n | - | png | y |
   | 13 | cirrus-lab | gewoelk/lab/Cirrus.astro | WebGPU | 198 ch | n | - | png | y |
   | 14 | weather-lab | gewoelk/lab/Weather.astro | WebGPU | 432 ch | n | - | png | y |

   Planned: 113 "The map, the voxels and the distance field" (cloud map beside a section through the voxel grid, an
   offset slider); 132 "Billows, wisps and the erosion" (detail texture channels as slices, one cloud with each noise);
   173 "Direct, multiple and ambient" (one cloud lit by each term, the light grid as a slice at three Sun altitudes).
4. Code examples: 1 (ts, 336). Imports exist in `packages/gewoelk/src/index.ts`, no type errors. Within 80 columns.
5. Writing rules: structural counts 0. "just" 295, 299 literal. Units with a plain space: 15 (71, 80, 103-108, 120, 129,
   159, 184, 186 ...); U+202F 9 times. Control pointers: 62 "set the moment and the place under it" (rail on wide
   screens); 189, 360 "on the line under it" (the figure's own line, fine). Draft lines 41-42.
6. Terms 31, Cite 33. Uncited ids 0, unknown 0.
7. FACTS.md: 27 rows, 0 open, 0 PROVISIONAL.
8. No "What it costs" section, no bench.ts or bench.json; `cloudQuality` and the Quality dials measure live.
9. 41-42 (same draft line as dunstkreis), the Research figures section, three Planned boxes.

---

## Part B: site-wide

### 1. Pages

`src/pages`: `index.astro` (landing), `[chapter]/index.astro` (every chapter), `moep.astro`, and an untracked page
added during this inventory by other work (`status/`, by the end `leitstand/`). Landing: name and etymology, lead, about text, the chapter list
in `order`; a chapter that is `planned` or withheld (draft in a build) gets the tag "// planned" and still links to
its placeholder page ("This chapter is still being written." plus `<About />`, no rail). No `planned: true` chapter
exists any more. Landing text is stale in places: "Clouds follow later" (gewoelk exists), first person throughout
(fine outside chapters, but a style break). moep: an unlinked page (no link anywhere in `src`) holding `<Hero />`,
"everything the libraries draw at once" (dunstkreis' sky, sternenheer's stars, nachtgestirn's Moon, gewoelk's clouds,
sheet, contrails, bows): the start of the final showpiece, not on the landing yet. It is built and published with the
site.

### 2. API reference

Missing entirely. No TypeDoc dependency in any package.json or in `node_modules/.pnpm`, no config, no script, no page,
no `/api` link; WRITING.md:23 still defers details to "the API reference". The packages have READMEs (1,347 lines
together) and JSDoc in source, nothing generated.

### 3. UX redesign (rail, ledger rows, sliders, combos, strips, folding groups, labels, no shadows)

Built and global: rail (`components/rail/`, from 80rem, contents, dithered progress, "N min read", folding groups),
shared settings store (`settings.ts`, 10 settings), `FIG. N` label (global.css:1212-1215), `TRY` label (Try.astro),
toolbar order (figure-actions.ts `order`), hairline sliders for every `input[type=range]` (global CSS plus range.ts,
loaded by Base.astro:145 when a page has one), radius tokens (every `border-radius` in `src` is 0, 50%, inherit or a
`--radius-*` token), duplicate tone curve and HDR choices hidden beside the rail (rail.css:68).

Not migrated or inconsistent:
- Shadows: no CSS `box-shadow`/`text-shadow` left except the Sun's glow (global.css:107-108, 337, figure.css:572), a
  deliberate keep. Canvas text shadow on PNG stamps in five places: figure-actions.ts:212-213, dunstkreis/sky.ts:419,
  sternenheer/stars.ts:277, nachtgestirn/moon.ts:256, gewoelk/clouds.ts:722. SVG label halos by `paint-order: stroke`
  in 10 places (figure.css:1050, helldunkel.css:65, photos.css:38, grading.css:51, wavelengths.css:10, flicker.css:38,
  clocks.css:81, stages.css:49, rainbow.css:11, globe-labels.ts:391). Whether halos count as "shadows" is a decision.
- Rail settings unfinished (step 4): the quality group (`quality`, `detail`) is in no chapter's `NEEDS`
  (Rail.astro:30-38), so it never shows; `catalog` is in none either (sternenheer keeps stars `LOCAL`). Only dunstkreis,
  nachtgestirn and sternenheer figure scripts import `settings.ts` (atmosphere.ts, sky.ts, skyframe.ts, generator.ts,
  moon.ts, configurator.ts, stars.ts, stargroups.ts); gewoelk has its own Quality.astro dials. Rail.astro:8-13 still
  documents "muted rather than taken away", replaced by "shown only where needed" on 2026-11-23.
- Folding option groups (OptionGroup.astro) used in Sky, Lens, Moon, Stars, Clouds, Designer, the three labs, Lighting,
  Projections, Range, Quality, Hero. Not in the EnvironmentFrame figures (helldunkel Hdri, Bloom, ToneCurves; rundbild
  Grounded, GroundGeometry) nor the dunstkreis table figures, which keep older `lut-controls` rows (dunstkreis 7,
  rundbild 2, sternenheer 1) and `fig-controls` rows (helldunkel 6, rundbild 4, dunstkreis 3, gewoelk 2,
  sternenheer 1).
- Sliders: raw `<input type="range">` outside Slider.astro, per directory: sternzeit 8, helldunkel 2, rundbild 3,
  dunstkreis 16, nachtgestirn 9, sternenheer 16, gewoelk 6, rail 4 (Slider.astro itself used 12 times). All get the
  hairline look from CSS; the labels, marks and value layout differ from Slider.astro's.
- Shared figure bar: missing on helldunkel Fig. 2 (ramps), sternenheer Fig. 6 (night-blue), gewoelk Figs. 2 to 7 (all
  six designers); sternzeit Figs. 5 and 6 are static diagrams (fine). Own download code beside figure-actions'
  `savePng`, four near copies: dunstkreis/sky.ts:419-427, sternenheer/stars.ts:277-285, nachtgestirn/moon.ts:256-264,
  gewoelk/clouds.ts:722-730; more own savers through dunstkreis/download.ts in nachtgestirn (globe.ts, maps.ts,
  photo.ts, snapshot.ts) and sternenheer/photos.ts.
- Hard-coded colors in CSS (not tokens, colormap stops excluded): dunstkreis/glows.css:23-42 (7 series strokes),
  sternzeit/sternzeit.css (10), sternzeit/Controls.astro (4), helldunkel/helldunkel.css (6), dunstkreis/starve.css (5),
  sternenheer/photos.css (4), passes.css and onestar.css (1 each). In scripts: nachtgestirn 15 color strings, dunstkreis
  7. rundbild/projections.css:70-90 (22) are error colormaps, legitimate.
- Text pointing at moved controls ("set the moment and the place under it", which on a wide screen are in the rail):
  dunstkreis.mdx:71-72, sternenheer.mdx:74, gewoelk.mdx:62. Accurate as written: sternzeit.mdx:72-73,
  nachtgestirn.mdx:85-87, sternenheer.mdx:87-88.

### 4. Downloads

Shared helpers: export.ts (`downloadSvg`, standalone SVG of a `data-export` panel), figure-actions.ts (`savePng` for
`data-actions="png"`, plus Copy as JSON via figure-info.ts, the costs figures copy their measured rows), and
dunstkreis/download.ts (`save`, `savePng`, `saveHdr` Radiance). Formats in use: SVG (sternzeit 9 figures, dunstkreis 5,
nachtgestirn 2, sternenheer 2, gewoelk 2, helldunkel 1, rundbild 1), PNG (every chapter but sternzeit), HDR
(dunstkreis Tables and Generator, rundbild Environment), raw `.f32`, `.wgsl` irradiance, `.json` coefficients and
settings (dunstkreis Generator). Every chapter has at least one download; figures with none: helldunkel ramps and
costs, rundbild storage and costs, dunstkreis costs, nachtgestirn budget, sternenheer onestar, night-blue and costs,
gewoelk's six designers.

### 5. Logos and credits

Header (Base.astro:50-86): text brand "himmelszelt / sternwarte", the GitHub mark as an inline SVG (Base.astro:59-60),
theme icon. Footer (Base.astro:121-136): osgHimmel link, "Designed and directed by Daniel Limberger, implemented with
Claude Code" (a link to claude.com), license links, Cyanometer. No logo or wordmark file of the project's own. About.astro
is text only. Figure credits sit in captions (22 `credit` occurrences in chapter components) and in glossary-images.json
(the astrolabe, The Met).
LICENSE.md against the assets: everything in `site/public` is listed (public/moon's 8K files are gitignored and covered
by "public/moon/"). Not listed: Poly Haven's HDRIs (CC0, loaded live by helldunkel and rundbild figures and the rail;
LICENSE.md names only Wikimedia Commons for photographs loaded at runtime); the source originals
`src/data/corona-2023-04-20-exmouth-phil-hart.png` and `src/data/sunrise-2015-07-30-iss044e025484-scott-kelly.jpg`
(only their webp copies in public are listed); the nachtgestirn photo gallery's Wikimedia files
(photo-options.ts:49-179) fall under the general Commons sentence.

### 6. Light theme, phone width, no WebGPU

Light theme: `data-theme` set before paint by the cyanometer step (Base.astro:38-40); sky figures sit in `.as-seen` and
stay dark (global.css:78, 138, 157). Theme-aware chapter files are few: sternzeit 2, dunstkreis 3, nachtgestirn 1,
gewoelk 1, none in helldunkel, rundbild, sternenheer. PLAN.md:22-27 lists known gaps (texel outlines dark on dark
tables, Fig. 7's key in the accent, low-contrast info line, and whether light/dark accents should be possible).
Phone: global breakpoints at 40rem and 48rem, rail from 80rem with a 2px read line below it; chapter CSS has
`max-width` queries: sternzeit 5, helldunkel 1, rundbild 2, dunstkreis 8, nachtgestirn 4, sternenheer 7, gewoelk 1.
PLAN.md:93 (Lookup's empty space on a phone), 109 (sternzeit Fig. 1 Moon at phone width) are open.
No WebGPU: webgpu.ts gives one page notice with a browser-specific fix and `gpuMissing`/`GPU_MISSING` placeholders;
used by 29 figure scripts. Some 31 GPU scripts reach the device through atmosphere.ts and set no placeholder of their
own (dunstkreis clocks, glows, lookup, wavelengths, preview; nachtgestirn color, earthshine, eclipsephotos, globe,
orientale, photo, rising, shadow, softshadows, surface, umbralight, configurator; environment/hdri.ts; gewoelk textures,
voxel, weather, bowplace; hero; sternenheer renderer). The 2026-11-22 handoff notes three canvases stay empty without
WebGPU; a browser check is needed.

### 7. Site tests (`site/tests`, Playwright, 202 lines)

site.spec.ts: the landing and every chapter load with status 200 and no console or page errors. webgpu.spec.ts: WebGPU
runs on a real GPU, not SwiftShader. dunstkreis.spec.ts, rundbild.spec.ts: the chapter's figures render without WebGPU
errors; rundbild also renders the lighting figure per background. nachtgestirn.spec.ts: the Moon figure renders and
reports the Moon, the meter exposes a full Moon and a day Moon, the maps follow the disc's size, sternzeit's textured
Moon view. sternenheer.spec.ts: the stars figure counts stars above the horizon, the meter exposes night and day. Not
covered: helldunkel, gewoelk, sternzeit figures, light theme, phone width, the no-WebGPU path, the built (non-dev) site.

### 8. Older to-do notes (PLAN.md, himmelszelt.todo.md)

Done judging by the code: the cyanometer accent picker (Cyanometer.astro, Base.astro:38); thin spaces in the step
buttons (Controls.astro); "(Figure 1)" capitalized (Fig.astro); `strong` at 700 (global.css:220-222); the dimmed scope
in h1 (global.css:558); the sternzeit tables' precise/approx toggle (tables.ts:211); "Unfamiliar term?" as a glossary
entry (glossary.json:159); tone curve as a button group (dunstkreis Sky.astro `TONE`); HDRI export from the generator
(generator.ts:217); constellations (sternenheer "Lines between the stars", `loadConstellations`); rainbows and
contrails in gewoelk; weather as input in gewoelk (weather.ts).
Still open: both PLAN.md bugs (8-14, not verified); wide gamut and P3 (18-21); the light theme by eye (22-27); dunstkreis
tree-shaking (spectral.ts:113 `push`, wgsl/index.ts:92-98 `join`); WGSL shipped with comments (rolldown.config.ts:24
has only `wgsl()` and `dts()`); "30 steps" in the text (dunstkreis.mdx:234); `rayAt` twice (tables.ts:266,
lookup.ts:396); `traceView` still builds `path` (lutmap.ts:142); Tafeln, halos, birds, aurora not built.
Obsolete: PLAN.md:31-38 (the dunstkreis Planned sections it names are no longer in the MDX).

---

## Part C: summary

| Chapter | skeleton | figures built/planned | captions | code valid | writing rules | terms, cites | facts open | benchmarks | end showcase | people | UX migrated | downloads |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sternzeit | gaps (no costs, by decision) | ok 11/0 | gaps 8 over | ok 7/7 | ok (2 units) | ok 44, 31 | ok 0 | n/a (CPU) | gaps (capstone only) | ok | gaps (8 raw sliders, 14 colors) | ok svg |
| helldunkel | gaps (hero, quick start) | ok 11/1 | ok | ok 5/5 | gaps (10 units, draft line) | gaps 2 Terms, 35 | gaps 3 | gaps provisional | ok | ok | gaps (1 no bar, old rows) | ok png |
| rundbild | gaps (quick start, capstone, showcase) | gaps 10/3 | ok | ok 1/1 | gaps (13 units, promises, stale draft line) | gaps 6 Terms, 13 | gaps 1 | gaps provisional | missing | ok | gaps (old rows) | ok png, hdr |
| dunstkreis | gaps (showcase, variant) | ok 17/2 | gaps 2 over | gaps 2 of 5 | gaps (38 units, 0.05 vs 0.17 ms, pointer) | ok 17, 39 | gaps 1 | gaps provisional | missing | ok | gaps (16 raw sliders, lut rows, colors) | ok all formats |
| nachtgestirn | gaps (Cheap and full merged) | ok 18/0 | ok | gaps 1 of 7 | gaps (summary 93) | ok 29, 47 | gaps 1 | gaps provisional | ok | ok | gaps (own savers) | ok png, svg |
| sternenheer | gaps (order, extra section, showcase) | ok 11/1 | ok | gaps 2 of 10 | gaps (summary 99, 13 units, pointer) | ok 18, 46 | gaps 1 | gaps provisional | missing | ok | gaps (1 no bar, 16 raw sliders) | ok png, svg |
| gewoelk | missing (quick start, costs, variants, showcase) | gaps 10 (+4 dev)/3 | gaps 5 over | ok 1/1 | gaps (15 units, ungated section, pointer) | ok 31, 33 | ok 0 | missing | missing | ok | gaps (6 figures no bar) | gaps (designers none) |

Site-wide: API reference missing; UX migration partial (settings step 4, option groups, own download copies); tests
cover four of seven chapters.

Gaps per chapter, most work first:

- gewoelk: quick start; "What it costs" with a bench.ts and bench.json; an end showcase; three planned figures
  (113, 132, 173); gate or move "Research figures" (356-385) out of the published text; figure bar on the six
  designers; five captions over 4 lines; units; draft line 41; summary at 88 characters.
- rundbild: build or drop specular IBL (141), horizon band (311) and "A sky of your own" (315), which the opening
  promises (42-47); a capstone and an end showcase; a quick start with install line; stale draft line 38; Terms (6);
  units (13); costs provisional.
- dunstkreis: end showcase; "Ridges in the air" (488) and "Bruneton and Hillaire" (715); fix the 0.05 against
  0.17 ms contradiction (290, 722) and the sky view's quarter against fifth (58); code 417 nullable, 465 no imports;
  38 units; pointer 72; costs provisional; two captions over.
- sternenheer: end showcase; reorder variants before costs and place "The data and its scripts"; planned starlight
  figure (536); code 363 and 687 imports; summary 99 to under 90; pointer 74; 13 units; figure bar on night-blue;
  costs provisional.
- helldunkel: hero into the opening and a quick start with install line; Terms (2 in the whole chapter); planned
  "One night, three whites" (204); three open facts; 10 units; figure bar on ramps; draft line 50.
- nachtgestirn: decide "Cheap and full" against "What it costs"; code 420 imports `moon`; summary 93 to under 90;
  costs provisional; stale comment Configurator.astro:10; draft line 60.
- sternzeit: decide whether it gets "What it costs" and an end showcase; eight captions over the 4-line rule (content
  frozen by decision); units at 55, 354.
- Site: generate the API reference (TypeDoc to Markdown, nothing exists); rerun the five benches on an idle GPU and
  clear the PROVISIONAL rows; finish the settings store (quality, detail, catalog in `NEEDS`) and Rail.astro's comment;
  move EnvironmentFrame and table figures to OptionGroup; merge the four PNG saver copies into figure-actions;
  hard-coded colors to tokens; Poly Haven in LICENSE.md; landing text ("Clouds follow later") and the place of moep's
  Hero; check the no-WebGPU path and the light theme in a browser; tests for helldunkel, gewoelk, sternzeit and the
  built site.
