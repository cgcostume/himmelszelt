# gewoelk: one light for all clouds, attempt D

Work tree `/mnt/data/Development/himmel/.claude/worktrees/agent-ae02b2d42b8fe54e4`, branch
`worktree-agent-ae02b2d42b8fe54e4`, nothing committed. Pictures are in
`/tmp/claude-1000/s/654950109509/scratchpad/onelight/D/shots/`, named below by file.

## Architecture

One light function, `gwCloudLight` in the new `src/wgsl/cloudlight.wgsl`, lights every cloud. A source no longer
has a light model. It only says where a point stands in its light, as a `GwLighting`: the sun's (or Moon's) light at
its height, the optical depth of all cloud towards the sun, how open it is to the sky and to the ground, the sun's
rise, what the ground keeps of its light, and how much cloud is around to scatter in again.

Two marches stay the default. One march (`deep.oneMarch`, from the prototype) is the option for flight and for
wherever cloudscape and deep layer meet. Why:

- Look: with one function and the air fixed (below), two marches and one march now give the same picture where the
  sources stand apart. See `final-day.png`, `final-moon.png` (columns: before, two marches, one march).
- Cost: two marches cost what they did, one march costs 1.2 to 1.6 times that in a frame with a deep layer.
- Simplicity: four light models became one function of about 50 lines. The sources lost their own.

Only one march gives the shadows of puffs on towers and a composition without order flips. I did not get it cheap
enough to be the default (see costs and next steps).

## What is shared

`cloudlight.wgsl`: the phase lobes (`gwCloudLobes`), the orders of scattering with the diffusion floor and the
grazing fix (`gwCloudOrders`), the ambient term (sky by openness upward, ground by openness downward and by what the
clouds leave the ground), and the sunlight table lookup (`gwSunlightAt`, one for all heights). The LIGHT toggles act
on the same inputs for every source: `final-toggles.png` (rows: sun only, sun and multiple, ambient only, by day
and by the Moon).

## What changed per source

- Cloudscape (`clouds.comp.wgsl`): `gwCloudscapeLighting` fills the `GwLighting` from the light grid and the
  ambient grid as before. The special case for a deck and the old inline sum are gone.
- Deep layer (`layermarch.wgsl`, `layers.comp.wgsl`): its own light model is removed. `gwLayerDensity` now also
  returns the openness of the point, from its column: cloud between the point and the column's top along the top's
  slope, cloud down to the bottom, and a flank sees half the sky. This replaces `exp(-0.2 * over)` and the fixed
  `0.1 * horizonLuminance`, which ignored the ambient toggle. It answers Q-143.
- High sheet (`highsheet.comp.wgsl`): the once/many/sky model is removed. The slab is lit by the same function at
  four depths, weighted by what is seen of each.
- One march (`gwBoth`): one `GwLighting` per step with the optical depths of both sources added, one air for both.
  A deep step also reads the cloudscape's light grid (`gwCloudscapeAround`), a cloudscape step the deep layer's
  cloud towards the sun.
- Air in front of the deep layer, two marches: the cloud pass' deep march no longer fades into the horizon's
  luminance by `fadeKm` (`GW_LAYER_AIR` off). The composition lays the same aerial perspective in front of it as
  in front of the cloudscape, at the deep layer's mean distance.
- Shaded air (`veil`): taken up to the cloud's distance (`gwLayerAirShadedTo`), not along the whole ray, in both
  marches.

## The known problems

- Moonlit tower near black: fixed. The cause was not the light. Both sources get about the same little light on a
  backlit face at night. The puff had moonlit air in front of it from dunstkreis' volume, the tower faded towards
  `horizonLuminance`, which is near zero at night. Same cause for the tower too bright and brownish at twilight,
  and very likely for the black stripe of Q-138: it is gone in `final-hero-frontAhead.png`, bottom row.
- Puff yellowish, tower white-grey: fixed, same ambient for both (`final-day.png`, `cmp-apart.png`).
- Flank without sky light: fixed by the openness above.
- Dark band on the tower's lower part in the field case at low sun (one march): kept, and explained. It is the
  shadow of the field's puffs, which stand between the low sun and the tower. Its top follows the puffs' height.
  It is now lit by the sky, no longer near black (`cmp-field.png`, row 2, right). The light grid is coarse and its
  lowest elevation slice is clamped, so the band is softer and more even than a true shadow would be.
- Veil leaking through voxel clouds in front: fixed in code as described. I did not make a picture that isolates it.

## Pictures

Columns are before (main, two marches), after with two marches, after with one march, unless noted.

- Day, low sun, twilight, moonlit night, all eight cases of gw Fig. 15: `final-day.png`, `final-low.png`,
  `final-twilight.png`, `final-moon.png`. Rows: apart, beside, shadow, merging, front, behind, field, shadows.
- Singles: `before-two-<moment>-<case>.png`, `after-two-<moment>-<case>.png`, `after-one-<moment>-<case>.png`.
- Sheet over both (new `sheet` button in gw Fig. 15): `final-sheet.png`, columns two and one march.
- Hero gw Fig. 1: `final-hero-scattered.png`, `final-hero-frontAhead.png`.
- Moments: day 2026-06-21 11:00Z, low 2026-12-12 13:40Z, twilight 15:20Z, moon 2026-12-22 21:00Z.

## Default scale and the flight option

Defaults are unchanged: two marches at the quality's scale. The flight option is `deep: { oneMarch: true }`. In the
site, gw Fig. 15 has the march choice, the hero takes `?onemarch`. I did not add a coarser default. At sampling
"low" one march costs less than two marches at "medium", which is the cheap way to have it today.

## Costs

GPU ms under Dawn, 1920x1080, passes interleaved in one process, medians. Base is the build before the one light.

| medium | base, two | new, two | new, one | prototype, one |
|---|---|---|---|---|
| scattered, no deep layer | 1.11 | 1.14 | 1.12 | 1.09 |
| scattered + towers | 2.17 | 2.24 | 2.77 | 2.83 |
| frontAhead | 1.43 | 1.46 | 2.33 | 2.47 |
| underFront | 2.71 | 2.84 | 4.01 | 3.90 |
| overcast | 1.38 | 1.43 | 1.41 | 1.38 |

| low | base, two | new, two | new, one |
|---|---|---|---|
| scattered + towers | 1.19 | 1.24 | 1.59 |
| frontAhead | 1.04 | 1.08 | 1.35 |
| underFront | 2.16 | 2.29 | 2.39 |

The page's own readout, same views before and after: gw Fig. 15 cases 1.07 to 1.50 ms before, 1.08 to 1.50 with two
marches, 1.65 to 2.76 with one. Hero scattered 1.07 to 1.23 before, 1.10 to 1.21 after. Hero frontAhead 2.07 to
2.22 before, 2.22 to 2.35 with two marches, 3.56 to 4.30 with one.

Where one march's time goes, by leaving parts out (medium, towers / frontAhead / underFront): the march with no
light at all 1.99 / 1.94 / 2.57 ms, the deep layer's cloud towards the sun 0.3 to 1.1 ms, the shaded air 0.2 to
0.4 ms, the rest little. Two savings are in: the deep layer is not asked again within a stride it found clear,
and its shade from afar is kept for a short stretch of the ray.

## Tests

- `pnpm typecheck` passes. `pnpm lint` has no errors.
- `pnpm --filter @himmelszelt/gewoelk test`: one failure, `surface.spec.ts`. The public declarations changed
  (`deep.oneMarch`, `cloudsDepth`, from the prototype). Not reblessed.
- `test:gpu`: three failures. `surface.spec.ts` as above. `throughover.spec.ts`, both readings, mean error 0.15 and
  0.18 against 0.03: its reference march is built from the layers pass' probed output, and the air in front of
  the deep layer moved from that pass into the composition. I did not check whether that is the whole difference.
- The reference pictures (`reference.spec.ts`) were skipped: this work tree has no references. They will differ.
- I changed three tests' shader hooks to the new source text: `direct.ts`, `throughover.spec.ts`,
  `highsheet.spec.ts`. No expectations changed.

## Still wrong or not checked

- With two marches a puff casts no shadow on a tower, and the composition still orders by mean distance.
- The sheet neither shades the clouds under it nor is shaded by a tower through it.
- The sheet's look changed and I have no like-for-like picture: its pattern drifts with time between shots. In the
  hero at twilight it shows as dark flecks. Needs the owner's eye.
- The deep layer's air in two marches is taken at one mean distance a pixel, not per step.
- The standalone layered model still fades by `fadeKm`, so its night look has the old fault.
- Vertical stripes on the tower at night are the columns' grain, there before, more visible now that it is lit.
- The tower's underside by day is darker than before (thick cloud, shaded ground). Plausible, but a change.
- `gewoelk.mdx` and the READMEs do not describe the new light yet.

## Next steps

1. Bake the deep layer's optical depth towards the sun into a small volume around the observer, on sun or shape
   change. It replaces the dearest part of one march and would give two marches the tower's shadow on puffs for one
   read. Then measure again whether one march can be the default.
2. Give the layers pass the cloudscape's light grid, so puffs shade towers with two marches too.
3. Update `throughover.spec.ts` to the composition's air, make references, rebless the surface.
4. Decide on the sheet's look with pictures at a fixed time.
