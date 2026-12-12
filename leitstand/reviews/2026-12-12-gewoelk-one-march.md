# gewoelk: one march through the cloudscape and the deep layer (Q-137, variant C)

2026-12-12, a prototype in the worktree `.claude/worktrees/gw-onemarch` (branch `work/gw-onemarch`). Nothing committed.

## What it is

`createCloudPass(device, { deep: { oneMarch: true } })` makes the cloudscape's march take the deep layer's clouds too:
one ray, one density, one transmittance. Without the option everything is as before; the old path costs what HEAD
costs (measured, below) and passes the GPU tests. The option is the only API change.

In the scene figure (`#clouds-scene`, dev only) a new choice "march" switches between "one" and "two"; any other
figure of the chapter takes the one march with `?onemarch` in the URL.

## The design as built

- **Shared code.** The deep layer's density, its samples towards the sun and its light model moved out of
  `layers.comp.wgsl` into a binding-free `wgsl/layermarch.wgsl` (`gwLayerDensity`, `gwLayerSunward`, `gwLayerBeyond`,
  `gwLayerSource`, `gwLayerSunlight`). The layers' own march and the voxel march both include it. The voxel light of
  one step moved into a function, `gwCloudscapeLit`, which the old loop and the new one both call.
- **The march** (`gwBoth` in `clouds.comp.wgsl`, behind `override GW_ONE_MARCH`): the ray runs from the nearer of the
  two shells' entries to the farther of their exits. At each step it reads the voxel volume as before and
  `gwLayerDensity` for the deep layer; the two extinctions **add**. Added, not the maximum: both are extinctions per
  km of droplets in the same air, the sum has no kink where one overtakes the other, and a puff inside a tower's thin
  fringe thickens it instead of vanishing. `gwDeepOutside` is not called.
- **Stepping.** A step is the shorter of what each source allows. The cloudscape: its distance field, its adaptive
  step inside, its longer steps through empty fringes with the step back, all as before. The deep layer: its own step
  inside cloud, half of it where its cloud is thin; outside, 0.7 of the distance to its nearest surface, which
  `gwLayerDensity` now returns to the first order from the column's span and the top's slope, between one and 2.5 of
  its steps; 2.5 steps blind where no column stands. A stride that lands in the deep layer's cloud goes back to where
  a plain step would have. Only steps through clear air are ever gone back on, so nothing counts twice. One budget,
  `GW_MAX_STEPS`.
- **Light.** Each source lights its share of a step by its own model, and the step's light is their mix by
  extinction. Both see both occluders:
  - voxel density: its own grid and near samples, times what the deep layer lets through, now sampled along the way
    to the sun through the deep layer's density (`gwLayerBeyond`, stretches doubling from 0.2 km, none longer than
    3 km, up to the layer's top or 20 km) in place of one column read at the base (`gwDeepPassed`);
  - deep density: its own six samples (3.8 km) as today, plus the cloudscape's optical depth from the voxel light
    grid at the point, or where the way to the sun enters the slab from below.
- **What the deep layer's pass still does.** With the option it is created with `GW_LAYER_CLOUDS` off and writes only
  the rain, the ground's shadow and the shaded air under the layer, at half size as before. The composition is
  untouched: it orders the rain against the one march's clouds by mean distance.
- **Jitter.** The one march takes helldunkel's blue noise, as the deep layer's own march does.
- **Debug views.** `cloudsDepth` carries each source's part of a pixel's opacity in z and w. "opacity" and "in front"
  show those parts, "sun" shows what the one march takes of the beam against the 128-sample reference.

## What it fixes (pictures)

All in `/tmp/claude-1000/s/654950109509/scratchpad/gw-onemarch/shots/` (the scratchpad does not survive a reboot),
`ab-*.png` with the two marches left and the one march right, 1140 px each:

- `ab-merging.png`, `ab-merging-crop.png`: no hole, no bright rim, no seam where the puff enters the tower.
- `ab-shadow.png`: the puff in the tower's shadow is dark all over; before it was fully sunlit. `one-shadow-sun.png`
  shows no red left.
- `ab-field.png`, `ab-front.png`, `ab-behind.png`, `ab-beside.png`, `ab-apart.png`, `ab-shadows.png`: order and
  occlusion right per pixel; towers look as before, a little crisper (full size, no four-tap filter).
- `ab-hero-frontAhead.png`: gw Fig. 1 with "front ahead": the blue holes at the foot of the front are gone.
- `ab-hero-underFront.png`: "under the front": the same picture to the eye.
- `one-merging-opacity.png`, `one-merging-order.png`, `one-field-opacity.png`, `one-field-sun.png`: the debug views.
- `sheet-scene.png`, `sheet-hero.png`: the above at half size on one sheet each.

The hero pictures of the two paths were taken on the same schedule after loading, but the clouds move with the clock:
the two are a few seconds apart, so single clouds stand elsewhere. Compare the kind of picture, not cloud by cloud.

## Cost

Dawn in Node on the RX 7900 XT (RADV), timestamps unquantized, the whole frame (update, high sheet, deep pass, clouds,
compose), quality "medium", noon, the bench camera. Three passes interleaved frame by frame in one process (two
marches, one march, HEAD's build), medians of 20 frames each after 30 warm-up frames. In ms:

| View | Size | two | one | HEAD | one / two |
|---|---|---|---|---|---|
| scattered, no deep layer | 1920x1080 | 1.11 | 1.10 | 1.10 | 0.99 |
| scattered + towers (congestus, coverage 0.25) | 1920x1080 | 2.21 | 2.81 | 2.20 | 1.27 |
| frontAhead | 1920x1080 | 1.44 | 2.38 | 1.43 | 1.65 |
| underFront | 1920x1080 | 2.78 | 3.89 | 2.81 | 1.40 |
| scattered, no deep layer | 2560x1440 | 1.59 | 1.58 | 1.58 | 0.99 |
| scattered + towers | 2560x1440 | 3.25 | 4.29 | 3.21 | 1.32 |
| frontAhead | 2560x1440 | 2.32 | 3.52 | 2.31 | 1.52 |
| underFront | 2560x1440 | 4.44 | 5.98 | 4.46 | 1.35 |

So: no cost without a deep layer, and 1.3 to 1.65 times the frame with one. The script is kept at
`/tmp/claude-1000/s/654950109509/scratchpad/gw-onemarch/onemarch-bench.spec.ts` (it needs a `dist-base` built from
HEAD's `src`, removed again).

Where the time goes: the deep layer's strides. With blind strides of 6 steps in place of 2.5, frontAhead fell to 1.29
and the towers to 1.16 times, but thin flanks at the edge of a column's footprint were skipped and showed as specks.
The fewer samples towards the sun for voxel steps made a few percent only. RADV's shader statistics (scratch size)
were not read for the new march.

## What is approximate

- **Two light models in one cloud.** Where both have density, each lights its share by its own model: phase lobes,
  octaves, ambient and the air in front (dunstkreis' aerial volume for the voxels, the fade into the horizon's light
  for the deep layer) all differ. Both see both occluders, so there is no seam, but it is a mix, not one light.
- **The deep layer's own shade reaches 3.8 km**, as in its own march: a tower does not shade another tower farther
  than that, only the cloudscape (20 km). Giving the deep layer the long samples too is one line, but changes how
  towers and fronts look and was not judged.
- **The long samples are coarse** (stretches up to 3 km): a tower's shadow on a puff has the right place and a soft,
  slightly wrong outline. A map of the deep layer's optical depth towards the sun would replace up to ten samples a
  lit step by one read.
- **The cloudscape's shade on the deep layer** comes from the light grid alone, no near samples, and nothing above
  the slab.
- **`gwFrontLeaves` is still on** (`GW_FRONT_THINS`): under a front's closed cloud the cloudscape still goes. Without
  it the voxel deck under the front comes out several times darker than the front's own base next to it, as the two
  models disagree about light under a thick layer (seen once, the picture was not kept).
- **Rain** stays in the deep pass and is ordered against the clouds by mean distance, as the deep layer's clouds
  were before: a puff inside a curtain of rain has the old problem in small.
- **Grain.** The towers are marched at the cloudscape's size with no filter afterwards. Blue noise and half steps at
  thin edges keep it fine, but it is more than before on grazing flanks (`ab-merging-crop.png`).
- **Step budget.** One budget for both. No ray was seen to run out in the cases above, but a far front behind many
  near puffs was not tested at the "low" quality's step count.

## Tests

- `pnpm --filter @himmelszelt/gewoelk test` and `test:gpu`: one failure, `tests/surface.spec.ts`, the kept
  declarations: `deep.oneMarch` is new, and `cloudsDepth` (already uncommitted in the worktree) too. Not reblessed.
- The reference pictures (`tests/reference.spec.ts`) are skipped on this worktree: only the manifest is there, no
  pictures. The default path is unchanged, so none should move; with `oneMarch` none are defined.
- `tests/passes.spec.ts` and `tests/layerpass.spec.ts`: their fragment lists got `layermarch`.
- `pnpm typecheck`: clean. `pnpm lint`: no errors, 23 warnings, none in the files touched.
- No test covers the one march yet.
- The page logs "dunstkreis: the cube pass was destroyed" once when the scene figure rebuilds its pass; not looked into.

## Left before it could replace the two marches

1. Empty space for the deep layer: a coarse map of the largest column around (a max mip of the layer's map) or a 2D
   distance to the nearest column, so strides are safe at 6 steps and more. This is the cost lever measured above.
2. A sun-ward optical depth map of the deep layer, for its shade on the cloudscape and on itself at any distance.
3. One light: decide whether the deep density takes the cloudscape's air and whether both take one model where they
   mix; then drop `gwFrontLeaves`.
4. Rain into the one march, so the deep pass shrinks to the ground's shadow and the veil, or goes.
5. The grain: a filter in the composition for the deep layer's share, or temporal accumulation.
6. Tests: throughover's cases with `oneMarch`, a step-budget case, references.
7. Then remove `gwDeepOutside`, `gwDeepPassed`, the order by distance in `compose.comp.wgsl`, and the option.
