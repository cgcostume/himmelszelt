# gewoelk against seven game references (2026-11-29)

A study with pictures for Q-73. No source file changed. The renderer is copied from `packages/gewoelk/tests/reference.ts`
and driven by my own jobs. It draws both models from `dist` over dunstkreis' sky under Dawn, on the RX 7900 XT, under
the GPU lock. Scripts and every step's picture are in `S/cloud-refs/` (`render.mjs`, `scenes.mjs`, `jobs-*.mjs`,
`edges.py`, `sheet*.py`, `out/`).

## Sheets

In `site/public/leitstand/Q-73/` (git-ignored; the references show up only on these local sheets):

- `sheet-1-fair-day.png`, `sheet-2-sunset-backlit.png`, `sheet-3-storm-lightning.png`, `sheet-4-rain-overcast.png`,
  `sheet-5-low-cloud-city.png`, `sheet-6-rain-shaft-dusk.png`, `sheet-7-night-ambient.png`. Each has the reference,
  the preset untouched (layered), and the best layered and best voxel match. Every best match lists the parameters
  that differ from the preset, its ms and its MiB. Below them is every step, the voxel preset included.
- `sheet-resolution.png`: the owner's reading tested at the references' own resolution.

**How the pictures were made.** Each reference gets its camera (azimuth, pitch, vertical fov 45 to 60°), Sun and Moon,
eye height and EV100, set roughly by hand. Quality is "medium" with keyframes off and static clouds. The ms are the
clouds' GPU frame at 2560x1440, median of 21 after 10 warm-up frames. The same configuration measured 20 to 25 % apart
between runs, so read differences under 25 % as noise. Every step uses only what a user can set today:

- the sky's numbers per place;
- `coverage` and `density`;
- the march's `fadeKm`, `horizonFadeKm` and `boxFilter`;
- the cloudscape's numbers (`size`, `sharpness`, `detail`, `profileDepthKm`, `extinction`, `forwardG`, `clearingKm`);
- the quality's `scale`;
- the Sun's light aloft from dunstkreis (`atmosphere` or `sunlightAt`);
- dunstkreis' aerosols (Mie times "haze");
- EV100, the tone curve, and `whiteBalance`.

Two inputs are stand-ins and not real dials. "sky and ground light x2" stands in for co-044's fill light. Passing the
showers' towers to the voxel pass as its `deep` layer is allowed by the API, but the hero passes `deep` only for a front.

## The table

Categories of what is missing: (a) a dial exists but its range or unit is wrong; (b) a dial is missing; (c) a feature
outside the clouds' pass; (d) the game's grading, not the clouds.

| Ref | How close (my reading) | Dials that mattered | What is missing |
|---|---|---|---|
| 1 fair day | Close in both models. Shapes, flat bases and softness match once high cloud is off and edges are softened. Our sky is a deeper blue at the zenith | high off; haze x3 with `fadeKm`/`horizonFadeKm` 30 to 35; `sizeKm` 2.2 to 4 / `size` 1.6; `sharpness` 0.15 to 0.2; `detail` 0.3; `profileDepthKm` 0.4 (voxel); `boxFilter` | (b) no softness dial with one meaning across both models: softness is `sharpness`+`detail` in layered and `profileDepthKm`+`detail` in voxel. (d) the pale zenith |
| 2 sunset backlit | Partial. Layered gets dark bodies with gold rims and the Sun through a clear horizon. The air in front, lit gold, is missing. Voxel goes too gray and soft | Sun aloft; haze x4 to x8; EV100 13 with filmic; `clearingKm` 45 so the Sun shows; `sizeKm` 5; `forwardG` 0.9 (voxel) | (c) in-scattered light in the air in front of and between the clouds (shafts, lit smoke). Removed with god rays; needs the march's air light. (a) layered has no phase dial (`forwardG` is voxel only). (b) `clearingKm` sits in `reach` today (G5) |
| 3 storm | Close for the sky: a blue-gray mist to the horizon. The structure under the deck is flatter than the game's | EV100 14; haze x8 with fade 15 km; `density` 1.6 / `extinction` 50; white balance 1/0.9/0.75 | (c) lightning. (d) the blue grade. Clouds against the scene's depth (the pier in the mist) is M3 |
| 4 rain overcast | Partial. Voxel gives a dark, banded deck; the game's heavy, ragged contrast is missing. Layered without the front shows a bright overhead patch with the march's dot raster (box filter off) | front off; low deck `coverage` 0.8, `sharpness` 0.7, `baseKm` 0.6, `sizeKm` 5, `lumps` 0.7; `density` 1.6; EV100 14.5 | (c) rain streaks; rain in the voxel model. (b) no fractus or ragged underside below a deck (a second low layer, or erosion of the base). (a) the deck's light under a front is too even |
| 5 low cloud city | Far. Coverage and size work, but our clouds stay clean and bright over a blue sky. The game's look is fog among the towers lit warm, and shafts | broken deck `coverage` 0.75, `baseKm` 0.45, `sizeKm` 6 / `size` 2; haze x4 with fade 20; warm white balance | (c) fog and cloud against the scene's depth (M3); light shafts; in-scattered air light. (b) no ground fog or a low layer under 300 m. (d) the sepia grade |
| 6 rain shaft dusk | Partial in layered: the shower fills the frame, and its top is lit peach by the low Sun. Its rain and lower body stay dark, while the game's whole wall is lit pink. Voxel with towers passed as `deep` is broken: a dim brown dome and a fully saturated rainbow over it | Sun aloft; showers `coverage` 0.8, `sizeKm` 12; `rain` 20; haze x4; EV100 12 | (a) rain under a low Sun is not lit from the side (the Sun's way is taken up through the deep layer). (a) bow brightness against the rain's own light in the voxel frame. (c) rain in the voxel model; the voxel frame's deep towers are unlit at dusk. A front works there, towers do not |
| 7 night | Partial. With the Moon, a raised EV and a blue white balance, soft blue clouds come out. Our clouds stay brighter than the sky; the game's are darker blobs on a lighter blue sky | EV100 -2.5; white balance 1/0.8/0.55; high off; `sizeKm` 5 / `size` 1.5; `detail` 0.3; `profileDepthKm` 0.35; sky light x2 | (c) the night's fill light, co-044 (my x2 is a stand-in); stars, sternenheer. (d) the blue: the game grades it; helldunkel's night vision would give part of it. Display output does not apply it |

## The owner's reading: larger, softer, lower resolution?

**Larger in scale: no.** In ref 1, six heaps measured by hand against an assumed camera (vfov 50°, horizon at 30 % from
the top, eye 150 m, base 0.8 to 1.2 km) come to 0.4 to 2.2 km across, median about 1.2 km. That is as large as or
smaller than our "fair" heaps (`sizeKm` 2.2). They look large because the view is narrow and raised and there are few
of them, with no high sheet; the "fair" and "scattered" presets' mackerel sheet makes ours look busy and small. Grant
the camera a ±20 % error: the conclusion holds.

**Softer: yes, by two to three times.** The 10 to 90 % rise across the strongest cloud-sky edges (`edges.py`, both at
the reference's own resolution):

| | ref | preset layered | preset voxel | best layered, scale 0.5 | best voxel, scale 0.5 |
|---|---|---|---|---|---|
| 1, 2560x1440 | 7.0 px = 0.24° | 2.2 px = 0.08° | 1.5 px = 0.05° | 6.0 px = 0.21° | 12.2 px = 0.43° |
| 7, 1920x1080 | 9.2 px = 0.47° | 4.2 px = 0.22° | 5.1 px = 0.26° | 6.2 px = 0.32° | 7.2 px = 0.37° |

In ref 1 the preset's numbers are partly the high sheet's sharp puffs. Ref 2's edges are 12.2 px at 2160, 0.26°.

**Lower resolution: it gets closer and saves cost, but it is not needed for the look.**

| | layered, scale 1 / 0.5 / 0.25 | voxel, scale 1 / 0.5 / 0.25 |
|---|---|---|
| ref 1, edge | 0.15° / 0.21° / 0.39° | 0.43° / 0.43° / 0.45° |
| ref 1, ms | 1.81 / 0.84 / 0.58 | 3.35 / 1.36 / 0.90 |
| ref 7, edge | 0.22° / 0.32° / 0.50° | 0.37° / 0.37° / 0.41° |
| ref 7, ms | 2.61 / 1.08 / 0.69 | 4.39 / 1.76 / 1.09 |

- Layered: the march share sets the edge (with the box filter). Scale 0.25 matches the night reference's softness and
  costs 30 to 40 % less than 0.5. Memory: 33 to 23 MiB.
- Voxel: the edge comes from `profileDepthKm`, so the share barely changes it. At 0.25 it costs a third less and
  looks the same.
- "Larger" (`sizeKm` 6, `size` 2.4) at 0.25 changes cost by nothing.

So "softer" is the real difference. The dials already reach it at any resolution, in two model-specific ways.
"Lower resolution" is the cheap way for the layered model. "Larger" is not borne out.

## What this means for the freeze (Q-61, M4)

**Must stay public** (these were the dials every look needed):

- the low place's `coverage`, `baseKm`, `depthKm`, `sizeKm`, `tileKm`, `sharpness`, `detail`, `lumps`, `extinction`;
- the deep place's `coverage`, `sizeKm`, `rain`, `kind`;
- the high sheet's `coverage` (turned off in 5 of 7 looks);
- the weather-wide `coverage` and `density`;
- the clearing (`clearingKm`, `clearingFromKm`) as a param of the sky, not of `reach` (G5 as planned; ref 2 needs it);
- the haze fade (`fadeKm` / `horizonFadeKm`; one name, in km);
- `whiteBalance`, or its successor in the display group;
- the quality's march share.

This supports Q-61 option (b): the low, deep and middle places' numbers are all physical and were all used. Of the
sheet, `coverage` and `opticalDepth` were enough here.

**Should become public, or one dial over both models** (b):

1. **A softness**, one number 0 to 1 that maps to `sharpness`+`detail` (layered) and to `profileDepthKm`+`detail`
   (voxel). Today the same look takes different keys per model, and `profileDepthKm` is a solver's number that the
   freeze plan wants off the surface.
2. **`forwardG` for both models**, or a "silver lining" amount; ref 2's rims need it and layered has none.
3. The Sun's light aloft is a must for every low-Sun look (refs 2 and 6). G10's `atmosphere` in both models covers it;
   `sunlightAt` (a CPU callback in radians, 3.5 s of CPU for 32 updates here) should go as planned.

**Presets for M4 to add or retune:**

- "fair" without the mackerel sheet, its heaps softer (sharpness about 0.2, detail 0.3, box filter on);
- a "golden hour broken" weather: scattered, high off, `clearingKm` about 45;
- an "overcast rain" weather without the front, as the voxel s5 of ref 4;
- a "storm mist" exposure/haze pairing is a scene setting, not a weather; document it in the README instead;
- `showers` with a larger, closer cell (`sizeKm` 12, coverage 0.8).

**Bugs and features found on the way** (not tasks yet):

- Deep towers in the voxel frame are unlit at dusk, and their rainbow over-bright (ref 6, voxel s2 to s5).
- Rain is not lit by a low Sun from the side (ref 6, layered).
- With `boxFilter` off the dot raster shows on bright near clouds (refs 4 and 6); this supports G4, always on.
- Ground fog, in-scattered air light, lightning and rain streaks lie outside the clouds' pass (c).

## Not determined

- The cameras of the references are guessed. The heap sizes rest on an assumed fov, horizon and cloud base.
- The edge measure picks the 0.5 % strongest gradients. In our presets that includes the high sheet's puffs.
- No `aerialPerspective` volume was given. Far clouds fade by `fadeKm` and `horizonFadeKm`, not by dunstkreis' air.
- The voxel pass gets no middle place (it has none), so overcast and storm compare unequal skies, as in pass 1.
- Some ms are from a GPU shared in turn with other agents' locked jobs: noise of up to 25 % between runs.
