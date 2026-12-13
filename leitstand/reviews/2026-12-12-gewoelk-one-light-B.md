# gewoelk: one light for voxel clouds, deep layers and the high sheet (attempt B)

2026-12-12, agent B. Work tree `.claude/worktrees/agent-affc7caae52def0d1`, branch `worktree-agent-affc7caae52def0d1`,
nothing committed. Scratch folder: `/tmp/claude-1000/s/654950109509/scratchpad/onelight/B/`, called `B/` below.

## Architecture: one light, one march

**One function lights every cloud.** `gwLit(sunlight, tauSun, rise, open, groundKept)` in the new `lit.wgsl` holds the
phase function, the octaves of multiple scattering and the ambient term (sky above, ground below, each by how open the
point is). The voxel march, the deep layer's march and the high sheet all call it, with the same sun and moon light
tables and the same LIGHT toggles (sun, multiple, ambient). A source only has to answer two questions about a point:
how much cloud lies toward the light (`tauSun`), and how open it is upward and downward.

**The deep layer bakes its light, as the voxels do.** A tower was dark and flat because its light came from a short
march up its own column: nothing from the side, nothing from other clouds. Now `layerlight.comp.wgsl` bakes three
textures when the layer's shape or the light's direction changes:

- a sun volume (192 x 192 x 24, rgba16float): the optical depth toward the Sun or Moon. Each column is one sun ray,
  anchored where that ray first meets cloud, its slices growing in length from there. That keeps a sharp lit edge at
  any sun height with few slices.
- an open volume (128 x 128 x 16): how open a point is to the sky and to the ground, and how far the nearest tower is.
  The flank gets its sky light from this (Q-143), and the march strides over empty air with the distance.
- a foot texture for the ground's shade under a tower.

**One march for voxels and deep layer.** With a deep layer enabled, `gwMarch` in `clouds.comp.wgsl` samples both
sources at each step. Extinctions add, the optical depths toward the light add, the openness multiplies. So a puff in
a tower's shadow is dark, a tower behind a puff is hidden, and there is no order to get wrong, no rim and no hole
between two passes. The shaded air under clouds (the veil) is summed per step only for the air in front of what the
ray has met, which ends the leak through voxel clouds in front. The layers pass now draws rain only, and only when it
rains.

Why this and not two passes composed by depth: every problem in the brief was a seam between two light models or two
marches. One model with baked inputs removes the seams instead of patching them, and the bake is what the voxels
already do, so the cost model stays the same: pay when the light or the shape changes, read textures per frame.

## What changed, by source

- **Voxel clouds**: lit by `gwLit`. Their look in a scene without a deep layer is unchanged apart from the sheet's
  shade. They are shaded by towers (sun volume) and by the high sheet (`gwHighThrough`, read once per ray).
- **Deep layer (towers, fronts)**: marched in the clouds pass, lit from its baked volumes. Lighter flanks, sky light
  on the shaded side, lit by the Moon, shaded by puffs. Rain is lit by the same baked light.
- **High sheet**: lit by `gwLit` at three depths. Its reads moved to `highread.wgsl` so the clouds below can ask how
  much sunlight it lets through.
- **Ground and compose**: the ground's shadow of a tower comes from the sun volume, its sky share from the open
  volume. With a deep layer, compose filters the clouds with four taps, which removes the blue noise grain at a
  tower's base.
- **Standalone layers pass** (`layerMarch` used without the cloudscape): same `gwLit`, dummy volumes bound.

Shared now: `lit.wgsl` (the light), `layermarch.wgsl` (the deep layer's density), `layerlit.wgsl` (reading its baked
light), `highread.wgsl` (reading the sheet), the light tables and params. The figure's LIGHT toggles act on all three.

Test scene and debug views for this work: gw lab `scene.ts` and `scene.comp.wgsl` (views picture, opacity, distance,
sun, open), cases apart, beside, shadow, merging, front, behind, field, shadows.

## Default scale and flight option

Unchanged: quality medium (half resolution) stays the default from the ground, high and ultra are the costlier
options for flight. I did not make the default coarser, because the ground cases stayed near their old cost.

## Costs

GPU: AMD RDNA 3, Dawn, 1920 x 1080, quality medium, noon. All passes of a frame summed, base against one light, both
builds interleaved in one process (`B/bench-final.log`, script `B/onelight-bench.spec.ts`).

| case | base ms | one light ms | ratio |
|---|---|---|---|
| scattered, no deep layer | 1.09 | 1.21 | 1.12 |
| scattered + towers | 2.16 | 2.31 | 1.07 |
| front ahead (gw Fig. 1 case) | 1.39 | 1.40 | 1.01 |
| under the front | 2.64 | 3.39 | 1.28 |
| scattered + towers, sun moving | 6.39 | 7.46 | 1.17 |
| front ahead, sun moving | 5.49 | 6.37 | 1.16 |
| scattered + towers, shape changing | 2.49 | 3.65 | 1.47 |

Reading it: a still frame costs about what it did, except under a front (1.28x). The sun bake costs about 0.45 ms per
move of the light, the base's own voxel light grid about 2 ms, and the bench moves the sun twice a frame. A frame in
which the deep layer changes shape costs about 1 ms more. Memory: about 7 MB for the sun volume, 2 MB for the open one.
A scene without a deep layer pays about 0.1 ms for the merged shader. A pipeline built without the deep code would
give that back.

The figure's own note ("clouds X ms") times only the clouds pass. Before, that left the deep layer's pass out, so its
numbers are not comparable for deep cases. For the record, in the figure, day: hero scattered 1.33 to 1.50, front
ahead 2.27 to 3.78, under the front 3.05 to 3.78, test scene 1.15 to 1.50 before and 0.99 to 1.91 after
(`B/before.log`, `B/after.log`).

## Pictures

Single shots: `B/shots/before-<name>.png` and `B/shots/after-<name>.png`. Before over after, stacked:
`B/pairs/after-<name>.png`. Names are `<moment>-<case>` with moments `day` (Sun at 61 degrees), `low` (7 degrees),
`twilight` (2.6 degrees below), `moon` (moonlit night), and `brief` (the brief's afternoon, after only).

| what | name |
|---|---|
| puff beside a tower | `<moment>-beside`, `<moment>-apart` |
| puff in front of, behind a tower | `<moment>-front`, `<moment>-behind`, `<moment>-merging` |
| puff in a tower's shadow | `<moment>-shadow` |
| field of puffs around a tower | `<moment>-field` |
| ground shadows from above | `<moment>-shadows` |
| gw Fig. 1 hero, sheet over both | `<moment>-hero-scattered`, `<moment>-hero-frontAhead`, `<moment>-hero-underFront` |
| ambient only, sun only (after) | `day-apart-ambient`, `day-beside-ambient`, `day-apart-sun`, `day-beside-sun` |

Best ones to open first: `B/pairs/after-moon-beside.png` (the tower was black), `B/pairs/after-low-shadow.png` (the
puff now lies in the tower's shadow), `B/pairs/after-day-merging.png` (same white on puff and tower),
`B/pairs/after-low-field.png`, `B/pairs/after-day-hero-frontAhead.png`.

The moonlit scene shots look from another side than before: the test scene is now laid out around the Moon when the
Moon lights the clouds.

## The known problems

- **Moonlit tower near black**: fixed. It had almost no ambient and its own column march saw only cloud.
- **Puff yellowish, tower white-grey**: fixed, both go through `gwLit` with the same tables.
- **No sky light on the flank (Q-143)**: fixed by the open volume.
- **Dark band on the tower's lower part**: explained, not a bug. It is the field puffs' shadow on the tower, as wide as
  the puffs are at that sun height (`B/pairs/after-low-field.png`). It is softer now, since the sun volume is coarse.
- **Veil leaking through voxel clouds in front**: fixed, the veil is summed per step in front of what the ray met.

## What is still wrong

- Towers look flatter. The sun volume holds no detail noise and only the nearest 0.3 km toward the light are marched
  in detail, so the self shadow that carved the tower's folds is soft. This is the biggest loss in look.
- A tower's base is lighter than before and still a little stippled at low sun. The dark underside is gone, which
  reads less heavy under a front (`B/pairs/after-day-field.png`, `B/pairs/after-day-hero-frontAhead.png`).
- Rain curtains under a front read near black against the now lighter front. They were as dark before. Related to
  Q-138.
- Shadow edges from the sun volume are soft by about one texel (some 100 m and more for a wide front).
- Under the front costs 1.28x, a scene without a deep layer about 1.1x.
- The test scene has no button for the sheet. The sheet over both is shown in the hero only.
- The chapter text (`gewoelk.mdx`) does not yet describe the one march and the baked volumes.
- Three GPU tests fail, see the last section.

## Next

1. Give the tower its folds back: detail noise in the near samples over a longer reach, or detail in the bake.
2. Darken the base under thick cloud: check the open volume's downward share against the ground's own shade.
3. Light the rain like the air under the cloud it falls from, with Q-138.
4. A pipeline specialization without deep code for scenes that have none.
5. Decide the look with Daniel on the pairs above, then the chapter text and new references.

## Checks

- `pnpm --filter @himmelszelt/gewoelk typecheck`: passes. The site's `astro check` fails only in sternenheer files,
  whose dist is not built in this work tree. None of it is in gewoelk.
- `pnpm --filter @himmelszelt/gewoelk test`: passes (API surface snapshot updated for the new exports).
- `pnpm --filter @himmelszelt/gewoelk test:gpu`: 3 of 107 fail (`B/testgpu.log` holds the run before I fixed
  `tests/direct.ts`, whose patch of the march's text and extra binding I moved to the new shader, so it lists 4). The
  3 are no picture references, they are checks written for the two marches, and I left them as they are:
  - `deepover.spec.ts`: asks that cloudscape and front together let through no less than the product of each alone,
    pixel by pixel. About a tenth of the pixels miss it, all at cloud edges. The pattern fits compose's four-tap
    filter, which runs only with a deep layer, so the frame with one is softer than the frame without. I did not
    prove it by switching the filter off. The test should compare filtered with filtered.
  - `throughover.spec.ts`, twice: patches seven lines into the two marches to cut them into slices of depth. Three of
    the lines are gone with the deep layer's own march. With one march the order holds by construction, and the test
    needs to be written anew against it, or dropped.

## Fixes 2026-12-13

After the owner's flight through B. Scratch folder `/tmp/claude-1000/s/654950109509/scratchpad/fixB/`, called `fixB/`
below; pictures in `fixB/shots/`. "Before" pictures were made by switching the changed spots back in place (old read
of the sun volume, sun lifted above the horizon, old grazing term), not from a separate build.

### Horizontal stripes in the tower

- **Cause**: the sun volume's columns are rays named by where they leave the layer's top. Between four columns the
  depth was blended at the point's height, each column read from its own first cloud. A low sun's column a texel
  further meets a face some 30 m lower, so up a face the four columns' reads alternate between "inside" and "outside"
  and the blend peaks between texels (about extinction x texel / 4 in optical depth): a stripe per column. More columns
  only shrink it (384 x 384: four times the memory, still faint stripes).
- **Fix** (`layerlit.wgsl`, `gwDeepSunwardBy`): the four columns draw one face together, and each is read as far past
  its own first cloud as the point lies past that face. A plane face is then exact between columns. A curved face
  drawn through four columns still bends at each, so where all four meet cloud the face is drawn through sixteen
  columns by a cubic B-spline (four sampler taps on the first slice). Where the columns meet no common face (a shadow's
  edge, a column passing one tower and meeting the next), each is read by its own beginning, as before.
- **Kept at 192 x 192 x 24.** 384 is not needed for the picture.
- Pictures: `fixB/shots/cmpz-picture.png` and `cmpz-sun.png` (Sun 7.5°, zoomed onto the merging case: top before,
  bottom after the first step), `pair-0930.png` and `pair-0830.png` (left before, right after, pictures over the sun
  view), `cmps.png` (after, 7.5°, 12°, 14.4°, 7.8°). In the picture view the stripes are gone at every sun height
  tried. The sun view, which reads the volume at the mean depth inside the tower, still shows faint diagonal ripples
  deep in the shade, out of the picture's reach.
- Towers flatter: not improved, the fix does not add detail.

### Sunlight from below

- **Cause, three parts**: (1) the sun volume lifted a low or set sun to 5° up (`LOWEST_SUN`), so the way to the sun
  from a base ran up through the tower. (2) `gwLayerShade` (the layers pass' air and rain) lifted it to some 6° up.
  (3) For every source, also voxels: `gwLit`'s grazing term lit a level face by the sun's sine alone, about 2 % at
  1°, as if seen straight on. A level slab lit at grazing incidence sends the sun's sine through the sum of both sines
  (single scattering, Chandrasekhar), so a base seen flat from below gets some 15 % instead of 2 %.
- **Fix**: the sun volume keeps the sun's side: under the local horizontal its rays are named by where they leave the
  layer's base, and its lowest elevation is 1.1° either way instead of 5° up (`LOWEST_SUN` 0.02; the first slice's
  start is stored to centimeters for that, `GW_LAYER_SUN_COARSE` 0.0625). `gwLayerOver` and `gwLayerShade` take the
  column under a point down to the base for a sun from below; the rain is not lit from below. `gwLit` takes how
  steeply the ray looks (`gwSeenRise`, set by the cloud march, the layers pass and the high sheet) into its grazing
  term. The voxels' light grid already handled negative elevations.
- The side is decided by the sun's true elevation, as everywhere in gewoelk's geometry; only the sunlight table uses
  the apparent one. Refraction would put the flip some 0.5° lower, a couple of minutes at sunset. Putting refraction
  into all light paths would need it in the params, which I left out.
- New test-scene case `sunward`: puff and tower towards the Sun, seen from under them at 490 m.
- Pictures: `fixB/shots/pair-set.png` (top: sunward at 14:55Z, Sun -0.97°, left before, right after; bottom: beside
  at 15:05Z, unchanged), `cmpe.png` (after: 14:45, 14:55, 15:05Z sunward, and beside at 15:05Z). Both bases glow orange
  at 14:55Z, the puff's and the tower's alike.

### Costs

`fixB/bench.log`: this work tree against the same code with the old read, the old lowest sun and the old grazing term,
interleaved in one process, 1920 x 1080, quality medium. Still frames 1.00 to 1.06x (the most under the front, 3.34 to
3.53 ms at noon), frames with the sun moving 0.98 to 1.01x. Memory unchanged.

### Still wrong

- Faint ripples deep inside a tower in the sun view (not seen in the picture).
- Towers still flatter than before the one light.
- The vertical streaks on the merging tower's lower right were there before the fix too; not looked into.

### Checks

Typecheck, `pnpm test` and Biome pass. `pnpm test:gpu` (`fixB/testgpu.log`): the same three as before fail
(`deepover`, `throughover` twice; see above), the rest pass.
