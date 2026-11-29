# Site tasks

Sources: reviews/2026-11-28-site-inventory.md (site, part B), PLAN.md, himmelszelt.todo.md (todo), earlier sessions.

## Landing and pages

- [ ] **site-001** [P1] Redesign the landing page (`site/src/pages/index.astro`) for the libraries' users, not as a port
      Fix the stale "Clouds follow later" (gewoelk exists) and the first person, a style break with the chapters.
      Source: sessions, site B.1, todo (sternzeit: "check the landing page again").
- [ ] **site-002** [P1] Give the whole-sky examples of `site/src/pages/moep.astro` (`<Hero />`) a home, then remove the page
      It is unlinked but built and published as `/moep/`: the start of the final showpiece. See decision 1. Source:
      sessions, site B.1, release 29.

## UX redesign

- [ ] **site-003** [P1] Finish the page-wide settings store: exposure compensation, quality preset, texture detail, star catalog, Milky Way, annotations
      The quality group (`quality`, `detail`) and `catalog` are in no chapter's `NEEDS`
      (`components/rail/Rail.astro:30-38`), so they never show; only dunstkreis, nachtgestirn and sternenheer figures
      import `settings.ts`; gewoelk keeps its own `Quality.astro` dials. Source: sessions, site B.3.
- [ ] **site-004** [P1] Build the unified figure bar from the UX redesign and merge the four PNG saver copies into figure-actions' `savePng`
      Copies: dunstkreis/sky.ts:419-427, sternenheer/stars.ts:277-285, nachtgestirn/moon.ts:256-264,
      gewoelk/clouds.ts:722-730; more own savers through dunstkreis/download.ts in nachtgestirn (globe, maps, photo,
      snapshot) and sternenheer/photos.ts. Source: sessions, site B.3, B.4.
- [ ] **site-005** [P1] Remove the canvas text shadow from the PNG stamps (figure-actions.ts:212-213 and the four savers of site-004)
      The standing rule: no shadows in the site UI. Source: site B.3.
- [ ] **site-006** [P2] Fix `Rail.astro:8-13`: it still says "muted rather than taken away", replaced by "shown only where needed" on 2026-11-23
      Source: site B.3.
- [ ] **site-007** [P2] Move the EnvironmentFrame figures to OptionGroup (helldunkel Hdri, ToneCurves; rundbild Grounded, GroundGeometry)
      Source: site B.3.
- [ ] **site-008** [P2] Replace the older `lut-controls` and `fig-controls` rows with OptionGroup in dunstkreis, rundbild, sternenheer, helldunkel, gewoelk
      `lut-controls`: dunstkreis 7, rundbild 2, sternenheer 1; `fig-controls`: helldunkel 6, rundbild 4, dunstkreis 3,
      gewoelk 2, sternenheer 1. Includes the dunstkreis table figures. Source: site B.3.
- [ ] **site-009** [P2] Move the raw `<input type="range">` sliders in every chapter and the rail to Slider.astro
      Counts: sternzeit 8, helldunkel 2, rundbild 3, dunstkreis 16, nachtgestirn 9, sternenheer 16, gewoelk 6, rail 4.
      Their labels, marks and value layout differ from Slider.astro's. Source: site B.3.
- [ ] **site-010** [P2] Replace hard-coded colors in chapter CSS and scripts with tokens
      dunstkreis/glows.css:23-42 (7), sternzeit/sternzeit.css (10), sternzeit/Controls.astro (4),
      helldunkel/helldunkel.css (6), dunstkreis/starve.css (5), sternenheer/photos.css (4), passes.css and onestar.css
      (1 each); scripts: nachtgestirn 15, dunstkreis 7. Keep rundbild/projections.css's error colormaps. Needed for
      Tafeln too. Source: site B.3, PLAN (Later: Tafeln).
- [ ] **site-011** [P2] Drop the SVG label halos by `paint-order: stroke` in 10 places (figure.css:1050, helldunkel.css:65, globe-labels.ts:391, ...)
      Also photos.css:38, grading.css:51, wavelengths.css:10, flicker.css:38, clocks.css:81, stages.css:49,
      rainbow.css:11. See decision 2. Source: site B.3.

## Themes and devices

- [ ] **site-012** [P1] Show a placeholder without WebGPU in the three empty canvases: dk generator panorama, ng umbra-light strips, sh onestar
      Source: sessions, site B.6.
- [ ] **site-013** [P1] Check the no-WebGPU path in a browser for the 31 GPU scripts that reach the device through atmosphere.ts without a placeholder
      dunstkreis clocks, glows, lookup, wavelengths, preview; 12 nachtgestirn figures; environment/hdri.ts; gewoelk
      textures, voxel, weather, bowplace; hero; sternenheer renderer. Source: site B.6.
- [ ] **site-014** [P1] Check every figure in the light theme by eye, on a phone too, and fix what breaks
      Known: texel outlines (`--lookup-skyView`, `--accent` on canvas overlays) dark on dark tables; dunstkreis Fig. 7's
      key names the day in the accent while its band is a lightened accent; the WebGPU canvases' info line is low in
      contrast in both themes. Theme-aware chapter files are few, none in helldunkel, rundbild, sternenheer. Source:
      PLAN (Site: color and themes), site B.6.
- [ ] **site-015** [P2] Check every chapter at phone width; only the breakpoints at 40rem and 48rem and a few chapter queries exist
      Chapter items: szc-004, dkc-031. Source: site B.6.
- [ ] **site-016** [P2] Check the dither toggles (dunstkreis Figs. 1 and 5) and the rail cursor in Chrome by eye
      Source: PLAN (Cleanup).
- [ ] **site-017** [P2] Let the accent and the figures' colors reach beyond sRGB under `@media (color-gamut: p3)` in OKLCH
      HDR stays with the WebGPU canvases; no CSS color goes brighter than white. Source: PLAN (Site: color and themes),
      site B.8.

## Licenses and credits

- [ ] **site-018** [P1] List Poly Haven's HDRIs (CC0, loaded live by helldunkel and rundbild figures and the rail) in `site/LICENSE.md`
      LICENSE.md names only Wikimedia Commons for photographs loaded at runtime. Source: site B.5.
- [ ] **site-019** [P2] List the source originals in `site/src/data` (the corona photo and the ISS sunrise) in `site/LICENSE.md`
      Files: corona-2023-04-20-exmouth-phil-hart.png, sunrise-2015-07-30-iss044e025484-scott-kelly.jpg. Only their webp
      copies in `public` are listed. Source: site B.5.
- [ ] **site-020** [P2] List the nachtgestirn photo gallery's Wikimedia files (`photo-options.ts:49-179`) in `site/LICENSE.md` one by one
      They fall under the general Commons sentence today. Source: site B.5.

## Tests

- [ ] **site-021** [P1] Add site tests for helldunkel, gewoelk and sternzeit figures
      Covered today: dunstkreis, rundbild, nachtgestirn, sternenheer. Source: site B.7.
- [ ] **site-022** [P2] Add site tests for the light theme, phone width and the no-WebGPU path
      Source: site B.7.
- [ ] **site-023** [P2] Run the site tests against the built site too, where drafts publish as placeholders
      Source: site B.7.
- [x] **site-030** [P1] Repair the site's browser tests: 7 of 19 fail on a fresh server, none from the changes of 2026-11-28
      Five click or scroll to controls that the redesign folded or moved (`choose` in `tests/fixtures.ts` clicks a
      label inside a closed option group): rundbild's two lighting tests, nachtgestirn's Moon figure and textured
      view, sternenheer's stars figure. Two fail on values: sternenheer's meter reads EV -2.5 on a moonless night
      where the test wants under -8 (the same with the renderer of before co-002), and nachtgestirn loads a 4K map
      where the test expects none before zooming. Find out for each of the two whether the test or the figure is wrong.

## Interaction cost

- [x] **site-032** [P0] Any text written anywhere on a chapter page restyled some 1,500 elements: `:root:has(.rail)` in the rail's style sheet
      Reported by Daniel on 2026-11-28 as stutter in hd Fig. 3 while metering, on a display of 240 Hz, where a
      frame is 4.2 ms. Measured in Chromium while dragging the view: three `change` events a pointer move, each
      with 9 ms in `sync` of `environment/frame.ts` for layouts forced after writes, and four style recalculations
      a move at 2.5 ms each, of 1,487 elements, since every inserted text node asks `:root:has(.rail)` again.
      Fixed 2026-11-28, uncommitted: the layout says `data-rail` on `html` and the rail what it holds
      (`data-holds`), no `:has()` on the page's top; `sync` once a frame, writing only what differs, widths read
      first; one page update a reading. After: 6 elements restyled a recalculation at 0.18 ms, some 1 ms of script
      a move against 30. The meter's pass and the plot were never the cost.
- [x] **site-033** [P0] hd Fig. 3 takes a followed exposure from the meter's `result` on the GPU, in the frame of the view it was read for
      Before, a readback of 13 to 27 ms stood between the view and its exposure. Fixed 2026-11-28, uncommitted
      (`environment/hdri.ts`): `remeter` records and submits the reading at once, the picture's shader reads
      `result`, the histograms come late for the plot and the labels. With adaptation on it stays on the CPU's
      path. The picture equals the CPU's exposure bit for bit in a browser.
- [x] **site-034** [P0] The same audit for every interactive figure of every chapter, the hero and moep: script, style and layout per input event
      Done 2026-11-29 (00ba359), report `reviews/2026-11-28-site-interaction-cost.md`: code blocks no longer
      highlighted anew per redraw, sizes read once a frame, unchanged writes skipped. Open: `skyAt` rebuilds the air
      table on every draw, some 8 ms a frame in a gewoelk designer drag (site-035); the hero's 11 recalculations per
      drag input; readbacks between a moment's change and rundbild's lighting figures.
      Asked for by Daniel on 2026-11-28. Budget: the page's own work per frame well under the 4.2 ms of 240 Hz.
      Patterns: writes of unchanged values, layout read after a write, mirrors run per event and not once a frame,
      `:has()` with a wide anchor, readbacks between an input and its picture.

- [ ] **site-035** [P0] `skyAt` keeps its air table while the moment and the height stand: today every draw rebuilds it, 8 ms a frame

## Later

      Done 2026-11-28 (c04cdc4): 19 of 19 pass in three full runs. `reveal` and `press` in `tests/fixtures.ts`
      open the options panel, the group or the combo as a user would. Both value failures were stale tests: the
      stars figure floors its metered EV at -2.5 on purpose (`renderer.ts:267`), and the 4K map is the globe's at
      the page's top, shared with the Moon figure, which itself reaches 2K at most. The textured test moved to
      sternzeit's Moon view, the only one left.
- [ ] **site-024** [P3] Build Tafeln, a site section referencing every schematic figure, each embeddable, themed and downloadable as SVG
      Once dunstkreis and nachtgestirn stand; figures stay in their chapters. Until then, new figures take colors only
      from tokens, a switchable UI, no reach into the chapter's DOM. Source: PLAN (Later), site B.8.
- [ ] **site-025** [P3] Add the constellations' boundaries to sternenheer; their lines and the 88 names exist
      Source: PLAN (Later), site B.8.
- [ ] **site-026** [P3] Add flocks of birds to gewoelk; contrails exist
      Source: PLAN (Later), site B.8.
- [ ] **site-027** [P3] Add halos (optics in the ice crystals of cirrus) to gewoelk; rainbows exist
      Source: PLAN (Later), site B.8.
- [ ] **site-028** [P3] Add an aurora, last of all; no package decided, references hard to come by
      Source: PLAN (Later), site B.8.
- [ ] **site-029** [P3] Take weather (cloud cover, rain, haze) as plain inputs in every package; a live weather adapter only on the site
      gewoelk has it (weather.ts); never a library dependency. Source: PLAN (Later), site B.8.

## Decisions for Daniel

1. Where do moep's whole-sky examples go: the landing page, or the final showpiece as a page of its own? Recommended:
   the landing page's hero, since it is the start of the showpiece and the landing is being redesigned.
2. Do SVG label halos (`paint-order: stroke`) count as shadows? Recommended: yes, the standing rule names halos, so drop
   them and keep only the Sun's glow.
3. Should a light page with a light accent, or a dark page with a dark one, stay possible at all? Today the cyanometer
   step picks the theme, light from step 23 on.
4. Does each chapter get a distinct chapter color? (todo, sternzeit notes)
5. Does WRITING.md adopt the Oxford comma ("this, that, and another", "e.g., more")? (todo)
6. Does the project get a logo or wordmark of its own? The header has only the text brand and the GitHub mark.
- [ ] **site-031** [P1] Ask for "timestamp-query" only where a figure benchmarks: `webgpu.ts:71` puts it on every device today
      Daniel, 2026-11-28: a device with the feature already performs differently on some machines. A second device
      or a reload for the cost sections and the bench; the four timing helpers of the site (`bench.ts`,
      `sternenheer/budget-bench.ts`, `gewoelk/lab/lab.ts`, `gewoelk/change.ts`) fold into the one of fam-018.
- [ ] **site-036** [P2] The site's browser tests are flaky under load: with six workers one of rundbild's lighting tests or sternenheer's meter test fails now and then, and passes alone
      Seen 2026-11-29, three runs of 19: one failure each in two of them, none when the file runs by itself.
- [ ] **site-037** [P1] The rail mutes a setting the current figure does not read, and leaves it usable: dimmed, not out of reach
      Daniel, 2026-11-29. Today the rail mutes whole groups by page and puts their controls out of reach. Needs each figure to say what it reads, and the rail to follow the figure in view. With the UX batch (M6).
      The model proposed in Q-39: live, ignored or taken over, from one declaration per figure of what it reads and what it sets; a change of a muted setting says which figures read it.
      Agreed 2026-11-29 (Q-39), lean: an attribute on the figure's element and one function in the rail; a setting is live while at least one figure on screen reads it, and muted otherwise (Daniel, the same day; no "current figure"); no mark on the figure; a test only if it costs a few lines.
- [ ] **site-038** [P1] Two of the site's browser tests (`pnpm -C site test:browser`, not in CI) press buttons that no longer exist: `night` in `tests/nachtgestirn.spec.ts` and `eye` in `tests/sternenheer.spec.ts`, since the night vision's switch became a group; mend them and decide whether CI runs them (found in nachtgestirn's freeze)
