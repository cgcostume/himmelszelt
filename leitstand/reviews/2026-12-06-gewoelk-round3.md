# gewoelk, round 3: gw Fig. 1's validation error, gw-132's tests, the horizon line, the blue fade, billows (gw-132 to gw-135)

2026-12-06, on main at d3b826b with gw-133, gw-134 and gw-135's first half uncommitted in the tree, all kept. Nothing
committed. Scratch, copies, rigs and pictures: `/tmp/claude-1000/s/835310421528/scratchpad/gw-round3/` (S below). Copies
of the package there: `base` (the tree as found), `pre132` (base without gw-132's step), `after1` (job 1 done), `pre4`
(jobs 1 to 3 done), `exp` (the march's variants behind overrides), `lprobe` and `cprobe` (probes).

## Job 0: gw Fig. 1's validation error ("binding index 1 not present")

**Not a fault of the source.** The high sheet's pipeline and its bind group agree: `highsheet.comp.wgsl` writes
`gwHighShadowOutput` (group 1, binding 1) on both of its paths, `highsheet.ts` binds it, and there is one pipeline only
(`gwHighSheet`), the same for the voxel and the layered pass and every option the figure passes (`high: true`). The
site reads the package's source, which the dev server serves as it is in the tree (checked by fetching both files from
it). Loaded headless in Chromium on the GPU (amd rdna-3), `/gewoelk/` scrolled through end to end: no error and no
warning in the console, gw Fig. 1 draws (`S/fig1.png`).

**Likely cause:** the reflog shows `reset: moving to HEAD` at 19:51:19 and every one of the 12 changed gewoelk sources
rewritten at 19:52:19, the stamp of a `git stash` and its pop by another agent. For that minute the tree had no shadow
binding; a page that hot-reloaded some of the modules but not all (the old `highsheet.comp.wgsl` string with the new
`highsheet.ts`) gives exactly this error on every frame. A reload of the page clears it.

**Test:** none added. `highover.spec.ts` (the voxel pass with a sheet) and `layered.spec.ts` (the layered one) already
build and encode the high sheet under a validation error scope, and pass; they would have caught a real mismatch.

## Job 1: gw-132 broke two accuracy tests

**Measured** (the march's mean difference against a march without the distance field, 8-bit steps of 255, and the
deep-layer test's worst excess over its lower bound):

| march | `tile.spec.ts:84`, once / twice (bound 0.5) | `deepover.spec.ts`, lower bound | horizon rows run out, softness 1 (row 340 / 348, fov 25°) |
|---|---|---|---|
| before gw-132 | 0.284 / 0.283 | -0.0036, passes | 67 % / 88 % (26 % / 22 % drawn opaque) |
| gw-132 (HEAD) | 0.535 / 0.516, fails | +0.0150, 2 pixels out | 1.0 % / 33 % (0.6 % / 7.8 %) |
| **built: step back on a hit** | **0.326 / 0.320** | **-0.0036, as before** | 4.0 % / 40 % (1.6 % / 9.3 %) |
| tried: stretch by the step budget | 0.363 / 0.430 | +0.0358, fails | not kept |
| tried: step back + budget stretch up to 4 | 0.333 / 0.343 | -0.0036 | 2.3 % / 34 %; moves softness 0 |
| tried: as built + budget, no step back when short | 0.504 / 0.681, fails | +0.0011 | 0 % / 27 % |
| tried: as built, long step ramped in over 10 km | 0.309 / 0.307 | -0.0036 | not probed, one more constant |

**Built** (`clouds.comp.wgsl`, in `gwCloudscape`): an empty step in the fringe is still `adaptive * edgeScale` long, but
when such a long step lands in cloud, the ray goes back to where a plain step would have landed and marches on in plain
steps up to the point it had reached. Each cloud is entered where the crispest march enters it; only a wisp thin enough
to fall between two long empty samples is missed. At softness 0 nothing changes (`edgeScale` is 1, nothing is ever
stretched). Both tests pass without touching their bounds; the deep-layer test is exactly as before gw-132, the tile test
0.04 of 255 above its old value (the wisps between long samples). No loosening proposed.

**The blocks stay gone** (`S/j1-owner-full-before-after.png`, `S/j1-owner-horizon-crop-1to1.png`, softness 0, 0.5 and
1, HEAD left, built right): at 1:1 the band reads the same as gw-132's; a few more rays run out in the last two rows (40
against 33 % at softness 1), as the step back spends some steps. The rest the first report left (a third of the last
rows' rays out of steps at softness 1) is not improved: the variants that improve it either break the tile test or
change softness 0. It would need a better rule for a ray's unmarched rest, not more steps.

**References** (13 voxel ones, against HEAD's march, 8-bit steps max, mean, pixels more than a step off of 810,000):
noon fair 68 / 0.20 / 41,579; noon scattered 61 / 0.23 / 45,872; noon towering 45 / 0.23 / 43,955; noon overcast 40 /
0.19 / 27,256; sun3 fair 76 / 0.12 / 29,716; sun3 scattered 88 / 0.11 / 18,529; sun3 towering 91 / 0.10 / 14,918;
sun3 overcast 65 / 0.10 / 9,308; full Moon fair 63 / 0.18 / 37,747; full Moon scattered 60 / 0.21 / 41,473; full Moon
towering 48 / 0.21 / 39,893; full Moon overcast 43 / 0.19 / 27,114; noon frontAhead 40 / 0.16 / 35,624. The linear
voxel one 0 steps (its halfs differ). No layered one moves. The changes are the grain of wisps along the edges
(`S/j1-refs-before-after.png`, `S/j1-refs-crop-1to1.png`, `S/j1-refs-crop2-1to1.png`).

**Cost**, 2560 x 1440, medium, the tree as found against jobs 1 to 3, interleaved in one process, medians, two runs: the
owner's gw-132 view at softness 1, 1.63 to 1.82 ms (+11 %, both runs); the references' view, scattered at noon, 1.91 to
2.04 ms (+7 %); the owner's gw-135 view under the front, +2 % and -1 %. Under 15 %, so noise by the rule, but the +11 %
came twice: the step back re-marches the stretch before each cloud. Still cheaper than before gw-132 by its own report.

## Job 2: the harder, brighter line at the horizon in the layered model

**Not a fault.** Probed in the layered compose at noon-overcast-layered (rows around the horizon, means over the row):

| row | ray ends on the ground | w (ground's share of the taps) | sun let through, z / w | kept |
|---|---|---|---|---|
| 470 | no | 0 | (1) | 1 |
| 471 | no | 0.13 | 0.153 | 1 |
| 472 | no | 0.38 | 0.153 | 1 |
| 473 | yes | 0.50 | 0.142 | 0.333 |
| 474 | yes | 0.72 | 0.132 | 0.303 |
| 476 | yes | 1.00 | 0.122 | 0.282 |

Every ground pixel has w of at least 0.5, so no ground row falls back to unshadowed, and its shade runs smoothly from
the horizon down (0.333, 0.303, 0.294, 0.282). In the picture (display, row mean, before gw-134 / after): 471 149 / 163,
472 138 / 173, 473 101 / 75, 474 78 / 61, 475 58 / 56. Rows 471 and 472 are sky: before gw-134 the ground's shadow sat
in the layers' half-size alpha and the filter smeared it two rows up into the sky; rows 473 and 474 are ground that mixed
in unshadowed sky texels. Both are gone, so the sky's bright band at the horizon now meets the ground at the true edge
(`S/j2-overcast-layered-before-after.png`, `S/j2-overcast-layered-horizon-1to1.png`, `S/j2-overcast-layered-horizon-zoom6.png`).
The bright band itself is the clear sky's horizon behind the overcast, the same matter as gw-135's blue fade, and older
than gw-134. Nothing changed.

## Job 3: gw-135's second half, the blue fade under a front

**Built.** Under a deep layer the air in front of the cloudscape's clouds takes that layer's shade as the layers pass
has it: `gwLayerAirShaded` (how much of the air's light the shade takes, six samples along the ray, at most 0.8) and
`gwLayerMurk` (the shaded air's gray) now live in `layerread.wgsl`, moved from `layers.comp.wgsl` with the constants
they need (`GW_LAYER_COUNT`, `GW_LAYER_FORWARD`, `GW_LAYER_AIR_*`, `GW_LAYER_LUMA`), so both passes read one source;
every layered reference is bit for bit after the move. The voxel pass works them out once per pixel where a deep layer
is on, and `gwVeiled` mixes the air's light at each step towards the murk by that share: the same formula covers the
fade into `sky` without an aerial perspective volume and dunstkreis' in-scatter with one. Without a deep layer the share
is 0 and the air is returned untouched: all 32 references bit for bit, including noon-frontAhead-voxel, whose rays at the
references' view meet no shaded air.

**Tried and dropped:** fading into the layers pass' own haze (the horizon's light mixed with the murk, all of it at full
shade): bluer, as the horizon's luminance under the front is the clear sky's (b/r 1.60 at the patches, the haze 1.69).

**Numbers**, the owner's view (779 m, Sun 220°, 58° up, softness 0.3, size 0.95, offset 0.2), the front's edge 120 km
behind. Without the aerial volume, linear, horizon band rows 350 to 370: the bluest 1 % of pixels b/r 1.51 to 1.43, the
bluest pixel 1.64 to 1.51. With dunstkreis' aerial perspective volume, as the figure draws it (added to the rig in
`S/shadowrender.spec.ts`, `GW_AERIAL=1`): the near puff that stood out blue, b/r 1.071 to 1.038 against the deck's 0.999,
and the far puffs no longer vanish into a pale blue band but stand as gray specks along the horizon.

Pictures, before left, after right: `S/j3-front-aerial-before-after.png` (front 10, 60 and 120 km behind, with the aerial
volume), `S/j3-front-aerial-horizon-1to1.png`, `S/j3-front-noaerial-horizon-1to1.png`. Front 10 km behind (open sky ahead)
is all but unchanged.

**A look question for the owner:** with the air gray, the far puffs at the horizon show as a row of darker, coarse
specks (the half-size march at the horizon) where before they were hidden in bright blue air. The blue is gone, the
specks are new to the eye.

## Job 4: `billows` redefined (Q-131)

**Built.** `billows` is now how deep the heaps are, 0 to 1, of the deepest heap, 1.2 billows wide: `voxel.comp.wgsl`
takes `clamp(billows, 0, 1) * deepest * ramp`, no `min` any more. The layered model's `billows` is the high sheet's
(how deep billows eat into the puffs from their rims, a share of a puff's height, 2D), a different thing; it stays as it
is. Its low layers use `detail`, not `billows`.

**Converted** by heightKm / 0.6 (every preset has a 32 km tile and 0.5 km billows, 64 cells, so the cap is 0.6 km over
the layer's height): default and mediocris 0.12 to 0.48, humilis 0.32, congestus 0.88, stratocumulus 0.12, stratus 0.03,
clear 0.266667, mackerel, cirrus and altocumulus 0.233333, showers 0.733333, frontAhead 0.4, underFront 0.14. The site:
gw Fig. 1's slider (`Clouds.astro`) and the designer's voxel slider (`lab/sliders.ts`) default to 0.48 with the new
title. JSDoc in `params.ts` and `params.wgsl`, the README, `tests/surface/index.d.ts.txt` updated.

**Verified bit for bit:** every one of the 11 weathers' voxel pictures at the references' view and from 6.9 km looking
down, halfs compared, before against after: all 22 identical (`S/j4/summary.txt`, `S/j4-towering-before-after.png`);
all 32 references identical. The six-digit values (0.266667 and the like) do not move a voxel.

**Changes in meaning:** a blend between two weathers (`mixWeather`) of different heights now blends the share, not the
depth, so its middle differs a little from before; the end points are exact. Presets saved in the designer's local
storage (`sternwarte:gewoelk:presets:v1`) keep their old numbers, now read the new way: 0.12 there means a quarter of
what it did at 2.4 km.

## Checks

- `pnpm --filter @himmelszelt/gewoelk test:gpu`: 72 passed, 1 failed, 2 skipped. The failure: `reference.spec.ts`,
  which stops at the first moved picture, noon-fair-layered (gw-134's ground at the horizon, not this round's). The two
  tests gw-132 broke, `deepover.spec.ts` and `tile.spec.ts:84`, pass.
- Every reference against the kept ones (`S/refs-kept/summary.txt`): the 13 voxel ones by job 1 (numbers above) and
  gw-132/133 before; the layered ones by gw-134 (up to 57 steps at the horizon); the two linear ones bit for bit. Jobs 3
  and 4 move none (`S/refs-j3`, `S/refs-j4`).
- `pnpm -r --no-bail typecheck`: clean. `npx biome check packages/gewoelk site/src/components/gewoelk`: clean.
- References not remade.

## For the owner

1. Q: the far puffs under a front now fade into the shaded air's gray and show as gray specks at the horizon, where they
   were blue patches or hidden in blue air. Pictures: `S/j3-front-aerial-horizon-1to1.png`. Keep?
2. Q: remake the 13 voxel references for job 1 (wisp grain only) together with gw-134's layered ones?
