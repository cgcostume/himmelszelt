# rundbild tasks

From `reviews/2026-11-28-api-rundbild.md`; the number in brackets at a task's end is the finding there.

## API

- [x] **rb-001** [P0] Drop the pass strings and the generic `spiral`, `workgroupSum` from `./wgsl`, import them internally (10.P0.1)
      Done 2026-11-28: public snippets through `./wgsl` only, the rest in `src/wgsl/internal.ts`.
      `wgsl/index.ts:17-27`: `panoramaPass`, `environment`, `irradiance`, `bc6h`, `panoramaOutput`, `cubeOutput`. Unused
      outside; public, they freeze bindings. Needs decision D2.
- [x] **rb-002** [P0] Freeze `ground`'s five documented functions and hide `rbGroundedGap`, or move it to `./experimental` (10.P0.2)
      Done 2026-11-28 (e09ad1e): nothing outside the package calls `rbGroundedGap`; it stays in the string, since `rbGroundedDirection` calls it, and the docs name it internal and list the five public functions.
      `ground.wgsl`, README:60 still lists it under "Status". Needs decision D3.
- [x] **rb-003** [P1] Add `decodeRgbe(file, { half: true })` returning `Uint16Array`, or `createRgbeTexture(device, file)` (`rgbe.ts:37`) (10.P1.2)
      Done 2026-11-29. `decodeRgbe(file, { half: true })` returns a `Uint16Array`, rounded to nearest and held at 65504.
      The passes want filterable rgba16float; site (`hdri.ts:234-340`) and chapter convert by hand. Needs decision D4.
- [x] **rb-004** [P1] Add `sourceFormat` to cube-from-panorama and blend, with the filterable logic of `panorama.ts:63` (10.P1.3)
      Done 2026-11-29. `sourceFormat` on both, with explicit layouts.
      `environment.ts:55-64, 118-123`: an rgba32float panorama, what `decodeRgbe` yields, fails validation today.
- [x] **rb-005** [P1] Default `createPanoramaPass` to `projection: "equirectangular"`, `format: "rgba16float"` (`panorama.ts:16-18`) (10.P1.4)
      Done 2026-11-29. Equirectangular and rgba16float are the defaults.
- [x] **rb-006** [P1] Add `destroy()` to `PanoramaPass` and `CubeFromPanoramaPass`, a no-op today (`panorama.ts:42`, `environment.ts:67`) (10.P1.7)
      Done 2026-11-28 (e09ad1e): both have a `destroy()`, a no-op today.
- [x] **rb-007** [P1] Change blend to `encode(encoder, a, b, target, { t, scaleA, scaleB })` (`environment.ts:134-141`) (10.P1.8)
      Done 2026-11-28 (e09ad1e): `encode(encoder, a, b, target, { t, scaleA, scaleB })`. Both sources stay positional, a reading of API.md E3 to confirm with Q-19.
      Matches BC6H's options object (`bc6h.ts:30`); breaks positional callers, so before the freeze.
- [x] **rb-008** [P1] Add `cubeFaceSizeFor(width)` and `createCubeTexture(device, size, options)` with usage and view dimension (10.P1.12)
      Done 2026-11-29. `cubeFaceSizeFor` and `createCubeTexture` in `textures.ts`.
      The chapter spells them out (`rundbild.mdx:221-229`).
- [x] **rb-009** [P2] Export one `PANORAMA_PROJECTIONS` map for `rbPanoramaUv` callers (`panorama.ts:51`, `environment.ts:4`) (10.P2.4)
      Dropped 2026-12-05: the WGSL constants already serve it.
      2026-12-05 (`reviews/2026-12-05-rundbild-row.md`): additive in fact, the WGSL constants `RB_EQUIRECTANGULAR` and on already serve; recommended dropped.
- [x] **rb-010** [P2] Rename blend's `aCubified`, `bCubified` to `cubified: [a, b]` or `sourcesCubified` (`environment.ts:119-122`) (10.P2.6)
      Dropped 2026-12-05: a breaking rename after the freeze.
      2026-12-05: a rename, breaking after the freeze; recommended dropped.
- [x] **rb-011** [P2] Add TS twins `groundedMeets`, `groundedReach` of the scalar ground helpers (`ground.wgsl:59, 69`) (10.P2.7)
      Done 2026-12-05: `groundedMeets`, `groundedReach`, in degrees, tested against the WGSL and closed forms. The site's copies (`ground-math.ts`) can adopt them.
      Per-frame constants computed per pixel today; the site keeps copies (`rundbild/ground-math.ts:5, 13`).
- [x] **rb-012** [P2] Settle `azimuthOffset` units: degrees in TS (`panorama.ts:25`), radians in WGSL (`panorama.wgsl:83`) (sec. 3)
      Closed 2026-12-05: settled by `API.md` D7, degrees in TypeScript and radians in WGSL.
      Needs decision D7.
      2026-12-05: settled by D7 (fam-008: TS degrees, WGSL radians), which the code already follows; recommended closed.
- [x] **rb-044** [P1] An irradiance cube map as an option beside the nine coefficients: the pass, a snippet to read it, tests against the coefficients' light
      Decided 2026-11-29 (Q-33): both ways ship. The chapter says when to pick which (rbc-011).
      Done 2026-11-29: `convolve` on the irradiance pass, `rbCubeIrradiance`, `rbCubeDiffuseLight`; 0.13 ms a refresh against 0.05; within 0.6 % mean of brute force where the coefficients are off by 7 to 27 % under a small sun.

## Quality

- [ ] **rb-013** [P2] Move `spiral.wgsl` to reisszeug; it duplicates dunstkreis' up to the prefix (10.P2.2)
- [x] **rb-014** [P2] Delete the parked, unexported `src/wgsl/goldenset.wgsl` (10.P2.3)
      Done 2026-11-29. Deleted.
- [x] **rb-015** [P2] Align output bindings, group 1 binding 0 vs group 0 binding 4 (`wgsl/index.ts:23, 27`); moot after rb-001 (10.P2.5)
      Closed 2026-12-05 as moot: the output bindings live in `src/wgsl/internal.ts` since rb-001, on no entry; the surface test pins `./wgsl` without them.

## Correctness

- [x] **rb-016** [P1] Stop two blends per submit sharing the last `t`: a uniform ring, or throw on a second (`environment.ts:162`) (10.P1.5)
      Done 2026-11-28 (e09ad1e): a ring of 64 uniform slots, one per encode, never restarted; the 65th blend before a submit would overwrite the first, documented. Tested with two blends before one submit.
- [x] **rb-017** [P1] Validate inputs in `CubeFromPanoramaPass.encode` and `EnvironmentBlendPass.encode` (`environment.ts:97, 161`) (10.P1.6)
      Done 2026-11-28 (e09ad1e): formats, layers, usages, square targets, target not a source, finite numbers.
      Same checks as `panorama.ts:103-114`: format, layers, usage, square. README:31's rgba16float rule is unchecked.
- [x] **rb-018** [P2] Throw on truncated scanlines in `decodeRgbe`'s RLE loop (`rgbe.ts:60-83`) (10.P2.9)
      Done 2026-11-29. Throws on truncated files and on runs past a scanline.
- [x] **rb-019** [P2] Check `samples` on cube-from-panorama as `panorama.ts:62` does (`environment.ts:79`) (10.P2.10)

## Composable

- [x] **rb-020** [P1] Add a binding-free `wgsl.sh` with `rbSHBasis`, `rbSHIrradiance(sh, n)` and a TS `shIrradiance` (10.P1.1)
      Done 2026-11-29. As `wgsl.lighting` rather than `wgsl.sh`, so diffuse and specular are one family; TS `shIrradiance`. The irradiance pass uses it.
      `rbIrradianceFromSH` reads the pass' binding (`irradiance.comp.wgsl:302`); the site rewrites it four times.
- [x] **rb-021** [P1] Resolve duplicate `rb` definitions from dunstkreis re-exporting `cube` verbatim (`dunstkreis/src/wgsl/index.ts:58`) (10.P1.9)
      Done 2026-11-29. dunstkreis no longer exports `cube`; it stays internal for its sky pass.
      Document "include each `rb` snippet once", or dunstkreis stops re-exporting it. Needs decision D8.
- [x] **rb-022** [P1] Add `UNIFORM` usage to `IrradiancePass.sh` (`ibl.ts:89`) (10.P1.11)
      Done 2026-11-28 (e09ad1e).
      A rasterizer binds the 144 bytes as a uniform; vertex-stage storage may be missing in compatibility mode.
- [x] **rb-023** [P2] Export `createCubeMipPass` over `rbCubeMip` for dunstkreis to use (`environment.comp.wgsl:382`) (10.P2.1)
      Done 2026-11-29. Done as rb-037.
      dunstkreis keeps its own copy (`mipmap.comp.wgsl`). Needs decision D5.
- [x] **rb-024** [P2] Add `rbGroundedHit` returning direction and distance, for depth and fog (`ground.wgsl:87`) (10.P2.8)
      Done 2026-12-05: `rbGroundedHit` in `wgsl.ground`, w the distance in the eye's units, -1 outside; `rbGroundedDirection` is its xyz.
- [x] **rb-025** [P0] Specular IBL for 1.0: a prefiltered GGX cube and the split-sum table, with the diffuse part one family of functions (sec. 4)
      Done 2026-11-29. `createSpecularPass`: filtered importance sampling after Colbert and Krivanek with Karis' weighting, one fixed sample set per level. A 128 cube refreshes in 0.07 ms, 256 in 0.18 ms. Error against brute force: a sky 0.03 stops mean at the sharpest level, an HDRI 0.24. Tests in `tests/specular.spec.ts`.
      Decided 2026-11-29: rundbild is the one place for lighting from an environment; the atmosphere's cube uses it.
      A sky that moves is filtered again often, so the cost of a refresh counts: compare the state of the art.
- [x] **rb-037** [P1] One pass for a cube's mip levels, owned here and inlined by dunstkreis; dunstkreis' cube comes out the same
      Done 2026-11-29. `createCubeMipPass`; dunstkreis bundles it from rundbild's main entry. dunstkreis' cube is bitwise identical before and after.
      Without it a rasterizer gets only diffuse light from this package. Needs decision D1.

- [x] **rb-038** [P1] The site adopts the freeze: `rbSHIrradiance` for its 4 hand copies, half floats from `decodeRgbe`, `createCubeTexture`
      Copies: `scene.comp.wgsl:220`, `rundbild/harmonics.ts:34`, `dunstkreis/generator.ts:225, 398`, `gewoelk/clouds.ts:82`.
      `dunstkreis/preview.ts` reads dunstkreis' internal `cube`; it takes rundbild's. A figure for the specular pass belongs to rbc.
- [x] **rb-039** [P1] Roughness below the second level blends a mirror with a lobe of roughness 0.25: check it against brute force
      Levels hold roughness evenly, so 5 levels put nothing between 0 and 0.25. three.js and Filament space them unevenly.
      `rbSpecularLevel` hides the mapping, but the docs promise `i / (levels - 1)`: settle it before the freeze.
      Done 2026-11-29: the first level is the mirror, then roughness halves from 1 down (0.125, 0.25, 0.5, 1 at 128). On an HDRI the worst mean error falls from 0.27 to 0.14 stops, at roughness 0.1 from 0.26 to 0.12; above 0.6 it rises to 0.09 from 0.03 to 0.05. Sample counts follow each lobe's size. Q-56.
- [x] **rb-040** [P2] Multiple scattering for `rbSpecularLight` (Fdez-Aguera 2019): rough metals lose light without it. Needs a decision.
      Decided 2026-11-29 (Q-32): yes, as an option. The maps do not change: it is a few lines in the lighting snippet from the same split-sum table, beside the single-scattering one.
      Done 2026-11-29: `rbSpecularLightMultiscattered`, after the paper's eq. 18, without its roughness-dependent Fresnel; a white furnace returns 1 within 1.2e-7, single scattering 0.31 at roughness 1 head-on.
- [x] **rb-041** [P2] The split-sum table's grazing column is not converged, on the GPU and in the test's reference alike; the test skips it
- [x] **rb-042** [P2] Family rules left: no `rundbildRequirements`, `samples` is a raw number and no quality level, nothing throws after `destroy`
      2026-12-05: `rundbildRequirements` and throwing after `destroy` (with `memoryBytes` 0) done. Left: a `quality` level on the specular pass, which needs its mapping decided (Q in the report). Done 2026-12-05 (Q-112): `quality` sets `samples` 16, 32, 64, 128 (`SPECULAR_SAMPLES`), BC6H takes "low" for "fast".
- [x] **rb-043** [P2] The specular pass was tuned on one HDRI, a synthetic Sun and one GPU: repeat on more HDRIs before its numbers are quoted
      Done 2026-12-05 on six HDRIs at hand (Golden Gate Hills 1K, five 2K from the site's OPFS cache; one GPU still): mean error at 32 samples 0.04 to 0.27 stops with a Sun, 0.007 to 0.05 overcast; between levels (0.35, 0.7) 0.1 to 0.27 whatever the samples. README updated; defaults kept (`reviews/2026-12-05-rundbild-fixes.md`).

## Scalable

- [ ] **rb-026** [P2] Add a BC6H row to the bench: a 512 cube with mips, both qualities (10.P2.16)
      2026-12-05: measured under Dawn and in the README (fast 0.53 ms, high 4.1 ms, GPU idled; 0.30 and 2.2 busy). The chapter's bench (`site/src/components/rundbild/bench.ts`) is the site's: its row is left to a site task.
      2026-12-05 (fixes): rerun, 0.54 and 4.2 ms idled, 0.28 and 2.16 busy; the library's side is done, only the chapter's row is left.

## Tests

- [x] **rb-027** [P1] Test irradiance and SH against closed forms: constant L gives E = pi L, `sh[0]` = 2 sqrt(pi) L (10.P1.10)
      Done 2026-11-28 (e09ad1e): constant and linear environments, within 0.5 % (`tests/ibl.spec.ts`).
      Plus a linear environment and the `readSH` layout; `tests/passes.spec.ts:8` only compiles today.
- [x] **rb-028** [P2] Test blend `scales`, `mixCoefficients`, `rbCubeMip`, and panorama alpha at the rim with `samples` > 1 (sec. 9)
- [x] **rb-029** [P2] Test the rgba32float paths with and without "float32-filterable", and malformed RGBE files (sec. 9)
      Done 2026-12-05: a second test device with "float32-filterable"; filtered there, nearest without.

## Sources

- [x] **rb-030** [P2] Credit petrocket (forward) and Nowell (inverse) for the cube mapping together in one place (sec. 8)
      `cube.wgsl:5` names petrocket, README:38 Nowell.

## Docs

- [x] **rb-031** [P2] Fix `index.ts:2` to "records into the caller's command encoder" (10.P2.11)
- [x] **rb-032** [P2] Update the README: `azimuthOffset`, `size`, `sh`/`irradiance`, `readSH`; drop the "Status" heading (10.P2.12)
      README:30, 43, 60.
- [x] **rb-033** [P2] Add JSDoc to the 5 undocumented exports, both `destroy`, and the WGSL module comment (10.P2.13)
      `environment.ts:55, 75, 118, 145`, `ibl.ts:5`; `wgsl/index.ts:1-7` omits `environment`, `spiral`, `workgroupSum`,
      `cubeOutput`.
- [x] **rb-034** [P2] State that only documented WGSL names are API (`rbSignNotZero`, `rbPanoramaLocal`, `RB_PANORAMA_PI`) (10.P2.15)

## Licenses

- [x] **rb-035** [P2] Credit Narkowicz' MIT BC6H code in `packages/rundbild/LICENSE` or the README (10.P2.14)

## Decisions for Daniel

**Answered by Daniel:** 2 was done with fam-001. 6: BC6H moves to its own subpath (rb-036). 8: a snippet is exported
only by its owner, so dunstkreis stops re-exporting `cube` (rb-021). On 2026-11-29: 1: specular IBL is part of 1.0,
and rundbild is the one place for the math of lighting from an environment, diffuse and specular, which the
atmosphere's own cube needs too (rb-025, now P0). 3: the ground's five functions are frozen, and the horizon band is
dropped: the ground works well enough without it (rbc-002 cut). 4 yes: half floats from `decodeRgbe` (rb-003). 5 yes:
rundbild owns the cube's mips, dunstkreis inlines them (rb-037). 7: TypeScript takes degrees, WGSL radians, as a
rule for every package, the snippet's parameter saying so (fam-008).

1. Specular IBL (prefiltered GGX and split-sum LUT) in 1.0, or 1.x? No recommendation; the report only notes that a
   rasterizer gets diffuse light alone without it.
2. Take the pass WGSL out of `./wgsl` for 1.0, as for helldunkel? Recommended: yes, since nobody outside uses it and
   public it freezes bindings.
3. `ground` frozen in 1.0, or behind an experimental entry until the horizon band lands? Recommended: freeze the five
   documented functions, since the ground is shipped and tested thoroughly.
4. HDRI upload in the library, with f16 conversion? Recommended: yes, as `decodeRgbe(file, { half: true })` returning a
   `Uint16Array`, since site and chapter convert by hand and that avoids requiring `Float16Array`.
5. Cube mips: one pass in rundbild that dunstkreis inlines, or each keeps its own? Recommended: rundbild owns it, since
   the two copies duplicate one job.
6. Does BC6H stay in rundbild? Recommended: keep it, since nothing else in the family would own it.
7. `azimuthOffset` in degrees in TS and radians in WGSL: keep the split, or one unit family-wide? No recommendation.
8. Should dunstkreis keep re-exporting rundbild's `cube`, and under what rule for users who also install rundbild?
   Recommended: dunstkreis stops re-exporting it, since concatenating both packages' snippets duplicates `rb` functions.

## Figure-only cost

- [x] **rb-036** [P2] The BC6H encoder is 18.7 KB of a 55.7 KB dist and one figure uses it: its own subpath or a lab module
      Dropped 2026-12-05: a subpath of its own would break the frozen entry.
      Audit: `reviews/2026-11-28-illustration-only-features.md`.

## Hardening (2026-11-29)

State of the art check: `reviews/2026-11-29-rundbild-sota.md`. At the state of the art, ahead on refresh cost, the convolved irradiance, BC6H and the ground.

- [x] **rb-045** [P0] Words only: `half: true` clips a Sun at 65504 and says so; the levels' roughness and the table's axes read only through `rbSpecularLevel` and `rbSplitSum`; worst cases beside the README's means (given to the hardening pass)
- [ ] **rb-046** [P1] A Sun in an HDRI: extracted as a directional light by one helper, which cures the clipping, the ghost Suns of the prefilter (1.55 stops at roughness 0.125 with 32 samples) and the ringing; additive, after 1.0 unless cheap
- [ ] **rb-047** [P2] The roughness of each level: a point light's peak is up to 1.24 stops high between levels with halving, 0.89 with Unreal's spacing; only a small strong light shows it
      2026-12-05, numbers only (it changes the look): steps of 2^0.75 with one more level at 128 (0, 0.125, 0.21, 0.35, 0.59, 1) put the peak 0.73, 0.70, 0.37 stops high where halving has 1.24, 1.14, 0.72; on six HDRIs the between-level error (0.1 to 0.27 stops mean) dominates at roughness 0.35 and 0.7. Recommended for after 1.0, behind `rbSpecularLevel`, checked against brute force on the HDRIs first.
- [ ] **rb-048** [P2] Ultra HDR, gain maps and KTX2 as inputs; the missing lobes (clear coat, sheen, anisotropy); all additive
- [x] **rb-049** [P0] Hardening pass: the mip pass no longer drops the last row and column below an odd level, the split-sum table's edge column 2.5e-3 from the closed form (1.06e-2 before), the cube mapping's credits the right way round, silent failures throw, a surface snapshot, the README's quick start as a test; 79 GPU tests
      Done 2026-11-29. Report: `reviews/2026-11-29-rundbild-hardening.md`. Power-of-two cubes, dunstkreis' included, are bitwise as before.
- [x] **rb-050** [P1] `IrradiancePassOptions.sourceFormat` narrowed to the two formats the other passes take (changes the d.ts; before 1.0)
- [x] **rb-051** [P2] Radiance's old run-length scheme decodes wrong without an error; the blend aliases when its source is much larger than its target
      Done 2026-12-05: the old runs decode as Radiance's `oldreadcolrs` reads them; the blend reads a larger source at the target's texel size. Each with a test that fails on the old code (the blend's checked).
- [x] **rb-052** [P2] Values above 65504 become infinite in the rgba16float outputs: the irradiance is pi times the radiance, and rgba32float sources or blend scales can exceed it. FRAME R3.4 would scale such a texel down, color kept; once FRAME is approved
      Done 2026-12-05: `rbFinite` (internal `finite.wgsl`) scales a texel down to 65504 in its largest channel, color kept, wherever a pass writes rgba16float: panorama, cube from panorama, blend, irradiance (both ways), specular (every level); an rgba32float panorama keeps its light. GPU test `tests/finite.spec.ts` feeds 4e6 cd/m² and 30,000 cd/m² (94,248 lux) and fails without it (RADV stored 65504 per channel there, white); costs within noise.
- [ ] **rb-053** [P2] README's costs are of a refresh after the GPU idled; a busy GPU takes about half. The chapter's bench measures busy: one wording for both (rbc-013), and a rerun on an idle GPU
      2026-12-05: the README's wording is "GPU idled before" and "GPU busy" throughout; rerun with the GPU 1 % busy before, the idled column within 3 %, the busy one within 20 %, still provisional (desktop in use). Left: the chapter's wording (site) and a rerun on an idle machine.
