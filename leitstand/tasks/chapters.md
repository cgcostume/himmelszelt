# Chapter tasks

Sources: reviews/2026-11-28-site-inventory.md (site A.<chapter>.N), PLAN.md, himmelszelt.todo.md (todo), sessions.

## helldunkel

### Figures

- [ ] **hdc-001** [P1] Build the planned figure "One night, three whites" (`helldunkel.mdx:204`)
      The same moonlit frame balanced on D65, on the Sun and on the Moon through the air, from dunstkreis' sky and
      nachtgestirn's Moon. Source: site A.helldunkel.3.
- [ ] **hdc-002** [P2] Give the section "The veil" of the helldunkel chapter a figure of its own, now that the bloom figure is gone
      The only section without a figure. Source: site A.helldunkel.2.
- [ ] **hdc-003** [P2] Add Try lines to the figures that invite play; only Fig. 11 (stages) has one of 11
      Source: site A.helldunkel.3.
- [ ] **hdc-004** [P2] Add gamut mapping after the tone curve (chroma reduced in OKLCH at constant lightness and hue) and show it in "Beyond white"
      Today a color outside the display's gamut clips per channel and shifts its hue. Library work in helldunkel first;
      only if measurement (dkc-020) shows it matters. Never compute the sky in OKLCH. Source: PLAN (dunstkreis: color).

### Benchmarks

- [ ] **hdc-005** [P1] Rerun `pnpm -C site bench helldunkel --write` on an idle GPU, then recheck "What it costs" and FACTS.md:147 (PROVISIONAL)
      Needs Daniel to free the GPU. bench.json dated 2026-11-21. Source: sessions, site A.helldunkel.8.

### Text

- [ ] **hdc-006** [P1] Move the hero `<Hdri />` (`helldunkel.mdx:72`) into the opening, before the first heading
      Source: site A.helldunkel.2.
- [ ] **hdc-007** [P1] Add a quick start with an install line after the hero; the code at 76 sits inside the first section
      Source: sessions, site A.helldunkel.2.
- [ ] **hdc-008** [P1] Add `<Term>` tooltips for EV100, HDR, tone curve, dither, veil and the rest: the chapter has 2
      Source: site A.helldunkel.6.
- [ ] **hdc-009** [P1] Settle the open FACTS.md rows 133 (Bayer 1973 title and venue) and 138 (CIECAM02 degree of adaptation), both second hand
      Source: site A.helldunkel.7.
- [ ] **hdc-010** [P1] Remove the draft line (`helldunkel.mdx:50`) and `draft: true` once Daniel signs the chapter off
      Source: site A.helldunkel.9.
- [ ] **hdc-011** [P2] Put U+202F before units in the 10 places with a plain space (106 "cd", 335 "6500 K", 348-352 "ms", "MiB")
      The MDX uses U+202F nowhere. Source: site A.helldunkel.5.

### Design

- [ ] **hdc-012** [P2] Give Fig. 2 (ramps, `helldunkel/Ramps.astro`) the shared figure bar with a PNG download
      It has no bar and no download. Source: site A.helldunkel.3, site B.3, B.4.

## rundbild

### Figures

- [ ] **rbc-001** [P0] Build the specular image-based lighting figure (`rundbild.mdx:141`), or cut the promise in the opening (42-43)
      The pre-filtered specular levels are not built in the library yet. Source: site A.rundbild.2, A.rundbild.3.
- [ ] **rbc-002** [P0] Decided 2026-11-29, the band is dropped: cut its section and its promise from the chapter. Was: Build the section "The horizon band" (`rundbild.mdx:311`) after osgHimmel's band, or cut the promise (45-47)
      Source: site A.rundbild.2, A.rundbild.3.
- [ ] **rbc-003** [P1] Build the capstone "A sky of your own" (`rundbild.mdx:315`): dunstkreis' sky, the stars and the Moon baked into a hemicube
      Source: site A.rundbild.2, A.rundbild.3.
- [ ] **rbc-004** [P1] Add an end showcase figure after "What it costs"
      Source: sessions, site A.rundbild.2, site C.
- [ ] **rbc-005** [P1] Show rundbild on HDRIs only: replace the hero `<Sky primary />` (dunstkreis' sky, 55) with an HDRI figure
      Source: sessions, site A.rundbild.2.

### Benchmarks

- [ ] **rbc-006** [P1] Rerun `pnpm -C site bench rundbild --write` on an idle GPU, then recheck "What it costs" and FACTS.md:190 (PROVISIONAL)
      Needs Daniel to free the GPU. Source: sessions, site A.rundbild.8.

### Text

- [ ] **rbc-007** [P1] Add a quick start with an install line after the hero; the first code is at 199
      Source: sessions, site A.rundbild.2.
- [ ] **rbc-008** [P1] Fix the stale draft line 38 ("figures still show only the computed sky"; Figs. 3 to 8 load HDRIs), then remove it at sign-off
      Source: site A.rundbild.5, A.rundbild.9.
- [ ] **rbc-009** [P1] Add `<Term>` tooltips where the chapter introduces terms: it has 6
      Source: site A.rundbild.6.
- [ ] **rbc-010** [P2] Put U+202F before units in the 13 places with a plain space (182, 184 "bits", 252-253 and 321-324 "MiB")
      Source: site A.rundbild.5.
- [x] **rbc-011** [P1] Diffuse light two ways: a passage on when to pick the nine coefficients and when the irradiance cube map (with rb-044)
      Daniel, 2026-11-29 (Q-33).
- [ ] **rbc-012** [P1] rb Fig. 2, the spherical harmonics: decide what it should show and find a simpler way to show it; the 3D displays of the coefficients are slow
      Daniel, 2026-11-29: "I do not like the spherical harmonics figure at all." A proposal first, then the build.
      Proposal 2026-11-29: three mocks on Q-71; recommended, a white ball lit by one, two and three bands beside the whole sky.
- [ ] **rbc-013** [P2] The coefficients' refresh is 0.05 ms in the README and 0.03 ms in the chapter's cost table: two measurements, one number

## sternzeit

### Figures

- [x] **szc-001** [P2] Dropped 2026-11-28 (Q-14), no end showcase for sternzeit: Add an end showcase figure, or call the moon calendar (547) the showcase
      The capstone's calendar is the last figure today. See decision 1. Source: sessions, site A.sternzeit.2.
- [x] **szc-005** [P1] A "What it costs" section for sternzeit: a simple benchmark that shows the computations are very fast
      Decided 2026-11-28 (Q-14). By body, a handful of rows: the Sun, the Moon, the stars' matrix for a catalog,
      sidereal time, each precise against approximate, in nanoseconds a call on a named machine, and what a whole
      frame's astronomy costs. Not dozens of rows. The bench by `scripts/bench.mjs`, a `bench.ts` and `bench.json`
      as the other chapters have, on the CPU.
      Done 2026-12-05: `sternzeit/bench.ts`, `cost-rows.ts`, `Costs.astro`, `bench.json` (`pnpm -C site bench sternzeit
      --write --frames 20000`, Chromium 153 on the Ryzen 7 7800X3D), twelve rows in µs, the section after "Precise and
      approximate". See reviews/2026-12-05-sternzeit-chapter.md.
- [ ] **szc-006** [P2] The API tables omit `stars` (9 functions), `planets` (7 × 19) and the top-level conversions and time helpers
      The tables list `earth`, `sun`, `moon` and `eclipse` whole (checked against `tests/surface.ts`, no row errors in
      either variant) and six time functions. The status note "the API tables list every function" is not true for the
      rest. Adding them is content: a table needs a paragraph that refers to it. Source: sz-chapter 2026-12-05.
- [ ] **szc-007** [P2] Decide how much of the planets the chapter shows: today a word in the opening and their rows in "What it costs"
      The library computes Mercury to Neptune since 2026-11-29; the summary and every section still speak of the Sun and
      the Moon only. Source: sz-chapter 2026-12-05.
- [ ] **szc-008** [P3] Figs. 1 (panels), 4 and 7 write NaN and Infinity into their Zdog layers when the viewport becomes page-tall
      Seen only under a Playwright full-page screenshot after the controls were used (52 console errors); window
      resizes from 390 to 5000 px were clean. A zero-size guard in the layers' `onResize` would end it. Source:
      sz-chapter 2026-12-05.

### Text

- [x] **szc-002** [P2] Put U+202F before the units at 55 ("60 Hz") and 354 ("384,000 km")
      Source: site A.sternzeit.5. Done 2026-12-05, and "21 cm" at 569 too.
- [x] **szc-003** [P2] Shorten the 8 captions over the 4-line rule (Figs. 1, 3, 4, 7, 8, 9, 10, 11)
      They predate the rule of 2026-11-21; content is frozen by decision, so only with Daniel's approval. Source: site
      A.sternzeit.3. Done 2026-12-05 at the caller's request, pending Daniel's reading: Figs. 1, 3, 7, 9, 10, 11 cut;
      every caption at most 4 lines at 1440 px, measured in Chromium (Figs. 4 and 8 were 4 lines already).
- [ ] **szc-009** [P2] Settle FACTS.md's open row on van de Hulst and the Lambert sphere's phase law, or cite a source a reader can open
      Tried 2026-12-05: archive.org lends the book only and refuses its search inside. Source: sz-chapter 2026-12-05.

### Design

- [x] **szc-004** [P2] Check Fig. 1's Moon, sized by `SUN_SYMBOL` in pixels, next to the Sun at phone width
      Source: PLAN (Cleanup), site B.6. Checked 2026-12-05 at 390 px, dark and light: the Moon reads beside the Sun, a
      little smaller, in the sphere and in both panels.
- [ ] **szc-010** [P2] Fig. 1 at 1440 px: the Sun drawn at the stage's bottom edge is cut by the time slider; at 390 px the label "celestial equator" is cut at the left
- [x] **szc-011** [P1] "What it costs" compacted (Daniel, 2026-12-05): four rows (Sun, Moon, the seven planets together, a frame's whole sky), the text says the costs do not add up; the planets share Earth's place in the library, the whole sky 125 µs against 144
      For the design pass. Pictures: the review's S folder. Source: sz-chapter 2026-12-05.

## dunstkreis

### Figures

- [ ] **dkc-001** [P1] Fix the metered exposure from orbit at sunrise, stuck at EV 4 with the lit rim blown out
      The sampling caps are mostly black space and night side. Meter the lit directions alone from space, or weight by
      luminance as a spot meter would. Not verified since. Source: PLAN (Bugs), site B.8.
- [ ] **dkc-002** [P1] Fix Fig. 5 (refraction) with the sky map: the Sun's disc vanishes once its true center sinks below the horizon
      The scene draws the disc itself, metered at the center only and round, not flattened by the air; a sliver of the
      refracted disc should still show, as the sky pass draws it in Fig. 1. Source: PLAN (Bugs), site B.8.
- [ ] **dkc-003** [P1] Add an end showcase figure; the rundbild Lighting figure (679) sits before the costs
      Source: sessions, site A.dunstkreis.2.
- [ ] **dkc-004** [P1] Build the planned "Ridges in the air" (488): a small terrain through the aerial perspective pass, by day, at sunset, under the Moon
      "Aerial perspective" (371) has no figure otherwise. Source: site A.dunstkreis.2, A.dunstkreis.3.
- [ ] **dkc-005** [P1] Render the generator figure (`dunstkreis/generator.ts`) progressively
      Source: sessions.
- [ ] **dkc-006** [P1] Fix the generator's deep-night preview, which looks like a blue day
      Source: sessions.
- [ ] **dkc-007** [P2] Build the planned "Bruneton and Hillaire" (715): both skies side by side and their difference
      Only once Bruneton's sky-view filler exists. Source: site A.dunstkreis.2, A.dunstkreis.3.
- [ ] **dkc-008** [P2] Give "Through the air, from the ground to orbit" (218) a figure of its own
      Source: site A.dunstkreis.2.
- [ ] **dkc-009** [P2] Build the photon paths figure: random paths traced back along the lookup's picked ray, colored by wavelength
      Under "Why the sky is blue"; shares the picked ray, the Sun and the camera with the lookup figure. Source: PLAN.
- [ ] **dkc-010** [P2] Let the lookup figure's view ray be picked in the scene, and point to Fig. 1's picked-ray marker with an arrow at the edge
      Today it is picked from the tables and the sky; dragging the scene rotates it. Source: PLAN (Lookup figure).
- [ ] **dkc-011** [P2] Decide whether the large tables figure keeps picking on hover and click now that it marks no ray
      Source: PLAN (Cleanup).
- [ ] **dkc-012** [P2] Move `rayAt` (`tables.ts:266`, `lookup.ts:396`) into `lutmap.ts`, drop `traceView`'s unused `path` (`lutmap.ts:142`)
      Source: PLAN (Cleanup), site B.8.
- [ ] **dkc-013** [P2] Reread `dunstkreis/lookup.ts` as a whole and tidy it
      It grew in steps (billboards, labels, the Sun line, the slider). Source: PLAN (Cleanup).
- [ ] **dkc-014** [P2] Check by eye the exposure after sunset: it brightens briefly before darkening into the night
      Source: todo.
- [ ] **dkc-015** [P2] Check by eye that log encoding, tone curve and metering agree: Neutral looks off, the refraction figure tones differently
      Source: todo.
- [ ] **dkc-016** [P3] Allow any number of wavelengths in batches of four, each batch's sky view to RGB by its own matrix, summed
      Never the default; the chapter's and the tests' reference, and a whole-spectrum export for the generator. Needs a
      custom `toRgb` (a given matrix, not a fitted one). Library work first. Source: PLAN (dunstkreis: wavelengths).
- [ ] **dkc-017** [P3] Add a Monte Carlo reference with hero wavelengths (Wilkie et al.) beside a fixed set of some 48, and show how the noise fades
      Source: PLAN (dunstkreis: wavelengths).
- [ ] **dkc-018** [P3] Report the wavelength fit's error as ΔE in OKLab beside the percent, in `packages/dunstkreis/research/`
      Source: PLAN (dunstkreis: wavelengths).
- [ ] **dkc-019** [P3] Ship a default exposure curve: the model metered at sun altitudes from -18° to 90°, absolute EV100 keys, monotone cubic
      A renderer without exposure then needs no readback. Open: the observer's height as a second dimension, and whether
      `skyViewScale` and this exposure become one. Source: PLAN (dunstkreis: exposure).
- [ ] **dkc-020** [P3] Measure how much of the sky lies outside sRGB, then offer the fit's target space (Display P3, Rec. 2020) or make it a chapter point
      Swap the XYZ matrix in `fitSpectrumToRgb` for a canvas with `colorSpace: "display-p3"`. Source: PLAN (dunstkreis:
      color).

### Benchmarks

- [ ] **dkc-021** [P1] Rerun `pnpm -C site bench dunstkreis --write` on an idle GPU, then recheck "What it costs" and FACTS.md:250 (PROVISIONAL)
      Needs Daniel to free the GPU. Source: sessions, site A.dunstkreis.8.

### Text

- [ ] **dkc-022** [P0] Fix the sky pass cost contradiction: 290 says 0.05 ms at full HD, 722 and FACTS.md:250 some 0.17 ms
      Also 58 "a quarter of a millisecond" for the sky view against FACTS.md:250 "a fifth", and FACTS.md:205's 0.05 ms.
      Source: site A.dunstkreis.5.
- [ ] **dkc-023** [P1] Check the limb darkening coefficients (`packages/dunstkreis/src/wgsl/sun.wgsl:84`) against Hestroffer and Magnan 1998, log in FACTS.md
      Source: sessions.
- [ ] **dkc-024** [P1] Fix the code example at MDX 417: `sky.aerialPerspective` is `AerialPerspectiveVolume | null` and fails strict mode
      Source: site A.dunstkreis.4.
- [ ] **dkc-025** [P1] Give the code example at 465-477 its imports (`sky`, `device` come from the block before)
      Source: site A.dunstkreis.4.
- [ ] **dkc-026** [P1] Fix "set the moment and the place under it" (71-72): on a wide screen they are in the rail
      Source: site A.dunstkreis.5, site B.3.
- [ ] **dkc-027** [P1] Remove the draft lines 51-52 and `draft: true` once Daniel signs the chapter off
      Source: site A.dunstkreis.9.
- [ ] **dkc-028** [P2] Qualify "30 steps" and "sixty lookups" (`dunstkreis.mdx:234`): true only at the default sample count
      Source: PLAN (Lookup figure), site B.8.
- [ ] **dkc-029** [P2] Put U+202F before units in the 38 places with a plain space (80, 134, 137-138 "nm", 142, 149, 151, 220-226, ...)
      Source: site A.dunstkreis.5.
- [ ] **dkc-030** [P2] Shorten the captions of Fig. 3 (blue-sky, 457 characters) and Fig. 14 (glows, 484) to 4 lines
      Source: site A.dunstkreis.3.

### Design

- [ ] **dkc-031** [P2] Fix the lookup figure's layout: empty space under the square scene on a phone, the info line running into the arcs
      Also check whether thinner air than 30 units, or an elevation stretch other than 3, reads better. Source: PLAN
      (Lookup figure), site B.6.
- [ ] **dkc-032** [P2] Check three items of the old todo note assumed done: table defaults equal the library's, a 1K skybox default, h2 spacing
      Source: todo note; the migration of 2026-11-28 did not verify them.

## nachtgestirn

### Benchmarks

- [ ] **ngc-001** [P1] Rerun `pnpm -C site bench nachtgestirn --write` on an idle GPU, then recheck "Cheap and full" and FACTS.md:354 (PROVISIONAL)
      Needs Daniel to free the GPU. Source: sessions, site A.nachtgestirn.8.
- [ ] **ngc-002** [P1] Align "Cheap and full" (550) with the other chapters' "What it costs", or keep it merged by decision
      Budget.astro has its own design, not Costs.astro. See decision 2. Source: sessions, site A.nachtgestirn.2.

### Text

- [ ] **ngc-003** [P1] Import `moon` in the code example at 410-423, which calls `moon.distance(jde)` (MDX 420)
      Source: site A.nachtgestirn.4.
- [ ] **ngc-004** [P1] Remove the draft line 60 and `draft: true` once Daniel signs the chapter off
      Source: site A.nachtgestirn.9.
- [ ] **ngc-005** [P2] Shorten the summary from 93 characters to under 90
      Source: site A.nachtgestirn.1.
- [ ] **ngc-006** [P2] Put U+202F before the units at 572 ("1080 px") and 573 ("600 mm")
      Source: site A.nachtgestirn.5.

### Design

- [ ] **ngc-007** [P2] Add the section icons to the Moon chapter
      Source: sessions.
- [ ] **ngc-008** [P2] Fix the stale comment `nachtgestirn/Configurator.astro:10` ("Figure 18's measures"; the budget is Fig. 16)
      Source: site A.nachtgestirn.5.

## sternenheer

### Figures

- [ ] **shc-001** [P1] Add an end showcase figure
      Source: sessions, site A.sternenheer.2.
- [ ] **shc-002** [P1] Build the planned "Where the starlight comes from" (536): the stars' light by magnitude as bars, catalog against map
      CPU only: magnitudes binned into a small JSON and milkyway.json's numbers. Source: site A.sternenheer.3.
- [ ] **shc-003** [P2] Give "Nine thousand stars", "The sky turning", "Through the air" and "Lines between the stars" a figure where it helps
      Source: site A.sternenheer.2.

### Benchmarks

- [ ] **shc-004** [P1] Rerun `pnpm -C site bench sternenheer --write --rounds 21 --frames 128 --warmup 16` idle, recheck costs and FACTS.md:477
      Needs Daniel to free the GPU. FACTS.md:477 is PROVISIONAL. Source: sessions, site A.sternenheer.8.

### Text

- [ ] **shc-005** [P1] Move "Precise and approximate" (859) before "What it costs" (723) and find "The data and its scripts" (745) its place
      The order is swapped against the skeleton; the data section is not in it. Source: site A.sternenheer.2.
- [ ] **shc-006** [P1] Import `createStarsPass` in the example at 357-366, and give the example at 687-698 its imports
      687-698 uses `createStarsPass`, `sky` and `moon` unimported. Source: site A.sternenheer.4.
- [ ] **shc-007** [P1] Fix "set the moment and the place under it" (74): on a wide screen they are in the rail
      Source: site A.sternenheer.5, site B.3.
- [ ] **shc-008** [P1] Remove the draft line 48 and `draft: true` once Daniel signs the chapter off
      Source: site A.sternenheer.9.
- [ ] **shc-009** [P2] Make the fragment at 287-293 (`pass.update`) a complete example, or mark it as a continuation
      Source: site A.sternenheer.4.
- [ ] **shc-010** [P2] Shorten the summary from 99 characters to under 90
      Source: site A.sternenheer.1.
- [ ] **shc-011** [P2] Put U+202F before units in the 13 places with a plain space (168, 226, 428, 593, 596, 727, ...)
      Source: site A.sternenheer.5.

### Design

- [ ] **shc-012** [P2] Give Fig. 6 (night-blue, `sternenheer/NightBlue.astro`) the shared figure bar
      Source: site A.sternenheer.3, site B.3.

### Downloads

- [ ] **shc-013** [P2] Add a PNG download to Fig. 4 (onestar), which has none
      Source: site A.sternenheer.3, site B.4.

## gewoelk

### Figures

- [ ] **gwc-001** [P1] Build the planned "The map, the voxels and the distance field" (113): the cloud map beside a voxel section, an offset slider
      Source: site A.gewoelk.3.
- [ ] **gwc-002** [P1] Build the planned "Billows, wisps and the erosion" (132): detail texture channels as slices, one cloud with each noise
      Source: site A.gewoelk.3.
- [ ] **gwc-003** [P1] Build the planned "Direct, multiple and ambient" (173): one cloud lit by each term, the light grid at three Sun altitudes
      Source: site A.gewoelk.3.
- [ ] **gwc-004** [P1] Add an end showcase figure
      Source: sessions, site A.gewoelk.2.

### Benchmarks

- [ ] **gwc-005** [P1] Add a "What it costs" section with a `gewoelk/bench.ts` and `bench.json`, measured on an idle GPU
      Costs today are only text in "Marching by the distance field" (186-191) and live on the figure's line. Source:
      site A.gewoelk.2, A.gewoelk.8.

### Text

- [ ] **gwc-006** [P0] Gate "Research figures" (356-385) behind `import.meta.env.DEV`, or move it out: its heading and prose would publish without figures
      Source: site A.gewoelk.2.
- [ ] **gwc-007** [P1] Add a quick start with an install line and code after the hero; the only code is at 336
      Source: site A.gewoelk.2.
- [ ] **gwc-008** [P1] Fix "set the moment and the place under it" (62): on a wide screen they are in the rail
      Source: site A.gewoelk.5, site B.3.
- [ ] **gwc-009** [P1] Remove the draft lines 41-42 and `draft: true` once Daniel signs the chapter off
      Source: site A.gewoelk.9.
- [ ] **gwc-010** [P2] Complete the capstone "A kind of cloud for each place" (210) and add the variants section the skeleton asks for
      Source: site A.gewoelk.2.
- [ ] **gwc-011** [P2] Shorten the 5 captions over the 4-line rule (Figs. 2, 3, 5, 7, 10)
      Source: site A.gewoelk.3.
- [ ] **gwc-012** [P2] Put U+202F before units in the 15 places with a plain space (71, 80, 103-108, 120, 129, 159, 184, 186, ...)
      Source: site A.gewoelk.5.
- [ ] **gwc-013** [P2] Shorten the summary (88 characters, at the limit)
      Source: site C.

### Design

- [ ] **gwc-014** [P2] Give the six designers (Figs. 2 to 7, `gewoelk/Designer.astro`) the shared figure bar with downloads
      They have no bar and no download. Source: site A.gewoelk.3, site B.3, B.4.

## Decisions for Daniel

1. Does sternzeit get a "What it costs" section and an end showcase, or does it stay as is? Recommended: keep the
   content frozen and call the moon calendar its showcase; the cost is one sentence in the opening (FACTS.md:64).
2. Does nachtgestirn keep "Cheap and full" merged, or split out "What it costs" like the other chapters? Open since
   2026-11-22.
3. rundbild: build specular IBL, the horizon band and "A sky of your own" for 1.0, or cut them from the opening and
   leave them for later? Recommended: cut the promises for 1.0 unless the library work is planned now.
4. The library ideas from PLAN.md (dkc-016 to dkc-020, hdc-004) are filed under their chapters; should they move to
   `tasks/dunstkreis.md` and `tasks/helldunkel.md` once those exist? Recommended: yes, they are library work first.
5. Should the sternzeit captions be shortened to the 4-line rule despite the frozen content (szc-003)?
