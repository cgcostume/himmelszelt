# API review: @himmelszelt/rundbild, 2026-11-28

Package `packages/rundbild`, version 0.1.0, entries `.` and `./wgsl`. Read: `src/*.ts`, `src/wgsl/*`, README,
package.json, rolldown config, tests, the chapter's code example (`site/src/content/chapters/rundbild.mdx:199-247`),
every consumer in `site/src` and the other packages, `site/src/components/rundbild/bench.json`. Typecheck clean.
Tests not run: `pnpm test` rebuilds `dist`, which the read-only rule excludes.

Only dunstkreis uses rundbild outside the site, and only `wgsl.cube`, inlined verbatim with its `rb` names
(`packages/dunstkreis/src/wgsl/index.ts:58`). Every TS export is used by the site alone.

## 1. Surface inventory

### `.` (22 exports: 9 values, 13 types)

| Name | Kind | What |
|---|---|---|
| `createPanoramaPass` | async fn | cube map to a 2D panorama, `{ projection, format }` required |
| `PanoramaPass`, `PanoramaPassOptions`, `PanoramaProjection` | type | encode(encoder, cube, target); samples, azimuthOffset (deg), cubified, sourceFormat; 4 projections |
| `createCubeFromPanoramaPass` | async fn | rgba16float panorama to rgba16float cube map with mips |
| `CubeFromPanoramaPass`, `CubeFromPanoramaOptions` | type | encode(encoder, panorama, cube); projection, azimuthOffset, samples, cubify |
| `createEnvironmentBlendPass` | async fn | fade two cube maps by light, with mips |
| `EnvironmentBlendPass`, `EnvironmentBlendOptions` | type | encode(encoder, a, b, target, t, { a, b }), destroy; aCubified, bCubified, cubify |
| `mixCoefficients` | fn | lerp of SH arrays |
| `createIrradiancePass` | async fn | SH order 2 + irradiance cube map |
| `IrradiancePass`, `IrradiancePassOptions` | type | `sh`, `irradiance`, encode, readSH, destroy; size, cubified, sourceFormat |
| `createBc6hPass` | async fn | GPU BC6H encoder (Narkowicz) |
| `Bc6hPass`, `Bc6hPassOptions`, `Bc6hEncodeOptions` | type | encode(encoder, src, dst, { layer, level }), destroy; quality |
| `decodeRgbe`, `encodeRgbe` | fn | Radiance HDR read and write, Float32 RGBA |
| `RgbeImage` | type | width, height, pixels |
| `wgsl` | namespace | same as `./wgsl` |

### `./wgsl` (11 exports)

| Name | Kind | Binding-free | Identifiers |
|---|---|---|---|
| `cube` | string | yes | `rbCubePointAt`, `rbCubeDirection`, `rbCubeDirectionAt`, `rbSphereFromCube`, `rbCubeFromSphere`, `rbCubifyFace` |
| `panorama` | string | yes | `rbPanoramaUv`, `rbPanoramaDirection`, 4x `rb*Uv`/`rb*Direction`, `rbPanoramaLocal`, `rbPanoramaWorld`, `rbSignNotZero`, `RB_EQUIRECTANGULAR`, `RB_OCTAHEDRAL`, `RB_FISHEYE`, `RB_SPHERE_MAP`, `RB_PANORAMA_PI` |
| `ground` | string | yes | `rbGroundedDirection`, `rbGroundedMeets`, `rbGroundedReach`, `rbLiftedHorizonDirection`, `rbStretchedLods`, `rbGroundedGap` |
| `spiral` | string | yes | `rbGoldenAzimuth` |
| `workgroupSum(threads, subgroups)` | fn | yes | `rbWorkgroupSum` (reisszeug, renamed) |
| `panoramaPass` | string | no (pass) | `rbPanorama`, group 0 bindings 0, 1 |
| `environment` | string | no (pass) | `rbCubeFromPanorama`, `rbBlend`, `rbCubeMip`, bindings 0 to 5 |
| `irradiance` | string | no (pass) | `rbProjectSH`, `rbIrradianceCube`, `rbSHBasis`, `rbIrradianceFromSH`, bindings 0 to 3 |
| `bc6h` | string | no (pass) | `rbEncodeBc6h`, ~25 helpers |
| `panoramaOutput(format)` | fn | no | group 1 binding 0 |
| `cubeOutput(format)` | fn | no | group 0 binding 4 |

32 binding-free identifiers (27 functions, 5 constants), all `rb`/`RB_`. Internal helpers leak as public names:
`rbSignNotZero`, `rbPanoramaLocal`, `rbPanoramaWorld`, `rbCubifyFace`, `rbGroundedGap`, `RB_PANORAMA_PI`.
`src/wgsl/goldenset.wgsl` is in the tree, not exported, "parked" (goldenset.wgsl:7-9): dead.

### Use outside the package

| Used by other packages | Site only | Nowhere outside tests |
|---|---|---|
| WGSL `cube` (dunstkreis, verbatim) | all four `create*Pass`, `mixCoefficients`, `decodeRgbe`, `encodeRgbe`, `PanoramaPass`, `CubeFromPanoramaPass`, `IrradiancePass`, `Bc6hPass`; WGSL `panorama`, `ground` | `*Options` types, `RgbeImage`, `EnvironmentBlendPass`; WGSL `spiral`, `workgroupSum`, `panoramaPass`, `environment`, `irradiance`, `bc6h`, `panoramaOutput`, `cubeOutput` |

## 2. Entry points and quick start

HDRI file to cube map and back out, the chapter's example (rundbild.mdx:199-247): about 35 lines, of which 25 are the
caller's texture plumbing: f32 to f16 upload (`new Float16Array(pixels)`), face size `Math.ceil(width / Math.PI)`, a
cube with `mipLevelCount`, `STORAGE_BINDING | TEXTURE_BINDING` and `textureBindingViewDimension: "cube"`. The library
part is 4 lines.

Irradiance from any cube map: 3 lines (`await createIrradiancePass(device)`, `encode`, submit), then bind `sh` or
`irradiance`. Shortest useful path in the package.

Required: `PanoramaPassOptions.projection` and `.format` (panorama.ts:16-18). Everything else optional:
`createCubeFromPanoramaPass(device)`, `createEnvironmentBlendPass(device)`, `createIrradiancePass(device)`,
`createBc6hPass(device)`.

## 3. Conventions

- Factories: `createXPass(device, options?)`, async, compile with `createComputePipelineAsync`. Consistent.
- Running: `encode(encoder, ...)` begins its own compute pass on the caller's encoder; `readSH` submits its own copy.
  index.ts:2 says "records into passes the caller owns", which is not what happens: it records into the caller's encoder.
- Ownership: `IrradiancePass` owns its outputs (`sh`, `irradiance`, ibl.ts:86-98); panorama, cube and blend passes
  write into caller textures; BC6H owns a growing block buffer (bc6h.ts:57). `PanoramaPass` and
  `CubeFromPanoramaPass` have no `destroy` (panorama.ts:42-48, environment.ts:67-73), the other three do.
- Units: whatever the source holds (cd/m² or relative); irradiance in lux from cd/m². `azimuthOffset` in degrees in TS
  (panorama.ts:25, environment.ts:59), radians in WGSL (panorama.wgsl:83).
- Formats: rgba16float everywhere written, except `PanoramaPass` (rgba16float or rgba32float, panorama.ts:18).
- Inconsistencies:
  - `projection` required in `createPanoramaPass` (panorama.ts:16), defaulted to "equirectangular" in
    `createCubeFromPanoramaPass` (environment.ts:57); `format` required although only two values exist.
  - `sourceFormat` on panorama and irradiance (panorama.ts:32, ibl.ts:14), absent on cube-from-panorama and blend
    (environment.ts:55-64, 118-123), which use a filtering sampler under "auto" layout: an rgba32float panorama (what
    `decodeRgbe` yields) fails validation there.
  - Input validation in panorama, irradiance and BC6H (panorama.ts:103-114, ibl.ts:119, bc6h.ts:61-75), none in
    `CubeFromPanoramaPass.encode` and `EnvironmentBlendPass.encode` (environment.ts:97, 161).
  - Cubified flags: `cubified` (source) on panorama and irradiance, `cubify` (target) on cube-from-panorama, and
    `aCubified`, `bCubified`, `cubify` on blend (environment.ts:119-122). The rule is learnable; `aCubified` and
    `bCubified` read badly.
  - Per-encode parameters: blend positional `t` plus `scales` object (environment.ts:134-141), BC6H an options object
    (bc6h.ts:30). Pick one.
  - Uniform written with `queue.writeBuffer` in `encode` (environment.ts:162): two blends into one encoder both run with
    the last `t`.
  - Output bindings: `panoramaOutput` at group 1 binding 0 (wgsl/index.ts:23), `cubeOutput` at group 0 binding 4
    (wgsl/index.ts:27).
  - Projection ids duplicated in TS (panorama.ts:51, environment.ts:4) and WGSL constants (panorama.wgsl:86-89), with no
    exported TS map for a caller of `rbPanoramaUv(projection, ...)`.

## 4. Scope

Belongs: cube and panorama layouts and conversions, environment fade, diffuse IBL, HDR file IO, ground and lifted
horizon for an image.

Doubtful:
- BC6H: generic texture compression, not sky specific. It fits "skies as images, stored", and nothing else in the family
  would own it. Keep, but it is the largest WGSL (502 lines) and its own maintenance surface.
- `spiral` and `workgroupSum` in `./wgsl`: generic helpers, duplicates of dunstkreis' (`dunstkreis/src/wgsl/spiral.wgsl`
  differs only by prefix) and reisszeug's. Not rundbild API; nobody imports them from here.
- Pass strings `panoramaPass`, `environment`, `irradiance`, `bc6h`, `panoramaOutput`, `cubeOutput`: unused outside,
  public they freeze bindings.
- `ground` is under "Status" in README:60 and has a 6-argument entry plus the internal 7-argument `rbGroundedGap`.
  Shipped and tested, but still described as work in progress.

Missing for 1.0:
- Binding-free SH evaluation. `rbIrradianceFromSH` reads the pass' binding `rbSH` (irradiance.comp.wgsl:302-310), so
  a renderer shading with `IrradiancePass.sh` rewrites the basis and lobe. The site does, four times:
  `site/src/components/scene/scene.comp.wgsl:220`, `site/src/components/rundbild/harmonics.ts:34`,
  `site/src/components/dunstkreis/generator.ts:225, 398`, `site/src/components/gewoelk/clouds.ts:82`. Wants WGSL
  `rbSHIrradiance(sh: array<vec4f, 9>, normal)` in a binding-free `wgsl.sh` and a TS twin `shIrradiance(sh, normal)`.
- HDRI upload: `decodeRgbe` gives f32 (rgbe.ts:30), the passes want filterable rgba16float. The site converts by hand
  (`site/src/components/environment/hdri.ts:234-340`), the chapter with `Float16Array`. Wants
  `createRgbeTexture(device, file)` or `decodeRgbe(file, { half: true })`.
- Texture helpers the chapter writes out: `cubeFaceSizeFor(panoramaWidth)`, `createCubeTexture(device, size, { mips })`
  with the right usage and `textureBindingViewDimension`.
- A standalone cube mip pass: `rbCubeMip` exists (environment.comp.wgsl:382) only inside two passes; dunstkreis has its
  own copy (`dunstkreis/src/wgsl/mipmap.comp.wgsl`).
- TS twins of the scalar ground helpers `rbGroundedMeets`, `rbGroundedReach` (ground.wgsl:59, 69): per-frame constants,
  computed per pixel today; the site keeps TS copies (`site/src/components/rundbild/ground-math.ts:5, 13`).
- Specular IBL (prefiltered GGX cube, split-sum LUT), planned per CLAUDE.md. Without it a rasterizer gets only diffuse
  light from this package.
- The horizon band of the thesis, planned (README:76).

Overlap: dunstkreis inlines `wgsl.cube` without renaming (`dunstkreis/src/wgsl/index.ts:58`), so a module concatenating
dunstkreis' and rundbild's `cube` gets duplicate `rb` definitions. dunstkreis' sky cube pass writes cube maps with the
same `cubify` convention, and its mip pass duplicates `rbCubeMip`. No overlap with helldunkel beyond the meter's copy of
the layouts. Exposure and white balance are left to helldunkel, as README:76-79 says.

## 5. Defaults and simplicity

Sensible: 1 sample per texel, azimuth 0 (north at the left edge), plain cube maps, irradiance 32 per face (smooth
anyway), BC6H "high", projection equirectangular for cube-from-panorama.

Findings:
- `createPanoramaPass` cannot be called bare (panorama.ts:54). Default `projection: "equirectangular"`, `format:
  "rgba16float"`.
- SH projection uses a fixed 64 x 64 = 4096 samples (irradiance.comp.wgsl:251-252); not a lever, fine for order 2.
- `IrradiancePass.sh` has `STORAGE | COPY_SRC` only (ibl.ts:89). A rasterizer would bind 144 bytes as a uniform,
  and in compatibility mode vertex-stage storage may be unavailable. Add `UNIFORM`.
- `decodeRgbe` has no bounds checks in the RLE loop (rgbe.ts:60-83): a truncated file yields zeros or garbage instead
  of an error.
- `samples` on cube-from-panorama is unchecked (environment.ts:79), unlike the panorama pass (panorama.ts:62).

## 6. Scalability

Measured on RDNA 3, Chromium 153 (`site/src/components/rundbild/bench.json`, 2026-11-21), Poly Haven golden_gate_hills:

| Row | ms (median) | GPU memory |
|---|---|---|
| HDRI 1K to cube 512, 1 sample | 0.056 | 21 MB |
| HDRI 4K to cube 2048, 1 sample | 1.004 | 336 MB |
| HDRI 4K to cube 256, 4 samples, all mips | 0.085 | 71 MB (mostly the 4K panorama) |
| SH + irradiance from a 512 cube | 0.029 | 66 KB |
| blend of two 512 cubes | 0.059 | 17 MB |
| 512 cube to equirectangular | 0.026 | 17 MB |

Levers: cube face size (memory goes with its square: 2048 with mips is 268 MB in rgba16float), `samples`, mips,
`cubify` (same memory, more even texels, so a smaller face for equal sharpness), irradiance `size`, BC6H `quality`
(8x less memory than rgba16float, 2048 with mips about 34 MB; no bench row). Cheapest: cube 256 with mips, irradiance
32, no BC6H. Full: cube W/pi, BC6H "high". Per-frame cost only for a changing sky (blend, irradiance, both under
0.06 ms at 512); conversions are one-off.

## 7. Composability

Inputs: cube maps as `GPUTexture` (6 layers, rgba16float, or rgba32float where `sourceFormat` exists), panoramas as
rgba16float 2D, ENU directions throughout. Outputs: panoramas, cube maps with mips, `sh` storage buffer
(`array<vec4f, 9>`, radiance coefficients), irradiance cube (lux), BC6H textures, RGBE bytes.

(a) Compute, ray-marched full-sky frame: dunstkreis writes the sky cube, rundbild lights from it (irradiance, SH), lays
it out (panorama), fades it with an HDRI (blend). `wgsl.cube` and `wgsl.panorama` inline into a march. Fine, apart from
the duplicate `cube` when both packages' snippets are concatenated.

(b) Rasterizer with a depth buffer: cube maps and the irradiance cube sample in a fragment shader; `ground` gives a
lookup direction for a backdrop. Blockers: no binding-free SH evaluation; no specular IBL; `rbGroundedDirection` returns
a direction only, not the hit distance, so the grounded backdrop cannot write depth or take fog, shadows or contact
with scene objects. y-up engines convert by (x, -z, y), documented (README:8).

## 8. Docs

README against code:
- README:30 lists `{ projection, cubify, samples }`, omits `azimuthOffset`.
- README:43 omits `size`; `sh` and `irradiance` outputs only implied; `readSH` not mentioned.
- README:60 "Status" heads a shipped feature (ground); the planned items are its last paragraph.
- README:31 "an rgba16float panorama" is a requirement the code does not check.
- cube.wgsl:5 credits petrocket, README:38 Nowell. Both right (Nowell's inverse, petrocket's forward); say both in one place.

JSDoc: 5 TS exports without a docstring: `CubeFromPanoramaOptions` (environment.ts:55), `createCubeFromPanoramaPass`
(environment.ts:75), `EnvironmentBlendOptions` (environment.ts:118, and its `bCubified`, `cubify` fields),
`createEnvironmentBlendPass` (environment.ts:145), `IrradiancePassOptions` (ibl.ts:5). 8 WGSL string exports covered
only by the module comment, which does not list `environment`, `spiral`, `workgroupSum` or `cubeOutput`
(wgsl/index.ts:1-7). `destroy` undocumented on blend and irradiance.

Sources in code: Ramamoorthi & Hanrahan 2001, osgHimmel's cubify, petrocket and Nowell, Narkowicz's GPURealTimeBC6H
with its MIT notice (bc6h.comp.wgsl:7-27, travels in `dist` as part of the string), Roberts' R2, Vogel and Fibonacci
spirals, webgl-operate's golden sets (dead file), three.js GroundedSkybox and Unreal's HDRI Backdrop (README only).
`packages/rundbild/LICENSE` does not mention the Narkowicz code.

## 9. Tests

Covered: cube layout against WebGPU's sampling, cubify both ways and near-zero components, every projection's round
trip, orientation, azimuth offset, sphere map area, fisheye corner, cube from panorama and back per projection and
cubify, a fade between ends, the ground thoroughly (plane, dome, bend, reach, continuity), BC6H error budgets for both
qualities, RGBE flat and RLE round trip. CPU tests run always via `evaluateWgsl`; GPU tests opt-in.

Not covered: irradiance and SH values at all (passes.spec.ts:8 only compiles): a constant environment L should give
E = pi L and `sh[0]` = 2 sqrt(pi) L; `readSH` layout; `rbCubeMip`; blend `scales`; panorama alpha at the rim with
`samples` > 1; rgba32float paths with and without "float32-filterable"; malformed RGBE; `mixCoefficients`. The
irradiance gap is the one that matters: it is the package's main lighting output.

## 10. Findings, ranked

P0
1. wgsl/index.ts:17-27: pass strings (`panoramaPass`, `environment`, `irradiance`, `bc6h`, `panoramaOutput`, `cubeOutput`) and generic `spiral`, `workgroupSum` are public and unused outside. Fix: drop them from `./wgsl`, import internally.
2. ground.wgsl and README:60: `ground` ships as frozen API while described as status/work in progress, with internal `rbGroundedGap` public. Fix: freeze the five documented functions now, or move `ground` to an `./experimental` entry for 1.0.

P1
1. irradiance.comp.wgsl:302: SH evaluation bound to the pass; four hand copies on the site. Fix: binding-free `wgsl.sh` with `rbSHBasis`, `rbSHIrradiance(sh, n)` and TS `shIrradiance`.
2. rgbe.ts:37: f32 output, passes want f16; site and chapter convert by hand. Fix: `decodeRgbe(file, { half: true })` returning `Uint16Array` or `createRgbeTexture(device, file)`.
3. environment.ts:55-64, 118-123: no `sourceFormat` on cube-from-panorama and blend; rgba32float fails validation. Fix: add `sourceFormat` with the same filterable logic as panorama.ts:63.
4. panorama.ts:16-18: `projection`, `format` required. Fix: default "equirectangular" and "rgba16float".
5. environment.ts:162: blend `t` via `writeBuffer` in `encode`; two blends per submit share it. Fix: uniform ring or document and throw.
6. environment.ts:97, 161: no input validation. Fix: same checks as panorama.ts:103-114 (format, layers, usage, square).
7. panorama.ts:42, environment.ts:67: no `destroy`. Fix: add (no-op today) so every pass has one lifecycle.
8. environment.ts:134-141 vs bc6h.ts:30: positional `t` vs options. Fix: `encode(encoder, a, b, target, { t, scaleA, scaleB })` before freeze.
9. dunstkreis/src/wgsl/index.ts:58: rundbild's `cube` re-exported verbatim; concatenating both gives duplicate `rb` functions. Fix: document "include each `rb` snippet once", or dunstkreis stops re-exporting it.
10. tests/passes.spec.ts:8: irradiance untested numerically. Fix: constant and linear environments against closed forms.
11. ibl.ts:89: `sh` lacks `UNIFORM` usage. Fix: add it.
12. Missing cube helpers the chapter spells out (rundbild.mdx:221-229). Fix: `cubeFaceSizeFor(width)` and `createCubeTexture(device, size, options)`.

P2
1. environment.comp.wgsl:382 vs dunstkreis mipmap.comp.wgsl: two cube mip passes. Fix: export `createCubeMipPass` here, dunstkreis uses its WGSL.
2. spiral.wgsl duplicates dunstkreis' spiral.wgsl. Fix: move to reisszeug.
3. goldenset.wgsl: dead. Fix: delete.
4. panorama.ts:51, environment.ts:4: projection ids twice, none exported. Fix: one `PANORAMA_PROJECTIONS` map, exported for `rbPanoramaUv` callers.
5. wgsl/index.ts:23 vs 27: output at group 1 vs group 0 binding 4. Fix: moot after P0.1, else align.
6. environment.ts:119-122: `aCubified`, `bCubified`. Fix: `cubified: [a, b]` or `sourcesCubified`.
7. ground.wgsl:59, 69: scalar helpers computed per pixel, TS copies on the site. Fix: TS twins `groundedMeets`, `groundedReach`.
8. ground.wgsl:87: direction only. Fix: `rbGroundedHit` returning direction and distance, for depth and fog.
9. rgbe.ts:60-83: no bounds checks. Fix: throw on truncated scanlines.
10. environment.ts:79: `samples` unchecked. Fix: same check as panorama.ts:62.
11. index.ts:2: "records into passes the caller owns". Fix: "records into the caller's command encoder".
12. README:30, 43, 60: missing `azimuthOffset`, `size`, `readSH`; "Status" heading. Fix: update.
13. environment.ts:55, 75, 118, 145, ibl.ts:5: no JSDoc. Fix: one line each.
14. LICENSE: no mention of Narkowicz' MIT code. Fix: a third-party note in LICENSE or README.
15. Internal WGSL helpers public by name (`rbSignNotZero`, `rbPanoramaLocal`, `rbCubifyFace`, `RB_PANORAMA_PI`). Fix: state that only documented names are API.
16. No BC6H row in the bench. Fix: add one (512 cube with mips, both qualities).

Counts: P0 2, P1 12, P2 16.

## 11. Open questions for Daniel

1. Specular IBL (prefiltered GGX and split-sum LUT) in 1.0, or 1.x? Without it a rasterizer gets diffuse light only.
2. Pass WGSL out of `./wgsl` for 1.0, as for helldunkel?
3. `ground` frozen in 1.0, or behind an experimental entry until the horizon band lands?
4. HDRI upload in the library (f16 conversion, `Float16Array` as a baseline requirement)?
5. Cube mips: rundbild owns one pass that dunstkreis inlines, or each keeps its own?
6. BC6H stays in rundbild?
7. `azimuthOffset` in degrees in TS and radians in WGSL: keep the split, or one unit family-wide?
8. Should dunstkreis keep re-exporting rundbild's `cube`, and if so under what rule for users who also install rundbild?
