# gewoelk: the afterglow, clouds lit red from below (gw Fig. 15)

2026-12-13, work tree `.claude/worktrees/gw-afterglow`, branch `gw-afterglow`, on main (942d54a) plus the shaded-air
tree's uncommitted state (`agent-ad2f676c512407292`, its report `2026-12-13-gewoelk-shaded-air.md` copied along).
Nothing committed. Dev server on 4411, left running.

After Q-149 the case has no deep layer: the cloudscape's congestus (heaps and towers) under a mackerel sheet. The
layered model's own fix is listed apart below.

## The case

- gw Fig. 15 gets **afterglow**: `CLOUDSCAPE_TYPES.congestus` without a clearing, `CLOUD_TYPES.high.mackerel`, no deep
  layer, the camera 300 m up towards the Sun's azimuth, 5 degrees up.
- Its moment: picking it moves the page to the evening's Sun at -1 degree, unless the page's moment already has the Sun
  within 6 degrees of the horizon. So a `?date=` near sunset, or the page's time slider afterwards, wins. About 10 lines
  (`sunAt` in `clouds.ts`).

## What was not wrong: the air

The sunlight that reaches the clouds is already deep red. Numbers from dunstkreis' `airTransmittance` (default model,
the same path as the GPU's sunlight table), share of sunlight above the air per channel of linear sRGB:

| where | apparent elevation | R | G | B | R/G |
|---|---|---|---|---|---|
| 2 km | 0 | 0.048 | 0.0091 | 0 | 5.2 |
| 2 km | -0.5 | 0.013 | 0.0014 | 0 | 9.2 |
| 4 km | -1 | 0.032 | 0.0042 | 0 | 7.5 |
| 9 km | -2 | 0.061 | 0.010 | 0 | 6.0 |
| 9 km | -1 | 0.20 | 0.076 | 0.002 | 2.6 |

From the ground the setting Sun comes out at about 2,200 K at 2 degrees, 3,200 K at 5 and 4,200 K at 10 (McCamy's fit,
from the same transmittance). That matches the usual 2,000 to 3,500 K of the low Sun. The aerosol (optical depth 0.05
at 550 nm) is a clean day. Hazier air would dim the light more than it reddens it. Clean air is what gives the most
vivid twilight (Corfidi, "The colors of sunset and twilight", NOAA Storm Prediction Center). So nothing in dunstkreis
changed: no density, aerosol or ozone change, and no preset.

## The causes, and what changed

### 1. A base lit from below was drawn far too dark (voxel cloudscape, `clouds.comp.wgsl`)

The grazing-face term spread the base's thin lit skin over the depth the grid resolves, then weighed it by the sine of
the Sun's height (`level`) alone. The single scattering off a flat, semi-infinite face is `mu0 / (mu0 + mu)` of a face
lit head-on, with `mu0` the Sun's cosine to the face and `mu` the view's (Chandrasekhar, Radiative Transfer, 1960; the
same term as Hapke's). The spread skin seen through the march gives `A / (1 + mu)`. So the weight must be
`A = mu0 (1 + mu) / (mu0 + mu)`, not `mu0`.

- **Error:** a factor of `(mu0 + mu) / (1 + mu)`. A base at 2 km seen 40 km off (`mu` about 0.05) with the Sun 1 degree
  under its horizon (`mu0` 0.017) was **15 times** too dark. Looking straight up, 2 times.
- **Fix:** the weight now applies only where the view comes from the lit side (`dot(v, up) * dot(sun, up) < 0`): a base
  from below once the Sun has set, a top from above in flight. A view from below at a day's low Sun is unchanged.
- The diffused (isotropic) part keeps the old `level` weight. Diffuse reflection does not brighten towards grazing views.

### 2. The high sheet had no light from below (`highsheet.comp.wgsl`)

`mu0 = max(sine, 0.03)` took a Sun under the sheet's horizon as one 1.7 degrees over it, lighting the top. The sheet
seen from below was then drawn as light passing through it. For a mackerel puff 40 km off (`tau` 1.2, view cosine
about 0.25), that is `exp(-4.8)` of the face's light.

- **Fix:** `abs(sine)`. A Sun under the sheet makes it the reflection case for a viewer below (and transmission for one
  above). With the Sun above, the old choice stands, unchanged.
- **Effect:** the far sheet towards the Sun stays lit, orange to red, until it falls into the Earth's shadow. That
  shadow comes from the sunlight table at 9 km and holds to about -3.2 degrees true there.
- Seen in passing, not changed: with the Sun above, the old test (`(dot(v, up) > 0) == below`) is true from both sides.
  So a sheet seen from above in flight is drawn as transmission, not reflection. It needs a look of its own.

### 3. Exposure: the frame was exposed for the dim sky (`site/src/components/gewoelk/clouds.ts`)

The meter reads only the sky, and the figure added a stop for clouds (`CLOUD_COMPENSATION`). At dusk the sunlit clouds
are the brightest thing in view. They were overexposed, and Neutral's shoulder pulled them to cream and salmon. Under
the clip curve the lit tower clipped to yellow (both R and G over 1) at -1 degree (`x-clip-m1-afterglow.png`).

- The hero and the weather lab already darken a frame where the Sun's light on the cloud tops outshines the sky
  (`CLOUDS_OVER_SKY`, `brightest`). The clouds figure (gw Fig. 1, gw Fig. 15) did not. It now does: `cloudStops`, with
  each layer's top lit by dunstkreis' air (the lifted elevation and `airTransmittance`) rather than the stand-in.
- The extra stop fades out from the Sun at 6 degrees to 0. At sunset you expose for the lit clouds, not more.
- Together, about 1 to 1.5 stops darker at the horizon. Above 6 degrees, unchanged.

### Checked, left as is

- **White balance:** `skyWhite` moves towards the Moon's white below 0 degrees. At -2 degrees that is 7 % of the way,
  at -4 degrees 26 %. It costs about 11 % of R/B at -4, a small part of the paleness. Unchanged.
- **Tone curve:** Neutral desaturates what it compresses. With the exposure fix fewer lit clouds reach its shoulder.
  AgX is paler still (`x-agx-*`). The tone mapping review's toe is a separate question.
- **Ambient and multiple scattering:** with the Sun's light off, the lit clouds at -1 degree go blue-gray and dark;
  with the sky's light and the octaves off, they keep their orange. So the sky's light is a small part there, and the
  octaves carry the Sun's color. The probes were not kept.
- **The case's own pitfall:** an earlier version jumped to sunset whenever the Sun was more than 4 degrees off the
  horizon, so its "-4 degree" pictures were really at -1. The threshold is now 6.

### The layered model alone (separate from the above, `layers.comp.wgsl`)

The layered march had no face term at all. A base lit from below was dark, unless a step happened to land in its skin.
It now gets the same term as the voxel march, only for a Sun under the local horizon and a view from below. The depth
over the base comes from three density reads straight down (20, 80 and 200 m), taken only then. With the Sun above,
nothing changes. One picture: `after-m1-hero-frontAhead.png` against `base-m1-hero-frontAhead.png`.

## Pictures

All in `/tmp/claude-1000/s/654950109509/scratchpad/afterglow/shots/`. `base-*` is the shaded-air state with the new
case (dev server on 4413, a second work tree `gw-afterglow-base`, now stopped). `after-*` is this tree. Moments at
Potsdam, 2026-12-12: Sun +2 (`p2`, 14:29:19Z), 0 (14:46:59Z), -1 (`m1`, 14:55:19Z), -2 (`m2`, 15:03:39Z), -4 (`m4`,
15:19:39Z).

- `{base,after}-{p2,0,m1,m2,m4}-afterglow.png`: the case.
- `{base,after}-{p2,0,m1,m2,m4}-hero-towering.png`: gw Fig. 1, towering, at its default view (north-east, away from the
  Sun).
- `{base,after}-noon-{field,shadow,hero-towering}.png` (11:00Z, Sun 14 degrees) and
  `{base,after}-summer-{field,hero-towering}.png` (2026-06-21 11:00Z): by day.
- `../ba-m1m2.png`: base left, after right, at -1 and -2 degrees.
- Earlier, with the deep layer's towers (before Q-149): `before-*`, `a1-*`, `x-*` (compensation 0, AgX, clip).

What they show:

- **At -1 and -2:** the bases along the horizon towards the Sun turn from a thin orange line to a band of orange-red.
  The big near cloud's base gets a red rim. The mackerel sheet goes from peach to orange-red. The whole frame is about
  a stop darker, so the lit clouds are the brightest thing in view.
- **At -4:** the near clouds are dark silhouettes. Only the far sheet still shows pink, as the Earth's shadow has it.
- **By day:** unchanged. Against base, at noon on 2026-12-12 (Sun 14 degrees) and 2026-06-21, gw Fig. 1 matches to
  the bit. gw Fig. 15's field and shadow cases differ by a mean of 0.02 codes, at most 13 in a few pixels: the noise of
  two runs.
- **gw Fig. 1, frontAhead, at -1 degree** (`{base,after}-m1-hero-frontAhead.png`, view away from the Sun): about 2.5
  stops darker. The front's shield is lit orange and covers 0.8 of the sky, so `cloudStops` takes most. The shield is no
  longer salmon, but the rest of the frame is dark. This is the hero's and the weather lab's own rule. Whether the
  clouds figure should have it in full is for Daniel to judge (see what is still off).

## What is still off

- **Few mid-level clouds:** the bases that glow longest and reddest in photographs are altocumulus at 3 to 6 km. Low
  bases at 1 to 2 km fall into the Earth's shadow within a degree or two, and the case's near clouds are such. With
  only the cloudscape and the sheet, nothing sits at 4 to 8 km over a wide area. A higher, thinner cloudscape (base 3 to
  4 km) would be the next test, or the layered model's middle layer once Q-149's split is settled.
- **The base glow is a rim, not a sheet:** the cloudscape's bases are lumpy and the face term assumes a flat face. Lumps
  shade one another at grazing light, which the light grid only roughly sees.
- **Pink comes from the sky's blue:** the sheet reads salmon-pink rather than crimson where its own blue sky light mixes
  in. Real afterglows show that too (Lee and Hernandez-Andres 2003, "Measuring and modeling twilight's purple light",
  Applied Optics 42). Whether ours has the right amount is untested against a measured spectrum.
- **The exposure heuristic reads the clouds overhead,** not where the lit ones are. At -4 degrees the far lit sheet
  does not count. A meter that sees the frame (the tone mapping review's item 2) would be the real fix.
- **The white balance** after sunset, see above.
- **`cloudStops` can take a lot** where a lit deck covers the sky (frontAhead at -1 degree, 2.5 stops). The heuristic
  weighs by coverage, not by what is in view. A cap lower than 6 stops for this figure, or the frame meter, would soften
  it.

## Costs

The voxel march gains one `select` and a division per in-cloud sample: no measurable change expected, not timed. The
layered march reads 3 densities more per in-cloud step, only with the Sun under the local horizon and the view upwards.
The high sheet: no extra reads.

## Tests

- `pnpm typecheck` (gewoelk, site `tsc`) and `pnpm test` in gewoelk: pass (34 passed, 73 skipped without the GPU).
- `pnpm test:gpu` in gewoelk: 72 passed, 2 failed, 2 skipped. Both failures come from the base and are not reblessed:
  - `reference.spec.ts` noon-fair-layered: 27,479 pixels up to 12 steps apart. The base tree (shaded air plus the case,
    without these fixes) fails it identically. The references come from main's tree, and the shaded-air tree had
    none, so its run skipped them.
  - `throughover.spec.ts`: 3.4 % of pixels against 3 %, the failure the shaded-air report names.
- **Intended look changes:** dusk frames of the clouds figure, darker by about 1 to 2.5 stops. Bases and a high sheet
  lit from below, brighter. Day frames: none.

## Files

- `packages/gewoelk/src/wgsl/clouds.comp.wgsl`: the face's view weight (voxel).
- `packages/gewoelk/src/wgsl/highsheet.comp.wgsl`: the sheet lit from below.
- `packages/gewoelk/src/wgsl/layers.comp.wgsl`: the base's face term (layered model alone).
- `site/src/components/gewoelk/clouds.ts`: `cloudStops`, the fading compensation, the case's moment.
- `site/src/components/gewoelk/lab/scene.ts`, `Clouds.astro`: the afterglow case.
- `site/src/components/gewoelk/lab/weather.ts`: `CLOUDS_OVER_SKY` exported.
