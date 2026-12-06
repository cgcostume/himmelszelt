# gewoelk: one shadow on the ground for all cloud layers (gw-134), and puffs under a front (gw-135)

2026-12-06, on main after 988ba83 (gw-132 committed, gw-133 still in the tree). Nothing committed. Scratch, rig and
pictures: `/tmp/claude-1000/s/835310421528/scratchpad/gw-shadow/` (S below). `S/before/` is a copy of the package as the
tree stood before this work (gw-132/133 in it, references bit for bit), built and kept for the A/B.

## gw-134: shadows counted once per pass

**Cause, verified.** Three passes each dimmed the ground on their own, and the composition multiplied all three:

- the voxel compose, `behind * gwGroundShadow(...)`: share x through + (1 - share) x the deck's mean sky light;
- the layers pass (the deep layer in the voxel frame, all layers in the layered one) folded
  `1 - share x (1 - T) x exp(-d / 90 km)` into its own alpha;
- the high sheet folded `1 - 0.7 x (1 - T) x exp(-d / 90 km)` into its alpha, a fixed sun share of 0.7.

So under a deck and a puff the ground got (1 - s(1 - Td)) x (s Tp + ...) instead of s Tp Td + (1 - s) ks. Reproduced in
the rig: "front ahead" from 734 m, the front's leading edge moved 10 km behind the observer so the deck is overhead,
Sun azimuth 30°, 35° up, looking down 8° (`S/A-front-voxel-before-after.png`): under the closed deck the puffs' shadows
are near black. In the layered model the layers already summed their optical depths in one pass; only the high sheet
was counted twice there.

**What was built (candidate a).** Each pass hands over what it lets through of the Sun's light at the ground point of
the pixel, and the last pass dims the Sun's share once by the product:

- `params.wgsl`: `gwSunShareOf(rise, sun, sky)` (the old formula, pure) and `gwGroundKept(share, sunThrough, skyKept)`.
- `ray.wgsl`: `gwGroundShadow` returns (sun through the cloudscape, sky kept), the clearing's mix as before.
- `layers.comp.wgsl`: no more shadow in alpha; the depth texture's z and w now hold (T towards the Sun, 1) where the ray
  ends on the ground, (0, 0) elsewhere. Read between texels, z / w is the ground's own value, with no sky texel mixed
  in (without the w the first rows below the horizon came out a bright line, up to 57 steps).
- `highsheet.comp.wgsl`: no more shadow in alpha; a second output, r32float, holds its T towards the Sun at the ground
  (1 elsewhere). `GW_HIGH_SHADOW` (0.7) and `GW_HIGH_GROUND_AIR` are gone.
- `compose.comp.wgsl` (voxel frame): kept = share x Tvoxel x Tdeep x Thigh + (1 - share) x the deck's sky light, on the
  ground's own light (`behind - air`); the air in front of the ground is dimmed by the deep layer's and the sheet's
  shade as before (it was before, as a by-product of the alpha), faded by 90 km, so a far ground under a front does not
  turn into a bright band. Without a background the same kept goes into alpha, faded by 90 km: all three now, where it
  was the deep layer's and the sheet's alone.
- `layered.comp.wgsl`: kept from the layers' z / w (the same four taps as their light) times the sheet's, faded by
  90 km, multiplies what lies behind (background or alpha).

Why not gw-054's top-down map now: it needs a new pass, a texture over the ground big enough for the horizon from
altitude (tens to hundreds of km), and every pass rewritten to write optical depth into it; (a) is a few lines per pass
and costs nothing measurable. What (b) still needs, written under gw-054: a top-down optical depth texture around the
observer (cloudscape from the light grid's base row, deep and other layers from their columns, the sheet from its map),
then the three per-pixel values above become one lookup, and an engine's terrain can read it.

**Public API.** Additive: `HighSheetPass.shadow` (r32float, beside `texture`). Changed meaning: `HighSheetPass.texture`'s
alpha and `LayerMarch.texture`'s alpha no longer hold the ground's shadow; `LayerMarch.depth` gains z and w. Kept
declarations updated (`tests/surface/index.d.ts.txt`). `wgsl.highsheet` declares the new binding (group 1, binding 1);
the site's lab composite, which includes it, does not use it and is unaffected.

**Numbers** (rig, linear, ground luminance over the same pixel with no clouds; Sun share 0.84, from the rig's light):

| point | deck alone | puff alone | deck + puff | expected s Tp Td + (1 - s) ks |
|---|---|---|---|---|
| in a puff's shadow, before | 0.211 | 0.315 | 0.083 | |
| in a puff's shadow, after | 0.193 | 0.315 | 0.149 | 0.158 |
| no puff shadow, before | 0.198 | 0.990 | 0.198 | |
| no puff shadow, after | 0.187 | 0.990 | 0.178 | 0.183 |

ks (the deck's sky light, 0.94) from the puff-alone ratio away from shadows; Tp = 0.195, Td = 0.037 from the single
cases. The rest to the expected value is the air in front, counted as ground in these ratios. The layered model, low
layer and a thick high sheet (coverage 1, optical depth 1.5): in the low layer's shadow, low 0.261, sheet 0.960, both
0.256 after (expected 0.256), 0.251 before.

**What moved for one layer alone.** The puff alone, bit for bit. The deck alone: 0.211 to 0.193 (9 % darker), as its
old 90 km fade was applied to the near ground too (exp(-3/90)); now the air in front carries the fade. The high sheet
alone: its shadow takes the real Sun share (0.84 at 35°) instead of 0.7, so 0.968 to 0.960. The layered low layer: 0.259
to 0.261, as its shaded air (murk) is no longer dimmed by the ground's shadow.

**Pictures** (before left, after right; whole frames and 1:1 crops of the ground):
`S/A-front-voxel-before-after.png`, `S/A-front-voxel-crop-1to1.png` (the fault), `S/A-owner-voxel-before-after.png`,
`S/A-ownerdown-voxel-before-after.png` (the owner's direction, 779 m), `S/B-scattered-voxel-before-after.png`,
`S/B-scattered-voxel-crop-1to1.png` (puffs under a high sheet, no deck: unchanged), `S/C-front-layered-before-after.png`,
`S/C-owner-layered-before-after.png`, `S/C-owner-layered-crop-1to1.png`, `S/D-scattered-layered-before-after.png`,
`S/D-scattered-layered-crop-1to1.png`. No double shadows left, no seam between the passes; a single shadow as dark as
before within the numbers above.

**Cost**, 2560 x 1440, medium, before and after dists interleaved in one process, 8 rounds of 10 frames, medians:
voxel "front ahead" under the deck 3.714 to 3.747 ms (+0.9 %); voxel "scattered" under the sheet 1.162 to 1.200 ms
(+3.3 %); layered "scattered" 1.267 to 1.314 ms (+3.7 %). Noise by the rule. Memory: 4 bytes a pixel more for the
sheet's shadow (14.7 MB at 1440p).

**Checks.** `pnpm --filter @himmelszelt/gewoelk test:gpu`: 70 passed, 3 failed, 2 skipped. The failures:
`deepover.spec.ts` and `tile.spec.ts:84` fail the same way in `S/before` (from the committed gw-132 or gw-133, not this
work); `reference.spec.ts` stops at the first moved picture. Every reference against this tree (`S/refs-after/summary.txt`;
the before copy draws all 32 bit for bit): all voxel pictures at most 1 step, no pixel more than a step off (the
frontAhead one by both changes, the rest by rounding); the two linear ones bit for bit; the layered ones move in the
ground only, at most 5 to 57 steps, 750 to 5,900 pixels of 810,000, nearly all in the first four rows below the horizon,
where the shadow is no longer blurred with the half-size march's deck (`S/ref-noon-overcast-layered-horizon-zoom4.png`,
crisper, not a seam), the rest the high sheet's share and the murk. noon-cirrus-layered 1 step. `pnpm -r --no-bail
typecheck`: clean. `npx biome check packages/gewoelk`: clean. References not remade.

## gw-135: puffs near black under the front, blue patches at the horizon

**Reproduced** in the rig with the owner's numbers (779 m, Sun azimuth 220°, 58° up, looking 200°, softness 0.3, size
0.95, offset 0.2, base 1, height 2; the rig's wind, the front's edge placed 10, 60 and 120 km behind):
`S/gw135-fk-10-before-after.png` (dark puffs under the deck's edge), `S/gw135-fk-120-before-after.png` (under the deck
to the horizon).

**Cause 1, the dark puffs: found and fixed.** The cloudscape takes the deep layer's transmittance towards the Sun
(`gwDeepPassed`, the two-stream `1 / (1 + 3/4 (1 - g) tau)`, scattered and unscattered light together) and multiplies the
Sun's beam by it, with the beam's phase function and the voxels' self-shadowing (`clouds.comp.wgsl`, `direct`). Under a
front tau is in the hundreds: the beam is gone and all that passes is diffuse light from the deck's base, yet it was
lit as a beam from the Sun's direction, so the side of a puff turned away from the Sun, which the camera sees, stayed
dark. Meanwhile the sky's light was taken away by the same transmittance (`GW_DEEP_SKY` 0.9). By the rig's light at 58°:
Sun 87,600 lux on the ground, sky 12,000; through the deck about 4 %, so about 3,500 lux comes down diffuse, while the
puff's even light from above was about 1,700 lux (the sky's rest) plus a little from the ground. The deck's base is
drawn by the layers' own march, lit by that diffuse light, hence lighter than the puffs under it.

Fix (small, the same quantity, one transmittance towards the Sun, split): `gwDeepPassed` returns (all it lets through,
the beam alone, exp(-tau)); the beam lights the puff as the Sun does, the rest, Sun x sin(elevation) x (all - beam),
joins the sky's light from above. Without a deep layer both are 1 and nothing changes, bit for bit (only
noon-frontAhead-voxel moves, at most 1 step). Luminance, owner's view, front 10 km behind (cd/m²): the puff under the
deck 1,593 to 2,456, the one at its edge 3,616 to 4,243, the deck's base 4,411 (`S/gw135-puffs-crop-1to1.png`). They
are now a darker gray than the deck above, not black.

**Cause 2, the blue patches: found, not fixed.** Far puffs fade into the air's light, `gwAirLight(o, v, background)`, the
background being dunstkreis' clear sky. The front is composed later and only behind them, so under an overcast the far
puffs fade towards a clear sky's blue while the deck around them is gray. Rig, front 120 km behind: the horizon rows'
b/r reaches 1.6 against the deck's 0.99 (`S/gw135-horizon-crop-1to1.png`). With dunstkreis' aerial perspective volume
(the figure) the air's own light is a clear sky's in-scatter as well: only the cloudscape's own deck dims it
(`gwAirUnderDeck`, by `gwDeck[0]`), not a deep layer. The stripes are the half-size march at the horizon. Proposed fix:
in `gwCloudscape` take the deep layer's shade into the air's light the way `gwAirUnderDeck` takes the cloudscape's (the
`passed` at the sample, or the layers pass' gray shaded air, `murk`), and into `sky` as the fade's target under a front.
A look question; not done.

## Left

- gw-054 (b): the top-down optical depth map, as above, which would also give an engine's terrain the clouds' shadow.
- gw-135's blue fade under a front (proposal above).
- The pre-existing failures of `deepover.spec.ts` and `tile.spec.ts:84` (not from this work).
- References: the layered ones and noon-frontAhead-voxel to be remade once the owner accepts the look.
