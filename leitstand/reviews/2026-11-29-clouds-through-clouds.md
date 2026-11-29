# Clouds showing through clouds (gw-116, 2026-11-29)

Owner's report: in the rain shaft views of Q-73 (sheet 6) a tower's anvil and body, or a deck, let the clouds behind
them show through, as if blended. Pictures in `site/public/leitstand/Q-82/` (none contains the reference screenshot).

## Where it is

**Not the layered model.** The crops match sheet 6's **voxel** row, "voxel s2" to "voxel s4": `createCloudPass` with
`deep`, the showers' towers passed as the deep layer, beside the voxel cloudscape. In s4 a pale tower shape shows
through the dark deck of heaps in front of it; in s3 the heaps in front of the tower are half transparent and orange.
The layered model's three places (low, deep, middle) are one march that sums their densities step by step
(`layers.comp.wgsl`), so they occlude by distance by construction; the high sheet is composed behind them for an
observer under it. A brute-force reference (below) of the layered frame, for the showers preset and for the study's
s5, matches it up to the march's grain (`Q-82/layered-model-occludes.png`).

Smallest scene that keeps it: voxel frame, 400 x 578, east at 10° up, from 2 m, Sun at 3° in the west; showers' deep
towers (`coverage` 0.55, `sizeKm` 12, no rain), the showers cloudscape (`coverage` 0.5, `size` 1.5, or as it is), no
high sheet, no Sun aloft, haze x1. Rain, the high sheet, the Sun aloft and the haze are not needed: it is the deep layer
beside the cloudscape and nothing else.

## Cause

Two faults, both where the voxel frame puts its two marches together, neither in the voxel march's loop:

1. **The cloudscape's air carried the deep layer's picture** (`clouds.comp.wgsl`, `gwClouds`, from 4232d93). Without an
   aerial perspective volume a cloudscape step at distance t is seen through air whose light is `sky (1 - e^(-t/fade))`,
   and `sky`, the background pixel, had the deep layer's light composited into it: `sky = deep.rgb + deep.a * sky`. A
   heap at 6 km in front of a tower at 18 km so got 10 to 28 % of the tower's own luminance added (fade 60 or 30 km),
   in the tower's shape. The air in front of a cloud does not depend on what lies behind it.
2. **The two layers were ordered softly over half their distance** (`compose.comp.wgsl`, `GW_ORDER_APART` 0.5). Each has
   one mean distance a pixel; where those were within ±50 % of each other the composition blended "cloudscape over deep"
   and "deep over cloudscape". Two opaque clouds 15 and 16 km off came out 62 % one and 38 % the other.

Probe of single pixels (scene above, before the fix; L in cd/m², T transmittance, mean distance in km):

| pixel | cloudscape L, T, mean | deep L, T, mean | weight cloudscape in front | before | reference |
|---|---|---|---|---|---|
| 130,300 (s3) | 914 542 389, 0.00, 10.2 | 1816 977 590, 0.00, 19.0 | 1.00 | 0.186 0.110 0.079 | 0.196 0.176 0.148 |
| 200,250 (s4) | 429 271 213, 0.00, 6.2 | 1633 852 481, 0.00, 18.6 | 1.00 | 0.087 0.055 0.043 | 0.084 0.073 0.071 |
| 320,330 (s3, after fault 1 fixed) | 1033 910 617, 0.00, 14.9 | 994 602 445, 0.00, 16.2 | 0.62 | 0.208 0.162 0.113 | 0.211 0.186 0.126 |

In the first two rows the order is right (weight 1), the cloudscape is opaque, and yet its own luminance is the tower's
orange: fault 1. In the third the order is blended: fault 2.

## The reference march

There is no single march over both models, so the reference slices both: the shaders are patched (in the probe and in
the test only) so that every step stays where it is but only the steps inside a window of distance add light and take
transmittance; 73 windows from 0.3 to 400 km, 10 % apart, and beyond. The slices of both marches are composited front to
back, within a slice by the slice's own mean distances. Each march's slices composited alone reproduce its full march
(mean |ΔT| 0.0004 for the cloudscape). The background comes from a frame with an empty window. Probe scripts:
`S/gw-through/{harness,voxel,layered,common}.mjs`, `probe.py`, `diff.py`, `sheet.py` (scratchpad).

## Fix

- `gwClouds` fades the cloudscape into the sky's light alone; `gwDeepLight` is no longer bound to the march
  (`clouds.ts` drops binding 17 of its group).
- `GW_ORDER_APART` 0.5 to 0.1: the soft turn no wider than what a mean distance is sure of. Against the reference,
  share of pixels over 20 % off: 0.2 0.45 %, 0.1 0.32 %, 0.05 0.29 %, 0.02 0.25 % (s3 scene); 0.1 kept so where the two
  do reach through each other the seam stays soft.

Against the reference (relative luminance error, scene s4 / s3):

| | mean | share > 5 % | share > 20 % |
|---|---|---|---|
| before | 3.8 % / 2.7 % | 16.7 % / 10.3 % | 9.4 % / 5.8 % |
| fault 1 fixed | 1.0 % / 1.1 % | 4.1 % / 4.9 % | 0.84 % / 0.83 % |
| both fixed | 0.73 % / 0.67 % | 2.4 % / 2.6 % | 0.45 % / 0.32 % |

What is left is a thin band along the horizon (far heaps, the slices' 10 %) and the grain. A front was the reason for
fading into the deep layer ("or the sky the layer hides would shine in front of it"): `noon-frontAhead-voxel` moves by
1 step of 255 at most, on 0.48 % of its pixels, so that case did not need it.

**Cost**, voxel frame with the deep layer, 2560 x 1440, quality medium, old and new dist interleaved in one process
under the lock, median of 32 frames: 2.40 / 2.44 ms before, 2.39 / 2.39 ms after: unchanged (one texture read less).

## Test

`packages/gewoelk/tests/throughover.spec.ts` (GPU): the voxel frame with showers' towers among heaps, 96 x 128, against
the sliced reference (64 slices), on the 41 % of pixels the reference shows as cloud. Now: mean error 1.9 %, 1.1 % of
pixels over 20 % off; the old dist: 8.1 % and 17.7 %. Bounds 3 % and 3 %.

All gewoelk tests and GPU tests pass (90 passed, 2 skipped) but one reference picture: `noon-frontAhead-voxel` moves by
max 1 step, mean 0.0016, 0.48 % of pixels, 0 over the test's threshold. Not remade. No other reference moves (no other
uses the deep layer in the voxel frame).

## Left, and the structural fix

- Two marches with one distance each per pixel stay an approximation where the cloudscape and the deep layer truly
  interleave along a ray (a heap inside a tower's span; `gwDeepOutside` already removes the cloudscape inside the deep
  columns). The right fix for that is one march: the voxel march reading the deep layer's density at its steps
  (`gwLayerDensity`, binding-free in `layerread.wgsl` once moved there) and lighting it, so the towers are marched
  where they are. Estimated: a map read and the heaped surface at every step inside the slab plus the towers' height
  above it, roughly the layers' march cost added on top, 1 to 1.5 ms at 2560 x 1440 medium; the deep layer's own pass
  (about the same) would go. In the voxel march, which another branch is changing: not started.
- In the layered model the rain is composited in front of the whole march for an observer under the deep layer's
  base: wrong in principle for low clouds nearer than the rain, not visible in the study's views.
- The voxel frame's towers at dusk stay too dark and their rainbow too bright (the study's own finding, unrelated).
