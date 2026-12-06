# family tasks

Rules that span the packages: findings that two or more of the reviews of 2026-11-28 made independently. Each is
decided once, written into `API.md` (co-005), and then applied by the task named in each package's file.

## API

- [x] **fam-001** [P0] `./wgsl` exports binding-free snippets only; pass shaders, bind group layouts and overrides stay internal
      Done 2026-11-28, in all six GPU packages; GPU tests green (hd 27, rb 36, dk 100, gw 56, sh 35, ng 29).
      Found in dunstkreis (15 internal shaders public), helldunkel, rundbild. Public bindings would freeze at 1.0.
- [x] **fam-002** [P0] Every GPU package has a `./wgsl` subpath and no `wgsl` namespace on the main entry
      Done 2026-11-28, in all six GPU packages; GPU tests green (hd 27, rb 36, dk 100, gw 56, sh 35, ng 29).
      dunstkreis, helldunkel and rundbild export both (corrected by `API.md`'s reading of the code); gewoelk,
      sternenheer and nachtgestirn only the namespace, which pulls every shader string into CPU-only imports.
- [ ] **fam-003** [P0] Uniform packers and sizes are internal: `paramsData`, `tablesData`, `PARAMS_SIZE`, sub-pass `.uniforms`
      Mostly done 2026-11-28: see gw-007, ng-002, sh-003 for what stayed public; gw-008 (`createLayerMarch`,
      `createHighSheet`) is untouched.
      Found in sternenheer, nachtgestirn, gewoelk; some are typed by unexported types.
- [ ] **fam-004** [P0] One set of option names with one default each across packages: `format`, `background`, `ev100`, `dither`, display
      Today `toneMap`, `format` and `background` default differently in nachtgestirn than in the others, `ev100` is
      14 everywhere but -6 in sternenheer, and dunstkreis' `dither` differs between TS and WGSL.
- [ ] **fam-005** [P0] One lifecycle: async `create*`, `update(params, encoder?)`, `encode(encoder, target, inputs?)`, `destroy()`
      sternenheer's `update` only assigns, gewoelk's layered `update` requires the encoder, dunstkreis' `encode` takes
      no `timestampWrites`, some rundbild passes lack `destroy`.
- [ ] **fam-006** [P0] Two `encode` calls before one submit must both keep their settings: no `queue.writeBuffer` inside `encode`
      Found in helldunkel (meter), rundbild (blend), sternenheer; it breaks cube faces and stereo silently.
- [ ] **fam-007** [P0] One name per concept across packages: `ev100FromLuminance`, `liftedDirection`, white balance builders and appliers
      nachtgestirn's `ev100ForLuminance` duplicates helldunkel's; `liftedDirection` has two signatures; helldunkel's
      white balance names are inverted between TS and WGSL.
      Partly done 2026-11-28 (54f4732): white balance (hd-002) and `ev100FromLuminance` in nachtgestirn, kept as
      its own function since it floors at 1e-6 where helldunkel's returns -Infinity. Left: `liftedDirection`, a
      table lookup in dunstkreis and a bisection over a callback in nachtgestirn, not a rename (ng-004).
- [ ] **fam-008** [P1] Angles in degrees and distances in the unit the name says, in every public type
      nachtgestirn's `RefractionTable` is in radians; sternzeit's review lists `heightM` against `observerHeightM`.
      Decided 2026-11-29: TypeScript takes degrees, WGSL snippets take radians, their parameter's name or doc
      saying so; shader trigonometry takes radians and a conversion per pixel is waste.
- [ ] **fam-009** [P1] Quality has the same words in every package: a level, or dials that the level sets
      gewoelk alone has three systems; sternenheer and nachtgestirn have loose dials, dunstkreis none.
- [x] **fam-010** [P1] Tone curve ids exported once by helldunkel, with `hdToneMap(exposed, curve, headroom)`
      Done 2026-11-28 (54f4732): 13 id maps use `TONE_CURVE_IDS`, 13 WGSL switches use `hdToneMap`; `dkToneMap`, `gwToneMap`, `ngToneMap`, `shToneMap` are gone. Pictures bitwise equal except AgX, off by 3e-6 at most. An invalid curve name now fails at pipeline creation where it fell back to neutral.
      The id map is copied 13 times and the WGSL switch about 14 times across the repo.
- [ ] **fam-011** [P1] One camera helper in the library: the site carries five copies of an inverse view-projection builder
- [x] **fam-017** [P1] One vocabulary for glows across packages, options and chapters, and no word used for two things
      Aureole: the air's forward scattering round the Sun (dunstkreis). Solar corona: the Sun's own, in an eclipse
      (dunstkreis). Corona: diffraction in cloud droplets (gewoelk). Halo: refraction in ice crystals (gewoelk,
      planned). Veil: scattering in the eye or lens (helldunkel). No bloom: removed on 2026-11-28.
      Clash today: sternenheer calls a bright star's spread light `halo` (eight files), which gewoelk's ice halos
      need. Decided 2026-11-28: rename it, the more correct term wins: `spread`, after the point spread function
      (`halo` to `spread`, `HaloLevel` to `SpreadLevel`, `haloWeights` to `spreadWeights`), the chapter with it.
      The veil's full term is veiling glare (CIE): the option stays `veil`, its docs say so. Write the vocabulary
      into `API.md` B and the site's glossary.
      Renamed 2026-11-28 (6b5980b): sternenheer's package, its 18 site components and its chapter say `spread`
      (`SpreadLevel`, `spreadWeights`, `StarsParams.spread`). Left: the vocabulary in `API.md` B and the glossary
      (fam-019), a comment in helldunkel's `tonemap.wgsl:49`, the bench row's name (sh-036).
- [ ] **fam-019** [P2] Write the glow vocabulary into `API.md` B and the site's glossary

- [ ] **fam-020** [P0] The shared source `hz` in `reisszeug`: camera and lights layouts with their packers, and the timer, not renamed per package
      Decided 2026-11-28. Every GPU package exports the same `hz` snippet from `./wgsl` and the same packer and
      `createTimer`; a composer includes the snippet once. Replaces dunstkreis' `camera.wgsl` as the owner.
      Built 2026-11-29: `reisszeug/hz.wgsl` and `hz.ts`, 7 tests in dunstkreis. Left: each package adopts it in its freeze; `createTimer`. Report: `reviews/2026-11-29-hz-source.md`.

## Scalable

- [ ] **fam-012** [P1] Tables and grids rebuild past a tolerance, not on any float change of the Sun, the height or the clock
      dunstkreis' sky view and gewoelk's voxel light grid rebuild every frame under a running clock. Decided
      2026-11-28: the tolerance is an option of the package with a sensible default, in the input's own unit (degrees
      for the Sun, meters or a ratio for the height), 0 for exact; the chapters set it per figure. `report().rebuilt`
      shows its effect (fam-018).
- [ ] **fam-013** [P1] Every pass reports `memoryBytes`, and creates optional resources only when their feature is on
- [ ] **fam-018** [P1] One report in the same shape from every pass: memory, what was rebuilt, GPU time per stage, counts
      Asked for by Daniel on 2026-11-28 with fam-013. Proposed: `pass.report()` returns `{ memoryBytes, resources:
      [{ name, bytes, format, size }], rebuilt: string[], timings?: Record<string, number>, counts?: Record<string,
      number> }`. `rebuilt` is what the last `update` made anew (FRAME.md R11.2); `timings` are milliseconds on the
      GPU's clock per stage of the last frame, there only when the pass was created with `timing: true` and the
      device has "timestamp-query", the pass owning its query set, so no caller wires one; `counts` are a package's
      own (stars drawn, march steps). Today: gewoelk alone has `memoryBytes`, sternenheer an `inspect` of its own,
      four packages take a caller's `timestampWrites`, dunstkreis none. No shared package: each declares the same
      structural type, the timing helper lives in `reisszeug` and is inlined. The entry point sums the reports.
      Daniel, 2026-11-28: yes to one report, wanted as something like a performance benchmark. The pass owns its
      time queries. Timing is off by default and never touches a shader. A device made with "timestamp-query"
      already runs differently on some machines, so no device asks for the feature unless it benchmarks (site-031).
      One helper measures time and resources and shapes the report, as he built in an earlier project of his:
      in `reisszeug`, inlined. Open: whether the runner that repeats frames and takes medians ships in the
      packages or stays on the site (Q-07).
      Daniel, later: consolidate, and the report must work in other applications, not only on the site. Proposed:
      `timing?: true | Timer` on every pass. `true`: the pass times itself. A `Timer` from `createTimer(device)`,
      the same inlined helper exported by every package under one structural type: one query set, one resolve and
      one readback a frame for all passes, also the host's own (`timer.writes("my scene")`), with median and
      spread over the last N frames. `report()` on a pass keeps memory, resources, rebuilt and counts, which need
      no feature. Limits to state in the report: the host must ask for "timestamp-query" itself, and browsers
      round timestamps to 0.1 ms unless a developer flag is set.

## npm

- [x] **fam-014** [P0] Declarations for the WGSL chunks: seven `.d.ts` files import chunks that have none, so `wgsl.*` is `any`
      Done 2026-11-28 (551cacb): in a declaration a `.wgsl` import resolves to a string declaration, so no d.ts imports a chunk; `tests/dist-types.spec.ts` in every package typechecks a consumer of every entry with `skipLibCheck: false`.
      TS7016 for strict consumers without `skipLibCheck`. Found by the release audit and the sternenheer review.
- [ ] **fam-015** [P1] Module-level work made lazy or pure, so one small import tree-shakes: 85 kB in gewoelk, 25 kB in nachtgestirn
- [ ] **fam-016** [P2] Strip WGSL comments at build time: 16 to 29 % of each dist
- [ ] **fam-021** [P1] `API.md` and `FRAME.md` describe the state before the freezes in their "Today:" lines; A1 still allows sternzeit only `.` and `./approx` (sz-074 gave it a subpath per namespace), D5 and F2 lack the wording dk-068 and dk-059 prepared, R7.3 is not reworded (hd-061). Bring both files to today; A1 and R7.3 need the owner's word (`reviews/2026-12-06-library-sync-audit.md`)
- [ ] **fam-022** [P1] The configurator's work tree (`work/configurator`, 45 behind main) still passes `sunDirection` to the Moon pass (`site/src/lib/himmel/himmel.ts:323`): rename to `sunDirectionFromMoon` when it is rebased (Q-106)
- [ ] **fam-023** [P2] fam-003 to fam-009 carry "Today" notes about the six frozen libraries that no longer hold; reword them to what is left, gewoelk
- [x] **fam-024** [P0] Dirty state and `prepare()` as one rule in all packages (Q-129, open): `update` marks, `encode` resolves, `prepare()` resolves ahead, `dirty` reports; E1 and E2 of `API.md` reworded; takes in sh-056 and Q-127
      Built and merged 2026-12-06 (Q-135) in sternenheer, nachtgestirn, dunstkreis; helldunkel and rundbild are never dirty. Left: gewoelk, with its freeze pass 4 (gw-015)
- [ ] **fam-025** [P1] Docs without exact measurements (Daniel, 2026-12-06): sweep every README and JSDoc for measured sizes and timings (some 45 in the READMEs: rundbild 18, nachtgestirn 10, dunstkreis 9, sternenheer 6) and say them as orders of magnitude or rough ratios; sternzeit's is done. After fam-024, which edits the same READMEs. Chapters: ask first
- [ ] **fam-026** [P0] Code complexity, library by library (Daniel, 2026-12-06: the next session's first task). Measure first, then reduce. Metrics over every package's TypeScript and WGSL: cyclomatic complexity (McCabe), nesting depth, function and file length, parameters a function, bindings a shader and a bind group, entries of a pass' options, blank lines per code line. One rerunnable script, a table by package and the worst twenty places. His suspicions, to be tested and not assumed: shaders with ten and more bindings; passes that can do everything at once instead of being modular and extensible; it may all be legitimate. His wish besides: more blank lines that group code by meaning. Order: the settled libraries first (sternzeit, nachtgestirn, sternenheer, then helldunkel, rundbild, dunstkreis), gewoelk last, once it is clear what it shall do (gw-140). Every library change needs his ok.
      Scope set by Daniel, 2026-12-06: the metrics find outliers and code smells, nothing else: no blanket rules (no maximum of parameters or nesting), no thresholds, no lint rule. Before 1.0 only very obvious fixes and issues are found and mended; features and a running whole come first, and passes that do too much (his suspicion, gewoelk most of all) may wait for 1.1.
