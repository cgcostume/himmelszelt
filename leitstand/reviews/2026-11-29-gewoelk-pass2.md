# gewoelk freeze, pass 2: out (2026-11-29)

Pass 2 of `2026-11-29-gewoelk-freeze-plan.md`, by section 6's brief. Removals and unexports only: no rename, no new
option. GPU work under the lock on the RX 7900 XT (RADV, Mesa 26.2.6) under Dawn; the GPU idle before (0 to 2 %).

## What left

- **God rays and the adaptive stride, wholly** (gw-041, gw-042, gw-092): `godRays`, `adaptiveStride` on both
  `createLayeredCloudPass` and the layer march, `LayerMarch.pyramids`, `godrays.comp.wgsl` (183 lines),
  `layerpyramid.comp.wgsl` (27), bindings 7 and 9, `GW_GOD_RAYS`, `GW_LAYER_ADAPTIVE`, `gwLayerClear`, the stride
  constants and the dead `way` and `stride`; the placeholder textures (48 bytes less in `memoryBytes`, under rounding).
  The site's toggles went with them: "god rays" in the hero (`/moep`), "god rays" and "adaptive stride" in gw Fig. 14.
  Tests: the god rays test and the adaptive half of the blue noise test, the `layerpyramid` compile case.
- **Internal** (plan section 2): the sub-passes and their types, the helpers and periods, the keyframe types,
  `CloudscapeParams` and `DEFAULT_CLOUDSCAPE`, `defaultLightTolerance` (no longer exported from its module either).
- **Off the index, kept in `src`**: the 13 optics helpers (G8) and the contrail API (G9). `CloudParams.contrails` and
  `LayeredParams.contrails` stay as fields until pass 3 rebuilds the params; their type is no longer exported.
- **`./wgsl` without dunstkreis**: `camera`, `aerial`, `airLookup` live in `wgsl/internal.ts` now. `tonemap` and
  `whitebalance` were already off the entry. `dist/wgsl.js` no longer pulls dunstkreis' chunk: dist 400 to 370 kB.
- **gw-088**: `research/noise` without the deleted sheets' benches (`sheetBench`, the sheet cases of `passes.mjs` and
  `examples.mjs`); the README keeps their numbers as history.
- D3 (gw Fig. 11 and 12) left as it is, working.

## The surface, counted

| Entry | Before | After | Out |
|---|---|---|---|
| `.` values | 49 | 20 | 29 |
| `.` types | 47 | 30 | 17 |
| `./wgsl` values | 7 | 4 | 3 |
| `dist/index.d.ts`, `wgsl.d.ts` lines | 1,550, 21 | 1,397, 13 | |

Nothing joined. Out of `.`, values: `CORONA_WAVELENGTHS`, `DEFAULT_CLOUDSCAPE`, `DEFAULT_LAYER_MARCH`, `DRIFT_PERIOD_KM`,
`EVOLUTION_PERIOD`, `MAX_CONTRAILS`, `RAINBOW_FROM`, `RAINBOW_TO`, `SUNLIGHT_ENTRIES`, `antisolarAngle`, `bowDirection`,
`bowRadius`, `bowTop`, `continuedMotion`, `contrailBehind`, `coronaShare`, `createHighSheet`, `createLayerMarch`,
`defaultLightTolerance`, `diffractionLobe`, `drift`, `evolutionAt`, `rainDropRadius`, `rainExtinction`,
`rainbowPhase`, `sizedCloudscape`, `slabHeightKm`, `sunlightRows`, `waterIndex`. Types: `Aircraft`,
`CloudscapeParams`, `Contrail`, `ContrailAir`, `HighSheetEncodeOptions`, `HighSheetOptions`, `HighSheetPass`,
`HighSheetUpdateOptions`, `KeyframeOptions`, `Keyframes`, `LayerEncodeOptions`, `LayerMarch`, `LayerMarchOptions`,
`LayerMarchSettings`, `LayerMotion`, `LayerUpdateOptions`, `SunlightRow`. Out of `./wgsl`: `aerial`, `airLookup`,
`camera`. `tests/surface.ts` and the kept declarations show the same diff.

## Verification

- Reference pictures: 32 of 32 bit identical (half floats by SHA-256) on the untouched tree before, after each step,
  and at the end; the god rays' and the stride's code was compiled out by overrides, so nothing else moved.
- `pnpm --filter @himmelszelt/gewoelk test`: 30 passed, 65 skipped (GPU). With `GEWOELK_GPU=1`: 93 passed, 2
  skipped (the makers of references and baselines).
- Cold compile of the layered march (fresh device, `MESA_SHADER_CACHE_DISABLE`, six runs each, interleaved): 112.3 ms
  median before, 103.0 after, 9 ms less; its source 80,029 to 63,171 characters.
- Baselines (`pnpm baseline`) against pass 1's: 126 GPU timings, median ratio 0.995, all within 0.90 to 1.06: noise.
  MiB unchanged. `bench:raster --sizes 2560x1440`: clouds 0.94 to 1.06 ms, as pass 1. Pass 1's `baseline.json` is put
  back in `tests/reference/`; pass 2's lies in the scratchpad.
- `pnpm typecheck`: 0 errors. `pnpm lint`: 23 warnings, all CSS outside this pass.
- Playwright on the owner's server: `/gewoelk/` (66 canvases), `/`, `/moep` (the hero in both models), `/dunstkreis/`
  (dk's glows figure takes the corona's helpers from source): no console errors, figures drawn.

## Lines

`packages/gewoelk` and `site`: 185 added, 1,060 deleted; 137 and 851 without the kept declarations. `src` alone: 45 and
517.

## Site and docs

Source imports (`packages/gewoelk/src/...`) for what left: `rainbow/{drop,bowplace,bowview,phase}.ts`, `lab/routes.ts`,
`lab/kinds.ts`, `lab/voxel.ts`, `lab/composite.ts` (whole, as the plan asks), `dunstkreis/glows.ts`,
`gewoelk/clouds.ts`; `lab/lab.ts` takes `camera` from `@himmelszelt/dunstkreis/wgsl`. In the shared files only the
lines needed: `hero.ts` (the import, the god rays option, `DEFAULT_CLOUD_PARAMS.cloudscape` for `DEFAULT_CLOUDSCAPE`),
`gewoelk/clouds.ts` (the import), `raster/frame.mjs` (the same two lines). README, JSDoc and the chapter no longer name
what left: the chapter's rainbow example reads `rainbowTable`'s row on the CPU and points to `gwRainbowOf`, its crest
3,871 cd/m² (`FACTS.md` updated to "3,900"); the contrail paragraph no longer promises an API.

## Left, and for the owner

- For pass 3/4/5 as planned: `CloudParams.contrails` (G9's param), `sunlight`, `sunlightRows`,
  `SunlightAtmosphere.apparentElevation`, the inspection getters `.layers`, `.high`, `CloudPass.keyframes` (their types
  now unexported), `cloudQuality`, `LAYERED_QUALITY`.
- `tasks/gewoelk.md` not ticked: gw-041, gw-042, gw-092, gw-088 are done; gw-007 and gw-008 done but for what the plan
  moves to pass 5 (`sunlight` input) and pass 3 (the getters).
- Nothing needs the owner. D1 to D3 stay open; nothing here depends on them.
