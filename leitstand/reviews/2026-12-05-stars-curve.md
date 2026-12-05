# The stars' spread light, linear: sh-106

Q-101, decided 2026-12-05: light stays light. Built in the main tree, nothing committed. Every number is **measured** on
the GPU under the lock (Dawn, Radeon RX 7900 XT) unless it says otherwise. S below is
`/tmp/claude-1000/s/835310421528/scratchpad/sh-106/`, which a reboot clears: the script `views.ts` (views, numbers,
conservation), `sheet.mjs`, `diff.mjs`, the frames in `before/`, `after/`, `dial/`, logs beside them.

## 0. Short answer

- The spread light is linear in both outputs: a frame holds each star's light at any exposure. Tier 1 keeps 99.88 to
  99.97 % of the light its stars hold, over the whole sky and in Orion's belt at 10°, at EV100 -9, -6.5 and -2. Was
  61 %, 81 %, 98 % over the sky and 6 %, 17 %, 60 % in the belt. The 0.1 % left is spread light past the target's
  edges.
- The curve is a param, `spreadKnee`: the exposed luminance in display white the spread light rises towards
  logarithmically. Infinity by default, linear; 0.25 is today's look, within one 8-bit step of the frames before.
- The grid's clamp is gone in practice: each level stores display white times its own scale, so a point of light keeps
  one stored value as the levels halve it, up to 6.7e7 times display white (was 6e4). Sirius on 512 pixels keeps its
  spread light within 2 % in 10° at EV100 -12 and in 2° and 1° at -9 and -12. Without the change 2° at -12 keeps 86 %.
- Cost: none. GPU time within 2 % in every row of the bench, which is noise by the rule.
- All 21 reference pictures remade: 20 moved in the display, by +0.3 to +193 % of the stars' light; the 21st (the
  twilight zenith) moved in its linear planes only.

## 1. What was built

`params.wgsl`: `ShParams.pad0` is `spreadKnee` (0 on the GPU for none); `SH_SPREAD_KNEE` is gone; `SH_SPREAD_STORE`
(1/1024) and `shSpreadStore(level)`, the store's scale, 4 times as large a level coarser. `spread.comp.wgsl`: each pass
reads a level back to display white by its scale and stores by its own. `compose.comp.wgsl`: `shSpreadAt` returns the
grid's light as it is, the curve only where `spreadKnee` is set. `stars.ts`: the param with its doc and default, its
check (`> 0`, else it throws), its slot in the uniform, `inspect`'s levels read back in display white. Tests:
`conservation.spec.ts` holds one star past the knee (8, 64 and 512 times it) within 1 % in all six views;
`spread.spec.ts` checks the linear default, the curve undone at 0.25, and the brightest stars in narrow views (this
one fails on the build without the store's scale); `passes.spec.ts` the uniform's slot. README row, CHANGELOG entries,
surface snapshot (one line added).

### The name and the default

`spreadKnee`, a number, Infinity by default. After the package's own words: `spread` is the light beyond the core's
`knee` (DECISIONS, glows' vocabulary, fam-017), and the curve's constant is a knee of that light in display white, as
`knee` is the core's. Infinity, not 0, for none: the curve tends to linear as its knee grows, and the package has
`magnitudeLimit: Infinity` for the same shape (API D4 says a quantity is off at 0, which here would mean all of the
light gone). A param, not an option: free per frame, as `knee` and `spread` are (D1).

### Where the dial lives: sternenheer, not helldunkel's display pass

Recommended and built: in sternenheer, in either output. helldunkel's display pass (FRAME R7) gets one composed frame
and cannot tell a star's spread light from the Moon, the sky or the star's own core; the curve acts on the spread grid
alone, before it is added to anything, so only the stars pass can apply it. It is allowed in scene output too because
it is a named look on the pass' own light, as `starCompensation` is (R3.3), off by default, so the default frame
conserves; R7.4 forbids a frame's tone curve there, and this is none. In display output alone it would leave every
chain that composes, the site's renderer among them, without a way back to today's look. The owner may want to
restrict it to display output (one check in `update`); that is question 1.

## 2. The conserved light

The conservation test's method (`tests/conservation.spec.ts`): each pixel's Rec. 709 luminance in cd/m² times the
sky it spans by the camera's own rays at its corners, summed to lux, over the same frame with the knee out of reach
(`knee: 1e12`), where the spread takes nothing and the threshold and limit are the same. Tier 1, no map, no air,
scene output into `rgba32float`, `quality: "high"`. The sky: six faces of 1,024 pixels at 90°. The field: Orion's belt
(RA 84.05°, Dec -1.2°), 10° high, 1920 by 1080. S10 over the frame's solid angle.

| Frame | EV100 -9 | -6.5 | -2 |
|---|---|---|---|
| Sky, the stars drawn hold | 24.685 S10 | 24.645 | 23.664 |
| Sky, before | 15.052, 60.98 % | 19.877, 80.66 % | 23.178, 97.95 % |
| Sky, after (default) | 24.656, 99.88 % | 24.622, 99.91 % | 23.657, 99.97 % |
| Sky, after with `spreadKnee` 0.25 | 15.030, 60.88 % | 19.859, 80.58 % | 23.172, 97.92 % |
| Belt, the stars drawn hold | 74.606 S10 | 74.605 | 74.580 |
| Belt, before | 4.435, 5.94 % | 12.394, 16.61 % | 44.589, 59.79 % |
| Belt, after (default) | 74.540, 99.91 % | 74.517, 99.88 % | 74.480, 99.87 % |
| Belt, after with `spreadKnee` 0.25 | 4.430, 5.94 % | 12.370, 16.58 % | 44.520, 59.69 % |

The "before" sky at -9 reproduces sh-103's 15.1 S10. The dial's frames sit 0.1 % under the frames before: the store's
new scale rounds the half floats differently.

## 3. The views

Q-101's five views (tiers 1 to 3 over the 4K map with its cells, no air, 1280 by 720) and sh Fig. 1's opening view
(south, 35° up, 120° bent as the site bends it, the winter night of the references, the air, tiers 1 to 3 and the
map), all in scene output finished by helldunkel's display pass (neutral curve, headroom 1, no dither; night vision,
the default model, on sh Fig. 1's view as on the site). Under each a sixteenth, four times enlarged. The stars' light
in the scene frame, no map (S10):

| Sheet in `site/public/leitstand/Q-109/` | Before | After | With the dial |
|---|---|---|---|
| `orion-60-ev-9.png` | 60.8 | 81.8 | 60.8 |
| `orion-60-ev-6.5.png` | 67.9 | 81.7 | 67.9 |
| `belt-10-ev-9.png` | 44.3 | 123.6 | 44.3 |
| `pleiades-10-ev-6.5.png` | 40.7 | 60.9 | 40.7 |
| `cygnus-85-ev-9.png` | 59.6 | 65.5 | 59.6 |
| `fig1-default-ev-6.5.png` | 30.6 | 32.2 | 30.6 |
| `fig1-default-ev-9.png` | 28.7 | 32.7 | 28.7 |

The numbers match Q-101's within 0.3 S10. 8-bit display values (S/`diff.mjs`): the dial against before, at most 1
step in every view, so 0.25 brings today's look back. The default against before: at most 57 to 117 steps on the
brightest stars, 1,425 (sh Fig. 1, -6.5) to 96,174 (the belt, -9) values beyond one step, the mean up 0.005 to 0.34
steps. What shows: stars past the knee whiter and a pixel or two fatter, most in the belt at -9, where nearly every
star is past it; little at the night's exposure in a wide view.

## 4. GPU time

`node tests/bench.mjs <dist>`, 2560 by 1440, scene output, the air, the 4K map, quality "high", the build before (a copy
of its `dist`) and after in turn, two runs each, the second round of each run (medians of 64 frames, ms):

| | 85°, -6.5 | 85°, -2.5 | 30°, -6.5 | 30°, -2.5 | 10°, -6.5 | 10°, -2.5 |
|---|---|---|---|---|---|---|
| Tier 1, before | 0.266, 0.266 | 0.262, 0.262 | 0.297, 0.297 | 0.289, 0.289 | 0.291, 0.290 | 0.287, 0.288 |
| Tier 1, after | 0.268, 0.269 | 0.264, 0.264 | 0.301, 0.300 | 0.293, 0.293 | 0.294, 0.294 | 0.290, 0.291 |
| Tiers 1 to 3, before | 0.767, 0.769 | 0.538, 0.545 | 0.540, 0.539 | 0.456, 0.455 | 0.375, 0.373 | 0.359, 0.354 |
| Tiers 1 to 3, after | 0.768, 0.772 | 0.542, 0.539 | 0.535, 0.545 | 0.463, 0.459 | 0.372, 0.378 | 0.357, 0.357 |

At most +1.4 % (tier 1, 30°, -2.5), noise by the rule; a scale per texel and per level read is a multiply.

## 5. The reference pictures

All 21 remade (`pnpm reference --force`), since every one moved in some file; `manifest.json` (tracked) moved with
them. The old manifest and display pictures are in S/`reference-before/`. Before the change all 21 passed against the
build of before; after it, 20 failed, as below; after remaking, `pnpm test:gpu` 96 passed, 1 skipped. Against the old
references (luminance of the linear planes; display in steps of 65,535):

| Picture | Stars' light | Milky Way | Whole | Display: most, mean, pixels beyond 1 step |
|---|---|---|---|---|
| 01-figure-default120 | +12.5 % | 0 | +8.0 % | 14,414, 2.0, 26,186 |
| 02-figure-zenith100 | +13.7 % | 0 | +8.5 % | 18,495, 4.3, 48,577 |
| 03-figure-orion60 | +34.8 % | 0 | +19.0 % | 19,550, 5.0, 63,544 |
| 04-figure-orion40 | +76.8 % | 0 | +41.1 % | 23,827, 8.6, 113,134 |
| 05-figure-orion10 | +192.8 % | 0 | +118.8 % | 14,559, 20.6, 163,415 |
| 06-figure-pole40 | +16.3 % | 0 | +8.6 % | 14,570, 5.2, 92,398 |
| 07-figure-horizon60 | +53.4 % | 0 | +28.0 % | 14,572, 1.8, 21,504 |
| 08-hero-85 | +24.4 % | 0 | +13.5 % | 14,567, 2.5, 32,230 |
| 09-hero-60 | +41.2 % | 0 | +22.1 % | 21,040, 3.6, 45,799 |
| 10-hero-30 | +137.7 % | 0 | +88.7 % | 14,475, 7.0, 64,849 |
| 11-manual-gc100-summer | +20.3 % | 0 | +7.7 % | 14,464, 11.0, 249,047 |
| 12-manual-gc60-summer | +29.3 % | 0 | +7.6 % | 14,513, 12.1, 253,949 |
| 13-manual-gc60-summer-vacuum | +50.9 % | 0 | +13.1 % | 20,526, 64.7, 1,187,039 |
| 14-manual-gc40-summer-tycho | +21.1 % | 0 | +7.1 % | 14,554, 12.1, 256,837 |
| 15-manual-gc10-summer-tycho | +48.0 % | 0 | +7.2 % | 15,727, 13.9, 353,786 |
| 16-manual-figure120 | +32.5 % | 0 | +19.6 % | 16,878, 18.1, 329,792 |
| 17-manual-zenith100 | +35.7 % | 0 | +20.6 % | 23,649, 35.8, 699,232 |
| 18-manual-zenith100-yale | +74.9 % | 0 | +29.4 % | 23,649, 35.1, 614,241 |
| 19-camera-zenith100-night | +0.3 % | 0 | +0.2 % | 4,376, 0.0, 190 |
| 20-camera-zenith100-twilight | +0.0 % | 0 | +0.0 % | 0, 0, 0 (its linear planes moved) |
| 21-camera-horizon60-twilight | +6.1 % | 0 | +3.4 % | 3,806, 0.0, 35 |

Why: the light the curve held back, most where many stars pass the knee (narrow views, long exposures, the hero at
30°). Some pixels darken, by up to 2,746 steps (4 % of white) in one channel: in the looks with night vision a star
is judged by its own light, spread included, so a brighter star leaves the rods' blue shift and its blue channel drops.
With `spreadKnee: 0.25` put into the references' params for a check (then taken out again), all 21 stayed within 85
steps of the old references (most 0.13 % of white), which the test's tolerance still fails: the store's rounding.

## 6. Left

- The site's CPU copies of the curve, out of this task's scope since the build does not break: `site/src/components/
  sternenheer/starpatch.ts:19-20, 276` undoes the curve on the frame's pixels (`expm1`), which now over-counts the
  spread light it reports as linear; `passes.ts:48-49, 381` shapes the grid's levels by the curve for its picture of
  the passes, which now draws the grid darker than the frame shows it. Both want the constant gone, or
  `spreadKnee` read from the frame.
- The site sets no `spreadKnee`, so sh Fig. 1 and the hero show the linear spread now: seen live on
  http://localhost:4321/sternenheer/, whose server serves the new shaders.
- The chapter's numbers measured on frames with the curve (the photographs' "within 0.4 magnitudes", sh-099) are to be
  measured again.

## 7. Questions

For the caller, by recommendation:

1. `spreadKnee` in either output, as built, rather than display output only. Recommended: as built; it is a named look
   on the pass' own light, off by default, and the only way a composing chain such as the site gets today's look.
2. A task for the two site files of section 6. Recommended: yes, P2.

For Daniel (Q-109):

1. The look at the default: bright stars whiter and fatter at long exposures and in narrow views (the sheets at 10°
   and -9). Keep linear in the site's figures, or set `spreadKnee: 0.25` there for today's look, as a site choice?
