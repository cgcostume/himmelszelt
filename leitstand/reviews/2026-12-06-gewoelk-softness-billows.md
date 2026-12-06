# gewoelk: softness and billows in the voxel clouds (gw-132, gw-133)

2026-12-06, on main after 00273ff. Nothing committed. gw-133 is fixed in the tree; gw-132's fix is a patch, as it moves
13 references. Scratch, pictures and the rig: `/tmp/claude-1000/s/835310421528/scratchpad/gw-sampling/` (S below).

## How it was reproduced

Under Dawn with the package's own rig (`tests/reference.ts`): a spec in S (`render.spec.ts`) sets the rig's camera,
height, Sun and the `scattered` weather's cloudscape to the owner's values and calls `renderPicture`, medium quality
(scale 0.5, 256 steps, grid 256 x 64), as gw Fig. 1 builds its pass. Not the figure's exact place on the tile or its
moment: Sun at azimuth 60°, 0.3° up, EV100 10; gw-132 from 1.3 km looking at azimuth 30°, 3° up (and 40°, 0.5° up at a
fov of 25° to see the band large); gw-133 from 6.9 km at the figure's default yaw 20° and pitch 12°. Both faults show
there as the owner describes them, so the browser was not needed. Copies of the package in S: `exp` (today's tree with
probes behind pipeline overrides), `old` (1b31172^, built from `git archive`), `fixed` (the tree with the patch).

## gw-132: soft fringes use up the march's steps

**Cause.** Inside a cloud the march steps `adaptive` long, `clouds.comp.wgsl:260-261`, whatever the density. Softness
widens the profile's fringe up to 3.46 times and grows it 0.15 km outwards; the detail noise erodes most of that fringe
to zero density, so a ray near the horizon spends its 256 steps on empty fringe and stops short of its end. What is left
of such a ray is drawn by `clouds.comp.wgsl:395`: opaque, in the light of its last step (a thin, sunlit fringe, hence
bright orange) where that step was in a cloud, and as clear sky where not. Neighbouring rays flip between the two, at
the march's half resolution: the hard-edged blocks.

**Probes** (fov 25°, rows of the horizon band, 8 rows each): rays that ran out of steps, and of those drawn opaque.

| Row | softness 0 | softness 0.5 | softness 1 | softness 1, patched |
|---|---|---|---|---|
| 332 | 0 % | 16 %, 10 % | 32 %, 9 % | 0 % |
| 340 | 0.1 % | 42 %, 14 % | 67 %, 26 % | 1 %, 0.6 % |
| 348 | 4 %, 0.7 % | 71 %, 15 % | 88 %, 22 % | 33 %, 8 % |

At softness 1, 111 to 140 of a horizon ray's some 200 steps were inside a cloud with nothing there, against 14 to 31 at
softness 0. With 4096 steps the band comes out smooth at every softness (`S/csteps.png`): the blocks are the budget
alone.

**Ruled out.** The distance field still bounds the cloud (the grown fringe reads as inside, the distance outside is
lowered by the growth and rounded down). The up-rez: the band is smooth at 4096 steps with the same up-rez. The fade by
the deep layer's edge (0e6f728): `scattered` has no front, so no deep layer in the voxel pass. Softness 0 is bit for bit
1b31172^ at the owner's view, so no branch of softness 0 differs.

**Older than today?** The blocks at softness above 0 came with today's merge (the dial did not exist before); the few
lit bits at softness 0 are the same mechanism and older (identical in 1b31172^).

**Fix, prepared as a patch** (`S/gw-132-empty-fringe-steps.patch`, applies to the tree): where the sample is empty, the
step is at least `adaptive * edgeScale`, so a fringe `edgeScale` times as wide is crossed in as many empty steps as the
crispest. At softness 0 `edgeScale` is 1 and the step unchanged, bit for bit (`max(adaptive, adaptive)`).

```wgsl
            // Where it is empty, a soft edge `edgeScale` times as wide is crossed in as many steps as the crispest:
            // else its eroded fringes use up a far ray's steps, and the ray ends early, its rest drawn as a block.
            if (sample.full <= 1e-4) {
                step = max(step, adaptive * volume.edgeScale);
            }
```

Inserted before `if (sample.full > 1e-4) {` in `gwCloudscape`, after the `within` test.

Tried and dropped: `edgeScale²` (drops the run-outs to softness 0's level, but near edges turn blocky, `S/cnear.png`);
a budget that stretches the last quarter of the steps over what is left (streaks and a ragged horizon, `S/cfix23.png`);
filling a ray that ran out with the mean light it met instead of its last step's (opaque blocks of odd colors at the
horizon line, `S/cfix45.png`).

**References.** Every voxel reference moves, none of the layered ones; the linear one not in 8 bits. Steps max, mean,
pixels more than a step off, of 810,000: noon fair 68 / 0.27 / 55,643; noon scattered 57 / 0.32 / 61,193; noon towering
49 / 0.27 / 50,583; noon overcast 58 / 0.24 / 36,806; sun3 fair 79 / 0.17 / 41,091; sun3 scattered 85 / 0.15 / 26,544;
sun3 towering 114 / 0.12 / 18,268; sun3 overcast 73 / 0.12 / 12,813; full Moon fair 63 / 0.24 / 50,900; full Moon
scattered 62 / 0.28 / 56,393; full Moon towering 44 / 0.25 / 45,798; full Moon overcast 51 / 0.24 / 36,288; noon
frontAhead 57 / 0.22 / 47,261. The changes are the grain of sunlit fringes, the largest steps single pixels of wisps;
side by side at 1:1 the pictures read the same (`S/presets-references-crop-1to1.png`).

**Cost**, 2560 x 1440, medium, the pass with and without the patch made in one process, eight rounds of ten frames
interleaved, medians: the owner's view at softness 1, 1.42 to 1.29 ms (-9 %); at 0.5, 1.28 to 1.22 ms (-5 %); the
references' view, scattered at noon 1.66 to 1.47 ms (-12 %), fair at noon 1.23 to 1.07 ms (-13 %), towering at Sun 3°
1.54 to 1.44 ms (-6 %). All under 15 %, so noise by the rule, but every one cheaper.

**Left.** At softness 1 a third of the rays in the band's last rows still run out, as 4 to 12 % do at softness 0; the
few lit bits at the horizon line remain at every softness. Their cause is the rule at `clouds.comp.wgsl:395` lighting a
ray's unmarched rest by its last step; no cheap replacement found that looks better (see above).

## gw-133: billows heaped deeper than a billow is wide

**Cause.** `voxel.comp.wgsl:66` (before the fix) displaced the surface by `billows` times the layer's height at full
turbulence, with no regard for the billows' own width: at billows 1 a heap may rise 1.2 layer heights where a billow is
0.5 km across at size 1 (0.21 of a 2.4 km layer). Heaps that tall come loose from their cloud as separate blobs, each so
thin that its profile stays low and the detail noise erodes it through: the fragments, the holes between them and the
crumbs of the layer below.

**Checked.** Heaps alone (the turbulence's carving part clipped) still fragment; carving alone leaves the cloud whole
(`S/csplit.png`). Capping the carving at a share of the column's thickness changed nothing visible. `size` scales the
height and `billowKm` alike, so the ratio, and the fault, are the same at size 1; `density` (extinction) does not enter
the shape. The distance field is built from the same shape, so it knows the holes: they are geometry, not sampling. The
detail noise's erosion in `gwDensity` (`clouds.comp.wgsl:195`) is Nubis' remap, scaled by how thin the profile is, and
not the cause. Older than today: 1b31172^ draws billows 0 and 1 bit for bit as today.

**Meant to be usable?** gw-086 is about sampling per kind of cloud and says nothing of billows; the presets use 0.03 to
0.22 and the tunables note lists billows among the shape's dials. Only gw Fig. 1's slider reaches 1.

**Fix, in the tree.** The heap is never deeper than `GW_BILLOW_DEEPEST` = 1.2 billows are wide
(`voxel.comp.wgsl:24`, `:69-70`), in the layer's heights; the doc of `billows` and the README say so. Every preset stays
below the cap (congestus, the deepest, at 0.22 against 0.25), so all 32 references and the owner's billows 0 and 0.12
are bit for bit as before; `pnpm --filter @himmelszelt/gewoelk test:gpu`: 104 passed, 2 skipped. The kept declarations
(`tests/surface/index.d.ts.txt`) were updated for the doc comment, nothing else in them changed. Cost: the march is
unchanged; the shape pass takes one `min` more per voxel, not timed. Caps of 1 and 1.5 tried: 1 is as whole and would
touch the towering tops, 1.5 begins to come apart (`S/ccap.png`).

**What it trades.** Above about 0.25 at any size the dial now does nothing more: billows 0.5 and 1 draw the same.

## Pictures (all in S)

- `gw132-full-before-after.png`, `gw132-horizon-crop-1to1.png`, `gw132-zoom-fov25-crop.png`: softness 0, 0.3, 0.5, 1,
  before left, after (the patch) right
- `gw133-full-before-after.png`, `gw133-crop-1to1.png`: billows 0, 0.12, 0.5, 1, before left, after right
- `presets-owner-view.png` (fair, towering, scattered at the owner's sunrise view), `presets-references.png` and
  `presets-references-crop-1to1.png` (reference left, patched right)
- The single pictures: `ab-exp/` (before), `ab-fixed/` (after), `now/` (today's tree at the first views)

## For the owner

1. Q: apply the gw-132 patch, which redraws the grain of every voxel reference (remade afterwards), or keep the
   references and the blocks? Recommended: apply; it is cheaper and the references read the same.
2. Q: billows' dial ends at about 0.25 now. Either gw Fig. 1's slider goes to 0.25, or `billows` is redefined as a share
   of a billow's width (1 = 1.2 billows deep), the presets converted by heightKm / billowKm so they draw the same.
