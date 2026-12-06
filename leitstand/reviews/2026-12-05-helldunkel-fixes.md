# helldunkel's library fixes, 2026-12-05

Task `hd-fixes`: every open task of `tasks/helldunkel.md` that belongs in the library, before the freeze. Shared main
tree, scope `packages/helldunkel/**` and `leitstand/tasks/helldunkel.md`. Nothing committed or staged.

## Files changed

- `src/meter.ts`: `meterFocusFromFov` returns `MeterFocus` by name (was `Extract<MeterFocus, ...>`, the same type).
- `src/autoexposure.ts`: `ExposureState.pending`.
- `src/display.ts`, `src/wgsl/display.comp.wgsl`: `DisplayEncodeOptions.precise`; the uniform's word 21 (`exposes` in
  WGSL, since `precise` is a reserved word there), the struct still 96 bytes.
- `src/wgsl/internal.ts`: the equirectangular meter's direction moved into `hdMeterPanoramaDirection(uv)`; same math.
- `README.md`: `precise` in the display pass' table, `pending` under auto exposure, D7's rule under "Units and conventions".
- `tests/display.spec.ts`: `precise` and `pending` pinned. `tests/passes.spec.ts`: the layout test against rundbild.
- `leitstand/tasks/helldunkel.md`: hd-025, hd-032, hd-054, hd-059, hd-060 ticked; hd-047, hd-055, hd-061 annotated.

## Verification

- `pnpm --filter @himmelszelt/helldunkel test`: 27 passed, 47 skipped. Under the GPU lock with `HELLDUNKEL_GPU=1`: 74
  passed, 0 failed (73 before, one new test; two others extended).
- `pnpm typecheck` at the root: exit 0, site 0 errors. `npx biome check packages/helldunkel`: clean.
- No figure changes: `precise` and `pending` are off or unread by default, the meter refactor is the same math (the
  panorama tests pass unchanged). The display pass gains one `select` per pixel; not benched, well under noise.

## Fixed

- **hd-054.** `MeterFocus` is the named type in degrees since `MeterFocusRadians` left (781589f); the one place that
  still spelled it through `Extract` now names it.
- **hd-025.** README, "Units and conventions": "Only helldunkel exports them: other `@himmelszelt/*` packages inline
  them into their own passes' shaders at build time and export none, so a shader of yours includes each once, from
  `@himmelszelt/helldunkel/wgsl`, and since every package is released at one version, the copies inside them are the
  same as yours."
- **hd-032.** A GPU test compiles rundbild's `cube.wgsl` and `panorama.wgsl` (read from its source, not edited) with
  helldunkel's `hdMeterCubePoint` and `hdMeterPanoramaDirection`, cut from `internal.ts`, and compares
  `rbCubePointAt(face, p, 1)` against `hdMeterCubePoint(face, 2p - 1)` at 54 points over the six faces and
  `rbPanoramaDirection(RB_EQUIRECTANGULAR, uv, 0)` against `hdMeterPanoramaDirection(uv)` at 12: all within 1e-6.
  With the existing textual check of `rbSphereFromCube`, all three layouts are pinned.
- **hd-059 (R11.3).** `readExposure()` returns `pending: |ev100 - target| > 1/32` stop. The tolerance is one meter bin:
  the reading of a strided meter moves by some 0.006 stops frame to frame (hd-044), so a tighter one would keep a
  render-on-demand loop drawing forever. It is a frame late, as the whole state is; R11.3 asks for no more. No pass-level
  getter: it would be the same value, cached.
- **hd-060 (R12.1).** `DisplayEncodeOptions.precise: boolean`, false by default: the source holds cd/m² and the pass
  multiplies by `exposure` (the camera's exposure, a number or `GpuFloat`) before anything else, so `exposure` keeps one
  meaning, the camera's, in both modes. It sits in the encode options, not in `DisplayOptions`, so no single pass'
  `display` group grows. Tested: the night colors in cd/m² with `precise` show within one code of the same light
  pre-exposed.

## Not done

### hd-061, R7.3 bgra8unorm without "bgra8unorm-storage": recommend rewording

A fallback needs a second pipeline, a fragment shader drawing a full-screen triangle (copies between rgba8 and bgra8
are not allowed), a render-pass path in `encode`, and its tests: some 60 lines and a second shader stage, against the
family's compute-only rule. It buys nothing a caller needs: every WebGPU canvas takes "rgba8unorm" with
`STORAGE_BINDING`, which `displayCanvasConfiguration` already returns. The sentence for R7.3:

> 3. Output: `rgba8unorm`, which every canvas takes with storage usage; `bgra8unorm` only on a device with
> "bgra8unorm-storage", else the pass throws; `rgba16float` configured `toneMapping: { mode: "extended" }` for a
> `headroom` above 1.

### hd-055, AgX's top: recommend leaving it

Wrensch's polynomial reaches 0.99858 at x = 1; through the outset matrix white comes out at 0.99841, 0.99863, 0.99864
(red, green, blue), codes 254.59, 254.65, 254.65 of 255. Without dither the store rounds all three to 255: no
difference. With dither (on by default for 8 bits) the code sits inside the half step where the noise fades towards
uniform, and 41 % (red) and 36 % (green, blue) of fully saturated pixels land on 254, a one-code grain on blown-out
white whose mean is 254.6. Rescaling the curve by 1/0.99858 would remove it but departs from the published fit others
compare against, and changes every AgX pixel by 0.14 %. Recommended: leave as published; if the grain should go, clamp
the dither's input to 1 when the curve's output is within 0.002 of 1 for AgX only, after pictures. Script:
`/tmp/claude-1000/s/835310421528/scratchpad/hd-fixes/agx.mjs`.

### hd-047, nachtgestirn's floor: the exact change for its agent

In `packages/nachtgestirn/src/orientation.ts`, delete lines 230 to 234 (the JSDoc "The EV100 a light meter exposes ...
copied for the meter below." and `export function ev100FromLuminance(...) { return Math.log2(Math.max(luminance, 1e-6) *
8); }`) and add `import { ev100FromLuminance } from "@himmelszelt/helldunkel";` to the file's imports. helldunkel is
already a dev dependency that nachtgestirn's build inlines (`moon.ts` imports from it), the copy is not exported from
`index.ts`, and its one caller is `orientation.ts:249`. Results change only for a lit Moon below 1e-6 cd/m², which does
not occur: no figure moves.

### Others

- hd-041, hd-064 (the veil in the display pass): wait on Q-110 (class c).
- hd-052, hd-056: after 1.0 by decision (class d).

## Public surface changes

Two additions, both optional and off by default: `ExposureState.pending: boolean` (a field of a returned object) and
`DisplayEncodeOptions.precise?: boolean`. `meterFocusFromFov`'s return type is spelled `MeterFocus`, the same type.
helldunkel has no surface snapshot; `tests/readme.spec.ts` (every export named in the README) and `dist-types.spec.ts`
pass, and the README documents both fields.

## Proposed cells

| Cell | State | Note |
|---|---|---|
| compose | wip | FRAME adopted: `pending` from the exposure pass (R11.3) and the precise mode in the display pass (R12.1) built 2026-12-05; open only the veil in the display pass (hd-041, Q-110) and R7.3's wording for bgra8unorm (hd-061). |
| tests | check | 74 tests with the GPU; the meter's cube faces, cubified mapping and equirectangular layout pinned to rundbild's snippets. |

Questions: the caller can decide hd-055 (leave) and hd-061 (reword) by the recommendations. Only the owner: the edit
of FRAME.md R7.3, and Q-110 for the veil.
