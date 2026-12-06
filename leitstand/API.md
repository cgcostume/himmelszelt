# API conventions

Draft of 2026-11-28 for Daniel's approval (co-005). "Must" binds every `@himmelszelt/*` package before its API is
frozen; "should" holds unless a package states why not. How passes compose in a frame (camera, exposure, formats,
alpha, depth, order, the finish) is `FRAME.md`'s. File:line references are to the code of 2026-11-28; where code and
review disagree, the code is quoted. "Proposed here" marks a rule no review asked for.

## 1. Purpose and principles

The packages grew apart: one option has several names and defaults, lifecycles differ, internals are public. This
fixes one convention per question, so that learning one package teaches the others and each freezes its 1.0 surface
against a written rule. The rules are guidelines (Daniel, 2026-12-06): where one does not fit a package, the package
departs from it, says why, and the rule is reworded; none is closed to reconsidering. The rules follow from:

1. **Independent packages.** Plain inputs (numbers, vectors, matrices, textures), no runtime dependency between
   packages; a piece another package owns is inlined at build time, never imported at runtime (CLAUDE.md).
2. **Plain functions and factories**, no class hierarchy, no hidden global state (CLAUDE.md, "Dropped from the port").
3. **Simple, with easy and reasonable defaults**: every option and param can be omitted and gives a physical result.
4. **Physical units**, stated in the name or implied by the quantity, the same in every package.
5. **Precise and approximate variants as pairs**, with the same signature (CLAUDE.md).
6. **Scalable from sparse to full**: one vocabulary for quality, the sparse tier as cheap as the decision of 2026-11-28
   asks (DECISIONS.md).
7. **Resource aware**: create only what is used, rebuild only what changed, report what is held (DECISIONS.md, Q-03).

## 2. Rules

Package abbreviations: sz sternzeit, hd helldunkel, rb rundbild, dk dunstkreis, gw gewoelk, sh sternenheer,
ng nachtgestirn.

### A. Packaging

- **A1. Entry points.** A GPU package must export `.` (TypeScript API: factories, CPU functions, types, constants) and
  `./wgsl` (WGSL snippets as strings); a package of pure functions (sz) may export one subpath per namespace, each the same
  object as the entry's, so one namespace stays small with every bundler (Q-123). No other subpath without an owner's
  decision (open choice 1). Today: `./wgsl` exists in dk, hd, rb; gw, sh, ng have none (package.json `exports`). Task: fam-002.
- **A2. No WGSL on the main entry.** `.` must not re-export the `wgsl` namespace. Today: all six GPU packages do (dk
  index.ts:152, hd :66, rb :32, gw :106, sh :93, ng :56). family.md says only dk exports both; hd and rb do too. Task:
  fam-002, dk-002.
- **A3. `./wgsl` is binding-free.** A public snippet must declare no `@group`/`@binding`, no entry point, and no
  `override` other than ones listed in its JSDoc as frozen, whose WGSL default must equal the TS default (D6). Pass
  shaders, output declarations and bind group layouts are internal. Today: public pass shaders in dk (15,
  wgsl/index.ts:63-89, plus `skyOutput`, `skyCubeOutput`), hd (`meter`, `meterSource`; the bloom strings went with
  the bloom pass on 2026-11-28), rb
  (`bc6h`, `environment`, `irradiance`, `panoramaPass`, `panoramaOutput`, `cubeOutput`), gw (14, wgsl/index.ts:44-65),
  sh (`bin`, `compose`, `halo`, `lines`, `starsOutput`), ng (`moon`, `mips`, `bc1`, `relief`, `moonOutput`). Task:
  fam-001, dk-001, hd-001, rb-001, gw-009. Done 2026-11-28 (c15a372): every GPU package has a `./wgsl` subpath with
  binding-free snippets only, and no `wgsl` namespace on its main entry (A2).
- **A4. Own prefix only.** `./wgsl` must export only identifiers under the package's own prefix (B6). A snippet that
  needs another package's chunk inlines it renamed under its own prefix, as reisszeug's are (needs `prefixed` to rename
  a foreign prefix: proposed here). Today: dk re-exports hd's `glare`, `tonemap`, `vision`, `whitebalance` and rb's
  `cube` verbatim (wgsl/index.ts:57-58); gw (:39-40), sh (:19-20), ng (:29-30) re-export dk's and hd's; concatenated
  with the owner's own they declare twice. Task: rb-021, sh-030, hd-025, dk-008 (open choice 2).
- **A5. TS re-exports are types only.** A package may re-export another's types its options need (`ToneCurve`,
  `WhiteBalance`), never its values. Today: dk re-exports hd's `ev100FromLuminance`, `exposureFromEV100`,
  `NO_WHITE_BALANCE`, `whiteBalance` (index.ts:43-47). Task: dk-008.
- **A6. Internals stay internal.** Not exported: packers and byte sizes of a pass's own uniforms, bind group layouts,
  pass shader strings, override names of pass shaders, sub-passes, sample counts of internal tables. Exception: a block
  a public snippet takes as input is public ABI and frozen with it (dk `atmosphereUniformData` for `DkAtmosphere`,
  `seeingUniformData` for `DkSeeing`). Debug readers (`readStars`, `inspect`, `timings`) are marked outside the frozen
  surface. Today: gw `PARAMS_SIZE`, `SUNLIGHT_*`, `paramsData`, `sunlightData`, `sunlightRows` (index.ts:8-26),
  `createLayerMarch`, `createHighSheet`; sh `PARAMS_SIZE`, `paramsData`, `halo*`, `deepStarBlocks` (index.ts:81-89),
  `COMPACT_BLOCK_WORDS`, `DEEP_STEPS`, `cellDirection`, `isCompact`, `constellationMask`; ng `PARAMS_SIZE`,
  `paramsData`, `TABLES_SIZE`, `tablesData`, `REFRACTION_SAMPLES`, `UMBRA_SAMPLES` (index.ts:29-53); dk
  `MULTI_SCATTERING_LOG2_OFFSET`, `QualityConstants` with `DK_*` override names. Task: fam-003, gw-007, gw-008, sh-003,
  sh-019, ng-002, dk-015, dk-030.
- **A7. Tree-shakable.** `sideEffects: false` and no work at module scope beyond literals: WGSL compositions
  (`prefixed(...)`, `.join`), tables and asset URLs are built lazily or marked `/* @__PURE__ */`; namespaces are
  `export * as` of a module, not object literals. Today: `sideEffects: false` in all seven; module work costs 85 kB in
  gw and 25 kB in ng; sz builds `flatTable` at load (earth.ts:34) and its five namespaces are object literals
  (index.ts:53-147). Task: fam-015, rel-012, rel-013, rel-014, sz-008, sz-032, sh-053, ng-040.
- **A8. Declarations resolve.** Every `.d.ts` in `dist` must typecheck with `skipLibCheck: false`; WGSL chunks get
  declarations, so `wgsl.*` is `string`. Today: gw dist/index.d.ts:1 imports `./voxel.comp-*.js`, which has none; so do
  dk, hd, ng, rb, sh. WGSL comments should be stripped in `dist`. Task: fam-014, fam-016, rel-010, rel-011, rel-028,
  sh-052, ng-039.

### B. Names

- **B1. Verbs.** `create<Thing>Pass(device, options?)` is async and makes a pass; `create<Thing>(device, data)` uploads
  data in memory and is sync; `load<Thing>(from?, ...)` fetches, decodes and uploads, async; `read<Thing>()` reads back,
  async. Today: `createGroundGridPass` is sync (dk groundgrid.ts:54, moves to the site); `createLayerMarch` and
  `createHighSheet` lack `Pass` (go internal); Task: dk-007, gw-008.
- **B2. Types.** A pass `<Thing>` has `<Thing>Pass`, `<Thing>PassOptions`, `<Thing>Params`, `<Thing>EncodeOptions`,
  `<Thing>UpdateOptions`. Today: three packages export a bare `EncodeOptions` (gw clouds.ts:136, sh stars.ts:193, ng
  moon.ts:235) that clash in one import; rb `CubeFromPanoramaOptions`, `EnvironmentBlendOptions` lack `Pass`; dk has
  both `AerialPerspectiveOptions` and `AerialPerspectivePassOptions` for two things. Task: proposed here, with each
  package's API task.
- **B3. Constants.** `SCREAMING_SNAKE`; defaults `DEFAULT_<THING>`; preset tables keyed by name (`WEATHER`,
  `CLOUD_TYPES`); asset sets keyed by width `"512"`, `"1k"`, `"2k"`, `"4k"`, `"8k"`. Today: `MILKY_WAY_MAPS` is keyed
  `small`, `large`, `8k` (sh milkyway.ts:188-197), `MOON_MAPS` stops at `"4k"` (ng maps.ts:186). Task: sh-016, ng-009.
- **B4. One meaning per name inside a package.** Options, params and encode options must not share a name with another
  type or meaning. A resource takes the bare noun, a switch or amount a name of its own. Today: sh `faintStars`,
  `deepStars`, `milkyWay`, `constellations` are data as options and numbers as params (stars.ts:27-35, 117-135); ng
  `roughness` is a `GPUTexture` option (moon.ts:38) and a boolean param (moon.ts:205), not in the review; gw, sh, ng
  `background` is a boolean option and a texture in encode options; gw `detail` and `reach` mean three things each.
  Task: sh-001, gw-010, gw-011, gw-012; ng `roughness`: proposed here.
- **B5. One name per concept across packages.**

| Concept | Today | Rule | Task |
|---|---|---|---|
| EV100 from luminance | hd `ev100FromLuminance` (exposure.ts:15, -Infinity at 0); ng `ev100ForLuminance` (orientation.ts:157, floor 1e-6) | `ev100FromLuminance`, one floor | ng-003, hd-008 |
| Refracted direction | dk `liftedDirection(table, direction)` (air.ts:212); ng `liftedDirection(trueDirection, bend)` (orientation.ts:271) | dk's name and shape; ng's internal | ng-004 |
| White balance | TS `whiteBalance` builds (white.ts:87), `applyWhiteBalance` applies (:110); WGSL `hdWhiteBalance` applies (whitebalance.wgsl:18), `hdWhiteBalanceFor`/`By` build (:24, :30) | build `whiteBalance` / `hdWhiteBalanceMatrix`, apply `applyWhiteBalance` / `hdApplyWhiteBalance` | hd-002 |
| No white balance | `NO_WHITE_BALANCE` (dk, gw, sh); ng a literal (moon.ts:293) | `NO_WHITE_BALANCE` | ng-018 |
| Exposure offset | `exposureCompensation` (dk, ng); `starCompensation`, `milkyWayCompensation` plus multipliers (sh); `moonEV100(..., compensation = 1)` (ng orientation.ts:166) | `exposureCompensation` in stops, default 0; parts `<part>Compensation` | sh-002, ng-014 |
| Tone curve ids | the map `{ neutral: 1, ... }` copied 13 times, the WGSL switch about 14 | hd `TONE_CURVE_IDS`, `hdToneMap` | fam-010, hd-003, gw-045 |
| Sun above the air | sh `SUN_ILLUMINANCE` (light.ts:5), ng `SUN_ILLUMINANCE` (orientation.ts:103), dk `solarIlluminance` (model.ts:113), all 128,000 lx | same name, same value where copied | none |
| Moon radius | sz `moon.MEAN_RADIUS_KM` 1737.1 (moon.ts:36); ng `MOON_RADIUS_KM` 1737.4 | 1737.4 (NSSDC) | sz-018 |
| Earthshine | sz `moon.earthshine` relative factor; ng `earthshineIlluminance` lux | different names for different quantities | sz-016 |
| "apparent" | dk `apparentDirection` refracted; sz `earth.apparentAltitude` includes the dip; `stars.apparentPosition` is the mean place | refracted for directions and altitudes, Meeus' for positions | sz-002, sz-003 |
| 3-vectors | sz `Direction`, ng `Vec3`, sh `Rgb`, inline tuples (dk, gw), `ArrayLike<number>` (sh stars.ts:83) | C5, C6 | fam-007 |

- **B6. WGSL prefixes.** Every top-level identifier of a package's WGSL (functions, structs, constants, overrides) must
  carry its prefix: hd `hd`/`Hd`/`HD_`, rb `rb`, dk `dk`, gw `gw`, sh `sh`, ng `ng` (sz has none). reisszeug's `rz`
  chunks are renamed by `prefixed(chunk, "<prefix>")` in each build; generic math (hashes, spirals, sums) lives there.
  Today: compliant, but dk keeps its own `dkHash*` (seeing.wgsl:30-49) and rb's `spiral` duplicates dk's. Task: dk-024,
  rb-013.
- **B7. Pairs.** A precise and an approximate CPU function must have the same signature and documented range. Where a
  whole surface pairs, the approximate one sits under the same name on an `./approx` entry (sz); a single pair uses the
  suffix `Approx` on the same entry (sh color.ts:18, 61). A precise GPU mode is an option, see `FRAME.md`. Today: sz
  pairs by runtime name test only, and approx `viewDistanceWithinAtmosphere` takes other options (earth.ts:226). Task:
  sz-009, sz-022.
- **B8. Argument order.** CPU functions take the context first, then the subject, then an options object:
  `(model, observerHeightM, ...)`, `(time, observer)`, `(table, direction)`. Today: dk has three orders
  (refraction.ts:254, 431, 449, 478). Task: dk-003.

### C. Units and types

- **C1. Angles in degrees** in every public TS field, argument and return value; radians only in WGSL and in TS names
  ending in `Rad`. Today: radians in ng `RefractionTable` (orientation.ts:187-199), hd `MeterFocus` (meter.ts:93-98), dk
  `shimmerScales`, gw sunlight rows and the `apparentElevation` and `sunlightAt` callbacks (clouds.ts:123,
  layered.ts:97); rb is degrees in TS and radians in WGSL, which this rule allows. Task: fam-008, ng-006, hd-010,
  gw-013, rb-012.
- **C2. Lengths carry their unit in the name**, `Km` or `M` (constants `_KM`, `_M`): km for planet, air and cloud
  scales, m for the observer and the scene (`metersPerUnit`). Screen lengths are device pixels, named so (`psfPixels`)
  and scaled by a `pixelRatio` param where a pass has any. Today: gw has five names for a tile length (gw review 3.7);
  sh `constellationWidth`, `constellationGap` unsuffixed, no `pixelRatio`. Task: gw-010, sh-017.
- **C3. Observer height is `observerHeightM`** in every params type and function argument. Why: a params bag also holds
  other heights (`baseKm`, `altitudeKm`, `heightKm`), so a bare `heightM` is ambiguous there, and dk and gw already use
  `observerHeightM` (dk pass.ts:47, gw params.ts:206). `heightM` stays only as a member of a type that is the observer,
  sz `Observer.heightM` (coords.ts:47). Every consumer clamps to `MIN_OBSERVER_HEIGHT_M`, 1 m, as dk's pass does. Today:
  `heightM` arguments in dk `airTable` (air.ts:127), dk seeing.ts, ng `horizonZ` (orientation.ts:304). Task: fam-008,
  dk-003, dk-004.
- **C4. Other units.** Luminance cd/m², illuminance lux, exposure EV100 with K = 12.5 (exposure `1 / (1.2 · 2^EV100)`),
  clocks and durations in seconds with the suffix `S`, speeds `Mps`; any quantity whose unit its name does not imply
  carries a suffix. Today: gw `timeS`, `evolutionEveryS`; sh `time` (stars.ts:108) and dk shimmer `time` are seconds
  unsuffixed; gw `wind`, `highWind`, `billowSpeed` are m/s unsuffixed. Task: gw-014; `timeS`: proposed here.
- **C5. Directions** are ENU unit vectors (x east, y north, z up), typed
  `Vec3 = readonly [x: number, y: number, z: number]`, which each package declares structurally the same (sz keeps
  `Direction` as an alias). Inputs are true, geometric directions; a pass lifts by the air itself. Today: ng `direction`
  is true only with `refraction` (moon.ts:158-160); sh `occluder.direction` is the lifted one (stars.ts:83). Task:
  ng-005, sh-005 (open choice 6).
- **C6. Colors** are linear sRGB (Rec. 709 primaries, D65 white), scene-referred, typed
  `Rgb = readonly [r: number, g: number, b: number]`. A light at the observer is per-channel lux as dk's readbacks
  return it (pass.ts:263). Today: gw `sunIlluminance: Rgb` (params.ts:184); ng `sunIlluminance: number` plus `sunColor`;
  dk `moonIlluminance: number` (pass.ts:92), gw `moonIlluminance: Rgb` (params.ts:197). Task: proposed here (open choice
  9).
- **C7. Time.** sz: a moment is `AstronomicalTime` (UT with its offset); a bare number is a Julian day, in UT only in
  the time conversions, in TT everywhere else and then named `jde`. GPU packages take no calendar time: they take what
  sz derives (directions, `skyRotation`, years since J2000) and a free clock `timeS`. Today: `julianDay` ignores
  `utcOffsetSeconds` (sz time.ts:39); README.md:41 states the rule wrongly. Task: sz-001, sz-010, sz-027.
- **C8. `Float32Array` arguments** hold only matrices, column-major as WGSL reads them (mat4 16 floats, mat3 9 floats:
  `inverseViewProjection`, `skyRotation`, `orientation`, `WhiteBalance`), or bulk data a loader of the same package
  made. Never a packed uniform block of another package. Today: sh `seeing: Float32Array | null` takes dk's
  `seeingUniformData` (stars.ts:104); dk's camera matrix is `ArrayLike<number>` in the ground grid (groundgrid.ts:22).
  The camera itself is `FRAME.md`'s. Task: dk-020; sh `seeing` as a `Seeing` object: proposed here.

### D. Options and params

- **D1. Option or param.** A creation option is what fixes pipelines, layouts, formats, memory or data sets for the
  pass's life (`format`, quality, feature switches that compile code, sizes, catalogs, maps). An `update` param is free
  each frame and must not block on a compile; it may select among variants compiled in the background (ng
  moon.ts:650-666). Today: sh `threshold` and `maxRadius` are params but quality levers (stars.ts). Task: sh-020.
- **D2. Every option and param is optional**, its default physical and stated; required are only inputs without which
  nothing can be drawn (dk `luts`). Today: `format` is required in dk sky (sky.ts:38), gw (clouds.ts:37, layered.ts:48),
  sh (stars.ts:21), rb panorama with `projection` (panorama.ts:16-18), hd meter `source` (kept required, hd review 5);
  defaulted in ng (moon.ts:445) and dk shimmer (shimmer.ts:110). Task: fam-004, rb-005, sh-004, ng-001.
- **D3. Params types and merging.** `<Thing>Params` lists every field as required, each with its default in JSDoc;
  `update` takes `Partial<Params>`, merges top-level fields and nested plain objects one level deep, replaces arrays and
  typed arrays, and `null` clears an optional input. Today: gw `CloudParams` mixes optional fields (params.ts:189-243)
  and replaces `cloudscape` whole; layered merges `march`. Task: gw-003, gw-015.
- **D4. Off values.** A feature with settings is `T | false`; a quantity is off at 0; an absent input (data, texture) is
  `null`. Today: dk spells off as `false`, `null` (`sunDiscCeiling`, pass.ts:114) and `0`. Task: dk-011.
- **D5. Nothing is silently ignored.** A value that cannot take effect must throw, or the type must not admit it. Today:
  gw `LayeredCloudParams` admits `deep*`, `highSeed` and ignores them, and `high` moves a sunlight row (layered.ts:78);
  sh drops `deepStars`, `faintStars` without a `catalog` (stars.ts:587, 636); rb cube-from-panorama and blend take no
  `sourceFormat` and fail validation on rgba32float. Task: gw-003, sh-022, rb-004.
- **D6. One default per value.** The TS default, the `DEFAULT_*` constant and a public WGSL override default must come
  from one source. Today: dk `dither` false in TS (sky.ts:287), true in `DEFAULT_FEATURES` (quality.ts:79) and
  `DK_DITHER` (features.wgsl:14); dk aureole 0.05 against `DK_AUREOLE_SHARE` 0 (common.wgsl:22); sh `SH_DITHER` true
  (compose.comp.wgsl:37) against false. Task: dk-005, sh-014.
- **D7. Presets are plain objects**, frozen, `as const satisfies` their type, spreadable (`{ ...WEATHER.fair, ... }`);
  where an option takes a preset it also takes the preset's name. No preset function with state. Today: gw `WEATHER`,
  `CLOUD_TYPES`, dk `LENS_VEIL`, `DEFAULT_AUREOLE` comply; gw `cloudQuality()` returns a resolved copy (fine). Task:
  gw-024, gw-025.
- **D8. Shared names.** Every option or param in two or more packages, from the code. "n/a": the package has none.

| Name | dk sky | gw voxel, layered | sh stars | ng moon | Proposed |
|---|---|---|---|---|---|
| `format` | required | required | required | `"rgba16float"` | `"rgba16float"` (Q-03) |
| `toneMap` | `"neutral"` | `"neutral"` | `"neutral"` | `false` | one default, `FRAME.md` |
| `headroom` | 1 | 1 | 1 | 1 | 1 |
| `dither` | false (TS), true (WGSL) | false | false (TS), true (WGSL) | false, `hdDither` | on for 8-bit targets, off for float |
| `blueNoise` | hd's texture | hd's (`blueNoiseTexture` in the layer march) | hd's | none | hd's `blueNoiseTexture(device)` |
| `background` | n/a | true | true | false | `FRAME.md` |
| `nightVision` (was `darkAdapted`, renamed 2026-11-29, Q-53) | false | n/a | false | false | false; `true` the default model, Wanat and Mantiuk's |
| `ev100` | 14 | 14 | -6 | 14 | `FRAME.md`; 14 standalone |
| `exposureCompensation` | 0 | n/a | `starCompensation` 0 | 0 | 0 |
| `whiteBalance` | `NO_WHITE_BALANCE` | same, optional | same | literal identity | `NO_WHITE_BALANCE` |
| `sunDirection` | [0, 0, 1] | [0, 0.5, 0.866] | n/a | [1, 0, 0] | one value, in the default view |
| `sunIlluminance` | model, 128,000 | `Rgb` 100,000 each | n/a | 128,000 + `sunColor` | C6 |
| `sunAngularDiameter` | 0.533 | n/a | n/a | 0.533 | 0.533 |
| Moon direction | `moonDirection` [0, 0, -1] | `moonDirection` [0, 0, 1] | `occluder` null | `direction` [0, 0, 1] | `moonDirection`, in the default view |
| `moonIlluminance` | number, 0 | `Rgb`, 0 | n/a | n/a | C6 |
| Moon diameter | `moonAngularDiameter` 0 | n/a | `occluder.angularDiameter` | `angularDiameter` 0.518 | `moonAngularDiameter` 0.518 |
| `observerHeightM` | 1 | 1 | `horizonZ` -1 | `horizonZ` -1 | 1; `horizonZ` per `FRAME.md` |
| camera | north, 90° | north, 90° | north, 90° | north, 90° | `FRAME.md`; dk shimmer zeros (shimmer.ts:139) |
| `projectionDistance` | 0 | 0 | 0 | 0 | `FRAME.md` |
| clock | n/a | `timeS` 0 | `time` 0 | n/a (dk shimmer `time`) | `timeS` 0 |
| `pixelRatio` | 1 | n/a | none | n/a | 1 where pixel sizes exist |
| quality | none (table config) | loose dials; `quality` name or object | `tileSize`, `capacity`, `threshold` | `samples`, `*From`, `shadowMapTexels` | F1 |
| debug | `debugGrid`, `gridInk`, `pixelRatio` | n/a | `debug` | n/a | `debug: { ... }` option |

- **D9. Configured in parts (Daniel, 2026-12-05).** There is no single config a library must be given, and no package
  over them all. The parts:
  - **A library's config.** Its creation options and its params are plain data: numbers, strings, booleans, arrays and
    plain objects, so one part reads from JSON or YAML as it is. Every field is optional (D2), a part may be partial
    (D3), and the library exports its defaults as one frozen object (D7). A choice with built-in values also takes the
    value's name (`aerosols: "urban"`); JSON has no `Infinity`, so `null` is "no limit" and "never".
  - **What is not data** (the device, textures, tables, a catalog's bytes) comes in a second argument or through a
    loader the config names, never inside the config.
  - **The moment and the place are no part of any library's config.** They belong to the application, which turns them
    into the frame's values (directions, illuminances, the view, the exposure) by sternzeit or any other way, and hands
    every pass the same frame object: each reads its fields under the shared names of D8 and ignores the others.
  - **Composing is the application's.** It keeps the parts in whatever shape it likes, an object keyed by library or an
    array, and passes each library its part. A key a library does not know is ignored only at the top level of the
    frame object; inside its own config an unknown key or a value out of range throws (D5).
  Task: co-046, co-047.

### E. Lifecycle

- **E1. Async creation, lazy state.** `create*Pass` must resolve once the pass can draw its defaults, compiling by
  `createComputePipelineAsync`; nothing blocks. After that a pass holds its state lazily (Q-129, 2026-12-06):
  `pass.dirty` is true while a draw would first compile or build something; `await pass.prepare()` does that work ahead,
  compiling async, and resolves to true when it rebuilt state the pass keeps (tables, volumes, maps), false in a pass
  without such state; without it the next `encode` does the same work itself, synchronously, so the picture is always
  the current state and may hitch once. A pass sized by its target prepares for the camera's size, else the last
  target's. A faster variant of a pipeline that can already draw compiles in the background and never blocks an
  `encode`; `dirty` stays true until it is in, and until then the picture is the same but for rounding. No `onReady`,
  no per-feature `prepareX()`. Built 2026-12-06 in sh, ng, dk (fam-024, Q-135); hd and rb passes are never dirty.
- **E2. `update(params)`.** It takes the frame's params, whole or in part, any number of times between draws, and only
  stores them and marks what they touch: it compiles nothing, builds nothing and takes no encoder. It returns nothing.
  A value out of range still throws at once (D5). What it stored holds for every `encode` until the next `update`;
  a rebuild is recorded into the encoder of the `encode` that needs it, before that pass, so outputs read on the GPU
  (lights, volumes) are valid after `prepare()` or the pass' `encode`. A pass derived from another resolves its parent
  first. Writing a uniform counts as storing; that different updates between encodes of one submit do not each hold
  is E5's limit. hd and rb passes without an `update` keep their per-encode options. Left: gw-015 (with gewoelk's
  freeze pass 4).
- **E3. `encode` shapes.** A pass that writes a caller's target: `encode(encoder, target, options?)`; one that turns a
  source into a target: `encode(encoder, source, target, options?)`; one that only reads:
  `encode(encoder, source, options?)`. Other textures and every per-encode value go in `options`. Today: rb blend `t` and `scales` (environment.ts:134-141); dk shimmer
  `(encoder, layer, air, target)` (shimmer.ts:103); the rest comply. Task: hd-007, rb-007, dk-016.
- **E4. `timestampWrites`** is in every encode options and update options; a call that records several compute passes
  writes the beginning on its first and the end on its last. Today: none in dk, hd, rb; gw layered takes one per
  sub-pass (layered.ts:102-113); sh's bypasses its debug clock (stars.ts:1259); gw also takes one at creation
  (clouds.ts:81). Task: fam-005, sh-021.
- **E5. Several encodes per submit.** Two `encode` calls into one encoder must each keep their own options: per-encode
  values must not go through `queue.writeBuffer` into one buffer. The pass keeps a ring of uniform slots bound by
  offset (a dynamic offset where bind groups are cached), advancing on every encode and never restarted: restarting per encoder would let a second unsubmitted encoder
  overwrite the first. 64 slots, as built in rb's blend and hd's meter on 2026-11-28; the limit is in the JSDoc. No
  buffer made per encode. A pass that cannot must throw on a second encode.
  Today: hd meter.ts:216; rb environment.ts:162; sh stars.ts:1122; ng moon.ts:773; gw clouds.ts:1120. Task:
  fam-006, hd-017, rb-016, sh-025, ng-020.
- **E6. Ownership.** The caller owns the device, targets, sources and everything it passes in (tables, maps, catalogs,
  blue noise, air textures) and destroys them. The pass owns what it creates, including outputs it exposes
  (`skyViewTexture`, `lightBuffer`, `IrradiancePass.sh`, `cloudsTexture`), valid until `destroy()` or a documented
  resize. Per-device caches (hd's blue noise) are never destroyed by a pass. A pass derived from another
  (`createCubePass`) is destroyed with its parent and by its own `destroy()`.
- **E7. `destroy()`** on every object holding GPU resources; idempotent; any later call throws. Today: missing on dk
  `SkyCubePass`, `AerialPerspectivePass` (pass.ts:151, 216) and rb `PanoramaPass`, `CubeFromPanoramaPass`
  (panorama.ts:42, environment.ts:67). Task: dk-017, rb-006.
- **E8. `memoryBytes`**, a readonly getter on every pass: the GPU bytes it owns now, summed from its allocations, not
  the caller's nor shared caches. Today: only gw (clouds.ts:169, layered.ts:123), and voxel omits `clouds` and
  `cloudsDepth`. The README's "Quality and cost" gives measured milliseconds per level at 1080p and 1440p on a named
  GPU. Task: fam-013, gw-071.
  Asked for by Daniel on 2026-11-28: one report in the same shape from every pass, of which `memoryBytes` is a
  part. Proposed, not yet approved (Q-07, fam-018): `pass.report()` returns `{ memoryBytes, resources, rebuilt,
  timings?, counts? }`; timings only when the pass was created with `timing: true`.
- **E9. Targets as views.** `target` and texture inputs accept a `GPUTexture` or a view with its size, so cube faces,
  layers and mips can be written (open choice 5). Today: every pass takes a `GPUTexture` and calls `createView()` (sh
  stars.ts:1257, ng moon.ts:853). Task: sh-007, ng-007, hd-024.
- **E10. Errors.** Throw `Error` with the message `"<package>: <what was given>; <what is allowed>"`: at creation for
  options, in `update` for params, in `encode` only for a target or source of the wrong format, size or usage. No
  console output (proposed here). Today: every package prefixes its messages, except dk air.ts:142 (`airTable:`); ng
  warns (moon.ts:465); rb cube and blend `encode` check nothing (environment.ts:97, 161). Task: rb-017.
- **E11. Requirements.** Each GPU package must run within WebGPU's default limits, use optional features where the
  device has them (`subgroups`, `float32-filterable`, `bgra8unorm-storage`, `texture-compression-bc`, `timestamp-query`)
  and export `<package>Requirements(options?, adapter?): DeviceRequirements` in dk's shape (requirements.ts). Today:
  only dk, whose limits dk-026 calls understated (the task's `requirements.ts:205-210` points past the file's 77 lines).
  Task: dk-026; the others: proposed here.
- **E12. Readbacks.** `read*()` returns a Promise, chains concurrent calls internally, and does not depend on the
  options of the last `encode`. Today: dk has four promises with four stagings (sky.ts:587-752); hd `readHistogram` is
  one at a time and `readLuminance` averages by the last encode (meter.ts:134, 172-203). Task: dk-006, hd-006, hd-019.

### F. Quality and cost

- **F1. One quality vocabulary.** Every pass with levers takes `quality?: QualityLevel | <Thing>QualityDials`,
  `QualityLevel = "low" | "medium" | "high" | "ultra"` (gw quality.ts:10), default `"medium"`; the sparse tier is
  `"low"`, the full tier `"high"`. A level sets every dial; a dials object sets each by level, the rest `"medium"`; raw
  numbers (sizes, steps, sample counts) stay advanced options that override the level. A precise mode is not a level
  (Q-03). Today: gw has three systems whose defaults differ (clouds.ts:199-204 against quality.ts:49, `LAYERED_QUALITY`
  without "ultra"); dk none (dk-037 proposes table presets); sh and ng loose dials; rb BC6H `quality: "fast" | "high"`.
  Task: fam-009, gw-004, ng-016, dk-037 (open choice 7). Decided 2026-11-28: every package ships presets from
  performance to quality, as sternzeit's precise and approximate pairs do for math; the levels are those presets.
- **F2. Rebuild past a tolerance.** Derived tables and grids rebuild when an input moved past a stated tolerance, by
  numbers, not by exact float keys; the tolerance is an option of the package in the input's own unit (degrees,
  meters, a ratio), with an invisible default and 0 for exact, so a chapter's figure can set its own (decided
  2026-11-28). Today: dk sky view and aerial
  keys match floats exactly (sky.ts:676, 684); gw voxel light and evolution rebuild under a running clock. Task:
  fam-012, dk-034, dk-038, gw-061, gw-063.
- **F3. Optional resources on use.** Buffers, textures and pipelines of a feature are made only when it is on, lazily if
  a param can turn it on later; a 1x1 stand-in may fill a binding. Today: ng makes shimmer and noise on first use
  (moon.ts:637-694); sh makes line buffers without constellations; gw keeps the voxel build scratch. Task: fam-013,
  sh-035, gw-070.

### G. Docs

- **G1. JSDoc on every export** and every field of an options, params or result type: what it is, its unit, its range,
  its default, and the source (paper, equation, data set) where there is one. A public WGSL function has the same in a
  comment. Only documented names are API. Today: undocumented exports in dk (12), sz (7 types, 5 namespaces), rb (5),
  and in hd, gw, sh, ng. Task: dk-047, sz-030, rb-033, rb-034, hd-038, gw-083, sh-049, ng-037.
- **G2. README sections, in order:** title and one sentence; Install; Quick start (shortest working code, all defaults);
  What it does; Use (options, params, lifecycle); Units and conventions; Quality and cost; Device requirements (GPU
  packages); Data (packages that ship data); References; License; Development. No "Status". Today: dk, gw, rb, sz have
  "Status"; hd has no sections; none has an Install section. Task: rel-018, dk-045, sz-028, gw-081.
- **G3. Sources in code.** The function that implements a paper or data set cites it where it does: author, year,
  equation or section ("per Meeus 47.3"); the README's References list the same. Task: rel-021, sz-025, gw-080.
- **G4. Changelog.** Each package ships `CHANGELOG.md` made by changesets: Added, Changed, Fixed, Removed, breaking
  changes marked. Task: rel-022 (open choice 8).

## 3. Open choices

All answered by Daniel on 2026-11-28. Each can be reopened until its
package is frozen.


1. **Internals and research helpers** (sh Q3, ng Q5, gw Q8, dk Q5): an `./internals` or `./research` subpath outside
   semver, or not exported. Decided 2026-11-28: not exported. The site imports package source directly (CLAUDE.md), so
   chapter-only helpers need no public entry; tests import `src`.
2. **Foreign snippets and values** (dk Q2, rb Q8, hd Q7): re-export another package's WGSL and functions as a
   convenience, rename them, or not at all. Decided 2026-11-28: not at all (A4, A5), the `hz` shared source
   excepted, which is the same in every package by design; a snippet that needs one inlines it under
   its own prefix. This also ends the version skew question.
3. **Default output contract** (ng Q1, sh Q2, gw Q3): compositor-first (linear rgba16float, no background, no tone
   curve) or canvas-first. Decided 2026-11-28 (Q-04): `output: "display"` is the default in all four passes, for
   now; `output: "scene"` is the compositor's.
4. **`update` signature**: `update(params, encoder?)` (fam-005) or `update(encoder, params)` with the encoder required
   (gw-015). Decided 2026-11-28: fam-005, `update(params, encoder?)`; sh and ng do no GPU work in `update`, and a required encoder burdens the simple case.
5. **Views as targets**: `GPUTexture | { view: GPUTextureView; width: number; height: number }`, or a view plus a `size`
   in options. Recommended: the union, additive and explicit.
6. **True or shown directions** (ng Q2): the caller passes the true direction everywhere and never refracts. A pass
   that draws a body at its place in the sky lifts it by the air it is given (the Sun's disc, the Moon, the stars,
   the Moon as what hides stars); a pass that only lights by the direction uses it as given (clouds, the air's
   scattering, the environment). Worded so on 2026-11-28 after Daniel's question, and decided.
7. **Quality levels**: three or four names, and whether rb's BC6H effort joins them. Recommended: four as in F1; BC6H's
   `"fast" | "high"` becomes `"low" | "high"` of the same type.
8. **Shipped data and semver** (sz Q8, also sh catalogs, ng maps): a refreshed ΔT table, catalog or map is a patch or a
   minor. Recommended: minor, since results change.
9. **Light as `Rgb`** (proposed here): per-channel lux everywhere (C6), or a scalar plus a color for sources above the
   air. Decided 2026-11-28: `Rgb`, as dk's readbacks return; ng's `SUN_ILLUMINANCE` times `SUN_COLOR` builds it.
10. **Air input** (sh Q4, ng Q3, dk Q1): dk's GPU air texture as the one contract, a CPU table too, or the air kit as
    its own package. Recommended: in dk for 1.0, both sh and ng accepting dk's `AirTable` and air texture.
11. **Precise and approximate on the CPU** (B7): keep two schemes (subpath for sz, suffix for a single pair) or one.
    Recommended: keep both; a whole-surface subpath is what makes sz's switch a change of import path.

## 4. Freeze checklist

1. `.` and `./wgsl` (or `./approx`) only; no `wgsl` namespace on `.`.
2. `./wgsl` holds binding-free snippets under the own prefix only; no foreign chunks, no pass shaders.
3. No packer, byte size, layout, override name or sub-pass exported, except a snippet's documented input block.
4. Strict typecheck of `dist` without `skipLibCheck`; a minified one-import bundle within its size budget.
5. Export names and `.d.ts` snapshotted by a test (dk-040, sz-021).
6. Factories, types and constants named per B1 to B3; no name with two meanings (B4); B5's rows applied.
7. Angles in degrees, lengths suffixed, `observerHeightM`, ENU true directions, linear sRGB `Rgb`.
8. Every option and param optional, default physical and documented; D8's names and defaults adopted.
9. TS, `DEFAULT_*` and WGSL defaults from one source; nothing silently ignored.
10. `create*Pass` async; `update(params, encoder?): boolean`; `encode` per E3 with `timestampWrites`.
11. Two encodes before one submit tested and correct, or a second one throws.
12. `destroy()` on every GPU object, idempotent; `memoryBytes` matches allocations in a test.
13. Errors prefixed with the package name; no console output.
14. `<package>Requirements` exported; runs at WebGPU's default limits.
15. `quality` takes a level or dials; sparse and full tier measured.
16. Rebuild keys with tolerances; optional resources created only when on.
17. JSDoc with unit, range, default and source on every export and field.
18. README in G2's order, with Install and a Quick start that runs on defaults.
19. Sources cited in code and README; CHANGELOG.md in the tarball.
20. `FRAME.md`'s checklist passed for the frame rules this file defers to it.
