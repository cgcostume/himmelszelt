# gewoelk: the layered shadows of the deep layer's towers

2026-12-13, work tree `.claude/worktrees/gw-towershade`, branch `gw-towershade`: main plus the shaded-air tree's state
(`agent-ad2f676c512407292`, served on 4406) plus this work. Nothing committed. The dev server on
http://localhost:4410/gewoelk/ is left running for testing.

**Scope, changed while this ran (Q-149, 2026-12-13):** the voxel cloudscape and the 2.5D deep layer are no longer
combined in one frame. So only the layered model's own shadows count here: on itself, tower on tower, on the ground and
in the air. What was dropped for it is listed under "What was built".

The brief: cloud shadows still look layered in the 2.5D towers, while the voxel volume looks good. Find which shadow is
layered and why, survey what others do, prototype the best fit so that the ground, the air and the voxel clouds read the
same shadow, and measure it against the 4406 tree.

## The cause

The deep layer had five separate answers to "how much cloud lies between this point and the sun", each sampled at a few
fixed places. Every one of them draws copies of the tower's outline.

| Who asks | How it asked (4406) | What it draws |
|---|---|---|
| The tower's own march, every step (`layers.comp.wgsl`) | 6 point samples towards the sun, each twice as far as the last, out to 3.8 km, no jitter | **The layers.** Each sample weighs up to 1.9 km of cloud, so where one crosses the tower's surface the light jumps: nested copies of the outline, most plainly as stacked discs on the flat base and blocks on a shaded flank |
| The ground under the layered march | 16 heights up the layer, jittered | 16 copies of the tower's slices, the jitter turning them into grain: a soft, smeared shadow |
| The air (`airshade.wgsl`, `gwLayersThrough`) | 8 heights, blue noise, 5x5 smoothing | 8 copies, smoothed: blurred wedges |
| The voxel clouds (`gwDeepPassed`) | the column where the sun's way crosses the layer's base, times the slant | No long shadow at all: a puff 10 km down-sun of a 7.6 km tower stayed fully lit at a sun 10 degrees up |
| The rain | 6 heights | as the ground |

So it is "few fixed samples along the sun", not the height profile, not a sun lift and not missing filtering. The one
the owner sees is the first: the tower's shade on itself. The voxel cloudscape has no such layers because its light is
a grid of summed density, built once and read smoothly.

Pictures, 4406 on the left, this tree on the right, in
`/tmp/claude-1000/s/654950109509/scratchpad/towershade/shots/`:

- `ab-low-behind.png` (2026-12-12 13:40Z, a low sun, the tower from below): the stacked blocks on the base and the
  flank, and their absence. `m-low-4.png` and `m-low-4b.png` stack all the low sun pairs.
- `ab-mid-behind.png` (11:30Z): the nested discs on the base.
- `ab-mid-shadows.png`, from 14 km up: the tower's shadow on the ground, smeared on the left, with an outline on the right.
- `ab-set-*.png` (15:01Z, just after sunset). The noon pairs were still queued on the shared GPU when this was written.
- `c-mid-shadow-sun.png` and `ab-mid-shadow.png` are from before the scope change, when the cloudscape still read the
  map: the puff in the tower's shadow, and the debug view agreeing with a 128-step march.

## Survey

Verified against the sources unless marked. A subagent read the papers and slides; its notes are folded in here.

**Layered opacity along the light's rays**

- Deep Shadow Maps (Lokovic and Veach 2000): a piecewise linear transmittance function per texel, compressed to an error
  bound. Variable storage, so offline. https://graphics.stanford.edu/papers/deepshadows/
- Opacity Shadow Maps (Kim and Neumann 2001, abstract only): opacity summed on planar slices at fixed depths,
  interpolated between. https://diglib.eg.org/items/86a53d3f-cb12-4e56-8fd6-391ae1b45cc5
- Deep Opacity Maps (Yuksel and Keyser 2008): a depth pass gives each texel the depth where the volume starts, and the
  layers start there. The paper names the "layering artifacts" of fixed slices, still visible at 128 slices, and gets
  lit front faces right with 3 layers. Weakness named there: points behind the last layer.
  http://www.cemyuksel.com/research/deepopacity/

**Functions instead of slices**

- Fourier Opacity Mapping (Jansen and Bavoil 2010): Fourier coefficients of the extinction along the ray. Its own
  abstract limits it to smooth media such as smoke; others report ringing on dense, sharp ones.
  https://developer.download.nvidia.com/assets/gamedev/files/sdk/11/OpacityMappingSDKWhitePaper.pdf
- Adaptive Volumetric Shadow Maps (Salvi et al. 2010): a fixed number of (depth, transmittance) nodes per texel, placed
  where the curve bends. Exact for a tower's entry and exit, but a lookup searches the nodes.
  https://www.intel.cn/content/dam/develop/external/us/en/documents/salvi-avsm-egsr2010-564567.pdf
- Moment shadow maps for transmittance (Muenstermann, Krumpen, Klein, Peters 2018): moments of the absorbance, the
  zeroth stored for far receivers. Biased towards too much light; not found used for clouds.
  https://momentsingraphics.de/I3D2018.html
- Transmittance Function Maps (Delalandre et al. 2011): abstract only, unverified beyond it.
  https://dblp.uni-trier.de/rec/conf/si3d/DelalandreGMF11.html

**What shipped cloud systems do**

- Horizon Zero Dawn (Schneider 2015): 6 samples in a cone towards the sun, the last far off; the cone "smooths the
  banding". https://www.advances.realtimerendering.com/s2015/The%20Real-time%20Volumetric%20Cloudscapes%20of%20Horizon%20-%20Zero%20Dawn%20-%20ARTR.pdf
- Nubis Evolved (2022): near samples times a "long distance shadow map". Nubis Cubed (2023): summed density stored in a
  voxel grid, amortized over 8 frames at 0.1 to 0.2 ms. This is what our voxel cloudscape already does.
  https://advances.realtimerendering.com/s2023/Nubis%20Cubed%20(Advances%202023).pdf
- Frostbite (Hillaire 2016): 4 samples towards the sun at growing distances, plus temporal jitter; ground shadows from a
  flat transmittance texture. https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/s2016_pbs_frostbite_sky_clouds.pdf
- Unreal (Hillaire 2020): the Beer Shadow Map, three numbers per texel: front depth, mean extinction behind it, the
  largest optical depth. Advice there: blur the last two, never the front depth.
  https://blog.selfshadow.com/publications/s2020-shading-course/hillaire/s2020_pbs_hillaire_slides.pdf
- Red Dead Redemption 2 (Bauer 2019): an exponential shadow map of the clouds, 768 squared, blurred, updated a 16th per
  frame, 0.16 ms on a PS4; it also feeds the god rays. https://advances.realtimerendering.com/s2019/index.htm

**Height fields**

- Horizon mapping (Max 1988), maximum mipmaps (Tevs et al. 2008), Snyder and Nowrouzezahrai 2008: all answer "blocked or
  not" for an opaque surface. No source was found that integrates an optical depth through a height-field cloud
  analytically. A box integral per step would still step at a tower's wall, since the wall is a jump of the map itself.

**Judgment.** One thick layer read by four consumers wants a sun-space map of optical depth with its layers hung on a
front depth: Deep Opacity Maps. The Beer Shadow Map is its one-layer case and is wrong as soon as a ray crosses a gap
between two towers. Fourier and moment maps exclude exactly our case, dense cloud with a sharp onset. AVSM needs a
search per lookup. A sun-space volume with slices at fixed altitudes, as the 4406 tree's `volume` option, is Opacity
Shadow Maps and brings the layers back on every lit face. Jittered samples with temporal accumulation (Frostbite) do not
fit a renderer that draws on demand.

## What was built

**The deep layer's sun map**: its optical depth towards the sun on a grid of the sun's rays, made again only when the
sun or the layer changed, and read by everyone the layer shades.

- **Frame** (`gwSunFrame` in `layerread.wgsl`): true light space. A point is placed by its offset from the ground point
  under the observer across the sun's way, level and up, and by how far it lies towards the sun. Rays are straight in
  3D, so the planet's curve, a grazing sun and a sun under the horizon need no special case, and nothing is lifted. The
  grid is 256 squared, finer near the observer by a square root on each axis, and reaches 100 km each way.
- **Build** (`sunmap.comp.wgsl`, three small passes):
  - `gwSunMapFind` steps each ray through the layer and halves in on the cloud's face to a few meters;
  - `gwSunMapWiden` gives a ray that meets no cloud its neighbors' bounds, so a read between two rays is even;
  - `gwSunMapSlices` sums the optical depth down to 8 slices between the first and the last cloud on the ray.
  The cloud is the layer's columns without the billows (`gwLayerInside`).
- **Why the slices hang on the face.** The first version padded and widened the bounds. A lit face then read up to a
  slice of cloud in its way and came out in steps (Opacity Shadow Maps' artifact, on our tower). With the first slice
  starting on the face, as in Deep Opacity Maps, a lit face reads none.
- **Read** (`gwSunMapDepth` in `sunmap.wgsl`): three dot products, one read of the bounds, one or two of the slices.
- **Readers:**
  - the layers' march: 3 near samples (to 0.42 km, the first two with billows, as before), then the map. The map's
    share is capped at what the old samples could reach (3.78 km of cloud, `GW_LAYER_SUN_REACH`), see "still wrong";
  - the ground under the layered march and the rain's sunlight: the map, in place of 16 and 6 samples;
  - the layered pass's own air (`gwLayerAirShaded`) and the cloud pass's air shade pass (`gwLayersThrough`): the map,
    in place of 8 jittered heights. `AirShadeOptions.layerSteps` is gone.
- **API:** `LayerMarch.encodeSunMap(encoder, { params, sunDirection, planetRadiusKm })`, called before `encode`; it
  returns whether the map was made. `LayerMarch.sunBounds`, `sunSlices`; option `sunMap: { size, slices }`. Plain
  inputs only. The layered pass and the cloud pass call it themselves. Render on demand is untouched.
- **Flat layers** (the layered model's low and middle layer) keep their columns and their far samples.

**Dropped with the scope change:** the voxel march reading the map (`gwDeepPassed`, which put a puff into a tower's
long shadow), a sky term for it by the column overhead, and the map in the test scene's "sun" debug view. Those three
files are back at the 4406 state. Kept, although it sits in the cloud pass: the air shade pass reads the map, since
it replaced the sampled `gwLayersThrough` that the layered model no longer has. It goes with the deep layer when the
cloud pass loses it.

## Costs

Dawn on RADV (RX 7900 XT) under Playwright, timestamps on every compute pass, this tree and the 4406 state interleaved
frame by frame in one process, medium quality, medians, ms on the GPU. Other agents shared the GPU; differences under
about 15 % are noise. The spec is `/tmp/claude-1000/s/654950109509/scratchpad/towershade/towershade-bench.spec.ts`,
the logs beside it. All cases run the cloud pass with a deep layer, the only harness that has both builds.

Frame, 4406 / this tree, air shade preset "ground":

| Case | 1080p | 4K |
|---|---|---|
| gw Fig. 1, scattered, no deep layer | 1.19 / 1.19 | 3.26 / 3.22 |
| gw Fig. 1, scattered with towers | 2.36 / 2.19 | 6.50 / 6.07 |
| gw Fig. 1, front ahead | 1.59 / 1.50 | 5.18 / 4.82 |
| gw Fig. 1, under the front | 2.96 / 2.30 | 10.28 / 7.38 |
| gw Fig. 15, beside | 1.05 / 0.93 | 3.04 / 2.64 |
| gw Fig. 15, in shadow | 1.07 / 0.94 | 3.15 / 2.76 |
| gw Fig. 15, shadows | 1.07 / 0.84 | 3.08 / 2.45 |
| gw Fig. 15, field | 1.09 / 0.97 | 3.22 / 2.81 |
| gw Fig. 15, merging | 1.03 / 0.91 | 3.06 / 2.67 |

- **By pass, 1080p:** the air shade falls from about 0.14 to 0.06 ms (flight preset: 0.26 to 0.10), the layers' march by
  0 to 10 %, and by a fifth to a third where rays end on the ground or in rain (under the front 1.68 to 1.11, shadows 0.73 to 0.58).
- **The map itself:** 0.06 to 0.08 ms at a sun 35 degrees up, 0.11 to 0.18 ms at 3 degrees, at any frame size. It is paid
  only when the sun, the observer's place or the layer changes. With a change every frame the frame still costs no more
  than 4406's at noon, and within 0.05 ms of it at 3 degrees.
- **Memory:** about 2 MB (two bounds textures and two layers of slices at 256 squared).

## Tests

- `pnpm typecheck` and gewoelk's `pnpm test` pass. The kept declarations were updated (`encodeSunMap`, `sunBounds`,
  `sunSlices`, `sunMap`, `layerSteps` gone).
- `pnpm test:gpu`: 74 passed, none failed. `throughover.spec.ts`, which failed on 4406 (3.4 % against a bound of 3 %),
  passes; not investigated why, the towers' shade changed and with it the share of bright pixels.
- `layerpass.spec.ts` now also makes the sun map and checks that it is made once.
- **Intended look changes, nothing reblessed:** the tower's shade on itself is smooth instead of banded, and reaches from
  tower to tower; the ground shadow of towers and fronts has an outline instead of grain; the air's shade under towers
  is no longer jittered. Under a front at a low sun the base is a little grayer (`ab-low-hero-underFront.png`).

## What is still wrong

1. **The cap is a look decision, not physics.** Uncapped, a front's base at a low sun went near black
   (an earlier render, overwritten): the sun's way through 160 km of front is thousands of optical depths, where the old
   samples stopped at 3.8 km. The cap keeps the look the layer was tuned with. The honest fix is in the light model:
   the diffuse floor should go by the depth to the nearest face, not by the way to the sun. Needs the owner's eye.
2. **Just after sunset a level edge runs across the tower's flank** (`ab-set-behind.png`, right; stacked with others
   in `m-final-rest.png`): the lower part lit from below, a hard line above it. 4406 shows blocks there instead. Not
   explained yet: it may be the true edge of the light that passes under the base, drawn too hard, or the map's slices.
3. **The map moves with the observer** and is not snapped to its texels, since the square root spacing has no fixed
   step. In flight the shadow's edge may crawl. Not looked at in motion.
4. **Resolution falls with distance:** about 0.2 km near the observer, 0.8 km at 25 km, 1.1 km at 50 km. A tower
   far up-sun casts a blurred shadow. A grid of 384 with a milder curve would cost about twice the build.
5. **Beyond 100 km across the sun's way** the map holds nothing: far towers keep only their near samples. No seam was
   seen in the hero's fronts, but it was not looked for.
6. **Two towers on one ray** share 8 slices between the first face and the last: the second tower's lit face in the
   first one's half shade is coarse. Seen nowhere yet; more slices cost only memory.
7. **A low sun finds with long steps** (up to about 2 km over 250 km of ray): a narrow tower far away can be missed by
   single rays. None seen with towers of 5 km.
8. **The vertical streaks on a tower's flank** are still there. They are not shadow: the columns' walls and the bulge.
9. **No Moon pictures, no flight pictures.** The map follows `sunDirection`, whatever body that is.
10. **gw Fig. 15 still combines both models**, so it shows the puff unshaded by the tower, as on 4406.

## Next steps

1. The owner compares 4410 with 4406: gw Fig. 15 "behind" and "beside" at a low sun, gw Fig. 1 "front ahead".
2. Decide the cap (item 1), and look at the edge after sunset (item 2).
3. With Q-149 carried out, move the air shade's deep-layer part to wherever the layered model's air ends up.
