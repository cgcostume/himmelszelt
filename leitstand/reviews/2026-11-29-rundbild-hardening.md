# Hardening: @himmelszelt/rundbild, 2026-11-29

Scope `packages/rundbild` only (src, tests, README, LICENSE). The public surface is unchanged and now pinned by
`tests/surface.spec.ts`: the export names of `.` and `./wgsl`, every `rb` function and constant of the four public
snippets with its signature, and both `dist/*.d.ts` without their comments against `tests/surface/*.d.ts.snap`. Read
before this: the API review of 11-28 and `tasks/rundbild.md` (not repeated here). The state of the art check is a
separate report (`2026-11-29-rundbild-sota.md`); its findings 1, 2 and 5 are folded in as docs (section 5).

Verification: 79 GPU tests pass (63 before), in 3.1 s under the lock; 19 run without a GPU, the rest skip there. The
new tests for the mips and the table fail on the old shaders (0.2 and 1.06e-2 off). `pnpm typecheck` clean; `pnpm
lint` exit 0 for rundbild, one format error in `packages/gewoelk/src/index.ts` (another agent's, left alone) and the
site's 23 CSS warnings. The package builds. dunstkreis in the main tree: 49 tests and 107 GPU tests pass. The chapter
at http://localhost:4321/rundbild/ loaded under the lock with Playwright (Chromium, Vulkan): 23 canvases, no console
errors or warnings; the first load reloaded once (Vite), the second ran clean.

## 1. Found and fixed

Bugs:

- **The mip pass dropped the last row and column of every odd level.** Below a face of 2n + 1 texels each texel took
  the four at 2i and 2i + 1, so texel 2n never reached the next level, and each texel's footprint drifted by up to half
  a texel towards the face's first edge. `cubeFaceSizeFor` gives such sizes routinely (1024 wide: 326, 163, 81, ...),
  so the coarse levels' two sides of a seam were filtered differently. An odd level now feeds three by three texels
  weighted (n - i, n, i + 1) / (2n + 1), the exact box over the footprint. The even path is the same code: dunstkreis'
  and every power-of-two cube come out bitwise identical (rgba16float 32, 64, 256, rgba32float 128, all levels,
  hashed before and after). Test: 9 and 81 against the exact box on the CPU, within 1e-6, and each face's mean kept;
  the old shader is off by 0.2.
- **The split-sum table's grazing column was not converged (rb-041).** At roughness 1, against the closed form
  E(cos) = 1 - cos ln(1 + 1 / cos) of a white furnace (GGX at alpha 1 is 1 / pi, height-correlated Smith 2 cosV cosL /
  (cosV + cosL)), the column at cos 1/4096 was off by 1.06e-2, the others by at most 7.5e-4. It now takes 65536
  samples instead of 4096: 2.5e-3, half-float steps there are 4.9e-4. Its 32 texels cost the table's one fill when the
  pass is made. The old code fails the new test.
- **The README and cube.wgsl credited the cube mapping backwards.** The cube-to-sphere formula
  (`rbSphereFromCube`) is Nowell's (2005, "Mapping a Cube to a Sphere"), its inverse (`rbCubeFromSphere`,
  `rbCubifyFace`'s x² = (b - sqrt(b² - 24 x²)) / 2) is petrocket's (Alex Peterson, 2010, blog and Stack Overflow
  2656899): read on his blog today. Now said once in each place, in that order (rb-030).

Silently ignored, now thrown (API.md D5), signatures unchanged:

- `encodeRgbe`: NaN and Infinity became black, values from 2^127 wrapped their exponent byte to 0, and a `pixels`
  shorter than the size was padded with black. Now each throws, as do a size that is not a positive integer.
- `mixCoefficients`: arrays of different length gave NaN past the shorter, a NaN `t` NaN everywhere. Now both throw.
- `createIrradiancePass`: `size` 0 or fractional reached `createTexture` as a GPU error. Now it throws like
  `createCubeTexture`.
- `IrradiancePass.encode` and `PanoramaPass.encode` took a source without `TEXTURE_BINDING`, and the panorama pass
  one that is no cube map, to a validation error later; `Bc6hPass.encode` likewise a source without
  `TEXTURE_BINDING`, and any `layer` or `level`. All throw now, as the README already said ("each pass checks what it
  is given").

Docs, each number checked:

| Where | Said | Is |
|---|---|---|
| cube.wgsl, README | "the largest texel spans 4/3 of the smallest" | the limit: 1.18 at 16, 1.29 at 64, 1.32 at 256 texels a face; now "at most 4/3"; plain 4.5, 5.0, 5.2 (computed, and tested at 48) |
| mip.ts, README | "each texel the mean of the four it covers" | true for even levels only; now says both |
| rgbe.ts | nothing on rounding | `encodeRgbe` rounds down as Radiance's `setcolr` (frexp, times 256 over the largest), `decodeRgbe` reads (m + 0.5) 2^(e - 136) as `colr_color`; both now said, and the bytes tested against hand-computed `setcolr` output |
| specular.ts | `Math.min(finest, finest - 3)` | redundant, `finest - 3`; same value |

Sources added in the code and the README's references: Engelhardt & Dachsbacher 2008 (octahedral), Lambert's
equal-area projection as the mirror ball shows it (Miller & Hoffman 1984), the plate carrée's solid angle, Ward 1991
"Real Pixels" and Radiance's `color.c` for RGBE, Roberts 2018 (R2), Nowell 2005, Peterson 2010. Karis 2013, Colbert &
Křivánek 2007, Fdez-Agüera 2019, Heitz 2014, Duff et al. 2017, Ramamoorthi & Hanrahan 2001 and Narkowicz were cited
already. `LICENSE` now carries Narkowicz's MIT notice (rb-035), as helldunkel's carries its third parties'.

Checked and left as they are: module scope (two typed arrays in rgbe.ts) does not defeat tree-shaking: a
one-function import, rolldown minified, before and after: `cubeFaceSizeFor` 201 and 201 B, `decodeRgbe` 1920 and
1920 B, `createCubeMipPass` 6490 and 7422 B (the odd branch), `createSpecularPass` 17823 and 17898 B,
`createBc6hPass` 20719 and 21174 B (its checks). Every pass destroys what it creates; `readSH` destroys its staging
buffer. `writeBuffer` inside an `encode` happens only in the blend, into a ring of 64 slots, one per encode, as
documented (rb-016). The BC6H pass keeps an outgrown block buffer alive until collected rather than destroying it
under a pending encoder: deliberate and commented. The irradiance pass types `sourceFormat` as any
`GPUTextureFormat` where the others take the two they read: see Q2.

## 2. Correctness, what the earlier reviews did not check

- **Projections' Jacobians** (`panorama.spec.ts`): |d/du x d/dv| by central differences in WGSL against the closed
  forms, 2 pi² sin(zenith angle) for the equirectangular, 4 |d|₁³ for the octahedral, pi² sin(z) / z for the fisheye,
  16 for the sphere map, over 48 by 48 points off the folds and rims: off by at most 5.0e-5, 6.0e-5, 5.8e-5 and 1.0e-3.
  The round trips were tested already.
- **Cube texels' solid angles** (`cube.spec.ts`): plain and cubified faces from their corners as spherical
  triangles; each face sums to 4 pi / 6.
- **Seams and mips**: the mips above; seams by WebGPU's own cube sampling, which the existing layout test checks.
- **Diffuse white furnace**: constant L gives sh[0] = 2 sqrt(pi) L and E = pi L, coefficients and convolved, every
  level (existing). **Specular white furnace**: a constant environment comes back the same at every level, and
  `rbSpecularLightMultiscattered` returns 1 within 1.2e-7 (existing); the table now against the closed form at
  roughness 1 over all cosines and at roughness 0 (existing).
- **The split-sum table's interpolation**: rerun of the SOTA check's `splitsum2.mjs` against a stratified double
  precision reference, bilinear between 32 texels, worst of F0 0.04 and 1: 0.5 % for cosines 0.4 to 1 and 0.15 to
  0.4, 1.3 % for 0.05 to 0.15, 10.1 % below. Reproduced exactly; that is the layout, not the samples.
- **Radiance HDR** (`rgbe.spec.ts`), fixtures by hand from the format: a header with comments, `SOFTWARE`, `GAMMA`,
  `PRIMARIES`, `EXPOSURE`, `VIEW` and the program type `#?RGBE`; flat scanlines below 8 pixels; run-length scanlines
  with runs and dumps mixed in every channel; exponent 0 as black; the other format, orientation, a missing format and
  a header without pixels each throw. The writer's bytes against `setcolr` worked by hand (1, 0.3, 3, 1e-33, a
  negative). Not covered: Radiance's old run-length scheme (repeat pixels 1, 1, 1, n), which no current writer uses;
  such a file would decode wrong silently. See section 4.

- **The README's worst cases** (SOTA finding 5): rerun of the SOTA check's `sun.mjs`, a 256 cube from the 1K Golden
  Gate Hills, 128 prefiltered, texels within 60° of the Sun, against every source texel through the lobe. Worst
  texel at roughness 0.125: 1.47 stops with 32 samples, 0.93 with 128, 0.69 with 512 (the SOTA check: 1.55, 0.98,
  0.58); at 0.25: 0.70, 0.51, 0.41. Not identical to the SOTA check's run, so the README says "up to 1.5", "0.9 to
  1.0" and "0.6 to 0.7". The same run timed the README's cost rows: mips of a 512 cube 0.037 ms (README 0.04), a 128
  refresh 0.068 (0.072), one face 0.042 (0.043), 256 0.197 (0.20), coefficients 0.047 (0.052), convolved 0.121
  (0.13): all within noise, the README stands.

## 3. Exports against tests

"closed" is an independent value (a closed form, a hand-made fixture, a CPU reference); "prop" a property only.

| Export | Test that fails if its output drifts |
|---|---|
| `createPanoramaPass` | prop: orientation, round trips through a cube (convert), alpha at the rim with 16 lookups against the disc's area pi / 4; closed: each projection's Jacobian (snippet) |
| `createCubeFromPanoramaPass` | prop: lands where each projection says, plain and cubified, rgba32float source (convert, cubes) |
| `createCubeMipPass` | closed: mean of four (even), exact box over the footprint (odd, new) |
| `createCubeTexture`, `cubeFaceSizeFor` | closed: usage, levels, W / pi |
| `createEnvironmentBlendPass` | prop: a fade between its ends, two blends per submit with their own `t` and scales |
| `mixCoefficients` | closed (new): ends, a quarter, throws |
| `createIrradiancePass`, `shIrradiance` | closed: constant and linear environments, coefficients and convolved; brute force around a Sun; CPU twin against the GPU |
| `createSpecularPass` | closed: constant environment at every level, table at roughness 0 and 1 (new), lobe through a spot against a CPU integral, one level or face equals the whole |
| `createBc6hPass` | prop: error budgets of a smooth sky and a horizon per quality; throws (new) |
| `decodeRgbe`, `encodeRgbe` | closed (new): hand-made files, `setcolr` bytes; prop: round trips, half floats |
| `wgsl.cube` | closed: WebGPU's sampling, cubify both ways, solid angles (new) |
| `wgsl.panorama` | closed: marks, round trips, sphere map radii, Jacobians (new) |
| `wgsl.ground` | prop: thoroughly (ground.spec, unchanged) |
| `wgsl.lighting` | closed: `rbSHIrradiance` and `rbCubeIrradiance` through the passes, `rbSplitSum`, `rbSpecularLight`, `rbDiffuseLight`, both furnaces |
| README's quick start | `readme.spec.ts` (new): runs it on Dawn against a constant HDRI made by `encodeRgbe`; sh[0] and every prefiltered level checked |

Weak spots left: `rbCubeDiffuseLight` and `rbSpecularLevel` are tested only through the functions that call them;
the blend's output only by its ends and midpoint; BC6H only by error budgets, no bit-exact reference block; the
rgba32float paths with "float32-filterable" never run (the test device does not request it).

## 4. Left, as tasks

- rundbild: Radiance's old run-length scheme (pixels 1, 1, 1, n repeat the last) is read as pixels. Either decode it
  (a few lines) or throw on it. Rare.
- rundbild: the blend samples its sources at level 0, so a source much larger than the target aliases; sampling at
  the target's texel size would fix it. Output changes only where sizes differ.
- rundbild: the rows of the README's cost tables for 512, `samples` 16 and 64 were not remeasured; the six rerun
  above agree.
- rundbild: rb-009 to 012, rb-024 and rb-042 need surface changes; rb-013 touches reisszeug; rb-026 and rb-038 are
  the site's; rb-043 needs more HDRIs. Left open.

## 5. Folded in from the state of the art check

- Finding 1: `half: true` clips at 65504, said at `RgbeDecodeOptions.half`, after the quick start and under Files.
  Reproduced with the SOTA check's `hdri.mjs`: Golden Gate Hills peaks at 89,856 (1K) and 101,120 (4K) and loses
  9.06 % and 13.19 % of its light on level ground. The README adds that the cube maps are rgba16float too, so
  rgba32float is no way around it, and says to scale under the limit.
- Finding 2: `SpecularPass.prefiltered`, `.splitSum`, `levels`, the README and the comments of `rbSpecularLevel` and
  `rbSplitSum` no longer promise each level's roughness or the table's axes: read them through `rbSpecularLevel`,
  `rbPrefilteredLight` and `rbSplitSum`, the mapping an implementation detail that may improve in a minor release.
  Today's halving is named as today's. Code and names unchanged.
- Finding 5: worst cases beside the means in "Quality and cost", see section 2, and the split-sum table's error by
  cosine (0.5 % above 0.15, 1.3 % to 0.05, 10 % below), reproduced with `splitsum2.mjs`.

## 6. Tasks done

rb-019 (already in the code), rb-028 (mixCoefficients, odd mips, alpha at the rim; blend scales were tested), rb-029
in part (malformed RGBE; rgba32float without the feature), rb-030, rb-031 to rb-034 (already true in the code), rb-035,
rb-041. To tick in `tasks/rundbild.md`, which is outside this task's scope.

## 7. Questions

The caller can decide (my recommendation first):

- Q1. The mip pass' odd-level fix changes the coarse levels of every odd-sized cube (none of dunstkreis' power-of-two
  ones). Keep it for 1.0? Recommend yes: it is the box filter the docs promise, and the seams of `cubeFaceSizeFor`'s
  sizes need it.
- Q2. `IrradiancePassOptions.sourceFormat` is typed `GPUTextureFormat`, the other passes' the two formats they read.
  Narrowing it is a d.ts change. Recommend narrowing it before the freeze; an rgba8unorm source works today, so throw
  only on formats that fail.

Only the owner: none.
