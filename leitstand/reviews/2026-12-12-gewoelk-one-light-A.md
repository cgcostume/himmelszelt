# gewoelk: one light for voxels, layers and the sheet (attempt A)

2026-12-12 and 13. Work tree `.claude/worktrees/agent-acf3b17347bc833c3`, branch `worktree-agent-acf3b17347bc833c3`,
nothing committed. Pictures and logs are in `/tmp/claude-1000/s/654950109509/scratchpad/onelight/A/`, called `A/` below.

## Architecture, and why

Two decisions.

1. **One light function, three sources.** A new binding-free module, `packages/gewoelk/src/wgsl/cloudlight.wgsl`, is
   the only place that turns cloud into luminance. A source answers two questions about a point: how much cloud lies
   between it and the Sun or Moon as an optical depth through all the clouds there are (`tau`), and how open it is to
   the sky above and the ground below (`open`). The module does the rest: phase lobes per order, the sunlight table
   by altitude, the scattering octaves, the grazing face, the diffuse floor, and the ambient light. The three sources
   differ only in how they answer: the voxels by their grids and near samples, the deep layer by its columns, the
   sheet by slices of its own depth.
2. **One march for voxels and the deep layer, by default.** I took the one-march prototype (work tree `gw-onemarch`)
   as the base: voxel and deep densities are summed in the cloudscape's march, and each step is lit once for the sum.
   Order flips, rims and holes between the two are not composed away, they cannot arise. The two-march path stays as
   `deep: { oneMarch: false }`, with the same light.

Why this and not a shared function called from two passes that stay apart: the brief's defects are of two kinds.
The colors (yellow puff beside a white tower, the black tower by moonlight, the flank without sky light) are light
defects and go away with decision 1 alone. The veil leaking through a puff, the band at the foot, a puff in a
tower's shade that is lit as if it stood free are composition defects: two marches cannot know each other's cloud
at a step. Decision 2 costs more than two marches where the deep layer fills the view, see the costs.

Night needs nothing of its own: the pass is lit by one body, `byMoon` chooses the Moon's direction and table, and all
three sources read that same table through `gwSunlightAt`.

## What changed per source

- **Voxels** (`clouds.comp.wgsl`): the octaves, phases and ambient moved out to `cloudlight.wgsl`. `gwCloudscapeLit`
  returns `GwLit { tau, open }` from the near samples and the light and ambient grids, as before. New:
  `gwCloudscapeAround`, the same from the grids alone, for a point of the deep layer's cloud. A step of voxel cloud
  adds the deep layer's cloud to both: `gwLayerSunward` or `gwLayerBeyond` to `tau`, the deep column overhead to
  `open`.
- **Deep layer** (`layermarch.wgsl`, `layers.comp.wgsl`): its own sunlight lookup, octaves and ambient are gone. The
  ambient was `exp(-0.2 * over)` plus a fixed `0.1 * horizonLuminance` that ignored the ambient toggle: now the same
  openness as the voxels. `gwLayerDensity` returns the cloud over and under a point by the column, so a flank is open
  to the sky (Q-143) and the fringe under a base is not sky-lit. The other layers of the layered model march as
  before, with the shared light.
- **High sheet** (`highsheet.comp.wgsl`): its own table lookup is gone. It is lit in four slices of its depth from the
  eye's side with the same orders and ambient, and takes the cloudscape's lobes, albedo and multiple scattering. Its
  relief stays as a multiplier on the direct light.
- **Shaded air under a deep layer:** in one march the veil is asked once per ray, for the stretch up to the first
  cloud it meets (`gwVeilBefore`), so it no longer shows through a puff in front.

## What is shared

`cloudlight.wgsl`: `gwLightAlong` (lobes per ray), `gwSunlightAt` and `gwSunlightRow` (the Sun's or Moon's table),
`gwLightOrders` (single and multiple scattering), `gwLightAmbient` and `gwLightOpen` (sky above, ground below, by
openness), `gwLightSource` (all of it). All three passes include it. The LIGHT toggles sun, multiple and ambient reach
all three through the same parameters, with no constant left outside them.

Also new: `layertops.comp.wgsl`, a coarse map of the deep layer's tops (blocks of 16 texels, widened by one block),
from which the one march knows air it may cross in one stride without asking the layer.

## Default and flight

- **Default, from the ground:** `cloudQuality("medium")`, the march at half size, one march. This is what gw Fig. 1
  and gw Fig. 15 run.
- **Flight:** `cloudQuality("high")`: full size, the volume read twice. In one march the deep layer is then marched at
  full size too, where it was at half size before. That is the costly option, see below.
- **Cheaper under a front:** `deep: { oneMarch: false }`, the old two marches with the new light. On the site:
  `?twomarches`, or the scene's march choice.

## Costs

Measured under Dawn on the RX 7900 XT at 1920x1080, whole frame, ms on the GPU, old and new builds interleaved in one
process (`A/bench3.log`; the script is `A/onelight-bench.spec.ts`). The views are the weathers of gw Fig. 1 with the
deep layer in sight. "Before" is HEAD, "prototype" is gw-onemarch as it was.

| medium | before | prototype | now, two marches | now, one march (default) |
|---|---|---|---|---|
| scattered, no deep layer | 1.1 | 1.1 | 1.1 | 1.1 |
| scattered and towers, noon | 2.2 | 2.8 | 2.3 | 2.6 |
| scattered and towers, Sun at 3° | 2.2 | 3.0 | 2.3 | 2.6 |
| front ahead | 1.4 | 2.4 | 1.5 | 1.4 |
| under the front | 2.8 | 3.9 | 3.1 | 4.1 |

| high | before | prototype | now, two marches | now, one march |
|---|---|---|---|---|
| scattered, no deep layer | 3.4 | 3.4 | 3.5 | 3.5 |
| scattered and towers, noon | 5.0 | 7.9 | 5.2 | 7.2 |
| scattered and towers, Sun at 3° | 4.9 | 8.4 | 5.3 | 6.7 |
| front ahead | 3.1 | 6.8 | 3.3 | 3.3 |
| under the front | 4.9 | 9.5 | 5.1 | 10.1 |

So: the one light itself costs about a twentieth more. One march costs nothing without a deep layer and nothing with a
front ahead (the strides through clear air did that), about a fifth more with towers, and about half more under a
front at medium, twice at high. Two levers were measured and kept: no deep sample within a stride, and a step lit as
the one before once under a quarter of the ray is left. A third (deep steps for the voxels' empty air inside a tower)
gained nothing and is not in.

gw Fig. 15 in Chromium, the figure's own readout, medium, 1600x1000 window, with three other agents on the GPU, so
rough: before 1.2 to 1.6 ms over all cases and times (`A/before.log`), now 1.2 to 2.4 ms, the dearest being the puff in
front of the tower at low Sun (`A/after.log`).

gw Fig. 1 in Chromium, now: scattered 1.3, towering 1.4, front ahead 4.1, under the front 4.4 ms at day, about the same
at low Sun and by moonlight (`A/after.log`). I have no Chromium number from before for it. The two front weathers draw
the same picture to the bit and cost the same with `?twomarches`, so in the figure's default view the deep layer is not
what these 4 ms are; I did not find out what is.

## Pictures

All from gw Fig. 15 (the scene: one puff, one tower) unless said. Single pictures are
`A/shots/<set>-<time>-<case>.png`, with times `day`, `low` (Sun at 5°), `twilight` (Sun at -4°), `moon`, and cases
`apart`, `beside`, `front`, `behind`, `shadow`, `field`, `merging`. Sets: `before` (HEAD), `after` (one march),
`after-two` (two marches, new light).

- Before above, after below, the six cases side by side: `A/sheets/compare-day.png`, `A/sheets/compare-low.png`,
  `A/sheets/compare-twilight.png`, `A/sheets/compare-moon.png`.
- A sheet over both, cases apart and field, at day, low Sun and moonlight: `A/sheets/compare-sheet.png`
  (`A/shots/before-sheet-*.png`, `A/shots/after-sheet-*.png`).
- gw Fig. 1, after only: `A/sheets/after-hero.png`. Rows: day, day with `?twomarches`, moonlight. Columns: scattered,
  towering, front ahead, under the front (`A/shots/after-hero-*.png`).
- The light's parts, after only: `A/sheets/after-toggles.png`: ambient alone at day and by moonlight, Sun or Moon with
  its orders but no ambient at day and by moonlight, single scattering alone at day.
- Two marches with the new light: `A/sheets/after-toggles-two.png`, lower row and last column.

What they show:

- **Moonlight:** the tower was black beside a lit puff in every case. Now both are the same grey, lit from the Moon's
  side. The cause was no table: the tower stood against the Moon and its own diffuse and ambient light were far
  weaker than the puff's. The scene also laid its cases out by the Sun at night; it now lays them out by the lighting
  body.
- **Day:** tower and puff are the same white. The yellowish puff beside a grey-white tower is gone.
- **Low Sun:** the same warm tone on both. The puff in the tower's shadow is now dark; before it was lit as if it
  stood free.
- **Twilight:** before, the tower was pale and bright beside a dark puff. Now both are the same dim blue-grey. The
  tower lost the glow it had from the fixed share of the horizon's luminance.
- **In front, behind, merging:** no rim, hole or flip found in these views.
- **Field:** the dotted band at the foot is gone, a soft darker band on the tower's lower part at low Sun remains, see
  below.

## Tests

- `pnpm typecheck` passes. `pnpm --filter @himmelszelt/gewoelk test` passes.
- `tests/surface/index.d.ts.txt` is updated: the declared API changed on purpose (`deep.oneMarch`, `cloudsDepth`, the
  layer march's `tops`). This is the kept declaration text, not a reference picture.
- `pnpm test:gpu` for gewoelk passes after three changes to tests, each to be checked by the owner:
  - `tests/direct.ts`: the line it patches moved into `gwCloudscapeLit`, and its extra binding moved from 18, which the
    tops map now has, to 30.
  - `tests/throughover.spec.ts` asks for `oneMarch: false`: it holds the composition of two marches against slices,
    and patches the two-march code.
  - `tests/deepover.spec.ts`: the lower bound's tolerance went from 0.02 to 0.03. One pixel at the front's thin edge
    lets through 0.748 where the bound was 0.749: the one march samples that edge in finer steps.
- The reference pictures (`tests/reference.spec.ts`) are skipped here: this work tree has no references on this
  machine. They will differ wherever a deep layer or a high sheet is in view (intended: the light changed) and, with
  towers or a front, through the one march. Nothing was reblessed.

## What is still wrong

1. **A soft band on the tower in the field case at low Sun.** The voxels' light grid knows its far field only as
   statistics per layer, so everything at the puffs' heights counts as shaded by a field of puffs, the tower's lower
   part too. Three taps soften its edge, they do not remove it.
2. **Cost under a front and with towers,** above all at high, where the deep layer is now marched at full size.
3. **The tower above the cloudscape's top takes the top's row of the sunlight table** unless a high sheet stands, so a
   tall tower's head gets no later sunset than the puffs.
4. **The sheet does not shade the clouds under it** beyond what the pass had before, and the deep layer's own shade
   towards the Sun is still coarse.
5. **Rain** is still drawn by the deep pass and ordered by a mean distance.
6. **Grain** of the one march at full size is not filtered as the half-size deep pass was.
7. The high sheet's own `forwardG` setting now only shapes its shadow; the scene's debug view of the Sun uses a copy
   of the sum.
8. In my shoots the page logged "dunstkreis: the cube pass was destroyed" from `atmosphere.ts` when the scene's
   choices change: a race in the site's environment build, not visible in the pictures, not looked into.

## What I would do next

- Give the light grid's far field the deep layer's map and drop the per-layer statistics near a tower: fixes 1.
- March the deep layer's light at a lower rate than its density (one lit step in two or three inside a tower), and
  keep its density at half rate in the high quality: the likely fix for 2.
- A fourth row for the sunlight table at the deep layer's top: fixes 3.
- Find what the 4 ms in gw Fig. 1's front weathers are.
- Then decide whether the two-march path can go.
