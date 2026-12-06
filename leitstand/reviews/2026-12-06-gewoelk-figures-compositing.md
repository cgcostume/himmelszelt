# gewoelk's figures: how each composes sky, clouds, Moon and stars (gw-figs)

Audit of 2026-12-06, read-only. The question: does every cloud figure use the newest compositing, as gw Fig. 1 does?
Screenshots under `/tmp/claude-1000/s/835310421528/scratchpad/gw-figs/` (scratch, may be cleared): every cloud figure
at 2026-06-21 15:30 UTC and 19:36 UTC, Potsdam, 1 m up, plus the hero and gw Fig. 1 at 19:50 UTC (Sun 2.6° down).
Real WebGPU (amd rdna-3), headless Chromium under the lock. No console errors or page errors on `/gewoelk/` or `/moep/`.

## 1. First: the hero's horizon stripes at dusk

**Seen.** `/moep/` at 19:50 UTC, looking S to SW: a row of blocky, blue-grey stripes right above the ground line, under
clouds that stay dark gray over the orange band (`dusk-moep.png`, zoomed `dusk-moep-horizon-zoom.png`). Also at 19:36
(`sunset-moep-sky.png`). gw Fig. 1 at the same moment: its far clouds sink into the warm horizon band, their undersides
lit pink (`dusk-gewoelk-clouds-turned.png`, `dusk-gewoelk-horizon-zoom.png`). The blockiness (the march at a share of
the frame, up-rezzed) is in both; the blue-grey color only in the hero.

**Cause.** Without an aerial perspective volume, gewoelk's voxel march fades a far cloud into `gwAirLight`
(`packages/gewoelk/src/wgsl/ray.wgsl:78-94`), which turns into `horizonLuminance` within 3° of the dipped horizon. The
hero gives the voxel pass no `aerialPerspective` (`hero.ts:499`, `encode` with `background` only) and a
`horizonLuminance` of `lit(PALE, luminance)` (`hero.ts:411`), a fixed pale blue (`PALE = [0.42, 0.58, 0.85]`,
`lab/weather.ts:43`) at the sky's metered luminance. At dusk the real horizon is orange, so every far cloud near the
ground line turns blue-grey. The layered model in the hero has the same stand-in horizon (`hero.ts:520`).

**What gw Fig. 1 does that the hero does not** (`site/src/components/gewoelk/clouds.ts`):

1. Its own dunstkreis sky pass with `aerialPerspective: { maxDistanceKm: aerialReach(...) }` (`clouds.ts:217-225`,
   reach from `aerialReach`, lines 76-85, from commit 8cde1de "reach the clouds figure's aerial perspective as far as the
   observer's height sees"), bound into the voxel pass' `encode` (`clouds.ts:585-588`). Far clouds then take dunstkreis'
   air, not the fade. The tilt pop of that volume was fixed in dunstkreis (ff836d4, gw-117), which the hero never reached
   because it does not bind the volume.
2. `horizonLuminance`, `skyIrradiance` and `groundIrradiance` from the sky's SH environment (`needEnvironment`,
   `onEnvironment`, `horizonLuminance(sh)`, `clouds.ts:126-129, 732-739`), so the horizon is the real one.
3. The sunlight aloft from dunstkreis' air: the voxel pass is made with `atmosphere` (transmittance and
   `apparentElevation`, `clouds.ts:237-243`), and the Sun's light is `readLights()` (`clouds.ts:531-539`). The hero's
   voxel pass has no `atmosphere` (`hero.ts:246-253`), so its table is the ground's light cleared geometrically
   (`params.ts:410`, `sunCleared`): once the Sun is under the ground's horizon the clouds go dark, while gw Fig. 1's
   undersides still glow. Second visible fault of the same pictures.

**What the hero needs.** Smallest fix, the stripes only: take `horizonLuminance` (and sky and ground irradiance) from
`onEnvironment`'s SH as `clouds.ts` does, some 10 lines in `hero.ts`; works for both models; risk low; changes the look
of far clouds at every hour (less blue at day too, see `day-moep-sky.png`'s pale strip). The whole fix is co-003/co-045:
a sky pass with the aerial volume (or the stars renderer handing out its own, gw-125), `atmosphere` on the voxel pass,
lights read back; some 60 to 80 lines, the clouds' brightness and exposure change everywhere, so it wants the owner's
eye. The layered model gets the volume only after gw-051.

## 2. The figures

Figure numbers as the page renders them. "Renderer" is `site/src/components/sternenheer/renderer.ts`: dunstkreis' sky
pass (`rgba32float`, scene output, no aerial volume), stars, Moon (exposes into `rgba16float`), an `over` hook for the
clouds, then helldunkel's display pass (`site/src/components/display.ts`) with tone curve, white balance and a gain of
`2^-stops`. Exposure: metered from the sky by the renderer, before the clouds.

| Figure | File | Model, pass | Sky behind | Clouds' light | Aerial | Layers | Finish |
|---|---|---|---|---|---|---|---|
| gw Fig. 1 clouds | `gewoelk/clouds.ts` | voxel `createCloudPass`, `high`, `deep` (front) | renderer, unexposed to rgba32float by a site shader (`UNEXPOSE`) | `readLights` sun and moon, sunlight table from dunstkreis' air; SH for sky, ground, horizon; Moon's light aloft by the stand-in `sunlightAt` | dunstkreis' volume ("in-scattering", default) or blend | library: voxel pass composes over `background` | renderer's display; metered + 1 stop (`CLOUD_COMPENSATION`) + `nightStops` |
| gw Fig. 2 design-voxel | `gewoelk/lab/voxel.ts` | voxel, no `atmosphere` | renderer, ground darkened by `voxel.comp.wgsl` (stage) | stand-in `sunlightAt`, `OVERHEAD`, `PALE` | own fade, `horizonFadeKm` 400 x radius | library compose over `background` | renderer's display; exposed for the cloud (`PATCH_WHITE`) |
| gw Fig. 3 to 7 design-low, -towers, -front, -middle, -high | `gewoelk/lab/weather.ts` | layered `createLayeredCloudPass`, `background: false` | renderer, ground darkened in `weather.comp.wgsl` | stand-in `sunlightAt` per altitude, `OVERHEAD`, `PALE` | own fade, `fadeKm` 400 x radius | site: `weatherCompose` (`rgb + a * behind`) | renderer's display; exposed for the cloud |
| gw Fig. 8, 9 raindrop, rain-phase | `rainbow/drop.ts`, `phase.ts` | none: diagram, plot | none | none | none | none | SVG |
| gw Fig. 10 bow-place | `rainbow/bowview.ts` | no cloud pass: `gwRainbowOf` over plain gray stand-ins | constant grays | `SUNLIGHT` times `airTransmittance` | none | own shader | own `hdToneMap` |
| gw Fig. 11 clouds-change (dev) | `gewoelk/clouds.ts` + `change.ts` | as gw Fig. 1, keyframes | as gw Fig. 1 | as gw Fig. 1 | as gw Fig. 1 | as gw Fig. 1 | as gw Fig. 1 |
| gw Fig. 12 formation (dev) | `lab/formation.ts` | site's own march (`formation.comp.wgsl`) | `labSkyFrom`, an analytic stand-in sky | `labSunlight` stand-in, own Sun | own `fadeKm` | own shader | own `labDisplay` tone map |
| gw Fig. 13 cirrus (dev) | `lab/cirrus.ts` | site's own sheet (`cirrus.comp.wgsl`) | `labSkyFrom` stand-in | stand-in | none | own shader | own `labDisplay` |
| gw Fig. 14 weather (dev) | `lab/weather.ts` | layered | renderer | stand-in, as Figs. 3 to 7 | own `fadeKm` | site `weatherCompose` | renderer's display; `cloudStops` guess |
| hero, `/moep/` Fig. 1 | `hero/hero.ts` | voxel (default) or layered, by a choice | renderer, plus aircraft over it | stand-in `sunlightAt`, `OVERHEAD`, `PALE`; Sun at the eye through dunstkreis' `seen.through`; no `atmosphere` | none: `horizonFadeKm` 60 (voxel), `fadeKm` (layered) | voxel: library; layered: site `weatherCompose` | renderer's display; `cloudStops` guess |

The landing page `/` draws no clouds. dunstkreis' Glows figure imports gewoelk's `corona.js` math only, no clouds.
`Quality.astro` is a panel of dials, not a figure. The three `<Planned>` notes render nothing.

### gw Fig. 1 against the frame contract (`leitstand/FRAME.md`)

Not fully on it. R2: no shared camera; the sky pass gets a `camera`, the cloud pass its own `inverseViewProjection`,
`projectionDistance`, `observerHeightM` (co-007 to co-010, gw-019). R3: the meter reads the sky before the clouds; a
fixed +1 stop and `nightStops` stand in for metering the composed scene (gw-060, R3.6). R4: the background goes in as
`rgba32float` unexposed through a site shader, the layer the pass writes is `HDR` exposed by `ev100`; background is an
encode input, as R4.4 wants. R5: two sky passes for one frame, the renderer's and the figure's for lights, SH and
volume (gw-125). Site-side stand-ins left: `aerialReach` (gw-059), SH to irradiance and horizon (gw-057), the lifted
Sun table `lifted` (gw-058), the Moon's light aloft by `sunlightAt` (`clouds.ts:550-558`, D6/gw-056 area), the
`UNEXPOSE` glue. R7: one finish by helldunkel's display pass: yes.

## 3. On purpose or leftover

- **Figs. 8 to 10, 12, 13: on purpose.** Diagrams, or research figures the chapter says "stand alone over a stand-in
  sky, with their own Sun" (gewoelk.mdx, Research figures). gw Fig. 10's comment calls its grays stand-ins on purpose.
- **Designers (Figs. 2 to 7): partly on purpose.** One place alone, the patch's own clearing, a fade of 400 radii so the
  patch is not hidden from far above, a darker ground as a stage, exposure for the cloud: all designed (comments in
  `weather.ts:74-93`). **Leftover: their light.** `weather.ts:38` says it: "still a stand-in for dunstkreis' air".
  Tasks: gw-050 (layered: GPU sunlight table instead of `sunlightAt`), gw-057. The voxel designer (Fig. 2) has no task:
  it could take `atmosphere` and the SH as gw Fig. 1 does, some 20 lines, the patch's colors change at low Sun.
- **Fig. 14: leftover in light and compose.** It is the layered model's whole-sky figure; its caption says "the clouds'
  own light is still a stand-in". Site compose instead of the library's: the layered pass has no `background` path wired
  here; gw-051, gw-050, gw-057.
- **Hero: leftover**, the most visible: tasks co-003, co-045 (and gw-128 for overlaps). Section 1.

## 4. Leftovers ranked by how much they show

1. **Hero: far clouds blue-grey at the horizon at dusk, clouds unlit once the Sun has set.** Visible on the site's
   showpiece page at every sunset. Stripes: SH horizon, 10 lines (no task names the stripes; co-003/co-045 cover the
   whole). Unlit clouds: `atmosphere` on the voxel pass, 8 lines, plus `readLights` or `seen.through` already there;
   changes the look, owner's eye. Aerial volume: a sky pass with `aerialPerspective` or the renderer handing out its own
   (gw-125), some 40 lines; changes every far cloud.
2. **Fig. 14 and the hero's layered model: stand-in light, own fade 90 km, site compose.** gw-050, gw-051, gw-057.
   Library work first (layered pass taking `aerialPerspective` and `atmosphere`), then some 30 lines per figure.
3. **Designers 2 to 7: stand-in light.** At midday the patch looks right; at sunset the stand-in reddens by its own
   curve, not dunstkreis' (`sunset-gewoelk-design-voxel.png` vs `sunset-gewoelk-clouds.png`). gw-050 for 3 to 7; Fig. 2
   none. Low risk once the library takes the table.
4. **gw Fig. 1's own glue**: `UNEXPOSE`, the second sky pass, exposure +1 stop. Not visible as faults; frame contract
   work: gw-125, gw-059, gw-057, gw-058, gw-060, co-007 to co-010.

## 5. Like moments compared

- 15:30 UTC: gw Fig. 1 (EV100 13.8) and the hero (15.6, looking towards the Sun) both blue skies with lit cumulus; the
  hero's horizon shows a pale strip of far clouds under its fade, gw Fig. 1's does not. Designers and Fig. 14 consistent
  with the stand-in, a little grayer.
- 19:36 and 19:50 UTC: gw Fig. 1 and Fig. 14 light undersides orange to pink; the hero's clouds stay dark gray with the
  blue-grey stripes at the ground line. No layers showing through each other in any screenshot.
