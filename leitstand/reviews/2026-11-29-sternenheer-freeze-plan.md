# sternenheer: the plan for its freeze pass (2026-11-29)

Read-and-plan, no code changed. Prepares M2's sternenheer step: every P0, the frame contract (co-008) and the family
rules in one breaking pass, after dunstkreis' (`reviews/2026-11-29-dunstkreis-freeze-plan.md`), as helldunkel
(66c6416), rundbild (0a531bb) and sternzeit (d643921, frozen 84395fd) had theirs.

**What I read.** `CLAUDE.md`, `leitstand/ROADMAP.md`, `API.md`, `FRAME.md`, `DECISIONS.md`, `REVIEW-QUEUE.md`,
`tasks/sternenheer.md`, `family.md`, `compositing.md`, `reviews/2026-11-28-api-sternenheer.md`, the star tiers design
(all), the catalog terms (summary), the stars cost study, the quads check and the deep stars study (recommendations),
the cards Q-37, Q-43, Q-45, Q-51, Q-53, Q-55, the dunstkreis freeze plan. Code: `packages/sternenheer/src/index.ts`,
`tiers.ts`, `light.ts`, `stars.ts` (1 to 340, 700 to 760, 1195 to 1240, greps), `wgsl/index.ts`, `wgsl/internal.ts`,
`compose.comp.wgsl` (head and finish), `stars.wgsl` (130 to 197), `package.json`, `data/.gitignore`, `stars.json`,
`milkyway.json`; the built `dist` (its export list); helldunkel's `display.ts` (head); `reisszeug/hz.ts` and `hz.wgsl`
as drafted today (uncommitted, another agent's work); `site/src/components/sternenheer/tiers.ts` and `renderer.ts`
(greps); greps over the site and the other packages.

**Marks.** [code] checked in the working tree of today (sternenheer has no uncommitted change; 21da3ac is HEAD's
parent); [doc] taken from a leitstand document; [measured] a number from a report, not rerun. No GPU work was run.

**Counts.** 10 open P0 tasks as the brief says: sh-001, 002, 003, 004, 005, 066, 067, 069, 073, 080 [code, counted].
The surface today: 64 runtime exports and some 25 types on `.`, 7 foreign snippets and none of its own on `./wgsl`
[code, `dist`]. Tests 4,146 lines in git beside 4,133 of source [code]; the reference pictures 651 MB on disk,
git-ignored [code].

## 1. The decision list, renewed

### Already answered by a later decision

The review's eight questions (`tasks/sternenheer.md`, "Decisions for Daniel") and the tiers design's nine:

- **Review 1, constellations.** Q-08 (2026-11-28): they stay in the pass, free when off, light in the sky. Done:
  sh-035 (6b5980b); sh-006, sh-026 dropped. sh-013's label anchors are additive, after the freeze.
- **Review 2, the default contract.** Q-04: `output: "display" | "scene"`, "display" the default, one `display`
  group; Q-03: layers `rgba16float`, pre-exposed. Settles sh-004 into co-008.
- **Review 3, internals.** Q-19: not exported at all. The list is S2 below.
- **Review 4, a CPU air table.** Q-19: "the air in dunstkreis"; `API.md` open choice 10. sternenheer takes dunstkreis'
  air texture and nothing else; without dunstkreis no air. sh-031 obsolete.
- **Review 6 and 7, ESA and Yale.** Q-11: the tiers are ESA's, CC BY-NC 3.0 IGO, in the assets releases, not in the
  MIT package; Yale goes out unaltered and nothing derived of it is published. sh-050 and sh-051 are then work, not
  questions (section 2, step 2). Not done today [code]: `data/hipparcos.csv` and `brightstars.csv` are in git,
  `brightstars.csv` and both `brightstars*.bin.gz` are in `package.json` `files`.
- **Review 8, the budget.** Q-05: some 0.05 ms for the stars at 1440p as an orientation. Not met: a floor of 0.33 ms
  [measured, stars cost study]; nothing in it is API. The Milky Way stays in the stars pass (DECISIONS 2026-11-29 with
  Q-35), so sh-074 waits for M3; the quads are dropped (Q-35).
- **Design 1, 6, the cuts.** Q-21: V 8.0, 10.0, 11.5 [code, `TIER_CUTS`]. Which tier to fetch is the application's,
  with `starTierFor` [code].
- **Design 3, 4, 5.** Q-36: Hipparcos as a build input, the override list, places at 2030, as built.
- **Design 2, the Milky Way's anchor.** Q-21 ("the total kept right for every tier, after a fact check, judged on
  pictures") leaves the rule to Q-51, still open, section 1(b).
- **sh-066, the order of white balance and night vision.** Answered by FRAME R7.2 and Q-34: balance and night vision
  in one step, the cones' share balanced, the rods' not, as helldunkel's display pass does since 66c6416 [code,
  `display.ts:57-60`]. The pass today does night vision first, then the balance [code, `compose.comp.wgsl:151-154`].
  Left: work, the display output takes helldunkel's step (section 2, step 4). Which model of night vision (Q-53) is
  helldunkel's; its names are model-neutral.
- **sh-068, dunstkreis' meter samples.** Obsolete by Q-43: the view-weighted meter moves into dunstkreis.
- **sh-073, the limit.** DECISIONS 2026-11-29: always the camera's. Built in 21da3ac [code, `depthFor`].

### Still open: Claude decides (a)

Numbered S1 to S12; to be filed under the next free Q numbers (Q-58 on today's queue), decided "as stated, object and
it reopens", as Q-41 to Q-50 were.

- **S1, one `stars` option.** `createStarsPass(device, { stars })` and `setStars(stars)` take the `Stars` of
  `loadStars`; `catalog`, `faintStars`, `deepStars`, `depth` (options), `faintStars`, `deepStars` (params),
  `setCatalog` and `starsPassOptions` go. Reason: the tiers design's section 4; today the site bridges by
  `starsPassOptions` [code, `site/.../tiers.ts`]. With them leave `loadCatalog`, `loadFaintStars`, `loadDeepStars`,
  `BRIGHT_STARS`, `HIPPARCOS`, `TYCHO`, `StarCatalog`, `PackedStars`, `DeepStars`, `FaintStar`, `CatalogVariant`,
  `packStars`, `packedStarAt`, `*FromBuffer` of the old layouts, `catalogFromStars`, `starAt`. `starsFromList` and
  `starsFromYale` stay for one's own catalog and the commercial fallback. Settles sh-001's star half, sh-008, sh-015,
  sh-018, sh-022, sh-039.
- **S2, what stops being public.** `deepStarBlocks`, `spreadGrid`, `spreadLevels`, `spreadLevelWidth`, `spreadWeights`,
  `COMPACT_BLOCK_WORDS`, `COMPACT_STAR_WORDS`, `STAR_FIELDS`, `DEEP_STEPS`, `cellDirection`, `isCompact`,
  `packedStarColors`, `constellationMask`, `matchConstellations`, `depthDrawn`, `MILKY_WAY_BAND`, `StarDepth`,
  `typicalColorIndex`, `parseYale` (behind `starsFromYale`), and the debug surface `debug`, `inspect`, `timings`,
  `readStars`, `StarImage`, `StarsInspection`, `SpreadLevel`, `StarsDepth` (the site reaches them by source path, as
  for dunstkreis' research helpers). Reason: Q-19, `API.md` A6; keeping `depthDrawn` and `MILKY_WAY_BAND` internal
  means Q-51's answer changes no API. `pass.depth()` returns in fam-018's `report().counts`. Settles sh-003, sh-019,
  sh-059's API half.
- **S3, exposure from the camera, the CPU on a hint.** `ev100`, `displayEV100`, `inverseViewProjection`,
  `projectionDistance` give way to `update({ camera })`, hz's `Camera`, plus `camera?: GPUBuffer` at creation, as Q-45
  for dunstkreis. The catch [code, `stars.ts:716-747`]: the limit, the deep block list and the Milky Way's scale are
  computed on the CPU from `ev100` every encode, and Q-18 puts the exposure on the GPU. Recommended: the GPU computes
  what the picture depends on from `camera.exposure` (the limit, the fade, the cut-off, knee and spread per R3.3, the
  Milky Way's scale from a 256-entry table of the band's light); the CPU decides only which blocks to dispatch, from
  `Camera.ev100` or, with a shared buffer, from a hint with a margin of a magnitude. A late hint then costs time, never
  the picture. Alternative: block lists built on the GPU with an indirect dispatch, more work for little. Settles
  co-008's exposure, fam-004's `ev100` -6 (the default becomes the camera's 14; the README's quick start sets a night).
- **S4, `occluder` goes.** Under R4.3 the Moon's layer has alpha 1 minus its coverage and hides the stars by `over`,
  so the hard disc (sh-028) and the lifted direction (sh-005) have no job left. Reason: removing it after 1.0 breaks,
  adding it does not. Cost: until nachtgestirn writes its coverage alpha (ng-021, co-009) the hero would show stars
  through the Moon, so that small ng change goes first (section 2). Alternative: keep it as a true direction lifted
  in compose, an ellipse.
- **S5, the output and the display group.** `output`, and `display` of helldunkel's `DisplayOptions` type in place
  of `toneMap`, `headroom`, `dither`, `whiteBalance` (a param today, stars.ts:86) and `darkAdapted`; `background` an
  `encode` input only, the creation flag gone (B4, R4.4); alpha 1 in both outputs; `format` defaults to
  `rgba16float` in scene output. Settles sh-004, sh-014 (the override is internal now: hygiene), sh-047.
- **S6, a star's color under night vision (sh-067), in display output now, composed later.** In display output the
  pass judges each star by its own illuminance over the eye's point spread, before the knee, and applies helldunkel's
  balance and night vision per star, the background's pixels as the display pass does: "whatever is physically more
  correct wins" (DECISIONS 2026-11-29). In scene output the layer stays plain light (R4.1); the finish cannot tell a
  star's pixel from the sky's, so in a composed frame the bright stars still turn blue. The fix there is the composing
  pass' (M3): stars pre-judged in their layer, the rest judged around them. Additive, an option then. Measure the cost.
- **S7, the Milky Way and the stars switched off.** `starLight` and `milkyWay` multipliers go; `starCompensation`
  and `milkyWayCompensation` stay in stops; on and off by `drawStars`, `drawMilkyWay` booleans (sh-002). Reason:
  `API.md` B5's row, and the site uses the multipliers as switches only [doc].
- **S8, names and units.** `time` to `timeS` (C4); `seeing` takes dunstkreis' `Seeing` type, packed by dk's packer
  inlined at build, not a `Float32Array` of its block (C8); the lines as one group, `constellations: { names, opacity,
  color, widthPixels, gapPixels } | false` (D4, sh-001's line half); `pixelRatio` (sh-017); `knee` in display white,
  default the display's headroom (sh-010); `MILKY_WAY_MAPS` keyed `"2k"`, `"4k"`, `"8k"` (sh-016, B3); `EncodeOptions`
  to `StarsEncodeOptions` (B2); "Ser" named "Serpens" (sh-027).
- **S9, `loadStars` does not upload.** `API.md` B1 says a `load` uploads; `loadStars` returns data, since a tier is
  appended to a running pass. Recommended: B1 reworded ("uploads where the result is a GPU resource", as
  `loadMilkyWay`), not a rename. Design question 8.
- **S10, the quality levels (F1).** "low": level 0 by tiles, the rest of tier 1 by sums, no spread grid (design 2.7);
  "medium": today's; "high", "ultra": larger `capacity`, a lower `threshold`. A level never fetches. `tileSize`,
  `capacity`, `threshold` become advanced creation options (D1), `maxRadius` internal, the default `capacity` by the
  stars held (sh-011, sh-020). Measure the four on the 21 views. Settles design question 7 and sternenheer's part
  of fam-009.
- **S11, `./wgsl` holds hz alone for 1.0.** The dk and hd re-exports go (Q-19, sh-030). sternenheer has no snippet of
  its own yet [code, `wgsl/index.ts`]; `shStarsAt` for the fused tier comes in M3 and is additive. A1 holds with hz.
- **S12, Q-55 as its card recommends.** Not for 1.0: 80 to 155 MB more for 0.18 ms at the hero's view [measured]; no
  API in it. It is "to choose" on Daniel's queue today; Claude can close it the same way and spare him the card.

### Still open: only Daniel (b)

- **Q-37, publishing the tiers.** A prerequisite of the freeze, not an aside: the published site still draws the old
  catalogs (`STAR_TIERS` is `import.meta.env.DEV` [code, `site/.../tiers.ts`]), so S1 cannot remove the old loaders
  before the tiers are published. Card ready, with steps to see them load.
- **Q-51, the Milky Way under the deeper tiers.** The rule (one factor, "swap", "all light") changes the default
  picture, which is his bar. Pictures ready: `site/public/leitstand/Q-51/side-*.png`, four panels each. Not an API
  question once S2 holds; it is the picture the freeze is measured against.
- **New, planets and constellation names in 1.0?** CLAUDE.md lists "constellations and planets pending". The lines
  exist; what is pending is their names (sh-013) and planets (sh-012), which need planet positions sternzeit does not
  compute [doc, CLAUDE.md]. Recommended: both after 1.0. Neither breaks anything when added: a per-frame `points`
  list is an additive param, and the tile key's index bits are sized from the count at run time [code, `tileIndexBits`,
  `stars.ts:379`], so nothing needs reserving. A scope call, so his.

## 2. The freeze pass' scope

### Prerequisites, outside sternenheer

1. **fam-020, hz in `reisszeug`.** In work today: `reisszeug/hz.ts` and `hz.wgsl` exist uncommitted [code], with
   `Camera`, `Lights`, `cameraData`, `hzCameraRay` and `hzCameraProject`, the forward projection the stars' binning
   and lines need. `stars.wgsl`'s `shPixelRay` and `shProject` (130 to 197) go over to them; check that
   `hzCameraProject` places a star where `shProject` did, to a hundredth of a pixel, before any picture is compared.
2. **dunstkreis frozen first.** What the stars take from it: the air texture (`dkAirLifted`, `dkAirTowards`,
   `dkAirTurnedUp`, its 256 x 5 layout, the dk plan's risk 2) and the `Seeing` block (`DkSeeing`, its risk 7)
   [code, greps of `src/wgsl`]. Of `HzLights` the stars read nothing once `occluder` goes (S4); they read the camera's
   exposure. So the lights do not block this pass, the air table's frozen layout does.
3. **Q-37 and Q-51 answered** (section 1(b)).
4. **nachtgestirn's coverage alpha** (ng-021), so S4 costs no picture; small, done ahead of nachtgestirn's freeze.

### In the one breaking pass, in this order

1. **Measure and picture before**, under the lock: the 21 references as they stand after Q-51's rule (a second set
   beside the old one, whose expectations list the tiers' wanted differences); `bench:raster` and the stars series at
   2560x1440 with tier 1 and all tiers; settle co-041 (0.11 against 0.33 ms for one pass at one size) so the before
   numbers are one number.
2. **Data and licenses.** Constellations by place (design 5.1): `constellations.csv` with d3-celestial's coordinates,
   matched at `setStars`, `loadConstellations` through the byte-plane container (sh-023); then `brightstars.csv`,
   `brightstars*.bin.gz` out of `files` and the repo, `hipparcos.csv` out of the repo (sh-050, sh-051); the old
   scripts `catalog.mjs`, `hipparcos.mjs`, `tycho.mjs` and their `data:*` lines go. The site's star picker reads
   `brightstars.csv` today [code, `site/scripts/starmap.mjs` grep]: it reads Yale's parse instead.
3. **Removals**: S1, S2, S11, the old loaders; the site's `STAR_TIERS` guard out (sh-069's last step).
4. **The contract, co-008**: S3 (camera, the GPU-side limit and scale), S5 (output, display, background, alpha), S6
   in display output, S4. The order of the finish from helldunkel's snippets (sh-066).
5. **Names and params**: S7, S8.
6. **Lifecycle and family rules**: `update(params, encoder?): boolean`; `encode(encoder, target, inputs?)` with
   `timestampWrites` and the `depth` slot reserved (co-038); no `writeBuffer` into one buffer in `encode` (sh-025, E5:
   today the uniform, the deep block list and the line params are written there [code, `stars.ts:746-747, 1209,
   1239`]); targets as views (sh-007, E9); `destroy()` idempotent, then throwing; S10's levels;
   `sternenheerRequirements` (E11), its storage buffers a stage counted per entry point (`bin.comp.wgsl` declares 11
   [code]; the default limit is 8); asset URLs built lazily (sh-053, A7).
7. **Docs and the lock**: README in G2's order with Install and a quick start on defaults at a night exposure; the
   data's terms and the commercial way (Yale) up front; JSDoc on every export (sh-049); Moffat cited (sh-045);
   sh-046, sh-048; the export-list and d.ts snapshot test (as sternzeit's `tests/surface.spec.ts`); contract tests
   (sh-043: alpha, two encodes, size changes, `destroy`; sh-044's lines and tone curves).
8. **The site, the hero, the benches** (section 4), a commit of its own.

### After the freeze, additive

co-038's depth input and tile dispatch (M3); S6 in the composing pass (M3); sh-074, the Milky Way in the sky's pass,
and `shStarsAt` (M3, co-013); sh-075 exact skirts and sh-077 the deep stars' sums (internal, equal picture);
sh-012 points and sh-013 label anchors if Daniel says 1.x; sh-033, sh-056, sh-078 streaming (a version 2 file the
loader reads beside version 1); sh-081 a worker; sh-036 and the benches rerun; sh-037 to sh-042; sh-055 the lines
dimmed by the air (changes the pictures with lines on, no API); sh-070 a cited source for the 310 B-V values;
sh-024 RADV's stats; sh-079 the tests trimmed (M5).

### Obsolete or answered

sh-005, sh-028 (S4); sh-014, sh-030, sh-031 (Q-19); sh-015, sh-018, sh-022, sh-029, sh-039 (S1: the old layouts
go, the lines match by place); sh-034 (FRAME R9.2's environment holds no stars, and the Milky Way at some 1e-3 cd/m²
lights nothing); sh-068 (Q-43); sh-074 for 1.0 (Q-35); sh-066's question (R7.2); sh-021 (fam-018's timer).

### Larger than it looks

- **S3.** Moving the exposure to the GPU touches the limit, the block lists, the fade and the Milky Way's scale, all
  CPU today, and every place that reads `displayEV100` on the site (`renderer.ts:629-630` [code]).
- **The lines on Tycho-2.** `constellations.bin` indexes rows of `brightstars.csv` and the site moves them onto the
  tiers by `matchConstellations` from `loadCatalog`'s stars [code, `site/.../tiers.ts`]; both leave, so the lines'
  file changes format before the derived Yale files can go.
- **S6.** Per star cone shares change the bin and compose passes and the stars' look at night; against the
  references this is a wanted difference Daniel already asked for (sh-065, sh-072), but it needs its own pictures
  beside the bar.
- **E5's ring.** The deep block list is view-dependent and up to tens of thousands of words; a ring of 64 of them is
  memory, so the list moves to `update`, which has the camera now, or into a ring sized by blocks.
- **The quality bar's tooling.** `tests/reference.ts` (715 lines) is what guards the bar; sh-079 must keep its
  measures (total light, 16 by 9 fields, local maxima, from the design's step 0) as a small manifest test, not drop it.

## 3. Risks: expensive to change after 1.0, not yet a task

1. **The tier files as public surface.** `stars-{1,2,3}.bin.gz`: a 64-byte header (tag `SHST`, version 1, tier,
   grid 8, block 64, 384 cells, counts, `from`, `completeTo` [code, `tiers.ts:115-128`]), byte planes of 6-byte
   records, side records of 8 bytes. Anyone hosting them depends on the names, the version word and the cuts; a
   refreshed catalog is a minor release (`API.md` choice 8). Freeze deliberately: the loader reads version 1 forever, a
   streaming layout (sh-078) is version 2; a test pins the header. `stars.json` is git-ignored and not read at run time
   [code], so the band's light per tier lives only inside the files: keep it so.
2. **Where the files come from.** `STAR_FILES` resolves to `../data/` inside the installed package, where npm ships
   none: a user runs `npx @himmelszelt/sternenheer data stars`, which writes into `node_modules` [doc, design 3].
   A reinstall wipes them, a read-only store refuses them, and a bundler emits whatever is there (sh-053). No task
   asks whether the default `from` should be a URL the application serves instead. Decide before 1.0; sh-061 (an npm
   data package) is the other road, and is Daniel's.
3. **The Milky Way maps.** 8-bit WebP, log over `MILKY_WAY_STOPS` 12 stops, scaled by `MILKY_WAY_LUMINANCE`, in
   `MilkyWayFiles` [code, `milkyway.ts`]: whoever brings a map of their own depends on the encoding; the keys change by
   S8. Its calibration constant moves with Q-51; with S2 the band stays internal, the luminance per texel public.
4. **The camera and the projection.** The stars bin by the forward projection; if `hzCameraProject` and `hzCameraRay`
   disagree anywhere (the bend, jitter, a reversed depth), stars sit off their sky. A round-trip test in hz, not only
   in sternenheer.
5. **The display step (sh-066, sh-067).** S6 fixes display output; the composed frame's answer is M3's and needs a
   per-star route through the composing pass. If M3 finds it needs a change to the scene layer's meaning, that breaks
   after the freeze. Reserve it now: the layer is plain light, and per-star eye is a later option, never a default
   change in scene output.
6. **The Milky Way rule under the tiers (Q-51).** "Swap" needs a table of 2 MiB per direction [doc, card]; it must be
   built from the files or shipped as a file of its own, another file to freeze. Settle which before the freeze.
7. **Constellations and planets.** Lines are in; names and planets out (section 1(b)). The lines' new file
   (constellations by place, d3-celestial, BSD) is surface too, and the 88 names' list.
8. **The tests out of proportion (sh-079).** 651 MB of references made from ESA's data cannot go into CI or the repo;
   the bar is local. After the freeze the gate is the manifest's numbers plus a few small views; say so in the README's
   development section, or the bar silently lapses.
9. **Limits.** At WebGPU's defaults (8 storage buffers a stage) the passes were never run: `tests/gpu.ts` asks for no
   limits, but Dawn's adapter may grant more [code]. One test on a device made with `requiredLimits` at the defaults.

## 4. What the site must follow

The site imports source through aliases (`site/astro.config.mjs`); the raster bench the built `dist`. Files that import
the package [code, grep]:

| Where | Files | What changes |
|---|---|---|
| `site/src/components/sternenheer/renderer.ts` (772 lines), `tiers.ts` (159), `stars.ts`, the hero `hero/hero.ts` (624) through `createStarsRenderer` | 4 | S1, S3 (`displayEV100` and the camera), S4, S5, the guard out |
| figures: `passes.ts`, `starpatch.ts`, `starred.ts`, `budget-bench.ts`, `onestar.ts`, `loupe.ts`, `nightblue.ts`, `nightblue-data.ts`, `storedark.ts`, `stargroups.ts`, `colorhistogram.ts`, `colorindex.ts`, `starpicker.ts`, and the `.astro` files `Stars`, `Loupe`, `NightBlue`, `OneStar` | 18 | `loadCatalog` and friends (9 imports) to `loadStars`; `inspect` (`passes.ts:330`), `readStars` (`starpatch.ts:222`), `debug` by source path |
| dunstkreis' figures `grading.ts`, `flicker.ts` | 2 | the stars over the sky with S3 and S5 |
| chapter `sternenheer.mdx` (891 lines) | 1 | six code examples, the data commands (824: `data hipparcos tycho`) |
| scripts: `stars-fit.mjs` (1,132), `star-colors.mjs`, `starmap.mjs`, `raster/frame.mjs`, `bench-raster.mjs` | 5 | the built `dist`: removed names break them; `starmap.mjs` loses `brightstars.csv` |
| packages | 0 | none imports sternenheer [code, grep]; its tests import dunstkreis (`reference.ts`) |

## 5. Brief for the implementing agent

To send once Q-37 and Q-51 are answered, dunstkreis is frozen, hz is in `reisszeug` and nachtgestirn writes its
coverage alpha.

**Goal.** Freeze `@himmelszelt/sternenheer`'s public API in one breaking pass: every open P0 of
`tasks/sternenheer.md` (sh-001 to sh-005, sh-066, sh-067 for display output, sh-069's last step, sh-073, sh-080 by
Q-51's rule), the frame contract for the stars (co-008: R2, R3, R4, R7), `API.md`'s rules and freeze checklist, and the
answers to S1 to S12 of `leitstand/reviews/2026-11-29-sternenheer-freeze-plan.md`. The site, the hero and the benches
follow in the same pass.

**Read first.** `CLAUDE.md`, `leitstand/API.md`, `FRAME.md`, `DECISIONS.md` (newest first), this plan, the task file,
`reviews/2026-11-28-star-tiers-design.md` (sections 2, 4, 5), `reviews/2026-11-29-stars-cost.md`, helldunkel's
`display.ts`, `reisszeug/hz.ts` and `hz.wgsl`, and the frozen dunstkreis' air and seeing snippets.

**Order.** As section 2: (1) references and numbers before; (2) data and licenses, the lines by place; (3) removals;
(4) the contract; (5) names and params; (6) lifecycle and family rules; (7) docs, the surface snapshot, contract tests;
(8) the site, the hero, the benches. Steps 1 to 7 one commit for the package, step 8 another.

**Limits.**
- No commit, no staging without Daniel's word in the moment; only `leitstand/` may be committed by Claude. Check the
  index first: another agent may have staged files.
- The stars with the Milky Way are the quality bar: reference pictures before any change, compared after every step;
  faster is fine, never worse. The only wanted differences are the ones named: Q-51's rule, S6's colors in display
  output (pictures of their own beside the bar), placements within a hundredth of a pixel from hz's projection.
- For the stars' color, whatever is physically more correct wins: each star by its own illuminance, the air's
  reddening kept, the eye's shift once.
- Additive work stays out: depth input, `shStarsAt`, the Milky Way in the sky pass, exact skirts, tiled deep sums,
  points, label anchors, streaming, `report()` beyond what replaces `depth()`. Reserve shapes, build nothing of them.
- TypeScript in degrees, WGSL in radians, lengths with `Km` or `M`, true ENU directions. Compute passes only; no
  `writeBuffer` into a shared buffer in `encode`; nothing at module scope beyond literals.
- No em dashes; one-line comments where they fit 120 columns; comments only where the code cannot say it.
- GPU work under the lock (`flock <scratchpad>/gpu.lock ...`); under 15 % is noise; numbers only from an idle GPU.
  Render on demand; stop only the servers you start. Nothing about the project to outside services.

**Verification.**
- `pnpm typecheck`, `pnpm lint`, `pnpm -C packages/sternenheer test` and `test:gpu` after every WGSL change; the
  `dist-types` spec; the new surface snapshot; a GPU test at WebGPU's default limits.
- The 21 references after every step, by the manifest's measures and the contact sheet; the hero and sh Fig. 1 as
  pictures before and after, in display output; no `rgba32float` left in a frame outside the precise mode.
- Two encodes before one submit with different cameras give two right pictures; `destroy` twice is quiet, a call after
  it throws.
- Before and after at 2560x1440: the stars pass with tier 1 and with all tiers at 85°, 30°, 10°, EV100 -6.5 and -2.5;
  `update()`'s CPU time with the camera turning.
- A report into `leitstand/reviews/`: the surface snapshot's diff, the numbers, what was left; tick the tasks; update
  `status.json`'s sternenheer cells.

**Model.** Fable 5.2 at medium: S3's split of exposure between GPU and CPU and S6 under the quality bar are the hard
part. Opus 5.5 at medium would do for steps 2, 3, 7 and 8 alone.

## Not determined

- Whether `hzCameraProject` and `shProject` agree to a hundredth of a pixel for every bend; the draft is another
  agent's and uncommitted.
- How many storage buffers each entry point of `bin.comp.wgsl` really binds under `auto` layouts; counted per file only.
- What S3's GPU-side limit and scale cost, and S6's per star eye; nothing measured.
- Where "swap" (Q-51) gets its 2 MiB table, and its build cost.
- Whether `npx ... data stars` writing into `node_modules` survives pnpm's and npm's layouts (risk 2): not tried.
- co-041's gap between 0.11 and 0.33 ms for the stars pass at one size: not looked at.
- Whether anything in the hero depends on `occluder` beyond the Moon (`renderer.ts:634` is the only use I found).
