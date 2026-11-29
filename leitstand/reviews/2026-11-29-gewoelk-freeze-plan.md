# gewoelk: the plan for its freeze block (2026-11-29)

Read-and-plan, no code changed. Prepares M2's last step, gewoelk "as its own block": old sheets out, one quality
system, one description of the low place, one factory over both models, the two-level presets, and the frame contract
(co-010). The package is too large for one pass: section 3 cuts it into six, each leaving the package and the site
working.

**What I read.** `CLAUDE.md`, `leitstand/ROADMAP.md`, `API.md`, `FRAME.md`, `DECISIONS.md`, `REVIEW-QUEUE.md`,
`tasks/gewoelk.md`, `family.md`, `compositing.md`, `reviews/2026-11-28-api-gewoelk.md`, the dunstkreis freeze plan
(whole, as the model), and of the cloud updates research, the extras' cost, the compositing study, the hero measured
whole, the illustration audit and the raster benchmark the parts on gewoelk; the owner's four memory notes on gewoelk.
Code read: `packages/gewoelk/src/index.ts`, `wgsl/index.ts`, `wgsl/internal.ts`, `wgsl/output.ts`, `params.ts`,
`layers.ts`, `weather.ts`, `quality.ts`, `layered.ts`, `contrails.ts`, `corona.ts` (all), `clouds.ts` (1 to 330, 880 to
1177), `layerpass.ts` (1 to 175), `highsheet.ts` (1 to 75), the declarations and bindings of every WGSL file, the
package's `package.json` and `rolldown.config.ts`, helldunkel's `display.ts` (head), `reisszeug/hz.ts` and `hz.wgsl`
(their declarations), `site/src/components/hero/hero.ts` (195 to 260), and greps over the tests and the site.

**Marks.** [code] checked in today's working tree; [doc] taken from a leitstand document or a memory note without
checking; [measured] a number from a report, not rerun. No GPU work was run and no test was run.

**Counts.** `tasks/gewoelk.md`: 95 open, 5 done; open by priority 16 P0, 57 P1, 22 P2 [code, counted]. The main entry
has 96 exports today, 47 types and 49 values, the `./wgsl` entry 9 [code, counted from `src/index.ts` and
`src/wgsl/index.ts`]. The API review counted 104 and a `wgsl` namespace of 28 on 2026-11-28; the difference is
gw-002, gw-007 and gw-009, done since.

**The state in one paragraph.** Since the review three things landed: the old sheets are gone (3a44e87), the pass
shaders left `./wgsl`, the light's key has a tolerance (gw-063). Everything else stands as the review found it [code]:
two factories that share one params type by `Omit` (`layered.ts:76-79`), three quality systems (`clouds.ts:215-227`,
`layered.ts:39-43`, `quality.ts:47-61`), the low place described twice (`weather.ts:31`, `layers.ts:194-205`), god
rays and adaptive stride still wired in (`layered.ts:65-68`, `layerpass.ts:5-9`) although Q-09 removed them, and
`./wgsl` re-exporting dunstkreis' `camera`, `aerial` and helldunkel's `tonemap`, `whitebalance`
(`wgsl/index.ts:20-21`) although Q-19 forbids it.

## 1. The decision list, renewed

The task file ends with twelve decisions for Daniel. Nine are answered by later decisions, three are open, and the
plan raises new ones.

### Already answered by a later decision

| Old | Asked | Answered by | What it settles |
|---|---|---|---|
| 1 | One facade or two factories | `DECISIONS.md` 2026-11-28, Q-09: "one `createClouds` serves both cloud models with the same `update` and `encode`" | gw-001; the name is G1 below |
| 2 | Delete the old sheets | Q-09, first part; done in 3a44e87 [code: no `Sheet*` left in `src`] | gw-002, gw-039 |
| 3 | Composing, or linear clouds | Q-04: `output: "display" \| "scene"` and one `display` group, "display" the default; `FRAME.md` R4 and section 5: scene output is pre-exposed, not unexposed | gw-006, to be reworded: not "composed \| clouds", not unexposed |
| 4, second half | Adaptive stride and god rays | Q-09: "God rays and adaptive stride leave gewoelk" | gw-041, gw-042, gw-092. Not done yet [code] |
| 7 | Keyframes public or internal | 2026-11-28, "How clouds update over frames, the direction": change is prepared in increments, "the application gives a budget, zero for static clouds" | gw-017 superseded by gw-098: `update` paces, the four calls internal. The option's shape is G6 |
| 8 | Sub-passes public or unstable | Q-19: "internals and research helpers are not exported at all" | gw-008: internal, no `/unstable` subpath |
| 9 | Rainbow and corona on a subpath | Q-19, and `API.md` A1: "No other subpath without an owner's decision" | gw-021 superseded: no `./rainbow`. What stays public is G8 |
| 10 | The background tier's budget, reuse over time | Q-05 (steady state at 2560x1440 on the RX 7900 XT, 1 ms for the whole sparse sky), Q-06 (no third model, the fast tier is a quality level and each kind's own sampling); reuse over time is `FRAME.md` open choice 6, "decide after co-015" | Nothing to freeze now but `pending` on the pass (section 3, M3) |
| 11 | Degrees or radians | fam-008, decided 2026-11-29: "TypeScript takes degrees, WGSL snippets take radians" | gw-013: `bandAngleDeg`, `frontBearingDeg`; the radian callbacks go (G10) |

Further decisions that bind the block without having been on the list: `update(params, encoder?)`, not gw-015's
`update(encoder, params)` (Q-19); light as `Rgb` in lux (Q-19); a pass that only lights by a direction takes it as
given (Q-19, reworded); the camera and the lights are the shared `hz` source (Q-18, fam-020); exposure is one float
in the camera, passes never meter (Q-18); the hero's hand-tuned cloud light goes (Q-15); extras must be really cheap
or are not in 1.0; contrails are reworked as a trail map and cut if that misses the budget (Q-20); glows sorted by
where the light is scattered, so the corona is gewoelk's and the veil is not; tolerances are options (fam-012); the
timer and `report()` (Q-07); one version for all packages (Q-12).

### Still open: Claude can decide

Numbered G1 to G16 here, to be filed under the next free Q numbers and decided "as stated, object and it reopens",
as Q-41 to Q-50 were.

- **G1, the factory's name.** `createCloudPass`, returning `CloudPass`, with `CloudPassOptions`, `CloudParams`,
  `CloudEncodeOptions`. Reason: `API.md` B1 reserves `create<Thing>(device, data)` for a sync upload and
  `create<Thing>Pass` for an async pass, and B2 names the types after it; the roadmap says "`createClouds` or its
  equal". The name exists already [code], so the README's first line keeps working.
- **G2, how the low place's model is chosen.** A creation option `low: "layered" | "voxel"`; no `false`, since a place
  without cloud is a coverage of 0 and its resources are made on first use (`API.md` F3). With "voxel" the layered
  march still draws the deep and the middle place (old decision 5: yes and yes). Reason: the model fixes memory and
  pipelines, a place's presence does not have to. Today the voxel pass hosts the deep layer only
  (`clouds.ts:72-75`, `1017-1043` [code]); the middle place in that frame is to build.
- **G3, moonlight (old 6).** One key light, picked inside the library: the Sun or the Moon, whichever gives more light
  at the clouds' altitude, the corona for both as today. Reason: the voxel model's summed light holds one direction
  (`clouds.ts:265` [code]); a second volume doubles 30 MiB and its rebuild. At the changeover both lights are far
  below the twilight sky's, so the switch does not show; check that with pictures at Sun altitudes of -4°, -6° and
  -8° under a full Moon. The inputs are both lights (`HzLights`), so lighting by both stays additive. Daniel,
  2026-11-29 (co-003): he likes that the clouds show at night and expects a little light on them. Settles gw-056.
- **G4, box filter and blue noise (old 4, first half).** Neither is a public switch: the box filter is on whenever the
  march runs below full size, blue noise is the jitter. Reason: the box filter is the fix for the dot pattern, not a
  taste [doc, memory 2026-11-23], and a look default can still be retuned without breaking a caller once no flag
  names it. Pictures of both ways go into the pass' report. Settles gw-016.
- **G5, quality.** `quality?: QualityLevel | CloudQuality`, default "medium", `CloudQuality = { reach?, sampling? }`,
  each a level; the raw numbers (march share, steps, map and grid sizes, light samples) stay one advanced object that
  overrides the level, as `API.md` F1 asks, replacing the nine loose options, `LAYERED_QUALITY`, `ResolvedQuality` and
  the exported `cloudQuality()`. Two changes against today: `motion` is not quality (G6), and `reach` no longer sets
  the clearing. Today "low" and "medium" clear the horizon at 40 and 150 km (`quality.ts:25-30` [code]): a quality
  level that changes the weather. The clearing is a param of the sky; the reach bounds the march, and the pass fades
  what lies beyond it. With gw-049: 128 steps reach 26 to 50 km, not `reachKm` [measured], so the level derives the
  step growth from reach and steps. Settles gw-004, gw-043, gw-049.
- **G6, change over time.** A creation option `motion: "static" | "slow" | "live"`, default "static" ("Most
  applications have nearly static clouds", 2026-11-28), an advanced `upkeepMs`; `update()` paces everything,
  `pending` says that more frames are wanted (R11.3), `settle(encoder?)` finishes what is stale for a still picture
  or a test. `Keyframes`, `KeyframeOptions`, `firstKeyframe`, `stepsPerFrame`, `evolutionEveryS` leave the surface.
  Being critical: this freezes names before the experiments behind them are run (gw-094 to gw-097). So the freeze
  promises only the modes' meaning (static: nothing after the first build unless an input moves past its tolerance;
  slow and live: change spread under the budget), not a lag or a cost. Today's keyframes, paced inside `update`, are
  enough to stand behind "slow" and "live". Settles gw-017, gw-062, gw-098's API half, gw-100.
- **G7, the weather's shape (old 12).** `Weather = { low?, deep?, middle?, high?, windMps?, highWindMps? }`, kind
  names or numbers per place; an explicit param wins over the weather's suggestion, which wins over the default.
  Evolution is not a weather's: it belongs to `motion`. Reason: every field optional, so M4 can fill winds without
  breaking; the order of precedence is what must be frozen now. Settles gw-025's shape; gw-027 to gw-038 stay M4.
- **G8, what of the extras stays public.** `Corona`, `DEFAULT_CORONA`, and with the public snippet `rainbow` the
  function that fills its table, `rainbowTable` with `Rainbow` and `RainbowTable` (fam-003: a snippet's input and
  what fills it are public). The optics helpers, 13 names, leave to the site by source import: `waterIndex`,
  `bowRadius`, `bowTop`, `bowDirection`, `antisolarAngle`, `rainbowPhase`, `rainDropRadius`, `rainExtinction`,
  `RAINBOW_FROM`, `RAINBOW_TO`, `diffractionLobe`, `coronaShare`, `CORONA_WAVELENGTHS`. Inside the pass the table
  comes from shipped rows per drop size, not from 47 to 72 ms of CPU in `update` [measured]. Settles gw-021, gw-048,
  gw-072.
- **G9, contrails during the freeze.** The present contrail API (`Contrail`, `Aircraft`, `ContrailAir`,
  `contrailBehind`, `MAX_CONTRAILS`, the `contrails` param) leaves the public surface now; the code stays, and the
  hero's trails import it from `src`. Reason: Q-20 reworks contrails as a trail map with a flight level, ages and
  Crow puffs, so today's segment type would not survive; adding the reworked API later is additive, removing this
  one after 1.0 is not. No picture changes.
- **G10, the light's inputs.** Creation options `lights?: GPUBuffer` (`HzLights`) and `atmosphere?` (dunstkreis'
  tables for the Sun's light aloft), `aerialPerspective` in `encode` for both models; plain numbers stay as one
  `light` group for use without dunstkreis: `sunDirection`, `sunIlluminance`, `moonDirection`, `moonIlluminance`,
  `skyIrradiance`, `groundAlbedo`, `horizonLuminance`. The ground's light is derived from the albedo, since `HzLights`
  has no ground irradiance [code, `hz.wgsl:32`]. `sunlight`, `sunlightRows`, `sunlightAt` and `apparentElevation`
  leave: two of them are callbacks in radians (`layered.ts:96`, `clouds.ts:129` [code]), and by Q-19's reworded rule
  a pass that lights by a direction takes it as given. Measure first what dropping the lift at altitude changes at
  sunset (cloud tops at 2 and 10 km, Sun at +1° to -4°). Settles gw-050, gw-051, gw-057, gw-058, gw-059.
- **G11, the camera.** As dunstkreis by Q-45: `update({ camera })` takes `hz`'s `Camera`, a creation option
  `camera?: GPUBuffer` shares the frame's buffer. `positionKm.xy` replaces `observerKm` and the hero's use of
  `driftOffsetKm`, `.z` replaces `observerHeightM`; heights are clamped inside. Settles gw-019.
- **G12, display output keeps its ground shadow.** In scene output alpha is the clouds' transmittance and nothing
  else (R4.3); in display output the pass still shades the ground and the air of the background it composes over.
  Reason: R10.3 forbids darkening a background "to stand for a shadow" where something composes on; display output is
  a finished picture (R7.5), and without this every chapter figure loses its ground shadows until R10's shadow map
  exists in M3, against co-010's own check "chapter figures unchanged". Rain's own extinction stays in alpha in both
  outputs: it is matter on the ray, not a shadow. `FRAME.md` R4.3 says "no rain"; reword it with this pass.
- **G13, no background.** Scene output never takes one's light into rgb. Display output without a `background`
  composes over black, in both models. Settles gw-047.
- **G14, time and wind.** `timeS` stays a pure input: with constant wind the clouds are a function of the time, so a
  figure can scrub backwards. When wind or evolution change, the pass carries the offsets itself (gw-020);
  `continuedMotion`, `driftOffsetKm`, `evolutionOffset` leave. A front stands where its numbers say at the time the
  weather was set and comes on with the wind from then; `deepSinceS` leaves (gw-036, gw-037).
- **G15, the kinds' names.** By the rule of 2026-11-28, "names follow the literature's terms": one vocabulary across
  the four places, the genus or species where one exists (`humilis`, `mediocris`, `stratocumulus`, `stratus`,
  `congestus`, `cumulonimbus`, `altocumulus`, `altostratus`, `cirrocumulus`, `cirrostratus`), a plain word where
  none does (`few`, `ribbed`). Today the low place has two vocabularies, `fair`, `heaps`, `deck` in one table and
  `humilis`, `mediocris`, `stratocumulus` in the other [code]. The list of names is final only with M4; a veto costs
  nothing before that.
- **G16, the sheet's softness in km** (gw-069, F2 of the perf review): do it in the block, since it changes what
  `softness` means per map size; mean difference 1.1/255 [measured]. A difference picture goes into the report.

### Still open: only Daniel can decide

Three. None blocks passes 1 and 2.

- **D1, the default model of the low place.** `low: "layered"` or `low: "voxel"` when a caller says nothing.
  Recommended: "layered". It is what the review calls the part to build 1.0 on, it holds 62 to 66 MiB at medium
  against 132 [doc, computed], the hero's frame is 4.52 ms with it against 9.82 with voxels (6.25 after gw-063)
  [measured], and its Sun costs nothing to move. Against it: the voxel clouds are the better looking heaps up close,
  and Daniel chose to keep them. It is a question about the look, so it needs pictures: the same camera and moments
  in both models, the weathers fair, scattered, towering and overcast, at noon, at a Sun of 3° and by a full Moon, at
  "medium", 24 pictures side by side with their milliseconds and MiB. Pass 1 makes them as its reference set; until
  then the hero's model switch at `/` under `pnpm dev` shows the same. Blocks pass 3's defaults only.
- **D2, how many of a kind's numbers are frozen.** The plan of 2026-11-22 wants designers in the chapter "with presets
  and `copy`"; a copied object is only useful if every number in it is public API. Today that is `CloudLayer` 10
  keys, `DeepLayer` 16, `HighSheet` 32 [code]. The 32 freeze the sheet's generator by name (`striation`, `combing`,
  `trailBend`, `flakeKm`), the part of gewoelk that was rewritten once already and that the contrail rework will
  touch again. Options: (a) all public, the designers copy what the API takes; (b) low, deep and middle public (they
  are physical: coverage, base, depth, size, extinction), of the sheet only nine physical keys (`coverage`,
  `altitudeKm`, `opticalDepth`, `patchKm`, `bandAngleDeg`, `puffs`, `veil`, `ripples`, `ribs`), the sheet's designer
  a site tool that reads the source; (c) kinds by name only, no numbers. Recommended: (b). Not a question about the
  look. Settles gw-018, gw-023.
- **D3, the two research figures.** gw Fig. 11 and 12 (`lab/formation.*`, `lab/cirrus.*`, six files, 1,717 lines [code]) run
  shaders of their own that the library's layered model and high sheet replaced; the chapter's sentence "none of
  what they try is the library's yet" is stale [doc]. Delete them with pass 2, or port them onto the library's passes
  in M6? Recommended: delete; the designers (gw Fig. 2 to 6) show the same models from the library. To look at:
  "Research figures" in the gewoelk chapter under `pnpm dev`. Settles gw-046.

## 2. The target surface

Today: 96 names on `.`, 9 on `./wgsl` [code]. Target: 43 and 5.

### `.` at 1.0

| Name | Kind | One line |
|---|---|---|
| `createCloudPass` | async factory | the clouds of both models: `low: "layered" \| "voxel"`, `quality`, `motion`, `output`, `display` |
| `CloudPass` | type | `update(params, encoder?)`, `encode(encoder, target, inputs?)`, `settle`, `destroy`, `pending`, `sky`, `distanceTexture`, `report()` |
| `CloudPassOptions` | type | every field optional; `format` "rgba16float" by default |
| `CloudParams` | type | `weather`, `coverage`, `density`, `windMps`, `highWindMps`, `shear`, `seed`, `clearingKm`, `timeS`, `camera`, `light`, `corona`, `exposureCompensation` |
| `DEFAULT_CLOUD_PARAMS` | const | the one default per value (D6) |
| `CloudEncodeOptions` | type | `background`, `aerialPerspective`, `timestampWrites`; `depth` joins in M3 |
| `CloudLight` | type | the plain light numbers of G10 |
| `CloudAtmosphere` | type | dunstkreis' tables for the Sun's light aloft, today `SunlightAtmosphere` |
| `CloudAerialPerspective` | type | dunstkreis' aerial volume, today `AerialPerspective` |
| `CloudReport` | type | fam-018's report: memory, resources, rebuilt, stale, counts |
| `QualityLevel`, `CloudQuality`, `CloudSampling` | types | the level, the two dials, the advanced numbers (G5) |
| `CloudMotion` | type | "static", "slow", "live" (G6) |
| `WEATHER`, `WeatherName`, `Weather` | const, types | a kind's name per place and suggested winds (G7) |
| `CLOUD_TYPES` | const | the kinds per place; a low kind serves both models |
| `Sky`, `ResolvedSky` | types | a kind or numbers per place; every number set (today `LayeredSky`) |
| `CloudLayer`, `DeepLayer`, `HighSheet` | types | a place's numbers, trimmed by D2 |
| `DEFAULT_SKY` | const | the four places' defaults (today five constants) |
| `resolveSky`, `mixSky` | functions | today `layeredSky`, and `mixLayeredSky` with `mixWeather` folded in |
| `Corona`, `DEFAULT_CORONA` | type, const | the droplets of the corona |
| `Rainbow`, `RainbowTable`, `DEFAULT_RAINBOW`, `rainbowTable` | types, const, function | what fills the public `rainbow` snippet's table |
| `gewoelkRequirements`, `DeviceRequirements` | function, type | `API.md` E11 |
| `Camera`, `Lights`, `Vec3`, `Rgb`, `CAMERA_SIZE`, `LIGHTS_SIZE`, `cameraData`, `lightsData`, `createTimer`, `Timer` | `hz` | the shared source, the same in every package (fam-020); the exact list is its builder's |
| `DisplayOptions`, `ToneCurve`, `WhiteBalance` | types | helldunkel's, re-exported as types only (A5) |

### `./wgsl` at 1.0

`hz` (the shared camera and lights), `noise`, `phase`, `corona`, `rainbow`. Leaving: `camera`, `aerial` (dunstkreis'),
`tonemap`, `whitebalance` (helldunkel's), `airLookup` (four dunstkreis chunks joined). Joining in M3, additive: the
cloud shadow lookup `gwCloudShadow` (R10) and the fused tier's parts.

### What becomes of today's 96

| Fate | Names |
|---|---|
| **Merges** | `createLayeredCloudPass` into `createCloudPass`; `LayeredCloudPass`, `LayeredCloudPassOptions`, `LayeredCloudParams`, `LayeredParams`, `LayeredEncodeOptions`, `LayeredUpdateOptions`, `EncodeOptions` into the four `Cloud*` types; `LayeredQuality`, `LAYERED_QUALITY`, `ResolvedQuality`, `cloudQuality`, `GridOptions` into `quality`; `CLOUDSCAPE_TYPES`, `CloudscapeType`, `CloudscapeTypeName` into `CLOUD_TYPES.low`; `mixWeather`, `mixLayeredSky` into `mixSky`; `layeredSky` to `resolveSky`; `LayeredSky` to `ResolvedSky`; `SkyDials` into the params; the five `DEFAULT_*_LAYER`, `DEFAULT_HIGH_SHEET`, `DEFAULT_LAYERED_SKY`, `DEFAULT_LAYERED_PARAMS` into `DEFAULT_SKY` and `DEFAULT_CLOUD_PARAMS`; `SunlightAtmosphere`, `AerialPerspective` renamed |
| **Internal** | `createLayerMarch`, `LayerMarch`, `LayerMarchOptions`, `LayerMarchSettings`, `LayerUpdateOptions`, `LayerEncodeOptions`, `DEFAULT_LAYER_MARCH`, `createHighSheet`, `HighSheetPass`, `HighSheetOptions`, `HighSheetUpdateOptions`, `HighSheetEncodeOptions`, `CloudscapeParams`, `DEFAULT_CLOUDSCAPE`, `LayerMotion`, `SunlightRow`, `sunlightRows`, `SUNLIGHT_ENTRIES`, `EVOLUTION_PERIOD`, `DRIFT_PERIOD_KM`, `drift`, `evolutionAt`, `continuedMotion`, `sizedCloudscape`, `slabHeightKm`, `defaultLightTolerance`, `Keyframes`, `KeyframeOptions` |
| **To the site, by source import** | the 13 optics helpers of G8; the contrail names of G9 until the rework; the inspection getters (`mapTexture`, `modelingTexture`, `lightTexture`, `ambientTexture`, `detailTexture`, `.layers`, `.high`, `.deep`), which become one accessor outside the frozen surface (A6), for the texture panels of gw Fig. 1 |
| **Gone** | `godRays`, `adaptiveStride`, `pyramids` and their two shaders; `toneMap`, `headroom`, `dither`, `whiteBalance`, `background` as creation options (the `display` group, `background` in `encode`); `ev100` (the camera's); `sunlight`, `sunlightRows`, `sunlightAt`, `apparentElevation`; `high`, `deep`, `keyframes` as creation switches |

**Where the present design should not be frozen as it is**, beyond the review's P0s:

1. **The voxel cloudscape's 36 keys are no API.** At least ten are the solver's (`sdfRangeKm`, `stepMinKm`,
   `profileDepthKm`, `octaves`, `cells`) [code, `params.ts:13-78`]. "One description of the low place" should mean
   one: a low kind is `CloudLayer`'s numbers, and the library maps them onto the cloudscape (coverage, base, depth to
   height and tower scale, size to the map's cells, lumps to billows, bulge to towers). The review's `Partial<CloudLayer>`
   "plus an optional `voxel` shape" is two descriptions in one bag. The named kinds may keep a tuned internal
   cloudscape each, so their look does not move; custom numbers go through the mapping. This is the hardest item of
   the block, see "larger than it looks".
2. **A quality level must not change the weather** (G5): the clearing leaves `reach`.
3. **`motion` "ultra" is a trap, not a level**: it switches keyframes off and rebuilds the voxels every frame, some
   24 ms (`quality.ts:60` [code], gw-062 [measured]). The modes of G6 have no such setting.
4. **Three names for one input**: the Sun's light aloft comes as a table, as `atmosphere` or as a CPU callback
   called 128 times an update (`layered.ts:255-262` [code]). One: `atmosphere`, with the cut-off observer's light as
   the fallback.
5. **The pass' frame uniform packs camera, light, exposure, white balance and the cloudscape into one 368 byte
   struct** every shader binds (`params.ts:221`, `params.wgsl:51` [code]). The contract splits it: `HzCamera`,
   `HzLights`, and gewoelk's own block. Split the own block again into what a frame shares and what a view needs
   (target size, march share), so that a second view (a cube face, R9.4) is additive later (risk 5).
6. **The voxel march reads the background** to fade far clouds into it (`clouds.comp.wgsl:393-395`, `ray.wgsl:83`
   [code]). A layer of R4 cannot. In scene output far clouds fade by the aerial volume, or towards
   `horizonLuminance` without one, so the two outputs differ at the horizon unless the volume is given. The entry
   point always gives it; the README must say so.

## 3. The block's scope, cut into passes

### Prerequisites outside the package

| What | State | Needed by |
|---|---|---|
| fam-020, `hz` in `reisszeug` (camera, lights, packers, `skyCamera`) | being built: `reisszeug/hz.ts` (270 lines) and `hz.wgsl` (120) exist, untracked [code]; no timer in them yet | pass 5 |
| dunstkreis frozen: the lights' buffer written (R8), the aerial volume's lookup and encoding (Q-49), `DkAtmosphere` and the transmittance table as frozen ABI, its `./wgsl` without helldunkel's chunks | planned, not started [doc] | pass 5; gewoelk bundles `aerial`, `atmosphere`, `common`, `lut`, `sampling` at build time [code] |
| helldunkel's `DisplayOptions` and the snippets a display output inlines | done (66c6416): `display.ts:27` [code]; Q-54 renames "aces" to "filmic", in work in the tree [code, uncommitted] | pass 5 |
| fam-018's timer and `report()` shape | approved in principle, the report's details open [doc] | pass 6; additive if late |
| An idle GPU for the baselines | to arrange | pass 1 |

Passes 1 to 4 need none of these, so they can run beside dunstkreis' freeze. They share site files with it
(`hero/hero.ts`, `gewoelk/clouds.ts`, `scripts/raster/frame.mjs`): one agent at a time in those.

### The passes

Each leaves `pnpm typecheck`, `pnpm lint`, the package's tests and the site working, and ends with the surface
snapshot's diff in its report.

**Pass 1, the measure.** No change of behavior.
- The surface snapshot test of today's 96 and 9 names and of `dist`'s declarations, as sternzeit's
  `tests/surface.spec.ts` [code: exists there and in nachtgestirn, not here].
- Reference pictures from `dist` under Dawn: 11 weathers, both factories, three moments (Sun 35°, Sun 3°, full
  Moon), linear and display; the same set serves D1. The rule of the stars applies here too: later passes are
  compared against them.
- Baselines on an idle GPU: `pnpm bench:hero`, `pnpm bench:raster`, and gw-087's table, each weather at each level in
  both models, GPU time and `memoryBytes`.
- G3's, G10's and G16's measurements, which need no API.
- Verification: the snapshot passes; the pictures and numbers are in the report.

**Pass 2, out.** Removals and unexports, pictures identical.
- God rays and adaptive stride, wholly (gw-041, gw-042, gw-092): the options, `godrays.comp.wgsl`,
  `layerpyramid.comp.wgsl`, bindings 7 and 9, the dead variable. Expected: frame time unchanged, 7.5 ms less cold
  compile [measured].
- Internal: the sub-passes and their `.uniforms` (gw-008), the helpers and periods (gw-007), the keyframe types.
  `site/.../lab/composite.ts` reads `LayeredCloudPass.layers.uniforms` and already imports `src/wgsl/internal.js`
  [code]; it moves to source imports whole.
- Off the index, kept in `src`: the optics helpers (G8), the contrail API (G9).
- `./wgsl` without the four foreign chunks and `airLookup` (Q-19, A4); `lab/lab.ts` and `rainbow/bowview.ts` import
  them from their owners.
- D3's two figures, if Daniel says so; gw-088's stale research scripts.
- Verification: reference pictures bit identical; GPU tests green; the snapshot's diff lists only removals; the site
  typechecks and the gewoelk chapter's figures draw.

**Pass 3, one description.** The factory over both models, the params, the presets, the names. Output and light as
today, so pictures still compare one to one.
- `createCloudPass(device, { low, quality })` over both models; `createLayeredCloudPass` gone; the middle place in
  the voxel frame (G2).
- `CloudParams` as one type with disjoint groups; the layered pass' own packer, no fake cloudscape (gw-003, gw-040);
  `update(params, encoder?): boolean` with one merge rule, nested objects one level deep, `null` clears (gw-015 as
  Q-19 has it, D3 of `API.md`).
- `weather` in both models, default "fair" (gw-005); the low kinds merged, each serving both models (gw-024); the
  weather as names per place (gw-025, G7); `mixSky` blending both skies (gw-026); the kinds' names (G15).
- Names and units: one name for a tile's length, `depthKm`, `detail` only for amounts, `reach` with one meaning,
  `Deg`, `Mps` (gw-010 to gw-014, gw-018, gw-022, D2's trim).
- Quality as G5.
- Verification: per weather and model the pictures match pass 1's, bit identical for the layered model, within a
  stated tolerance for the voxel kinds; where the clearing moved out of `reach` the difference is shown on purpose;
  new CPU tests of merge, defaults, `resolveSky`, `mixSky`, quality resolution (gw-077); `bench:hero` within noise.

**Pass 4, upkeep.** How the clouds change, and what they hold.
- `motion` and `upkeepMs`, `update` pacing today's keyframes, `pending`, `settle` (G6); time and wind as G14
  (gw-019's offsets, gw-020, gw-036, gw-037).
- Tolerances as options in the input's unit, one name across packages (fam-012): the light's exists
  (`lightTolerance`, `clouds.ts:85` [code]); evolution quantized in the bake keys and the maps baked round robin
  (gw-061); the sunlight table's pass keyed.
- Resources: the build scratch released (gw-070, 24 MiB at the defaults, 162 at ultra [doc, computed]), the high map
  and the combing scratch made on use (F3), `memoryBytes` counting the targets (gw-071), bind groups cached
  (gw-073), no buffer written in `encode` (`clouds.ts:1137` writes one [code]).
- Rainbow tables shipped per drop size (G8), the sheet's softness in km (G16).
- Verification: a static sky's `update` records no pass on a frame where only the time moved; a test that two
  encodes before one submit draw the same; `memoryBytes` against the allocations (gw-078); the hero's "change"
  control driven by `motion`; pictures against pass 1's but for G16's stated difference.

**Pass 5, the contract** (co-010). After the prerequisites.
- `hz`: `camera` as G11, `lights` and `atmosphere` and `aerialPerspective` in both models as G10, the key light as
  G3.
- `output: "scene" | "display"`, one `display` group of helldunkel's type, `format` defaulting to "rgba16float";
  scene output pre-exposed by the camera's exposure, alpha as G12, no white balance, tone curve, dither; the corona
  stays in the clouds' light in both outputs, as it is scattered in the cloud (Q-20's sorting); `background` an
  `encode` input (G13); the distance target public as R4.5 has it; targets as a texture or a view with its size
  (E9).
- The site's stand-ins go: `UNIT_EV100` and the hero's own cloud composition, `lab/weather.ts`' Sun and Moon swap and
  `sunlightAt`, `clouds.ts`' `irradianceAt`, `lifted`, `aerialReach` (gw-057 to gw-059, Q-15, co-003).
- Verification: display output over dunstkreis' scene layer matches pass 1's pictures, the differences named (the
  layered model now fades into dunstkreis' air, the Moon lights the clouds); scene output laid over the same
  background by a test harness equals display output before the finish; no `rgba32float` in a frame; `bench:raster`
  and `bench:hero` before and after.

**Pass 6, docs and the lock.**
- README in G2's order around the one factory, with Install, a quick start that runs on defaults, the y-up
  conversion, quality and cost from pass 1's table (gw-081, gw-082, gw-084); `package.json` description and keywords
  (gw-085); JSDoc on every export and field (gw-083); sources (gw-080: Bauer 2019, the two-stream approximation).
- `gewoelkRequirements` (E11), `report()` and `timing` (fam-018), errors per E10, `destroy` idempotent and later
  calls throwing (E7).
- The snapshot becomes the lock; contract tests (gw-078); a small picture test run locally (gw-079); the chapter's
  code examples; `status.json`.
- Verification: `API.md`'s checklist, 20 items, ticked one by one in the report.

### After the freeze, additive

Clouds against depth and the depth-aware up-rez (gw-052, gw-067, co-019); the cloud shadow map and the deck's
transmittance (gw-054, gw-055, co-020); clouds in the environment cube (co-021); the fused tier's parts with baked
light (co-014, co-015); reuse over time (gw-066); sampling per kind (gw-086); the contrail rework (gw-091) and ice
halos; the perf findings that leave the picture alone (gw-064, gw-065, gw-068, gw-074, gw-075, gw-076); the light
refreshed in place, prefix sums, two shape sets (gw-094 to gw-097, gw-099); the weathers worked out (gw-027 to
gw-038, M4); lighting by both Sun and Moon.

### Obsolete or answered

Done: gw-002, gw-009, gw-039, gw-063, gw-093. Superseded: gw-006 (Q-04, pre-exposed), gw-013 (fam-008), gw-015's
argument order (Q-19), gw-017 (gw-098), gw-021 (Q-19), gw-058 (the direction rule, G10), gw-089 (the new packer
drops the row). gw-060 folds into gw-055: by R3.6 the image meter reads the composed scene, and the analytic
exposure needs only the deck's mean transmittance.

### What M3 and M4 constrain now

| Later work | What must hold at the freeze so it stays additive |
|---|---|
| Clouds against depth (co-019) | `encode`'s third argument is an inputs object; the camera is `hz`'s with `clearDepth` and `unitKm`; with a depth input the projection's bend is 0 (R2.4), to be thrown, not ignored |
| Cloud shadows (co-020, R10) | ground shadow and shaded air out of scene output's alpha now (G12); the clouds are laid out over the ground under `camera.positionKm`, the same frame `gwCloudShadow(positionKm)` will take |
| The fused fast tier (co-013 to co-015) | maps and volumes stay internal, their getters outside the frozen surface: a part will bring its own bindings, and a published map layout would fix the generator; `quality: "low"` is the sparse tier's name (F1), so no "fast" option |
| Clouds in the cube (co-021) | targets as views (E9); the view's values in a block of their own (risk 5) |
| Reuse over time (open choice 6) | `pending` exists; the camera carries `jitter` and `frame` [code, `hz.wgsl`]; the pass may keep the last camera itself, so no new input |
| Sampling per kind (gw-086) | texture sizes come from the quality level only, never from a kind, so a change of weather neither reallocates nor blocks |
| Weather presets (M4) | `Weather`'s shape and the order of precedence (G7); kinds and weathers are named presets whose numbers may change in a minor release, as refreshed data does (`API.md` open choice 8): say so in the README. The names are final at M4, before 1.0 |

### Larger than it looks

- **One description for two models** (section 2, item 1). A mapping from `CloudLayer` to the cloudscape that keeps
  five kinds' look is design work with pictures, not a rename. If it does not hold in pass 3, the fallback is named
  kinds for the voxel model only, numbers refused with an error (D5 of `API.md`: nothing silently ignored).
- **The middle place in the voxel frame.** Three sources composed by their distances, the layers' shade on the
  voxels (`gwDeepPassed` knows the deep layer alone [doc]), and a second marched layer's cost in the hero.
- **Splitting the frame uniform.** `GwParams` is bound by all eight pass shaders [code, bindings]; `params.spec.ts`
  pins its layout; the sub-passes take it as a caller's buffer.
- **Scene output in the voxel model.** The far fade without the background (section 2, item 6), the compose pass'
  ground darkening, the shaded air: three places where the look moves.
- **The key light.** The sunlight table's rows, the light volume's key and tolerance, the layered march's six Sun
  samples and the rain's shading all say "sun".
- **The site.** The hero composes clouds by its own two shaders with its own light (`lab/weather.ts`, 568 lines,
  `voxel.comp.wgsl`, `weather.comp.wgsl`); pass 5 replaces that, which is Q-15's work as much as the freeze's.

## 4. Risks: expensive to change after 1.0, not yet a task

1. **dunstkreis' layouts inside gewoelk.** The pass binds a caller's `DkAtmosphere` buffer, transmittance table and
   aerial volume and reads them with lookups bundled at build time, "of the dunstkreis version gewoelk was built
   with" (`clouds.ts:120-123` [code]). A caller with another dunstkreis gets wrong light without an error. Q-12
   releases one version for all; state the rule in both READMEs and pin the three layouts by a test in gewoelk.
2. **Shapes by seed.** A cloud's shape follows `seed` through `reisszeug`'s hashes and noise. Any change there moves
   every cloud of every user. Either pin a few maps by golden pictures and call the shapes stable, or say in the
   README that a seed's shapes may change in a minor release.
3. **The world's extent.** Tiles repeat (16 to 180 km [code]), the drift wraps at 8192 km "within what 32-bit
   floats resolve to a meter" (`params.ts:236-238` [code]). `camera.positionKm.xy` is unbounded: state the range the
   clouds hold over and test its end.
4. **A front in the world.** A front is "placed in the world and not repeated" and comes on with the clock
   (`layers.ts:31-40` [code], gw-036, gw-037 are P1). Where it stands, in which frame and from when is API the
   moment a weather names one. G14 proposes the rule; it needs a test.
5. **One view per pass.** The camera sits in the frame's uniform; `encode` writes a buffer (`clouds.ts:1137`
   [code]) and the march's targets are one pair per pass, resized by the last target (`clouds.ts:1101-1120`
   [code]). A cube face or a second eye needs a view block per encode. Structure it in pass 3; the feature is M3.
6. **The distance layer's encoding.** Once public (R4.5) it is ABI: the sum of share times km and the shares, at the
   march's size [code, `layerpass.ts:101-105`]. gw-053 asks for it at the target's size, R4.5 at its own: take R4.5.
7. **What stands in front of the Sun.** helldunkel's veil needs the clouds' transmittance along the line to the Sun
   and the Moon (R7.2). gewoelk has no such output and no task; gw-055 is the deck's mean, a different number.
   Additive, but the entry point of M3 cannot draw a veil under cloud without it.
8. **"medium" as a promise.** The default level's numbers decide cost, memory and look for everyone who passes
   nothing; changing them after 1.0 changes pictures. gw-087's table must exist before the lock, and "low" must be
   shown to hold the sparse tier's budget or the README must not say so.
9. **The modes of G6 before their experiments.** If the light refreshed in place shows lattice noise (gw-094), "live"
   keeps today's keyframes at 2.5 times the memory [measured]. The names survive either way; a promised cost would
   not.
10. **Rain belongs to the layered deep place alone.** With `low: "voxel"` it still falls only under the layered
    towers; `showers` has no voxel form [code, `weather.ts:149-160`]. Fine for 1.0, but `rain` then must stay a
    number of the deep place and not become a weather-wide one.

## 5. What the site must follow, and the tests

### The site

The site imports the source by alias (`site/astro.config.mjs:69-70` [code]); the raster bench imports `dist`
[code]. 21 files outside the package import it, 9,160 lines under `site/src/components/gewoelk/` alone [code,
counted].

| Where | Files | Lines | What changes | Pass |
|---|---|---|---|---|
| gw Fig. 1 and its change mode: `gewoelk/clouds.ts`, `change.ts`, `textures.ts`, `quality.ts`, `Quality.astro` | 5 | 736, 306, 354, 59, 21 | one factory and params, quality as a level, keyframes paced by the pass (the figure times each keyframe step today), inspection by source import, light from `lights` | 3, 4, 5 |
| the hero: `hero/hero.ts` with `lab/weather.ts`, `lab/lab.ts`, `voxel.comp.wgsl`, `weather.comp.wgsl`, `lab/routes.ts` | 6 | 624, 568, 646, 37, 30, 61 | both factories behind one, `ResolvedQuality` rebuilt field by field (`hero.ts:209-232` [code]) becomes `quality`, own composition and light go, contrails by source import | 2 to 5 |
| the whole-sky figure (gw Fig. 13): `lab/weather.ts`, `Weather.astro`, `composite.ts`, `composer.ts` | 4 | 568, 165, 123, 136 | `createLayeredCloudPass` gone, god rays and stride toggles gone, `.layers.uniforms` by source | 2, 3 |
| designers (gw Fig. 2 to 6): `Designer.astro`, `lab/designer.ts`, `kinds.ts`, `model.ts`, `voxel.ts`, `store.ts`, `sliders.ts` | 7 | 309, 196, 177, 641, 331, 186, 340 | the kinds' names and keys, `CLOUDSCAPE_TYPES` gone, D2 decides what `copy` gives | 3 |
| research figures (gw Fig. 11, 12): `lab/formation.*`, `lab/cirrus.*` | 6 | 1,717 | D3: deleted, or kept compiling against internals | 2 |
| rainbow figures (gw Fig. 7 to 9) and dk's glows figure: `rainbow/*.ts`, `dunstkreis/glows.ts` | 5 | 109, 152, 216, 263, 315 | optics helpers by source import, foreign WGSL from its owners | 2 |
| chapter `gewoelk.mdx` | 1 | 406 | its import of five rainbow helpers, the code examples, the stale sentence at 359 | 2, 6 |
| bench: `site/scripts/raster/frame.mjs` (`dist`), `bench-hero.mjs` | 2 | 598, 259 | both factories, `DEFAULT_CLOUDSCAPE`, `cloudQuality` | 3, 5 |
| `packages/gewoelk/research/noise/*.mjs` | 3 | | reads a deleted shader (gw-088) | 2 |

### The tests

| What exists [code] | Runs in CI |
|---|---|
| 13 files, 1,682 lines, 57 tests by count | |
| `params.spec` (5): the uniform's layout against `params.wgsl`, drift and evolution wrap, `continuedMotion`, sunlight rows, `cloudQuality` | yes |
| `layers.spec` (6): places, defaults, dials, every weather names existing kinds, `mixLayeredSky` | yes |
| `rainbow.spec` (19), `corona.spec` (4), `highsheet.spec` (3): optics and contrail geometry, one GPU test each | CPU part |
| `passes`, `layered`, `layerpass`, `highover`, `deepover`, `whitebalance` (19): compile, no validation error, sanity | no, `GEWOELK_GPU=1` only |
| `dist-types.spec`: a strict consumer of both entries | yes |

What a freeze needs and is missing: the surface snapshot (pass 1); merge and default semantics of the one factory
(gw-077); scene output's contract (alpha, pre-exposed, no finish), two encodes before one submit, `destroy` twice and
a call after it, `memoryBytes` against allocations, resize (gw-078); validation errors per E10; both models through
the same test bodies; the three dunstkreis layouts pinned (risk 1); a picture test per weather and model, run
locally (gw-079), since no GPU test runs in CI. Every existing GPU test calls one of the two old factories or a
sub-pass and is rewritten in pass 3; the layout test is rewritten in pass 5.

## 6. Briefs for the implementing agents

Common to all six. **Read first:** `CLAUDE.md`, `leitstand/API.md`, `FRAME.md`, `DECISIONS.md` newest first, this
plan, `tasks/gewoelk.md`, `packages/gewoelk/README.md`. **Limits:** no commit and no staging without Daniel's word in
the moment; other agents edit the same tree, so touch only the pass' files and report, not fix, what fails outside
them; GPU and browser work under the lock, numbers only from an idle GPU, under 15 % is noise; never the root
build, `pnpm clean` or the server on 4321; compute passes only; TypeScript in degrees, WGSL in radians, lengths `Km`
or `M`, directions ENU; no em dashes, one-line comments where they fit; nothing about the project to outside
services. **Report** into `leitstand/reviews/`: the snapshot's diff, the measured numbers, what was left; tick the
tasks.

**Pass 1, the measure.** Goal: the references every later pass is judged by, and D1's pictures. Order: the surface
snapshot test; a node script under `site/scripts/` that renders weather by model by moment from `dist` under Dawn
(Dawn may hang on exit: run it under `timeout` with retries); the two benches and gw-087's table; the three
measurements of G3, G10, G16. Limits: no source of the package changes but the new test. Verification: the test
passes; pictures and tables in the report, the D1 set under the scratchpad with its paths named. Model: Opus 5.5,
medium.

**Pass 2, out.** Goal: everything decided as gone or internal leaves, pictures identical. Order: god rays and
adaptive stride; unexports; `./wgsl`'s foreign chunks; the site's imports; D3 if answered. Limits: no rename, no new
option; code that the site still needs stays in `src`. Verification: pass 1's pictures bit identical, `test:gpu`
green, cold compile of the layered march measured before and after, the site's gewoelk chapter and the hero drawn
once each through Playwright. Model: Opus 5.5, medium.

**Pass 3, one description.** Goal: one factory, one params type, one quality option, one table of kinds, names and
units by `API.md`. Read also: the API review's sections 3 and 5, `site/src/components/gewoelk/lab/kinds.ts`. Order:
the types and the packers (the layered one of its own, the view block apart); the factory with `low`; the middle
place in the voxel frame; kinds and weathers; quality; names and units last, in one sweep with the site. Limits:
output, exposure and light stay as they are; no `hz` yet; the mapping of section 2, item 1 is tried first and its
fallback taken only with pictures that show why. Verification: pass 1's pictures per weather and model, CPU tests of
merge, defaults and resolution, `bench:hero` within noise, memory per level against pass 1's table. Model: Fable
5.2, medium: the design of the low place is the block's hard problem.

**Pass 4, upkeep.** Goal: `motion`, pacing inside `update`, tolerances, resources on use. Read also:
`reviews/2026-11-28-cloud-updates-research.md` sections 2, 6 and 7, the extras' cost on rainbows. Order: `encode`
without buffer writes and with cached groups; tolerances and round robin bakes; `motion`, `pending`, `settle` over
today's keyframes; scratch and lazy resources; the shipped rainbow rows; G16. Limits: none of the research's
experiments (gw-094 to gw-097), they are hardening; no promised lag or cost in the docs. Verification: a static
frame records no pass; the hero by day with a running clock no slower than pass 1; `memoryBytes` in a test; the
change figure (gw Fig. 10) still shows a build step by step. Model: Fable 5.2, medium.

**Pass 5, the contract.** Goal: co-010, with G3, G10 to G13. Starts only when `hz` is committed and dunstkreis is
frozen. Read also: `FRAME.md` whole, dunstkreis' freeze report, helldunkel's `display.ts`, the raster benchmark's
last section. Order: the camera; the lights, the atmosphere and the aerial volume in both models; the key light;
scene output, then display output as scene plus the finish; the site and the benches. Limits: the depth input, the
shadow map and the cube are not built, only left room for; the hero's picture may change only where this plan names
it. Verification: as pass 5 in section 3; the hero and gw Fig. 1 at one moment agree (co-003's check); the raster
bench's two harness steps still compose the frame. Model: Fable 5.2, medium.

**Pass 6, docs and the lock.** Goal: `API.md`'s checklist passed and the surface locked. Order: requirements, report
and errors; JSDoc; README; chapter examples; the tests of section 5; `status.json`. Limits: no change of a name
without a line in the report. Verification: the 20 items one by one, `pnpm -C site check`, the snapshot committed as
the lock. Model: Opus 5.5, medium.

## 7. Not determined

- Nothing was run: no test, no GPU pass, no bench. Every number here is from a report, and those reports say of
  themselves that the raster benchmark and the hero's were taken under foreign GPU load.
- Whether a mapping from `CloudLayer` to the voxel cloudscape can keep the five kinds' look (section 2, item 1).
- What the middle place costs in the voxel frame, and whether its composition by distances holds for three sources.
- What dropping `apparentElevation` changes at sunset, and whether the key light's switch shows (G3, G10).
- `reisszeug/hz.ts` is untracked and still being written; the names in section 2 are what it held when read. It has
  no timer yet, and `HzLights` has no ground irradiance, which G10 builds on.
- Whether dunstkreis' freeze keeps `AtmosphereLUTs`' three members and the aerial volume as gewoelk binds them
  today; Q-49 says the lookup stays, the rest I did not find decided.
- How rain enters the layered march's alpha today: `layers.comp.wgsl` was read at its end only (590 to 602), where
  the shaded air and the ground shadow go into `through`; G12's sentence on rain rests on `FRAME.md`'s wording.
- `clouds.ts` 330 to 880 (pipelines, keys, keyframe build), `layerpass.ts` from 175 and `highsheet.ts` from 75 were
  not read; claims about them are marked [doc].
- The hero was read in one part (195 to 260); the line numbers the review gives for its glue (324 to 387, 436 to
  448) were not rechecked.
- Whether the texture panels of gw Fig. 1 and the change figure can live on one internal accessor, or need more of
  the pass than that.
- JSDoc coverage and the size of `dist` after the review's date were not recounted.
