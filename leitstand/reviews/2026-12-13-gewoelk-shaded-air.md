# gewoelk: shaded air for every source

2026-12-13, worktree `agent-ad2f676c512407292`, branch `worktree-agent-ad2f676c512407292`. Nothing committed.

The brief: the darker air under rain clouds, and crepuscular rays, for the voxel cloudscape, the deep layer and the high
sheet alike, with one mechanism; fix the veil leak and the sun lift where they touch it; measure the options.

## What was built

One pass, `airshade.comp.wgsl`, writes for every ray how much of the air's light lies in the clouds' shade. Every
reader takes it from there: the voxel march, the compose (air in front of the ground and of the sky), and the layered
march when it runs alone (`LayerEncodeOptions.airShade`). The binding-free part, `airshade.wgsl`, holds the layout and
the reader.

- **Along a ray:** `steps` points (12 by default), placed where the air's light comes from: evenly in the square root
  of the share `1 - exp(-t / fade)`, out to 4 fades. Every ray has the same end, so the shade is continuous across the
  horizon. Each point is weighed by the light it stands for and the air's density (8 km scale height). The pass stores
  the mean share lost in front of 4 points: those in front of which lie 1/16, 4/16, 9/16 and all of the air's light.
  A reader at distance `t` interpolates between them, so air behind a cloud no longer darkens the cloud. Even quarters
  of the light first: the first quarter reached about 9 km, past most clouds, and the shade behind a deck darkened the
  air in front of it by about 20 % (`passes.spec.ts` caught it).
- **What a point loses:** 80 % of the air's light is the sun's single scatter (`GW_AIR_SUN_SHARE`). That share goes
  by the clouds' transmittance towards the sun. The remaining 20 % (sky and ground light scattered more than once) goes
  only under a deck. The voxel deck counts below its top, through `gwDeck[1]` and the clearing, as on the ground. The
  deep layer counts by its column overhead, at 0.9 of it, as on the voxel clouds. Without that second part, the air
  under a front stayed a grey band at the horizon.
- **The sources, each as it already knows its shade:**
  - voxel cloudscape: `gwCloudscapeThrough`, the light grid read where the sun's way crosses the slab's base;
  - layered model: `gwLayersThrough`. Flat layers use their column times the slant. Towers and fronts are sampled at
    `layerSteps` heights along the sun's way, through a new detail-free `gwLayerInside`;
  - high sheet: a new 256² map of its optical depth over the ground (`gwHighShadeBake`, warped finer near the observer).
    It is baked only on change, in 0.005 ms.
- **The ray's resolution:** a quarter of the target by default, read bilinearly. There is no jitter: blue noise at a
  quarter of the size showed as 4-pixel blotches on every tower and on the blue sky.
- **Option, `volume`:** a sun-space volume around the observer (256², 16 slices) holding every source's transmittance.
  It is built only when the sun, the observer, the clouds or the time change, and the march then reads it once per
  point.
- **API:** `CloudPassOptions.airShade` (on by default, `false` for off, or `AirShadeOptions`). Presets
  `AIR_SHADE.ground` (1/4, 12 points) and `AIR_SHADE.flight` (1/4, 24 points). `HighSheetPass.shade`/`encodeShade`,
  `LayerEncodeOptions.airShade`. Plain inputs only. The pass runs inside the clouds' encode, so render on demand stays
  as it was.
- **Site:** gw Fig. 1 and gw Fig. 15 get a SHADE choice (off, ground, flight). The lab's composite and scene shaders
  follow the changed WGSL.

## The two bugs

- **Veil leak through voxel clouds: fixed.** `gwVeiled` took the shade along the whole ray and dimmed the cloud with
  it. Each march step now takes the shade only up to its own distance (`gwAirShaded` in `ray.wgsl`), and the compose
  does the same at the ray's end. The layered pass's final veil is skipped when the shade is given.
- **Sun lifted to about 6°: removed** from `gwLayerShade` and `gwDeepPassed`. `gwLayerOver`, which both read, uses the
  exact sphere crossing of the sun's way, and lost its slant parameter. A point whose way to the sun hits the planet counts as unshaded by clouds:
  the Earth's shadow is the sunlight's own, as dunstkreis has it. The slant is `1 / max(|rise|, 0.05)`. After sunset,
  bases are lit from below: see `set2-hero-towering.png`.

## Costs

Dawn on RADV (RDNA 3) under Playwright, timestamps on every compute pass, variants interleaved in one process, medium
quality, sun at noon, medians. The bench spec is kept at
`/tmp/claude-1000/s/654950109509/scratchpad/airshade/airshade-bench.spec.ts`. The pass alone, in ms:

| Option | 1080p | 4K |
|---|---|---|
| per pixel, full size, 12 points | 0.24 to 0.61 | not run |
| 1/2 size, 12 points | 0.07 to 0.17 | 0.38 to 1.14 |
| **1/4 size, 12 points (ground)** | **0.03 to 0.09** | 0.10 to 0.30 |
| 1/8 size, 12 points | | 0.04 to 0.10 |
| **1/4 size, 24 points (flight)** | **0.06 to 0.18** | 0.20 to 0.59 |
| volume, march at 1/4, 12 points | 0.016 to 0.028 | 0.05 to 0.10 |
| volume build, on every change | 0.05 to 0.43 (the same at any size) | |

- The 4K runs, the 1080p ground and flight rows and the volume's march row are from the final code, except the points'
  placement, which came last and moves no work. The full-size and 1/2 rows and the build are from the first version
  (jittered, without the deck's sky dimming): one read more per point now.
- The rest of the frame is unchanged: with the shade off, the frames match the base to within noise.
- At 1080p the default costs 3 to 8 % of the clouds' frame (1 to 3 ms in these cases).
- Cases: gw Fig. 1 hero (scattered, scattered with towers, frontAhead, underFront) and gw Fig. 15 (beside, field,
  sheet, shadows). The towers and fronts are the dearest, because of `layerSteps`.
- **Epipolar sampling: not built.** The epipolar shadow table removed on 2026-11-28 (`2026-11-28-gewoelk-extras-cost.md`,
  commit 436a674) cost 0.07 ms at medium and 0.39 to 0.58 at high, before any reads. The per-ray pass is cheaper than
  that at 1080p, has no seams along the epipolar lines, and needs no second layout.
- **The volume does not pay:** its build costs 0.05 to 0.43 ms on every change. A moving observer in flight rebuilds it
  every frame. A still sun with a turning view saves only about 0.05 ms per frame at 1080p.

### Recommendation

- **Ground:** `AIR_SHADE.ground`, 1/4 size, 12 points, the default.
- **Flight:** `AIR_SHADE.flight`, 1/4 size, 24 points, without the volume.
- **At 4K:** the share of the target should halve (1/8 costs what 1/4 does at 1080p and has the same angular
  resolution). See the next steps.

## Pictures

All in `/tmp/claude-1000/s/654950109509/scratchpad/airshade/shots/`. `base-*` is HEAD plus the base patch; `final-*` is
the final code at 2026-12-12T14:20Z, sun about 10° up; `new3-*` the step before (even quarters).

- `base-low-hero-towering.png` vs `final-low-hero-towering.png`: close to the base. `new3-low-hero-towering.png`, with
  even quarters, was greyer: shade behind the tower leaked forwards.
- `base-low-hero-underFront.png` vs `new3-low-hero-underFront.png`: under the front. The grey band at the horizon of
  `new-low-*` (before the deck's sky dimming) is gone.
- `final-low-shadows.png` vs `off-low-shadows.png`, from 14 km up: the clouds' shade in the air shows where the air hid
  the ground shadow before.
- `final-low-beside.png`, `base-low-beside.png`: a faint shaft under the puff.
- `final-low-hero-underFront.png`: under the front, as dark as the base.
- `rays-*.png` (14:50Z, towards the sun) and `set2-*.png` (15:01Z, just after sunset): bases lit from below in red.
- `crop-tower.png` (jittered, blotchy) and `crop-tower3.png` (final): the jitter's noise and its fix.

## What is still wrong

- **Shafts towards a low sun are faint.** `rays-hero-towering.png` shows none worth the name. The froxels' luminance
  already carries the forward phase, so the shade is applied to the right light. But 12 points over 4 fades average a
  shaft away when it lies within one quarter of the air's light. Flight's 24 points help only a little.
- **Banding instead of noise.** Without jitter, the points are the same for neighbouring rays, so a shadow edge can
  show as a step along the ray. None seen in the pictures, but none were looked for at a sunset with many towers.
- **The ground's sky share** under the deep layer is still not dimmed in the compose (`gwGroundKept(..., cloudscape.y)`).
  The air under a front is now darker than the ground's sky light would suggest.
- **No Moon pictures** were taken. The pass reads `sunDirection` only, so under the Moon the shade follows the sun (set,
  so none).

## Tests

- `pnpm typecheck` and `pnpm test` pass for gewoelk. The surface was updated for `AIR_SHADE`, `AirShadeOptions`,
  `airShade`, `HighSheetPass.shade`/`encodeShade` and `LayerEncodeOptions.airShade`.
- `pnpm test:gpu`: 72 passed, 1 failed. `throughover.spec.ts`, the cloudscape read twice: 3.8 % of the cloudy pixels
  are more than 20 % off the depth-sliced reference, against a bound of 3 % (the mean error, 0.027, holds). It passes
  with `airShade: false`, so the shade causes it. My reading, not proven: the compose's order of the two layers by
  mean distance was off by as much before, but the shaded clouds are darker, so the same error is a larger share.
  Not reblessed. It needs a look before merging.

## Next steps

1. Daniel looks at `final-*` against `base-*` and `off-*`, and decides on `GW_AIR_SUN_SHARE` 0.8.
2. The `throughover` failure: find which pixels are off, and whether the bound or the code should move.
3. Shafts: the cheapest lever is to place the points by the shade instead of by the air's light alone, e.g. more
   points between the cloud base's crossing and the ray's end. Or put the shade into dunstkreis' aerial volume as a
   shadow texture fed from gewoelk, which the November review named the right home.
4. Pick the shade's size by its height in pixels (about 270 rows) instead of a share, so 4K costs what 1080p does.
5. Drop the volume if nobody wants it: a pipeline, a texture, a key and about 60 lines.
6. Dim the ground's sky share under the deep layer like the air's, for one look.
7. A paragraph in the gewoelk chapter on the shaded air, with one figure at a low sun.

## Addendum, after "shadows don't work"

- **Cause 1, the tree was behind main.** It sat on 41bda9f plus the base patch. Main had since gained gw-144 (the air
  in front of the ground under the deep layer) and the site's fix for a failed environment build. The second one
  made towers look darker on their shaded flank in this tree with SHADE off as well. The tree is now fast-forwarded to
  main (0e962d7) with these changes on top. gw-144's veil gives way to the air shade: `clouds.comp.wgsl` and
  `compose.comp.wgsl` keep the air shade, `gwLayerMurk(horizon)` comes from main.
- **Cause 2, the air shade's own sampling.** It sampled a tower at 4 fixed heights along the sun's way, without
  jitter, so a tower's shade in the air came out as 4 hard-edged copies, offset along the sun. In gw Fig. 15 these
  were wedges across the sky ("in shadow"), and from 14 km up, dark blobs ("shadows").
- **Fix:** towers and fronts are now sampled at 8 heights. Points along the ray and heights are jittered by blue
  noise, ray to ray, and a new pass, `gwAirShadeSmooth`, averages the shade over 5 by 5 rays.
  - Files: `airshade.comp.wgsl` (blue noise binding 13, raw input 14, the smoothing entry point) and `clouds.ts` (a
    raw texture, the smoothing pipeline and pass, `layerSteps` default 8).
- **Ground shadows and shadows between clouds** are the same as main's with SHADE off. The removed sun lift changes
  nothing above about 6°. At sunset the pictures match main.
- **Cost now:** the air shade costs 0.06 to 0.15 ms at 1080p (ground preset), and 0.15 to 0.49 ms at 4K at 1/4 size
  or 0.06 to 0.16 ms at 1/8. The smoothing pass adds 0.005 ms at 1080p and 0.014 ms at 4K.
- **Tests:** `throughover` still fails, but closer: 3.4 % of pixels against the bound of 3 %.
- **Pictures:** `before-after-{noon,low,set}-*.png` in the scratch folder, main on the left, the tree on the right.
