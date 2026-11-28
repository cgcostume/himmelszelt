# API review: @himmelszelt/sternenheer, before 1.0.0

Date 2026-11-28. Read-only review of `packages/sternenheer` at commit 147ad72 (working tree as found, dist built 17:28).
Typecheck passes. No GPU tests or benchmarks run; costs below come from `site/src/components/sternenheer/bench.json`
(RDNA 3, Chromium 153, 2026-11-21) and from the code. Line numbers are of the files as read today.

## 1. Surface inventory

### TypeScript: 72 exports (18 types, 53 values, 1 namespace)

| Name | Kind | One line |
|---|---|---|
| `Star` | interface | One catalog star: magnitude, RA/Dec J2000 in degrees, proper motions in arcsec/yr, linear sRGB, optional B-V |
| `StarCatalog` | interface | `{ count, data, compact }`, the pass' catalog |
| `CatalogVariant` | type | `"compact" \| "full"` |
| `PackedStars` | interface | Two Uint32 per star, no proper motion (faint stars, full layout) |
| `FaintStar` | interface | One packed star in degrees and magnitudes |
| `DeepStars` | interface | PackedStars sorted into 384 cells in blocks of 64, with per-cell cones and depths |
| `STAR_FIELDS` | const 8 | Floats per full star |
| `COMPACT_STAR_WORDS` | const 3 | Words per compact star |
| `COMPACT_BLOCK_WORDS` | const 97 | Words per compact block on the GPU |
| `DEEP_STEPS` | const 64 | Quarter magnitudes listed per cell |
| `BRIGHT_STARS` | const `{compact, full}` URLs | Shipped Yale BSC files |
| `HIPPARCOS` | const `{compact, full}` URLs | Hipparcos files, made by the CLI, not shipped |
| `TYCHO` | const `{compact, full}` URLs | Tycho-2 files, made by the CLI, not shipped |
| `catalogFromStars` | function | Packs `Star[]` into a catalog, full by default |
| `catalogFromBuffer` | function | Catalog from unpacked bytes (needs the unexported `fetchPlanes`) |
| `starAt` | function | Decodes the i-th star of a catalog |
| `loadCatalog` | async function | Fetches the shipped catalog or a file |
| `packStars` | function | Packs `FaintStar[]` into PackedStars |
| `packedStarAt` | function | Decodes the i-th packed or deep star |
| `packedStarsFromBuffer` | function | PackedStars from unpacked bytes |
| `packedStarColors` | function | The 512-entry B-V color table the shader reads |
| `isCompact` | function | Type guard PackedStars to DeepStars |
| `cellDirection` | function | J2000 direction of a place in a cube cell |
| `deepStarsFromBuffer` | function | DeepStars from unpacked bytes |
| `loadFaintStars` | async function | Fetches Hipparcos; returns `PackedStars` (a `DeepStars` when compact) |
| `loadDeepStars` | async function | Fetches Tycho-2 |
| `illuminanceFromMagnitude` | function | Magnitude to lux |
| `magnitudeFromIlluminance` | function | Lux to magnitude |
| `luminanceFromSurfaceBrightness` | function | mag/arcsec² to cd/m² |
| `surfaceBrightnessFromLuminance` | function | cd/m² to mag/arcsec² |
| `MAGNITUDE_ZERO_ILLUMINANCE` | const | Lux of magnitude 0 |
| `S10_LUMINANCE` | const | One S10 unit in cd/m² |
| `SUN_ILLUMINANCE` | const 128000 | Sun above the air, lux (also exported by nachtgestirn) |
| `SUN_MAGNITUDE` | const -26.74 | Sun's apparent magnitude |
| `Rgb` | type | Readonly RGB triple |
| `temperatureFromColorIndex` | function | B-V to K, Ballesteros |
| `temperatureFromColorIndexApprox` | function | B-V to K, Jensen et al. |
| `planckianLocus` | function | K to CIE xy, Kang et al. |
| `linearSrgbFromChromaticity` | function | xy to linear sRGB |
| `colorFromColorIndex` | function | B-V to linear sRGB at unit luminance |
| `colorFromColorIndexApprox` | function | Same, Jensen et al. |
| `ConstellationLines` | interface | `{ count, data }`, four Uint32 per line |
| `CONSTELLATIONS` | const | 88 `[abbreviation, name]` pairs |
| `ZODIAC` | const | 13 abbreviations |
| `CONSTELLATION_LINES` | const URL | Shipped lines file |
| `constellationsFromBuffer` | function | Lines from a `.bin` |
| `loadConstellations` | async function | Fetches lines |
| `constellationMask` | function | Abbreviations to the 128-bit mask the shader reads |
| `MilkyWay` | interface | Uploaded map: texture, sampler, luminance, stops, destroy |
| `MilkyWayFiles` | interface | A map's URL, width, luminance, stops, build hint |
| `MilkyWayImage` | type | ImageBitmap or RGBA bytes |
| `MILKY_WAY_MAPS` | const | `small` 2K, `large` 4K, `8k` (not shipped) |
| `MILKY_WAY_LUMINANCE` | const | cd/m² of a texel of 1 |
| `MILKY_WAY_STOPS` | const 12 | Log range of the 8-bit maps |
| `createMilkyWay` | function | Uploads a decoded map, fills log-correct mips (submits its own command buffer) |
| `loadMilkyWay` | async function | Fetch, decode, upload |
| `StarsPassOptions` | interface | Creation options (undocumented as a type) |
| `StarsParams` | interface | Per-frame parameters, 33 fields |
| `StarsPass` | interface | `update`, `encode`, `setCatalog`, `readStars`, `inspect`, `timings`, `destroy` |
| `EncodeOptions` | interface | `{ background?, timestampWrites? }` |
| `StarImage` | interface | One star as last drawn, `readStars` |
| `StarsInspection` | interface | Debug readback, `inspect` |
| `HaloLevel` | interface | One halo level, `inspect` |
| `createStarsPass` | async function | Makes the pass (no docstring) |
| `PARAMS_SIZE` | const 416 | Bytes of `ShParams` |
| `paramsData` | function | Packs `ShParams`; second argument typed by the unexported `Frame` |
| `deepStarBlocks` | function | CPU cull of deep-star blocks for a view; returns unexported `Vec3` |
| `haloGrid` | function | Halo grid size for a target |
| `haloLevels` | function | Levels a halo width needs |
| `haloLevelWidth` | function | Width a level stands for |
| `haloWeights` | function | Moffat shares per level |
| `wgsl` | namespace | 14 WGSL strings, below |

### WGSL (`wgsl` namespace): 14 exports, prefix `sh`/`SH_` for own code

| Name | Role |
|---|---|
| `params` | `ShParams`, `ShSplat`, `ShPiece`, `ShDeep`, constants; binding-free |
| `stars` | Star decoding, `shPixelRay`, `shProject`, `shPixelsPerRadian`, `shHaloSize`; needs `shParams`, `shCatalog`, `shFaint`, `shFaintColors` bindings |
| `bin` | `shBin`, `shTilePrepare`, `shTilePlace`, `shDeepSplat`; declares group 0 |
| `compose` | `shCompose`; declares group 0, output from `starsOutput` |
| `halo` | `shHaloDown`, `shHaloUp` |
| `lines` | `shLinePieces`, the constellation pass |
| `starsOutput(format)` | Group 1 output binding |
| `air`, `camera`, `seeing` | dunstkreis' (`dk` prefix), bundled |
| `glare`, `tonemap`, `vision`, `whitebalance` | helldunkel's (`hd` prefix), bundled |

Not exported: `milkyway.comp.wgsl` (the mip pass `createMilkyWay` runs). Not re-exported from `src/stars.ts`:
`tileIndexBits`; from `src/catalog.ts`: `fetchPlanes`.

## 2. Entry points and quick start

Fewest lines to stars on screen, shipped data only (rgba8unorm canvas with `STORAGE_BINDING`):

```ts
const catalog = await loadCatalog();
const pass = await createStarsPass(device, { format: "rgba8unorm", catalog });
pass.update({ skyRotation: stars.horizontalMatrix(time, observer), inverseViewProjection, ev100: -9 });
pass.encode(encoder, canvasTexture);
```

Four lines, plus a Milky Way in one more (`await loadMilkyWay(device)`, passed as `milkyWay`). With `background: true`
(the default) and no `background` texture, `noBackground` is bound: a black sky, fine.

Required: `format` (stars.ts:21). Everything else optional. Per frame, a caller realistically needs `skyRotation`,
`years`, `inverseViewProjection`, `ev100`; `air`, `seeing`, `time` for the horizon.

Concepts a newcomer must learn: EV100 and cd/m² (the sky contract), ENU and the J2000-to-ENU rotation, the
inverse view-projection plus `projectionDistance` as dunstkreis takes it, compact vs full layouts, the knee/halo model,
`displayEV100` when another pass exposes. Ten or so; the first four are shared with every himmelszelt package.

## 3. Conventions

Factory: `createStarsPass(device, options): Promise<StarsPass>`, async (pipelines via `createComputePipelineAsync`),
`update(Partial<StarsParams>)`, `encode(encoder, target, { background, timestampWrites })`, no own submit. Caller owns
the target, background, `MilkyWay`, blue noise and air textures; the pass owns its buffers and `destroy()` frees them.
`createMilkyWay` submits its own command buffer for the mips (milkyway.ts:247). Assets: `new URL("../data/...",
import.meta.url)` plus `fetch`. Units: lux, cd/m², EV100, degrees for every angle in the API (`occluder.angularDiameter`,
`air.horizon`, `viewerFov`), pixels for `psfPixels`, `constellationWidth`, `constellationGap`, `maxRadius`.

Inconsistencies inside the package:

- One name, two meanings, option vs param: `faintStars` is data (stars.ts:27) and a count (stars.ts:128); `deepStars`
  is data (stars.ts:31) and a magnitude (stars.ts:130); `milkyWay` is a `MilkyWay` (stars.ts:35) and a multiplier
  (stars.ts:117); `constellations` is line data (stars.ts:33) and a selection (stars.ts:135). `background` is a boolean
  option (stars.ts:48) and a texture in `EncodeOptions` (stars.ts:195).
- Two knobs for one thing: `starLight`/`milkyWay` multipliers (stars.ts:116-117) and `starCompensation`/
  `milkyWayCompensation` in stops (stars.ts:122-123), multiplied together (stars.ts:466-467). The site uses the
  multipliers only as on/off (renderer.ts:578-579).
- `StarsPass.update` says it "writes the uniforms" (stars.ts:206); it only assigns (stars.ts:979-981), `encode` writes
  (stars.ts:1122).
- `catalogFromBuffer`, `packedStarsFromBuffer`, `deepStarsFromBuffer` say "once `fetchPlanes` has unpacked them"
  (catalog.ts:112, 264, 335), but `fetchPlanes` (catalog.ts:133) is not exported.
- `loadConstellations` fetches a raw `.bin` (constellations.ts:137-141); every other loader uses the gzip byte-plane
  container (catalog.ts:138-158).
- `loadCatalog(from: CatalogVariant | string | URL)` collapses to `string | URL` in the d.ts (catalog.ts:176): the
  `"compact" | "full"` hint is lost for autocompletion.
- `loadFaintStars` returns `PackedStars` that is a `DeepStars` at runtime when compact (catalog.ts:296-300): callers
  need `isCompact` to see it.
- Map keys `small`, `large`, `8k` (milkyway.ts:188-197): mixed naming; nachtgestirn uses `"512"`, `"1k"`, `"2k"`, `"4k"`.
- WGSL override defaults differ from TS defaults: `SH_DITHER = true` (compose.comp.wgsl:37) vs `dither` false
  (stars.ts:547). A consumer composing `wgsl.compose` gets dither on.
- `encodeOptions.timestampWrites` bypasses `begin` (stars.ts:1259-1264): with `debug`, `timings()` then omits "compose".
- `knee` defaults to 1 (stars.ts:248) while `headroom` is an option (stars.ts:40); the site sets `knee: headroom`
  (renderer.ts:566). The HDR case needs a second, coupled setting.
- No `pixelRatio`: `psfPixels`, `constellationWidth`, `constellationGap` are device pixels; the site scales the line
  params by `pixelRatio` but not `psfPixels` (renderer.ts:576-577). dunstkreis' sky pass takes `pixelRatio`.

Inconsistencies with nachtgestirn (each also listed there):

- Defaults: `format` required here (stars.ts:21), defaulted to rgba16float in nachtgestirn (moon.ts:445); `toneMap`
  "neutral" here (stars.ts:538), `false` there (moon.ts:446); `background` true here (stars.ts:540), false there
  (moon.ts:448). Same option names, opposite defaults.
- Air input: here dunstkreis' GPU air texture plus `horizon` in degrees (stars.ts:88); nachtgestirn takes a CPU
  `refractionTable` built from callbacks, `horizon` in radians (orientation.ts:193).
- Occluder: here `occluder.direction` is where the Moon shows, lifted (stars.ts:81-83); nachtgestirn's `direction` is
  the true direction when `refraction` is given (moon.ts:158-160). A caller must lift one and not the other.
- Artistic offset: `starCompensation` here, `exposureCompensation` there (moon.ts:188).
- Dither: blue noise here (`blueNoise` option, stars.ts:44-45), `hdDither` there (moon.comp.wgsl:818) with no option.
- `update` writes nothing here, writes the uniform immediately there (moon.ts:727-731).
- Clashing names when both are imported: `SUN_ILLUMINANCE`, `PARAMS_SIZE`, `paramsData`, `EncodeOptions`, `wgsl`.

WGSL prefixing: own identifiers `sh`/`SH_` throughout; bundled `dk*` and `hd*` keep their owners' prefixes, so a
consumer who also concatenates dunstkreis' or helldunkel's own snippets gets duplicate declarations (wgsl/index.ts:18-19).

## 4. Scope

Does not belong in the 1.0 surface (internal layout frozen forever once exported): `paramsData` with its unexported
`Frame` argument (stars.ts:328-349, 451), `PARAMS_SIZE` (stars.ts:224), `deepStarBlocks` (stars.ts:412, returns
unexported `Vec3`), `haloGrid`, `haloLevels`, `haloLevelWidth`, `haloWeights` (stars.ts:277-325), `packedStarColors`
(catalog.ts:276), `COMPACT_BLOCK_WORDS`, `DEEP_STEPS`, `cellDirection`, `isCompact` (catalog.ts:218-233, 329),
`constellationMask` (constellations.ts:144). Tests use most of them; the site uses none
(`site/src` imports: see below). They fit an `@himmelszelt/sternenheer/internals` entry or `@internal` plus no export.

Only the site uses: `readStars`/`StarImage` (starpatch.ts), `inspect`/`StarsInspection` (passes.ts), `debug`,
`timings`. Fine as debug API, but they fix the splat layout (48 bytes, stars.ts:228) as API through `StarImage`.

Exports used by neither site nor docs nor tests: `SUN_MAGNITUDE`, `MAGNITUDE_ZERO_ILLUMINANCE`, `S10_LUMINANCE`,
`surfaceBrightnessFromLuminance`, `colorFromColorIndexApprox`, `MILKY_WAY_STOPS`, `catalogFromBuffer`,
`packedStarsFromBuffer`. Cheap, documented, keep or drop by taste.

Missing for 1.0:

- Moving point sources: planets (pending per CLAUDE.md), satellites, a nova. The catalog is static; `setCatalog` per
  frame re-uploads it (stars.ts:714-739). A small per-frame `points: { direction, illuminance, color }[]` list binned
  with the catalog is the hook; adding it later is not breaking, but the binning's index bits (stars.ts:352-356) and the
  splat layout should leave room now.
- A view, not a texture, as target and background: `encode` calls `target.createView()` (stars.ts:1257), so a cube map
  face, an array layer or a mip cannot be written. Widening the type later to `GPUTexture | GPUTextureView` is not
  breaking, but the size then has to come from somewhere.
- A depth or coverage input for a rasterizer that draws the sky last (see 7).
- Constellation labels: none, and a compute pass should not draw text (see the constellations section).

Dead or duplicate: `setCatalog(null)` keeps running the deep pass whose sums compose discards (stars.ts:1207-1228 vs
compose.comp.wgsl:162-163). `deepStars` and `faintStars` are silently dropped without `catalog` (stars.ts:587, 636).
`setCatalog` with another catalog silently pairs the shipped lines with the wrong stars (lines index catalog rows,
constellations.ts:113-118). `CONSTELLATIONS` names "Ser" "Serpens Cauda" (constellations.ts:79) though the lines hold
both halves of Serpens.

The `let p = params` pitfall: gone. No whole-struct copy of `shParams` remains in `src/wgsl/`. The one `let p =` left is
`let p = shParams.inverseViewProjection;` (stars.wgsl:138), a `mat4x4f`, no array, no spill risk. `ShParams` no longer
holds `array<vec4f, 32>` or `array<vec4f, 128>`; its only array is `haloWeights: array<vec4f, 3>` (params.wgsl:79),
indexed straight from the uniform (halo.comp.wgsl:75). `constellations` is a `vec4u` indexed from the uniform
(lines.comp.wgsl:198). `DkSeeing` is passed by value to `dkScintillation` (bin.comp.wgsl:101), eight floats, no array.
The memory note `feedback_wgsl_uniform_copies` ("sternenheer still has it") is stale and can be updated; confirming 0
scratch with the RADV stats is the one check left.

## 5. Defaults and simplicity

Every option but `format` can be omitted; every param can be omitted (stars.ts:236-269). Physical defaults: lux from
magnitudes, `MILKY_WAY_LUMINANCE` calibrated, `starCompensation` 0, `halo` 1 (moves light, adds none), `glare` 0 (a
camera), `scintillation` 1. Findings:

- `ev100` -6 (stars.ts:241): a moonlit sky. Reasonable; the doc gives -9 for moonless.
- `knee` 1 is wrong on HDR targets made with `headroom` > 1; default it to `headroom`.
- `capacity` 64 (stars.ts:543) overflows with `faintStars`: the site raises it to 256 (renderer.ts:383). Default it from
  the star count (64 for the BSC, 256 with Hipparcos), or document the rule next to `faintStars`.
- `skyRotation` identity and `inverseViewProjection` looking north at the horizon: a valid but arbitrary sky; fine.
- `constellations: []` with `constellationOpacity: 0.1`: off unless asked, good.
- `displayEV100: null` meaning "same as `ev100`": fine, but the pairing `ev100: UNIT_EV100, displayEV100: ev100` the
  site uses (renderer.ts:563-564) is the main integration pattern and deserves a README line.
- `background: true` with no background texture draws over black; with `toneMap` "neutral" that is a standalone
  canvas. Sensible alone, but the opposite of nachtgestirn (see 3).

Simplicity: 33 per-frame params, 15 options. Removable without loss: `starLight`/`milkyWay` (use the compensations, and
absence of data or a boolean for off), `maxRadius` (an internal cap), `threshold` (a quality lever, could become an
option). The four `constellation*` style params go if constellations leave the pass.

## 6. Scalability

Levers: catalog layout (compact/full), `faintStars` data and count, `deepStars` data and magnitude, `magnitudeLimit`,
Milky Way map (none, 2K, 4K, 8K), `halo` (0 frees the grid), `glare` (widens radii, more tiles per star), `air`,
`seeing`, constellations, `tileSize`, `capacity`, `threshold`, `maxRadius`, target size, `debug`.

Measured at 1920x1080 (bench.json), time, GPU memory, download:

| Configuration | ms | GPU MB | Download |
|---|---|---|---|
| Catalog alone, compact, no halo, no map, no air | 0.044 | 3.3 | 89 KB |
| Chapter sky: BSC + Hipparcos, halo, 2K map, air | 0.143 | 42.9 | 1.48 MB |
| Same + twinkle + lines + 4K map | 0.165 | 76.8 | 4.63 MB |
| Chapter sky at 1280x720 | 0.101 | 29.8 | 1.48 MB |
| Chapter sky at 3840x2160 | 0.438 | 111.4 | 1.48 MB |
| Chapter sky + Tycho-2 (2.4 M stars) | 0.652 | 82.7 | 13.5 MB |
| 8K map (from README, not benched) | | +171 MiB | 18.5 MB |

`budget-rows.ts` defines rows `halo`, `faint`, `milkyway`, `twinkle`, `lines` and `1440p` that `bench.json` lacks: the
data is stale against its own row list. At 2560x1440 the chapter sky interpolates to about 0.2 ms (compose scales with
pixels: "half of a frame is the last pass", chapter text), the catalog alone to about 0.07 ms. "Stars and a small Moon"
at 1440p is therefore about 0.3 ms with nachtgestirn's 0.06 to 0.08 ms on top: a third of a millisecond, not "a small
fraction". The floor is the full-target compose plus its background read, about 16 B/pixel read and written each.

Memory drivers per the code at 1080p: tiles `n * capacity * 4` (8,160 tiles: 2.1 MB at 64, 8.4 MB at 256,
stars.ts:919-923); splats 48 B per star (118 k stars: 5.7 MB, stars.ts:731-737); halo grid at half size plus margin
with two pyramids of rgba16float and an f32x3 sum buffer (about 15 MB, stars.ts:824-857); deep sums 12 B per target
pixel (24.9 MB, stars.ts:683); the 2K map with mips 11.2 MB; line buffers 0.55 MB even when off (see the
constellations section).

Per frame vs on change: everything runs every `encode`. The bin pass reprojects every star (stars.ts:1193-1205), the
lines pass every piece, the halo pyramid every level, the deep cull on the CPU (stars.ts:690-707, 384 cells, cheap),
plus a `constellationMask` and per-pass `createBindGroup` calls (stars.ts:1151, 1202, 865, 1236, 1255). Stars are fixed
in J2000, but the rotation, the twinkle time and the exposure change the bin's output, so caching pays only for a
static view with twinkling off. With the catalog alone at 0.044 ms total and compose being half, a "bin only when
`skyRotation`, view, air, exposure or time changed" flag saves at most 0.02 ms: low priority. The halo pyramid is
recomputed even when no star crossed the knee.

Two `encode` calls before one submit share one uniform buffer written by `queue.writeBuffer` (stars.ts:1122), so both
draw with the second call's params: cube faces or stereo views in one encoder are broken. The tile buffers are also
reallocated on every size change (stars.ts:903-932), so alternating targets of two sizes thrash.

## 7. Composability

Inputs: J2000-to-ENU rotation, years, inverse view-projection, EV100, optional background in cd/m² (float texture,
target size), optional dunstkreis air texture and seeing block, an occluder disc, `horizonZ`. Outputs: one storage
write per pixel: with `background` the composed, exposed and optionally tone-mapped sky, alpha 1; without, the stars'
light alone, alpha 0, to add. No depth, no coverage, no separate star layer.

(a) Compute full-sky frame behind dunstkreis' air and gewoelk's clouds: works today and is what the hero does
(sky to rgba32float, stars over it with `toneMap: false`, nachtgestirn over that, clouds via `over`, renderer.ts:607-644).
Costs: three full-frame float textures (background, composed, exposed) and each pass a full read plus write. The stars
need no sky transmittance texture; extinction comes from the air table, consistent with the sky pass as both use
dunstkreis' tables. The Moon hides stars only through `occluder`, a hard disc (compose.comp.wgsl:146) that ignores the
refraction's squeeze of the disc near the horizon; the Moon pass adds itself over the background instead of covering
it (moon.comp.wgsl:805), so this disc is the only thing removing stars behind the Moon. Clouds cover later by their
own transmittance: fine.

(b) Rasterizing renderer: the pass writes every pixel by compute, so it must run before geometry into an offscreen
texture that is then drawn as the background, or composited where depth is far. No depth input means it cannot skip
covered pixels. Cube map for lighting: blocked by `encode` taking a `GPUTexture` (stars.ts:1257); the pixel-sized PSF
and the per-target halo grid make a 6-face cube of stars meaningless for lighting anyway, while the Milky Way alone
would be a fine cube input. Missing hooks: target view and size, a depth or mask texture, an "additive into target"
mode without a second texture (needs read-write storage of rgba16float, the "texture-formats-tier1"/"tier2" features,
or a render-pipeline blend), and a Milky-Way-only lookup function or cube bake for IBL.

Air dependency: without dunstkreis there is no way to feed refraction or extinction; the air texture's layout is
dunstkreis' private format (`createAirTexture`). That is "decoupled" only in the npm sense.

## 8. Docs

README vs code:

- "never narrower than a pixel" (README.md:21) vs `max(psfPixels, 0.6)` (bin.comp.wgsl:121, stars.ts:90).
- `npx @himmelszelt/sternenheer data hipparcos tycho   # 15 MB and 200 MB downloaded once` (README.md:119): the CLI
  fetches the built files from the mirror first (scripts/data.mjs:25-29, 47), 1.3 MB and 26 MB; the 15/200 MB apply
  only with `--build`.
- README's feature list says the lines are "the same at any exposure", but they pass white balance, dark adaptation and
  the tone curve (compose.comp.wgsl:174 vs 181-191).
- Quick start matches the code. It omits the `displayEV100` pairing for a renderer that exposes later.

JSDoc: 6 of 72 exports lack a docstring: `createStarsPass`, `StarsPassOptions` (its fields are documented),
`EncodeOptions`, `Rgb`, `SUN_MAGNITUDE` (shares `SUN_ILLUMINANCE`'s), `wgsl` (documented in wgsl/index.ts but not on
the re-export). `capacity` (stars.ts:55) shares `tileSize`'s comment.

Sources in code: Ballesteros 2012, Kang et al. 2002, Jensen et al. 2001 (color.ts), Abramowitz and Stegun 7.1.26
(stars.ts:283), Masana et al. 2021 (milkyway.ts:168-171), Hoffleit and Warren, Høg et al. 2000, ESA 1997 (catalog.ts,
data/README.md), CIE glare (compose.comp.wgsl:57). The Moffat profile has no citation (stars.ts:309-314).

Licenses: `files` (package.json:33-48) ships `brightstars*`, `constellations.*`, `milkyway-2k/4k`, `milkyway.json`,
`LICENSE.md`, `LICENSE-d3-celestial.txt`, `README.md`; no `hipparcos*`, no `tycho*`, no 8K map. ESA data stays out of
the npm package: verified. But `data/hipparcos.csv` (ESA, CC BY-NC 3.0 IGO) is checked into the public repository
(`git ls-files`), and the asset mirror's `assets.json` lists built `hipparcos*.bin.gz` and `tycho*.bin.gz` as "built"
assets, redistributed from GitHub releases. Both are allowed non-commercially with credit, and `data/LICENSE.md` states
the terms; worth a deliberate decision (11). `data/LICENSE.md` also quotes the Yale BSC's request that "the files not
be redistributed altered", while the package ships a recoded compact file and a CSV with 310 filled-in B-V values.

## 9. Tests

Covered (pure): catalog contents and Sirius, `catalogFromStars` round trip, compact precision, Hipparcos and Tycho
packing (skipped without files), shipped lines join the right stars, light and color formulas, deep-block culling,
halo weights, params packing including flags and seeing offsets, EXR decoder. Covered (GPU, opt-in): every pass
compiles from its declared fragments, refraction lift and transmittance of a low star, full-tile brightest-first, dither
off/on, compact vs full on GPU, halo light conservation and resolution independence, halo-off allocates nothing, Milky
Way mean-of-light mips, 8K vs 4K.

Not covered: constellation lines on the GPU (only the mask and packing), `occluder`, `background: false` alpha 0 and
additive contract, tone curves, `setCatalog`, two `encode`s per submit, target size changes, `destroy` leaks, `debug`
timings. Useful: the GPU tests pin the physics; the missing contract tests are the ones a 1.0 freeze needs.

## Constellations: cost and options

How they enter:

- Data: `constellations.bin` 4.4 KB (743 lines of Uint16 triples: constellation, star A, star B as BSC row indices),
  `CONSTELLATIONS` (88 names), `ZODIAC`, `loadConstellations`, `constellationMask`. Indices only fit the shipped BSC in
  its order.
- Pass: own compute pass `shLinePieces` (lines.comp.wgsl, 95 lines): each line in 8 pieces along the great circle, lifted
  by the air, projected, binned into the same tile grid as the stars but into separate `lineCounts`/`lineEntries`
  (16 per tile). Compose: three bindings (compose.comp.wgsl:19-21), `shLinesAt` (106-118), one guarded call (171-175).
- Uniform: `lineColor`, `lineOpacity`, `lineWidth`, `lineGap`, `constellations: vec4u`: 12 of the 104 words
  (params.wgsl:60-68); `ShPiece` (params.wgsl:127-136), two constants (156-157).
- Shader branches: compose `if (shParams.lineOpacity > 0.0)`, uniform, no divergence. The bin pass (bin.comp.wgsl) and
  `stars.wgsl` contain zero constellation code; the lines pass reuses `shStarDirection` and `shProject`.
- TS: about 45 lines of stars.ts (options 32-33, params 133-142, defaults 263-267, constants 225-227, packing 491-500,
  buffers 758-770, tiles 924-929, encode 1144-1169 and 1247-1249, inspect 1045 and 1108-1109, destroy), 5 of 33 params.

Cost when off (no `constellations` data or empty selection):

- Create: the lines shader module and pipeline are always compiled (stars.ts:573-576, 611).
- Memory: `lineEntries` 64 B and `lineCounts` 4 B per tile, always allocated (stars.ts:924-929): 0.55 MB at 1080p,
  0.98 MB at 1440p, 2.2 MB at 2160p; plus 400 B of piece and line buffers. Against the 3.3 MB of the cheapest measured
  configuration at 1080p that is 17%.
- Per frame: one `clearBuffer` of `lineCounts` (32 KB at 1080p, stars.ts:1149), one uniform compare per pixel in
  compose, `constellationMask([])` on the CPU. Time: not measurable at the bench's resolution. A possible effect of the
  inlined loop on compose's register count and occupancy is unmeasured; RADV's shader stats would settle it.

Cost when on: 5,944 invocations of the lines pass (two star decodes, two air lookups, four projections, tile walks
with atomics), and in compose a loop over at most 16 pieces in tiles that hold lines. Measured only as part of a
bundle: twinkle plus lines plus the 4K map add 0.022 ms to the 0.143 ms chapter sky at 1080p (bench rows "air" vs
"large"), so lines cost at most 15% and likely a few hundredths of a millisecond.

Answer: no, removing constellations would not make the star rendering noticeably faster, and only modestly simpler:
the bin pass is untouched by them, compose loses 25 lines, 3 bindings and one uniform branch, the TS loses about 45
lines and one pipeline, and the off state saves about 1 MB at 1440p and one pipeline compile. The stronger reasons to
move them are semantic: lines are a display overlay but run through white balance, the rods' blue shift and the tone
curve (compose.comp.wgsl:174 before 181-191), and with `toneMap: false` through the next pass' tone curve too; they
couple the pass to the BSC's row order; and labels ("star signs") cannot live in a compute pass at all.

Options:

1. Keep in the pass (status quo), but allocate line buffers and compile the pipeline only when `constellations` data
   is given, and add the lines after the tone curve. Non-breaking, cheapest change.
2. A separate optional pass in the same package, `createConstellationsPass(device, { format, lines })`, run after the
   final tone map (or after nachtgestirn), with the same `skyRotation`, view, `air`, `horizonZ`, `occluder` inputs, as
   a compute pass on its own tiles or as a render pipeline with blending. Removes 5 params, 3 bindings and 12 uniform
   words from `StarsPass`, and fixes the overlay semantics. Breaking, so it has to happen before 1.0.
3. Site code: 743 lines and 1,486 endpoints are trivial on the CPU with sternzeit plus dunstkreis' `liftedDirection`,
   drawn as SVG or canvas 2D with labels in the DOM. Simplest library, but every user who wants a star chart rebuilds
   it, and the CPU projection must match the bent GPU projection (`shProject`, stars.wgsl:340-361).

Recommendation: option 2, keeping the data exports and adding a CPU helper for label anchors (a J2000 direction per
constellation) so any renderer can place names; no text in the library.

## 10. Findings, ranked

P0 (must change before 1.0, breaks callers later):

1. Broken types: `dist/index.d.ts` line 1 imports `./spiral-D4xOWLua-BDfb0zYx-C-6T8guX.js`, which has no `.d.ts`. A
   strict consumer without `skipLibCheck` gets TS7016; with it, every `wgsl.*` string is `any` (checked with TS 6 against
   the current dist). Fix: emit the WGSL chunk's declarations, or inline the WGSL into `index.js` (one chunk).
2. Dual-meaning names: `faintStars`, `deepStars`, `milkyWay`, `constellations` mean data in `StarsPassOptions` and a
   count, a magnitude, a multiplier, a selection in `StarsParams` (stars.ts:27/128, 31/130, 35/117, 33/135). Fix:
   rename the params, e.g. `faintStarCount`, `deepStarMagnitude`, drop `milkyWay`, `constellationNames`.
3. Redundant multipliers: `starLight`/`milkyWay` beside `starCompensation`/`milkyWayCompensation` (stars.ts:116-123).
   Fix: keep the stops, drop the multipliers, use data absence or `drawStars`/`drawMilkyWay` booleans for off.
4. Internals frozen as API: `paramsData` (typed by unexported `Frame`), `PARAMS_SIZE`, `deepStarBlocks`, `halo*`,
   `packedStarColors`, `COMPACT_BLOCK_WORDS`, `DEEP_STEPS`, `cellDirection`, `isCompact`, `constellationMask`. Fix: move
   to a `./internals` subpath export or stop exporting; export `Frame` if `paramsData` stays.
5. Defaults opposite to nachtgestirn's for the same option names: `format` (required vs rgba16float), `toneMap`
   ("neutral" vs false), `background` (true vs false) (stars.ts:21, 538, 540; moon.ts:445-448). Fix: pick one
   contract for both, preferably linear, no background, rgba16float, as a compositing renderer wants.
6. Occluder semantics: `occluder.direction` is the lifted direction (stars.ts:81-83), nachtgestirn's `direction` the
   true one with refraction. Fix: take the true direction and lift it in compose with `dkAirLifted` when `air` is set.
7. Constellations' place (if option 2 is chosen): moving them out after 1.0 breaks `StarsPassOptions` and 5 params.
   Fix: decide now (11).

P1 (should):

1. Two `encode`s per submit share one uniform (stars.ts:1122). Fix: a small ring of uniform buffers per encode, or
   document one encode per submit.
2. `encode` takes `GPUTexture` and creates the default view (stars.ts:1257). Fix: accept `GPUTextureView` with an
   explicit size, for cube faces, layers and mips.
3. Lines bypass the display: added before white balance, dark adaptation and tone map (compose.comp.wgsl:171-191).
   Fix: add them after `shToneMap`, or in their own post pass.
4. Line buffers and the lines pipeline exist without line data (stars.ts:573-576, 611, 758-770, 924-929). Fix: create
   them only when `constellations` is given.
5. `fetchPlanes` unexported but required by three `*FromBuffer` docs (catalog.ts:112, 133, 264, 335). Fix: export it, or
   let the `*FromBuffer` functions take the gzip container directly.
6. Loaders only `fetch` URLs (catalog.ts:139, milkyway.ts:289): no bytes, no `Response`, no Node. Fix: accept
   `string | URL | ArrayBuffer | Response`.
7. Bundler hazard: Vite emits every `new URL("../data/...", import.meta.url)` that exists at build time, used or not:
   with the CLI run, Tycho (26 MB), the 8K map (18.5 MB) and ESA files land in an app's dist (catalog.ts:170-173,
   289-292, 425-428; milkyway.ts:188-197). Likely, verify with a Vite build of the packed tarball. Fix: one module
   per asset family, or URLs built lazily inside the loaders.
8. No consumer smoke test: the site imports source, never the packed package. Fix: a CI job that `pnpm pack`s and
   builds a minimal Vite app, typechecked strict without `skipLibCheck`.
9. `knee` does not follow `headroom` (stars.ts:248 vs 40). Fix: default `knee` to `headroom`.
10. `capacity` 64 is too small with faint stars (site uses 256, renderer.ts:383). Fix: derive the default from the
    star count.
11. Moving points (planets) have no hook. Fix: reserve a per-frame `points` param in the 1.0 design, even if empty.
12. `bench.json` lacks six of `BUDGET_ROWS`' rows, including `lines` and `1440p`. Fix: rerun the bench before quoting
    1.0 numbers.

P2 (nice):

1. `update` JSDoc says it writes uniforms (stars.ts:206). Fix: "takes the parameters over; `encode` writes them".
2. `timestampWrites` skips the debug clock's "compose" entry (stars.ts:1259-1264). Fix: write both or document.
3. `SH_DITHER = true` vs TS default false (compose.comp.wgsl:37, stars.ts:547). Fix: WGSL default false.
4. `loadCatalog` parameter type collapses (catalog.ts:176). Fix: `CatalogVariant | (string & {}) | URL`.
5. `loadMilkyWay` never closes the decoded `ImageBitmap` (milkyway.ts:295-299). Fix: `image.close()` after upload.
6. Per-frame `createBindGroup` for every pass and halo level (stars.ts:865, 1151, 1202, 1236, 1255). Fix: cache by
   resource identity.
7. `MILKY_WAY_MAPS` keys `small`/`large`/`8k` (milkyway.ts:188). Fix: `"2k"`, `"4k"`, `"8k"`, as nachtgestirn sizes.
8. `CONSTELLATIONS` "Serpens Cauda" for all of Serpens (constellations.ts:79). Fix: "Serpens".
9. `pixelRatio` missing; `psfPixels` and line widths in device pixels. Fix: a `pixelRatio` param as dunstkreis has.
10. README: PSF floor (README.md:21) and ESA download sizes (README.md:119) wrong. Fix: 0.6 px; mirror sizes first.
11. Occluder is a hard, unsqueezed disc (compose.comp.wgsl:146). Fix: an ellipse from the air's squeeze, antialiased.
12. Deep pass runs after `setCatalog(null)` (stars.ts:1207). Fix: skip it without a catalog.
13. Moffat profile uncited (stars.ts:309-314). Fix: cite Moffat 1969.
14. Bundled `dk*`/`hd*` snippets collide with a consumer's own copies (wgsl/index.ts:18-19). Fix: document, or wrap
    them under `sh` with `prefixed`.

Counts: P0 7, P1 12, P2 14.

## 11. Open questions for Daniel

1. Constellations: keep in `StarsPass` (option 1), separate pass (option 2), or site only (option 3)?
2. One default contract for both packages: linear rgba16float, no background, no tone map (compositor first), or
   tone-mapped canvas first?
3. Internals: a `./internals` subpath (semver-exempt) or unexported?
4. Air input: keep dunstkreis' GPU air texture as the one contract (sternenheer) or also accept a CPU refraction table
   as nachtgestirn does, so a renderer without dunstkreis can still lift stars?
5. Planets for 1.0, or reserve the hook only?
6. ESA data: keep `hipparcos.csv` in the public repo and built ESA files on the public mirror (allowed under CC BY-NC
   with credit), or build-only from HEASARC?
7. Yale BSC "not redistributed altered": is the recoded compact file and the B-V fill acceptable to you, or ship
   `catalog.dat`-faithful data plus a converter?
8. Accept about 0.3 ms at 1440p for the chapter sky plus a small Moon as the 1.0 budget, or set a lower target that
   needs a sky-only compose (no background read) path?
