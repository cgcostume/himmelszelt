# Waiting for Daniel

What only Daniel can decide or review. A question is a card in `questions/` (see below); this file keeps what is not a question. Claude adds a line the moment a question comes up and refers to it by its
number; a ticked line moves to `DECISIONS.md` with its answer. Each line holds the question, the recommendation and
where the detail stands; a figure by its chapter's abbreviation and number. Most urgent first. "Q-28 yes" is an answer. A question about how something looks is marked "to look at" and comes with
pictures or the figure and steps to see it; Daniel answers here or in the chat, Claude keeps this list in step.

## To read and approve


## Decisions that block M1 and M2

Every question is a card: one file in `questions/`, shown at the top of `/leitstand` with its pictures. This list is written from the cards by `node leitstand/queue.mjs`; open ones first.

<!-- questions -->
- [ ] **Q-61** gewoelk: which cloud numbers are public: to choose, waiting until gewoelk is done (Daniel, 2026-12-13). [Card](http://localhost:4321/leitstand/#Q-61)
- [ ] **Q-71** rb Fig. 2: how to show the spherical harmonics: to look at, later (Daniel, 2026-12-14).. [Card](http://localhost:4321/leitstand/#Q-71)
- [ ] **Q-113** sternzeit's chapter is ready for your reading: to look at, later, Daniel reads it by hand (Daniel, 2026-12-14).. [Card](http://localhost:4321/leitstand/#Q-113)
- [ ] **Q-116** The sky editor as building blocks: to choose, postponed, the editor comes later (Daniel, 2026-12-14).. [Card](http://localhost:4321/leitstand/#Q-116)
- [ ] **Q-155** Cloud shadows in the air: keep them, fade them with distance, or the Sun's share by illuminance: to choose, ready. [Card](http://localhost:4321/leitstand/#Q-155)
- [ ] **Q-158** sternenheer: one optics instead of six dials for a star's image: to choose, ready. [Card](http://localhost:4321/leitstand/#Q-158)
- [x] **Q-37** Publish the star tiers. Publish the set of four (Q-72). Daniel, 2026-11-29.
- [x] **Q-40** The Sun's aureole: a table or the exact march. The table always. The march stays inside for solar eclipses and as the tests' reference. Daniel, 2026-11-29.
- [x] **Q-41** dunstkreis stays compute only, depth comes later. Decided by Claude on 2026-11-29 as stated, to start the freeze. Object and it reopens.
- [x] **Q-42** No name reserved for Bruneton's table. Decided by Claude on 2026-11-29 as stated, to start the freeze. Object and it reopens.
- [x] **Q-43** The view-weighted meter moves into dunstkreis. Decided by Claude on 2026-11-29 as stated, to start the freeze. Object and it reopens.
- [x] **Q-44** Exposure on a single sky pass. (b), as a fallback and not the default: a single sky pass exposes by the camera's EV100 unless `autoExposure` is asked for; then it meters itself for display output, with compensation and a range. Daniel, 2026-11-29.
- [x] **Q-45** dunstkreis takes the frame's camera. Decided by Claude on 2026-11-29 as stated, to start the freeze. Object and it reopens.
- [x] **Q-46** One shimmer pass. Decided by Claude on 2026-11-29 as stated, to start the freeze. Object and it reopens.
- [x] **Q-47** Figure-only things leave dunstkreis' public API. Yes, with two exceptions that stay public because others will use them: the ground grid, and the debug overlay, which gets a better name (sky grid) and finer lines when zoomed in. The rest of the list leaves, the osgHimmel and RGB models included. `clampObserverHeight` goes because the library clamps inside wherever a function needs it. Daniel, 2026-11-29.
- [x] **Q-48** dunstkreis' quality levels. As recommended: four names, documented as nearly equal for the sky below orbit. Daniel, 2026-11-29.
- [x] **Q-49** The aerial volume's lookup stays. Decided by Claude on 2026-11-29 as stated, to start the freeze. Object and it reopens.
- [x] **Q-50** The Moon's illuminance stays one number. Decided by Claude on 2026-11-29 as stated, to start the freeze. Object and it reopens.
- [x] **Q-51** The Milky Way under the deeper tiers. Swap: "sounds most correct and also looks great". Daniel, 2026-11-29. (He wrote "a"; read as the swap rule, to be confirmed.)
- [x] **Q-53** Night vision: one blue, or the rods. All three models as options, and off: Wanat and Mantiuk (rods, measured), Kirk and O'Brien (as Filament), Jensen (one blue). The default is the one most correct for human vision, Wanat and Mantiuk. Daniel, 2026-11-29.
- [x] **Q-54** The tone curve "aces" becomes "filmic". Decided by Claude on 2026-11-29 as stated, to start the freeze. Object and it reopens.
- [x] **Q-55** The deep stars summed by tile. As recommended: no sum by tile for now. It stays archived. Daniel, 2026-11-29.
- [x] **Q-56** rundbild's additions as built. Decided by Claude on 2026-11-29 as stated, to start the freeze. Object and it reopens.
- [x] **Q-57** The night sky lights the ground. No. The libraries stay with what is physically reasonable to light by; a ground lit at the scale of a millilux is not needed, and an application adds its own light where it wants one. Daniel, 2026-11-29.
- [x] **Q-58** Constellation names in 1.0. Planets in 1.0. The constellations are already listed by the IAU's standard, its 88 three-letter abbreviations with their Latin names (`CONSTELLATIONS`); that is the id and the name. Drawing the names as labels on the sky comes after 1.0 unless you say otherwise. Daniel, 2026-11-29.
- [x] **Q-59** sternenheer's freeze: eleven API choices. All good. Daniel, 2026-11-29.
- [x] **Q-60** gewoelk: the default cloud model. No default: both models as equals, the application must choose. Daniel, 2026-11-29.
- [x] **Q-62** gewoelk: delete the two research figures. Keep them: "we need these for cloud design and preset creation". Refine them in M6 and keep them as designers for others, perhaps as one figure with a choice of cloud type. Daniel, 2026-11-29.
- [x] **Q-63** gewoelk's freeze: sixteen API choices. Sounds good: all sixteen as recommended (Daniel, 2026-12-05).
- [x] **Q-64** nachtgestirn's freeze: eighteen API choices. All ok. Daniel, 2026-11-29.
- [x] **Q-65** sternzeit: what a Date means once leap seconds end. (a), as recommended: from the end of leap seconds on a Date is UTC, and UT1 follows from ΔT inside. Daniel, 2026-11-29.
- [x] **Q-66** sternzeit throws on impossible input. Decided by Claude on 2026-11-29 as stated and built (sz-062). Object and it reopens.
- [x] **Q-67** The Moon's disc under night vision. As recommended: the disc keeps its color. And it must not overbrighten the scene; it stays yellowish, more so the lower it stands, through the air. Daniel, 2026-11-29.
- [x] **Q-68** A lone sky pass: metered by the whole sky or by the view. The whole sky for now, as built. Daniel, 2026-11-29.
- [x] **Q-69** Deep twilight is too dark: the fix. As recommended: 8 by 16 directions with the rings bunched at the horizon. And: make sure the old custom ramp over the day is not applied by accident; it should be gone by default. Daniel, 2026-11-29. Built differently after a check at altitude: the approved scheme was right on the ground only (up to 5.7 stops off aloft, today's table up to 21). Landed: 120 directions crowded at the limb for each height, within 0.05 stops from the ground to orbit, the same look from the ground (0.03 stops) and the same cost, about 2 ms once per air.
- [x] **Q-70** The default air: how hazy is a clear day. Ok: 0.05 as the default, the haze set up as a parameter a user can reach, and a small figure in the dunstkreis chapter to play with it (a slider; places such as a dirty city, a typical European city and clean northern air as marks, with their sources). Daniel, 2026-11-29.
- [x] **Q-72** Three star tiers or four. Four tiers: "I like the 4 tier version", low with every star of the constellations' lines, and the planets with it later. Low to 7, medium to 9.5, high to 11.5, ultra everything. Daniel, 2026-11-29.
- [x] **Q-73** Clouds against your seven references. Yes: one softness dial over both models, the presets softer (2026-11-29).
- [x] **Q-74** The Milky Way's swap as built. Land it: "looks good, the right column, much better than the current state". Daniel, 2026-11-29.
- [x] **Q-75** The swap's table: in the npm package or beside the tiers. Beside the tiers, as recommended: it follows from Q-86, by which the map itself leaves the npm package (2026-11-29). Closed by Claude on that answer; say so if you meant otherwise.
- [x] **Q-76** What "elongation" means, for the Moon and the planets. As recommended: `elongation` is the separation, 0 to 180; the longitude difference becomes `elongationInLongitude`, for the Moon and the planets (2026-11-29).
- [x] **Q-77** Clouds that repeat: what to build. 32 km by default, the tile size configurable (16 km for more detail, up to about 40 km or more for one weather seen from afar); "read twice" from "high" on; dropping clouds is not built. A figure that sets tile size against resolution is wanted (gw-115). Daniel, 2026-11-29.
- [x] **Q-78** `toUT` after leap seconds end. Go: `toUT` becomes `toUTC`. Daniel, 2026-11-29.
- [x] **Q-79** A `Date` as UTC: three follow-ups. Taken as approved ("isn't Q-79 already approved?"). Daniel, 2026-11-29.
- [x] **Q-80** The site's ramp over the day: off by default?. Yes, as suggested: off by default everywhere, kept as the switch in dk Fig. 1 and the grading figure's preset. Daniel, 2026-11-29. Built and landed the same day: at the end of civil twilight (Sun at -6°) the sky now meters as bright as day, 1.5 stops brighter than with the ramp; noon and night are unchanged.
- [x] **Q-81** The clear day's haze: which particles. The right column, as recommended: g 0.65, albedo 0.97. Daniel, 2026-11-29.
- [x] **Q-82** Clouds showing through clouds: fixed. Yes, it looks right now (2026-11-29).
- [x] **Q-83** Far clouds popping with the camera's tilt: fixed. Fixed, looks really good now towards the horizon (2026-11-29).
- [x] **Q-84** sternenheer is frozen: the stars under night vision. Go: the right side is right, remake the 18 display references once (sh-091) (2026-11-29).
- [x] **Q-85** The Milky Way is too faint: its light was counted wrong. As recommended, go (2026-11-29).
- [x] **Q-86** NASA's Milky Way map in the MIT package. Move it to the assets repository: a meaningful night sky needs the fetched stars anyway, so the Milky Way's map can come the same way (2026-11-29).
- [x] **Q-87** The cloud tile as built. Ok, keep for now; it can change later (Daniel, 2026-12-06).
- [x] **Q-88** The Moon's disc is a fifth too dark. Go as recommended; it is built and on main (2026-11-29).
- [x] **Q-89** Earthshine: Earth's albedo again (Q-28). 0.24, by the measurement, and the story documented: where 0.434 came from and why it is wrong (2026-11-29).
- [x] **Q-90** How dark is the eclipsed Moon by default. Two stops darker, as recommended, and one default in place of two (2026-11-29).
- [x] **Q-91** sternenheer's freeze: two defaults. As recommended: medium by default, the core stays 0.7 pixels until judged in motion (Daniel, 2026-12-05)
- [x] **Q-92** nachtgestirn is frozen: the Moon's shimmer now by dunstkreis. Fine: one shimmer for all (Daniel, 2026-12-04). dunstkreis' pass serves the Sun, the Moon and the stars; no tuning for the Moon.
- [x] **Q-93** Clouds at night in gw Fig. 1 and gw Fig. 11: fixed. Right, keep the stop at night (Daniel, 2026-12-13).
- [x] **Q-95** Your idea: the landing page as a sky compositor. As recommended: the core now, as Example 1 of M3; the order editor, chapters, release. The exports for other engines are skipped. In their place: one full himmel config with a section per module, from which every library initializes (Daniel, 2026-12-05).
- [x] **Q-96** The assets repository has uncommitted changes. Go (Daniel, 2026-12-06): read, update, show the diff. Done in the work tree of himmelszelt-assets, nothing committed or pushed; the diff is his to approve.
- [x] **Q-97** The softness dial is built: softer clouds cost a fifth to a half more. As recommended (2026-12-06): the presets at 0.3. `work/gw-softness` lands on main with them, and gewoelk's references are remade.
- [x] **Q-98** The Milky Way's ledger: fixed. Looks right, as suggested (2026-12-06).
- [x] **Q-99** The eclipsed Moon: your Q-90 choice puts the photographs two stops off. Clear air, as before Q-90: fits the photographs; the falloff towards the shadow's middle is its own task (Daniel, 2026-12-14).
- [x] **Q-100** Stars off the middle of the view were too dim: fixed. Fine, it looks right (Daniel, 2026-12-05).
- [x] **Q-101** Bright stars lose light in a display curve: move it out of the light?. As recommended (Daniel, 2026-12-05).
- [x] **Q-102** sternzeit ships Meeus' tables under MIT: is a credit enough?. As recommended: ship Meeus' tables with the credit as it stands (Daniel, 2026-12-05).
- [x] **Q-103** sternzeit below sea level: one rule for a negative height. As recommended: the standard atmosphere down to -5 km in the refraction, the dip 0 below sea level, the parallax as given (Daniel, 2026-12-05).
- [x] **Q-104** Configured in parts: the additive changes to the frozen packages. Gap by gap (Daniel, 2026-12-05). Built or in work: 1 the tables given, or from model and aerosols, or the defaults; 2 aerosols by name or values; 9 null for no limit; 10 the horizon directly or by the eye's height. Dropped: 3 (the aureole is on by default; its object may be partial instead), 5 (creation stays explicit, updates and recreating a pass are the application's), 8 (tiers stay; the editor may bake a cropped catalog later), 12 (display settings are the renderer's).
- [x] **Q-105** The himmel config: sections named after what they draw, or after the libraries. As recommended: the parts are named after what they draw; with API.md D9 they are parts, not sections of one object (Daniel, 2026-12-05)
- [x] **Q-106** sunDirection means two things: a second name in nachtgestirn. Renamed outright to sunDirectionFromMoon, no deprecated name: nothing is published yet (Daniel, 2026-12-05). Built.
- [x] **Q-107** The himmel config: seven smaller choices. All seven as listed (2026-12-06). And for now do not worry about old links: nothing is published, so a link needs no migration and no compatibility with earlier forms until 1.0.
- [x] **Q-108** The umbrella package's name. Withdrawn: there is no umbrella package. Every library is configured by its own part, composing is the application's (Daniel, 2026-12-05; API.md D9).
- [x] **Q-109** The stars' spread light, linear: the look at the default. As recommended (2026-12-06): the linear spread stays the default in the library and in the site's figures; `spreadKnee` 0.25 remains the dial for the old look, should a figure need it.
- [x] **Q-110** The veil in the display pass: its design before it is built. A lens' veil, 0.005, by default; the eye's as an option (Daniel, 2026-12-06, after the pictures). The other four points as listed, by Claude.
- [x] **Q-111** helldunkel: three small choices. All as listed, and built (Daniel, 2026-12-05)
- [x] **Q-112** rundbild: what a quality level means for the specular light. As listed, and built (Daniel, 2026-12-05)
- [x] **Q-114** The sky editor's layout: dock, pages, or both in one bar. A dismissed; B and C go on in Q-115 with workflows (Daniel, 2026-12-05)
- [x] **Q-115** The sky editor's workflow: by task, by lens, or by goal, on layout B or C. None of the six: steps, lenses and goals are dropped for an editor of building blocks, which goes on in Q-116 (Daniel, 2026-12-05)
- [x] **Q-117** The stars' square centers: round now. Keep it round (2026-12-06). The 20 reference pictures are remade, over dunstkreis' sky with Q-118's march; 98 GPU tests pass.
- [x] **Q-118** dunstkreis: the sky's march below the horizontal, one line. Apply and remake the references (2026-12-06). Applied: `raymarch.wgsl`, the sky-view golden value towards the low Sun (1 to 4.6 % lower) and dunstkreis' references remade, 158 GPU tests pass. gewoelk's and sternenheer's references follow with their next remake.
- [x] **Q-119** nachtgestirn: the Sun's limb darkening in the penumbra. Keep the limb darkening in the penumbra (2026-12-06). The two eclipse references the agent remade stand.
- [x] **Q-120** helldunkel: drop the chromaticity diagram (hd Fig. 8)?. Drop it (2026-12-06). hd Fig. 8 and its component are removed, the paragraph cut to the gamut's part; a gamut figure returns with Display P3.
- [x] **Q-121** sternenheer: the deep stars judged twice by night vision (sh-109). Apply (2026-12-06). Applied in 35b33e3, references 14 and 15 remade.
- [x] **Q-122** gewoelk at softness 0.3: the near heaps and the overcast deck. Both lowered as recommended: the layered low layer to about 0.2, the voxel overcast deck held at 0.2 until the cheaper soft edge (gw-127) exists (Daniel, 2026-12-14).
- [x] **Q-123** sternzeit: a subpath per namespace, against API.md A1. Keep the subpaths, A1 reworded (2026-12-06). The rules are guidelines; the README explains the subpaths without measured sizes.
- [x] **Q-124** FRAME.md R7.3: bgra8unorm without a render-pass fallback. Reword as recommended (2026-12-06). FRAME.md R7.3 changed, hd-061 closed.
- [x] **Q-125** dunstkreis: `skyRequirements` or `dunstkreisRequirements`. Go (Daniel, 2026-12-06): renamed to dunstkreisRequirements, outright.
- [x] **Q-126** Two fixes that missed today's remakes of the references (dk-056, dk-067). Now, pictures first (2026-12-06): dk-056 and dk-067 in one pass with one more remake.
- [x] **Q-127** sternenheer: compile the constellations' lines ahead (sh-056). Taken into Q-129 (2026-12-06): no prepareLines() of its own; the family's rule for dirty state and prepare() decides it.
- [x] **Q-128** The hero on /moep/: how much to fix before the configurator replaces it. Settled by the integration: the hero goes through the same setup as gw Fig. 1 (cloudsky.ts: sky, light, aerial perspective, exposure), so the whole fix is in (Daniel, 2026-12-13).
- [x] **Q-129** family: options mark, one rebuild at the next draw or on prepare() (takes in Q-127). The rule as recommended, in all six packages, and the name stays `dirty` (2026-12-06): `update` marks, `encode` resolves, `prepare()` resolves ahead, `dirty` reports. Built on branch work/fam-024 (fam-024).
- [x] **Q-130** gewoelk: the fix for softness' blocks at the horizon moves 13 references (gw-132). Take it, remake the 13 voxel references (2026-12-06). Committed as 2fd2b84; the rest at softness 1 stays open in gw-132.
- [x] **Q-131** gewoelk: billows no longer tear the cloud; what the dial means above 0.25 (gw-133). As recommended (2026-12-06): `billows` redefined as a share of a billow's width, presets converted to draw as now.
- [x] **Q-132** gewoelk: one shadow on the ground for all cloud layers, and the puffs under the front lit from above (gw-134, gw-135). Settled: one shadow on the ground for all cloud layers and the puffs lit from above are on main (Daniel, 2026-12-13).
- [x] **Q-133** The two small fixes are built on a branch: merge and remake four references? (dk-056, dk-067). Merge, remake the four references (2026-12-06). Merged as b579f6f; gewoelk's one pixel rides on its next remake.
- [x] **Q-134** gewoelk: far puffs under a front, gray specks instead of blue patches. No option fits (Daniel, 2026-12-06): before and after look nearly the same, and the fault is elsewhere. Puffs merged with large towers have another density, or miss that the light reaching them is shadowed by the 2.5D cloud. Wanted first: a synthetic set of clouds in the chapter with every case, alone, overlapping, shadowed, to debug shadow casting, occlusion and merging (gw-139).
- [x] **Q-135** Dirty and prepare(): built in three packages, merge and six points of wording. Go (Daniel, 2026-12-06): merged, the wording as recommended, in API.md E1 and E2.
- [x] **Q-136** gewoelk: blue noise and box filter on by default. Ok (Daniel, 2026-12-06): both on by default in the library and gw Fig. 14, the switches stay. In the tree with gewoelk's other fixes. At low sampling the box filter visibly evens the blocky far clouds; blue noise shows hardly a difference in these views.
- [x] **Q-137** gewoelk: overlapping clouds, one march in place of two. Moot after Q-149: voxel and 2.5D never in one frame, so no march through both (Daniel, 2026-12-13).
- [x] **Q-138** gewoelk: black stripe at the horizon, the clouds need the horizon the air lifts. A horizon input on gewoelk's air, dunstkreis exposes its value, as recommended (Daniel, 2026-12-13).
- [x] **Q-139** gewoelk: one march, its cost as a start. Moot after Q-149: the one march is not pursued (Daniel, 2026-12-13).
- [x] **Q-140** gewoelk: grain on the towers' grazing flanks in the one march. Moot after Q-149: the one march is not pursued (Daniel, 2026-12-13).
- [x] **Q-141** gewoelk: towers shading each other beyond 3.8 km, and the deep layer in dunstkreis' air. Moot after Q-149 for the one march. What remains is a task: the layered model takes dunstkreis' aerial perspective in place of its own fade (Daniel, 2026-12-13).
- [x] **Q-142** gewoelk: voxel clouds under a front. Moot after Q-149: no voxel clouds under a layered front (Daniel, 2026-12-13).
- [x] **Q-143** gewoelk: sky light on a tower's flank. Sky light through the flank, as recommended; the voxels' ambient matched to it later (Daniel, 2026-12-13).
- [x] **Q-144** gewoelk: which one-light architecture. None of the four as a base: B and C were fixed after a live test (B: stripes across a tower's face from its baked sun volume; C: a hard seam where puff and tower meet, light from below), and both still showed stripes, C's merge worse than before. Discarded, B and C both. Build on main's architecture step by step instead, taking over the robust parts one at a time: no lift of a sun at or under the horizon, B's grazing term after Chandrasekhar for a level face, the shaded air for all sources, a shared ambient (Daniel, 2026-12-13).
- [x] **Q-145** gewoelk city lab: keep the bounce light. Keep the bounce. The block buildings go: real models (the GLB loader) take their place (Daniel, 2026-12-13).
- [x] **Q-147** helldunkel: a softer toe for Neutral. Keep today's toe: the tone curves stay as they are, no dial, no special handling for the figures. Physical correctness is the goal, with as few controls stacked on each other as possible (Daniel, 2026-12-13).
- [x] **Q-148** Exposure: three pieces in place of seven stacked controls. Three pieces, built by the one-sky-setup agent, with before and after pictures before anything is adopted. Reopens Q-93's extra stop at night. The sun-altitude ramp stays as an option for the user, a correction keyed by the Sun's altitude, off by default (Daniel, 2026-12-13).
- [x] **Q-149** gewoelk: voxel and 2.5D never at once. B, as recommended: either or per pass, rain under voxel clouds next. Everything both models share gets one name and the same, or at least a similar, effect: density, coverage and rain above all (Daniel, 2026-12-13).
- [x] **Q-150** gewoelk: one parameterization for both cloud models. As proposed: coverage as area fraction of the ground, three dials the same in both passes, one name and one meaning, the knobs on knobs gone. Few at 4 %, fair at 16 % (Daniel, 2026-12-13).
- [x] **Q-151** One sky setup and Q-148's exposure: the look at dusk and night. Adopted as is, merged to main with the integration (842f58c) (Daniel, 2026-12-13).
- [x] **Q-152** gewoelk: the high sheet's coverage, one table for every kind. One table, flakes as texture, as built and merged (Daniel, 2026-12-13).
- [x] **Q-153** gewoelk: clouds lit from below at dusk, three bugs fixed, and what the air allows. As recommended: the dimmer, deeper red at Sun -2 and below accepted; apparentElevation kept with its narrow job, the angle of incidence; the afterglow case at 5 km; the diffusion fallback not capped for now (Daniel, 2026-12-14).
- [x] **Q-154** UX audit: one system for the rail, the bars and the controls, nine choices. C1 to C8 as recommended: one rail group "Exposure"; the same group in a figure's panel, lens apart; metered as a switch in it plus the padlock mark; on and off in the rail as a switch; now, play and locate at the right end; the bar's left half in SkyFrame's order; the time lock and speeds as a "time" group in the panel; the designers follow the page's time and height. C9 later (Daniel, 2026-12-14).
- [x] **Q-156** Bright stars came out fatter after Q-101: bring the spread's knee back where?. None of the four (Daniel, 2026-12-14): the stars were too big in the photo figure and in the main one, and a display curve is no answer. Built on starsize (ec419f8, merged): spreadWidth in sternenheer, a lens fitted per photograph (psfPixels and spread), the 30 brightest within 0.4 pixels of each photograph's, an eye's 8 arcminutes in the other figures. Daniel doubts the extra parameter: Q-158.
- [x] **Q-157** nachtgestirn: turn a feature off without Infinity. B (Daniel, 2026-12-14): shadows, displacement and softShadows take true, false or the disc's pixels they start from; the quality levels set false, numbers or true. Built: MOON_QUALITY, the pass, README, chapter, ng Fig. 17's code and the site's callers; the site's frame keeps shadowsFrom beside the update's shadows switch.
<!-- /questions -->


## Decisions that block the release


## Decisions on the site


## Reviews by hand

- [ ] **Q-113** sternzeit's chapter, all but the design: read by hand at http://localhost:4321/sternzeit/; the reading guide is in `reviews/2026-12-05-sternzeit-chapter.md`.

## To do by Daniel

- [x] **Q-17** Remove the empty folder `himmelszelt-planning` from the VS Code workspace; nothing is left in it.
      Done 2026-11-28: the folder is deleted from disk. If VS Code still lists it, remove it there by hand.
