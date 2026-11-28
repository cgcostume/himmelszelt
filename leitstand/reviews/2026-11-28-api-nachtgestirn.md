# API review: @himmelszelt/nachtgestirn, before 1.0.0

Date 2026-11-28. Read-only review of `packages/nachtgestirn` at commit 147ad72 (working tree as found, dist built 17:28).
Typecheck passes. No GPU tests or benchmarks run; costs come from `site/src/components/nachtgestirn/bench.json`
(RDNA 3, 2026-11-21, target 1920x1080, `BENCH_VIEW` in budget-rows.ts:32) and from the code.

## 1. Surface inventory

### TypeScript: 61 exports (16 types, 44 values, 1 namespace)

| Name | Kind | One line |
|---|---|---|
| `Vec3` | type | Readonly `[x, y, z]`; carries the module's comment as its JSDoc |
| `MoonOrientationInput` | interface | Direction, librations, position angle of the axis, parallactic angle, degrees |
| `RefractionTable` | interface | `from`, `step`, `bends`, `horizon` (radians), optional `transmittances` |
| `viewFrame` | function | Right, up, toward for a direction |
| `moonOrientation` | function | ENU to selenographic rotation, `Float32Array` 3x3 |
| `toSelenographic` | function | Applies the orientation |
| `selenographic` | function | Unit vector to longitude, latitude |
| `SUN_ILLUMINANCE` | const 128000 | Duplicate of sternenheer's and dunstkreis' |
| `SUN_COLOR` | const | Sun above the air in linear sRGB at unit luminance |
| `MOON_GEOMETRIC_ALBEDO`, `MOON_RADIUS_KM` | const | 0.12, 1737.4 |
| `EARTH_GEOMETRIC_ALBEDO`, `EARTH_RADIUS_KM` | const | 0.367, 6371 |
| `earthshineIlluminance` | function | Lux at the Moon from Earth's phase angle and distance |
| `phaseLaw` | function | Allen's lunar phase law |
| `meanLuminance` | function | Disc-averaged cd/m² at a phase angle |
| `ev100ForLuminance` | function | log2(L x 8), same as helldunkel's `ev100FromLuminance` |
| `moonEV100` | function | "Looney 11" meter, `compensation` default 1 |
| `moonIlluminance` | function | Moon's lux above the air |
| `refractionTable` | function | Builds the table from `bend` and `transmittance` callbacks in degrees |
| `REFRACTION_SAMPLES` | const 32 | Table length |
| `liftedDirection` | function | True to shown direction from a `bend` callback; same name as dunstkreis' (other signature) |
| `mapWidthFor` | function | Color map width for a disc size, π x pixels |
| `horizonZ` | function | Horizon z from height |
| `MoonMaps` | interface | color, relief, sampler, albedo scale and tint, optional detail strip, destroy |
| `MoonMapsOptions` | interface | Decoded images and calibration for `createMoonMaps` (no docstring) |
| `MoonMapFiles` | interface | URLs plus calibration of a set |
| `LoadMoonMapsOptions` | interface | `onProgress` plus calibration overrides |
| `MOON_COLOR` | const | Moon's reflectance relative to green |
| `MOON_MAPS` | const | Seen maps `"512"`, `"1k"` shipped, `"2k"`, `"4k"` made on request |
| `MOON_MAPS_WHOLE` | const | Whole maps, none shipped |
| `MOON_ROUGHNESS`, `MOON_ROUGHNESS_WHOLE` | const | Roughness map URLs |
| `createMoonMaps` | function | Uploads, builds mips, optional BC1 (submits its own command buffers) |
| `loadMoonMaps` | async function | Fetch, decode, `createMoonMaps`; seen 1K by default |
| `createMoonRoughness` | function | Uploads a roughness map |
| `loadMoonRoughness` | async function | Fetch, decode, upload, seen 1K by default |
| `MoonPassOptions` | interface | 16 creation options |
| `MoonParams` | interface | 27 per-frame params |
| `MoonPass` | interface | `update`, `encode`, `setRoughness`, `destroy` |
| `EncodeOptions` | interface | `{ background?, timestampWrites? }`; same name as sternenheer's |
| `EarthShadow` | interface | Eclipse geometry and umbra light |
| `Shimmer` | interface | Turbulence parameters (fields undocumented here) |
| `MapFilter` | type | `"nearest" \| "bilinear" \| "trilinear" \| "anisotropic"` |
| `createMoonPass` | async function | Makes the pass (no docstring) |
| `PARAMS_SIZE` | const 464 | Bytes of `NgParams` |
| `paramsData` | function | Packs `NgParams`; third argument typed by unexported `MoonDetail` |
| `TABLES_SIZE` | const | Bytes of `NgTables` |
| `tablesData` | function | Packs `NgTables` |
| `shimmerScales` | function | Tilt, cell, drift of the shimmer |
| `SurfacePoint` | interface | A place on the disc |
| `selenographicPoint`, `fromSelenographic` | function | Selenographic to vectors and back |
| `surfacePoint` | function | Where a place lies on the disc, lit or not |
| `surfaceCircle` | function | A crater rim as directions |
| `RefractedSunlightOptions` | interface | Inputs of the Link integral (no docstring) |
| `refractedSunlight` | function | Umbra light table from refraction and transmittance callbacks |
| `typicalUmbra` | function | Hand-set umbra table |
| `umbraLightAt` | function | Reads the table |
| `UMBRA_SAMPLES` | const 64 | Table length |
| `wgsl` | namespace | 16 WGSL strings, below |

### WGSL (`wgsl` namespace): 16 exports, prefix `ng`/`NG_` for own code

| Name | Role |
|---|---|
| `params` | `NgParams`, `NgTables`, flags; binding-free |
| `surface` | Sphere and selenographic math; binding-free |
| `reflectance` | `ngReflectance`, Hapke 2012 with Sato et al. 2014 |
| `hapke1963` | `ngReflectance`, Hapke 1963 after Jensen et al. 2001 |
| `moon` | `ngCompose`; declares group 0 (14 bindings), output from `moonOutput` |
| `shadow` | `ngShadows`, the shadow map |
| `shimmer` | `ngShimmer` with reisszeug's turbulence under `ng` |
| `noise` | 3D gradient noise for roughness with reisszeug's hash and noise |
| `mips`, `relief`, `bc1` | Map preparation passes |
| `moonOutput(format)` | Group 1 output binding |
| `camera` | dunstkreis' (`dk`), bundled |
| `tonemap`, `vision`, `whitebalance` | helldunkel's (`hd`), bundled |

Internal but exported from modules (not from index): `cross3`, `dot3`, `normalize3` (orientation.ts:309),
`planShadows`, `shadowsHold` (shadows.ts:119, 240), `MoonDetail` (moon.ts:317).

## 2. Entry points and quick start

Fewest lines to a Moon on a canvas, shipped maps only:

```ts
const maps = await loadMoonMaps(device);
const pass = await createMoonPass(device, { maps, format: "rgba8unorm", toneMap: "neutral", background: true });
pass.update({ direction, angularDiameter, sunDirection, inverseViewProjection, ev100: moonEV100(phase, lit) });
pass.encode(encoder, canvasTexture);
```

Four lines plus the astronomy: `orientation` needs `moonOrientation` from four sternzeit values, `earthshine` needs
`earthshineIlluminance(180 - phaseAngle, distance)`. `createMoonPass(device)` alone is valid (moon.ts:443) and draws a
uniform disc; but the default `direction` is the zenith (moon.ts:288) and the default camera looks north at the
horizon (moon.ts:299), so the default Moon is out of the default view.

Required: nothing. Concepts for a newcomer: ENU, inverse view-projection and `projectionDistance`, EV100, the
orientation's three angles, the Sun's direction from the Moon (not from Earth), Earth's phase angle for earthshine,
seen vs whole maps, the output contract (linear, premultiplied, coverage in alpha, "add, don't lay over"), and for the
horizon the `refractionTable` callback contract. About nine.

## 3. Conventions

Factory: `createMoonPass(device, options = {})`, async, `update(Partial<MoonParams>)` writes the uniform and tables at
once (moon.ts:727-731), `encode` writes the uniform again with the view-dependent detail (moon.ts:772-773), no own
submit. Specialized pipelines per flag set compile in the background and replace the generic one when ready
(moon.ts:650-666); shimmer and noise pipelines are made on first use, announced by `onReady` (moon.ts:637-647,
685-694). Caller owns maps, roughness, target and background; the pass owns uniform, tables, shadow map, shimmer
layer, noise. `createMoonMaps` submits its own mip and BC1 work. Assets by `new URL("../maps/...", import.meta.url)`.
Units: degrees for angular diameters, librations, altitudes in callbacks; radians inside `RefractionTable`
(orientation.ts:187-198); km, lux, cd/m², EV100.

Inconsistencies inside the package:

- `RefractionTable` in radians, its builder's callbacks in degrees (orientation.ts:187-198 vs 215-219); dunstkreis'
  `table.horizon` and sternenheer's `air.horizon` are degrees.
- `MoonParams.direction` means the true direction with `refraction` and the shown direction without (moon.ts:158-160).
- `createMoonMaps` defaults `meanReflectance` to 1 (maps.ts:64), so a direct caller with NASA's map draws the Moon 2.5x
  too dark; the shipped files carry 0.396 (maps.ts:166-169) only through `loadMoonMaps`.
- `moonEV100(..., compensation = 1)` (orientation.ts:166-176): a default of one stop, named like the pass'
  `exposureCompensation` whose default is 0 (moon.ts:294).
- `earthshineIlluminance` takes Earth's phase angle (orientation.ts:118-126); every caller passes `180 - moon's`.
- `whiteBalance` default is a literal identity (moon.ts:293), sternenheer uses helldunkel's `NO_WHITE_BALANCE`.
- `MOON_MAPS` stops at `"4k"` (maps.ts:186) although the CLI makes and the mirror holds seen and whole 8K; the site
  carries its own `FINE_MAPS["8k"]` (site renderer.ts:82-84). sternenheer's `MILKY_WAY_MAPS` has an `"8k"` entry.
- The `Vec3` type's JSDoc is the module's header comment (orientation.ts:1-6).
- README: "one compute pass draws its disc" (README.md:3); up to four run (shadows, moon or layer, shimmer, noise).

Inconsistencies with sternenheer (mirrored in that report):

- Defaults for the same option names: `format` rgba16float here (moon.ts:445), required there; `toneMap` false here
  (moon.ts:446), "neutral" there; `background` false here (moon.ts:448), true there.
- Air input: CPU `refractionTable` from callbacks here; dunstkreis' GPU air texture there.
- Moon direction: true with refraction here; sternenheer's `occluder.direction` is the lifted one.
- `exposureCompensation` here, `starCompensation` there.
- Dither: `hdDither` (moon.comp.wgsl:818), no `blueNoise` option; sternenheer and dunstkreis dither by helldunkel's blue
  noise (FACTS.md row "helldunkel's blue noise is 64 by 64").
- `update` writes uniforms here, not there.
- Clashing names: `SUN_ILLUMINANCE`, `PARAMS_SIZE`, `paramsData`, `EncodeOptions`, `wgsl`; and with dunstkreis
  `liftedDirection` (dunstkreis air.ts:212, other signature; the site imports it `as moonLifted`, renderer.ts:34), and
  with helldunkel `ev100ForLuminance` vs `ev100FromLuminance` (helldunkel exposure.ts:15), the same formula.

WGSL prefixing: `ng`/`NG_` throughout; reisszeug's chunks renamed by `prefixed(..., "ng")` (wgsl/index.ts:91, 94).
The WGSL index imports reisszeug by `../../../../reisszeug/` (wgsl/index.ts:69-72): fine for the build, inlined.

## 4. Scope

Does not belong in the frozen surface: `paramsData` (typed by unexported `MoonDetail`, moon.ts:317-333), `PARAMS_SIZE`,
`tablesData`, `TABLES_SIZE`, `REFRACTION_SAMPLES`, `UMBRA_SAMPLES`. Every change of `NgParams` (29 rows) would break
them. Move to `./internals` or stop exporting. `ev100ForLuminance` duplicates helldunkel's function under another name;
`SUN_ILLUMINANCE` duplicates two packages; both are acceptable copies for decoupling, but the names should match.

Exports the site does not use: `EARTH_GEOMETRIC_ALBEDO`, `SUN_COLOR`, `meanLuminance`, `selenographic`,
`toSelenographic`, `MOON_COLOR`, `createMoonRoughness`, `surfacePoint`, `paramsData`, `tablesData`, `PARAMS_SIZE`,
`TABLES_SIZE`, `REFRACTION_SAMPLES`, `UMBRA_SAMPLES`. Exports only the site uses: `surfaceCircle`, `fromSelenographic`,
`selenographicPoint` (crater figures), `viewFrame`, `shimmerScales`, `umbraLightAt`, `typicalUmbra`. All have plausible
library users (labels, overlays, picking).

Helpers the site carries that belong in the library:

- Map choice by disc size: `moonMapsForDisc(pixels)` (site sternenheer/renderer.ts:144-145) duplicates the thresholds
  documented in `MOON_MAPS` (maps.ts:180-183) and `mapWidthFor`. Fix: `moonMapsFor(discPixels): keyof typeof MOON_MAPS`.
- Orientation from sternzeit: `skyAt` (renderer.ts:119-124) and the README (README.md:145-150) assemble
  `moonOrientation` from four sternzeit calls; the README uses topocentric librations and position angle, the site
  the geocentric ones. A documented recipe is enough (no sternzeit dependency), but the two should agree.
- Metering: the site's frame metering (renderer.ts:499-534) is generic exposure logic, not the Moon's; correctly
  outside.

Missing for 1.0:

- A target view instead of a texture (`target.createView()`, moon.ts:840, 853): no cube faces, layers, mips.
- A disc-only mode: the pass dispatches the whole target (moon.ts:843) and early-outs per pixel after two
  `dkProjectRay` and an unbend (moon.comp.wgsl:725-732). For a compositor (`background: false`) it could dispatch the
  disc's bounding box and report it.
- A "behind" input: the output contract says stars behind the Moon are covered by 1 - alpha (README.md:159-161), but
  with `background` the pass adds the disc over the whole background (moon.comp.wgsl:801-806), so stars behind it stay
  unless sternenheer's `occluder` removes them. An optional `behind` texture (the stars alone) to attenuate by coverage
  would make the two packages compose exactly.
- Planets and other bodies' discs are out of scope; fine.

Dead or duplicate: `cross3`, `dot3`, `normalize3` exported from orientation.ts:309 for internal use only (not in index).
Empty `research/` directory.

The `let p = params` pitfall: none. No whole-struct copy of `ngParams` or `ngTables`; the only `let p` is a scalar in
reflectance.wgsl:79. The fix of 2026-11-11 holds.

## 5. Defaults and simplicity

Every option and every param can be omitted. Physical defaults: Sun 128,000 lux, `SUN_COLOR`, Hapke 2012, geometric
albedo 0.12, `distanceKm` 384,400, `sunAngularDiameter` 0.533, earthshine 0 (off), shadows from 128 px, displacement
from 1,024 px, soft shadows always (free), anisotropic filtering, one ray per pixel plus four at the terminator.
Findings:

- Default view does not contain the default Moon (moon.ts:288, 299). Fix: default `direction` to the camera's axis, or
  the camera to the zenith.
- `format` rgba16float with `toneMap` false and `background` false: right for a compositor, but a canvas user gets
  `console.warn` (moon.ts:464-466) or a storage-format error. Defensible, but opposite to sternenheer (see 3).
- `meanReflectance` 1 in `createMoonMaps` (maps.ts:64) is a trap; `loadMoonMaps` hides it.
- `earthshine` 0 by default: physical would be the earthshine for the given geometry, which the pass could compute
  from `direction`, `sunDirection`, `distanceKm`, all of which it has (earth direction already, moon.ts:347-354). An
  `earthshine: "auto"` default would remove a sternzeit round trip.
- `ev100` 14: a full Moon by day exposure; right for the Moon alone.
- `samples` 1 and `terminatorSamples` 4: good, cheap.
- `shadowMapTexels` 4,194,304 (16 MiB): generous for a sky view, but only allocated from 128 px discs; fine.
- `onReady` is needed to redraw after the shimmer or a specialized pipeline compiles: easy to miss for a
  render-on-demand app; the README mentions the background compiles, not the callback.

Simplicity: 16 options, 27 params, plus `EarthShadow` (6 fields) and `Shimmer` (9). The three `*From` thresholds and
`shadowMapTexels` are quality levers that could be one `quality` preset; `filter` and `reflectance` are for comparison
figures and could move to an advanced section. `albedoMap`, `relief`, `shadows`, `roughness`, `mapColor` are fine.

## 6. Scalability

Levers: maps (none, seen or whole 512 to 4K, 8K outside `MOON_MAPS`, a `detail` strip), `compress` (BC1, color map
an eighth), `samples`, `terminatorSamples`, `shadowsFrom`, `softShadowsFrom`, `displacementFrom`, `shadowMapTexels`,
`filter`, `roughness` (map plus 1 MiB 3D noise), `shimmer` (a target-size rgba16float layer and a second full pass),
`refraction`, `eclipse`, `reflectance`.

GPU memory of the maps from the code (color rgba8unorm, relief rgba16float, both with mips, maps.ts:71-95):

| Set | Download seen / whole | GPU color + relief |
|---|---|---|
| none | 0 | 0 (uniform disc) |
| 512 | 142 KiB / 207 KiB | 0.7 + 1.4 MB |
| 1k (default) | 537 KiB / 799 KiB | 2.8 + 5.6 MB |
| 2k | 2.0 MiB / 2.9 MiB | 11.2 + 22.4 MB |
| 4k | 7.4 MiB / 11.0 MiB | 44.7 + 89.5 MB (BC1 color 5.6 MB) |
| 8k (site only) | 27.5 MB seen | 179 + 358 MB |

Plus the shadow map up to 16 MiB (moon.ts:757-763), the shimmer layer 8 B per target pixel (29.5 MB at 2560x1440,
moon.ts:819-827), the noise 1 MiB. Load times (bench.json `loads`): seen 512 decode 1.5 ms and upload 3.4 ms; seen 1K
7.4 and 5.5; seen 4K 80 and 33; seen 8K 307 and 126.

Frame times at 1920x1080 by disc size (bench.json `frameTimes`, defaults / everything on):

| Disc px | Defaults ms | Everything ms |
|---|---|---|
| 162 | 0.057 | 0.078 |
| 325 | 0.061 | 0.127 |
| 651 | 0.074 | 0.194 |
| 1303 | 0.424 | 0.367 |
| 2607 | 0.182 | 0.352 |

The 1303 px row is an anomaly: defaults slower than everything on and slower than the 2607 px disc. Worth a look
before quoting 1.0 numbers (displacement switches on at 1,024 px; the "everything" config may differ in maps).

Cheapest "small Moon in a whole-sky frame": seen 512, defaults, no shadows (under 128 px), about 0.057 ms at 1080p and,
scaled by the full-target dispatch, about 0.08 ms at 2560x1440, most of it the per-pixel early-out and, with
`background`, the copy of the sky. Full telescope view: seen or whole 4K plus a detail strip, shadows, displacement,
roughness, shimmer: 0.35 to 0.42 ms at 1080p, 130 to 180 MB.

Per frame vs on change: the shadow map is remade only when the Sun or the view's window moves past what it holds
(moon.ts:752, `shadowsHold`); tables are written only when they change (moon.ts:577-582); the uniform on every
`update` and `encode`; up to three bind groups are created per `encode` (moon.ts:775-794); specialized pipelines are
cached by flag set. Good. Two `encode`s per submit share one uniform buffer and one shadow map, so two views in one
encoder (cube faces, stereo) draw with the last one's params.

## 7. Composability

Inputs: plain numbers and vectors, the maps, an optional background in cd/m², an optional refraction table from any
`bend` and `transmittance` callbacks (dunstkreis' `refractionAngle`, `airTransmittance`), optional eclipse geometry from
sternzeit's `eclipse.lunar`. Outputs: default linear exposed light, premultiplied, coverage in alpha (moon.comp.wgsl:
800-822); with `background` the sum over the sky, alpha 1, optionally tone mapped. No depth.

(a) Compute full-sky frame: works and is what the hero and the stars chapter do (sky, stars with `occluder`, Moon with
`background`, then clouds via the site's `over`, renderer.ts:607-644). The Moon pass is also where the site applies
the frame's white balance and tone curve; that role ("the last pass finishes the frame") is undocumented in the README
and makes the Moon pass a frame finisher even when no Moon is up. The air: dunstkreis' air table is not taken
directly, the CPU callbacks build a 32-entry table per frame (orientation.ts:215-268, bisections); fine at 32 entries.

(b) Rasterizing renderer: the default output (linear, premultiplied, alpha coverage) is exactly a sprite to blend
over a skybox; good. Missing: a target view (cube face), a disc-only dispatch, and a depth or mask input for drawing
after opaque geometry. For lighting, the Moon's light is `moonIlluminance` plus dunstkreis' moonlight; no cube needed.

Blockers: none for (a). For (b) the target view; for exact composition with sternenheer, the `behind` input or the
occluder fix on sternenheer's side.

## 8. Docs

README vs code: accurate on features, defaults, maps and CLI. Off: "one compute pass" (README.md:3); the Use section
does not mention `onReady` for render-on-demand; the README's topocentric orientation recipe differs from the site's
geocentric one; "Add the Moon to the sky, don't lay it over" (README.md:160) is right for the default mode but
`background: true` does not cover stars by coverage.

JSDoc: 8 of 61 exports lack a docstring: `createMoonPass`, `MoonMapsOptions`, `EncodeOptions`, `MapFilter`,
`RefractedSunlightOptions`, `wgsl`, and `EARTH_RADIUS_KM`, `MOON_RADIUS_KM` (sharing their neighbors' comments).
`Vec3`'s docstring is wrong (the module comment). `Shimmer`'s nine fields are documented only on `MoonParams.shimmer`
(moon.ts:223-232), not on the interface (moon.ts:100-110), so hovers show nothing.

Sources in code: Hapke 2012, 2002, 1984 and Sato et al. 2014 (reflectance.wgsl:4-8), Hapke 1963 and Jensen et al. 2001
(hapke1963.wgsl:1), Thejll et al. 2014 (maps.ts:28), Rosenburg et al. 2011 (maps.ts:437-438), Sarazin and Roddier
(moon.ts:119), Kasten and Young, Bennett (moon.ts:134), Allen (orientation.ts phaseLaw), NASA fact sheet, Link's theory
(README.md:29, umbra.ts), ROLO/Kieffer and Stone 2005 (README.md:20). Complete for 1.0.

Licenses: `files` (package.json:33-48) ships dist, five scripts, `assets.json`, `maps/README.md` and the six seen
512/1K maps. All NASA SVS or PDS public domain, credit requested; `maps/README.md` gives the credits. There is no
`maps/LICENSE.md` as sternenheer has (`data/LICENSE.md`); worth one for parity. No third-party restricted data.
The mirror holds the seen 2K to 8K and whole 8K built, but not the whole 512 to 4K (assets.json), which live only in
git: an npm user's `data maps --whole --size 1k` falls back to a 590 MB NASA download and `sharp`.

## 9. Tests

Covered (pure): orientation (view frame, libration, axis angle, rotation property), earthshine level, phase law, horizon
dip, `moonEV100`, `moonIlluminance`, `refractionTable` span and horizon, `liftedDirection` smoothness, selenographic
round trips, limb and far side, Sun overhead at full Moon, crater rims, params and tables packing with flags, Sun and
Moon colors against dunstkreis and helldunkel. Covered (GPU, opt-in): all passes compile, full Moon flat and as bright
as its albedo, new Moon dark but for earthshine, night vision compiles.

Not covered: `planShadows` and `shadowsHold` (pure CPU, untested, they decide shadow map size and reuse),
`refractedSunlight` and `typicalUmbra` values, map loading, mips, BC1, the detail strip, eclipse rendering on the GPU,
refraction squeeze on the GPU, shimmer, roughness, the equivalence of specialized and generic pipelines, the
premultiplied alpha contract, two encodes per submit, `destroy`.

## 10. Findings, ranked

P0 (must change before 1.0, breaks callers later):

1. Broken types: `dist/index.d.ts` line 1 imports `./whitebalance-HaSOt0jZ-BZ9VNx7f.js`, which has no `.d.ts`: TS7016 in
   strict consumers without `skipLibCheck`, `wgsl.*` typed `any` with it (checked with TS 6 against the current dist).
   Fix: emit the chunk's declarations or build one chunk.
2. Defaults opposite to sternenheer's for `format`, `toneMap`, `background` (moon.ts:445-448 vs stars.ts:21, 538, 540).
   Fix: one contract for both packages before freezing (11).
3. Internals frozen as API: `paramsData` (typed by unexported `MoonDetail`), `tablesData`, `PARAMS_SIZE`, `TABLES_SIZE`,
   `REFRACTION_SAMPLES`, `UMBRA_SAMPLES` (moon.ts:271-273, 317-441). Fix: `./internals` subpath or unexported.
4. Duplicate under a different name: `ev100ForLuminance` (orientation.ts:157) vs helldunkel's `ev100FromLuminance`.
   Fix: rename to `ev100FromLuminance` (copy kept for decoupling).
5. Name clash with dunstkreis: `liftedDirection(trueDirection, bend)` (orientation.ts:271) vs
   `liftedDirection(table, direction)` (dunstkreis air.ts:212). Fix: rename, e.g. `liftedByBend`, or match the shape.
6. Direction semantics differ from sternenheer's occluder (moon.ts:158-160 vs stars.ts:81-83). Fix: decide one
   convention, true directions everywhere with the passes lifting.
7. Units: `RefractionTable.horizon`, `from`, `step` in radians (orientation.ts:187-198) while every other angle in both
   APIs is degrees. Fix: degrees, or name them `*Radians`.

P1 (should):

1. Two `encode`s per submit share the uniform and shadow map (moon.ts:772-773). Fix: per-encode uniforms or document.
2. `encode` takes `GPUTexture` (moon.ts:840, 853). Fix: accept a `GPUTextureView` with a size.
3. `createMoonMaps` defaults `meanReflectance` to 1 (maps.ts:64). Fix: default to the CGI Moon Kit's 0.396 or require it.
4. Whole-target dispatch for a small disc (moon.ts:843). Fix: a disc-only mode for `background: false` that dispatches
   the disc's box and returns it.
5. `behind` input missing: with `background` the Moon is added over the stars (moon.comp.wgsl:801-806). Fix: optional
   `behind` texture attenuated by coverage, or document that sternenheer's `occluder` is required.
6. `MOON_MAPS` lacks `"8k"` though the CLI and mirror make it (maps.ts:186); the site rebuilds it (renderer.ts:82).
   Fix: add `"8k"` entries resolved next to the package, as sternenheer's `MILKY_WAY_MAPS["8k"]`.
7. Map choice helper: site's `moonMapsForDisc` (renderer.ts:144-145). Fix: export `moonMapsFor(discPixels)`.
8. `loadMoonMaps` never closes the decoded bitmaps (maps.ts:281-296). Fix: `close()` after `createMoonMaps`.
9. Bundler hazard: all 24 `new URL("../maps/...")` (maps.ts:186-235, 445-458) are emitted by Vite if present,
   used or not, including made 2K/4K/whole files. Likely, verify. Fix: lazy URL construction inside the loaders.
10. No consumer smoke test against the packed tarball. Fix: CI job, strict typecheck without `skipLibCheck`.
11. `planShadows`/`shadowsHold` untested (shadows.ts:119, 240). Fix: unit tests for window size, budget, reuse.
12. Mirror lacks the whole 512 to 4K maps (assets.json). Fix: publish them built, as the seen ones.

P2 (nice):

1. Default Moon outside the default view (moon.ts:288, 299). Fix: default `direction` to the camera axis.
2. `earthshine` could default to the geometry (moon.ts:170-172, 347-354). Fix: `earthshine: "auto"`.
3. `earthshineIlluminance` takes Earth's phase angle (orientation.ts:123). Fix: an overload taking the Moon's.
4. `moonEV100` `compensation = 1` (orientation.ts:170). Fix: name it `stopsOverMidGray` or default 0 with the constant
   in the formula.
5. Dither not blue noise (moon.comp.wgsl:818). Fix: `blueNoise` option as sternenheer and dunstkreis.
6. `Vec3` JSDoc is the module comment (orientation.ts:1-6). Fix: separate the header with a blank `//` comment.
7. `Shimmer` fields undocumented on the interface (moon.ts:100-110). Fix: move the docs from `MoonParams.shimmer`.
8. README "one compute pass" (README.md:3) and no `onReady` in Use. Fix: correct and add.
9. README and site disagree on topocentric vs geocentric orientation inputs. Fix: one recipe.
10. Per-encode `createBindGroup` (moon.ts:775-794). Fix: cache by resource identity.
11. No `maps/LICENSE.md`. Fix: add one mirroring sternenheer's `data/LICENSE.md`.
12. `cross3`, `dot3`, `normalize3` exported from orientation.ts:309. Fix: a private util module.
13. 1303 px bench anomaly (bench.json). Fix: rerun and explain before quoting.

Counts: P0 7, P1 12, P2 13.

## 11. Open questions for Daniel

1. One default contract for both passes (compositor-first linear rgba16float, or canvas-first tone-mapped)?
2. True directions everywhere with the passes lifting by the air, or shown directions everywhere?
3. Air input: keep CPU callbacks here and the GPU texture in sternenheer, or offer both in both?
4. Should the Moon pass stay the frame finisher (white balance, tone curve for sky and stars), or should that move to
   helldunkel, leaving the Moon pass compositor-only?
5. `./internals` subpath for packing functions, or unexported?
6. Publish the whole 512 to 4K maps on the mirror, or keep them git-only?
7. Add the 8K sets to `MOON_MAPS`, or keep 8K as "yours to host" via `--out`?
