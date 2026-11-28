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
- [ ] **rb-003** [P1] Add `decodeRgbe(file, { half: true })` returning `Uint16Array`, or `createRgbeTexture(device, file)` (`rgbe.ts:37`) (10.P1.2)
      The passes want filterable rgba16float; site (`hdri.ts:234-340`) and chapter convert by hand. Needs decision D4.
- [ ] **rb-004** [P1] Add `sourceFormat` to cube-from-panorama and blend, with the filterable logic of `panorama.ts:63` (10.P1.3)
      `environment.ts:55-64, 118-123`: an rgba32float panorama, what `decodeRgbe` yields, fails validation today.
- [ ] **rb-005** [P1] Default `createPanoramaPass` to `projection: "equirectangular"`, `format: "rgba16float"` (`panorama.ts:16-18`) (10.P1.4)
- [x] **rb-006** [P1] Add `destroy()` to `PanoramaPass` and `CubeFromPanoramaPass`, a no-op today (`panorama.ts:42`, `environment.ts:67`) (10.P1.7)
      Done 2026-11-28 (e09ad1e): both have a `destroy()`, a no-op today.
- [x] **rb-007** [P1] Change blend to `encode(encoder, a, b, target, { t, scaleA, scaleB })` (`environment.ts:134-141`) (10.P1.8)
      Done 2026-11-28 (e09ad1e): `encode(encoder, a, b, target, { t, scaleA, scaleB })`. Both sources stay positional, a reading of API.md E3 to confirm with Q-19.
      Matches BC6H's options object (`bc6h.ts:30`); breaks positional callers, so before the freeze.
- [ ] **rb-008** [P1] Add `cubeFaceSizeFor(width)` and `createCubeTexture(device, size, options)` with usage and view dimension (10.P1.12)
      The chapter spells them out (`rundbild.mdx:221-229`).
- [ ] **rb-009** [P2] Export one `PANORAMA_PROJECTIONS` map for `rbPanoramaUv` callers (`panorama.ts:51`, `environment.ts:4`) (10.P2.4)
- [ ] **rb-010** [P2] Rename blend's `aCubified`, `bCubified` to `cubified: [a, b]` or `sourcesCubified` (`environment.ts:119-122`) (10.P2.6)
- [ ] **rb-011** [P2] Add TS twins `groundedMeets`, `groundedReach` of the scalar ground helpers (`ground.wgsl:59, 69`) (10.P2.7)
      Per-frame constants computed per pixel today; the site keeps copies (`rundbild/ground-math.ts:5, 13`).
- [ ] **rb-012** [P2] Settle `azimuthOffset` units: degrees in TS (`panorama.ts:25`), radians in WGSL (`panorama.wgsl:83`) (sec. 3)
      Needs decision D7.

## Quality

- [ ] **rb-013** [P2] Move `spiral.wgsl` to reisszeug; it duplicates dunstkreis' up to the prefix (10.P2.2)
- [ ] **rb-014** [P2] Delete the parked, unexported `src/wgsl/goldenset.wgsl` (10.P2.3)
- [ ] **rb-015** [P2] Align output bindings, group 1 binding 0 vs group 0 binding 4 (`wgsl/index.ts:23, 27`); moot after rb-001 (10.P2.5)

## Correctness

- [x] **rb-016** [P1] Stop two blends per submit sharing the last `t`: a uniform ring, or throw on a second (`environment.ts:162`) (10.P1.5)
      Done 2026-11-28 (e09ad1e): a ring of 64 uniform slots, one per encode, never restarted; the 65th blend before a submit would overwrite the first, documented. Tested with two blends before one submit.
- [x] **rb-017** [P1] Validate inputs in `CubeFromPanoramaPass.encode` and `EnvironmentBlendPass.encode` (`environment.ts:97, 161`) (10.P1.6)
      Done 2026-11-28 (e09ad1e): formats, layers, usages, square targets, target not a source, finite numbers.
      Same checks as `panorama.ts:103-114`: format, layers, usage, square. README:31's rgba16float rule is unchecked.
- [ ] **rb-018** [P2] Throw on truncated scanlines in `decodeRgbe`'s RLE loop (`rgbe.ts:60-83`) (10.P2.9)
- [ ] **rb-019** [P2] Check `samples` on cube-from-panorama as `panorama.ts:62` does (`environment.ts:79`) (10.P2.10)

## Composable

- [ ] **rb-020** [P1] Add a binding-free `wgsl.sh` with `rbSHBasis`, `rbSHIrradiance(sh, n)` and a TS `shIrradiance` (10.P1.1)
      `rbIrradianceFromSH` reads the pass' binding (`irradiance.comp.wgsl:302`); the site rewrites it four times.
- [ ] **rb-021** [P1] Resolve duplicate `rb` definitions from dunstkreis re-exporting `cube` verbatim (`dunstkreis/src/wgsl/index.ts:58`) (10.P1.9)
      Document "include each `rb` snippet once", or dunstkreis stops re-exporting it. Needs decision D8.
- [x] **rb-022** [P1] Add `UNIFORM` usage to `IrradiancePass.sh` (`ibl.ts:89`) (10.P1.11)
      Done 2026-11-28 (e09ad1e).
      A rasterizer binds the 144 bytes as a uniform; vertex-stage storage may be missing in compatibility mode.
- [ ] **rb-023** [P2] Export `createCubeMipPass` over `rbCubeMip` for dunstkreis to use (`environment.comp.wgsl:382`) (10.P2.1)
      dunstkreis keeps its own copy (`mipmap.comp.wgsl`). Needs decision D5.
- [ ] **rb-024** [P2] Add `rbGroundedHit` returning direction and distance, for depth and fog (`ground.wgsl:87`) (10.P2.8)
- [ ] **rb-025** [P0] Specular IBL for 1.0: a prefiltered GGX cube and the split-sum table, with the diffuse part one family of functions (sec. 4)
      Decided 2026-11-29: rundbild is the one place for lighting from an environment; the atmosphere's cube uses it.
      A sky that moves is filtered again often, so the cost of a refresh counts: compare the state of the art.
- [ ] **rb-037** [P1] One pass for a cube's mip levels, owned here and inlined by dunstkreis; dunstkreis' cube comes out the same
      Without it a rasterizer gets only diffuse light from this package. Needs decision D1.

## Scalable

- [ ] **rb-026** [P2] Add a BC6H row to the bench: a 512 cube with mips, both qualities (10.P2.16)

## Tests

- [x] **rb-027** [P1] Test irradiance and SH against closed forms: constant L gives E = pi L, `sh[0]` = 2 sqrt(pi) L (10.P1.10)
      Done 2026-11-28 (e09ad1e): constant and linear environments, within 0.5 % (`tests/ibl.spec.ts`).
      Plus a linear environment and the `readSH` layout; `tests/passes.spec.ts:8` only compiles today.
- [ ] **rb-028** [P2] Test blend `scales`, `mixCoefficients`, `rbCubeMip`, and panorama alpha at the rim with `samples` > 1 (sec. 9)
- [ ] **rb-029** [P2] Test the rgba32float paths with and without "float32-filterable", and malformed RGBE files (sec. 9)

## Sources

- [ ] **rb-030** [P2] Credit petrocket (forward) and Nowell (inverse) for the cube mapping together in one place (sec. 8)
      `cube.wgsl:5` names petrocket, README:38 Nowell.

## Docs

- [ ] **rb-031** [P2] Fix `index.ts:2` to "records into the caller's command encoder" (10.P2.11)
- [ ] **rb-032** [P2] Update the README: `azimuthOffset`, `size`, `sh`/`irradiance`, `readSH`; drop the "Status" heading (10.P2.12)
      README:30, 43, 60.
- [ ] **rb-033** [P2] Add JSDoc to the 5 undocumented exports, both `destroy`, and the WGSL module comment (10.P2.13)
      `environment.ts:55, 75, 118, 145`, `ibl.ts:5`; `wgsl/index.ts:1-7` omits `environment`, `spiral`, `workgroupSum`,
      `cubeOutput`.
- [ ] **rb-034** [P2] State that only documented WGSL names are API (`rbSignNotZero`, `rbPanoramaLocal`, `RB_PANORAMA_PI`) (10.P2.15)

## Licenses

- [ ] **rb-035** [P2] Credit Narkowicz' MIT BC6H code in `packages/rundbild/LICENSE` or the README (10.P2.14)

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

- [ ] **rb-036** [P2] The BC6H encoder is 18.7 KB of a 55.7 KB dist and one figure uses it: its own subpath or a lab module
      Audit: `reviews/2026-11-28-illustration-only-features.md`.
