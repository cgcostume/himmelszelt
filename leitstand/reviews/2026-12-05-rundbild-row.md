# rundbild's row: sources, licenses, docs, composable, scalable (2026-12-05)

Task `rb-row`, in the shared main tree. Scope `packages/rundbild/**` and `leitstand/tasks/rundbild.md`. The API stays
frozen: every change below is additive (new exports, a new snippet function, throwing where a destroyed pass was
undefined before) or a correction inside (the blend's sampling, the old Radiance runs). The surface snapshot
(`tests/surface/index.d.ts.snap`) grew by 12 lines and lost none but the type list it rewrites.

## Verification

- `pnpm --filter @himmelszelt/rundbild build`: clean. `npx tsc --noEmit` in the package and the root `pnpm typecheck`:
  0 errors. `npx biome check packages/rundbild`: clean. Root `pnpm lint` exits 1 on files outside this scope (format in
  `packages/sternenheer/src/stars.ts`, `tests/conservation.spec.ts`, `tests/spread.spec.ts`,
  `site/src/components/sternzeit/bench.ts`, and the site's CSS warnings): other agents', left alone.
- Tests: `pnpm test:gpu` under the lock, **86 passed** (79 before: 7 new). Without a GPU 21 pass, 65 skip.
- dunstkreis bundles rundbild's mip pass (`createCubeMipPass`, whose `mip.ts` gained the destroy guard) and the cube
  layout (`cube.wgsl`, a comment changed only): its `pnpm test:gpu` under the lock, **152 passed, 1 skipped**.
- The chapter, http://localhost:4321/rundbild/, loaded twice read-only with Playwright under the lock (Chromium,
  Vulkan, rdna-3): status 200, 23 canvases, no console errors or warnings, no page errors.
- Tarball (`npm pack --dry-run --json`): 8 files, 51.4 kB packed, 186.5 kB unpacked: `LICENSE` 2533, `README.md`
  21570, `dist/index.d.ts` 26782, `dist/index.js` 99999, `dist/shaders-*.js` 31989, `dist/wgsl.d.ts` 414,
  `dist/wgsl.js` 1467, `package.json` 1756. Narkowicz's notice appears once in `dist/index.js`, in the shader string.

## 1. Sources

Checked every source file for what it relies on. Already cited and verified on the web in this pass: Karis 2013 (course
notes, split sum), Colbert and Křivánek 2007 (GPU Gems 3 ch. 20), Ramamoorthi and Hanrahan 2001 (the paper's text
read: the basis constants are its eq. 3, the cosine lobe's 3.141593, 2.094395, 0.785398 its eq. 9; both now named in
`lighting.wgsl`), Fdez-Agüera 2019 (paper read: eq. 18 is the metal case as `lighting.wgsl` says; section 4 the
dielectric's diffuse term, now said), Duff et al. 2017, Engelhardt and Dachsbacher 2008, Narkowicz's repository.

Added, each verified first:

| Where | What | Verified at |
|---|---|---|
| `lighting.wgsl`, `splitsum.comp.wgsl`, README | GGX: Walter, Marschner, Li, Torrance 2007, EGSR | Cornell's page, Eurographics digital library |
| `splitsum.comp.wgsl`, README | Schlick 1994, Computer Graphics Forum 13(3) | Eurographics digital library |
| `splitsum.comp.wgsl`, `specular.ts`, README | Hammersley 1960, Ann. N.Y. Acad. Sci. 86 | citation in Hammersley and Handscomb 1964, DOI listing |
| `irradiance.comp.wgsl` (`rbTexelSolidAngle`), README | Driscoll 2012, "Cubemap Texel Solid Angle" (the atan(xy / sqrt(x²+y²+1)) area element) | his blog post, read |
| `spiral.wgsl`, README | Vogel 1979, Math. Biosciences 44; González 2010, Math. Geosciences 42 (Fibonacci sphere) | Scilit; the DOI's metadata |
| `cube.wgsl`, README | face order and orientation: the WebGPU specification's "cube" texture view dimension | the editor's draft, read |
| `bc6h.comp.wgsl`, README | the BC6H format: Microsoft's Direct3D 11 "BC6H Format" | Microsoft Learn, read |
| `rgbe.ts` (`decodeRgbe`), README | Radiance's "The RADIANCE Picture File Format" note and `color.c`, both run-length schemes | the note at floyd.lbl.gov, read |

Not re-verified in this pass, cited by the hardening of 11-29 (which read Peterson's blog): Burley 2012, Heitz 2014,
Miller and Hoffman 1984, Roberts 2018, Nowell 2005, Peterson 2010, Ward 1991. Original work, nothing to cite: the
ground's bend (a rational quadratic Bezier, standard), `rbStretchedLods`, the convolution's cells, the odd-level box
filter, `cubeFaceSizeFor`'s W / pi. Nothing found that could not be verified.

## 2. Licenses

- One piece of somebody else's code ships: `bc6h.comp.wgsl`, a port of Krzysztof Narkowicz's GPURealTimeBC6H
  (`bin/compress.hlsl`), MIT (the repository says "dual-licensed under either public domain or MIT"; its `LICENSE`
  is MIT, "Copyright (c) 2015 Krzysztof Narkowicz", fetched today). Credited with its full notice in
  `packages/rundbild/LICENSE`, in the shader (which ships inside `dist/index.js`) and in the README: already done
  by rb-035, checked against the upstream text.
- Searched for other ports: `git log` of the package, its comments ("port", "after", "adapted", three.js, Filament,
  Babylon). Nothing else is copied code. Formulas implemented anew, not code: petrocket's inverse cube mapping (his
  blog and a Stack Overflow answer, CC BY-SA there; here the formula, rationalized differently, credited), Karis'
  `ImportanceSampleGGX` (the course notes' formula), the GGX and Schlick terms. three.js' GroundedSkybox and Unreal's
  HDRI Backdrop are design references only: rundbild's ground is a different construction. `reisszeug`'s workgroup
  sum and `spiral.wgsl` are the owner's own. osgHimmel's `cubify` is the owner's own, relicensed by him.
- The package ships no data. `LICENSE` and the shader notice are in the tarball.

## 3. Docs

- README against the code, export by export: all 16 functions of `.` and every documented WGSL function are in it.
  Added: throwing after `destroy`, the blend's reading of larger sources, the old Radiance runs, `rbGroundedHit`,
  `groundedMeets`/`groundedReach`, `rundbildRequirements`, BC6H's costs, the tiers, the dielectric's diffuse term left to
  the caller (SOTA finding 9), the new references.
- JSDoc: every export and field documented; added the three fields of `RgbeImage` and `CubeTextureOptions.label`, and on
  every `destroy` that it is idempotent and that later calls throw.
- rbc-013 (README 0.05 ms, chapter 0.03 ms for the coefficients): both are right for what they measure. Under the lock,
  41 runs interleaved, a refresh after the GPU idled takes 0.045 ms; the same refresh submitted after 20 back to back,
  as the chapter's bench keeps the GPU busy, 0.021 ms. The README now says 0.045 ms (0.052 before; the hardening's rerun
  had 0.047) and says that its numbers are of a refresh after the GPU idled, with the busy numbers in the tiers table.
  The chapter's side is rbc-013's and the site's; new task rb-053 asks for one wording.
- Every other README number rerun today agreed within noise: specular 128 0.062 (README 0.072), 512 0.455 (0.46), the
  mips of a 512 cube 0.039 (0.04), convolved 0.119 (0.13).

## 4. Composable, against FRAME.md

| Rule | rundbild | State |
|---|---|---|
| R1 ENU, units | ENU everywhere, TS degrees (`azimuthOffset`, the new twins), WGSL radians, light in the source's units, irradiance lux from cd/m² | adopted |
| R2 camera | no pass draws a view; the ground snippet takes an eye in the caller's units | n/a |
| R3 exposure | no pass exposes, meters or has an exposure option. R3.4 (finite stores): not adopted. An rgba16float output can overflow to infinity: the irradiance is pi times the radiance, so an environment above about 20,850 cd/m² overflows it; rgba32float sources and blend scales can too. rb-052 | gap, additive inside |
| R4 to R6 layers, order, depth | no layers; its maps are inputs to the engine's shading, "on change" in R5's table. `rbGroundedHit` (new) gives the ground's distance for depth and fog | n/a; R6 helped |
| R7 finish | no tone curve, white balance, dither or veil | adopted |
| R8 lights | consumer only | n/a |
| R9 environment | coefficients (144 bytes, `UNIFORM`), an irradiance cube, the specular pair, any rgba16float cube in, spread over frames by level and face | adopted |
| R11 rebuilds | no clock, no `update`, no loop; rebuilding is the caller's. `encode` writes a buffer only in the blend, into a ring of 64 (E5) | adopted |
| R12 precise mode | rgba32float sources everywhere, read nearest without "float32-filterable" (now tested both ways) | adopted |

API.md's family rules (rb-042), additive:

- **E11 requirements: built.** `rundbildRequirements({ textureSize, bc6h }, adapter)` in dk's shape: the optional
  features where the adapter has them, "texture-compression-bc" when `bc6h`, every limit counted from the passes'
  layouts and within the defaults up to 8192 texels. Test: limits against the specification's defaults at 1, 2048 and
  8192 texels, the BC6H block buffer's size, features by adapter. WebGPU raises requested limits to the defaults, so no
  test can prove a limit is not understated; they are counted from the bind group layouts.
- **E7 throw after destroy: built.** Every pass, `readSH` too, throws "rundbild: the <pass> was destroyed"; destroy is
  idempotent; `memoryBytes` reads 0 after (E8: what it owns now). Test over all seven passes.
- **F1 quality level: not built.** The levels need a mapping only the owner can settle: which of `samples` (16, 32, 64,
  128?) and `size` (64 to 512?) a level sets on the specular pass, and whether BC6H's `"fast" | "high"` also accepts
  `"low" | "high"` (API.md open choice 7's recommendation). Recommended: `quality?: QualityLevel` on
  `createSpecularPass` setting `samples` 16, 32, 64, 128 for low to ultra and leaving `size` alone, raw `samples`
  overriding; BC6H accepting "low" and "medium" as "fast", "ultra" as "high". Additive either way.
- E1 to E6, E9, E10, E12 were met by the freeze and hardening; E9 (views as targets) is not, as everywhere.

## 5. Scalable

Under the GPU lock, Dawn (Vulkan, RADV, RX 7900 XT), timestamps unquantized, medians of 41 interleaved runs, a 512
synthetic sky cube with a small Sun and its mips; script `S/rb-row/bench.mjs`. `gpu_busy_percent` read 11 to 15 %
before both runs (the desktop session), so the GPU was **not idle**: provisional.

| Case | GPU idled before | GPU busy | Memory |
|---|---|---|---|
| coefficients (sparse tier) | 0.045 ms | 0.021 ms | 64 KiB |
| convolved irradiance | 0.119 ms | 0.054 ms | 256 KiB |
| mips of the 512 sky | 0.039 ms | 0.027 ms | 0 |
| specular 128, 32 samples | 0.062 ms | 0.030 ms | 1.0 MiB |
| specular 512, 32 samples | 0.455 ms | 0.263 ms | 16.0 MiB |
| BC6H "fast", the 512 prefiltered, 7 levels, 6 faces | 0.533 ms | 0.297 ms | 2.0 MiB + 256 KiB blocks |
| BC6H "high", the same | 4.12 ms | 2.18 ms | as above |

- **Sparse tier**: the nine coefficients alone, 0.045 ms (0.021 busy), 64 KiB.
- **Full tier**: coefficients, a specular refresh at 512 and its BC6H "high": 4.6 ms (2.5 busy), 18.3 MiB. BC6H is nine
  tenths of it; with "fast" 1.0 ms (0.58). In the README with the BC6H row (rb-026's measurement; the chapter's bench
  row is the site's).

## 6. Small P2 tasks

Done, each with a test: rb-011 (`groundedMeets`, `groundedReach`, against the WGSL within 5e-3 degrees, the GPU's asin
being 4e-5 radians off, and two closed forms), rb-024 (`rbGroundedHit`, its xyz bitwise `rbGroundedDirection`'s, the
point it names along the lookup within 2e-3 over 528 rays, never under the plane or beyond the dome), rb-029 (a second
test device with "float32-filterable": filtered there, nearest without), rb-051 (old Radiance runs as `oldreadcolrs`
reads them, including a run of 0 and a run opening a scanline; the blend reads a larger source at its level of the
target's texel size: a stripes test that fails on the old shader, checked by patching the old line back into dist).

rb-009 adds an export rather than renaming, so it is additive, but `RB_EQUIRECTANGULAR` and on already serve
`rbPanoramaUv`: recommend dropping it. rb-010 is a rename: breaking, recommend dropping. rb-012 is settled by D7
(fam-008) and the code follows it: recommend closing.

## Left

- rb-042's quality level (decision above), rb-052 (R3.4, after FRAME's approval), rb-053 (one wording of costs, an idle
  rerun), rb-043 (more HDRIs), rb-046 to rb-048 (after 1.0), rb-013 (reisszeug), rb-036 (BC6H's own subpath is now
  breaking: recommend dropping, the encoder tree-shakes away for whoever does not import it).
- Outside this scope, for the caller: the site's ground copies (`site/src/components/rundbild/ground-math.ts`) can take
  `groundedMeets`/`groundedReach`; the chapter's bench (`site/src/components/rundbild/bench.ts`) lacks the BC6H row
  (rb-026) and measures with the GPU busy, which explains rbc-013; root lint errors in sternenheer and sternzeit files.

## Proposed states

| Cell | State | Note |
|---|---|---|
| sota | check | Checked 2026-11-29; its text leftovers closed 2026-12-05 (the dielectric's diffuse term said); after 1.0: a Sun in an HDRI as a light (rb-046). |
| compose | check | Against FRAME point by point 2026-12-05: R1, R7, R9, R11, R12 adopted, `rundbildRequirements` and throwing after destroy built; open: R3.4's finite stores (rb-052) and a quality level (rb-042), both additive. |
| scale | check | Sparse 0.045 ms (coefficients), full 4.6 ms (specular 512 plus BC6H "high"), 0.021 and 2.5 ms on a busy GPU; measured with the desktop 11 to 15 % busy, to rerun idle (rb-053). |
| sources | check | Every paper and format cited where used and verified on the web 2026-12-05, GGX, Schlick, Hammersley, Driscoll, Vogel, González, WebGPU's cube faces, BC6H's and Radiance's formats added. |
| docs | check | README matches the code export by export, every export and field has JSDoc, costs rerun 2026-12-05 (coefficients 0.045 ms, rbc-013's README side). |
| license | check | One third-party piece, Narkowicz's BC6H encoder (MIT), credited in LICENSE, the shader and the README, checked against upstream; the tarball ships LICENSE and the notice. |
| assets | n/a | Ships no data; the HDRIs are the site's. |
