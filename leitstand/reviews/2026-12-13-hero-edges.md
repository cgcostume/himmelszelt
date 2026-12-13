# The hero's model edges, 2026-12-13

The GLB mountains against an overcast sky showed a light seam of 1 to 2 px along their silhouettes, and stairs. Measured at
1920x1080 in gw Fig. 1 (mountain range, yaw 20, pitch 2, fov 60, JD 2461212.96), per pass by GPU timestamps, medians of
80 frames, A and B interleaved in one browser. Pictures in the session's scratchpad (`edges/`).

## Cause

- The seam: the compose read the half-resolution cloudscape bilinearly (and the deep layer from four taps), across the
  silhouette. Texels whose march ran on into the sky (clouds, their light and transmittance) were blended into the
  mountain's edge pixels, and texels that ended at the mountain into the sky's. The scene distance itself was read at
  full resolution, so the two disagreed exactly along the edge.
- The stairs: the models were drawn with one sample a pixel.

## What was built

- **Depth-aware upsampling** (library, `params.wgsl`: `gwUpsample`, `gwSeenTile`, `gwSceneAgrees`). A low-resolution
  texel's distance is the full-resolution scene texel its pass used (`gwSceneAt` at the low size), so nothing new is
  stored. The compose loads those distances for its workgroup into shared memory, two 12x12 tiles (cloudscape and deep
  layer). Where every tap agrees with the pixel's own distance (within 10 %, sky counts as 1e7 km) it reads bilinearly
  as before; otherwise the 16 taps of the kernel are weighed by agreement, the core 2x2 kept at a floor so the nearest
  distance wins when none agree. Used in `compose.comp.wgsl` (cloudscape, its depth, deep layer, its depth) and in
  `layered.comp.wgsl` (the layered model's march). The high sheet is full resolution and needs none.
- **`GW_SCENE` override**: two compose pipelines, plain and with a scene, so callers without one pay almost nothing.
- **4x MSAA for the models** (`site/src/components/models/`): model and ground pipelines multisampled. Color resolves
  into the frame; the scene (km, sun share) is drawn multisampled in rgba16float and resolved by a compute pass to the
  *nearest* sample (`model.scene.comp.wgsl`), never averaged. Shadow map unchanged. `setSamples(false)` for comparisons.
- **Coverage-aware compose**: the nearest-sample scene alone brought a blue fringe back (an edge pixel's sky part got no
  clouds). So the model pass also resolves its light premultiplied by coverage (`sceneLight`, new optional input of
  both passes' `encode`). At an edge pixel the compose takes two parts: the scene's share from that light, with the
  scene, and the rest of the background without it, then mixes them by coverage. Interior and sky pixels take one.
  Without `sceneLight` a scene pixel counts as fully covered, as before.

## Costs (ms, 1080p)

| Pass | Before | After |
|---|---|---|
| gewoelk:compose, overcast, with model | 0.183 | 0.295 |
| gewoelk:compose, front ahead (deep layer), with model | 0.208 | 0.394 |
| gewoelk:compose, front ahead, no model (plain pipeline) | 0.164 | 0.187 |
| heroModels (draw) | 0.227 | 0.488 |
| heroModelKeep (frame copy for the ground's edges) | | 0.028 |
| heroModelCopy (frame into the MS target) | | 0.039 |
| heroScene (nearest-sample resolve) | | 0.118 |
| cloudsUnexpose (now two textures) | 0.034 | 0.070 |

MSAA costs about 0.45 ms and roughly 230 MB of multisampled targets at 1080p (color, scene, covered light, depth). The
compose's extra cost is register pressure, not the edge work: RADV reports 96 VGPRs (16 waves) for the scene pipeline
against 48 (32 waves) before, 60 (24 waves) for the plain one. The layered model's compose got the same change and was
not timed.

## Depth rejection

- Skipped where the scene is nearer: the cloudscape march (overcast 3.23 to 2.63 ms with the range covering about 8 % of
  the frame; front ahead 1.44 to 1.14) and the deep layer's march (1.09 to 1.01).
- Full work under the model: dunstkreis' sky (0.155) and ground grid (0.078), sternenheer's three passes (about 0.2),
  the Moon (0.08), gewoelk's high sheet (0.133, takes no scene) and the compose.
- Sky only where the scene is empty: skipping half the sky's columns saves 0.065 of 0.155 ms, so about 0.13 ms times the
  covered share; 0.01 ms for the hero's mountains. It does not pay: it would need models first, the sky pass reading the
  coverage, and the sky still drawn behind every partly covered MSAA edge. The clouds, the cost that matters, already
  skip.
- Smaller findings: `clouds.comp.wgsl`'s veil takes its farthest distance from the earth, not the scene; the high sheet
  marches behind the scene (saving at most the covered share of 0.133 ms).

## Environment sizes (recommendation only, defaults unchanged)

GPU time per sky change (cube, mips, irradiance, specular prefilter):

| Cube, samples, prefilter | Total | Cube | Prefilter |
|---|---|---|---|
| 512, 8, 128 medium (now) | 0.63 | 0.48 | 0.067 |
| 256, 8, 128 medium | 0.28 | 0.13 | 0.067 |
| 128, 8, 128 medium | 0.19 | 0.05 | 0.066 |
| 256, 4, 128 medium | 0.22 | 0.07 | 0.067 |
| 128, 4, 64 medium | 0.15 | 0.03 | 0.049 |
| 512, 8, 256 medium | 0.79 | 0.47 | 0.223 |

The textured range and the glossy street look the same at every cube size (mean difference under 0.05 of 255); a 64
prefilter shifts the glossy street's horizon band faintly. For the models' light alone, a 128 cube with 8 samples and the
128 prefilter suffice and save about 0.45 ms per sky change. But the environment is page-wide and figures show the cube
itself (dk's generator, rundbild's environment), so either keep 512 there or let the models ask for their own smaller
cube. The glossy test material is fairly rough; a mirror would show more, though the 128 prefilter caps it anyway. The
spherical harmonics' read-back (CPU latency) was not measured.

## Open points

- The compose's scene pipeline costs 0.1 to 0.2 ms more through its registers. Composing the few edge pixels in a pass of
  their own would take the second part out of the main shader.
- Alpha-masked materials (foliage) get no antialiasing: no alpha to coverage.
- MSAA's memory at 1080p; a lower-resolution device may want it off.
- The ground's edge pixels take their covered light from the frame before the models times the ground's light, an
  approximation.
- The veil and the high sheet ignore the scene (see above).
- `2026-12-13-hero-glb.md` still speaks of two model targets; there are three now (light, scene, covered light).
