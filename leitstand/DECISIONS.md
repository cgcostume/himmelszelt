# Decisions

Decided by Daniel, newest first, with the date and the reason. A lasting rule moves on into `CLAUDE.md`.

## 2026-12-06

- Q-125: dunstkreis' `skyRequirements` is `dunstkreisRequirements`, as E11 names it in every package.
- Q-136: gewoelk's blue noise jitter and box filter are on by default; the switches stay.
- Q-135: dirty and `prepare()` merged in sternenheer, nachtgestirn and dunstkreis; nachtgestirn's `onReady` and `update`'s encoder are gone; E1 and E2 reworded where the build showed them not to fit.
- **The veil is a lens' by default** (Daniel, 2026-12-06, Q-110): 0.005 in helldunkel's display pass (hd-041) as in dunstkreis, the eye's (1) an option. In the pictures the eye's reads as haze, not glare: it hides the Sun's disc, grays the blue and the meter does not offset it.
- **The family's rules are guidelines** (Daniel, 2026-12-06, Q-123): where one does not fit, a package departs, says why, and the rule is reworded. sternzeit keeps its subpath per namespace.
- **Docs carry no exact measurements** (Daniel, 2026-12-06): READMEs speak in orders of magnitude and rough ratios, so they need no remeasuring after every small change. Exact figures live in tests, reviews and tasks (fam-025).
- **Dirty state and `prepare()` are one rule in all packages** (Daniel, 2026-12-06, Q-129): `update(partial)` only stores and marks, any number of times; `encode` resolves what is dirty, synchronously; `await pass.prepare()` resolves it ahead without a hitch; `pass.dirty` reports. The name is `dirty`, considered against `pending`, `ready`, `stale`. No `prepareLines()`, no `onReady`.
- Q-133: dk-056 and dk-067 merged, their references remade.
- **gewoelk: the visible faults come before the API is settled** (Daniel, 2026-12-06): shadows, the light of clouds under clouds, softness, billows, the dark patches and the afterglow first, then the freeze's passes 3 to 6. What the fixes need of the surface (one shadow term, lights) shapes it.
- Q-124: FRAME R7.3 reworded; `bgra8unorm` without "bgra8unorm-storage" throws, no render pass in helldunkel.
- Q-130: gewoelk's longer empty steps in the soft fringe are taken (gw-132), the 13 voxel references remade.
- Q-131: gewoelk's `billows` becomes a share of a billow's width, presets converted to draw as now (gw-133).
- Q-126: dk-056 and dk-067 are done now, pictures first, with one more remake of the references.
- **The himmel config's seven smaller choices stand as recommended** (Daniel, 2026-12-06, Q-107): `frameAt` the only
  piece on sternzeit, sections read at update, a link holding only the difference from the defaults, the form a
  typechecked list in the site. Old links need no care for now: nothing is published, so no migration until 1.0.
- **The sky's march takes growing steps for every ray that leaves the air** (Daniel, 2026-12-06, Q-118): also just below
  the horizontal; dunstkreis' references remade, gewoelk's and sternenheer's follow with their next remake.
- **The penumbra is lit by a limb-darkened Sun** (Daniel, 2026-12-06, Q-119): 0.66 stops darker and 5 % redder 200 km
  outside the umbra; whether the umbra's table takes the same Sun stays with Q-99.
- **A bright star's innermost spread light is drawn round, per star** (Daniel, 2026-12-06, Q-117): the grid keeps only
  the wider shares; the square centers are gone.
- **The stars' spread light stays linear by default** (Daniel, 2026-12-06, Q-109): in the library and the site's figures;
  `spreadKnee` 0.25 is the dial for the old look.
- **The deep stars are judged once by night vision** (Daniel, 2026-12-06, Q-121): the faint field loses the veil the
  second judgment gave it, in display output only.
- **helldunkel's chromaticity diagram is dropped** (Daniel, 2026-12-06, Q-120): a gamut figure returns with Display P3.
- **The Milky Way's ledger stands** (Daniel, 2026-12-06, Q-98).
- **gewoelk's presets take softness 0.3** (Daniel, 2026-12-06, Q-97): 7 to 24 % dearer; softness 0 stays today's
  crisp, cheap cloud.

## 2026-12-05

- **Q-95**: the landing page becomes the sky's configurator, its core built now as Example 1 of M3; then the editor's
  rest, the chapters, the release. No exports for other engines. In their place one full himmel config with a section
  per module, from which every library initializes. How a library does so without knowing the whole config is the
  design's first question (`reviews/2026-12-05-configurator-design.md`).
- **Q-103**: below sea level sternzeit follows the standard atmosphere down to -5 km in the refraction; the dip stays 0,
  the parallax takes the height as given. At and above sea level nothing changes (sz-066).
- **Q-102**: sternzeit ships Meeus' tables (47.A, 47.B, 22.A) under MIT with the credit as it stands.
- **Q-100**: the stars off the middle of the view, their light conserved: fine as built.
- **Q-101**: the stars' light stays light: the spread's curve leaves scene output and becomes a named dial of the
  display (sh-106).
- **Q-63**: gewoelk's freeze, its sixteen API choices: all as recommended (`questions/Q-63.json`).
- **Q-92**: one shimmer for all: dunstkreis' pass serves the Sun, the Moon and the stars (2026-12-04).
- **Configured in parts, no single config, no umbrella package** (Daniel, 2026-12-05, on Q-104 and Q-108): every
  library takes plain, partial config objects that read from JSON or YAML; the moment and the place are the
  application's and in no library's part; composing the parts is the application's. The rule is `API.md` D9. Q-108, the
  umbrella's name, is withdrawn.
- **sternzeit's planets run their series once** (Daniel, 2026-12-05: "why after 1.0? lets fix right away"): the light's
  first travel time from the largest terms, within 0.003" of before (sz-077).
- **Commits and pushes once in a while** (Daniel, 2026-12-05): at stopping points, by area, after tests and lint.
- **sternenheer's defaults** (Daniel, 2026-12-05, Q-91): quality `medium`, a star's core 0.7 pixels wide until it has
  been judged in motion.
- **helldunkel's three small choices** (Daniel, 2026-12-05, Q-111): `MeterFocusRadians` removed, the veil's pigment 1.2
  no longer named, the meter's `lowLight` on by default, the eye's convention.
- **rundbild's quality level** (Daniel, 2026-12-05, Q-112): the specular pass' `quality` means 16, 32, 64, 128 samples,
  `samples` by hand wins; BC6H takes "low" for "fast".
- **The config's parts are named after what they draw** (Daniel, 2026-12-05, Q-105): sky, stars, moon, clouds, display,
  environment, one to one with the libraries; the export's comment names the library.
- **nachtgestirn's `sunDirection` is `sunDirectionFromMoon`** (Daniel, 2026-12-05, Q-106): renamed outright, and no
  name is kept as deprecated before anything is published.

## 2026-11-29

- **Q-69**: deep twilight's fix is the multiple-scattering table summed over 120 directions crowded at the limb for
  each height, not the "8 by 16 at the horizon" first approved: that one was right on the ground only. Within 0.05
  stops of a converged sum from the ground to orbit (dk-060).
- **Q-80**: the site's ramp over the day is off by default in every figure; it stays as the switch in dk Fig. 1 and as
  the grading figure's preset. The libraries never had one.
- **Q-81**: the default air is a clear day, aerosol optical depth 0.05, with OPAC's clean continental particles.
- **Q-77**: the clouds' tile is 32 km by default and configurable from 16 km; "read twice" from quality "high" on.
- **Q-72, Q-37**: four star tiers (to 7, 9.5, 11.5, all), the fourth never fetched by default; they are published.
- **Nothing goes to npm before the chapters and the clouds are refined.** 1.0.0 of every package is published in M7,
  after M6's chapter work and reviews, never earlier for a single package that happens to be frozen.
- **Q-62**: gw Fig. 11 and gw Fig. 12 stay. They are the tools for designing clouds and making presets. M6 refines
  them and keeps them as designers for others, perhaps as one figure with a choice of cloud type (gw-114).
- **The stars' limiting magnitude is always the camera's**, from its exposure and field, with night vision on or off:
  a camera set up like the eye is the eye, and one rule is enough (sh-073). At night at wide fields the deep tiers
  show, so their cost matters (sh-077).
- **Stars as quads wait for the reference pictures** (Q-35). Daniel likes the quads and doubts their fill rate and
  blending. Until the check is in, the compute path stays, and the Milky Way stays in the stars' pass: moving it into
  the sky's pass (sh-074) only pays once the stars no longer run per pixel.
- **Q-22**: the stray `packages/nachtgestirn/src/orientation.d.ts` is deleted, by Daniel (sz-054).
- **Q-23**: Claude may edit `site/src/components/sternzeit/tables.ts`. Done the same day: the event functions' rows
  show their dates in UTC, an eclipse's contacts one a row.
- **Q-26**: twilight keeps its definition at height, counted from the horizontal; the chapter says in one sentence that
  it is defined for the ground.
- **Q-24**: sz Fig. 4 introduces the observer's frame and nothing else: no refraction, no height, the true altitude
  over the horizontal. A figure that introduces a concept shows that concept; the details come in later figures, a
  step at a time.
- **Q-25**: sz Fig. 11 shows the Moon's altitude above the visible horizon, so it stays positive in orbit.
- **Q-27**: the chapter's experiments do not set sea level but a few meters. Set to 5 m: at 10 m Tromsø's first
  sunrise of the year comes within 0.005° of the horizon, at 1 m its last night of midnight sun does.
- **Q-28**: Earth's geometric albedo is 0.434 in nachtgestirn too, the more correct value (ng-045).
- **Q-29**: the solar eclipse's angle is `zenithPositionAngle` (sz-050).
- **Q-30**: `transit` stays the crossing of the meridian, the astronomical term (sz-053).
- **Q-31**: `earth.airPressureRatio` and `PRESSURE_SCALE_HEIGHT_M` are removed. They fed refraction until it took
  the standard atmosphere's density, and had no caller since (sz-053).
- **Q-32**: rundbild provides the maps a physically based renderer needs; what an engine's rough metal does is the
  engine's. Multiple scattering is an optional variant of the lighting snippet, from the same two maps (rb-040).
- **Q-33**: diffuse light both ways, the nine coefficients and an irradiance cube map, with a passage on when to pick
  which (rb-044, rbc-011). rb Fig. 2 is to be rethought: Daniel does not like it, and its 3D displays are slow
  (rbc-012).
- **Q-34**: `FRAME.md` describes the default finish as built; white balance and night vision stay options (hd-048).
- **Q-35**: the quads are dropped; they were meant as a reference measure only. Today's compute pass stays for the
  bright stars. Next, measured: the deep stars without global atomics, binned by tile with sums in workgroup memory,
  or by subgroup reductions (sh-077).
- **Q-36**: the star tiers' four choices stand as built (sh-071).
- **Q-37, not closed**: no publishing of the tier files before Daniel has seen them on the site.
- **Q-10**: bringing each package's decisions when its freeze starts is Claude's process; nothing to decide.
- **Q-38**: height stays in sternzeit's chapter. The rail mutes it while the figure in view ignores it, and it can
  still be changed (site-037).
- **Q-39**: the rail's model for settings is agreed, kept simple: a figure's element names what it reads and what it
  sets in an attribute, one small function in the rail does the rest. A setting is live while at least one figure
  visible on screen reads it, and muted otherwise. No machinery out of proportion; the site's and
  the chapters' code stays lean.
- **Feedback on figures comes in M6**, when the chapters are reconsidered: Daniel will switch, replace and modify
  some. Until then only what a library must offer for a figure is worth saying early, before its API is frozen.
- **Hardening follows each freeze**, it does not wait for M5: once a package's API is frozen, its quality, state of
  the art and tests are done, in parallel with the other packages' freezes. A state of the art finding that would
  break the API is wanted before 1.0, not after. Started with helldunkel the same day.
- **Q-44**: a single sky pass keeps a fixed exposure by default, the camera's EV100. `autoExposure` stays as a
  fallback one asks for, for display output, with compensation and a range. The ramp's keys and tints leave the pass.
- **Q-47**: figure-only things leave dunstkreis' public API, the osgHimmel and RGB models included, but two stay
  because others will use them: the ground grid, and the debug overlay under a better name, the sky grid, with finer
  lines when zoomed in. Heights are clamped inside the library where a function needs it; the helper for callers goes.
- **Q-57**: no light from the night sky on the ground: a millilux is not worth a concept, and an application that
  wants a lit night ground adds its own light. The Moon's light on the ground stays planned (co-003).
- **Questions are cards.** Daniel, overwhelmed by details and choices in the chat: each question gets one card on
  `/leitstand` (a file in `questions/`) with the same layout: what is asked, the recommendation, where to look, the
  pictures, the report behind it. The chat is for feedback and for pointing him to a card or a report, not for the
  details. A question about the look is "being prepared" until its pictures exist.
- **Open questions get a number** in `REVIEW-QUEUE.md` the moment they come up, so Daniel can answer by number.
- **The Milky Way's map leaves npm** (Q-86, Q-75): NASA's Milky Way map leaves the npm package for the assets repository, and the swap's cells table goes with it, beside the star tiers. Daniel: a meaningful night sky needs the fetched stars anyway. Nothing derived from ESA's data ships in the MIT package; out of the box it draws Yale's stars (sh-100).
- **Q-89**: Earth's geometric albedo is 0.242 (built; the card said 0.24, the paper gives three digits), not the fact sheet's 0.434 of Q-28: that number is one spacecraft's view at
  58° carried to full phase by a model with an azimuth flipped by 180° (Robinson). The Moon's night side is 0.85 stops
  dimmer. To be documented where the constant lives and in both chapters (ng-049).
- **Q-90** (reopened as Q-99: it puts the photographed eclipse of 2008 two stops off): the totally eclipsed Moon is two stops darker by default, magnitude -1.7 and -1.2 for the two eclipses checked,
  inside what is observed; one default umbra in place of two (ng-051).

## 2026-11-28

- **Stars, the last two choices of the design** (Q-21): variable stars stand at their catalog median, real
  variability is a later feature; the Milky Way's total light is kept right for every tier, after a fact check of
  the calibration's anchor, and judged by Daniel on pictures.
- **sternzeit gets a "What it costs" section and no end showcase** (Q-14). It shows that the computations are very
  fast with a simple benchmark, by body (the Sun, the Moon and the like), not dozens of rows.

- **The star tiers are cut at V 8.0, 10.0 and 11.5** (Q-21): 45,968 stars, what the eye sees with a margin;
  357,479, what a wide view on a 4K screen can show; 1,500,622, for zooming in. Tycho-2's stars beyond 11.5 are
  left out.

- **How clouds update over frames, the direction**: shape, distance field and light are separate classes with
  their own triggers, so a moving Sun redoes only the light; wind is an offset, not a rebuild; liveliness comes
  from detail animated in the march; change is prepared in increments and swapped or blended; the application
  gives a budget, zero for static clouds. Most applications have nearly static clouds, the showcase moves them.
  The research `reviews/2026-11-28-cloud-updates-research.md` checks this against the code and the literature.

- **The stars with the Milky Way are the quality bar**: as they look today they may get faster, never worse. So
  reference pictures come first, every step is compared against them, and a cheaper path is a lower tier the
  user chooses, not a change of the default look.

- **The API conventions' open choices** (Q-19): internals and research helpers are not exported at all; no
  re-exports of another package's snippets or functions, the `hz` source excepted; `update(params, encoder?)` in
  every package; light is RGB in lux everywhere. The six further choices stand as `API.md` recommends them
  (targets as a texture or a view with its size, true directions, four quality levels, refreshed data as a minor
  release, the air in dunstkreis, both schemes for precise and approximate): confirmed by Daniel one by one the
  same evening, but for the directions, where the rule was reworded: only a pass that draws a body at its place
  refracts, a pass that only lights by a direction takes it as given.

- **One version for all seven packages** (Q-12), released together.
- **The camera, the lights and the timer are a neutral shared source**, prefix `hz`, in `reisszeug`, inlined into
  every package and not renamed; no core package, and not dunstkreis' (Q-18, fam-020).
- **Exposure lives on the GPU from the start** (Q-18): one float in the camera, read by every pass, written by a
  buffer copy. Passes never meter. dunstkreis' analytic value costs no pass; helldunkel's image meter is the
  option for clouds and scenes, off by default and held to a budget of some 0.02 ms. An application with its own
  exposure writes the float.
  The entry point's default is dunstkreis' analytic value; a single pass keeps a fixed exposure.

- **The hero's hand-tuned cloud light goes** (Q-15): one physically lit path, as in the gewoelk chapter (co-003).
- **The API reference** (Q-13) is whatever is fastest and current practice, Claude's choice: TypeDoc to Markdown
  into the site, one page per package entry, generated at build; and a report of each package's public surface
  kept in the repository, so a change of the frozen API shows in a diff.

- **The frame contract, three of its open choices** (Q-18): the camera and the lights are the two public, frozen
  uniform layouts; the Sun's disc is clamped at twice the display's headroom by default; `discAlpha` is dropped.
  Open: who owns the camera struct (a core package was asked about), and auto exposure without a readback.

- **All stars from Tycho-2** (Q-11, sh-062): one source with its first supplement, cut by magnitude into three
  tiers that add up. Yale and the Hipparcos file leave, and this replaces the earlier decision to ship Yale
  unaltered. The star files are not MIT: they keep ESA's CC BY-NC 3.0 IGO and live outside the MIT package, in
  the assets releases, with ESA's credit.
  Yale's catalog stays as the fallback for commercial use, read at load from its unaltered file (sh-057). No
  letter to ESA for now: Daniel takes the license question up again after the release. The README documents
  the way for commercial users.

- **Timing by a shared timer** (Q-07, fam-018): `timing: true` or a `Timer` from `createTimer(device)` on every
  pass, the helper inlined from `reisszeug` and exported by every package under one structural type, so a host
  application times its whole frame, its own passes included; `pass.report()` for memory, resources, rebuilds and
  counts.
- **God rays and adaptive stride leave gewoelk** (Q-09), and **one `createClouds`** serves both cloud models with
  the same `update` and `encode`.
- **Contrails are reworked** as a trail map inside the high sheet, after the sheet's own performance work; cut
  from 1.0 if the rework misses the budget (Q-20, gw-091).
- **Code that exists only for figures is cleaned up** as the audit of 2026-11-28 proposes: moved to the site, a
  subpath or a variant where a figure needs it, dropped where nothing does.
- **The chapters' benchmarks are rerun when the chapters are set**, not now. A rerun of 2026-11-28 under some 12 %
  of foreign GPU load agreed with the numbers of 2026-11-21 within 15 %; its files were not kept.

- **The Yale catalog goes out unaltered** (Q-11): the original file and its ReadMe ship, with credit, and whatever
  the stars pass needs is derived from it by our scripts. No derived file of it is published by us.

- **One report from every pass, built to benchmark** (Q-07, fam-018): the pass owns its time queries, timing is
  off by default and changes no shader, and one helper in `reisszeug` measures time and resources and shapes the
  report. No device asks for "timestamp-query" unless it benchmarks, since the feature alone changes performance
  on some machines.

- **Extras must be really cheap, or they are not in 1.0**: contrails, rainbows and their like (the cloud corona, god
  rays, later halos and birds) are added only if they cost next to nothing when on, nothing when off, and need few
  resources. Contrails as they are do not satisfy Daniel and need a rework first. An audit of what each costs today
  is `reviews/2026-11-28-gewoelk-extras-cost.md`; see gw-090, gw-091.

- **gewoelk's old sheets go** (Q-09, first part): the first cirrus (`SheetParams`, `DEFAULT_SHEET`, the fibers in
  `sheet.wgsl`, each weather's `sheet`), which Daniel rejected on 2026-11-22 and the baked high sheet replaced.

- **Constellation lines stay in the stars pass** (Q-08, option 1), on two conditions: switched off they cost
  nothing, no buffers, no pipeline, no code in the compiled shader; and the stars' technique is never shaped by
  them, the lines only fit on top of what the stars need anyway. The lines are light in the sky, not an overlay:
  bent and colored by the air like the stars, and taken through the same white balance and tone curve, so they look
  as if they were there. They are therefore part of the stars' layer in scene output too.

- **The three packaging rules** (fam-014 to fam-016): declarations for the WGSL chunks, module-level work made lazy
  so one small import tree-shakes, WGSL comments stripped at build time. With these, fam-001 to fam-017 are all
  approved; only the report's shape (fam-018) is open.

- **Tone curve ids and one `hdToneMap` exported once by helldunkel** (fam-010).
- **Tables and grids rebuild past a tolerance** (fam-012), and the tolerance is configurable in each package, so a
  chapter's figure can set it as it needs: zero where a figure shows the table itself change, wider elsewhere.

- **Every package reports about itself through one interface** (fam-013, widened by Daniel): memory held, and a
  debug report in the same shape everywhere. The shape is proposed in fam-018, to be approved with `API.md`.

- **One quality vocabulary in every package** (fam-009), **one camera helper in the library** (fam-011), and **one
  vocabulary for glows** (fam-017), all approved.

- **Two `encode` calls before one submit both keep their settings** (fam-006): no `queue.writeBuffer` inside `encode`.
- **One name per concept across packages** (fam-007): `ev100FromLuminance`, `liftedDirection`, the white balance
  builders and appliers, and whatever else names one thing twice.
- **Angles in degrees, and the unit in the name** (fam-008), in every public type.

- **Everything specific to a pass stays internal, useful shader fragments are exported** (fam-003): uniform packers
  and sizes, sub-pass uniforms and layouts are not public; a snippet's own input struct and the function that fills
  it are, since the snippet is useless without them.
- **One set of option names with one default each across packages** (fam-004), and **one lifecycle** (fam-005):
  async `create*`, `update(params, encoder?)`, `encode(encoder, target, inputs?)`, `destroy()`. "Unify that."

- **What a package publishes of its shaders** (fam-001, fam-002, "go"): binding-free snippets only, through a
  `./wgsl` subpath in every GPU package, and no `wgsl` namespace on the main entry. Pass shaders, their bindings and
  overrides are internal. The file names draw the line already: a `.comp.wgsl` is a pass and is never exported.
  Not decided with it: whether a package may re-export another package's snippets (`API.md`, open choice 2).

- **Bloom is removed entirely**, from helldunkel, the frame's finish, the tiers and the chapters. Every source in a
  sky bright enough to glow is known and has its own exact glow (veil, aureole, corona, a star's spread); bloom is
  the stand-in of a renderer that does not know its sources, and glow on an engine's geometry is the engine's. An
  HDR display does not replace the veil: it shows the Sun at about a millionth of its luminance. Do not bring bloom
  back.

- **Performance and quality presets in every package**, in the same words, as sternzeit has precise and approximate
  (fam-009). The names are `API.md`'s rule F1, still to be approved with it.
- **A small Moon is drawn as a small disc only**: the pass covers the disc's bounding box, not the frame (co-012).
- **Glows are sorted by where the light is scattered** (Daniel's question, checked in the code the same day): in the
  air, the aureole and the solar corona, dunstkreis; in clouds, rain and ice, the corona, rainbows and halos, gewoelk;
  in the eye or the lens, the veil, helldunkel, applied once in the finish, over everything, for every
  bright source. A star's point spread stays where stars are drawn, with helldunkel's function. Approved (Q-20).
- **The more correct term wins, in general**: names follow the literature's terms, each word for one thing.
  sternenheer's star `halo` gives the word back to the ice halos; Daniel left the new name open ("glow, if
  preferable"). Claude's choice, his to veto: `spread`, after the point spread function, which is what the pass
  draws (a Moffat profile, astronomy's model of a star's image). "Glow" is no term of the field (fam-017).

- **What the budget means** (Q-05): continuous rendering in steady state, measured after a short warm-up. As an
  orientation on Daniel's device (RX 7900 XT, 2560x1440): the sparse sky in at most 1 ms, and its small parts far
  below that, some 0.05 ms for a Moon of 8 pixels or for the stars, so that an application keeps most of its frame
  for other things. Computing tables and maps should be fast too, but is not assumed to happen every frame. The aim
  behind it: applications get the whole range from performance to quality, correctness and completeness, and
  choose their place on it.

- **`output: "display" | "scene"` on every pass, and one `display` option group** in place of `toneMap`, `headroom`,
  `dither`, `whiteBalance` (Q-04). The default is "display", for now: one package alone then draws a finished
  picture; whoever composes sets "scene", and the entry point does so itself. Daniel may revisit the default.

- **No third cloud model** (Q-06): the two models cover more weather scenarios, and each weather or kind of cloud
  may bring its own sampling, the resolution of its maps and its march: a dense deck needs other sampling than small
  puffs. The fast tier is then a quality level and the kinds' own sampling, not a separate path. Daniel was not
  sure of the details; to be worked out in gewoelk's freeze (gw-086).

- **One consolidated, simple entry point for everything the libraries do** (Q-02): something like an environment
  pass, a sky pass or a himmelszelt renderer, so that a composite package can follow later. Its design is worked out
  on the moep page first; its name and whether and how it is published are decided later. Note for the naming:
  dunstkreis already has `createSkyPass`.

- **16-bit floats inside a frame** (Q-03): layers between passes are pre-exposed scene-linear rgba16float, the final
  output rgba8 or a float canvas for HDR. Resource awareness is a goal in itself. A precise mode (rgba32float,
  unexposed) may stay as an option where it makes a visible or measurable difference, as precise and approximate
  do elsewhere. Smaller formats were asked about: none below 16 bits is a storage format for compute passes in
  core WebGPU, see co-027.

- **The roadmap's order stands as written** (Q-01): measure and agree, freeze the APIs, compose, weather, harden,
  chapters, release.

- **The leitstand lives in the repo**, as `leitstand/`, not in a folder beside it: one place, tasks next to the code,
  and the overview page reads only repo files. Named after an observatory's control room.
- **The overview is the page `/leitstand`** of `pnpm dev`, never built or published.
- **Claude may commit changes that touch only `leitstand/`** without asking. Everything else still needs approval in
  the moment.
- **`PLAN.md` and `himmelszelt.todo.md` are retired** into the task files.
- **Agents**: Opus 5.5 at medium effort by default; Fable 5.2 at medium for hard problems and state of the art checks.
- **Scope of 1.0**: every `@himmelszelt/*` library at 1.0.0 and every chapter published, each against the eighteen
  criteria in `README.md`, the last of them Daniel's own peer review of each chapter.
- **Two reference integrations** with all basics on, one ray marched and one rasterized, on the moep page for now; the
  landing page is redesigned later and moep removed.
- **The libraries scale both ways**: a sparse tier (air, one cloud layer plus cirrus, stars, a small Moon) hoped for
  under a millisecond at 1440p, and a full simulation from the same packages.
