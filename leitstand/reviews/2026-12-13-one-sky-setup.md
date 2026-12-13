# One sky setup for every figure with air and clouds (2026-12-13)

Built in the `onesky` worktree, uncommitted. Checks: `pnpm typecheck` (site 0 errors), `pnpm test` (all pass), Biome clean on
the changed files; `pnpm test:gpu` for gewoelk, 73 passed, the new layered-sunlight test among them, no reference changes. Pictures are in
`/tmp/claude-1000/s/654950109509/scratchpad/onesky/`.

## The audit

Paths: **F1** `gewoelk/clouds.ts` (gw Fig. 1, the lab, the test scene), **HV** and **HL** `hero/hero.ts` with the voxel and
the layered model, **W** `gewoelk/lab/weather.ts` (the designers on the layered model, gw Fig. 14), **V**
`gewoelk/lab/voxel.ts` (the voxel designer). All draw the sky, stars and Moon by `sternenheer/renderer.ts` and put their
clouds in through its `over` hook. Newest per row: **N**. Line numbers are main's.

| Input | F1 | HV | HL | W | V |
|---|---|---|---|---|---|
| Sun's light at the eye | `readLights()` from dunstkreis' sky pass **N** | stand-in 128 klx times `seen.through` | same | stand-in `sunlightAt(0)` | same |
| Sunlight aloft | GPU table from dunstkreis' transmittance (`atmosphere`) **N** | none (`sunCleared`) | stand-in `sunlightAt` | stand-in | none |
| Sky and ground irradiance | SH of the page's environment **N** | `lit(OVERHEAD, L)`, the Sun's sky only, far too little under the Moon | same | same | same |
| Horizon luminance | SH zonal terms **N** | fixed pale blue (the dusk stripes) | same | same | same |
| Aerial perspective | dunstkreis' volume, reach to the farthest cloud **N** | `horizonFadeKm` 60 | `fadeKm` 90 | lab fade | patch fade |
| Exposure | meter + 1 stop, minus `nightStops` **N** | meter minus a cloud-stops guess | same | + patch exposure | patch exposure |
| White balance | `skyWhite` **N** | none (night vision) | none | none | none |
| Corona | off by the Moon, on again by day **N** | off at night, never back on (gw-126) | same | n/a | off |
| Sky passes a frame | two (gw-125) | one | one | one | one |

Only F1 got these, all site code: 3e43be6, 8cde1de, b5eb000, fa80e0e, 7d32fb7, ff836d4, 756774a. The library fixes (gw-144
1c15d1a, 9bc5ee2, 0e962d7) reached every path. The full table with every line is
`/tmp/claude-1000/s/654950109509/scratchpad/onesky/audit.md`.

## The module

- **`packages/gewoelk/src/sunlight.ts`** (gw-050): the GPU sunlight table from dunstkreis' tables, shared by both models.
  `createLayeredCloudPass` now takes `atmosphere` as `createCloudPass` does; a GPU test covers it, the surface file is
  regenerated.
- **`site/src/components/gewoelk/cloudsky.ts`**: `cloudSky(device, requestRender)` gives every cloud path the same inputs:
  `frame()` (exposure, white balance, the aerial volume's reach), `light()` (the Sun's or the Moon's light from the sky pass,
  the ambient from one small environment cube and its SH, the corona, the Moon's light aloft), `background()` (the frame
  back in cd/m²) and `aerialPerspective()`. Plus `cloudAtmosphere(luts)`, `lutsId`, `sunlightTable`.
- **`site/src/components/exposure.ts`**: the one exposure policy, see Q-148.
- **`sternenheer/renderer.ts`** takes `aerialReachKm`, so the clouds read the renderer's own sky pass (gw-125: one sky
  pass a frame, not two), and hands `over` the pass and its lights.

## What changed per figure

- **gw Fig. 1, 11, the scene**: the same look; its own sky pass, environment listener and exposure code went into the module.
  Front weathers now draw with the layered model (Q-149).
- **The hero**: everything gw Fig. 1 had: light from the sky pass, the GPU sunlight table, SH ambient, the aerial volume, the
  white balance (night vision still overrides it, on purpose), the corona restored by day (gw-126). The cloud-stops guess is
  gone. A front weather uses the layered model whatever the model switch says; the voxel pass has no deep layer (Q-149).
  At sunset it now matches gw Fig. 1: EV100 10.1 against 10.0, where main had 12.4 against 10.4.
- **Weather designers, gw Fig. 14**: the same light as gw Fig. 1 in place of the stand-ins; the patch keeps its fade, its
  clearing and its darker stage ground, but not its own exposure (Q-148).
- **Voxel designer**: the same, its background the stage-darkened frame.
- **dunstkreis Fig. sky**: metered by the shared policy (below); its "ramp" button moved to the rail.
- **sternenheer's stars**: compensation and white balance from `exposure.ts`.

Pictures of the unification (before Q-148): `compare/<moment>-compare.png` for noon, low, sunset, twilight and night, from
`before/` and `after/`.

## Q-148: exposure

Three pieces, in `site/src/components/exposure.ts` and the renderer:

1. **The meter reads the frame as drawn.** helldunkel's `createMeterPass` on the renderer's final HDR frame (sky, stars,
   Moon, clouds, ground), thinned to 256 texels across, under a centre weight that matches dunstkreis' (a Gaussian half the
   way to a corner wide), averaged by `meteredLuminance`'s 10-stop floor. Read back after each frame; the first frame uses
   the sky pass' view meter. dunstkreis Fig. sky draws the sky alone, so there the sky pass' own view meter is the frame
   meter.
2. **One low-light adaptation**: `eyeEV100(L)` = `ev100FromLuminance` minus helldunkel's `lowLightCompensation`, then
   `followingEye()` (0.5 s to brighter, 1 s to darker), the same in every figure.
3. **One compensation**: the rail's exposure setting. The gewoelk chapter now shows it too.

Removed: `NIGHT_EV100`, `NIGHT_STOPS`/`nightStops`, `CLOUD_COMPENSATION` (Q-93's extra stop), `CLOUD_STOPS` and the hero's
cloud guess, the designers' patch exposure (`brightest`, `PATCH_WHITE`), the renderer's `stops` gain (`over` now returns a
texture), and dunstkreis Fig. sky's use of the library's `autoExposure` (its [4, 20] clamp had no low light).

**One piece is physical and stays, as a luminance.** `NIGHT_EV100` encoded the night sky's own light: airglow and
zodiacal light, some 2e-4 cd/m², which no package draws. Without it a moonless frame meters close to nothing, and the eye
would open up to noise. It is now `NIGHT_GLOW`, added to the metered luminance before the low light, not a clamp on the
EV. Moonless nights land at EV100 -6.7 where main had -6.5. It goes away once dunstkreis draws airglow (worth a task).

**The ramp** stays as an option, off by default: a rail setting `exposureRamp` ("Ramp", on or off, in Display), read in
`exposure.ts` only. Its stops go onto the compensation and its tint over `skyWhite`. It replaces dunstkreis Fig. sky's own
button; dunstkreis' text says so.

**The night without Q-93's stop**: gw Fig. 1 on a moonless night goes from -7.5 to -6.7, the Milky Way a little dimmer, now as
bright as in every other figure. Under the full Moon the cloud figures meet around -0.5 (main: -0.9 to 0.1), the clouds
readable without the extra stop because the meter now sees the moonlit clouds themselves. The designers go from about -4
to about -1: without their exposure for the cloud a moonlit patch is as dim as the eye finds it, gray rather than white.

**Dusk without the ramp is brighter than before.** `lowLightCompensation` is zero above about 1.25 cd/m², so civil twilight
is metered like day: twilight at EV100 3 to 7 against main's 5.6 to 9.6. The hero's main value was dark mostly because of
the cloud guess. The ramp row shows the photographer's darker dusk.

**dunstkreis Fig. sky** now meters the view with the Sun's veil, as the renderer always did: with the Sun in view about
one to two stops darker than main's whole-sky reading (low sun 16.5 against 14.3). At night it goes from the clamp's 4.0 to
-6.7, the eye's, though the figure draws no stars, so it stays near black.

EV100 used, main / after (ramp off). Overcast is the old cloud guess' case; "-" is a shot taken before the figure drew.

| Case | gw Fig. 1 | hero | voxel designer | front designer | gw Fig. 14 | dk Fig. sky | stars |
|---|---|---|---|---|---|---|---|
| noon | 15.0 / 15.8 | 16.0 / 15.8 | 14.4 / 14.6 | 14.3 / 15.4 | 15.7 / 15.1 | 15.3 / 16.1 | 16.1 / 15.2 |
| low sun | 15.5 / 14.9 | 16.5 / 13.3 | 14.0 / 13.3 | 14.3 / 14.3 | 15.1 / 14.4 | 14.3 / 16.5 | - / 14.0 |
| sunset | 10.4 / 10.0 | 12.4 / 10.1 | 10.9 / 8.6 | 12.9 / 11.0 | 12.0 / 9.5 | 10.7 / 11.4 | - / - |
| twilight | 5.9 / 4.8 | 8.7 / 4.7 | 7.5 / 3.2 | 9.6 / 6.9 | 8.4 / 4.3 | 5.6 / 6.9 | - / 4.6 |
| moonlit | -0.9 / -0.5 | 0.1 / -0.4 | -4.2 / -1.4 | -4.1 / -0.9 | 0.1 / -0.8 | 4.0 / -6.7 | -0.3 / - |
| moonless | -7.5 / -6.7 | -6.5 / -6.7 | -6.5 / -6.7 | -6.5 / -6.5 | -6.5 / -6.7 | 4.0 / -6.7 | - / -6.6 |
| noon, overcast | 15.0 / 15.6 | 16.0 / 14.9 | | | | | |
| low sun, overcast | 15.5 / 13.5 | 16.5 / 13.4 | | | | | |

With the ramp on, every figure moves alike: noon unchanged, sunset +0.6, twilight +0.8, moonlit +2.0 and moonless +2.0 stops
(gw Fig. 1: 10.6, 5.6, 1.5, -4.7; the hero: 10.7, 5.5, 1.6, -4.7).

Pictures, in `/tmp/claude-1000/s/654950109509/scratchpad/onesky/`:

- `q148/<case>.png`: one row per figure, main, after, after with the ramp, each labeled with its EV100, for noon, low,
  sunset, twilight, moonlit, moonless, noon-overcast and low-overcast (no ramp row for the overcast cases).
- The single shots in `q148-before/`, `q148-after/`, `q148-ramp/`, each with `ev100.json`.
- The stars figure's shots are flaky (black where it had not drawn yet); its moonless "after" shows the Milky Way.

## Flight errors and the air choice (after the first report)

- **Errors while flying in gw Fig. 1 and the hero** (`mapAsync ... Buffer was destroyed`, then many `the sky pass was
  destroyed`): the renderer makes its sky pass again when the aerial volume's reach steps (from 400 to 800 km at about 145 m
  up), and the old pass' queued `readLights` threw. Two fixes. dunstkreis: a `readLights` still pending when the pass is
  destroyed now never settles (documented in `pass.ts`); a call on a destroyed pass still throws. cloudsky.ts: the reach
  goes up at once but comes down only when the clouds in sight need a quarter of it, so flying up and down across a step
  makes the pass once. Reproduced with both fixes taken out (129 errors in the hero, 2 in gw Fig. 1, from a script that
  swings the height across the step and flies up, around and down); with them, none in either. Main has the same
  rebuild in gw Fig. 1 (its own second sky pass at the same reach steps, reading its lights), so it very likely had the
  same errors there; not run, as main has no server of mine. The library fix covers it once merged. dunstkreis'
  `test:gpu`: 147 passed.
- **gw Fig. 1's "air" choice is gone** (in-scattering or blend): the figure always uses dunstkreis' volume. The library keeps
  its fade for renderers without an aerial volume.

## Open, for Daniel

- The test scene (main's uncommitted scene patch) places a congestus in the deep layer; with Q-149 the voxel pass has no
  deep layer, so gw Fig. 1's scene view no longer shows it. The agent of that scene should know.
- `wholeSkyEV100` (the [4, 20] clamp) still exposes the environment, the glows, the stages, nachtgestirn's renderer and the
  grading figure; left alone, as they do not draw clouds.
- Night glow as light in dunstkreis, so `NIGHT_GLOW` can go.
- Whether dusk without the ramp is too bright for the hero's first impression.
